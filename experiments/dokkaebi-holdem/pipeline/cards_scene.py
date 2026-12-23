"""검수용 장면: 실제 카메라와 밤 조명(kit.night_rig) 아래에서 본 카드·엽전.
 python cards_scene.py [main|close|hole|backs|port …]   → preview/scene_*.png
상 담당이 만든 비단·나전 텍스처가 있으면 읽기 전용으로 깔고, 없으면 간단한 쪽빛 비단으로 대신한다."""
import math, os, sys
import numpy as np
from cards_ink import ROOT

CW_, CH_, RAD, TH = .128, .179, .055*.128, .0012      # 실제 크기(m): 가로·세로·모서리 반지름·두께


def fresh(K, w, h, spp, **kw): K._REG.clear(); K.reset(spp, w, h, **kw); K.night_rig()


def disc(K, name, r, z, mat, n=96):
    """평면 0..1 UV 의 원판."""
    t = np.arange(n+1)/n*2*np.pi; P = np.stack([np.stack([q*np.cos(t), q*np.sin(t), np.full(n+1, z)], -1) for q in (1e-4, r*.5, r)]); return K.grid_surface(name, P, P[..., :2]/(2*r)+.5, mat=mat, flip=True)


def stage(K, rim=True):
    """놀이판. 다른 담당의 텍스처·미리보기 셰이더는 읽기만 하고, 없거나 고치는 중이면 대역을 쓴다."""
    import layout as L
    V = None
    try:
        import table_preview as V
        from table_cache import TEX
        M = lambda k, **kw: K.mat_tex('tab_'+k, col=TEX+f'tab_{k}_col.png', nrm=TEX+f'tab_{k}_nrm.png', orm=TEX+f'tab_{k}_orm.png', **kw); m = M('cloth', sheen=.35); V.fancy_cloth(m); disc(K, 'silk', L.CLOTH_R, L.TABLE_Z, m)
    except Exception as e:
        print('비단 대역 사용:', type(e).__name__, e); from cards_coin import silk; silk(K)
    if rim:
        try: import table_geo as G, table_rim as R; m = M('rim', nrm_strength=1/R.NRM_K, coat=1, coat_rough=.04); G.rim_mesh(m); V.fancy_rim(m)
        except Exception as e: print('테두리 대역 사용:', type(e).__name__, e); disc(K, 'rim', L.TABLE_R, L.TABLE_Z-.002, K.mat_tex('pv_rim', color=(.05, .035, .03), rough=.18, coat=1))
    return V


def card_mat(K, name):
    """앞면·뒷면 재질: 금박이 있는 자리만 금속이고 매끈하다."""
    from PIL import Image
    f = np.asarray(Image.open(ROOT+f'master/{name}_foil.png').convert('L')).astype(float)/255; K.save_png(ROOT+f'tex/{name}_orm.png', K.orm(1, .60-.22*f, .82*f)); nrm = ROOT+'master/back_nrm.png' if name == 'back' else None
    return K.mat_tex('pv_'+name, ROOT+f'master/{name}.png', nrm, ROOT+f'tex/{name}_orm.png', coat=.12, coat_rough=.35)


def outline(k=5):
    p = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for a in np.linspace(0, math.pi/2, k): t = a+i*math.pi/2; p.append((sx*(CW_/2-RAD)+RAD*math.cos(t), sy*(CH_/2-RAD)+RAD*math.sin(t)))
    return np.array(p)


def card(K, name, loc, rot, up=True):
    """둥근 모서리의 얇은 판: 앞(+Z)·뒤(-Z)·금칠한 옆면. up=False 면 뒷면이 위."""
    p = outline(); n = len(p); z = TH/2; uv = p/[CW_, CH_]+.5; v = [(*q, z) for q in p]+[(*q, -z) for q in p]; f = [list(range(n)), list(range(2*n-1, n-1, -1))]; u = np.vstack([uv, uv*[-1, 1]+[1, 0]])
    o = K.mesh('card_'+name, v, f, u, card_mat(K, name), smooth=False); o.data.materials.append(card_mat(K, 'back')); o.data.polygons[1].material_index = 1
    e = K.mesh('card_edge', [(*q, s*z) for s in (1, -1) for q in p], [(i, n+i, n+(i+1) % n, (i+1) % n) for i in range(n)], mat=K.mat_tex('pv_gilt', color=(.92, .70, .30), rough=.34, metal=1.)); e.parent = o
    from mathutils import Matrix
    R = rot if isinstance(rot, Matrix) else Matrix.Rotation(rot[2], 4, 'Z')@Matrix.Rotation(rot[0], 4, 'X')@Matrix.Rotation(rot[1], 4, 'Y'); o.matrix_world = Matrix.Translation(loc)@R@(Matrix.Identity(4) if up else Matrix.Rotation(math.pi, 4, 'Y')); return o


BOARD, HAND = ('Kh', 'Qs', '10d', 'Jc', '7s'), ('Ah', 'As')
D = math.radians


def table_set(K, board=BOARD, hand=HAND, coins=True):
    import layout as L
    for i, c in enumerate(board): card(K, c, ((i-2)*(CW_+.014), .10, .47), (D(38), 0, 0))
    for i, c in enumerate(hand): card(K, c, (-.07+.14*i, -.66, .52+.001*i), (D(56), 0, D(5-10*i)))
    for k, a in L.SEATS.items():      # 도깨비들의 엎어 둔 두 장
        c, s = math.cos(D(a)), math.sin(D(a))
        for j in (0, 1): card(K, '2s', (c*.50-s*(j-.5)*.075, s*.50+c*(j-.5)*.075, L.TABLE_Z+.002+.0016*j), (0, 0, D(a-90)+D(-7+14*j)), up=False)
    if coins:
        import cards_coin as C
        rg = np.random.default_rng(8); M = C.denom_mats(K); b = C.model('coin'); b.hide_render = True; ks = list(C.DENOM)
        for x, y, k, n in ((-.10, .300, 100, 7), (-.035, .315, 500, 9), (.030, .300, 1000, 4), (.092, .318, 50, 6), (.300, -.375, 1000, 3), (.365, -.340, 500, 8), (.425, -.290, 100, 10), (.362, -.410, 50, 7), (.425, -.365, 10, 6)): C.stack(K, b, M[k], x, y, n, rg, up=rg.uniform(-.6, .6))
        for x, y, k, r in ((-.02, -.10, 500, .4), (.045, -.135, 100, -.7), (.10, -.085, 1000, .2), (-.08, -.15, 50, 1.2)): C.stack(K, b, M[k], x, y, 1, rg, up=r)
        import bpy
        for o in bpy.context.scene.objects:
            if o.name.startswith('coin') and o is not b: o.hide_render = False


SHOTS = {   # 이름: (위치, 바라보는 곳, 세로 화각, 너비, 높이, spp)
    'close': ((0, -.52, 1.00), (0, .10, .450), 29.5, 1280, 720, 24),
    'hole': ((0, -1.36, .96), (.0, -.60, .50), 24, 960, 640, 24),
    'coins': ((.10, -.98, .78), (.33, -.36, .385), 22, 960, 540, 32),
}


def shot(which, w=None, h=None, spp=None):
    import kit as K
    if which in ('main', 'port'): W, H_, s = (1280, 720, 24) if which == 'main' else (390, 844, 24)
    else: W, H_, s = SHOTS[which][3:]
    fresh(K, W, H_, s); V = stage(K); table_set(K)
    if V and which in ('main', 'port'):
        try: V.stand_ins(cards=False)
        except Exception as e: print('배경 대역 없음:', e)
    cam = K.preset_cam(which) if which in ('main', 'port') else K.camera(*SHOTS[which][:3]); K.render(ROOT+f'preview/scene_{which}.png', cam, spp=spp or s)


def main(what=('main', 'close', 'hole', 'coins', 'port')):
    for w in what: shot(w)


if __name__ == '__main__': main(sys.argv[1:] or ('main', 'close', 'hole', 'coins', 'port'))
