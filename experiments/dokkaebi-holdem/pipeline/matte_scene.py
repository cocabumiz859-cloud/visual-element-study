"""원경 장면: 지형 다이싱, 나무 흩뿌리기, 암자·언 폭포, 파노라마 카메라, 조명 그룹, 조각(slice) 렌더."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from matte_core import *
import bpy, math


# ───────────────────────── 메시·머티리얼 ─────────────────────────
def np_mesh(name, v, f, col=None, mat=None, smooth_shade=False, attrs=None, hide=False):
    """numpy 배열 → 메시(빠른 경로). f: (M,3) 또는 (M,4)."""
    v = np.asarray(v, np.float32); f = np.asarray(f, np.int32); k = f.shape[1]; me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(len(f), dtype=np.int32)*k); me.polygons.foreach_set('loop_total', np.full(len(f), k, np.int32))
    if smooth_shade: me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    me.update(calc_edges=True)
    if col is not None: a = me.attributes.new('Color', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(v), 4), np.float32); c[:, :3] = col; a.data.foreach_set('color', c.ravel())
    for n, x in (attrs or {}).items():
        x = np.asarray(x, np.float32); a = me.attributes.new(n, 'FLOAT_VECTOR' if x.ndim == 2 else 'FLOAT', 'POINT'); a.data.foreach_set('vector' if x.ndim == 2 else 'value', x.ravel())
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    if not hide: bpy.context.scene.collection.objects.link(o)
    return o


def new_mat(name):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    nt = m.node_tree; nt.nodes.clear(); o = nt.nodes.new('ShaderNodeOutputMaterial'); return m, nt, o


def tree_mat():
    """정점색 + 인스턴스별 밝기 변화 + 약한 투과(역광에서 눈 얹힌 잎이 은은히 빛난다)."""
    if 'mat_tree' in bpy.data.materials: return bpy.data.materials['mat_tree']
    m, nt, o = new_mat('mat_tree'); N = nt.nodes.new; K = nt.links.new; a = N('ShaderNodeAttribute'); a.attribute_name = 'Color'; oi = N('ShaderNodeObjectInfo'); mr = N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .78; mr.inputs['To Max'].default_value = 1.12; K(oi.outputs['Random'], mr.inputs['Value'])
    mx = N('ShaderNodeVectorMath'); mx.operation = 'SCALE'; K(a.outputs['Color'], mx.inputs[0]); K(mr.outputs[0], mx.inputs['Scale']); d = N('ShaderNodeBsdfDiffuse'); t = N('ShaderNodeBsdfTranslucent'); K(mx.outputs[0], d.inputs[0]); K(mx.outputs[0], t.inputs[0]); s = N('ShaderNodeMixShader'); s.inputs[0].default_value = .22; K(d.outputs[0], s.inputs[1]); K(t.outputs[0], s.inputs[2]); K(s.outputs[0], o.inputs[0]); m.pass_index = 2; return m


# ───────────────────────── 지형 표면 ─────────────────────────
import matte_terrain as T
PX = math.radians(200/8192)          # 최종 파노라마 1픽셀의 각도
AZ0, EL_TOP, EL_BOT = -100., 20., -5.
_F = {}


def fields():
    """4 m 높이장과 파생 지도(기울기·오목함·계곡 흐름·바위)."""
    if _F: return _F
    t = T.terrain4(); h = t['h']; hy, hx = np.gradient(h, 4.); s = T.gaussian_filter(h, 5); lap = (T.gaussian_filter(h, 12)-s)/9.; _F.update(h=h, hx=F32(hx), hy=F32(hy), rock=F32(t['rock'])/255, flow=t['flow'], conc=F32(np.clip(lap, -1, 1))); return _F


def at(name, x, y, cubic=False): return sample(_F[name], (x-T.X0)/4-.5, (y-T.Y0)/4-.5, cubic)


def surface(x, y):
    """높이장 표본 + 3D 변위(각진 절리면·틈·턱·자잘한 요철). (P, 바위 가중치, 거시 노멀 z, 바위 정보(틈, 면 밝기)) 반환."""
    fields(); z = at('h', x, y, True); gx, gy = at('hx', x, y), at('hy', x, y); nz = 1/np.sqrt(1+gx*gx+gy*gy); n = np.stack([-gx*nz, -gy*nz, nz], -1); rock = at('rock', x, y); steep = smooth(.80, .56, nz); rk = np.maximum(rock*smooth(.95, .78, nz), steep*.75); R = np.hypot(x, y)
    d = noise(x, y, z, 1/24, 5, gain=.52, seed=301)*(.35+1.5*smooth(.97, .75, nz))*(1-rk)*smooth(500, 900, R); z = z+noise(x, y, 0, 1/95, 3, seed=305)*np.minimum(R*.0035, 2.2)*smooth(40, 120, R)*smooth(900, 560, R); m = rk > .02; X, Y, Z = x[m], y[m], z[m]; w = noise(X, Y, Z, 1/70, 4, seed=302)*13; w2 = noise(X, Y, Z+99, 1/70, 4, seed=303)*13
    a = .5; U, V = (X+w)*math.cos(a)+(Y+w2)*math.sin(a), -(X+w)*math.sin(a)+(Y+w2)*math.cos(a); t1, e1, i1 = facet(U/30, V/23, (Z+w*.6)/62, 31, .95); t2, e2, i2 = facet((U+w2*.3)/11, V/9, (Z+w)/19, 32); t3, e3, i3 = facet(U/4.4, V/4, Z/5.6, 33); led = noise(X, Y, Z*3.2, 1/52, 4, mode='ridged', seed=33); fb = noise(X, Y, Z, 1/26, 6, gain=.58, seed=34); blk = .45+.55*smooth(-.35, .45, noise(X, Y, Z, 1/85, 3, seed=35))
    c1 = np.exp(-(e1/.050)**2); c2 = np.exp(-(e2/.055)**2); big = rock[m]*smooth(.95, .78, nz[m]); d[m] += big*(t1*12.0-3.4*c1+(i1-.5)*3.4+1.3*led)+rk[m]*(t2*4.6*blk+t3*1.7*blk-1.3*c2*blk*(.25+.75*rock[m])+1.6*fb); P = np.stack([x, y, z], -1)+n*d[..., None]; jo = np.zeros(z.shape+(2,), np.float32); jo[m] = np.stack([np.maximum(c1, .75*c2*blk)*(.2+.8*rock[m]), (i1-.5)*.55+(i2-.5)*.65*blk+(i3-.5)*.4*blk], -1); return P, rk, nz, jo


def grid_normals(P):
    a = np.gradient(P, axis=0); b = np.gradient(P, axis=1); n = np.cross(a, b); n /= np.linalg.norm(n, axis=-1, keepdims=True)+1e-9; return np.where(n[..., 2:3] < 0, -n, n)


def albedo(P, N, rk, nzm, jo):
    """눈·화강암·겨울 비탈의 알베도(선형). 눈은 완만한 곳·오목한 골·바위 턱에 쌓인다."""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; R = np.hypot(x, y); conc = at('conc', x, y); fl = at('flow', x, y); n1 = noise(x, y, z, 1/16, 4, seed=41); n2 = noise(x, y, z*.5, 1/110, 4, seed=42)
    s = .46*N[..., 2]+.54*nzm+.055*n1+.060*n2+.26*np.clip(conc, -.35, .8)+.012*np.clip(fl-2, 0, 3); lo = lerp(.46, .585, rk); snow = smooth(lo, lo+.13, s); led = rk*smooth(.50, .72, N[..., 2]+.12*n1+.05*n2)*.96; crv = .40*rk*smooth(.35, .9, jo[..., 0])*smooth(.02, .45, n2+.8*n1); dust = .22*rk*smooth(.05, .5, n1)*smooth(.15, .5, nzm); snow = np.maximum(np.maximum(snow, led), np.maximum(dust, crv))
    g = noise(x, y, z, 1/55, 5, gain=.6, seed=43); st = smooth(.05, .42, noise(x, y, z/22, 1/7.5, 4, seed=44)+.25*g)*smooth(.80, .5, nzm); lich = smooth(.12, .5, noise(x, y, z, 1/38, 5, gain=.62, seed=46)); gran = np.array([.250, .222, .198])*(1+.30*g+.62*jo[..., 1])[..., None]*(1-.55*st)[..., None]*(1-.62*jo[..., 0])[..., None]*lerp(np.ones(3), np.array([.66, .70, .74]), lich[..., None]*.8)
    b = noise(x, y, z, 1/9, 4, seed=45); slope = np.array([.070, .060, .050])*(1+.55*b)[..., None]; rockc = lerp(slope, gran, smooth(.25, .8, rk)[..., None]); sc = np.array([.80, .835, .88])*(1+.03*n2)[..., None]; return lerp(rockc, sc, snow[..., None]), snow


def slice_grid(a0, a1, px, sub=None, pad=1.2, wide=True, far=9300., near=13.):
    """방위 a0..a1(도) 조각의 화면 적응 격자: 안쪽은 sub 픽셀 간격, 바깥은 점점 성기게(그림자·반사광용)."""
    sub = sub or max(.75, .37*PX/px); d = math.degrees(px)*sub; fine = np.arange(a0-pad, a1+pad+d, d); L, Rr = [], []; e = d; a = fine[-1]
    while a < 112: e = min(e*1.05, .6); a += e; Rr.append(a)
    e = d; a = fine[0]
    while a > -112: e = min(e*1.05, .6); a -= e; L.append(a)
    az = np.radians(np.r_[L[::-1], fine, Rr] if wide else fine).astype(np.float32); r = np.geomspace(near, far, 3200).astype(np.float32); F = fields(); W = dice_table(F['h'], 4, T.X0+2, T.Y0+2, T.CAMZ, az, r, px*sub); W = np.minimum(W, 90); from scipy.ndimage import uniform_filter
    W = uniform_filter(W, (25, 5), mode='nearest')*.80+uniform_filter(W, (91, 17), mode='nearest')*.35; k = np.diff(np.log(r), append=2*np.log(r[-1])-np.log(r[-2]))/(.0060*(px/PX)**.5); W = W+k; C_ = np.cumsum(W, 1); n = int(np.percentile(C_[:, -1], 97)); u = np.linspace(0, 1, n); rr = np.stack([np.interp(u*c[-1], c, r) for c in C_]); return az, rr


def terrain_mat():
    if 'mat_terrain' in bpy.data.materials: return bpy.data.materials['mat_terrain']
    m, nt, o = new_mat('mat_terrain'); a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Color'; d = nt.nodes.new('ShaderNodeBsdfDiffuse'); nt.links.new(a.outputs['Color'], d.inputs[0]); nt.links.new(d.outputs[0], o.inputs[0]); m.pass_index = 1; return m


def terrain_mesh(a0, a1, px, name='mat_terrain', **kw):
    t = time.time(); az, rr = slice_grid(a0, a1, px, **kw); x = F32(rr*np.sin(az)[:, None]); y = F32(rr*np.cos(az)[:, None]); P, rk, nz, jo = surface(x, y); N = grid_normals(P); c, sn = albedo(P, N, rk, nz, jo); na, nr = rr.shape; i = np.arange(na*nr).reshape(na, nr); f = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    o = np_mesh(name, P.reshape(-1, 3), f, c.reshape(-1, 3), terrain_mat(), True); print(f'  지형 {na}x{nr}={na*nr/1e6:.2f}M {time.time()-t:.1f}s', flush=True); return o


# ───────────────────────── 숲 ─────────────────────────
def forest():
    """보이는 곳에만 나무를 심는다. kind 0 소나무 1 전나무 2 참나무 3 덤불.
    숲은 고르게 깔지 않는다: 눈 덮인 빈터, 전나무 밀림, 듬성한 금강송 숲, 잎 진 참나무 비탈이 얼룩져야 산이 살아난다."""
    F = fields(); r = np.random.default_rng(9); naz, nr = 4200, 1500; a0 = math.radians(-105); da = math.radians(210)/naz; kr = (9300/60)**(1/(nr-1)); _, hor = hf_horizon(F['h'], 4, T.X0+2, T.Y0+2, T.CAMZ, a0, da, naz, 60, kr, nr); out = []
    for lod, (ra, rb, sp) in enumerate(((330, 1900, 4.8), (1900, 4000, 5.6), (4000, 7400, 6.6))):
        gx, gy = np.meshgrid(np.arange(-rb, rb, sp, np.float32), np.arange(-rb*.34, rb, sp, np.float32)); x = (gx+(r.random(gx.shape, np.float32)-.5)*sp*.95).ravel(); y = (gy+(r.random(gx.shape, np.float32)-.5)*sp*.95).ravel(); R = np.hypot(x, y); a = np.arctan2(x, y); m = (R > ra) & (R <= rb) & (np.abs(a) < math.radians(103)); x, y, R, a = x[m], y[m], R[m], a[m]
        z = at('h', x, y, True); H = 15.; k = np.clip((np.log(R/60)/math.log(kr)).astype(int), 0, nr-1); c = np.clip(((a-a0)/da).astype(int), 0, naz-1); m = np.arctan2(z+H-T.CAMZ, R) > hor[c, k]-1.5e-4; x, y, z, R, a = x[m], y[m], z[m], R[m], a[m]
        gx, gy = at('hx', x, y), at('hy', x, y); nz = 1/np.sqrt(1+gx*gx+gy*gy); rock = at('rock', x, y); conc = at('conc', x, y); fl = at('flow', x, y); n1 = noise(x, y, 0, 1/420, 4, seed=501); n2 = noise(x, y, 0, 1/90, 4, seed=502); alt = z; w1 = noise(x, y, 0, 1/150, 3, seed=505)*45; w2 = noise(x, y, 9, 1/150, 3, seed=506)*45
        glade = smooth(.11, .28, noise(x+w1, y+w2, 0, 1/230, 4, gain=.52, seed=507)+.10*n1)*smooth(.34, .12, np.abs(conc)); crest = smooth(.10, .55, -conc); old = smooth(.05, .30, noise(x+w1, y+w2, 4, 1/330, 3, seed=508)); dense = smooth(.05, .30, -noise(x+w1, y+w2, 4, 1/330, 3, seed=508))
        d = .66+.50*n1+.35*n2+.26*dense-.26*old*smooth(1.2, .4, crest); d = d*(1-.95*glade); d *= smooth(.64, .78, nz)*(1-smooth(.25, .7, rock)); d *= 1-.55*smooth(330, 760, alt+n1*160); chute = smooth(2.6, 4.6, fl)*smooth(.90, .80, nz)*smooth(150, 400, alt); d *= 1-.85*chute; d = np.where(alt < 9+R*.004, d*smooth(-.2, .5, n2+n1*.8-.1), d)
        grove = smooth(.20, .42, noise(x, y, 0, 1/75, 3, seed=509))*smooth(330, 480, R); d = np.where(R < 1050, lerp(grove*.10, d, smooth(700, 1000, R+n1*140)), d); d = np.where((R < 900) & (np.abs(np.degrees(a)+10.5) < 7), 0, d); keep = r.random(len(x)) < np.clip(d, 0, .97)
        lone = (rock > .3) & (nz > .60) & (r.random(len(x)) < .11); keep |= lone; hc = T.pol(*T.HERMIT); keep &= np.hypot((x-hc[0]), (y-hc[1])) > 30; x, y, z, R, a, nz, n1, n2, alt, conc, lone, crest, old, dense = (v[keep] for v in (x, y, z, R, a, nz, n1, n2, alt, conc, lone, crest, old, dense)); s = noise(x, y, 7, 1/260, 4, seed=503); u = r.random(len(x)); pp = np.clip(.42+.8*s-.30*np.clip(conc, -1, 1)+.45*old-.42*dense+.35*crest, .04, .97); po = np.clip(.26+.85*noise(x, y, 11, 1/330, 3, seed=504)-.25*old-.2*dense, .02, .85); kind = np.where(u < pp*(1-po), 0, np.where(u < 1-po, 1, 2)); kind[lone] = 0
        kind = np.where((r.random(len(x)) < .07) & (lod < 2), 3, kind); sc = r.uniform(.60, 1.14, len(x))*(1-.38*smooth(350, 850, alt))*(1+.10*n1)*(1+.24*old*(kind == 0)+.20*crest*(kind == 0)); sc = np.where(lone, sc*.72, sc); young = r.random(len(x)) < .15+.15*dense; sc = np.where(young, sc*.52, sc); print(f'  숲 LOD{lod}: {len(x)}', flush=True); out.append(np.stack([x, y, z-.25, a, kind, np.full(len(x), lod), sc, r.random(len(x))], -1))
    return dict(t=F32(np.vstack(out)))


def forest_points(): return cached('forest', src_hash(forest, surface)+T_key(), forest)['t']
def T_key(): return src_hash(T.detail, T.scarp, T.add_domes, T.add_towers, T.DOMES, T.WALL, T.FAR_SCALE, T.HERMIT, T.FALLS, T.design, T.base_terrain, T.rock_fields, T.GRANITE, T.RIDGES, T.HILLS, T.RIVERS)[:6]


def instancer(name, pts, var, rot, scl, coll):
    """기하 노드로 점마다 원형(coll 의 자식)을 찍는다."""
    o = np_mesh(name, pts, np.zeros((0, 3), int), attrs=dict(rot=rot, scl=scl)); a = o.data.attributes.new('var', 'INT', 'POINT'); a.data.foreach_set('value', np.asarray(var, np.int32)); g = bpy.data.node_groups.new(name, 'GeometryNodeTree'); g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry'); N = g.nodes.new; K = g.links.new
    i, q, ip, ci_ = N('NodeGroupInput'), N('NodeGroupOutput'), N('GeometryNodeInstanceOnPoints'), N('GeometryNodeCollectionInfo'); ci_.inputs['Collection'].default_value = coll; ci_.inputs['Separate Children'].default_value = True; ci_.inputs['Reset Children'].default_value = True; ip.inputs['Pick Instance'].default_value = True
    def na(n, t): x = N('GeometryNodeInputNamedAttribute'); x.data_type = t; x.inputs['Name'].default_value = n; return next(s for s in x.outputs if s.enabled and s.name == 'Attribute')
    e = N('FunctionNodeEulerToRotation'); K(na('rot', 'FLOAT_VECTOR'), e.inputs[0]); K(i.outputs[0], ip.inputs['Points']); K(ci_.outputs[0], ip.inputs['Instance']); K(na('var', 'INT'), ip.inputs['Instance Index']); K(e.outputs[0], ip.inputs['Rotation']); K(na('scl', 'FLOAT_VECTOR'), ip.inputs['Scale']); K(ip.outputs[0], q.inputs[0]); m = o.modifiers.new('gn', 'NODES'); m.node_group = g; return o


def plant(a0, a1, pad=2.5):
    """방위 구간의 나무 인스턴스를 만든다."""
    import matte_trees as MT
    t = forest_points(); a = np.degrees(t[:, 3]); w = np.where(t[:, 5] == 0, pad*2.4, pad); m = (a > a0-w) & (a < a1+w); t = t[m]; objs = []; P = MT.protos(); mat = tree_mat()
    for l in range(3):
        for k in range(4):
            Q = [p for p in P if p[1] == k and p[2] == l]; s = t[(t[:, 5] == l) & (t[:, 4] == k)]
            if not Q or not len(s): continue
            c = bpy.data.collections.new(f'mat_proto_{l}{k}')
            for p in Q: c.objects.link(np_mesh(p[0], p[3], p[4], p[5], mat, hide=True))
            r = np.random.default_rng(l*10+k); n = len(s); rot = np.stack([r.normal(0, .045, n), r.normal(0, .045, n), r.random(n)*6.283], -1); sz = np.stack([s[:, 6]*r.uniform(.88, 1.14, n)]*2+[s[:, 6]*r.uniform(.9, 1.12, n)], -1); objs.append(instancer(f'mat_forest_{l}{k}', s[:, :3], (s[:, 7]*len(Q)).astype(int) % len(Q), rot, sz, c))
    print('  나무', len(t), flush=True); return objs


# ───────────────────────── 작은 볼거리: 암자와 언 폭포 ─────────────────────────
def boxg(g, c, sz, col, yaw=0.):
    """축 정렬 상자(중심 c, 크기 sz)를 Geo 통에 넣는다."""
    v = np.array([[x, y, z] for z in (-.5, .5) for y in (-.5, .5) for x in (-.5, .5)])*sz; cs, sn = math.cos(yaw), math.sin(yaw); v = np.stack([v[:, 0]*cs-v[:, 1]*sn, v[:, 0]*sn+v[:, 1]*cs, v[:, 2]], -1)+c; q = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]; g.add(v, [t for a, b, c_, d in q for t in ((a, b, c_), (a, c_, d))], col)


def roofg(g, c, w, d, ov, rh, col, dz=0., grow=0., snow=False):
    """팔작지붕 곡면(처마 끝이 들린다). 높이 함수를 격자로 떠서 만든다."""
    nx, ny = 34, 22; X, Y = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny)); hx, hy = w/2+ov+grow, d/2+ov+grow; x, y = X*hx, Y*hy; p = np.clip(1-np.abs(Y), 0, 1); q = np.clip((1-np.abs(X))*hx/(hy*.62), 0, 1); z = np.minimum(rh*p**1.28, rh*(q**1.2*.62+(q >= .97)*2)); z = z+.95*(np.abs(X)**4)*(np.abs(Y)**3)+.28*np.abs(X)**4*(p > .9)
    if snow: z = z+.32*(1-.55*np.maximum(np.abs(X), np.abs(Y))**8)
    i = np.arange(nx*ny).reshape(ny, nx); a, b, e, f = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel(); g.add(np.stack([x+c[0], y+c[1], z+c[2]+dz], -1).reshape(-1, 3), np.vstack([np.stack([a, b, e], -1), np.stack([a, e, f], -1)]), col)


def hermitage():
    """능선 턱의 외딴 암자. 창 하나에만 불이 켜져 있다."""
    import matte_trees as MT
    fields(); c = T.pol(*T.HERMIT); z0 = float(at('h', F32([c[0]]), F32([c[1]]))[0]); g, w = MT.Geo(), MT.Geo(); S = MT.SNOW; stone = np.array([.17, .165, .16]); wood = np.array([.075, .030, .020]); wall = np.array([.50, .46, .38]); dark = np.array([.030, .026, .024])
    def hall(x, y, W, D, H, rh, ov, bays, lit):
        boxg(g, (x, y, .5), (W+2.6, D+2.6, 1.2), stone); boxg(g, (x, y-D/2-1.2, 1.12), (W+2.5, .3, .10), S); boxg(g, (x, y, 1.1+H/2), (W, D, H), wall)
        for i in range(bays+1): boxg(g, (x-W/2+W*i/bays, y-D/2-.12, 1.1+H/2), (.42, .42, H), wood)
        boxg(g, (x, y-D/2-.10, 1.1+H-.35), (W+.6, .5, .75), np.array([.030, .075, .058]))
        for i in range(bays): bx = x-W/2+W*(i+.5)/bays; (boxg(w, (bx, y-D/2-.16, 1.1+H*.42), (W/bays*.60, .12, H*.62), np.ones(3)) if i == lit else boxg(g, (bx, y-D/2-.10, 1.1+H*.42), (W/bays*.72, .16, H*.66), dark*2))
        roofg(g, (x, y, 1.1+H), W, D, ov, rh, dark, -.10, .22); roofg(g, (x, y, 1.1+H), W, D, ov, rh, S*.98, .10, -.05, True); boxg(g, (x, y, 1.1+H+rh+.35), (W*.52, .5, .5), dark*1.4); boxg(g, (x, y, 1.1+H+rh+.66), (W*.50, .62, .20), S)
    hall(1.5, 2.5, 13.5, 8., 3.9, 4.6, 2.2, 3, 1); hall(-13.5, 4.5, 7.5, 5., 2.7, 2.9, 1.4, 2, 9)
    for k, (s_, h_) in enumerate(((2.6, 1.0), (1.9, 1.5), (1.4, 1.2), (1.0, .9))): z = .2+[0, 1.0, 2.9, 4.4][k]; boxg(g, (12.5, -6.5, z+h_/2), (s_*.62, s_*.62, h_), stone*1.2); boxg(g, (12.5, -6.5, z+h_), (s_*1.15, s_*1.15, .28), stone); boxg(g, (12.5, -6.5, z+h_+.2), (s_*1.05, s_*1.05, .16), S)
    r = np.random.default_rng(6)
    for i in range(26): t = -1.15+2.3*i/25; R = 20.5; x, y = math.sin(t)*R, -math.cos(t)*R; hh = 4.6+r.normal(0, .35); boxg(g, (x, y+1.2, -hh/2+.35), (2.1, 1.6, hh), stone*r.uniform(.7, 1.2), t); boxg(g, (x, y+1.2, .50), (2.1, 1.5, .34), S, t)
    yaw = -math.radians(T.HERMIT[0])+.22; sc = 1.30; cs, sn = math.cos(yaw)*sc, math.sin(yaw)*sc; put = lambda v: np.stack([v[:, 0]*cs-v[:, 1]*sn+c[0], v[:, 0]*sn+v[:, 1]*cs+c[1], v[:, 2]*sc+z0-.2], -1); v, f, k = g.out(); o = [np_mesh('mat_hermitage', put(v), f, k, terrain_mat())]
    m, nt, q = new_mat('mat_window'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1); e.inputs[1].default_value = 1.; nt.links.new(e.outputs[0], q.inputs[0]); m.pass_index = 3; v, f, k = w.out(); ow = np_mesh('mat_window', put(v), f, k, m); ow.lightgroup = 'lamp'; o.append(ow); lp = put(np.array([[1.5, -4.2, 2.6]]))[0]; d = bpy.data.lights.new('mat_lamp', 'POINT'); l = bpy.data.objects.new('mat_lamp', d); bpy.context.scene.collection.objects.link(l); l.location = lp; d.energy = 260.; d.shadow_soft_size = .5; l.lightgroup = 'lamp'; o.append(l)
    # 암자를 지키는 소나무 셋
    P = [MT.red_pine(900+i, 1., .9, H=h) for i, h in enumerate((13., 16., 11.))]
    for p, (x, y) in zip(P, ((-24, -4), (20.5, 4), (-7, 14))): q = put(np.array([[x, y, 0.]]))[0]; zz = float(at('h', F32([q[0]]), F32([q[1]]))[0]); o.append(np_mesh('mat_guard', p[0]+[q[0], q[1], zz-.3], p[1], p[2], tree_mat()))
    return o


def ice_mat():
    if 'mat_ice' in bpy.data.materials: return bpy.data.materials['mat_ice']
    m, nt, o = new_mat('mat_ice'); a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Color'; b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .34; nt.links.new(a.outputs['Color'], b.inputs['Base Color']); nt.links.new(b.outputs[0], o.inputs[0]); m.pass_index = 4; return m


def icefall(az, r, H, W):
    """벼랑 홈을 따라 얼어붙은 폭포 한 줄기: 지형 표면을 본떠 부풀리고 세로 고드름 결을 준다."""
    c = T.pol(az, r); a = math.radians(az); k = max(1., r/2900); u = np.linspace(-8, 8, 61)*k; v = np.linspace(26, -34, 260); U, V = np.meshgrid(u, v); mnd = noise(V.ravel(), V.ravel()*0, az, 1/26, 3, seed=88).reshape(V.shape)*3.2*k; X = F32(c[0]+(U+mnd)*math.cos(a)+V*math.sin(a)); Y = F32(c[1]-(U+mnd)*math.sin(a)+V*math.cos(a)); P, *_ = surface(X, Y); P = np.stack([T.gaussian_filter(P[..., i], (2.2, 5)) for i in range(3)], -1); z = P[..., 2]; t = (z[:, 30].max()-z)/(np.ptp(z[:, 30])+1e-3); hw = k*(1.0+1.1*smooth(0, .5, t)+2.4*smooth(.72, 1., t))*(1+.5*noise(X, Y, z*2, 1/9, 3, seed=89)); pr = np.clip(1-(np.abs(U)/hw)**2.2, 0, 1); fl = .55*np.abs(noise(U/k*1.15, z/26, az, 1., 3, seed=90)); n = np.array([-math.sin(a)*.86, -math.cos(a)*.86, .5]); P = P+n*((pr**.5*(1.5+fl*1.6)*k-1.1*(pr <= 0))[..., None])
    col = np.array([.62, .74, .86])*(.80+.5*noise(X, Y, z, 1/5, 3, seed=91)+.35*pr)[..., None]; f = np.arange(U.size).reshape(U.shape); Q = np.stack([f[:-1, :-1], f[:-1, 1:], f[1:, 1:], f[1:, :-1]], -1); ok = (pr[:-1, :-1]+pr[1:, 1:]+pr[1:, :-1]+pr[:-1, 1:]) > 0; return np_mesh(f'mat_icefall_{round(az)}', P.reshape(-1, 3), Q[ok], np.clip(col, .05, .88).reshape(-1, 3), ice_mat(), True)


def details(a0, a1):
    o = []
    if a0-1 < T.HERMIT[0] < a1+1: o += hermitage()
    for f in T.FALLS:
        if a0-1 < f[0] < a1+1: o.append(icefall(*f))
    return o


# ───────────────────────── 카메라·조명·렌더 ─────────────────────────
def pano_cam(a0, a1, e0=EL_BOT, e1=EL_TOP):
    """+Y 를 보는 정거원통 카메라. 방위·고도는 도."""
    c = bpy.data.cameras.new('pano'); o = bpy.data.objects.new('pano', c); bpy.context.scene.collection.objects.link(o); o.location = (0, 0, T.CAMZ); o.rotation_euler = (math.pi/2, 0, 0); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; c.longitude_min = math.radians(a0); c.longitude_max = math.radians(a1); c.latitude_min = math.radians(e0); c.latitude_max = math.radians(e1); c.clip_start = 5; c.clip_end = 30000; bpy.context.scene.camera = o; return o


def sun(name, az, el, ang, strength=1.):
    from mathutils import Vector
    d = bpy.data.lights.new(name, 'SUN'); o = bpy.data.objects.new(name, d); bpy.context.scene.collection.objects.link(o); d.energy = strength; d.angle = math.radians(ang); a, e = math.radians(az), math.radians(el); v = Vector((math.sin(a)*math.cos(e), math.cos(a)*math.cos(e), math.sin(e))); o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler(); o.lightgroup = name; return o


# 조명 그룹: 이름 → (방위, 고도, 각크기, 세기). 모두 흰빛으로 렌더하고 색은 합성에서 입힌다(빛은 선형이라 정확하다)
LIGHTS = dict(moon=(-74., 30., 1.2, 1.), rim=(-18., 27., 1.2, 1.), sun=(121., 8.5, 1., 1.), glow=(100., 26., 70., .8))


def setup(w, h, spp, lights=None):
    lights = lights or LIGHTS
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = False; c.use_denoising = False; c.max_bounces = 3; c.diffuse_bounces = 2; c.glossy_bounces = 1; c.transmission_bounces = 2; c.pixel_filter_type = 'BOX'; c.filter_width = 1.; c.sample_clamp_indirect = 4; c.caustics_reflective = c.caustics_refractive = False
    sc.render.threads_mode = 'FIXED'; sc.render.threads = THREADS; sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100; sc.render.film_transparent = True; vl = sc.view_layers[0]; vl.use_pass_position = True; vl.use_pass_material_index = True; vl.cycles.denoising_store_passes = True
    for g in (*lights, 'sky', 'lamp'): vl.lightgroups.add(name=g)
    wd = bpy.data.worlds.new('w'); sc.world = wd
    try: wd.use_nodes = True
    except Exception: pass
    b = wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (1, 1, 1, 1); b.inputs[1].default_value = 1/math.pi; wd.lightgroup = 'sky'
    for n, (az, el, an, st) in lights.items(): sun(n, az, el, an, st)
    return sc


def render_exr(path):
    sc = bpy.context.scene; im = sc.render.image_settings
    try: im.media_type = 'MULTI_LAYER_IMAGE'
    except Exception: pass
    im.file_format = 'OPEN_EXR_MULTILAYER'; im.color_depth = '32'; im.exr_codec = 'ZIP'; sc.render.use_file_extension = False; sc.render.filepath = path; t = time.time(); bpy.ops.render.render(write_still=True); print(f'  렌더 {os.path.basename(path)} {time.time()-t:.1f}s', flush=True)


def build(a0=-10., a1=52., px=PX, trees=True, **kw):
    """현재 씬에 지형 조각과 숲을 만들고 오브젝트 목록을 돌려준다."""
    o = [terrain_mesh(a0, a1, px, **kw)]
    if trees: o += plant(a0, a1)
    return o+details(a0, a1)


def slice_exr(path, a0, a1, e0, e1, px, spp, lights=None, **kw):
    """방위 a0..a1, 고도 e0..e1 을 px(라디안) 해상도로 렌더해 멀티레이어 EXR 로 저장."""
    d = math.degrees(px); w, h = round((a1-a0)/d), round((e1-e0)/d); setup(w, h, spp, lights); t = time.time(); build(a0, a1, px, **kw); pano_cam(a0, a1, e0, e1); print(f'  장면 {time.time()-t:.1f}s  {w}x{h}', flush=True); render_exr(path); return w, h


def scene_key():
    """렌더 결과를 좌우하는 코드 전부의 해시(색보정·안개는 빼고)."""
    import matte_trees as MT
    return src_hash(surface, grid_normals, albedo, slice_grid, terrain_mesh, terrain_mat, tree_mat, ice_mat, forest, plant, instancer, boxg, roofg, hermitage, icefall, details, sun, setup, render_exr, slice_exr, build, LIGHTS, MT.Geo, MT.pad, MT.red_pine, MT.fir, MT.oak, MT.ribbons, MT.bush, MT.protos, MT.SNOW.tolist(), MT.GREEN.tolist(), MT.BARK.tolist(), MT.REDBARK.tolist())+T_key()


if __name__ == '__main__':
    import argparse
    p = argparse.ArgumentParser(); p.add_argument('--az', type=float, nargs=2, default=(28, 52)); p.add_argument('--el', type=float, nargs=2, default=(-1, 9.5)); p.add_argument('--s', type=float, default=1.); p.add_argument('--spp', type=int, default=8); p.add_argument('--o', default='test'); p.add_argument('--notrees', action='store_true'); p.add_argument('--only', action='store_true'); p.add_argument('--r', type=float, nargs=2, default=(13., 9300.)); p.add_argument('--pad', type=float, default=1.2); a = p.parse_args()
    slice_exr(f'{EXR}/{a.o}.exr', *a.az, *a.el, PX/a.s, a.spp, trees=not a.notrees, near=a.r[0], far=a.r[1], pad=a.pad)
    if not a.only: import matte_comp; matte_comp.quicklook(f'{EXR}/{a.o}.exr', f'{PREV}/{a.o}.png', *a.az, *a.el, ds=max(1, round(a.s)))
