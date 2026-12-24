"""월하정 — 재질 텍스처(마루·기둥·난간·화강암·기와·막새·눈·등·현판·짚신…). 모두 numpy/cairo 로 만들고, 만든 코드가 바뀌지 않았으면 다시 만들지 않는다."""
import hashlib, inspect, json, math, os, time
import numpy as np
import cairo
import kit as K
import pavilion_geo as G
import pavilion_dan as D

TAU = 2*math.pi
lin, srgb, hx = K.to_lin, K.to_srgb, K.hexc
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')), 'pavilion')
TEX = os.path.join(WORK, 'tex'); FONT = os.path.join(WORK, 'fonts')


def L3(h): return lin(np.array(hx(h)))
def mix(a, b, t): t = np.asarray(t)[..., None]; return a+(b-a)*t
def stretch(n, seed, fx, fy, o=4, g=.55): return K.fbm(n[0], n[1], fy, fx, o, g, seed=seed)


def gray_canvas(w, h, ss=2):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, w*ss, h*ss); c = cairo.Context(s); c.scale(ss, ss); c.set_source_rgb(0, 0, 0); c.paint(); return s, c


def read_canvas(s, w, h, ss=2, rgb=False):
    a = np.ndarray((h*ss, w*ss, 4), np.uint8, s.get_data())[..., 2::-1].astype(np.float64)/255; a = a.reshape(h, ss, w, ss, 3).mean((1, 3)); return a if rgb else a[..., 0]


def periodic1d(n, f, seed, o=4, g=.5):
    """주기 1D 노이즈 (n,) 대략 -1..1"""
    r = np.random.default_rng(seed); t = np.arange(n)/n*TAU; s = np.zeros(n); a = 1.; tot = 0
    for k in range(o): s += a*np.sin(t*f*2**k+r.uniform(0, TAU))*r.uniform(.6, 1); s += a*np.cos(t*(f*2**k+1)+r.uniform(0, TAU))*r.uniform(.3, .7); tot += a*1.3; a *= g
    return s/tot


# ───────────────────────── 마루: 수백 년 닦인 소나무 ─────────────────────────
FLOOR_PLANKS = 8   # 텍스처 가로로 널 8장(각 0.256 m), 세로 2.048 m 가 결 방향


def pav_floor(n=2048):
    P = FLOOR_PLANKS; pw = n//P; col = np.zeros((n, n, 3)); H = np.zeros((n, n)); R = np.zeros((n, n)); AO = np.ones((n, n)); rng = np.random.default_rng(12); Y = np.arange(n); yy = Y/n*TAU
    fib = K.fbm(n, n, 9, 430, 3, .6, seed=21); fib2 = K.fbm(n, n, 22, 720, 2, .6, seed=22); blot = K.fbm(n, n, 6, 6, 5, .55, seed=23); wear = K.fbm(n, n, 7, 14, 5, .55, seed=24); mott = K.fbm(n, n, 40, 70, 4, .6, seed=25); soft = K.fbm(n, n, 5, 60, 4, .6, seed=26)
    for k in range(P):
        sl = slice(k*pw, (k+1)*pw); x = ((np.arange(pw)+.5)/pw-.5)*.256; flat = k % 4 != 3
        # 나무 속심까지의 거리(판재를 켠 자리). 길이 2 m 에 한두 번만 흐르므로 길쭉한 판목 무늬가 된다
        px = rng.uniform(-.05, .05) if flat else rng.choice([-1, 1])*rng.uniform(.17, .26); d = rng.uniform(.030, .075) if flat else rng.uniform(.03, .08); am = rng.uniform(.014, .030)
        wx = .010*np.sin(yy+rng.uniform(0, 6))+.0035*np.sin(3*yy+rng.uniform(0, 6))+.0012*np.sin(7*yy+rng.uniform(0, 6)); wd = am*np.sin(yy+rng.uniform(0, 6))+.0045*np.sin(2*yy+rng.uniform(0, 6))+.0016*np.sin(5*yy+rng.uniform(0, 6))
        X = x[None]-px-wx[:, None]; r = np.hypot(X, d+wd[:, None]); dark = np.zeros((n, pw)); kh = np.zeros((n, pw))
        for _ in range([1, 0, 2, 0, 1, 0, 1, 0][k]):
            ky, kx, kr = rng.integers(0, n), rng.uniform(-.075, .075), rng.uniform(.006, .012); dy = ((Y-ky+n//2) % n-n//2)*.001; dd = np.hypot(dy[:, None]*.42, x[None]-kx); r = r+kr*1.5*np.exp(-(dd/(kr*2.0))**2); d2 = np.hypot(dy[:, None]*.85, x[None]-kx)
            a = np.arctan2(dy[:, None], x[None]-kx); e = kr*(1+.08*np.sin(3*a+k)+.05*np.sin(7*a)); m = K.smooth(1.10, .86, d2/e); ringk = .5+.5*np.cos(d2/kr*TAU*2.6); dark = np.maximum(dark, m*(.50+.26*ringk)); dark = np.maximum(dark, .42*K.smooth(1.7, 1.02, d2/e)*(1-m)); kh -= m*.5*ringk
        r = r+.00055*K.fbm(n, pw, 10, 6, 4, seed=71+k); f = rng.uniform(150, 210) if flat else rng.uniform(170, 240); t = r*f; g1 = np.random.default_rng(91+k); t = t+.38*np.interp(t, np.linspace(t.min(), t.max(), 60), g1.uniform(-1, 1, 60)); ti = np.floor(t).astype(int); s = t-ti
        gy, gx = np.gradient(t); gr = np.hypot(gx, gy); vis = K.smooth(.012, .050, gr)   # 나이테가 퍼지는 자리는 흐려진다
        w8 = g1.uniform(.35, 1.0, 400)[ti % 400]; late = K.smooth(.30, .88, s)*(1-K.smooth(.92, 1.0, s))*vis*w8
        a_, b_, c_ = [L3(h) for h in (('#96663a', '#7b4f2a', '#4b2b14'), ('#875731', '#6d4423', '#42240f'), ('#9f6d38', '#835628', '#523114'), ('#8d5d36', '#714828', '#462812'))[k % 4]]
        c = mix(a_, b_, np.clip(.45+.75*soft[:, sl]+.25*fib[:, sl], 0, 1)); c = mix(c, c_, np.clip(late*.66+.13*np.clip(fib2[:, sl], 0, 1), 0, 1)); c = mix(c, L3('#2a140a'), np.clip(dark, 0, .9)); c = c*(1+.20*blot[:, sl]+.07*mott[:, sl]+.11*fib[:, sl]+.05*fib2[:, sl])[..., None]
        ed = np.minimum(np.arange(pw), np.arange(pw)[::-1])/pw; grime = np.clip(K.smooth(.11, .0, ed)[None]*(.60+.6*blot[:, sl])+K.smooth(.022, .0, ed)[None]*.5, 0, 1); c = c*(1-.52*grime)[..., None]
        col[:, sl] = c; H[:, sl] = .85*late+.34*fib[:, sl]+.12*fib2[:, sl]+kh-.6*grime; pol = K.smooth(-.35, .45, wear[:, sl])*(1-.7*grime); R[:, sl] = .47-.19*pol-.05*late+.05*fib[:, sl]+.12*grime; AO[:, sl] = 1-.35*grime
    # 결을 따라 난 갈라짐, 눌린 자국, 잔 긁힘
    crack = np.clip(splits(n, n, 54, 41, 'v', 60, 620, 2.4, .05)+.6*splits(n, n, 170, 42, 'v', 25, 200, 1.2, .05), 0, 1); f1, _, idc = K.worley(n, n, 34, 34, seed=43); dent = K.smooth(.30, .05, f1)*(idc > .84)
    s_, c_ = gray_canvas(n, n, 1); r2 = np.random.default_rng(44)
    for _ in range(420):
        x0, y0, a, l = r2.uniform(0, n), r2.uniform(0, n), r2.normal(math.pi/2, .55), r2.uniform(20, 170); v = r2.uniform(.25, .9); c_.set_source_rgb(v, v, v); c_.set_line_width(r2.uniform(.6, 1.5)); c_.move_to(x0, y0); c_.curve_to(x0+math.cos(a)*l*.3, y0+math.sin(a)*l*.3, x0+math.cos(a+.06)*l*.6, y0+math.sin(a+.06)*l*.6, x0+math.cos(a)*l, y0+math.sin(a)*l); c_.stroke()
    sc = read_canvas(s_, n, n, 1); col = col*(1-.72*crack)[..., None]*(1-.14*dent)[..., None]; col = col*(1+.16*sc)[..., None]
    H = H-3.2*crack-1.3*dent-.6*sc; R = np.clip(R+.12*sc+.18*crack+.03*mott, .20, .85); AO = AO*(1-.5*crack)
    return dict(col=srgb(col), nrm=K.normal_map(K.blur(H, .6), .55), orm=K.orm(AO, R, 0))


# ───────────────────────── 석간주 칠한 나무 ─────────────────────────
def painted(h, w, seed, along='v', wearmask=None, crack=1.0, base='#6e2a1d'):
    """석간주 칠 나무: 결 방향(along)으로 갈라지고 닳는다. (선형색, 높이, 거칠기, ao). wearmask 0..1 = 나무가 드러날 정도."""
    f = (lambda fx, fl, o, g, s: K.fbm(h, w, fl, fx, o, g, seed=s)) if along == 'v' else (lambda fx, fl, o, g, s: K.fbm(h, w, fx, fl, o, g, seed=s))
    fib = f(max(8, (w if along == 'v' else h)//5), 7, 3, .6, seed+1); fib2 = f(max(6, (w if along == 'v' else h)//14), 5, 4, .6, seed+2); big = K.fbm(h, w, 5, 5, 5, .55, seed=seed+3); mid = K.fbm(h, w, 26, 26, 5, .6, seed=seed+4)
    b = L3(base); c = np.ones((h, w, 3))*b; c = mix(c, L3('#8a3a25'), .50*K.smooth(-.1, .7, big)); c = mix(c, L3('#4a1812'), .62*K.smooth(.05, .75, -big+.35*mid)); c = c*(1+.14*mid+.10*fib+.08*fib2)[..., None]
    # 세월에 뜬 흰 기운(백화)과 검댕
    c = mix(c, L3('#a5715c'), .16*K.smooth(.25, .75, K.fbm(h, w, 9, 9, 6, .62, seed=seed+5)))
    A = h*w/2**21; ck = splits(h, w, int(34*A), seed+6, along, 160, 1100, 3.4, .045); ck2 = splits(h, w, int(150*A), seed+7, along, 40, 330, 1.5, .05); ck = np.clip(ck+.7*ck2, 0, 1)*crack
    hgt = .35*fib+.45*fib2+.20*mid; rough = .47+.09*mid+.06*big+.05*fib; ao = 1-.6*ck
    # 닳음: 칠이 벗겨져 밝은 나무가 드러난다. 결을 따라 가장자리가 들쭉날쭉하다
    wm = np.zeros((h, w)) if wearmask is None else np.broadcast_to(wearmask, (h, w)); wn = wm+.34*fib2+.26*mid+.16*fib+.20*big; thin = K.smooth(.34, .62, wn); bare = K.smooth(.60, .74, wn)
    wood = mix(np.ones((h, w, 3))*L3('#a0683c'), L3('#6a3d20'), K.smooth(-.3, .5, fib+.6*fib2)); c = mix(c, c*1.25+L3('#2a0f08')*.4, .7*thin); c = mix(c, wood, .92*bare)
    hgt = hgt-1.3*bare+.5*(K.blur(bare, 2.5)-bare); rough = rough-.10*thin-.03*bare
    c = c*(1-.82*ck)[..., None]; hgt = hgt-4.2*ck; rough = rough+.2*ck
    return c, hgt, np.clip(rough, .24, .92), ao, bare


def splits(h, w, count, seed, along='v', lmin=60, lmax=700, wmax=2.6, wander=.05, tile=True):
    """나무 갈라짐: 결을 따라 가늘게 시작해 벌어졌다 닫히는 골. 0..1 그림(타일링)."""
    s, c = gray_canvas(w, h, 2); r = np.random.default_rng(seed); c.set_line_cap(cairo.LINE_CAP_ROUND); L_, W_ = (h, w) if along == 'v' else (w, h); cl = []
    while len(cl) < count:
        a, b = r.uniform(0, W_), r.uniform(0, L_)
        for _ in range(r.integers(1, 4)): cl.append((a+r.normal(0, 16), b+r.normal(0, 130)))
    for a, b in cl[:count]:
        l = lmin+(lmax-lmin)*r.random()**2.2; n = max(6, int(l/14)); t = np.linspace(0, 1, n); wk = np.cumsum(r.normal(0, wander, n))*l/n*1.6; wk -= np.linspace(wk[0], wk[-1], n)*.6; wd = wmax*(.35+.65*l/lmax)*np.sin(t*math.pi)**.75*(1+.35*np.sin(t*r.uniform(8, 20)+r.uniform(0, 6)))
        for off in ((0, 0), (0, L_), (0, -L_), (W_, 0), (-W_, 0)) if tile else ((0, 0),):
            p, q = a+wk+off[0], b+t*l+off[1]
            if q.max() < -5 or q.min() > L_+5 or p.max() < -5 or p.min() > W_+5: continue
            for i in range(n-1):
                v = .75+.25*r.random(); c.set_source_rgb(v, v, v); c.set_line_width(max(.35, (wd[i]+wd[i+1])/2))
                if along == 'v': c.move_to(p[i], q[i]); c.line_to(p[i+1], q[i+1])
                else: c.move_to(q[i], p[i]); c.line_to(q[i+1], p[i+1])
                c.stroke()
    return read_canvas(s, w, h, 2)


COL_V = 560/2048   # 기둥 텍스처 위쪽 이만큼이 주의초(높이 0.45 m), 나머지가 몸통


def paint_juui(c, w, h):
    """주의초: 기둥머리에 두른 비단 옷. 위에서 아래로 띠 → 연화·석류 줄 → 휘 → 늘어진 영락."""
    D.src(c, D.HAYEOP); c.rectangle(0, 0, w, h); c.fill(); y = 0
    def band(q, a):
        nonlocal y
        for t, col in q: c.rectangle(-2, y, w+4, t*a+.7); D.fill(c, col); y += t*a
    band([(10, D.MUK), (5, D.BUN)]+[(8, x) for x in D.RD[::-1]]+[(4, D.BUN), (3, D.MUK)]+[(7, x) for x in D.YL]+[(3, D.MUK), (4, D.BUN)]+[(8, x) for x in D.GR]+[(4, D.BUN), (3, D.MUK)], 1.0); y0 = y; n = 4; q = w/n
    # 아래로 늘어진 휘장: 휘를 90도 돌려 쓴다
    c.save(); c.translate(0, y0); c.rotate(math.pi/2); c.translate(0, -w)   # x: 아래쪽, y: 가로
    A = 78; bw = 40; x1 = h-y0-52
    seq = [D.GR, D.YL, D.RD, D.BL]
    for i in range(n):
        c.save(); c.rectangle(-5, i*q-.5, h+10, q+1); c.clip(); c.translate(0, i*q); xe = D.hwi(c, x1, q, A, seq, bw, D.wave, 0, q, 3.6, 2.4); xe = D.sil(c, xe-1, q, A, D.wave, 0, q, .8); D.left_of(c, xe, q, A, D.wave, 0, q); D.fill(c, D.BL[2]); c.restore()
    for i in range(n):
        yy = (i+.5)*q; D.seokryu(c, 158, yy, 40, D.RD, D.GR, 3, 1.8)
    for i in range(n+1):
        D.juhwa(c, 104, i*q, 48, 8, D.OR, D.YL, white=3, ink=1.8); D.gop(c, 26, i*q+q*.25, 22, 0, 1, D.GR, 2.6, 1.6); D.gop(c, 26, i*q-q*.25, 22, 0, -1, D.GR, 2.6, 1.6)
    for i in range(n): D.rosette(c, 62, (i+.5)*q, 60, 8, D.RD, D.GR, D.YL, 0, .36, True, 3.2, 1.8)
    # 영락 구슬: 봉우리 끝마다
    for i in range(2*n):
        tip = x1+6 if i % 2 == 0 else x1-A*(1-.80)+6; yy = (i+1)*q/2 if False else (i/2+.5)*q if i % 2 == 0 else ((i+1)//2)*q
        for j, (r, cc) in enumerate(((9, D.YL), (6.5, D.RD), (4.5, D.BL))): D.disc(c, tip+8+[0, 17, 29][j], yy, [(r+1.6, D.MUK), (r, D.BUN), (r-2, cc[1]), (r*.38, cc[0])])
    c.restore()


def pav_column(w=1024, h=2048):
    top = int(h*COL_V); y = (np.arange(h)+.5); z = np.where(y < top, 2.44-(y/top)*.45, 1.99*(1-(y-top)/(h-top)))   # 행 → 실제 높이(m)
    hand = np.exp(-((z-.92)/.36)**2)*.74+np.exp(-(np.clip(z-.05, 0, 9)/.13)**2)*.42-.06; side = .5+.5*K.fbm(h, w, 2, 3, 3, seed=65)
    c, hg, r, ao, bare = painted(h, w, 60, 'v', (hand[:, None]*(.35+.95*side)), 1.15)
    grime = np.exp(-(z/.16)**2)*.55; c = c*(1-grime*.75)[:, None, None]; glow = np.exp(-((z-.95)/.45)**2); r = r-.10*(glow[:, None]*side)
    # 물 흘러내린 자국
    drip = K.smooth(.10, .55, K.fbm(h, w, 2, 34, 4, .6, seed=66)); c = c*(1-.20*drip)[..., None]
    s, cx = gray_canvas(w, h, 2); D.src(cx, '#6e2a1d'); cx.paint(); cx.save(); cx.scale(1, top/600); paint_juui(cx, w, 600); cx.restore(); a = read_canvas(s, w, h, 2, True)
    al = lin(a); m = np.zeros(h); m[:top] = 1
    # 휘장 아래 자락은 톱니라서 몸통 석간주가 비친다: 그림에서 바탕색 화소를 가려낸다
    key = np.abs(a-np.array(hx('#6e2a1d'))).sum(-1) < .05; pm = m[:, None]*(~key); pm = np.where((y > top-1)[:, None], 0, pm)
    fib = K.fbm(h, w, 8, 200, 3, .6, seed=67); big = K.fbm(h, w, 5, 5, 5, seed=68); fl = K.fbm(h, w, 22, 80, 5, .62, seed=69)+.4*big; flake = K.smooth(.52, .62, fl)
    al = al*(1+.13*big+.09*fib)[..., None]; lum = (al@np.array([.2126, .7152, .0722]))[..., None]; al = K.lerp(al, lum, .10); al = mix(al, L3('#8f7f66'), .75*flake); ck = np.clip((c.mean(-1) < .012)*1., 0, 1)
    c = mix(c, al*(1-.0*ck)[..., None], pm)
    hg = hg+pm*(.8*K.blur(srgb(lum[..., 0]), .8)-1.2*flake); r = np.where(pm > .5, np.clip(.56+.06*big+.14*flake, .3, .9), r)
    return dict(col=srgb(c), nrm=K.normal_map(hg, .5), orm=K.orm(ao, r, 0))


# ───────────────────────── 난간 채색 시트 ─────────────────────────
PW, PH = 2048, 1024
PREG = {'SK': (0, 4, 2048, 190), 'SKR': (0, 204, 2048, 176), 'SKN': (0, 390, 2048, 96), 'GC0': (8, 500, 740, 280), 'GC1': (764, 500, 740, 280), 'GJ': (1520, 500, 214, 508), 'HY': (1750, 500, 290, 142), 'HYE': (1750, 656, 290, 60), 'GJE': (1750, 732, 290, 60), 'BUD': (1750, 808, 290, 200), 'BAN': (8, 796, 1496, 212)}
GC_SIZE = (.470, .178)   # 궁창 판 실제 크기


def puv(name):
    x, y, w, h = PREG[name]; return x/PW, 1-(y+h)/PH, (x+w)/PW, 1-y/PH


def pshape_uv(name, P, bb):
    x, y, w, h = PREG[name]; s, ox, oy = D.shape_map(name, w, h, bb); P = np.asarray(P); return np.stack([(x+ox+P[:, 0]*s)/PW, 1-(y+oy-P[:, 1]*s)/PH], -1)


def pav_rail():
    s, c = gray_canvas(PW, PH, 2); D.src(c, D.SEOK); c.paint(); N3, B3, R3, Y3, S3 = D.GR, D.BL, D.RD, D.YL, D.SG
    def reg(n):
        x, y, w, h = PREG[n]; c.save(); c.rectangle(x-5, y-5, w+10, h+10); c.clip(); c.translate(x, y); return w, h
    for i, n in enumerate(('GC0', 'GC1')):
        w, h = reg(n); hw, hh = w/2, h/2; sc = min((w)/GC_SIZE[0], h/GC_SIZE[1]); c.rectangle(-9, -9, w+18, h+18); D.fill(c, D.NOE)
        for d, col in ((9, D.BUN), (12.5, D.MUK), (15, N3[1]), (24, D.MUK), (26, D.NOE)): c.rectangle(d, d, w-2*d, h-2*d); D.fill(c, col)
        for sx in (-1, 1):
            for sy in (-1, 1): D.gop(c, hw+sx*(hw-46), hh+sy*(hh-46), 15, 0, sx*sy, (R3, B3)[i], 2.4, 1.6)
        Q = np.stack([hw+G.ANSANG[:, 0]*sc, hh-G.ANSANG[:, 1]*sc], -1); c.set_line_join(cairo.LINE_JOIN_ROUND)
        for d, col in ((25, D.MUK), (23, D.BUN), (20, (R3, Y3)[i][0]), (15, (R3, Y3)[i][1]), (9, (R3, Y3)[i][2]), (4, D.MUK)): D.poly(c, Q); D.line(c, col, d*2)
        D.poly(c, Q); D.fill(c, D.MUK); c.restore()
    # 계자다리: 윤곽을 따라 두른 빛넣기와 넝쿨
    w, h = reg('GJ'); bb = G.bbox(G.GYEJA); sc, ox, oy = D.shape_map('GJ', w, h, bb); Q = np.stack([ox+G.GYEJA[:, 0]*sc, oy-G.GYEJA[:, 1]*sc], -1); D.contour(c, Q, [(17, D.MUK), (15.4, S3[0]), (11, D.MUK), (9.4, D.BUN), (6.4, D.SEOK)], base='#7a2f1f')
    X = lambda x: ox+x/100*sc; Y = lambda y: oy-y/100*sc
    for col, lw in ((D.MUK, 17), (D.BUN, 14.4), (N3[0], 10), (N3[1], 6), (N3[2], 2.6)): c.move_to(X(12.8), Y(37)); c.curve_to(X(13.4), Y(30), X(8.5), Y(26.5), X(5.4), Y(20.5)); c.curve_to(X(3.6), Y(16.5), X(3.6), Y(12), X(3.9), Y(6)); c.set_line_cap(cairo.LINE_CAP_ROUND); D.line(c, col, lw)
    D.gop(c, X(8.6), Y(12.3), sc*.0165, .6, 1, B3, 2.8, 1.7); D.gop(c, X(10.6), Y(27.5), sc*.0115, .6, 1, Y3, 2.4, 1.5); D.juhwa(c, X(3.6), Y(4.4), sc*.020, 6, R3, Y3, white=2.4, ink=1.5); c.restore(); c.restore()
    # 하엽: 잎맥이 부챗살로 퍼지는 연잎
    w, h = reg('HY'); bb = G.bbox(G.HAYEOP); sc, ox, oy = D.shape_map('HY', w, h, bb); Q = np.stack([ox+G.HAYEOP[:, 0]*sc, oy-G.HAYEOP[:, 1]*sc], -1); D.contour(c, Q, [(20, N3[2]), (15, N3[1]), (10, N3[0]), (6.4, D.MUK), (5, D.BUN)], base='#184a3b')
    for a in np.linspace(-1.25, 1.25, 9): c.move_to(ox, oy-3); c.line_to(ox+math.sin(a)*150, oy-3-math.cos(a)*108); D.line(c, D.BUN, 2.3)
    D.disc(c, ox, oy-6, [(17, D.MUK), (15, D.BUN), (11, Y3[1]), (6, Y3[2])]); c.restore(); c.restore()
    w, h = reg('HYE'); c.rectangle(-9, -9, w+18, h+18); D.fill(c, N3[2]); c.restore()
    w, h = reg('GJE'); c.rectangle(-9, -9, w+18, h+18); D.fill(c, '#5c2117'); c.restore()
    # 엄지기둥 머리(연봉)
    w, h = reg('BUD'); c.rectangle(-9, -9, w+18, h+18); D.fill(c, N3[2])
    for i in range(7):
        for off, L_, cc in ((.5, 178, R3), (0, 150, R3)): D.petal(c, (i+off)*w/6, h+8, -math.pi/2, L_, 30, cc, 3, 1.8)
    c.rectangle(-9, h-18, w+18, 30); D.fill(c, Y3[1]); c.restore()
    # 난간 하방: 석간주 바탕에 녹색 박쥐 줄눈
    w, h = reg('BAN'); c.rectangle(-9, -9, w+18, h+18); D.fill(c, D.SEOK); c.restore()
    a = read_canvas(s, PW, PH, 2, True); al = lin(a)
    # 바탕(석간주) 재질 + 모서리 닳음
    wear = np.zeros((PH, PW)); yy = np.arange(PH)+.5
    for n, wd in (('SK', 13), ('SKN', 9)):
        x, y, w, h = PREG[n]; e = np.minimum(yy-y, y+h-yy); wear = np.maximum(wear, np.where((yy > y-4) & (yy < y+h+4), .92*np.exp(-(np.clip(e, 0, 999)/wd)**1.3), 0)[:, None])
    x, y, w, h = PREG['SKR']; t = (yy-y)/h; wear = np.maximum(wear, np.where((t > -.02) & (t < 1.02), .46*np.exp(-(((t-.27+.5) % 1-.5)/.17)**2), 0)[:, None])
    wear = wear*np.clip(.62+1.15*K.fbm(PH, PW, 40, 9, 4, .6, seed=86)+.5*K.fbm(PH, PW, 30, 60, 3, .6, seed=87), .05, 1.15); c0, hg, r, ao, bare = painted(PH, PW, 80, 'u', wear, .9); base = np.abs(a-np.array(hx(D.SEOK))).sum(-1) < .035; pm = np.where(base, 0., 1.)
    big = K.fbm(PH, PW, 6, 10, 5, seed=88); fib = K.fbm(PH, PW, 160, 8, 3, .6, seed=89); fl = K.fbm(PH, PW, 60, 34, 5, .62, seed=90)+.4*big; flake = K.smooth(.50, .60, fl); lum = (al@np.array([.2126, .7152, .0722]))[..., None]
    al = K.lerp(al, lum*np.array([1.03, 1, .92]), .12)*(1+.15*big+.09*fib)[..., None]; al = mix(al, L3('#8f7f66'), .55*flake); al = mix(al, L3('#5a3d27'), .8*K.smooth(.60, .70, fl))
    c1 = mix(c0, al, pm); hg = hg*(1-.4*pm)+pm*(.7*K.blur(srgb(lum[..., 0]), .8)-1.3*flake); r = np.where(pm > .5, np.clip(.55+.06*big+.15*flake, .3, .9), r)
    return dict(col=srgb(c1), nrm=K.normal_map(hg, .5), orm=K.orm(ao, r, 0))


# ───────────────────────── 돌·기와·눈 ─────────────────────────
def pav_granite(n=1024):
    f1, f2, i1 = K.worley(n, n, 190, 190, seed=1); g1, g2, i2 = K.worley(n, n, 120, 120, seed=2); b1, _, i3 = K.worley(n, n, 90, 90, seed=3); big = K.fbm(n, n, 4, 4, 6, .55, seed=4); mid = K.fbm(n, n, 20, 20, 5, .6, seed=5)
    c = np.ones((n, n, 3))*L3('#8d8c88'); c = mix(c, L3('#b0aca3'), .75*K.smooth(.45, .75, i1)); c = mix(c, L3('#726f6d'), .75*K.smooth(.62, .85, i2)*K.smooth(.5, .2, g1)); c = mix(c, L3('#a48d7c'), .30*K.smooth(.80, .95, i2)); bi = K.fbm(n, n, 130, 130, 3, .62, seed=33)+.35*K.fbm(n, n, 9, 9, 3, seed=34); c = mix(c, L3('#2b2b2e'), .80*K.smooth(.40, .56, bi)); c = mix(c, L3('#c2beb5'), .5*K.smooth(.40, .60, K.fbm(n, n, 110, 110, 3, .62, seed=35)))
    c = c*(1+.20*big+.10*mid)[..., None]
    # 정으로 쪼은 자국: 잔 구멍 + 비스듬한 골
    p1, _, ip = K.worley(n, n, 62, 62, seed=6); pit = K.smooth(.34, .04, p1)*(ip > .35); q1, _, iq = K.worley(n, n, 30, 30, seed=7); chip = K.smooth(.42, .10, q1)*(iq > .72); w = K.fbm(n, n, 8, 8, 4, seed=8)*14
    Y, X = np.mgrid[0:n, 0:n]; g = (.5+.5*np.sin((X*3+Y*5)/n*TAU*7+w*.35))**3*K.smooth(-.1, .4, K.fbm(n, n, 10, 10, 3, seed=9)); H = .8*mid+1.0*big*2-1.7*pit-2.3*chip+.55*g+.25*(i1-.5); cav = np.clip(.55*pit+.7*chip, 0, 1)
    moss = K.smooth(.30, .62, K.fbm(n, n, 7, 7, 6, .62, seed=10)); c = mix(c, L3('#565a52'), .42*moss); c = c*(1-.34*cav)[..., None]; r = np.clip(.76+.08*mid-.10*(i1 > .7)+.08*cav, .45, .97)
    return dict(col=srgb(c), nrm=K.normal_map(K.blur(H, .55), .85), orm=K.orm(1-.42*cav, r, 0))


def pav_giwa(n=1024):
    """기와 살: 연기를 먹여 구운 은회색 흙. 세로가 물 흐르는 방향."""
    big = K.fbm(n, n, 4, 4, 6, .56, seed=1); mid = K.fbm(n, n, 24, 24, 5, .6, seed=2); st = K.fbm(n, n, 5, 90, 4, .6, seed=3); g = K.fbm(n, n, 170, 170, 2, .6, seed=4); f1, _, i = K.worley(n, n, 26, 26, seed=5)
    c = np.ones((n, n, 3))*L3('#3d4045'); c = mix(c, L3('#5b6066'), K.smooth(-.1, .6, big+.3*st)); c = mix(c, L3('#26282c'), .8*K.smooth(.05, .6, -big+.4*mid)); c = c*(1+.18*mid+.14*st+.10*g)[..., None]
    li = K.smooth(.16, .36, K.fbm(n, n, 46, 46, 5, .66, seed=7)*.8+.55*K.fbm(n, n, 5, 5, 4, seed=8)); c = mix(c, L3('#7f867c'), .42*li); wh = K.smooth(.32, .62, K.fbm(n, n, 12, 12, 6, .62, seed=6)); c = mix(c, L3('#83878a'), .30*wh)
    H = .7*mid+.8*st+.5*g+.8*li+1.2*big; return dict(col=srgb(c), nrm=K.normal_map(H, .6), orm=K.orm(1-.15*K.smooth(0, .6, -mid), np.clip(.56+.10*mid-.08*st+.16*li+.05*big, .34, .92), 0))


MREG = {'S0': (8, 8, 480, 480), 'S1': (504, 8, 512, 480), 'AM': (8, 504, 1008, 300), 'PL': (0, 820, 1024, 200)}


def muv(n): x, y, w, h = MREG[n]; return x/1024, 1-(y+h)/1024, (x+w)/1024, 1-y/1024


def pav_maksae(n=1024):
    """막새 부조: 수막새 연화문·귀면(도깨비)문, 암막새 당초문. 높이맵을 그려 노멀과 그늘을 얻는다."""
    s, c = gray_canvas(n, n, 2)
    def g(v): c.set_source_rgb(v, v, v)
    g(.30); c.paint()
    def dome(x, y, r, a, b, sx=1., sy=1., rot=0.):
        c.save(); c.translate(x, y); c.rotate(rot); c.scale(sx, sy); p = cairo.RadialGradient(0, 0, 0, 0, 0, r)
        for t in np.linspace(0, 1, 9): v = a+(b-a)*math.sqrt(max(0, 1-t*t)); p.add_color_stop_rgb(t, v, v, v)
        c.set_source(p); c.new_sub_path(); c.arc(0, 0, r, 0, TAU); c.fill(); c.restore()
    def ring(x, y, r, lw, v): g(v); c.set_line_width(lw); c.new_sub_path(); c.arc(x, y, r, 0, TAU); c.stroke()
    # 수막새 1: 여덟잎 복엽 연화 + 연주문
    x, y, w, h = MREG['S0']; cx, cy = x+w/2, y+h/2; R = 238; g(.62); c.arc(cx, cy, R, 0, TAU); c.fill(); g(.22); c.arc(cx, cy, R-40, 0, TAU); c.fill(); ring(cx, cy, R-20, 26, .74)
    for i in range(32): a = i*TAU/32; dome(cx+(R-20)*math.cos(a), cy+(R-20)*math.sin(a), 9.5, .74, .95)
    for i in range(8):
        a = i*TAU/8+TAU/16; c.save(); c.translate(cx, cy); c.rotate(a)
        for k, v in ((1., .44), (.86, .60)): D.petal_path(c, 186*k, 56*k, .04); g(v); c.fill()
        c.restore()
        for sy in (-1, 1): dome(cx+math.cos(a)*118-math.sin(a)*22*sy, cy+math.sin(a)*118+math.cos(a)*22*sy, 46, .60, .86, 1.25, .42, a+sy*.10)
        b = a+TAU/16; dome(cx+math.cos(b)*168, cy+math.sin(b)*168, 20, .22, .60, 1.4, .7, b)
    g(.40); c.arc(cx, cy, 58, 0, TAU); c.fill(); ring(cx, cy, 54, 9, .80); dome(cx, cy, 46, .52, .78)
    for i in range(7): a = i*TAU/6; q = 0 if i == 6 else 27; dome(cx+q*math.cos(a), cy+q*math.sin(a), 8, .70, .98)
    # 수막새 2: 귀면 — 부릅뜬 눈, 뭉툭한 코, 송곳니, 말린 눈썹과 뿔
    x, y, w, h = MREG['S1']; cx, cy = x+w/2, y+h/2; g(.62); c.arc(cx, cy, R, 0, TAU); c.fill(); g(.24); c.arc(cx, cy, R-40, 0, TAU); c.fill(); ring(cx, cy, R-20, 26, .74)
    for i in range(32): a = i*TAU/32; dome(cx+(R-20)*math.cos(a), cy+(R-20)*math.sin(a), 9.5, .74, .95)
    dome(cx, cy+10, 170, .30, .56, 1.0, .98)
    for sx in (-1, 1):
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        for lw, v in ((30, .56), (18, .80), (7, .93)): g(v); c.set_line_width(lw); c.move_to(cx+sx*26, cy-46); c.curve_to(cx+sx*50, cy-96, cx+sx*110, cy-98, cx+sx*142, cy-52); c.curve_to(cx+sx*150, cy-30, cx+sx*126, cy-22, cx+sx*122, cy-40); c.stroke()
        for lw, v in ((26, .50), (15, .78), (6, .92)): g(v); c.set_line_width(lw); c.move_to(cx+sx*34, cy-98); c.curve_to(cx+sx*44, cy-140, cx+sx*84, cy-150, cx+sx*96, cy-168); c.stroke()
        dome(cx+sx*66, cy-26, 44, .34, .46); ring(cx+sx*66, cy-26, 38, 9, .76); dome(cx+sx*66, cy-26, 30, .50, 1.0); g(.36); c.arc(cx+sx*62, cy-24, 8, 0, TAU); c.fill()
        dome(cx+sx*96, cy+44, 46, .42, .78, 1, .82, sx*.3); dome(cx+sx*24, cy+26, 22, .55, .90, 1.1, .85)
        for q, lw, v in ((0, 13, .74), (0, 5, .9)): g(v); c.set_line_width(lw); c.move_to(cx+sx*118, cy+66); c.curve_to(cx+sx*150, cy+72, cx+sx*158, cy+100, cx+sx*128, cy+116); c.curve_to(cx+sx*112, cy+118, cx+sx*112, cy+102, cx+sx*124, cy+100); c.stroke()
    dome(cx, cy+6, 34, .50, .98, .82, 1.25); g(.12); c.move_to(cx-94, cy+74); c.curve_to(cx-60, cy+58, cx+60, cy+58, cx+94, cy+74); c.curve_to(cx+70, cy+134, cx-70, cy+134, cx-94, cy+74); c.fill()
    g(.72); c.set_line_width(11); c.move_to(cx-98, cy+76); c.curve_to(cx-60, cy+54, cx+60, cy+54, cx+98, cy+76); c.stroke(); c.move_to(cx-94, cy+80); c.curve_to(cx-66, cy+142, cx+66, cy+142, cx+94, cy+80); c.stroke()
    for i in range(6): g(.80); c.rectangle(cx-49+i*17, cy+66, 14, 21); c.fill()
    for sx in (-1, 1): g(.96); c.move_to(cx+sx*52, cy+64); c.line_to(cx+sx*76, cy+68); c.line_to(cx+sx*60, cy+112); c.close_path(); c.fill()
    # 암막새: 당초 넝쿨
    x, y, w, h = MREG['AM']; g(.60); c.rectangle(x-4, y-4, w+8, h+8); c.fill(); g(.24); c.rectangle(x+22, y+26, w-44, h-52); c.fill(); cx, cy = x+w/2, y+h/2
    for i in range(46): dome(x+22+(i+.5)*(w-44)/46, y+13, 8, .60, .88); dome(x+22+(i+.5)*(w-44)/46, y+h-13, 8, .60, .88)
    dome(cx, cy, 66, .30, .60)
    for a in range(5): b = math.pi*(1.0+a*.25)*1.0; c.save(); c.translate(cx, cy+40); c.rotate(b); D.petal_path(c, 104, 22); g(.80); c.fill(); D.petal_path(c, 76, 12); g(.62); c.fill(); c.restore()
    dome(cx, cy+44, 26, .6, .96)
    for sx in (-1, 1):
        c.set_line_cap(cairo.LINE_CAP_ROUND)
        for lw, v in ((26, .50), (15, .78), (6, .94)):
            g(v); c.set_line_width(lw); c.move_to(cx+sx*52, cy+60)
            for k in range(4): X0 = 52+k*104; s_ = 1 if k % 2 else -1; c.curve_to(cx+sx*(X0+30), cy-s_*(-70), cx+sx*(X0+74), cy-s_*(-70), cx+sx*(X0+104), cy+(0 if k < 3 else 10))
            c.stroke()
            for k in range(4): X0 = 52+k*104+52; s_ = 1 if k % 2 else -1; c.move_to(cx+sx*(X0-34), cy+s_*30); c.curve_to(cx+sx*(X0-20), cy-s_*58, cx+sx*(X0+44), cy-s_*50, cx+sx*(X0+26), cy-s_*8); c.curve_to(cx+sx*(X0+14), cy+s_*10, cx+sx*(X0-6), cy-s_*6, cx+sx*(X0+8), cy-s_*20); c.stroke()
    h0 = read_canvas(s, n, n, 2); hb = .55*K.blur(h0, 1.4)+.45*K.blur(h0, 3.6); base = pav_giwa(n); mid = K.fbm(n, n, 30, 30, 5, .6, seed=9); pit = K.smooth(.45, .75, K.fbm(n, n, 60, 60, 3, seed=8))
    occ = np.clip((K.blur(hb, 9)-hb)*5.5, 0, 1); up = np.clip((hb-K.blur(hb, 6))*7, 0, 1); al = lin(base['col'])*1.75; al = al*(1-.74*occ)[..., None]; al = mix(al, L3('#a3a9ad'), .55*up); x, y, w, h = MREG['PL']
    # 서리와 싸라기눈: 위를 보는 비탈과 오목한 턱에 하얗게 낀다(빛이 없는 처마 그늘에서도 무늬가 읽히게)
    gy = np.gradient(K.blur(h0, 1.8), axis=0); fr = np.clip(K.smooth(.004, .030, gy)*(.55+.9*np.clip(.5+mid, 0, 1))+.35*K.smooth(.30, .62, K.fbm(n, n, 9, 9, 5, .6, seed=12)), 0, 1); fr[y-8:] *= .4; al = mix(al, np.array([.52, .62, .72]), .72*fr); hb[y-8:] = .3
    return dict(col=srgb(al), nrm=K.normal_map(hb*26+.5*mid-.8*pit, .62, wrap=False), orm=K.orm(1-.65*occ, np.clip(.60+.08*mid-.12*up+.10*occ, .3, .95), 0))


def pav_snow(n=1024):
    """눈: 알갱이가 보이는 마른 눈. 색은 거의 흰색, 요철은 완만한 뭉침과 자잘한 결정. (한 장 = 1.25 m)"""
    big = K.fbm(n, n, 3, 3, 6, .5, seed=1); mid = K.fbm(n, n, 11, 11, 5, .50, seed=2); fin = K.fbm(n, n, 48, 48, 4, .62, seed=6); g = K.fbm(n, n, 170, 170, 2, .7, seed=3); f1, _, i = K.worley(n, n, 200, 200, seed=4); f2, _, j = K.worley(n, n, 46, 46, seed=9)
    clump = (j > .80)*K.smooth(.42, .08, f2)          # 가지에서 떨어진 작은 눈송이 뭉치
    c = np.ones((n, n, 3))*np.array([.79, .825, .87]); c = c*(1+.030*big+.020*mid+.014*fin+.014*g)[..., None]; c = mix(c, np.array([.60, .69, .82]), .13*K.smooth(.0, .7, -mid-.3*fin))
    H = 2.3*mid+.85*fin+.42*g+.35*(1-f1)+1.1*clump; sp = (i > .965)*K.smooth(.45, .15, f1); r = np.clip(.72+.06*mid-.45*sp+.05*g, .16, .92)
    return dict(col=srgb(c), nrm=K.normal_map(H, .55), orm=K.orm(1-.10*K.smooth(0, .6, -mid), r, 0))


def snow_film(w, h, back, rough, seed=0, streak=1., snow=(.462, .668, .872)):
    """바닥에 얇게 날린 눈막. 가로로 이어지고 v=1(위)은 빈틈없는 눈, v=0 으로 갈수록 알갱이로 흩어진다.
    실시간에서는 알파를 0.42 에서 잘라 쓰므로: 알갱이는 1, 틈은 0.37, 막이 끝난 곳은 0.03 을 준다. 가까이서는 틈으로 진짜 바닥이 보이고,
    멀어져 밉맵으로 뭉개지면 바닥색(back)이 미리 섞인 불투명한 막이 되어 종이처럼 찢긴 윤곽이 생기지 않는다. 반투명으로 섞어도 같은 모습이다."""
    v = 1-(np.arange(h)+.5)/h; V = v[:, None]*np.ones(w); X = (np.arange(w)+.5)/w*np.ones((h, 1)); N = lambda fy, fx, o, g, s: K.fbm(h, w, fy, fx, o, g, seed=seed+s); warp = N(3, 4, 4, .5, 8); big = N(2, 4, 5, .5, 1); med = N(7, 15, 5, .58, 2); fine = N(60, 120, 4, .62, 3)
    # 난간 틈에서 비스듬히 뻗는 바람결
    st = np.zeros((h, w))
    for f, am, sd in ((7, 1., 5), (15, .55, 6), (29, .30, 7)):
        n1 = periodic1d(w, f, seed+sd, 3, .6); u = ((X+.16*(1-V)+.035*warp) % 1)*w; i0 = u.astype(int) % w; fr = u-np.floor(u); st += am*(n1[i0]*(1-fr)+n1[(i0+1) % w]*fr)
    t = 1.62*V**1.15-.50+.40*big+.17*med+.30*streak*st*(.30+.70*(1-V)); cov = K.smooth(-.04, 1.02, t)*K.smooth(.0, .10, V); cov = K.lerp(cov, 1., K.smooth(.72, .92, V+.10*med))
    # 알갱이: 덮인 비율이 cov 와 같도록 순위로 끊는다
    rng = np.random.default_rng(seed+4); g = K.blur(rng.random((h, w)), .8)+.55*K.blur(rng.random((h, w)), 1.9)*2.4+.05*fine; g = (np.argsort(np.argsort(g, axis=None))/(w*h)).reshape(h, w); gr = K.smooth(g*1.10-.12, g*1.10+.10, cov)
    fl = np.zeros((h, w))      # 드문 눈송이
    for cells, r0, dens in ((58, .22, .16), (105, .24, .22)): f1, _, i = K.worley(h, w, cells, cells*2, seed=seed+cells); fl = np.maximum(fl, (i < dens*K.smooth(.02, .45, cov))*K.smooth(r0, r0*.35, f1))
    gr = np.maximum(gr, fl*.95); al = np.maximum(np.maximum(gr, .37*K.smooth(.004, .05, cov)), .03)
    sn = np.array(snow)*(1+.05*fine+.05*K.blur(g-.5, 1.))[..., None]; bk = np.asarray(back)*(1-.22*K.smooth(.1, .9, cov))[..., None]*(1+.10*med)[..., None]; c = K.lerp(bk, sn, gr[..., None])
    return dict(col=np.dstack([srgb(np.clip(c, 0, 1)), al]), nrm=K.normal_map(.7*K.blur(gr, .8)+.35*fine+1.6*K.blur(cov, 6), .7), orm=K.orm(np.ones((h, w)), K.lerp(rough, .80, gr), 0))


def pav_snowdust(w=1024, h=512):
    """마루 위 눈막. 바탕은 마루 널의 평균색."""
    return snow_film(w, h, (.168, .066, .016), .42)


def pav_snowdust_st(w=1024, h=512):
    """섬돌·기단 위 눈막. 바탕은 화강석의 평균색."""
    return snow_film(w, h, (.225, .212, .190), .78, seed=40, streak=.6, snow=(.74, .79, .85))


# ───────────────────────── 쇠붙이·칠·술·얼음·짚 ─────────────────────────
def pav_brass(n=512):
    big = K.fbm(n, n, 4, 4, 6, .56, seed=1); mid = K.fbm(n, n, 18, 18, 5, .6, seed=2); br = K.fbm(n, n, 90, 4, 4, .6, seed=3); c = np.ones((n, n, 3))*L3('#c49a52'); c = mix(c, L3('#e0bd78'), K.smooth(0, .7, big)); pat = K.smooth(.08, .55, big*.6+.7*mid); c = mix(c, L3('#5a4527'), .72*pat); ver = K.smooth(.40, .62, K.fbm(n, n, 9, 9, 6, .62, seed=5)); c = mix(c, L3('#4c7466'), .55*ver)
    return dict(col=srgb(c*(1+.10*br)[..., None]), nrm=K.normal_map(.5*mid+.5*br+.9*ver, .6), orm=K.orm(1-.2*pat, np.clip(.27+.20*pat+.05*br+.25*ver, .16, .8), 1-.55*ver-.12*pat))


def pav_lacquer(n=512):
    """등 살대·현판 틀: 옻을 먹인 짙은 밤빛 나무. 세로가 결."""
    fib = K.fbm(n, n, 5, 110, 4, .6, seed=1); big = K.fbm(n, n, 4, 4, 5, seed=2); mid = K.fbm(n, n, 20, 40, 5, .6, seed=3); c = np.ones((n, n, 3))*L3('#2c150d'); c = mix(c, L3('#4d2817'), K.smooth(.0, .7, fib+.4*big)); c = mix(c, L3('#120806'), .6*K.smooth(.1, .7, -big+.3*mid)); return dict(col=srgb(c*(1+.12*mid)[..., None]), nrm=K.normal_map(.9*fib+.3*mid, .55), orm=K.orm(1, np.clip(.34+.09*mid+.07*fib, .18, .7), 0))


def pav_tassel(w=256, h=512):
    """술: 꼬인 명주실 가닥. 위 1/8 은 매듭 부분."""
    x = np.arange(w)/w; y = np.arange(h)/h; X, Y = np.meshgrid(x, y); t = X*22+.6*np.sin(Y*TAU*1.0+X*TAU*2)+K.fbm(h, w, 3, 6, 3, seed=1)*.8; s = (t % 1); th = np.sin(s*math.pi)**.6; idn = np.random.default_rng(2).random(64)[(np.floor(t).astype(int)) % 22]; tw = .5+.5*np.sin((Y*70+s*1.6)*TAU); c = np.ones((h, w, 3))*L3('#b8321f'); c = mix(c, L3('#d8553a'), idn*.7); c = c*(.30+.70*th*(.80+.20*tw))[..., None]
    kn = Y < .125; k2 = .5+.5*np.sin((X*14+Y*40)*TAU); c = np.where(kn[..., None], L3('#c99236')*(.45+.6*k2)[..., None], c); return dict(col=srgb(c), nrm=K.normal_map(th*3.2+tw*.5*th, .9, wrap=True), orm=K.orm(.45+.55*th, .62-.12*th, 0))


def pav_ice(w=256, h=512):
    """고드름: 반투명 얼음. 알파 = 두께감(가장자리·기포 줄이 희다)."""
    y = (np.arange(h)+.5)/h; st = K.fbm(h, w, 3, 26, 4, .6, seed=1); rg = K.fbm(h, w, 34, 5, 4, .6, seed=2); bub = K.smooth(.36, .66, K.fbm(h, w, 10, 22, 5, .62, seed=3)); rt = K.smooth(.26, .0, y)[:, None]; tp = K.smooth(.70, 1., y)[:, None]; c = np.ones((h, w, 3))*np.array([.66, .80, .91]); c = mix(c, np.array([.90, .94, .97]), np.clip(.45*bub+.34*K.smooth(.1, .6, st)+.75*rt+.25*tp, 0, 1)); al = np.clip(.60+.26*bub+.16*st+.36*rt+.18*tp, .52, .97)
    return dict(col=np.dstack([srgb(c), al]), nrm=K.normal_map(3.0*st+4.0*rg+.8*bub, .8), orm=K.orm(1, np.clip(.07+.14*bub+.03*st, .03, .4), 0))


def pav_straw(n=1024):
    """짚신: 새끼를 옆으로 엮은 바닥(위 절반)과 꼰 새끼줄(아래 절반)."""
    X, Y = K.uvgrid(n); H = np.zeros((n, n))
    # 위: 가로로 촘촘히 엮은 결 (한 줄마다 반 칸 어긋난 매듭)
    rows, cols = 26, 9; v = (Y*2 % 1)*rows; r = np.floor(v); fv = v-r; u = X*cols+.5*(r % 2)+.05*np.sin(v*3); fu = u % 1; wv = np.sin(fv*math.pi)**.7*(.62+.38*np.sin(fu*math.pi)**.6); tw = .5+.5*np.sin((X*150+fv*1.3*np.where(r % 2, 1, -1))*TAU); fibr = K.fbm(n, n, 120, 14, 3, .6, seed=1); top = wv*(.84+.10*tw+.10*fibr); idr = np.random.default_rng(1).random(400)[((r*17+np.floor(u)*7) % 400).astype(int)]
    # 아래: 굵은 두 가닥 꼬임
    n2 = 8; v2 = (Y*2 % 1)*n2; r2 = np.floor(v2); f2 = v2-r2; ph = X*26+f2*.9; pl = np.sin((ph % 1)*math.pi)**.6; body = np.sin(f2*math.pi)**.6; st = .5+.5*np.sin((X*26*7+f2*9)*TAU); bot = body*(.45+.55*pl)*(.86+.14*st); idb = np.random.default_rng(2).random(400)[((r2*13+np.floor(ph)*5) % 400).astype(int)]
    m = Y < .5; H = np.where(m, top, bot); idv = np.where(m, idr, idb); c = mix(np.ones((n, n, 3))*L3('#bd9f66'), L3('#e2cd98'), idv); c = mix(c, L3('#8a6b3c'), .50*K.smooth(.50, .0, H)); c = c*(.50+.58*H+.12*fibr)[..., None]; c = mix(c, L3('#8b7a55'), .28*K.smooth(.1, .6, K.fbm(n, n, 5, 5, 5, seed=3)))
    return dict(col=srgb(c), nrm=K.normal_map(K.blur(H, .7)*9+fibr*.7, .8), orm=K.orm(.4+.6*H, np.clip(.82-.10*H, .5, .95), 0))


# ───────────────────────── 등불 ─────────────────────────
def flame_field(U, V, cy=.36, sx=.42, sy=.40):
    """등 속 불꽃이 종이에 만드는 밝기: 낮은 중심의 뜨거운 심 + 위로 길게 퍼지는 빛. V: 0=아래, 1=위."""
    d = np.hypot((U-.5)/sx, np.where(V > cy, (V-cy)/(sy*1.35), (V-cy)/(sy*.85))); core = np.exp(-(d*1.55)**2); halo = np.exp(-(d*.86)**2); return core, halo


def pav_hanji(n=1024):
    """큰 등의 한지 창: 가로 2×세로 1 로 두 장. 가로 512 = 0.23 m, 세로 1024 = 0.44 m. 살대는 메시라서 그림자만 번진다."""
    w = n//2; cols, ems, hs, rs = [], [], [], []
    for k in range(2):
        U, V = np.meshgrid((np.arange(w)+.5)/w, 1-(np.arange(n)+.5)/n); rng = np.random.default_rng(5+k); s, c = gray_canvas(w, n, 2)
        for _ in range(900):   # 닥나무 섬유
            x, y, a, l = rng.uniform(-20, w+20), rng.uniform(-20, n+20), rng.uniform(0, TAU), rng.uniform(16, 90); v = rng.uniform(.15, .8); c.set_source_rgba(v, v, v, .75); c.set_line_width(rng.uniform(.5, 1.7)); c.move_to(x, y); b = a+rng.normal(0, .9); c.curve_to(x+math.cos(a)*l*.4, y+math.sin(a)*l*.4, x+math.cos(b)*l*.7, y+math.sin(b)*l*.7, x+math.cos(b)*l, y+math.sin(b)*l); c.stroke()
        fib = read_canvas(s, w, n, 2); cloud = K.fbm(n, w, 10, 5, 6, .6, seed=31+k); fine = K.fbm(n, w, 120, 60, 3, .6, seed=33+k); lay = K.fbm(n, w, 3, 2, 4, seed=35+k)
        core, halo = flame_field(U, V, .34, .46, .40); ed = np.minimum(U, 1-U); ev = np.minimum(V, 1-V); vign = K.smooth(0, .16, ed)*.55+.45; vign = vign*(K.smooth(0, .08, ev)*.55+.45); lum = (.045+.40*halo+1.02*core)*vign*(1+.26*cloud+.10*fine+.12*lay); trans = 1-.52*fib
        # 살대가 종이에 붙은 자리의 번진 그림자 (메시 살대와 같은 배치)
        sh = np.zeros((n, w))
        for (x0, y0, x1, y1) in LATTICE:
            if abs(x1-x0) < 1e-6: d = np.abs(U-x0)*.23; e = np.clip(np.maximum(y0-V, V-y1), 0, 9)*.44
            else: d = np.abs(V-y0)*.44; e = np.clip(np.maximum(x0-U, U-x1), 0, 9)*.23
            sh = np.maximum(sh, np.exp(-(np.hypot(d, e)/.0062)**2))
        lum = lum*trans*(1-.62*sh); lum = np.clip(lum, 0, None); t = np.clip(lum/1.22, 0, 1)
        em = K.ramp(t, [(0, (.02, .004, .0)), (.08, (.17, .036, .005)), (.20, (.44, .125, .018)), (.38, (.80, .31, .055)), (.60, (1.0, .53, .135)), (.82, (1.0, .74, .32)), (1.0, (1.0, .90, .62))])
        # ramp 값은 선형 발광색으로 본다 → sRGB 로 저장
        base = mix(np.ones((n, w, 3))*L3('#d9c08f'), L3('#b08a52'), .5*K.smooth(-.2, .7, cloud)+.25*fib); base = base*(1-.35*sh)[..., None]; cols.append(srgb(base)); ems.append(srgb(em)); hs.append(.9*fib+.5*fine+.5*cloud); rs.append(.78+.06*cloud)
    H = np.hstack(hs); return dict(col=np.hstack(cols), emit=np.hstack(ems), nrm=K.normal_map(H, .7), orm=K.orm(1, np.hstack(rs), 0))


# 등 창살(卍자·정자살을 섞은 아자살). 단위 정사각 0..1 (x0,y0,x1,y1), 세로 또는 가로 줄
LATTICE = [(.22, 0, .22, 1), (.78, 0, .78, 1), (0, .12, 1, .12), (0, .88, 1, .88), (.22, .30, .78, .30), (.22, .70, .78, .70), (0, .50, .22, .50), (.78, .50, 1, .50), (.50, .12, .50, .30), (.50, .70, .50, .88), (.38, .30, .38, .70), (.62, .30, .62, .70), (.38, .42, .62, .42), (.38, .58, .62, .58)]
ASP = 2.28          # 청사초롱 텍스처의 화소 비율(가로 0.60 mm, 세로 0.264 mm)
SILK_SPLIT = .36   # 청사초롱: 아래쪽 이만큼이 청(靑), 위가 홍(紅)


def pav_silk(w=1024, h=1024):
    """청사초롱 비단: 위 홍·아래 청, 가로 한 바퀴. 안의 촛불이 비친다."""
    U, V = np.meshgrid((np.arange(w)+.5)/w, 1-(np.arange(h)+.5)/h); X = U*w; Y = (1-V)*h; wp = np.sin(X*TAU/4.0); wf = np.sin(Y*TAU/4.0); weave = .5+.5*wp*wf; slub = K.fbm(h, w, 260, 6, 3, .6, seed=1); slub2 = K.fbm(h, w, 6, 220, 3, .6, seed=2); cloud = K.fbm(h, w, 5, 8, 5, .55, seed=3); fold = K.fbm(h, w, 2, 16, 3, .5, seed=4)
    # 불꽃 심: 여덟 살 사이마다 가운데가 밝다
    d = np.where(V > .30, (V-.30)/.52, (V-.30)/.32); core = np.exp(-(d*1.5)**2); halo = np.exp(-(d*.80)**2); n = 8; seam = np.abs(V-SILK_SPLIT); band = K.smooth(.020, .012, seam); ev = np.minimum(V, 1-V); hem = K.smooth(.045, .035, ev)
    # 문양(금박): 홍 위에는 둥근 수(壽)자와 스란단, 청 위에는 물결(청해파)
    s, c = gray_canvas(w, h, 2); c.set_source_rgb(1, 1, 1); c.set_line_cap(cairo.LINE_CAP_BUTT)
    def seg(x0, y0, x1, y1): c.move_to(x0, y0); c.line_to(x1, y1); c.stroke()
    for i in range(8):
        cx, cy, r = 0, 0, 39; c.save(); c.translate((i+.5)*w/8, h*.345); c.scale(1, ASP)      # 비단 한 바퀴가 0.62 m, 높이 0.27 m 라 세로로 늘여 둔다
        c.set_line_width(4.4); c.new_sub_path(); c.arc(cx, cy, r+8, 0, TAU); c.stroke(); c.set_line_width(5.0)
        for y, x0, x1 in ((-.70, .0, .40), (-.42, .0, .72), (-.14, .20, .90), (.14, .0, .62), (.42, .20, .84), (.70, .0, .46)):
            for q in (-1, 1): seg(cx+q*(x0*r-(2.5 if x0 == 0 else 0)), cy+y*r, cx+q*x1*r, cy+y*r)
        for q in (-1, 1): seg(cx+q*.86*r, cy-.18*r, cx+q*.86*r, cy+.10*r); seg(cx+q*.58*r, cy+.10*r, cx+q*.58*r, cy+.30*r); seg(cx+q*.22*r, cy-.18*r, cx+q*.22*r, cy+.02*r); seg(cx+q*.24*r, cy+.38*r, cx+q*.24*r, cy+.58*r)
        seg(cx, cy-.92*r, cx, cy-.36*r); seg(cx, cy-.14*r, cx, cy+.92*r); c.restore()
    c.set_line_width(5.); seg(0, h*.140, w, h*.140); seg(0, h*.062, w, h*.062)
    for i in range(32): c.save(); c.translate((i+.5)*w/32, h*.101); c.scale(1, ASP); c.set_line_width(2.4); c.move_to(-12, 0); c.line_to(0, -12); c.line_to(12, 0); c.line_to(0, 12); c.close_path(); c.stroke(); c.arc(0, 0, 3.6, 0, TAU); c.fill(); c.restore()
    for row in range(3):
        for i in range(-1, 25):
            c.save(); c.translate((i+.5*(row % 2))*w/24, h*(.862+.038*row)); c.scale(1, ASP); c.rectangle(-w/48, -23, w/24, 23.2 if row == 2 else 23); c.clip(); c.set_line_width(2.5)
            for r in (20, 13.4, 6.8): c.new_sub_path(); c.arc(0, 0, r, math.pi, TAU); c.stroke()
            c.restore()
    gold = read_canvas(s, w, h, 2); red = V > SILK_SPLIT
    tr = np.where(red[..., None], np.array([1.0, .070, .018]), np.array([.010, .115, .200])); hot = np.where(red[..., None], np.array([1.0, .40, .10]), np.array([.085, .36, .37])); lum = (.10+.55*halo+.60*core)*(1+.10*cloud+.10*fold)*(.86+.14*weave)*(1+.06*slub+.05*slub2); lum = lum*(.30+.70*K.smooth(.0, .10, np.abs(((U*n) % 1)-0.0)*1.0)*K.smooth(.0, .10, 1-((U*n) % 1))); lum = lum*(1-.86*np.clip(band+hem, 0, 1))*(1-.80*gold)
    em = (tr*(1-.55*core[..., None])+hot*.55*core[..., None])*lum[..., None]*1.05; em = em+np.array([1.0, .50, .12])*(.045*gold*halo)[..., None]
    alb = np.where(red[..., None], L3('#8f1c16'), L3('#1c4a63'))*(1+.14*cloud+.12*slub)[..., None]*(.78+.22*weave)[..., None]; alb = mix(alb, L3('#c08a33'), .85*gold); alb = mix(alb, L3('#b98a3c'), np.clip(band+hem, 0, 1)); H = .8*weave+.7*slub+.5*slub2+1.6*gold+2.5*np.clip(band+hem, 0, 1)
    return dict(col=srgb(alb), emit=srgb(np.clip(em, 0, 1)), nrm=K.normal_map(H, .55), orm=K.orm(1, np.clip(.48-.10*weave-.14*gold-.10*(band+hem), .2, .8), .55*np.clip(gold+band+hem, 0, 1)))


# ───────────────────────── 현판 ─────────────────────────
PLQ_W, PLQ_H = 1.16, .50     # 현판 전체(틀 포함) 크기 m
PLQ_FR = .066                # 틀 폭
PLAQUE_RTL = True            # 옛 현판은 오른쪽에서 왼쪽으로 읽는다: 화면 왼쪽부터 亭·下·月


def text_outline(font, ch, size):
    """글꼴 윤곽을 cairo 경로 명령으로. (명령 목록, 경계)"""
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.pens.boundsPen import BoundsPen
    f = TTFont(font); gs = f.getGlyphSet(); g = f.getBestCmap()[ord(ch)]; p = DecomposingRecordingPen(gs); gs[g].draw(p); b = BoundsPen(gs); gs[g].draw(b); return p.value, b.bounds


def draw_glyph(c, val, bb, x, y, w, h):
    """경계 상자를 (x,y,w,h) 에 맞춰 경로로 놓는다."""
    s = min(w/(bb[2]-bb[0]), h/(bb[3]-bb[1])); ox = x+w/2-(bb[0]+bb[2])/2*s; oy = y+h/2+(bb[1]+bb[3])/2*s; T = lambda p: (ox+p[0]*s, oy-p[1]*s); cur = None
    for op, a in val:
        if op == 'moveTo': c.move_to(*T(a[0])); cur = T(a[0])
        elif op == 'lineTo': c.line_to(*T(a[0])); cur = T(a[0])
        elif op == 'curveTo': p = [T(q) for q in a]; c.curve_to(*p[0], *p[1], *p[2]); cur = p[2]
        elif op == 'qCurveTo':
            q = [T(z) for z in a]; pts = q[:-1]; end = q[-1]
            for i, z in enumerate(pts):
                e = end if i == len(pts)-1 else ((z[0]+pts[i+1][0])/2, (z[1]+pts[i+1][1])/2); c.curve_to(cur[0]+2/3*(z[0]-cur[0]), cur[1]+2/3*(z[1]-cur[1]), e[0]+2/3*(z[0]-e[0]), e[1]+2/3*(z[1]-e[1]), *e); cur = e
        else: c.close_path()


def pav_plaque(w=2048, h=1024, rtl=None):
    """현판: 먹칠한 판에 새기고 금을 올린 글씨. 텍스처 전체가 판(틀 안쪽)과 틀 한 줄(아래 띠)을 담는다."""
    rtl = PLAQUE_RTL if rtl is None else rtl; bh = 820; iw, ih = PLQ_W-2*PLQ_FR, PLQ_H-2*PLQ_FR; s, c = gray_canvas(w, h, 2); c.set_source_rgb(1, 1, 1); font = font_file('yujiboku/YujiBoku-Regular.ttf'); chars = '亭下月' if rtl else '月下亭'; ppm = bh/ih
    # 판의 실제 비율에 맞춰 글자를 찌그러지지 않게 놓는다: 가로 배율 보정
    fx = w/(iw*ppm); c.save(); c.scale(fx, 1); tw = w/fx; cell = tw/3.18
    for i, ch in enumerate(chars): v, b = text_outline(font, ch, 1000); draw_glyph(c, v, b, tw/2+(i-1)*cell*1.02-cell*.44, bh*.13, cell*.88, bh*.74)
    c.fill(); c.restore(); m = read_canvas(s, w, h, 2); from scipy.ndimage import distance_transform_edt as edt
    di = edt(m > .5); do = edt(m <= .5); bev = np.clip(di/15, 0, 1); hh = 11*np.sqrt(np.clip(1-(1-bev)**2, 0, 1))*(m > .02); hh = K.blur(hh, .9)
    fib = K.fbm(h, w, 130, 6, 4, .6, seed=1); big = K.fbm(h, w, 4, 6, 6, .55, seed=2); mid = K.fbm(h, w, 24, 34, 5, .6, seed=3); cr = K.smooth(.985, .998, 1-np.abs(K.fbm(h, w, 30, 2, 4, .5, seed=4)))*K.smooth(0, .4, K.fbm(h, w, 6, 3, 3, seed=5))
    c0 = np.ones((h, w, 3))*L3('#15100e'); c0 = mix(c0, L3('#2b211b'), K.smooth(-.1, .7, fib*.7+big)); c0 = c0*(1+.2*mid)[..., None]; c0 = c0*(1-.6*cr)[..., None]
    gold = np.ones((h, w, 3))*L3('#e6b44c'); gold = mix(gold, L3('#fbdc8a'), K.smooth(0, .6, big+.4*mid)); worn = K.smooth(.34, .60, K.fbm(h, w, 40, 52, 5, .62, seed=6)+.25*(1-bev)); gold = mix(gold, L3('#7a3a1e'), .62*worn); mm = K.smooth(.35, .65, m); edge = np.exp(-(do/7.0)**2)*(1-mm); c0 = c0*(1-.55*edge)[..., None]; al = mix(c0, gold, mm)
    r = np.where(mm > .5, .32+.20*worn+.06*mid, .46+.08*mid+.06*fib); me = .55*mm*(1-.85*worn); H = hh+.5*fib+.35*mid-3*cr
    # 아래 띠: 틀(칠보문 두른 석간주·녹색 칠). 여기부터는 단청
    y0 = bh+14; s2, c2 = gray_canvas(w, h, 2); D.src(c2, D.HAYEOP); c2.paint(); fh = h-y0; k = fh/190
    def bar(a, b, col): c2.rectangle(-5, y0+a*k, w+10, (b-a)*k); D.fill(c2, col)
    bar(-14, 14, D.SEOK); bar(14, 19, D.YL[1]); bar(19, 22, D.MUK); bar(22, 168, D.BL[2]); bar(168, 171, D.MUK); bar(171, 176, D.YL[1]); bar(176, 210, D.SEOK); n = 14
    for i in range(n):
        x = (i+.5)*w/n; y = y0+95*k; (D.rosette(c2, x, y, 58*k, 8, D.RD, D.GR, D.YL, 0, .36, True, 3, 1.7) if i % 2 == 0 else D.juhwa(c2, x, y, 46*k, 8, D.OR, D.GR, white=3, ink=1.7))
        for sy in (-1, 1): D.gop(c2, x+w/n/2, y+sy*48*k, 17*k, 0, sy, D.GR, 2.4, 1.5)
        D.disc(c2, x+w/n/2, y, [(13*k, D.MUK), (11*k, D.BUN), (7*k, D.YL[1])])
    a2 = lin(read_canvas(s2, w, h, 2, True))*(1+.14*big+.08*fib)[..., None]; fl = K.smooth(.5, .6, K.fbm(h, w, 60, 40, 5, .62, seed=7)+.3*big); a2 = mix(a2, L3('#5a3d27'), .7*fl); yb = (np.arange(h) >= bh+4)[:, None]; al = np.where(yb[..., None], a2, al); r = np.where(yb, .52+.06*mid+.12*fl, r); me = np.where(yb, 0, me); H = np.where(yb, .5*fib-1.2*fl, H)
    # 등불이 닿지 않는 바깥을 보는 판이라, 금박만 아주 약하게 스스로 빛나게 해 타이틀에서 글씨가 또렷하게
    lit = (.72+.28*np.clip(hh/11, 0, 1))[..., None]*gold*mm[..., None]*~yb[..., None]; lit = lit.reshape(h//2, 2, w//2, 2, 3).mean((1, 3))
    return dict(col=srgb(al), emit=srgb(np.clip(lit, 0, 1)), nrm=K.normal_map(H, .6), orm=K.orm(1-.45*edge*(~yb)-.4*cr, np.clip(r, .18, .9), np.clip(me, 0, 1)))


def pav_dancheong():
    c, n, o = D.age(D.paint_sheet()); return dict(col=c, nrm=n, orm=o)


# ───────────────────────── 캐시 ─────────────────────────
DEPS = {'pav_dancheong': ('D', G.IKG1, G.IKG2, G.HWABAN, G.NAKYANG, G.NAKYANG_H), 'pav_snowdust': (periodic1d, snow_film), 'pav_snowdust_st': (periodic1d, snow_film), 'pav_silk': (ASP, SILK_SPLIT), 'pav_floor': (splits,), 'pav_column': ('D', painted, splits, paint_juui), 'pav_rail': ('D', painted, splits, G.ANSANG, G.GYEJA, G.HAYEOP, PREG), 'pav_maksae': (pav_giwa, MREG), 'pav_hanji': (flame_field, LATTICE), 'pav_plaque': ('D', draw_glyph, PLAQUE_RTL)}
ALL = ['pav_dancheong', 'pav_column', 'pav_rail', 'pav_floor', 'pav_granite', 'pav_giwa', 'pav_maksae', 'pav_snow', 'pav_snowdust', 'pav_snowdust_st', 'pav_brass', 'pav_lacquer', 'pav_tassel', 'pav_ice', 'pav_straw', 'pav_hanji', 'pav_silk', 'pav_plaque']


def font_file(rel):
    """OFL 글꼴(구글 폰트 저장소)을 처음 한 번만 내려받는다. 현판 글씨 = 유지 보쿠(Yuji Boku)."""
    p = os.path.join(FONT, os.path.basename(rel))
    if not os.path.exists(p):
        import urllib.request; os.makedirs(FONT, exist_ok=True); urllib.request.urlretrieve('https://raw.githubusercontent.com/google/fonts/main/ofl/'+rel, p)
    return p


def _sig(name):
    h = hashlib.md5(inspect.getsource(globals()[name]).encode())
    for d in DEPS.get(name, ()):
        h.update(open(D.__file__).read().encode() if isinstance(d, str) else inspect.getsource(d).encode() if callable(d) else repr(np.asarray(d).tolist() if isinstance(d, np.ndarray) else d).encode())
    return h.hexdigest()


def ensure(names=None, force=()):
    """없거나 코드가 바뀐 텍스처만 다시 만든다."""
    os.makedirs(TEX, exist_ok=True); man = f'{TEX}/_cache.json'; db = json.load(open(man)) if os.path.exists(man) else {}
    for n in names or ALL:
        sig = _sig(n)
        if db.get(n) == sig and os.path.exists(f'{TEX}/{n}_col.png') and n not in force: continue
        t = time.time(); r = globals()[n]()
        for k, a in r.items(): K.save_png(f'{TEX}/{n}_{k}.png', a)
        db[n] = sig; json.dump(db, open(man, 'w'), indent=1); print('TEX', n, {k: a.shape for k, a in r.items()}, round(time.time()-t, 1), 's', flush=True)


if __name__ == '__main__':
    import sys
    a = sys.argv[1:]; ensure(a or None, force=a)
