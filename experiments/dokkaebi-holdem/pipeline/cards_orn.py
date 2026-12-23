"""금박 장식: 당초 덩굴, 무늬별 모서리 장식(♠ 도깨비불, ♥ 모란, ♦ 박쥐와 돈꾸러미, ♣ 솔가지와 구름), 숫자 카드의 가는 겹테."""
from cards_goblin import *
from cards_flora import *
from cards_court import window
from cards_court_q import bat
from cards_suits import index, layout_pips, pip, YM

GL = '#8f5f1c'      # 금선 그림의 마감선(고동색)
GP = '#fbeccb'      # 금선 안쪽의 옅은 금분


def gframe(a, nx=208, avoid=None):
    """숫자·에이스 카드의 가는 금박 겹테. avoid 윤곽 안쪽은 비운다."""
    def go(): a.line(window(0, 17, nx), 2.4, GOLD, closed=True); a.line(window(7.5, 15, nx), 1.1, GOLD, closed=True)
    if avoid is None: go(); return
    with a.clip([rect(-10, -10, CW+20, CH+20)]+avoid, eo=True): go()


def dangcho(a, q, r, n, w=3.0, G=GOLD, ln=None, o=1.2, first=1, shrink=1.0, leaf_=True, fl=None, stem=True, prof=((0, .9), (.6, 1), (1, .5)), turns=1.25):
    """당초문: 물결치는 줄기 q 에서 번갈아 말려 나오는 덩굴손과 잎. fl(a, r) = 소용돌이 가운데에 놓을 꽃."""
    q = resample(q, 1.0); S, B, C = [], [], []
    for i in range(n):
        t = (i+.35)/n; p, g = along(q, t); g = float(g); T = np.array([math.cos(g), math.sin(g)]); N = np.array([-T[1], T[0]]); sd = first*(1 if i % 2 == 0 else -1); R = r*(1+(shrink-1)*t); c = p+T*R*1.28+N*sd*R*1.12; S.append(tendril(tuple(p), tuple(p+T*R*.55), c, R, sd, turns, .8, .17)); C.append((c, R))
        if leaf_:
            s = S[-1]; k = len(s)
            for u, l, da in ((.40, .62, -.95), (.52, .50, -.95), (.30, .44, 1.05)): e, h = along(s, u); h = float(h)+da*sd; d = np.array([math.cos(h), math.sin(h)]); m = np.array([-d[1], d[0]])*sd*(1 if da < 0 else -1); B.append(H([tuple(e), tuple(e+d*R*l*.55+m*R*.05), tuple(e+d*R*l+m*R*.24)], step=.7))
    pf = [(0, .95), (.5, .8), (1, .55)]; lf = [(0, .35), (.45, 1), (.8, .55), (1, .05)]
    if ln: a.ink(B, w*1.9+o*2, ln, lf, jit=0); a.ink(S, w+o*2, ln, pf, jit=0); stem and a.ink(q, w*1.2+o*2, ln, list(prof), jit=0)
    a.ink(B, w*1.9, G, lf, jit=0); a.ink(S, w, G, pf, jit=0); stem and a.ink(q, w*1.2, G, list(prof), jit=0)
    for c, R in C:
        if fl:
            with a.at(*c): fl(a, R)
        else: a.fill(circ(c[0], c[1], max(w*.9, R*.15)), G)
    return C


def gpeony(a, x, y, r, rot=0., seed=1, face=GP):
    """금선으로만 그린 모란."""
    rg = np.random.default_rng(seed)
    with a.at(x, y, 1, rot, sy=.94):
        for n, L, w, off in ((8, 1.0, .92, 0), (7, .76, .76, .35), (5, .52, .62, .1), (4, .30, .42, .5)):
            for i in range(n): s = xf(petal(w*r, L*r*(1+rg.uniform(-.04, .04)), 3 if L > .4 else 2, seed=int(rg.integers(999))), 0, 0, 1, off+i*2*np.pi/n); a.fill(s, face, foil=0); a.line(s, max(1.5, r*.040), GOLD, closed=True); L > .4 and a.ink([xf(H([(k*w*r*.06, -.50*L*r), (k*w*r*.20, -.84*L*r)]), 0, 0, 1, off+i*2*np.pi/n) for k in (-1, 0, 1)], max(1.0, r*.020), GOLD, 'out', jit=0)
        a.fill(circ(0, 0, r*.12), GOLD)


def gleaf(a, x, y, rot, L, w, face=GP):
    """금선 잎."""
    s = xf(H([(0, 0, 1), (-w*.46, -L*.30), (-w*.42, -L*.62), (0, -L, 1), (w*.42, -L*.62), (w*.46, -L*.30)], True), x, y, 1, rot); a.fill(s, face, foil=0); a.line(s, 1.7, GOLD, closed=True); a.ink([xf(H([(0, 0), (0, -L*.5), (0, -L*.92)]), x, y, 1, rot)]+[xf(H([(0, -L*t), (sd*w*.16, -L*(t+.09)), (sd*w*.28, -L*(t+.20))]), x, y, 1, rot) for t in (.18, .38, .56) for sd in (-1, 1)], 1.3, GOLD, 'out', jit=0)


def yeopjeon(a, x, y, r, rot=0., face=GOLD):
    """엽전 하나: 둥근 테와 네모 구멍."""
    with a.at(x, y, r, rot): O = [circ(0, 0, 1), rect(-.27, -.27, .54, .54)[::-1]]; a.fill(O, face, eo=True); a.line(circ(0, 0, 1), .06, GL, closed=True); a.line(circ(0, 0, .83), .045, GL, .9, closed=True); a.line(rect(-.27, -.27, .54, .54), .06, GL, closed=True); a.line(rect(-.35, -.35, .70, .70), .035, GL, .9, closed=True); a.fill([circ(.59*math.cos(t), .59*math.sin(t), .075) for t in np.arange(4)*np.pi/2], GL)


def needles(a, x, y, r, n=30, face=None):
    """솔잎 바퀴(송엽문)."""
    t = np.linspace(0, 2*np.pi, n+1)[:-1]; a.ink([P([(x+r*.16*math.cos(u), y+r*.16*math.sin(u)), (x+r*(1 if i % 2 else .88)*math.cos(u), y+r*(1 if i % 2 else .88)*math.sin(u))]) for i, u in enumerate(t)], max(1.7, r*.062), GOLD, [(0, .6), (.5, 1), (1, .3)], jit=0); a.fill(circ(x, y, r*.17), GOLD); a.line(circ(x, y, r*.17), 1.0, GL, closed=True)


def gcloud(a, x, y, s, rot=0., fx=False, a_=1.0):
    """금선 여의두 구름."""
    for q, c, f in m_cloud(GOLD, 3.0): a.fill(xf(q, x, y, s, rot, fx), GOLD, a_)


def wisp(a, x, y, r, lv=2):
    """도깨비불: 세 갈래 불꽃. lv=2 면 속불꽃과 여의주까지."""
    with a.at(x, y, r):
        f = H([(0, 1.0), (-.62, .84), (-.92, .30), (-.86, -.26), (-1.02, -.92, 1), (-.62, -.62), (-.40, -.52, 1), (-.36, -1.00), (.10, -1.66, 1), (.16, -1.10), (.42, -.60, 1), (.62, -.78), (.86, -1.20, 1), (.92, -.40), (.94, .30), (.62, .84)], True, .02); a.fill(f, GP if lv > 1 else GOLD, foil=None if lv < 2 else 0)
        if lv > 1:
            a.line(f, .075, GOLD, closed=True); g = H([(0, .82), (-.50, .66), (-.70, .26), (-.62, -.20), (-.66, -.50, 1), (-.40, -.24), (-.22, -.42), (.04, -1.10, 1), (.10, -.62), (.32, -.28), (.62, -.66, 1), (.68, -.20), (.72, .26), (.50, .66)], True, .02); a.fill(g, GOLD); o = circ(0, .24, .42); a.fill(o, INK); a.ink(spiral(0, .24, .29, .06, 1.3, -.6), .085, GOLD, [(0, .5), (.4, 1), (1, .6)], jit=0)


def corner(a, k):
    """오른쪽 위 모서리 장식(x 548~730, y 38~600)."""
    if k == 's':      # 도깨비불과 흘러내리는 불꼬리 덩굴
        dangcho(a, H([(672, 150), (704, 226), (672, 318), (704, 412), (682, 500), (700, 576)]), 31, 5, 3.6, first=1, shrink=.45, fl=lambda a, r: wisp(a, 0, r*.10, r*.34, 1) if r > 15 else a.fill(circ(0, 0, r*.2), GOLD))
        for sd in (-1, 1): q = tendril((662, 150), (662+sd*34, 158), (662+sd*56, 138), 17, -sd, 1.15); a.ink(q, 4.4, GOLD, [(0, 1), (.5, .8), (1, .55)], jit=0)
        wisp(a, 662, 104, 41, 2)
    if k == 'h':      # 모란 가지
        st = H([(668, 112), (704, 214), (668, 318), (704, 420), (682, 520)]); a.ink(st, 5.2, GOLD, 'out', jit=0); a.ink(H([(690, 170), (640, 200), (600, 196)]), 3.4, GOLD, 'out', jit=0); a.ink(H([(686, 270), (640, 292), (612, 316)]), 3.0, GOLD, 'out', jit=0)
        for x, y, t, L in ((700, 214, 2.3, 44), (690, 176, -1.9, 0), (668, 318, -1.9, 50), (690, 372, 1.9, 40), (702, 420, 2.6, 38), (690, 462, -2.3, 42), (682, 520, 3.2, 42), (612, 316, -2.1, 40), (612, 316, -3.0, 34), (600, 196, -1.4, 40), (612, 199, -2.6, 38), (640, 200, .5, 0)): L and gleaf(a, x, y, t, L, L*.52)
        gpeony(a, 660, 104, 58, seed=4); gpeony(a, 696, 312, 26, seed=7)
    if k == 'd':      # 박쥐와 붉은 끈에 꿴 엽전
        q = H([(656, 136), (696, 206), (664, 292), (700, 380), (672, 468), (696, 548)]); a.ink(q, 3.2, GOLD, 'even', jit=0)
        for t, r in ((.14, 23), (.36, 21), (.57, 19), (.76, 17), (.92, 14)): p, g = along(q, t); yeopjeon(a, p[0], p[1], r, float(g)*.5)
        bat(a, 648, 98, 1.20, .16, GOLD, GL)
    if k == 'c':      # 솔가지와 구름
        a.ink([H([(728, 60), (690, 116), (700, 214), (664, 316), (694, 420), (676, 506)]), H([(692, 128), (640, 134), (604, 112)]), H([(700, 200), (716, 250)]), H([(672, 292), (630, 306), (606, 334)])], 5.0, GOLD, 'out', jit=0)
        for x, y, r in ((676, 92, 42), (604, 110, 31), (710, 244, 29), (652, 206, 30), (604, 338, 25), (672, 326, 28), (700, 420, 25), (676, 508, 22)): needles(a, x, y, r, int(20+r*.4))
        gcloud(a, 600, 238, .72); gcloud(a, 716, 356, .60, fx=True)


def corners(a, k):
    corner(a, k)
    with a.at(CW, CH, rot=np.pi): corner(a, k)


# ───────────────────────── 숫자 카드 ─────────────────────────
def number_card(a, r, k):
    """겹테 + 모서리 장식 + 전통 핍 배치 + 점보 인덱스."""
    h = {'2': 138, '3': 138, '4': 130, '5': 130, '6': 126}.get(r, 118)*(1.05 if k == 'd' else 1); gframe(a); corners(a, k)
    for x, y in layout_pips(r): pip(a, k, x, y, h, flip=y > YM+1)
    index(a, r, k)
