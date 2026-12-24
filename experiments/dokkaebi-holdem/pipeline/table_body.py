"""십이각호족반의 몸체: 운각(구름 새김 치마판) · 호족(범다리) · 족대 · 상판 밑 몰딩.
부조는 mm 단위 높이장으로 그리고, 같은 높이장에서 노멀·때·모서리 마모(주칠 비침)를 뽑는다. 텍스처는 2048² 한 장(tab_body)."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt as edt
import cairo
import kit as K, layout as L
from table_art import *
from table_rim import Field
import table_rim as R
from table_geo import poly_r, MM

ATL, PX = 2048, 3.5                      # 아틀라스 한 변(px), px/mm
REG = {'apron': (0, 0, 582.86, 130.), 'leg': (0, 468, 352., 130.), 'ring': (0, 936, 412., 142.), 'sof': (0, 1446, 440., 150.)}   # (x px, y px, 가로 mm, 세로 mm)
A_AP, Z_AP, T15 = 724., 322., math.tan(math.radians(15)); LP = 2*A_AP*T15; SM = 1.5*LP      # 운각: 앞면 변심거리, 윗변 높이, 한 변 길이, 반 폭(다리~다리 중간)


def uv_of(reg, X, Y): x0, y0, w, h = REG[reg]; return np.stack([(x0+np.asarray(X, float)*PX)/ATL, 1-(y0+np.asarray(Y, float)*PX)/ATL], -1)


# ───────────────────────── 운각 외곽선 ─────────────────────────
SEGS = [[(0, 93), (5, 85.5), (13, 82), (21, 78), (26, 70), (27.5, 60.5)],
        [(27.5, 60.5), (34, 54.5), (50, 49.5), (80, 47), (112, 47.5), (140, 51.5), (158, 58), (168, 67)],
        [(168, 67), (172, 61.5), (180, 60), (188, 63.5), (194.3, 72)],
        [(194.3, 72), (200.6, 63.5), (208.6, 60), (216.6, 61.5), (220.6, 67)],
        [(220.6, 67), (230, 58.5), (250, 51.5), (292, 47.5), (330, 48), (352, 52), (365, 60)],
        [(365, 60), (371, 56), (384, 55), (396, 58), (404, 66)],
        [(404, 66), (415, 59.5), (436, 57), (462, 60), (488, 69), (508, 83), (522, 98), (534, 112), (550, 114), (582.86, 114)]]
CONT = np.vstack([cr(np.array(s, float), 60)[(0 if i == 0 else 1):] for i, s in enumerate(SEGS)])
def depth(s): return np.interp(np.abs(s), CONT[:, 0], CONT[:, 1])


def relief(w, h, polys_fn, ss=1):
    """조각들을 그려 (조각 마스크, 새김선) 을 mm 좌표 화판(PX)으로 돌려준다. y 는 아래로."""
    cv = Canvas(int(round(w*PX)), int(round(h*PX)), lambda p: np.asarray(p, float)*PX, 5); polys_fn(cv); return cv.arr('pearl').astype(np.float32)/255, cv.arr('eng').astype(np.float32)/255


def pillow(m, w, thr=.5): d = edt(m > thr)/PX; return np.sqrt(np.clip(1-(1-np.clip(d/w, 0, 1))**2, 0, 1)).astype(np.float32)
flip = lambda pcs: [p.xf(np.diag([1., -1.]), np.zeros(2)) for p in pcs]


def carve_apron():
    """운각 부조 높이(mm)와 바탕 마스크: 가운데 여의구름에서 양쪽 다리로 흘러가는 구름당초."""
    x0, y0, w, h = REG['apron']; W, H = int(round(w*PX)), int(round(h*PX)); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); s, y = (X+.5)/PX, (Y+.5)/PX; rng = np.random.default_rng(14)
    ins = y < depth(s); d = edt(ins, sampling=1/PX).astype(np.float32); out = edt(~ins, sampling=1/PX).astype(np.float32); fieldm = ins & (d > 9.0) & (y > 8.2) & (s < 545)
    xs = np.linspace(0, 540, 260); F = Field(np.vstack([[(-3., 9.2)], np.stack([np.r_[-3, xs], np.r_[depth(0)-9.6, depth(xs)-9.6]], -1), [(540, 9.2)]]), rng, 1.); back, front = [], []
    def st(q, w0=3.7, w1=2.7, tip=0., mark=True):
        q = resample(q, 1.); front.append(stem(q, w0, w1, seg=999, rng=rng, gap=.75))
        if tip: front.append(ball(q[-1], tip, gap=.7)); F.block([ellipse(q[-1], tip)])
        F.add([stem(q, 1.5, 1.3, seg=999, rng=rng, gap=0)], q, 0.); F.out.clear()
    mid = lambda t: (depth(t)-.6)/2; hh = lambda t: (depth(t)-18.8)/2
    def run(sa, sb, n, sg=1, amp=(3.0, 3.0)):
        """달리는 덩굴: 물결 줄기와 마디마다 안으로 말리는 소용돌이."""
        h = (sb-sa)/n; t = np.linspace(sa, sb, 60*n); k = np.minimum(((t-sa)/h).astype(int), n-1); am = np.maximum(hh(t)-np.interp(t, [sa, sb], amp), 3.); wv = np.stack([t, mid(t)-sg*np.where(k % 2 == 0, 1, -1)*am*np.abs(np.sin(np.pi*(t-sa)/h))], -1); st(wv)
        for i in range(n):
            g = sg*(1 if i % 2 == 0 else -1); c = np.array([sa+h*(i+.545), 0]); A = max(hh(c[0])-3., 3.); c[1] = mid(c[0])+g*A*.20; f = np.linspace(0, 1, 90); ph = math.pi*1.02+TAU*1.30*f; rx, ry = h*.385*(1-.80*f**.85), A*.86*(1-.80*f**.85); q = np.stack([c[0]+rx*np.cos(ph), c[1]+g*ry*np.sin(ph)], -1); q[:12] += (np.array([sa+h*(i+.02), mid(sa+h*i)])-q[0])*np.linspace(1, 0, 12)[:, None]**1.6; st(q, 3.3, 2.3, 2.7)
    run(26, 176, 5); run(212, 372, 5, -1); run(400, 512, 3)
    st(cr(np.array([(508, 45), (520, 40), (530, 52), (530, 70), (522, 78), (516, 70)], float), 90), 3.4, 2.4, 2.8)
    cl = lambda S, at, m=False: place(flip(cloud(S, rng, 0)), at, 0, 1, m)
    for S, at in ((25, (0, 53.5)), (15.5, (194.3, 41.5)), (13.5, (386, 35))): c = cl(S, at); front.extend(c); F.block([q for p in c for q in p.polys])
    F.leaves(rmin=2.9, rmax=8.2, n=120, clear=.75); back = [p for p in F.out]
    m, e = relief(w, h, lambda cv: cv.draw(back+front)); m = np.where(fieldm, m, 0)
    H_ = 3.1*pillow(m, 2.7)-.8*gf(e, .5)*(m > .5); roll = np.clip((d-1.2)/6.0, 0, 1); H_ = np.where(ins & (d < 7.6), 2.9*np.sqrt(np.clip(1-(2*roll-1)**2, 0, 1)), H_); H_ = np.where(ins & (d < 1.2), .2, H_)
    top = np.clip((7.6-y)/2.6, 0, 1); H_ = np.maximum(H_, np.where(ins & (d > 7), 2.2*np.sqrt(np.clip(1-(1-top)**2, 0, 1)), 0)); H_[~ins] = 0
    ground = (gf(fieldm.astype(np.float32), 1.2)*(1-gf((m > .5).astype(np.float32), .8))); edge = np.exp(-(np.where(ins, d, out)/1.5)**2)
    gild = np.clip(m*1.15-.10, 0, 1)*fieldm+np.exp(-((d-8.35)/.62)**4)*ins*(y > 9.0)*(s < 548)      # 도드라진 덩굴의 묵은 금칠, 테두리 안쪽의 가는 금선
    return H_.astype(np.float32), ground, edge, np.clip(gild, 0, 1).astype(np.float32)


# ───────────────────────── 범다리 ─────────────────────────
NS = 47
_f = np.array([(747, 332), (757, 317), (772, 299), (782.5, 272), (781, 240), (769, 200), (752, 157), (740.5, 116), (739, 88), (747, 64), (763, 46), (783, 37.5), (794, 34), (795, 29), (790, 25.5)], float)      # 앞 능선 (r,z)
_b = np.array([(700, 332), (704, 312), (708, 292), (712, 264), (714, 236), (712, 200), (706, 157), (701, 116), (699, 88), (701, 66), (704, 50), (708, 38), (712, 31), (714, 28), (716, 25.5)], float)
_w = np.array([50, 50.5, 50, 47.5, 41.5, 33, 27, 24.5, 25, 28, 32.5, 36, 35.5, 33, 30.], float)
_t = np.linspace(0, 1, len(_f)); TAUS = np.interp(np.linspace(0, 1, NS), np.linspace(0, 1, 9), [0, .10, .22, .36, .52, .66, .78, .90, 1.0])
NN = (len(_f)-1)*64+1
def _cv(a): return cr(a, NN-1)
_F, _B = _cv(_f), _cv(_b); _tt = np.linspace(0, 1, NN); _W = _cv(np.stack([_t*100, _w], -1))[:, 1]
# 공통 매개변수: cr 은 구간마다 고르게 나누므로 세 곡선의 색인이 맞는다
LEG_S = np.r_[0, np.cumsum(np.hypot(*np.diff(_F, axis=0).T))]      # 앞 능선 길이
XN = np.array([0, .13, .24, .31, .345, .38, .47, .60, .74, .86, .945, 1.])


def leg_section(k):
    """k(0..NN-1) 단면의 반쪽 점들: (x, a, Y둘레) mm. a 는 앞→뒤 깊이."""
    w = _W[k]; Dp = float(np.hypot(*(_B[k]-_F[k]))); t = _tt[k]; be = math.radians(np.interp(t, [0, .3, .55, .8, 1], [15, 17, 25, 22, 14])); r = 5.
    x = XN*(w-r*.6); a = x*math.tan(be); e = K.smooth(.74, .90, t); c = .69*w; lobe = np.where(x < .345*w, np.sqrt(np.clip(1-(x/(.36*w))**2, 0, 1)), np.sqrt(np.clip(1-((x-c)/(.345*w))**2, 0, 1))*.86); a = a-e*(7.5*lobe-3.2)
    af = a[-1]; pts = np.c_[x, a]; side = np.array([[w, af+r*.9], [w*.985, af+(Dp-af)*.42], [w*.90, af+(Dp-af)*.74], [w*.72, Dp-2.4], [w*.52, Dp], [0, Dp]]); P = np.vstack([pts, side]); return np.c_[P, np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]]


def carve_leg():
    """다리 부조: 어깨의 여의구름, 무릎 아래로 흐르는 범 줄무늬, 모서리 구슬선, 발가락 골."""
    x0, y0, w, h = REG['leg']; W, H = int(round(w*PX)), int(round(h*PX)); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); s, y = (X+.5)/PX, (Y+.5)/PX; rng = np.random.default_rng(4)
    ks = np.arange(0, NN, 8); fw = np.array([leg_section(k)[len(XN)-1, 2] for k in ks]); edge = np.interp(s[0], LEG_S[ks], fw); E = edge[None]-y     # 앞면 모서리까지
    P = []; rot = lambda pcs, at, S=1: place(pcs, at, -math.pi/2, S)
    P += [p.xf(np.array([[0, -1.], [1, 0]]), np.array([84., 0])) for p in cloud(31, rng, 0)]                                   # 머리가 위(−X)로
    def strip(x1, y1, L_, W_, b): sp = np.array([(x1, y1), (x1+L_*.28, y1+b*.55), (x1+L_*.64, y1+b), (x1+L_, y1+b*.72)], float); q = cr(sp, 60); t = np.linspace(0, 1, len(q)); P.append(Piece([ribbon(q, W_*np.sin(np.pi*np.clip(t, .02, 1)**.72)**.8+.2)], gap=.8, shard=0, eng=[]))
    for i, (x1, L_, W_, o) in enumerate(((104, 62, 8.6, 1), (133, 60, 7.0, 1), (162, 58, 6.0, 1), (192, 50, 5.0, 1))):
        strip(x1, 5.5, L_, W_, 11.5-i*1.7); 
        if i < 2: strip(x1-14, 22.5-i*5, 44-i*6, 5.8-i, 5.5-i)
    q = cr(np.array([(20, 34), (30, 40), (44, 38), (50, 28), (43, 20), (35, 23)], float), 60); P += [stem(q, 4.0, 2.6, seg=999, rng=rng, gap=.8), ball(q[-1], 3.6, gap=.8)]
    m, e = relief(w, h, lambda cv: cv.draw(P)); fm = (E > 7.2) & (s > 8); m = np.where(fm, m, 0); H_ = 2.6*pillow(m, 3.8)-.7*gf(e, .5)*(m > .5)
    rl = np.clip((E-1.)/5.4, 0, 1); on = (E > 1.) & (E < 6.4); H_ = np.where(on, 2.1*np.sqrt(np.clip(1-(2*rl-1)**2, 0, 1)), H_)
    # 발가락 골과 발톱
    tt = np.interp(s[0], LEG_S, _tt); ww = np.interp(s[0], LEG_S, _W); ft = K.smooth(.76, .90, tt)[None]; yn = y/ww[None]; H_ = H_-ft*2.6*np.exp(-((yn-.37)/.045)**2); H_ = np.where((ft > .02) & (E < 7), H_*(1-ft), H_)
    ground = gf((fm & (m < .5) & (s < 252)).astype(np.float32), 1.0)*(1-K.smooth(205, 252, s)); ed = np.exp(-(E/1.8)**2)+np.exp(-(y/1.6)**2)*(1-gf((m > .5).astype(np.float32), 2))*.8; gild = np.clip(m*1.15-.10, 0, 1)*fm+np.exp(-((E-7.15)/.6)**4)*(s > 8)*(1-K.smooth(262, 300, s)); return H_.astype(np.float32), ground, ed, np.clip(gild, 0, 1).astype(np.float32)


# ───────────────────────── 족대 · 몰딩 ─────────────────────────
RING = np.array([(716, 0), (716, 21), (717.5, 25.5), (721.5, 28), (750, 28), (757, 28), (761, 26.6), (763.5, 23.4), (766.5, 21.6), (770.5, 19.6), (772, 16), (772, 5), (770.6, 1.4), (768, 0)], float)      # 안 → 위 → 밖 (변심거리, 높이)
SOF = np.array([(805.4, 341), (802, 340.2), (752, 339.4), (747, 338.4), (742.5, 335.4), (739.6, 331.4), (738.4, 328.6), (740.6, 326.6), (741.2, 324), (739.4, 321.4), (735.5, 320), (724, 320), (708, 320)], float)
arc = lambda P: np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
RING_S, SOF_S = arc(RING), arc(SOF)


def carve_ring():
    x0, y0, w, h = REG['ring']; W, H = int(round(w*PX)), int(round(h*PX)); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); s, y = (X+.5)/PX-w/2, (Y+.5)/PX; f = lambda i: RING_S[i]
    H_ = np.zeros_like(s); g = lambda c, wd, a: a*np.exp(-((y-c)/wd)**2); mid = (f(10)+f(11))/2; H_ -= g(f(11)-2.6, .55, .5); H_ -= g(f(4)-1, .5, .45)
    ed = np.zeros_like(s)
    for i, k in ((2, .7), (3, .5), (6, 1.), (7, .8), (9, .9), (10, 1.), (12, 1.2)): ed += k*np.exp(-((y-f(i))/1.7)**2)
    ed += .5*np.exp(-((np.abs(s)-w/2+3)/3.)**2)*(y > f(5)); gild = np.exp(-((y-f(11)+2.6)/.62)**4); return H_.astype(np.float32), np.zeros_like(s), ed, gild.astype(np.float32)


def carve_sof():
    x0, y0, w, h = REG['sof']; W, H = int(round(w*PX)), int(round(h*PX)); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); s, y = (X+.5)/PX-w/2, (Y+.5)/PX; f = lambda i: SOF_S[i]
    c0, c1 = f(6), f(9); n = 64; pit = (w-8.)/n; u = ((s/pit)+.5) % 1-.5; yc = (c0+c1)/2; r = np.hypot(u*pit, (y-yc)*1.0)/(pit*.47); H_ = np.where((y > c0-1) & (y < c1+1), 2.2*np.sqrt(np.clip(1-r*r, 0, 1))-1.1, 0)      # 구슬띠
    ed = .8*np.exp(-((y-f(3))/2)**2)+.7*np.clip(1-r, 0, 1)*(np.abs(y-yc) < 4)*1.6; gild = np.clip((1-r)*5, 0, 1)*(np.abs(y-yc) < 4); return H_.astype(np.float32), np.exp(-((y-f(5))/3.2)**2)*.8, ed, gild.astype(np.float32)


def make_body(*paths):
    """[col, nrm, orm] 아틀라스."""
    Hh = np.zeros((ATL, ATL), np.float32); G = Hh.copy(); E = Hh.copy(); GD = Hh.copy(); M = np.zeros((ATL, ATL), bool)
    for k, fn in (('apron', carve_apron), ('leg', carve_leg), ('ring', carve_ring), ('sof', carve_sof)):
        h, g, e, gd = fn(); x0, y0 = REG[k][:2]; a, b = h.shape; b = min(b, ATL-x0); a = min(a, ATL-y0); sl = (slice(y0, y0+a), slice(x0, x0+b)); Hh[sl], G[sl], E[sl], GD[sl], M[sl] = h[:a, :b], g[:a, :b], e[:a, :b], gd[:a, :b], True
    n1 = K.fbm(ATL, ATL, 9, 9, 6, seed=31).astype(np.float32); n2 = K.fbm(ATL, ATL, 60, 60, 4, seed=32).astype(np.float32); n3 = K.fbm(ATL, ATL, 5, 90, 4, seed=33).astype(np.float32)
    f1, f2, idc = K.worley(ATL, ATL, 230, 230, 9); st = K.smooth(.55, .15, f1).astype(np.float32)                                  # 바탕의 어자문(점 새김)
    Hh += G*(-.35*st); h = Hh+.05*n2+.10*n1
    cav = np.clip((gf(Hh, 2.4*PX)-Hh)/1.5, 0, 1); con = np.clip((Hh-gf(Hh, 1.5*PX))/.85, 0, 1); ao = np.clip(1-.62*cav-.22*np.clip((gf(Hh, 7*PX)-Hh)/2.2, 0, 1), .2, 1)
    wn = np.clip(.5+.75*n1+.45*n2, 0, 1); pt = np.clip(.5+1.5*K.fbm(ATL, ATL, 13, 13, 3, seed=35).astype(np.float32)+.35*n2, 0, 1); wear = np.clip(K.smooth(.72, 1.18, con*.60+wn*.62)*.9+K.smooth(.74, 1.20, np.clip(E, 0, 1.2)*.60+pt*.62), 0, 1)*(1-.8*G)
    lac = np.array([.0300, .0165, .0110], np.float32)*(1+.32*n1+.16*n3)[..., None]; cin = np.array([.205, .0285, .0135], np.float32)*(1+.25*n2+.2*n1)[..., None]; deep = np.array([.300, .060, .026], np.float32)
    soot = np.clip(gf(np.clip(Hh, 0, 3), 1.6*PX)/1.5, 0, 1)[..., None]; c = lac*(1-.92*G[..., None])+cin*(.80-.46*soot)*(.92*G[..., None]); w1 = K.smooth(.10, .62, wear)[..., None]; c = c*(1-w1*.62)+cin*w1*.62; w2 = K.smooth(.80, 1.0, wear)[..., None]*K.smooth(-.05, .35, n2)[..., None]; c = c*(1-.35*w2)+deep*.35*w2
    dust = np.clip(cav*1.2, 0, 1)*.5; c = c*(1-dust[..., None]*.75)+np.array([.030, .021, .014], np.float32)*dust[..., None]*.35
    ro = .20+.07*np.clip(n1+.3, 0, 1)+.05*n2; ro = ro*(1-G*.85)+.52*G*.85; ro = ro+(.42-ro)*w1[..., 0]*.8+.16*dust
    # 금칠: 손이 자주 닿는 볼록한 곳부터 벗겨져 옻과 주칠이 비치고, 골에는 때가 남는다
    n4 = K.fbm(ATL, ATL, 26, 26, 5, seed=36).astype(np.float32); rub = K.smooth(.30, .62, .5+.95*n4+.35*n2-.20*con); gc = GD*(1-.88*rub); gold = np.array([.86, .555, .200], np.float32)*(1+.16*n2+.14*n4)[..., None]*(1-.50*np.clip(cav*1.3, 0, 1))[..., None]
    c = c*(1-gc[..., None])+gold*gc[..., None]; ro = ro*(1-gc)+(.33+.10*n2+.08*np.clip(n4, 0, 1)+.12*cav)*gc
    K.save_png(paths[0], K.to_srgb(c)); K.save_png(paths[1], K.normal_map(h, PX, wrap=False)); K.save_png(paths[2], K.orm(ao, ro, gc))


# ───────────────────────── 메시 ─────────────────────────
def P12(phi, A, z, rho=14.):
    """정십이각 고리 위의 점. phi: 방위(rad, 배열), A: 변심거리, z: 높이(mm)."""
    phi, A, z = np.broadcast_arrays(np.asarray(phi, float), np.asarray(A, float), np.asarray(z, float)); a = (phi+R.HALF) % (2*R.HALF)-R.HALF; r = poly_r(a, A, np.minimum(rho, A*.5)); return np.stack([r*np.cos(phi), r*np.sin(phi), z], -1)*MM


def bulge(y): return 9.5*np.sin(np.clip(y/118., 0, 1)*math.pi*.62)


def build_body(mat):
    parts = []; HR = math.radians
    # 운각: 다리 사이마다 세 폭이 한 줄기 외곽선으로 이어진다
    s = np.unique(np.round(np.r_[0, 2, 5, 9, 14, 20, 24.5, 26.6, 27.5, 28.6, 31, 36, 44, 58, 80, 104, 126, 143, 154, 161.5, 166, 168, 169.8, 173, 179, 185, 188.5, 191.5, 194.3, 197.1, 200.1, 203.6, 209.6, 215.6, 218.8, 220.6, 222.6, 227, 234, 245, 262, 288, 314, 336, 350, 358.5, 363, 365, 367, 371, 377, 385, 393, 399, 402.3, 404, 405.8, 409, 415, 425, 440, 455, 470, 482, 493, 502, 511, 519, 526, 534, 552], 3)); s = np.r_[-s[::-1][:-1], s]
    j = np.clip(np.round(s/LP), -1, 1); a = j*HR(30)+np.arctan((s-j*LP)/A_AP); D = depth(s); us = np.abs(s)
    rows = []
    for v in (0, .08, .2, .36, .52, .67, .80, .905, 1.): y = v*(D-3.2); rows.append((y, bulge(y), y))
    b0 = bulge(D-3.2)
    for q in (30, 60, 90): y = D-3.2+3.2*math.sin(HR(q)); rows.append((y, b0-3.2*(1-math.cos(HR(q))), D-3.2+3.2*HR(q)))
    rows.append((D-.4, b0-15, D+13.6)); rows.append((np.zeros_like(D), np.full_like(D, -15.), D+15.5))
    for q in range(4): parts.append(K.grid_surface('ap', np.stack([P12(q*HR(90)+a, A_AP+n, Z_AP-y) for y, n, _ in rows]), np.stack([uv_of('apron', us, np.minimum(uy, 129.)) for _, _, uy in rows]), mat=mat, flip=True))
    # 다리
    ks = np.clip((TAUS*(NN-1)).round().astype(int), 0, NN-1); Pl, Ul = [], []
    for k in ks:
        q = leg_section(k); f, b = _F[k], _B[k]; d = (b-f)/np.hypot(*(b-f)); pt = f[None]+d[None]*q[:, 1:2]; X = np.r_[q[::-1, 0], -q[1:, 0]]; rr = np.r_[pt[::-1, 0], pt[1:, 0]]; zz = np.r_[pt[::-1, 1], pt[1:, 1]]; Pl.append(np.stack([rr, X, zz], -1)*MM); y = np.r_[q[::-1, 2], q[1:, 2]]; Ul.append(uv_of('leg', np.full(len(y), LEG_S[k]), y))
    Pl, Ul = np.array(Pl), np.array(Ul)
    for q in range(4): an = HR(45+90*q); c, s_ = math.cos(an), math.sin(an); parts.append(K.grid_surface('leg', Pl@np.array([[c, s_, 0], [-s_, c, 0], [0, 0, 1.]]), Ul, mat=mat))
    # 족대: 변마다 아래를 얕게 파낸 풍혈
    t = np.array([-1, -.988, -.972, -.94, -.80, -.62, -.56, -.50, -.40, -.22, 0]); t = np.r_[t, -t[::-1][1:]]; an = np.concatenate([np.arctan(t[:-1]*T15)+k*HR(30) for k in range(12)]+[[HR(345)]]); tt = np.concatenate([np.tile(t[:-1], 12), [-1.]]); lift = 7.5*K.smooth(.60, .44, np.abs(tt))+2.*K.smooth(.34, .0, np.abs(tt))
    def ringgrid(PR, S, reg, w, arch=False, rho=10.):
        Pp, U = [], []
        for (A_, z_), sv in zip(PR, S): z = np.full(len(an), z_)+(np.where(z_ < 6, lift*(1-z_/14.), 0) if arch else 0); Pp.append(P12(an, A_, z, rho)); U.append(uv_of(reg, w/2+np.tan((an+R.HALF) % (2*R.HALF)-R.HALF)*A_*(.985), np.full(len(an), sv)))
        U = np.array(U); U[:, -1, 0] = U[:, 0, 0]; Pp = np.array(Pp); return Pp, U
    # 변마다 UV 가 처음으로 돌아가므로 변 단위로 끊어 만든다
    def twelve(name, PR, S, reg, w, arch=False, rho=10., fl=False):
        for k in range(12):
            tk = t; ak = np.arctan(tk*T15); lf = 7.5*K.smooth(.60, .44, np.abs(tk))+2.*K.smooth(.34, .0, np.abs(tk)); Pp, U = [], []
            for (A_, z_), sv in zip(PR, S): z = z_+(lf*(1-z_/14.) if arch and z_ < 14 else 0*tk); Pp.append(P12(ak+k*HR(30), A_, z, rho)); U.append(uv_of(reg, w/2+tk*T15*A_*.985, np.full(len(tk), sv)))
            parts.append(K.grid_surface(name, np.array(Pp), np.array(U), mat=mat, flip=fl))
    twelve('ring', RING, RING_S, 'ring', REG['ring'][2], True, fl=True); twelve('sof', SOF[:], SOF_S, 'sof', REG['sof'][2], rho=16., fl=True)
    # 상판 밑면
    v = [tuple(P12(np.array([HR(15+30*k)]), 712., 321.)[0]) for k in range(12)]; und = K.mesh('und', v, [list(range(12))[::-1]], np.tile(uv_of('sof', [20.], [30.]), (12, 1))+np.random.default_rng(0).random((12, 2))*.02, mat, smooth=False); parts.append(und)
    o = K.join(parts, 'tab_body'); weld(o, 1e-5); K.shade(o, 42); return o


def weld(o, d=1e-5):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d); bm.to_mesh(o.data); bm.free(); o.data.update()
