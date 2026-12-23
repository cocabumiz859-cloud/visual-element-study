"""얼굴 — 2.5D 머리 모형. 이목구비 곡선을 얼굴 곡면 위에 정의하고 돌려서 투영한다.

단위: 광대 반폭 = 1. x 오른쪽, y 아래, z 앞. 눈높이 y=0.
"""
from cards_ink import *
from scipy.interpolate import PchipInterpolator as Pch


class Head:
    def __init__(s, yaw=0., pitch=0., male=True, jaw=1.0, long=1.0, cheek=1.0):
        s.yaw, s.pitch = math.radians(yaw), math.radians(pitch); s.male = male; L = long; j = jaw
        if male: ww = [(-1.46, .0), (-1.38, .40), (-1.2, .70), (-.9, .905), (-.5, .98), (-.1, 1.0), (.2, .99), (.5, .955*(.6+.4*j)), (.75, .885*(.3+.7*j)), (.95, .785*j), (1.12, .645*j), (1.26, .475*j), (1.36, .305*j), (1.43, .0)]
        else: ww = [(-1.46, .0), (-1.38, .40), (-1.2, .70), (-.9, .90), (-.5, .97), (-.1, .985), (.2, .965), (.5, .905*(.6+.4*j)), (.75, .805*(.3+.7*j)), (.95, .675*j), (1.12, .505*j), (1.24, .355*j), (1.325, .215*j), (1.38, .0)]
        s.chin = ww[-1][0]*L; ys = [q[0]*(L if q[0] > 0 else 1) for q in ww]; s._w2 = Pch(ys, [q[1]**2 for q in ww])
        s._z0 = Pch([-1.45, -1.1, -.75, -.4, -.24, -.02, .3, .6, .74, .86, 1.0, 1.15, 1.3, 1.45], [.15, .66, .86, .95, .965, .90, .94, .975, 1.0, .985, .955, .965, .93, .70]); s._zc = Pch([-1.5, .35, .7, .95, 1.15, 1.32, 1.45], [0, 0, .06, .22, .42, .62, .72]); s.L = L; s.cheek = cheek

    def w(s, y): return np.sqrt(np.maximum(s._w2(np.clip(y, -1.46, s.chin)), 0))

    def z(s, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float); w = np.maximum(s.w(y), 1e-3); u = np.clip(np.abs(x)/w, 0, 1); zc, z0 = s._zc(y), s._z0(y); z = zc+(z0-zc)*(1-u**2.35)**(1/2.35); ax = np.abs(x)
        z = z+.055*s.cheek*np.exp(-((ax-.62)/.24)**2-((y-.36)/.19)**2)-.085*np.exp(-((ax-.50)/.27)**2-((y+.02)/.12)**2)+.035*np.exp(-((ax-.45)/.3)**2-((y+.27)/.10)**2)-.03*np.exp(-((ax-.55)/.2)**2-((y-.82)/.16)**2)
        return z

    def p(s, pts, z=None, dz=0.):
        """정면 좌표 (N,2) → 돌린 뒤 투영한 2D."""
        q = np.asarray(pts, float); x, y = q[:, 0], q[:, 1]; z = (s.z(x, y) if z is None else np.broadcast_to(np.asarray(z, float), x.shape))+dz; return s.p3(np.stack([x, y, z], -1))

    def p3(s, q):
        q = np.asarray(q, float); x, y, z = q[:, 0], q[:, 1], q[:, 2]; c, k = math.cos(s.yaw), math.sin(s.yaw); X = x*c+z*k; Z = -x*k+z*c; cp, sp = math.cos(s.pitch), math.sin(s.pitch); return np.stack([X, y*cp+Z*sp], -1)

    def contour(s, y0=-.9):
        """얼굴 외곽(왼쪽 위 → 턱 → 오른쪽 위). 도는 쪽은 뺨의 실루엣, 반대쪽은 턱선."""
        t = np.linspace(0, 1, 150); y = y0+(s.chin-y0)*np.sin(t*np.pi/2); out = []
        for side in (-1, 1):
            pts = []
            for yy in y:
                w = float(s.w(yy)); xs = np.linspace(-w, w, 161); zs = s.z(xs, np.full(161, yy)); X = xs*math.cos(s.yaw)+zs*math.sin(s.yaw); i = int(np.argmax(X*side)); pts.append((xs[i], yy, zs[i]))
            out.append(s.p3(pts))
        q = resample(np.concatenate([out[0], out[1][::-1][1:]]), .015); m = len(q); q = np.stack([gaussian_filter(np.pad(q[:, i], 20, mode='reflect', reflect_type='odd'), 4.0)[20:20+m] for i in (0, 1)], -1); return q


SK = dict(  # 살빛: 바탕, 그늘(대자), 볼, 선
    king=('#efcfae', '#b9724a', '#d98a66', '#7a4028'), old=('#ecc9a6', '#a9683f', '#d08158', '#6f3a24'), lady=('#fbeadb', '#d99a7c', '#ec9a86', '#8a4636'), young=('#f6dcc2', '#c78258', '#e2937a', '#7a4028'))


def face(a, hd, sk='king', brow='sword', eye='phoenix', lip=None, gaze=(0, 0), age=0., beard=None, blush=.35, ear=True, open_=1.0, lipc=None, smile=0.3, seed=1, neck=None):
    """Head hd 를 현재 좌표계(단위 = 광대 반폭)에 그린다. a.at(cx,cy,반폭) 안에서 부를 것. 귀→얼굴→눈썹→눈→코→입→수염 순."""
    base, shade, cheek, ln = SK[sk]; P_ = hd.p; yaw = hd.yaw; far = -1 if yaw < -.02 else (1 if yaw > .02 else 0); px = lambda v: v/88.0      # 88px 얼굴 기준 선 굵기(px)
    male = hd.male; C = hd.contour()
    # ── 귀
    if ear:
        for sd in (-1, 1):
            if far == sd and abs(yaw) > .12: continue
            E = H([(.96, -.14), (1.04, -.23), (1.13, -.16), (1.14, .02), (1.085, .19), (1.065, .37), (1.01, .47), (.955, .42), (.93, .1)], step=.03); I1 = H([(1.005, -.12), (1.055, -.16), (1.09, -.08), (1.075, .05), (1.03, .15)], step=.03); I2 = H([(.985, -.02), (1.03, .03), (1.035, .13), (1.0, .21), (1.02, .33)], step=.03)
            f = lambda q: hd.p3(np.stack([q[:, 0]*sd, q[:, 1], np.full(len(q), -.10)], -1)); e = f(E); a.fill(e, base); a.rim(e, shade, .55, .06); a.edge(e, px(2.6), ln, k=.25); a.ink([f(I1), f(I2)], px(1.7), ln, 'both', .8)
    # ── 얼굴 바탕 + 바림
    a.fill(C, base)
    with a.clip(C):
        a.rim(C, shade, .62, .13, gain=1.5); a.rim(C, shade, .30, .30, gain=1.4)
        for sd in (-1, 1): a.soft(P_(circ(.56*sd, .40, .25, .17)), cheek, blush, .13)
        for sd in (-1, 1): a.soft(P_(circ(.40*sd, -.13, .27, .085)), shade, .30 if male else .22, .06)      # 눈두덩
        a.soft(P_(circ(0, .64, .16, .045)), shade, .34, .035); a.soft(P_(circ(0, 1.02, .15, .035)), shade, .32, .035)
        s_ = 1 if far <= 0 else -1; br = H([(.17, -.22), (.105, .0), (.12, .25), (.20, .46)]); br[:, 0] *= s_; bl = H([(.03, -.2), (.02, .1), (.04, .44)]); bl[:, 0] *= s_; a.soft(np.concatenate([P_(br), P_(bl)[::-1]]), shade, .26, .035)
        a.soft(P_(circ(-.02*s_, .30, .045, .20), dz=.2*0), '#fff4e4', .55, .03); a.soft(P_(circ(0, -.58, .42, .16)), '#fff4e4', .30, .12); a.soft(P_(circ(0, 1.2, .14, .07)), '#fff4e4', .28, .05)
        if beard: a.soft(P_(circ(0, .95, .42, .28)), '#8d7a68', .22, .12)
    # ── 윤곽선
    a.ink(C, px(3.6), ln, [(0, .5), (.2, .85), (.42, 1.05), (.5, .95), (.58, 1.1), (.8, .85), (1, .5)], jit=.03)
    # ── 눈
    EY = dict(phoenix=dict(up=[(.195, .050), (.255, -.020), (.40, -.080), (.55, -.070), (.675, -.018)], lo=[(.195, .050), (.30, .066), (.44, .076), (.57, .048), (.675, -.018)], cr=[(.235, -.065), (.40, -.145), (.58, -.128), (.715, -.055)], ic=(.432, -.006), r=.098, fl=(.745, -.040)),
              lady=dict(up=[(.205, .056), (.26, -.022), (.40, -.092), (.545, -.082), (.670, -.030)], lo=[(.205, .056), (.31, .072), (.445, .080), (.575, .046), (.670, -.030)], cr=[(.25, -.075), (.40, -.150), (.575, -.137), (.70, -.075)], ic=(.432, -.010), r=.102, fl=(.755, -.072)),
              round=dict(up=[(.205, .050), (.265, -.045), (.41, -.112), (.555, -.088), (.660, -.004)], lo=[(.205, .050), (.31, .080), (.44, .090), (.57, .062), (.660, -.004)], cr=[(.24, -.095), (.41, -.175), (.58, -.150), (.70, -.065)], ic=(.430, -.010), r=.106, fl=(.725, -.018)),
              narrow=dict(up=[(.19, .040), (.26, -.012), (.40, -.052), (.55, -.052), (.690, -.020)], lo=[(.19, .040), (.30, .052), (.44, .056), (.57, .034), (.690, -.020)], cr=[(.23, -.055), (.40, -.115), (.58, -.110), (.73, -.055)], ic=(.432, .004), r=.090, fl=(.765, -.046)))[eye]
    for sd in (-1, 1):
        M = lambda q: P_(np.asarray(q, float)*np.array([sd, 1.])); sc = lambda L: [(x, y*open_ if y < .02 else y) for x, y in L]; up, lo = H(sc(EY['up']), step=.02), H(EY['lo'], step=.02); eyep = np.concatenate([M(up), M(lo)[::-1]])
        a.fill(eyep, '#fbf3e6'); ix, iy = EY['ic']; ix = ix+gaze[0]*sd; iy += gaze[1]; r = EY['r']; k_ = max(.72, math.cos(yaw+ (.25*sd if far else 0)))
        with a.clip(eyep):
            c0 = M([(ix, iy)])[0]; a.fill(circ(c0[0], c0[1], r*k_, r), '#3a1f14'); a.soft(circ(c0[0], c0[1]+r*.45, r*.62*k_, r*.42), '#8a5230', .8, .018); a.fill(circ(c0[0], c0[1], r*.50*k_, r*.50), '#0d0706'); a.line(circ(c0[0], c0[1], r*.96*k_, r*.96), px(1.2), '#150a07', closed=True)
            a.soft(ink_poly(M(up), .055), '#3b1e16', .55, .018); a.fill(circ(c0[0]-.030, c0[1]-.034, .021), '#ffffff', .95)
            a.soft(M(circ(.215, .046, .018)), '#d0705c', .7, .008)
        lid = H(sc(EY['up'])+[(EY['fl'][0], EY['fl'][1])], step=.02); a.ink(M(lid), px(5.2 if male else 5.6), '#1c0e0a', [(0, .35), (.2, .7), (.55, 1), (.82, .9), (1, .05)], jit=0)
        a.ink(M(lo), px(1.6), ln, [(0, .5), (.5, .7), (1, 1)], .85, jit=0); a.ink(M(H(sc(EY['cr']), step=.02)), px(1.9), ln, 'both', .85, jit=0)
        if age > .2:
          with a.clip(C): a.ink([M(H([(.25, .135), (.42, .175), (.60, .135)])), M(H([(.74, -.02), (.83, .01), (.90, .06)])), M(H([(.74, -.05), (.84, -.06), (.92, -.05)]))], px(1.5), ln, 'both', .55*age, jit=0)
    # ── 눈썹
    BR = dict(sword=([(.135, -.225), (.30, -.315), (.52, -.375), (.79, -.335)], .092, [(0, .45), (.12, .85), (.45, 1), (.8, .6), (1, .05)]), arch=([(.165, -.265), (.34, -.350), (.55, -.375), (.755, -.275)], .040, [(0, .3), (.25, 1), (.6, .85), (1, .05)]),
              stern=([(.115, -.165), (.30, -.265), (.53, -.365), (.80, -.375)], .105, [(0, .5), (.15, .95), (.5, 1), (.85, .55), (1, .05)]), old=([(.135, -.215), (.30, -.300), (.53, -.345), (.80, -.255)], .105, [(0, .4), (.2, .9), (.6, 1), (.9, .7), (1, .1)]), soft=([(.155, -.245), (.32, -.315), (.54, -.345), (.765, -.27)], .066, [(0, .4), (.2, .9), (.55, 1), (1, .05)]))[brow]
    rg = np.random.default_rng(seed); bc = '#1d120d' if age < .7 else '#5d544c'
    for sd in (-1, 1):
        M = lambda q: P_(np.asarray(q, float)*np.array([sd, 1.])); b = H(BR[0], step=.02)
        with a.clip(C): a.ink(M(b), BR[1]*(.74 if male else 1), bc, BR[2], .74 if male else .9, jit=0)
        if male:     # 눈썹 결
            hs = []
            for t in np.linspace(.01, .95, 34): p0, an = along(b, t); wv = BR[1]*np.interp(t, [q[0] for q in BR[2]], [q[1] for q in BR[2]]); u = rg.uniform(-.5, .5); an2 = an-(.62-.5*t)+rg.normal(0, .08); l = .085*(1-.35*t); q0 = p0+np.array([0, u*wv]); hs.append(M(H([q0, q0+np.array([math.cos(an2), math.sin(an2)])*l*.55, q0+np.array([math.cos(an2+.25), math.sin(an2+.25)])*l])))
            with a.clip(C): a.ink(hs, px(1.45), bc, 'out', .9, jit=0)
    # ── 코
    N3 = lambda q: hd.p3(q)
    wing = lambda sd: N3([(.115*sd, .435, 1.075), (.168*sd, .445, 1.03), (.205*sd, .505, .985), (.185*sd, .575, .985), (.135*sd, .588, 1.03)]); tipb = N3([(-.105, .572, 1.07), (-.055, .600, 1.12), (0, .622, 1.14), (.055, .600, 1.12), (.105, .572, 1.07)]); nos = lambda sd: N3([(.052*sd, .590, 1.09), (.090*sd, .566, 1.07), (.142*sd, .578, 1.02)])
    if far:
        ns = N3([(.115*far, -.25, .955), (.055*far, -.08, .915), (.045*far, .10, .99), (.045*far, .28, 1.12), (.055*far, .41, 1.235), (.045*far, .505, 1.265), (.02*far, .575, 1.205), (-.03*far, .612, 1.13)])
        a.ink(H(ns, step=.02), px(2.7 if male else 2.1), ln, [(0, .05), (.2, .5), (.6, .75), (.85, 1.15), (1, .35)], jit=0); a.ink(H(wing(-far), step=.02), px(2.3 if male else 1.8), ln, [(0, .05), (.35, .6), (.7, 1), (1, .3)], .92 if male else .75, jit=0); a.ink(H(wing(far)[2:], step=.02), px(1.8), ln, 'both', .7, jit=0)
    else:
        a.ink([H(wing(1), step=.02), H(wing(-1), step=.02)], px(2.3 if male else 1.8), ln, [(0, .05), (.35, .6), (.7, 1), (1, .3)], .92 if male else .75, jit=0); a.ink(H(N3([(.155, -.21, .93), (.095, -.05, .93), (.085, .12, .98), (.10, .30, 1.03)]), step=.02), px(1.6), ln, [(0, .2), (.4, 1), (1, .05)], .5, jit=0)
    a.ink(H(tipb, step=.02), px(2.3), ln, 'both', jit=0); a.ink([H(nos(1), step=.02), H(nos(-1), step=.02)], px(3.4), '#4a2116', 'mid', .9, jit=0)
    # ── 입
    sm = smile*.030; W = .315 if male else .245; Y = .845*(1 if male else .985); lm = lipc or ('#b5533e' if male else '#c22b28')
    ll = [(-W, Y-sm), (-W*.55, Y+.004), (-W*.18, Y-.006), (0, Y+.010), (W*.18, Y-.006), (W*.55, Y+.004), (W, Y-sm)]; ut = [(-W, Y-sm), (-W*.52, Y-.050), (-W*.17, Y-.077), (0, Y-.058), (W*.17, Y-.077), (W*.52, Y-.050), (W, Y-sm)]; lb = [(-W*.93, Y-sm+.010), (-W*.50, Y+.078), (0, Y+.100), (W*.50, Y+.078), (W*.93, Y-sm+.010)]
    if not male: ut = [(x, Y+(y-Y)*1.10) for x, y in ut]; lb = [(x*.88, Y+(y-Y)*1.05) for x, y in lb]
    LL, UT, LB = (H(q, step=.02) for q in (ll, ut, lb)); a.fill(np.concatenate([P_(UT), P_(LL)[::-1]]), lm, .78 if male else .95); lwr = np.concatenate([P_(LL), P_(LB)[::-1]]); a.fill(lwr, lite(lm, .16), .66 if male else .92)
    with a.clip(lwr): a.soft(P_(circ(0, Y+.052, W*.38, .016)), '#fff0e0', .5, .014)
    a.ink(P_(LL), px(3.0), '#5a1f17', [(0, .35), (.1, .9), (.3, .6), (.5, 1.1), (.7, .6), (.9, .9), (1, .35)], jit=0); a.soft(P_(circ(0, Y+.135, W*.42, .014)), shade, .5, .022)
    if male and age > 0:
        a.ink([P_(H([(.235*sd, .500), (.325*sd, .640), (.385*sd, .800)], step=.02)) for sd in (-1, 1)], px(1.9), ln, 'both', .35+.4*age, jit=0)
        if age > .4: a.ink([P_(H([(-.42, -.62), (-.15, -.585), (.15, -.585), (.42, -.62)])), P_(H([(-.35, -.74), (0, -.70), (.35, -.74)]))], px(1.5), ln, 'both', .4*age, jit=0)
    if beard: BEARD[beard](a, hd, px, rg, '#1b120e' if age < .7 else '#6b635b')


def _strand(rg, p0, ang, L, bend, n=4, jx=.02):
    q = [np.array(p0, float)]; an = ang
    for i in range(n): q.append(q[-1]+np.array([math.cos(an), math.sin(an)])*L/n); an += bend/n+rg.normal(0, jx)
    return H(q, step=.03)


def beard_royal(a, hd, px, rg, col, L=1.0, dens=1.0, wide=1.0):
    """어진의 수염: 콧수염 두 갈래 + 아랫입술 밑 + 아래로 모이는 성긴 턱수염. 옅은 먹 바림 위에 한 올씩 그린다."""
    P_ = hd.p; must, chin_ = [], []; ch = hd.chin
    for sd in (-1, 1):     # 콧수염: 인중 옆에서 입꼬리 밖으로 흘러내린다
        for i in range(int(44*dens)):
            t = ((i+rg.random())/(44*dens))**.9; x0 = .035+.225*t; y0 = .722+.022*t+rg.uniform(-.026, .018); an = .30+.70*t+rg.normal(0, .05); q = _strand(rg, (x0, y0), an, (.19+.23*t)*(.8+.4*rg.random()), .70); must.append(P_(q*np.array([sd, 1])))
    for i in range(int(190*dens)):    # 턱수염: 턱의 초승달 구역에서 나와 한 점으로 모인다
        t = 2*(i+rg.random())/(190*dens)-1; v = rg.random(); x0 = .36*wide*t; y0 = ch*(.985-.20*t*t)-.02-v*.17*(1-abs(t)**1.5); an = np.pi/2+.30*t+rg.normal(0, .05); l = L*(.86-.52*abs(t)**1.3)*(.55+.55*rg.random()); q = _strand(rg, (x0, y0), an, l, .22*t+rg.normal(0, .05), 5); chin_.append((v, P_(q[:, :2], z=.93-.12*abs(t))))
    for i in range(18): t = rg.uniform(-1, 1); chin_.append((0, P_(_strand(rg, (.05*t, ch*.69+rg.uniform(-.01, .03)), np.pi/2-.2*t, .11, 0))))
    c = H([(-.27*wide, ch*.86), (0, ch*.90), (.27*wide, ch*.86), (.16, ch+.20*L), (.05, ch+.46*L), (0, ch+.56*L), (-.05, ch+.46*L), (-.16, ch+.20*L)], True, .03); a.soft(P_(c*np.array([.8, 1]), z=.90), col, .26, .05)
    for sd in (-1, 1): m = H([(.05, .728), (.17, .738), (.28, .80), (.35, .95), (.29, .89), (.17, .785), (.05, .765)], True, .03)*np.array([sd, 1]); a.soft(P_(m), col, .34, .022)
    a.ink([q for v, q in chin_ if v > .5], px(1.0), col, [(0, .15), (.3, 1), (1, .04)], .62, jit=0); a.ink([q for v, q in chin_ if v <= .5], px(1.1), col, [(0, .15), (.3, 1), (1, .04)], .80, jit=0); a.ink(must, px(1.15), col, [(0, .3), (.35, 1), (1, .04)], .85, jit=0)


def beard_goatee(a, hd, px, rg, col): beard_royal(a, hd, px, rg, col, .52, .75, .62)
def beard_long(a, hd, px, rg, col): beard_royal(a, hd, px, rg, col, 1.6, 1.25, 1.12)


BEARD = dict(royal=beard_royal, goatee=beard_goatee, long=beard_long)


def neck(a, hd, sk, w=.50, y1=2.1, dx=0., ext=0.):
    """목: 얼굴보다 먼저 그린다. ext = 옷깃 속으로 이어지는 살색의 길이."""
    base, shade, cheek, ln = SK[sk]; k = math.sin(hd.yaw)*.12; L = H([(-w*.98+k, .85), (-w+k*.6, 1.35), (-w*1.02+dx, 1.75), (-w*1.25+dx, y1)], step=.03); R = H([(w*.98+k, .85), (w+k*.6, 1.35), (w*1.02+dx, 1.75), (w*1.25+dx, y1)], step=.03); q = np.concatenate([L, [(L[-1, 0], y1+ext), (R[-1, 0], y1+ext)], R[::-1]]); a.fill(q, base)
    with a.clip(q): a.soft(circ(k*1.5, hd.chin-.02, w*1.35, .36), shade, .75, .10); a.rim(q, shade, .5, .10)
    a.ink([L, R], 2.8/88, ln, 'both', jit=0)
