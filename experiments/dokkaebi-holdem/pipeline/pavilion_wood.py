"""월하정 — 가구(架構): 창방·익공·화반·장여·도리·대들보·추녀·선자연 서까래·부연·개판·낙양각. 단청 트림시트로 입힌다."""
import math
import numpy as np
import kit as K, layout as L
import pavilion_geo as G
import pavilion_dan as D
import pavilion_tex as T

TAU = 2*math.pi
U = D.uvr
Z_CB = L.LINTEL_Z                       # 창방 (2.22, 2.44)
H_CB, W_CB = Z_CB[1]-Z_CB[0], .15
Z_JD = (2.44, 2.555)                    # 주두
Z_JY = (2.66, 2.77)                     # 장여
R_DO = .098; Z_DO = 2.77+.080           # 도리
COLX = L.COL_XY


# 머리초 그림 끝의 뇌록은 긋기 줄의 뇌록보다 조금 밝다(가운데/끝의 비). 이음매 쪽 옆면만 정점색으로 맞춰 부재가 한 몸으로 보이게 한다
JOIN = {'CB': (.937, .969, .958), 'DB': (.922, .962, .956), 'DR': (.910, .945, .930), 'CN': (.938, .968, .952)}


def join_tint(n, s, last=False, m=2):
    """단면 s 를 m 줄로 쓸어낼 때의 정점색(m, 단면 점, 3). 밑면은 그림끼리 이미 색이 맞으므로 건드리지 않는다."""
    p = G.ring_from_sides(s)[0]; c = np.ones((m, len(p), 3)); on = (np.abs(p[:, 0]) > .6*p[:, 0].max()) & (p[:, 1] > p[:, 1].min()+1e-5); c[-1 if last else 0, on] = JOIN.get(n, (1, 1, 1)); return c


def strip_v(n, flip=False): u0, v0, u1, v1 = U(n); return (v1, v0) if flip else (v0, v1)


def dan_beam(mb, A, B, w, h, end, le, mid='MID', under='UB', top='PLANK', bev=.014, seg=2, caps=(None, None), tint=1., tile=2.0, seed=0):
    """양 끝 머리초 + 가운데 긋기의 모로단청 부재. le: 머리초 길이(m)."""
    A, B = np.asarray(A, float), np.asarray(B, float); Ln = np.linalg.norm(B-A); t = (B-A)/Ln; le = min(le, Ln*.49); e, m, un, tp = U(end), U(mid), U(under), U(top); s = G.rrect(w, h, bev, seg); col = np.ones(3)*tint
    side = lambda q: [(un[1], un[3]), (q[1], q[3]), (tp[1], tp[3]), (q[3], q[1])]
    G.sweep_sides(mb, [A, A+t*le], s, side(e), [(e[0], e[2])], col=col*join_tint(end, s, True), caps=(caps[0], None))
    r = np.random.default_rng(seed).random(); n = max(1, int(np.ceil((Ln-2*le)/1.1))); q = np.linspace(le, Ln-le, n+1); mu = [(r+(a-le)/tile, r+(b-le)/tile) for a, b in zip(q[:-1], q[1:])]; un2 = U('MID2' if under == 'MID2' else 'MID')
    G.sweep_sides(mb, [A+t*x for x in q], s, [(un2[1], un2[3]), (m[1], m[3]), (tp[1], tp[3]), (m[3], m[1])], mu, col=col)
    G.sweep_sides(mb, [B-t*le, B], s, side(e), [(e[2], e[0])], col=col*join_tint(end, s), caps=(None, caps[1]))


def shape_piece(mb, name, thick, M, bevel=.005, holes=(), edge='SEOK', bseg=1, col=None):
    """조각 부재(익공·화반·낙양): 앞뒤 면은 자기 그림, 옆면은 단색 칩."""
    r = D.swrect(edge); P = D.SHAPES[name]
    eu = lambda s, z: np.stack(np.broadcast_arrays(r[0]+(r[2]-r[0])*np.asarray(z), r[1]+(r[3]-r[1])*((np.asarray(s)*3) % 1.0)), -1)
    G.extrude(mb, P, holes, thick, bevel, M, lambda q: D.shape_uv(name, q), eu, col=col, bseg=bseg)


def square_stack(mb, prof, c, reg='SODO', col=None, n=2):
    """네모난 주두·소로: prof [(반폭, z)…]. 네 면이 같은 그림을 쓴다."""
    u0, v0, u1, v1 = U(reg); hs = np.array([p[0] for p in prof]); zs = np.array([p[1] for p in prof]); zz = (zs-zs[0])/(zs[-1]-zs[0]); V, F, UV = [], [], []; b = .010
    ring = []
    for k in range(4):
        a = k*math.pi/2; ca, sa = math.cos(a), math.sin(a)
        for x, y, u in ((-1, 1, 0.), (1, 1, 1.)): ring.append((k, x, ca, sa, u))
    m = len(ring)
    for h, z in zip(hs, zs):
        for (k, sx, ca, sa, u) in ring: x, y = h, sx*(h-b); V.append((c[0]+ca*x-sa*y, c[1]+sa*x+ca*y, c[2]+z))
    for i in range(len(prof)-1):
        for j in range(m):
            jn = (j+1) % m; F.append((i*m+j, i*m+jn, (i+1)*m+jn, (i+1)*m+j)); a = ring[j][4]
            if j % 2 == 0: ua, ub = u0+(u1-u0)*.04, u0+(u1-u0)*.96
            else: ua, ub = u0+(u1-u0)*.96, u1
            va, vb = v0+(v1-v0)*zz[i], v0+(v1-v0)*zz[i+1]; UV.append(((ua, va), (ub, va), (ub, vb), (ua, vb)))
    mb.add(np.array(V), np.array(F), np.array(UV), col)
    for i, f in ((0, list(range(m))[::-1]), (len(prof)-1, list(range(m)))):
        q = D.swrect('HAY'); mb.add(np.array(V)[i*m:(i+1)*m], [f], np.zeros((m, 2)), col); mb.LU[-1] = np.array([((q[0]+q[2])/2+(q[2]-q[0])*.3*math.cos(t), (q[1]+q[3])/2+(q[3]-q[1])*.3*math.sin(t)) for t in np.arange(m)/m*TAU])


# ───────────────────────── 서까래 배치 ─────────────────────────
X_PAR = 1.0; N_PAR = 9; N_FAN = 9; FOCUS = 1.02


def rafter_axes():
    """한 면(남쪽 로컬: 바깥=+d)의 서까래 축 목록 [(안 끝 (x,d,z,r), 바깥 끝 (x,d,z,r)), …] 왼→오."""
    out = []
    for x in np.linspace(-X_PAR, X_PAR, N_PAR):
        di = max(abs(x)+.10, .20); de = float(G.raf_d(x)); out.append(((x, di, float(G.raf_plane(di)), G.RAF_R*.86), (x, de, G.Z_RAF_END+float(G.lift(x)), G.RAF_R)))
    xc = float(brentq_corner(G.raf_d)); fan = []
    for i in range(1, N_FAN+1):
        x = X_PAR+(xc-.125-X_PAR)*(i/N_FAN)**.96; de = float(G.raf_d(x)); o = np.array([x, de]); f = np.array([FOCUS, FOCUS-.02]); v = f-o; Lh = np.linalg.norm(v); v = v/Lh
        # 추녀 옆면(대각선에서 0.066)에 닿을 때까지 안으로 들인다
        t = np.linspace(0, Lh, 400); gap = ((o[1]+v[1]*t)-(o[0]+v[0]*t))/math.sqrt(2); lim = .050; ok = gap > lim; te = t[ok][-1] if ok.any() else Lh; te = min(te, Lh-.02); p = o+v*te; r1 = max(.017, G.RAF_R*(1-.62*te/Lh))
        ze = G.Z_RAF_END+float(G.lift(x)); zi = float(G.raf_plane(FOCUS)); z = ze+(zi-ze)*te/Lh; fan.append(((p[0], p[1], z, r1), (x, de, ze, G.RAF_R)))
    left = [((-a[0], a[1], a[2], a[3]), (-b[0], b[1], b[2], b[3])) for a, b in fan[::-1]]; return left+out+fan


def brentq_corner(f):
    """처마 곡선 d=f(x) 가 대각선 d=x 와 만나는 x."""
    a, b = 1., 6.
    for _ in range(60): m = (a+b)/2; a, b = (m, b) if f(m) > m else (a, m)
    return (a+b)/2


def loc(x, d, z): return np.array([x, -d, z])   # 남쪽 면 로컬 → 월드(회전 전)


def rafters(mb, bu, plank, seed=3):
    """서까래·부연·개판. mb: 서까래, bu: 부연, plank: 개판(같은 재질 단청)."""
    ax = rafter_axes(); rng = np.random.default_rng(seed); RA, PL, BS, BE = U('RAF'), U('PLANK'), U('BYS'), U('BYE'); n = 10
    side = G.round_sides(1.0, [100, 440], [n]); arc = [np.stack([np.cos(q), np.sin(q)], -1) for q in (np.radians(np.linspace(125, 415, 9)), np.radians(np.linspace(415, 485, 2)))]; hh = PL[3]-PL[1]; le = .47
    for k in range(4):
        M = G.side_xf(k); tmp = G.MB('t', None); tb = G.MB('t', None); tp = G.MB('t', None); tops = []; btops = []; ck = []
        for i, (a, b) in enumerate(ax):
            A, B = loc(*a[:3]), loc(*b[:3]); Ln = np.linalg.norm(B-A); t = (B-A)/Ln; tint = np.ones(3)*rng.uniform(.86, 1.0); s = [0, max(.02, (Ln-le)*.5), Ln-le, Ln-.007, Ln]; r = [a[3]+(b[3]-a[3])*q/Ln for q in s]; r[-1] *= .90; path = [A+t*q for q in s]; u = rng.random()
            useg = [(u, u+(s[1]-s[0])/2), (u+s[1]/2, u+s[2]/2), (RA[2], RA[0]+.004), (RA[0]+.004, RA[0])]
            sc = np.stack([r, r], -1); v0 = PL[1]+hh*rng.uniform(.02, .3)
            G.sweep_sides(tmp, [path[0], path[2]], arc, [(v0, v0+hh*.62), None], [(u, u+s[2]/2)], col=tint, scale=sc[[0, 2]]); G.sweep_sides(tmp, path[2:], arc, [(RA[1], RA[1]+(RA[3]-RA[1])*.82), (RA[1]+(RA[3]-RA[1])*.82, RA[3])], useg[2:], col=tint, scale=sc[2:], caps=(None, None))
            # 마구리: 부리초 둥근 그림
            R = U(('R0', 'R1', 'R0', 'R2')[(i+k) % 4]); pts, _ = G.ring_from_sides(side); q = pts*.985/2+.5; uv = np.stack([R[0]+(R[2]-R[0])*(1-q[:, 0]), R[1]+(R[3]-R[1])*q[:, 1]], -1); T_, Rr, Uu = G.path_frames(path[-2:]); V = path[-1]+Rr[0]*pts[:, :1]*r[-1]+Uu[0]*pts[:, 1:]*r[-1]
            f = list(range(len(pts)))[::-1]; tmp.add(V, [f], np.zeros((len(pts), 2)), tint); tmp.LU[-1] = uv[f]
            tops.append((A+np.array([0, 0, a[3]*.93]), B+np.array([0, 0, b[3]*.93])))
            # 부연: 서까래와 같은 방향으로 내민다
            h = (t[:2]/np.linalg.norm(t[:2])); x0, d0 = b[0], b[1]; o = np.array([x0, d0]); dv = np.array([h[0], -h[1]]); q = 0.
            for _ in range(30): p = o+dv*q; q += (float(G.bu_d(p[0]))-p[1])/max(dv[1], .3)*.8
            p = o+dv*q; zt = L.EAVE_Z+float(G.lift(p[0]))+.0375; zs = b[2]+G.RAF_R+.044+.0375; C0 = loc(*(o-dv*.06), zs+(zs-zt)*.06/max(q, .1)); C1 = loc(*p, zt); bn = np.linalg.norm(C1-C0); tv = (C1-C0)/bn; lb = min(.235, bn-.02); u = rng.random(); sd = G.rrect(.054, .073, .007, 1)
            pv = lambda a_, b_: (PL[1]+hh*a_, PL[1]+hh*b_)
            G.sweep_sides(tb, [C0, C1-tv*lb], sd, [pv(.0, .3), pv(.3, .7), None, pv(.7, .3)], [(u, u+.1)], col=tint); G.sweep_sides(tb, [C1-tv*lb, C1-tv*.004, C1], sd, [(BS[1], BS[3]), (BS[1], BS[3]), (BS[1], BS[3]), (BS[3], BS[1])], [(BS[2], BS[0]+.003), (BS[0]+.003, BS[0])], col=tint, scale=[(1, 1), (1, 1), (.86, .90)], caps=(None, BE))
            btops.append((C0+np.array([0, 0, .037]), C1+np.array([0, 0, .037]))); q = -.037/max(dv[1], .3); ck.append((x0+dv[0]*q, d0+dv[1]*q, b[2]))
        # 개판: 이웃 서까래 사이를 잇는 널. 정점 조명이 살도록 서까래에 파묻히지 않는 줄을 양옆에 하나씩 더 둔다.
        # 귀의 부챗살 널 가운데 폭의 비가 이 구간인 것(면마다 넷)은 bake.py 의 refine 이 쪼개다가 넓이 0 인 면을 만들어 둘레 법선을 망친다. 미리 12 cm 아래로 나눠 손댈 것이 없게 한다
        for tl, wv, rr in ((tops, .30, 1.12*G.RAF_R), (btops, .26, .033)):
            for i in range(len(tl)-1):
                (a0, a1), (b0, b1) = tl[i], tl[i+1]; w0, w1 = np.linalg.norm(a0-b0), np.linalg.norm(a1-b1); fan = tl is tops and .155 < min(w0, w1)/max(w0, w1) < .185; m = int(np.ceil(max(np.linalg.norm(a1-a0), np.linalg.norm(b1-b0))/.12)) if fan else 3 if tl is tops else 1; q = np.linspace(0, 1, m+1)[:, None]; PA, PB = a0+(a1-a0)*q, b0+(b1-b0)*q; u = rng.random(); La = np.linalg.norm(PA-PA[0], axis=1); Lb = np.linalg.norm(PB-PB[0], axis=1); v0 = PL[1]+hh*rng.uniform(0, .25); wa = np.linalg.norm(PA-PB, axis=1); vv = np.clip(wa/.30*hh*.75, 0, hh*.75)
                f = np.minimum(rr*np.linspace(.62 if tl is tops else 1, 1, m+1)/np.maximum(wa, 1e-6), .40); fs = np.stack([0*f, f, 0*f+.5, 1-f, 0*f+1] if fan else [0*f, f, 1-f, 0*f+1], -1); Pm = PB[:, None]+(PA-PB)[:, None]*fs[..., None]
                UV = np.stack([u+(Lb[:, None]+(La-Lb)[:, None]*fs)/2, v0+vv[:, None]*fs], -1); G.add_grid(tp, Pm, UV, np.ones(3)*rng.uniform(.60, .74), flip=True)
        # 부연착고: 부연 사이를 막은 작은 널. 빛이 거의 닿지 않는 자리라 밝은 양록으로 칠해 구멍처럼 보이지 않게 한다
        cc = float(brentq_corner(lambda x: G.raf_d(x)-.037)); zc = G.Z_RAF_END+float(G.lift(cc)); ck = [(-cc, cc, zc)]+ck+[(cc, cc, zc)]; q = D.swrect('WHT'); fs, gs = np.array([0, .19, .81, 1.]), np.array([0, .16, .70, 1.]); jade = np.array([.50, .74, .60])*np.where((np.abs(fs-.5) > .45)[None] | (np.abs(gs-.5) > .45)[:, None], .55, 1.)[..., None]
        for (xa, da, za), (xb, db, zb_) in zip(ck[:-1], ck[1:]):
            X, Dd, Zc = (np.broadcast_to(p+(r-p)*fs, (4, 4)) for p, r in ((xa, xb), (da, db), (za, zb_))); G.add_grid(tb, np.stack([X, -Dd, Zc+G.RAF_R+.040+.098*gs[:, None]], -1), np.stack([np.broadcast_to(q[0]+(q[2]-q[0])*fs, (4, 4)), np.broadcast_to((q[1]+(q[3]-q[1])*gs)[:, None], (4, 4))], -1), jade*rng.uniform(.86, 1.))
        mb.extend(tmp, M); bu.extend(tb, M); plank.extend(tp, M)


def curved_board(mb, fd, fz, w, h, reg, seed, X=None, sides=(1, 1, 0, 1), n=30, bev=.007, tint=1.0, off=0.):
    """처마 곡선을 따라 도는 평고대·연함. fd(x), fz(x): 단면 중심의 평면 거리와 높이. 난간 채색 시트의 석간주 줄을 쓴다."""
    xc = brentq_corner(fd); x = xc*np.sin(np.linspace(-math.pi/2, math.pi/2, n)*.98)/math.sin(math.pi/2*.98); P = np.stack([x, -np.array([fd(q) for q in x]), np.array([fz(q) for q in x])], -1); r = T.puv(reg); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for k in range(4):
        u = np.random.default_rng(seed+k).random(); us = [(u+a/2, u+b/2) for a, b in zip(s[:-1], s[1:])]; tmp = G.MB('t', None); vv = lambda a, b: (r[1]+(r[3]-r[1])*a, r[1]+(r[3]-r[1])*b)
        G.sweep_sides(tmp, P, G.rrect(w, h, bev, 1), [vv(0, 1) if sides[0] else None, vv(0, 1) if sides[1] else None, vv(0, 1) if sides[2] else None, vv(1, 0) if sides[3] else None], us, col=np.ones(3)*tint); mb.extend(tmp, G.side_xf(k))


def build(mats):
    """가구 전체. 돌려주는 것: [단청 오브젝트, 석간주 처마널 오브젝트]."""
    mb = G.MB('pav_frame', mats['dan'])
    a = COLX-.099     # 기둥 속으로 조금 들어간다
    # 창방 (네 면)
    for k in range(4):
        tmp = G.MB('t', None); dan_beam(tmp, (-a, -COLX, sum(Z_CB)/2), (a, -COLX, sum(Z_CB)/2), W_CB, H_CB, 'CB', 1180/272*H_CB, 'MID', 'UB', seed=k)
        # 장여: 모서리에서 엇걸리므로 남북/동서를 2 mm 어긋나게 둔다
        dz = .002*(k % 2); jz = sum(Z_JY)/2-dz; lj = 836/116*(Z_JY[1]-Z_JY[0]); q = COLX+.05
        dan_beam(tmp, (-q, -COLX, jz), (q, -COLX, jz), .10, Z_JY[1]-Z_JY[0], 'JY', lj, 'MID2', 'MID2', bev=.008, seed=10+k)
        for sx in (-1, 1): G.sweep_sides(tmp, [(sx*q, -COLX, jz), (sx*(q+.20), -COLX, jz), (sx*(q+.24), -COLX, jz+.014)], G.rrect(.10, Z_JY[1]-Z_JY[0], .008, 2), [strip_v('MID2'), strip_v('MID2'), strip_v('PLANK'), strip_v('MID2', True)], [(.1, .2), (.2, .22)], scale=[(1, 1), (1, 1), (.96, .72)], caps=(None, D.swrect('SEOK')))
        # 도리: 둥근 부재. 안팎 옆면에 머리초, 위아래는 뇌록
        dz = .003*(k % 2); z = Z_DO-dz; ed, em, pl = U('DR'), U('MID'), U('PLANK'); cuts = [-128, -52, 72, 108, 232]; sd = G.round_sides(R_DO, cuts, [3, 7, 2, 7]); le = .92; Lh = COLX+.36; n = 3
        sv = lambda e_: [(pl[1], pl[3]), (e_[1], e_[3]), (pl[1], pl[3]), (e_[3], e_[1])]
        for x0, x1, uu, ee, cap in ((-Lh, -Lh+le, (ed[0], ed[2]), ed, 0), (Lh-le, Lh, (ed[2], ed[0]), ed, 1)): G.sweep_sides(tmp, [(x0, -COLX, z), (x1, -COLX, z)], sd, sv(ee), [uu], col=join_tint('DR', sd, cap == 0), caps=(U('R1'), None) if cap == 0 else (None, U('R1')))
        xs = np.linspace(-Lh+le, Lh-le, n+1); G.sweep_sides(tmp, [(x, -COLX, z) for x in xs], sd, sv(em), [(x/2+.3*k, y/2+.3*k) for x, y in zip(xs[:-1], xs[1:])])
        mb.extend(tmp, G.side_xf(k))
    # 창방 뺄목(초익공)·이익공·안쪽 첨차, 주두
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = np.array([sx*COLX, sy*COLX, 0.]); square_stack(mb, [(.098, 0), (.100, .012), (.106, .034), (.122, .056), (.134, .066), (.136, .072), (.136, .108), (.132, .115)], c+[0, 0, Z_JD[0]])
            for ax in (0, 1):
                out = np.zeros(3); out[ax] = (sx, sy)[ax]; up = np.array([0, 0, 1.]); th = np.cross(out, up); o1 = c+[0, 0, Z_CB[0]]+out*0; dz = .0015*ax
                shape_piece(mb, 'IK1', .105-.002*ax, G.frame(out, up, th, o1), .007); shape_piece(mb, 'IK2', .082-.002*ax, G.frame(out, up, th, c+[0, 0, 2.490+dz]), .006)
                inn = -out; shape_piece(mb, 'IK2', .066-.002*ax, G.frame(inn*.80, up, np.cross(inn, up), c+[0, 0, 2.492+dz]), .005)
    # 화반 + 소로
    for k in range(4):
        for x in ((-1.06, 1.06) if k % 2 == 0 else (-1.06, 0., 1.06)):
            tmp = G.MB('t', None); shape_piece(tmp, 'HWB', .052, G.frame((1, 0, 0), (0, 0, 1), (0, -1, 0), (x, -COLX, 2.440)), .005, edge='SEOK'); mb.extend(tmp, G.side_xf(k))
    # 대들보: 남북으로 건너지르고 북쪽 머리는 밖으로 내민다
    zb = (2.446, 2.706); dan_beam(mb, (0, -COLX+.02, sum(zb)/2), (0, COLX-.02, sum(zb)/2), .20, zb[1]-zb[0], 'DB', 1180/330*(zb[1]-zb[0]), 'MID', 'UB', bev=.026, seg=4, seed=21, caps=(D.swrect('NOE'), D.swrect('NOE')))
    shape_piece(mb, 'IK2', .15, G.frame((0, 1.15, 0), (0, 0, 1.35), (1, 0, 0), (0, COLX-.04, 2.446)), .008)
    # 추녀·사래: 대각선으로 솟는 굽은 부재
    s2 = math.sqrt(.5); td = np.array([0.12, .7, 1.4, 2.2, 2.65, 3.0, 3.25, 3.47]); hz = np.interp(td, [0, 1, 2.2, 2.7, 3.1, 3.47], [G.raf_plane(0)-.015, G.raf_plane(1.)-.015, G.raf_plane(2.2)-.010, 2.850, 2.838, 2.905])
    td2 = np.linspace(.12, 3.47, 17); hz2 = np.interp(td2, td, hz); from scipy.interpolate import make_interp_spline
    hz2 = make_interp_spline([.0, 1.0, 2.0, 2.5, 3.0, 3.47], [G.raf_plane(0)-.02, G.raf_plane(1.)-.02, G.raf_plane(2.)-.015, 2.882, 2.812, 2.862], k=3)(td2); cn, md = U('CN'), U('MID')
    for k in range(4):
        tmp = G.MB('t', None); d = np.array([s2, -s2, 0]); P = [d*(t*math.sqrt(2))+[0, 0, z] for t, z in zip(td2, hz2)]; lc = 836/230*.19; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(P), axis=0), axis=1))]; tot = s[-1]; cut = int(np.argmin(np.abs(tot-s-lc))); sd = G.rrect(.135, .19, .012, 2)
        fr = lambda q: cn[0]+(cn[2]-cn[0])*(tot-q)/(tot-s[cut]); G.sweep_sides(tmp, P[:cut+1]+[P[cut]+(P[cut+1]-P[cut])*.12], sd, [(md[1], md[3]), (md[1], md[3]), None, (md[3], md[1])], [(x/2, y/2) for x, y in zip(s[:cut], s[1:cut+1])]+[(s[cut]/2, s[cut]/2+.01)], scale=[(1, 1)]*(cut+1)+[(.965, .965)])   # 이음은 다음 토막 속으로 밀어 넣는다
        G.sweep_sides(tmp, P[cut:], sd, [(U('UB')[1], U('UB')[3]), (cn[1], cn[3]), strip_v('PLANK'), (cn[3], cn[1])], [(fr(x), fr(y)) for x, y in zip(s[cut:-1], s[cut+1:])], col=join_tint('CN', sd, m=len(P)-cut), caps=(None, U('CNE')))
        ts = np.linspace(2.80, 3.80, 8); zs = make_interp_spline([2.80, 3.2, 3.55, 3.80], [2.955, 2.962, 3.005, 3.070], k=3)(ts); P = [d*(t*math.sqrt(2))+[0, 0, z] for t, z in zip(ts, zs)]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(P), axis=0), axis=1))]; ls = 836/230*.13; tot = s[-1]; ff = lambda q: cn[0]+(cn[2]-cn[0])*np.clip((tot-q)/ls, 0, 1)
        G.sweep_sides(tmp, P, G.rrect(.115, .13, .010, 2), [(U('UB')[1], U('UB')[3]), (cn[1], cn[3]), strip_v('PLANK'), (cn[3], cn[1])], [(ff(x), ff(y)-1e-4) for x, y in zip(s[:-1], s[1:])], caps=(None, U('CNE'))); mb.extend(tmp, G.side_xf(k))
    # 꼭짓점 심주(허주): 추녀 넷이 모이는 자리에 매달린 연봉 기둥
    za = float(G.raf_plane(0)); prof = [(0, -.52), (.022, -.505), (.046, -.47), (.060, -.425), (.058, -.385), (.040, -.355), (.050, -.335), (.092, -.322), (.108, -.300), (.108, -.272), (.092, -.252), (.100, -.235), (.118, -.225), (.118, .10)]
    ju = U('JY')
    def uvh(a, s): v = np.clip(s/.75, 0, 1); return np.stack(np.broadcast_arrays(ju[0]+(ju[2]-ju[0])*(.02+.20*((a*6) % 1.0001)), ju[1]+(ju[3]-ju[1])*v), -1)
    sw = {0: 'YEL', 1: 'YEL', 2: 'RED', 3: 'RED', 4: 'YEL', 5: 'WHT', 6: 'HAY', 7: 'BLU', 8: 'WHT', 9: 'HAY', 10: 'RED', 11: 'WHT', 12: 'NOE'}
    pr = np.array(prof); n = 20; t = np.linspace(0, TAU, n+1)
    for i in range(len(prof)-1):
        q = D.swrect(sw[i]); P = np.stack([pr[i:i+2, 0:1]*np.cos(t), pr[i:i+2, 0:1]*np.sin(t), np.repeat(pr[i:i+2, 1:2]+za, n+1, 1)], -1); UV = np.stack(np.broadcast_arrays((q[0]+(q[2]-q[0])*np.abs(((np.linspace(0, 1, n+1)*2) % 2)-1))[None], np.array([q[1], q[3]])[:, None]), -1); G.add_grid(mb, P, UV)
    # 서까래·부연·개판
    rafters(mb, mb, mb)
    # 틈이 비쳐 보이지 않게 개판 위에 한 겹 더 댄 어두운 천장
    q = D.swrect('HAY')
    for k in range(4):
        d = np.array([.03, .35, 1.1, 2.2]); sx = np.linspace(-1, 1, 4); P = np.stack([sx[None]*d[:, None], np.broadcast_to(-d[:, None], (4, 4)), np.broadcast_to(np.array([float(G.raf_plane(x)) for x in d])[:, None]+G.RAF_R+.016, (4, 4))], -1); tmp = G.MB('t', None); G.add_grid(tmp, P, np.stack(np.broadcast_arrays(np.linspace(q[0], q[2], 4)[None], np.linspace(q[1], q[3], 4)[:, None]), -1), np.ones(3)*.42, flip=False); mb.extend(tmp, G.side_xf(k))
    # 낙양각: 기둥마다 안쪽 두 방향
    for k in range(4):
        for sx in (-1, 1):
            tmp = G.MB('t', None); M = G.frame((-sx, 0, 0), (0, 0, 1), (0, sx, 0), (sx*(COLX-.108), -COLX, Z_CB[0]+.002)); shape_piece(tmp, 'NAK', .026, M, .004, G.NAKYANG_H, edge='YEL'); mb.extend(tmp, G.side_xf(k))
        tmp = G.MB('t', None); q = D.swrect('HAY'); x = COLX-.108-.58; G.sweep_box(tmp, [(-x, -COLX, Z_CB[0]-.010), (x, -COLX, Z_CB[0]-.010)], .026, .026, .004, [(q[1], q[3])]*4, [(q[0], q[2])], seg=1, skip=(2,)); mb.extend(tmp, G.side_xf(k))
    # 당골막이: 도리와 개판 사이를 막은 흰 회벽(서까래 사이로 리듬 있게 보인다)
    ax = rafter_axes(); q = D.swrect('WHT'); xs, zs = [], []
    for a_, b_ in ax:
        t_ = (COLX-a_[1])/(b_[1]-a_[1]); xs.append(a_[0]+(b_[0]-a_[0])*t_); zs.append(a_[2]+(b_[2]-a_[2])*t_+.040)
    xs = np.array(xs); zs = np.array(zs); o = np.argsort(xs); xs, zs = xs[o], zs[o]; m = np.abs(xs) < COLX+.02; xs = np.r_[-COLX, xs[m], COLX]; zs = np.r_[zs[m][0], zs[m], zs[m][-1]]
    for k in range(4):
        tmp = G.MB('t', None)
        for y, fl in ((-COLX-.022, False), (-COLX+.022, True)):
            P = np.stack([np.stack([xs, np.full_like(xs, y), np.full_like(xs, Z_DO+.05)], -1), np.stack([xs, np.full_like(xs, y), zs], -1)]); uu = q[0]+(q[2]-q[0])*np.abs(((xs*1.3) % 2)-1); G.add_grid(tmp, P, np.stack([np.stack([uu, np.full_like(uu, q[1])], -1), np.stack([uu, np.full_like(uu, q[3])], -1)]), np.ones(3)*.72, flip=fl)
        mb.extend(tmp, G.side_xf(k))
    # 처마를 도는 평고대(초매기·이매기)·연함 — 석간주
    eb = G.MB('pav_eaveboard', mats['rail']); tz = lambda x: G.Z_RAF_END+float(G.lift(x))
    curved_board(eb, lambda x: G.raf_d(x)-.028, lambda x: tz(x)+G.RAF_R+.020, .056, .044, 'SKN', 1)
    curved_board(eb, lambda x: G.bu_d(x)-.026, lambda x: L.EAVE_Z+float(G.lift(x))+.075+.018, .052, .040, 'SKN', 9); curved_board(eb, lambda x: G.bu_d(x)-.012, lambda x: L.EAVE_Z+float(G.lift(x))+.075+.040, .030, .030, 'SKN', 13, tint=.85)
    o = [K.tag(mb.make(sharp=50, weld=2e-5), 'upper'), K.tag(eb.make(), 'upper')]; return o
