"""무늬(♠♥♦♣) 윤곽, 핍(작은 무늬), 점보 인덱스, 숫자 카드 배치."""
from cards_ink import *
from scipy.ndimage import distance_transform_edt
from skimage.measure import find_contours

SUITS = 'shdc'; RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
SCOL = dict(s=INK, c=INK, h=RED, d=RED)
_N = 1400; _U = _N/140.0     # SDF 격자: ±70 단위


def _raw_suit(k):
    """높이 100 단위(중심 0,0)의 원형 윤곽."""
    if k == 's': return path('M0 -51 C3 -39 12 -29 24 -18 C37 -6 46.5 4 46.5 17.5 C46.5 29 38 37 27 37 C17.5 37 9 32.5 4.6 24 C5 35 9.5 44 19.5 49 L19.5 50.5 L-19.5 50.5 L-19.5 49 C-9.5 44 -5 35 -4.6 24 C-9 32.5 -17.5 37 -27 37 C-38 37 -46.5 29 -46.5 17.5 C-46.5 4 -37 -6 -24 -18 C-12 -29 -3 -39 0 -51 Z', .3)
    if k == 'h': return path('M0 51 C-3.5 40 -12 31 -24 18 C-37 4 -48 -7 -48 -22.5 C-48 -37 -38 -47 -24.5 -47 C-13 -47 -4 -39.5 0 -27 C4 -39.5 13 -47 24.5 -47 C38 -47 48 -37 48 -22.5 C48 -7 37 4 24 18 C12 31 3.5 40 0 51 Z', .3)
    if k == 'd': return path('M0 -52 C8.5 -33 22 -14.5 40 0 C22 14.5 8.5 33 0 52 C-8.5 33 -22 14.5 -40 0 C-22 -14.5 -8.5 -33 0 -52 Z', .3)


@functools.lru_cache(maxsize=None)
def _sdf(k):
    """부호 거리장(안쪽 양수, 단위 = 높이 100 기준)."""
    y, x = np.mgrid[0:_N, 0:_N]/_U-70
    if k == 'c':     # 세 잎 + 벌어지는 자루, 매끈하게 합치기
        d = [np.hypot(x-cx, y-cy)-r for cx, cy, r in ((0, -26.5, 23.2), (-24.2, 9.5, 23.2), (24.2, 9.5, 23.2))]; t = np.clip((y-4)/46.5, 0, 1); hw = 3.4+16.5*t**2.4; st = np.maximum(np.abs(x)-hw, np.maximum(y-50.5, 4-y)); core = np.hypot(x, y+1)-9
        def sm(a, b, r): h = np.clip(.5+.5*(b-a)/r, 0, 1); return b+(a-b)*h-r*h*(1-h)
        f = sm(sm(sm(d[0], d[1], 2.5), d[2], 2.5), core, 5); f = sm(f, st, 3.4); m = f < 0
    else:
        s = cairo.ImageSurface(cairo.FORMAT_A8, _N, _N); c = cairo.Context(s); c.scale(_U, _U); c.translate(70, 70); Art._emit(c, _raw_suit(k)); c.set_source_rgba(1, 1, 1, 1); c.fill(); s.flush(); m = np.ndarray((_N, s.get_stride()), np.uint8, s.get_data())[:, :_N] > 127
    d = (distance_transform_edt(m)-distance_transform_edt(~m))/_U; return gaussian_filter(d.astype(np.float32), 1.6)


@functools.lru_cache(maxsize=None)
def suit(k, inset=0.0):
    """무늬 윤곽(높이 100 단위). inset>0 이면 그만큼 안쪽으로 들인 윤곽."""
    c = [q for q in find_contours(np.pad(_sdf(k), 2, constant_values=-9), inset) if len(q) > 60]; return [resample(np.stack([(q[:, 1]-2+.5)/_U-70, (q[:, 0]-2+.5)/_U-70], -1), .5) for q in c]


# ───────────────────────── 핍 속 작은 문양 ─────────────────────────
@functools.lru_cache(maxsize=None)
def inline_paths(k, d=5.4):
    """안쪽으로 들인 금선. ♠♣ 는 자루 쪽을 열고 양 끝을 덩굴처럼 말아 올린다."""
    q = max(suit(k, d), key=len)
    if k in 'hd': return [q], True
    lim = dict(s=(10.5, 16), c=(9.5, 9))[k]; bad = (np.abs(q[:, 0]) < lim[0]) & (q[:, 1] > lim[1]); i = np.flatnonzero(bad); q = np.roll(q, -i[len(i)//2], 0); bad = np.roll(bad, -i[len(i)//2]); q = q[~bad]
    if q[0, 0] > q[-1, 0]: q = q[::-1]
    return [q], False


def inline(a, k, w=1.05, col=GOLD, d=5.4):
    q, closed = inline_paths(k, d)
    if closed: a.line(q, w, col, closed=True)
    else: a.ink(q, w*1.08, col, [(0, .35), (.04, 1), (.96, 1), (1, .35)], jit=0)


def orn_cloud(a, s=1.0, w=2.6, col=GOLD):
    """♠ 여의두 구름: 좌우로 말린 구름머리와 물방울."""
    with a.at(0, 0, s):
        c = H([(0, -19, 1), (3.5, -13.5), (11, -9), (17.5, -2.5), (17.5, 5.5), (11.5, 9.5), (5.8, 6.6), (6.2, 1), (10.4, .6)]); pr = [(0, .55), (.3, 1), (.8, .85), (1, .5)]
        a.ink([c, mir(c)], w, col, pr, jit=0); a.fill(path('M0 -8.5 C2.6 -4 2.6 0 0 4 C-2.6 0 -2.6 -4 0 -8.5Z', .4), col); a.fill(circ(0, 12.5, 2), col)


def orn_plum(a, s=1.0, w=2.6, col=GOLD, ctr=True):
    """♥ 매화 다섯 잎(잎끼리 겹치지 않게 어깨에서 맞물림)."""
    with a.at(0, 0, s):
        for i in range(5):
            with a.at(rot=i*2*np.pi/5): a.ink(H([(-8.4, -8.6, 1), (-10.6, -14.4), (-6.2, -20.6), (0, -21.6), (6.2, -20.6), (10.6, -14.4), (8.4, -8.6, 1)]), w, col, 'even', jit=0); a.line(P([(0, -5.5), (0, -11.5)]), w*.55, col); a.fill(circ(0, -13, 1.7), col)
        a.fill(circ(0, 0, 3), col)


def orn_chilbo(a, s=1.0, w=2.6, col=GOLD):
    """♦ 칠보: 둥근 고리 안에 네 잎이 맞물린 보배 문양."""
    with a.at(0, 0, s):
        a.line(circ(0, 0, 19), w, col, closed=True)
        for i in range(4):
            with a.at(rot=i*np.pi/2): a.ink(H([(0, -19), (4.6, -10.5), (10.5, -4.6), (19, 0)]), w*.8, col, 'even', jit=0)
        a.fill(star(0, 0, 5.4, 2.0, 4), col)


def orn_taegeuk(a, s=1.0, w=2.6, col=GOLD):
    """♣ 삼태극: 고리 안에서 세 갈래로 휘도는 물결."""
    with a.at(0, 0, s):
        a.line(circ(0, 0, 18), w, col, closed=True)
        for i in range(3):
            with a.at(rot=i*2*np.pi/3): a.ink(circ(0, -8.2, 8.2, a0=np.pi/2, a1=-np.pi/2, n=40), w*1.9, col, [(0, .3), (.35, 1.25), (1, .35)], jit=0)


ORN = dict(s=orn_cloud, h=orn_plum, d=orn_chilbo, c=orn_taegeuk)
OPOS = dict(s=(0, 8.5, .86), h=(0, -9.5, .80), d=(0, 0, .74), c=(0, 1, .66))


def pip(a, k, x, y, h, flip=False, orn=1, inl=True):
    """무늬 하나. h = 높이(px). orn 0=민무늬 1=금 문양."""
    with a.at(x, y, h/100, rot=np.pi if flip else 0):
        a.fill(suit(k), SCOL[k])
        if inl: inline(a, k)
        if orn:
            ox, oy, os_ = OPOS[k]
            with a.at(ox, oy): ORN[k](a, os_, 1.7)
    return a


# ───────────────────────── 점보 인덱스 ─────────────────────────
IDX_X, IDX_TOP, IDX_H = 110, 44, 226      # 글자 중심 x, 위, 높이
FONT = ('SourceSerif4', (('opsz', 36), ('wght', 900)))


def _gl(ch): return glyph(FONT[0], ch, FONT[1])


def rank_paths(r, h=IDX_H, maxw=152):
    """랭크 글자 윤곽(가로 중심 0, 위 0, 높이 h). 폭이 maxw 를 넘지 않게 좁힌다."""
    if r == '10':
        o1, _ = _gl('1'); o0, _ = _gl('0'); b1, b0 = bbox(o1), bbox(o0); k = h/(b0[3]-b0[1]); w1, w0, gap = 62, 104, 7
        p1 = [np.stack([(q[:, 0]-b1[0])/(b1[2]-b1[0])*w1, (q[:, 1]-b1[1])/(b1[3]-b1[1])*(h-3)+1.5], -1) for q in o1]; p0 = [np.stack([(q[:, 0]-b0[0])/(b0[2]-b0[0])*w0+w1+gap, (q[:, 1]-b0[1])*k], -1) for q in o0]
        T = w1+w0+gap; return [q-(T/2, 0) for q in p1+p0]
    o, _ = _gl(r); b = bbox(o); cap = bbox(_gl('H')[0]); H0 = cap[3]-cap[1]
    if r in 'AK': k = h/H0; y0 = cap[1]
    elif r == 'Q':     # O 에 붓으로 삐친 꼬리: 무늬와 부딪히지 않게 짧고 힘있게
        o, _ = _gl('O'); b = bbox(o); k = h/(b[3]-b[1]); q = maxw/((b[2]-b[0])*k); g = [np.stack([(p[:, 0]-(b[0]+b[2])/2)*k*q, (p[:, 1]-b[1])*k], -1) for p in o]
        return g
    else: k = h/(b[3]-b[1]); y0 = b[1]
    w = (b[2]-b[0])*k; q = min(1.02 if r == 'J' else .84, maxw/w); return [np.stack([(p[:, 0]-(b[0]+b[2])/2)*k*q, (p[:, 1]-y0)*k], -1) for p in o]


def index(a, r, k, orn=0):
    col = SCOL[k]
    for f in (False, True):
        with a.at(CW if f else 0, CH if f else 0, rot=np.pi if f else 0):
            g = xf(rank_paths(r), IDX_X, IDX_TOP); a.fill(g, col); a.line(g, 1.6, col, closed=True)
            if r == 'Q': a.ink(xf(H([(-13, 160), (6, 160), (28, 186), (47, 221), (66, 232), (82, 221)]), IDX_X, IDX_TOP), 30, col, [(0, .12), (.16, .62), (.48, 1.05), (.78, .74), (1, .08)], jit=0)
            sh = 118 if k != 'd' else 124; y = IDX_TOP+IDX_H+20+sh/2+(4 if r == 'Q' else 0)
            pip(a, k, IDX_X, y, sh, orn=orn, inl=False)


# ───────────────────────── 숫자 카드 배치 ─────────────────────────
XL, XC, XR = 384-101, 384, 384+101
Y0, Y1 = 148, CH-148; YM = CH/2


def layout_pips(r):
    n = int(r); q = lambda t: Y0+(Y1-Y0)*t; L = []
    col = {2: [], 3: [], 4: [0, 1], 5: [0, 1], 6: [0, .5, 1], 7: [0, .5, 1], 8: [0, .5, 1], 9: [0, 1/3, 2/3, 1], 10: [0, 1/3, 2/3, 1]}[n]
    for t in col: L += [(XL, q(t)), (XR, q(t))]
    mid = {2: [0, 1], 3: [0, .5, 1], 5: [.5], 7: [.25], 8: [.25, .75], 9: [.5], 10: [1/6, 5/6]}.get(n, [])
    return L+[(XC, q(t)) for t in mid]
