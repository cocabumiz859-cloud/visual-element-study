"""도깨비 홀덤 — 상(床) 모듈: 나전 십이각호족반과 둘레 소품.
`python table.py`            텍스처(캐시)·메시 생성 → table.blend 저장
`python table.py render main,graze,top [--real] [--scale .8] [--spp 24]`   미리보기(대역은 저장하지 않음)"""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import table_art as A, table_rim as R, table_cloth as C, table_geo as G, table_tex as X, table_body as B, table_props as P
from table_cache import *

TILES = ('cloth', 'bead', 'brass', 'wing', 'juchil', 'celadon', 'porcelain', 'bronze', 'club', 'misc', 'cushion')
GOLD_TEXT = ''.join(sorted(set(C.all_text())))
PLACE = dict(soban=(-1.00, 1.92, .26), moonjar=(1.07, 2.06, .4), burner=(.68, 1.26, .55), club=(2.065, 1.60, 0))      # x, y, 돌림(rad)


def textures(force=()):
    """모든 텍스처를 만들거나 캐시에서 쓴다."""
    fr = google_font('Zen+Antique+Soft', '子丑寅卯辰巳午未申酉戌亥', 'Zen_Antique_Soft'); fg = [google_font(f, GOLD_TEXT, n) for f, n in (('Zen+Antique', 'gold_a'), ('Shippori+Antique', 'gold_b'), ('Noto+Serif+KR:wght@800', 'gold_c'))]
    cached('rim', ['tab_rim_pearl.png', 'tab_rim_glow.png', '_rim_wire.png'], [A, *R.ART], lambda *p: R.make_rim(fr, *p), 'rim' in force)
    cached('rim_maps', ['tab_rim_nrm.png', 'tab_rim_orm.png', 'tab_rim_col.png'], [A, *R.ART, R.make_rim_maps], lambda *p: R.make_rim_maps(TEX+'tab_rim_pearl.png', TEX+'_rim_wire.png', *p), 'rim' in force or 'rim_maps' in force)
    cached('gold', ['tab_cloth_gold.png', 'tab_cloth_cover.png'], [A, C], lambda *p: C.make_gold(fg, *p), 'gold' in force)
    cached('body', [f'tab_body_{k}.png' for k in ('col', 'nrm', 'orm')], [A, B], B.make_body, 'body' in force); cached('leaf', ['tab_cloth_leaf.png', 'tab_cloth_leaf_nrm.png'], [X.tex_leaf], X.tex_leaf, 'leaf' in force)
    for k in TILES: f = getattr(X, 'tex_'+k); cached(k, [f'tab_{k}_{c}.png' for c in ('col', 'nrm', 'orm')], [f], f, k in force)


def M(k, **kw): return mat_tex('tab_'+k, col=TEX+f'tab_{k}_col.png', nrm=TEX+f'tab_{k}_nrm.png', orm=TEX+f'tab_{k}_orm.png', **kw)


def build():
    """현재 씬에 최종 오브젝트를 만들고 목록을 돌려준다."""
    textures(); out = []
    rim = G.rim_mesh(M('rim', nrm_strength=1/R.NRM_K, coat=1, coat_rough=.04)); cloth = G.cloth_mesh(M('cloth', sheen=.35)); bead = G.bead_mesh(M('bead')); body = B.build_body(M('body', coat=.8, coat_rough=.10)); out += [tag(o, 'table') for o in (body, rim, bead, cloth)]
    out.append(tag(P.build_cushion(M('cushion')), 'none')); inner = []
    br, wx = M('brass'), M('misc')
    cs = P.build_candlestick(br, M('wing'), wx)
    for i, (x, y) in enumerate(L.CANDLES):
        o = cs if i == 0 else dup(cs, linked=True); o.name = f'tab_candlestick_{i+1}'; o.location = (x, y, 0); o.rotation_euler = (0, 0, math.atan2(-x, y)); inner.append(o)
    x, y, r = PLACE['soban']
    for o in P.build_soban(M('juchil'), M('celadon'), br, wx): o.location = (x, y, 0); o.rotation_euler = (0, 0, r); inner.append(o)
    for k, f, m in (('moonjar', P.build_moonjar, 'porcelain'), ('burner', P.build_burner, 'bronze')): x, y, r = PLACE[k]; o = f(M(m)); o.location = (x, y, 0); o.rotation_euler = (0, 0, r); inner.append(o)
    club = P.build_club(M('club')); x, y, r = PLACE['club']; club.location = (x, y, .002); club.rotation_euler = (math.radians(-3), math.radians(26.5), math.radians(4)); inner.append(club); out += [tag(o, 'inner') for o in inner]
    done = set()
    for o in out:
        if o.name != 'tab_rim' and o.data.name not in done: done.add(o.data.name); k = G.orient(o); print('  뒤집힌 면 바로잡음', o.name, k) if k else None
    return out


if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser(); ap.add_argument('cmd', nargs='?', default='build'); ap.add_argument('shots', nargs='?', default='main'); ap.add_argument('--real', action='store_true'); ap.add_argument('--bare', action='store_true'); ap.add_argument('--nocards', action='store_true'); ap.add_argument('--studio', action='store_true'); ap.add_argument('--scale', type=float, default=.7); ap.add_argument('--spp', type=int, default=20); ap.add_argument('--glow', type=int); ap.add_argument('--tag', default=''); ap.add_argument('--force', default=''); a = ap.parse_args()
    if a.force: textures(a.force.split(','))
    reset(a.spp); objs = build(); n = {o.name: tris([o]) for o in objs}; print('삼각형', n, '합계', sum(n.values()), flush=True)
    if a.cmd == 'build': save_blend(OUT+'table.blend')
    else:
        import table_preview as V
        V.fancy_rim(M('rim'), a.glow); V.fancy_cloth(M('cloth')); cu = next(o for o in objs if o.name == 'tab_cushion')
        for k, d in L.SEATS.items(): x, y = L.seat_xy(k); q = dup(cu, (x, y, 0), (0, 0, math.radians(d-90)))
        cu.hide_render = True
        if a.real: V.real_context(cards=not a.nocards)
        elif not a.bare: V.stand_ins(cards=not a.nocards)
        else: rounded_box('pv_floor', 6, 6, .06, .004, 1, V.plain('floor', (.105, .046, .020), .38), (0, 0, -.03))
        (studio_rig((0, 0, .3), 2.6, 160, .5) if a.studio else night_rig())
        for x, y in L.CANDLES:      # 촛불
            f = mesh('pv_flame', *(lambda s: ([tuple(v.co) for v in s.data.vertices], [tuple(p.vertices) for p in s.data.polygons]))(lathe('pv_f', [(0, 0), (.005, .006), (.0065, .014), (.004, .028), (0, .042)], 10)), mat=V.plain('flame', (1, .7, .3), 1, emit=(1, .55, .18), estr=60)); f.location = (x, y, .757); f.visible_shadow = False; light('POINT', (x, y, .785), 2.2, WARM, .012, name='candle')
        for s in a.shots.split(','): V.shot(s, a.spp, a.scale, a.tag)
