"""원경 지형: 능선 설계도(극좌표) → 하천력 침식(32→16→8 m) → 화강암 봉우리·암벽 → 물방울/안식각 침식(4 m).
좌표는 m, 카메라(정자)는 원점. 방위 az 는 +Y(북) 기준 시계방향, r 은 수평 거리."""
from matte_core import *
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter, map_coordinates, zoom

X0, Y0, X1, Y1 = -10240., -3072., 10240., 10240.
CAMZ = 1.5


def grid(dx):
    nx, ny = round((X1-X0)/dx), round((Y1-Y0)/dx); x = X0+(np.arange(nx)+.5)*dx; y = Y0+(np.arange(ny)+.5)*dx
    return np.meshgrid(x.astype(np.float32), y.astype(np.float32))


def pol(az, r): a = np.radians(az); return np.stack([np.sin(a)*r, np.cos(a)*r], -1)


# ── 능선 설계도: (방위°, 거리 km, 마루선 고도각°) 꺾은선 + 반폭(m) ──
RIDGES = [
    # 먼 주능선(산괴): 달이 걸리는 -14..-6 은 낮은 안부, +14..+50 은 장중한 산괴
    (1500, [(-118, 5.6, 4.6), (-104, 5.8, 5.6), (-92, 5.4, 6.0), (-80, 6.0, 5.2), (-69, 5.5, 6.5), (-58, 6.1, 5.6), (-47, 5.6, 6.8), (-38, 6.0, 6.2), (-29, 5.7, 7.1), (-22.5, 6.0, 6.0), (-17.5, 6.4, 4.7), (-13, 6.8, 3.9), (-9, 7.0, 3.6), (-5, 6.7, 4.1), (0, 6.3, 5.0), (4.0, 6.0, 5.7), (7.6, 6.1, 5.2), (11.4, 5.7, 6.7), (15.5, 5.9, 5.7), (20.5, 5.5, 7.1), (25, 5.8, 6.3), (30, 5.5, 7.3), (34.2, 5.6, 7.2), (38.6, 5.9, 5.9), (43.4, 5.4, 8.5), (48, 5.7, 6.9), (53, 6.0, 5.9), (60, 5.8, 5.8), (69, 5.5, 6.6), (80, 5.9, 5.6), (91, 5.6, 6.1), (104, 5.9, 5.3), (118, 5.8, 4.6)]),
    # 달 아래 골짜기로 서로 맞물려 내려오는 지릉들
    (620, [(-34, 5.6, 6.2), (-28.5, 4.3, 5.3), (-22, 3.4, 4.1), (-16.5, 2.95, 2.5), (-13.5, 2.75, 1.2)]),
    (620, [(6.5, 5.8, 5.0), (3.2, 4.4, 4.5), (-1.5, 3.65, 3.7), (-6, 3.3, 2.3), (-8.5, 3.1, 1.2)]),
    (560, [(-22, 6.1, 5.8), (-17.5, 5.3, 4.1), (-13.5, 4.75, 2.9), (-10.5, 4.45, 1.7)]),
    (560, [(1, 6.4, 5.2), (-3.5, 5.7, 4.0), (-7, 5.4, 3.0), (-9.5, 5.2, 1.9)]),
    # 산괴에서 앞으로 뻗은 버팀 능선(암자가 앉을 자리 az 7)
    (640, [(20, 5.4, 7.2), (18.5, 4.4, 5.8), (14.5, 3.5, 4.9), (10, 2.85, 4.2), (6.8, 2.4, 3.5), (3.5, 2.05, 2.1)]),
    (660, [(35.5, 5.5, 6.9), (36.5, 4.4, 5.6), (35, 3.5, 4.9), (30.5, 2.8, 3.7), (27, 2.3, 2.3)]),
    (660, [(43.4, 5.4, 8.2), (45.5, 4.4, 6.1), (47, 3.6, 4.9), (44, 2.85, 4.0), (40.5, 2.3, 2.6)]),
    (640, [(60, 5.8, 5.8), (59.5, 4.4, 5.2), (58, 3.4, 4.8), (54, 2.6, 4.0), (51, 2.2, 2.4)]),
    (640, [(70, 5.5, 6.4), (71, 4.2, 5.4), (70, 3.2, 4.7), (67, 2.5, 3.4)]),
    (640, [(86, 5.7, 5.8), (84, 4.4, 5.0), (82, 3.3, 4.6), (79, 2.5, 3.2)]),
    (640, [(103, 5.9, 5.3), (99, 4.4, 4.7), (96, 3.3, 4.4), (92, 2.5, 3.0)]),
    (640, [(-47, 5.6, 6.6), (-44, 4.3, 5.3), (-39, 3.4, 4.7), (-34, 2.7, 3.6), (-31, 2.3, 2.2)]),
    (640, [(-58, 6.0, 5.4), (-57, 4.5, 4.8), (-52.5, 3.5, 4.5), (-48, 2.7, 3.7), (-44, 2.3, 2.2)]),
    (640, [(-69, 5.5, 6.2), (-70, 4.3, 5.3), (-67, 3.3, 4.7), (-62, 2.6, 3.6)]),
    (640, [(-84, 5.7, 5.4), (-83, 4.4, 4.9), (-80, 3.3, 4.5), (-76, 2.5, 3.3)]),
    (640, [(-103, 5.8, 5.4), (-99, 4.4, 4.8), (-95, 3.3, 4.5), (-91, 2.5, 3.0)]),
]
# 앞산(숲 언덕): 방위, 거리 km, 고도각, 반지름(가로 m, 세로 m)
HILLS = [(-108, 1.1, 2.6, 330, 250), (-94, 1.25, 3.1, 380, 260), (-80, 1.0, 2.5, 300, 220), (-67, 1.25, 3.2, 380, 260), (-54, 1.05, 2.7, 300, 230), (-43.5, 1.3, 3.2, 330, 250), (-34, 1.05, 2.5, 260, 210), (-26.5, 1.35, 2.7, 300, 230), (-20, 1.12, 1.6, 200, 190),
         (-9.5, 1.75, .85, 260, 150), (-1, 1.4, 1.75, 230, 210), (4.8, 1.15, 2.2, 210, 200), (12, 1.35, 2.75, 270, 230), (19.5, 1.05, 2.3, 230, 200), (27, 1.3, 2.75, 280, 230), (35.5, 1.05, 2.4, 240, 200), (43, 1.3, 3.15, 300, 240), (52, 1.08, 3.3, 290, 220), (63, 1.3, 3.2, 340, 250), (75, 1.05, 3.0, 300, 220), (88, 1.25, 3.0, 360, 250), (102, 1.1, 2.7, 340, 240)]
# 기준면(강·골짜기 바닥): (방위, km, 높이 m)
RIVERS = [
    (110, [(-160, 1.5, -4), (-150, .6, -2), (0, .01, 0), (-6, .8, 2), (-9, 1.5, 8), (-11.5, 2.4, 20), (-10.5, 3.4, 38), (-11.8, 4.3, 66), (-10.3, 5.2, 120), (-11, 6.0, 210)]),
    (100, [(-10, 1.95, 13), (-24, 1.9, 16), (-42, 1.95, 22), (-62, 2.0, 28), (-85, 2.0, 32), (-108, 1.9, 30)]),
    (100, [(-9, 1.95, 13), (3, 1.72, 14), (16, 1.85, 18), (30, 1.8, 22), (48, 1.75, 26), (70, 1.9, 30), (92, 1.9, 34), (110, 1.8, 32)]),
]
PLAIN_R = 560.


def polyline(X, Y, pts):
    """꺾은선까지의 거리와 선을 따라 보간한 값."""
    d = np.full(X.shape, 1e9, np.float32); v = np.zeros_like(d)
    for (a, va), (b, vb) in zip(pts[:-1], pts[1:]):
        ab = b-a; t = np.clip(((X-a[0])*ab[0]+(Y-a[1])*ab[1])/(ab@ab+1e-6), 0, 1); q = np.hypot(X-a[0]-ab[0]*t, Y-a[1]-ab[1]*t); m = q < d; d = np.where(m, q, d); v = np.where(m, va+(vb-va)*t, v)
    return d, v


def dense(nodes, n=14):
    """설계 마디를 극좌표에서 매끄럽게(캣멀롬) 촘촘히 잇는다."""
    p = np.array(nodes, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); o = []
    for i in range(1, len(p)-2):
        t = np.arange(n)[:, None]/n; a, b, c, d = p[i-1], p[i], p[i+1], p[i+2]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(o+[p[-2:-1]])


def design(dx):
    """목표 높이 덮개 E, 고정 기준면 fix/base."""
    X, Y = grid(dx); w1 = noise(X, Y, 0, 1/1500, 4, seed=5)*330; w2 = noise(X, Y, 3, 1/1500, 4, seed=6)*330; k = smooth(1300, 2600, np.hypot(X, Y))*.9+.1; Xw, Yw = X+w1*k, Y+w2*k
    E = np.zeros_like(X)
    for W, nodes in RIDGES:
        q = dense(nodes); xy = pol(q[:, 0], q[:, 1]*1000); hz = np.tan(np.radians(q[:, 2]))*q[:, 1]*1000; d, h = polyline(Xw, Yw, list(zip(xy, hz))); g = np.clip(1-d/(W*(1+.0009*h)), 0, 1); E = np.maximum(E, h*g**1.15)
    for az, km, el, rw, rd in HILLS:
        c = pol(az, km*1000); a = np.radians(az); u = (X-c[0])*np.cos(a)-(Y-c[1])*np.sin(a); v = (X-c[0])*np.sin(a)+(Y-c[1])*np.cos(a); q = np.sqrt((u/rw)**2+(v/rd)**2); E = np.maximum(E, np.tan(np.radians(el))*km*1000*np.clip(1-q, 0, 1)**.8*1.05)
    R = np.hypot(X, Y); fix = R < PLAIN_R; base = np.zeros_like(X)
    for W, nodes in RIVERS:
        q = dense(nodes); d, h = polyline(X+w1*.25, Y+w2*.25, list(zip(pol(q[:, 0], q[:, 1]*1000), q[:, 2]))); m = d < np.maximum(W*.5, dx*.8); base = np.where(m & ~fix, h, base); fix = fix | m
    edge = np.zeros_like(fix); edge[0] = edge[-1] = edge[:, 0] = edge[:, -1] = True; base = np.where(edge & ~fix, 60, base); fix |= edge
    return X, Y, E, fix, base


def envelope(h, dx, rad=420, sig=260): return gaussian_filter(maximum_filter(h, int(rad/dx)*2+1), sig/dx)


def up(a, k=2): return zoom(a, k, order=1, mode='nearest', grid_mode=True)


# 화강암 지대: (방위, km, 반지름 m, 세기) — 침식에 버티고 가파르다
GRANITE = [(43.2, 5.4, 900, 1.), (32, 5.5, 720, .85), (20.5, 5.45, 560, .9), (35.5, 3.5, 540, 1.), (11.4, 5.7, 420, .9), (48.5, 5.6, 420, .6), (-29, 5.7, 760, 1.), (-25, 5.0, 380, .7), (4.0, 6.0, 420, .75), (15.5, 3.7, 330, .7), (69, 5.5, 700, 1.), (59, 3.5, 420, .6), (91, 5.6, 600, .8), (-47, 5.6, 650, .8), (-69, 5.5, 700, 1.), (-92, 5.4, 650, .8), (-39, 3.4, 330, .5), (-67, 3.3, 380, .7)]


def granite(X, Y):
    w = noise(X, Y, 7, 1/900, 4, seed=71)*260; v = noise(X, Y, 9, 1/900, 4, seed=72)*260; g = np.zeros_like(X)
    for az, km, R, k in GRANITE: c = pol(az, km*1000); g = np.maximum(g, k*smooth(1.15, .45, np.hypot(X+w-c[0], Y+v-c[1])/R))
    return g.astype(np.float32)


def rock_fields(X, Y):
    """침식 계수 K 와 임계 사면 tc. 구조선(절리·단층)을 따라 K 가 커져 곧은 골짜기가 난다."""
    G = granite(X, Y); a = np.radians(33); u = X*np.cos(a)+Y*np.sin(a); v = -X*np.sin(a)+Y*np.cos(a); L1 = noise(u/3.2, v, 1, 1/420, 4, mode='ridged', seed=81); L2 = noise(u, v/2.8, 4, 1/520, 4, mode='ridged', seed=82)
    K = np.exp(.50*noise(X, Y, 1, 1/520, 6, gain=.62, seed=11)+.55*np.maximum(L1, L2)-.75*G); tc = .86+.20*noise(X, Y, 2, 1/500, 4, seed=12)+G*(.55+.5*noise(X, Y, 6, 1/260, 3, seed=13)); return K, np.clip(tc, .55, 2.4)


def base_terrain(levels=((16, 60, 2., .25), (8, 40, 1.0, .12))):
    """32 m 에서 융기를 목표 덮개에 맞춰 가며 정상 상태까지 → 16 m → 8 m."""
    t0 = time.time(); M = .24; X, Y, E, fix, base = design(32); un = lambda X, Y, k: 1+.55*noise(X, Y, k*.15, 1/600, 5, gain=.6, seed=20)
    K, tc = rock_fields(X, Y); h = np.where(fix, base, E*.3+noise(X, Y, 0, 1/260, 5, seed=2)*np.clip(E*.08, .5, 14)+2); U = .15+E*.0125; Et = envelope(E, 32)
    for k in range(11):
        h, A = spl(h, U*un(X, Y, 0), K, tc, fix, 32, m=M, dt=8., iters=14, D=.5, seed=k); h = np.where(fix, base, h)
        if k < 10: U = np.clip(U*np.clip((Et+4)/(envelope(h, 32)+4), .6, 1.7)**.8, .05, 60)
    print('  32m', round(time.time()-t0, 1), 's  h', h.max(), 'U', U.min(), U.max(), flush=True)
    for dx, its, dt, D in levels:
        X, Y, E, fix, base = design(dx); K, tc = rock_fields(X, Y); U = up(U); h = np.where(fix, base, up(h)+noise(X, Y, 5, 1/(dx*5), 3, seed=40)*dx*.10*np.clip(E/60, 0, 1))
        for k in range(2): h, A = spl(h, U*un(X, Y, 0), K, tc, fix, dx, m=M, dt=dt, iters=its//2, D=D, seed=50+k); h = np.where(fix, base, h)
        print(f'  {dx}m', round(time.time()-t0, 1), 's  h', h.max(), flush=True)
    return dict(h=F32(h), A=F32(A), U=F32(U))


def terrain8(): return cached('t8', src_hash(design, base_terrain, polyline, dense, envelope, rock_fields, granite, GRANITE, RIDGES, HILLS, RIVERS, PLAIN_R, C_SRC[C_SRC.index('하천력'):C_SRC.index('물방울 침식')]), base_terrain)


# ── 화강암 봉우리·암벽: (방위, km, 반지름 m, 솟음 m, 길쭉함, 회전°, 씨앗) ──
DOMES = [(43.3, 5.36, 150, 92, 1.12, 20, 1), (41.2, 5.46, 88, 78, 1.0, 0, 2), (45.6, 5.5, 105, 62, 1.25, 70, 3), (47.8, 5.6, 74, 58, 1.1, 10, 4), (31.2, 5.32, 160, 112, 1.06, 30, 5), (34.4, 5.5, 92, 64, 1.2, 0, 6), (28.6, 5.55, 70, 58, 1.15, 90, 7), (20.6, 5.36, 118, 88, 1.05, 40, 8), (18.2, 5.55, 70, 50, 1.2, 0, 27),
         (-28.4, 5.6, 165, 120, 1.08, 30, 9), (-25.6, 5.05, 95, 75, 1.1, 0, 10), (-31.2, 5.8, 110, 80, 1.0, 0, 11), (3.9, 5.95, 120, 74, 1.12, 60, 12), (11.3, 5.6, 112, 96, 1.05, 15, 13), (13.0, 5.75, 66, 58, 1.0, 0, 28), (15.4, 3.72, 85, 62, 1.1, 30, 14), (13.4, 3.45, 55, 40, 1.0, 0, 15),
         (68, 5.4, 170, 120, 1.05, 0, 16), (71.5, 5.5, 110, 80, 1.1, 50, 17), (91, 5.5, 150, 100, 1.1, 10, 18), (-69, 5.45, 170, 120, 1.05, 0, 19), (-66, 5.6, 105, 75, 1.0, 0, 20), (-92, 5.4, 150, 105, 1.1, 30, 21), (-47, 5.55, 140, 100, 1.05, 0, 22), (-50, 5.7, 95, 70, 1.0, 0, 23), (58.4, 3.4, 80, 55, 1.1, 0, 24), (-39.4, 3.4, 75, 50, 1.1, 0, 25), (-67.4, 3.3, 85, 60, 1.0, 0, 26)]
# 울산바위 같은 병풍 암벽: 봉우리들이 한 줄로 늘어선다 (시작/끝 방위·거리, 개수)
WALL = ((32.6, 3.42), (38.8, 3.66), 12)


def dome_list():
    r = np.random.default_rng(77); o = [(pol(a, k*1000), R, H, e, rot, sd) for a, k, R, H, e, rot, sd in DOMES]; (a0, k0), (a1, k1), n = WALL
    for i in range(n): t = (i+.5)/n; c = pol(a0+(a1-a0)*t, (k0+(k1-k0)*t)*1000)+r.normal(0, 14, 2); env = np.sin(np.pi*(t*.86+.07))**.6; o.append((c, r.uniform(30, 52), env*r.uniform(62, 112), r.uniform(1, 1.35), r.uniform(0, 180), 100+i))
    return o


def crown(p, a, b): return np.clip(1-np.clip(p, 0, 1)**a, 0, 1)**b


def add_domes(X, Y, h, dx):
    """암봉을 매끄러운 최댓값으로 지형 위에 세우고 바위 마스크를 돌려준다."""
    hs = gaussian_filter(h, 90/dx); rock = np.zeros_like(h); ny, nx = h.shape
    for c, R, H, e, rot, sd in dome_list():
        L = R*e*1.5; i0, i1 = int((c[0]-L-X0)/dx), int((c[0]+L-X0)/dx)+1; j0, j1 = int((c[1]-L-Y0)/dx), int((c[1]+L-Y0)/dx)+1; sl = (slice(max(j0, 0), min(j1, ny)), slice(max(i0, 0), min(i1, nx))); x, y = X[sl], Y[sl]; a = np.radians(rot); u = ((x-c[0])*np.cos(a)+(y-c[1])*np.sin(a))/(R*e); v = (-(x-c[0])*np.sin(a)+(y-c[1])*np.cos(a))/(R/e)
        q = np.hypot(u, v); an = np.arctan2(v, u); lob = noise(np.cos(an)*1.3, np.sin(an)*1.3, sd*3.7, 1, 4, seed=sd)*.30; q = q*(1+lob)+noise(x, y, sd, 1/(R*.55), 4, seed=sd+5)*.10
        z0 = sample(hs, [(c[0]-X0)/dx-.5], [(c[1]-Y0)/dx-.5])[0]; # 세로 절리로 갈라진 어깨
        f1, f2, idd = worley(u*2.1+sd, v*2.1, 0, seed=sd+9, jit=.9); cr = np.exp(-((f2-f1)/.10)**2)*.10+(idd-.5)*.16; D = z0-45+(H+45)*(crown(q, 2.5, .62)-cr*smooth(0, .5, q))
        k = 5.; m = .5*(h[sl]+D+np.sqrt((h[sl]-D)**2+k*k)); m = np.where(q < 1.02, m, h[sl]); rock[sl] = np.maximum(rock[sl], smooth(-1, 6, D-h[sl])*(q < 1.02)); h[sl] = m
    return h, rock


def add_towers(X, Y, h, dx):
    """화강암 지대 능선 마루에 돋는 이빨 같은 암탑(공룡능선)."""
    G = granite(X, Y); hs = gaussian_filter(h, 150/dx); rp = smooth(8, 62, h-hs)*G; m = rp > .01; x, y = X[m], Y[m]; rock = np.zeros_like(h); w = noise(x, y, 0, 1/120, 3, seed=91)*22; v = noise(x, y, 5, 1/120, 3, seed=92)*22; a = np.radians(28); u = ((x+w)*np.cos(a)+(y+v)*np.sin(a)); t = (-(x+w)*np.sin(a)+(y+v)*np.cos(a)); add = np.zeros(x.shape, np.float32)
    for cell, amp, sd in ((105, 52, 1), (46, 24, 2)):
        f1, f2, i = worley(u/cell*1.25, t/cell, 0, seed=930+sd, jit=.95); p = crown(f1/.74, 2.2, .7); add += p*amp*(.10+1.35*i**2.2)*(1 if sd == 1 else .6+.4*(add > 5))
    h = h.copy(); h[m] += add*rp[m]**.8; rock[m] = smooth(.25, .75, rp[m])*smooth(4, 16, add); return h, rock


# 먼 산괴의 높이 미세 조정: (방위, 배율). 하늘 여백과 봉우리 위계를 맞춘다
FAR_SCALE = [(-110, 1.), (-36, 1.), (-28, .97), (-20, 1.), (6, 1.), (11, .955), (20, .95), (27, .92), (31, .885), (36, .90), (42, .885), (47, .90), (55, .97), (62, 1.), (110, 1.)]
HERMIT = (6.9, 2538.)                       # 암자 자리(방위, 거리)
FALLS = [(9.7, 2790., 46., 58.), (45.3, 5420., 62., 60.)]  # 언 폭포(방위, 거리, 벼랑 높이, 반폭)


def scarp(X, Y, h, rock, az, r, H, W):
    """카메라를 향한 오목한 벼랑을 새겨 폭포 자리를 만든다."""
    c = pol(az, r); a = np.radians(az); u = (X-c[0])*np.cos(a)-(Y-c[1])*np.sin(a); v = (X-c[0])*np.sin(a)+(Y-c[1])*np.cos(a); m = (np.abs(u) < W*3) & (np.abs(v) < W*3.4); uu, vv = u[m], v[m]; n = noise(uu, vv, az, 1/34, 4, seed=77); vv = vv+n*9-(uu/W)**2*13; win = np.exp(-(uu/(W*1.05))**4)*np.exp(-(vv/(W*1.7))**2); st = np.tanh((vv+3)/7.5); notch = -5.5*np.exp(-(uu/5.5)**2)*smooth(-22, 4, vv)*smooth(80, 10, vv); h[m] += win*(H*.5*st)+notch*win; rock[m] = np.maximum(rock[m], win*np.exp(-(vv/16)**2)*1.25); return h, np.clip(rock, 0, 1)


def detail():
    """4 m 격자: 암탑·암봉 → 물방울 침식으로 잔골 → 안식각 → 폭포 벼랑·암자 터."""
    t0 = time.time(); T = terrain8(); X, Y = grid(4); h = sample(gaussian_filter(T['h'], .62), (X-X0)/8-.5, (Y-Y0)/8-.5); _, _, E, fix, base = design(32); E = sample(E, (X-X0)/32-.5, (Y-Y0)/32-.5, False); R = np.hypot(X, Y); az = np.degrees(np.arctan2(X, Y)); h *= lerp(1, np.interp(az, *np.array(FAR_SCALE).T), smooth(3500, 5000, R)).astype(np.float32)
    act = smooth(3, 30, E); h += noise(X, Y, 0, 1/70, 5, gain=.55, seed=61)*3.2*act; h, r1 = add_towers(X, Y, h, 4); h, r2 = add_domes(X, Y, h, 4); rock = np.maximum(r1, r2); print('  암봉', round(time.time()-t0, 1), flush=True)
    vis = (R < 8200) & (np.abs(az) < 106); mask = act*(1-.92*rock)*vis; h, fl = droplets(h, 4, 11e6, mask, seed=5, steps=46, cap=2.2, ero=.28, dep=.22, evap=.018, rad=2, maxd=.35); print('  물방울', round(time.time()-t0, 1), flush=True)
    tc = np.clip(.95+rock*2.6, .8, 3.5); h = thermal(h, 4, tc, 6, .25)
    for f in FALLS: h, rock = scarp(X, Y, h, rock, *f)
    c = pol(*HERMIT); d = np.hypot(X-c[0], Y-c[1]); m = d < 60; z0 = np.median(h[d < 14]); h[m] = lerp(h[m], z0, smooth(40, 19, d[m])); print('  4m', round(time.time()-t0, 1), 'h', h.max(), '암자', z0, flush=True); return dict(h=F32(h), rock=(np.clip(rock, 0, 1)*255).astype(np.uint8), flow=F32(np.log1p(fl)))


def terrain4(): return cached('t4', src_hash(detail, scarp, add_domes, add_towers, crown, dome_list, DOMES, WALL, FAR_SCALE, HERMIT, FALLS, C_SRC[C_SRC.index('물방울 침식'):C_SRC.index('높이장 파노라마')])+src_hash(design, base_terrain, rock_fields, granite, GRANITE, RIDGES, HILLS, RIVERS)[:6], detail)


# ── 빠른 확인용 파노라마(음영 + 대충 안개) ──
def quick(h, dx, path, az=(-100, 100), el=(-1, 10.5), w=2000, light=(-35, 33), fog=True):
    d = np.radians((az[1]-az[0])/w); nel = int(np.radians(el[1]-el[0])/d); D = hf_pano(h, dx, X0+dx/2, Y0+dx/2, CAMZ, np.radians(az[0]), d, w, np.radians(el[1]), d, nel, ks=5e-4)
    a = np.radians(az[0])+(np.arange(w)+.5)*d; x = np.sin(a)*D; y = np.cos(a)*D; gx = (x-X0)/dx-.5; gy = (y-Y0)/dx-.5; hy, hx = np.gradient(h, dx); nxx = -sample(hx, gx, gy, False); nyy = -sample(hy, gx, gy, False); nz = 1/np.sqrt(1+nxx**2+nyy**2); nxx *= nz; nyy *= nz
    la, le = np.radians(light[0]), np.radians(light[1]); L = (np.sin(la)*np.cos(le), np.cos(la)*np.cos(le), np.sin(le)); q = max(1, round(16/dx)); hd = h[::q, ::q]; S = shadow_h(hd, dx*q, *light); lit = smooth(-dx*q*.5, dx*q*.3, sample(h, gx, gy, False)-sample(S, gx/q, gy/q, False)); nl = np.clip(nxx*L[0]+nyy*L[1]+nz*L[2], 0, 1)*lit
    snow = smooth(.60, .80, nz); alb = lerp(.12, .75, snow); c = alb[..., None]*(nl[..., None]*np.array([.42, .60, .95])*.75+np.array([.05, .075, .16])*(.5+.5*nz[..., None]))
    if fog: f = 1-np.exp(-D/9000); z = sample(h, gx, gy, False); m = np.exp(-np.clip(z-20, 0, None)/70)*(1-np.exp(-D/2600)); c = c*(1-f[..., None])+f[..., None]*np.array([.05, .085, .18]); c = c*(1-m[..., None])+m[..., None]*np.array([.10, .16, .30])
    c = np.where(D[..., None] < 0, np.array([.012, .024, .06]), c); return save(path, to_srgb(c)), D


if __name__ == '__main__':
    if 'fast' in sys.argv: h = base_terrain(((16, 60, 2., .25),))['h']; dx = 16
    elif '8' in sys.argv: h = terrain8()['h']; dx = 8
    else: h = terrain4()['h']; dx = 4
    quick(h, dx, PREV+'/q_all.png'); quick(h, dx, PREV+'/q_title.png', (-10, 52), w=1900); quick(h, dx, PREV+'/q_main.png', (-38, 38), w=1900); quick(h, dx, PREV+'/q_z1.png', (28, 52), (1, 9.5), w=1900)
