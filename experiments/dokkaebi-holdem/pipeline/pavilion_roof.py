"""월하정 — 지붕: 수키와·암키와·막새, 두툼한 눈 이불, 추녀마루와 귀면 망와, 절병통, 고드름."""
import math
import numpy as np
import kit as K, layout as L
import pavilion_geo as G
import pavilion_tex as T

TAU = 2*math.pi
PITCH = .235; NROW = 16; R_SU = .057            # 기와골 간격, 한쪽 골 수, 수키와 반지름
_N = {}


def nz(x, y, seed=0, f=4, o=5, g=.5):
    """임의 좌표에서 읽는 매끄러운 노이즈(-1..1). x, y 는 주기 1."""
    k = (seed, f, o, g)
    if k not in _N: _N[k] = K.fbm(256, 256, f, f, o, g, seed=seed)
    a = _N[k]; x = (np.asarray(x, float) % 1)*256-.5; y = (np.asarray(y, float) % 1)*256-.5; x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx, fy = x-x0, y-y0
    s = lambda i, j: a[i % 256, j % 256]; return (s(y0, x0)*(1-fx)+s(y0, x0+1)*fx)*(1-fy)+(s(y0+1, x0)*(1-fx)+s(y0+1, x0+1)*fx)*fy


# 바람이 눈을 쓸어 처마 끝 기와가 드러난 자리 (면: 남0 동1 북2 서3) → (가운데 x, 반폭, 깊이)
SCOUR = {0: [(-2.62, .50, .36), (.98, .42, .26), (2.93, .42, .27)], 1: [(-1.7, .7, .4), (1.9, .5, .25)], 2: [(-2.2, .6, .3), (.8, .5, .22), (2.7, .5, .35)], 3: [(-2.70, .50, .34), (-.60, .46, .28), (2.45, .50, .40)]}
# 눈이 처마 밖으로 늘어진 혀 → (가운데 x, 반폭, 길이)
SLUMP = {0: [(-1.62, .46, .125), (-.12, .40, .085), (2.02, .46, .135)], 1: [(.05, .5, .11), (-2.75, .4, .08)], 2: [(-.7, .4, .10), (1.8, .4, .09)], 3: [(-1.62, .44, .120), (.62, .52, .095), (1.55, .30, .08)]}
# 비탈 가운데 바람받이: 수키와 등만 몇 줄 드러난다 → (x, d, 반폭 x, 반길이 d)
BARE = {0: [(2.02, 2.66, .74, .62), (-1.30, 2.30, .56, .50)], 1: [(.6, 2.3, .7, .6)], 2: [(-.9, 2.4, .7, .6)], 3: [(1.25, 2.50, .72, .62), (-1.70, 2.66, .52, .46)]}
CROWN = .018+R_SU; XC = 3.585            # 눈 이불이 끝나는 귀(대각선 위)


def bump(x, c, w): t = np.clip(np.abs(x-c)/w, 0, 1); return (1-t*t)**2


def front(k, x):
    """처마 끝(eave_d)에서 눈 앞선까지: +면 내민 눈, −면 드러난 기와."""
    x = np.asarray(x, float); o = .050+.022*nz(x/7.7, .37, 11+k, 5, 3); s = sum(d*bump(x, c, w)**.8 for c, w, d in SCOUR[k]); s = np.asarray(s)*(1+.30*nz(x/7.7, .11, 21+k, 16, 3)); o = o-s*1.22
    cs = K.smooth(3.26, 3.60, np.abs(x)); o = o-cs*(.26+.05*nz(x/7.7, .19, 25+k, 20, 3)); s = s+.25*cs
    o = o+sum(l*bump(x, c, w) for c, w, l in SLUMP[k]); ph = np.cos(TAU*x/PITCH); return o-ph*(.006+.050*np.clip(s/.3, 0, 1))+.008*nz(x/7.7, .77, 31+k, 34, 2)


def tile_top(x):
    """바닥면 위로 솟은 기와 단면 높이(골 0.012 ~ 등 0.075)."""
    u = (np.asarray(x, float)/PITCH+.5) % 1-.5; u = u*PITCH; r = R_SU; dome = np.where(np.abs(u) < r, .018+np.sqrt(np.clip(r*r-u*u, 0, None)), 0); w = (np.abs(u)-PITCH/2)/(PITCH/2); return np.maximum(dome, .010+.026*w*w)


def soft_top(x):
    """눈이 얹히며 뭉개진 기와골(부드러운 물결)."""
    c = .5+.5*np.cos(TAU*np.asarray(x, float)/PITCH); return .020+(CROWN-.020)*c**1.15


def bare(k, x, d): return np.clip(sum(np.sqrt(bump(x, c, w)*bump(d, e, l)) for c, e, w, l in BARE[k])*1.5, 0, 1)


def snow_h(k, x, d, df):
    """기와 바닥에서 잰 눈 윗면 높이. 두툼한 이불이 기와골을 은은하게 비친다."""
    inn = np.clip(d-np.abs(x), 0, 9); far = np.clip(df-d, 0, 9); fade = K.smooth(0, .35, inn); big = nz(x/9.3+.13*k, d/9.3, 41+k, 4, 4, .5); mid = nz(x/4.1, d/4.1+.21*k, 51+k, 7, 3); o = df-G.eave_d(x); s = soft_top(x)
    thick = .070+.050*K.smooth(-.22, .02, o)+.010*nz(x/7.7, .5, 61+k, 14, 3)*K.smooth(XC, XC-.4, np.abs(x))      # 처마 끝에서 기와 등 위로 얹힌 두께
    full = .118+.040*big*fade+.018*mid*fade; t = thick+(full-thick)*K.smooth(.0, .70, far); tele = .30+.45*np.clip(nz(x/5.3, d/9.7, 71+k, 4, 3)+.25, 0, 1)+.25*K.smooth(.5, .0, far); tele = K.lerp(.55, tele, K.smooth(XC, XC-.4, np.abs(x)))
    h = CROWN*.62+(s-CROWN*.62)*tele+t; br = bare(k, x, d)*fade; h = h*(1-br)+(.071-.017*np.cos(TAU*np.asarray(x)/PITCH)+.013*nz(x/2.1, d/2.1+.3*k, 63+k, 13, 3))*br; return h+.075*np.exp(-(inn/.20)**1.6)


def add_snow(mb, k, dx, J):
    X = XC; n = int(round(2*X/dx)); x = np.linspace(-X, X, n+1); x = np.unique(np.r_[x, X-.012, X-.03, .012-X, .03-X]); ed = G.eave_d(x); x_in = np.abs(x); rc = .15; X0 = X+rc*(1-math.sqrt(.5)); out = X0-rc+np.sqrt(np.clip(rc**2-np.clip(x_in-(X0-rc), 0, None)**2, 0, None)); df = np.maximum(np.minimum(np.maximum(ed+front(k, x), x_in+.045), np.where(x_in > X0-rc, out, 9.)), x_in); endf = K.smooth(0, .16, df-x_in+.01)
    Bh = tile_top(x)-.006; Sh = snow_h(k, x, df-.05, df); Sh = np.maximum(Sh, Bh+.050); rh = np.minimum(np.clip((Sh-Bh)*.52, .030, .064)*endf+.004, (df-x_in)*.92); s = 1-(1-np.linspace(0, 1, J))**1.8; dc = df-rh; d_top = x_in[None]+(dc-x_in)[None]*s[:, None]; Xg = np.broadcast_to(x, d_top.shape); H = snow_h(k, Xg, d_top, df[None]); H[-1] = np.maximum(H[-1], Bh+.045); z = G.tile_bed(Xg, d_top)+H; rows = [np.stack([Xg, -d_top, z], -1)]
    zt = z[-1]; zb = G.tile_bed(x, dc)+Bh; zm, rv = (zt+zb)/2, (zt-zb)/2; sl = .30
    for ph in (22, 44, 66, 90, 116, 146, 176):
        a = math.radians(ph); d = dc+rh*np.sin(a)**.92; zz = zm+rv*np.cos(a)-(d-dc)*sl; over = np.clip(d-(ed-.01), 0, 9); zz = zz-1.15*over**1.35; rows.append(np.stack([x, -d, zz], -1)[None])
    d = dc-.075; rows.append(np.stack([x, -d, G.tile_bed(x, d)+Bh-.012], -1)[None]); P = np.concatenate(rows)
    ds = np.linalg.norm(np.diff(P, axis=0), axis=2); v = np.vstack([np.zeros((1, len(x))), np.cumsum(ds, 0)]); v = v-v[J-1:J]; UV = np.stack([P[..., 0]*.8+.37*k, -v*.8+.13*k], -1)
    c = np.ones(P.shape); br = bare(k, Xg, d_top); c[:J] = K.lerp(np.ones(3), np.array([.80, .87, .96]), (.55*br)[..., None]); c[J+4:] = np.array([.80, .86, .95]); tmp = G.MB('t', None); G.add_grid(tmp, P, UV, c, flip=True); mb.extend(tmp, G.side_xf(k)); return x, df


def bare_tiles(sn, k, rng):
    """바람받이에 드러난 수키와 등. 서리가 앉아 새까맣지 않고, 눈에 묻히는 옆구리로 갈수록 희다."""
    t1 = G.MB('t', None)
    for c, e, w, l in BARE[k]:
        for i in range(int(math.ceil((c-w)/PITCH)), int((c+w)/PITCH)+1):
            x = i*PITCH; q = l*max(0., 1-((x-c)/w)**2)**.5*rng.uniform(.80, .95); a, b = e+q, max(e-q, abs(x)+.12)
            if a-b < .15: continue
            n = int(math.ceil((a-b)/.27)); th = np.linspace(math.radians(8), math.radians(172), 7); tint = K.lerp(np.array([.27, .33, .41])*rng.uniform(.85, 1.15), np.array([.66, .76, .88]), (np.abs(np.cos(np.linspace(math.radians(8), math.radians(172), 7)))**1.3)[None, :, None])
            for j in range(n):
                d0, d1 = a-.27*j, max(b, a-.27*(j+1)); u = rng.random(2); P = [np.stack([x+r*np.cos(th), np.full(7, -d), float(G.tile_bed(x, d))+.018+r*np.sin(th)], -1) for d, r in ((d0, R_SU), (d1, R_SU-.0045))]; G.add_grid(t1, np.array(P), np.stack([np.stack([u[0]+th*R_SU*.8, np.full(7, u[1]+q_*.8)], -1) for q_ in (0, d0-d1)]), np.broadcast_to(tint, (2, 7, 3)), flip=True)
    sn.extend(t1, G.side_xf(k))


def add_tiles(gw, mk, k, rng):
    """드러난 처마 끝의 기와골과 막새."""
    t1, t2 = G.MB('t', None), G.MB('t', None); S = [T.muv('S1'), T.muv('S0')]; AM, PL = T.muv('AM'), T.muv('PL')
    def slope(x, d): e = .02; return float((G.tile_bed(x, d-e)-G.tile_bed(x, d+e))/(2*e))
    for i in range(-NROW, NROW+1):
        x = i*PITCH; de = float(G.eave_d(x)); room = de-abs(x)-.10
        xs = np.linspace(x-PITCH/2, x+PITCH/2, 9); ex = float(np.max(-front(k, xs))); ln = min(max(.13, ex+.16), max(room, .0))
        tint = np.ones(3)*rng.uniform(.80, 1.)
        if room > .07:
            # 수키와: 반원통. 0.27 m 마다 겹쳐지는 단을 준다
            n = max(1, int(math.ceil(ln/.27))); r0 = de+.018; q = [r0]+[r0-.27*(j+1) for j in range(n)]; th = np.linspace(math.radians(-14), math.radians(194), 9)
            for a, b in zip(q[:-1], q[1:]):
                b = max(b, de-ln); 
                if a-b < .02: continue
                P = []
                for d, r in ((a, R_SU), (b, R_SU-.0045)): z0 = float(G.tile_bed(x, d))+.018; P.append(np.stack([x+r*np.cos(th), np.full(9, -d), z0+r*np.sin(th)], -1))
                u = rng.random(2); G.add_grid(t1, np.array(P), np.stack([np.stack([u[0]+th*R_SU, np.full(9, u[1]+w)], -1) for w in (0, a-b)]), tint, flip=True)
                P2 = [P[0], P[0]+np.array([0, .0, 0])]; 
            # 수막새: 테를 두른 둥근 판(귀면·연화)
            s = slope(x, de); nrm = np.array([0, -1., -s*.35]); nrm /= np.linalg.norm(nrm); up = np.array([0, 0, 1.])-nrm*nrm[2]; up /= np.linalg.norm(up); ri = np.cross(up, nrm); c = np.array([x, -(de+.018), float(G.tile_bed(x, de))+.030]); R = .068; m = 14; a = np.arange(m+1)/m*TAU; ring = lambda r, o: c+nrm*o+ri*(np.cos(a)*r)[:, None]+up*(np.sin(a)*r)[:, None]
            pu = lambda w, h: PL[0]+(PL[2]-PL[0])*w, ; P = np.stack([ring(R*.99, -.016), ring(R, .008), ring(R*.955, .0135)]); uv = np.stack(np.broadcast_arrays((PL[0]+(PL[2]-PL[0])*np.linspace(.05, .9, m+1))[None], np.array([PL[1]+.02, PL[1]+.09, PL[1]+.11])[:, None]), -1); G.add_grid(t2, P, uv, tint)
            sv = S[(i+k) % 2] if abs(i) % 3 else S[0]; f = list(range(m)); F = ring(R*.955, .0135)[:m]; q_ = np.stack([np.cos(a[:m]), np.sin(a[:m])], -1)*.5*.965+.5; uvc = np.stack([sv[0]+(sv[2]-sv[0])*q_[:, 0], sv[1]+(sv[3]-sv[1])*q_[:, 1]], -1); t2.add(F, [f], np.zeros((m, 2)), tint); t2.LU[-1] = uvc
        if i == NROW: break
        # 암키와 + 암막새: 두 수키와 사이의 오목한 골
        xm = x+PITCH/2; de = float(G.eave_d(xm)); room = de-abs(xm)-.10
        if room < .05: continue
        w = np.linspace(-1, 1, 7); half = PITCH/2-.022; ex = float(np.max(-front(k, np.linspace(xm-half, xm+half, 7)))); ln = min(max(.13, ex+.16), room); xs = xm+w*half; prof = .010+.030*w*w; n = max(1, int(math.ceil(ln/.20))); q = [de]+[de-.20*(j+1) for j in range(n)]
        for a, b in zip(q[:-1], q[1:]):
            b = max(b, de-ln)
            if a-b < .02: continue
            P = np.array([np.stack([xs, np.full(7, -d), G.tile_bed(xs, d)+prof+lf], -1) for d, lf in ((a, .010), (b, -.002))]); u = rng.random(2); G.add_grid(t1, P, np.stack([np.stack([u[0]+w*half, np.full(7, u[1]+z)], -1) for z in (0, a-b)]), tint*.9)
        # 드림새: 아래로 늘어진 초승달 판
        s = slope(xm, de); y0 = -(de+.008); top = np.stack([xs, np.full(7, y0), G.tile_bed(xs, de)+prof+.012], -1); drop = .030+.046*(1-w*w)**.8; bot = top+np.stack([0*w, -.014*np.ones(7), -drop], -1); mid = (top+bot)/2+np.array([0, -.003, 0]); u_ = AM[0]+(AM[2]-AM[0])*(w*.5+.5)
        P = np.stack([bot, mid, top]); G.add_grid(t2, P, np.stack([np.stack([u_, np.full(7, AM[1]+(AM[3]-AM[1])*v_)], -1) for v_ in (.02, .5, .98)]), tint); B2 = bot+np.array([0, .016, .004]); G.add_grid(t2, np.stack([B2, bot]), np.stack([np.stack([u_, np.full(7, PL[1]+v_)], -1) for v_ in (.03, .06)]), tint*.8)
        bk = np.array([0, .016, 0]); G.add_grid(t2, np.stack([top[::2], bot[::2]])[:, :]+bk, np.stack([np.stack([u_[::2], np.full(4, PL[1]+v_)], -1) for v_ in (.18, .24)]), tint*.6)      # 뒷면(처마 밑에서 올려다볼 때)
        T2 = top+np.array([0, .016, .0]); G.add_grid(t2, np.stack([top, T2]), np.stack([np.stack([u_, np.full(7, PL[1]+v_)], -1) for v_ in (.08, .11)]), tint)
    for sx in (-1, 1): q = np.linspace(3.0, 3.815, 7); x = sx*q; w_ = np.linspace(0, 1, 4)[:, None]; d = q[None]*(1-w_)+(G.eave_d(q)+.004)[None]*w_; d = np.maximum(d, q[None]); Xg = np.broadcast_to(x, d.shape); G.add_grid(t1, np.stack([Xg, -d, G.tile_bed(Xg, d)+.004], -1), np.stack([Xg, d], -1), np.ones(3)*.55, flip=sx > 0); G.add_grid(t1, np.stack([Xg, -d, G.tile_bed(Xg, d)-.004], -1), np.stack([Xg, d], -1), np.ones(3)*.40, flip=sx < 0)
    x = np.linspace(-3.80, 3.80, 41); rows = [G.bu_d(x)-.05, G.eave_d(x)+.006]; P = np.array([np.stack([x, -d, G.tile_bed(x, d)-.003], -1) for d in rows]); G.add_grid(t1, P, np.stack([np.broadcast_to(x*1., (2, 41)), np.broadcast_to(np.array([[.1], [.2]]), (2, 41))], -1), np.ones(3)*.45, flip=False)
    gw.extend(t1, G.side_xf(k)); mk.extend(t2, G.side_xf(k))


def diag(t, z, lat=0., k=0):
    """대각선 위치 t(가로 성분), 옆으로 lat."""
    s = math.sqrt(.5); return np.array([t+lat*s, -t+lat*s, z])


RID_H = .185


def hip_ridge(gw, mk, sn, k, rng):
    """추녀마루: 적새를 켜켜이 쌓고 수키와로 덮은 마루. 끝에는 귀면 망와."""
    t = np.linspace(.20, 3.62, 19); zb = np.array([float(G.tile_bed(q, q)) for q in t]); s = math.sqrt(.5); tmp = G.MB('t', None); path = np.array([diag(q, z) for q, z in zip(t, zb)])
    # 단면: 적새 네 켜(살짝 들쭉날쭉) + 위에 덮은 수키와
    half = [(.074, -.05)]; z = .0
    for i, w in enumerate((.074, .069, .072, .066)): half += [(w, z+.004), (w, z+.033), (w-.008, z+.037)]; z += .037
    half += [(.058, z+.004)]; a = np.radians([8, 32, 58, 90]); half += [(.056*math.cos(q), z+.014+.050*math.sin(q)) for q in a]; half = np.array(half); prof = np.vstack([half, half[::-1][1:]*[-1, 1]]); lp = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    T_, R, Uu = G.path_frames(path); P = path[:, None]+R[:, None]*prof[None, :, :1]+Uu[:, None]*prof[None, :, 1:]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; UV = np.stack(np.broadcast_arrays(lp[None]*1.3+.2*k, l[:, None]*.9), -1); G.add_grid(tmp, P, UV, np.ones(3)*.92, flip=True); gw.extend(tmp, G.side_xf(k))
    # 귀 받침: 망와와 사래 사이의 틈을 막는 진흙 켜
    ts = G.MB('t', None); G.sweep_box(ts, [diag(q, float(G.tile_bed(q, q))-.032) for q in (3.40, 3.62, 3.805)], .150, .056, .006, [(.1, .2)]*4, [(0, .3), (.3, .6)], seg=1, col=np.ones(3)*.5, caps=((.1, .1, .2, .2), (.1, .1, .2, .2))); gw.extend(ts, G.side_xf(k))
    # 망와(귀면): 마루 끝을 막아 선 둥근 어깨의 판
    e = path[-1]; o = T_[-1]; up = Uu[-1]; ri = R[-1]; tm = G.MB('t', None); a = np.linspace(-.42, math.pi+.42, 17); w, h = .106, .114; cz = .112; ring = np.stack([w*np.cos(a), cz+h*np.sin(a)], -1); ring = np.vstack([ring, [[-.088, -.03], [.088, -.03]]]); n = len(ring); M = T.muv('S1'); PL = T.muv('PL'); C = lambda r_, off: e+o*off+ri*r_[:, :1]+up*r_[:, 1:]
    ins = G.inset(ring, .010); L_ = [C(ring, -.02), C(ring, .020), C(ins, .030)]; V = np.vstack(L_); F, U_ = [], []
    for i in range(2):
        for j in range(n): jn = (j+1) % n; F.append((i*n+j, (i+1)*n+j, (i+1)*n+jn, i*n+jn)); u0, u1 = .05+.8*j/n, .05+.8*(j+1)/n; v0, v1 = PL[1]+.03+.05*i, PL[1]+.08+.05*i; U_.append(((u0, v0), (u0, v1), (u1, v1), (u1, v0)))
    tm.add(V, np.array(F), np.array(U_)); q = (ins-[0, cz])/(2*.126)+.5; q = np.clip(q, .01, .99); tm.add(L_[2], [list(range(n))[::-1]], np.zeros((n, 2))); tm.LU[-1] = np.stack([M[0]+(M[2]-M[0])*(1-q[:, 0]), M[1]+(M[3]-M[1])*q[:, 1]], -1)[::-1]; tm.add(L_[0], [list(range(n))], np.full((n, 2), [PL[0]+.02, PL[1]+.02])+(ring-ring.min(0))*.12, np.ones(3)*.8); mk.extend(tm, G.side_xf(k))
    # 망와 어깨에 얹힌 눈
    b = np.linspace(-.10*math.pi, 1.10*math.pi, 13); w1 = nz(b/7., .3+.2*k, 97+k, 9, 3); env = np.sqrt(np.clip(np.sin((b+.10*math.pi)/1.2), 0, 1)); th = (.052+.016*w1)*env; cr = [(-.045, .0, .0), (-.044, .62, 0), (-.020, 1., 0), (.012, .96, 0), (.036, .55, 0), (.037, -.10, 0)]; P = np.array([e+o*off+ri*((w+th*f)*np.cos(b))[:, None]+up*(cz+(h+th*f)*np.sin(b))[:, None] for off, f, _ in cr]); ts = G.MB('t', None); G.add_grid(ts, P, np.stack([np.broadcast_to(b*.1, P.shape[:2]), np.broadcast_to(np.linspace(0, .12, len(cr))[:, None], P.shape[:2])], -1), np.ones(3), flip=True); sn.extend(ts, G.side_xf(k))
    # 마루 위에 얹힌 눈: 폭과 두께가 일렁이고 몇 군데는 무너져 기와가 드러난다
    n = 54; tt = np.r_[np.linspace(.16, 3.565, n-4), 3.585, 3.600, 3.612, 3.618]; zz = np.array([float(G.tile_bed(q, q)) for q in tt]); base = np.array([diag(q, z) for q, z in zip(tt, zz)]); T_, R, Uu = G.path_frames(base); w1 = nz(tt/4., .2+.1*k, 81+k, 7, 4); w2 = nz(tt/4., .6+.1*k, 91+k, 16, 3); gap = np.clip(sum(bump(tt, c, w) for c, w in (((2.42, .42),), ((2.15, .4),), ((1.0, .35),), ((1.95, .40),))[k]), 0, 1); en = K.smooth(.0, .10, tt-.16)*np.sqrt(np.clip((3.6185-tt)/.045, 0, 1))
    wd = (.112+.020*w1+.010*w2)*(1-.22*gap)*(.06+.94*en); ht = (.118+.030*w1+.014*w2)*(1-.60*gap)*(.04+.96*en); lat = .014*nz(tt/4., .9, 95+k, 8, 3); a = np.linspace(-.30*math.pi, 1.30*math.pi, 13); ca, sa = np.cos(a), np.sin(a); zt = RID_H+.012
    P = base[:, None]+R[:, None]*((lat[:, None]+wd[:, None]*np.sign(ca)*np.abs(ca)**.80)[..., None])+Uu[:, None]*((zt+np.where(sa > 0, ht[:, None]*np.abs(sa)**.85, -(.066*(1-.55*gap[:, None])+.022*w2[:, None]+.014*np.sin(tt*9+k)[:, None])*np.abs(sa)))[..., None]); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(base, axis=0), axis=1))]; UV = np.stack(np.broadcast_arrays((a/math.pi*.14)[None], l[:, None]*.8+.3*k), -1); ts = G.MB('t', None); G.add_grid(ts, P, UV, np.ones(3), flip=True); sn.extend(ts, G.side_xf(k))


def finial(gw, sn):
    """절병통: 노반 위에 얹은 병 모양 기와 + 어깨와 머리에 앉은 눈."""
    z0 = L.ROOF_TOP_Z-.10; prof = [(.30, -.10), (.30, .015), (.285, .035), (.235, .050), (.205, .080), (.170, .105), (.158, .135), (.172, .170), (.205, .215), (.226, .270), (.222, .325), (.190, .380), (.135, .425), (.096, .452), (.086, .478), (.100, .497), (.128, .512), (.134, .530), (.118, .547), (.080, .562), (.062, .580), (.066, .604), (.086, .636), (.090, .668), (.070, .706), (.038, .736), (.016, .768), (.006, .800), (0, .806)]
    G.lathe_add(gw, [(r, z+z0) for r, z in prof], 28, col=np.ones(3)*.95); n = 40; t = np.linspace(0, TAU, n+1); wind = 1+.22*np.cos(t-math.radians(75))+.10*nz(t/TAU, .3, 5, 6, 3); wind[-1] = wind[0]
    def ring(rows, f=1.):
        P = np.stack([np.stack([r*w_*np.cos(t), r*w_*np.sin(t), np.broadcast_to(z, t.shape)+z0], -1) for r, z, w_ in rows]); UV = np.stack(np.broadcast_arrays((t/TAU*1.2)[None], np.linspace(0, .3, len(rows))[:, None]), -1); G.add_grid(sn, P, UV, np.ones(3), flip=False)
    q = nz(t/TAU, .7, 6, 9, 3); q[-1] = q[0]; o = np.ones(n+1); hh = .030*wind+.010*q
    ring([(.60, -.330, o), (.50, -.200+.02*q, o), (.42, -.080+.03*hh, o), (.355, .010+.02*q, o), (.30, .050+hh, o), (.245, .078+hh, o), (.205, .085+hh*.8, o), (.165, .100, o)])      # 밑동에 쌓인 눈
    ring([(.222, .300-.02*q, o), (.236, .322-.02*q, o), (.236, .348+hh*.5, o), (.212, .385+hh, o), (.168, .425+hh*1.1, o), (.120, .452+hh, o), (.088, .470, o)]); ring([(.128, .520, o), (.140, .536+.2*hh, o), (.124, .560+hh*.7, o), (.088, .580+hh*.6, o), (.058, .588, o)]); ring([(.080, .668+.2*hh, o), (.086, .690+.3*hh, o), (.068, .728+hh*.7, o), (.036, .764+hh, o), (.012, .800+hh, o), (.0005, .806+hh, o)])


def drip(xx):
    """처마 끝에서 물이 떨어지는 점: 암막새 드림새 아랫선과 수막새 원판 아래 중 낮은 쪽 (d, z)."""
    xm = (math.floor(xx/PITCH)+.5)*PITCH; de = float(G.eave_d(xm)); w = (xx-xm)/(PITCH/2-.022); c = []
    if abs(w) <= 1: c.append((float(G.tile_bed(xx, de))+.022+.030*w*w-.030-.046*(1-w*w)**.8, de+.017))
    xi = round(xx/PITCH)*PITCH; dx = abs(xx-xi)
    if dx < .060: di = float(G.eave_d(xi)); c.append((float(G.tile_bed(xi, di))+.030-math.sqrt(.068**2-dx*dx), di+.020))
    z, d = min(c); return d, z


def icicles(ic, rng):
    """고드름: 녹은 물이 떨어지는 암막새 골 끝마다 자라고, 무리 가운데가 길다. 현판 앞은 짧게 둔다."""
    cl = {0: [(-3.15, .60, .42), (-1.95, .50, .30), (1.05, .50, .32), (2.20, .62, .46), (3.45, .32, .26)], 3: [(-3.0, .50, .36), (-1.35, .55, .34), (.45, .60, .44), (1.95, .50, .30), (3.25, .38, .42)], 1: [(-2.2, .7, .36), (1.2, .8, .38)], 2: [(-2.6, .7, .34), (.2, .5, .24), (1.9, .8, .40)]}
    for k, zones in cl.items():
        tmp = G.MB('t', None)
        for i in range(-15, 15):
            xm = (i+.5)*PITCH; amp = max((bump(xm, c, w)*l for c, w, l in zones), default=0)
            for j, off in enumerate((0., rng.uniform(-.070, -.028), rng.uniform(.028, .070), rng.uniform(-.115, .115))):
                if j and (amp < .06 or rng.random() < (.25 if k in (0, 3) else .6)): continue
                xx = xm+off; l = (amp*rng.uniform(.55, 1.12)+.030*rng.random())*(1. if j == 0 else rng.uniform(.18, .62))
                if k == 0 and -1.62 < xx < .20: l = min(l, .040)
                if l < .030: continue
                d, z = drip(xx); big = l > .14; m = 6 if big else 5; r = .0042+.0165*l**.80; s = np.array([0, .045, .20, .48, .78, 1.] if big else [0, .12, .5, 1.]); wob = rng.uniform(-1, 1, 2)*.012*l/.3; rr = r*(1-s)**.70*(1+.09*np.sin(s*l*95+rng.uniform(0, 6))); rr[0] = r*1.95; rr[-1] = .0005; L_ = l+.016; q = np.r_[0, (.016+s[1:]*l)/L_]
                P = np.array([[xx+wob[0]*t*t, -d+wob[1]*t*t, z+.016-L_*t] for t in q]); a = np.arange(m+1)/m*TAU+rng.uniform(0, 1); sq = 1+.10*np.cos(2*a+rng.uniform(0, 6)); V = P[:, None]+np.stack([rr[:, None]*sq*np.cos(a), rr[:, None]*sq*np.sin(a), 0*rr[:, None]*a], -1); u0 = rng.random(); UV = np.stack(np.broadcast_arrays((u0+np.arange(m+1)/m*.5)[None], (.995-q*.99)[:, None]), -1); G.add_grid(tmp, V, UV, np.ones(3), flip=True)
        ic.extend(tmp, G.side_xf(k))


def build(mats):
    rng = np.random.default_rng(7); gw, mk, sn, ic = G.MB('pav_roof_tile', mats['giwa']), G.MB('pav_maksae', mats['maksae']), G.MB('pav_roof_snow', mats['snow']), G.MB('pav_icicles', mats['ice'])
    for k in range(4):
        add_snow(sn, k, .0335 if k in (0, 3) else .047, 17 if k in (0, 3) else 12); add_tiles(gw, mk, k, rng); bare_tiles(sn, k, rng); hip_ridge(gw, mk, sn, k, rng)
    finial(gw, sn); icicles(ic, rng)
    return [K.tag(gw.make(sharp=42), 'upper'), K.tag(mk.make(sharp=40), 'upper'), K.tag(sn.make(sharp=80, weighted=False), 'upper'), K.tag(ic.make(sharp=80, weighted=False), 'none')]
