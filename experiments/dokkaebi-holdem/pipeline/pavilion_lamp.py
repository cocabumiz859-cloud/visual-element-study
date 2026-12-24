"""월하정 — 큰 한지등, 청사초롱, 현판, 풍경과 그것을 거는 쇠붙이."""
import math
import numpy as np
import kit as K, layout as L
import pavilion_geo as G
import pavilion_tex as T

TAU = 2*math.pi
MAIN_DROP = .425        # 큰 등: 고리(원점)에서 불꽃 중심까지 (m)
EAVE_DROP = .500        # 청사초롱: 고리(원점)에서 불꽃 중심까지 (m)


def lath(mb, prof, n, col, origin=(0, 0, 0), sc=2.0, a0=0., tex=(0., 0.)):
    p = np.asarray(prof, float); r = max(p[:, 0].max(), .01); per = max(1, round(TAU*r*sc*2))/2; G.lathe_add(mb, prof, n, uvf=lambda a, s: np.stack(np.broadcast_arrays(a*per+tex[0], s*sc+tex[1]), -1), col=np.ones(3)*np.asarray(col, float), origin=origin, a0=a0)


def rope(mb, path, r, seg, col, um=20., vr=(0, 1)):
    path = np.asarray(path, float); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; G.sweep_sides(mb, path, G.round_sides(1., [0, 360], [seg]), [vr], [(a*um, b*um) for a, b in zip(l[:-1], l[1:])], col=np.ones(3)*np.asarray(col, float), scale=np.full((len(path), 2), r) if np.ndim(r) == 0 else np.stack([r, r], -1))


def tassel(mb, top, l, r, n=14, col=1., seed=0):
    """술: 매듭 + 퍼지는 실타래. 텍스처 위 1/8 이 매듭 색."""
    x, y, z = top; t = np.linspace(0, TAU, n+1); prof = [(.12, 0, 1.0), (.62, .035, .985), (.80, .075, .96), (.62, .115, .93), (.44, .135, .905), (.50, .150, .885), (.72, .20, .865), (.86, .36, .70), (.94, .62, .42), (1.0, .88, .14), (1.02, 1.0, .01)]; rng = np.random.default_rng(seed); w = 1+.07*np.sin(t*5+rng.uniform(0, 6))+.05*np.sin(t*9+rng.uniform(0, 6)); P = np.stack([np.stack([x+r*q*(1+(w-1)*(h > .16))*np.cos(t), y+r*q*(1+(w-1)*(h > .16))*np.sin(t), np.full(n+1, z-l*h)], -1) for q, h, v in prof]); UV = np.stack(np.broadcast_arrays((t/TAU)[None], np.array([v for _, _, v in prof])[:, None]), -1); G.add_grid(mb, P, UV, np.ones(3)*col, flip=True)
    P2 = np.stack([P[-1], np.stack([np.full(n+1, x), np.full(n+1, y), np.full(n+1, z-l*.93)], -1)]); G.add_grid(mb, P2, np.stack([UV[-1], UV[-1]]), np.ones(3)*.35*col, flip=True)


BR = (1., 1., 1.); IRON = (.20, .19, .20); DKB = (.62, .55, .48)


# ───────────────────────── 큰 한지등 ─────────────────────────
def main_lantern(mats):
    """육각 한지등. 원점 = 고리. 불꽃 중심은 원점에서 MAIN_DROP 아래."""
    wd, br, pn, ts = G.MB('w', mats['lacquer']), G.MB('b', mats['brass']), G.MB('p', mats['hanji']), G.MB('t', mats['tassel']); zc = -MAIN_DROP; R0, R1 = .212, .188; H = .400; zt, zb = zc+.225, zc+.225-H; s60 = [math.radians(60*i+30) for i in range(7)]; rng = np.random.default_rng(3)
    def wbox(A, B, w, h, seg=1, bev=.0022, tint=1., up=(0, 0, 1)): u = rng.random(2); ln = np.linalg.norm(np.asarray(B, float)-A); G.sweep_sides(wd, [A, B], G.rrect(w, h, bev, seg), [(u[0], u[0]+w*2), (u[0]+.2, u[0]+.2+h*2), (u[0]+.4, u[0]+.4+w*2), (u[0]+.6, u[0]+.6+h*2)], [(u[1], u[1]+ln*2)], col=np.ones(3)*tint, up=up)
    # v 가 결 방향인 옻칠 텍스처에 맞춰 (u,v) 를 바꿔 준다
    corner = lambda a, r, z: np.array([r*math.cos(a), r*math.sin(a), z])
    for i in range(6):
        a, b = s60[i], s60[i+1]; A0, B0, A1, B1 = corner(a, R0, zt), corner(b, R0, zt), corner(a, R1, zb), corner(b, R1, zb); n = np.cross(B1-A1, A0-A1); n /= np.linalg.norm(n); n = n if n@((A0+B1)/2*[1, 1, 0]) > 0 else -n; up = (A0+B0)/2-(A1+B1)/2; up /= np.linalg.norm(up)
        q = lambda u, v, o=0.: (A1*(1-u)+B1*u)*(1-v)+(A0*(1-u)+B0*u)*v+n*o
        # 종이 창: 살대 뒤에서 살짝 배가 부르다
        g = np.linspace(0, 1, 5); xg = np.array([-.018, .25, .5, .75, 1.018]); P = np.array([[q(u, v, -.006+.004*max(0, math.sin(u*math.pi))*math.sin(v*math.pi)) for u in xg] for v in g]); k = i % 2; mir = i in (2, 3); uu = (g if not mir else 1-g)*.5+.5*k; G.add_grid(pn, P, np.stack(np.broadcast_arrays(uu[None], g[:, None]), -1), None, flip=n@np.cross(P[0, 1]-P[0, 0], P[1, 0]-P[0, 0]) < 0)
        for (x0, y0, x1, y1) in T.LATTICE: wbox(q(x0, y0, .002), q(x1, y1, .002), .0052 if x0 == x1 else .0085, .0085 if x0 == x1 else .0052, 1, .0012, 1.0, up=n if x0 == x1 else up)
        # 모서리 기둥과 위아래 테
        wbox(corner(a, R1-.001, zb-.012), corner(a, R0-.001, zt+.012), .017, .027, 2, .004, 1., up=(math.cos(a), math.sin(a), 0))
        # 위쪽 투각 띠(안상)와 처마처럼 들린 뿔
        d = np.array([math.cos(a), math.sin(a), 0]); h = K.catmull([d*(R0+.020)+[0, 0, zt+.044], d*(R0+.050)+[0, 0, zt+.046], d*(R0+.078)+[0, 0, zt+.062], d*(R0+.090)+[0, 0, zt+.092]], 7); G.sweep_sides(br, h, G.round_sides(1., [0, 360], [7]), [(0, .1)], [(.1*j, .1*j+.1) for j in range(6)], col=BR, scale=np.stack([np.linspace(.0085, .0030, 7)]*2, -1)); lath(br, [(0, -.007), (.006, -.004), (.0075, 0), (.005, .005), (0, .0085)], 9, BR, h[-1]+[0, 0, .006])
        # 뿔 끝에 매달린 붉은 술
        e = d*(R0+.078)+np.array([0, 0, zt+.052]); rope(ts, [e, e-[0, 0, .050]], .0016, 5, (1., .8, .6), vr=(.90, .99)); lath(br, [(0, 0), (.005, -.003), (.0075, -.009), (.005, -.015), (0, -.018)][::-1], 9, BR, e-[0, 0, .048]); tassel(ts, e-[0, 0, .064], .115, .0115, 12, 1., i)
    # 위아래 테: 귀를 45°로 맞춘 육각 고리
    for z, r, h, w in ((zt+.006, R0+.007, .026, .020), (zb-.006, R1+.007, .026, .020), (zt+.040, R0+.020, .016, .030), (zb-.034, R1+.014, .014, .026)):
        C = [corner(a, r, z) for a in s60[:6]]; pt = [(C[5]+C[0])/2]; u = rng.random(2)
        for i in range(6): pt += [C[i], (C[i]+C[(i+1) % 6])/2]
        sg = [(u[1]+.17*((i+1)//2), u[1]+.17*((i+1)//2)+r*1.) if i % 2 else (u[1]+.17*(i//2)-r*1., u[1]+.17*(i//2)) for i in range(12)]; G.sweep_sides(wd, pt, G.rrect(w, h, .004, 2 if h > .02 else 1), [(u[0], u[0]+w*2), (u[0]+.2, u[0]+.2+h*2), (u[0]+.4, u[0]+.4+w*2), (u[0]+.6, u[0]+.6+h*2)], sg, scale=[(1.1547, 1) if i % 2 else (1, 1) for i in range(13)])
    # 갓과 받침의 안쪽을 막는 판(위는 아래를, 아래는 위를 본다)
    for z0, r0, r1, fl in ((zt+.0445, R0+.034, .02, True), (zt+.018, R0+.010, .02, False), (zb-.0375, R1+.022, .02, False), (zb-.018, R1+.010, .02, True)):
        for i in range(6): a, b = s60[i], s60[i+1]; G.add_grid(wd, np.array([[corner(a, r0, z0), corner(b, r0, z0)], [corner(a, r1, z0), corner(b, r1, z0)]]), np.array([[[0, 0], [.4, 0]], [[.17, .3], [.23, .3]]]), np.ones(3)*.9, flip=fl)
    # 지붕: 여섯 모 납작한 갓 + 놋쇠 꼭지
    for z0, rows in ((zt+.047, [(R0+.030, 0), (R0-.020, .020), (.095, .046), (.040, .060)]), (zb-.040, [(R1+.018, 0), (.120, -.016), (.055, -.022)])):
        for i in range(6):
            a, b = s60[i], s60[i+1]; P = np.array([[corner(a, r, z0+z)*(1-u)+corner(b, r, z0+z)*u for u in (0, .5, 1.)] for r, z in rows]); up_ = rows[1][1] > 0; G.add_grid(wd, P, np.stack(np.broadcast_arrays(np.linspace(0, .35, 3)[None]+.17*i, np.linspace(0, .3, len(rows))[:, None]), -1), np.ones(3)*(1. if up_ else .8), flip=not up_)
    lath(br, [(.046, zt+.100), (.050, zt+.108), (.034, zt+.118), (.020, zt+.128), (.026, zt+.138), (.026, zt+.148), (.012, zt+.156), (.006, zt+.164)], 18, BR); lath(br, [(0, zb-.098), (.010, zb-.094), (.017, zb-.084), (.012, zb-.074), (.030, zb-.068), (.058, zb-.062), (.060, zb-.056), (.052, zb-.054)], 18, BR)
    # 고리와 사슬
    zc0 = zt+.164; n = max(2, int((-.028-zc0)/.024)); step = (-.030-zc0)/n
    for i in range(n):
        c = zc0+step*(i+.5); t = np.linspace(0, TAU, 11); ax = i % 2; p = np.stack([(.0072*np.cos(t)) if ax == 0 else 0*t, (.0072*np.cos(t)) if ax else 0*t, c+(step*.5+.0045)*np.sin(t)], -1); G.sweep_sides(br, p, G.round_sides(.0022, [0, 360], [5]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(10)], col=IRON, up=(0, 1, 0) if ax == 0 else (1, 0, 0))
    t = np.linspace(-.6*math.pi, 1.25*math.pi, 13); G.sweep_sides(br, np.stack([.016*np.cos(t), 0*t, -.016+.016*np.sin(t)], -1), G.round_sides(.0032, [0, 360], [6]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(12)], col=IRON, up=(0, 1, 0))
    # 아래 큰 매듭과 술
    rope(ts, [(0, 0, zb-.098), (0, 0, zb-.118)], .0024, 6, (1., .8, .6), vr=(.90, .99)); lath(br, [(0, -.030), (.010, -.026), (.0165, -.015), (.010, -.004), (0, 0)], 14, BR, (0, 0, zb-.106)); tassel(ts, (0, 0, zb-.134), .150, .021, 18, 1., 9)
    ob = [m.make(sharp=42 if i != 2 else 80, weighted=i < 2) for i, m in enumerate((wd, br, pn, ts))]; return join_multi(ob, 'pav_lantern_main')


def join_multi(objs, name):
    """재질이 여럿인 오브젝트 하나로 합친다(등처럼 통째로 흔들리는 것). 원점은 (0,0,0) 유지."""
    return K.join(objs, name)


# ───────────────────────── 청사초롱 ─────────────────────────
def eave_lantern(mats):
    """청사초롱. 원점 = 고리. 불꽃 중심은 원점에서 EAVE_DROP 아래."""
    br, sk, ts = G.MB('b', mats['brass']), G.MB('s', mats['silk']), G.MB('t', mats['tassel']); zc = -EAVE_DROP; H = .270; zb = zc-.112; zt = zb+H; n = 32; t = np.linspace(0, TAU, n+1); v = np.linspace(0, 1, 8); R = .098
    # 여덟 살 사이로 비단이 살짝 들어간다(살 자리가 볼록)
    rib = 1-.020*(.5-.5*np.cos(t*8)); r = R*(1+.045*np.sin(v*math.pi)); P = np.stack([np.stack([q*rib*np.cos(t), q*rib*np.sin(t), np.full(n+1, zb+H*w)], -1) for q, w in zip(r, v)]); G.add_grid(sk, P, np.stack(np.broadcast_arrays((t/TAU)[None], v[:, None]), -1))
    # 살: 가는 놋쇠 여덟 줄
    for i in range(8): a = i*TAU/8; G.sweep_sides(br, [((q*1.004)*math.cos(a), (q*1.004)*math.sin(a), zb+H*w) for q, w in zip(r, v)], G.round_sides(.0022, [0, 360], [4]), [(0, .05)], [(j*.1, j*.1+.1) for j in range(7)], col=DKB)
    # 위아래 놋쇠 갓과 테
    lath(br, [(.086, zt-.002), (.099, zt-.006), (.104, zt-.004), (.106, zt+.004), (.101, zt+.010), (.086, zt+.016), (.060, zt+.026), (.036, zt+.040), (.020, zt+.050), (.022, zt+.058), (.014, zt+.066), (.005, zt+.072)], 24, BR)
    lath(br, [(0, zb-.052), (.008, zb-.050), (.014, zb-.042), (.010, zb-.034), (.030, zb-.026), (.066, zb-.016), (.092, zb-.010), (.104, zb-.004), (.106, zb+.002), (.100, zb+.007), (.086, zb+.003)], 24, BR); zs = zb+H*T.SILK_SPLIT; lath(br, [(R*1.028, zs-.006), (R*1.052, zs-.004), (R*1.052, zs+.004), (R*1.028, zs+.006)], 24, BR)
    # 끈과 고리
    rope(ts, [(0, 0, zt+.070), (0, 0, (zt+.07)/2), (0, 0, -.030)], .0032, 6, (.95, .55, .45), vr=(.05, .10), um=6.); a = np.linspace(-.6*math.pi, 1.25*math.pi, 11); G.sweep_sides(br, np.stack([.012*np.cos(a), 0*a, -.012+.012*np.sin(a)], -1), G.round_sides(.0026, [0, 360], [6]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(10)], col=IRON, up=(0, 1, 0)); lath(br, [(0, -.034), (.005, -.031), (.006, -.027), (0, -.022)], 9, BR)
    # 매듭과 술
    rope(ts, [(0, 0, zb-.050), (0, 0, zb-.085)], .0020, 5, (1., .8, .6), vr=(.90, .99)); lath(br, [(0, -.020), (.007, -.017), (.011, -.010), (.007, -.003), (0, 0)], 10, BR, (0, 0, zb-.070)); tassel(ts, (0, 0, zb-.090), .150, .0165, 14, 1., 4)
    ob = [br.make(sharp=42), sk.make(sharp=80, weighted=False), ts.make(sharp=60, weighted=False)]; return join_multi(ob, 'pav_lantern_eave')


def eave_hooks():
    """청사초롱을 걸 고리 위치(월드) 목록: 등 원점을 여기에 두면 불꽃이 layout.EAVE_LANTERNS 에 온다."""
    return [(x, y, z+EAVE_DROP) for x, y, z in L.EAVE_LANTERNS]


def ironwork(mats):
    """등·현판·풍경을 거는 고정 쇠붙이(움직이지 않음)."""
    br = G.MB('pav_ironwork', mats['brass']); m = L.MAIN_LANTERN; tz = m[2]+MAIN_DROP
    for (x, y, z) in eave_hooks():
        out = np.array([0, math.copysign(1, y), 0.]) if abs(y) > abs(x) else np.array([math.copysign(1, x), 0, 0.]); wall = L.COL_XY+.075; h = np.array([x, y, z]); base = np.where(np.abs(out) > .5, out*wall, h); base[2] = 2.375; lat = np.cross((0, 0, 1), out)
        p = K.catmull([base-out*.006, base+out*.030+[0, 0, .012], h+[0, 0, .046]+out*.004, h+out*.016+[0, 0, .010], h+[0, 0, -.004], h-out*.012+[0, 0, .004]], 14); G.sweep_sides(br, p, G.round_sides(.0045, [0, 360], [6]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(13)], col=IRON, up=lat)
        lath_dir(br, base, out, [(.022, 0), (.024, .003), (.020, .006), (.010, .008), (0, .009)], IRON)
    # 대들보 띠쇠와 고리
    zb = 2.446; w = .106
    for s in (-1, 1): G.boxed(br, (s*w, m[1], zb+.115), (.006, .040, .245), .002, lambda ax, sg, P: P[..., [1, 2]] if ax == 0 else P[..., [0, 2]], seg=1, col=np.array(IRON))
    G.boxed(br, (0, m[1], zb-.004), (2*w+.006, .040, .007), .002, lambda ax, sg, P: P[..., :2]*2, seg=1, col=np.array(IRON)); a = np.linspace(-.5*math.pi, 1.5*math.pi, 13); hz = tz
    if zb-.008 > hz: G.sweep_sides(br, [(0, m[1], zb), (0, m[1], hz+.010)], G.round_sides(.0045, [0, 360], [6]), [(0, .05)], [(0, .2)], col=IRON)
    G.sweep_sides(br, np.stack([0*a, m[1]+.012*np.cos(a), hz+.004+.012*np.sin(a)], -1), G.round_sides(.0035, [0, 360], [5]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(12)], col=IRON, up=(1, 0, 0))
    # 현판을 당기는 두 쇠줄과 받침 못
    for sx in (-1, 1):
        q = plaque_frame(); top = q@np.array([sx*T.PLQ_W*.36, T.PLQ_H/2-.02, -.02, 1.]); G.sweep_sides(br, [top[:3], (sx*T.PLQ_W*.36, -L.COL_XY-.045, 2.735)], G.round_sides(.004, [0, 360], [5]), [(0, .05)], [(0, .3)], col=IRON); x = sx*T.PLQ_W*.30; at = lambda y, z: (q@np.array([x, -T.PLQ_H/2+y, z, 1.]))[:3]     # 받침은 둥근 못을 굽힌 갈고리: 납작한 판은 등불을 거울처럼 되비쳐 흰 조각으로 보인다
        G.sweep_sides(br, K.catmull([at(-.0075, -.030)*[1, 0, 1]+[0, -L.COL_XY-.066, 0], at(-.0065, -.030), at(-.0065, .020), at(-.0010, .0325), at(.0220, .0335)], 9), G.round_sides(.0052, [0, 360], [6]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(8)], col=IRON, up=(1, 0, 0), caps=(None, (0, 0, .02, .02)))
    # 풍경 고리: 사래 끝 밑
    for h in bell_hooks(): a = np.linspace(-.5*math.pi, 1.5*math.pi, 11); u = np.array([h[0], h[1], 0])/math.hypot(h[0], h[1]); G.sweep_sides(br, np.array(h)+[0, 0, .010]+np.outer(np.cos(a), u)*.010+np.outer(np.sin(a), [0, 0, 1])*.010, G.round_sides(.0028, [0, 360], [5]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(10)], col=IRON, up=np.cross((0, 0, 1), u)); G.sweep_sides(br, [np.array(h)+[0, 0, .018], np.array(h)+[0, 0, .060]], G.round_sides(.0028, [0, 360], [5]), [(0, .05)], [(0, .1)], col=IRON)
    return br.make(sharp=45)


def lath_dir(mb, o, d, prof, col, n=10):
    """축 방향 d 로 선 작은 회전체."""
    d = np.asarray(d, float); a = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0]); x = np.cross(a, d); x /= np.linalg.norm(x); y = np.cross(d, x); tmp = G.MB('t', None); lath(tmp, prof, n, col); mb.extend(tmp, G.frame(x, y, d, o))


# ───────────────────────── 현판 ─────────────────────────
PLQ_TILT = math.radians(12)


def plaque_frame():
    """현판 로컬(x 오른쪽, y 위, z 앞) → 월드. 창방 앞 가운데, 아래로 12° 숙인다."""
    c = np.array([0, -L.COL_XY-.205, 2.535]); up = np.array([0, -math.sin(PLQ_TILT), math.cos(PLQ_TILT)]); return G.frame((1, 0, 0), up, np.cross((1, 0, 0), up), c)


def plaque(mats):
    mb = G.MB('pav_plaque', mats['plaque']); W, H, f = T.PLQ_W, T.PLQ_H, T.PLQ_FR; iw, ih = W-2*f, H-2*f; vb = 1-820/1024; tmp = G.MB('t', None)
    P = np.array([[[-iw/2-.004, -ih/2-.004, 0], [iw/2+.004, -ih/2-.004, 0]], [[-iw/2-.004, ih/2+.004, 0], [iw/2+.004, ih/2+.004, 0]]]); G.add_grid(tmp, P, np.array([[[0, vb], [1, vb]], [[0, 1], [1, 1]]]))
    # 틀: 안쪽이 낮고 바깥이 도톰한 몰딩을 네 변에 두르고 귀는 45°. 귀마다 구름 귀(뿔)를 단다
    v0, v1 = .006, 1-838/1024; pr = [(0, -.004), (.003, .010), (.010, .016), (.018, .014), (.030, .020), (.046, .026), (.058, .025), (.065, .018), (.066, .006), (.066, -.030)]; pv = [0, .05, .10, .16, .36, .66, .84, .94, .97, 1.]
    for i in range(4):
        c, s = math.cos(i*math.pi/2), math.sin(i*math.pi/2); hw, hh = (iw/2, ih/2) if i % 2 == 0 else (ih/2, iw/2); rows = []; us = []; nseg = 5 if i % 2 == 0 else 3
        for (d, z) in pr: x = np.linspace(-(hw+d), hw+d, nseg); y = np.full(nseg, -(hh+d)); rows.append(np.stack([c*x-s*y, s*x+c*y, np.full(nseg, z)], -1)); us.append(x)
        UV = np.stack([np.stack([.5+u/1.0*1.0*.92+.13*i, np.full(nseg, v1+(v0-v1)*q)], -1) for u, q in zip(us, pv)]); G.add_grid(tmp, np.array(rows), UV, flip=True)
    B = np.array([[[W/2, -H/2, -.030], [-W/2, -H/2, -.030]], [[W/2, H/2, -.030], [-W/2, H/2, -.030]]]); G.add_grid(tmp, B, np.full((2, 2, 2), .004)+np.array([[[0, 0], [.02, 0]], [[0, .002], [.02, .002]]]), np.ones(3)*.4)
    ear = G.bez([('M', (0, 0)), ('C', (.02, -.012), (.055, -.010), (.072, .010)), ('C', (.086, .028), (.076, .050), (.058, .048)), ('C', (.050, .047), (.046, .040), (.050, .034)), ('C', (.036, .040), (.026, .052), (.024, .070)), ('C', (.020, .076), (.006, .078), (0, .070))], 5)-[.012, .012]
    for sx in (-1, 1):
        for sy in (-1, 1): M = G.frame((sx, 0, 0), (0, sy, 0), (0, 0, 1), (sx*(W/2-.004), sy*(H/2-.004), .004)); G.extrude(tmp, ear, [], .026, .005, M, lambda q: np.stack([.02+q[:, 0]*.2, .010+q[:, 1]*.02], -1), lambda s_, z: np.stack(np.broadcast_arrays(.02+np.asarray(s_)*.1, .006+np.asarray(z)*.004), -1), bseg=2)
    mb.extend(tmp, plaque_frame()); return mb.make(sharp=40)


# ───────────────────────── 풍경 ─────────────────────────
def bell_hooks():
    q = 3.70; return [(sx*q, sy*q, 2.925) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]


def windbell(mats):
    """풍경: 네모진 어깨의 청동 종 + 추 + 물고기 판. 원점 = 고리."""
    br = G.MB('pav_windbell', mats['brass']); a = np.linspace(-.5*math.pi, 1.5*math.pi, 11); ring = lambda c, r, w, ax: G.sweep_sides(br, np.stack([(r*np.cos(a)) if ax == 0 else 0*a, (r*np.cos(a)) if ax else 0*a, c+r*np.sin(a)], -1), G.round_sides(w, [0, 360], [5]), [(0, .05)], [(j*.05, j*.05+.05) for j in range(10)], col=DKB, up=(0, 1, 0) if ax == 0 else (1, 0, 0))
    ring(-.010, .010, .0020, 0); ring(-.027, .009, .0020, 1); ring(-.043, .009, .0024, 0); z = -.050; n = 24; t = np.linspace(0, TAU, n+1)
    prof = [(.004, 0, 0), (.016, -.002, 0), (.026, -.008, 0), (.031, -.018, 0), (.0325, -.034, 0), (.034, -.052, 0), (.038, -.068, .04), (.046, -.080, .10), (.0475, -.084, .12), (.044, -.0835, .12), (.036, -.070, .04), (.031, -.050, 0), (.028, -.020, 0)]; P = np.stack([np.stack([r*np.cos(t)*(1+q*np.cos(4*t)), r*np.sin(t)*(1+q*np.cos(4*t)), np.full(n+1, z+h-(.010*np.cos(4*t)*(q/.12) if q else 0))], -1) for r, h, q in prof]); G.add_grid(br, P, np.stack(np.broadcast_arrays((t/TAU)[None], np.linspace(0, .4, len(prof))[:, None]), -1), np.array([.34, .37, .30]), flip=True)
    for h in (-.026, -.046): lath(br, [(.0325+.001*(h < -.04), z+h-.0022), (.0352+.001*(h < -.04), z+h), (.0325+.001*(h < -.04), z+h+.0022)], 24, (.46, .47, .38))
    rope(br, [(0, 0, z-.012), (0, 0, z-.150)], .0011, 4, IRON); lath(br, [(0, -.006), (.0055, -.003), (.0065, 0), (.004, .005), (0, .007)], 9, DKB, (0, 0, z-.072))
    fish = G.bez([('M', (-.052, .002)), ('C', (-.040, .016), (-.012, .024), (.012, .012)), ('C', (.022, .007), (.028, .004), (.034, .006)), ('C', (.044, .012), (.052, .020), (.060, .022)), ('C', (.054, .010), (.052, .002), (.058, -.014)), ('C', (.046, -.012), (.038, -.006), (.030, -.004)), ('C', (.018, -.012), (.010, -.014), (.004, -.015)), ('C', (0, -.022), (-.006, -.026), (-.012, -.026)), ('C', (-.010, -.022), (-.012, -.018), (-.016, -.016)), ('C', (-.034, -.014), (-.046, -.006), (-.052, .002))], 4); eye = np.stack([-.036+.0032*np.cos(np.arange(7)/7*TAU), .005+.0032*np.sin(np.arange(7)/7*TAU)], -1)
    G.extrude(br, fish*1.18, [eye*1.18], .0030, .0008, G.frame((1, 0, 0), (0, 0, 1), (0, -1, 0), (0, 0, z-.166)), lambda q: q*4+.3, lambda s_, z_: np.stack(np.broadcast_arrays(np.asarray(s_)*2, np.asarray(z_)*.02), -1), col=np.array([.42, .45, .37])); return br.make(sharp=42)


def build(mats):
    ml = main_lantern(mats); x, y, z = L.MAIN_LANTERN; ml.location = (x, y, z+MAIN_DROP); K.tag(ml, 'none', glow_drop=MAIN_DROP)
    el = eave_lantern(mats); h = eave_hooks(); el.location = h[0]; K.tag(el, 'none', glow_drop=EAVE_DROP, hooks=[c for p in h for c in p])
    wb = windbell(mats); b = bell_hooks(); wb.location = b[0]; K.tag(wb, 'none', hooks=[c for p in b for c in p])
    return [ml, el, wb, K.tag(plaque(mats), 'upper'), K.tag(ironwork(mats), 'upper')]
