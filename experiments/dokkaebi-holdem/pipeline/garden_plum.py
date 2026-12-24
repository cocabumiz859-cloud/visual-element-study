"""홍매(紅梅): 월매도처럼 달 앞을 가로지르는 늙은 가지, 곧게 솟은 햇가지, 가지 윗면의 눈, 꽃과 봉오리, 떨어진 꽃잎."""
from garden_util import *
from garden_tex import M
from garden_ground import ground_z

EYE = np.array(L.CAMS['main'][0])
def A(az, el, y):
    """메인 카메라에서 본 방위/고도(도)와 세계 y 로 점을 찍는다 — 구도를 화면에서 바로 짜기 위함."""
    dy = y-EYE[1]; x = dy*math.tan(math.radians(az)); return (x, y, EYE[2]+math.hypot(x, dy)*math.tan(math.radians(el)))

class Br:
    """가지 하나. path (N,3), rad (N,), 흔들림(w0→w1), 위상"""
    def __init__(s, path, rad, kind, w=(0., 0.), ph=0., sides=8, snow=1., fl=0., v0=0.): s.p = np.asarray(path, float); s.r = np.asarray(rad, float); s.kind = kind; s.w = w; s.ph = ph; s.sides = sides; s.snow = snow; s.fl = fl; s.v0 = v0; s.near = False; s.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.p, axis=0), axis=1))]
    def at(s, t): d = t*s.s[-1]; return np.array([np.interp(d, s.s, s.p[:, i]) for i in range(3)])
    def rat(s, t): return float(np.interp(t*s.s[-1], s.s, s.r))
    def wat(s, t): return s.w[0]+(s.w[1]-s.w[0])*np.asarray(t)**1.5
    def tan(s, t): return unit(s.at(min(1, t+.03))-s.at(max(0, t-.03)))

def crook(pts, step, r0, r1, seed, wob=.35, round_=1.4, pw=1., knots=.22):
    """꺾인 꼭짓점을 살린 늙은 가지 길. 직선 마디를 잇고 모서리만 살짝 굴린 뒤 잔 흔들림을 준다. → path, rad"""
    from scipy.ndimage import gaussian_filter1d
    p = np.asarray(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(5, int(d[-1]/step)+1); t = np.linspace(0, d[-1], n); q = np.stack([np.interp(t, d, p[:, i]) for i in range(3)], -1); e0, e1 = q[0].copy(), q[-1].copy(); q = gaussian_filter1d(q, round_, axis=0, mode='nearest'); f = np.clip(np.minimum(t, d[-1]-t)/(3*step), 0, 1)[:, None]; q = q*f+(np.stack([np.interp(t, d, p[:, i]) for i in range(3)], -1))*(1-f)
    r = r0+(r1-r0)*(t/d[-1])**pw; w = np.stack([gn2(t/.11+seed*7.3, np.full(n, k*9.7+seed), seed+k) for k in range(3)], -1); q = q+w*(r*wob)[:, None]*f; q[0], q[-1] = e0, e1
    for dk in d[1:-1]: r = r*(1+knots*np.exp(-((t-dk)/(r0*1.15+.012))**2))
    return q, r*(1+.10*gn2(t/.07, np.full(n, seed*1.7), seed+9))

def grow(rg, o, d, length, segs, bend, up, r0, r1, seed, step=.044):
    """꺾이며 뻗는 곁가지"""
    p = [np.asarray(o, float)]; d = unit(d); s = rg.choice([-1, 1]); ax = unit(np.cross(d, rg.normal(size=3)))
    for k in range(segs):
        c, sn = math.cos(bend*s*rg.uniform(.6, 1.2)), math.sin(bend*s*rg.uniform(.6, 1.2)); d = unit(d*c+np.cross(ax, d)*sn+ax*(ax@d)*(1-c)+np.array([0, 0, up])+rg.normal(size=3)*.10); s = -s; p.append(p[-1]+d*length/segs*rg.uniform(.75, 1.25))
    return crook(p, step, r0, r1, seed, .25, 1., 1.)

# ───────── 뼈대 ─────────
TRUNK = [(-3.40, 6.20, GZ-.30), (-3.42, 6.19, GZ+.02), (-3.60, 6.13, GZ+.36), (-3.58, 6.20, GZ+.66), (-3.34, 6.30, GZ+.98), (-3.30, 6.24, GZ+1.26), (-3.10, 6.31, GZ+1.62), (-3.05, 6.35, GZ+1.86), (-3.16, 6.40, GZ+2.08)]
HOLE = (.92, 5.45, .24, .46)      # 썩은 구멍: 길이 위치(m), 둘레각, 세로/가로 폭 (남서쪽)
def skeleton():
    rg = np.random.default_rng(20); B = []; g = GZ
    q, r = crook(TRUNK, .034, .186, .098, 1, .16, 2.4, .75, .10); h = q[:, 2]-g; r = r*(1+.52*np.exp(-((h+.03)/.22)**2)); B.append(Br(q, r, 'trunk', sides=26, snow=1.))
    for k, (az, ln, r0) in enumerate([(-2.55, .62, .078), (-1.35, .50, .062), (-.35, .56, .070), (.85, .46, .056), (2.05, .52, .066), (3.05, .55, .064)]):      # 굵은 뿌리목: 등만 잠깐 드러났다가 눈더미 속으로 사라진다
        d = np.array([math.cos(az), math.sin(az)]); w = np.array([-d[1], d[0]]); c = np.array([-3.42, 6.19]); t = np.array([.08, .30, .48, .64, .80, 1.]); lat = np.cumsum(np.r_[0, rg.normal(size=5)])*.040; xy = c+d*(t*ln)[:, None]+w*lat[:, None]; off = np.array([.30, .145, .045, -.010, -.060, -.16])+rg.normal(size=6)*.007; q, r = crook(np.c_[xy, ground_z(xy[:, 0], xy[:, 1], False)+off], .040, r0*1.25, .030, 40+k, .2, 1.6, .8, .1); B.append(Br(q, r, 'root', sides=9, snow=.75))
    # 주인공 가지: 왼쪽 틈을 비스듬히 올라 달 아래를 가로지른다
    l1 = [(-3.20, 6.29, .80), (-2.96, 6.32, 1.08), A(-18.4, .75, 6.22), A(-15.7, 1.35, 6.30), A(-14.5, 3.7, 6.46), A(-12.7, 4.9, 6.38), A(-11.3, 6.75, 6.34), A(-8.9, 7.0, 6.30), A(-7.3, 8.7, 6.40), A(-5.2, 9.5, 6.34), A(-4.2, 11.4, 6.42), A(-2.8, 12.2, 6.40)]
    q, r = crook(l1, .030, .094, .017, 2, .34, 1.5, .85, .30); L1 = Br(q, r, 'limb', sides=13); B.append(L1)
    l2 = [(-3.28, 6.28, .66), (-3.46, 6.44, 1.02), (-3.86, 6.42, 1.16), (-4.02, 6.60, 1.60), (-4.42, 6.62, 1.66), (-4.66, 6.80, 2.06), (-5.12, 6.76, 2.10), (-5.34, 6.92, 2.44)]; q, r = crook(l2, .034, .078, .014, 3, .34, 1.5, .85, .30); L2 = Br(q, r, 'limb', sides=11); B.append(L2)
    l3 = [(-3.60, 6.45, 1.07), (-3.50, 6.72, 1.50), (-3.74, 6.78, 1.88), (-3.44, 6.90, 2.22), (-3.62, 7.02, 2.66), (-3.30, 7.04, 2.92), (-3.36, 7.10, 3.22)]; q, r = crook(l3, .034, .056, .012, 4, .34, 1.5, .85, .30); L3 = Br(q, r, 'limb', sides=10); B.append(L3)
    l4 = [(-3.50, 6.18, .12), (-3.86, 5.92, .30), (-4.20, 5.96, .22), (-4.52, 5.70, .46), (-4.92, 5.74, .38), (-5.18, 5.52, .62), (-5.50, 5.54, .60)]; q, r = crook(l4, .034, .054, .011, 5, .34, 1.5, .85, .30); L4 = Br(q, r, 'limb', sides=10); B.append(L4)   # 왼쪽으로 낮게 누운 가지
    B.append(Br(*crook([(-3.36, 6.22, .42), (-3.17, 6.06, .53), (-3.03, 5.99, .47)], .026, .058, .036, 6, .2, 1.2, 1, .2), 'stub', sides=10))       # 부러진 옛 가지
    # 틈 안의 곁가지(손으로 짠 구도)
    sec = [([A(-15.8, 1.35, 6.30), A(-13.9, .55, 6.12), A(-12.3, 1.55, 6.02), A(-10.4, .95, 5.96), A(-9.3, 1.95, 5.92), A(-7.9, 1.5, 5.88)], .020, .005, 11, .9), ([A(-12.8, 4.9, 6.38), A(-13.9, 6.3, 6.48), A(-13.5, 7.9, 6.54), A(-14.9, 9.6, 6.60)], .018, .005, 12, .8),
           ([A(-8.95, 7.0, 6.30), A(-7.5, 6.0, 6.20), A(-6.3, 6.6, 6.14), A(-5.0, 5.7, 6.10)], .014, .004, 13, .9), ([A(-14.4, 3.7, 6.46), A(-15.9, 4.6, 6.55), A(-16.4, 6.2, 6.60), A(-18.0, 7.3, 6.62)], .019, .005, 14, .8)]
    S = []
    for pts, r0, r1, sd, sn in sec: q, r = crook(pts, .030, r0, r1, sd, .34, 1.1, .9, .34); S.append(Br(q, r, 'sec', (0, .25), rg.random(), 7, sn, 1.)); S[-1].near = True
    def side(par, t, ln, seed, w1=.22, el=.14, near=False):   # 절차적 곁가지
        T_ = par.tan(t); v = unit(np.cross(T_, rg.normal(size=3))); v = v*np.sign(v[2]+.55*rg.normal()+.20); d = unit(v+.55*T_+np.array([0, 0, el])); r0 = min(.020, par.rat(t)*.55); q, r = grow(rg, par.at(t), d, ln, rg.integers(3, 6), .66, .07, r0, .0045, seed); S.append(Br(q, r, 'sec', (0, w1), rg.random(), 6 if r0 > .012 else 5, .85, .85)); S[-1].near = near
    for t, ln in [(.80, .38), (.90, .45), (.965, .30)]: side(L1, t, ln, 100+int(t*100), near=True)
    for t, ln in [(.28, .55), (.42, .66), (.56, .50), (.70, .62), (.83, .46), (.93, .36)]: side(L2, t, ln, 200+int(t*100))
    for t, ln in [(.26, .50), (.40, .62), (.55, .46), (.70, .58), (.84, .42), (.93, .30)]: side(L3, t, ln, 300+int(t*100))
    for t, ln in [(.34, .48), (.50, .58), (.66, .44), (.80, .50), (.92, .32)]: side(L4, t, ln, 400+int(t*100))
    # 곧은 햇가지: 한 옹이에서 두셋씩 부챗살로
    H = []
    def shoot(o, tip, r0=.0064, w1=1., fl=1., bow=.025, near=False):
        o, tip = np.asarray(o, float), np.asarray(tip, float); ln = np.linalg.norm(tip-o); n = max(4, int(ln/.095)); t = np.linspace(0, 1, n)[:, None]; e = unit(np.cross(tip-o, rg.normal(size=3))); p = o+(tip-o)*t+e*np.sin(np.pi*t)*ln*bow*rg.uniform(-1, 1)+e*np.sin(2*np.pi*t)*ln*bow*.4*rg.uniform(-1, 1); H.append(Br(p, np.linspace(r0, .0019, n), 'shoot', (.0, w1*min(1, ln/.7)), rg.random(), 5 if near else 4, .7, fl)); H[-1].near = near
    for a, b, f in [((-15.0, 2.6, 6.38), (-16.3, 9.6, 6.60), 1.05), ((-11.75, 6.2, 6.35), (-11.0, 12.6, 6.32), 1.1), ((-10.0, 6.88, 6.32), (-9.1, 13.2, 6.40), 1.1), ((-17.2, 1.05, 6.26), (-18.1, 5.6, 6.12), 1.05), ((-14.0, .62, 6.11), (-14.6, 4.3, 6.04), 1.1), ((-8.75, 1.72, 5.90), (-8.1, 4.5, 5.84), 1.0), ((-10.3, 1.0, 5.96), (-9.9, 3.5, 5.80), 1.),
                    ((-7.4, 8.5, 6.40), (-8.1, 13., 6.5), 1.), ((-6.2, 9.1, 6.36), (-5.2, 13.5, 6.45), 1.), ((-13.7, 7.2, 6.52), (-12.6, 11.2, 6.62), 1.), ((-6.3, 6.6, 6.14), (-5.7, 8.5, 6.08), 1.), ((-19.0, .2, 6.28), (-19.8, 3.4, 6.45), .9), ((-14.45, 3.6, 6.46), (-13.4, 1.9, 6.62), .9)]: shoot(A(*a), A(*b), fl=f, near=True)
    for par, n in [(L1, 1), (L2, 6), (L3, 6), (L4, 5)]:
        for _ in range(n):
            t = rg.uniform(.82 if par is L1 else .32, .98); o = par.at(t); base = np.array([rg.normal()*.34, rg.normal()*.34, 1.])+par.tan(t)*.30
            for j in range(rg.integers(1, 4)): shoot(o+rg.normal(size=3)*.012, o+unit(base+rg.normal(size=3)*np.array([.30, .30, .10]))*rg.uniform(.26, .86)*(1-.18*j), near=par is L1)
    for s in S:
        if s.p[:, 0].max() < -2.9 or s.p[:, 2].min() > 2.35:
            for _ in range(rg.integers(1, 4)): t = rg.uniform(.35, 1.); o = s.at(t); shoot(o, o+unit(np.array([rg.normal()*.6, rg.normal()*.6, .9])+s.tan(t)*.6)*rg.uniform(.14, .44), .0045, near=s.near); H[-1].w = (float(s.wat(t)), min(1, float(s.wat(t))+.6)); H[-1].ph = s.ph
    B += S+H
    # 늙은 가지의 짧은 꽃눈가지(단과지)
    P = []
    for par, n in [(L1, 40), (L2, 16), (L3, 16), (L4, 13)]+[(s, 9 if s.near else 3) for s in S]:
        for _ in range(n):
            t = rg.uniform(.16 if par.kind == 'limb' else .1, .99); T_ = par.tan(t); v = unit(np.cross(T_, rg.normal(size=3))); v[2] = abs(v[2])*rg.choice([1, 1, -.7]); o = par.at(t); ln = rg.uniform(.035, .10); p = np.stack([o+unit(v)*par.rat(t)*.6, o+unit(v)*(par.rat(t)+ln*.5)+rg.normal(size=3)*.006, o+unit(v+.4*T_)*(par.rat(t)+ln)]); w = float(par.wat(t)); P.append(Br(p, [.0042, .0034, .0024], 'spur', (w, w+.04), par.ph, 3, 0., 1.8)); P[-1].near = par is L1 or par.near
    return B+P

# ───────── 껍질 ─────────
def _wrap(a): return np.mod(a+np.pi, 2*np.pi)-np.pi
def _hole(s, th): return np.exp(-((s-HOLE[0])/HOLE[2])**2-(_wrap(th-HOLE[1])/HOLE[3])**2)
def _trunk_disp(P, s, th, r):
    tw = th+s*2.1+.9*gn3(P/.45, 7); fl = np.abs(np.sin(2.5*tw))**.7-.62; k = 1+.20*fl*smooth(2.3, .2, s)+.17*fb3(P/.24, 3, 5)+.11*fb3(P/np.array([.055, .055, .16]), 3, 8)     # 뒤틀린 근육 같은 골, 혹, 껍질 결
    for s0, t0, a, w in [(1.34, .55, .36, .095), (.62, 2.9, .30, .11)]: q = ((s-s0)/w)**2+(_wrap(th-t0)/(w*5.2))**2; k = k+a*np.exp(-q)-.55*a*np.exp(-q*5)                       # 옹이
    c = _hole(s, th); return k+.16*np.exp(-((c-.45)/.16)**2)-.62*smooth(.50, .92, c)                                                                                            # 구멍 둘레는 새살이 말려 도톰하다

def _limb_disp(P, s, th, r): return 1+.15*fb3(P/.13, 3, 15)+.11*fb3(P/np.array([.045, .045, .045]), 2, 18)

def skin(buf, b, seed):
    big = b.kind in ('trunk', 'limb', 'stub', 'root', 'sec'); disp = _trunk_disp if b.kind == 'trunk' else (_limb_disp if big else None); urep = {'trunk': 2, 'limb': 1, 'root': 1, 'stub': 1, 'sec': .5}.get(b.kind, .25); V, F, uv, I = tube(b.p, b.r, b.sides, urep, 2.0, seed*.37, disp, cap=b.kind != 'trunk', tip=b.kind != 'stub'); n, m = I['n'], I['m']
    P = V[:n*m].reshape(n, m, 3); z = np.clip(P[..., 2:3]-GZ, 0, None); nz = fb3(P/.18, 3, 25)[..., None]
    if big: t = np.ones((n, m, 3))*.94*(1+.22*nz)
    else: t = np.ones((n, m, 3))*np.array([.74, .54, .42])*(1+.15*gn3(P/.05, 3)[..., None])     # 햇가지는 자줏빛 도는 갈색
    if b.kind == 'trunk': c = _hole(I['s'][:, None], np.linspace(0, 2*np.pi, m)[None]); t = t*(1-.88*smooth(.48, .85, c))[..., None]*(1-.20*np.exp(-(z/.25)**2)); t = t*lerp(1., np.array([.84, 1., .74]), np.exp(-(z/.35)**2)*smooth(-.1, .5, nz))
    if b.kind in ('limb', 'sec'): t = t*(1-.10*smooth(.6, 1, I['s']/I['s'][-1])[:, None, None])
    ex = len(V)-n*m; col = np.vstack([t.reshape(-1, 3), np.repeat(t[-1].mean(0, keepdims=True), ex, 0)]) if ex else t.reshape(-1, 3); w = b.wat(np.repeat(I['s']/I['s'][-1], m)); w = np.r_[w, np.repeat(w[-1:], ex)]
    if b.kind == 'trunk':       # 꺾여 나간 꼭대기: 한쪽이 길게 찢긴 테두리 + 속이 팬 어두운 심
        e = (n-1)*m; T_ = I['T'][-1]; k = np.linspace(0, 2*np.pi, m)[:, None]; jag = .085*np.clip(np.cos(k-3.6), 0, 1)**2+.022*np.sin(3*k+.6)+.020*np.sin(8*k+2)+.012*np.sin(13*k)-.03*np.clip(np.cos(k-.6), 0, 1); V[e:e+m] += T_*jag; V[e-m:e] += T_*jag*.35; rim = V[e:e+m].copy(); c0 = rim.mean(0); V = np.vstack([V, c0+(rim-c0)*.66-T_*.045, c0+(rim-c0)*.32-T_*.085]); uv = np.vstack([uv, uv[e:e+m]+[0, .05], uv[e:e+m]+[0, .1]]); F = [F[0], quads(3, m, base=e)]; col = np.vstack([col, np.full((m, 3), .45), np.full((m, 3), .12)]); w = np.r_[w, np.zeros(2*m)]
    buf.add(V, F, uv, np.clip(col, 0, 1.0), np.c_[w, np.full(len(w), b.ph)])

# ───────── 가지 위의 눈 ─────────
def snow_strip(buf, b, seed, rg, st=None, k=None):
    """가지 윗면을 따라 얹힌 눈. 가파른 곳에는 없고, 두께가 울퉁불퉁하며 군데군데 끊긴다. st: 마디 간격, k: 둘레 점 수"""
    if b.snow <= 0: return
    big = b.kind in ('trunk', 'limb', 'stub', 'root'); st = st or (.030 if big else .032); Ln = b.s[-1]; n = max(4, int(Ln/st)+1); d = np.linspace(0, Ln, n); p = np.stack([np.interp(d, b.s, b.p[:, i]) for i in range(3)], -1); r = np.interp(d, b.s, b.r)*(1.04 if big else 1.0); T_ = unit(np.gradient(p, axis=0)); up = np.array([0, 0, 1.])-T_*T_[:, 2:3]; hz = np.linalg.norm(up, axis=1); up = unit(up); sd = np.cross(T_, up); c = np.full(n, seed*1.3)
    g = gn2(d/(.17 if big else .11)+seed*3.7, c, 41); gate = smooth(-.42 if big else -.24, .05, g+.35*(b.snow-.8)); amt = gate*(smooth(.60, .86, hz) if b.kind in ('trunk', 'stub') else smooth(.42, .74, hz)); amt[0] *= .3; amt[-1] = 0
    if b.kind == 'root': amt = amt*smooth(.0, .35, d/Ln)
    lum = .58+.50*(.5+.5*gn2(d/.085, c*2.1, 43))+.34*gn2(d/.038, c*3.3, 44); th = np.minimum((.011+.60*r**.86)*np.clip(hz, 0, 1)**.8*np.clip(lum, .25, 1.5)*amt, .056); k = k or (7 if b.r.max() > .03 else (5 if b.kind != 'shoot' else 3)); a = np.linspace(-1, 1, k); wd = (1.15 if big else 1.30)*(.35+.65*amt)*(1+.16*gn2(d/.06, c*1.9, 45)); sk = .16*gn2(d/.10, c*2.7, 46)
    run = []; i = 0
    while i < n:
        if th[i] > .0016:
            j = i
            while j+1 < n and th[j+1] > .0016: j += 1
            if j-i >= 2: run.append((max(0, i-1), min(n-1, j+1)))
            i = j+1
        else: i += 1
    for i0, i1 in run:
        q = slice(i0, i1+1); m = i1-i0+1; ph = a[None]*wd[q, None]+sk[q, None]; t = th[q].copy(); t[0] = t[-1] = 0; prof = np.sqrt(np.clip(1-np.abs(a)**2.3, 0, 1))[None]; R = r[q, None]*.93+t[:, None]*prof; ov = t[:, None]*.24*np.sin(np.pi*np.abs(a))[None]*np.sign(a)[None]     # 옆으로 살짝 불룩
        P = p[q, None]+up[q, None]*(np.cos(ph)*R)[..., None]+sd[q, None]*(np.sin(ph)*R+ov)[..., None]; s = d[q]; uv = np.stack(np.broadcast_arrays(a[None]*.06+seed*.13, s[:, None]*1.1), -1); w = b.wat(np.repeat(s/Ln, k)); buf.add(P.reshape(-1, 3), quads(m, k), uv, (1, 1, 1), np.c_[w, np.full(len(w), b.ph)])

# ───────── 꽃 ─────────
PINK = [to_lin(np.array(hexc(h))) for h in ('#93102f', '#dc2f58', '#f47390', '#b01c40')]     # 안쪽, 가운데, 가장자리, 뒷면
FAR = to_lin(np.array(hexc('#fd86a0')))     # 멀리서(타이틀) 보이는 쪽은 한 톤 밝게
YEL = to_lin(np.array(hexc('#f3cf7a')))     # 꽃술 끝
def flower(buf, o, n, R, op, rg, sway, drop=0, near=True):
    """꽃잎 다섯(각 3면, 오목한 잔 모양)의 매화. op: 0 봉긋 ~ 1 활짝. drop: 떨어져 나간 꽃잎 수. near: 본 화면에서 보이는 쪽 = 짙은 목과 노란 꽃술까지"""
    M_ = basis_from(n, spin=rg.uniform(0, 6.28)); V, F, Cc = [], [], []; hue = rg.uniform(.86, 1.12)*rg.uniform(.92, 1.06); lift = lerp(.95, .24, op); wid = lerp(.42, .62, op); reach = lerp(.62, 1., op); skip = set(rg.choice(5, drop, replace=False)) if drop else set(); P2, P3 = (PINK[2], PINK[2]*1.08) if near else (FAR*.94, FAR*1.05)
    for k in range(5):
        if k in skip: continue
        a = k*2*np.pi/5+rg.normal()*.07; c, s = math.cos(a), math.sin(a); z = lift*rg.uniform(.8, 1.2); tw = rg.normal()*.06; b = len(V)
        V += [(x*c-y*s, x*s+y*c, zz) for x, y, zz in [(.05, 0, .0), (.58*reach, wid*.98, z*.52+tw), (.97*reach, wid*.42, z*.88+tw*.4), (.97*reach, -wid*.42, z*.88-tw*.4), (.58*reach, -wid*.98, z*.52-tw)]]; F.append([(b, b+4, b+3), (b, b+3, b+2), (b, b+2, b+1)]); Cc += [PINK[0]*1.1 if near else PINK[1]*.85, P2, P3, P3, P2]
    if near and op > .4:          # 꽃술: 노란 끝의 작은 별
        b = len(V); V.append((0, 0, .10)); Cc.append(np.array([.22, .03, .04]))
        for k in range(5): a = k*2*np.pi/5+.6; V.append((.25*math.cos(a), .25*math.sin(a), .27+.04*rg.normal())); Cc.append(YEL)
        F.append([(b, b+1+k, b+1+(k+1) % 5) for k in range(5)])
    Q = np.array(V)*R@M_.T+o; buf.add(Q, np.vstack([toward(Q, f) for f in F]), None, np.clip(np.array(Cc)*hue, 0, 1), sway); return M_

def clump(fb, sb, c, u, k, rg, w, near):
    """늙은 옹이에 소복이 모여 핀 꽃송이. c: 가운데, u: 바깥쪽. 흐릿하게 번져도 분홍 점으로 남는다"""
    M_ = basis_from(u, spin=rg.uniform(0, 6.28)); g = 2.39996; rad = .017+.0052*k**.62*(1 if near else 1.25)
    for i in range(k):
        q = 1-(i+.4)/k*1.35; s = math.sqrt(max(0, 1-q*q)); d = unit(M_@np.array([s*math.cos(i*g), s*math.sin(i*g), q])+rg.normal(size=3)*.16); R = rg.uniform(.0205, .0265)*(1 if near else 1.30); o = c+d*rad*rg.uniform(.82, 1.12); flower(fb, o, d, R, np.clip(rg.normal(.86, .18), .35, 1), rg, w, 0, near)
        if d[2] > .45 and rg.random() < .45: petal_snow(sb, o, d, R, rg, w)
    for _ in range(max(1, k//3)): d = unit(M_@np.array([rg.normal(), rg.normal(), .35])); bud(fb, c+d*rad*1.55, d, rg.uniform(.0085, .0125)*(1 if near else 1.25), rg, w, near)
    return k, max(1, k//3)

def petal_snow(sb, q, nn, R, rg, w):
    """꽃 위에 얹힌 눈 한 줌"""
    M_ = basis_from(unit(nn+np.array([0, 0, 1.4])), spin=rg.uniform(0, 6)); a_ = np.arange(6)*np.pi/3; V = np.vstack([np.c_[np.cos(a_)*rg.uniform(.7, 1.05, 6), np.sin(a_)*rg.uniform(.7, 1.05, 6), np.zeros(6)], np.c_[np.cos(a_)*.62, np.sin(a_)*.62, np.full(6, .34)], [0, 0, .48]])*R*.78; i = np.arange(6); i1 = (i+1) % 6; sb.add(V@M_.T+q+nn*R*.22, [np.c_[i, i1, 6+i1, 6+i], np.c_[6+i, 6+i1, np.full(6, 12)]], V[:, :2]*3, (1, 1, 1), w)

def bud(buf, o, n, R, rg, sway, near=True):
    """동그란 봉오리: 아래는 짙은 꽃받침, 위는 새빨간 꽃잎"""
    M_ = basis_from(n, spin=rg.uniform(0, 6.28)); a = np.arange(4)*np.pi/2; k = np.arange(4); k1 = (k+1) % 4; V = np.vstack([[0, 0, -.35], np.c_[.68*np.cos(a), .68*np.sin(a), np.full(4, .42)], [0, 0, 1.25]])*R; q = PINK[1]*(.80 if near else .62)
    buf.add(V@M_.T+o, np.vstack([np.c_[np.zeros(4, int), 1+k1, 1+k], np.c_[1+k, 1+k1, np.full(4, 5)]]), None, np.vstack([[.08, .012, .016], np.tile(q, (4, 1)), PINK[2]*.9])*rg.uniform(.85, 1.15), sway)

def blooms(B, rg):
    """가지마다 마디를 따라 꽃과 봉오리를 단다. 끝으로 갈수록 봉오리가 많다."""
    fb, sb = Buf(), Buf(); n_f = n_b = 0
    for b in B:
        if b.fl <= 0: continue
        Ln = b.s[-1]; gap = {'shoot': .034, 'sec': .042, 'spur': .026}[b.kind]/max(.3, b.fl); d = (.18 if b.kind != 'spur' else .55)*Ln if b.kind != 'sec' else .12*Ln; k = rg.integers(0, 9); dens = gn2(np.array([b.ph*31.]), np.array([4.2]), 77)[0]
        while d < Ln*.995:
            t = d/Ln; o = b.at(t); T_ = b.tan(t); u = unit(np.cross(T_, (.3, .2, 1.) if abs(T_[2]) < .9 else (1, .2, 0))); v = np.cross(T_, u); a = k*2.4+rg.normal()*.35; n = unit(u*math.cos(a)+v*math.sin(a)+T_*.35+np.array([0, 0, .18])); k += 1; d += gap*rg.uniform(.6, 1.5); w = (float(b.wat(t)), b.ph)
            if rg.random() < .13+.10*(dens < -.2): continue
            r = b.rat(t); ptip = smooth(.55, 1., t) if b.kind == 'shoot' else .22; m = rg.choice([1, 2, 3], p=[.66, .26, .08])
            for j in range(m):
                nn = unit(n+rg.normal(size=3)*(.25+.5*j))
                if rg.random() < .30+.55*ptip: R = rg.uniform(.0084, .0128)*(1-.25*ptip)*(1 if b.near else 1.25); bud(fb, o+nn*(r+.002), nn, R, rg, w, b.near); n_b += 1
                else:
                    R = rg.uniform(.0200, .0262)*(1 if b.near else 1.32); op = np.clip(rg.normal(.80, .24), .1, 1); q = o+nn*(r+.006); flower(fb, q, nn, R, op, rg, w, int(rg.random() < .06), b.near); n_f += 1
                    if nn[2] > .25 and rg.random() < .30: petal_snow(sb, q, nn, R, rg, w)
    # 송이 뭉치: 달이 지나는 길(경마다 방위 -19 → -13 → -6.5)과 타이틀에서 보이는 가지 어깨에 손으로 자리를 잡는다
    main = [b for b in B if b.kind in ('limb', 'sec')]; pts = np.vstack([b.p for b in main]); own = np.concatenate([np.full(len(b.p), i) for i, b in enumerate(main)]); rel = pts-EYE; ae = np.stack([np.degrees(np.arctan2(rel[:, 0], rel[:, 1])), np.degrees(np.arctan2(rel[:, 2], np.hypot(rel[:, 0], rel[:, 1])))], -1)
    spots = [(-18.0, 7.3, 6), (-16.4, 6.1, 7), (-15.5, 4.4, 5), (-14.9, 9.5, 6), (-13.55, 7.7, 8), (-13.2, 5.6, 4), (-11.6, 6.6, 7), (-10.2, 6.85, 4), (-8.9, 7.0, 8), (-7.5, 8.5, 6), (-5.9, 9.2, 5), (-5.1, 9.6, 8), (-4.1, 11.4, 7), (-2.9, 12.2, 6), (-6.4, 6.55, 5), (-5.1, 5.75, 7), (-15.9, 1.6, 6), (-9.3, 1.95, 5), (-7.95, 1.5, 7), (-17.4, .9, 4)]
    def put(b, i, k, near):
        t = b.s[i]/b.s[-1]; T_ = b.tan(t); v = unit(np.cross(T_, rg.normal(size=3))); v = unit(v+np.array([0, -.15, .55]) if v[2] > -.6 else v); return clump(fb, sb, b.p[i]+v*(b.r[i]+.026), v, k, rg, (float(b.wat(t)), b.ph), near)
    for az, el, k in spots: j = np.argmin(((ae-[az, el])**2).sum(1)+100*(pts[:, 1] < 5)); b = main[own[j]]; i = j-np.flatnonzero(own == own[j])[0]; f, c = put(b, i, k, True); n_f += f; n_b += c
    far = [b for b in B if b.kind == 'limb'][1:]
    for b in far+[s for s in main if s.kind == 'sec' and not s.near]:
        for t in ((.34, .47, .58, .69, .79, .88, .97) if b.kind == 'limb' else (.55, .97)): f, c = put(b, int(np.argmin(np.abs(b.s-t*b.s[-1]))), int(rg.integers(4, 9) if b.kind == 'limb' else rg.integers(3, 6)), False); n_f += f; n_b += c
    print('꽃', n_f, '봉오리', n_b); return fb, sb

def fallen(rg):
    """눈 위에 떨어진 꽃잎: 나무 밑, 바람에 날려 발자국 길과 섬돌 둘레에도 몇 장"""
    P = [np.array(PLUM)+rg.normal(size=2)*np.array([1.1, .9])+np.array([.5, -.5]) for _ in range(95)]+[np.array([-.3, -5.6])+rg.normal(size=2)*np.array([1.2, 1.3]) for _ in range(42)]+[np.array([-3.6, -3.9])+rg.normal(size=2)*np.array([1.5, .5]) for _ in range(30)]+[np.array([-1.6, 10.8])+rg.normal(size=2)*np.array([1.2, .5]) for _ in range(22)]
    P = np.array(P); from garden_ground import shore_sd
    P = P[(np.maximum(np.abs(P[:, 0]), np.abs(P[:, 1])) > 3.25) & (shore_sd(P[:, 0], P[:, 1]) > .12) & ~((np.abs(P[:, 0]) < .95) & (P[:, 1] > -4.25) & (P[:, 1] < 0))]; z = ground_z(P[:, 0], P[:, 1]); e = .03; nx = -(ground_z(P[:, 0]+e, P[:, 1])-z)/e; ny = -(ground_z(P[:, 0], P[:, 1]+e)-z)/e; b = Buf()
    for i in range(len(P)):
        n = unit(np.array([nx[i], ny[i], 1.])+rg.normal(size=3)*.22); M_ = basis_from(n, spin=rg.uniform(0, 6.28)); R = rg.uniform(.013, .018); c = rg.uniform(.1, .35); V = np.array([(-.5, 0, .1), (.05, .52, c), (.5, .24, c*.8), (.5, -.24, c*.8), (.05, -.52, c), (.05, 0, .0)])*R*1.5; b.add(V@M_.T+np.array([P[i, 0], P[i, 1], z[i]+.003]), np.array([(0, 4, 5), (5, 4, 3), (5, 3, 2), (5, 2, 1), (0, 5, 1)]), None, np.clip(np.array([PINK[0], PINK[2], PINK[2], PINK[2], PINK[2], PINK[1]])*rg.uniform(.8, 1.15), 0, 1))
    return b

# ───────── 까치 ─────────
def magpie(o, yaw, sway, look=-.20):
    """달 아래 매화 가지에 앉아 정자 안의 놀이판(과 범 영감)을 기웃거리는 까치 — 민화 까치호랑이에서. 추워서 깃을 부풀리고 웅크려 배가 가지에 닿는다. 원점은 두 발 사이, +x 가 앞. look: 고개 돌림(라디안, 음수 = 오른쪽)"""
    b = Buf(); R = rotz(yaw); T3 = lambda q: np.asarray(q, float)@R.T+np.asarray(o, float); low = np.array([0, 0, .040]); Tb = lambda q: T3(np.asarray(q, float)-low); blk = np.array([.010, .011, .014]); blue = np.array([.012, .030, .070]); grn = np.array([.012, .042, .040]); wht = np.array([.74, .76, .78])
    # 몸통에서 부리까지 한 줄기로 잇는다: (x, z, 반너비, 반높이). 겨울 깃을 부풀려 통통하다
    S = np.array([(-.118, .070, .008, .007), (-.104, .076, .024, .021), (-.078, .087, .043, .040), (-.042, .101, .060, .058), (-.004, .118, .066, .065), (.030, .140, .059, .059), (.053, .165, .042, .042), (.066, .187, .0315, .0315), (.076, .206, .0305, .0300), (.091, .219, .0305, .0290), (.108, .220, .0230, .0225), (.119, .2175, .0125, .0125), (.129, .2150, .0092, .0098), (.150, .2090, .0060, .0068), (.170, .2010, .0012, .0014)])
    n, m = len(S), 13; c0 = np.array([.070, 0, 0]); T_ = unit(np.gradient(S[:, :2], axis=0)); th = np.linspace(0, 2*np.pi, m); P = np.zeros((n, m, 3)); C_ = np.zeros((n, m, 3))
    for i, (x, z, w, h) in enumerate(S):
        up = np.array([-T_[i, 1], 0, T_[i, 0]]); q = np.array([x, 0, z])+np.cos(th)[:, None]*np.array([0, w, 0])+np.sin(th)[:, None]*up*h; k = look*smooth(5., 9., i); q = (q-c0)@rotz(k).T+c0; P[i] = q; s = np.sin(th)            # s: +1 등, -1 배
        white = smooth(.10, -.35, s)*smooth(.8, 2.2, i)*smooth(5.6, 4.2, i); C_[i] = lerp(blk, wht, white[:, None]) if i < 11 else np.array([.020, .019, .018])
    P[:, -1] = P[:, 0]; C_[:, -1] = C_[:, 0]; b.add(Tb(P.reshape(-1, 3)), quads(n, m, flip=True), None, C_.reshape(-1, 3), sway)
    for sd in (-1, 1):                      # 접은 날개: 어깨의 흰 무늬, 푸른빛 도는 깃
        g = np.zeros((8, 4, 3)); gc = np.zeros((8, 4, 3))
        for i, t in enumerate(np.linspace(0, 1, 8)):
            x = lerp(.044, -.150, t); zc = lerp(.150, .075, t**.9); hh = .036*np.sin(np.pi*np.clip(t*.86+.10, 0, 1))**.7*(1-.55*t)+.002; bw = np.interp(x, S[:9, 0], S[:9, 2]); 
            for j, v in enumerate(np.linspace(-1, 1, 4)): y = max(bw*np.sqrt(max(.05, 1-(v*.62)**2)), .012*(1-t)+.006)+.0055*(1-v*v)+.002; g[i, j] = (x-.010*v*(1-t), sd*y, zc+v*hh); gc[i, j] = wht*.95 if (t < .42 and v > .2 and t > .05) else lerp(blue, blk, .5+.5*v)*(1+1.2*(j == 1))
        b.add(Tb(g.reshape(-1, 3)), quads(8, 4, flip=sd < 0), None, gc.reshape(-1, 3), sway)
    t = np.linspace(0, 1, 7); g = np.zeros((7, 3, 3)); gc = np.zeros((7, 3, 3))      # 몸길이만 한 긴 꽁지
    for i, q in enumerate(t):
        w = np.interp(q, [0, .25, .7, .92, 1], [.013, .021, .022, .015, .003])
        for j, v in enumerate((-1, 0, 1)): g[i, j] = (-.100-.225*q*.93, v*w, .080-.225*q*.40-.010*q*q+.006*(1-abs(v))); gc[i, j] = lerp(blue, grn, q)*(1.5 if v == 0 else 1.)
    b.add(Tb(g.reshape(-1, 3)), quads(7, 3), None, gc.reshape(-1, 3), sway)
    for sd in (-1, 1):                      # 다리와 발가락, 눈
        V, F, uv, _ = tube([(-.004, sd*.020, .040), (.0, sd*.020, .003)], [.0062, .0034], 5, 1, 1, 0, None); b.add(T3(V), F, None, blk*1.6, sway)
        for a in (-.45, 0, .45, np.pi): d = np.array([math.cos(a), math.sin(a), 0]); V, F, uv, _ = tube(np.array([(0, sd*.018, .003)])+np.array([d*0, d*.013+[0, 0, .002], d*.026-[0, 0, .006]]), [.0030, .0026, .0010], 3, 1, 1, 0, None); b.add(T3(V), F, None, blk*1.6, sway)
        e = (np.array([.0965, sd*.0270, .2255])-c0)@rotz(look).T+c0; a_ = np.arange(6)*np.pi/3; nn = unit(np.array([.25, sd*1., .15]))@rotz(look).T; M_ = basis_from(nn); b.add(Tb(np.vstack([[0, 0, .0030], np.c_[.0042*np.cos(a_), .0042*np.sin(a_), 0*a_]])@M_.T+e), np.array([[0, 1+k, 1+(k+1) % 6] for k in range(6)]), None, np.vstack([[.35, .33, .30], np.tile([.004, .003, .003], (6, 1))]), sway)
    return b

def build_plum():
    """홍매: 늙은 줄기, 곧은 햇가지, 꽃과 봉오리, 가지에 쌓인 눈, 떨어진 꽃잎, 가지에 앉은 까치"""
    B = skeleton(); rg = np.random.default_rng(33); wood, twig, snow, tsnow = Buf(), Buf(), Buf(), Buf()
    for k, b in enumerate(B): skin(wood if b.kind in ('trunk', 'limb', 'stub', 'root') else twig, b, k); snow_strip(snow if b.kind in ('trunk', 'limb', 'stub', 'root') else tsnow, b, k, rg)
    # 부러진 둥치 꼭대기의 눈
    tr = B[0]; c = tr.p[-1]; a = np.linspace(0, 2*np.pi, 15)[:-1]; puff(snow, np.c_[c[0]+.080*np.cos(a), c[1]+.080*np.sin(a)], lambda P: np.full(len(P), c[2]-.030), .085, .06, .03, 5, .012)
    for (x, y, zz, rr, tt) in [(-3.27, 6.36, .925, .105, .052), (-3.55, 6.52, 1.165, .080, .040), (-3.02, 6.30, 1.005, .068, .036)]: puff(snow, np.c_[x+rr*1.15*np.cos(a)*(1+.2*np.sin(3*a)), y+rr*.72*np.sin(a)], lambda P, x=x, y=y, zz=zz, rr=rr: zz-.35*((P[:, 0]-x)**2+(P[:, 1]-y)**2)/rr, tt, rr*.95, rr*.42, 6, .004)       # 가지 사이에 끼인 눈
    fb, sb = blooms(B, rg); tsnow.merge(sb); bark = M('gar_plumbark'); sn = M('gar_snowcap')
    br = next(b for b in B if b.kind == 'sec'); t_ = .50; perch = br.at(t_)+np.array([0, 0, br.rat(t_)+.004]); mg = magpie(perch, math.radians(-24), (float(br.wat(t_)), br.ph))
    o = [mg.build('gar_magpie', M('gar_feather'), 'none', sway=True), wood.build('gar_plum_wood', bark, 'yard'), twig.build('gar_plum_twigs', bark, 'none', sway=True), snow.build('gar_plum_snow', sn, 'yard'), tsnow.build('gar_plum_twigsnow', sn, 'none', sway=True), fb.build('gar_plum_blossom', M('gar_petal'), 'none', sway=True), fallen(rg).build('gar_petals_fallen', M('gar_petal'), 'none')]
    print('plum', {x.name: tris([x]) for x in o}, sum(tris([x]) for x in o)); return o

if __name__ == '__main__':
    reset(); save_part('plum', build_plum())
