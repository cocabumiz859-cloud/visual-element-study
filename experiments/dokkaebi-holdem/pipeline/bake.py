"""씬 합치기 → Cycles 전역 조명을 정점에 굽기 → 재질별로 묶어 그림 파일(PNG)로. 라이트맵 텍스처가 없어 이음새도, 추가 용량도 거의 없다.
빛은 세 묶음으로 나눠 굽는다: A 따뜻한 빛(RGB) / B 달·하늘·새벽해 / C 도깨비불 셋. 실시간에서 각각의 세기와 색을 따로 움직인다.
`python bake.py [표본수] [그룹,…]` · `python bake.py env` 반사용 환경 파노라마"""
from kit import *
import layout as L, pack
WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); OUT = WORK+'/scene/'
SUN_AZEL = (46, 9)                                  # 새벽해 방위·고도 (config.js uSunDir 와 같아야 한다)
EDGE = dict(inner=.085, upper=.13, yard=.30, table=.030); MAXR = 26.

def append_blend(path):
    before = set(bpy.data.objects); 
    with bpy.data.libraries.load(path) as (src, dst): dst.objects = src.objects
    new = [o for o in dst.objects if o is not None]
    for o in new:
        if o.name not in bpy.context.scene.collection.all_objects: link(o)
    bpy.context.view_layer.update(); return new

def gather(mods=('pavilion', 'garden', 'table')):
    objs = []
    for m in mods:
        p = f'{WORK}/{m}/{m}.blend'
        if os.path.exists(p): n = append_blend(p); objs += n; print(m, len(n), '오브젝트', flush=True)
        else: print('없음', p)
    return objs

def refine(o, maxe, max_tris=70000):
    """긴 변을 쪼개 정점 조명의 해상도를 확보한다(UV·정점색 보존, 틈 없음)."""
    bm = bmesh.new(); bm.from_mesh(o.data); s = o.matrix_world.to_scale(); k = max(abs(s.x), abs(s.y), abs(s.z))
    for it in range(7):
        es = [e for e in bm.edges if e.calc_length()*k > maxe]
        if not es or len(bm.faces) > max_tris: break
        lens = [e.calc_length()*k for e in es]; big = [e for e, l in zip(es, lens) if l > maxe*2.2]
        if big: bmesh.ops.subdivide_edges(bm, edges=big, cuts=1, use_grid_fill=True)
        else: bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free(); o.data.update()

def desaturate(on):
    """B·C 묶음은 채널이 빛의 종류를 뜻하므로 재질 색을 회색으로 만들어 서로 섞이지 않게 한다."""
    for m in bpy.data.materials:
        if not m.node_tree: continue
        b = m.node_tree.nodes.get('Principled BSDF')
        if not b: continue
        nt = m.node_tree; hs = nt.nodes.get('desat')
        if hs is None:
            hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.name = 'desat'; i = b.inputs['Base Color']
            if i.links: src = i.links[0].from_socket; nt.links.new(src, hs.inputs['Color'])
            else: hs.inputs['Color'].default_value = i.default_value
            nt.links.new(hs.outputs['Color'], i)
        hs.inputs['Saturation'].default_value = 0. if on else 1.

def clear_lights():
    for o in list(bpy.data.objects):
        if o.type == 'LIGHT': bpy.data.objects.remove(o)
def world(col, k): bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (*col, 1); bg.inputs[1].default_value = k
def sun(az, el, col, k, ang): d = L.azel(az, el); light('SUN', (0, 0, 10), k, col, ang, target=tuple(-Vector(d)+Vector((0, 0, 10))), name='sun')

def warm_lights(k=1.):
    x, y, z = L.MAIN_LANTERN; light('POINT', (x, y, z-.05), 62*k, WARM, .16, name='lantern')
    for p in L.EAVE_LANTERNS: light('POINT', p, 10*k, WARM, .10, name='eave')
    s = L.STONE_LANTERN; light('POINT', (s[0], s[1], s[2]+1.05), 40*k, WARM, .08, name='stone')
    for c in L.CANDLES: light('POINT', (c[0], c[1], .785), 1.6*k, WARM, .02, name='candle')
def group_lights(g):
    clear_lights()
    if g == 'A': world((0, 0, 0), 0); warm_lights()
    if g == 'B': world((0, 1, 0), 1); sun(*L.MOON_LIGHT_AZEL, (1, 0, 0), 1., .025); sun(*SUN_AZEL, (0, 0, 1), 1., .06)
    if g == 'C':
        world((0, 0, 0), 0)
        for k, c in zip(('yangban', 'gaksi', 'beom'), ((1, 0, 0), (0, 1, 0), (0, 0, 1))):
            sx, sy = L.seat_xy(k)
            for z, w in ((.97, .40), (1.52, .60)): light('POINT', (sx*(.93 if z < 1.2 else 1.), sy*(.93 if z < 1.2 else 1.), z), 4*math.pi*w, c, .07, name='fire')

def blockers():
    """앉은 도깨비의 그림자(굽지는 않고 빛만 막는다)."""
    import robes; out = []
    for k in ('yangban', 'gaksi', 'beom'):
        R = robes.load(k); g = mat_tex('blk_'+k, color=dict(yangban=(.80, .74, .64), gaksi=(.45, .06, .08), beom=(.12, .17, .38))[k], rough=.8, double=True); a = math.radians(L.SEATS[k]+90); T = Matrix.Translation(Vector((*L.seat_xy(k), 0)))@Matrix.Rotation(a, 4, 'Z')
        for n, P in R.items(): P = np.concatenate([P, P[:, :1]], 1)[::2, ::2]; o = grid_surface(f'blk_{k}_{n}', P, mat=g); o.matrix_basis = T; out.append(o)
        h = lathe(f'blk_{k}_head', [(.02, .97), (.14, 1.02), (.15, 1.2), (.10, 1.28)] if k != 'beom' else [(.02, .97), (.15, 1.02), (.16, 1.2), (.34, 1.27), (.02, 1.48)], 20, g); h.matrix_basis = T; out.append(h)
    return out

def probes(W, w=1024):
    """정점마다 아주 작은 삼각형을 하나씩 띄우고 그 하나가 이미지의 한 픽셀이 되게 한다. 모서리마다 중복 계산하지 않아 4배 빠르고, 노멀맵 잡음도 섞이지 않는다."""
    me = W.data; n = len(me.vertices); h = (n+w-1)//w; co = np.empty(n*3, np.float32); no = np.empty(n*3, np.float32); me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', no); co = co.reshape(-1, 3); no = no.reshape(-1, 3)
    up = np.where(np.abs(no[:, 2:3]) < .9, np.array([[0, 0, 1.]]), np.array([[1., 0, 0]])); t = np.cross(up, no); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9); b = np.cross(no, t); c = co+no*.0016; s = .0006
    V = np.stack([c-t*s-b*s*.6, c+t*s-b*s*.6, c+b*s*1.2], 1).reshape(-1, 3).astype(np.float32); m = bpy.data.meshes.new('probes'); m.vertices.add(n*3); m.vertices.foreach_set('co', V.ravel()); m.loops.add(n*3); m.loops.foreach_set('vertex_index', np.arange(n*3, dtype=np.int32)); m.polygons.add(n); m.polygons.foreach_set('loop_start', np.arange(n, dtype=np.int32)*3)
    m.update(calc_edges=True); i = np.arange(n); ctr = np.stack([(i % w)+.5, (i//w)+.5], 1); uv = (ctr[:, None]+np.array([[-.49, -.45], [.49, -.45], [0, .49]])[None])/np.array([w, h]); l = m.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    im = bpy.data.images.new('probe', w, h, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; mt = bpy.data.materials.new('probe'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); o_ = nt.nodes.new('ShaderNodeOutputMaterial'); d = nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (.5, .5, .5, 1); nt.links.new(d.outputs[0], o_.inputs[0]); ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = im; nt.nodes.active = ti; m.materials.append(mt)
    P = bpy.data.objects.new('probes', m); link(P); P.visible_diffuse = P.visible_glossy = P.visible_transmission = P.visible_volume_scatter = P.visible_shadow = P.visible_camera = False; return P, im, n

def bake(W, P, im, n, g, spp):
    sc = bpy.context.scene; sc.cycles.samples = spp; sc.cycles.use_adaptive_sampling = False; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 1; sc.cycles.sample_clamp_indirect = 4; sc.render.use_persistent_data = True; sc.render.bake.margin = 0; sc.render.bake.target = 'IMAGE_TEXTURES'
    group_lights(g); desaturate(g != 'A'); t = time.time(); bpy.ops.object.select_all(action='DESELECT'); P.select_set(True); bpy.context.view_layer.objects.active = P
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES', use_clear=True, margin=0); a = np.empty(im.size[0]*im.size[1]*4, np.float32); im.pixels.foreach_get(a); a = a.reshape(-1, 4)[:n].copy(); a[:, 3] = 1
    me = W.data; at = me.color_attributes.new('L'+g, 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', a.ravel()); print('BAKE', g, round(time.time()-t, 1), 's 평균', a[:, :3].mean(0).round(4), '최대', a[:, :3].max(0).round(2), flush=True)

def smooth_light(o, names=('LA', 'LB', 'LC'), it=2):
    """표본 잡음만 가볍게 눌러 준다(법선이 비슷한 이웃끼리)."""
    me = o.data; n = len(me.vertices); E = np.empty(len(me.edges)*2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); no = np.empty(n*3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); w = np.clip((no[E[:, 0]]*no[E[:, 1]]).sum(1), 0, 1)**8
    for nm in names:
        a = me.color_attributes.get(nm)
        if a is None: continue
        c = np.empty(n*4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4); q = c[:, :3].copy()
        # 다른 물체 속에 파묻혀 새까만 정점은 이웃 값으로 채운다
        lum_ = q.sum(1); s = np.zeros((n, 3)); k = np.zeros(n); np.add.at(s, E[:, 0], q[E[:, 1]]*w[:, None]); np.add.at(s, E[:, 1], q[E[:, 0]]*w[:, None]); np.add.at(k, E[:, 0], w); np.add.at(k, E[:, 1], w); m = s/np.maximum(k, 1e-6)[:, None]; bad = (lum_ < m.sum(1)*.12) & (k > .5); q[bad] = m[bad]*.6
        for _ in range(it): s = q*2.; k = np.full(n, 2.); np.add.at(s, E[:, 0], q[E[:, 1]]*w[:, None]); np.add.at(s, E[:, 1], q[E[:, 0]]*w[:, None]); np.add.at(k, E[:, 0], w); np.add.at(k, E[:, 1], w); q = s/k[:, None]
        c[:, :3] = q; a.data.foreach_set('color', c.ravel())

MOVING = ('pav_lantern_main', 'pav_lantern_eave', 'pav_windbell', 'gar_stonelantern_glow', 'tab_cushion')
GROUPS = ('inner', 'upper', 'yard', 'table', 'far')

def moving(o): return o.name.startswith(MOVING)

def unify(o):
    """합치기 전에 속성 이름·형식을 똑같이 맞춘다: UVMap 하나, Color(코너), 묶음 번호 grp."""
    me = o.data; uv = me.uv_layers.get('UVMap') or (me.uv_layers[0] if me.uv_layers else None)
    if uv is None: uv = me.uv_layers.new(name='UVMap')
    keep = uv.name
    for n in [u.name for u in me.uv_layers if u.name != keep]: me.uv_layers.remove(me.uv_layers[n])
    me.uv_layers[0].name = 'UVMap'; nl = len(me.loops); C = np.ones((nl, 4), np.float32); a = me.color_attributes.get('Color')
    if a is not None:
        c = np.empty(len(a.data)*4, np.float32); a.data.foreach_get('color', c); c = c.reshape(-1, 4); vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); C = c[vi] if a.domain == 'POINT' else c
    for n in [x.name for x in me.color_attributes]: me.color_attributes.remove(me.color_attributes[n])
    for n in [x.name for x in me.attributes if x.name not in ('position', 'UVMap', 'sharp_face', 'sharp_edge', 'material_index', 'custom_normal') and not x.name.startswith('.') and not x.is_internal]:
        try: me.attributes.remove(me.attributes[n])
        except Exception: pass
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', C.ravel()); g = me.attributes.new('grp', 'INT', 'POINT'); g.data.foreach_set('value', np.full(len(me.vertices), GROUPS.index(o['lm'] if o.get('lm', 'none') in GROUPS else 'far'), np.int32))

def main(spp=96, only=None):
    os.makedirs(OUT, exist_ok=True); t0 = time.time(); reset(spp); bpy.context.scene.render.threads_mode = 'FIXED'; bpy.context.scene.render.threads = 4; objs = [o for o in gather() if o.type == 'MESH']; lit_, dyn = [], []
    for o in objs:
        if o.modifiers: apply_mods(o)
        if o.data.users > 1: o.data = o.data.copy()
        (dyn if moving(o) else lit_).append(o)
    g = bpy.data.objects.get('gar_stonelantern_glow'); L.STONE_LANTERN = (g.matrix_world.translation.x, g.matrix_world.translation.y, g.matrix_world.translation.z-1.05) if g else L.STONE_LANTERN
    for o in dyn: o['lm'] = 'none'; o.hide_render = True; o.visible_shadow = False
    blk = blockers()
    for o in lit_:
        if o.get('lm', 'none') in EDGE: refine(o, EDGE[o['lm']])
        unify(o); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    W = join(lit_, 'world'); W['lm'] = 'world'; W.data.validate(); print('굽는 물체', len(lit_), '삼각형', tris([W]), '정점', len(W.data.vertices), '동적', len(dyn), tris(dyn), round(time.time()-t0, 1), 's', flush=True)
    P, im, n = probes(W)
    for g in (only or 'ABC'): bake(W, P, im, n, g, spp)
    bpy.data.objects.remove(P); smooth_light(W); clear_lights(); [bpy.data.objects.remove(o) for o in blk]; desaturate(False); bpy.context.scene['stone'] = list(L.STONE_LANTERN); save_blend(OUT+'baked.blend'); print('끝', round(time.time()-t0, 1), 's', flush=True)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == 'env': import bake_env; bake_env.main()
    else: main(int(a[0]) if a else 96)
