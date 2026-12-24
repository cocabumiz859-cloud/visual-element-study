"""구운 씬(baked.blend) → scene_*.png(메시) + 재질 텍스처(webp) + manifest 조각. 정적 메시는 재질·방향별로 묶고, 흔들리는 것은 매다는 점을 원점으로 따로 낸다."""
from kit import *
import layout as L, pack
from PIL import Image
WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); Image.MAX_IMAGE_PIXELS = None
EXTRA = ('emit', 'pearl', 'glow', 'gold', 'leaf', 'mask')
RAW = {'tab_rim': ('col', 'nrm', 'orm', 'pearl', 'glow'), 'tab_cloth': ('col', 'nrm', 'orm', 'gold', 'leaf'), 'gar_ice': ('nrm', 'mask')}   # 전용 셰이더가 채널을 직접 읽는 것들
CAP = {'tab_rim': 8192, 'tab_cloth': 2048, 'tab_body': 2048, **{k: 512 for k in ('gar_onggi', 'gar_tile', 'gar_oldwood', 'gar_needle', 'gar_reed', 'gar_lattice', 'pav_straw', 'pav_brass', 'pav_lacquer', 'pav_ice', 'tab_brass', 'tab_bronze', 'tab_misc', 'tab_wing', 'tab_celadon', 'tab_club', 'tab_juchil')}, 'gar_glow': 128, 'gar_petal': 256, 'pav_tassel': 256}
CAP_MAP = {**{(k, m): 2048 for k in ('pav_dancheong', 'pav_floor') for m in ('col', 'nr')}, ('pav_column', 'col'): 2048, ('pav_rail', 'col'): 2048, ('tab_rim', 'col'): 4096, ('tab_rim', 'orm'): 4096, ('tab_rim', 'glow'): 4096, ('pav_snow', 'col'): 512, ('gar_snow', 'col'): 512, ('gar_snowcap', 'col'): 512}      # 눈에 띄지 않는 판은 작게: 그래픽 메모리 절약
t3 = lambda p: [round(float(v), 4) for v in (p[0], p[2], -p[1])]

def sector(d, key):
    """삼각형 무게중심으로 나눈다: 눈밭은 네 방향, 정자는 남북. 카메라 뒤쪽을 통째로 걸러내기 위해서."""
    P = d['pos'][d['idx']].reshape(-1, 3, 3).mean(1); 
    if key == 'gar': a = np.degrees(np.arctan2(P[:, 0], -P[:, 2])); return ((a+45) % 360//90).astype(int)
    if key == 'pav': return (P[:, 2] > 0).astype(int)
    return np.zeros(len(P), int)

def textures(m, J, OUT):
    n = m.name; T = json.loads(m.get('tex', '{}')); P = json.loads(m.get('params', '{}')); d = os.path.dirname(next(iter(T.values()), '')); have = lambda k: T.get(k) or (os.path.join(d, f'{n}_{k}.png') if d and os.path.exists(os.path.join(d, f'{n}_{k}.png')) else None); cap = CAP.get(n, 1024); t = []
    def fit(im, m=''): k = min(1, CAP_MAP.get((n, m), cap)/max(im.size)); return im if k >= 1 else im.resize((max(4, round(im.size[0]*k)), max(4, round(im.size[1]*k))), Image.LANCZOS)
    if n in RAW:
        for k in RAW[n]:
            p = have(k)
            if p: J.append(((fit(Image.open(p), k), f'{n}_{k}'), dict(lossless=True, q=80) if k in ('pearl', 'gold') else dict(q={'nrm': 90, 'glow': 82, 'leaf': 84}.get(k, 87)))); t.append(k)   # 거리장과 조각 번호는 손실 압축을 견디지 못한다
    else:
        orm = have('orm'); O = np.asarray(fit(Image.open(orm).convert('RGB'))).astype(np.float32)/255 if orm else None
        if have('col'):
            im = fit(Image.open(have('col')), 'col'); a = im.getchannel('A') if im.mode == 'RGBA' else None; C = np.asarray(im.convert('RGB')).astype(np.float32)/255
            if O is not None: ao = O[..., 0]; ao = ao if ao.shape == C.shape[:2] else np.asarray(Image.fromarray(np.uint8(ao*255)).resize((C.shape[1], C.shape[0]), Image.LANCZOS))/255.; C = to_srgb(to_lin(C)*(ao[..., None]*.72+.28))
            im = Image.fromarray(np.uint8(np.clip(C, 0, 1)*255+.5)); 
            if a is not None: im.putalpha(a)
            J.append(((im, n+'_col'), dict(q=86))); t.append('col')
        if have('nrm') or O is not None:
            N = np.asarray(fit(Image.open(have('nrm')).convert('RGB'), 'nr')) if have('nrm') else np.full((*O.shape[:2], 3), 128, np.uint8); R = O[..., 1] if O is not None else np.full(N.shape[:2], P.get('rough', .5), np.float32)
            if R.shape != N.shape[:2]: R = np.asarray(Image.fromarray(np.uint8(R*255)).resize((N.shape[1], N.shape[0]), Image.LANCZOS))/255.
            J.append(((Image.fromarray(np.dstack([N[..., 0], N[..., 1], np.uint8(np.clip(R, 0, 1)*255+.5)])), n+'_nr'), dict(q=89))); t.append('nr')
        if O is not None and min(O.shape[:2]) > 8 and O[..., 2].max() > .25 and O[..., 2].std() > .03: J.append(((Image.fromarray(np.uint8(np.dstack([np.ones_like(O[..., 0]), O[..., 1], O[..., 2]])*255+.5)), n+'_orm'), dict(q=84))); t.append('orm')
        metal = float(np.median(O[..., 2])) if O is not None and 'orm' not in t else P.get('metal', 0)
        for k in EXTRA:
            if have(k) and k not in t: J.append(((fit(Image.open(have(k))), f'{n}_{k}'), dict(q=88))); t.append(k)
        P['metal'] = 1 if 'orm' in t else metal
    lin = lambda c: [round(float(v), 4) for v in to_lin(np.array(c))]
    return dict(t=t, color=lin(P.get('color', (1, 1, 1))) if 'col' not in t else [1, 1, 1], rough=P.get('rough', .5), metal=P.get('metal', 0), nrm=P.get('nrm_strength', 1), coat=P.get('coat', 0), coatRough=P.get('coat_rough', .08), sheen=P.get('sheen', 0), vc=int(P.get('vc', 0)), alpha=int(P.get('alpha', 0)), double=int(P.get('double', 0)), emit=P.get('emit_strength') or 0, emitCol=lin(P['emit']) if P.get('emit') else None)

# 경량화 허용 오차(m): (본 화면, 거울·저사양)
TOL = {'tab': dict(near=(.0003, .003), far=(.0006, .005)), 'pav': dict(near=(.0008, .007), far=(.0016, .014)), 'gar': dict(near=(.003, .020), far=(.008, .050)),
       'gar_petal': dict(near=(.0010, .012), far=(.0025, .030)), 'gar_feather': dict(near=(.0006, .008), far=(.0012, .020)), 'gar_plumbark': dict(near=(.0012, .014), far=(.0030, .030)), 'gar_lattice': dict(near=(.0010, .010), far=(.0020, .020)), 'gar_reed': dict(near=(.002, .007), far=(.004, .011))}

def ground(part, pool):
    """눈밭과 얼음에 덧입히는 또렷한 빛 그림(garden_lightmap.py)"""
    d = WORK+'/garden/tex/gar_ground_'; 
    if not os.path.exists(d+'lm.json'): raise SystemExit('눈밭 그림자가 없습니다: garden_lightmap.py 를 먼저 돌릴 것')
    m = json.load(open(d+'lm.json')); pool([((d+f'l{k}.png', f'gar_ground_l{k}'), dict(q=92)) for k in 'ab']); part('ground', dict(rect=m['rect'], A=m['A'], B=m['B']))

def main(part, pool, OUT):
    bpy.ops.wm.open_mainfile(filepath=WORK+'/scene/baked.blend'); G, N, nodes, used, dynm = {}, [], {}, {}, set()
    for o in list(bpy.data.objects):
        if o.type != 'MESH' or o.name.startswith('blk_'): continue
        static = o.get('lm') == 'world'; ds = pack.corner_arrays(o, ('grp',) if static else ())
        for d in ds:
            if not d['tint']: d.pop('col', None)
            m = bpy.data.materials.get(d['mat']); used[d['mat']] = m; key = d['mat'].split('_')[0]
            if not static:
                [d.pop(k, None) for k in ('la', 'lb', 'lc')]; dynm.add(d['mat']); piv = np.array(t3(o.matrix_world.translation), np.float32); nm = f"{o.name}.{d['mat']}"; d['name'] = nm
                if 'cushion' in o.name: d['pos'] = d['pos']-piv
                else: d['pos'] = d['pos']-piv; nodes[nm] = dict(pivot=[float(v) for v in piv], kind='bell' if 'bell' in o.name else 'still' if o.name.startswith(('gar_', 'tab_')) else 'lantern'); at = [(x, y, z+.50) for x, y, z in L.EAVE_LANTERNS] if 'lantern_eave' in o.name else [(sx*abs(o.matrix_world.translation.x), sy*abs(o.matrix_world.translation.y), o.matrix_world.translation.z) for sx in (-1, 1) for sy in (-1, 1)] if 'windbell' in o.name else None; nodes[nm].update(dict(at=[t3(p) for p in at]) if at else {})
                N.append(d); continue
            T = d['idx'].reshape(-1, 3); near = np.isin(d.pop('grp')[T[:, 0]], (0, 3)); s = sector(d, key)*2+near
            for q in np.unique(s): e = {k: v[T[s == q].ravel()] if isinstance(v, np.ndarray) and k != 'idx' else v for k, v in d.items()}; e['idx'] = np.arange(int((s == q).sum())*3); G.setdefault((key, d['mat'], int(q)//2, 'near' if q % 2 else 'far'), []).append(e)
    J = []; mats = {n: textures(m, J, OUT) for n, m in sorted(used.items()) if m}
    for n in mats: mats[n]['dyn'] = int(n in dynm); mats[n]['sh'] = int(any(k[1] == n and k[3] == 'near' for k in G))
    both = [n for n in dynm if any(k[1] == n for k in G)]; print('정적·동적 겸용 재질:', both)
    for d in N:
        if d['mat'] in both: q = d['mat']+'~d'; mats[q] = dict(mats[d['mat']], dyn=1, src=d['mat']); d['mat'] = q
    for n in both: mats[n]['dyn'] = 0
    files = {}; S = [np.concatenate([e[k][:, :3][np.unique(e['idx'])].max(1) for v in G.values() for e in v]) for k in ('la', 'lb', 'lc')]; lm = [round(float(np.percentile(s, 99.7))*1.25, 4) for s in S]; print('라이트 배율', lm, '최대', [round(float(s.max()), 3) for s in S])
    for (key, mat, q, nf), v in sorted(G.items()): d = pack.merge(v, f'{mat}.{q}.{nf}'); f = {'pav': 'scene_pavilion', 'gar': 'scene_garden', 'tab': 'scene_table'}[key]; files.setdefault(f, []).append(pack.quantize(d, lm, *TOL.get(mat, TOL[key])['far' if nf == 'far' else 'near']))
    files['scene_moving'] = [pack.quantize(d) for d in N]; tot = 0
    for f, ms in files.items(): pack.write_pak(OUT+f+'.png', ms); tot += len(ms)
    pool(J); part('mats', mats); part('scene', [f+'.png' for f in files]); part('lm', lm); part('nodes', nodes)
    # pipe: 범 영감 곰방대 대통(머리 회전축 기준, characters.beom_parts)
    S_ = bpy.context.scene.get('stone', L.STONE_LANTERN); spots = dict(stone=t3((S_[0], S_[1], S_[2]+1.05)), pipe=[-.335, .063, .407], candles=[t3((x, y, .757)) for x, y in L.CANDLES])
    part('spots', spots); ground(part, pool)
    print('메시', tot, '재질', len(mats))
