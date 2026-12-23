"""카드 52장 + 뒷면 + 엽전을 처음부터 끝까지 다시 만든다.

사용법:  python cards.py [deck|back|pack|coin|sheets|scene|all] [카드 이름…]
  deck   낱장 원본 768×1074 (색 + 금박)            → master/<랭크><무늬>.png, _foil.png
  back   뒷면(색·금박·노멀) 원본                    → master/back*.png
  pack   무늬별 시트(7×2칸)와 뒷면을 webp 로 묶기   → sheet_*.webp, back*.webp
  coin   월하통보 모델·텍스처                       → coin.glb, coin_*.png   (cards_coin.py)
  sheets 검수용 전체 보기                           → preview/*.png
  scene  실제 카메라·조명에서 본 카드와 엽전 렌더    → preview/scene_*.png  (cards_scene.py)
"""
import sys, os, io, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from cards_ink import ROOT, CW, CH, Art, compose, resize, save, to8
from cards_suits import SUITS, RANKS

CELL, FCELL, COLS, ROWS = (512, 716), (256, 358), 7, 2
CODES = [(r, k) for k in SUITS for r in RANKS]


def draw(r, k, scale=2):
    """카드 한 장 → (색, 금박) 768×1074, 0..1."""
    from cards_court import COURT
    import cards_court_q, cards_court_j
    from cards_aces import ACES
    from cards_orn import number_card
    a = Art(scale=scale)
    if r == 'A': ACES[k](a)
    elif r in 'JQK': COURT[(r, k)](a)
    else: number_card(a, r, k)
    rgb, f = compose(a, 11+7*RANKS.index(r)+101*SUITS.index(k)); return resize(rgb, CW, CH), resize(f, CW, CH)


def deck(names=()):
    t = time.time()
    for r, k in CODES:
        if names and r+k not in names: continue
        rgb, f = draw(r, k); save(ROOT+f'master/{r}{k}.png', rgb); save(ROOT+f'master/{r}{k}_foil.png', f); print(f'{r}{k} {time.time()-t:.0f}s', flush=True)


def back():
    from cards_back import back as mk
    for n, z in zip(('back', 'back_foil', 'back_nrm'), mk()): save(ROOT+f'master/{n}.png', z)


def load(n): return np.asarray(Image.open(ROOT+f'master/{n}.png')).astype(np.float32)/255


def webp(name, a, q=None, limit=None, lossless=False):
    """limit(바이트)를 넘지 않는 가장 높은 품질로 저장."""
    im = Image.fromarray(np.clip(np.rint(np.clip(a, 0, 1)*255), 0, 255).astype(np.uint8))
    def enc(q): b = io.BytesIO(); im.save(b, 'WEBP', lossless=lossless, quality=q, method=6, use_sharp_yuv=True); return b.getvalue()
    if limit:
        lo, hi = 60, 96
        while hi-lo > 1:
            m = (lo+hi)//2; lo, hi = (m, hi) if len(enc(m)) <= limit else (lo, m)
        q = lo
    b = enc(q); open(ROOT+name, 'wb').write(b); r = np.asarray(Image.open(io.BytesIO(b)).convert(im.mode)).astype(float); mse = ((r-np.asarray(im).astype(float))**2).mean(); print(f'{name:20s} q={q} {len(b)/1024:7.0f} KB  PSNR {10*np.log10(255**2/max(mse, 1e-9)):.1f} dB  {im.size}', flush=True); return b


def quant_nrm(n, st=4):
    """무손실 압축이 잘 되도록 노멀을 조금 성기게 끊는다(평균 오차 약 0.75도, 손실 압축보다 정확하다)."""
    q = np.round((n[..., :2]*255-127.5)/st)*st/127.5; z = np.sqrt(np.clip(1-(q**2).sum(-1), .05, 1)); return np.stack([q[..., 0], q[..., 1], np.round(z*127.5/8)*8/127.5], -1)*.5+.5


def pack():
    blank = load('2s')[500:560, 330:440].mean((0, 1))      # 빈 14번째 칸을 채울 종이색
    for k in SUITS:
        C = np.ones((ROWS*CELL[1], COLS*CELL[0], 3), np.float32)*blank; F = np.zeros((ROWS*FCELL[1], COLS*FCELL[0]), np.float32)
        for i, r in enumerate(RANKS): x, y = i % COLS, i//COLS; C[y*CELL[1]:(y+1)*CELL[1], x*CELL[0]:(x+1)*CELL[0]] = resize(load(r+k), *CELL); F[y*FCELL[1]:(y+1)*FCELL[1], x*FCELL[0]:(x+1)*FCELL[0]] = resize(load(r+k+'_foil'), *FCELL)
        webp(f'sheet_{k}.webp', C, limit=700_000); webp(f'sheet_{k}_foil.webp', F, 88)
    webp('back.webp', load('back'), 92); webp('back_foil.webp', load('back_foil'), 90); webp('back_nrm.webp', quant_nrm(load('back_nrm')), 90, lossless=True)


def manifest():
    """런타임이 읽는 시트 배치표."""
    json.dump(dict(note='칸 (열,행) = (i%7, i//7), i = ranks 의 순서. 14번째 칸은 빈 종이색. uv 는 왼쪽 위가 원점.', ranks=list(RANKS), suits=dict(s='♠', h='♥', d='♦', c='♣'), cols=COLS, rows=ROWS, color=dict(file='sheet_{suit}.webp', cell=CELL), foil=dict(file='sheet_{suit}_foil.webp', cell=FCELL), back=dict(color='back.webp', foil='back_foil.webp', normal='back_nrm.webp', size=(1024, 1432)), card=dict(width_m=.128, height_m=.179, corner_radius_m=round(.055*.128, 5)), material=dict(rough_paper=.60, rough_foil=.38, metal_foil=.82, note='rough = mix(rough_paper, rough_foil, foil), metal = metal_foil*foil')), open(ROOT+'cards_manifest.json', 'w'), ensure_ascii=False, indent=1)


def sheets():
    """검수용: 52장 160px, 인물 크게, 뒷면 크게."""
    W, H = 160, 224; g = 8; S = np.ones(((H+g)*4+g, (W+g)*13+g, 3), np.float32)*.10
    for j, k in enumerate(SUITS):
        for i, r in enumerate(RANKS): S[g+j*(H+g):g+j*(H+g)+H, g+i*(W+g):g+i*(W+g)+W] = resize(load(r+k), W, H)
    save(ROOT+'preview/contact_52.png', S); W, H = 420, 587; S = np.ones(((H+g)*3+g, (W+g)*4+g, 3), np.float32)*.10
    for j, r in enumerate('KQJ'):
        for i, k in enumerate(SUITS): S[g+j*(H+g):g+j*(H+g)+H, g+i*(W+g):g+i*(W+g)+W] = resize(load(r+k), W, H)
    save(ROOT+'preview/courts.png', S); S = np.ones((900+2*g, (644+g)*4+g, 3), np.float32)*.10
    for i, k in enumerate(SUITS): S[g:g+900, g+i*(644+g):g+i*(644+g)+644] = resize(load('A'+k), 644, 900)
    save(ROOT+'preview/aces.png', S); save(ROOT+'preview/back_large.png', load('back'))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'all'; arg = sys.argv[2:]
    if cmd in ('deck', 'all'): deck(arg)
    if cmd in ('back', 'all'): back()
    if cmd in ('pack', 'all'): pack(); manifest()
    if cmd in ('coin', 'all'): import cards_coin; cards_coin.main()
    if cmd in ('sheets', 'all'): sheets()
    if cmd in ('scene', 'all'): import cards_scene; cards_scene.main()
