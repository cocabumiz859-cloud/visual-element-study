"""왕비(Q) 네 장: 대수머리·어여머리·떠구지머리·화관, 적의·원삼, 봉황, 떨잠."""
from cards_court import *


# ───────────────────────── 머리 ─────────────────────────
HB, HS, HL = '#15100f', '#4a3f48', '#8d7c8c'      # 머리 바탕, 결, 윤기


def hair_front(a, hd, part=0.0, cover=.12, side=True):
    """가르마를 타 매끈하게 빗어 내린 앞머리. 얼굴 다음에 그린다(귀 앞까지 덮는다)."""
    P_ = hd.p; c = math.cos(hd.yaw); inn = H([(-.96, cover), (-.935, -.14), (-.84, -.45), (-.625, -.69), (-.31, -.815), (part, -.875, 1), (.31, -.815), (.625, -.69), (.84, -.45), (.935, -.14), (.96, cover)], step=.02); I = P_(inn); k = math.sin(hd.yaw)
    out = H([(-1.045, cover+.02), (-1.09, -.30), (-1.03, -.80), (-.78, -1.22), (-.40, -1.44), (0, -1.50), (.40, -1.44), (.78, -1.22), (1.03, -.80), (1.09, -.30), (1.045, cover+.02)], step=.02); O_ = np.stack([out[:, 0]*c+k*.10, out[:, 1]*math.cos(hd.pitch)], -1)
    s = np.concatenate([I, O_[::-1]]); a.fill(s, HB)
    with a.clip(s):
        L = []; m = len(I)
        for sd in (0, 1):
            for t in np.linspace(.03, .97, 21): q = [(inn[int((.5+(.5 if sd else -.5)*u)*(m-1))]) for u in (.02, .30, .62, .98)]; o = [(out[int((.5+(.5 if sd else -.5)*u)*(len(out)-1))]) for u in (.02, .30, .62, .98)]; z = [np.array(i)+(np.array(j)-np.array(i))*t for i, j in zip(q, o)]; w = H([tuple(v) for v in z], step=.03); L.append(np.stack([w[:, 0]*c+k*(.62*(1-t)+.10*t)*np.sqrt(np.clip(1-(w[:, 0]/1.1)**2, 0, 1)), w[:, 1]], -1))
        a.ink(L, 1.5/88, HS, 'both', .8, jit=0)
        for sd in (-1, 1): a.soft(np.array([sd*.52*c+k*.6, -.98])+xf(circ(0, 0, .26, .06), rot=sd*.55), HL, .55, .045)
    a.ink(I, 2.6/88, '#0a0706', 'both', jit=0); pt = P_(np.array([[part, -.875], [part, -1.15], [part, -1.48]])); a.ink(pt, 2.2/88, '#e9cdb6', 'out', .9, jit=0)


def wig_daesu(a, hd):
    """대수머리 뒷덩이: 어깨까지 넓게 벌어지며 끝을 말아 올린 큰머리."""
    k = math.sin(hd.yaw); R_ = [(0, -2.30), (.62, -2.24), (1.12, -2.00), (1.42, -1.54), (1.60, -.98), (1.80, -.40), (2.08, .16), (2.36, .68), (2.50, 1.16), (2.34, 1.54), (1.96, 1.66), (1.58, 1.50), (1.30, 1.16), (1.08, .78)]
    o = H(R_, step=.03); inn = H([(0, -.95), (.5, -.88), (.92, -.40), (1.02, .20), (1.10, .72), (1.34, 1.20), (1.70, 1.46), (2.04, 1.44)], step=.03); s = np.concatenate([o, [(0.0, .9)]]); full = np.concatenate([o, mir(o)]); full = full+(k*.10, 0); a.fill(full, HB); outer = H(R_[:10], step=.03)
    with a.clip(full):
        for sd in (-1, 1):
            Ls = [between(inn, outer, t, 60)*np.array([sd, 1])+(k*.10, 0) for t in np.linspace(.03, .97, 34)]; a.ink(Ls, 1.7/88, HS, 'both', .8, jit=0)
            for t, wd in ((.30, .10), (.62, .13), (.86, .07)): q = between(inn, outer, t, 60); m = len(q); a.soft(ink_poly(q[int(m*.16):int(m*.52)]*np.array([sd, 1])+(k*.10, 0), wd, 'mid'), HL, .42, .05)
            c = np.array([1.98*sd, 1.22]); a.ink([circ(c[0], c[1], r*1.05, r, a0=.15, a1=6.0) for r in (.32, .245, .17, .095)], 1.8/88, HS, 'both', .95, jit=0); a.soft(circ(c[0]-.08, c[1]-.16, .16, .06), HL, .5, .05)
        a.rim(full, '#000000', .6, .10, .05, .06)
    a.edge(full, 4.4/88, '#0a0706', k=.3)


def band_on_hair(a, p0, p1, w, col='#a3231a'):
    """머리 다발을 묶은 금박 댕기 띠."""
    q = H([p0, ((p0[0]+p1[0])/2, (p0[1]+p1[1])/2+.05), p1], step=.03); trim(a, q, w, col, 'diamond', w*.95, lw=1.2/88, ink=2.4/88)


def tteoljam(a, x, y, r, jade='#cfe6d2', kind=0, springs=True, rot=0.):
    """떨잠: 옥판 위 금꽃과 산호, 떨새가 달린 용수철."""
    with a.at(x, y, r, rot):
        if springs:
            for t in (-2.35, -1.95, -1.19, -.79): e = np.array([math.cos(t), math.sin(t)])*1.62; a.ink(H([(math.cos(t)*.8, math.sin(t)*.8), tuple(e*.74+np.array([.08, 0])), tuple(e)], step=.05), .075, GOLD_D, 'even', jit=0); a.fill(circ(e[0], e[1], .15), INK); a.fill(circ(e[0], e[1], .115), '#fdf6ea', foil=0); a.fill(circ(e[0]-.03, e[1]-.03, .035), '#ffffff', foil=0)
        n = 8 if kind == 0 else 6; t = np.linspace(0, 2*np.pi, 160, endpoint=False); pl = np.stack([np.cos(t), np.sin(t)], -1)*(1+.10*np.abs(np.cos(n*t/2)))[:, None]*.96; a.fill(pl, GOLD); a.edge(pl, .13, INK, k=.25); a.line(circ(0, 0, .80), .05, '#7a4a10', closed=True)
        a.fill(circ(0, 0, .72), jade, foil=0); a.soft(circ(.10, .16, .5), '#5f9f82', .45, .18); a.line(circ(0, 0, .72), .055, INK, closed=True)
        for i in range(6):
            q = xf(petal(.40, .58, 0, tip=.06), 0, 0, 1, i*np.pi/3); a.fill(q, GOLD); a.edge(q, .055, '#6a3c08', k=.2)
        a.fill(circ(0, 0, .22), INK); a.fill(circ(0, 0, .175), '#d13a24', foil=0); a.fill(circ(-.05, -.06, .05), '#ffd9c8', foil=0); a.fill([circ(.88*math.cos(q), .88*math.sin(q), .075) for q in np.linspace(0, 2*np.pi, 9)[:-1]], '#fdf6ea', foil=0)


def binyeo(a, x0, y0, x1, y1, w, both=True):
    """봉황 머리 비녀."""
    d = math.atan2(y1-y0, x1-x0); q = P([(x0, y0), (x1, y1)]); a.line(q, w+3.0/88*1.5, INK); a.line(q, w, GOLD); a.line(q+(0, -w*.2), w*.25, '#fff0c0', .8)
    for (x, y), s in (((x1, y1), 1),)+((((x0, y0), -1),) if both else ()):
        with a.at(x, y, w*1.9, d if s > 0 else d, fx=s < 0): bird_head(a)


def bird_head(a, gold=GOLD, ln=INK, lw=.17):
    """봉황 머리(오른쪽을 향함, 단위 ≈ 목 굵기)."""
    cr = [H([(-.2, -.5), (-.5, -1.1), (-.2, -1.6)], step=.08), H([(.05, -.55), (.0, -1.2), (.35, -1.6)], step=.08), H([(-.45, -.3), (-1.0, -.7), (-1.0, -1.2)], step=.08)]; a.ink(cr, .52, ln, 'out', jit=0); a.ink(cr, .30, gold, 'out', jit=0)
    h = H([(-.9, .55, 1), (-.7, -.2), (-.2, -.62), (.5, -.55), (.95, -.18), (1.75, .10), (1.62, .36), (.95, .34), (.55, .55), (.1, .95), (-.6, 1.0, 1)], True, .06); a.fill(h, gold); a.edge(h, lw, ln, k=.2); a.fill(circ(.38, -.12, .17), ln); a.ink([H([(.95, .08), (1.3, .16), (1.65, .20)], step=.06)], .10, ln, 'out', jit=0); a.fill(circ(.32, .62, .20), '#c62f20', foil=0)


# ───────────────────────── 봉황 ─────────────────────────
def phoenix_roundel(a, x, y, r, ground='#8c1512', gold=GOLD, ln='#4a1206', sy=1.0, rot=0., fx=False, ring=True):
    """날개를 펴고 꼬리깃을 둥글게 휘감은 봉황."""
    with a.at(x, y, r, rot, fx=fx, sy=r*sy):
        O = circ(0, 0, 1.0); a.fill(O, ground)
        with a.clip(O):
            a.rim(O, '#1a0404', .55, .12); a.soft(circ(0, 0, .5), '#e0683a', .28, .2)
            for cx, cy, s, rt in ((-.74, -.40, .0060, -.8), (.80, .02, .0054, 1.5), (-.80, .30, .0052, -1.7), (.62, -.66, .0056, .7)): a.fill(xf([q for i_, q in enumerate(m_cloud(gold, 3.2)[0][0]) if i_ != 3], cx, cy, s, rt), gold, .92)
            tails = []
            for i, (r0, e, k) in enumerate(((.80, 2.75, .15), (.655, 2.95, .15), (.51, 3.0, .135), (.37, 2.7, .11))):
                t = np.linspace(.35, e, 50); rr = r0*(1-.02*t); q = np.stack([rr*np.cos(t)+.02, rr*np.sin(t)+.04], -1); q = np.vstack([H([(.10, .02), (.24, .06+.03*i), tuple(q[0])], step=.03)[:-1], q]); tails.append((q, k))
            for q, k in tails[::-1]: a.ink(q, k+.045, ln, [(0, .5), (.5, .9), (.88, 1), (1, .15)], jit=0)
            for q, k in tails[::-1]:
                a.ink(q, k, gold, [(0, .4), (.5, .85), (.88, 1), (1, .1)], jit=0); a.ink(q, .016, ln, 'both', jit=0); c, an = along(q, np.linspace(.25, .92, 17)); a.ink([P([p0, p0+np.array([math.cos(g+s*2.35), math.sin(g+s*2.35)])*k*.42]) for p0, g in zip(c, an) for s in (-1, 1)], .012, ln, 'even', .8, jit=0)
                e, g = along(q, .94); a.fill(circ(e[0], e[1], k*.34), ln); a.fill(circ(e[0], e[1], k*.24), '#e8472c', foil=0)
            for sd in (1, -1):     # 날개: 첫째깃 부챗살 → 덮깃 두 줄
                r0 = np.array([.05*sd, -.17]); fan_ = lambda n, t0, t1, L: [H([tuple(r0+(sd*.02*i, 0)), tuple(r0+np.array([sd*math.cos(t-.24), math.sin(t-.24)])*l*.55), tuple(r0+np.array([sd*math.cos(t), math.sin(t)])*l)], step=.02) for i, (t, l) in enumerate(zip(np.radians(np.linspace(t0, t1, n)), np.interp(np.linspace(0, 1, n), [0, .35, .75, 1], L)))]
                for n, t0, t1, L, w in ((8, -70, 14, (.60, .80, .80, .58), .108), (6, -62, 6, (.36, .46, .46, .34), .098), (4, -54, 0, (.20, .25, .25, .19), .090)):
                    for f in fan_(n, t0, t1, L)[::-1]: pr = [(0, .35), (.55, .9), (.86, 1), (1, .34)]; a.ink(f, w+.034, ln, pr, jit=0); a.ink(f, w, gold, pr, jit=0); a.ink(f, .012, ln, 'out', .9, jit=0)
            b = H([(-.02, -.32), (.08, -.24), (.11, -.08), (.08, .08), (.02, .20, 1), (-.07, .10), (-.13, -.04), (-.11, -.20)], True, .02); a.fill(b, gold); a.edge(b, .030, ln, k=.2); a.ink([circ(-.01+u*.068, v, .038, a0=.2, a1=np.pi-.2) for v in (-.16, -.085, -.01, .06) for u in (-.9, 0, .9)], .012, ln, 'both', jit=0)
            nk = H([(-.01, -.22), (-.075, -.36), (-.045, -.48), (-.005, -.57)], step=.02); np_ = [(0, 1), (.6, .72), (1, .62)]; a.ink(nk, .185, ln, np_, jit=0); a.ink(nk, .140, gold, np_, jit=0); a.ink([circ(-.055+.02*(j % 2), -.30-.06*j, .034, a0=.2, a1=np.pi-.2) for j in range(4)], .011, ln, 'both', jit=0)
            with a.at(-.012, -.615, .108, 0, fx=True): bird_head(a, gold, ln, .24)
        if ring: a.line(circ(0, 0, .975), .050, gold, closed=True); a.line(circ(0, 0, .905), .014, gold, closed=True)
    return a


@functools.lru_cache(maxsize=None)
def m_pheasant(body='#f3ead6', wing='#c8321f', tail=GOLD, ln='#0b1430', fx=False):
    """적의의 꿩: 서로 마주 보는 한 쌍의 한쪽."""
    t = [ink_poly(H([(7, -1), (19, -5), (30, -13), (37, -25)], step=.6), 3.6, 'out'), ink_poly(H([(8, 1), (21, 0), (33, -6), (41, -15)], step=.6), 3.2, 'out'), ink_poly(H([(7, 3), (19, 4), (29, 1)], step=.6), 2.6, 'out')]; b = H([(-13, -5), (-7, -8), (2, -6), (11, 0), (5, 5), (-4, 6), (-11, 2)], True, .6); n = ink_poly(H([(-9, -1), (-13.5, -7), (-13, -13)], step=.5), 5.0, [(0, 1.3), (1, .8)]); hd = circ(-13.4, -14.6, 3.2); bk = P([(-16.2, -15.6), (-20.6, -13.6), (-16, -12.8)]); w = H([(-7, -4), (1, -5), (9, 0), (3, 2.4), (-4, 1)], True, .6); lg = [ink_poly(P([(-3, 5), (-4, 11), (-7, 11.6)]), 1.3, 'even'), ink_poly(P([(2, 5), (2, 11), (-1, 11.6)]), 1.3, 'even')]; cr = ink_poly(H([(-13, -17.4), (-10, -21), (-6.5, -21)], step=.5), 1.7, 'out')
    L = [(t+lg, tail, 1), ([b, n, hd], body, 0), ([w, bk, cr], wing, 0), ([circ(-14.4, -15.2, .9), ink_poly(P([(-15.8, -10.2), (-10.6, -9.4)]), 1.3, 'even')], ln, 0)]; return [([mir(q) for q in p], c, f) for p, c, f in L] if fx else L


def pheasants(sc=1.0, al=1.0, **k):
    """꿩 두 마리가 마주 보는 줄과 작은 꽃(이화) 줄."""
    def f(a, s):
        x0, y0, x1, y1 = bbox(s); W, H_ = 108*sc, 74*sc; nx, ny = int((x1-x0)/W)+3, int((y1-y0)/H_)+3; cx = (x0+x1)/2
        with a.clip(s):
            for j in range(-1, ny):
                for i in range(-nx, nx):
                    X = cx+(i+(j % 2)*.5)*W; Y = y0+j*H_
                    if x0-W < X < x1+W:
                        for fx, dx in ((True, -26), (False, 26)): [a._raw(a.t(xf(q, X+dx*sc, Y, sc)), col, al, float(fo)) for q, col, fo in m_pheasant(fx=fx, **k)]
                        [a._raw(a.t(xf(q, X, Y-13*sc, sc*.36)), col, al, float(fo)) for q, col, fo in m_flower('#f3ead6', 4.2)]
    return f


# ───────────────────────── 예복 ─────────────────────────
def wonsam(a, base, shade, lit, pat, collar='#a3231a', lining='#5b1f4a', cuffcol='#a3231a', saek=None, chest=None, front=None, trimmo='scroll', inner=('#f7efe0', '#3b6ea5', '#f7efe0'), hands=True, cuffw=46, skirt='#a3231a', stole=None, neckfn=None):
    """앞여밈이 마주 보는 예복. 두 손을 앞에 모아 큰 소매가 ㅅ 자로 늘어진다. x=0 중심."""
    T = H([(-56, 392, 1), (-118, 420), (-176, 462), (-214, 560), (-226, 700), (-230, 1080, 1), (230, 1080, 1), (226, 700), (214, 560), (176, 462), (118, 420), (56, 392, 1)], True); cloth(a, T, base, shade, [([(-96, 470), (-116, 560), (-122, 700)], 1, 18, .8), ([(96, 470), (116, 560), (122, 700)], -1, 18, .8)], pat, lit=lit)
    F = P([(-40, 640), (40, 640), (66, 1080), (-66, 1080)]); a.fill(F, skirt)      # 치마 앞폭
    with a.clip(F): a.rim(F, INK, .55, 14); [a.ink(H([(u*20, 700), (u*26, 860), (u*34, 1080)]), 2.6, dark(skirt, .55), 'even', .7) for u in (-1, 0, 1)]
    if front: front(a)
    # 속깃(여러 겹) + 겉깃
    nk = H([(-50, 380, 1), (-46, 430), (-4, 540, 1), (4, 540, 1), (46, 430), (50, 380, 1)], True); a.fill(nk, SK['lady'][0])
    if neckfn:
        with a.clip(nk): neckfn()
    with a.clip(nk): a.soft(circ(0, 398, 56, 26), SK['lady'][1], .5, 12); a.ink([H([(-34, 466), (-16, 474), (-5, 486)]), H([(34, 466), (16, 474), (5, 486)])], 1.8, SK['lady'][3], 'both', .5)
    for i, col in enumerate(inner):
        d = i*13; L = H([(-54-d*.5, 384), (-44-d*.6, 440+d*.2), (18-d*.2, 548+d)]); R_ = mir(L)
        for q in (R_, L): s = np.concatenate([q, (q+(-15 if q is L else 15, 6))[::-1]]); a.fill(s, col); a.ink(q, 2.2, INK, 'even'); a.ink(q+(-15 if q is L else 15, 6), 2.0, INK, 'even')
    for sd in (-1, 1):
        if stole: q = H([(104*sd, 414), (112*sd, 520), (92*sd, 640), (80*sd, 780), (84*sd, 1090)]); trim(a, q, 48, stole, 'scroll', 46, lw=1.6)
        q = H([(66*sd, 380), (66*sd, 446), (44*sd, 530), (30*sd, 640), (28*sd, 780), (34*sd, 1090)]); trim(a, q, 34, collar, trimmo, 30); a.ink(P([(49*sd, 382), (83*sd, 382)]), 3.0, INK, 'even', jit=0)
    if chest: chest(a)
    # 소매
    for sd in (1, -1):
        S = H([(168*sd, 456, 1), (222*sd, 560), (272*sd, 700), (306*sd, 850), (326*sd, 1080, 1), (112*sd, 1080, 1), (110*sd, 960), (100*sd, 850), (84*sd, 748, 1), (128*sd, 700), (158*sd, 640), (164*sd, 560)], True); E = H([(84*sd, 748), (100*sd, 850), (110*sd, 960), (112*sd, 1086)])
        LN = H([(84*sd, 748, 1), (40*sd, 786), (52*sd, 900), (78*sd, 1086, 1), (116*sd, 1086, 1), (110*sd, 960), (100*sd, 850)], True); cloth(a, LN, lining, dark(lining, .6), rim=20, ew=3.2)
        cloth(a, S, base, shade, [([(170*sd, 540), (192*sd, 640), (176*sd, 730), (120*sd, 790)], -sd, 24, 1.1), ([(230*sd, 600), (252*sd, 740), (240*sd, 880), (190*sd, 1020)], sd, 30, 1.1), ([(286*sd, 780), (290*sd, 900), (270*sd, 1040)], sd, 24, .9), ([(120*sd, 800), (150*sd, 890), (160*sd, 1010)], sd, 20, .8)], pat, lit=lit); off = 0
        for col, w, mo in (saek or [(cuffcol, cuffw, trimmo)]):
            q = E+np.array([(w/2+off)*sd, 0]); q = q+np.stack([np.zeros(len(q)), np.interp(np.linspace(0, 1, len(q)), [0, .1, 1], [-(w/2+off)*.62, -(w/2+off)*.30, 0])], -1)
            with a.clip(S): trim(a, q, w, col, mo, max(22, w*.8)) if mo else (a.ink(q, w+4, INK, 'even', jit=0), a.ink(q, w, col, 'even', jit=0), a.ink(q-(w*.3*sd, 0), w*.14, lite(col, .4), 'even', .5, jit=0))
            off += w+(3 if mo else 2)
        a.edge(S, 4.4, INK, k=.35)
    if hands: hansam(a)


def hansam(a, sides=(-1, 1), xe=14, dy=0):
    """흰 한삼: 넓은 소매 끝에서 나와 손목으로 모이고, 아래로는 세모꼴로 길게 늘어진다. xe = 손목이 가운데를 넘는 정도."""
    W, S_, Ln = '#fbf6ea', '#a3917f', '#54463c'
    for sd in sides:
        m = lambda q: [((-p[0] if sd > 0 else p[0]), p[1]+dy)+tuple(p[2:]) for p in q]; e = xe
        und = H(m([(e-14, 800, 1), (-30, 838), (-44, 880), (-70, 926), (-90, 940, 1), (-116, 930, 1), (-116, 800, 1)]), True); cloth(a, und, '#d9ccb6', '#8a7866', rim=10, ew=3.4, line=Ln)      # 소매 안쪽
        T = H(m([(-112, 748, 1), (-80, 731), (-46, 720), (e-10, 719), (e+2, 738), (e+2, 768), (e-10, 798, 1), (-34, 826), (-52, 862), (-76, 898), (-116, 918, 1), (-122, 830)]), True)
        cloth(a, T, W, S_, [(m([(e-12, 734), (-52, 748), (-104, 782)]), sd, 13, .8), (m([(e-10, 750), (-50, 776), (-106, 836)]), sd, 15, .85), (m([(e-10, 768), (-42, 800), (-78, 862), (-106, 896)]), sd, 15, .85), (m([(e-14, 786), (-34, 812), (-52, 842)]), sd, 9, .6)], rim=13, ew=3.8, line=Ln)


def gyu(a, x, y0, y1, w=42):
    """규: 옥으로 깎은 홀."""
    g = H([(x-w*.40, y0+10, 1), (x-w*.2, y0), (x+w*.2, y0), (x+w*.40, y0+10, 1), (x+w*.5, y1, 1), (x-w*.5, y1, 1)], True); a.grad(g, '#eef5e6', '#a9cdb4', (x-w*.4, y0), (x+w*.5, y1))
    with a.clip(g): a.rim(g, '#5a8f77', .45, 7, 3, 2); a.soft(P([(x-w*.28, y0+14), (x-w*.14, y0+14), (x-w*.2, y1), (x-w*.36, y1)]), '#ffffff', .8, 3)
    for i in range(6): a.fill([circ(x+u*11, y0+30+i*17, 2.6) for u in (-1, 0, 1)], '#7fb397')
    a.edge(g, 3.6, INK, k=.3)


# ───────────────────────── 배경 ─────────────────────────
def screen_plum(a, moon='#fbf3da'):
    ground(a, '#d9dfdf', '#bfc9c8'); silk(a, '#8fa0a2', .18); disc(a, 452, 250, 236, moon, .5, False); a.line(circ(452, 250, 236), 3.0, GOLD, closed=True); a.line(circ(452, 250, 246), 1.2, GOLD, .8, closed=True)
    twig(a, [(40, 1050), (70, 930), (58, 800), (120, 690), (96, 560), (150, 470), (236, 420), (262, 300), (226, 180)], 34); twig(a, [(120, 690), (170, 640), (196, 560)], 13); twig(a, [(96, 560), (60, 500), (70, 440)], 13); twig(a, [(262, 300), (300, 210), (290, 120), (330, 60)], 11); twig(a, [(740, 40), (690, 110), (700, 210), (650, 300), (664, 400)], 22); twig(a, [(700, 210), (735, 260), (730, 340)], 10); twig(a, [(690, 110), (640, 100), (600, 60)], 10)
    for x, y, r, k in ((66, 470, 25, 0), (120, 590, 29, 1), (170, 520, 25, 2), (60, 640, 22, 3), (74, 760, 27, 4), (120, 840, 21, 5), (46, 890, 24, 6), (230, 380, 27, 7), (268, 250, 24, 8), (222, 160, 27, 9), (300, 100, 22, 10), (250, 90, 18, 11), (690, 90, 27, 12), (648, 84, 19, 13), (712, 180, 23, 14), (664, 262, 27, 15), (720, 320, 22, 16), (656, 380, 22, 17), (600, 52, 17, 18), (330, 60, 15, 19)): plum(a, x, y, r, '#fffaf4', '#efb4b0', '#8a4a50', k*.7, k)
    a.fill([circ(x, y, r) for x, y, r in ((94, 500, 7), (196, 560, 7), (700, 146, 7), (742, 254, 6), (262, 330, 6), (96, 700, 7), (54, 830, 6))], '#d9808a')


def screen_peony(a):
    ground(a, '#f1e6cc', '#e2cfa4'); silk(a, '#b99a62', .16); pal = ('#1f5f86', '#2f8a7c', '#b9d6b4')
    for cx, top, hw in ((40, 850, 70), (132, 900, 74), (78, 940, 80)): mountain(a, cx, top, hw, 1060, pal, cx, '#173642', 5)
    for q in ([(76, 900), (112, 770), (96, 640), (100, 500)], [(100, 620), (176, 560), (232, 440), (256, 270), (258, 110)], [(745, 560), (702, 430), (694, 270), (664, 110)]): a.ink(H(q), 10, '#1d3a24', 'out'); a.ink(H(q), 6, '#6a9a4a', 'out')
    F = ((104, 498, 58, 1, 0, (-1.0, 1.3)), (82, 652, 62, 2, 1, (-.6, 1.9)), (112, 800, 52, 3, 0, (-1.7, 1.5, 2.6)), (250, 262, 54, 4, 1, (-2.2, 1.9, 2.7)), (262, 104, 58, 5, 0, (1.7, 2.4, -2.4)), (660, 104, 60, 6, 1, (-1.8, -2.6, 2.5)), (694, 272, 56, 7, 0, (-1.4, -2.3, 2.8)), (716, 418, 50, 8, 1, (-1.0, -2.0)))
    for x, y, r, k, c, L in F:
        for t in L: tri_leaf(a, x+math.sin(t)*r*.72, y-math.cos(t)*r*.72, t, r*.95, gold=True)
    for x, y, r, k, c, L in F: peony(a, x, y, r, *(('#e58f92', '#fff3ec', '#9a4350') if c == 0 else ('#c23a4a', '#f3b0aa', '#741826')), seed=k)
    a.ink(H([(176, 560), (190, 520), (186, 492)]), 5, '#4f8a4a', 'even'); bud(a, 186, 500, 24, .1); a.ink(H([(700, 200), (640, 190), (616, 176)]), 5, '#4f8a4a', 'even')


def queen_spades(a):
    """♠Q — 심청 적의와 대수머리. 옥규를 받든 겨울밤의 왕비."""
    with a.clip(window()):
        screen_plum(a)
        with a.at(452, 0):
            hd = Head(0, 3, False, .96, .98); R, hy = 88, 296; base, shade, lit = '#1d3468', '#070f26', '#4f74b4'; ph = pheasants(.80); pat = lambda s: ph(a, s)
            with a.at(0, hy, R): wig_daesu(a, hd)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'lady', .40, 2.1, ext=.9)
            wonsam(a, base, shade, lit, pat, lining='#7a1a16', stole='#1c1322', skirt='#7a1a16', neckfn=nf)
            with a.at(0, hy, R): face(a, hd, sk='lady', brow='arch', eye='lady', smile=.1, ear=False); hair_front(a, hd); crown_spades(a)
            gyu(a, 0, 586, 790); w = H([(-28, 716, 1), (0, 726), (28, 716, 1), (30, 790, 1), (-30, 790, 1)], True); cloth(a, w, '#7a1a16', '#2a0606', rim=8, ew=3.4); a.ink([H([(-28, 726), (0, 736), (28, 726)])], 2.0, GOLD, 'even'); hansam(a, (-1, 1), 16)
    frame(a); index(a, 'Q', 's')


def crown_spades(a):
    """대수머리 장식(단위 = 얼굴 반폭)."""
    for sd in (-1, 1):
        band_on_hair(a, (1.40*sd, 1.24), (2.44*sd, .92), .17)
        for q in (H([(.34*sd, -1.40), (.72*sd, -1.18), (1.00*sd, -.80)], step=.03), H([(.30*sd, -1.98), (.78*sd, -1.86), (1.18*sd, -1.50)], step=.03)): a.line(q, .03, GOLD_D); p, _ = along(q, np.linspace(0, 1, 13)); a.fill([circ(x, y, .038) for x, y in p], '#fdf6ea', foil=0)
        binyeo(a, 1.04*sd, .66, 2.62*sd, .40, .080, False)
    for x, y, r, k in ((.60, -1.70, .175, 1), (1.14, -1.22, .185, 1), (1.42, -.56, .18, 0), (1.66, .10, .17, 1)):
        for sd in (-1, 1): tteoljam(a, x*sd, y, r, '#d9ecd8' if k else '#f1d6cf', k, True, .25*sd)
    for sd in (-1, 1):      # 정수리의 금봉황 한 쌍
        with a.at(.27*sd, -2.27, .155, 0, fx=sd < 0): bird_head(a)
    tteoljam(a, 0, -1.76, .29, springs=False); g = H([(0, -1.34, 1), (.12, -1.22), (.08, -1.06), (0, -.98, 1), (-.08, -1.06), (-.12, -1.22)], True, .02); a.fill(g, GOLD); a.edge(g, .035, INK, k=.2); a.fill(circ(0, -1.17, .055), '#c62f20', foil=0)


def queen_hearts(a):
    """♥Q — 홍원삼과 어여머리. 모란을 든 봄의 왕비."""
    with a.clip(window()):
        screen_peony(a)
        with a.at(452, 0):
            hd = Head(15, 4, False, .96, .98); R, hy = 90, 304; base, shade, lit = '#c02a22', '#5e0c14', '#ef7a5a'
            def pat(s): a.tile(s, m_flower(GOLD, 2.2, 1), 58, 50, sc=.74, a=.95); a.tile(s, m_dots(GOLD, 2.0, 1), 58, 50, sc=.74, ox=21, a=.9)
            with a.at(0, hy, R): eoyeo(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'lady', .40, 2.1, ext=.9)
            wonsam(a, base, shade, lit, pat, collar='#1f4d3f', lining='#e0b84a', skirt='#1f3f7a', saek=[('#fbf5e9', 40, None), ('#d9a441', 22, None), ('#3b6ea5', 22, None), ('#1f6149', 34, 'scroll')], chest=lambda a: phoenix_roundel(a, 0, 616, 76, '#1f3f5f'), neckfn=nf)
            with a.at(0, hy, R): eoyeo(a, hd, 1); face(a, hd, sk='lady', brow='arch', eye='lady', smile=1.3, blush=.62, open_=1.12); hair_front(a, hd); eoyeo(a, hd, 2)
            st = H([(4, 770), (-24, 690), (-84, 620), (-150, 566)]); a.ink(st, 12, '#1d3a24', 'even'); a.ink(st, 7.5, '#6a9a4a', 'even'); tri_leaf(a, -62, 648, -2.3, 60, gold=True); tri_leaf(a, -44, 664, .6, 52, gold=True); peony(a, -150, 560, 84, '#e58f92', '#fff6ee', '#9a4350', 11, .94, -.3); hansam(a, (-1,), -4, 14); hansam(a, (1,), -20); fist(a, -6, 752, .80, 'lady', rot=-.42, slim=.86, rod=lambda: [a.ink(H([(14, 800), (-2, 746), (-24, 690)]), w, c, 'even') for w, c in ((12, '#1d3a24'), (7.5, '#6a9a4a'))])
    frame(a); index(a, 'Q', 'h')


def braid(a, q, w, W, step=13):
    """굵게 땋은 머리 다발."""
    b = ink_poly(q, w, W); a.fill(b, HB); T = np.linspace(.02, .98, step)
    with a.clip(b):
        c, an = along(q, T); wv = w*np.interp(T, [z[0] for z in W], [z[1] for z in W])
        for i, (p0, g, v) in enumerate(zip(c, an, wv)):
            for u in (-1, 1):
                n = np.array([-math.sin(g), math.cos(g)]); d = np.array([math.cos(g), math.sin(g)])
                for m in range(5): s0 = p0+d*(.02+m*.030); a.ink(H([tuple(s0-n*u*.02), tuple(s0+n*u*v*.26+d*.09), tuple(s0+n*u*v*.56+d*.05)], step=.03), 1.5/88, HS if m else '#000000', 'both', .9, jit=0)
        a.soft(ink_poly(q+(-.02, -.13*w/.66), .12*w/.66, 'mid'), HL, .55, .05); a.rim(b, '#000000', .7, .08, .03, .05)
    a.edge(b, 4.4/88, '#0a0706', k=.3)


def bun(a, X=0):
    """목덜미의 쪽."""
    nb = Hc([(-.62+X, .10), (-1.00+X, .32), (-1.06+X, .74), (-.76+X, 1.04), (X, 1.14), (.76+X, 1.04), (1.06+X, .74), (1.00+X, .32), (.62+X, .10)], .03); a.fill(nb, HB)
    with a.clip(nb): a.ink([H([(-1.1+X, .30+i*.09), (X, .42+i*.10), (1.1+X, .30+i*.09)], step=.05) for i in range(9)], 1.4/88, HS, 'both', .7, jit=0)
    a.edge(nb, .045, '#0a0706')


def eoyeo(a, hd, part):
    """어여머리: 굵게 땋은 다리를 머리 위에 두르고 떨잠을 꽂는다. 0 쪽 / 1 다리(얼굴 앞서) / 2 장식."""
    k = math.sin(hd.yaw); X = k*.22
    if part == 0: bun(a, X); return
    if part == 1:
        for sd in (-1, 1):
            f = .90 if sd*k > 0 else 1.0; m = H([(X, -1.30, 1), (X, -1.62), (.60*sd*f+X, -1.76), (1.14*sd*f+X, -1.58), (1.36*sd*f+X, -1.06), (1.16*sd*f+X, -.52), (.92*sd*f+X, -.30, 1), (.88*sd*f+X, -.62), (.52*sd*f+X, -1.02)], True, .03); a.fill(m, HB)
            with a.clip(m): a.ink([H([(X+sd*f*(.10+.10*i), -1.70+.02*i), (X+sd*f*(.44+.115*i), -1.30+.03*i), (X+sd*f*(.86+.045*i), -.50)], step=.04) for i in range(9)], 1.5/88, HS, 'both', .8, jit=0)
            a.rim(m, '#000000', .7, .14, -.02, -.05); braid(a, H([(X, -1.44), (.44*sd*f+X, -1.78), (.98*sd*f+X, -1.80), (1.42*sd*f+X, -1.46), (1.50*sd*f+X, -.92), (1.24*sd*f+X, -.46), (.94*sd*f+X, -.40)], step=.03), .66, [(0, .70), (.3, 1), (.7, 1), (1, .5)])
        return
    a.ink([H([(.62*sd+X, -1.58), (.80*sd+X, -1.96), (1.05*sd+X, -2.14)], step=.03) for sd in (-1, 1)], .06, INK, 'out', jit=0); a.ink([H([(.62*sd+X, -1.58), (.80*sd+X, -1.96), (1.05*sd+X, -2.14)], step=.03) for sd in (-1, 1)], .038, GOLD, 'out', jit=0)
    for sd in (-1, 1): tteoljam(a, 1.18*sd*(.90 if sd*k > 0 else 1.0)+X, -1.42, .25, '#d9ecd8', 1, True, .35*sd)
    tteoljam(a, X*1.6, -1.56, .33, '#f3d2c8', 0); g = np.array([X*3.0, -1.04]); q = H([(0, -.12, 1), (.13, 0), (.07, .13), (0, .19, 1), (-.07, .13), (-.13, 0)], True, .02)+g; a.fill(q, GOLD); a.edge(q, .035, INK, k=.2); a.fill(circ(g[0], g[1]+.03, .055), '#3f8f86', foil=0)


def tteoguji(a, hd, part):
    """떠구지머리: 나비처럼 벌어진 옻칠 나무 머리."""
    k = math.sin(hd.yaw); X = k*.20
    if part == 0: bun(a, X); return
    if part == 1:
        for sd in (1, -1):
            f = .92 if sd*k > 0 else 1.0; q = H([(X, -1.86), (.50*sd*f+X, -2.18), (1.18*sd*f+X, -2.42), (1.78*sd*f+X, -2.28), (2.06*sd*f+X, -1.86), (1.84*sd*f+X, -1.46), (1.24*sd*f+X, -1.30), (.55*sd*f+X, -1.38), (X, -1.42)], True, .03); a.fill(q, HB)
            with a.clip(q):
                C = np.array([1.36*sd*f+X, -1.86]); a.ink([np.stack([C[0]+(p-C)[:, 0]*t+(1-t)*(-.62*sd*f), C[1]+(p-C)[:, 1]*t], -1) for p in [q] for t in np.linspace(.18, .93, 9)], 1.6/88, HS, 'even', .85, jit=0); a.soft(xf(circ(0, 0, .50, .08), 1.12*sd*f+X, -2.18, 1, -.22*sd), HL, .55, .05); a.rim(q, '#000000', .7, .10, .03, .05)
            a.edge(q, 4.4/88, '#0a0706', k=.3)
        braid(a, H([(-1.16+X, -.66), (-.92+X, -1.16), (-.42+X, -1.46), (.1+X, -1.52), (.56+X, -1.42), (.96+X, -1.12), (1.12+X, -.66)], step=.03), .36, [(0, .7), (.3, 1), (.7, 1), (1, .7)], 17); return
    kn = H([(-.17+X, -1.96, 1), (X, -2.02), (.17+X, -1.96, 1), (.20+X, -1.44, 1), (X, -1.38), (-.20+X, -1.44, 1)], True, .03); a.fill(kn, '#a3231a'); a.edge(kn, .04, INK); a.tile(kn, m_flower(GOLD, 2.4, 1), 34, 30, sc=.0085)
    for sd in (-1, 1): f = .92 if sd*k > 0 else 1.0; tteoljam(a, 1.36*sd*f+X, -1.84, .27, '#d9ecd8', 1, True, .3*sd); tteoljam(a, .72*sd*f+X, -1.90, .15, '#f3d2c8', 1, False)
    tteoljam(a, X*1.4, -1.68, .27, '#f3d2c8', 0, False); g = np.array([X*3.0, -1.12]); q = H([(0, -.12, 1), (.13, 0), (.07, .13), (0, .19, 1), (-.07, .13), (-.13, 0)], True, .02)+g; a.fill(q, GOLD); a.edge(q, .035, INK, k=.2); a.fill(circ(g[0], g[1]+.03, .055), '#c62f20', foil=0)


def fold_fan(a, x, y, r, a0, a1, face='#8c1a24', n=15, r0=.34, deco=None, rib='#6a2a16', tilt=0):
    """쥘부채(접선): 살과 접힌 면, 금칠 테."""
    T = np.linspace(a0, a1, n*2+1)
    for t in T[1::2]: a.line(P([(x, y), (x+r*.98*math.cos(t), y+r*.98*math.sin(t))]), 8.0, INK); a.line(P([(x, y), (x+r*.98*math.cos(t), y+r*.98*math.sin(t))]), 5.0, rib)
    zig = lambda q, d: [(x+(q+(d if i % 2 else -d))*math.cos(t), y+(q+(d if i % 2 else -d))*math.sin(t)) for i, t in enumerate(T)]; s = P(zig(r, 3)+zig(r*r0, 2)[::-1]); a.fill(s, face)
    with a.clip(s):
        if deco: deco(a)
        for i in range(n*2): w = P([(x, y), (x+r*1.1*math.cos(T[i]), y+r*1.1*math.sin(T[i])), (x+r*1.1*math.cos(T[i+1]), y+r*1.1*math.sin(T[i+1]))]); a.fill(w, '#1a0408' if i % 2 else '#fff0d8', .20 if i % 2 else .10, foil=0)
        a.line(P(zig(r*.955, 3)), 3.0, GOLD); a.line(P(zig(r*.925, 3)), 1.3, GOLD); a.line(P(zig(r*(r0+.04), 2)), 2.0, GOLD)
    a.line(s, 3.4, INK, closed=True); 
    for t in (T[0], T[-1]): a.line(P([(x-14*math.cos(t), y-14*math.sin(t)), (x+r*math.cos(t), y+r*math.sin(t))]), 13, INK); a.line(P([(x-14*math.cos(t), y-14*math.sin(t)), (x+r*math.cos(t), y+r*math.sin(t))]), 8.5, '#a34e30')
    a.fill(circ(x, y, 9), GOLD); a.line(circ(x, y, 9), 2.4, INK, closed=True)


def bat(a, x, y, s=1.0, rot=0., col=GOLD, ln='#4a1206', foil=None):
    """복을 부르는 박쥐."""
    with a.at(x, y, s, rot):
        for sd in (-1, 1):
            w = H([(4*sd, -4, 1), (16*sd, -18), (34*sd, -24), (54*sd, -14), (62*sd, 6, 1), (50*sd, 2), (44*sd, 12, 1), (34*sd, 5), (26*sd, 14, 1), (16*sd, 8), (5*sd, 12, 1)], True); a.fill(w, col, foil=foil); a.edge(w, 2.2, ln, k=.2); a.ink([H([(8*sd, -2), (24*sd, -10), (44*sd, 10)]), H([(8*sd, 0), (18*sd, -2), (26*sd, 11)]), H([(12*sd, -9), (34*sd, -17), (56*sd, 0)])], 1.5, ln, 'out', .9, jit=0)
        b = H([(-7, -9, 1), (-5, -17, 1), (0, -11), (5, -17, 1), (7, -9, 1), (8, 6), (0, 20, 1), (-8, 6)], True); a.fill(b, col, foil=foil); a.edge(b, 2.2, ln, k=.2); a.fill([circ(-2.8, -6, 1.5), circ(2.8, -6, 1.5)], ln)


def screen_mum(a):
    ground(a, '#dfe6d8', '#c4d2c0'); silk(a, '#7f9a84', .20)
    for q in ([(70, 1050), (96, 900), (70, 760), (96, 610), (84, 470)], [(96, 760), (150, 660), (176, 560)], [(300, 60), (262, 160), (232, 300)], [(740, 560), (700, 420), (712, 280), (668, 130)]): a.ink(H(q), 8, '#1d3a24', 'out'); a.ink(H(q), 4.6, '#5f8a4a', 'out')
    F = ((86, 486, 60, 0), (170, 570, 40, 1), (74, 640, 52, 1), (106, 780, 56, 0), (60, 900, 46, 2), (138, 930, 50, 1), (236, 330, 40, 2), (250, 100, 52, 0), (664, 96, 56, 1), (704, 250, 54, 0), (712, 400, 50, 2)); C = [('#c9791c', '#fdeea8', '#7a4310'), ('#8a2a4a', '#f0b8c0', '#5a1230'), ('#b9b48a', '#fffdf2', '#6a6440')]
    for i, (x, y, r, c) in enumerate(F):
        for t in (-1.9, 1.7, 2.7): leaf(a, x+math.sin(t)*r*.7, y-math.cos(t)*r*.7, t+.2, r*.95, r*.42, gold=True, curl=.12)
    for i, (x, y, r, c) in enumerate(F): mum(a, x, y, r, *C[c], seed=i)
    butterfly(a, 318, 220, .72, rot=.5); butterfly(a, 612, 220, .66, '#3b6ea5', '#cfe2ea', '#10204a', -.6)


def queen_diamonds(a):
    """♦Q — 황원삼과 떠구지머리. 박쥐 부채를 펼친 가을의 황후."""
    with a.clip(window()):
        screen_mum(a)
        with a.at(452, 0):
            hd = Head(-14, 3, False, .96, .98); R, hy = 88, 306; base, shade, lit = '#dfa233', '#84460f', '#fde08c'
            def pat(s): a.tile(s, m_chilbo('#f8e2a4', 17, 1.7), 17*math.sqrt(2)*1.0, 17*math.sqrt(2)*.5, sc=1.0, a=.60)
            with a.at(0, hy, R): tteoguji(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'lady', .40, 2.1, ext=.9)
            wonsam(a, base, shade, lit, pat, collar='#8c1a24', lining='#1f4d5f', skirt='#8c1a24', saek=[('#fbf5e9', 38, None), ('#b8281c', 22, None), ('#1f5f6f', 22, None), ('#5a1a34', 34, 'lotus')], chest=lambda a: phoenix_roundel(a, 0, 616, 76, '#8c1512', fx=True), neckfn=nf)
            with a.at(0, hy, R): tteoguji(a, hd, 1); face(a, hd, sk='lady', brow='soft', eye='phoenix', smile=.9, blush=.40); hair_front(a, hd); tteoguji(a, hd, 2)
            def deco(a):
                bat(a, -158, 664, .84, -.62); bat(a, -82, 596, .84, -.12); bat(a, -214, 760, .70, -1.1)
                for x, y, s, t in ((-122, 716, .62, -.6), (-64, 660, .60, -.2), (-176, 594, .60, -.7), (-30, 580, .56, .1), (-236, 690, .56, -1.0)): a.fill(xf(m_cloud(GOLD, 2.6)[0][0], x, y, s, t), GOLD)
            fold_fan(a, -8, 784, 262, math.radians(-172), math.radians(-82), deco=deco); tassel(a, 6, 806, 900, 24); hansam(a, (-1,), -10, 16); hansam(a, (1,), -24, 6); fist(a, -2, 772, .82, 'lady', rot=-.30, slim=.86)
    frame(a); index(a, 'Q', 'd')


def screen_lotus(a):
    ground(a, '#f3e6d6', '#d6e2d6'); silk(a, '#b99a62', .14); disc(a, 646, 118, 46, '#fbf3da', .55)
    cloud_band(a, 212, 108, 130, '#fbf4e6', s=.8); cloud_band(a, 716, 230, 120, '#fbf4e6', s=.75, fx=True)
    waves(a, 760, 0, 420, ('#4f9a94', '#1f5a62'), w=62, row=22)
    for q in ([(60, 1050), (70, 860), (54, 640)], [(150, 1050), (140, 800), (168, 560)], [(100, 1050), (108, 900), (96, 760)], [(270, 560), (262, 420), (276, 330)], [(690, 640), (704, 480), (690, 380)]): a.ink(H(q), 9, '#14342c', 'even'); a.ink(H(q), 5.6, '#5f9a6a', 'even')
    lotus_leaf(a, 48, 640, 190, seed=1); lotus_leaf(a, 700, 540, 210, seed=2); lotus_leaf(a, 262, 470, 180, seed=5); lotus(a, 168, 566, 66); lotus(a, 276, 336, 58, '#e06a80'); lotus(a, 694, 390, 66, '#e06a80'); lotus_leaf(a, 150, 800, 210, seed=3); lotus(a, 88, 770, 62); lotus_leaf(a, 60, 930, 200, seed=4); lotus(a, 150, 960, 56, '#e06a80')


def round_fan(a, x, y, r, rot=0.):
    """태극선: 적·청·황 삼태극 둥근 부채."""
    with a.at(x, y, 1, rot):
        a.line(P([(0, r-4), (0, r+118)]), 15, INK); a.line(P([(0, r-4), (0, r+118)]), 10, '#a3231a'); a.line(P([(-2.4, r), (-2.4, r+114)]), 1.8, '#f0a080', .8); O = circ(0, 0, r); a.fill(O, '#f7efdc')
        for i, c in enumerate(('#c8321f', '#1f4f9a', '#e8b03a')):
            with a.at(rot=i*2*np.pi/3+.5): s = np.concatenate([circ(0, 0, r, a0=-np.pi/2, a1=np.pi/6), circ(r/2*math.cos(np.pi/6), r/2*math.sin(np.pi/6), r/2, a0=np.pi/6, a1=np.pi*7/6), circ(0, -r/2, r/2, a0=np.pi/2, a1=-np.pi/2, n=60)]); a.fill(s, c); a.ink(circ(0, -r/2, r/2, a0=np.pi/2, a1=-np.pi/2, n=60), 3.0, INK, 'even', jit=0)
        with a.clip(O): a.line([P([(0, 0), (r*math.cos(t), r*math.sin(t))]) for t in np.linspace(0, 2*np.pi, 37)[:-1]], 1.3, '#2a1a10', .30); a.rim(O, '#1a0c06', .45, 12, 3, 5); a.soft(circ(-r*.3, -r*.45, r*.36, r*.16), '#ffffff', .30, 10)
        a.line(O, 9.5, INK, closed=True); a.line(O, 5.4, GOLD, closed=True); a.line(circ(0, 0, r-7), 1.6, GOLD, closed=True); g = H([(-17, r-13, 1), (0, r-22), (17, r-13, 1), (13, r+13, 1), (0, r+19), (-13, r+13, 1)], True); a.fill(g, GOLD); a.edge(g, 3, INK); a.fill(circ(0, r-2, 4.6), '#b8281c', foil=0)


def hwagwan(a, hd, part):
    """화관과 쪽머리: 용잠에 드리운 앞댕기."""
    k = math.sin(hd.yaw); X = k*.22
    if part == 0: bun(a, X); return
    if part == 1:      # 용잠 + 앞댕기
        binyeo(a, X, .80, 1.92+X, .66, .105, False); binyeo(a, X, .80, -1.92+X, .66, .105, False)
        for sd in (-1, 1): q = H([(1.36*sd+X, .62), (1.40*sd+X, 1.3), (1.30*sd+X, 2.1), (1.36*sd+X, 3.05)], step=.03); trim(a, q, .34, '#3a1430', 'diamond', .30, lw=1.4/88, ink=3.0/88); e = np.array([1.36*sd+X, 3.05]); t = P([e+(-.17, 0), e+(.17, 0), e+(.17, .10), e+(0, .30), e+(-.17, .10)]); a.fill(t, '#3a1430'); a.line(t, .036, INK, closed=True); a.fill([circ(e[0]+u, e[1]+.14+abs(u)*-.3, .035) for u in (-.09, 0, .09)], '#fdf6ea', foil=0)
        return
    Xf = X*1.9; b = H([(-.62+Xf, -1.06, 1), (-.70+Xf, -1.46), (-.60+Xf, -1.84, 1), (-.32+Xf, -1.96), (Xf, -2.20, 1), (.32+Xf, -1.96), (.60+Xf, -1.84, 1), (.70+Xf, -1.46), (.62+Xf, -1.06, 1), (Xf, -.98)], True, .03); a.fill(b, '#1c1420')      # 관 몸
    with a.clip(b): a.tile(b, m_geobuk(GOLD, 11, 1.3, 1), 19.05, 16.5, sc=.0105, a=.75); a.rim(b, '#000000', .6, .10, .03, .05)
    a.edge(b, .055, INK); a.ink(b[:], .001, GOLD); a.line(xf(b-(Xf, -1.5), Xf, -1.5, .93), .035, GOLD, closed=True); bt = H([(-.66+Xf, -1.10), (Xf, -1.02), (.66+Xf, -1.10)], step=.03); a.ink(bt, .15, INK, 'even', jit=0); a.ink(bt, .105, GOLD, 'even', jit=0); a.fill([circ(x+Xf, -1.02-.085*(x/.66)**2, .036) for x in np.linspace(-.56, .56, 9)], '#c62f20', foil=0)
    for x, y, r, kd in ((-.36, -1.44, .19, 1), (.36, -1.44, .19, 1), (0, -1.62, .27, 0)): tteoljam(a, x+Xf, y, r, '#d9ecd8' if kd else '#f3d2c8', kd, kd == 0)
    for sd in (-1, 1): p = np.array([.58*sd+Xf, -1.86]); a.ink(H([tuple(p), tuple(p+(.10*sd, -.16)), tuple(p+(.06*sd, -.30))], step=.03), .035, GOLD, 'even', jit=0); butterfly(a, p[0]+.06*sd, p[1]-.36, .0056, '#c8321f', '#f8d890', rot=.3*sd)
    a.line([P([(.66*sd+Xf, -1.10), (.86*sd+Xf*.6, -.70)]) for sd in (-1, 1)], .03, GOLD); a.fill([circ(.66*sd+Xf+.2*sd*t*.98, -1.10+.40*t, .032) for sd in (-1, 1) for t in np.linspace(.1, 1, 6)], '#fdf6ea', foil=0)


def queen_clubs(a):
    """♣Q — 녹원삼과 화관. 삼태극 부채를 든 여름의 왕비."""
    with a.clip(window()):
        screen_lotus(a)
        with a.at(452, 0):
            hd = Head(-19, 6, False, 1.02, .95); R, hy = 90, 292; base, shade, lit = '#1f6a50', '#07261c', '#63b392'
            def pat(s): a.tile(s, m_flower(GOLD, 2.0, 1, 6), 60, 52, sc=.78, a=.85); a.tile(s, m_dots('#9fd6b8', 1.8), 60, 52, sc=.78, ox=23, a=.8)
            with a.at(0, hy, R): hwagwan(a, hd, 0)
            def nf():
                with a.at(0, hy, R): neck(a, hd, 'lady', .40, 2.1, ext=.9)
            wonsam(a, base, shade, lit, pat, collar='#b8281c', lining='#c23a4a', skirt='#b8281c', saek=[('#fbf5e9', 38, None), ('#e8b03a', 22, None), ('#c23a4a', 22, None), ('#1f3f7a', 34, 'lotus')], chest=lambda a: phoenix_roundel(a, 0, 616, 76, '#7a1613'), neckfn=nf)
            with a.at(0, hy, R): hwagwan(a, hd, 1); face(a, hd, sk='lady', brow='arch', eye='lady', smile=1.1, blush=.5, gaze=(-.01, .006)); hair_front(a, hd); hwagwan(a, hd, 2)
            hansam(a, (-1,), -6, 16); hansam(a, (1,), -22, 2); fist(a, -14, 748, .80, 'lady', rot=-.86, slim=.86, rod=lambda: round_fan(a, -150, 634, 92, -.92))
    frame(a); index(a, 'Q', 'c')


COURT.update({('Q', 's'): queen_spades, ('Q', 'h'): queen_hearts, ('Q', 'd'): queen_diamonds, ('Q', 'c'): queen_clubs})
