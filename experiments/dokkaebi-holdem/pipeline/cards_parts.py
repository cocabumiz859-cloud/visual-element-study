"""궁중 인물 카드의 부품: 천·주름·직물 무늬, 용보·봉황, 관모, 손, 소품."""
from cards_face import *

# ───────────────────────── 천 ─────────────────────────
def fold(a, q, col, w=3.0, side=1, band=16, al=.42, lc=None, prof='out', hl=None):
    """옷 주름 하나: 선 한쪽에 스미는 그늘 + 붓선(+반대쪽 밝은 결). side=+1 은 진행 방향의 오른쪽(화면 y 아래 기준)."""
    q = np.asarray(q, float); g = np.gradient(q, axis=0); g /= np.hypot(*g.T)[:, None]+1e-9; n = np.stack([-g[:, 1], g[:, 0]], -1)*side; t = np.linspace(0, 1, len(q)); k = np.sin(np.pi*np.clip(t*.92+.06, 0, 1))**.7
    a.soft(np.concatenate([q, (q+n*(band*k)[:, None])[::-1]]), col, al, band*.34)
    if hl: a.soft(np.concatenate([q-n*1.0, (q-n*(band*.55*k+1)[:, None])[::-1]]), hl, al*.6, band*.22)
    a.ink(q, w, lc or dark(col, .35), prof); return a


def cloth(a, shp, base, shade, folds=(), pat=None, line=None, ew=4.4, rim=22, lit=None, ra=.55, dx=6, dy=8, lw=3.0, edge=True):
    """천 한 폭: 바탕 → 무늬 → 가장자리 바림 → 주름 → 외곽선. folds = [(점들, side, band, 굵기배율)]"""
    a.fill(shp, base)
    if pat: pat(shp)
    line = line or dark(shade, .45)
    with a.clip(shp):
        a.rim(shp, shade, ra, rim, dx, dy)
        if lit: a.rim(shp, lit, .30, rim*.5, -dx*.8, -dy*.8)
        for f in folds: q, sd, bd, k = (tuple(f)+(1, 16, 1.0))[:4] if len(f) < 4 else f; fold(a, H(q), shade, lw*k, sd, bd, lc=line, hl=lit)
    if edge: a.edge(shp, ew, INK, k=.35)
    return a


# ───────────────────────── 직물 무늬(반복 단위) ─────────────────────────
@functools.lru_cache(maxsize=None)
def m_cloud(col, w=1.8, foil=0, fx=False):
    """운문: 여의두 구름머리와 옆으로 흐르는 꼬리."""
    L = H([(-2, 7), (-10, 10), (-19, 5), (-19, -5), (-11, -9), (-5.5, -4.5), (-8, 1.5), (-12.5, 0)], step=.8); R_ = H([(2, 7), (10, 9), (18, 5), (19, -4), (12, -9), (5.5, -5), (7.5, 1), (12, 0)], step=.8); T = H([(-13.5, -9.5), (-12, -17), (0, -23), (12, -17), (13.5, -9.5)], step=.8)
    t1 = H([(-2, 7.5), (4, 14), (18, 14), (28, 9), (38, 12), (47, 9)], step=.8); t2 = H([(-6, 11), (0, 19), (14, 21), (26, 17), (33, 18)], step=.8); q = [ink_poly(L, w, 'both'), ink_poly(R_, w, 'both'), ink_poly(t1, w, 'out'), ink_poly(t2, w*.9, 'both'), ink_poly(T, w, 'even'), circ(0, -11, w*.95, n=10)]
    return [(mir(q) if fx else q, col, foil)]


@functools.lru_cache(maxsize=None)
def m_flower(col, w=1.7, foil=0, n=5):
    """작은 보상화."""
    out = []
    for i in range(n): out.append(xf(ink_poly(H([(-2.5, -3.5), (-7.5, -9), (-5, -16), (0, -14.5), (5, -16), (7.5, -9), (2.5, -3.5)], step=.7), w, 'even'), rot=i*2*np.pi/n))
    return [(out+[circ(0, 0, 2.4)], col, foil)]


@functools.lru_cache(maxsize=None)
def m_dots(col, r=2.0, foil=0): return [([circ(0, 0, r, n=10)], col, foil)]


@functools.lru_cache(maxsize=None)
def m_chilbo(col, R=16, w=1.4, foil=0):
    """칠보 연속문(원 넷이 겹친 격자)."""
    return [([stroke_ring(0, 0, R, w), circ(0, 0, 1.8, n=8)], col, foil)]


def stroke_ring(x, y, r, w): p = circ(x, y, r); return ink_poly(np.vstack([p, p[:1]]), w, 'even')


@functools.lru_cache(maxsize=None)
def m_geobuk(col, R=15, w=1.4, foil=0):
    """거북등 육각 격자의 단위."""
    h = [(R*math.cos(math.pi/6+i*math.pi/3), R*math.sin(math.pi/6+i*math.pi/3)) for i in range(7)]; return [([ink_poly(P(h[i:i+2]), w, 'even') for i in range(3)], col, foil)]


# ───────────────────────── 용보 ─────────────────────────
def dragon_roundel(a, x, y, r, ground='#8c1512', gold=GOLD, ln='#4a1206', sy=1.0, rot=0.0, ring=True, fx=False):
    """오조룡 용보: 정면 용두를 둥글게 휘감은 몸, 발톱 다섯, 여의주와 구름."""
    with a.at(x, y, r, rot, fx=fx, sy=r*sy):
        O = circ(0, 0, 1.0); a.fill(O, ground)
        with a.clip(O):
            a.rim(O, '#1a0404', .55, .12); a.soft(circ(0, 0, .5), '#e0683a', .30, .2)
            for cx, cy, s, rt in ((.76, .30, .0062, .9), (-.80, .34, .0060, -.9), (.44, -.80, .0060, .5), (-.50, -.76, .0060, -.6), (.0, .88, .0056, 3.1), (.86, -.22, .0052, 1.5), (-.88, -.18, .0052, -1.5)): a.fill(xf([q for i_, q in enumerate(m_cloud(gold, 3.2)[0][0]) if i_ != 3], cx, cy, s, rt), gold, .95)
            body = H([(.02, .02), (.24, .24), (.47, .22), (.58, -.06), (.46, -.42), (.10, -.60), (-.33, -.53), (-.60, -.18), (-.55, .24), (-.24, .56), (.16, .61), (.46, .54), (.64, .45), (.76, .50)], step=.02); W = [(0, .15), (.12, .19), (.45, .205), (.70, .18), (.88, .095), (1, .02)]
            for t, ang, l, fx_ in ((.20, .62, .27, 1), (.40, -1.05, .25, 1), (.575, -2.75, .24, -1), (.755, 2.05, .24, -1)):      # 다리 넷과 다섯 발톱
                p0, _ = along(body, t); k = p0+np.array([math.cos(ang), math.sin(ang)])*l*.55; e = p0+np.array([math.cos(ang+.55*fx_), math.sin(ang+.55*fx_)])*l; leg = H([p0, k, e], step=.02); cls = []
                for j in range(5): q = ang+.55*fx_+(j-2)*.62; cls.append(H([e, e+np.array([math.cos(q-.25), math.sin(q-.25)])*.075, e+np.array([math.cos(q), math.sin(q)])*.130], step=.01))
                a.ink(leg, .150, ln, [(0, 1), (.6, .75), (1, .55)], jit=0); a.ink(cls, .062, ln, [(0, 1), (.5, .8), (1, .25)], jit=0); a.ink(leg, .105, gold, [(0, 1), (.6, .75), (1, .55)], jit=0); a.ink(cls, .036, gold, [(0, 1), (.5, .8), (1, .2)], jit=0)
            ts = np.linspace(.09, .94, 50); c, an = along(body, ts); wv = np.interp(ts, [q[0] for q in W], [q[1] for q in W]); fin = []
            for q0, g, w in zip(c, an, wv): n = -np.array([math.sin(g), -math.cos(g)])*-1; tg = np.array([math.cos(g), math.sin(g)]); b = q0+n*w*.46; fin.append(P([b-tg*.028, b+n*(.045+.16*w)-tg*.035, b+tg*.028]))
            a.line(fin, .026, ln, closed=True); a.fill(fin, gold)
            a.ink(body, 1.18, ln, [(q[0], q[1]+.035 if q[0] < 1 else .03) for q in W], jit=0); a.ink(body, 1.0, gold, W, jit=0)
            ts = np.linspace(.085, .95, 58); c, an = along(body, ts); wv = np.interp(ts, [q[0] for q in W], [q[1] for q in W]); sc, be = [], []
            for i, (q0, g, w) in enumerate(zip(c, an, wv)):      # 비늘(등 쪽), 배 주름(안쪽)
                n = np.array([math.sin(g), -math.cos(g)])
                for j in ((.30, -.02) if i % 2 else (.14, -.18)): q = q0+n*w*j; sc.append(circ(q[0], q[1], .034*(.5+2.4*w), a0=g-1.25, a1=g+1.25, n=9))
                be.append(P([q0-n*w*.32, q0-n*w*.50]))
            a.ink(sc, .013, ln, 'both', .85, jit=0); a.ink(be, .013, ln, 'even', .75, jit=0); a.ink(between(body, body, 0)-np.stack([np.sin(np.gradient(body[:, 0])*0+np.arctan2(np.gradient(body[:, 1]), np.gradient(body[:, 0]))), -np.cos(np.arctan2(np.gradient(body[:, 1]), np.gradient(body[:, 0])))], -1)*np.interp(np.linspace(0, 1, len(body)), [q[0] for q in W], [q[1] for q in W])[:, None]*.30, .012, ln, 'both', .7, jit=0)
            with a.at(0, -.04, .40): dragon_head(a, gold, ln)
            a.fill(circ(.02, .455, .066), ln); a.fill(circ(.02, .455, .052), '#e8472c', foil=0); a.fill(circ(.0, .435, .016), '#ffd9b0', foil=0)
        if ring: a.line(circ(0, 0, .975), .050, gold, closed=True); a.line(circ(0, 0, .905), .014, gold, closed=True)
    return a


def dragon_head(a, gold=GOLD, ln='#4a1206'):
    """정면 용 얼굴(반폭 ≈ 0.75)."""
    mane = []
    for sd in (-1, 1):
        for i, (x, y, r, t) in enumerate(((.62, -.42, .26, -.9), (.80, -.12, .26, -.35), (.80, .20, .25, .15), (.62, .48, .24, .6))): q = H([(.30, y*.5), (x*.8, y-.02), (x+r*.55*math.cos(t), y+r*.55*math.sin(t)), (x+r*.95*math.cos(t-.5), y+r*.95*math.sin(t-.5)-.04)], step=.03); mane.append(q*np.array([sd, 1]))
    a.ink(mane, .27, ln, [(0, 1), (.5, .9), (1, .06)], jit=0); a.ink(mane, .185, gold, [(0, 1), (.5, .9), (1, .04)], jit=0)
    for sd in (-1, 1):     # 뿔
        hn = H([(.20*sd, -.50), (.30*sd, -.80), (.26*sd, -1.10), (.42*sd, -1.30)], step=.03); br = H([(.29*sd, -.88), (.48*sd, -.98), (.58*sd, -1.12)], step=.03); a.ink([hn, br], .165, ln, 'out', jit=0); a.ink([hn, br], .105, gold, 'out', jit=0)
    f = H([(0, -.66), (.30, -.62), (.52, -.42), (.56, -.14), (.44, .08), (.38, .24), (.44, .40), (.36, .58), (.16, .66), (0, .67)], step=.03); F_ = np.concatenate([f, mir(f)]); a.fill(F_, gold); a.edge(F_, .05, ln, k=0)
    for sd in (-1, 1):
        a.ink(H([(.10*sd, -.24), (.26*sd, -.40), (.50*sd, -.38), (.62*sd, -.52)], step=.03), .11, ln, 'both', jit=0); a.fill(circ(.265*sd, -.13, .135, .100), ln); a.fill(circ(.265*sd, -.125, .100, .066), '#fff3da', foil=0); a.fill(circ(.245*sd, -.125, .046), '#1a0a06', foil=0); a.ink(H([(.10*sd, -.13), (.24*sd, -.215), (.42*sd, -.23)], step=.03), .075, ln, 'both', jit=0)
        a.ink(H([(.06*sd, .02), (.20*sd, .02), (.27*sd, .14), (.17*sd, .22), (.09*sd, .17)], step=.03), .045, ln, 'both', jit=0); w_ = H([(.24*sd, .26), (.52*sd, .22), (.80*sd, .36), (1.02*sd, .28)], step=.03); a.ink(w_, .085, ln, 'out', jit=0); a.ink(w_, .040, gold, 'out', jit=0)
    a.ink(H([(-.32, .34), (-.16, .40), (0, .36), (.16, .40), (.32, .34)], step=.03), .055, ln, 'both', jit=0)
    for x in (-.20, .20): a.fill(P([(x-.045, .38), (x+.045, .38), (x*.92, .50)]), '#fff3da', foil=0)
    a.ink([H([(-.06, -.52), (0, -.30), (.06, -.52)], step=.03), H([(0, -.26), (0, .0)], step=.03)], .035, ln, 'both', jit=0)


# ───────────────────────── 익선관 ─────────────────────────
def ikseongwan(a, hd, base='#1c1522', sheen='#5a4466', part=0):
    """왕의 익선관. part 0 = 얼굴 뒤(뒤 모체·날개), 1 = 얼굴 앞(앞 모체)."""
    c, k = math.cos(hd.yaw), math.sin(hd.yaw); X = lambda q, z: np.stack([q[:, 0]*c+z*k, q[:, 1]*math.cos(hd.pitch)+z*math.sin(hd.pitch)], -1); px = lambda v: v/90
    def mesh(s, al=.26): x0, y0, x1, y1 = bbox(s); L = [P([(x0-1+i*.075, y0), (x0-1+i*.075+(y1-y0)*.55, y1)]) for i in range(int((x1-x0+2)/.075))]; a.line(L+[np.stack([x0+x1-q[:, 0], q[:, 1]], -1) for q in L], px(.8), sheen, al)
    if part == 0:
        for sd in (-1, 1):      # 매미 날개
            w = X(H([(.07*sd, -1.70), (.05*sd, -2.20), (.17*sd, -2.54), (.40*sd, -2.60), (.60*sd, -2.36), (.62*sd, -1.95), (.52*sd, -1.6)], step=.03), -.55); a.fill(w, base)
            with a.clip(w): mesh(w, .34); a.rim(w, sheen, .6, .07, -.05, -.06)
            a.edge(w, px(3.4), '#0b070d'); a.ink(X(H([(.13*sd, -1.80), (.12*sd, -2.18), (.22*sd, -2.44), (.39*sd, -2.49), (.53*sd, -2.30), (.55*sd, -1.95)], step=.03), -.55), px(2.0), GOLD, 'both', jit=0)
            a.ink([X(H([(.34*sd, -1.75), (.34*sd, -2.1), (.36*sd, -2.38)], step=.03), -.55), X(H([(.34*sd, -2.02), (.24*sd, -2.2), (.23*sd, -2.32)], step=.03), -.55), X(H([(.34*sd, -2.02), (.45*sd, -2.15), (.46*sd, -2.28)], step=.03), -.55)], px(1.4), GOLD_D, 'out', jit=0)
        r = H([(-1.0, -.55), (-1.04, -1.15), (-.95, -1.70), (-.64, -2.03), (0, -2.13), (.64, -2.03), (.95, -1.70), (1.04, -1.15), (1.0, -.55)], step=.03); r = X(r, -.18); a.fill(r, base)
        with a.clip(r): mesh(r); a.rim(r, sheen, .55, .16, -.12, -.10); a.soft(X(circ(-.45, -1.78, .30, .13), -.2), '#b9a3c4', .35, .08)
        a.edge(r, px(4.2), '#0b070d'); return
    far = 1 if hd.yaw > .02 else -1 if hd.yaw < -.02 else 0
    for sd in (-1, 1):      # 망건 아래 살쩍
        if sd == far: continue
        h = H([(1.0*sd, -.62, 1), (.80*sd, -.56), (.90*sd, -.30), (.945*sd, .02), (.965*sd, .16, 1), (1.0*sd, -.12)], True, .03); hp = hd.p3(np.stack([h[:, 0], h[:, 1], np.full(len(h), .10)], -1)); a.fill(hp, '#17100f', .92); a.ink([hd.p3(np.array([[(.84+.03*i)*sd, -.56, .12], [(.915+.012*i)*sd, -.2, .12], [(.95+.004*i)*sd, .20+.02*i, .12]])) for i in range(5)], px(1.3), '#17100f', 'out', .8, jit=0)
    f = H([(-1.085, -.44), (-1.12, -.90), (-1.02, -1.32), (-.68, -1.55), (0, -1.63), (.68, -1.55), (1.02, -1.32), (1.12, -.90), (1.085, -.44)], step=.03); lo = H([(1.085, -.44), (.62, -.565), (0, -.61), (-.62, -.565), (-1.085, -.44)], step=.03)
    fz = .30*np.sqrt(np.clip(1-(f[:, 0]/1.13)**2, 0, 1)); f2 = np.stack([f[:, 0]*c+fz*k*1.2, f[:, 1]+fz*math.sin(hd.pitch)], -1); lz = .85*np.sqrt(np.clip(1-(lo[:, 0]/1.10)**2, 0, 1)); l2 = np.stack([lo[:, 0]*c+lz*k*.75, lo[:, 1]+lz*math.sin(hd.pitch)*.8], -1); s = np.concatenate([f2, l2[1:-1]]); a.fill(s, base)
    with a.clip(s):
        mesh(s); a.rim(s, '#050307', .8, .10, .05, .06); a.soft(np.array([-.42+k*.5, -1.27])+circ(0, 0, .38, .13), '#c3afcf', .42, .085)
        mid = np.array([k*.80, -.60]); L = H([mid, (-.42+k*.6, -.90), (-1.02*c+k*.1, -1.18)], step=.03); R = H([mid, (.42+k*.6, -.90), (1.02*c+k*.1, -1.18)], step=.03)     # 앞에서 갈라지는 끈
        a.ink([L, R], px(11), '#0b070d', 'even', jit=0); a.ink([L, R], px(7.5), '#3a2b45', 'even', jit=0); a.line([L+(0, -.052), L+(0, .052), R+(0, -.052), R+(0, .052)], px(1.6), GOLD)
        up = l2+np.array([0, -.115]); a.ink(up, px(2.0), GOLD, 'even', jit=0)
    a.edge(s, px(4.6), '#0b070d'); a.ink(l2+np.array([0, -.025]), px(3.2), GOLD, 'even', jit=0)
    m = np.array([k*.83, -.735]); a.fill(circ(*m, .105), '#0b070d'); a.fill(circ(*m, .088), GOLD); a.fill(circ(*m, .058), '#c62f20', foil=0); a.fill(circ(m[0]-.018, m[1]-.02, .017), '#ffd9c0', foil=0)      # 앞 장식 구슬


# ───────────────────────── 손 ─────────────────────────
def finger(a, pts, w0, w1, sk='king', nail=True, lw=2.4, kn=True):
    """손가락 하나: 뿌리 → 끝. 마디 주름과 손톱."""
    base, shade, cheek, ln = SK[sk]; q = H(pts); s = ink_poly(q, 1.0, [(0, w0), (.45, w0*.92+w1*.04), (.62, w0*.30+w1*.72), (.9, w1), (1, w1*.78)]); a.fill(s, base)
    with a.clip(s): a.rim(s, shade, .55, w1*.30, 1.5, 2.5); a.soft(ink_poly(q-(0, w1*.12), w1*.22, 'mid'), '#fff3e2', .45, w1*.10)
    a.edge(s, lw, ln, k=.2)
    if kn:
        for t in (.40, .68): p0, g = along(q, t); n = np.array([-math.sin(g), math.cos(g)]); a.ink(H([p0-n*w1*.26+(1, 0), p0+(1.6, 0), p0+n*w1*.22+(1, 0)]), 1.1, ln, 'mid', .55, jit=0)
    if nail: p0, an = along(q, .925); e = xf(circ(0, 0, w1*.32, w1*.25), p0[0], p0[1], 1, float(an)); a.fill(e, '#ffe6d8', .95); a.line(e, .9, ln, .6, closed=True)


def palm(a, pts, sk='king', lw=2.6, ink_from=None):
    """손등·손바닥 덩어리. ink_from=(t0,t1) 구간만 외곽선."""
    base, shade, cheek, ln = SK[sk]; s = H(pts, True) if len(pts[0]) > 2 or any(len(q) > 2 for q in pts) else Hc(pts); a.fill(s, base)
    with a.clip(s): a.rim(s, shade, .50, 9, 2, 4)
    if ink_from: n = len(s); i0, i1 = int(n*ink_from[0]), int(n*ink_from[1]); a.ink(np.vstack([s, s])[i0:i1], lw, ln, 'even')
    return s


def fist(a, x, y, s=1.0, sk='king', fx=False, rot=0.0, rod=None, slim=1.0):
    """세로 막대를 쥔 주먹(앞에서 본 모습). rod() 는 손바닥과 손가락 사이에 그려질 물건."""
    base, shade, cheek, ln = SK[sk]
    with a.at(x, y, s, rot, fx=fx):
        b = H([(34, -34), (12, -42), (-12, -36), (-24, -14), (-22, 22), (-8, 42), (22, 44), (48, 34), (60, 8), (54, -20)], True); a.fill(b, base)
        with a.clip(b): a.rim(b, shade, .6, 10, 2, 4)
        a.edge(b, 2.8, ln, k=.2)
    if rod: rod()
    with a.at(x, y, s, rot, fx=fx):
        for i, (yy, l, r_) in enumerate(((32, -20, 24), (14, -26, 27), (-5, -28, 28), (-24, -25, 27))): finger(a, [(r_, yy-2), (6, yy-5), (l*.75, yy-1), (l, yy+5)], 20.5*slim, 17*slim, sk, nail=False, kn=False)
        finger(a, [(36, -22), (20, -40), (2, -45), (-16, -39)], 20*slim, 15.5*slim, sk, kn=False)


# ───────────────────────── 문양 띠(선단) ─────────────────────────
def trim(a, q, w, base, motif='scroll', step=26, col=GOLD, lw=1.5, edge=True, ink=2.6, foil=1, ends=True):
    """곡선 q 를 따라 폭 w 의 무늬 띠."""
    q = resample(q, 1.5); g = np.gradient(q, axis=0); g /= np.hypot(*g.T)[:, None]+1e-9; n = np.stack([-g[:, 1], g[:, 0]], -1); A, B = q+n*w/2, q-n*w/2; s = np.concatenate([A, B[::-1]]); a.fill(s, base)
    L = np.hypot(*np.diff(q, axis=0).T).sum(); m = max(2, int(round(L/step))); c, an = along(q, (np.arange(m)+.5)/m); u = w/24
    M = dict(scroll=[ink_poly(H([(-13, 5), (-7, 7), (0, 0), (7, -7), (13, -5)], step=.8), 1.9, 'even'), ink_poly(spiral(-4, -3, 5.4, 1.2, 1.15, .7), 1.7, 'out'), ink_poly(spiral(4, 3, 5.4, 1.2, 1.15, .7+np.pi), 1.7, 'out')],
             diamond=[P([(-9, 0), (0, -7), (9, 0), (0, 7)]), circ(12.5, 0, 1.7)], dot=[circ(0, 0, 3.4), circ(0, 0, 3.4)], fret=[ink_poly(P(k), 2.0, 'even') for k in ([(-12, 7), (-12, -7), (4, -7)], [(4, -7), (4, 3), (-5, 3), (-5, -1)], [(-12, 7), (12, 7)])],
             lotus=[ink_poly(H([(-9, 5), (-8, -3), (-3, -7), (0, 1), (3, -7), (8, -3), (9, 5)], step=.8), 1.9, 'even'), ink_poly(H([(-9, 5), (0, 8), (9, 5)], step=.8), 1.9, 'even'), circ(0, 4, 1.8), circ(13, 0, 1.6)], wave=[ink_poly(circ(0, 5, r, a0=np.pi, a1=2*np.pi), 1.6, 'even') for r in (11, 7, 3)])[motif]
    with a.clip(s): a.fill([xf(k, x, y, u, float(t)) for (x, y), t in zip(c, an) for k in M], col, foil=foil)
    a.line([q+n*w*.40, q-n*w*.40], lw, col, foil=foil)
    if edge: a.ink([A, B], ink, INK, 'even')
    return s


# ───────────────────────── 고양이(금손) ─────────────────────────
def cat(a, x, y, s=1.0, fx=False, fur='#e2953c', dk='#a8541a', wh='#fff3e0', ln='#4a2410'):
    """금빛 고양이 머리(반폭 ≈ 56px)와 앞발. 숙종의 고양이 '금손'."""
    with a.at(x, y, s, fx=fx):
        for sd in (-1, 1):      # 귀
            e = H([(16*sd, -40, 1), (38*sd, -74), (45*sd, -78), (50*sd, -70), (55*sd, -20, 1)], True); a.fill(e, fur); i = H([(26*sd, -40, 1), (40*sd, -65), (47*sd, -30, 1)], True); a.fill(i, '#e9a58a')
            with a.clip(i): a.rim(i, '#a8452f', .6, 5)
            a.edge(e, 3.4, ln)
            a.ink([H([(28*sd+j*4*sd, -34), (34*sd+j*3*sd, -48), (39*sd+j*1.5*sd, -58)]) for j in range(3)], 1.6, wh, 'out', .9)
        h = Hc([(0, -48), (30, -45), (52, -24), (57, 4), (45, 30), (22, 43), (0, 46), (-22, 43), (-45, 30), (-57, 4), (-52, -24), (-30, -45)]); a.fill(h, fur)
        with a.clip(h):
            a.rim(h, dk, .55, 12, 3, 5); mz = Hc([(0, -8), (10, 6), (30, 14), (33, 32), (14, 46), (0, 48), (-14, 46), (-33, 32), (-30, 14), (-10, 6)]); a.soft(mz, wh, .98, 3.5); a.soft(circ(0, -20, 6, 26), wh, .55, 5)
            st = [H([(0, -50), (0, -38), (0, -26)]), H([(-10, -49), (-9, -39), (-6, -30)]), H([(10, -49), (9, -39), (6, -30)])]; a.ink(st, 5.2, dk, 'out', .95)
            for sd in (-1, 1): a.ink([H([(58*sd, -8), (46*sd, -4), (38*sd, 0)]), H([(59*sd, 6), (47*sd, 8), (39*sd, 9)]), H([(54*sd, 20), (45*sd, 20), (38*sd, 18)])], 4.6, dk, 'out', .9); a.ink(H([(17*sd, -27), (28*sd, -30), (40*sd, -24)]), 4.0, dk, 'both', .8)
        a.edge(h, 3.8, ln)
        for sd in (-1, 1):      # 지그시 감은 눈
            a.ink(H([(13*sd, -2), (20*sd, 4), (29*sd, 4), (37*sd, -5)]), 4.6, '#26120a', [(0, .3), (.4, 1), (1, .3)]); a.ink([H([(36*sd, -4), (42*sd, -7)]), H([(33*sd, -.5), (39*sd, -1)])], 1.9, '#26120a', 'out')
        n = Hc([(-6.5, 10), (0, 8.5), (6.5, 10), (2.5, 15.5), (0, 17), (-2.5, 15.5)]); a.fill(n, '#d9705c'); a.edge(n, 1.8, ln); a.ink([H([(0, 17), (0, 22), (-7, 27), (-14, 24)]), H([(0, 22), (7, 27), (14, 24)])], 2.4, ln)
        for sd in (-1, 1):
            a.ink([H([(20*sd, 18), (44*sd, 14), (70*sd, 18)]), H([(20*sd, 22), (46*sd, 23), (72*sd, 30)]), H([(19*sd, 26), (42*sd, 32), (64*sd, 43)])], 1.3, '#fffaf0', 'out', .95); a.fill([circ(17*sd, 17, 1.0), circ(21*sd, 21, 1.0), circ(16*sd, 23, 1.0)], ln)
    return a
