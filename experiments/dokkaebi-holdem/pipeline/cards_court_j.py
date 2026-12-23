"""젊은 무사(J) 네 장: ♠ 전립 쓴 궁수, ♥ 주립 쓴 풍류객, ♦ 초립 쓴 매사냥꾼(시치미), ♣ 조우관 쓴 화랑(만파식적)."""
from cards_court_q import *


# ───────────────────────── 관모 ─────────────────────────
def manggeon(a, hd, col='#17100f', jade='#e8a23a'):
    """이마를 두른 망건과 풍잠, 관자놀이 살쩍."""
    P_ = hd.p; up = P_(H([(-1.0, -.98), (-.6, -1.02), (0, -1.04), (.6, -1.02), (1.0, -.98)], step=.03)); lo = P_(H([(-.965, .05), (-.92, -.34), (-.62, -.62), (0, -.70), (.62, -.62), (.92, -.34), (.965, .05)], step=.03)); s = np.concatenate([up, lo[::-1]]); a.fill(s, col)
    with a.clip(s): x0, y0, x1, y1 = bbox(s); L = [P([(x0-1+i*.06, y0), (x0-1+i*.06+(y1-y0)*.6, y1)]) for i in range(int((x1-x0+2)/.06))]; a.line(L+[np.stack([x0+x1-q[:, 0], q[:, 1]], -1) for q in L], .8/88, '#6a5a58', .35)
    a.ink(lo, 2.4/88, '#0a0706', 'both', jit=0); c = P_(np.array([[0, -.76]]))[0]; q = Hc([(-.10, 0), (0, -.065), (.10, 0), (0, .055)], .02)+c; a.fill(q, jade); a.edge(q, 2.2/88, INK, k=.2); a.fill(circ(c[0]-.03, c[1]-.02, .018), '#fff3d0')


def beads(a, hd, top=-.50, drop=1.25, c0='#e08a1e', c1='#3a1a10', r=.062, y1=1.62):
    """갓끈: 큰 밀화 구슬과 작은 구슬을 번갈아 꿴다."""
    k = math.sin(hd.yaw); c = math.cos(hd.yaw); L = H([(-.98*c+k*.1, top), (-1.02*c+k*.1, .40), (-.72*c+k*.3, 1.20), (k*.5, y1), (.72*c+k*.3, 1.20), (1.02*c+k*.1, .40), (.98*c+k*.1, top)], step=.02); a.line(L, .022, '#5a2a14'); d = np.hypot(*np.diff(L, axis=0).T).sum(); n = int(d/(r*2.7)); p, _ = along(L, (np.arange(n)+.5)/n)
    for i, (x, y) in enumerate(p):
        q = r if i % 2 == 0 else r*.62; a.fill(circ(x, y, q+.018), INK); a.fill(circ(x, y, q), c0 if i % 2 == 0 else c1); a.fill(circ(x-q*.3, y-q*.35, q*.28), '#fff0cc', .9)
    e = np.array([k*.5, y1]); b = P([e, e+(.05, .30), e+(.0, .58)]); a.line(b, .022, '#5a2a14')
    for i in range(5): t = i/4; x, y = along(H(b, step=.02), t)[0]; q = (.075, .045, .06, .045, .085)[i]; a.fill(circ(x, y, q+.018), INK); a.fill(circ(x, y, q), c0 if i != 1 else '#3f8f86'); a.fill(circ(x-q*.3, y-q*.35, q*.28), '#fff0cc', .9)


def feather(a, q, w, kind='peacock', ln='#10201c'):
    """깃털: 공작(눈꼴무늬) / 꿩 꽁지(줄무늬) / 흰 호수."""
    q = H(q, step=.02) if len(q) < 40 else q; c, an = along(q, np.linspace(.04, .985, 64)); n = len(c); L, R_ = [], []
    if kind == 'pheasant':
        b = ink_poly(q, w, [(0, .5), (.4, 1), (.8, .7), (1, .05)]); a.fill(b, '#c98a3c')
        with a.clip(b): T = np.linspace(.05, .97, 22); c2, a2 = along(q, T); a.line([P([p+w*.6*np.array([math.cos(g+2.2), math.sin(g+2.2)]), p, p+w*.6*np.array([math.cos(g-2.2), math.sin(g-2.2)])]) for p, g in zip(c2, a2)], w*.13, '#3a1c10'); a.rim(b, '#5a2c10', .5, w*.12)
        a.ink(q, w*.09, '#fff0d0', 'out', jit=0); a.edge(b, .035, ln, k=.2); return
    cols = {'peacock': ('#1f6f5a', '#4fb08a'), 'white': ('#e9e0c8', '#ffffff')}[kind]; W = np.interp(np.linspace(0, 1, n), [0, .15, .6, .9, 1], [.25, .7, 1, 1.05, .5])*w
    for i, (p, g, v) in enumerate(zip(c, an, W)):
        for s in (-1, 1): d = np.array([math.cos(g+s*.62), math.sin(g+s*.62)]); (L if i % 2 else R_).append(H([tuple(p), tuple(p+d*v*.34+np.array([0, .01])), tuple(p+d*v*.62)], step=.03))
    a.ink(L+R_, w*.16, ln, 'out', jit=0); a.ink(L, w*.10, cols[0], 'out', jit=0); a.ink(R_, w*.10, cols[1], 'out', jit=0); a.ink(q, w*.11, '#f0d890' if kind == 'peacock' else '#b9a070', 'out', jit=0)
    if kind == 'peacock':
        e, g = along(q, .955); g = float(g)
        for rx, ry, col, fo in ((.46, .36, INK, 0), (.42, .32, GOLD, 1), (.31, .24, '#2f9a8a', 0), (.21, .165, '#1a3f8c', 0), (.10, .08, '#0a1230', 0)): a.fill(xf(circ(0, 0, rx*w, ry*w), e[0], e[1], 1, g), col, foil=fo)


def jeonrip(a, hd, part, felt='#1b1820', under='#a3231a', sheen='#5d5468', band=GOLD, tass='#c22a1c', plume='peacock', bx=2.15):
    """전립: 둥근 모자집과 넓은 벙거지 챙. 0 = 뒤(상모·깃), 1 = 앞."""
    k = math.sin(hd.yaw); X = k*.14; cy = -.86; ry = .30
    if part == 0:
        s = 1 if k <= 0 else -1; feather(a, [(X, -1.98), (.55*s+X, -2.42), (1.20*s+X, -2.34), (1.72*s+X, -1.86), (1.98*s+X, -1.20)], .52, plume); return
    br = xf(circ(0, 0, bx, ry), X, cy, 1, 0); a.fill(br, felt)
    with a.clip(br): a.rim(br, sheen, .45, .10, -.05, -.05); a.soft(xf(circ(0, 0, .9, .06), X-.7, cy+.10), sheen, .5, .06); a.line(xf(circ(0, 0, bx*.90, ry*.86), X, cy), .022, band, closed=True)
    a.edge(br, 4.6/88, '#0a0706', k=.35)
    cr = H([(-.90+X, cy+.05, 1), (-.92+X, -1.24), (-.70+X, -1.66), (X, -1.86), (.70+X, -1.66), (.92+X, -1.24), (.90+X, cy+.05, 1), (.5+X, cy+.155), (X, cy+.185), (-.5+X, cy+.155)], True, .03); a.fill(cr, felt)
    with a.clip(cr):
        a.rim(cr, '#050305', .8, .13, .07, .05); a.soft(xf(circ(0, 0, .26, .22), X-.36, -1.52, 1, -.5), sheen, .75, .09); bd = H([(-.95+X, cy-.10), (-.5+X, cy+.035), (X, cy+.065), (.5+X, cy+.035), (.95+X, cy-.10)], step=.03); a.ink(bd, .20, INK, 'even', jit=0); a.ink(bd, .155, tass, 'even', jit=0); a.line([bd+(0, .06), bd-(0, .06)], .020, band)
        for t in np.linspace(.1, .9, 9): p, g = along(bd, t); q = xf(P([(-.05, 0), (0, -.042), (.05, 0), (0, .042)]), p[0], p[1], 1, float(g)); a.fill(q, band)
    a.edge(cr, 4.2/88, '#0a0706', k=.3)
    for sd, x0 in ((-1, 0), (1, 0)):      # 상모 술
        S = [H([(X+u*.05, -1.96), (X+sd*(.18+.22*u), -1.92+.05*u), (X+sd*(.34+.30*u), -1.62+.03*u), (X+sd*(.36+.36*u), -1.30-.05*u)], step=.03) for u in np.linspace(.0, 1, 8)]; a.ink(S, .070, '#6a0f0c', 'out', jit=0); a.ink(S, .040, tass, 'out', jit=0)
    fin = H([(X-.13, -1.83, 1), (X-.10, -1.97), (X-.06, -2.02), (X-.10, -2.12), (X, -2.26), (X+.10, -2.12), (X+.06, -2.02), (X+.10, -1.97), (X+.13, -1.83, 1)], True, .02); a.fill(fin, GOLD); a.edge(fin, .038, INK, k=.2); a.fill(circ(X, -2.10, .045), '#c62f20', foil=0)


def jurip(a, hd, part, lac='#b3261c', dk='#5e0e0c', bx=2.18):
    """주립: 붉은 옻칠 갓에 흰 호수(깃)를 꽂았다."""
    k = math.sin(hd.yaw); X = k*.14; cy = -.86; ry = .28
    if part == 0:
        for sx, y1 in ((-.62, -2.44), (.62, -2.44)): feather(a, [(sx+X, -1.50), (sx*1.18+X, -1.95), (sx*1.75+X, y1)], .34, 'white', '#6a5a3a')
        return
    br = circ(X, cy, bx, ry); a.fill(br, lac)
    with a.clip(br): a.line([P([(X, cy), (X+bx*1.1*math.cos(t), cy+ry*1.1*math.sin(t))]) for t in np.linspace(0, 2*np.pi, 91)[:-1]], .010, dk, .55); a.line([circ(X, cy, bx*u, ry*u) for u in np.linspace(.5, .95, 8)], .010, dk, .55, closed=True); a.rim(br, dk, .5, .09, .04, .04)
    a.edge(br, 4.6/88, INK, k=.35); a.line(circ(X, cy, bx*.965, ry*.95), .022, GOLD, closed=True)
    cr = H([(-.84+X, cy+.05, 1), (-.80+X, -1.30), (-.72+X, -1.92, 1), (-.4+X, -1.985), (X, -2.0), (.4+X, -1.985), (.72+X, -1.92, 1), (.80+X, -1.30), (.84+X, cy+.05, 1), (.5+X, cy+.155), (X, cy+.185), (-.5+X, cy+.155)], True, .03); a.fill(cr, lac)
    with a.clip(cr): x0, y0, x1, y1 = bbox(cr); a.line([P([(x, y0), (x, y1)]) for x in np.arange(x0, x1, .055)]+[P([(x0, y), (x1, y)]) for y in np.arange(y0, y1, .055)], .010, dk, .55); a.rim(cr, dk, .75, .12, .07, .04); a.soft(circ(X-.38, -1.55, .10, .36), '#ffb08a', .55, .07); bd = H([(-.90+X, cy-.09), (-.5+X, cy+.04), (X, cy+.07), (.5+X, cy+.04), (.90+X, cy-.09)], step=.03); a.ink(bd, .17, INK, 'even', jit=0); a.ink(bd, .125, '#1c1420', 'even', jit=0); a.line([bd+(0, .045), bd-(0, .045)], .018, GOLD)
    a.edge(cr, 4.2/88, INK, k=.3); tp = circ(X, -1.93, .72, .075); a.fill(tp, lite(lac, .18)); a.edge(tp, 3.0/88, INK, k=.2); fin = circ(X, -2.03, .085); a.fill(fin, GOLD); a.edge(fin, .03, INK, k=.2)
    for sx in (-.20, .28): feather(a, [(sx+X, -1.02), (sx*1.3+X, -1.55), (sx*2.6+X, -2.42)], .30, 'white', '#6a5a3a')
    g = Hc([(X-.04, -1.12), (X+.04, -1.20), (X+.14, -1.12), (X+.04, -1.0)], .02); a.fill(g, GOLD); a.edge(g, .03, INK, k=.2); a.fill(circ(X+.045, -1.105, .035), '#3f8f86', foil=0)


def _unit(a, x, y, fn):
    """얼굴 단위 좌표 안에서 픽셀 단위 그림을 부른다."""
    with a.at(x, y, 1/88): fn()


def chorip(a, hd, part, straw='#e0b04a', dk='#7a4a14', bx=1.72):
    """초립: 누런 풀로 엮은 갓. 꿩 깃과 꽃을 꽂은 초립동."""
    k = math.sin(hd.yaw); X = k*.14; cy = -.86; ry = .27
    if part == 0:
        s = 1 if k <= 0 else -1; feather(a, [(.52*s+X, -1.10), (.86*s+X, -1.90), (1.30*s+X, -2.62)], .26, 'pheasant'); feather(a, [(.60*s+X, -1.06), (1.10*s+X, -1.72), (1.76*s+X, -2.26)], .26, 'pheasant'); return
    def weave(s, st=.055): x0, y0, x1, y1 = bbox(s); a.line([P([(x0-1+x, y0), (x0-1+x+(y1-y0)*.9, y1)]) for x in np.arange(0, x1-x0+2, st)]+[P([(x1+1-x, y0), (x1+1-x-(y1-y0)*.9, y1)]) for x in np.arange(0, x1-x0+2, st)], .011, dk, .60)
    br = circ(X, cy, bx, ry); a.fill(br, straw)
    with a.clip(br): weave(br, .07); a.line([circ(X, cy, bx*u, ry*u) for u in (.72, .82, .92)], .016, dk, .7, closed=True); a.rim(br, dk, .55, .09, .04, .04)
    a.edge(br, 4.4/88, INK, k=.35)
    cr = H([(-.86+X, cy+.05, 1), (-.84+X, -1.30), (-.78+X, -1.72, 1), (-.4+X, -1.80), (X, -1.82), (.4+X, -1.80), (.78+X, -1.72, 1), (.84+X, -1.30), (.86+X, cy+.05, 1), (.5+X, cy+.155), (X, cy+.185), (-.5+X, cy+.155)], True, .03); a.fill(cr, straw)
    with a.clip(cr): weave(cr); a.rim(cr, dk, .75, .12, .07, .04); a.soft(circ(X-.38, -1.42, .10, .28), '#fff0b0', .7, .07); bd = H([(-.92+X, cy-.10), (-.5+X, cy+.035), (X, cy+.065), (.5+X, cy+.035), (.92+X, cy-.10)], step=.03); a.ink(bd, .20, INK, 'even', jit=0); a.ink(bd, .155, '#8c1a24', 'even', jit=0); a.line([bd+(0, .055), bd-(0, .055)], .020, GOLD)
    a.edge(cr, 4.2/88, INK, k=.3); tp = circ(X, -1.735, .775, .085); a.fill(tp, lite(straw, .25)); a.edge(tp, 3.0/88, INK, k=.2)
    s = 1 if k <= 0 else -1; [_unit(a, u*s+X, v, lambda r=r, c=c, t=t: plum(a, 0, 0, r, *c, t)) for u, v, r, c, t in ((.74, -1.20, 13, ('#fff0ea', '#e88a90', '#7a1a2a'), .9), (.52, -1.02, 19, ('#ffd9cc', '#d8485a', '#7a1a2a'), .3))]


def jougwan(a, hd, part, cap='#1f3a5f'):
    """조우관: 금동 관테에 꿩 꽁지깃 한 쌍을 세운 옛 화랑의 관."""
    k = math.sin(hd.yaw); X = k*.16
    if part == 0:
        for sd in (-1, 1): feather(a, [(.66*sd+X, -.98), (.98*sd+X, -1.86), (1.70*sd+X, -2.52)], .30, 'pheasant'); feather(a, [(.56*sd+X, -1.10), (.66*sd+X, -2.02), (1.02*sd+X, -2.70)], .30, 'pheasant')
        nb = H([(-.98+X, -.9), (-1.12+X, -.2), (-1.10+X, .6), (-1.22+X, 1.3), (-1.10+X, 2.0), (1.10+X, 2.0), (1.22+X, 1.3), (1.10+X, .6), (1.12+X, -.2), (.98+X, -.9)], True, .03); a.fill(nb, HB)      # 뒤로 늘인 긴 머리
        with a.clip(nb): a.ink([H([(u*.95+X, -.9), (u*1.08+X, .3), (u*1.02+X, 2.0)], step=.05) for u in np.linspace(-1, 1, 30)], 1.6/88, HS, 'both', .8, jit=0)
        a.edge(nb, 4.2/88, '#0a0706', k=.3); return
    cp = H([(-.98+X, -.58, 1), (-1.02+X, -1.06), (-.72+X, -1.56), (X, -1.86), (.72+X, -1.56), (1.02+X, -1.06), (.98+X, -.58, 1), (.5+X*1.5, -.74), (X*2.0, -.79), (-.5+X*1.5, -.74)], True, .03); a.fill(cp, cap)
    with a.clip(cp): a.tile(cp, m_cloud('#6f94cc', 2.2), 92, 60, sc=.0095, a=.6); a.rim(cp, '#081020', .7, .13, .06, .04); a.soft(circ(X-.42, -1.44, .24, .12), '#a8c4e8', .5, .08)
    a.edge(cp, 4.2/88, INK, k=.3); bd = H([(-1.02+X, -.66), (-.5+X*1.5, -.82), (X*2.0, -.87), (.5+X*1.5, -.82), (1.02+X, -.66)], step=.03); a.ink(bd, .27, INK, 'even', jit=0); a.ink(bd, .215, GOLD, 'even', jit=0); a.line([bd+(0, .078), bd-(0, .078)], .014, '#6a3c08', foil=0)
    for t in np.linspace(.08, .92, 11): p, g = along(bd, t); a.fill(circ(p[0], p[1], .036), '#6a3c08', foil=0); a.fill(circ(p[0], p[1], .022), '#e8472c' if int(round(t*100)) % 2 else '#3f8f86', foil=0)
    c = np.array([X*2.0, -1.12]); pl = H([(-.30, .20, 1), (-.34, -.02), (-.18, -.20), (-.08, -.40), (0, -.60, 1), (.08, -.40), (.18, -.20), (.34, -.02), (.30, .20, 1), (0, .13)], True, .02)+c; a.fill(pl, GOLD); a.edge(pl, .045, INK, k=.2)      # 불꽃 금장식
    a.ink([spiral(c[0]+sd*.13, c[1]+.0, .10, .02, sd*1.2, np.pi/2) for sd in (-1, 1)], .028, '#6a3c08', 'both', foil=0, jit=0); a.fill(circ(c[0], c[1]-.16, .062), INK); a.fill(circ(c[0], c[1]-.16, .046), '#c62f20', foil=0); a.fill(circ(c[0]-.014, c[1]-.175, .014), '#ffd9c8', foil=0)


# ───────────────────────── 철릭 ─────────────────────────
def cheollik(a, base, shade, lit, pat, sash='#8c1a14', collar=None, skirt=None, badge=None, inner='#f7efe0', sashp='diamond', neckfn=None, under='#3b6ea5'):
    """직령 철릭: 오른섶을 덮은 깃, 허리띠(광다회), 주름 잡힌 치마폭."""
    T = H([(-62, 402, 1), (-138, 428), (-204, 470), (-238, 560), (-226, 680), (-206, 752, 1), (-246, 880), (-292, 1090, 1), (292, 1090, 1), (246, 880), (206, 752, 1), (226, 680), (238, 560), (204, 470), (138, 428), (62, 402, 1)], True)
    cloth(a, T, base, shade, [([(-120, 470), (-134, 570), (-120, 700)], 1, 22, .9), ([(130, 470), (142, 570), (124, 700)], -1, 22, .9), ([(-60, 700), (-34, 724), (-30, 750)], 1, 12, .7), ([(70, 690), (44, 722), (40, 750)], -1, 12, .7)], pat, lit=lit)
    K = P([(-206, 780), (206, 780), (292, 1090), (-292, 1090)])
    with a.clip(T):
        if skirt: a.fill(K, skirt)
        for i, u in enumerate(np.linspace(-1, 1, 15)): fold(a, H([(u*196, 782), (u*214, 860), (u*272, 1092)]), dark(shade, .1), 2.6, 1 if u > 0 else -1, 17, .55, lc=dark(shade, .45), hl=lit)
    nk = H([(-56, 384, 1), (-48, 440), (-10, 530, 1), (30, 520, 1), (50, 440), (56, 384, 1)], True); a.fill(nk, SK['young'][0]); neckfn and neckfn()
    cw = collar or base
    for q, d in ((H([(-60, 384), (-46, 450), (30, 566)]), 1), (H([(62, 384), (44, 452), (-40, 590), (-128, 712)]), -1)):      # 안섶 → 겉섶
        g = np.gradient(q, axis=0); g /= np.hypot(*g.T)[:, None]; n = np.stack([-g[:, 1], g[:, 0]], -1)*(d if d > 0 else -1); n = n if (n[0]@np.array([-d, 0])) > 0 else -n
        b0, b1, b2, b3 = q, q+n*9, q+n*20, q+n*56; a.fill(np.concatenate([q-n*8, b0[::-1]]), under); a.ink(q-n*8, 2.2, INK, 'even'); s = np.concatenate([b1, b3[::-1]]); a.fill(s, cw)
        with a.clip(s): a.rim(s, shade, .55, 9, 0, 4); a.ink([q+n*15, q+n*50], 2.0, GOLD, 'even')
        a.ink([b1, b3], 3.4, INK, 'even'); w = np.concatenate([b0, b1[::-1]]); a.fill(w, inner); a.ink([b0, b1], 2.4, INK, 'even')
    if badge: badge(a)
    up = H([(-212, 738), (-110, 757), (0, 762), (110, 757), (212, 738)]); trim(a, up+(0, 21), 46, sash, sashp, 40, lw=1.8, ink=3.8)


def sash_knot(a, x, y, col='#8c1a14', dk='#3e0808', l=(170, 200)):
    """허리 앞 매듭과 늘어진 띠 끝."""
    for sd, L_ in ((-1, l[0]), (1, l[1])):
        q = H([(x, y), (x+sd*16, y+L_*.4), (x+sd*12, y+L_)]); s = ink_poly(q, 32, [(0, .5), (.3, .85), (1, 1)]); a.fill(s, col)
        with a.clip(s): a.rim(s, dk, .6, 7, 3, 0); a.ink([q+(-10, 0), q+(10, 0)], 1.6, GOLD, 'even'); e = q[-1]; a.line(P([e+(-20, -20), e+(20, -20)]), 2.2, GOLD); a.line(P([e+(-20, -14), e+(20, -14)]), 1.2, GOLD)
        a.edge(s, 3.4, INK, k=.3); e = q[-1]; a.ink([H([(e[0]+u, e[1]+2), (e[0]+u*1.1, e[1]+15), (e[0]+u*1.25, e[1]+30)]) for u in np.linspace(-13, 13, 8)], 4.0, INK, 'out'); a.ink([H([(e[0]+u, e[1]+2), (e[0]+u*1.1, e[1]+15), (e[0]+u*1.25, e[1]+30)]) for u in np.linspace(-13, 13, 8)], 2.4, GOLD, 'out')
    for sd in (-1, 1): b = Hc([(x, y), (x+sd*22, y-20), (x+sd*46, y-16), (x+sd*48, y+8), (x+sd*24, y+16)]); a.fill(b, col); a.rim(b, dk, .6, 8, 2, 4); a.edge(b, 3.4, INK, k=.3); a.ink(H([(x+sd*8, y-2), (x+sd*24, y-6), (x+sd*38, y-4)]), 2.2, dk, 'out')
    k = rrect(x-14, y-16, 28, 32, 9); a.fill(k, lite(col, .12)); a.rim(k, dk, .5, 6, 2, 3); a.edge(k, 3.4, INK, k=.3)


def tiger_roundel(a, x, y, r, ground='#8c1512', gold=GOLD, ln='#3a1206'):
    """무관의 호랑이 보: 민화 호랑이 얼굴."""
    with a.at(x, y, r):
        O = circ(0, 0, 1.0); a.fill(O, ground)
        with a.clip(O):
            a.rim(O, '#1a0404', .55, .12)
            for cx, cy, s, rt in ((-.74, -.52, .0062, -.7), (.76, -.50, .0062, .7), (-.78, .46, .0056, -2.2), (.78, .46, .0056, 2.2)): a.fill(xf([q for i_, q in enumerate(m_cloud(gold, 3.2)[0][0]) if i_ != 3], cx, cy, s, rt), gold, .9)
            for sd in (-1, 1): e = circ(.42*sd, -.54, .20); a.fill(e, gold); a.edge(e, .045, ln, k=.1); a.fill(circ(.42*sd, -.53, .10), ln)
            f = Hc([(0, -.68), (.40, -.60), (.66, -.26), (.68, .10), (.52, .44), (.26, .66), (0, .72), (-.26, .66), (-.52, .44), (-.68, .10), (-.66, -.26), (-.40, -.60)], .03); a.fill(f, gold); a.edge(f, .055, ln, k=.15)
            for sd in (-1, 1):
                a.ink([H([(.70*sd, -.14), (.54*sd, -.10), (.44*sd, -.02)], step=.03), H([(.71*sd, .06), (.56*sd, .08), (.47*sd, .12)], step=.03), H([(.64*sd, .28), (.52*sd, .26), (.44*sd, .26)], step=.03), H([(.50*sd, -.52), (.42*sd, -.40), (.36*sd, -.33)], step=.03), H([(.24*sd, -.66), (.21*sd, -.54), (.18*sd, -.46)], step=.03)], .085, ln, 'out', jit=0)
                a.fill(circ(.27*sd, -.10, .165), ln); a.fill(circ(.27*sd, -.10, .13), '#fff3da', foil=0); a.fill(circ(.25*sd, -.085, .068), '#c8321f', foil=0); a.fill(circ(.25*sd, -.085, .036), INK, foil=0); a.ink(H([(.06*sd, -.18), (.22*sd, -.31), (.46*sd, -.24)], step=.03), .080, ln, 'both', jit=0)
                mz = circ(.145*sd, .30, .185, .155); a.fill(mz, '#fff3da', foil=0); a.edge(mz, .035, ln, k=.1); a.fill([circ(sd*(.12+.06*i), .29+.05*(i % 2), .015) for i in range(3)], ln); a.ink([H([(.30*sd, .28), (.56*sd, .22), (.84*sd, .26)], step=.04), H([(.30*sd, .34), (.56*sd, .36), (.82*sd, .44)], step=.04)], .022, '#fff3da', 'out', foil=0, jit=0)
            n = H([(-.12, .10, 1), (0, .07), (.12, .10, 1), (.03, .22), (-.03, .22)], True, .02); a.fill(n, '#c8321f', foil=0); a.edge(n, .035, ln, k=.1); m = H([(-.20, .46), (0, .42), (.20, .46), (.10, .58), (-.10, .58)], True, .02); a.fill(m, '#6a0f0c', foil=0); a.edge(m, .03, ln, k=.1); a.fill([P([(sd*.13-.025, .45), (sd*.13+.025, .45), (sd*.13, .53)]) for sd in (-1, 1)], '#fff3da', foil=0)
            a.line([P([(-.10, -.52), (.10, -.52)]), P([(-.12, -.42), (.12, -.42)]), P([(-.10, -.32), (.10, -.32)]), P([(0, -.52), (0, -.32)])], .042, ln)
        a.line(circ(0, 0, .975), .050, gold, closed=True); a.line(circ(0, 0, .905), .014, gold, closed=True)


# ───────────────────────── 소품 ─────────────────────────
def horn_bow(a, x, y, s=1.0, lac='#1c1420'):
    """각궁: 크게 되휜 뿔활과 시위."""
    with a.at(x, y, s):
        U = [(0, 0), (-22, -52), (-52, -120), (-66, -196), (-50, -262), (-10, -306), (14, -340), (4, -378)]; up = H(U); dn = up*np.array([1, -1]); q = np.vstack([dn[::-1], up[1:]]); st = P([(6, -372), (34, 0), (6, 372)]); a.ink(H([(6, -372), (30, -150), (32, 0), (30, 150), (6, 372)]), 3.4, INK, 'even', jit=0); a.ink(H([(6, -372), (30, -150), (32, 0), (30, 150), (6, 372)]), 1.6, '#f3e6c8', 'even', jit=0)
        pr = [(0, .40), (.10, .62), (.30, 1), (.45, .82), (.5, 1.1), (.55, .82), (.70, 1), (.90, .62), (1, .40)]; a.ink(q, 27, INK, pr, jit=0); a.ink(q, 20.5, '#b8793a', pr, jit=0); a.ink(q+(4, 0), 7.0, '#7a4418', 'even', .55, jit=0); a.ink(q+(-4, 0), 4.0, '#f0c98a', 'even', .8, jit=0)
        for t, w, c in ((.06, 26, '#b8281c'), (.94, 26, '#b8281c'), (.20, 40, GOLD), (.80, 40, GOLD), (.33, 34, '#b8281c'), (.67, 34, '#b8281c')):
            c0 = int(len(q)*t); seg = q[max(0, c0-w//4):c0+w//4]; a.ink(seg, 24, INK, 'even', jit=0); a.ink(seg, 19, c, 'even', jit=0)
        g = q[int(len(q)*.455):int(len(q)*.545)]; a.ink(g, 31, INK, 'even', jit=0); a.ink(g, 25, '#8c1a14', 'even', jit=0); a.fill([circ(px, py, 5.0) for px, py in (q[3], q[-4])], GOLD)


def arrows(a, x, y, n=5, l=150, rot=.35, sp=.13):
    """등 뒤 화살통 위로 솟은 깃."""
    for i in range(n):
        with a.at(x+(i-(n-1)/2)*17, y+abs(i-(n-1)/2)*7, 1, rot+(i-(n-1)/2)*sp):
            a.line(P([(0, 60), (0, -l)]), 7.5, INK); a.line(P([(0, 60), (0, -l)]), 4.2, '#d9b36a')
            for sd in (-1, 1): f = H([(2*sd, -l+8, 1), (15*sd, -l+20), (17*sd, -l+66), (2*sd, -l+86, 1)], True); a.fill(f, '#f3ead6' if i % 2 else '#b8281c'); a.ink([P([(3*sd, -l+30+j*13), (15*sd, -l+22+j*13)]) for j in range(4)], 1.4, INK, 'out', .7); a.edge(f, 2.8, INK, k=.2)
            a.fill(rrect(-5, -l-9, 10, 16, 3), '#b8281c'); a.line(rrect(-5, -l-9, 10, 16, 3), 2.4, INK, closed=True)


def hawk(a, x, y, s=1.0, fx=False, part=0):
    """참매: 흰 가슴의 가는 가로줄, 금빛 눈. part 0 = 꽁지와 시치미(이름표·방울·흰 깃), 1 = 몸과 발."""
    bk, bd, wh, ln = '#4a5568', '#2b3342', '#fbf3e2', '#14161c'
    with a.at(x, y, s, fx=fx):
        if part == 0:
            t = H([(-6, 92, 1), (-24, 180), (-40, 296, 1), (-14, 309), (16, 301, 1), (27, 190), (30, 96, 1)], True); a.fill(t, '#8a8f98')
            with a.clip(t): a.ink([H([(-60, y0), (-10, y0+9), (40, y0+3)]) for y0 in (140, 170, 200, 230, 260, 288)], 12, bd, 'even', jit=0); a.line([P([(6, 90), (-28, 306)]), P([(16, 90), (-6, 308)])], 1.8, ln, .8); a.rim(t, ln, .5, 8, 3, 0)
            a.edge(t, 3.6, ln, k=.3)
            with a.at(-2, 62): a.ink(H([(-20, 176), (-52, 190), (-66, 214)]), 3.4, '#b8281c', 'even'); f = H([(-66, 206, 1), (-92, 226), (-104, 262), (-98, 286, 1), (-78, 262), (-62, 226)], True); a.fill(f, '#ffffff'); a.edge(f, 2.8, ln, k=.2); a.ink(H([(-66, 210), (-82, 244), (-96, 280)]), 1.8, '#8a8f98', 'out'); tg = rrect(-64, 208, 30, 42, 5); a.fill(tg, '#f0d6a0'); a.line(tg, 2.6, INK, closed=True); a.line([P([(-56, 219), (-42, 219)]), P([(-49, 219), (-49, 240)]), P([(-56, 230), (-42, 230)])], 2.4, '#7a1a10'); a.fill(circ(-22, 212, 10.5), GOLD); a.line(circ(-22, 212, 10.5), 2.6, INK, closed=True); a.line([P([(-30, 214), (-14, 214)]), P([(-22, 215), (-22, 222)])], 1.9, INK)
            return
        # 다리
        for lx in (-4, 26):
            a.ink(H([(lx, 92), (lx+1, 116), (lx-1, 132)]), 17, ln, 'even'); a.ink(H([(lx, 92), (lx+1, 116), (lx-1, 132)]), 11.5, '#e8b03a', 'even')
            for d in (-13, 0, 13): c = H([(lx-1, 130), (lx-1+d, 138), (lx-1+d*1.35, 151)]); a.ink(c, 11.5, ln, [(0, 1), (.7, .8), (1, .2)]); a.ink(c, 7, '#e8b03a', [(0, 1), (.6, .8), (.75, .5), (1, 0)])
        for lx in (-4, 26): p = Hc([(lx-15, 72), (lx+15, 72), (lx+13, 104), (lx, 118), (lx-13, 104)]); a.fill(p, wh); a.ink([H([(lx-12, 84+j*9), (lx, 87+j*9), (lx+12, 84+j*9)]) for j in range(3)], 1.8, '#8a8f98', 'both'); a.edge(p, 3.0, ln, k=.3)
        # 몸
        b = H([(-34, -66), (-52, -20), (-50, 40), (-24, 90), (14, 100), (48, 72), (62, 20), (56, -36), (34, -72)], True); a.fill(b, wh)
        with a.clip(b):
            a.rim(b, '#b9a88a', .55, 14, 4, 6)
            for j in range(15): yy = -44+j*10.0; a.ink([H([(-54+u*22, yy+(u % 2)*3), (-44+u*22, yy+5+(u % 2)*3), (-34+u*22, yy+(u % 2)*3)]) for u in range(6)], 2.5, '#6a7180', 'both', .9, jit=0)
        a.edge(b, 4.0, ln, k=.35)
        # 날개(접힘)
        w = H([(34, -70, 1), (66, -50), (84, 0), (82, 60), (66, 118), (48, 150, 1), (40, 110), (36, 50), (40, -10)], True); a.fill(w, bk)
        with a.clip(w): a.rim(w, bd, .7, 14, 5, 4); a.ink([H([(44+j*7, -34+j*4), (58+j*6, 30+j*6), (52+j*3, 130-j*10)]) for j in range(5)], 2.4, ln, 'both', .85); a.ink([circ(52+i*13+(j % 2)*6, -46+j*16, 10, a0=.2, a1=np.pi-.2) for j in range(4) for i in range(3)], 2.0, ln, 'both', .8)
        a.edge(w, 4.0, ln, k=.35); w2 = H([(-34, -64, 1), (-58, -30), (-62, 20), (-50, 66, 1), (-46, 20), (-42, -24)], True); a.fill(w2, bk); a.edge(w2, 3.4, ln, k=.3)
        # 머리
        h = H([(-38, -62), (-46, -92), (-34, -124), (-4, -138), (26, -126), (40, -96), (36, -62), (0, -48)], True); a.fill(h, bk)
        with a.clip(h): a.rim(h, bd, .6, 10, 4, 3); th = H([(-50, -82, 1), (-26, -80), (-8, -72), (14, -76), (34, -58, 1), (0, -40), (-44, -46, 1)], True); a.fill(th, wh); a.ink([H([(-34, -66), (-20, -62), (-6, -60)]), H([(-26, -54), (-10, -50), (8, -54)])], 2.2, '#6a7180', 'both'); br = H([(-40, -108), (-20, -116), (6, -112), (28, -100), (40, -84)]); a.ink(br, 9, wh, 'both')
        a.edge(h, 4.0, ln, k=.35)
        bkp = H([(-34, -98, 1), (-50, -100), (-66, -88), (-68, -70, 1), (-58, -76), (-40, -78, 1)], True); a.fill(bkp, '#2b3342'); a.edge(bkp, 3.0, ln, k=.2); ce = H([(-34, -100, 1), (-46, -101), (-50, -90), (-38, -80, 1)], True); a.fill(ce, '#e8b03a'); a.edge(ce, 2.6, ln, k=.2); a.fill(circ(-45, -93, 1.8), ln)
        a.fill(circ(-17, -95, 11.5), ln); a.fill(circ(-17, -95, 8.8), '#f0a824'); a.fill(circ(-18.5, -95, 4.6), ln); a.fill(circ(-20.5, -98, 1.9), '#ffffff'); a.ink(H([(-36, -106), (-20, -108), (0, -99)]), 5.0, ln, 'both')


def glove(a, x, y, s=1.0):
    """버렁: 매를 받는 두꺼운 가죽 장갑. 왼쪽 소매에서 나온 주먹."""
    L_, D, ln = '#9a5c32', '#341608', '#1e0c06'
    with a.at(x, y, s):
        cf = H([(-108, -56, 1), (-74, -44), (-36, -36, 1), (-36, 40, 1), (-74, 48), (-112, 60, 1), (-120, 2)], True); cloth(a, cf, '#7a3f22', D, [([(-104, -30), (-80, -10), (-78, 30)], 1, 12, .7)], rim=11, ew=4.0)
        with a.clip(cf): a.ink([H([(-104, -56), (-116, 2), (-106, 60)])], 12, GOLD, 'even'); a.ink([H([(-86, -50), (-97, 2), (-88, 56)])], 2.0, GOLD, 'even'); a.fill([circ(-101-7*math.cos(v*1.3), v*46, 2.6) for v in np.linspace(-.8, .8, 6)], '#7a1a10', foil=0)
        a.edge(cf, 4.0, INK, k=.25)
        h = H([(-46, -34), (-18, -44), (18, -42), (44, -34), (58, -12), (58, 16), (44, 38), (10, 47), (-24, 44), (-46, 34), (-52, 0)], True); a.fill(h, L_)
        with a.clip(h): a.rim(h, D, .62, 14, 5, 6); a.soft(circ(-6, -24, 34, 9, rot=-.05), '#e8b07a', .55, 7); a.ink([H([(-46, -20), (-30, -6), (-32, 26)]), H([(-52, -4), (-40, 8), (-44, 30)])], 2.6, ln, 'both', .7)
        for yy, x0 in ((-15, 12), (5, 8), (25, 12)): a.ink(H([(58, yy-1), (38, yy-3), (x0, yy+4)]), 3.6, ln, 'out'); a.soft(H([(56, yy+7), (36, yy+5), (x0+4, yy+10)]), '#e8b07a', .35, 3)
        a.edge(h, 4.2, INK, k=.3); th = H([(-30, -30), (-10, -46), (18, -51), (42, -44), (46, -32), (30, -26), (6, -26), (-14, -18)], True); a.fill(th, L_); a.rim(th, D, .5, 8, 2, 5); a.edge(th, 3.4, INK, k=.3); a.line(H([(-20, -28), (0, -38), (30, -38)]), 1.6, '#e8c48a', .9)


def flute(a, x0, y0, x1, y1, w=25):
    """대금(만파식적): 쌍골죽 마디와 취구·지공, 옥색 술."""
    d = math.atan2(y1-y0, x1-x0); L = math.hypot(x1-x0, y1-y0)
    with a.at(x0, y0, 1, d):
        b = rrect(0, -w/2, L, w, 6); a.grad(b, '#f0d48c', '#a8742a', (0, -w/2), (0, w/2)); a.line([P([(8, -w*.22), (L-8, -w*.22)])], 3.2, '#fff3c8', .7); a.line([P([(8, v), (L-8, v)]) for v in (-w*.02, w*.16)], 1.2, '#7a4a14', .5); a.edge(b, 4.0, INK, k=.3)
        for t in (.10, .27, .44, .61, .78, .94): X = L*t; a.line(P([(X, -w/2-1.5), (X, w/2+1.5)]), 7.5, INK); a.line(P([(X, -w/2+.5), (X, w/2-.5)]), 3.8, '#c99642')
        for t in (.02, .985): X = L*t; a.line(P([(X, -w/2-1), (X, w/2+1)]), 12, INK); a.line(P([(X, -w/2+.5), (X, w/2-.5)]), 7.6, GOLD)
        for t in (.355, .41, .50, .555, .67, .72, .86): a.fill(circ(L*t, -2, 4.6, 5.4), INK)


# ───────────────────────── 배경 ─────────────────────────
def banner(a, x, y0, y1, w, h, col, edge_, fx=False, sw=0.):
    """군기: 불꽃 술이 달린 깃발."""
    a.line(P([(x, y0-30), (x, y1)]), 11, INK); a.line(P([(x, y0-30), (x, y1)]), 6.6, '#8a4a24'); sp = H([(x, y0-92, 1), (x+13, y0-52), (x+5, y0-30, 1), (x-5, y0-30, 1), (x-13, y0-52)], True); a.fill(sp, '#eef2f4'); a.fill(H([(x, y0-92, 1), (x+13, y0-52), (x+5, y0-30, 1), (x, y0-30, 1)], True), '#7c8a96'); a.edge(sp, 3, INK); cu = circ(x, y0-28, 9, 5); a.fill(cu, GOLD); a.line(cu, 2.2, INK, closed=True); s = -1 if fx else 1
    fl = [(x, y0, 1)]; n = 6
    for i in range(n): u = (i+.5)/n; fl += [(x+s*(w*u), y0-8*math.sin(u*6+sw)-15), (x+s*(w*(i+1)/n), y0-8*math.sin((i+1)/n*6+sw), 1)]
    for i in range(5): u = (i+.5)/5; fl += [(x+s*(w+17), y0+h*u), (x+s*w, y0+h*(i+1)/5, 1)]
    for i in range(n): u = 1-(i+.5)/n; fl += [(x+s*(w*u), y0+h-8*math.sin(u*6+sw)+17), (x+s*(w*(1-(i+1)/n)), y0+h-8*math.sin((1-(i+1)/n)*6+sw), 1)]
    f = H(fl, True); a.fill(f, edge_); a.edge(f, 3.0, INK, k=.25); u = np.linspace(.0, .94, 30); top = np.stack([x+s*w*u, y0+5-8*np.sin(u*6+sw)], -1); bt = np.stack([x+s*w*u, y0+h-5-8*np.sin(u*6+sw)], -1); b = np.concatenate([top, bt[::-1]]); a.fill(b, col); a.rim(b, dark(col, .5), .5, 12, 4, 5); a.line(b, 2.2, GOLD, closed=True); return (x+s*w*.47, y0+h*.5)


def screen_storm(a):
    ground(a, '#d3dbde', '#a9b7be'); silk(a, '#6f8590', .20); disc(a, 268, 112, 44, '#fbf3da', .55)
    for x, y, w, s, f in ((210, 330, 150, 1.1, 0), (742, 180, 160, 1.15, 1), (760, 470, 170, 1.2, 1), (20, 560, 170, 1.2, 0), (24, 760, 180, 1.3, 0), (16, 930, 200, 1.5, 0), (640, 70, 120, .8, 1)): cloud_band(a, x, y, w, '#eef1ec', '#3f5a6a', s=s, fx=bool(f), lw=2.0)
    c = banner(a, 90, 520, 1050, 130, 120, '#1f3a70', '#c22a1c'); a.fill(xf(suit('s'), c[0], c[1], .74), GOLD)
    c = banner(a, 700, 130, 640, 120, 110, '#b8281c', GOLD, True, 2.); a.fill(xf(suit('s'), c[0], c[1], .68), '#fff3da')


def willow(a, x, y, L, seed, col='#6f9a4a', dk='#3a5a2a'):
    rg = np.random.default_rng(seed); s = rg.uniform(-1, 1); q = H([(x, y), (x+s*10, y+L*.35), (x+s*4, y+L*.7), (x-s*8, y+L)]); a.ink(q, 3.0, dk, 'out'); c, an = along(q, np.linspace(.06, .98, int(L/15))); lv = []
    for i, (p, g) in enumerate(zip(c, an)): t = float(g)+(.55 if i % 2 else -.55)+rg.uniform(-.15, .15); l = 26*rg.uniform(.8, 1.15); lv.append(H([tuple(p), tuple(p+np.array([math.cos(t), math.sin(t)])*l*.5+(0, -1)), tuple(p+np.array([math.cos(t), math.sin(t)])*l+(0, 4))]))
    a.ink(lv, 8.6, dk, 'mid', jit=0); a.ink(lv, 6.2, col, 'mid', jit=0); a.ink(lv, 1.2, '#dbe8a8', 'both', .8, jit=0)


def swallow(a, x, y, s, fx=False, rot=0.):
    with a.at(x, y, s, rot, fx=fx):
        w1 = H([(-4, -4, 1), (-20, -34), (-52, -58, 1), (-34, -20), (6, 4, 1)], True); w2 = H([(2, -4, 1), (26, -30), (62, -40, 1), (34, -8), (10, 6, 1)], True); t = [H([(20, 6), (44, 12), (66, 8)]), H([(20, 8), (42, 20), (58, 28)])]
        a.ink(t, 6, '#141a2c', 'out'); a.fill([w1, w2], '#1f2c4c'); a.edge(w1, 2, '#0a0e18', k=.2); a.edge(w2, 2, '#0a0e18', k=.2); b = Hc([(-30, -4), (-14, -12), (8, -8), (26, 4), (8, 12), (-14, 8)]); a.fill(b, '#1f2c4c'); be = H([(-22, 2), (-8, 5), (12, 7), (22, 6), (8, 12), (-12, 9)], True); a.fill(be, '#fff3e2'); a.fill(circ(-24, -1, 5, 4), '#c8402c'); a.edge(b, 2.2, '#0a0e18', k=.2); a.fill(P([(-29, -5), (-38, -2), (-28, 0)]), '#141a2c'); a.fill(circ(-22, -6, 1.6), '#ffffff')


def screen_willow(a):
    ground(a, '#f6e2cf', '#eec3a6'); silk(a, '#c98a62', .14); disc(a, 640, 130, 48, '#fdf3dc', .6); mountain(a, 150, 640, 120, 1000, ('#4f7f8c', '#6fa39a', '#e3dcc0'), 3, '#23434c', 6); mountain(a, 40, 740, 90, 1000, ('#3f6f80', '#5f9a90', '#dcd8bc'), 9, '#23434c', 5); mountain(a, 700, 470, 100, 800, ('#4f7f8c', '#6fa39a', '#e3dcc0'), 5, '#23434c', 6)
    for i, (x, y, l) in enumerate(((214, 20, 250), (244, 10, 330), (276, 20, 210), (306, 6, 280), (338, 20, 170), (566, 10, 150), (600, 0, 210), (712, 0, 240), (732, 10, 330))): willow(a, x, y, l, i)
    swallow(a, 640, 250, .8, rot=.1); swallow(a, 262, 470, .8, True, -.1); waves(a, 960, 0, 420, ('#4f8f96', '#2f6470'), w=60, row=20)
    twig(a, [(40, 1050), (60, 920), (110, 860), (170, 800)], 12); twig(a, [(60, 920), (50, 840), (80, 780)], 9)
    for x, y, r, k in ((170, 796, 24, 1), (130, 838, 26, 2), (82, 778, 24, 3), (50, 830, 22, 4), (66, 892, 25, 5), (108, 884, 20, 6), (146, 770, 17, 7)): plum(a, x, y, r, '#ffc9d2', '#d03a62', '#8a1a3a', k*.8, k)


def maple(a, x, y, r, rot, col, ln='#5a140c'):
    p = []; L = [(-2.1, .62), (-1.12, .88), (0, 1.0), (1.12, .88), (2.1, .62)]
    for i, (t, l) in enumerate(L):
        d = np.array([math.sin(t), -math.cos(t)]); n = np.array([d[1], -d[0]]); p += [tuple(d*r*l*.55-n*-r*.15), tuple(d*r*l)+(1,), tuple(d*r*l*.55+n*-r*.15)]
        if i < 4: t2 = (t+L[i+1][0])/2; p.append((math.sin(t2)*r*.27, -math.cos(t2)*r*.27, 1))
    p += [(r*.10, r*.18, 1), (-r*.10, r*.18, 1)]; s = xf(H(p, True), x, y, 1, rot); a.fill(s, col)
    with a.clip(s): a.rim(s, dark(col, .35), .5, r*.12, 2, 2); a.ink([xf(P([(0, r*.12), (math.sin(t)*r*l*.9, -math.cos(t)*r*l*.9)]), x, y, 1, rot) for t, l in L], 1.4, '#ffe0a0', 'out', .8, jit=0)
    a.edge(s, 1.8, ln, k=.25); a.ink(xf(H([(0, r*.12), (r*.06, r*.40), (0, r*.62)]), x, y, 1, rot), 2.2, ln, 'out')


def screen_autumn(a):
    ground(a, '#d8e4e6', '#b7cfd2'); silk(a, '#6f929a', .18); mountain(a, 262, 330, 110, 900, ('#39627c', '#5c8f94', '#dfe6d4'), 3, '#16303e', 6); mountain(a, 670, 330, 120, 900, ('#39627c', '#5c8f94', '#dfe6d4'), 4, '#16303e', 6); mountain(a, 96, 500, 120, 1000, ('#2f5670', '#4f8288', '#dfe6d4'), 1, '#16303e', 7); waves(a, 900, 0, 420, ('#3f7f8c', '#24505e'), w=60, row=20)
    twig(a, [(752, 40), (700, 90), (640, 96), (596, 70)], 13); twig(a, [(700, 90), (690, 170), (718, 250)], 9); twig(a, [(20, 640), (70, 690), (120, 700)], 11); twig(a, [(70, 690), (90, 760)], 8); twig(a, [(190, 60), (240, 90), (300, 84)], 11); C = ('#c8321f', '#dd6a24', '#e8a02c', '#b3261c')
    for i, (x, y, r, t) in enumerate(((596, 74, 30, -.6), (640, 110, 32, .5), (676, 74, 28, -.2), (700, 130, 32, 1.0), (680, 178, 28, -.8), (722, 210, 30, .6), (712, 266, 28, 2.4), (652, 60, 22, .3), (120, 704, 32, 1.4), (80, 660, 28, -.4), (92, 764, 30, 2.6), (48, 700, 28, -1.6), (46, 640, 24, .2), (226, 70, 28, -.5), (262, 108, 30, 2.4), (300, 80, 28, 1.2), (244, 158, 22, .8), (120, 860, 24, .9), (640, 330, 22, -.7))): maple(a, x, y, r, t, C[i % 4])


def bamboo(a, x0, y0, x1, y1, w, col='#5f8f6a', ln='#16302a', seed=0, leaves=()):
    L = math.hypot(x1-x0, y1-y0); d = math.atan2(y1-y0, x1-x0)
    with a.at(x0, y0, 1, d):
        n = max(3, int(L/86))
        for i in range(n): X0, X1 = L*i/n, L*(i+1)/n; s = H([(X0+2, -w*.52, 1), ((X0+X1)/2, -w*.42), (X1-2, -w*.52, 1), (X1-2, w*.52, 1), ((X0+X1)/2, w*.42), (X0+2, w*.52, 1)], True); a.grad(s, lite(col, .35), dark(col, .35), (0, -w/2), (0, w/2)); a.edge(s, 2.4, ln, k=.25); a.line(P([(X0+5, -w*.18), (X1-6, -w*.18)]), 1.6, '#eaf4d8', .7)
    for x, y, t, l in leaves:
        for u in (-.5, 0, .5): leaf(a, x, y, t+u, l*(1 if u == 0 else .85), l*.20, '#2f6b52', '#8fc09a', ln, 0, lw=1.6)


def screen_bamboo(a):
    ground(a, '#f7e6d2', '#efcdb0'); silk(a, '#c98a62', .13); disc(a, 646, 126, 46, '#d8482c', .5)
    cloud_band(a, 206, 330, 150, '#fdf6ea', s=1.0); cloud_band(a, 744, 330, 150, '#fdf6ea', s=1.0, fx=True); cloud_band(a, 26, 560, 170, '#fdf6ea', s=1.2)
    bamboo(a, 700, 720, 716, 20, 30, leaves=((706, 260, -1.9, 74), (712, 420, -1.5, 76), (716, 90, -2.3, 66))); bamboo(a, 236, 720, 226, 20, 24, leaves=((232, 220, 1.9, 74), (230, 90, 2.3, 66), (236, 430, 2.1, 64))); bamboo(a, 60, 1050, 74, 430, 34, leaves=((66, 640, 1.9, 84), (70, 520, 2.3, 76))); bamboo(a, 128, 1050, 122, 430, 25, leaves=((124, 760, -1.8, 78), (126, 590, 1.8, 74)))
    waves(a, 860, 0, 420, ('#3f8f8c', '#1f5560'), w=64, row=21)


# ───────────────────────── 네 장 ─────────────────────────
def jack_spades(a):
    """♠J — 전립에 공작 깃을 꽂은 젊은 궁수."""
    with a.clip(window()):
        screen_storm(a)
        with a.at(452, 8, 1.03):
            hd = Head(-15, 3, True, .90, .97); R, hy = 90, 284; base, shade, lit = '#24427e', '#0a1530', '#5a82c2'; cl = clouds('#6f94cc', .45); pat = lambda s: cl(a, s)
            arrows(a, 176, 452, 5, 190, .42)
            with a.at(0, hy, R): jeonrip(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'young', .46, 2.1)
            vest = lambda s: a.tile(s, m_flower('#8a7a9a', 1.8, 0, 6), 62, 54, sc=.8, a=.55); cheollik(a, '#221d2b', '#07050a', '#5d5270', vest, '#b8281c', collar=base, neckfn=nf, skirt='#24427e', badge=lambda a: tiger_roundel(a, 0, 636, 72))
            SR = H([(196, 466, 1), (254, 560), (290, 700), (300, 860), (270, 980), (210, 1010), (168, 960), (166, 860), (182, 740), (184, 640), (172, 540)], True); cloth(a, SR, base, shade, [([(176, 550), (196, 650), (186, 760)], -1, 22, 1.0), ([(232, 560), (258, 700), (250, 860)], 1, 26, 1.0)], pat, lit=lit)
            SL = H([(-196, 466, 1), (-256, 570), (-292, 700), (-306, 820), (-290, 900), (-246, 930), (-198, 908), (-172, 862, 1), (-182, 808, 1), (-208, 760), (-206, 680), (-188, 600), (-174, 540)], True); cloth(a, SL, base, shade, [([(-176, 552), (-198, 640), (-204, 730)], 1, 20, 1.0), ([(-236, 570), (-266, 700), (-272, 820), (-236, 900)], -1, 26, 1.0), ([(-210, 780), (-230, 830), (-214, 890)], -1, 14, .8)], pat, lit=lit)
            trim(a, H([(-214, 826), (-184, 850), (-162, 868)]), 46, '#b8281c', 'diamond', 26, lw=1.6)
            with a.at(0, hy, R): face(a, hd, sk='young', brow='sword', eye='phoenix', smile=.1); manggeon(a, hd); beads(a, hd); jeonrip(a, hd, 1)
            sash_knot(a, 40, 786, '#b8281c'); fist(a, -196, 806, .98, 'young', rod=lambda: horn_bow(a, -196, 800, .95))
    frame(a); index(a, 'J', 's')


def jack_hearts(a):
    """♥J — 붉은 주립의 풍류 화랑. 매화 부채를 펼쳤다."""
    with a.clip(window()):
        screen_willow(a)
        with a.at(452, 8, 1.03):
            hd = Head(16, 3, True, .88, .96); R, hy = 90, 286; base, shade, lit = '#c9432f', '#6a1210', '#f08a66'
            def pat(s): a.tile(s, m_cloud('#f6b08a', 1.9), 92, 132, a=.45); a.tile(s, m_cloud('#f6b08a', 1.9, fx=True), 92, 132, 0, 1, 46, 66, 0, .45)
            with a.at(0, hy, R): jurip(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'young', .45, 2.1)
            cheollik(a, base, shade, lit, pat, '#1f4d3f', collar='#f3e2c8', neckfn=nf, under='#1f6149')
            SR = H([(196, 466, 1), (256, 560), (294, 700), (308, 860), (280, 1000), (210, 1040), (160, 990), (156, 880), (176, 760), (182, 640), (172, 540)], True); cloth(a, SR, base, shade, [([(176, 550), (196, 650), (184, 770)], -1, 24, 1.1), ([(232, 560), (262, 700), (252, 880)], 1, 28, 1.1)], pat, lit=lit)
            sash_knot(a, 30, 786, '#1f4d3f', '#0a1f18')
            SL = H([(-196, 466, 1), (-258, 580), (-296, 730), (-312, 880), (-290, 1000), (-222, 1044), (-144, 1022), (-86, 950), (-54, 860, 1), (-46, 800), (-64, 752, 1), (-120, 740), (-168, 700), (-186, 620), (-176, 540)], True); inn = H([(-64, 752, 1), (-46, 800), (-54, 860, 1), (-34, 850), (-24, 800), (-42, 744, 1)], True); cloth(a, inn, '#f7efe0', '#a08e78', rim=8, ew=3.4)
            cloth(a, SL, base, shade, [([(-178, 552), (-198, 640), (-176, 720), (-110, 762)], 1, 22, 1.0), ([(-238, 570), (-268, 710), (-270, 850), (-210, 970)], -1, 28, 1.1), ([(-116, 770), (-108, 850), (-140, 960)], -1, 20, .9), ([(-296, 800), (-280, 920), (-220, 1006)], -1, 18, .8)], pat, lit=lit); a.ink(H([(-76, 762), (-60, 806), (-68, 868)]), 2.4, GOLD, 'even')
            with a.at(0, hy, R): face(a, hd, sk='young', brow='soft', eye='round', smile=1.9, open_=.92, blush=.5); manggeon(a, hd, jade='#3f8f86'); beads(a, hd, c0='#3f8f86', c1='#e8b03a'); jurip(a, hd, 1)
            def fan():
                def deco(a):
                    twig(a, [(-20, 760), (-70, 640), (-150, 590), (-230, 600)], 10); twig(a, [(-70, 640), (-60, 560), (-20, 520)], 8)
                    for x, y, r, k in ((-150, 592, 21, 1), (-100, 604, 18, 2), (-212, 606, 18, 3), (-60, 560, 21, 4), (-24, 530, 17, 5), (-178, 648, 15, 6), (-120, 552, 14, 7), (-66, 628, 15, 8)): plum(a, x, y, r, '#ffd4d8', '#d03a62', '#8a1a3a', k, k)
                fold_fan(a, -6, 802, 262, math.radians(-168), math.radians(-74), face='#fbf1dc', deco=deco, rib='#7a3a1e')
            fan(); fist(a, -8, 806, .92, 'young', rot=-.35)
    frame(a); index(a, 'J', 'h')


def jack_diamonds(a):
    """♦J — 초립동 매사냥꾼. 매의 꽁지에 시치미가 달렸다(시치미 떼기 = 포커페이스)."""
    with a.clip(window()):
        screen_autumn(a)
        with a.at(452, 8, 1.03):
            hd = Head(-13, 2, True, .92, .95); R, hy = 92, 284; base, shade, lit = '#dc9a2e', '#7d4310', '#fbd982'
            def pat(s): a.tile(s, m_geobuk('#fbe3a0', 19, 1.7), 19*math.sqrt(3), 19*1.5, a=.55); a.tile(s, m_dots('#fbe3a0', 2.2), 19*math.sqrt(3), 19*1.5, oy=19*1.0, a=.6)
            with a.at(0, hy, R): chorip(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'young', .46, 2.1)
            cheollik(a, base, shade, lit, pat, '#8c1a24', collar='#5a1a34', neckfn=nf, under='#b8281c')
            SR = H([(196, 466, 1), (254, 560), (290, 700), (300, 860), (270, 980), (210, 1010), (168, 960), (166, 860), (182, 740), (184, 640), (172, 540)], True); cloth(a, SR, base, shade, [([(176, 550), (196, 650), (186, 760)], -1, 22, 1.0), ([(232, 560), (258, 700), (250, 860)], 1, 26, 1.0)], pat, lit=lit)
            sash_knot(a, 44, 786, '#8c1a24', '#3a0810')
            SL = H([(-196, 466, 1), (-262, 570), (-306, 700), (-330, 820), (-322, 910), (-268, 960), (-190, 960), (-120, 920), (-92, 880, 1), (-104, 820, 1), (-150, 800), (-196, 740), (-196, 640), (-176, 540)], True); cloth(a, SL, base, shade, [([(-178, 552), (-200, 640), (-196, 730)], 1, 22, 1.0), ([(-240, 570), (-278, 700), (-290, 830), (-230, 920)], -1, 28, 1.1), ([(-190, 780), (-200, 850), (-150, 930)], -1, 18, .9)], pat, lit=lit)
            with a.at(0, hy, R): face(a, hd, sk='young', brow='soft', eye='round', smile=1.4, blush=.45); manggeon(a, hd, jade='#c62f20'); beads(a, hd, c0='#c8321f', c1='#e8b03a'); chorip(a, hd, 1)
            hawk(a, -66, 664, .98, part=0); glove(a, -70, 838, .98); hawk(a, -66, 664, .98, part=1)
            for c, w in ((INK, 5.6), ('#c8321f', 3.2)): a.ink(H([(-44, 802), (-18, 846), (-30, 912), (-14, 968)]), w, c, 'even')
    frame(a); index(a, 'J', 'd')


def jack_clubs(a):
    """♣J — 조우관의 화랑. 물결을 잠재우는 피리 만파식적을 들었다."""
    with a.clip(window()):
        screen_bamboo(a)
        with a.at(452, 8, 1.03):
            hd = Head(12, 3, True, .88, .96); R, hy = 92, 286; base, shade, lit = '#216b52', '#08261d', '#66b796'; cl = clouds('#8fd0ae', .45); pat = lambda s: cl(a, s)
            with a.at(0, hy, R): jougwan(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'young', .45, 2.1)
            cheollik(a, base, shade, lit, pat, '#1f3a70', collar='#e9dcc0', neckfn=nf, under='#b8281c', sashp='lotus')
            SR = H([(196, 466, 1), (256, 560), (294, 700), (308, 860), (280, 1000), (210, 1040), (160, 990), (156, 880), (176, 760), (182, 640), (172, 540)], True); cloth(a, SR, base, shade, [([(176, 550), (196, 650), (184, 770)], -1, 24, 1.1), ([(232, 560), (262, 700), (252, 880)], 1, 28, 1.1)], pat, lit=lit)
            sash_knot(a, 40, 786, '#1f3a70', '#0a142c')
            with a.at(0, hy, R): face(a, hd, sk='young', brow='sword', eye='lady', smile=.9, blush=.4); hair_front(a, hd, side=False); jougwan(a, hd, 1)
            SL = H([(-196, 466, 1), (-258, 580), (-298, 730), (-314, 880), (-294, 1000), (-226, 1044), (-160, 1020), (-116, 940), (-96, 860, 1), (-94, 800), (-116, 744, 1), (-160, 716), (-190, 660), (-190, 600), (-176, 540)], True); inn = H([(-116, 744, 1), (-94, 800), (-96, 860, 1), (-74, 850), (-70, 796), (-92, 736, 1)], True); cloth(a, inn, '#f7efe0', '#a08e78', rim=8, ew=3.4)
            cloth(a, SL, base, shade, [([(-178, 552), (-200, 640), (-186, 714)], 1, 22, 1.0), ([(-238, 570), (-270, 710), (-272, 850), (-214, 980)], -1, 28, 1.1), ([(-150, 760), (-140, 850), (-164, 970)], -1, 20, .9), ([(-296, 800), (-282, 920), (-226, 1010)], -1, 18, .8)], pat, lit=lit); a.ink(H([(-128, 754), (-108, 806), (-110, 868)]), 2.4, GOLD, 'even')
            def rod(): flute(a, -196, 1016, 66, 500, 27)
            fist(a, -66, 760, .96, 'young', rot=.46, rod=rod)
    frame(a); index(a, 'J', 'c')


COURT.update({('J', 's'): jack_spades, ('J', 'h'): jack_hearts, ('J', 'd'): jack_diamonds, ('J', 'c'): jack_clubs})
