"""월하정 — 아랫도리: 기단·계단·섬돌·짚신, 우물마루, 기둥, 계자난간, 쌓인 눈."""
import math
import numpy as np
import kit as K, layout as L
import pavilion_geo as G
import pavilion_tex as T
from pavilion_roof import nz

TAU = 2*math.pi
FW, FH = .256, 2.048     # 마루 텍스처 한 널의 폭과 길이(m)


# ───────────────────────── 우물마루 ─────────────────────────
def plank(mb, c, l, w, ax, rng, cup=.0011, bev=.0045, depth=.013, tint=1., tilt=.0016, full=True, nl=1, edge=.42):
    """널 하나. c: 윗면 중심, l: 결 방향 길이, w: 폭, ax: 결 방향(0=x, 1=y). 살짝 휘고 기울고 모서리가 닳았다."""
    p = rng.integers(0, T.FLOOR_PLANKS); v0 = rng.random(); mir = rng.random() < .5; a = np.array([-l/2, -l/2+bev]+list(np.linspace(-l/2+bev, l/2-bev, nl+1)[1:-1])+[l/2-bev, l/2]); b = np.array([-w/2, -w/2+bev, -w*.22, w*.22, w/2-bev, w/2]); A, B = np.meshgrid(a, b, indexing='ij'); t = 2*B/w
    z = -cup*(1-t*t)*rng.uniform(.3, 1.6)+rng.uniform(-1, 1)*tilt*t*.5+rng.uniform(-1, 1)*tilt*A/l+rng.uniform(-.0008, .0006); ea = np.minimum(A+l/2, l/2-A); eb = np.minimum(B+w/2, w/2-B); rim = (ea < 1e-6) | (eb < 1e-6); z = np.where(rim, -depth, z); P = np.zeros(A.shape+(3,)); P[..., ax] = A; P[..., 1-ax] = B if ax == 0 else -B; P[..., 2] = z; P = P+np.asarray(c)
    s = (B/w+.5) if full else .06+(B+w/2)/FW*.94; s = 1-s if mir else s; UV = np.stack([(p+np.clip(s, .004, .996))/T.FLOOR_PLANKS, v0+A/FH], -1); base = np.ones(3)*tint*rng.uniform(.70, 1.0)*np.array([1, rng.uniform(.95, 1.0), rng.uniform(.88, 1.0)]); C = np.broadcast_to(base, A.shape+(3,))*np.where(rim, edge, 1.)[..., None]; G.add_grid(mb, P, UV, C, flip=True)


GAP = .0012     # 널 사이 틈(m). 틈보다 모서리 둥글림이 먼저 보이게 바짝 맞춘다


def rim_beam(mb, k, rng):
    """바깥 여모귀틀: 윗면과 바깥 볼을 한 단면으로 이어 만든 굵은 테두리. 모서리는 연귀(45°)로 맞물린다."""
    b, e = L.COL_XY+.12, L.FLOOR_HALF; n = 32; q = np.linspace(-1, 1, n); p, u0 = rng.integers(0, T.FLOOR_PLANKS), rng.random(); tint = np.array([1, .97, .93])*rng.uniform(.70, .82); tmp = G.MB('t', None)
    def strip(rows, uf, side):
        d = np.array([r[0] for r in rows]); z = np.array([r[1] for r in rows]); c = np.array([r[2] for r in rows]); X = d[:, None]*q; j = 0 if side else .0045; X[:, 0], X[:, -1] = -d, d
        X = np.concatenate([X[:, :1], -d[:, None]+.006, X[:, 1:-1], d[:, None]-.006, X[:, -1:]], 1); Z = np.broadcast_to(z[:, None], X.shape).copy(); C = np.broadcast_to(c[:, None], X.shape).copy()
        if j: Z[:, [0, -1]] -= j; C[:, [0, -1]] *= .45      # 연귀 맞춤 줄
        G.add_grid(tmp, np.stack([X, np.broadcast_to(-d[:, None], X.shape), Z], -1), np.stack([np.broadcast_to(((p+uf)/T.FLOOR_PLANKS)[:, None], X.shape), u0+X/FH], -1), C[..., None]*tint)
    top = [(b+GAP/2, -.013, .42), (b+GAP/2+.0065, 0, 1.), (b+.075, -.0008, 1.), (e-.070, -.0008, 1.02), (e-.013, 0, 1.10)]; sd = [(e-.013, 0, 1.10), (e-.0082, -.0009, 1.12), (e-.0038, -.0036, 1.14), (e-.0010, -.0082, 1.10), (e, -.0140, .98), (e, -.090, .84), (e, -.164, .70), (e-.007, -.175, .52)]
    arc = lambda r: np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(r)[:, :2], axis=0).T))]/FW+.04
    strip(top[::-1], arc(top)[::-1], 0); p = (p+3) % T.FLOOR_PLANKS; strip(sd[::-1], arc(sd)[::-1], 1); mb.extend(tmp, G.side_xf(k))


def floor(mats):
    mb = G.MB('pav_floor', mats['floor']); rng = np.random.default_rng(17); g = GAP; c0 = L.COL_XY; a, b = c0-.12, c0+.12
    # 기둥 줄 장귀틀(네 변)과 바깥 여모귀틀
    for s in (-1, 1): plank(mb, (0, s*c0, 0), 2*b-g, .24-g, 0, rng, tint=.92, bev=.007, nl=6, full=True); plank(mb, (s*c0, 0, 0), 2*a-g, .24-g, 1, rng, tint=.92, bev=.007, nl=5)
    for k in range(4): rim_beam(mb, k, rng)
    # 가운데 장귀틀 둘(동서), 그 사이 동귀틀(남북), 짧은 청판
    yb = .72; wb = .20; nb = 8; wd = .125; span = (2*a-(nb-1)*wd)/nb
    for s in (-1, 1): plank(mb, (0, s*yb, 0), 2*a-g, wb-g, 0, rng, tint=.94, bev=.007, nl=5)
    for (y0, y1, n) in ((-a, -yb-wb/2, 5), (-yb+wb/2, yb-wb/2, 5), (yb+wb/2, a, 5)):
        for i in range(nb-1): x = -a+(i+1)*span+(i+.5)*wd; plank(mb, (x, (y0+y1)/2, 0), y1-y0-g, wd-g, 1, rng, tint=.95, full=False, bev=.006, nl=2)
        for i in range(nb):
            x = -a+i*(span+wd)+span/2; ws = rng.uniform(.80, 1.22, n); ws *= (y1-y0)/ws.sum(); y = y0
            for w in ws: plank(mb, (x, y+w/2, -.0012), span-g, w-g, 0, rng, tilt=.0024); y += w
    return mb.make(sharp=60, weld=2e-5)


# ───────────────────────── 기둥 ─────────────────────────
def col_r(z): z = np.asarray(z, float); return np.interp(z, [-.1, 0, .35, .75, 1.2, 1.7, 2.1, 2.44], [.1165, .1180, .1196, .1200, .1186, .1140, .1085, .1030])


def columns(mats):
    mb = G.MB('pav_column', mats['column']); zs = np.array([-.10, 0, .35, .75, 1.2, 1.6, 1.99, 2.10, 2.22, 2.44]); n = 32; t = np.linspace(0, TAU, n+1); v1 = 1-T.COL_V
    vz = lambda z: np.where(z >= 1.99, v1+(z-1.99)/.45*T.COL_V, z/1.99*v1)
    for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        a0 = [math.pi/4, 3*math.pi/4, -3*math.pi/4, -math.pi/4][i]; r = col_r(zs); P = np.stack([sx*L.COL_XY+r[:, None]*np.cos(t), sy*L.COL_XY+r[:, None]*np.sin(t), np.repeat(zs[:, None], n+1, 1)], -1); u = t/TAU+[.0, .25, .5, .75][i]+a0/TAU*0; m = 1-2*(i % 2); tint = np.ones(3)*[1., .95, .93, 1.][i]
        for lo, hi in ((0, 7), (6, 10)): UV = np.stack(np.broadcast_arrays((m*u)[None], vz(zs[lo:hi])[:, None]), -1); G.add_grid(mb, P[lo:hi], UV, tint)
    return mb.make(sharp=60, weld=2e-5)


# ───────────────────────── 계자난간 ─────────────────────────
RR = 2.412; NBAY = 9; HX = 2*L.RAIL_XY/NBAY; GY = 2.436; HR = .031; HD = GY+.130; HZ = L.RAIL_TOP-HR


def flat_uv(reg, seed=None, sc=.5):
    r = T.puv(reg); o = np.random.default_rng(seed).random() if seed is not None else 0.; return r, o


def rail_box(mb, A, B, w, h, reg, rng, bev=.006, tint=1., caps=False, seg=2, skip=()):
    """석간주 각재. 옆면마다 띠 하나를 통째로 써서 모서리 닳음이 실제 모서리에 온다."""
    r = T.puv(reg); u = rng.random(); Ln = np.linalg.norm(np.asarray(B, float)-A); cp = (u, r[1]+.02, u+.05, r[3]-.02) if caps else None; vv = (r[1], r[3]); G.sweep_sides(mb, [A, B], G.rrect(w, h, bev, seg), [vv, vv, vv, (r[3], r[1])], [(u, u+Ln/2.)], col=np.ones(3)*tint, caps=(cp, cp), skip=skip)


def railing(mats):
    mb = G.MB('pav_railing', mats['rail']); rng = np.random.default_rng(23); hx = L.RAIL_XY; bbG, bbH = G.bbox(G.GYEJA), G.bbox(G.HAYEOP); ge, he = T.puv('GJE'), T.puv('HYE')
    eu = lambda r: (lambda s, z: np.stack(np.broadcast_arrays(r[0]+(r[2]-r[0])*((np.asarray(s)*2.5) % 1), r[1]+(r[3]-r[1])*np.asarray(z)), -1))
    def leg(tmp, x, M=None, sx=1.):
        t = .96*rng.uniform(.93, 1.02); M0 = G.frame((0, -sx, 0), (0, 0, 1), (-1, 0, 0), (x, -GY, .004)) if M is None else M; G.extrude(tmp, G.GYEJA, [], .044, .005, M0, lambda q: T.pshape_uv('GJ', q, bbG), eu(ge), col=np.ones(3)*t)
    def leaf(tmp, x, d=HD, z=.388, M=None): G.extrude(tmp, G.HAYEOP, [], .052, .006, G.frame((1, 0, 0), (0, 0, 1), (0, -1, 0), (x, -d, z)) if M is None else M, lambda q: T.pshape_uv('HY', q, bbH), eu(he))
    for k in (1, 2, 3):
        tmp = G.MB('t', None); y = -RR; lo = -hx+(0 if k != 1 else .012); hi = hx-(0 if k != 3 else .012)
        rail_box(tmp, (lo-.03*(k != 1), y-.004, .0385), (hi+.03*(k != 3), y-.004, .0385), .080, .077, 'SK', rng, .008); rail_box(tmp, (lo, y, .2785), (hi, y, .2785), .060, .046, 'SKN', rng, .007); rail_box(tmp, (lo, y+.0, .3045), (hi, y+.0, .3045), .036, .010, 'SKN', rng, .004, .8)
        for i in range(NBAY+1):
            x = -hx+i*HX
            if (k == 1 and i == 0) or (k == 3 and i == NBAY): rail_box(tmp, (x+(.012 if k == 1 else -.012), y-.002, 0), (x+(.012 if k == 1 else -.012), y-.002, .338), .072, .072, 'SKN', rng, .008, caps=True); continue
            rail_box(tmp, (x, y, .072), (x, y, .262), .062, .050, 'SKN', rng, .006, .96)
            if 0 < i < NBAY: leg(tmp, x); leaf(tmp, x)
        for i in range(NBAY):
            x = -hx+(i+.5)*HX; w, h = T.GC_SIZE; Q = np.array([[-w/2, -h/2], [w/2, -h/2], [w/2, h/2], [-w/2, h/2]]); reg = 'GC%d' % (i % 2); rg = T.puv(reg); f = lambda q, rg=rg: np.stack([rg[0]+(q[:, 0]/w+.5)*(rg[2]-rg[0]), rg[1]+(q[:, 1]/h+.5)*(rg[3]-rg[1])], -1); er = T.puv('SKN'); G.extrude(tmp, Q, [G.ANSANG], .022, .003, G.frame((1, 0, 0), (0, 0, 1), (0, -1, 0), (x, y, .0775+h/2)), f, eu((er[0]+.02, er[1]+.02, er[0]+.2, er[3]-.02)), col=np.ones(3)*rng.uniform(.88, 1.))
        # 돌난대: 귀에서 엇걸려 조금 더 나가고 끝을 둥글린다
        e0, e1 = (-hx-.02 if k == 1 else -HD-.125), (hx+.02 if k == 3 else HD+.125); q = T.puv('SKR'); xs = np.r_[e0, e0+.006, e0+.022, np.linspace(e0+.06, e1-.06, 9), e1-.022, e1-.006, e1]; rr = np.r_[.012, .023, .030, np.full(9, HR), .030, .023, .012]; u = rng.random(); G.sweep_sides(tmp, [(x, -HD, HZ-.0006*(k % 2)) for x in xs], G.round_sides(1., [-90, 270], [14]), [(q[1], q[3])], [(u+a/2, u+b/2) for a, b in zip(xs[:-1], xs[1:])], scale=np.stack([rr, rr], -1), caps=((.1, q[1]+.01, .11, q[1]+.05),)*2); mb.extend(tmp, G.side_xf(k))
    # 북쪽 두 귀: 대각선 계자다리
    s = math.sqrt(.5)
    for sx in (-1, 1):
        o = np.array([sx*s, s, 0]); th = np.cross(o, (0, 0, 1)); leg(mb, 0, G.frame(o*1.34, (0, 0, 1), th, np.array([sx*GY, GY, .004])-o*.01)); c = np.array([sx*HD, HD, .388]); leaf(mb, 0, M=G.frame(np.cross((0, 0, 1), o), (0, 0, 1), o, c))
        rail_box(mb, (sx*RR, RR, .0), (sx*RR, RR, .340), .070, .070, 'SKN', rng, .008, caps=True)
    # 남쪽 끝 엄지기둥: 연봉을 얹은 법수
    bd = T.puv('BUD')
    for sx in (-1, 1):
        c = np.array([sx*(HD-.045), -hx-.02]); rail_box(mb, (*c, 0.), (*c, .585), .088, .088, 'SK', rng, .010, caps=True)
        prof = [(.052, .585), (.060, .592), (.060, .606), (.046, .614), (.034, .622), (.040, .634), (.056, .652), (.061, .674), (.055, .700), (.036, .728), (.014, .748), (0, .756)]; pr = np.array(prof); n = 18; t = np.linspace(0, TAU, n+1); lv = (pr[:, 1]-.585)/.171; P = np.stack([c[0]+pr[:, :1]*np.cos(t), c[1]+pr[:, :1]*np.sin(t), np.repeat(pr[:, 1:], n+1, 1)], -1); UV = np.stack(np.broadcast_arrays((bd[0]+(bd[2]-bd[0])*np.linspace(0, 1, n+1))[None], (bd[1]+(bd[3]-bd[1])*(.02+.96*lv))[:, None]), -1); G.add_grid(mb, P, UV)
    # 기둥 밑동을 두른 나무 신(신방목)
    for sx in (-1, 1):
        for sy in (-1, 1): q = T.puv('SK'); G.lathe_add(mb, [(.158, 0), (.160, .006), (.160, .026), (.154, .034), (.140, .037), (.124, .040), (.117, .046)], 28, uvf=lambda a, s_: np.stack(np.broadcast_arrays(a*.5+.2*sx, q[1]+(q[3]-q[1])*np.clip(.02+s_/.10, 0, .98)), -1), origin=(sx*L.COL_XY, sy*L.COL_XY, 0), col=np.ones(3)*.82)
    return mb.make(sharp=50, weld=2e-5)


# ───────────────────────── 기단·계단 ─────────────────────────
def stone(mb, c, size, rng, bev=.012, skip=(), tint=None, wob=.004, uvs=1.0):
    """다듬은 화강암 한 덩이. 모서리가 닳고 면이 고르지 않다."""
    o = rng.random(2)*5; t = np.ones(3)*(rng.uniform(.74, 1.0) if tint is None else tint)*np.array([1, rng.uniform(.97, 1.), rng.uniform(.94, 1.)]); sd = rng.integers(0, 50)
    def uvf(ax, sg, P): u, v = [(1, 2), (0, 2), (0, 1)][ax]; return np.stack([P[..., u]*uvs+o[0], P[..., v]*uvs+o[1]], -1)
    tmp = G.MB('t', None); G.boxed(tmp, (0, 0, 0), size, bev, uvf, col=t, skip=skip); V = tmp.V[0] if len(tmp.V) == 1 else None
    for i, V in enumerate(tmp.V): q = V+np.asarray(c); tmp.V[i] = V+wob*np.stack([nz(q[:, 1]*.6+.1*sd, q[:, 2]*.6, 3, 4, 3), nz(q[:, 0]*.6+.1*sd, q[:, 2]*.6, 4, 4, 3), nz(q[:, 0]*.6, q[:, 1]*.6+.1*sd, 5, 4, 3)], -1)
    mb.extend(tmp, G.trans(*c))


SOMAE = G.bez([('M', (.06, .02)), ('L', (-.02, .02)), ('C', (-.30, -.06), (-.60, -.21), (-.80, -.29)), ('C', (-.86, -.315), (-.90, -.30), (-.935, -.285)), ('C', (-1.00, -.26), (-1.05, -.31), (-1.035, -.375)), ('C', (-1.02, -.42), (-1.0, -.45), (-1.0, -.48)), ('L', (.06, -.48))], 5)   # 소맷돌 옆모습 (남북, 높이)
STEP_W = 1.56; STEP_D = .285; N_ST = 3; BH = L.BASE_HALF; RISE = (L.BASE_Z[1]-L.BASE_Z[0])/(N_ST+1)


def slab_rim(m=1440):
    """섬돌 윤곽표: 매개 t 마다 점과 바깥 법선. 둘레를 따라 재되 굽은 모서리는 더 촘촘히 재고, 굴곡도 둘레를 따라 몇 cm 로 주어 짧은 끝이 갈라지지 않게 한다."""
    def out(p): d = np.roll(p[:-1], -1, 0)-np.roll(p[:-1], 1, 0); d /= np.linalg.norm(d, axis=1)[:, None]; d = np.r_[d, d[:1]]; return np.stack([d[:, 1], -d[:, 0]], -1)
    a = np.linspace(0, TAU, m+1); e = (np.abs(np.cos(a))**4.2+np.abs(np.sin(a))**4.2)**(-1/4.2); p = np.stack([.56*e*np.cos(a), .195*e*np.sin(a)], -1); nr = out(p)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1)+.10*np.linalg.norm(np.diff(nr, axis=0), axis=1))]; s *= TAU/s[-1]
    p = p+nr*(.008*np.sin(2*s-1.2)+.009*np.sin(3*s+.9)+.006*np.sin(5*s+1.7)+.003*np.sin(9*s+.2))[:, None]; return s, p, out(p)


RIM = slab_rim()


def slab(q, t, z=None, out=0.):
    """섬돌 위의 점. q: 가운데 0 → 가장자리 1, t: 둘레 매개(0..2π), out: 바깥 법선으로 더 나간 거리(m). z 를 주지 않으면 윗면 높이를 쓴다(기단 윗면 기준)."""
    q = np.asarray(q, float)*np.ones_like(t); s, p, nr = RIM; t = np.mod(t, TAU); x, y = (q*np.interp(t, s, p[:, i])+out*np.interp(t, s, nr[:, i]) for i in (0, 1)); h = np.interp(q, [0, .45, .80, .93], [.158, .158, .157, .152]) if z is None else np.full_like(q, z)
    return np.stack([x, -2.795+y, L.BASE_Z[1]+h+.004*nz(x*.36+.3, y+.4, 7, 6, 3)*(h > .1)], -1)


def base(mats):
    mb = G.MB('pav_base', mats['granite']); rng = np.random.default_rng(31); z0, z1 = L.BASE_Z
    # 마루 틈 아래의 어둠과, 물에 비칠 때 올려다보이는 마루 밑면(넓은 판이라 성긴 'yard' 쪽에 둔다)
    for e, z, up, c in ((L.FLOOR_HALF-.020, -.0125, True, .04), (L.FLOOR_HALF-.0074, -.1748, False, .22)): q = np.linspace(-e, e, 3); X, Y = np.meshgrid(q, q); G.add_grid(mb, np.stack([X, Y, np.full_like(X, z)], -1), np.stack([X, Y], -1)*.5, np.ones(3)*c, flip=not up)
    courses = [(z0-.03, z0+.075, BH-.005, .34), (z0+.075, z1-.115, BH-.050, .30), (z1-.115, z1, BH, .46)]
    for ci, (a, b, half, dep) in enumerate(courses):
        for k in range(4):
            n = [5, 6, 5][ci]; w = rng.uniform(.8, 1.25, n); w *= 2*half/w.sum(); x = -half; tmp = G.MB('t', None)
            for i, l in enumerate(w):
                # 모서리 돌은 한쪽 면만 끝까지 간다(엇물림)
                xa, xb = x, x+l; x = xb
                if k % 2: xa = max(xa, -half+dep*.98); xb = min(xb, half-dep*.98)
                if xb-xa < .05: continue
                sk = ['y+']+(['z-'] if ci < 2 else [])+(['z+'] if ci == 1 else [])+(['x-'] if i > 0 else [])*0
                stone(tmp, ((xa+xb)/2, -(half-dep/2), (a+b)/2), (xb-xa-.004, dep, b-a-.003), rng, .010 if ci != 2 else .014, skip=tuple(sk))
            mb.extend(tmp, G.side_xf(k))
    for k in range(4): t_ = G.MB('t', None); h_ = BH-.075; G.add_grid(t_, np.array([[[-h_, -h_, z0-.02], [h_, -h_, z0-.02]], [[-h_, -h_, z1-.02], [h_, -h_, z1-.02]]]), np.zeros((2, 2, 2))+.3, np.ones(3)*.10); mb.extend(t_, G.side_xf(k))
    e = BH-.40; P = np.array([[[-e, -e, z1-.012], [e, -e, z1-.012]], [[-e, e, z1-.012], [e, e, z1-.012]]]); G.add_grid(mb, P, P[..., :2]*1., np.ones(3)*.34)
    # 초석: 네모 받침 위 둥근 주좌
    for sx in (-1, 1):
        for sy in (-1, 1): c = (sx*L.COL_XY, sy*L.COL_XY); stone(mb, (*c, z1+.045), (.44, .44, .11), rng, .014, ('z-',)); G.lathe_add(mb, [(.178, z1+.095), (.182, z1+.115), (.178, z1+.15), (.165, z1+.185), (.120, z1+.200)], 24, origin=(*c, 0), col=np.ones(3)*.9)
    for k in range(4):   # 마루를 받치는 동바리돌
        for x in (-.8, .8): tmp = G.MB('t', None); stone(tmp, (x, -2.36, z1+.065), (.15, .15, .135), rng, .02, ('z-', 'z+'), .6); mb.extend(tmp, G.side_xf(k))
    # 계단 세 단 + 소맷돌
    for i in range(N_ST):
        zt = z1-RISE*(i+1); y1 = -BH-STEP_D*i; dep = STEP_D+(.05 if i < N_ST-1 else 0); n = 2 if i % 2 else 3; w = rng.uniform(.9, 1.1, n); w *= STEP_W/w.sum(); x = -STEP_W/2
        for l in w: stone(mb, (x+l/2, y1+.02-(STEP_D+.02)/2, (zt+z0-.03)/2), (l-.004, STEP_D+.02, zt-z0+.03), rng, .016, ('z-', 'y+')); x += l
    pr = SOMAE
    for sx in (-1, 1): M = G.frame((0, 1, 0), (0, 0, 1), (1, 0, 0), (sx*(STEP_W/2+.082), -BH, z1)); o = rng.random(2)*3; G.extrude(mb, pr, [], .155, .014, M, lambda q: q+o, lambda s_, z: np.stack(np.broadcast_arrays(np.asarray(s_)+o[0], np.asarray(z)*.155+o[1]), -1), col=np.ones(3)*rng.uniform(.8, .95), bseg=2)
    # 섬돌: 마루 앞의 넓적한 자연석
    t = np.linspace(0, TAU, 49); P = np.stack([slab(q, t, z, o) for q, z, o in ((1., 0., -.014), (1., .045, 0.), (1., .105, 0.), (1., .138, -.010), (1., None, -.030), (.80, None, 0.), (.62, None, 0.), (.42, None, 0.), (.20, None, 0.), (0., None, 0.))]); al = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[1, :, :2], axis=0), axis=1))]; dn = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 0], axis=0), axis=1))]
    G.add_grid(mb, P[:5], np.stack([np.broadcast_to(al, (5, 49)), np.broadcast_to(dn[:5, None], (5, 49))], -1), np.ones(3)*.80); G.add_grid(mb, P[4:], P[4:, :, :2]+.37, np.ones(3)*.84)
    return mb.make(sharp=50, weld=2e-5)


# ───────────────────────── 짚신 ─────────────────────────
SHOE_Z = L.BASE_Z[1]+.158


def shoe(mb, sn, M, mir, seed):
    """짚신 한 짝. 로컬: +y 가 앞코, 바닥 z=0. 길이 0.27. 신총(앞을 감싼 가는 새끼)이 발등 고리로 모인다."""
    rng = np.random.default_rng(seed); tb, tr = G.MB('t', None), G.MB('t', None); s = np.linspace(0, 1, 17); half = np.interp(s, [0, .04, .12, .3, .5, .7, .85, .95, 1.], [.008, .023, .032, .033, .036, .045, .042, .026, .008]); cx = .010*np.sin((s-.2)*math.pi*1.15)*(1 if mir else -1); y = (s-.5)*.272; zc = .020*np.clip((s-.80)/.2, 0, 1)**2+.010*np.clip((.10-s)/.10, 0, 1)**2; b = np.linspace(-1, 1, 7)
    top = np.stack([cx[:, None]+half[:, None]*b, np.repeat(y[:, None], 7, 1), zc[:, None]+.0165-.0035*(1-b*b)], -1); bot = np.stack([cx[:, None]+half[:, None]*b*.97, np.repeat(y[:, None], 7, 1), zc[:, None]+.002*(b*b)+.0105*np.maximum(np.clip((s-.90)/.10, 0, 1), np.clip((.07-s)/.07, 0, 1))[:, None]], -1)
    ut = np.stack([.10+(top[..., 0]+.06)*2.6, .52+(top[..., 1]+.14)*1.65], -1); G.add_grid(tb, top, ut, np.ones(3)*.92); G.add_grid(tb, bot, ut, np.ones(3)*.45, flip=True)
    for j, fl in ((0, False), (-1, True)): G.add_grid(tb, np.stack([bot[:, j], top[:, j]], 1), np.stack([ut[:, j]*[0, 1]+[.2, 0], ut[:, j]*[0, 1]+[.23, 0]], 1), np.ones(3)*.7, flip=fl)
    def rope(path, r, seg=6, tint=1., um=None, taper=False):
        path = np.asarray(path, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]*(.0158/r if um is None else um); u = rng.random(); row = rng.integers(0, 8)/16.; rr = np.full(len(path), r); rr = rr*np.linspace(1, .25, len(path)) if taper else rr
        G.sweep_sides(tr, path, G.round_sides(1., [0, 360], [seg]), [(row+.004, row+.0585)], [(u+a, u+b) for a, b in zip(l[:-1], l[1:])], col=np.ones(3)*tint, scale=np.stack([rr, rr], -1), caps=((.1, .1, .11, .11),)*2)
    edge = np.vstack([np.stack([cx+half*1.02, y, zc+.010], -1), np.stack([cx-half*1.02, y, zc+.010], -1)[::-1]]); rope(np.vstack([edge, edge[:1]]), .0064, 6, .96)
    P = lambda q, side: np.array([np.interp(q, s, cx)+side*np.interp(q, s, half), (q-.5)*.272, np.interp(q, s, zc)+.012])
    ring_c = np.array([np.interp(.56, s, cx), (.555-.5)*.272, .058]); hc = np.array([np.interp(.03, s, cx), (.015-.5)*.272, 0])
    # 신총: 앞코 가장자리에서 발등 고리로 모이는 가는 새끼. 앞쪽일수록 촘촘하고 가운데로 눕는다
    n = 12
    for side in (-1, 1):
        for i in range(n):
            w = i/(n-1); q = .985-.44*w**1.05; a = P(q, side); a[0] = np.interp(q, s, cx)+side*np.interp(q, s, half)*.98; e = ring_c+np.array([side*(.0022+.0265*w), .028*(1-w)**.8-.004, .006-.017*w]); m = a*.52+e*.48+np.array([side*(.003+.010*w), .004*(1-w), .017-.004*w]); rope(K.catmull([a, m, e], 5), .0021, 4, rng.uniform(.82, 1.))
        rope(K.catmull([ring_c+[side*.027, -.008, -.014], ring_c+[side*.037, -.040, -.026], np.array([np.interp(.22, s, cx)+side*.034, (.22-.5)*.272, .034]), hc+[side*.012, .006, .050]], 11), .0027, 5, .95)   # 느슨하게 처진 당감줄
        for i in range(5): q = .015+.045*i; a = P(q, side); a[0] = np.interp(q, s, cx)+side*np.interp(q, s, half)*.98; e = hc+np.array([side*(.003+.0022*i), .001+.0012*i, .058-.003*i]); rope(K.catmull([a, a*.5+e*.5+[side*.004, -.003, .004], e], 4), .0023, 4, rng.uniform(.84, 1.))
    # 총 안쪽을 메운 촘촘한 안감(안팎 두 장)
    q = np.linspace(.985, .60, 6); g = np.linspace(-1, 1, 9); Q, Gg = np.meshgrid(q, g, indexing='ij'); f = np.clip((.985-Q)/.385, 0, 1); X = np.interp(Q, s, cx)+np.interp(Q, s, half)*.93*Gg*(1-.12*f*(1-Gg**2)); Y = (Q-.5)*.272+.004; Z = np.interp(Q, s, zc)+.014+(.012+.040*f**.8)*np.clip(1-np.abs(Gg)**2.4, 0, 1); LP = np.stack([X, Y, Z], -1); LU_ = np.stack([.1+(X+.06)*2.6, .52+(Y+.14)*1.65], -1); G.add_grid(tb, LP, LU_, np.ones(3)*.80, flip=True); G.add_grid(tb, LP-[0, 0, .0012], LU_, np.ones(3)*.35, flip=False)
    # 콧등에 세로로 건너간 넓은 총
    t0 = np.array([np.interp(.985, s, cx), .1325, .026])
    for o in (-.0032, 0, .0032): rope(K.catmull([t0+[o, 0, 0], (t0+ring_c)/2+[o, .004, .018], ring_c+[o, .020, .008]], 6), .0023, 4, .98)
    th = np.linspace(-.25, math.pi+.25, 11); rope(np.stack([ring_c[0]+.030*np.cos(th), ring_c[1]+.018*np.sin(th)-.006, .042+.024*np.sin(th)], -1), .0040, 6, .97)   # 발등 고리
    th = np.linspace(0, TAU, 9); rope(np.stack([hc[0]+.0085*np.cos(th), hc[1]+.0035+.0050*np.sin(th), .058+0*th], -1), .0034, 5, .97); rope(np.stack([hc[0]+.0080*np.cos(th), hc[1]+.0030+.0048*np.sin(th), .064+0*th], -1), .0030, 5, .90)   # 뒤축 매듭
    # 삐져나온 지푸라기
    for i in range(9): q = rng.uniform(.05, .95); sd = rng.choice((-1, 1)); a = P(q, sd)+[0, 0, rng.uniform(-.002, .008)]; d = np.array([sd*rng.uniform(.4, 1.), rng.uniform(-.8, .8), rng.uniform(-.1, .7)]); d /= np.linalg.norm(d); l = rng.uniform(.012, .030); rope([a, a+d*l*.5+[0, 0, .001], a+d*l+[0, 0, -.003]], .0009, 3, 1., um=8, taper=True)
    # 신총 위와 뒤축에 얇게 앉은 눈
    ts = G.MB('t', None); a = np.linspace(-1, 1, 13); A, B = np.meshgrid(a, a); r = np.hypot(A, B); wob = nz(A*.21+.1*seed, B*.21, 9, 6, 4)
    def cap(X, Y, Zb, h, sink): q = np.clip(1-r*r*(1.05+.9*wob), 0, 1); Z = Zb+h*np.sqrt(q)*(1+.35*nz(A*.3+.3*seed, B*.3, 12, 9, 3))-sink*(q <= 0); G.add_grid(ts, np.stack([X, Y, Z], -1), np.stack([X, Y], -1)*.8, np.ones(3), mask=np.maximum.reduce([q[:-1, :-1], q[1:, 1:], q[1:, :-1], q[:-1, 1:]]) > 0)
    X = np.interp(.80, s, cx)+.034*A; Y = .084+.036*B; f = np.clip((Y-ring_c[1]-.02)/(.1325-ring_c[1]-.02), 0, 1); Zc = .067-.030*f**1.5; cap(X, Y, Zc-.020*(np.abs(A)**2.2)+.0005, .0055, .012); cap(np.interp(.22, s, cx)+.027*A, -.072+.046*B, .0150, .0060, .007)
    for d in (tb, tr): mb.extend(d, M)
    sn.extend(ts, M)


# ───────────────────────── 쌓인 눈 ─────────────────────────
def pad(mb, x, y, z, h, tint=1., flip=False, M=None, sink=.006, uvo=0.):
    """평평한 면 위의 눈. x, y: 1D 격자, h: 두께 (len(y),len(x)). 두께가 0 이하인 곳은 면 아래로 가라앉아 자연스러운 가장자리가 된다."""
    X, Y = np.meshgrid(x, y); Z = z+np.where(h > 0, h, np.maximum(h, -sink)); c = [h[:-1, :-1], h[1:, 1:], h[1:, :-1], h[:-1, 1:]]; m = np.maximum.reduce(c) > 0; C = K.lerp(np.array([.82, .89, .98]), np.ones(3), K.smooth(.0, .035, h)[..., None])*tint; t = G.MB('t', None); G.add_grid(t, np.stack([X, Y, Z], -1), np.stack([X, Y], -1)*.8+uvo, C, mask=m, flip=flip)
    if len(t.V): mb.extend(t, M)


def edge_pts(a, b, n, r=.05, m=4):
    """양 끝이 촘촘한 1D 격자."""
    q = r*(1-np.cos(np.linspace(0, math.pi/2, m+1))); return np.r_[a+q[:-1], np.linspace(a+r, b-r, n), b-q[::-1][1:]]


def roundoff(e, r): t = np.clip(e/r, 0, 1); return np.sqrt(np.clip(1-(1-t)**2, 0, 1))


FOOT = [(-.095, -3.765, .12), (.090, -3.478, -.13), (-.085, -3.192, .10)]   # 나그네의 발자국(계단 위) x, y, 방향


def footprints(X, Y, depth=1.):
    """발자국 눌림 0..1."""
    f = np.zeros_like(X)
    for x, y, a in FOOT: c, s = math.cos(a), math.sin(a); u = (X-x)*c+(Y-y)*s; v = -(X-x)*s+(Y-y)*c; w = .046+.012*np.clip(v/.10, -1, 1); f = np.maximum(f, K.smooth(1.18, .86, np.sqrt((u/w)**2+(v/.135)**2)))
    return f


SWEPT = [(-1.98, -3.05, .62, .92), (2.45, -3.05, .40, .70), (-3.05, -1.55, .46, .85), (-3.05, .95, .62, .80), (3.05, .35, .70, .90), (.9, 3.05, .7, .8)]   # 바람이 쓸어 돌이 드러난 기단 가장자리


def swept(X, Y, fine):
    f = np.zeros_like(X)
    for x, y, r, a in SWEPT: f = np.maximum(f, a*K.smooth(1.08, .42, np.hypot(X-x, (Y-y))/r+.55*fine))
    return f


def yard_snow(mats):
    """기단·계단·초석에 쌓인 눈(yard 그룹)."""
    sn = G.MB('pav_base_snow', mats['snow']); du = G.MB('pav_base_dust', mats['dust_st']); z1 = L.BASE_Z[1]; r_in = 2.46
    for k in range(4):
        R = G.side_xf(k)[:2, :2]; n = 92 if k in (0, 3) else 54; q = np.linspace(-1, 1, n); sx = np.sign(q)*(1-(1-np.abs(q))**1.25)
        def field(x, d):   # 월드 좌표의 함수라 옆면과 귀에서 정확히 이어진다
            W = np.stack([x, -d], -1)@R.T; X, Y = W[..., 0], W[..., 1]; big = nz(X/7.+.13, Y/7., 101, 6, 4); fine = nz(X/3.1, Y/3.1, 111, 9, 3); out = K.smooth(r_in-.05, r_in+.38, np.maximum(np.abs(X), np.abs(Y))); dep = .080+.012*np.clip(Y/BH, -1, 1)-.012*np.clip(X/BH, -1, 1); h = dep*(.08+.98*out)+.026*big*(.4+.6*out)+.009*fine-.020*(1-out); q_ = K.smooth(.66, .40, np.abs(X))*(Y < 0); h = h*(1-q_*.86)-q_*.010*(1+fine); sw = swept(X, Y, fine+.5*big); keep = 1-np.maximum(1.7*q_, 1.6*sw); dr = np.exp(-((np.abs(X)-3.0)**2+(np.abs(Y)-3.0)**2)/.30**2); h = (h+.030*dr*(1+.8*big))*(1-.80*sw)-.022*sw*out+.011*nz(X/3.1, Y/3.1, 113, 15, 3)*K.smooth(2.66, 2.92, np.maximum(np.abs(X), np.abs(Y))); return h, .5+.5*np.clip(nz(X/6., Y/6., 121, 14, 3)*1.6, -1, 1), X, Y, keep
        dc = BH-.040; rows, cols = [], []
        W = np.stack([sx*2.3, np.full(n, -2.3)], -1)@R.T; d0 = 2.31+.05*nz(W[:, 0]/5.+.4, W[:, 1]/5.+.2, 231, 7, 4)     # 마루 밑으로 들이친 눈의 안쪽 끝: 얇아지며 돌 위에서 끝난다
        fs = (0, .04, .13, .25, .38, .52, .66, .77, .86, .94, 1.); _, _, Xc, Yc, kc = field(sx*dc, np.full(n, dc)); hl = np.maximum(field(sx*dc, np.full(n, dc))[0], .0115*kc)
        lack = 1-K.smooth(.003, .017, hl); w_ = .5+.5*np.clip(1.6*nz(Xc/3.1, Yc/3.1, 117, 13, 3), -1, 1)     # 턱까지 눈이 닿지 않는 칸은 그 앞에서 들쭉날쭉 얇아지며 끝난다
        def prof(f, d): h, ov, X, Y, keep = field(sx*d, d); h = np.maximum(h, .0115*K.smooth(0, .12, f)*keep); return h-lack*K.smooth(.34+.40*w_, 1., f)*(.016+.6*np.maximum(h, 0)), ov, X, Y
        for f in fs: d = d0+(dc-d0)*f; h = prof(f, d)[0]; rows.append((sx*d, d, z1+np.where(h > 0, h, np.maximum(h, -.012))+.0006*(f == 0))); cols.append(h)
        h, ov, X, Y = prof(1., np.full(n, dc)); t = np.clip(h/.035, 0, 1); st = K.smooth(STEP_W/2+.20, STEP_W/2+.06, np.abs(X))*(Y < 0); A = (.040+(.004+.020*ov)*t*(1-st)-.006*st)*K.smooth(.02, .20, t); Bu, Bd = np.maximum(h, -.01)*.80, (.012+.022*ov)*t*(1-st)+.004
        for a_ in (68, 44, 20, -8, -38, -70, -92): c, s_ = math.cos(math.radians(a_)), math.sin(math.radians(a_)); d = dc+A*c; rows.append((sx*d, d, z1+np.maximum(h, -.01)-Bu+(Bu if s_ > 0 else Bd)*s_)); cols.append(h*0+(.05 if a_ > -20 else .012))
        P = np.array([np.stack([x, -d, z], -1) for x, d, z in rows]); ha = np.array(cols); m = np.maximum.reduce([ha[:-1, :-1], ha[1:, 1:], ha[1:, :-1], ha[:-1, 1:]]) > 0; hm = np.maximum(h[:-1], h[1:]) > 0; m[len(fs)-1:] &= hm; ds = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, n//2], axis=0), axis=1))]; UV = np.stack([P[..., 0]*.8+.21*k, np.broadcast_to(-ds[:, None]*.8, P.shape[:2])], -1); C = K.lerp(np.array([.82, .89, .98]), np.ones(3), K.smooth(.0, .035, ha)[..., None]); tmp = G.MB('t', None); G.add_grid(tmp, P, UV, C, flip=True, mask=m); sn.extend(tmp, G.side_xf(k))
        # 눈이 쓸려 나간 바깥 턱에는 가루만 남는다: 눈이 두꺼웠던 쪽일수록 짙다
        fd = np.array([.46, .60, .72, .83, .93, 1.03]); D_ = d0+(dc-d0)*fd[:, None]; X_ = sx*D_; h_ = np.stack([prof(min(f, 1.), d)[0] for f, d in zip(fd, D_)]); v_ = K.lerp(.34, .955, K.smooth(-.017, .0005, h_)); mk = np.minimum.reduce([h_[:-1, :-1], h_[1:, 1:], h_[1:, :-1], h_[:-1, 1:]]) < .001
        if mk.any(): tmp = G.MB('t', None); G.add_grid(tmp, np.stack([X_, -D_, np.full_like(X_, z1+.0009)], -1), np.stack([X_/1.6+.23*k, v_], -1), np.ones(3), flip=True, mask=mk); du.extend(tmp, G.side_xf(k))
    # 계단 눈: 앞으로 둥글게 넘치고, 올라간 발자국이 하나씩 찍혀 있다
    for i in range(N_ST):
        zt = z1-RISE*(i+1); yf = -BH-STEP_D*i-STEP_D; hw = STEP_W/2+.002; fx = FOOT[N_ST-1-i][0]; x = np.unique(np.r_[np.linspace(-hw, hw, 34), fx+np.linspace(-.088, .088, 17)]); x = x[np.r_[True, np.diff(x) > .0045]]; x[-1] = hw; n = len(x); yb = yf+STEP_D+.012
        ys_ = np.r_[yb, yb-.020, np.linspace(yb-.045, yf+.050, 11)]; X, Y = np.meshgrid(x, ys_); nn = nz(X/3., Y/3.+.3*i, 131+i, 8, 4); fp = footprints(X, Y); rim = K.smooth(.0, .30, fp)*(1-K.smooth(.30, .75, fp)); h = (.056+.017*nn+.030*K.smooth(yb-.09, yb, Y))*(1-.90*fp)+.012*rim
        rows = [np.stack([X[j], Y[j], zt+h[j]], -1) for j in range(len(ys_))]; hc = h[-1]; t = np.clip(hc/.045, 0, 1); ov = np.clip(.5+1.2*nz(x/2., .2+.3*i, 136, 12, 3), 0, 1); A = .050+(.002+.020*ov)*t; Bd = (.008+.020*ov)*t+.002
        for a_ in (66, 40, 14, -16, -52, -92): c, s_ = math.cos(math.radians(a_)), math.sin(math.radians(a_)); rows.append(np.stack([x, yf+.050-A*c, zt+hc*.22+(hc*.78 if s_ > 0 else Bd+hc*.22)*s_], -1))
        P = np.array(rows); ds = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, 3], axis=0), axis=1))]; C = K.lerp(np.array([.80, .88, .98]), np.ones(3), np.vstack([K.smooth(.0, .04, h), np.ones((6, n))])[..., None]); G.add_grid(sn, P, np.stack([P[..., 0]*.8+.31*i, np.broadcast_to(-ds[:, None]*.8, P.shape[:2])], -1), C, flip=True)
    # 소맷돌 등에 두툼하게 얹힌 눈
    top = SOMAE[:int(np.argmin(SOMAE[:, 0]))]; top = top[(top[:, 0] < .0) & (top[:, 0] > -.955)]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(top, axis=0), axis=1))]; u = np.linspace(0, 1, 30); path = np.stack([np.interp(u*l[-1], l, top[:, j]) for j in range(2)], -1); tg = np.gradient(path, axis=0); tg /= np.linalg.norm(tg, axis=1, keepdims=True); no = np.stack([tg[:, 1], -tg[:, 0]], -1)
    for sx in (-1, 1):
        w = np.array([-1.0, -1.06, -.92, -.62, -.22, .22, .62, .92, 1.06, 1.0]); prof = np.array([-.35, .05, .52, .86, 1., 1., .86, .52, .05, -.35]); en = np.sqrt(np.clip(np.minimum(u/.05, (1-u)/.07), 0, 1)); th = (.050+.016*nz(u*.7, .3, 141+sx, 6, 4)+.006*nz(u*.7, .6, 143+sx, 15, 3))*en; wd = (.079+.006*nz(u*.7, .8, 145+sx, 9, 3))*(.80+.20*en); pr = np.where(prof < 0, prof*.036, prof*th[:, None]); P = np.stack([sx*(STEP_W/2+.082)+wd[:, None]*w, -BH+path[:, :1]+no[:, :1]*pr, z1+path[:, 1:]+no[:, 1:]*pr], -1); G.add_grid(sn, P, np.stack([np.broadcast_to(w*.075, P.shape[:2]), np.broadcast_to(u[:, None]*.8, P.shape[:2])], -1), np.ones(3), flip=True)
    # 섬돌: 가장자리를 따라 남은 눈띠와 안쪽으로 흩어진 가루. 가운데는 신을 벗느라 쓸렸다. 눈띠의 안쪽 끝줄 = 눈막의 첫줄
    n = 97; t = np.linspace(0, TAU, n); loop = lambda x: np.where(np.arange(n) == n-1, x[0], x); a = loop(nz(t/TAU, .3, 151, 5, 4)); b = loop(nz(t/TAU, .6, 152, 17, 3)); wd = np.clip(1.08*(K.smooth(-.75, .55, np.cos(t-math.radians(215)))+.42*a+.06*b)-.07, 0, 1.15); en = K.smooth(0, .34, wd)
    qi = np.clip(1-.31*wd-.02*b*wd, .50, 1); o0 = -.012-.020*(1-en); T_ = .0004+.027*np.clip(wd, 0, 1.1)*(1+.25*b)*en; ov = (.012+.015*wd)*en; rows = []     # 눈띠의 두 끝은 폭·두께·처마가 함께 줄어 돌 위에서 뾰족하게 사라진다
    for u in (0, .14, .32, .54, .78, 1.): p = slab(qi+(1-qi)*u, t, None, o0); p[:, 2] += .0022+T_*(.35*(1-(1-u)**2.4)+.65*u*u*(3-2*u)); rows.append(p)
    top = slab(1., t, None, o0)[:, 2]+.0022
    for a_ in (62, 34, 4, -30, -66, -95): c, s_ = math.cos(math.radians(a_)), math.sin(math.radians(a_)); p = slab(1., t, None, o0+ov*c); p[:, 2] = top+T_*.25+(T_*.75 if s_ > 0 else (.024+.010*b)*en+.003)*s_; rows.append(p)
    P = np.array(rows); G.add_grid(sn, P, np.stack([t/TAU*2.2+0*P[..., 0], np.linspace(0, .22, len(rows))[:, None]+0*P[..., 0]], -1), np.ones(3), flip=True, mask=np.broadcast_to(np.maximum(wd[:-1], wd[1:]) > .004, (len(rows)-1, n-1)))
    v0 = K.lerp(.40, .965, K.smooth(.04, .42, wd)); P, UV = [], []
    for g in (0, .12, .30, .60, 1.): p = slab(qi*(1-g)+.20*g, t, None, o0*(1-g)); p[:, 2] += .0022; P.append(p); UV.append(np.stack([t/TAU*2., v0*(1-g)+.065*g], -1))
    G.add_grid(du, np.array(P), np.array(UV), np.ones(3))
    # 드나드는 자리의 기단 윗면: 밟혀 얇아진 눈가루
    X, Y = np.meshgrid(np.linspace(-.64, .64, 9), np.array([-BH+.014, -2.90, -2.70, -2.46])); G.add_grid(du, np.stack([X, Y, np.full_like(X, z1+.0016)], -1), np.stack([X/1.3+.3, np.array([.80, .62, .42, .12])[:, None]+0*X], -1), np.ones(3))
    return sn, du


FILM = .0029    # 눈막이 뜨는 높이(m): 널의 기울기와 휨보다 살짝 높다


def inner_snow(mats):
    """난간 위와 마루 북·서쪽 가장자리에 날려 든 눈(inner 그룹)."""
    sn = G.MB('pav_floor_snow', mats['snow'])
    dust = G.MB('pav_floor_dust', mats['dust'])
    for k, n, amp in ((2, 150, 1.), (3, 130, .9), (1, 60, .45)):
        # 하방에 기대어 쌓인 얇은 눈: 폭이 일렁이는 낮은 둔덕. 끝줄은 눈막의 높이로 잦아든다
        x = np.linspace(-2.36, 2.36, n); X = np.broadcast_to(x, (9, n)); a = nz(x/5.3+.31*k, .3, 161+k, 6, 4, .5); b = nz(x/5.3+.31*k, .8, 171+k, 22, 3, .5); wd = np.clip(.070+.105*a+.022*b, .0, .30)*amp; lv = FILM+.0006*(k == 2)
        for sx in (-1, 1): wd = wd+.15*amp*np.exp(-((x-sx*2.2)/.20)**2)
        wd = np.clip(wd-.012, 0, None); ht = np.clip(.018+.030*a+.006*b, .004, .05)*amp**.5*K.smooth(0, .06, wd); q = np.linspace(0, 1, 9)[:, None]; dd = 2.374-wd[None]*q; Z = lv+ht[None]*(1-q)**1.7; col = np.minimum(np.hypot(X-2.2, dd-2.2), np.hypot(X+2.2, dd-2.2)); Z = np.where((col < .152) & (q < .95), np.maximum(Z, .012), Z)
        P = np.stack([X, -dd, Z], -1); m = (wd[:-1] > .002) & (wd[1:] > .002); C = K.lerp(np.array([.58, .81, 1.]), np.array([.68, .87, 1.]), K.smooth(.0, .015, Z-lv)[..., None]); tmp = G.MB('t', None); G.add_grid(tmp, P, np.stack([X, dd], -1)*.8+.17*k, C, flip=False, mask=np.broadcast_to(m, (8, n-1))); sn.extend(tmp, G.side_xf(k))
        # 눈막: 둔덕이 끝나는 줄에서 시작해 안쪽으로 흩어진다. 트인 남쪽 끝에서는 기둥 쪽으로 좁아진다.
        # 첫 줄은 둔덕 밑으로 8 mm 들어가 두 메시의 칸 수가 달라 생기는 실금을 가린다
        xf = np.linspace(-2.15, 2.15, 56); e = 2.374-np.interp(xf, x, wd); W = (.76 if k != 1 else .46)*(.88+.40*nz(xf/5.3+.2*k, .55, 221+k, 5, 3, .5)); s_ = {1: -1, 3: 1}.get(k, 0); W = W*(.22+.78*K.smooth(0, .8, 2.15-s_*xf)) if s_ else W; f = np.array([0, .10, .27, .50, .76, 1.])[:, None]; Dd = e-W*f+.008*(f == 0); Xf = np.broadcast_to(xf, Dd.shape)
        tmp = G.MB('t', None); G.add_grid(tmp, np.stack([Xf, -Dd, np.full_like(Dd, lv)], -1), np.stack([Xf/1.55+.37*k, .965-.90*np.broadcast_to(f, Dd.shape)], -1), np.ones(3)); dust.extend(tmp, G.side_xf(k))
        # 난간 밖 좁은 턱
        x = np.linspace(-2.54, 2.54, 60); d = np.array([2.455, 2.485, 2.515, 2.535, 2.548, 2.556]); X, Dd = np.meshgrid(x, d); h = amp*(.026+.012*nz(X/4.+.3*k, Dd, 181+k, 14, 4))*roundoff(2.558-Dd, .04)
        if k in (1, 3): h = np.where((X*(1 if k == 3 else -1)) > 2.36, -.01, h)
        y = -d[::-1]; pad(sn, x, y, .0, h[::-1], M=G.side_xf(k))
        # 돌난대 위 눈 줄
        e0, e1 = (-2.38 if k == 1 else -HD-.115), (2.38 if k == 3 else HD+.115); m = 96 if k != 1 else 70; s = np.linspace(e0, e1, m); a = nz(s/5.3+.2*k, .4, 191+k, 7, 4); b = nz(s/5.3+.2*k, .8, 201+k, 26, 3); th = (.021+.013*a+.007*b)*(.55+.45*amp); gapw = K.smooth(-.42, -.18, a+.35*b); th = th*gapw; w = (.026+.004*a)*np.sqrt(np.clip(gapw, 0, 1)); en = np.sqrt(np.clip(np.minimum(s-e0-.02, e1-.02-s)/.10, 0, 1)); th = th*en; w = w*(.35+.65*en)*(en > 0)
        ph = np.array([-1, -.72, -.36, 0, .36, .72, 1]); Zt = HZ+np.sqrt(np.clip(HR**2-(w[:, None]*ph)**2, 0, None)); top = Zt+th[:, None]*np.sqrt(np.clip(1-np.abs(ph)**2.6, 0, 1))-.0015; P = np.stack([np.repeat(s[:, None], 7, 1), -HD+w[:, None]*ph*1.06, top], -1); mm = np.maximum(th[:-1], th[1:]) > .0010; tmp = G.MB('t', None); G.add_grid(tmp, P, np.stack([P[..., 0]*.8, P[..., 1]*.8], -1), np.array([.68, .86, 1.]), flip=True, mask=np.broadcast_to(mm[:, None], (m-1, 6))); sn.extend(tmp, G.side_xf(k))
    return sn, dust


def build(mats):
    st = G.MB('pav_shoes', mats['straw']); ys, yd = yard_snow(mats)
    for (x, y, a, mir, sd) in ((-.075, -2.80, .10, False, 1), (.062, -2.775, -.20, True, 2)): shoe(st, ys, G.trans(x, y, SHOE_Z+.001)@G.rotz(a), mir, sd)
    fs, du = inner_snow(mats)
    return [K.tag(floor(mats), 'inner'), K.tag(columns(mats), 'inner'), K.tag(railing(mats), 'inner'), K.tag(fs.make(sharp=80, weighted=False, weld=2e-5), 'inner'), K.tag(du.make(sharp=80, weighted=False), 'inner'), K.tag(base(mats), 'yard'), K.tag(ys.make(sharp=80, weighted=False, weld=2e-5), 'yard'), K.tag(yd.make(sharp=80, weighted=False), 'yard'), K.tag(st.make(sharp=60, weighted=False), 'yard')]
