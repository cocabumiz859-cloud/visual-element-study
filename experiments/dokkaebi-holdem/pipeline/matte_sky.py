"""보름달과 밤구름(절차 생성, 외부 이미지 없음).
달: 실제 앞면의 바다·광조 크레이터 배치(월면 위도/경도)를 근사해 그린다. 동쪽에서 떠오를 때처럼 기울여 '달토끼'가 서 보이게 했다."""
from matte_core import *
from scipy.ndimage import gaussian_filter

# ── 바다: (위도, 경도, 반지름° 경도방향, 위도방향, 회전°, 짙기) ──
MARIA = [(35, -17, 18.0, 16.5, 0, .90), (28, 18, 12.0, 11.2, 0, .94), (9, 29, 13, 10.5, 12, 1.), (15, 38, 8, 7, 0, .95), (1, 34, 9, 6.5, -20, .92), (17, 59, 9.4, 7.4, 0, 1.), (-3, 50, 7.5, 9, 0, .92), (-12, 53, 6.5, 7.5, 0, .85), (-15.2, 35, 6.2, 6, 0, .82), (-6, 38, 4, 5, 0, .7),
         (-20, -15, 12.5, 9.5, 10, .86), (-24.4, -38.6, 7.2, 6.8, 0, .98), (-10, -23, 9.5, 7.2, 0, .88), (-15, -34, 9, 6.5, 0, .80), (20, -55, 16, 18, 8, .96), (4, -46, 18, 11.5, -8, .93), (38, -58, 12, 12.5, 20, .90), (-4, -50, 10, 8, 0, .85), (10, -66, 8, 15, 0, .86), (6, -29, 13, 9.5, 0, .86), (27, -42, 10, 9, 0, .88), (18, -36, 9, 7, 0, .85),
         (13, 4, 5.8, 4.6, 10, .82), (2, 0, 8, 3.6, 10, .70), (11, -9, 6.5, 4.6, 0, .8), (7, -14, 5, 5, 0, .75), (57, -30, 21, 4.4, 4, .74), (56.5, 10, 25, 4.0, -3, .74), (54, -56, 11, 6, 20, .80), (43.8, -31.5, 5.2, 5.0, 0, .85),
         (38, 30, 8, 5.4, 20, .55), (45, 27, 4.2, 3.4, 0, .58), (57, 80, 5, 4.5, 0, .7), (13, 86, 5, 7, 0, .6), (0, 87, 5, 8, 0, .7), (7, 68, 4.2, 3.6, 0, .62), (1, 65, 3.2, 3.4, 0, .6), (-39, 90, 9, 10, 0, .55), (-32, -28, 7, 4.6, 0, .75), (20, 28, 6, 5, 0, .9), (8, 14, 5.4, 4, 20, .72), (-29, -10, 5, 5, 0, .5), (-9, -12, 5, 6, 0, .6), (30, 66, 5, 6, 0, .35), (-35, -45, 6, 5, 0, .4)]
# 짙은 바닥 크레이터
DARKC = [(-5.5, -68.3, 3.6, 5.0, 1.), (51.6, -9.4, 2.0, 1.55, 1.), (-3, -74, 2.2, 2.8, .7), (-44, -55, 3.4, 2.2, .5), (53.6, 56.5, 2.0, 1.8, .7), (-16.7, -66.8, .9, .8, .9), (41, -1.5, 1.0, .9, .4), (30, -4, 1.4, 1.3, .3)]
# 큰 산맥(밝은 띠): 점열(위도,경도), 폭°
RANGES = [([(14, -9), (18, -4), (22, 0), (26, 3), (29, 3.5)], 2.1), ([(33, 8), (38, 9.5), (42, 8)], 1.7), ([(44, 3), (47.5, -1), (49.5, -5)], 1.5), ([(14, 9), (16, 14), (17.5, 19)], 1.6), ([(14.5, -19), (14.8, -25), (14, -30)], 1.4), ([(41, -37), (45.5, -37.5), (48.5, -33), (48, -27)], 1.5), ([(20, 40), (25, 38), (30, 36), (34, 33)], 2.0), ([(25, 50), (20, 49), (14, 50), (10, 53)], 1.6), ([(-6, 24), (-9, 29), (-10, 33)], 1.6), ([(-8, 42), (-14, 43), (-20, 43)], 2.0)]
# 광조 크레이터: (위도, 경도, 반지름°, 광조 길이°, 세기, 갈래 수, 씨앗)
RAYS = [(-43.3, -11.4, 1.45, 62, 1.0, 13, 1), (9.6, -20, 1.55, 19, .80, 22, 2), (8.1, -38, .62, 13, .80, 15, 3), (23.7, -47.4, .72, 8, 1.0, 9, 4), (16.1, 46.8, .5, 11, .75, 7, 5), (-8.9, 61, 2.1, 13, .5, 14, 6), (-33.5, 54, .9, 20, .75, 13, 7), (-24.5, -63.7, .5, 15, .70, 12, 8), (73.4, -10.1, .9, 22, .60, 11, 9), (61.8, 50.3, .7, 17, .60, 9, 10), (34.5, 56.7, 1.3, 10, .42, 10, 11), (16.3, 16, .5, 5, .55, 8, 12), (14.5, 9.1, .7, 5, .45, 9, 13), (2.8, 17.3, .4, 4, .6, 8, 14), (-.4, 32.7, .25, 3, .7, 7, 15), (-1.9, 47.6, .3, 7, .5, 2, 16), (-11.4, 26.4, 1.6, 6, .35, 12, 17), (-49.6, 84, 1.2, 16, .4, 9, 18), (55, -80, 1.0, 14, .4, 8, 19), (-14, -80, 1.0, 12, .35, 8, 20), (39.3, 86, 1.0, 14, .4, 9, 21), (-21, 27, .5, 5, .4, 8, 22), (0.5, -32.5, .4, 4, .4, 8, 23), (32.8, -22, .35, 3, .4, 7, 24), (-6.7, -66, .4, 4, .4, 7, 25)]


def sph(lat, lon): a, o = np.radians(lat), np.radians(lon); return np.stack([np.cos(a)*np.sin(o), np.sin(a)*np.ones_like(o), np.cos(a)*np.cos(o)], -1)


def near(P, lat, lon, lim):
    """중심에서 각거리 lim° 안의 점만: (색인, e 동쪽°, n 북쪽°, 각거리°)."""
    c = sph(lat, lon).astype(np.float32); la, lo = np.radians(lat), np.radians(lon); E = np.array([np.cos(lo), 0, -np.sin(lo)], np.float32); N = np.array([-np.sin(la)*np.sin(lo), np.cos(la), -np.sin(la)*np.cos(lo)], np.float32); d = P@c; i = np.flatnonzero(d > np.cos(np.radians(min(lim, 179)))); Q = P[i]; th = np.degrees(np.arccos(np.clip(d[i], -1, 1))); e, n = Q@E, Q@N; k = th/(np.hypot(e, n)+1e-9); return i, e*k, n*k, th


def moon(size=1024, ss=2, tilt=38.):
    S = size*ss; Rpx = S/2*(1-6/size); y, x = np.mgrid[0:S, 0:S].astype(np.float32); u = (x+.5-S/2)/Rpx; v = -(y+.5-S/2)/Rpx; r2 = u*u+v*v; ins = r2 < 1; q = np.sqrt(np.clip(1-r2, 0, 1)); t = np.radians(tilt); ct, st = np.float32(np.cos(t)), np.float32(np.sin(t)); U = u*ct+v*st; V = -u*st+v*ct; P = np.stack([U, V, q], -1)[ins].astype(np.float32); X, Y, Z = P.T
    nz = lambda f, o=6, g=.55, m='fbm', s=0, i=slice(None): noise(X[i], Y[i], Z[i], f, o, gain=g, mode=m, seed=s)
    w1, w2, w3 = nz(3.0, 7, .62, s=1), nz(3.0, 7, .62, s=2), nz(9, 6, .62, s=3); n0 = len(X); pot = np.full(n0, -3., np.float32); dk = np.zeros(n0, np.float32); wt = np.full(n0, 1e-4, np.float32); keep = np.zeros(n0, np.float32)
    # 바다: 타원 퍼텐셜을 부드럽게 합치고(log-sum-exp) 여러 크기의 노이즈를 더해 문턱을 자른다 → 만(灣)과 섬이 있는 해안선, 이웃한 바다는 저절로 이어진다
    KS = 6.; pot = np.exp(pot*KS)
    for la, lo, a, b, rot, k in MARIA:
        i, e, n, th = near(P, la, lo, max(a, b)*2.1+8); c, s = np.cos(np.radians(rot)), np.sin(np.radians(rot)); ee, nn = e+w1[i]*6.2+w3[i]*1.8, n+w2[i]*6.2-w3[i]*1.8; d = np.hypot((ee*c+nn*s)/a, (-ee*s+nn*c)/b); pot[i] += np.exp(KS*(1-d)*min(1, (a+b)/18)**.5); g = np.exp(-(d/.9)**4)+1e-3*np.exp(-d); dk[i] += k*g; wt[i] += g
    pot = np.log(pot)/KS-.05
    for pts, wd in RANGES:
        for (a0, o0), (a1, o1) in zip(pts[:-1], pts[1:]):
            for f in np.linspace(0, 1, 5): i, e, n, th = near(P, a0+(a1-a0)*f, o0+(o1-o0)*f, wd*3); keep[i] = np.maximum(keep[i], np.exp(-((th+w3[i]*1.3)/(wd*.66))**2))
    coast = nz(4.4, 9, .68, s=4); ww = .08+.42*smooth(-.35, .45, nz(2.6, 5, .6, s=30)); mare = smooth(-.10-ww*.9, .14+ww*.8, pot+.50*coast-.34*keep-.04)*np.clip(dk/wt, .45, 1); isl = smooth(.20, .55, nz(17, 5, .6, s=14)-.35*np.clip(pot, 0, 1)); mare *= 1-.45*isl; tone = .5+.5*nz(5, 6, .6, s=5); mtn = nz(14, 7, .66, s=6); hi = nz(3.4, 7, .64, s=7); fine = nz(44, 5, .62, s=8); ridge = np.maximum(0, nz(11, 4, .5, 'ridged', 9)-.55); near_m = smooth(-.55, .05, pot)
    A = .142+.026*hi+.022*mtn+.013*fine+.010*keep-.017*near_m*(.6+.8*tone); Am = .061+.050*(tone-.5)+.014*mtn+.008*fine+.013*ridge+.012*smooth(.45, 0, pot); blue = np.zeros(n0, np.float32); red = blue.copy()
    # 고요의 바다는 짙고 푸르고, 맑음·비의 바다는 조금 옅고 누렇다
    i, e, n, th = near(P, 9, 30, 40); g = np.exp(-(th/13)**2); Am[i] -= .009*g; blue[i] = g*mare[i]; i, e, n, th = near(P, 27, 18, 30); Am[i] += .010*np.exp(-(th/7)**2); red[i] += np.exp(-(th/9)**2)*mare[i]; i, e, n, th = near(P, 36, -22, 40); red[i] += .8*np.exp(-(th/13)**2)*mare[i]; Am[i] += .006*np.exp(-(th/11)**2)
    A = lerp(A, Am, np.clip(mare, 0, 1)); hl = 1-mare
    for la, lo, a, b, k in DARKC: i, e, n, th = near(P, la, lo, max(a, b)*2); d = np.hypot(e/a, n/b)+w3[i]*.30; A[i] = lerp(A[i], .068+.006*fine[i], smooth(1.10, .70, d)*k*.85)+.009*np.exp(-((d-1.15)/.16)**2)*k
    # 크레이터 밭: 거듭제곱 분포. 보름이라 그림자 대신 테두리·분출물의 밝기 차로 보인다
    rg = np.random.default_rng(21); cs = rg.normal(0, 1, (9000, 3)); cs /= np.linalg.norm(cs, axis=1, keepdims=True); cs = cs[cs[:, 2] > -.02]; rad = np.minimum(.17*(1-rg.random(len(cs)))**(-1/1.75), 5.0); fr = rg.random(len(cs)); full = np.full((S, S), -1, np.int64); full[ins] = np.arange(n0); dA = np.zeros(n0, np.float32)
    for c, R, f in zip(cs, rad, fr):
        cu = c[0]*ct-c[1]*st; cv = c[0]*st+c[1]*ct; ix, iy = int(cu*Rpx+S/2), int(S/2-cv*Rpx); L = int(np.radians(R*2.6)*Rpx)+2; j = full[max(iy-L, 0):iy+L+1, max(ix-L, 0):ix+L+1].ravel(); j = j[j >= 0]
        if len(j) < 1: continue
        d = np.degrees(2*np.arcsin(np.clip(np.linalg.norm(P[j]-c, axis=-1)*.5, 0, 1)))/R*(1+.22*w3[j]); mj = mare[j[len(j)//2]]
        if R > .7 and mj > .4 and f < .85: continue  # 바다에는 큰 크레이터가 드물다
        if f > .90 and R < 1.1: dA[j] += (.022+.034*rg.random())*np.exp(-(d/1.05)**1.6)  # 젊은 크레이터: 흐릿한 밝은 점
        else: am = .0085*(.5+f)*np.clip(1.25-R*.14, .55, 1)*(1-.6*mj); arc = np.clip(.55+1.5*w3[j]+.9*mtn[j], 0, 1.5); dA[j] += am*1.5*np.exp(-((d-1)/.26)**2)*arc-am*.9*np.exp(-(d/.72)**4)
    A += dA*(1-.35*mare); br = np.zeros(n0, np.float32)
    for la, lo, R, L, k, n, sd in RAYS:
        r = np.random.default_rng(1000+sd); i, e, nn, T_ = near(P, la, lo, L*1.25); F_ = np.arctan2(e, nn); an = np.sort(r.random(n)*2*np.pi)
        if sd == 1: an = np.radians([-22, -9, 14, 38, 58, 84, 112, 141, 172, 205, 228, 251, 296, 322])  # 티코의 큰 갈래들
        jag = nz(5, 4, .5, s=300+sd, i=i)*2.0; acc = np.zeros(len(i), np.float32); pat = np.clip(.62+1.0*nz(11, 5, .6, s=400+sd, i=i), 0, 1.4)
        for a in an:
            ln = L*r.uniform(.45, 1.1); wd = (R*.55+.018*T_*r.uniform(.6, 1.8))*r.uniform(.7, 1.3); dphi = (F_-a+np.pi) % (2*np.pi)-np.pi; off = np.sin(np.clip(dphi, -1.5, 1.5))*T_+jag*T_/L*1.2; acc = np.maximum(acc, np.exp(-(off/wd)**2)*np.clip(1-T_/ln, 0, 1)**.7*(np.abs(dphi) < 1.4)*r.uniform(.55, 1))
        halo = np.exp(-(T_/(R*3.4))**1.4)*.85+np.exp(-(T_/(L*.33))**1.6)*.28*pat; dk = np.exp(-((T_-R*1.75)/(R*.45))**2)*(.35 if sd == 1 else .12); br[i] = np.maximum(br[i], np.clip(k*(acc*pat*.85+halo)-dk, -.3, 1.2)); br[i] += k*.35*np.exp(-((T_-R)/(R*.16))**2)*(T_ < R*1.6)-k*.22*np.exp(-(T_/(R*.72))**4)
    A += br*(.052*hl+.046*mare); A = np.clip(A, .042, .26)
    # 보름달은 림 다크닝이 없다. 왼쪽 아래 끝만 아주 약하게 이지러뜨려 공처럼 보이게 한다
    g = np.clip(A/.158, 0, 2)**1.85*.66; uu, vv = u[ins], v[ins]; lam = (-uu*.80-vv*.60)*np.sqrt(np.clip(uu*uu+vv*vv, 0, 1)); g *= .40+.60*smooth(1.004, .90, lam); warm = np.array([1.0, .945, .815]); c = g[:, None]*warm*(1+np.stack([-.030*blue+.016*red, 0*blue, .045*blue-.030*red], -1)); c = c/(1+.16*c)*1.16
    im = np.zeros((S, S, 3), np.float32); im[ins] = c; edge = np.clip((1-np.sqrt(r2))*Rpx+.5, 0, 1); im = im.reshape(size, ss, size, ss, 3).mean((1, 3)); al = edge.reshape(size, ss, size, ss).mean((1, 3)); cv = ins.astype(np.float32).reshape(size, ss, size, ss).mean((1, 3)); col = im/np.maximum(cv, 1e-3)[..., None]
    # 알파 밖으로 색을 번지게 해 밉맵에서 검은 테가 생기지 않게 한다
    k = (cv > .99).astype(np.float32); b = col*k[..., None]; out = b.copy()
    for sg in (2, 6, 24, 90): bb = np.stack([gaussian_filter(b[..., i], sg) for i in range(3)], -1); ww = gaussian_filter(k, sg); f = bb/np.maximum(ww, 1e-6)[..., None]; hole = (out.sum(-1) == 0) & (ww > 1e-4); out[hole] = f[hole]
    out[out.sum(-1) == 0] = [.6, .57, .5]; return to_srgb(np.clip(out, 0, 1)), al


# ───────────────────────── 구름 ─────────────────────────
def cyl(W, H, sx=1., sy=1.):
    """x 가 한 바퀴 도는 원통 좌표(픽셀 척도 유지) → 노이즈가 x 로 이어진다."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); a = (x+.5)/W*2*np.pi; r = W/(2*np.pi); return np.cos(a)*r*sx, np.sin(a)*r*sx, y*sy


def clouds(W=2048, H=1024):
    """R 새털구름(권운), G 앞산란 두께, B 비늘구름(고적운). 어느 해상도로 불러도 무늬 크기가 같다."""
    k = W/2048; cx, cy, cz = (c/k for c in cyl(W, H)); rg = np.random.default_rng(4); v = (np.arange(H)+.5)[:, None]/H; gb = lambda a, s_: gaussian_filter(a, s_*k, mode=('nearest', 'wrap')); ang = np.arctan2(cy, cx)
    def n(f, o=5, g=.5, s=0, ax=1., ay=1., m='fbm', du=0., dv=0.):
        """x 로 순환하는 노이즈. du,dv: 픽셀 변위(도메인 워프). ax<ay 면 가로로 늘어난다."""
        t = ang+du/(2048/(2*np.pi)); r = 2048/(2*np.pi)*ax; return noise(np.cos(t)*r, np.sin(t)*r, (cz+dv)*ay, f, o, gain=g, seed=s, mode=m)
    # 큰 바람결: 완만히 물결치며 오른쪽 위로 흐른다. 화면에는 한 번에 전체의 1/4 폭쯤만 보이므로 무늬를 200~300 픽셀 단위로 짠다
    U1, V1 = n(1/420, 3, .5, 1, 1., 1.5)*95, n(1/400, 3, .5, 2, 1., 1.9)*58; U2, V2 = n(1/150, 4, .5, 3)*30, n(1/150, 4, .5, 4)*19; U3, V3 = n(1/44, 4, .55, 5)*8, n(1/44, 4, .55, 6)*4.5; tilt = np.sin(ang+.6)*36+np.sin(ang*2+2.2)*17
    du, dv = U1+U2+U3, V1+V2+V3+tilt; th = np.arctan2(-np.gradient(V1+V2+tilt, axis=1)*k-.08, 1.+0*V1); vx, vy = np.cos(th), np.sin(th)
    # 덩어리: 크기가 다른 두 겹의 얼룩을 문턱으로 자르고 바람결로 문질러 끝이 풀리게 한다
    big = n(1/330, 6, .55, 11, .52, 1.25, du=U1, dv=V1+tilt)+.30*n(1/900, 2, .5, 19); mid = n(1/120, 6, .58, 12, .40, 1.2, du=U1+U2, dv=V1+V2+tilt); body = smooth(-.26, .70, big+.46*mid); smear = lic(body, vx, vy, 95*k, 1.6, 1.3)
    wv = n(1/58, 6, .60, 15, .26, 1.1, du=du, dv=dv)*.5+.5; fil = n(1/30, 5, .60, 13, .15, 1.05, 'ridged', du, dv)*.5+.5; fin = n(1/11, 4, .60, 14, .13, 1.0, du=du, dv=dv); streak = lic(smooth(.30, .92, fil), vx, vy, 42*k, 1.5, 1.2)
    d = smear*(.20+.72*smooth(.22, .86, wv)+.62*streak*smooth(.05, .6, smear))*(1+.16*fin)+.42*body**2*smooth(.35, .85, wv); veil = smooth(-.25, .7, n(1/420, 5, .52, 16, .45, 1.3, du=U1, dv=V1))*.10*(.7+.6*wv); fd = smooth(0, .05, v)*smooth(1, .955, v)
    R = gb(d+veil, .8)*fd; R = np.clip(R/np.percentile(R, 99.6), 0, 1.25); R = R/(1+.22*R)*1.12; R = np.clip(R, 0, 1)
    # 비늘구름: 줄지어 선 조각구름. R 과 독립
    e2 = smooth(-.24, .50, n(1/300, 5, .56, 24, .70, 1.3, du=U1*.7, dv=V1*.8)); w1, w2 = n(1/60, 4, .5, 21)*20, n(1/60, 4, .5, 22)*13; bi = 1-np.abs(n(1/23, 3, .5, 25, .66, 1.25, du=w1+U2, dv=w2+V2))*2.1; c2 = n(1/10, 4, .56, 26, .72, 1.2, du=w1, dv=w2); row = .5+.5*np.sin((cz+V1*.8+w2*1.8)/15.5+np.sin(ang*2)*9+ang*15); q = bi*.55+.26*row+.36*c2; B = smooth(.18, 1.0, q+.55*(e2-.52))*smooth(.02, .50, e2); B = .50*gb(B, 1.3)+.50*gb(B, 7); B = B*(.62+.38*e2)+.07*e2; B = np.clip(B*fd/np.percentile(B, 99.6), 0, 1)
    # 앞산란: 얇은 곳과 가장자리일수록 달 곁에서 환하다 = tau*exp(-tau) + 결
    tau = gb(R, 1.6)*3.0; G = tau*np.exp(1-tau); gy, gx = np.gradient(gb(R, 1.2)); ed = np.hypot(gx, gy); G = G*(.92+.10*fin)+.26*np.clip(ed/np.percentile(ed, 99), 0, 1)*smooth(.02, .2, R); G = np.clip(G/np.percentile(G, 99.7), 0, 1)
    return np.stack([R, G, B], -1)


def build_sky():
    from PIL import Image
    k = src_hash(moon, sph, near, MARIA, DARKC, RANGES, RAYS); f = f'{CACHE}/moon_{k}.ok'
    if not (os.path.exists(f) and os.path.exists(OUT+'/moon.webp')):
        c, a = moon(); im = np.rint(np.dstack([c, a])*255).astype(np.uint8); Image.fromarray(im, 'RGBA').save(OUT+'/moon.webp', quality=95, method=6, exact=True, alpha_quality=100); Image.fromarray(im, 'RGBA').save(TEX+'/moon.png'); open(f, 'w').close(); print('moon.webp', os.path.getsize(OUT+'/moon.webp')//1024, 'KB')
    k = src_hash(clouds, cyl); f = f'{CACHE}/clouds_{k}.ok'
    if not (os.path.exists(f) and os.path.exists(OUT+'/clouds.webp')):
        c = clouds(); rg = np.random.default_rng(1); im = np.clip(np.rint(c*255+rg.random(c.shape)-.5), 0, 255).astype(np.uint8); Image.fromarray(im).save(OUT+'/clouds.webp', quality=92, method=6); Image.fromarray(im).save(TEX+'/clouds.png'); open(f, 'w').close(); print('clouds.webp', os.path.getsize(OUT+'/clouds.webp')//1024, 'KB')


if __name__ == '__main__': build_sky()
