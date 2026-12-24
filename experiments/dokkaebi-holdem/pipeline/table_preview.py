"""상 모듈 미리보기: 대역(바닥·기둥·난간·도깨비·카드)과 카메라, 미리보기용으로만 쓰는 박막 자개·금박 셰이더.
여기서 만든 것은 .blend 에 저장하지 않는다."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import bpy
from mathutils import Vector, Matrix
import table_rim as R
from table_cache import TEX, PRE


def plain(name, color, rough=.6, metal=0., emit=None, estr=0.):
    m = bpy.data.materials.new('pv_'+name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = estr
    return m


def cyl(r, h, loc, m, segs=24, r2=None): return _at(lathe('pv_cyl', [(0, 0), (r, 0), (r if r2 is None else r2, h), (0, h)], segs, m), loc)
def _at(o, loc, rot=(0, 0, 0)): o.location = loc; o.rotation_euler = rot; return o


def stand_ins(cards=True, spirits=True, roof=True, base=True):
    """내가 맡지 않은 것들의 대역."""
    wood = plain('floor', (.105, .046, .020), .38); col = plain('col', (.17, .026, .013), .42); dan = plain('dan', (.03, .105, .08), .55); snow = plain('snow', (.62, .68, .80), .8); stone = plain('stone', (.16, .16, .17), .85); mt = plain('mt', (0, 0, 0), 1, emit=(.05, .085, .16), estr=.5); hanji = plain('hanji', (1, .8, .5), .8, emit=(1, .50, .17), estr=9); blk = plain('blk', (.006, .005, .005), .3)
    for i in range(16 if base else 0): rounded_box('pv_floor', .316, 5.1, .06, .004, 1, wood, (-2.42+i*.322, 0, -.031))
    rounded_box('pv_base', 6.1, 6.1, .45, .02, 1, stone, (0, 0, -.52)); rounded_box('pv_gnd', 90, 90, .1, 0, 1, snow, (0, 20, -.80))
    for x in ((-1, 1) if base else ()):
        for y in (-1, 1): cyl(L.COL_R, L.COL_TOP, (x*L.COL_XY, y*L.COL_XY, 0), col)
    def rail(cx, cy, n, along):
        for i in range(n): t = -2.1+4.2*i/(n-1); rounded_box('pv_post', .05, .05, .48, .006, 1, col, (cx+(t if along else 0), cy+(0 if along else t), .24))
        for z, s in ((.50, .035), (.40, .02), (.09, .025)): o = lathe('pv_rl', [(0, 0), (s, 0), (s, 4.4), (0, 4.4)], 12, col); _at(o, (cx-(2.2 if along else 0), cy+(0 if along else 2.2), z), (0, math.pi/2, 0) if along else (math.pi/2, 0, 0))
        rounded_box('pv_pan', 4.3 if along else .03, .03 if along else 4.3, .17, 0, 1, dan, (cx, cy, .20))
    if base: rail(0, L.RAIL_XY, 11, True); rail(-L.RAIL_XY, 0, 11, False); rail(L.RAIL_XY, 0, 11, False)
    if roof:
        for s in (-1, 1): rounded_box('pv_beam', 4.6, .16, .22, .01, 1, dan, (0, s*2.2, 2.33)); rounded_box('pv_beam', .16, 4.6, .22, .01, 1, dan, (s*2.2, 0, 2.33))
        mesh('pv_roof', [(-3.6, -3.6, 2.66), (3.6, -3.6, 2.66), (3.6, 3.6, 2.66), (-3.6, 3.6, 2.66), (0, 0, 4.5)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat=dan, smooth=False)
        for i in range(-10, 11): rounded_box('pv_raft', .07, 7.0, .07, .01, 1, col, (i*.34, 0, 2.60+.0)) if abs(i) > 5 else None
    def lant(p, s, e=1): x, y, z = p; o = cyl(.105*s, .26*s, (x, y, z-.02), hanji); cyl(.115*s, .016, (x, y, z+.24*s), blk); cyl(.115*s, .016, (x, y, z-.03), blk); o.visible_shadow = False; return o
    if base: lant((L.MAIN_LANTERN[0], L.MAIN_LANTERN[1], L.MAIN_LANTERN[2]+.10), 1.35)
    for p in (L.EAVE_LANTERNS if base else ()): lant((p[0], p[1], p[2]+.09), 1.0)
    rng = np.random.default_rng(1); az = np.radians(np.linspace(-80, 80, 161)); h = 60+18*np.sin(az*9)+9*np.sin(az*23+1); V = np.vstack([np.stack([np.sin(az)*400, np.cos(az)*400, np.full(161, -5.)], -1), np.stack([np.sin(az)*400, np.cos(az)*400, h], -1)*[1, 1, .55]]); mesh('pv_mt', V, [(i, i+1, i+162, i+161) for i in range(160)], mat=mt, smooth=False)
    if spirits:
        for k, c in (('yangban', (.55, .50, .42)), ('gaksi', (.34, .022, .030)), ('beom', (.022, .036, .10))):
            x, y = L.seat_xy(k); o = lathe('pv_robe', [(0, .06), (.50, .06), (.49, .13), (.43, .30), (.33, .52), (.27, .66), (.30, .72), (.27, .80), (.14, .87), (0, .89)], 40, plain('robe_'+k, c, .75)); _at(o, (x, y, 0)); m = lathe('pv_mask', [(0, -.16), (.07, -.13), (.115, -.05), (.125, .03), (.10, .12), (0, .16)], 24, plain('mask_'+k, (.40, .17, .06) if k != 'gaksi' else (.75, .6, .5), .35)); _at(m, (x*.95, y*.95, L.MASK_Z))
    if cards:
        cd = plain('card', (.80, .76, .66), .5); CW, CH = .128, .179; gold = plain('gold', (.72, .45, .14), .32, 1); bk = plain('cback', (.05, .012, .012), .4)
        for i in range(5): _at(rounded_box('pv_card', CW, CH, .0015, .0004, 1, cd), ((i-2)*(CW+.014), .10, .47), (math.radians(38), 0, 0))
        for i in range(2): _at(rounded_box('pv_card', CW, CH, .0015, .0004, 1, cd), (-.07+.14*i, -.66, .52), (math.radians(56), 0, math.radians(5-10*i)))
        r = np.random.default_rng(2)
        for x, y, n in ((.36, -.46, 9), (.43, -.42, 6), (-.02, .26, 7), (.05, .29, 4), (-.55, .24, 9), (.56, .25, 11), (.10, .52, 8)):
            for j in range(n): cyl(.028, .0056, (x+r.normal(0, .0008), y+r.normal(0, .0008), L.TABLE_Z+.0062*j), gold, 28)


WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/'
def real_context(spirits=True, cards=True):
    """다른 담당이 이미 만든 정자와 도깨비를 읽기 전용으로 불러와 배경 대역으로 쓴다(저장하지 않는다)."""
    keep = ('pav_floor', 'pav_column', 'pav_railing', 'pav_frame', 'pav_eaveboard', 'pav_lantern_main', 'pav_lantern_eave')
    with bpy.data.libraries.load(WORK+'pavilion/pavilion.blend', link=False) as (src, dst): dst.objects = [n for n in src.objects if n in keep]
    for o in dst.objects:
        link(o)
        if 'lantern' in o.name: o.visible_shadow = False
    stand_ins(cards=cards, spirits=False, roof=True, base=False)
    if spirits:
        def mt(n):
            d = 'masks/tex/' if n.startswith('mask') else 'chars/tex/'; f = lambda k: (lambda p: p if os.path.exists(p) else None)(WORK+d+f'{n}_{k}.png'); c, nn, r = f('col'), f('nrm'), f('orm')
            if not c: return plain(n, (.03, .02, .015), .7)
            return mat_tex('ctx_'+n, col=c, nrm=nn, orm=r, rough=.7, double=True)
        for k, a in L.SEATS.items():
            old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=WORK+f'chars/char_{k}.glb')
            for o in set(bpy.data.objects)-old:
                if o.type != 'MESH': continue
                th = math.radians(a-90); x, y = L.seat_xy(k); piv = Vector((0, .02, .88)) if o.name.split('_')[1][:4] in ('hat', 'mask', 'mane') else Vector((0, 0, 0)); o.parent = None; o.matrix_world = Matrix.Translation((x, y, 0))@Matrix.Rotation(th, 4, 'Z')@Matrix.Translation(piv)
                for i, m in enumerate(o.data.materials): o.data.materials[i] = mt(m.name.split('.')[0])


# ───────────────────────── 미리보기 셰이더 ─────────────────────────
def _new(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items(): setattr(n, k, v)
    return n


def fancy_rim(m, glow_panel=None):
    """박막 간섭 자개 + 옻칠 코트 근사(런타임 셰이더의 대역)."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; K = nt.links.new
    t = _new(nt, 'ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX+'tab_rim_pearl.png', check_existing=True); t.image.colorspace_settings.name = 'Non-Color'; s = _new(nt, 'ShaderNodeSeparateColor'); K(t.outputs[0], s.inputs[0])
    mul = _new(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); K(s.outputs[1], mul.inputs[0]); mul.inputs[1].default_value = 230; mul.inputs[2].default_value = 330; tf = _new(nt, 'ShaderNodeMath', operation='MULTIPLY'); K(mul.outputs[0], tf.inputs[0]); K(s.outputs[0], tf.inputs[1]); K(tf.outputs[0], b.inputs['Thin Film Thickness']); b.inputs['Thin Film IOR'].default_value = 1.56
    # 자개 밑면은 은백의 반금속처럼
    met = b.inputs['Metallic'].links[0].from_socket; mm = _new(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); K(s.outputs[0], mm.inputs[0]); mm.inputs[1].default_value = .62; K(met, mm.inputs[2]); mm.use_clamp = True; K(mm.outputs[0], b.inputs['Metallic'])
    col = b.inputs['Base Color'].links[0].from_socket; mx = _new(nt, 'ShaderNodeMix', data_type='RGBA'); f = _new(nt, 'ShaderNodeMath', operation='MULTIPLY'); K(s.outputs[0], f.inputs[0]); f.inputs[1].default_value = .62; K(f.outputs[0], mx.inputs[0]); K(col, mx.inputs[6]); mx.inputs[7].default_value = (.80, .80, .76, 1); dk = _new(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); dk.inputs[0].default_value = 1; K(mx.outputs[2], dk.inputs[6]); inv = _new(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); K(s.outputs[2], inv.inputs[0]); inv.inputs[1].default_value = .72; inv.inputs[2].default_value = .28; K(inv.outputs[0], dk.inputs[7]); K(dk.outputs[2], b.inputs['Base Color'])
    b.inputs['Coat Weight'].default_value = 1; b.inputs['Coat Roughness'].default_value = .035; b.inputs['Coat IOR'].default_value = 1.5
    if glow_panel is not None:
        g = _new(nt, 'ShaderNodeTexImage'); g.image = bpy.data.images.load(TEX+'tab_rim_glow.png', check_existing=True); g.image.colorspace_settings.name = 'Non-Color'; uv = _new(nt, 'ShaderNodeUVMap'); sp = _new(nt, 'ShaderNodeSeparateXYZ'); K(uv.outputs[0], sp.inputs[0]); c = (R.panel_angle(glow_panel)/(2*math.pi)) % 1; cmpn = _new(nt, 'ShaderNodeMath', operation='COMPARE'); K(sp.outputs[0], cmpn.inputs[0]); cmpn.inputs[1].default_value = c; cmpn.inputs[2].default_value = 1/24; q = _new(nt, 'ShaderNodeMath', operation='MULTIPLY'); K(cmpn.outputs[0], q.inputs[0]); K(g.outputs[0], q.inputs[1]); q2 = _new(nt, 'ShaderNodeMath', operation='MULTIPLY'); K(q.outputs[0], q2.inputs[0]); q2.inputs[1].default_value = 3.2; K(q2.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = (.35, .85, 1, 1)


GOLD = (.90, .64, .285, 1)
def fancy_cloth(m, tile=10, px_edge=1.2):
    """부호거리장 금박을 얹은 공단. px_edge: 가장자리 부드러움(2048 기준 px)."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; K = nt.links.new; uv = _new(nt, 'ShaderNodeUVMap'); mp = _new(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (tile, tile, 1); K(uv.outputs[0], mp.inputs[0])
    for n in list(nt.nodes):
        if n.type == 'TEX_IMAGE': K(mp.outputs[0], n.inputs[0])
    t = _new(nt, 'ShaderNodeTexImage', interpolation='Linear'); t.image = bpy.data.images.load(TEX+'tab_cloth_gold.png', check_existing=True); t.image.colorspace_settings.name = 'Non-Color'; K(uv.outputs[0], t.inputs[0]); s = _new(nt, 'ShaderNodeSeparateColor'); K(t.outputs[0], s.inputs[0]); e = px_edge/32
    def cov(sock, amp):
        r = _new(nt, 'ShaderNodeMapRange'); r.clamp = True; K(sock, r.inputs[0]); r.inputs[1].default_value = .5-e/2; r.inputs[2].default_value = .5+e/2; r.inputs[3].default_value = 0; r.inputs[4].default_value = amp; return r.outputs[0]
    mxn = lambda a, c: (lambda n: (K(a, n.inputs[0]), K(c, n.inputs[1]), n.outputs[0])[2])(_new(nt, 'ShaderNodeMath', operation='MAXIMUM')); g = mxn(mxn(cov(s.outputs[0], .85), cov(s.outputs[1], 1.)), cov(s.outputs[2], .95))
    lf = _new(nt, 'ShaderNodeTexImage'); lf.image = bpy.data.images.load(TEX+'tab_cloth_leaf.png', check_existing=True); lf.image.colorspace_settings.name = 'Non-Color'; mp2 = _new(nt, 'ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (14, 14, 1); K(uv.outputs[0], mp2.inputs[0]); K(mp2.outputs[0], lf.inputs[0]); ls = _new(nt, 'ShaderNodeSeparateColor'); K(lf.outputs[0], ls.inputs[0])
    gm = _new(nt, 'ShaderNodeMath', operation='MULTIPLY'); K(g, gm.inputs[0]); K(ls.outputs[0], gm.inputs[1]); gg = gm.outputs[0]
    def mix(sock, target, data='FLOAT'):
        src = b.inputs[sock].links[0].from_socket if b.inputs[sock].links else None; n = _new(nt, 'ShaderNodeMix', data_type=data); K(gg, n.inputs[0]); i0, i1, o = (6, 7, 2) if data == 'RGBA' else (2, 3, 0)
        if src: K(src, n.inputs[i0])
        else: n.inputs[i0].default_value = b.inputs[sock].default_value
        if hasattr(target, 'links'): K(target, n.inputs[i1])
        else: n.inputs[i1].default_value = target
        K(n.outputs[o], b.inputs[sock])
    mix('Base Color', GOLD, 'RGBA'); mix('Metallic', .88); mix('Roughness', ls.outputs[1]); b.inputs['Sheen Weight'].default_value = .25; b.inputs['Sheen Roughness'].default_value = .4; b.inputs['Sheen Tint'].default_value = (.35, .5, 1, 1)


CLOSE = {   # 이름: (위치, 바라보는 곳, 세로 화각, 너비, 높이)
    'graze': ((-.93, .02, .56), (-.30, .93, .335), 34, 960, 540),
    'hero_n': ((.0, .30, .78), (0, .735, .365), 32, 960, 540),
    'hero_w': ((-.42, -.30, .62), (-.76, .10, .365), 34, 960, 540),
    'top': ((0, 0, 3.6), (0, 0.0001, 0), 28.5, 900, 900),
    'dipper': ((-.03, -.62, .80), (-.02, -.06, .36), 34, 960, 540),
    'seam': ((.74, -.02, 1.05), (.74, -.0199, .37), 24, 900, 900),
    'glyph': ((.0, .28, .70), (0, .745, .365), 20, 960, 540),
    'shoulder': ((.62, -1.55, 1.02), (.05, .25, .36), 40, 960, 540),
    'gapL': ((0.0, -1.86, 1.24), (-.90, 1.95, .42), 13, 800, 640),
    'gapR': ((0.0, -1.86, 1.24), (.90, 1.95, .42), 13, 800, 640),
    'side': ((-1.65, -1.45, .55), (-.10, 0, .20), 34, 960, 540),
}
def shot(name, spp=24, scale=1., tag='', exposure=None):
    if name in CLOSE: loc, tgt, fov, w, h = CLOSE[name]; c = camera(loc, tgt, fov, 'cam_'+name)
    else: c = preset_cam(name); w, h = (960, 540) if name != 'port' else (390, 844)
    if name in ('top', 'seam'): c.rotation_euler = (0, 0, 0)
    render(PRE+f'{tag}{name}.png', c, int(w*scale), int(h*scale), spp, exposure)
