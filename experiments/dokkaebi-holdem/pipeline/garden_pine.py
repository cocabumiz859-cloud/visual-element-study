"""늙은 소나무 셋, 솟대 셋, 담 밑의 눈 쌓인 조릿대."""
from garden_util import *
from garden_tex import M
from garden_ground import ground_z, _tint, UVS
from garden_plum import Br, crook, snow_strip
from garden_stone import boulder, uplift

def G(x, y): return float(ground_z(x, y, False)[0])

# ───────── 소나무 ─────────
def _bark_disp(P, s, th, r): return 1+.13*fb3(P/.40, 3, 115)+.055*fb3(P/np.array([.10, .10, .22]), 2, 118)
RED = np.array([1., .86, .78])
def limb_skin(buf, p, r, sides, seed, z0, H, sway=None):
    """소나무 줄기/가지: 아래는 회갈색 두꺼운 껍질, 위로 갈수록 붉다"""
    rm = r.max(); V, F, uv, I = tube(p, r, sides, max(1, round(2*np.pi*rm/.7)), 1/.9, seed*.41, _bark_disp if rm > .03 else None, True, 0., tip=True); h = np.clip((V[:, 2]-z0)/H, 0, 1)[:, None]; n = fb3(V/.5, 3, 119)[:, None]
    c = lerp(np.array([.60, .62, .64]), np.array([1.0, .84, .74]), smooth(.12, .55, h+.12*n))*(1+.16*n)*.96; c = c*(1-.25*np.exp(-((V[:, 2:3]-z0)/.25)**2)); buf.add(V, F, uv, np.clip(c, 0, 1), sway)

def tufts(nb, O, ax, rg, m, ln, w, lit, sway):
    """솔잎 다발들: 새순 끝(O)에서 축(ax) 둘레로 부챗살처럼 벌어지는 바늘잎 m 가닥씩. ln: 다발마다의 길이, lit: 서리 앉은 정도(0..1)"""
    N = len(O); nv = 3+m; up = np.array([0, 0, 1.]); V = np.zeros((N, nv, 3)); nr = np.zeros((N, nv, 3)); Cc = np.zeros((N, nv, 3)); F = np.zeros((N, m, 3), int); u = unit(np.cross(ax, rg.normal(size=(N, 3)))); v = np.cross(ax, u); base = np.array([.026, .052, .028]); tip = np.array([.100, .168, .072]); frost = np.array([.46, .55, .62]); hue = rg.uniform(.75, 1.25, N)[:, None]; r_ = np.arange(N)
    for j in range(3): V[:, j] = O-ax*.025+(u*math.cos(j*2.094)+v*math.sin(j*2.094))*w; nr[:, j] = unit(ax*.6+up*.55); Cc[:, j] = base*hue     # 다발 밑동의 세 점을 바늘잎들이 나눠 쓴다(정점 절약)
    f0 = rg.uniform(0, 6.28, N)
    for j in range(m):
        f = (f0+j*2.39996+rg.normal(size=N)*.25)[:, None]; sp = (.10+.86*math.sqrt(j/(m-1))+rg.normal(size=N)*.10)[:, None]; d = unit(ax*np.cos(sp)+(u*np.cos(f)+v*np.sin(f))*np.sin(sp)); l = (ln*rg.uniform(.82, 1.14, N))[:, None]*(1.04-.16*sp); T_ = O+d*l-up*(.30*l*l); V[:, 3+j] = T_; fr = (lit*rg.uniform(.35, 1.2, N))[:, None]; Cc[:, 3+j] = lerp(tip*hue*rg.uniform(.75, 1.3, N)[:, None], frost, np.clip(fr, 0, .85)); nr[:, 3+j] = unit(d*.35+ax*.5+up*.55)
        ar = np.stack([np.linalg.norm(np.cross(V[:, (k+1) % 3]-V[:, k], T_-V[:, k]), axis=1) for k in range(3)], 1); k = ar.argmax(1); F[:, j] = np.stack([k, (k+1) % 3, np.full(N, 3+j)], -1)+r_[:, None]*nv     # 가장 넓게 보이는 두 점을 고른다
    nb.add(V.reshape(-1, 3), F.reshape(-1, 3), None, Cc.reshape(-1, 3), sway, nr.reshape(-1, 3))

def pad(cb, nb, sb, c, R, th, rg, dens=1., lean=(0, 0), sway=(0, 0), big=True, m=10):
    """구름 같은 솔잎 덩이 하나: 작게 줄인 어두운 속(cb) + 윤곽을 이루는 솔잎 다발(nb) + 위에 따로따로 소복한 눈 뭉치(sb). R: (rx, ry), th: 두께"""
    c = np.asarray(c, float); k0 = rg.uniform(0, 99); lob = lambda a: 1+.15*np.sin(3*a+k0)+.10*np.sin(5*a+k0*2.1)+.07*np.sin(8*a+k0*1.3); Rz = rotz(rg.uniform(0, 6.28)); rm = (R[0]+R[1])/2; up = np.array([0, 0, 1.])
    def W_(x, y, z): q = np.stack([x*R[0], y*R[1], z*th], -1)@Rz.T; q[..., 2] += q[..., 0]*lean[0]+q[..., 1]*lean[1]-.20*(x**2+y**2)*th*1.5+.10*th*np.sin(2.2*x+k0)*np.cos(2.6*y+k0); return q+c     # 가장자리가 눈 무게로 처진다
    sg = 16 if big else 11; a = np.linspace(0, 2*np.pi, sg+1); cl = lambda r, s_: gn3(np.stack([r*np.cos(a)*rm/.30+k0, r*np.sin(a)*rm/.30, np.full_like(a, s_)], -1), 6); KC = .80
    rows = [(.03, -.32), (.50, -.42), (.84, -.24), (.97, .06), (.84, .34), (.46, .48), (.03, .52)] if big else [(.03, -.32), (.70, -.36), (.97, .04), (.66, .42), (.03, .52)]; P, uv, cc = [], [], []
    for i, (r, z) in enumerate(rows): n1 = cl(r, i*.9); e = KC*(1+.17*n1*(r > .3)); q = W_(r*e*lob(a)*np.cos(a), r*e*lob(a)*np.sin(a), .04+(z-.04)*KC*(.80 if z < 0 else 1)+.24*n1*(1 if z < .3 else .5)); q[-1] = q[0]; P.append(q); uv.append(np.stack([a/(2*np.pi)*max(2, round(2*np.pi*rm/.9)), np.full_like(a, (r if z < .1 else 2.1-r)*rm/.9)], -1)); cc.append(np.repeat((lerp(.42, .85, smooth(-.4, .3, z))*(1+.45*n1))[:, None], 3, 1))
    cb.add(np.array(P).reshape(-1, 3), quads(len(rows), sg+1), np.array(uv).reshape(-1, 2), np.clip(np.array(cc).reshape(-1, 3), 0, 1), sway)
    # 눈 뭉치 자리: 한가운데 큰 것 하나, 둘레에 대여섯. 사이사이로 솔잎이 드러난다
    nc = 4 if big else 1; ca = rg.uniform(0, 6.28)+np.arange(nc)*2*np.pi/nc+rg.normal(size=nc)*.30; cr = rg.uniform(.56, .80, nc); S = [(rg.normal()*.10, rg.normal()*.10, rg.uniform(.36, .46) if big else rg.uniform(.44, .60), 1.)]+[(math.cos(t)*r*lob(t), math.sin(t)*r*lob(t), rg.uniform(.17, .32), rg.uniform(.50, .90)) for t, r in zip(ca, cr)]
    # 솔잎 다발: 둘레(윤곽)에 셋 중 둘, 나머지는 윗면의 눈 틈과 밑면
    N = int(dens*(205*rm-10)); th_ = rg.uniform(0, 6.28)+np.arange(N)*2.39996+rg.normal(size=N)*.15; kd = (np.arange(N)*.61803+rg.random()) % 1; ph = np.where(kd < .62, rg.uniform(-.42, .62, N), np.where(kd < .81, rg.uniform(.62, 1.35, N), rg.uniform(-1.15, -.42, N))); rr = np.cos(ph)*rg.uniform(.86, 1.0, N); l = lob(th_); x, y = rr*l*np.cos(th_), rr*l*np.sin(th_); zz = .04+np.where(ph > 0, .46, .36)*np.sin(ph); O = W_(x, y, zz)
    cov = np.max([np.hypot(x-sx, y-sy) < sr*.80 for sx, sy, sr, _ in S], axis=0) & (ph > .55); keep = ~cov | (rg.random(N) < .34); od = np.stack([np.cos(ph)*np.cos(th_)/R[0], np.cos(ph)*np.sin(th_)/R[1], np.sin(ph)/(.62*th+.10)], -1); od = unit(unit(od)@Rz.T); ax = unit(od*np.where(ph < -.42, .8, .85)[:, None]+up*np.where(ph < -.42, -.05, .34)[:, None]+rg.normal(size=(N, 3))*.20); k = keep
    tufts(nb, O[k]-ax[k]*.05, ax[k], rg, m, rg.uniform(.16, .26, N)[k]*np.clip(.62+.50*rm, .74, 1.), .0100, (np.clip(smooth(-.1, .9, ph)*rg.uniform(-.25, .75, N), 0, 1))[k], sway)
    # 눈 뭉치: 어깨가 둥근 길쭉한 방석. 가장자리는 솔잎 속으로 잦아들고 크기·두께·윤곽이 제각각이다
    for j, (sx, sy, sr, sh) in enumerate(S):
        ns = 12 if j == 0 and big else 9; b = np.linspace(0, 2*np.pi, ns+1); n1 = gn3(np.stack([np.cos(b)*1.3+k0+j*3.1, np.sin(b)*1.3, 0*b], -1), 11); jt = rg.uniform(-.10, .10, ns+1); hs = (.055+.085*rm)*sh; an, asp = rg.uniform(0, 3.14), rg.uniform(.66, .95); P = []
        for f, h, z_ in ((1.0, -.50, .25), (.95, .40, .22), (.62, .92, .10)): e = sr*f*(1+.36*n1+jt); u_, v_ = e*np.cos(b)/asp**.5, e*np.sin(b)*asp**.5; X, Y = sx+u_*math.cos(an)-v_*math.sin(an), sy+u_*math.sin(an)+v_*math.cos(an); rho = (X**2+Y**2)/lob(np.arctan2(Y, X))**2; k_ = np.minimum(1, .90/np.sqrt(rho+1e-9)); X, Y, rho = X*k_, Y*k_, rho*k_**2; q = W_(X, Y, .02+.46*np.sqrt(1-rho)); q[:, 2] += hs*(h+z_*rg.uniform(-1, 1, ns+1))+.040; q[-1] = q[0]; P.append(q)
        P = np.array(P).reshape(-1, 3); top = P[-ns-1:-1].mean(0)+up*hs*.10; bot = P[:ns].mean(0)-up*.02; q0 = np.arange(ns); i_ = q0+2*(ns+1); V_ = np.vstack([P, top, bot]); sb.add(V_, [quads(3, ns+1), np.c_[i_, i_+1, np.full(ns, len(P))], np.c_[q0+1, q0, np.full(ns, len(P)+1)]], V_[:, :2]*.9, (1, 1, 1), sway)          # 밑면도 막아야 아래에서 올려다볼 때 속이 비쳐 보이지 않는다
    # 둘레의 다발 위에 얹힌 작은 눈송이 덩이
    q = np.flatnonzero(k & (ph > .0) & (ph < .75)); q = q[rg.permutation(len(q))[:int((6 if big else 2)*min(1, dens))]]
    for i in q: r = rg.uniform(.045, .085); clod(sb, O[i]+ax[i]*.07+up*r*.35, r, r*rg.uniform(.42, .62), rg, sway, 6, 3, rg.uniform(0, 6))

def cluster(cb, nb, sb, c, R, th, rg, dens, sway, m=10):
    """큰 덩이 하나에 작은 덩이 두셋을 겹쳐 뭉게구름 같은 윤곽을 만든다"""
    pad(cb, nb, sb, c, R, th, rg, dens, rg.normal(size=2)*.07, sway, True, m); a0 = rg.uniform(0, 6.28); n = rg.integers(2, 4)
    for i in range(n): a = a0+i*2*np.pi/n+rg.normal()*.4; f = rg.uniform(.62, .92); k = rg.uniform(.42, .60); pad(cb, nb, sb, np.asarray(c)+np.array([math.cos(a)*R[0]*f, math.sin(a)*R[1]*f, rg.uniform(-.30, .34)*th]), (R[0]*k, R[1]*k*rg.uniform(.85, 1.1)), th*rg.uniform(.62, .82), rg, dens, rg.normal(size=2)*.12, sway, False, m)

def pine(name, spec, seed):
    """spec: dict(trunk=[점], r=(r0,r1), limbs=[([점..], r0, [(pad 위치 t, (rx,ry), 두께)])], dens)"""
    rg = np.random.default_rng(seed); wood, ndl, snow, core = Buf(), Buf(), Buf(), Buf(); tp = np.array(spec['trunk'], float); q, r = crook(tp, .125, spec['r'][0], spec['r'][1], seed, .10, 3.2, .8, .10); z0 = G(tp[0, 0], tp[0, 1]); H = tp[-1, 2]-z0; h = q[:, 2]-z0; r = r*(1+.65*np.exp(-((h+.05)/.28)**2)); limb_skin(wood, q, r, spec.get('sides', 16), seed, z0, H); b0 = Br(q, r, 'trunk', sides=8, snow=1.); snow_strip(snow, b0, seed, rg, .070, 5)
    for i in range(5):                     # 뿌리 등
        a = i*2*np.pi/5+rg.uniform(-.4, .4); d = np.array([math.cos(a), math.sin(a)]); ln = rg.uniform(.7, 1.1); t = np.linspace(0, 1, 6); xy = q[2, :2]+d*(t*ln)[:, None]+np.array([-d[1], d[0]])*(np.sin(t*4+i)*.06)[:, None]; limb_skin(wood, np.c_[xy, z0+.22*(1-t)**2-.13*t], np.linspace(spec['r'][0]*.52, .03, 6), 6, seed+i, z0, H)
    for i, (pts, r0, pads) in enumerate(spec['limbs']):
        p, rr = crook(pts, .14, r0, max(.018, r0*.32), seed*3+i, .22, 1.8, .9, .18); limb_skin(wood, p, rr, 8 if r0 > .06 else 6, seed+20+i, z0, H); b = Br(p, rr, 'limb', sides=8, snow=.85); snow_strip(snow, b, seed+40+i, rg, .070, 5); ph = rg.random()
        for t, R, th in pads:
            o = b.at(t); top = o+np.array([0, 0, th*.42]); T_ = b.tan(t); cluster(core, ndl, snow, top, (R[0]*.86, R[1]*.86), th, rg, spec['dens'], (.25+.5*t, ph), spec.get('m', 10))
            for _ in range(3):             # 다발을 받치는 잔가지
                a = rg.uniform(0, 6.28); e = top+np.array([math.cos(a)*R[0]*.7, math.sin(a)*R[1]*.7, -.10]); m_ = (o+e)/2+np.array([0, 0, -.05])+rg.normal(size=3)*.05; limb_skin(wood, catmull([o, m_, e], 4), np.linspace(.020, .008, 4), 4, seed+60+i, z0, H)
    return wood, ndl, snow, core

def pine_specs():
    ax, ay = PINES['A']; bx, by = PINES['B']; cx, cy = PINES['C']; ga, gb, gc = G(ax, ay), G(bx, by), G(cx, cy)
    A = dict(trunk=[(ax, ay, ga-.35), (ax-.05, ay, ga+.7), (ax-.62, ay+.12, ga+2.0), (ax-.50, ay+.26, ga+3.5), (ax+.22, ay+.34, ga+4.9), (ax+.12, ay+.22, ga+6.1), (ax-.62, ay+.12, ga+7.0), (ax-.95, ay+.10, ga+7.9)], r=(.27, .075), dens=1.0, m=9, sides=17,
             limbs=[([(ax-.45, ay+.28, ga+3.9), (ax-1.25, ay-.05, ga+4.45), (ax-1.95, ay-.15, ga+4.35), (ax-2.65, ay-.30, ga+4.75)], .075, [(.62, (.95, .75), .40), (1., (1.05, .85), .42)]),
                    ([(ax-.10, ay+.32, ga+4.4), (ax+.75, ay+.45, ga+4.75), (ax+1.45, ay+.30, ga+4.6), (ax+2.2, ay+.35, ga+4.95)], .080, [(.55, (.95, .85), .40), (1., (1.15, .95), .44)]),
                    ([(ax+.18, ay+.30, ga+5.5), (ax+.55, ay-.50, ga+5.85), (ax+.45, ay-1.15, ga+5.75)], .055, [(.95, (1.05, .85), .40)]),
                    ([(ax+.10, ay+.22, ga+6.1), (ax+.85, ay+.10, ga+6.55), (ax+1.6, ay+.20, ga+6.45), (ax+2.15, ay+.10, ga+6.75)], .062, [(.50, (.80, .75), .36), (1., (1.05, .85), .42)]),
                    ([(ax-.50, ay+.12, ga+6.85), (ax-1.25, ay+.25, ga+6.95), (ax-1.95, ay+.10, ga+7.25)], .050, [(.95, (1.05, .85), .42)]),
                    ([(ax-.90, ay+.10, ga+7.8), (ax-.95, ay+.10, ga+8.05)], .050, [(1., (1.25, 1.05), .50)]), ([(ax-.80, ay+.10, ga+7.5), (ax-.10, ay+.30, ga+7.75), (ax+.35, ay+.30, ga+7.9)], .042, [(1., (.95, .80), .40)])])
    B = dict(trunk=[(bx, by, gb-.35), (bx+.10, by, gb+.7), (bx+.62, by-.10, gb+1.9), (bx+.45, by-.15, gb+3.1), (bx-.25, by-.05, gb+4.2), (bx-.20, by, gb+5.2), (bx+.25, by, gb+5.9)], r=(.21, .060), dens=.55, m=8, sides=10,
             limbs=[([(bx+.30, by-.12, gb+3.4), (bx-.65, by-.45, gb+3.75), (bx-1.45, by-.55, gb+3.6), (bx-2.20, by-.75, gb+3.85)], .062, [(.58, (.80, .70), .36), (1., (1.05, .85), .40)]), ([(bx+.40, by-.15, gb+3.0), (bx+1.2, by+.1, gb+3.5), (bx+1.9, by, gb+3.4)], .055, [(.95, (1.05, .85), .40)]),
                    ([(bx-.22, by, gb+4.8), (bx-1.0, by+.2, gb+5.15), (bx-1.5, by+.1, gb+5.1)], .045, [(.95, (.95, .80), .38)]), ([(bx-.10, by, gb+5.4), (bx+.75, by-.2, gb+5.65), (bx+1.2, by-.2, gb+5.6)], .042, [(.95, (.90, .75), .36)]), ([(bx+.20, by, gb+5.8), (bx+.25, by, gb+6.1)], .042, [(1., (1.15, .95), .46)])])
    Cc = dict(trunk=[(cx, cy, gc-.35), (cx+.05, cy, gc+.8), (cx+.70, cy-.05, gc+2.0), (cx+1.35, cy-.10, gc+3.0), (cx+1.30, cy-.10, gc+4.1), (cx+.75, cy, gc+5.0), (cx+.85, cy, gc+5.8)], r=(.23, .060), dens=1.0, sides=11,
              limbs=[([(cx+1.30, cy-.10, gc+3.2), (cx+2.2, cy-.35, gc+3.45), (cx+3.0, cy-.45, gc+3.25), (cx+3.8, cy-.60, gc+3.45)], .068, [(.52, (.80, .70), .36), (1., (1.15, .90), .42)]), ([(cx+.95, cy-.08, gc+2.5), (cx+.10, cy-.4, gc+3.0), (cx-.6, cy-.5, gc+2.95)], .050, [(.95, (.95, .8), .38)]),
                     ([(cx+1.28, cy-.10, gc+4.0), (cx+2.0, cy+.2, gc+4.4), (cx+2.6, cy+.1, gc+4.35)], .050, [(.95, (1.0, .85), .40)]), ([(cx+.80, cy, gc+4.9), (cx, cy+.1, gc+5.2), (cx-.6, cy, gc+5.1)], .045, [(.95, (.95, .80), .38)]), ([(cx+.84, cy, gc+5.7), (cx+.86, cy, gc+6.0)], .042, [(1., (1.2, 1.0), .46)])])
    return [('A', A, 202), ('B', B, 212), ('C', Cc, 226)]

def build_pine():
    """늙은 소나무 셋: 거북등 껍질의 굽은 줄기, 구름 같은 솔잎 덩이, 그 위의 눈"""
    w, n, s, k = Buf(), Buf(), Buf(), Buf()
    for nm, sp, sd in pine_specs(): a, b, c, d = pine(nm, sp, sd); print('소나무', nm, a.tris(), b.tris(), c.tris(), d.tris()); w.merge(a); n.merge(b); s.merge(c); k.merge(d)
    o = [w.build('gar_pine_wood', M('gar_pinebark'), 'yard'), n.build('gar_pine_needles', M('gar_needle'), 'none', sway=True, split_nrm=True), s.build('gar_pine_snow', M('gar_snowcap'), 'none', sway=True), k.build('gar_pine_mass', M('gar_needlemass'), 'none', sway=True)]; uplift(o[2], .6); print('pine', {x.name: tris([x]) for x in o}); return o

# ───────── 솟대 ─────────
def build_sotdae():
    """솟대 셋: 긴 장대 끝에 앉은 나무오리, 새끼줄 금줄과 흰 종이 술"""
    rg = np.random.default_rng(77); wd, sn, cl = Buf(), Buf(), Buf()
    for k, (x, y, H) in enumerate(SOTDAE):
        g = G(x, y); le = rg.normal(size=2)*.018; pts = [(x+le[0]*z*H+.035*math.sin(z*6+k*2), y+le[1]*z*H+.03*math.sin(z*5+k), g-.3+(H+.3)*z) for z in (0, .2, .42, .63, .82, 1.)]; p = catmull(pts, 16); r = np.linspace(.050, .026, 16)*(1+.05*gn2(np.arange(16)*.9, np.full(16, k*3.), 5)); V, F, uv, I = tube(p, r, 8, 1, 1., k*.3, lambda P, s, t, r_: 1+.10*fb3(P/.09, 2, 130+k), True, tip=False); wd.add(V, F, uv, np.array([1, 1, 1])*rg.uniform(.80, .98)*(1+.15*fb3(V/.4, 2, 9)[:, None])); top = p[-1]
        # 나무오리: 통나무를 깎은 몸통, 가지로 꽂은 목, 납작한 부리
        yaw = [math.radians(-28), math.radians(158), math.radians(-52)][k]; Rz = rotz(yaw); S = [1.12, 1., .95][k]; T3 = lambda q: (np.asarray(q)*S)@Rz.T+top+np.array([0, 0, .055*S])
        xs = np.array([-.272, -.27, -.245, -.19, -.11, -.02, .07, .14, .185, .205]); hw = np.array([.001, .012, .030, .046, .066, .078, .074, .056, .032, .008]); hh = np.array([.001, .008, .018, .034, .054, .066, .064, .050, .030, .008]); zc = np.array([.062, .062, .056, .040, .018, .006, .006, .016, .028, .034]); a = np.linspace(0, 2*np.pi, 11); B = np.array([np.stack([np.full_like(a, X), w*np.cos(a), z+h*np.sin(a)*np.where(np.sin(a) < 0, .85, 1.)], -1) for X, w, h, z in zip(xs, hw, hh, zc)]); B = B+(.006*np.floor(2.5*gn3(B/.05+k, 6))/2.5)[..., None]*np.array([0, 1, 1]); B[:, -1] = B[:, 0]; wd.add(T3(B.reshape(-1, 3)), quads(len(xs), 11), np.stack([a[None]*.08+0*xs[:, None], np.repeat(xs[:, None], 11, 1)], -1).reshape(-1, 2)+k*.2, np.array([1.0, .95, .88])*.95)
        nk = catmull([(.145, 0, .030), (.200, 0, .075), (.205, 0, .135), (.180, 0, .185), (.198, 0, .222)], 10); V, F, uv, _ = tube(nk, np.array([.024, .021, .018, .016, .0155, .016, .017, .019, .022, .022]), 7, .5, 1., k*.7, None, True); wd.add(T3(V), F, uv, np.array([.92, .86, .78])*.9)
        hd = np.array([(-.036, .001, .001, 0), (-.030, .010, .010, 0), (-.018, .023, .023, .002), (.006, .028, .027, .004), (.030, .021, .020, 0), (.048, .016, .010, -.004), (.085, .017, .006, -.008), (.106, .011, .004, -.010), (.112, .002, .001, -.010)]); a = np.linspace(0, 2*np.pi, 9); B = np.array([np.stack([np.full_like(a, .198+X), w*np.cos(a), .228+z+h*np.sin(a)], -1) for X, w, h, z in hd]); wd.add(T3(B.reshape(-1, 3)), quads(len(hd), 9), np.stack([a[None]*.05+0*hd[:, :1], np.repeat(hd[:, :1], 9, 1)], -1).reshape(-1, 2), np.array([.9, .84, .76])*.9)
        # 등과 머리의 눈
        t = np.linspace(0, 1, 13); a = np.linspace(-1, 1, 7); X = -.215+.350*t; w = np.interp(X, xs, hw); h = np.interp(X, xs, hh); z = np.interp(X, xs, zc); e = np.sin(np.pi*np.clip(t, 0, 1))**.5; sp = .78*(1+.14*gn2(t*6+k, t*0+2, 4)); hgt = .044*e*(1+.35*gn2(t*4+k*3, t*0, 8)); Q = np.stack([np.stack([X*1., a_*w*sp*e, z+h*np.sqrt(np.clip(1-(a_*sp*e)**2, 0, 1))-.007+(hgt+.007)*np.sqrt(max(0, 1-abs(a_)**2.6))], -1) for a_ in a], 1); sn.add(T3(Q.reshape(-1, 3)), quads(13, 7, flip=True), (Q[..., :2]*1.1).reshape(-1, 2)); a = np.linspace(0, 2*np.pi, 9); Q = np.array([np.stack([.200+r_*1.15*np.cos(a), r_*np.sin(a), np.full_like(a, .243+z_)], -1) for r_, z_ in ((.021, 0.), (.024, .008), (.017, .020), (.001, .025))]); sn.add(T3(Q.reshape(-1, 3)), quads(4, 9), (Q[..., :2]*1.1).reshape(-1, 2))
        # 새끼줄 금줄과 흰 종이 술
        z1 = g+1.35+.12*k; i = np.argmin(np.abs(p[:, 2]-z1)); c0 = p[i]; tt = np.linspace(0, 1, 22); R0 = r[i]+.012; hel = np.stack([c0[0]+R0*np.cos(tt*2*np.pi*2.2), c0[1]+R0*np.sin(tt*2*np.pi*2.2), z1+.05*tt], -1); V, F, uv, _ = tube(hel, .010, 5, .3, 1., 0, None, True); cl.add(V, F, uv, np.array([.42, .32, .17]))
        for j in range(4):
            a_ = j*1.7+k; o = np.array([c0[0]+R0*1.25*math.cos(a_), c0[1]+R0*1.25*math.sin(a_), z1]); L_ = rg.uniform(.16, .28); q = [];
            for m in range(5): t = m/4; dx = .012*(-1)**m; s_ = np.array([-math.sin(a_), math.cos(a_), 0]); q += [o+s_*(-.013+dx)+np.array([math.cos(a_), math.sin(a_), 0])*.035*t-np.array([0, 0, L_*t]), o+s_*(.013+dx)+np.array([math.cos(a_), math.sin(a_), 0])*.035*t-np.array([0, 0, L_*t])]
            cl.add(q, quads(5, 2), None, np.array([.74, .72, .66]), np.c_[np.repeat(np.linspace(0, 1, 5)**1.5, 2), np.full(10, rg.random())])
    o = [wd.build('gar_sotdae', M('gar_oldwood'), 'yard'), sn.build('gar_sotdae_snow', M('gar_snowcap'), 'yard'), cl.build('gar_sotdae_cloth', M('gar_reed'), 'none', sway=True)]; shade(o[0], 40); print('sotdae', {x.name: tris([x]) for x in o}); return o

# ───────── 담 앞 조릿대 ─────────
def clod(buf, c, r, th, rg, sway, seg=7, lobes=0, ph=0., tilt=.18):
    """잎이 모인 자리에 내려앉은 눈 한 줌: 잎을 따라 갈래가 지고(lobes) 비스듬하며 밑도 막혀 있다. r: 반지름"""
    a = np.arange(seg)*2*np.pi/seg; k = rg.uniform(0, 99); lob = 1+(.26*np.cos(lobes*(a-ph)) if lobes else .20*np.sin(2*a+k))+rg.uniform(-.17, .17, seg); up = unit(np.array([*rg.normal(size=2)*tilt, 1.])); M_ = basis_from(up); P = [np.stack([r*f*lob*np.cos(a), r*f*lob*np.sin(a), th*(z+rg.uniform(-.16, .16, seg))-e*r*(lob-.9)*.35], -1) for f, z, e in ((1., -.10, 1.), (.72, .72, .3))]
    V = np.vstack(P+[[[r*rg.normal()*.10, r*rg.normal()*.10, th*1.05]], [[0, 0, -th*.55]]]); i = np.arange(seg); i1 = (i+1) % seg; F = [np.stack([i, i1, seg+i1, seg+i], -1), np.c_[seg+i, seg+i1, np.full(seg, 2*seg)], np.c_[i1, i, np.full(seg, 2*seg+1)]]; Q = V+np.asarray(c, float) if tilt == 0 else V@M_.T+np.asarray(c, float); buf.add(Q, F, Q[:, :2]*1.1, (1, 1, 1), sway)

def build_shrub():
    """담 밑 조릿대: 겨울이면 잎 가장자리가 하얗게 바래는 키 낮은 대. 눈에 눌려 휘고, 잎 위에 눈이 얹히고 뭉쳐 있다"""
    rg = np.random.default_rng(93); lf, sn = Buf(), Buf(); x0, y0 = SHRUB[0]-.12, SHRUB[1]-.24; up = np.array([0, 0, 1.]); sky = unit([.0, -.45, 1.]); rib, mid, edge, dry, ice = [to_lin(np.array(hexc(h))) for h in ('#456845', '#638a56', '#d6d0ab', '#b39d68', '#cdd6de')]; r2 = np.random.default_rng(94)
    C_ = [(-.62, .16, .62, .40, .74), (.08, .18, .70, .42, .92), (.70, .06, .46, .36, .62), (-1.28, .20, .38, .32, .48), (-.20, -.30, .55, .30, .46)]      # 포기: 가운데 dx, dy, 반지름 rx, ry, 키
    LB = C_+[(-1.62, -.06, .34, .30, .3), (1.16, .14, .34, .30, .3), (-.80, -.44, .40, .26, .4), (.46, -.42, .44, .26, .5)]
    def mound(X, Y):
        """포기 밑동을 파묻은 눈 무더기의 높이(땅에서부터): 여러 봉우리가 부드럽게 이어진다"""
        q = sum((.075+.13*H)**2*np.exp(-2*(((X-x0-dx)/(rx*.92))**2+((Y-y0-dy)/(ry*1.05))**2)) for dx, dy, rx, ry, H in LB); return np.sqrt(q)*(1+.16*gn2(X/.23, Y/.23, 77))+.010*gn2(X/.09, Y/.09, 78)-.022
    gx, gy = np.linspace(x0-2.15, x0+1.65, 30), np.linspace(y0-.86, y0+.66, 12); X, Y = np.meshgrid(gx, gy); X = X+rg.uniform(-.025, .025, X.shape); Y = Y+rg.uniform(-.025, .025, Y.shape); Z = mound(X, Y); q = np.c_[X.ravel(), Y.ravel()]; hz = lambda x, y: ground_z(x, y, False)+mound(x, y); P = np.c_[q, hz(*q.T)]; F = quads(12, 30); F = F[Z.ravel()[F].max(1) > -.004]; u_ = np.unique(F); r_ = np.zeros(X.size, int); r_[u_] = np.arange(len(u_)); q, P = q[u_], P[u_]
    e = .02; gn = lambda f: unit(np.c_[-(f(q[:, 0]+e, q[:, 1])-f(q[:, 0]-e, q[:, 1]))/(2*e), -(f(q[:, 0], q[:, 1]+e)-f(q[:, 0], q[:, 1]-e))/(2*e), np.ones(len(q))]); k = smooth(-.004, .055, Z.ravel()[u_])[:, None]; mb = Buf(); mb.add(P, r_[F], q*UVS, _tint(q, P[:, 2], np.zeros(len(q))), nrm=unit(gn(lambda x, y: ground_z(x, y, False))*(1-k)+gn(hz)*k))      # 가장자리는 눈밭의 법선·색·결로 스며든다
    def leaf(o, d, ln, w, dr, sw, snow, tint):
        """잎 하나: 가운데 골이 접힌 길쭉한 마름모 두 마디. 끝은 눈 무게로 처지고 서리(g)가 앉았다"""
        s = unit(np.cross(d, up)); n = np.cross(s, d); m = o+d*ln*.42-up*dr*ln*.10; e = o+d*ln*.93-up*dr*ln*.62; V = np.array([o, m+s*w*.5+n*w*.13, m-n*w*.10, m-s*w*.5+n*w*.13, e]); F = np.array([[0, 2, 1], [0, 3, 2], [1, 2, 4], [2, 3, 4]]); g = r2.uniform(.12, .62)*np.array([.5, 1., .7, 1., 1.2])[:, None]; lf.add(V, toward(V, F, sky), None, np.clip(np.array([rib*.8, edge*.85, lerp(rib, mid, rg.random()), edge*.85, lerp(edge, dry, .5)])*tint*(1-g)+ice*g, 0, 1), sw)
        if snow: h = rg.uniform(.010, .020); k = rg.uniform(.62, .92); q = np.array([o+d*ln*.10, m+s*w*.5*k, m+n*h*1.5, m-s*w*.5*k, o+(e-o)*rg.uniform(.72, .90)]); q = q+up*.007; sn.add(q, toward(q, F, up), q[:, :2]*1.1, (1, 1, 1), sw)
    for ci, (dx, dy, rx, ry, H) in enumerate(C_):
        for i in range(int(17*rx*ry/.25+4)):
            a = rg.uniform(0, 6.28); f = math.sqrt(rg.random()); o = np.array([x0+dx+rx*f*math.cos(a), y0+dy+ry*f*math.sin(a), 0]); o[2] = G(o[0], o[1])+float(mound(o[0], o[1]))-.03; h = H*(1-.42*f*f)*rg.uniform(.72, 1.10)*.92; out = np.array([math.cos(a)*f, math.sin(a)*f, 0]); tip = o+up*h+out*h*.55+rg.normal(size=3)*np.array([.05, .05, 0]); ph = rg.random(); w1 = .30+.45*h
            s = unit(np.cross(tip-o, rg.normal(size=3)))*.0045; m = (o+tip)/2+out*h*-.05+up*h*.06; V = np.array([o-s, o+s, m+s*.8, m-s*.8, tip+s*.5, tip-s*.5]); lf.add(V, np.array([[0, 1, 2], [0, 2, 3], [3, 2, 4], [3, 4, 5]]), None, np.array([dry*.6]*2+[dry*.85]*2+[mid]*2), np.c_[[0, 0, w1*.4, w1*.4, w1, w1], np.full(6, ph)])
            n = int(rg.integers(5, 8)); a0 = rg.uniform(0, 6.28); tint = rg.uniform(.80, 1.20)
            for j in range(n+2):
                b = a0+j*2.39996; low = j >= n; c = tip if not low else lerp(o, tip, rg.uniform(.45, .75)); d = unit(np.array([math.cos(b), math.sin(b), rg.uniform(-.10, .62)])+out*.35); leaf(c, d, rg.uniform(.16, .27)*(.85 if low else 1), rg.uniform(.030, .043), rg.uniform(.35, 1.0), (w1*(.6 if low else 1), ph), not low and rg.random() < .52, tint*rg.uniform(.85, 1.15)*(.7 if low else 1))
            if rg.random() < .78-.20*f: r = rg.uniform(.065, .115); clod(sn, tip+up*r*.10, r, r*rg.uniform(.50, .72), rg, (w1, ph), 8, int(rg.integers(3, 6)), a0)       # 잎이 돌려난 자리에 소복이
    o = [mb.build('gar_shrub_mound', M('gar_snow'), split_nrm=True), lf.build('gar_shrub_leaves', M('gar_needle'), 'none', sway=True), sn.build('gar_shrub_snow', M('gar_snowcap'), 'none', sway=True)]; print('shrub', {q.name: tris([q]) for q in o}); return o

if __name__ == '__main__':
    for w in sys.argv[1:] or ['pine', 'sotdae', 'shrub']: fresh(); save_part(w, globals()['build_'+w]())
