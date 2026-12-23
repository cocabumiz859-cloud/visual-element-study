"""Blender(bpy 5.x) + numpy 절차적 에셋 제작 도구. 모든 텍스처 함수는 타일링된다(HxW, 0..1 float)."""
import bpy, bmesh, math, time, os, sys, json
import numpy as np
from mathutils import Vector, Matrix, Quaternion
import warnings; warnings.filterwarnings('ignore', category=DeprecationWarning)
sys.path.insert(0, os.path.dirname(__file__))
import layout as L

# ───────────────────────── 씬 / 렌더 ─────────────────────────
def reset(samples=24, w=640, h=360, exposure=0.6, threads=2, look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
    sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.03
    sc.render.threads_mode = 'FIXED'; sc.render.threads = threads
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = look
    sc.view_settings.exposure = exposure
    if sc.world is None: sc.world = bpy.data.worlds.new('world')
    try: sc.world.use_nodes = True
    except Exception: pass
    return sc

def link(o, coll=None):
    (coll or bpy.context.scene.collection).objects.link(o); return o

def camera(loc, target, vfov=45, name='cam', dof=None, fstop=2.8):
    c = bpy.data.objects.new(name, bpy.data.cameras.new(name)); link(c)
    c.location = loc
    c.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    c.data.sensor_fit = 'VERTICAL'; c.data.angle = math.radians(vfov); c.data.clip_start = .01; c.data.clip_end = 3000
    if dof: c.data.dof.use_dof = True; c.data.dof.focus_distance = dof; c.data.dof.aperture_fstop = fstop
    return c

def preset_cam(name):
    loc, tgt, fov, asp = L.CAMS[name]; return camera(loc, tgt, fov, 'cam_'+name)

def light(kind, loc, energy, color=(1, 1, 1), size=.2, target=None, name='light'):
    d = bpy.data.lights.new(name, kind); o = bpy.data.objects.new(name, d); link(o)
    o.location = loc; d.energy = energy; d.color = color
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    if target is not None: o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

WARM = (1.0, 0.56, 0.24); MOON = (0.56, 0.72, 1.0); FIRE = (0.16, 0.46, 1.0)

def night_rig(lantern=1.0, moon=1.0, sky=1.0, eave=1.0, fires=0.0):
    """최종 씬과 같은 조명: 따뜻한 등불 + 차가운 달빛 + 밤하늘 환경광. 미리보기는 꼭 이 조명으로 판단할 것."""
    sc = bpy.context.scene
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.030, 0.055, 0.125, 1); bg.inputs[1].default_value = 0.75*sky
    d = L.azel(*L.MOON_LIGHT_AZEL)
    light('SUN', (0, 0, 10), 1.25*moon, MOON, .025, target=tuple(-Vector(d)+Vector((0, 0, 10))), name='moon')
    x, y, z = L.MAIN_LANTERN
    light('POINT', (x, y, z-.05), 62*lantern, WARM, .16, name='lantern')
    for p in L.EAVE_LANTERNS: light('POINT', p, 10*eave, WARM, .10, name='eave')
    if fires:
        for k in L.SEATS:
            sx, sy = L.seat_xy(k); light('POINT', (sx*.9, sy*.9, .92), 16*fires, FIRE, .06, name='fire')

def studio_rig(target=(0, 0, 0), dist=2.0, key=80, fill=.35):
    """형태 확인용 중립 조명."""
    t = Vector(target)
    bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.25, .27, .32, 1); bg.inputs[1].default_value = fill
    light('AREA', t+Vector((-.8, -.9, 1.1))*dist, key*dist*dist*.25, (1, .93, .84), dist*.5, target=t)
    light('AREA', t+Vector((1.2, .4, .5))*dist, key*dist*dist*.10, (.7, .82, 1), dist*.6, target=t)

def render(path, cam=None, w=None, h=None, spp=None, exposure=None):
    sc = bpy.context.scene
    if cam: sc.camera = cam
    if w: sc.render.resolution_x = w; sc.render.resolution_y = h
    if spp: sc.cycles.samples = spp
    if exposure is not None: sc.view_settings.exposure = exposure
    sc.render.filepath = os.path.abspath(path); sc.render.image_settings.file_format = 'PNG'
    t = time.time(); bpy.ops.render.render(write_still=True)
    print('RENDER', path, round(time.time()-t, 1), 's', flush=True)

# ───────────────────────── numpy 텍스처 ─────────────────────────
def uvgrid(h, w=None):
    w = w or h
    return np.meshgrid((np.arange(w)+.5)/w, (np.arange(h)+.5)/h)

def _fade(t): return t*t*t*(t*(t*6-15)+10)

def perlin(h, w, fy, fx, seed=0):
    """타일링 그래디언트 노이즈, 대략 -1..1. fy, fx 는 정수 주파수."""
    fy, fx = max(1, int(fy)), max(1, int(fx))
    r = np.random.default_rng(seed); a = r.random((fy, fx))*2*np.pi
    gx, gy = np.cos(a), np.sin(a)
    y = (np.arange(h)+.5)/h*fy; x = (np.arange(w)+.5)/w*fx
    y0 = y.astype(int); x0 = x.astype(int); ty = (y-y0)[:, None]; tx = (x-x0)[None, :]
    y0 %= fy; x0 %= fx; y1 = (y0+1) % fy; x1 = (x0+1) % fx
    def g(yy, xx, dy, dx): return gx[np.ix_(yy, xx)]*dx+gy[np.ix_(yy, xx)]*dy
    n00, n01 = g(y0, x0, ty, tx), g(y0, x1, ty, tx-1); n10, n11 = g(y1, x0, ty-1, tx), g(y1, x1, ty-1, tx-1)
    u, v = _fade(tx), _fade(ty)
    return ((n00*(1-u)+n01*u)*(1-v)+(n10*(1-u)+n11*u)*v)*1.5

def fbm(h, w, fy=4, fx=4, octaves=6, gain=.5, lac=2, seed=0, ridged=False):
    s = np.zeros((h, w)); a = 1.; tot = 0.
    for o in range(octaves):
        if fy > h//2 or fx > w//2: break
        n = perlin(h, w, fy, fx, seed*131+o)
        s += a*((1-2*np.abs(n)) if ridged else n); tot += a; a *= gain; fy *= lac; fx *= lac
    return s/tot

def norm01(a, lo=None, hi=None):
    lo = np.min(a) if lo is None else lo; hi = np.max(a) if hi is None else hi
    return np.clip((a-lo)/(hi-lo+1e-9), 0, 1)

def smooth(a, b, x): t = np.clip((x-a)/(b-a+1e-12), 0, 1); return t*t*(3-2*t)
def lerp(a, b, t): return a+(b-a)*t

def worley(h, w, cy, cx, seed=0, jitter=.95):
    """타일링 보로노이. (F1, F2, 셀 id 0..1) — 거리는 셀 단위."""
    r = np.random.default_rng(seed); jy, jx = r.random((cy, cx))*jitter, r.random((cy, cx))*jitter; ids = r.random((cy, cx))
    y = (np.arange(h)+.5)/h*cy; x = (np.arange(w)+.5)/w*cx; Y, X = np.meshgrid(y, x, indexing='ij')
    iy, ix = Y.astype(int), X.astype(int); f1 = np.full((h, w), 9.); f2 = f1.copy(); idv = np.zeros((h, w))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cyi, cxi = (iy+dy), (ix+dx); my, mx = cyi % cy, cxi % cx
            d = np.hypot(cyi+jy[my, mx]-Y, cxi+jx[my, mx]-X)
            m = d < f1; f2 = np.where(m, f1, np.minimum(f2, d)); idv = np.where(m, ids[my, mx], idv); f1 = np.where(m, d, f1)
    return f1, f2, idv

def blur(a, sigma):
    from scipy.ndimage import gaussian_filter
    if a.ndim == 3: return np.stack([blur(a[..., i], sigma) for i in range(a.shape[2])], -1)
    return gaussian_filter(a, sigma, mode='wrap')

def warp(a, dx, dy):
    """a 를 픽셀 단위 변위(dx,dy)로 왜곡(타일링)."""
    from scipy.ndimage import map_coordinates
    h, w = a.shape[:2]; Y, X = np.mgrid[0:h, 0:w].astype(float); c = [Y+dy, X+dx]
    if a.ndim == 3: return np.stack([map_coordinates(a[..., i], c, order=1, mode='grid-wrap') for i in range(a.shape[2])], -1)
    return map_coordinates(a, c, order=1, mode='grid-wrap')

def normal_map(height, strength=1.0, wrap=True):
    """높이맵(픽셀 단위 높이 = height*strength) → 탄젠트 노멀(OpenGL, +Y 위) 0..1 RGB. 이미지 행 0 = 위쪽."""
    if wrap:
        dx = (np.roll(height, -1, 1)-np.roll(height, 1, 1))*.5; dy = (np.roll(height, -1, 0)-np.roll(height, 1, 0))*.5
    else: dy, dx = np.gradient(height)
    n = np.stack([-dx*strength, dy*strength, np.ones_like(height)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n*.5+.5

def ramp(x, stops):
    """stops: [(pos,(r,g,b)),...] sRGB 0..1 → HxWx3"""
    p = [s[0] for s in stops]; return np.stack([np.interp(x, p, [s[1][i] for s in stops]) for i in range(3)], -1)

def hexc(s): s = s.lstrip('#'); return tuple(int(s[i:i+2], 16)/255 for i in (0, 2, 4))
def to_lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def to_srgb(c): c = np.clip(np.asarray(c, float), 0, None); return np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)

def save_png(path, a, dither=True):
    """HxW 또는 HxWx3/4, 0..1 (이미 sRGB 인코딩된 값 그대로 저장)."""
    from PIL import Image
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    a = np.clip(a, 0, 1)*255
    if dither: a = a+np.random.default_rng(0).random(a.shape)-.5
    Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8)).save(path, optimize=False, compress_level=4)
    return path

def orm(ao, rough, metal): return np.stack(np.broadcast_arrays(np.asarray(ao, float), np.asarray(rough, float), np.asarray(metal, float)), -1)

# ───────────────────────── 메시 ─────────────────────────
def mesh(name, verts, faces, uvs=None, mat=None, smooth=True, colors=None, coll=None):
    """uvs: 정점별 (N,2) 또는 루프별 (Nloops,2). colors: 정점별 (N,3) 선형 틴트."""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces]); me.update()
    if uvs is not None:
        uvs = np.asarray(uvs, np.float32); lay = me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
        lay.data.foreach_set('uv', (uvs if len(uvs) == len(me.loops) and len(uvs) != len(verts) else uvs[vi]).ravel())
    if colors is not None:
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); c = np.ones((len(verts), 4), np.float32); c[:, :3] = colors; ca.data.foreach_set('color', c.ravel())
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if mat: me.materials.append(mat)
    return link(bpy.data.objects.new(name, me), coll)

def grid_surface(name, P, uv=None, closed_u=False, closed_v=False, mat=None, smooth=True, flip=False, colors=None):
    """P: (nv, nu, 3) 점 격자 → 사각형 메시. uv: (nv,nu,2). closed_* 는 마지막 줄을 첫 줄과 잇는다(UV 이음새 때문에 보통은 첫 줄을 복제해 두는 편이 낫다)."""
    nv, nu = P.shape[:2]; idx = np.arange(nv*nu).reshape(nv, nu); f = []
    iu = np.arange(nu if closed_u else nu-1); iv = np.arange(nv if closed_v else nv-1); A, B = np.meshgrid(iv, iu, indexing='ij')
    a = idx[A, B]; b = idx[A, (B+1) % nu]; c = idx[(A+1) % nv, (B+1) % nu]; d = idx[(A+1) % nv, B]
    f = np.stack([a, b, c, d], -1).reshape(-1, 4)
    if flip: f = f[:, ::-1]
    return mesh(name, P.reshape(-1, 3), f, None if uv is None else uv.reshape(-1, 2), mat, smooth, None if colors is None else colors.reshape(-1, 3))

def lathe(name, profile, segs=64, mat=None, uv_scale=(1, 1), smooth=True):
    """profile: [(r,z),...] 아래→위. UV: u=둘레(m), v=프로파일 길이(m) 에 uv_scale 곱."""
    p = np.asarray(profile, float); t = np.linspace(0, 2*np.pi, segs+1); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    P = np.stack([p[:, 0:1]*np.cos(t), p[:, 0:1]*np.sin(t), np.repeat(p[:, 1:2], segs+1, 1)], -1)
    rmax = p[:, 0].max(); U = np.stack(np.broadcast_arrays(t/(2*np.pi)*max(1, round(2*np.pi*rmax*uv_scale[0])), s[:, None]*uv_scale[1]), -1)
    return grid_surface(name, P, U, mat=mat, smooth=smooth)

def catmull(pts, n):
    """점들을 지나는 매끄러운 곡선 n 개 점."""
    p = np.asarray(pts, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); m = len(p)-3; t = np.linspace(0, m-1e-9, n); i = t.astype(int); f = (t-i)[:, None]
    a, b, c, d = p[i], p[i+1], p[i+2], p[i+3]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f**2+(3*b-a-3*c+d)*f**3)

def sweep(name, path, profile, scale=None, mat=None, uv_scale=(1, 1), closed_profile=True, cap=True, up=(0, 0, 1), smooth=True):
    """path (N,3) 를 따라 2D profile (M,2) 를 쓸어낸다. scale: 길이 N 배율. 관/가지/몰딩용."""
    path = np.asarray(path, float); prof = np.asarray(profile, float); N = len(path); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)+1e-12
    U = np.zeros_like(T); V = np.zeros_like(T); u0 = np.cross(up, T[0]); u0 = np.cross((1, 0, 0), T[0]) if np.linalg.norm(u0) < 1e-4 else u0; u = u0/np.linalg.norm(u0)
    for i in range(N):
        u = u-T[i]*np.dot(u, T[i]); u /= np.linalg.norm(u)+1e-12; U[i] = u; V[i] = np.cross(T[i], u)
    if closed_profile: prof = np.vstack([prof, prof[:1]])
    s = np.ones(N) if scale is None else np.asarray(scale, float)
    P = path[:, None]+(U[:, None]*prof[None, :, 0:1]+V[:, None]*prof[None, :, 1:2])*s[:, None, None]
    lp = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]; ls = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    uv = np.stack(np.meshgrid(lp*uv_scale[0], ls*uv_scale[1]), -1); o = grid_surface(name, P, uv, mat=mat, smooth=smooth)
    if cap and closed_profile:
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); M = len(prof)
        for r in (0, N-1):
            ring = [bm.verts[r*M+k] for k in range(M-1)]
            try: f = bm.faces.new(ring if r else ring[::-1]); f.smooth = False
            except ValueError: pass
        bm.to_mesh(o.data); bm.free()
    return o

def circle(r, n=12): t = np.arange(n)/n*2*np.pi; return np.stack([r*np.cos(t), r*np.sin(t)], -1)

def rounded_box(name, sx, sy, sz, bevel=.006, segs=2, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), uv=1.0, seed=None):
    """모서리를 굴린 상자. UV 는 실제 치수(m)*uv 의 박스 투영, seed 를 주면 UV 를 임의로 밀어 반복을 숨긴다."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(sx, sy, sz)*.45), segments=segs, profile=.6, affect='EDGES', clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    box_uv(o, uv, seed); shade(o, 40); o.location = loc; o.rotation_euler = rot; return o

def box_uv(o, scale=1.0, seed=None, axis=None):
    """실제 치수 기준 박스 투영 UV(가장 긴 축이 V 방향 = 나뭇결 방향)."""
    me = o.data; lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); n = len(me.loops)
    co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi)
    size = np.ptp(co, axis=0); g = int(np.argmax(size)) if axis is None else axis; off = np.random.default_rng(seed).random(2)*7 if seed is not None else np.zeros(2); uv = np.empty((n, 2), np.float32)
    for p in me.polygons:
        k = int(np.argmax(np.abs(np.array(p.normal)))); ax = [i for i in (0, 1, 2) if i != k]
        if g in ax: v = g; u = [i for i in ax if i != g][0]
        else: u, v = ax
        r = slice(p.loop_start, p.loop_start+p.loop_total); uv[r, 0] = co[vi[r], u]*scale+off[0]; uv[r, 1] = co[vi[r], v]*scale+off[1]
    lay.data.foreach_set('uv', uv.ravel()); return o

def shade(o, angle=35):
    me = o.data; me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(angle)); return o

def add_mod(o, kind, **kw):
    m = o.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m

def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); old = o.data; o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    return o

def apply_xform(o):
    o.data.transform(o.matrix_world if o.parent else o.matrix_basis); o.matrix_basis = Matrix.Identity(4); o.data.update(); return o

def join(objs, name):
    objs = [o for o in objs if o]; 
    for o in objs:
        if o.modifiers: apply_mods(o)
        if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; apply_xform(o); return o

def dup(o, loc=None, rot=None, scale=None, linked=True):
    n = o.copy(); n.data = o.data if linked else o.data.copy(); link(n)
    if loc is not None: n.location = loc
    if rot is not None: n.rotation_euler = rot
    if scale is not None: n.scale = scale if hasattr(scale, '__len__') else (scale,)*3
    return n

def tris(objs=None):
    dg = bpy.context.evaluated_depsgraph_get(); tot = 0
    for o in (objs or bpy.context.scene.objects):
        if o.type == 'MESH': me = o.evaluated_get(dg).data; me.calc_loop_triangles(); tot += len(me.loop_triangles)
    return tot

def tag(o, lm='none', **kw):
    """lm: 라이트맵 그룹 'inner'|'upper'|'yard'|'table'|'none'(동적/발광)."""
    o['lm'] = lm
    for k, v in kw.items(): o[k] = v
    return o

# ───────────────────────── 머티리얼 ─────────────────────────
_REG = {}
def _img(path, data):
    im = bpy.data.images.load(os.path.abspath(path), check_existing=True); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return im

def mat_tex(name, col=None, nrm=None, orm=None, color=(1, 1, 1), rough=.5, metal=0., nrm_strength=1., vc=False, coat=0., coat_rough=.08, sheen=0., emit=None, emit_strength=0., alpha=False, double=False):
    """이미지 텍스처 기반 PBR 머티리얼. 런타임은 머티리얼 '이름'으로 <name>_col/_nrm/_orm 텍스처를 찾으므로 이름을 의미 있게 짓고 중복시키지 말 것.
    vc=True 면 정점색(Color)을 기본색에 곱한다. 절차적 노드는 쓰지 말 것(실시간으로 못 옮김)."""
    if name in _REG and _REG[name].name in bpy.data.materials: return _REG[name]
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; N = nt.nodes.new; K = nt.links.new
    b.inputs['Base Color'].default_value = (*to_lin(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough; b.inputs['Sheen Weight'].default_value = sheen
    out = None
    if col:
        t = N('ShaderNodeTexImage'); t.image = _img(col, False); out = t.outputs['Color']
        if alpha: K(t.outputs['Alpha'], b.inputs['Alpha'])
    if vc:
        a = N('ShaderNodeVertexColor'); a.layer_name = 'Color'; mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        if out: K(out, mx.inputs[6])
        else: mx.inputs[6].default_value = (*to_lin(color), 1)
        K(a.outputs['Color'], mx.inputs[7]); out = mx.outputs[2]
    if out: K(out, b.inputs['Base Color'])
    if orm:
        t = N('ShaderNodeTexImage'); t.image = _img(orm, True); s = N('ShaderNodeSeparateColor'); K(t.outputs['Color'], s.inputs[0]); K(s.outputs['Green'], b.inputs['Roughness']); K(s.outputs['Blue'], b.inputs['Metallic'])
    if nrm:
        t = N('ShaderNodeTexImage'); t.image = _img(nrm, True); nm = N('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nrm_strength; K(t.outputs['Color'], nm.inputs['Color']); K(nm.outputs['Normal'], b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value = (*to_lin(emit), 1); b.inputs['Emission Strength'].default_value = emit_strength
    m.use_backface_culling = not double
    m['tex'] = json.dumps({k: os.path.abspath(v) for k, v in dict(col=col, nrm=nrm, orm=orm).items() if v})
    m['params'] = json.dumps(dict(color=[float(c) for c in color], rough=rough, metal=metal, nrm_strength=nrm_strength, vc=bool(vc), coat=coat, coat_rough=coat_rough, sheen=sheen, alpha=bool(alpha), double=bool(double), emit=emit and [float(c) for c in emit], emit_strength=emit_strength))
    _REG[name] = m; return m

# ───────────────────────── 내보내기 / 검수 ─────────────────────────
def save_blend(path): bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path), compress=True); print('BLEND', path, os.path.getsize(path)//1024, 'KB')

def export_glb(objs, path, images=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.hide_set(False); o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(path), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_extras=True,
                              export_materials='EXPORT', export_image_format='AUTO' if images else 'NONE', export_normals=True, export_tangents=False, export_animations=False)
    print('GLB', path, os.path.getsize(path)//1024, 'KB', 'tris', tris(objs))

def sheet(paths, out, cols=2, w=800):
    """여러 이미지를 한 장으로(검수용)."""
    from PIL import Image
    ims = [Image.open(p).convert('RGB') for p in paths]; ims = [i.resize((w, round(i.height*w/i.width))) for i in ims]; rows = [ims[i:i+cols] for i in range(0, len(ims), cols)]
    H = sum(max(i.height for i in r) for r in rows); S = Image.new('RGB', (w*cols, H)); y = 0
    for r in rows:
        for k, i in enumerate(r): S.paste(i, (k*w, y))
        y += max(i.height for i in r)
    S.save(out); print('SHEET', out)
