"""눈밭 지형: 바람이 만든 둔덕, 기단에 쌓인 눈, 연못 둑, 발자국, 반쯤 묻힌 징검돌 자리."""
from garden_util import *
from garden_tex import M, T, mix, C
from scipy.ndimage import distance_transform_edt, map_coordinates, gaussian_filter
from skimage.draw import polygon2mask

RES = .02; DX0, DY0, DW, DH = -14., -17., 27., 34.      # 국소 지형 격자
WIND = unit(np.array([.78, -.62]))                       # 바람이 불어 가는 쪽(북서→남동)

# ───────── 넓은 지형(해석식) ─────────
def base_h(x, y):
    """느린 굽이 + 바람이 만든 비대칭 눈둔덕 + 멀리 낮은 언덕"""
    x = np.asarray(x, float); y = np.asarray(y, float); r = np.hypot(x, y); a = x*WIND[0]+y*WIND[1]; c = -x*WIND[1]+y*WIND[0]
    h = GZ+.10*fb2(x/8.5+3.1, y/8.5-1.7, 3, 1); t = a/3.3+.75*fb2(x/5.2, y/5.2, 3, 2)+.22*np.sin(c/3.1+1.7*gn2(x/9, y/9, 9)); s = t-np.floor(t); cr = np.where(s < .70, smooth(0, .70, s)**1.15, 1-smooth(.70, 1., s)); A = .135*smooth(-.35, .5, fb2(x/7.5, y/7.5, 2, 3)); h = h+A*(cr-.4)
    h = h+.022*fb2(x/1.1, y/1.1, 3, 5)*smooth(60, 14, r)
    far = smooth(15, 74, r); north = smooth(-25, 25, y); hill = 2.6+3.6*fb2(x/36+4.2, y/36+1.1, 4, 4)+1.1*fb2(x/11, y/11, 3, 6); return h+far**1.25*np.maximum(hill, .3)*(.35+.65*north)

# ───────── 발자국 ─────────
_SOLE = np.array([(0, -13.6), (2.3, -13.0), (3.6, -11.2), (3.9, -8.4), (3.5, -4.2), (3.5, -.4), (4.2, 3.6), (4.8, 7.2), (4.3, 10.6), (2.7, 13.2), (.6, 14.4), (-1.6, 14.0), (-3.4, 12.2), (-4.4, 9.2), (-4.5, 6.0), (-3.7, 2.2), (-2.6, -1.4), (-2.5, -5.0), (-3.4, -8.6), (-3.5, -11.2), (-2.2, -13.0)])/100
SOLE = closed_spline(_SOLE, 30)*np.array([1.36, 1.17])   # 깊은 눈이라 구멍이 신보다 넓게 무너졌다
_steps = None
def footsteps():
    """[(x,y,진행각,좌우,깊이,길이배율,날림)] — 보폭 0.60 m, 좌우 벌림 ±8.5 cm, 발끝은 6~11° 밖으로"""
    global _steps
    if _steps is not None: return _steps
    p = catmull(TRAIL, 1200); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; r = np.random.default_rng(42); out = []; d = .15; k = 0
    while d < s[-1]-.02:
        x, y = np.interp(d, s, p[:, 0]), np.interp(d, s, p[:, 1]); t = unit(np.array([np.interp(d+.12, s, p[:, 0])-np.interp(d-.12, s, p[:, 0]), np.interp(d+.12, s, p[:, 1])-np.interp(d-.12, s, p[:, 1])])); n = np.array([-t[1], t[0]]); sd = 1 if k % 2 == 0 else -1   # +1 = 왼발
        o = sd*(.088+r.uniform(-.014, .014)); a = math.atan2(t[1], t[0])+sd*math.radians(r.uniform(5, 11)); near = smooth(1.4, .2, s[-1]-d); out.append((x+n[0]*o, y+n[1]*o, a, sd, r.uniform(.085, .108), r.uniform(.97, 1.03), r.uniform(.6, 1.2))); d += (.605+r.uniform(-.035, .035))*(1-.22*near); k += 1
    _steps = out; return out

def _foot_local(P, f):
    c, s = math.cos(f[2]), math.sin(f[2]); q = P-np.array(f[:2]); u = q[:, 0]*c+q[:, 1]*s; v = -q[:, 0]*s+q[:, 1]*c; return np.stack([v*(-1 if f[3] > 0 else 1), u], -1)/f[5]     # 오른발 기준(바깥쪽 = +v)

def foot_h(P):
    """발자국 높이 변화(m)와 눌린 정도(0..1). 뒤꿈치·앞꿈치가 깊고 가장자리는 밀려 올라온다."""
    from scipy.spatial import cKDTree
    P = np.asarray(P, float); F = footsteps(); h = np.zeros(len(P)); pr = np.zeros(len(P)); T_ = cKDTree(P)
    for k, f in enumerate(F):
        i = np.array(T_.query_ball_point(f[:2], .40), int)
        if not len(i): continue
        q = _foot_local(P[i], f); sd, _ = poly_sd(q, SOLE); D = f[4]; u = q[:, 1]; nz = fb2(q[:, 0]*22+k*7.7, u*22, 3, 90); nz2 = gn2(q[:, 0]*9+k*3.3, u*9, 91)
        depth = D*(1.0+.20*np.exp(-((u+.095)/.045)**2)+.16*np.exp(-((u-.075)/.05)**2)-.30*np.exp(-((u+.015)/.04)**2)*smooth(.02, -.03, q[:, 0]))+.004*nz; ins = smooth(.004, -.019, sd+.003*nz)
        kick = 1+.9*smooth(.05, .16, u)+.35*smooth(-.05, -.16, u); rim = .032*f[6]*kick*(1+.55*nz2)*np.exp(-((sd-.028)/.023)**2)+.009*kick*np.exp(-((sd-.075)/.042)**2)
        drag = -.042*smooth(-.13, -.18, u)*np.exp(-(q[:, 0]/.030)**2)*smooth(-.36, -.22, u)*(sd > 0)      # 뒤꿈치 끌린 자국
        h[i] += np.where(sd < .0, 0, rim*(1+.35*nz))+drag-depth*ins; pr[i] = np.maximum(pr[i], np.maximum(smooth(.009, -.006, sd+.003*nz), .55*smooth(-.012, -.038, drag)))      # 안쪽 벽 전체가 그늘진다
    return h, pr

# ───────── 징검돌 자리 ─────────
def stones_layout():
    """발자국 길 오른쪽(동쪽)에 나란한 징검돌 [(x, y, 회전, 길이, 너비, 씨앗, 눈이 덮은 쪽 각도)]"""
    p = catmull(TRAIL, 900); s = prof_len(p); rg = np.random.default_rng(123); out = []; d = .55; lee = math.atan2(WIND[1], WIND[0]); at = lambda q: np.array([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])])
    while d < s[-1]-.30:
        t = unit(at(d+.2)-at(d-.2)); n = np.array([t[1], -t[0]]); f = smooth(-.25, 1.6, s[-1]-d); k = (.64+rg.normal()*.05)*f+.02*(1-f); x, y = at(d)+n*k
        out.append((x, y, math.atan2(t[1], t[0])+rg.normal()*.3, rg.uniform(.38, .52), rg.uniform(.32, .42), int(rg.integers(1, 999)), lee+np.pi+rg.normal()*.75)); d += .74+rg.normal()*.05
    return out

def stone_bank(X, Y, st):
    """돌 하나를 반쯤 묻는 눈: 한쪽은 윗면 가까이까지 차오르고 반대쪽은 얕게 패인다"""
    x, y, a, sx, sy, sd, bury = st; c, s = math.cos(a), math.sin(a); dx, dy = X-x, Y-y; u, v = (dx*c+dy*s)/(sx/2), (-dx*s+dy*c)/(sy/2); e = np.hypot(u, v)+1e-6; d = np.maximum(e-1, 0)*min(sx, sy)/2; r = np.hypot(dx, dy)+1e-6; w = (dx*math.cos(bury)+dy*math.sin(bury))/r*smooth(0, .12, r)
    return (.012+.040*smooth(-.75, .85, w))*np.exp(-(d/.135)**1.5)-.012*np.exp(-((d-.10)/.07)**2)*smooth(.3, -.7, w)

# ───────── 국소 지형(격자) ─────────
BUMPS = [(-1.9, 10.6, .95, .55, .5, .17), (.35, 9.6, .75, .45, -.4, .13), (4.6, 9.4, .85, .6, .2, .22), (5.4, -5.6, 1.1, .7, .7, .20), (4.4, -7.4, .6, .45, 0, .13), (-9.6, 1.4, 1.2, .7, .3, .24), (6.4, .6, .9, .7, 1.2, .18), (-5.3, 1.1, .6, .4, .2, .10),
         (-2.2, -4.4, .55, .30, .3, .07), (2.6, -4.7, .75, .42, .25, .13), (7.6, -3.0, 1.0, .6, .5, .22), (-4.9, 10.9, .9, .55, .1, .20), (-7.4, 5.2, 1.0, .6, .8, .16), (3.6, 6.1, .7, .5, .1, .12)]
_ter = None
def shoreline(n=320): return ccw(closed_spline(SHORE, n))

def terrain():
    """국소 지형 격자: 연못 둑, 기단에 쌓인 눈, 나무 밑 패임, 담 밑 눈더미, 묻힌 것들. dict(loc, sd)"""
    global _ter
    if _ter is not None: return _ter
    key = hashlib.md5((inspect.getsource(_terrain)+inspect.getsource(base_h)+inspect.getsource(stones_layout)+inspect.getsource(stone_bank)+repr([RES, SHORE, TRAIL, ROCKS, PLUM, PINES, SLANT, JANG, JANG_ROT, WALL_Y, WALL_X, SHRUB, SOTDAE, BUMPS])).encode()).hexdigest(); p = W+'terrain.npz'
    if os.path.exists(p):
        z = np.load(p)
        if str(z['key']) == key: _ter = dict(loc=z['loc'], sd=z['sd']); return _ter
    t = time.time(); loc, sd = _terrain(); np.savez(p, loc=loc.astype(np.float32), sd=sd.astype(np.float32), key=key); _ter = dict(loc=loc, sd=sd); print('TERRAIN', round(time.time()-t, 1), 's', flush=True); return _ter

def _terrain():
    nx, ny = int(DW/RES), int(DH/RES); x = DX0+(np.arange(nx)+.5)*RES; y = DY0+(np.arange(ny)+.5)*RES; X, Y = np.meshgrid(x, y); B = base_h(X, Y); H = B.copy()
    for bx, by, rx, ry, a, hh in BUMPS:   # 눈에 묻힌 돌·덤불의 둥근 형체
        u = (X-bx)*math.cos(a)+(Y-by)*math.sin(a); v = -(X-bx)*math.sin(a)+(Y-by)*math.cos(a); q = (u/rx)**2+(v/ry)**2; H += hh*np.where(q < 1, (1-np.minimum(q, 1))**1.7, 0)*(1+.25*gn2(X/.35, Y/.35, 60))
    # 기단에 기대 쌓인 눈
    ax, ay = np.abs(X)-3.05, np.abs(Y)-3.05; d = np.hypot(np.maximum(ax, 0), np.maximum(ay, 0)); cw = np.maximum(np.maximum(np.where(Y > 0, 1., .0)*smooth(-1, 1, ay-ax), np.where(X < 0, .9, .25)*smooth(-1, 1, ax-ay)), .30); nz = fb2(X/.95, Y/.95, 3, 61); M_ = (.115+.13*cw)*(1+.75*nz); step = 1-smooth(1.35, .95, np.abs(X+.0))*(Y < -2.9); mound = M_*np.exp(-(d/.40)**1.35)-.035*np.exp(-((d-.95)/.4)**2)*(1+nz)
    flat = smooth(.95, .15, d); H = lerp(H, GZ+.35*(H-GZ), flat); H += mound*step
    # 섬돌 앞: 드나들며 다져진 자리
    e = np.exp(-((X/1.05)**4+((Y+4.0)/.75)**4)); H = lerp(H, GZ+.01+.012*fb2(X/.3, Y/.3, 3, 62), e*.9)
    # 발자국 길을 따라 살짝 꺼진 자리(묻힌 징검돌 길)
    from scipy.spatial import cKDTree
    tp = catmull(TRAIL, 400); dd, _ = cKDTree(tp).query(np.stack([X.ravel(), Y.ravel()], -1), distance_upper_bound=2.); dd = np.where(np.isfinite(dd), dd, 9.).reshape(X.shape); H = lerp(H, gaussian_filter(H, 14), np.exp(-(dd/.7)**2)*.8)-.030*np.exp(-(dd/.55)**2)
    for st in stones_layout():
        i0, i1 = [int((st[0]+q-DX0)/RES) for q in (-.8, .8)]; j0, j1 = [int((st[1]+q-DY0)/RES) for q in (-.8, .8)]
        if i0 >= 0 and j0 >= 0: H[j0:j1, i0:i1] += stone_bank(X[j0:j1, i0:i1], Y[j0:j1, i0:i1], st)
    for (tx, ty), rr, hh in [(PLUM, .55, .13)]+[(p, .75, .15) for p in PINES.values()]+[((s[0], s[1]), .20, .06) for s in SOTDAE]:
        q = np.hypot(X-tx, Y-ty); H += hh*np.exp(-((q-rr)/(rr*.55))**2)*(1+.5*gn2(X/.5, Y/.5, 63))-hh*.35*np.exp(-(q/(rr*.55))**2)
    for rx, ry, rh, sd_, _ in ROCKS: q = np.hypot(X-rx, Y-ry); H += .10*rh**.5*np.exp(-(q/(.34*rh+.16))**2)
    # 석등·장독대·담 둘레 눈더미
    q = np.hypot(X-SLANT[0], Y-SLANT[1]); H += .10*np.exp(-((q-.45)/.30)**2)*(1+.6*gn2(X/.6, Y/.6, 64)); c, s = math.cos(JANG_ROT), math.sin(JANG_ROT); u = (X-JANG[0])*c+(Y-JANG[1])*s; v = -(X-JANG[0])*s+(Y-JANG[1])*c; q = np.hypot(np.maximum(np.abs(u)-JANG[2]/2, 0), np.maximum(np.abs(v)-JANG[3]/2, 0)); H += .13*np.exp(-(q/.32)**1.5)*(1+.8*fb2(X/.8, Y/.8, 2, 65))
    wn = 1+.7*fb2(X/1.6, Y/1.6, 3, 66); H += .20*np.exp(-(np.maximum(np.abs(Y-WALL_Y)-.22, 0)/.55)**1.4)*wn*(X < WALL_X+.4); H += .20*np.exp(-(np.maximum(np.abs(X-WALL_X)-.22, 0)/.55)**1.4)*wn*(Y < WALL_Y)
    S = shoreline(600); pix = np.stack([(S[:, 1]-DY0)/RES-.5, (S[:, 0]-DX0)/RES-.5], -1); ins = polygon2mask(X.shape, pix); sd = gaussian_filter((distance_transform_edt(~ins)-distance_transform_edt(ins))*RES, 1.2)
    ed = np.minimum(np.minimum(X-DX0, DX0+DW-X), np.minimum(Y-DY0, DY0+DH-Y)); return (H-B)*smooth(.1, 1.6, ed), sd

def _samp(a, x, y, order=1, cval=0.):
    return map_coordinates(a, [(np.asarray(y, float)-DY0)/RES-.5, (np.asarray(x, float)-DX0)/RES-.5], order=order, mode='constant', cval=cval)

_S = None
def shore_exact(x, y):
    """연못 가장자리까지의 거리(바깥 +). 가까운 곳(±0.6 m)은 다각형으로 정확히, 나머지는 격자에서."""
    global _S
    if _S is None: _S = shoreline(420)
    sd = _samp(terrain()['sd'], x, y, cval=9.); i = np.abs(sd) < .6
    if i.any(): sd = sd.copy(); sd[i] = poly_sd(np.stack([x[i], y[i]], -1), _S)[0]
    return sd

def _pond(H, x, y):
    """연못 둑: 얼음 위로 둥글게 말린 눈 입술 → 완만한 비탈 → 원래 눈밭"""
    sd = shore_exact(x, y); i = sd < 2.7
    if not i.any(): return H
    H = H.copy(); d, X, Y, h = sd[i], x[i], y[i], H[i]; ln = fb2(X/.9, Y/.9, 2, 67); lw = .17+.05*ln; lh = .165+.05*fb2(X/1.7, Y/1.7, 2, 68); f = np.clip(d/lw, 0, 1); lip = IZ+lh*np.clip(1-(1-f)**2.4, 0, 1)**.55; G = np.minimum(h, GZ+.10)-.05*smooth(2.2, .3, d); Z = lerp(lip, G, smooth(.10, 1.25, d)); Z = np.where(d < 0, IZ-.05+d*.5, Z); H[i] = np.where(d < 1.25, Z, lerp(G, h, smooth(1.25, 2.6, d))); return H

def ground_z(x, y, foot=True):
    """눈 표면 높이. 다른 물건을 앉힐 때도 이 함수를 쓴다."""
    x = np.atleast_1d(np.asarray(x, float)); y = np.atleast_1d(np.asarray(y, float)); h = _pond(base_h(x, y)+_samp(terrain()['loc'], x, y), x, y); return h+foot_h(np.stack([x, y], -1))[0] if foot else h

def shore_sd(x, y): return _samp(terrain()['sd'], x, y, cval=9.)

# ───────── 메시 ─────────
UVS = 1/2.4
def _tint(P, H, pr):
    """정점색: 우묵한 곳은 푸르고 어둡게, 나무 밑은 부스러기로 조금 탁하게"""
    x, y = P[:, 0], P[:, 1]; e = .16; av = sum(ground_z(x+dx*e, y+dy*e, False) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))/4; hol = np.clip((av-ground_z(x, y, False))/.020, -1, 1); t = 1-.05*np.clip(hol, 0, 1); c = np.stack([t*(1-.02*np.clip(hol, 0, 1)), t, np.minimum(1, t+.02)], -1); n = fb2(x/2.7, y/2.7, 3, 70)[:, None]; c = c*(1+n*np.array([.022, .012, .0]))-.012
    c = c*(1-pr[:, None]*np.array([.56, .43, .24])); q = np.hypot(x-PLUM[0], y-PLUM[1]); d = np.exp(-(q/1.0)**2)*(.5+.5*gn2(x*3, y*3, 71)); c = c*(1-np.clip(d, 0, 1)[:, None]*np.array([.10, .13, .17])); return np.clip(c, 0, 1)

def border(step=.7):
    x0, x1, y0, y1 = NEAR; nx, ny = round((x1-x0)/step), round((y1-y0)/step); a = np.linspace(x0, x1, nx+1); b = np.linspace(y0, y1, ny+1)
    return np.vstack([np.c_[a, np.full_like(a, y0)], np.c_[a, np.full_like(a, y1)], np.c_[np.full(len(b)-2, x0), b[1:-1]], np.c_[np.full(len(b)-2, x1), b[1:-1]]])

def ring_square(h, step): n = int(round(2*h/step)); a = np.linspace(-h, h, n+1)[:-1]; return np.vstack([np.c_[a, np.full(n, -h)], np.c_[np.full(n, h), a], np.c_[-a, np.full(n, h)], np.c_[np.full(n, -h), -a]])

EDGE_MAX = .296          # bake.py 의 yard 쪼개기 기준(0.30 m)보다 조금 짧게
def seen(x, y):
    """타이틀·입장·본 화면 어디서든 보일 수 있는 곳인가(안 보이는 곳은 성기게 둔다)"""
    a = np.degrees(np.arctan2(x+6.2, y+12.6)); return (y < 13.6) & (x < 10.9) & (((a > -24) & (a < 60)) | (y > -6.5))

def _density(ter, X, Y, g):
    """곡률이 큰 곳은 촘촘히, 평평한 곳은 성기게: 점 간격(m) 격자"""
    H = gaussian_filter(_pond((base_h(X, Y)+ter['loc'][::2, ::2]).ravel(), X.ravel(), Y.ravel()).reshape(X.shape), 1.3); gy, gx = np.gradient(H, g); hyy, hyx = np.gradient(gy, g); _, hxx = np.gradient(gx, g)
    k = gaussian_filter(np.sqrt((hxx-hyy)**2/4+hyx**2)+np.abs(hxx+hyy)/2, 2.); tol = np.where((Y < 3) & (np.hypot(X+4., Y+5.5) < 7.5), .0042, .0072); tol = np.where((Y > 9.5) & (np.abs(X) < 6), .0052, tol); return gaussian_filter(np.clip(np.sqrt(8*tol/(k+1e-3)), .088, np.where(seen(X, Y), .258, .70)), 1.5)

def _split_long(A, keep, lim):
    """들로네 삼각망에서 lim(점별)보다 긴 변의 가운데에 점을 더해 가며 없앤다"""
    for _ in range(6):
        t = delaunay(A); c = A[t].mean(1); ok = keep(c); t = t[ok]; E = np.unique(np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); m = A[E].mean(1); ln = np.linalg.norm(A[E[:, 0]]-A[E[:, 1]], axis=1); bad = ln > lim(m)
        if not bad.any(): break
        q = m[bad]; q = q[thin_points(q, .10)]; A = np.vstack([A, q])
    return A, t

def build_ground():
    """가까운 눈밭(물건 둘레와 굴곡이 큰 곳만 촘촘한 삼각망)과 그 둘레의 먼 눈밭"""
    ter = terrain(); r = np.random.default_rng(7); nx, ny = int(DW/RES), int(DH/RES); x = DX0+(np.arange(nx)+.5)*RES; y = DY0+(np.arange(ny)+.5)*RES; X, Y = np.meshgrid(x[::2], y[::2]); g = RES*2; s = _density(ter, X, Y, g); sf = lambda P: map_coordinates(s, [(P[:, 1]-DY0)/g-.5, (P[:, 0]-DX0)/g-.5], order=1, mode='nearest')
    fixed = [border(.28), ring_square(3.0, .2)]
    for h in (3.06, 3.14, 3.26, 3.42, 3.65): fixed.append(ring_square(h, .19+.12*(h-3.06)))
    S = shoreline(1200); L_ = np.hypot(*np.diff(np.vstack([S, S[:1]]), axis=0).T).sum(); e = np.roll(S, -1, 0)-np.roll(S, 1, 0); nn = unit(np.stack([e[:, 1], -e[:, 0]], -1))
    for off, st in [(-.05, .16), (.0, .10), (.006, .10), (.022, .10), (.055, .11), (.105, .12), (.17, .14), (.26, .19), (.40, .24)]:      # 연못 둑 등고선
        m = int(L_/st); i = (np.arange(m)/m*len(S)+(3 if int(off*1000) % 2 else 0)).astype(int) % len(S); q = S[i]+nn[i]*off; d, _ = poly_sd(q, S); fixed.append(q[np.abs(d-off) < .02+.1*abs(off)])
    for f in footsteps():
        c, sn = math.cos(f[2]), math.sin(f[2]); far = not seen(np.array(f[0]), np.array(f[1]))
        for off, m in [(-.030, 14), (-.016, 22), (.001, 24), (.024, 22), (.052, 16), (.10, 12)]:
            q = resample_closed(SOLE, .02); e = np.roll(q, -1, 0)-np.roll(q, 1, 0); q = q+unit(np.stack([e[:, 1], -e[:, 0]], -1))*off; q = resample_closed(q, prof_len(np.vstack([q, q[:1]]))[-1]/(m*.6 if far else m)); d, _ = poly_sd(q, SOLE); q = q[np.abs(d-off) < .012]; q = np.vstack([q, [[0, -.09], [0, .02], [.0, .085], [-.012, -.035]]]) if off == -.030 else q; q = q*f[5]; v = q[:, 0]*(-1 if f[3] > 0 else 1); u = q[:, 1]; fixed.append(np.stack([f[0]+u*c-v*sn, f[1]+u*sn+v*c], -1))
    for st in stones_layout():           # 징검돌 둘레의 눈 언덕
        if not seen(np.array(st[0]), np.array(st[1])): continue
        c, sn = math.cos(st[2]), math.sin(st[2])
        for off, m in [(-.03, 12), (.03, 14), (.10, 14), (.19, 12)]: t = (np.arange(m)+.5*(m % 4 == 0))/m*2*np.pi; u, v = np.cos(t)*(st[3]/2+off), np.sin(t)*(st[4]/2+off); fixed.append(np.stack([st[0]+u*c-v*sn, st[1]+u*sn+v*c], -1))
    F = np.vstack(fixed); x0, x1, y0, y1 = NEAR; ok = (F[:, 0] >= x0-1e-6) & (F[:, 0] <= x1+1e-6) & (F[:, 1] >= y0-1e-6) & (F[:, 1] <= y1+1e-6); F = F[ok]; nb = len(border(.28))
    P = []; lv = .088                                                   # 간격 단계별 육각 격자 → 밀도 함수에 맞는 점만
    while lv < .8:
        a, b = np.meshgrid(np.arange(x0+lv*.6, x1-lv*.4, lv), np.arange(y0+lv*.6, y1-lv*.4, lv*.866)); a[1::2] += lv*.5; q = np.stack([a.ravel(), b.ravel()], -1); q += r.uniform(-.11, .11, q.shape)*lv; sv = sf(q); P.append(q[(sv >= lv/1.15) & (sv < lv*1.15) & (q[:, 0] < x1-lv*.35)]); lv *= 1.3225
    P = np.vstack(P); from scipy.spatial import cKDTree
    d, _ = cKDTree(F).query(P); P = P[d > np.minimum(sf(P)*.62, .15)]; P = P[(np.maximum(np.abs(P[:, 0]), np.abs(P[:, 1])) > 3.05) & (shore_sd(P[:, 0], P[:, 1]) > .0)]; A = np.vstack([F, P]); rr = np.where(np.arange(len(A)) < len(F), .010, sf(A)*.55); A = A[thin_points(A, rr, np.arange(len(A)) < nb)]
    keep = lambda c: (np.maximum(np.abs(c[:, 0]), np.abs(c[:, 1])) > 3.0) & (shore_sd(c[:, 0], c[:, 1]) > -.045); A, t = _split_long(A, keep, lambda m: np.where(seen(m[:, 0], m[:, 1]), EDGE_MAX, 9.)); o1 = _surf('gar_ground_near', A, t); tag(o1, 'yard')
    # 먼 눈밭: 가장자리 점을 가까운 눈밭과 나눠 가져 틈이 없다
    P = []; lv = 1.
    while lv < 7.:
        a, b = np.meshgrid(np.arange(-73, 73, lv), np.arange(-73, 73, lv*.866)); a[1::2] += lv*.5; q = np.stack([a.ravel(), b.ravel()], -1); q += r.uniform(-.2, .2, q.shape)*lv; do = np.hypot(np.maximum(np.maximum(x0-q[:, 0], q[:, 0]-x1), 0), np.maximum(np.maximum(y0-q[:, 1], q[:, 1]-y1), 0)); rr = np.hypot(q[:, 0], q[:, 1]); nd = np.where(q[:, 1] > 8, .86, 1.9)*np.where(np.abs(q[:, 0]) < q[:, 1]*.6+8, 1., 1.3); sv = np.clip((.80+.085*do)*nd, .9, 6.4); P.append(q[(sv >= lv/1.15) & (sv < lv*1.15) & (do > .45) & (rr < 71)]); lv *= 1.3225
    th = np.linspace(0, 2*np.pi, 73)[:-1]; A = np.vstack([border(.28), np.c_[72*np.cos(th), 72*np.sin(th)], np.vstack(P)]); A = A[thin_points(A, .5, np.arange(len(A)) < nb)]; t = delaunay(A); c = A[t].mean(1); t = t[~((c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1))]; o2 = _surf('gar_ground_far', A, t, .02); tag(o2, 'none')
    print('ground', tris([o1]), tris([o2])); return [o1, o2]

def _surf(name, A, t, eps=.004):
    use = np.unique(t); m = np.full(len(A), -1); m[use] = np.arange(len(use)); A = A[use]; t = m[t]; fh, pr = foot_h(A); H = ground_z(A[:, 0], A[:, 1], False)+fh
    gx = (ground_z(A[:, 0]+eps, A[:, 1])-ground_z(A[:, 0]-eps, A[:, 1]))/(2*eps); gy = (ground_z(A[:, 0], A[:, 1]+eps)-ground_z(A[:, 0], A[:, 1]-eps))/(2*eps); n = unit(np.stack([-gx, -gy, np.ones(len(A))], -1)); sd = shore_exact(A[:, 0], A[:, 1]); i = sd < .02
    if i.any(): o = poly_sd(A[i], _S)[1]; k = np.clip(sd[i]/.02, 0, 1)[:, None]; n[i] = unit(np.c_[-o, np.full(i.sum(), .12)]*(1-k)+n[i]*k)
    b = Buf(); b.add(np.c_[A, H], t, A*UVS, _tint(A, H, pr), nrm=n); return b.build(name, M('gar_snow'), split_nrm=True)

if __name__ == '__main__':
    reset(); o = build_ground(); save_part('ground', o)
