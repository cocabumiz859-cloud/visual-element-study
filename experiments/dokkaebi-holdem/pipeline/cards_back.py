"""카드 뒷면: 주칠(朱漆) 바탕에 금. 한가운데 두 도깨비가 입 하나를 나눠 쓰며 엽전을 문 귀면와 수막새 — 180도 돌려도 똑같다."""
from cards_orn import *
from cards_aces import *

LQ0, LQ1, DKR, LN = '#b52a1c', '#7c1711', '#240606', '#2c0806'      # 주칠 밝은 곳·어두운 곳, 막새 바탕, 금 둘레의 어두운 선
CX, CY = CW/2, CH/2


def fret_band(a, ins, w):
    """뇌문(번개무늬) 띠. ins = 띠 가운데의 들임."""
    L, T, R, B = ins, ins, CW-ins, CH-ins; k = w/2; a.fill([rrect(L-k, T-k, R-L+w, B-T+w, 26), rrect(L+k, T+k, R-L-w, B-T-w, 12)[::-1]], '#5c0f0a', eo=True)
    def cell(x, y, s, rot, fx=False): q = xf(P([(-10, 8), (-10, -8), (10, -8), (10, 4), (-3, 4), (-3, -2), (4, -2)]), x, y, s, rot, fx); a.line(q, 2.0*s, GOLD, join=cairo.LINE_JOIN_MITER, cap=cairo.LINE_CAP_SQUARE)
    s = w/27; st = 25*s
    for n0, f in ((int((R-L-w*1.6)/2/st), 'h'), (int((B-T-w*1.6)/2/st), 'v')):
        for i in range(n0):
            d = (i+.5)*st+w*.32
            for sg in (-1, 1):
                if f == 'h': cell(CX+sg*d, T, s, 0, sg < 0); cell(CX+sg*d, B, s, np.pi, sg > 0)
                else: cell(L, CY+sg*d, s, -np.pi/2, sg > 0); cell(R, CY+sg*d, s, np.pi/2, sg < 0)
    for x, y, h in ((CX, T, 0), (CX, B, 0), (L, CY, 1), (R, CY, 1)): a.fill(star(x, y, w*.30, w*.12, 4), GOLD)
    for x in (L, R):
        for y in (T, B): a.line(circ(x, y, w*.34), 1.8, GOLD, closed=True); [a.fill(xf(petal(w*.26, w*.29, 0), x, y, 1, j*np.pi/2+np.pi/4), GOLD) for j in range(4)]


def panel(d=0.0, r=30):
    """안쪽 판: 모서리를 오목하게 판 네모."""
    L, T, R, B = 74+d, 74+d, CW-74-d, CH-74-d; h = np.pi/2; f = lambda cx, cy, s, e: np.stack([cx+r*np.cos(np.linspace(s, e, 16)), cy+r*np.sin(np.linspace(s, e, 16))], -1)
    return np.concatenate([f(L, T, h, 0), f(R, T, 2*h, h), f(R, B, -h, -2*h), f(L, B, 0, -h)])


def leaves_on(q, T, l, da, r=1.0):
    """줄기 q 위 T 지점에서 da 만큼 벌어져 나가는 잎(끝이 살짝 말린다)."""
    out = []
    for t in T: e, h = along(q, t); h = float(h)+da; d = np.array([math.cos(h), math.sin(h)]); m = np.array([-d[1], d[0]])*(-1 if da > 0 else 1); out.append(H([tuple(e), tuple(e+d*l*.55-m*l*.05), tuple(e+d*l+m*l*.20)], step=.6))
    return out


def vine(a, main, branch, w=6.0, G=GOLD, ln=LN):
    """이어진 줄기 하나와 갈래들. 테두리를 모두 먼저 깔고 금을 올려 이음매가 없다. branch = [(t0, 중심, 반지름, 방향, 굵기, 회전수, 꽃)]"""
    st, lf, F = [(main, w, [(0, .35), (.12, 1), (.7, .8), (1, .25)])], [(q, w*1.9) for q in leaves_on(main, np.linspace(.09, .93, 11), 21, -.80)], []
    for t0, c, r, sd, bw, tn, fl in branch:
        if np.ndim(t0) == 0: p0, h = along(main, t0); h = float(h)
        else: p0, h = np.asarray(t0[:2], float), t0[2]
        d = np.array([math.cos(h), math.sin(h)]); q = tendril(tuple(p0), tuple(p0+d*r*.42), c, r, sd, tn, .7, .19); st.append((q, bw, [(0, .55), (.3, 1), (1, .62)])); F.append((c, r, bw, fl)); lf += [(z, bw*2.1) for z in leaves_on(q, (.30, .42, .54), r*.46+5, -.92*sd)]+[(z, bw*1.8) for z in leaves_on(q, (.24,), r*.36+4, .95*sd)]
    pl = [(0, .28), (.42, 1), (.8, .5), (1, .05)]
    for q, bw in lf: a.ink(q, bw+3.4, ln, pl, jit=0)
    for q, bw, pr in st: a.ink(q, bw+3.4, ln, pr, jit=0)
    for q, bw in lf: a.ink(q, bw, G, pl, jit=0)
    for q, bw in lf: a.ink(q, bw*.13, ln, 'out', .8, jit=0)
    for q, bw, pr in st: a.ink(q, bw, G, pr, jit=0)
    for c, r, bw, fl in F:
        if fl:
            with a.at(*c): fl(a)
        else: a.fill(circ(c[0], c[1], bw*.95+1.5), ln); a.fill(circ(c[0], c[1], bw*.95), G)


def bosang(a, r, ln=LN, ctr='#c8321f'):
    """보상화: 금 꽃잎 여덟과 붉은 꽃술."""
    for n, L, w, off in ((8, 1.0, .74, 0), (8, .68, .50, .5)):
        for i in range(n):
            s = xf(petal(w*r, L*r, 0, tip=.10), 0, 0, 1, (i+off)*2*np.pi/n); a.fill(s, GOLD)
            with a.clip(s): a.soft(xf(circ(0, -L*r*.30, w*r*.20, L*r*.30), 0, 0, 1, (i+off)*2*np.pi/n), '#7a3c0c', .8, r*.05)
            a.line(s, max(1.3, r*.045), ln, closed=True)
    a.fill(circ(0, 0, r*.25), ln); a.fill(circ(0, 0, r*.19), ctr, foil=0); a.fill([circ(r*.31*math.cos(t), r*.31*math.sin(t), r*.040) for t in np.linspace(0, 2*np.pi, 13)[:-1]], '#ffe9b0')


def ruyi(a, y, s):
    """여의두: 막새 위아래에 얹힌 구름머리 장식(위쪽 기준, 밑변이 y)."""
    with a.at(0, y, s):
        R_ = [(0, -118, 1), (9, -98), (26, -91), (50, -92), (74, -76), (76, -50), (56, -36), (40, -42, 1), (50, -22), (74, 8, 1)]; c = np.concatenate([H(R_, step=.8)[:-1], P([(74, 8), (-74, 8)]), H([(-p[0],)+tuple(p[1:]) for p in R_[::-1]], step=.8)[1:-1]]); a.line(c, 8, LN, closed=True); a.fill(c, '#7a1610'); a.rim(c, '#2a0504', .6, 9, 0, 3); a.line(c, 4.2, GOLD, closed=True)
        a.ink([tendril((sg*4, -14), (sg*14, -30), (sg*49, -66), 14.5, sg, 1.15, .6, .22) for sg in (-1, 1)], 4.6, GOLD, [(0, .7), (.4, 1), (1, .7)], jit=0); a.ink([H([(sg*12, -10), (sg*30, -12), (sg*52, 0)], step=.8) for sg in (-1, 1)], 3.6, GOLD, 'both', jit=0)
        f = H([(0, -92, 1), (10, -70), (10, -52), (0, -42), (-10, -52), (-10, -70)], True); a.fill(f, GOLD); a.fill(circ(0, -57, 4.8), '#c8321f', foil=0)


def two_goblins(a, s=106):
    """한 입을 나눠 쓰는 두 도깨비. 원점 = 엽전 한가운데."""
    o = .055; half = [P([(-9, -9), (9, -9), (9, 0), (-9, 0)]), P([(-9, 0), (9, 0), (9, 9), (-9, 9)])]
    def twice(fn):
        for i in (0, 1):
            with a.at(0, 0, s):
                with a.clip(half[i]):
                    with a.at(rot=i*np.pi):
                        with a.at(0, -.16): fn()
    q = H([(0, -1.50), (.40, -1.48), (.80, -1.28), (1.01, -.88), (1.11, -.44), (1.13, 0)], step=.02); up = np.concatenate([mir(q)[:-1], q]); sk = np.concatenate([up, -up[1:-1]])
    twice(lambda: (wisp(a, 0, -1.72, .26, 1), mane(a, ln=DKR, o=o, full=False, dots=False), horn(a, o=o, ln=DKR, lean=-.02), ears(a, ln=DKR, o=o)))
    with a.at(0, 0, s):
        for sg in (-1, 1): lick(a, H([(1.0*sg, 0), (1.6*sg, 0), (2.18*sg, 0)], step=.02), .15, GOLD, DKR, .045, ((0, .8), (.6, 1), (1, .1)), False)
        a.fill(sk, GOLD)
        with a.clip(sk): a.rim(sk, '#8a5512', .55, .15, .02, .03)
        a.line(sk, o*1.6, DKR, closed=True)
    twice(lambda: goblin(a, ln=DKR, o=o, jaw=False, skin=False))
    with a.at(0, 0, s):
        e = [(.72, -.255), (.34, -.335), (0, -.31), (-.34, -.335), (-.72, -.255)]; m = H([(1.0, 0, 1)]+[(x, y) for x, y in e]+[(-1.0, 0, 1)]+[(-x, -y) for x, y in e], True, .02); lip = H([(1.09, 0, 1)]+[(x*1.05, y*1.27) for x, y in e]+[(-1.09, 0, 1)]+[(-x*1.05, -y*1.27) for x, y in e], True, .02)
        a.fill(lip, DKR); a.line(lip, o*.4, GOLD, closed=True); a.fill(m, '#4a0b08', foil=0); a.rim(m, '#140202', .8, .10)
        yeopjeon(a, 0, 0, .265); a.line(circ(0, 0, .275), .03, DKR, closed=True)
        with a.clip(m):
            for g in (0, np.pi):
                with a.at(rot=g):
                    for sg in (-1, 1):
                        for x, w, h in ((.084, .160, .155), (.254, .160, .165), (.416, .145, .175)): p = rrect(x*sg-w/2, -.46, w, .46-.345+h, .040); a.fill(p, TOOTH, foil=0); a.rim(p, '#c9a06a', .5, .03, 0, -.02); a.line(p, o*.55, DKR, closed=True)
        a.line(m, o*1.1, DKR, closed=True)
        for g in (0, np.pi):
            with a.at(rot=g):
                for sg in (-1, 1): f = H([(.50*sg, -.36, 1), (.76*sg, -.30, 1), (.79*sg, -.14), (.70*sg, .035, 1), (.60*sg, -.10), (.53*sg, -.22)], True, .02); a.fill(f, TOOTH, foil=0); a.rim(f, '#b98a4a', .7, .05, .02, 0); a.line(f, o*.95, DKR, closed=True)


def back_art(scale=2):
    a = Art(scale=scale); a.fill(rrect(13, 13, CW-26, CH-26, 30), GOLD); a.fill(rrect(18, 18, CW-36, CH-36, 26), '#5c0f0a'); a.line(rrect(23.5, 23.5, CW-47, CH-47, 21), 1.4, GOLD, closed=True)
    fret_band(a, 44, 27); a.line(rrect(62.5, 62.5, CW-125, CH-125, 10), 1.4, GOLD, closed=True); p = panel(-3.5, 27); a.fill(p, GOLD); q = panel(0); a.fill(q, '#8f1d13')
    with a.clip(q):
        g = circ(CX, CY, 420, 560); a.fill(q, LQ1); a.soft(circ(CX, CY, 250, 380), LQ0, 1.0, 95); a.tile(q, m_chilbo('#d9a24a', 17, 1.05, 1), 17*math.sqrt(2), 17*math.sqrt(2)*.5, a=.34)
    a.line(panel(7, 28), 1.3, GOLD, closed=True)
    for sx in (1, -1):
        for sy in (1, -1):
            with a.at(CX, CY, 1, 0 if sy > 0 else np.pi, fx=sx*sy < 0): quadrant(a)
    with a.at(CX, CY):
        for g in (0, np.pi):
            with a.at(rot=g): ruyi(a, -286, 1.12)
        a.fill(circ(0, 0, 291), LN); a.fill(circ(0, 0, 287), GOLD); a.fill(circ(0, 0, 281), '#7a1610'); a.line(circ(0, 0, 276), 1.3, GOLD, closed=True); t = np.linspace(0, 2*np.pi, 49)[:-1]+np.pi/48
        a.fill([circ(266*math.cos(u), 266*math.sin(u), 6.6) for u in t], '#2c0806'); a.fill([circ(266*math.cos(u), 266*math.sin(u), 5.3) for u in t], GOLD); a.fill(circ(0, 0, 256), GOLD); a.fill(circ(0, 0, 251.5), DKR); M = circ(0, 0, 251.5)
        with a.clip(M): a.rim(M, '#000000', .7, 26); a.soft(circ(0, 0, 150), '#6a140e', .8, 50); r = np.random.default_rng(12).uniform(-250, 250, (300, 2)); r = r[np.hypot(*r.T) > 120]; a.fill([circ(x, y, 1.3) for x, y in np.vstack([r, -r])], GOLD, .8); two_goblins(a)
        a.line(circ(0, 0, 246), 1.2, GOLD, closed=True)
    return a


def quadrant(a):
    """오른쪽 위 사분면의 당초(원점 = 카드 한가운데)."""
    F = lambda r: (lambda a: bosang(a, r)); m = H([(24, -424), (74, -441), (150, -437), (226, -432), (275, -400), (291, -334), (289, -250), (295, -180), (291, -112), (298, -52)])
    vine(a, m, [(.115, (122, -388), 33, 1, 4.8, 1.25, None), (.20, (217, -352), 58, 1, 5.6, 1.0, F(41)), (.50, (258, -262), 25, 1, 4.4, 1.2, None), (.645, (273, -193), 18, 1, 4.0, 1.2, None), (.785, (281, -132), 12.5, 1, 3.4, 1.15, None), (.150, (143, -298), 18, 1, 4.2, 1.2, None), ((86, -354, 1.9), (107, -320), 11.5, -1, 3.4, 1.1, None)])


def lacquer(w, h, seed=4):
    """옻칠 결: 붓 자국과 얼룩(곱하기, 평균 1)."""
    return 1+_n(h, w, 5, seed, 3)*.10+_n(h, w, 260, seed+1, 1)*.018


def _n(*k):
    from cards_ink import _noise
    return _noise(*k)


def back(scale=2, W=1024, H_=1432):
    """(색, 금박, 노멀) 0..1. 위 절반을 180도 돌려 아래에 붙이므로 회전 대칭이 정확하다."""
    a = back_art(scale); h, w = CH*scale, CW*scale; bg = np.ones((h, w, 3), np.float32)*np.array(hexc('#3a0907'), np.float32); rgb, f = compose(a, 1, bg); rgb = rgb*(lacquer(w, h)[..., None]*(1-f[..., None])+f[..., None]); rgb = resize(np.clip(rgb, 0, 1), W, H_); f = resize(f, W, H_)
    for z in (rgb, f): z[H_//2:] = z[:H_//2][::-1, ::-1]
    ht = gaussian_filter(f, .9)*1.0+gaussian_filter(f, 2.6)*.6+_n(H_, W, 230, 9, 1)*.10; ht[H_//2:] = ht[:H_//2][::-1, ::-1]; dy, dx = np.gradient(ht); n = np.stack([-dx*1.5, dy*1.5, np.ones_like(ht)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return rgb, f, (n*.5+.5).astype(np.float32)
