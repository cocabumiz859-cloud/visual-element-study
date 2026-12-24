"""뜰 미리보기: 저장해 둔 조각(.blend)들을 불러와 임시 정자·인물·달·산을 세우고 렌더한다. 대역은 최종 .blend 에 들어가지 않는다.
사용: python garden_preview.py --parts ground,plum --cam main --out main1 [--size 960x540] [--spp 20] [--dof 0|1] [--rig night|studio] [--eye x,y,z --at x,y,z --fov 30]
--cam main|title|port 는 layout 의 카메라, rt|sky|dawn 은 실제 게임(rig.js)의 카메라. --watch 0..4 로 달을 경마다 옮기고, --pav 1 이면 실제 정자를 읽어 온다."""
from garden_util import *
import argparse

L_WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/'
# 실시간 카메라(src/core/rig.js 의 title·sky)와 경마다 옮겨 가는 달(src/stage.js MOONS): 실제 화면과 같은 구도로 확인한다
RT = dict(rt=((-6.0, -13.4, .72), (-1.0, 0.0, 1.10), 40.0), sky=((0.0, -1.70, 1.16), (-.16, .90, 1.12), 48.0), dawn=((-.25, -1.85, 1.18), (.25, .60, .92), 49.0))
WATCH = [(-19, 6.6), (-13, 8.0), (-6.5, 9.2), (1.5, 9.0), (9, 7.4)]; MOON_R = .062

def _m(name, c, r=.6, metal=0., emit=None, es=0.): return mat_tex('_pv_'+name, color=tuple(to_srgb(c)), rough=r, metal=metal, emit=tuple(emit) if emit is not None else None, emit_strength=es)
def _box(s, loc, m, rot=(0, 0, 0), bev=.01): return rounded_box('_pv', *s, bev, 2, m, loc, rot)
def _cyl(r1, r2, h, loc, m, rot=(0, 0, 0), n=32):
    o = lathe('_pv', [(0, -h/2), (r1, -h/2), (r2, h/2), (0, h/2)], n, m); shade(o, 40); o.location = loc; o.rotation_euler = rot; return o
def _sph(r, loc, m, s=(1, 1, 1), n=24):
    a = np.linspace(-np.pi/2, np.pi/2, n//2+1); o = lathe('_pv', [(max(1e-4, r*math.cos(t)), r*math.sin(t)) for t in a], n, m); o.location = loc; o.scale = s; return o

def pavilion():
    wood = _m('wood', (.10, .042, .018), .42); col = _m('col', (.16, .028, .014), .45); dan = _m('dan', (.02, .10, .075), .5); stone = _m('stone', (.16, .155, .15), .85); snow = _m('snow', (.75, .8, .85), .8); hanji = _m('hanji', (1, .8, .5), .8, emit=(1, .75, .46), es=9); blk = _m('blk', (.006, .005, .005), .3); lac = _m('lac', (.015, .010, .010), .12)
    _box((5.1, 5.1, .1), (0, 0, -.05), wood); _box((6.1, 6.1, .45), (0, 0, -.525), stone, bev=.03); _box((5.3, 5.3, .22), (0, 0, -.2), wood)
    for k in range(3): _box((1.5-.1*k, .32, .15), (0, -3.2-.29*(2-k), -.75+.075+.15*k), stone, bev=.02)
    for sx in (-1, 1):
        for sy in (-1, 1): _cyl(.12, .115, 2.4, (sx*2.2, sy*2.2, 1.15), col)
    for s in (-1, 1): _box((4.6, .16, .24), (0, s*2.2, 2.34), dan); _box((.16, 4.6, .24), (s*2.2, 0, 2.34), dan)
    def rail(cx, cy, Ln, rz):
        for i in range(9): t = -Ln/2+Ln*i/8; _box((.05, .05, .46), (cx+math.cos(rz)*t, cy+math.sin(rz)*t, .23), col, (0, 0, rz))
        _box((Ln, .06, .05), (cx, cy, .495), col, (0, 0, rz)); _box((Ln, .05, .05), (cx, cy, .08), col, (0, 0, rz)); _box((Ln, .03, .16), (cx, cy, .19), dan, (0, 0, rz))
    rail(0, 2.42, 4.6, 0); rail(-2.42, 0, 4.6, math.pi/2); rail(2.42, 0, 4.6, math.pi/2)
    n = 24; vs, fs = [], []                                              # 지붕
    for sd in range(4):
        c, s = math.cos(sd*math.pi/2), math.sin(sd*math.pi/2); b = len(vs)
        for j in range(n+1):
            t = j/n; half = L.EAVE_HALF*(1-t)+.12*t
            for i in range(n+1): u = i/n*2-1; z = L.EAVE_Z+(L.ROOF_TOP_Z-L.EAVE_Z)*(t**1.35)+(L.EAVE_CORNER_Z-L.EAVE_Z)*(abs(u)**3)*(1-t)**2; y = -(half+.30*(abs(u)**3)*(1-t)); x = u*half*(1+.085*(abs(u)**3)*(1-t)); vs.append((c*x-s*y, s*x+c*y, z))
        fs += [tuple(b+j*(n+1)+i+k for k in (0, 1, n+2, n+1)) for j in range(n) for i in range(n)]
    o = mesh('_pv_roof', vs, fs, mat=snow); add_mod(o, 'SOLIDIFY', thickness=.18, offset=1); o = mesh('_pv_soffit', [(a, b, z-.05) for a, b, z in vs], fs, mat=dan); add_mod(o, 'SOLIDIFY', thickness=.03, offset=1)
    for i, p in enumerate([(L.MAIN_LANTERN[0], L.MAIN_LANTERN[1], L.MAIN_LANTERN[2])]+L.EAVE_LANTERNS):
        k = 1.45 if i == 0 else 1.; z = p[2]; h1 = _cyl(.11*k, .11*k, .30*k, (p[0], p[1], z), hanji); h1.visible_shadow = False; h1.visible_diffuse = False
        for q in (-1, 1): h2 = _cyl(.12*k, .12*k, .02, (p[0], p[1], z+q*.16*k), blk); h2.visible_shadow = False
    t = lathe('_pv_table', [(0, .30), (.84, .30), (.84, .37), (.80, .372), (0, .365)], 12, lac); shade(t, 30); t.rotation_euler[2] = L.TABLE_FLAT_ROT

def figures():
    robes = [_m('r1', (.50, .46, .38), .7), _m('r2', (.32, .02, .03), .5), _m('r3', (.02, .035, .09), .7)]; masks = [_m('m1', (.32, .12, .045), .35), _m('m2', (.75, .6, .5), .35), _m('m3', (.5, .2, .03), .35)]; blk = _m('blk', (.006, .005, .005), .3); gold = _m('gold', (.8, .5, .15), .3, 1.); sat = _m('sat', (.25, .17, .07), .8); S = 1.27
    for k, nm in enumerate(L.SEATS):
        x, y = L.seat_xy(nm); d = unit(np.array([-x, -y])); _cyl(.40*S, .20*S, .62, (x, y, .38), robes[k]); _sph(.24*S, (x, y, .72), robes[k], (1.1, 1.1, .55)); p = (x+d[0]*.08, y+d[1]*.08, 1.10); _sph(.13*S, p, masks[k], (.88, .85, 1.15))
        if k == 0: _cyl(.27*S, .27*S, .008, (x, y, 1.255), blk); _cyl(.095*S, .08*S, .2, (x, y, 1.355), blk)
        if k == 1: _sph(.15*S, (x, y, 1.17), blk, (1.05, 1.05, .9)); _sph(.05*S, (x, y, 1.36), gold)
        if k == 2: _cyl(.36*S, .01, .24, (x, y, 1.33), sat)

def backdrop(azel=WATCH[1], eye=L.CAMS['main'][0]):
    """달과 먼 산(임시)"""
    moon = _m('moon', (0, 0, 0), 1, emit=to_srgb((.85, .92, 1.)), es=2.2); eye = np.array(eye); o = _sph(400*MOON_R, tuple(eye+np.array(L.azel(*azel))*400), moon, n=48); o.visible_diffuse = False; o.visible_glossy = False; rng = np.random.default_rng(1)
    for q in range(4):
        R = 150+60*q; N = 260; c = np.array((.05+.035*q, .075+.045*q, .13+.06*q)); mm = _m('mt%d' % q, (0, 0, 0), 1, emit=to_srgb(c), es=.55); ph = rng.uniform(0, 9, 8); vs, fs = [], []
        for i in range(N+1):
            az = -110+220*i/N; h = sum((1/(k+1.3))*math.sin(az*.09*(1.7**k)+ph[k]) for k in range(7)); el = 2.2+q*1.1+h*1.25; vs += [tuple(np.array(L.azel(az, -4))*R), tuple(np.array(L.azel(az, el))*R)]
        fs = [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(N)]; o = mesh('_pv_mt', vs, fs, mat=mm, smooth=False); o.visible_diffuse = False; o.visible_shadow = False

def emissive_maps():
    """미리보기에서만: 한지 그림(gar_glow_col)을 발광 색으로 연결(런타임의 emissiveMap 과 같은 효과)"""
    m = bpy.data.materials.get('gar_glow')
    if m:
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 5.; b.inputs['Base Color'].default_value = (0, 0, 0, 1)

def translucent():
    """미리보기에서만: 꽃잎·억새·솔잎에 비쳐 드는 빛. 런타임에서는 면을 달 쪽으로 감아 둔 덕에 정점 조명이 이 빛을 담는다(garden_util.toward)."""
    for n, k in (('gar_petal', .6), ('gar_reed', .4)):
        m = bpy.data.materials.get(n)
        if not m: continue
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; o = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); t = nt.nodes.new('ShaderNodeBsdfTranslucent'); x = nt.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = k; s = b.inputs['Base Color'].links
        if s: nt.links.new(s[0].from_socket, t.inputs['Color'])
        nt.links.new(b.outputs[0], x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs['Surface'])

def cull():
    """미리보기에서만: 양면이 아닌 재질의 뒷면을 투명하게 만든다. 런타임은 뒷면을 그리지 않으므로 뚫려 보일 자리가 그대로 드러난다."""
    for m in bpy.data.materials:
        if not m.name.startswith('gar_') or not m.use_nodes or json.loads(m.get('params', '{}')).get('double'): continue
        nt = m.node_tree; o = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); s = o.inputs['Surface'].links[0].from_socket; g = nt.nodes.new('ShaderNodeNewGeometry'); t = nt.nodes.new('ShaderNodeBsdfTransparent'); x = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(g.outputs['Backfacing'], x.inputs[0]); nt.links.new(s, x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs['Surface'])

def glow_light(on=1.):
    """석등 안 불빛(런타임에서 점광원으로 둘 것)"""
    g = bpy.data.objects.get('gar_stonelantern_glow')
    if g: x, y, z = g.location; light('POINT', (x, y, z), 42*on, WARM, .08, name='slant'); g.visible_shadow = False

def main():
    a = argparse.ArgumentParser(); a.add_argument('--parts', default='ground'); a.add_argument('--cam', default='main'); a.add_argument('--out', default='p'); a.add_argument('--size', default='960x540'); a.add_argument('--spp', type=int, default=20); a.add_argument('--dof', type=int, default=0); a.add_argument('--rig', default='night'); a.add_argument('--eye'); a.add_argument('--at'); a.add_argument('--fov', type=float, default=30); a.add_argument('--stand', type=int, default=1); a.add_argument('--exp', type=float, default=.6); a.add_argument('--crop'); a.add_argument('--moon', type=float, default=1.); a.add_argument('--blend'); a.add_argument('--pav', type=int, default=0); a.add_argument('--watch', type=int, default=1); a.add_argument('--trans', type=int, default=1); a.add_argument('--moonpos'); a.add_argument('--cull', type=int, default=0); g = a.parse_args()
    vec = lambda s: tuple(map(float, s.split(',')))
    w, h = map(int, g.size.split('x')); sc = reset(g.spp, w, h, exposure=g.exp)
    if g.blend:
        with bpy.data.libraries.load(g.blend, link=False) as (x, y): y.objects = list(x.objects)
        for o in y.objects: link(o)
    else:
        for p in g.parts.split(','):
            if os.path.exists(PARTS+p+'.blend'): load_part(p)
            else: print('없음', p)
    if g.stand:
        pv = L_WORK+'pavilion/pavilion.blend'
        if g.pav and os.path.exists(pv):                       # 다른 담당이 만든 실제 정자를 읽기 전용으로 불러와 구도를 확인
            with bpy.data.libraries.load(pv, link=False) as (x, y): y.objects = list(x.objects)
            for o in y.objects:
                if o: link(o)
        else: pavilion()
        figures(); backdrop(vec(g.moonpos) if g.moonpos else (4.5, 13) if g.cam == 'rt' else WATCH[g.watch], vec(g.eye) if g.eye else RT[g.cam][0] if g.cam in RT else L.CAMS[g.cam][0])
    if g.rig == 'night': night_rig(moon=g.moon, fires=.5 if g.stand else 0); glow_light()
    emissive_maps()
    if g.trans: translucent()
    if g.cull: cull()
    if g.rig == 'studio': studio_rig(vec(g.at), np.linalg.norm(np.subtract(vec(g.eye), vec(g.at)))*.8, 60, .5)
    if g.eye: c = camera(vec(g.eye), vec(g.at), g.fov)
    elif g.cam in RT: c = camera(*RT[g.cam], name='cam_'+g.cam)
    else: c = preset_cam(g.cam)
    if g.dof: c.data.dof.use_dof = True; c.data.dof.focus_distance = 2.5; c.data.dof.aperture_fstop = 4.0
    if g.crop: x0, y0, x1, y1 = vec(g.crop); r = sc.render; r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, 1-y1, 1-y0
    render(PRE+g.out+'.png', c)

if __name__ == '__main__': main()
