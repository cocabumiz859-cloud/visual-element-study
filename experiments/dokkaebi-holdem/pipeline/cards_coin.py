"""엽전 「월하통보(月下通寶)」: 모든 액면이 함께 쓰는 모델 하나.
 텍스처(2048×1024): 왼쪽 절반 = 앞면(月 위·下 아래·通 오른쪽·寶 왼쪽), 오른쪽 절반 = 뒷면(도깨비·초승달·별·구름),
 네 귀퉁이의 빈 자리 = 옆면 띠 조각. 높이는 mm 단위로 만들고 거기서 노멀·때·마모를 뽑는다.
 coin_mask: R = 때·녹이 앉는 오목한 곳, G = 거칠기 변화(0.5 가 기준), B = 닳아 빛나는 모서리."""
import json, math, sys, os
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from cards_ink import ROOT, Art, P, H, Hc, circ, xf, glyph, bbox, INK, _noise, save, spiral, rrect

N = 2048                       # 한 면의 작업 해상도(저장은 절반)
HALF = 29.04                   # 한 면 텍스처의 반폭(mm): 28.0mm 반지름 + 굴린 모서리 길이만큼 여유
PX = N/(2*HALF)                # 픽셀/mm
R_, T_, HOLE = 28.0, 6.6, 6.75  # 반지름·두께·구멍 반폭(mm)
BEV, HBEV = 1.1, .7            # 바깥·구멍 모서리 굴림
RIM_IN, HRIM = 23.7, 2.0       # 바깥 테 안쪽 반지름, 구멍 테 폭
PW, PH = 252/1024, 78/1024     # 옆면 띠 조각의 크기(한 면 텍스처에 대한 비율)

# 액면별 재질: 바탕색·때 색(sRGB), 거칠기, 금속성, 때의 세기, 모서리 밝기
DENOM = {
    10:   dict(name='무쇠', base='#5a5d63', patina='#3a1d10', rough=.50, metal=1.0, dirt=.95, edge='#a3a8b0'),
    50:   dict(name='구리', base='#b04a24', patina='#1c4238', rough=.36, metal=1.0, dirt=1.0, edge='#f0a076'),
    100:  dict(name='백동', base='#c4ccd4', patina='#2c2f36', rough=.28, metal=1.0, dirt=.92, edge='#f2f6fa'),
    500:  dict(name='금',   base='#f2b436', patina='#5e270a', rough=.25, metal=1.0, dirt=.84, edge='#ffe596'),
    1000: dict(name='옥',   base='#3c9c72', patina='#0b3a2c', rough=.14, metal=0.0, dirt=.72, edge='#f2bd4e', edge_metal=1.0, edge_lo=.20, edge_hi=.50, edge_amt=1.0, mottle=1.1),      # 옥에 금을 박아 넣었다
}
for _v in DENOM.values(): [_v.setdefault(k, q) for k, q in dict(edge_metal=_v['metal'], edge_lo=0., edge_hi=1., edge_amt=.75, mottle=.30).items()]


def ss(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)


def mask(fn, *k):
    """mm 좌표(원점 가운데, y 아래로)로 그린 흰 그림 → 0..1 배열."""
    a = Art(N, N, 1)
    with a.at(N/2, N/2, PX): fn(a, *k)
    return a.arrays()[1]


def relief(m, H0, w):
    """도톰한 돋을새김: 가장자리에서 w(mm) 안에 H0(mm)까지 올라간다."""
    d = distance_transform_edt(m > .5)/PX; return H0*ss(d/w)*(.86+.14*ss(d/(w*2.6)))


def chars(a, font='ZenAntique'):
    for ch, x, y, w, h in (('月', 0, -16.1, 11.6, 13.6), ('下', 0, 16.2, 13.6, 12.6), ('通', 16.3, 0, 13.4, 14.2), ('寶', -16.2, 0, 13.6, 15.2)):
        o, _ = glyph(font, ch); b = bbox(o); sx, sy = w/(b[2]-b[0]), h/(b[3]-b[1]); q = [np.stack([(p[:, 0]-(b[0]+b[2])/2)*sx+x, (p[:, 1]-(b[1]+b[3])/2)*sy+y], -1) for p in o]; a.fill(q, '#ffffff'); a.line(q, .42, '#ffffff', closed=True)


def _mir(f, *q): return [np.stack([sg*p[:, 0], p[:, 1]], -1) for sg in (-1, 1) for p in q]


def mint(a, level=0):
    """뒷면: 위 도깨비, 오른쪽 초승달, 왼쪽 북두칠성, 아래 구름.  level 0 = 바탕 덩어리, 1 = 그 위로 더 솟은 곳, 2 = 파낸 곳."""
    W = '#ffffff'
    with a.at(0, -15.3):      # 도깨비 낯: 굵고 단순하게(실물 7mm)
        if level == 0:
            R = [(0, -4.4), (1.5, -4.5), (2.2, -4.8, 1), (2.7, -6.3), (4.5, -7.5, 1), (4.9, -5.6), (4.5, -3.9, 1), (5.4, -2.5), (5.6, -1.9, 1), (8.3, -3.2, 1), (7.6, -.3), (5.9, 1.1, 1), (6.1, 2.8), (5.0, 4.6), (2.9, 5.8), (0, 6.2)]; hf = H(R, step=.12); a.fill(np.concatenate([hf, np.stack([-hf[:, 0], hf[:, 1]], -1)[::-1]]), W); a.fill(H([(0, -7.0, 1), (.95, -5.2), (0, -3.8, 1), (-.95, -5.2)], True, step=.1), W)
        elif level == 1:
            for sg in (-1, 1):
                q = lambda *p: [(sg*x, y) for x, y in p]
                a.fill(circ(sg*2.55, -.75, 1.42), W); a.ink(H(q((.75, -1.75), (1.9, -3.15), (3.7, -3.3), (5.0, -2.1)), step=.1), 1.15, W, [(0, .7), (.4, 1), (1, .35)], jit=0); a.ink(tendril_(sg), .85, W, 'even', jit=0); a.fill(P(q((1.55, 4.35), (2.45, 1.95), (3.35, 4.0))), W); a.line(P(q((1.55, 4.35), (2.45, 1.95), (3.35, 4.0))), .25, W, closed=True); a.fill(circ(sg*1.25, 1.55, .62), W)
                for t in (.42,): a.fill([rect_(sg*t-.36 if sg > 0 else sg*t-.36, 2.75, .72, 1.0)], W)
            a.fill(circ(0, .95, 1.25), W); a.fill(circ(0, -5.35, .55), W)
        else:
            a.fill(np.concatenate([H([(-4.3, 1.9, 1), (-2.2, 2.7), (0, 2.6), (2.2, 2.7), (4.3, 1.9, 1)], step=.1), H([(4.3, 1.9, 1), (3.0, 4.5), (0, 5.2), (-3.0, 4.5), (-4.3, 1.9, 1)], step=.1)]), W)
            for sg in (-1, 1): a.ink(circ(sg*2.55, -.75, 1.75), .55, W, 'even', jit=0); a.fill(circ(sg*2.55, -.6, .52), W); a.ink(P([(sg*6.3, .1), (sg*7.4, -2.0)]), .5, W, 'both', jit=0); [a.ink(H([(sg*(2.35+.42*k), -5.2-.7*k), (sg*(3.4+.5*k), -4.9-.75*k), (sg*(4.6+.1*k), -4.7-.6*k)], step=.1), .30, W, 'even', jit=0) for k in range(3)]
    if level == 0:
        with a.clip([rect_(-29, -29, 58, 58), circ(13.0, -1.5, 5.75)], eo=True): a.fill(circ(15.9, 0, 6.5), W)
        with a.at(-15.9, .3):
            S = [(2.9, 6.2), (-1.9, 7.0), (-3.4, 2.7), (1.5, 1.6), (1.5, -2.2), (-.2, -5.2), (-3.0, -7.6)]; a.ink([P([S[i], S[j]]) for i, j in ((0, 1), (1, 2), (2, 3), (3, 0), (3, 4), (4, 5), (5, 6))], .62, W, 'even', jit=0); [a.fill(circ(x, y, 1.3), W) for x, y in S]
        with a.at(0, 16.2, 1.12):
            from cards_goblin import tendril
            L = [tendril((0, 2.6), (sg*3.0, 3.4), (sg*5.6, .7), 2.7, -sg, 1.25, .05, .2) for sg in (-1, 1)]+[tendril((0, -1.2), (sg*1.0, -2.0), (sg*2.0, -3.3), 1.55, -sg, 1.2, .05, .2) for sg in (-1, 1)]; a.ink(L, 1.4, W, [(0, .9), (.5, 1), (1, .75)], jit=0); a.ink([H([(sg*5, 4.6), (sg*8, 4.0), (sg*10.2, 1.6)], step=.05) for sg in (-1, 1)], 1.15, W, 'out', jit=0)


def tendril_(sg):
    """볼의 말린 수염."""
    from cards_goblin import tendril
    return tendril((sg*3.7, 4.9), (sg*5.0, 4.2), (sg*5.0, 2.4), .95, -sg, .95, .05, .15)


def rect_(x, y, w, h): return P([(x, y), (x+w, y), (x+w, y+h), (x, y+h)])


def craters(h, n, rg, r0, r1, d0, d1, where):
    """둥근 파임(주물 기포·찍힘)을 뺀다. where(x,y) → 받아들일 확률."""
    k = 0
    while k < n:
        x, y = rg.uniform(-HALF, HALF, 2)
        if rg.random() > where(x, y): continue
        r = r0*(r1/r0)**(rg.random()**1.6); d = rg.uniform(d0, d1)*(r/r1)**.5; X, Y = (x+HALF)*PX, (y+HALF)*PX; w = int(r*PX*1.7)+2; xi, yi = int(X), int(Y); sl = np.s_[max(0, yi-w):yi+w+1, max(0, xi-w):xi+w+1]; yy, xx = np.mgrid[sl[0].start:min(N, sl[0].stop), sl[1].start:min(N, sl[1].stop)]; q = rg.uniform(.6, 1); t = rg.uniform(0, np.pi); u, v = xx-X, yy-Y; e = np.hypot((u*np.cos(t)+v*np.sin(t)), (-u*np.sin(t)+v*np.cos(t))/q)/(r*PX); h[sl] += -d*np.exp(-(e**2)*2.2)+d*.16*np.exp(-((e-1.25)/.28)**2); k += 1


def face(side):
    """한 면의 (높이 mm, 돋을 정도 0..1)."""
    y, x = (np.mgrid[0:N, 0:N]+.5)/PX-HALF; r = np.hypot(x, y); q = np.maximum(np.abs(x), np.abs(y)); c = np.hypot(np.maximum(np.abs(x)-HOLE+.8, 0), np.maximum(np.abs(y)-HOLE+.8, 0))-.8; sq = np.where((np.abs(x) > HOLE-.8) & (np.abs(y) > HOLE-.8), c, q-HOLE)
    rim = .62*ss((r-RIM_IN)/1.0); hr = .52*ss((HRIM-sq)/.75); ch = relief(mask(chars), .56, .46) if side == 0 else np.maximum(0, relief(mask(mint, 0), .46, .42)+relief(mask(mint, 1), .34, .55)-relief(mask(mint, 2), .38, .28)); up = np.maximum(np.maximum(rim, hr), ch); h = up-.07*(1-np.clip(r/RIM_IN, 0, 1)**2); rg = np.random.default_rng(31+side)
    h = gaussian_filter(h, .075*PX); up_ = np.clip(gaussian_filter(up, .10*PX)/.5, 0, 1); fl = 1-.72*up_      # 돋은 곳은 닳아서 매끈하다
    h += _noise(N, N, 9, 5+side, 3)*.10+_noise(N, N, 60, 8+side, 2)*.055*fl+_noise(N, N, 210, 11+side, 2)*.050*fl
    craters(h, 330, rg, .10, .42, .05, .16, lambda x, y: 1. if math.hypot(x, y) < RIM_IN else .30); craters(h, 26, rg, .35, .95, .07, .16, lambda x, y: 1. if math.hypot(x, y) > RIM_IN+.3 or max(abs(x), abs(y)) < HOLE+HRIM else .06)
    a = Art(N, N, 1)
    with a.at(N/2, N/2, PX):
        for i in range(34):
            t = rg.uniform(0, 2*np.pi); d = rg.uniform(2, 26); L = rg.uniform(3, 15); s = rg.uniform(0, 2*np.pi); p = np.array([d*math.cos(t), d*math.sin(t)]); v = np.array([math.cos(s), math.sin(s)])*L/2; a.ink(H([tuple(p-v), tuple(p+np.array([-v[1], v[0]])*rg.uniform(-.12, .12)), tuple(p+v)], step=.2), rg.uniform(.05, .12), '#ffffff', 'both', rg.uniform(.3, 1), jit=0)
    h -= a.arrays()[1]*.030*(.35+.65*up_); return h, up_


def edge_patch(h, up, rg):
    """옆면 띠 조각 네 개를 귀퉁이에 새긴다: 줄질 자국, 주물 이음선, 파임."""
    w, k = int(PW*N), int(PH*N); boxes = [(0, 0), (N-w, 0), (0, N-k), (N-w, N-k)]
    for i, (x0, y0) in enumerate(boxes):
        yy, xx = np.mgrid[0:k, 0:w]; u, v = xx/(w-1), yy/(k-1); fade = ss(np.minimum(u, 1-u)/.06); p = _noise(k, w, 26, 60+i, 2)*.09+_noise(k, w, 6, 70+i, 2)*.10; L = np.zeros((k, w))
        for _ in range(60): a0 = rg.uniform(-.2, 1.2); s = rg.uniform(-.25, .25); L = np.maximum(L, np.exp(-((u-a0-s*(v-.5)*k/w*3)*w/(PX*.07))**2)*rg.uniform(.2, 1)*(np.abs(v-rg.uniform(.2, .8)) < rg.uniform(.15, .5)))
        seam = np.exp(-((v-.56-.03*np.sin(u*2*np.pi))*k/(PX*.16))**2)*.055; z = (p-L*.030)*fade+seam
        for _ in range(9): cx, cy, cr = rg.uniform(.08, .92)*w, rg.uniform(.1, .9)*k, rg.uniform(.12, .42)*PX; z -= .09*np.exp(-((xx-cx)**2+(yy-cy)**2)/cr**2)
        h[y0:y0+k, x0:x0+w] = z; up[y0:y0+k, x0:x0+w] = .75
    return [(x0/N, y0/N) for x0, y0 in boxes]


def textures():
    out_n, out_m, hs = [], [], []
    for side in (0, 1):
        h, up = face(side); y, x = (np.mgrid[0:N, 0:N]+.5)/PX-HALF; r = np.hypot(x, y); q = np.maximum(np.abs(x), np.abs(y)); flat = (r > R_-BEV-.05) & (r < HALF+1); h = np.where(r > R_-BEV, h*0+h[(np.abs(r-(R_-BEV)) < .1)].mean()+(h-gaussian_filter(h, 1.2*PX))*.8, h); h = np.where(r > HALF*1.01, 0, h); edge_patch(h, up, np.random.default_rng(90+side)); hs.append(h)
        gy, gx = np.gradient(h*PX); k = 1.15; edge = np.abs(r-HALF*1.01) < 3/PX; gx[edge] = 0; gy[edge] = 0      # 원판과 귀퉁이 조각의 경계는 평평하게
        n = np.stack([-gx*k, gy*k, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        cav = sum(w*np.clip((gaussian_filter(h, s*PX)-h)/d, 0, 1) for s, w, d in ((.22, .40, .07), (.7, .55, .20), (2.0, .55, .34))); field = (1-up)*.34; d_ = _noise(N, N, 7, 21+side, 4); R = np.clip((cav+field)*(1+d_*1.1), 0, 1); wear = sum(w*np.clip((h-gaussian_filter(h, s*PX))/d, 0, 1) for s, w, d in ((.25, .45, .05), (.9, .65, .20)))*up; rimb = np.exp(-((r-(R_-BEV*.55))/.75)**2)*.85; B = np.clip(np.maximum(wear, rimb*(r < HALF*1.005))*(.80+_noise(N, N, 26, 41+side, 2)*1.1), 0, 1)
        G = np.clip(.5+_noise(N, N, 10, 51+side, 3)*.42+_noise(N, N, 140, 53+side, 2)*.26+R*.20-B*.26, 0, 1); w, k_ = int(PW*N), int(PH*N)
        for x0 in (0, N-w):      # 옆면: 위아래 맞닿는 곳에 때가 낀다
            for y0 in (0, N-k_): v = (np.arange(k_)/(k_-1))[:, None]; R[y0:y0+k_, x0:x0+w] = np.clip(.10+.55*np.maximum(ss(1-v/.22), ss((v-.78)/.22))+cav[y0:y0+k_, x0:x0+w]*.5+_noise(k_, w, 9, 77+x0+y0, 3)*.35, 0, 1); B[y0:y0+k_, x0:x0+w] = np.clip(.12+_noise(k_, w, 12, 78+x0+y0, 2)*.5, 0, 1)
        dn = lambda a: a.reshape(N//2, 2, N//2, 2, -1).mean((1, 3)).squeeze(); n = dn(n); n /= np.linalg.norm(n, axis=-1, keepdims=True); out_n.append(n*.5+.5); out_m.append(np.stack([dn(R), dn(G), dn(B)], -1))
    nrm, msk = np.concatenate(out_n, 1), np.concatenate(out_m, 1); save(ROOT+'coin_nrm.png', nrm); save(ROOT+'coin_mask.png', msk); return nrm, msk


def bake(nrm, msk, v):
    """권장식대로 액면의 색·ORM 을 합성한다(런타임 셰이더와 같은 식)."""
    from cards_ink import hexc
    lin = lambda c: np.array([(q/12.92 if q <= .04045 else ((q+.055)/1.055)**2.4) for q in hexc(c)]); R, G, B = msk[..., 0:1], msk[..., 1:2], msk[..., 2:3]; d = np.clip(R*v['dirt'], 0, 1); e = ss((B-v['edge_lo'])/(v['edge_hi']-v['edge_lo']))*v['edge_amt']*(1-d)
    c = lin(v['base'])*(1+(G-.5)*v['mottle'])*(1-d)+lin(v['patina'])*d; c = c*(1-e)+lin(v['edge'])*e; rough = np.clip(v['rough']+(G-.5)*.36+d*.26-e*.10, .06, 1); metal = v['metal']*(1-.72*d)*(1-e)+v['edge_metal']*e; srgb = np.where(c <= .0031308, c*12.92, 1.055*np.clip(c, 0, 1)**(1/2.4)-.055); return srgb, np.concatenate([1-.55*R, rough, metal], -1)


# ───────────────────────── 모델 ─────────────────────────
MM = .001


def model(name='coin', seg=48, bev=(0, 45, 90), hbev=(0, 45, 90), corner=.9, mat=None):
    """엽전 메시. 원점 = 아랫면 한가운데, 납작한 면이 XY. 법선은 해석식으로 직접 넣어 면은 평평하고 모서리만 둥글다."""
    import kit as K
    V, N_, F, UV = [], [], [], []

    def strip(rows):
        """rows: [(점들, 법선들, uv들)…] 를 이어 붙인다(점은 섬마다 새로 만든다)."""
        ids = []
        for p, n, uv in rows: ids.append(list(range(len(V), len(V)+len(p)))); V.extend(p); N_.extend(n); UV.extend(uv)
        for a, b in zip(ids[:-1], ids[1:]):
            for i in range(len(a)-1): F.append((a[i], a[i+1], b[i+1], b[i]))
        return ids

    def ring_out(rt, z, a, side, s_):
        t = np.arange(seg+1)/seg*2*np.pi; c, s = np.cos(t), np.sin(t); sg = 1 if side == 0 else -1; q = math.radians(a)
        return [(rt*x, rt*y, z) for x, y in zip(c, s)], [(math.sin(q)*x, math.sin(q)*y, sg*math.cos(q)) for x, y in zip(c, s)], [uv_face(s_*x, s_*y, side) for x, y in zip(c, s)]

    def uv_face(x, y, side): u, v = .5+(x if side == 0 else -x)/(2*HALF), .5+y/(2*HALF); return (u*.5+.5*side, v)

    def hole(h, c=corner):
        """구멍 테두리의 점과 안쪽 법선(반시계 방향, 마지막 = 처음)."""
        p, n = [], []; b = HOLE-corner
        for k in range(4):
            r = np.array([[math.cos(k*math.pi/2), -math.sin(k*math.pi/2)], [math.sin(k*math.pi/2), math.cos(k*math.pi/2)]])
            if corner > 0: p += [r@(h, -b), r@(h, b)]; n += [r@(-1, 0)]*2
            else: p += [r@(h, h)]; n += [r@(-.7071, -.7071)]
        return [tuple(q) for q in p+p[:1]], [tuple(q) for q in n+n[:1]]

    for side in (0, 1):
        sg = 1 if side == 0 else -1; zf = lambda d: T_-d if side == 0 else d; rows = []
        for a in bev: q = math.radians(a); rows.append(ring_out(R_-BEV+BEV*math.sin(q), zf(BEV*(1-math.cos(q))), a, side, R_-BEV+BEV*q))
        o = strip(rows)[0][:-1]; rows = []
        for a in hbev: q = math.radians(a); p, n = hole(HOLE+HBEV*(1-math.sin(q))); w, _ = hole(HOLE+HBEV-HBEV*q); rows.append(([(x, y, zf(HBEV*(1-math.cos(q)))) for x, y in p], [(math.sin(q)*x, math.sin(q)*y, sg*math.cos(q)) for x, y in n], [uv_face(x, y, side) for x, y in w]))
        i_ = strip(rows)[0][:-1]; ang = lambda k: math.atan2(V[k][1], V[k][0]) % (2*math.pi); o.sort(key=ang); i_.sort(key=ang); a = b = 0; A, B = len(o), len(i_)      # 바깥 원과 안쪽 네모 사이를 지퍼처럼 잇는다
        while a < A or b < B:
            na = ang(o[a % A])+2*math.pi*(a//A) if a < A else 9e9; nb = ang(i_[b % B])+2*math.pi*(b//B) if b < B else 9e9; na1 = ang(o[(a+1) % A])+2*math.pi*((a+1)//A); nb1 = ang(i_[(b+1) % B])+2*math.pi*((b+1)//B)
            if a < A and (na1 <= nb1 or b >= B): F.append((o[a % A], o[(a+1) % A], i_[b % B])); a += 1
            else: F.append((o[a % A], i_[(b+1) % B], i_[b % B])); b += 1
    # 옆면: 귀퉁이 조각 여덟 개를 돌아가며 쓴다
    P8 = [((x0+.0015)*.5+.5*s, y0+.004, (PW-.003)*.5, PH-.008) for s in (0, 1) for y0 in (0, 1-PH) for x0 in (0, 1-PW)]; order = [0, 5, 3, 6, 1, 4, 2, 7, 3, 0, 6, 5]; per = seg//12

    def wall(p, n, z0, z1, k): x, y, w, h = P8[k]; m = len(p)-1; u = [x+w*i/m for i in range(m+1)]; strip([([(*q, z1) for q in p], [(*q, 0) for q in n], [(a, 1-y) for a in u]), ([(*q, z0) for q in p], [(*q, 0) for q in n], [(a, 1-y-h) for a in u])])
    for j in range(12): t = (np.arange(per+1)+j*per)/seg*2*np.pi; wall([(R_*math.cos(a), R_*math.sin(a)) for a in t], [(math.cos(a), math.sin(a)) for a in t], BEV, T_-BEV, order[j])
    p, n = hole(HOLE)
    if corner > 0:
        for k in range(4): wall([p[2*k+1], p[2*k]], [n[2*k+1], n[2*k]], HBEV, T_-HBEV, order[k]); wall([p[2*k+2], p[2*k+1]], [n[2*k+2], n[2*k+1]], HBEV, T_-HBEV, order[k+4])
    else:
        for k in range(4): m = np.array(n[k])+n[k+1]; m = tuple(m/np.hypot(*m)); wall([p[k+1], p[k]], [m, m], HBEV, T_-HBEV, order[k])
    v, nn = np.array(V)*MM, np.array(N_); out = []
    for f in F:      # 감는 방향을 법선에 맞춘다
        a, b, c = v[f[0]], v[f[1]], v[f[2]]; out.append(f if np.dot(np.cross(b-a, c-a), nn[list(f)].sum(0)) > 0 else f[::-1])
    o = K.mesh(name, v, out, np.array(UV), mat); o.data.normals_split_custom_set_from_vertices([tuple(q/np.linalg.norm(q)) for q in nn]); K.tag(o, lm='none'); return o


def export():
    """coin.glb(본 모델)과 coin_lod.glb(멀리서 쓰는 가벼운 모델)."""
    import kit as K
    K.reset(); m = K.mat_tex('coin_metal', nrm=ROOT+'coin_nrm.png', color=hexc_('#e8a92f'), rough=.26, metal=1.)
    a = model('coin', mat=m); b = model('coin_lod', 24, (0, 90), (0, 90), 0, m)
    for o in (a, b): K.export_glb([o], ROOT+f'{o.name}.glb'); print(o.name, 'tris', K.tris([o]), 'dims(mm)', [round(x*1000, 2) for x in o.dimensions], 'verts', len(o.data.vertices))


def hexc_(s):
    from cards_ink import hexc; return hexc(s)


def variants(w=1024):
    """셰이더에서 합성하지 않을 때 쓰는 액면별 완성 텍스처(색·ORM)와 가벼운 webp 노멀·마스크."""
    from PIL import Image
    im = {k: Image.open(ROOT+f'coin_{k}.png') for k in ('nrm', 'mask')}; small = {k: np.asarray(v.resize((w, w//2), Image.LANCZOS)).astype(float)/255 for k, v in im.items()}; to = lambda a: Image.fromarray(np.clip(np.rint(a*255), 0, 255).astype(np.uint8)); n = 0
    for k, v in DENOM.items():
        for q, a in zip(('col', 'orm'), bake(small['nrm'], small['mask'], v)): f = ROOT+f'coin_{k}_{q}.webp'; to(a).save(f, quality=88, method=6); n += os.path.getsize(f)
    im['nrm'].save(ROOT+'coin_nrm.webp', quality=94, method=6); im['mask'].save(ROOT+'coin_mask.webp', quality=88, method=6); print('액면별 텍스처', n//1024, 'KB,', 'nrm', os.path.getsize(ROOT+'coin_nrm.webp')//1024, 'KB, mask', os.path.getsize(ROOT+'coin_mask.webp')//1024, 'KB')


def table_json():
    """런타임이 읽는 액면별 재질 표."""
    f = dict(note='색은 sRGB hex. R,G,B 는 coin_mask 채널. 아래 식은 선형 공간에서 계산한다.', formula=['d = clamp(R*dirt,0,1)', 'e = smoothstep(edge_lo,edge_hi,B)*edge_amt*(1-d)', 'col = mix(mix(base*(1+(G-0.5)*mottle), patina, d), edge, e)', 'rough = clamp(rough0+(G-0.5)*0.36+d*0.26-e*0.10, 0.06, 1)', 'metal = mix(metal0*(1-0.72*d), edge_metal, e)', 'ao = 1-0.55*R'], denominations={str(k): v for k, v in DENOM.items()}); json.dump(f, open(ROOT+'coin_materials.json', 'w'), ensure_ascii=False, indent=1)


# ───────────────────────── 미리보기 ─────────────────────────
def silk(K):
    """미리보기용 쪽빛 비단 놀이판(반지름 0.655m)."""
    n = 1024; x, y = K.uvgrid(n); w = .5+.25*np.sin(x*2*np.pi*256)*np.sign(np.sin(y*2*np.pi*128))+.25*np.sin(y*2*np.pi*256); g = K.fbm(n, n, 5, 5, 4, seed=3)
    c = np.stack([np.full((n, n), q) for q in K.to_lin(K.hexc('#10204a'))], -1)*(1+.35*g[..., None]+.25*(w[..., None]-.5)); K.save_png(ROOT+'tex/silk_col.png', K.to_srgb(c)); K.save_png(ROOT+'tex/silk_nrm.png', K.normal_map(w, .55)); K.save_png(ROOT+'tex/silk_orm.png', K.orm(1, .52+.10*g, 0))
    m = K.mat_tex('pv_silk', ROOT+'tex/silk_col.png', ROOT+'tex/silk_nrm.png', ROOT+'tex/silk_orm.png', sheen=.12); t = np.arange(96)/96*2*np.pi; import layout as L
    P_ = np.stack([np.stack([r*np.cos(np.r_[t, 0]), r*np.sin(np.r_[t, 0]), np.full(97, L.TABLE_Z)], -1) for r in (.0001, L.CLOTH_R)]); o = K.grid_surface('silk', P_, P_[..., :2]*9, mat=m, flip=True); return o


def denom_mats(K):
    nrm, msk = [np.asarray(__import__('PIL.Image', fromlist=['x']).open(ROOT+f'coin_{k}.png')).astype(float)/255 for k in ('nrm', 'mask')]; out = {}
    for k, v in DENOM.items(): c, o = bake(nrm, msk, v); K.save_png(ROOT+f'tex/coin{k}_col.png', c); K.save_png(ROOT+f'tex/coin{k}_orm.png', o); out[k] = K.mat_tex(f'pv_coin{k}', ROOT+f'tex/coin{k}_col.png', ROOT+'coin_nrm.png', ROOT+f'tex/coin{k}_orm.png')
    return out


def stack(K, base, mat, x, y, n, rg, z0=None, flip=(), up=None):
    """엽전 더미: 조금씩 어긋나고 돌아가 있다."""
    import layout as L
    z = L.TABLE_Z if z0 is None else z0; out = []
    for i in range(n):
        o = base.copy(); o.data = base.data.copy(); o.data.materials.clear(); o.data.materials.append(mat); K.link(o); top = i == n-1; j = .0016
        o.location = (x+rg.uniform(-j, j), y+rg.uniform(-j, j), z+i*T_*MM); o.rotation_euler = (0, 0, (up if top and up is not None else rg.uniform(0, 6.28)))
        if top and flip: o.rotation_euler = (0, math.pi, o.rotation_euler[2]); o.location.z += T_*MM
        out.append(o)
    return out


def preview(which='hero'):
    import kit as K, layout as L
    from cards_scene import fresh, stage
    rg = np.random.default_rng(4); fresh(K, 960, 540, 24); stage(K, rim=which == "game"); M = denom_mats(K); b = model('coin'); b.hide_render = True; ks = list(DENOM)
    if which == 'hero':      # 가까이: 앞면 한 줄, 뒷면 한 줄
        for i, k in enumerate(ks): x = (i-2)*.070; stack(K, b, M[k], x, -.030, 3, rg, up=0); stack(K, b, M[k], x, -.115, 1, rg, flip=(1,), up=0)
        cam = K.camera((0, -.40, .74), (0, -.066, .366), 26)
    elif which == 'mid':
        for i, k in enumerate(ks): stack(K, b, M[k], (i-2)*.075, .02*(i % 2), 4+2*((i*3) % 4), rg, up=rg.uniform(-.5, .5)); stack(K, b, M[ks[(i+2) % 5]], (i-2)*.075+.02, -.085-.02*(i % 2), 2+i % 3, rg, up=rg.uniform(-.5, .5))
        cam = K.camera((-.10, -.62, .60), (0, -.03, .375), 24)
    else: 
        for i, k in enumerate(ks): stack(K, b, M[k], (i-2)*.075, -.10+.02*(i % 2), 5+2*((i*3) % 4), rg, up=rg.uniform(-.5, .5))
        cam = K.preset_cam('main')
    for o in list(__import__('bpy').context.scene.objects):
        if o.name.startswith('coin') and o is not b: o.hide_render = False
    K.render(ROOT+f'preview/coins_{which}.png', cam)


def main(what=('tex', 'glb', 'hero', 'mid', 'game')):
    for w in what: {'tex': lambda: (textures(), variants(), table_json()), 'glb': export}.get(w, lambda: preview(w))()


if __name__ == '__main__': main(sys.argv[1:] or ('tex', 'glb', 'hero', 'mid', 'game'))
