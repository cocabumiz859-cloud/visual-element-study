"""상과 소품의 재질 텍스처(타일). 모두 numpy/cairo 로 만들고 table_cache 로 캐시한다."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cairo
import kit as K
from table_art import *
from table_cache import TEX

SMO = K.smooth


def put(paths, col, nrm, orm): K.save_png(paths[0], K.to_srgb(col)); K.save_png(paths[1], nrm); K.save_png(paths[2], orm)


def tile_draw(n, items, scale):
    """이음매 없이 감기는 타일 화판에 조각들을 그려 (마스크, 새김) 을 돌려준다. items: [(조각들, (x,y)mm, 각, 배율, 뒤집기)]"""
    cv = Canvas(n*3, n*3, lambda p: np.stack([np.asarray(p, float)[:, 0]*scale+n, n*2-np.asarray(p, float)[:, 1]*scale], -1), 1); s = n/scale
    for pc, at, a, k, m in items:
        for i in (-1, 0, 1):
            for j in (-1, 0, 1): cv.draw(place(pc, np.array(at)+[i*s, j*s], a, k, m))
    f = lambda k: cv.arr(k)[n:2*n, n:2*n].astype(np.float32)/255; return f('pearl'), f('eng')


# ───────────────────────── 비단(운문단) ─────────────────────────
CLOTH_TILE = 131.       # 타일 한 장의 실제 크기(mm) → 비단 UV 0..1 에 정확히 10번
def tex_cloth(*paths):
    """쪽빛 공단: 바탕은 날실이 길게 뜬 새틴, 구름은 씨실이 뜬 새틴(운문단) — 색이 아니라 결로 보이는 무늬."""
    n = 1024; sc = n/CLOTH_TILE; rng = np.random.default_rng(3); items = []; tl = CLOTH_TILE
    for i, (x, y, m) in enumerate(((.25, .22, False), (.75, .72, True))):
        items.append((cloud(15.5, rng, .82), (x*tl+(9 if not m else -9), y*tl), 0, 1, m)); items.append((cloud(8.2, rng, .75), (((x+.52) % 1)*tl+(-6 if not m else 6), (y+.02)*tl), 0, 1, not m))
    mk, en = tile_draw(n, items, sc); from scipy.ndimage import gaussian_filter as gf
    mk = gf(mk*(1-.9*(en > .4)), .8, mode='wrap'); m = (mk > .5)
    Y, X = np.mgrid[0:n, 0:n]; p = 4; nt = n//p; r = np.random.default_rng(8)
    def satin(U, V, seed):
        """U 가로지르는 실 번호 방향, V 실이 뜨는 방향. (높이, 실별 색)"""
        i = U//p; x = (U % p+.5)/p-.5; prof = np.sqrt(np.clip(1-(x*1.9)**2, 0, 1)); off = (i*5) % 8*p; t = ((V+off) % (8*p))/(8*p); fl = np.clip(np.minimum(t, 1-t)/.085, 0, 1); q = np.random.default_rng(seed); th = q.normal(0, 1, nt); return prof*(.74+.26*np.sin(np.clip(fl, 0, 1)*np.pi/2)), th[i % nt]
    h1, c1 = satin(X, Y, 1); h2, c2 = satin(Y, X, 2); h = np.where(m, h2, h1); th = np.where(m, c2, c1); edge = gf(m.astype(float), 1.2, mode='wrap'); h = h+edge*.55
    big = K.fbm(n, n, 3, 3, 4, seed=4); nrm = K.normal_map(gf(h, .6, mode='wrap')*.85+big*2.2, .62)
    base = np.array([.0058, .0150, .0800]); lum = 1+.10*th+.16*(h-.6)+.10*big; col = base*(lum*(1+.26*edge))[..., None]; col = col*(1+np.array([.10, .05, -.04])*(big[..., None]*.9))
    rough = np.where(m, .60, .37)+.05*(.6-h)+.03*th*.5+.05*big; put(paths, col, nrm, K.orm(.62+.38*np.clip(h, 0, 1), rough, 0))


def tex_leaf(*paths):
    """금박: 구겨졌다 펴진 얇은 금종이. 면마다 조금씩 다른 각도로 누워 반짝임이 갈라진다. [leaf(R=남은 금박, G=거칠기, B=구김 높이 겸 밝기), nrm]"""
    n = 1024; b = K.fbm(n, n, 22, 22, 4, seed=22); w = K.fbm(n, n, 48, 48, 3, seed=23); wx, wy = K.fbm(n, n, 7, 7, 4, seed=41)*26, K.fbm(n, n, 7, 7, 4, seed=42)*26; Y, X = np.mgrid[0:n, 0:n]
    def crumple(c, seed):      # 보로노이 칸마다 기운 평면 → 접힌 자국에서 만난다
        f1, f2, idc = K.worley(n, n, c, c, seed); f1, f2, idc = [a[((Y+wy).astype(int)) % n, ((X+wx).astype(int)) % n] for a in (f1, f2, idc)]; return f1, f2, idc
    f1, f2, i1 = crumple(17, 5); g1, g2, i2 = crumple(41, 9); fold = np.clip(1-(f2-f1)*4.5, 0, 1)**2; fine = np.clip(1-(g2-g1)*3.5, 0, 1)**2; fr = lambda x: x-np.floor(x); weave = .5+.5*np.sin(np.arange(n)/n*2*np.pi*256)[None, :]
    h = .55*np.clip(f1, 0, 1)+.22*np.clip(g1, 0, 1)+.10*b+.05*weave; h = (h-h.min())/(h.max()-h.min()); cr_ = K.smooth(.030, .0, f2-f1)*K.smooth(.0, .45, b+.15); pin = K.smooth(.56, .66, w+.22*b)*.75; wear = np.clip(pin+cr_*.55, 0, 1)
    ro = .25+.17*fr(i1*7.3)+.10*fr(i2*3.7)+.10*fold+.16*wear; br = np.clip(.58+.30*h+.12*(fr(i1*5.1)-.5)+.07*(fr(i2*9.7)-.5)-.10*fold*.6, .3, 1); K.save_png(paths[0], np.stack([1-wear, ro, br], -1)); K.save_png(paths[1], K.normal_map(h*9.-cr_*.6-pin*.5, .8))


# ───────────────────────── 황동 ─────────────────────────
def tex_bead(*paths):
    """꼰 황동선 타일(가로 = 둘레 방향, 한 장에 네 매듭)."""
    h, w = 128, 512; Y, X = np.mgrid[0:h, 0:w]; v = (Y+.5)/h; u = (X+.5)/w*4; ph = (u+v*.95) % 1; prof = np.sqrt(np.clip(1-((ph-.5)*2.02)**2, 0, 1)); g = K.fbm(h, w, 4, 16, 4, seed=5); H = prof*9+g*.5
    dx = (np.roll(H, -1, 1)-np.roll(H, 1, 1))*.5; dy = np.gradient(H, axis=0); nn = np.stack([-dx*.55, dy*.55, np.ones_like(H)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); cav = K.smooth(.55, 0, prof)
    col = np.array([.60, .335, .092])*(.92+.22*g[..., None])*(1-.80*cav[..., None]); put(paths, col, nn*.5+.5, K.orm(1-.7*cav, .26+.10*g+.30*cav, 1-.35*cav))


def tex_brass(*paths):
    """놋쇠(유기) 타일: 가로로 돌려 깎은 물레 자국, 손때, 갈색 녹 얼룩. U 는 둘레 방향."""
    n = 1024; a = K.fbm(n, n, 3, 3, 6, seed=41); b = K.fbm(n, n, 14, 14, 5, seed=42); l = K.fbm(n, n, 170, 3, 3, seed=43); l2 = K.fbm(n, n, 60, 2, 3, seed=44); rng = np.random.default_rng(4)
    sp = K.smooth(.42, .75, K.fbm(n, n, 46, 46, 3, seed=45)+.35*a); tar = np.clip(K.smooth(.05, .75, a+.55*b), 0, 1)
    col = np.array([.640, .388, .122])*(1+.10*b+.07*l)[..., None]; col = col*(1-.42*tar[..., None])+np.array([.250, .118, .034])*.42*tar[..., None]; col = col*(1-.55*sp[..., None])+np.array([.120, .058, .022])*.55*sp[..., None]
    put(paths, col, K.normal_map(l*.55+l2*.5+b*.8+a*2., .55), K.orm(1, .235+.10*np.clip(a+.2, 0, 1)+.05*l+.13*tar+.20*sp+.03*b, np.clip(.86-.34*tar-.30*sp, .2, 1)))      # 손때 낀 자리는 산화막이라 빛을 흩는다


def tex_juchil(*paths):
    """주칠 소반 타일: 붉은 옻 밑으로 먹빛 바탕칠이 닳아 비친다. V 가 나뭇결 방향."""
    n = 1024; g = K.fbm(n, n, 3, 42, 5, seed=51); a = K.fbm(n, n, 4, 4, 6, seed=52); b = K.fbm(n, n, 26, 26, 4, seed=53); w = K.smooth(.50, .86, .55*a+.55*g+.32*b+.24)
    red = np.array([.215, .0300, .0135])*(1+.20*a+.10*g)[..., None]; dark = np.array([.030, .015, .010]); col = red*(1-.82*w[..., None])+dark*.82*w[..., None]; put(paths, col, K.normal_map(g*.9+b*.5-w*1.2, .8), K.orm(1, .27+.10*np.clip(a+.2, 0, 1)+.14*w+.04*b, 0))


def crackle(n, cells, seed, lv=(1., .5), warp=9.):
    """유약 빙렬: 큰 금과 그 사이 잔금(0..1)."""
    out = np.zeros((n, n)); dx, dy = K.fbm(n, n, 7, 7, 4, seed=seed)*warp, K.fbm(n, n, 7, 7, 4, seed=seed+1)*warp
    for i, k in enumerate(lv): f1, f2, _ = K.worley(n, n, cells*(1 if i == 0 else 2)+i, cells*(1 if i == 0 else 2)+i, seed+5*i); out = np.maximum(out, k*K.smooth(.052, .008, K.warp(f2-f1, dx, dy))*np.clip(.55+K.fbm(n, n, 5, 5, 3, seed=seed+9+i)*1.6, .1, 1))
    return out


# 청자 병 펼침 지도: u 둘레 0..1, v 아래→위 0..1. 원판 크기 = 둘레 2π·78mm × 단면 길이 380mm
CEL_W, CEL_H = TAU*78., 380.
def tex_celadon(*paths):
    """비색 청자 + 상감운학문. 흰 흙과 검은 흙을 박아 넣은 학과 구름, 어깨와 굽의 연판·여의두 띠, 빙렬."""
    n = 1024; rng = np.random.default_rng(6); fm = lambda P: np.stack([np.asarray(P, float)[:, 0]/CEL_W*n, (1-np.asarray(P, float)[:, 1]/CEL_H)*n], -1); W = Canvas(n, n, fm, 3, dup=n); B = Canvas(n, n, fm, 4, dup=n)      # 흰 상감 · 검은 상감
    def both(pcs, at, rot, S, m=False):
        p = place(pcs, at, rot, S, m); B.draw([Piece(q.polys, gap=0, shard=0, bold=1.0) for q in p]); W.draw([Piece(q.polys, gap=.55, shard=0, eng=[], lines=q.lines) for q in p])
    for i in range(4):
        x = CEL_W*(i+.5)/4; both(crane(34, rng), (x, 111+10*(i % 2)), .20 if i % 2 else -.12, 1, i % 2 == 1)
    for i, (x, y, S, m) in enumerate(((.015, 134, 9.0, 0), (.262, 88, 9.0, 1), (.515, 138, 9.0, 0), (.762, 90, 9.0, 1), (.235, 150, 7.5, 0), (.02, 78, 7.0, 1), (.735, 152, 7.5, 1), (.51, 80, 7.0, 0), (.27, 172, 6.0, 1), (.02, 168, 6.0, 0), (.52, 176, 6.0, 1), (.765, 176, 6.0, 0), (.145, 180, 5.2, 0), (.395, 184, 5.2, 1), (.645, 180, 5.2, 0), (.90, 184, 5.2, 1))): both(cloud(S, rng, .8), (x*CEL_W, y), 0, 1, bool(m))
    m = 22; w = CEL_W/m
    for k in range(m): both([lotus(30, w*.5-1.3, rng)], ((k+.5)*w, 19), 0, 1)
    m2 = 12; w2 = CEL_W/m2
    for k in range(m2): both(cloud(9.5, rng, 0), ((k+.5)*w2, 208), math.pi, 1)
    for y, lw in ((14, 1.3), (53, 1.2), (56.5, .8), (214, 1.4), (218, .8), (258, 1.0), (335, 1.0)): seg = np.stack([np.linspace(-5, CEL_W+5, 200), np.full(200, y)], -1); W.draw(Piece([ribbon(seg, lw)], gap=0, shard=0))
    wm, wl = W.arr('pearl').astype(np.float32)/255, W.arr('eng').astype(np.float32)/255; bm = np.clip(B.arr('pearl').astype(np.float32)/255-wm, 0, 1)
    Y, X = np.mgrid[0:n, 0:n]; v = 1-(Y+.5)/n; a = K.fbm(n, n, 4, 4, 6, seed=61); b = K.fbm(n, n, 30, 30, 4, seed=62); ck = crackle(n, 17, 63, (.85, .45), 12.); pool = np.exp(-((v*CEL_H-12)/7)**2)+.55*np.exp(-((v*CEL_H-216)/9)**2)+.4*np.exp(-((v*CEL_H-300)/40)**2)*0
    gl = np.array([.262, .392, .290])*(1+.12*a+.05*b)[..., None]; gl = gl*(1-np.clip(.45*pool, 0, .6)[..., None])+np.array([.070, .150, .105])*np.clip(.45*pool, 0, .6)[..., None]; w_ = (wm*.90)[..., None]; c = gl*(1-w_)+np.array([.62, .66, .56])*w_; b_ = (bm*.86)[..., None]; c = c*(1-b_)+np.array([.045, .042, .034])*b_
    c = c*(1-.46*ck[..., None])+np.array([.115, .080, .045])*.46*ck[..., None]; foot = K.smooth(6.0, 3.5, v*CEL_H); c = c*(1-foot[..., None])+np.array([.36, .22, .13])*(1+.2*b[..., None])*foot[..., None]
    pin = K.smooth(.60, .72, K.fbm(n, n, 90, 90, 2, seed=64)); put(paths, c, K.normal_map(a*3.+b*.6-ck*.55-pin*.35-(wm+bm)*.18, .8), K.orm(1, .115+.05*np.clip(a+.3, 0, 1)+.10*ck+.05*pin+.55*foot, 0))


def tex_porcelain(*paths):
    """달항아리 백자: 우윳빛 유약, 위아래를 이어 붙인 자국, 엷은 분홍 물듦과 철점."""
    n = 1024; Y, X = np.mgrid[0:n, 0:n]; v = 1-(Y+.5)/n; a = K.fbm(n, n, 2, 2, 6, seed=71); b = K.fbm(n, n, 9, 9, 5, seed=72); t = K.fbm(n, n, 80, 3, 4, seed=73); ck = crackle(n, 7, 74, (.8, .35), 14)*K.smooth(-.15, .55, a); stain = K.smooth(.18, .75, K.fbm(n, n, 3, 3, 6, seed=75)+.15*b); fe = K.smooth(.74, .82, K.fbm(n, n, 120, 120, 2, seed=76)+.12*b); joint = np.exp(-((v-.505-.006*np.sin(X/n*TAU*2+1))/.012)**2)
    c = np.array([.735, .742, .715])*(1+.045*a+.03*b)[..., None]; c = c*(1+np.array([.02, -.075, -.150])*stain[..., None]); c = c*(1-.07*joint[..., None]); c = c*(1-.30*ck[..., None])+np.array([.42, .32, .22])*.30*ck[..., None]; c = c*(1-.7*fe[..., None])+np.array([.10, .055, .03])*.7*fe[..., None]; foot = K.smooth(.017, .011, v); c = c*(1-foot[..., None])+np.array([.48, .36, .25])*foot[..., None]
    put(paths, c, K.normal_map(a*9+b*1.8+t*.16-joint*1.5-ck*.4, .7), K.orm(1, .125+.05*np.clip(b+.3, 0, 1)+.07*stain+.5*foot+.06*ck, 0))


def tex_bronze(*paths):
    """향로 펼침 지도: 아래 절반 몸통(운기문·뇌문 띠), 위 절반 뚜껑(투각 여의구름). 검푸른 고동에 녹청."""
    n = 1024; rng = np.random.default_rng(8); MMW = 460.; sc = n/MMW; fm = lambda P: np.stack([np.asarray(P, float)[:, 0]*sc, n-np.asarray(P, float)[:, 1]*sc], -1); C = Canvas(n, n, fm, 1, dup=n); D = Canvas(n, n, fm, 1, dup=n)
    import table_rim as R
    # 몸통: y 0..225mm(단면 길이), 띠 자리 95..150
    m = 8; w = MMW/m
    for k in range(m): C.draw(place(cloud(17, rng, .72), ((k+.60)*w, 112), 0, 1, k % 2 == 1)); C.draw(place(cloud(8, rng, .6), ((k+.08)*w, 134), 0, 1, k % 2 == 0))
    R.fret_band(C, fm, 0, MMW, 156, 9, 1.4, rng); R.fret_band(C, fm, 0, MMW, 84, 9, 1.4, rng)
    for y in (81, 96, 153, 168): C.draw(Piece([ribbon(np.stack([np.linspace(-5, MMW+5, 90), np.full(90, y)], -1), 1.6)], gap=0, shard=0))
    for k in range(10): C.draw(place([lotus(26, 460/20-2.2, rng)], ((k+.5)*46, 44), 0, 1))
    # 뚜껑: y 235..410, 투각
    for k in range(6): D.draw(place(cloud(20, rng, 0), ((k+.5)*MMW/6, 262), 0, 1)); D.draw(place([Piece([ellipse((0, 0), 4.2, 6.6)], shard=0)], ((k+1.0)*MMW/6, 296), 0, 1))
    from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
    f = lambda q: q.arr('pearl').astype(np.float32)/255; r = np.clip(edt(f(C) > .5)/sc/1.7, 0, 1); rel = np.sqrt(1-(1-r)**2)*1.35; hole = f(D); en = C.arr('eng').astype(np.float32)/255; a = K.fbm(n, n, 4, 4, 6, seed=81); b = K.fbm(n, n, 28, 28, 5, seed=82); H = rel-.35*en-2.6*gf(hole, 1.2)+.22*b+.2*a
    cav = np.clip((gf(H, 3.2*sc)-H)/1.0, 0, 1); con = np.clip((H-gf(H, 1.6*sc))/.7, 0, 1); ver = np.clip(K.smooth(.18, .70, a*.7+b*.45+cav*.55), 0, 1); hi = np.clip(con*1.2-.25*ver, 0, 1)
    c = np.array([.150, .083, .038])*(1+.25*a+.12*b)[..., None]; c = c*(1-.55*ver[..., None])+np.array([.060, .125, .098])*.55*ver[..., None]; c = c*(1-.62*hi[..., None])+np.array([.520, .300, .115])*.62*hi[..., None]; c = c*(1-.985*gf(hole, .8)[..., None])
    put(paths, c, K.normal_map(H, sc*.9), K.orm(np.clip(1-.7*cav, .15, 1), .40+.22*ver-.15*hi+.06*b+.55*gf(hole, .8), np.clip(.88-.62*ver-gf(hole, .8), 0, 1)))


def tex_club(*paths):
    """도깨비방망이: 왼쪽 0..0.75 옹이 박힌 나무(u 둘레, v 길이), 0.75..0.859 새끼줄(두 가닥 왼새끼), ..0.875 한지, 0.875..1 가죽끈."""
    n = 1024; Y, X = np.mgrid[0:n, 0:n]; nw = 768; u = (X+.5)/nw; v = 1-(Y+.5)/n; rng = np.random.default_rng(12); sw = np.zeros((n, nw)); hk = np.zeros((n, nw)); XX, YY = X[:, :nw], Y[:, :nw]
    for i in range(15):
        cx, cy, r = rng.random()*nw, rng.random()*n*.98, rng.uniform(26, 60); dx = (XX-cx+nw/2) % nw-nw/2; dy = (YY-cy); d = np.hypot(dx*1.0, dy*.62)/r; sw += 26*np.exp(-d**2)*np.sign(dx+.01)*np.clip(np.abs(dx)/8, 0, 1); hk = np.maximum(hk, np.exp(-(d*1.25)**4))
    a = K.fbm(n, nw, 4, 4, 6, seed=91); b = K.fbm(n, nw, 22, 22, 4, seed=92); xg = XX+sw+a*22; g = .5+.5*np.sin(xg/nw*TAU*46+2.5*K.fbm(n, nw, 6, 12, 4, seed=93)); g2 = K.fbm(n, nw, 6, 130, 4, seed=94); crk = K.warp(K.smooth(.66, .82, K.fbm(n, nw, 7, 60, 4, seed=95, ridged=True)), K.fbm(n, nw, 9, 9, 3, seed=99)*10, K.fbm(n, nw, 5, 24, 3, seed=100)*190); ringk = .5+.5*np.sin(np.sqrt(np.clip(-np.log(np.clip(hk, 1e-4, 1)), 0, 9))*26)
    H = g*.9*(1-hk)+ringk*1.1*hk+g2*.8-crk*3+a*4+hk*3; c = np.array([.150, .068, .026])*(1+.30*a+.22*g2+.22*(g-.5))[..., None]; c = c*(1-.62*hk[..., None])+np.array([.052, .022, .010])*(.8+.6*ringk[..., None])*.62*hk[..., None]; c = c*(1-.8*crk[..., None]); pol = K.smooth(.40, .10, v[:, :nw]); c = c*(1+.25*pol[..., None]*np.array([1, .8, .5])); ro = .50-.16*pol+.10*g2*.6+.18*crk
    N = K.normal_map(H, .85); col = np.zeros((n, n, 3)); nr = np.zeros((n, n, 3)); O = np.zeros((n, n, 3)); col[:, :nw], nr[:, :nw], O[:, :nw] = c, N, K.orm(1-.6*crk, ro, 0)
    k = 128; kr = 112; xr = (np.arange(kr)+.5)/kr; yy = (np.arange(n)+.5)/n; ph = (xr[None]*2-yy[:, None]*18) % 1; bul = np.sqrt(np.clip(1-(2*ph-1)**2, 0, 1)); fb = K.fbm(n, kr, 34, 9, 4, seed=96); st = .5+.5*np.sin((ph*7+yy[:, None]*52+fb*1.5)*TAU); hay = K.fbm(n, kr, 90, 4, 3, seed=97); gap = K.smooth(.42, .02, bul); rc = np.array([.400, .262, .108])*(1+.34*fb+.30*(st-.5)+.18*hay)[..., None]*(.20+.80*bul[..., None]); rc = rc*(1-.55*gap[..., None])
    col[:, nw:nw+kr], nr[:, nw:nw+kr], O[:, nw:nw+kr] = rc, K.normal_map(bul*9+st*1.6*bul+hay*1.2, .8), K.orm(np.clip(.30+.70*bul, 0, 1), .78, 0); pf_ = K.fbm(n, k-kr, 60, 2, 4, seed=101); col[:, nw+kr:nw+k], nr[:, nw+kr:nw+k], O[:, nw+kr:nw+k] = np.array([.74, .70, .60])*(1+.10*pf_)[..., None], K.normal_map(pf_*1.2, .8), K.orm(1, .82, 0)
    y = (np.arange(n)+.5)/n*24; xk = (np.arange(k)+.5)/k; fz = (y[:, None]+xk[None]*1.0) % 1; pr = np.sqrt(np.clip(1-(2*fz-1)**2, 0, 1)); th = K.fbm(n, k, 120, 14, 3, seed=98); lc = np.array([.085, .020, .014])*(1+.35*th)[..., None]*(.22+.78*pr[..., None]); col[:, nw+k:], nr[:, nw+k:], O[:, nw+k:] = lc, K.normal_map(pr*7+th*.8, .8), K.orm(.35+.65*pr, .62, 0)
    put(paths, col, nr, O)


def tex_misc(*paths):
    """잔 재료 모음(512², 4×4 칸): 밀랍 · 메밀묵 · 김 · 막걸리 · 실고추 · 깨 · 심지."""
    n = 512; q = 128; col = np.zeros((n, n, 3)); O = np.zeros((n, n, 3)); O[..., 0] = 1; O[..., 1] = .5; nr = np.zeros((n, n, 3)); nr[:] = [.5, .5, 1]
    a = K.fbm(q, q, 3, 3, 5, seed=1); b = K.fbm(q, q, 16, 16, 3, seed=2); sp = K.smooth(.50, .66, K.fbm(q, q, 30, 30, 2, seed=3))
    def cell(i, j, c, ro, h=None, s=.6):
        sl = (slice(j*q, j*q+q), slice(i*q, i*q+q)); col[sl] = c; O[sl][..., 1] = ro
        if h is not None: nr[sl] = K.normal_map(h, s)
    cell(0, 0, np.array([.82, .72, .52])*(1+.05*a)[..., None], .38+.05*b, a*2+b*.4); cell(1, 0, np.array([.235, .180, .135])*(1+.12*a+.05*b)[..., None]*(1-.55*sp[..., None])+np.array([.060, .040, .030])*.55*sp[..., None], .22+.10*np.clip(a+.3, 0, 1), a*2.5+sp*.5)
    cell(2, 0, np.array([.010, .016, .009])*(1+.5*b)[..., None], .45+.1*b, b*2); cell(3, 0, np.array([.72, .69, .60])*(1+.03*a)[..., None], .08+0*a); cell(0, 1, np.array([.42, .030, .012])*(1+.3*b)[..., None], .38+0*a, b); cell(1, 1, np.array([.62, .47, .27])*(1+.1*b)[..., None], .5+0*a); cell(2, 1, np.array([.012, .010, .009])*(1+0*a)[..., None], .9+0*a); cell(3, 1, np.array([.10, .24, .035])*(1+.3*b)[..., None], .4+0*a, b)
    cell(0, 2, np.array([.60, .032, .016])*(1+.05*a)[..., None], .36+.05*b, a*2+b*.4); put(paths, col, nr, O)


# 나비촛대 반사판의 날개 외곽(mm, 오른쪽): 윗날개, 뒷날개
WING_UP = cr(np.array([(3, -6), (9, 16), (26, 44), (52, 70), (84, 88), (112, 92), (124, 82), (122, 62), (108, 40), (92, 22), (74, 8), (50, -2), (24, -8)], float), 78, True)
WING_LO = cr(np.array([(3, -2), (30, 0), (58, -4), (80, -14), (90, -30), (86, -46), (75, -56), (79, -68), (72, -80), (58, -78), (49, -66), (34, -54), (18, -36), (6, -20)], float), 84, True)
def area2(q): r = np.roll(q, -1, 0); return float(np.sum(q[:, 0]*r[:, 1]-r[:, 0]*q[:, 1]))
def in_poly(p, q):
    """점들이 다각형 안에 있는가(교차 횟수)."""
    a, b = q[None], np.roll(q, -1, 0)[None]; x, y = p[:, None, 0], p[:, None, 1]; c = (a[..., 1] > y) != (b[..., 1] > y); xi = a[..., 0]+(y-a[..., 1])*(b[..., 0]-a[..., 0])/(b[..., 1]-a[..., 1]+1e-12); return (c & (x < xi)).sum(1) % 2 == 1


def tex_wing(*paths):
    """나비 반사판: 맥을 따라 도드라지게 두드린 놋쇠, 가장자리 점줄, 눈알무늬. u=.5+x/270, v=.5+(y-6)/270 (mm)."""
    from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
    n = 1024; sc = n/270.; to = lambda p: np.stack([n/2+np.asarray(p, float)[:, 0]*sc, n/2-(np.asarray(p, float)[:, 1]-6)*sc], -1); mk = lambda: (lambda sf: (sf, cairo.Context(sf)))(cairo.ImageSurface(cairo.FORMAT_A8, n, n)); S1, E = mk(); S2, D = mk(); S3, F = mk(); S4, G = mk()
    for c in (E, D, F, G): c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    def ln(c, q, w, close=False): c.new_path(); Canvas._path(c, [to(q)], close); c.set_line_width(w*sc); c.stroke()
    def dot(c, p, r): q = to(np.array([p]))[0]; c.new_path(); c.arc(q[0], q[1], r*sc, 0, TAU); c.fill()
    def wing(poly, root, vein, eye, rs, clear=True):
        if clear:
            for c in (E, D, G): c.set_operator(cairo.OPERATOR_DEST_OUT); c.new_path(); Canvas._path(c, [to(poly)]); c.fill(); c.set_operator(cairo.OPERATOR_OVER)
        F.new_path(); Canvas._path(F, [to(poly)]); F.fill(); inn = lambda d: poly+(lambda nn: nn*d*(1 if area2(poly) > 0 else -1))(normals(np.vstack([poly[-1:], poly, poly[:1]]))[1:-1])
        ln(E, inn(3.0), .7, True); ln(E, inn(9.2), .55, True); q = resample(np.vstack([inn(6.1), inn(6.1)[:1]]), 5.2)
        for p in q[:-1]: dot(D, p, 1.25)
        hull = inn(9.2)
        for (x, y), b in vein:
            a = np.array(root, float); z = np.array([x, y], float); m = (a+z)/2+np.array([-(z-a)[1], (z-a)[0]])*b; t = np.linspace(0, 1, 40)[:, None]; c = (1-t)**2*a+2*(1-t)*t*m+t*t*z; k = in_poly(c, hull); c = c[:max(3, int(np.nonzero(k)[0].max())+1)] if k.any() else c; ln(E, c, .75); ln(G, c, .75)
        for r, w in rs: ln(E, ellipse(eye, r, n=40), w, True); 
        ln(G, ellipse(eye, rs[0][0], n=40), .8, True); dot(D, eye, rs[-1][0]*.55); ln(G, inn(9.2), .6, True)
        for k in range(12): dot(D, np.array(eye)+unit(TAU*k/12)*rs[0][0]*.80, .55)
    wing(WING_LO, (5, -6), [((40, 0), .05), ((62, -6), .06), ((84, -20), .05), ((92, -44), 0), ((80, -78), -.05), ((58, -82), -.06), ((36, -58), -.05), ((18, -38), -.03)], (66, -32), ((9.5, .8), (6.2, .6), (3.0, .6)))
    wing(WING_UP, (5, 2), [((20, 40), .03), ((44, 66), .06), ((74, 86), .07), ((104, 96), .06), ((126, 84), .02), ((124, 56), -.03), ((104, 34), -.06), ((82, 14), -.06), ((56, 0), -.05)], (92, 66), ((11.5, .9), (7.6, .6), (3.6, .6)))
    f = lambda s: np.ndarray((n, s.get_stride()), np.uint8, s.get_data())[:, :n].astype(np.float32)/255; mir = lambda a: np.maximum(a, a[:, ::-1]); e, d, cell, m = mir(f(S1)), mir(f(S2)), mir(f(S4)), mir(f(S3)); dome = np.clip(edt(cell < .3)/sc/6.5, 0, 1); dome = np.sqrt(1-(1-dome)**2); a = K.fbm(n, n, 4, 4, 6, seed=141); b = K.fbm(n, n, 40, 40, 4, seed=142); ham = K.worley(n, n, 46, 46, 143)[0]
    H = 1.5*gf(dome, 1.5)-.55*gf(e, .8)+.75*gf(d, 1.1)+.10*np.clip(ham, 0, .8)+.05*b+.3*a; cav = np.clip((gf(H, 1.4*sc)-H)/.45, 0, 1); ink = np.clip(gf(e, 1.6)*1.5+gf(np.maximum(d-gf(d, 3), 0), 1)*.4, 0, 1); tar = np.clip(cav+ink+K.smooth(.10, .75, a+.5*b)*.62, 0, 1)
    col = np.array([.690, .405, .125])*(1+.10*b+.14*a+.16*(dome-.6))[..., None]; col = col*(1-.88*tar[..., None])+np.array([.085, .034, .011])*.88*tar[..., None]; put(paths, col, K.normal_map(H, sc*.62), K.orm(1-.5*cav, .24+.24*tar+.05*b, np.clip(.80-.20*tar, .2, 1)))      # 반사판은 무광으로 삭은 놋쇠: 촛불을 고르게 되비춘다


CUSH = .825      # 방석 윗면이 차지하는 폭(table_props.CUSH 와 같다)
def tex_cushion(*paths):
    """방석 아틀라스: 왼쪽 위 0.825 = 윗면(하엽색 누비 비단 + 금실 보상화, 자주 선단에 금실 모란당초), 오른쪽 = 꼰 끈과 술 실타래."""
    from scipy.ndimage import gaussian_filter as gf
    import table_rim as TR, table_cloth as TC
    n = 1024; m = int(round(n*CUSH)); A = 370.; sc = m/(2*A); rng = np.random.default_rng(17); fm = lambda p: np.stack([(np.asarray(p, float)[:, 0]+A)*sc, (A-np.asarray(p, float)[:, 1])*sc], -1); C = Canvas(m, m, fm, 1)
    rnd = lambda pcs, a: [p.xf(rotm(a), np.zeros(2)) for p in pcs]
    # 선단: 한 변의 오른쪽 절반을 짓고 뒤집어 네 번 돌린다
    half = []; r0, r1 = 262., 356.; ym = (r0+r1)/2
    def st(pts, w0, w1, tip=0): q = cr(np.array(pts, float), 120); half.append(stem(q, w0, w1, seg=999, rng=rng, gap=1.4)); half.extend([ball(q[-1], tip, gap=1.)] if tip else []); return q
    F = TR.Field(np.array([[2., r0+6], [r0-2, r0+6], [r0-2, r1-6], [2, r1-6]]), rng, 1.); F.K = 3.2
    paths_ = [[(30, ym-14), (54, ym-32), (88, ym-30), (112, ym-4), (138, ym+26), (170, ym+28), (196, ym+6), (222, ym-20), (246, ym-26)], [(112, ym-4), (100, ym+22), (78, ym+30), (62, ym+16), (72, ym+4)], [(196, ym+6), (214, ym+24), (238, ym+24), (244, ym+6), (232, ym+2)], [(88, ym-30), (110, ym-34), (132, ym-26), (134, ym-10)]]
    for i, p in enumerate(paths_): q = st(p, 5., 3.6, 4.2 if i else 0); F.add([stem(q, 2, 1.6, seg=999, rng=rng, gap=0)], q)
    fl = TC.gold_lotus(34, rng); half += place(fl, (166, ym-6), .0); F.add(place(fl, (166, ym-6)), grow=1); F.out.clear()
    TC.gold_leaves  # 잎은 굵고 단순하게
    lf0, st0 = TR.leaf, TR.stem; TR.leaf = lambda sp, W, lobes=0, depth=.3, rng=None, asym=0., **k: lf0(sp, W*1.1, min(lobes, 2), .24, rng, asym, vein=False, shard=0, gap=1.4, half=.9); TR.stem = lambda p, a, b, **k: st0(p, 3.2, 2.6, seg=999, rng=rng, gap=1.2)
    try: F.leaves(rmin=7.5, rmax=17, clear=2.4, n=30)
    finally: TR.leaf, TR.stem = lf0, st0
    half = [p for p in F.out]+half; mid = place(peony_front(33, rng), (0, ym+2))
    for k in range(4):
        for s in (1, -1): C.draw([p.xf(rotm(k*math.pi/2)@np.diag([s, 1.]), np.zeros(2)) for p in half])
        C.draw(rnd(mid, k*math.pi/2)); C.draw(place(TC.gold_lotus(40, rng), rotm(k*math.pi/2)@np.array([ym-2, ym-2]), k*math.pi/2-math.pi/4))
    for r, w in ((r0-3, 3.4), (r0-10, 1.6), (r1+3, 2.6)): q = np.array([[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]], float); [C.draw(Piece([ribbon(q[i:i+2]+np.array([[-1, -1], [1, 1]])*0, w)], gap=0, shard=0)) for i in range(4)]
    # 가운데: 보상화 둥근 무늬와 귀퉁이 구름
    for k in range(12): C.draw(place([lotus(58, 19, rng, gap=1.2)], unit(k*TAU/12)*78, k*TAU/12-math.pi/2))
    C.draw(peony_front(74, rng)); [C.draw(Piece([ribbon(ellipse((0, 0), r, n=120)[np.r_[np.arange(120), 0]], w)], gap=0, shard=0)) for r, w in ((146, 2.6), (152, 1.4))]
    for k in range(4): C.draw(place(cloud(27, rng, .85), rotm(k*math.pi/2)@np.array([178, 188]), k*math.pi/2+(0 if k % 2 else 0))); C.draw(place(cloud(17, rng, .7), rotm(k*math.pi/2)@np.array([204, 60]), k*math.pi/2, 1, True))
    g = C.arr('pearl').astype(np.float32)/255; e = C.arr('eng').astype(np.float32)/255; Y, X = np.mgrid[0:m, 0:m]; x, y = (X+.5)/sc-A, A-(Y+.5)/sc; bd = np.maximum(np.abs(x), np.abs(y)) > r0-6; a = K.fbm(m, m, 4, 4, 6, seed=171); b = K.fbm(m, m, 60, 60, 3, seed=172)
    th = .5+.5*np.sin((x+y)*TAU/2.6); qx, qy = np.abs((x/26.+.5) % 1-.5)*26, np.abs((y/26.+.5) % 1-.5)*26; ql = np.where(bd, 0, np.exp(-(np.minimum(qx, qy)/1.3)**2)); puff = np.where(bd, 0, np.sqrt(np.clip(1-(1-np.clip(qx/9., 0, 1))**2, 0, 1)*np.clip(1-(1-np.clip(qy/9., 0, 1))**2, 0, 1)))
    silk = np.where(bd[..., None], np.array([.098, .0085, .0170]), np.array([.0125, .0560, .0400]))*(1+.16*a+.08*b)[..., None]*(1-.45*ql[..., None]); gold = np.array([.560, .345, .110])*(.72+.34*th+.1*b)[..., None]*(1-.45*e[..., None]); worn = np.clip(1-K.smooth(.38, .75, a+.4*b)*.5, 0, 1); gm = (g*.94*worn)[..., None]; c = silk*(1-gm)+gold*gm
    H = g*1.1+th*g*.35+puff*2.0-ql*.8+b*.25+a*1.2; N = K.normal_map(H, .75, wrap=False); O = K.orm(1-.35*ql, np.where(bd, .46, .50)*(1-g)+.40*g+.04*b, .62*g*worn)
    col = np.zeros((n, n, 3)); nr = np.zeros((n, n, 3)); nr[:] = [.5, .5, 1]; oo = np.zeros((n, n, 3)); oo[:] = [1, .6, 0]; col[:] = [.098, .0085, .0170]; col[:m, :m], nr[:m, :m], oo[:m, :m] = c, N, O
    # 꼰 끈: 세 가닥, 세로로 이어진다
    x0, x1 = int(n*(CUSH+.006)), int(n*(CUSH+.068)); w = x1-x0; yy, xx = np.mgrid[0:n, 0:w]; f = ((xx/w)*1.0+yy/n*22) % 1; pr = np.sqrt(np.clip(1-(2*f-1)**2, 0, 1)); fb = .5+.5*np.sin((f*7+yy/n*3)*TAU); tw = np.floor(((xx/w)*1.0+yy/n*22)) % 2; cc = np.where(tw[..., None] > 0, np.array([.500, .300, .090]), np.array([.125, .010, .018]))*(.18+.82*pr[..., None])*(.84+.16*fb[..., None]); col[:, x0:x1], nr[:, x0:x1], oo[:, x0:x1] = cc, K.normal_map(pr*6+fb*.6, .7), K.orm(.3+.7*pr, .46, .45*tw*pr)
    # 술: 세로 실. 위 1/6 은 금실 감개
    x0 = int(n*(CUSH+.072)); w = n-x0; xx = np.arange(w)/w; s1 = K.fbm(n, w, 3, 34, 4, seed=173)+.5*np.sin(xx*TAU*21)[None]; yy = (np.arange(n)+.5)/n; base = np.array([.130, .0105, .0190])*(1+.38*s1)[..., None]; band = ((1-yy) < .13)[:, None]; gt = np.array([.52, .315, .098])*(.55+.45*np.sin(yy*TAU*96)[:, None, None]); base = np.where(band[..., None], gt, base)*(.62+.38*K.smooth(0, .25, np.abs((1-yy)-.13))[:, None, None]); col[:, x0:], nr[:, x0:], oo[:, x0:] = base, K.normal_map(s1*2.4, .8), K.orm(1, .5, np.where(band, .55, 0)*np.ones((n, w)))
    put(paths, col, nr, oo)
