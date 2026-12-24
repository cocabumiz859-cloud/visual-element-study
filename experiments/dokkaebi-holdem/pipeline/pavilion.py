"""월하정(月下亭) — 한 칸짜리 사모정. `python pavilion.py` 로 텍스처부터 .blend 까지 처음부터 다시 만든다.
  python pavilion.py                 전체 생성 + pavilion.blend 저장 + 검수 렌더
  python pavilion.py --parts wood,roof --shots title,eave --size 960x540 --spp 24   부분 생성/검수(저장 안 함)
부품: wood(가구) base(기단·마루·기둥·난간) roof(지붕·눈·고드름) lamp(등·현판·풍경)"""
import argparse, json, math, os, sys, time
import numpy as np
import bpy
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, layout as L
import pavilion_tex as T

WORK = T.WORK; PREV = f'{WORK}/preview'


def emit_image(m, path, strength):
    """발광 텍스처를 붙인다(kit.mat_tex 에는 단색 발광만 있어서). 런타임은 <재질>_emit.png 를 emissiveMap 으로 쓴다."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = K._img(path, False); t.name = 'emit'; nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    d = json.loads(m['tex']); d['emit'] = path; m['tex'] = json.dumps(d); p = json.loads(m['params']); p['emit_strength'] = strength; m['params'] = json.dumps(p); return m


def materials():
    t = lambda n: dict(col=f'{T.TEX}/{n}_col.png', nrm=f'{T.TEX}/{n}_nrm.png', orm=f'{T.TEX}/{n}_orm.png'); M = K.mat_tex
    m = dict(
        dan=M('pav_dancheong', **t('pav_dancheong'), vc=True), rail=M('pav_rail', **t('pav_rail'), vc=True), column=M('pav_column', **t('pav_column'), vc=True), floor=M('pav_floor', **t('pav_floor'), vc=True, coat=.25, coat_rough=.22),
        granite=M('pav_granite', **t('pav_granite'), vc=True), giwa=M('pav_giwa', **t('pav_giwa'), vc=True), maksae=M('pav_maksae', **t('pav_maksae'), vc=True), snow=M('pav_snow', **t('pav_snow'), vc=True), dust=M('pav_snowdust', **t('pav_snowdust'), alpha=True), dust_st=M('pav_snowdust_st', **t('pav_snowdust_st'), alpha=True),
        brass=M('pav_brass', **t('pav_brass'), vc=True), lacquer=M('pav_lacquer', **t('pav_lacquer'), vc=True, coat=.3, coat_rough=.25), tassel=M('pav_tassel', **t('pav_tassel'), vc=True, sheen=.3), ice=M('pav_ice', **t('pav_ice'), vc=True, alpha=True),
        straw=M('pav_straw', **t('pav_straw'), vc=True), plaque=emit_image(M('pav_plaque', **t('pav_plaque'), vc=True), f'{T.TEX}/pav_plaque_emit.png', .22))
    m['hanji'] = emit_image(M('pav_hanji', **t('pav_hanji'), vc=False), f'{T.TEX}/pav_hanji_emit.png', 1.5); m['silk'] = emit_image(M('pav_silk', **t('pav_silk'), vc=False), f'{T.TEX}/pav_silk_emit.png', 1.45); return m


def build(parts=('wood', 'base', 'roof', 'lamp')):
    """현재 씬에 정자를 만들고 오브젝트 목록을 돌려준다."""
    m = materials(); out = []
    for p in parts:
        t = time.time(); mod = __import__(f'pavilion_{p}'); o = mod.build(m); out += o; print('PART', p, {x.name: K.tris([x]) for x in o}, round(time.time()-t, 1), 's', flush=True)
    return out


# ───────────────────────── 검수용 대역(저장하지 않는다) ─────────────────────────
def instances(objs):
    """청사초롱·풍경을 나머지 자리에 인스턴스로 놓는다(런타임이 할 일을 미리보기에서 흉내). 저장하지 않는다."""
    for o in objs:
        if 'lantern' in o.name: o.visible_shadow = False   # 등불(점광원)이 등 안에 있으므로 자기 그림자는 끈다
        if 'hooks' in o:
            h = list(o['hooks'])
            for i in range(3, len(h), 3): n = K.dup(o, loc=h[i:i+3], rot=(0, 0, (math.atan2(h[i+1], h[i])+math.pi/4) if 'bell' in o.name else .3*i)); n.name = 'zz_inst'


def standins(parts, ground=True, robes=True, sky=True):
    """남의 구역 대역: 눈밭, 언 연못, 상, 옷 세 벌, 먼 산. 만들지 않은 내 부품도 단순한 것으로 메운다."""
    S = []; C = lambda n, c, r=.7, **k: K.mat_tex('zz_'+n, color=c, rough=r, **k); snow = C('snow', (.80, .84, .90)); red = C('red', (.43, .165, .11), .5); wood = C('wood', (.42, .25, .14), .4)
    if ground:
        o = K.rounded_box('zz_ground', 160, 160, .2, 0, 1, snow, (0, 0, L.GROUND_Z-.1)); S.append(o)
        p = K.lathe('zz_pond', [(0, 0), (1, 0)], 64, C('ice', (.10, .16, .24), .06)); p.scale = (L.POND_R[0], L.POND_R[1], 1); p.location = (*L.POND_C, L.GROUND_Z+.004); S.append(p)
    if 'base' not in parts:
        S += [K.rounded_box('zz_floor', 5.1, 5.1, .1, .01, 2, wood, (0, 0, -.05)), K.rounded_box('zz_base', 6.1, 6.1, .45, .02, 2, C('stone', (.45, .45, .44)), (0, 0, -.525))]
        for sx in (-1, 1):
            for sy in (-1, 1): c = K.lathe('zz_col', [(.12, 0), (.11, 2.44)], 24, red); c.location = (sx*L.COL_XY, sy*L.COL_XY, 0); S.append(c)
    if robes:
        t = K.lathe('zz_table', [(0, .02), (.55, .02), (.6, .3), (.84, .33), (.84, .37), (0, .37)], 12, C('lac', (.05, .03, .03), .15)); S.append(t); cols = {'yangban': (.80, .76, .68), 'gaksi': (.65, .16, .20), 'beom': (.10, .14, .28)}
        for k in L.SEATS: x, y = L.seat_xy(k); o = K.lathe('zz_robe', [(.50, 0), (.42, .3), (.30, .62), (.28, .76), (.12, .88), (.05, .90)], 28, C('rb_'+k, cols[k], .8, sheen=.4)); o.location = (x, y, 0); S.append(o); h = K.lathe('zz_head', [(0, -.16), (.10, -.10), (.13, 0), (.10, .12), (0, .16)], 24, C('mask', (.75, .55, .40), .4)); h.location = (x*.94, y*.94, L.MASK_Z); S.append(h)
    if sky:
        rng = np.random.default_rng(1); vs, fs = [], []; m = K.mat_tex('zz_mt', color=(0, 0, 0), rough=1, emit=K.hexc('#24406b'), emit_strength=.55); N = 160; ph = rng.uniform(0, 9, 8)
        for i in range(N+1):
            az = -180+360*i/N; h = sum((1/(q+1.3))*math.sin(math.radians(az)*(3+2*q)+ph[q]) for q in range(7)); vs += [tuple(Vector(L.azel(az, -3))*200), tuple(Vector(L.azel(az, 3.4+h*1.4))*200)]
        fs = [(2*i, 2*i+2, 2*i+3, 2*i+1) for i in range(N)]; S.append(K.mesh('zz_mount', vs, fs, mat=m, smooth=False)); o = K.lathe('zz_moon', [(0, -16), (11, -11), (16, 0), (11, 11), (0, 16)], 32, K.mat_tex('zz_moon', color=(0, 0, 0), emit=(.9, .95, 1), emit_strength=2.2)); o.location = Vector(L.azel(*L.MOON_VISIBLE_AZEL))*400; S.append(o)
    return S


SHOTS = {   # 이름: (위치, 목표, 화각, 비율)
    'main': None, 'title': None, 'port': None,
    'look': ((0, -1.75, 1.25), (0, .9, 2.75), 62, 16/9),
    'look2': ((-.9, -1.2, 1.1), (1.9, 2.0, 2.65), 48, 16/9),
    'under': ((-4.9, -4.9, .9), (-2.4, -2.4, 2.75), 40, 16/9),
    'corner': ((-5.6, -4.4, 1.9), (-3.0, -2.9, 2.85), 32, 16/9),
    'eave': ((-1.6, -5.4, 2.75), (-.9, -3.4, 2.78), 30, 16/9),
    'coltop': ((-1.2, .9, 1.5), (-2.2, 2.2, 2.30), 36, 16/9),
    'rail': ((-.2, .9, .95), (-1.0, 2.45, .28), 36, 16/9),
    'railout': ((-4.6, -.6, .55), (-2.5, .4, .25), 36, 16/9),
    'colmid': ((-1.15, .55, 1.25), (-2.1, 2.2, 1.12), 34, 16/9),
    'railend': ((-3.6, -3.9, .75), (-2.45, -2.35, .25), 30, 16/9),
    'ridge': ((-5.6, -7.2, 3.1), (-3.3, -3.3, 3.2), 24, 16/9),
    'floor': ((-.2, .6, .9), (-1.25, 1.85, .0), 40, 16/9),
    'lamp': ((-.55, -.9, 1.75), (0, .10, 2.05), 32, 16/9),
    'silk': ((-.75, 1.2, 1.55), (-1.30, 2.36, 1.76), 26, 16/9),
    'plaque': ((-1.2, -5.0, 1.5), (0, -2.35, 2.42), 24, 16/9),
    'steps': ((-1.7, -5.6, .55), (0, -2.95, -.32), 32, 16/9),
    'shoes': ((-.55, -3.75, .25), (0, -2.78, -.14), 24, 16/9),
    'roof': ((-7.5, -7.5, 4.6), (-.4, -.4, 3.4), 34, 16/9),
    'hip': ((-4.6, -4.0, 4.4), (-1.6, -1.6, 3.9), 34, 16/9),
    'bell': ((-4.9, -4.5, 2.5), (-3.75, -3.75, 2.75), 22, 16/9),
    'title2': ((-3.4, -9.2, .35), (-.2, 0, 1.75), 38, 16/9),
}


def shot(name, w=960, h=540, spp=24, exposure=None, tag='', crop=None):
    if name in L.CAMS:
        cam = K.preset_cam(name)
        if name == 'port': w, h = int(h*9/19.5*1.5), int(h*1.5)
    else: loc, tgt, fov, _ = SHOTS[name]; cam = K.camera(loc, tgt, fov, 'cam_'+name)
    r = bpy.context.scene.render; r.use_border = r.use_crop_to_border = bool(crop)
    if crop: r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = crop[0], crop[2], 1-crop[3], 1-crop[1]
    K.render(f'{PREV}/{tag}{name}.png', cam, w, h, spp, exposure)


def check_faces(objs):
    """뒤집힌 면 검사용: 앞면은 법선 음영 회색, 뒷면은 새빨강. 조명과 무관하게 순수 발광으로만 본다."""
    m = bpy.data.materials.new('chk'); m.use_nodes = True; nt = m.node_tree; N, C = nt.nodes.new, nt.links.new; g = N('ShaderNodeNewGeometry'); d = N('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = (-.35, -.55, .75); C(g.outputs['Normal'], d.inputs[0])
    r = N('ShaderNodeMapRange'); r.inputs[1].default_value = -1; r.inputs[2].default_value = 1; r.inputs[3].default_value = .02; r.inputs[4].default_value = .55; C(d.outputs['Value'], r.inputs[0]); mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[7].default_value = (1, 0, 0, 1); C(g.outputs['Backfacing'], mx.inputs[0]); C(r.outputs[0], mx.inputs[6]); e = N('ShaderNodeEmission'); C(mx.outputs[2], e.inputs['Color']); C(e.outputs[0], nt.nodes['Material Output'].inputs['Surface']); bpy.context.scene.cycles.max_bounces = 0
    for o in objs+[o for o in bpy.data.objects if o.name.startswith('zz_inst')]:
        for i in range(len(o.data.materials)): o.data.materials[i] = m


def main():
    a = argparse.ArgumentParser(); a.add_argument('--parts', default='wood,base,roof,lamp'); a.add_argument('--shots', default=''); a.add_argument('--size', default='960x540'); a.add_argument('--spp', type=int, default=24); a.add_argument('--tag', default=''); a.add_argument('--studio', action='store_true'); a.add_argument('--check', action='store_true'); a.add_argument('--exposure', type=float); a.add_argument('--save', action='store_true'); a.add_argument('--norobe', action='store_true'); a.add_argument('--tex', default=''); a.add_argument('--load', action='store_true'); a.add_argument('--crop', default='', help='x0,y0,x1,y1 (0..1, 왼쪽 위 원점)'); a.add_argument('--fires', type=float, default=0.); q = a.parse_args(); full = len(sys.argv) == 1
    os.makedirs(PREV, exist_ok=True); w, h = map(int, q.size.split('x')); T.ensure(q.tex.split(',') if q.tex else None); K.reset(q.spp, w, h); parts = [p for p in q.parts.split(',') if p]
    if q.load:
        with bpy.data.libraries.load(f'{WORK}/pavilion.blend') as (src, dst): dst.objects = src.objects
        objs = [K.link(o) for o in dst.objects if o and not o.name.startswith('zz_')]
    else: objs = build(parts)
    print('TRIS', K.tris(objs), flush=True)
    if full or q.save: K.save_blend(f'{WORK}/pavilion.blend')
    shots = q.shots.split(',') if q.shots else (['title', 'main', 'look', 'rail', 'floor', 'coltop', 'eave', 'lamp', 'plaque'] if full else [])
    if not shots: return
    standins(parts, robes=not q.norobe); instances(objs)
    if q.check: check_faces(objs)
    if q.studio: K.studio_rig((0, 0, 1), 9, 60, .9)
    else: K.night_rig(fires=q.fires)
    for s in shots: shot(s, w, h, q.spp, q.exposure, q.tag, [float(c) for c in q.crop.split(',')] if q.crop else None)


if __name__ == '__main__': main()
