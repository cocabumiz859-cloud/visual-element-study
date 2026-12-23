"""꽃과 잎: 모란·매화·국화·연꽃. 민화 채색(흰 가장자리 → 안쪽 진한 바림)."""
from cards_ink import *


def petal(w, L, ruffle=3, amp=.06, seed=0, tip=0.0):
    """원점에서 위(-y)로 뻗은 꽃잎 윤곽. ruffle = 끝자락 물결 수, tip>0 이면 끝이 뾰족."""
    rg = np.random.default_rng(seed); p = [(-.10*w, 0, 1), (-.34*w, -.24*L), (-.50*w, -.58*L)]
    if ruffle:
        a = np.linspace(np.pi*.93, np.pi*.07, ruffle*2+1)
        for i, t in enumerate(a): k = 1+(amp if i % 2 else -amp*.9)+rg.uniform(-.02, .02); p.append((.50*w*math.cos(t)*k, -.62*L-.38*L*math.sin(t)*k)+((1,) if i % 2 == 0 and 0 < i < ruffle*2 else ()))
    else: p += [(-.40*w, -.84*L), (0, -L*(1+tip), 1), (.40*w, -.84*L)] if tip else [(-.38*w, -.88*L), (0, -L), (.38*w, -.88*L)]
    p += [(.50*w, -.58*L), (.34*w, -.24*L), (.10*w, 0, 1)]; return H(p, True, step=max(.6, L*.02))


def flower_petal(a, x, y, rot, w, L, c_in, c_out, ln, ruffle=3, seed=0, lw=1.6, veins=4, tip=0.0, edge='#fffaf0'):
    s = xf(petal(w, L, ruffle, seed=seed, tip=tip), x, y, 1, rot); d = np.array([math.sin(rot), -math.cos(rot)]); a.grad(s, c_in, c_out, (x+d[0]*L*.10, y+d[1]*L*.10), (x+d[0]*L*.92, y+d[1]*L*.92))
    with a.clip(s):
        a.rim(s, edge, .75, L*.075, gain=1.9)
        if veins: a.ink([xf(H([(k*w*.05, -.12*L), (k*w*.16, -.5*L), (k*w*.30, -.90*L)]), x, y, 1, rot) for k in np.linspace(-1, 1, veins)], lw*.62, ln, 'out', .5, jit=0)
    a.edge(s, lw, ln, k=.25)


def peony(a, x, y, r, c_in='#b3202c', c_out='#f0a6a0', ln='#7a1420', seed=0, sq=.92, rot=0., gold=True, lw=1.6):
    """활짝 핀 모란."""
    rg = np.random.default_rng(seed); m = a.M
    with a.at(x, y, 1, rot, sy=sq):
        for n, L, w, off in ((9, 1.0, .86, 0), (8, .82, .74, .35), (7, .63, .62, .1)):
            for i in range(n): t = off+i*2*np.pi/n+rg.uniform(-.09, .09); flower_petal(a, 0, 0, t, w*r*(1+rg.uniform(-.06, .06)), L*r*(1+rg.uniform(-.05, .05)), c_in, c_out, ln, 3, int(rg.integers(999)), lw)
        a.soft(circ(0, 0, r*.36), c_in, .55, r*.10)
        for n, L, w, off in ((7, .42, .40, .2), (5, .29, .32, .6)):
            for i in range(n): t = off+i*2*np.pi/n+rg.uniform(-.12, .12); flower_petal(a, 0, 0, t, w*r, L*r, dark(c_in, .12), mix(c_out, '#ffffff', .15), ln, 2, int(rg.integers(999)), lw*.9, 2)
        st = [(r*.17*math.cos(t)*k, r*.17*math.sin(t)*k) for t, k in zip(np.linspace(0, 2*np.pi, 15)[:-1], [1, .72]*7)]; a.line([P([(0, 0), q]) for q in st], lw*.7, '#e7c25a'); a.fill([circ(px, py, r*.032) for px, py in st], GOLD if gold else '#f3d060'); a.fill(circ(0, 0, r*.05), '#5f8a3e')


def bud(a, x, y, r, rot=0., c_in='#b3202c', c_out='#f0a6a0', ln='#7a1420', green='#2f6b4c'):
    for t, w, L in ((-.42, .62, .95), (.42, .62, .95), (0, .74, 1.08)): flower_petal(a, x, y, rot+t, w*r, L*r, c_in, c_out, ln, 2, 3, 1.5, 2)
    for t in (-.75, 0, .75): s = xf(petal(r*.36, r*.62, 0, tip=.12), x, y, 1, rot+t); a.fill(s, green); a.edge(s, 1.4, dark(green, .5), k=.2)


def leaf(a, x, y, rot, L, w, c0='#1f5c46', c1='#6fae86', ln='#0d2c22', veins=4, gold=False, curl=0.0, lw=1.6):
    """뾰족한 잎 하나(밑동 x,y 에서 rot 방향)."""
    b = lambda t: np.array([curl*L*math.sin(t*np.pi)*.5, -L*t]); s = H([(0, 0, 1), tuple(b(.25)+(-w*.42, 0)), tuple(b(.5)+(-w*.5, 0)), tuple(b(.8)+(-w*.24, 0)), tuple(b(1))+(1,), tuple(b(.8)+(w*.24, 0)), tuple(b(.5)+(w*.5, 0)), tuple(b(.25)+(w*.42, 0))], True, step=max(.6, L*.02)); q = xf(s, x, y, 1, rot); d = np.array([math.sin(rot), -math.cos(rot)]); a.grad(q, c0, c1, (x, y), (x+d[0]*L, y+d[1]*L))
    mid = xf(H([tuple(b(t)) for t in (0, .33, .66, .97)]), x, y, 1, rot); a.ink(mid, lw*1.15, GOLD if gold else lite(c1, .45), 'out', jit=0)
    vs = []
    for i in range(veins):
        t = .18+.62*i/max(1, veins-1)
        for sd in (-1, 1): p0 = b(t); k = (1-abs(t-.45))*.42; vs.append(xf(H([tuple(p0), tuple(p0+(sd*w*k*.55, -L*.07)), tuple(p0+(sd*w*k, -L*.15))]), x, y, 1, rot))
    with a.clip(q): a.ink(vs, lw*.6, lite(c1, .35), 'out', .8, jit=0)
    a.edge(q, lw, ln, k=.3)


def tri_leaf(a, x, y, rot, L, **k):
    """모란 잎(세 갈래)."""
    for t, s in ((-.75, .72), (.75, .72), (0, 1)): leaf(a, x, y, rot+t, L*s, L*s*.40, **k)


def plum(a, x, y, r, c='#fdf6ee', c_in='#e8a8a0', ln='#8a4a48', rot=0., seed=0, gold=True, side=False):
    """매화 한 송이(다섯 잎, 긴 꽃술)."""
    rg = np.random.default_rng(seed)
    with a.at(x, y, 1, rot, sy=.62 if side else 1):
        for i in range(5): flower_petal(a, 0, 0, i*2*np.pi/5+rg.uniform(-.05, .05), r*.92, r, c_in, c, ln, 0, 0, max(1.0, r*.055), 0)
        an = np.linspace(0, 2*np.pi, 13)[:-1]+.1; a.line([P([(0, 0), (r*.50*math.cos(t), r*.50*math.sin(t))]) for t in an], max(.7, r*.035), '#a03a34'); a.fill([circ(r*.54*math.cos(t), r*.54*math.sin(t), max(1.0, r*.065)) for t in an], GOLD if gold else '#e8b93e'); a.fill(circ(0, 0, r*.10), '#7d9a4a')


def mum(a, x, y, r, c_in='#c9791c', c_out='#fbe08a', ln='#7a4310', seed=0, sq=.9, rot=0.):
    """국화: 가는 꽃잎이 겹겹이 안으로 말린다."""
    rg = np.random.default_rng(seed)
    with a.at(x, y, 1, rot, sy=sq):
        for n, L, w in ((20, 1.0, .20), (18, .84, .20), (15, .67, .19), (12, .50, .18), (9, .34, .17)):
            o = rg.random()
            for i in range(n): flower_petal(a, 0, 0, o+i*2*np.pi/n, w*r*1.25, L*r*(1+rg.uniform(-.04, .04)), c_in, c_out, ln, 0, 0, max(1.0, r*.022), 0)
        a.fill(circ(0, 0, r*.13), dark(c_in, .1)); a.fill([circ(r*.075*math.cos(t), r*.075*math.sin(t), r*.022) for t in np.linspace(0, 6.28, 7)[:-1]], GOLD)


def lotus(a, x, y, r, c_in='#d8536a', c_out='#fde9e4', ln='#8a2440', gold=True, rot=0.):
    """옆에서 본 연꽃: 뒷잎 → 연밥 → 앞잎. 꽃잎 끝이 진하고 밑이 희다."""
    f = lambda t, w, L, dy=0: flower_petal(a, math.sin(t)*r*.10, dy, t, w*r, L*r, c_out, c_in, ln, 0, 0, max(1.2, r*.024), 4, tip=.10, edge='#ffffff')
    with a.at(x, y, 1, rot):
        for t in (-1.18, 1.18, -.78, .78, -.40, .40, 0): f(t, .44, 1.02)
        for t in (-1.42, 1.42): f(t, .38, .94, r*.04)
        pod = H([(-r*.20, -r*.42), (0, -r*.48), (r*.20, -r*.42), (r*.13, -r*.12), (-r*.13, -r*.12)], True); a.fill(pod, '#d8c05a'); a.edge(pod, 1.4, '#6a5418'); a.fill([circ(u*r, -r*.42, r*.022) for u in (-.12, -.04, .04, .12)], GOLD if gold else '#8a6a20')
        for t in (-1.02, 1.02, -.56, .56, -.12, .24): f(t, .46, .80, r*.06)


def lotus_leaf(a, x, y, w, c0='#1c5a4c', c1='#74b394', ln='#0c2c26', tilt=.36, seed=0):
    """물 위로 펼친 연잎(비스듬한 원반, 물결 테)."""
    t = np.linspace(0, 2*np.pi, 160, endpoint=False); k = 1+.035*np.sin(9*t+seed)+.02*np.sin(17*t+seed*2); s = np.stack([x+w/2*k*np.cos(t), y+w/2*tilt*k*np.sin(t)], -1); a.grad(s, c0, c1, (x-w*.2, y+w*tilt*.5), (x+w*.2, y-w*tilt*.5))
    with a.clip(s): a.ink([H([(x, y-w*.02), (x+w*.25*math.cos(b), y+w*.25*tilt*math.sin(b)-w*.01), (x+w*.5*math.cos(b), y+w*.5*tilt*math.sin(b))]) for b in np.linspace(0, 2*np.pi, 15)[:-1]], 1.7, lite(c1, .4), 'out', .8, jit=0); a.rim(s, lite(c1, .5), .5, w*.04)
    a.edge(s, 2.4, ln, k=.35)


def rock(a, x, y, w, h, c0='#3b6ea5', c1='#c9d7d6', ln='#1b2e44', seed=0):
    """괴석: 구멍이 숭숭 난 태호석."""
    rg = np.random.default_rng(seed); n = 13; t = np.linspace(np.pi, 2*np.pi, n); p = [(x+w/2*math.cos(b)*(1+rg.uniform(-.16, .12)), y+h*math.sin(b)*(1+rg.uniform(-.18, .10))) for b in t]; p[0] = (x-w/2, y+10, 1); p[-1] = (x+w/2, y+10, 1); s = H(p, True); a.grad(s, c0, c1, (x, y-h), (x, y))
    with a.clip(s):
        a.rim(s, dark(c0, .45), .6, w*.07, 4, 2)
        for i in range(5): cx, cy, r = x+rg.uniform(-.22, .22)*w, y-h*rg.uniform(.15, .72), w*rg.uniform(.05, .10); q = xf(circ(0, 0, r, r*1.5), cx, cy, 1, rg.uniform(-.5, .5)); a.fill(q, dark(c0, .5)); a.edge(q, 1.8, ln)
        for i in range(9): X = x+rg.uniform(-.4, .4)*w; Y = y-h*rg.uniform(.1, .85); a.ink(H([(X, Y), (X+w*.05, Y+h*.09), (X-w*.02, Y+h*.18)]), 1.8, ln, 'both', .7)
    a.edge(s, 3.0, ln, k=.35)


def twig(a, pts, w, c='#4a3026', ln='#1d110c', seed=0, hl='#8a6a52'):
    """매화 고목 가지: 마디지고 굵기가 변한다."""
    q = H(pts); pr = [(0, 1), (.4, .72), (.8, .42), (1, .12)]; a.ink(q, w+3.4, ln, pr, jit=.10); a.ink(q, w, c, pr, jit=.10); a.ink(q-(w*.16, w*.16), w*.22, hl, 'both', .7, jit=.2)


def butterfly(a, x, y, s, c0='#d9552c', c1='#fbd27a', ln='#3a1408', rot=0.):
    with a.at(x, y, s, rot):
        for sd in (-1, 1):
            u = H([(2*sd, -2, 1), (14*sd, -26), (34*sd, -34), (42*sd, -22), (32*sd, -6), (12*sd, 2)], True); l = H([(3*sd, 0, 1), (22*sd, 2), (30*sd, 14), (22*sd, 26), (12*sd, 18)], True)
            for q in (l, u): a.grad(q, c1, c0, (0, 0), (36*sd, -16)); a.edge(q, 2.2, ln, k=.2)
            a.ink([H([(5*sd, -4), (20*sd, -18), (34*sd, -26)]), H([(6*sd, -2), (20*sd, -10), (34*sd, -14)]), H([(5*sd, 3), (16*sd, 8), (24*sd, 16)])], 1.3, ln, 'out', .8, jit=0); a.fill([circ(33*sd, -24, 3.2), circ(21*sd, 15, 2.6)], GOLD); a.ink(H([(1*sd, -12), (6*sd, -24), (12*sd, -30)]), 1.4, ln, 'out', jit=0)
        b = ink_poly(H([(0, -13), (0, 0), (0, 15)]), 5.6, 'mid'); a.fill(b, ln)
