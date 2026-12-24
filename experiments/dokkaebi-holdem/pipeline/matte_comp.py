"""원경 합성: EXR 패스(조명 그룹·위치·알베도) → 디노이즈 → 안개 광선행진 → 달밤/새벽 색보정 → 파노라마."""
from matte_core import *
import matte_terrain as T
import layout as LY
from matte_check import MOON_PATH
from scipy.ndimage import gaussian_filter, minimum_filter

GROUPS = ('moon', 'rim', 'sky', 'sun', 'glow', 'lamp')


def load(path):
    """EXR → dict(조명 그룹별 (H,W,3), pos, alb, nrm, alpha, mat)."""
    e = read_exr(path); r = {}; g = lambda n, c='RGB': np.stack([e[n+'.'+k] for k in c], -1); pre = next(k for k in e if '.Combined_' in k).split('.Combined')[0]
    for k in e:
        if '.Combined_' in k and k.endswith('.R'): n = k[:-2]; r[n.split('Combined_')[1]] = g(n)
    r['alpha'] = e[f'{pre}.Combined.A']; r['pos'] = g(f'{pre}.Position', 'XYZ'); r['nrm'] = g(f'{pre}.Denoising Normal', 'XYZ'); r['alb'] = g(f'{pre}.Denoising Albedo'); r['mat'] = e.get(f'{pre}.Material Index.X'); return r


def prepare(path, a0, a1, e0, e1):
    """디노이즈까지 끝낸 조각을 float16 npz 로 저장(색보정 반복을 빠르게)."""
    q = path.replace('.exr', '.npz')
    if os.path.exists(q) and os.path.getmtime(q) > os.path.getmtime(path): z = np.load(q); return {k: z[k] for k in z.files}
    r = load(path); o = {k: oidn(r[k], r['alb'], r['nrm']).astype(np.float16) for k in GROUPS if k in r}; P = r['pos']; rr = np.hypot(P[..., 0], P[..., 1]); hit = r['alpha'] > .02
    # 위치 패스는 첫 표본만 담는다. 첫 표본이 하늘로 빠진 가장자리 화소는 가장 가까운 유효 화소의 거리로 메운다(안 메우면 안개를 못 받아 검은 점이 된다)
    from scipy.ndimage import distance_transform_edt
    bad = hit & (rr < 12); ij = distance_transform_edt(rr < 12, return_distances=False, return_indices=True); rr = np.where(bad, rr[ij[0], ij[1]], rr); zz = np.where(bad, P[..., 2][ij[0], ij[1]], P[..., 2]); o['r'] = np.where(hit, rr, 1e5).astype(np.float32); o['z'] = zz.astype(np.float32); o['alpha'] = r['alpha'].astype(np.float16); o['mat'] = np.rint(r['mat']).astype(np.uint8); o['ext'] = np.array([a0, a1, e0, e1]); np.savez(q, **o); return o


# ───────────────────────── 안개 지도 ─────────────────────────
MOON_DIR, SUN_DIR = (-74., 30.), (121., 8.5)
# 수평거리(km) → 안개 윗면의 고도각(°): 앞산 너머 골짜기와 산괴 발치에 고이도록 짠 설계값
MIST_EL = np.array([(.0, .0), (.55, .55), (1.0, .62), (1.3, .80), (1.6, 2.2), (2.0, 3.15), (2.6, 3.30), (3.2, 3.35), (3.9, 4.2), (4.6, 4.75), (5.2, 4.70), (6.0, 4.3), (7.0, 3.9), (9.5, 3.4)])
MIST_D = np.array([(.0, .0), (.5, .0), (.62, .55), (1.1, .45), (1.35, .06), (1.75, 1.0), (2.5, 1.15), (3.4, .85), (4.2, 1.25), (5.2, 1.0), (6.2, .8), (9.5, .6)])


def mist_maps():
    """16 m 격자의 안개 지도: 윗면 높이, 밀도, 부드러움, 달·해 그림자 높이, 산허리 띠의 높이와 밀도."""
    h = T.terrain4()['h'][2::4, 2::4]; dx = 16.; X, Y = T.grid(16); R = np.hypot(X, Y); az = np.degrees(np.arctan2(X, Y)); vf = gaussian_filter(minimum_filter(h, 27), 12); n1 = noise(X, Y, 0, 1/2100, 3, seed=701); n2 = noise(X, Y, 3, 1/760, 4, seed=702); n3 = noise(X, Y, 9, 1/1500, 4, seed=703)
    E = np.interp(R/1000, *MIST_EL.T)*(1+.22*n1+.16*n2); win = np.exp(-((az+10.5)/7.5)**2); E = E*(1-.46*win*smooth(1500, 2600, R)); lift = np.interp(az, [-110, -60, -38, -22, -3, 9, 14, 24, 30, 37, 46, 60, 110], [1.16, 1.18, 1.16, 1.05, 1., 1., 1.10, 1.22, 1.16, 1.20, 1.26, 1.20, 1.16]); E = E*lerp(1, lift, smooth(1500, 2000, R)*smooth(5200, 4000, R)); top = R*np.tan(np.radians(E)); far = smooth(1250, 1700, R); n4 = noise(X, Y, 21, 1/430, 4, seed=704); pool = smooth(-.10, .42, n4); top = np.where(R < 1250, 3+R*.0035+R*.017*pool*smooth(520, 800, R), lerp(3+R*.0035+R*.017*pool, top, far)); top = np.minimum(top, vf+125+R*.034+60*n2); top = np.maximum(top, np.minimum(vf+26+R*.004, 60+R*.02)*far); top = gaussian_filter(top, 2.5)
    d = 1/620*np.interp(R/1000, *MIST_D.T)*lerp(.35+2.6*pool, .35+1.25*smooth(-.40, .45, n3+.5*n2), far)*(1-.62*win*smooth(1400, 2200, R)); soft = np.where(R < 1250, 6., 9+R*.0150*(1+.4*n1)); soft = gaussian_filter(soft, 3)
    # 산허리 띠: 산괴 앞에 길게 걸리는 얇은 구름 자락
    zb = np.interp(az, [-110, -62, -40, -24, -10, 8, 20, 31, 44, 58, 80, 110], [430, 470, 440, 430, 330, 420, 450, 470, 535, 440, 460, 430])+34*n1+16*n2; band = smooth(4300, 4900, R)*smooth(7600, 6400, R); db = 1/900*band*np.interp(az, [-110, -24, -16, -5, 4, 20, 110], [1., 1., .25, .25, .8, 1., 1.])
    S1 = shadow_h(h, dx, *MOON_DIR, 4000); S2 = shadow_h(h, dx, *SUN_DIR, 9000); return dict(top=F32(top), dm=F32(d), soft=F32(soft), S1=S1, S2=S2, zb=F32(zb), db=F32(db))


def fog_volume(m, a0, a1, e0, e1, na, ne, nt=132):
    az = np.radians(np.linspace(a0, a1, na)); el = np.radians(np.linspace(e1, e0, ne)); t = np.geomspace(90, 9400, nt); return fog(m['top'], m['dm'], m['soft'], m['S1'], m['S2'], 16., T.X0+8, T.Y0+8, T.CAMZ, az, el, t, nf=1/520, namp=2.0, seed=71, zb=m['zb'], db=m['db'], thb=24.), t


# ───────────────────────── 더 먼 산줄기(12~17 km): 본 지형 밖이라 따로 침식시켜 numpy 로 그린다 ─────────────────────────
FAR = dict(x0=-17000., y0=-4000., dx=40., nx=850, ny=560)
FAR_RIDGES = [(2600, [(-112, 12.6, 5.2), (-96, 13.2, 4.7), (-80, 12.4, 5.5), (-64, 13.0, 4.9), (-50, 12.2, 5.6), (-37, 12.8, 5.3), (-27, 12.2, 5.7), (-20, 12.9, 5.1), (-15, 13.2, 4.5), (-10.5, 13.6, 4.25), (-6, 13.0, 4.6), (-1, 12.3, 5.4), (5, 12.8, 5.5), (11, 12.2, 5.1), (17, 12.7, 5.7), (24, 12.1, 6.0), (31, 12.8, 5.6), (37.5, 12.2, 6.1), (45, 13.0, 5.6), (54, 12.3, 5.7), (66, 13.0, 5.0), (80, 12.4, 5.5), (96, 13.1, 4.8), (112, 12.6, 5.2)])]


def far_terrain():
    f = FAR; dx = f['dx']; X, Y = np.meshgrid(f['x0']+(np.arange(f['nx'])+.5)*dx, f['y0']+(np.arange(f['ny'])+.5)*dx); X, Y = F32(X), F32(Y); w1 = noise(X, Y, 0, 1/3200, 4, seed=205)*800; w2 = noise(X, Y, 3, 1/3200, 4, seed=206)*800; E = np.zeros_like(X)
    for W, nodes in FAR_RIDGES: q = T.dense(nodes); hz = np.tan(np.radians(q[:, 2]))*q[:, 1]*1000; d, h = T.polyline(X+w1, Y+w2, list(zip(T.pol(q[:, 0], q[:, 1]*1000), hz))); E = np.maximum(E, h*np.clip(1-d/W, 0, 1)**1.1)
    fix = E < 25; h = np.where(fix, 60., E*.35+noise(X, Y, 0, 1/700, 5, seed=212)*30); K = np.exp(.5*noise(X, Y, 1, 1/1300, 6, gain=.62, seed=211)); U = .2+E*.0105; Et = T.envelope(E, dx, 1100, 700)
    for k in range(9):
        h, A = spl(h, U*(1+.5*noise(X, Y, k*.2, 1/1400, 5, gain=.6, seed=220)), K, .95+.3*noise(X, Y, 2, 1/900, 4, seed=213), fix, dx, m=.24, dt=8., iters=14, D=.4, seed=k); h = np.where(fix, 60., h)
        if k < 8: U = np.clip(U*np.clip((Et+4)/(T.envelope(h, dx, 1100, 700)+4), .6, 1.7)**.8, .05, 60)
    # 20 m 격자로 한 번 더 깎아 가지 친 골짜기를 또렷하게
    from scipy.ndimage import zoom
    up = lambda a, k, o=1: F32(zoom(a, k, order=o, mode='nearest', grid_mode=True)); h, U, K, fix = up(h, 2, 3), up(U, 2), up(K, 2), up(F32(fix), 2) > .5; h = np.where(fix, 60., h); n2 = noise(up(X, 2), up(Y, 2), 4, 1/260, 5, gain=.62, seed=214); K = K*np.exp(.7*n2)
    for k in range(3): h, A = spl(F32(h), F32(U), F32(K), F32(1.05+.3*n2), fix, dx/2, m=.24, dt=6., iters=12, D=.16, seed=20+k); h = np.where(fix, 60., h)
    k = 4; h = up(h, 2, 3); X, Y = np.meshgrid(f['x0']+(np.arange(f['nx']*k)+.5)*dx/k, f['y0']+(np.arange(f['ny']*k)+.5)*dx/k); X, Y = F32(X), F32(Y); act = smooth(80, 240, h); h = h+act*(noise(X, Y, 0, 1/150, 6, gain=.66, mode='ridged', seed=231)*11+noise(X, Y, 5, 1/45, 3, gain=.6, seed=232)*3.2); return dict(h=F32(h))


def far_pixels(a0, a1, e0, e1, w, h, K, mode):
    """먼 산줄기의 (색, 커버리지). 본 지형이 비는 하늘 쪽 화소에만 쓰인다."""
    f = FAR; H = cached('far', src_hash(far_terrain, FAR, FAR_RIDGES, T.dense, T.polyline), far_terrain)['h']; dx = f['dx']/4; da = np.radians((a1-a0)/w); de = np.radians((e1-e0)/h); D = hf_pano(H, dx, f['x0']+dx/2, f['y0']+dx/2, T.CAMZ, np.radians(a0), da, w, np.radians(e1), de, h, r0=9000, r1=17500, ks=9e-4); a = np.radians(a0)+(np.arange(w)+.5)*da; x = np.sin(a)*D; y = np.cos(a)*D; gx = (x-f['x0'])/dx-.5; gy = (y-f['y0'])/dx-.5; hy, hx = np.gradient(H, dx); n = np.stack([-sample(hx, gx, gy, False), -sample(hy, gx, gy, False), np.ones_like(x)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); z = sample(H, gx, gy, False)
    L = lambda az, el: np.clip(n@np.array(LY.azel(az, el), np.float32), 0, 1)[..., None]; snow = smooth(.50, .80, n[..., 2]+.10*noise(x, y, z, 1/60, 5, gain=.7, seed=241)); wood = smooth(-.10, .30, .8*noise(x, y, 0, 1/17, 3, gain=.8, seed=242)+.55*noise(x, y, 0, 1/500, 4, seed=243)+.26*smooth(900, 480, z)-.05); snow = (snow*(1-.80*wood))[..., None]; alb = lerp(np.array([.075, .075, .078]), np.array([.80, .84, .88]), snow)/np.pi
    c = alb*(L(*MOON_DIR)*K['moon']+L(-18, 27)*K['rim']+K['sky']*(.5+.5*n[..., 2:3])) if mode == 'moon' else alb*(L(*SUN_DIR)*K['sun']+K['sky']*(.5+.5*n[..., 2:3])+K['glow']*L(100, 26)*.8)
    cov = (D > 0).astype(np.float32); r = np.where(D > 0, D, 1e5); return F32(c), cov, r, z


# ───────────────────────── 색 ─────────────────────────
def angdist(az, el, a0, e0): a, e = np.radians(az), np.radians(el); c, f = np.radians(a0), np.radians(e0); return np.degrees(np.arccos(np.clip(np.sin(e)*np.sin(f)+np.cos(e)*np.cos(f)*np.cos(a-c), -1, 1)))


LOOK = dict(
    moon=dict(moon=np.array([.58, .94, 1.74]), rim=np.array([.42, .69, 1.28]), sky=np.array([.042, .067, .232]), stage=.66, plain=.42, farhz=np.array([.90, 1.0, 1.17], np.float32), lamp=np.array([1., .50, .16])*.95, lampcore=1., haze=np.array([.0205, .0400, .0880]), sh=1/15500., air=.86, airmix=.7, farx=1.1, mist_key=np.array([.140, .240, .475])*.56, mist_amb=np.array([.028, .056, .140])*.80, knee=(.42, .62), con=(1.13, .07)),
    dawn=dict(sun=np.array([1.0, .435, .235])*5.9, sky=np.array([.158, .172, .455])*1.0, stage=.86, plain=.70, farhz=np.array([1., 1., 1.], np.float32), glow=np.array([.38, .15, .20])*1.0, lamp=np.array([1., .50, .16])*.45, lampcore=.7, haze=np.array([.400, .255, .325]), sh=1/21000., air=.62, airmix=.6, farx=.7, mist_key=np.array([1.0, .53, .39])*1.0, mist_amb=np.array([.215, .150, .285])*.95, knee=(.55, 1.0), con=(1.06, .20)))


def curve(c, K):
    """대비(축을 중심으로 한 거듭제곱) + 하이라이트 무릎."""
    p, m = K['con']; c = np.maximum(c, 0); l = (c@np.array([.2126, .7152, .0722], np.float32))[..., None]+1e-6; c = c*(l/m)**(p-1); k, lim = K['knee']; return F32(np.where(c < k, c, k+(lim-k)*(1-np.exp(-(c-k)/(lim-k)))))


def halo(o, K, ds=2):
    """등불 창의 번짐: 안개 속에서 따뜻하게 퍼진다."""
    L = o['lamp'].astype(np.float32); w = (o['mat'] == 3)[..., None]*L
    if L.max() <= 0: return 0.
    g = sum(k*gaussian_filter(w, (s*ds, s*ds, 0)) for s, k in ((1.0, 1.1), (3.2, 1.7), (9., 2.6), (24., 2.4))); return w*np.array([.95, .74, .36], np.float32)*K['lampcore']+g*K['lamp']


def airlight(A, E, K, mode):
    """산을 물들이는 공기빛 = 그 방위 지평선 하늘빛(실시간 하늘 식, 달무리 포함)과 기본 색의 혼합."""
    import matte_check as Q
    w = A.shape[1]; a = np.radians(A[:1, ::max(1, w//200)]); out = 0
    for el, k in ((2.6, .5), (4.2, .5)): e = np.radians(el); d = np.stack([np.sin(a)*np.cos(e), np.cos(a)*np.cos(e), np.full_like(a, np.sin(e))], -1); out = out+k*sum(Q.sky(np.degrees(a), np.full_like(a, el), d, mode, stars=False, moon=np.zeros((4, 4, 4), np.float32), at=p) for p in Q.MOON_PATH)/len(Q.MOON_PATH)
    x = np.linspace(0, 1, out.shape[1]); q = np.stack([np.interp(np.linspace(0, 1, w), x, out[0, :, i]) for i in range(3)], -1)[None]; return F32(lerp(K['haze'], q*K['air'], K['airmix']))


def aerial(c, r, z, hz, K):
    """공기 원근: 멀수록 지평선 하늘빛에 잠긴다."""
    z = np.maximum(z, 1.); Hh = 800.; tau = np.minimum(r, 18000)*K['sh']*(1-np.exp(-z/Hh))/(z/Hh)*(1+K['farx']*smooth(7600, 11500, r)); Th = np.exp(-tau)[..., None]; return c*Th+hz*(1-Th)


LUM = np.array([.2126, .7152, .0722], np.float32)


def compose(o, m, mode, look=None, fx=False):
    """조각 하나의 선형 합성 → (프리멀티 색, 알파[, 효과 몫: 안개·등불·직사 달빛이 화소 밝기에서 차지하는 비율])."""
    K = look or LOOK[mode]; a0, a1, e0, e1 = o['ext']; h, w = o['r'].shape; az = a0+(np.arange(w)+.5)*(a1-a0)/w; el = e1-(np.arange(h)+.5)*(e1-e0)/h; A, E = np.meshgrid(az, el); hit = o['alpha'][..., None].astype(np.float32)
    s = sum(o[k].astype(np.float32)*(K[k]*(lerp(.42, 1.22, smooth(70, 430, o['z']))[..., None] if k == 'sun' else 1)) for k in GROUPS if k in K)/np.maximum(hit, 1e-3)*np.where(o['mat'] == 4, np.where(o['r'] < 4000, 1.9, .8), 1.)[..., None]; r = o['r']; cs = angdist(A, E, 92, 2)[..., None]; ph = .92+sum(1.05*np.exp(-c_/9)+.45*np.exp(-c_/30) for c_ in (angdist(A, E, *p)[..., None] for p in MOON_PATH))/len(MOON_PATH) if mode == 'moon' else .62+1.0*np.exp(-cs/45)
    hz = airlight(A, E, K, mode)
    # 무대 조명: 앞 숲은 한 톤 눌러 뒤 골안개가 빛나게 하고, 발치의 눈벌은 아래로 갈수록 어둡게 가라앉힌다
    s = s*(lerp(K['stage'], 1, smooth(1100, 2300, r))*lerp(K['plain'], 1, smooth(-1.2, 1.5, E+.25*noise(A, E*4, 0, .5, 3, seed=77))))[..., None]; c = np.where(hit > 0, aerial(s, r, o['z'], hz, K), 0); fc, fcov, fr, fz = far_pixels(a0, a1, e0, e1, w, h, K, mode); fc = np.where(fcov[..., None] > 0, aerial(fc, fr, fz, hz*K['farhz'], K), 0); # 가장 먼 능선은 군데군데 안개에 녹아 하늘로 풀린다(수묵의 번짐)
    if fcov.any(): top = np.where(fcov.any(0), fcov.argmax(0), h).astype(np.float32); below = (np.arange(h)[:, None]-gaussian_filter(top, .15*w/(a1-a0), mode='nearest')[None])*(e1-e0)/h; seg = smooth(-.18, .42, noise(F32(az), np.zeros(w, np.float32), 3., 1/7., 3, seed=88))*np.maximum(smooth(-24, -29, az), smooth(14, 18, az)); fcov = fcov*(1-.62*seg[None]*np.exp(-np.abs(np.maximum(below, 0)/.42)**1.3))   # 달이 지나는 길(방위 -23~13)에서는 능선 너머로 달이 비치지 않게 두지 않는다
    fc = gaussian_filter(fc*fcov[..., None], (.8, .8, 0)); fcov = gaussian_filter(fcov, .8)[..., None]; c = c*hit+fc*(1-hit); al = hit+fcov*(1-hit)
    na, ne = max(48, w//6), max(48, h//3); V, t = fog_volume(m, a0, a1, e0, e1, na, ne); lt = np.log(t); fu = (A-a0)/(a1-a0)*(na-1); fv = (e1-E)/(e1-e0)*(ne-1); fw = (np.log(np.clip(r, t[0], t[-1]))-lt[0])/(lt[-1]-lt[0])*(len(t)-1); Tm, I1, I2, Ia = (fog_look(v, fu, fv, fw)[..., None] for v in V)
    mist = (I1 if mode == 'moon' else I2)*K['mist_key']*ph+Ia*K['mist_amb']; out = c*Tm+mist; al = 1-(1-al)*Tm; hl = halo(o, K, max(1, round(w/((a1-a0)/DEG)))); u = curve(out/np.maximum(al, 1e-3), K)+hl; res = (F32(np.clip(u, 0, 1)*al), F32(al[..., 0]))
    if not fx: return res
    lo = np.maximum(out@LUM, 1e-6); key = (o['moon'].astype(np.float32)*K['moon'])@LUM/np.maximum(sum((o[k].astype(np.float32)*K[k])@LUM for k in GROUPS if k in K), 1e-6); direct = key*(aerial(s, r, o['z'], 0., K)@LUM)*hit[..., 0]*Tm[..., 0]/lo; lamp = (np.broadcast_to(hl, u.shape)@LUM)/np.maximum(u@LUM, 1e-6)
    return res+(F32(np.clip(np.stack([mist@LUM/lo, lamp, direct], -1), 0, 1)*al),)


# ───────────────────────── 파노라마 조립 ─────────────────────────
W, H, DEG = 8192, 1024, 200/8192
ROW0 = 430                       # 이보다 위(고도 9.5도 이상)는 하늘뿐이라 렌더하지 않는다
E1 = 20-ROW0*25/1024; E0 = -5.


def slices(n=16, pad=12):
    """(i, 첫 열, 끝 열, 방위0, 방위1): 여유 pad 픽셀을 두고 겹쳐 렌더한다."""
    w = W//n; return [(i, i*w-pad, (i+1)*w+pad, -100+(i*w-pad)*DEG, -100+((i+1)*w+pad)*DEG) for i in range(n)]


def bleed(c, a):
    """직선(straight) 알파용: 능선 밖으로 색을 번지게 해 밉맵·압축에서 테가 생기지 않게 한다. 넓은 번짐은 축소판에서 푼다."""
    from scipy.ndimage import zoom
    k = (a > .5).astype(np.float32); b = np.dstack([c*k[..., None], k]).astype(np.float32); out = np.where(a[..., None] > .02, c, 0).astype(np.float32); done = a > .02
    for q, sg in ((1, 2.), (2, 3.), (8, 3.), (32, 3.), (32, 12.)):
        s = box(b, q) if q > 1 else b; s = np.stack([gaussian_filter(s[..., i], sg, truncate=3) for i in range(4)], -1); s = np.stack([zoom(s[..., i], q, order=1, mode='nearest', grid_mode=True) for i in range(4)], -1) if q > 1 else s; m = ~done & (s[..., 3] > 1e-3); out[m] = s[m][:, :3]/s[m][:, 3:]; done |= m
    if not done.all(): out[~done] = np.median(c[k > 0], 0)
    return out


def assemble(files, S, modes=('moon', 'dawn'), n=16, pad=12, only=None, fx=False):
    """조각들을 합성·축소·겹침 블렌딩해 (모드별 직선 sRGB 색, 알파)를 만든다. fx=True 면 C['fx'] 에 효과 몫(안개·등불·직사광)도 담는다."""
    m = get_mist(); fx = fx and 'moon' in modes; C = {k: np.zeros((H, W+2*pad, 3), np.float32) for k in tuple(modes)+(('fx',) if fx else ())}; Al = np.zeros((H, W+2*pad), np.float32); Wt = np.zeros(W+2*pad, np.float32)
    for (i, c0, c1, a0, a1), f in zip(slices(n, pad), files):
        if only and i not in only: continue
        t = time.time(); o = prepare(f, a0, a1, E0, E1); w = c1-c0; S_ = S[i] if isinstance(S, (list, tuple)) else S; ramp = np.minimum(np.clip((np.arange(w)+.5)/(2*pad), 0, 1), np.clip((w-np.arange(w)-.5)/(2*pad), 0, 1)).astype(np.float32); x0 = c0+pad
        for j, md in enumerate(modes):
            c, al, *f_ = compose(o, m, md, fx=fx and md == 'moon'); c, al = box(c, S_), box(al, S_); C[md][ROW0:, x0:x0+w] += c*ramp[None, :, None]
            if f_: C['fx'][ROW0:, x0:x0+w] += box(f_[0], S_)*ramp[None, :, None]
            if j == 0: Al[ROW0:, x0:x0+w] += al*ramp
        Wt[x0:x0+w] += ramp; print(f'  합성 {i} {time.time()-t:.1f}s', flush=True)
    q = 1/np.maximum(Wt, 1e-6); Al = np.clip(Al*q, 0, 1)[:, pad:-pad]; out = {}
    for md in modes: c = (C[md]*q[None, :, None])[:, pad:-pad]/np.maximum(Al, 1e-3)[..., None]; out[md] = to_srgb(np.clip(bleed(c, Al), 0, 1))
    if fx: out['fx'] = np.clip((C['fx']*q[None, :, None])[:, pad:-pad]/np.maximum(Al, 1e-3)[..., None], 0, 1)*smooth(.02, .2, Al)[..., None]
    return out, Al


def write_webp(path, a, q=92, seed=0):
    from PIL import Image
    r = np.random.default_rng(seed); im = np.clip(np.rint(np.asarray(a, np.float32)*255+(r.random(a.shape, np.float32)-.5)*.9), 0, 255).astype(np.uint8); Image.fromarray(im).save(path, quality=q, method=6); print(os.path.basename(path), im.shape, os.path.getsize(path)//1024, 'KB', flush=True)


def box(a, k): h, w = a.shape[:2]; return a[:h//k*k, :w//k*k].reshape(h//k, k, w//k, k, *a.shape[2:]).mean((1, 3))


def get_mist(): return cached('mist', src_hash(mist_maps, MIST_EL, MOON_DIR, SUN_DIR, MIST_D, C_SRC[C_SRC.index('광원 그림자'):])+T_key(), mist_maps)


def quicklook(src, dst, a0, a1, e0, e1, look=None, ds=1, modes=('moon', 'dawn')):
    import matte_check as Q
    o = prepare(src, a0, a1, e0, e1); m = get_mist(); h, w = (n//ds for n in o['r'].shape); A, E = np.meshgrid(a0+(np.arange(w)+.5)*(a1-a0)/w, e1-(np.arange(h)+.5)*(e1-e0)/h); a, e = np.radians(A), np.radians(E); d = np.stack([np.sin(a)*np.cos(e), np.cos(a)*np.cos(e), np.sin(e)], -1)
    for mode in modes: t = time.time(); c, al = compose(o, m, mode, look and look[mode]); c, al = box(c, ds), box(al, ds); bg = Q.sky(A, E, d, mode, stars=False); save(dst.replace('.png', f'_{mode}.png'), Q.film(F32(c+bg*(1-al[..., None])), bloom=0)); print(mode, round(time.time()-t, 1), 's', flush=True)


def T_key(): return src_hash(T.detail, T.scarp, T.add_domes, T.add_towers, T.DOMES, T.WALL, T.FAR_SCALE, T.HERMIT, T.FALLS, T.design, T.base_terrain, T.rock_fields, T.GRANITE, T.RIDGES, T.HILLS, T.RIVERS)[:6]
