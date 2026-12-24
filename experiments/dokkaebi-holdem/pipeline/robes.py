"""도깨비의 빈 옷. 앉은 몸(보이지 않음)을 충돌체로 두고 도포·원삼·누비 두루마기를 천 시뮬레이션으로 입힌다.
로컬 좌표: 원점 = 방석 밑 마루, 얼굴 방향 = -Y. `python robes.py sim <이름>` → sim/<이름>.npz (몸판·소매 격자)"""
from kit import *
from skimage import measure
OUT = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/robes/'

def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b*(1-h)+a*h-k*h*(1-h)
def capsule(P, a, b, ra, rb=None):
    a, b = np.array(a, float), np.array(b, float); rb = ra if rb is None else rb; t = np.clip(((P-a)@(b-a))/((b-a)@(b-a)), 0, 1); return np.linalg.norm(P-(a+t[..., None]*(b-a)), axis=-1)-(ra+(rb-ra)*t)
def ellipsoid(P, c, r): q = (P-np.array(c))/np.array(r); k = np.linalg.norm(q, axis=-1); return (k-1)*np.min(r)*np.where(k > 0, 1, 1)

POSE = {  # 어깨 폭/높이, 팔꿈치, 손 위치, 덩치
    'yangban': dict(sh=(.235, .705), elbow=(.385, -.07, .405), hand=(.052, -.340, .440), bulk=1.0),
    'gaksi':   dict(sh=(.205, .690), elbow=(.345, -.09, .420), hand=(.040, -.335, .505), bulk=.90),
    'beom':    dict(sh=(.275, .725), elbow=(.440, -.05, .400), hand=(.060, -.350, .420), bulk=1.16),
}

def body_sdf(P, p):
    b = p['bulk']; sx, sz = p['sh']; e, h = p['elbow'], p['hand']; d = ellipsoid(P, (0, .035, .46), (.205*b, .150*b, .34))
    d = smin(d, capsule(P, (0, .02, .80), (0, .03, .70), .058*b, .085*b), .05)
    for s in (-1, 1):
        d = smin(d, capsule(P, (0, .03, .755), (s*sx, .03, sz), .070*b, .066*b), .05); d = smin(d, capsule(P, (s*sx, .03, sz), (s*e[0], e[1], e[2]), .066*b, .060*b), .05); d = smin(d, capsule(P, (s*e[0], e[1], e[2]), (s*h[0], h[1], h[2]), .058*b, .046*b), .04)
        d = smin(d, ellipsoid(P, (s*.33*b, -.14, .175), (.205, .215, .085)), .08)
    d = smin(d, ellipsoid(P, (0, .06, .18), (.34*b, .27, .11)), .08); return smin(d, ellipsoid(P, (0, -.26, .150), (.27, .13, .065)), .08)

def body_mesh(p, grow=0., name='body', res=.016):
    xs = np.arange(-.75, .75, res); ys = np.arange(-.6, .5, res); zs = np.arange(.02, 1.0, res); X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij'); d = body_sdf(np.stack([X, Y, Z], -1), p)-grow
    v, f, _, _ = measure.marching_cubes(d, 0, spacing=(res,)*3); return mesh(name, v+np.array([xs[0], ys[0], zs[0]]), f[:, ::-1])

def torso_grid(p, nu, nv, full=1.0, flare=1.0, neck=.105, hem_z=.075):
    """목둘레 → 어깨 → 가슴 → 무릎 → 바닥으로 퍼지는 몸판. v=0 목."""
    b = p['bulk']; sx, sz = p['sh']; th = np.linspace(0, 2*np.pi, nu+1); v = np.linspace(0, 1, nv)[:, None]
    # 깊이별 (반폭 x, 반폭 y, 중심 y, z)
    K = np.array([[0, neck*.95, neck*.85, .012, .822], [.05, neck*1.35, neck*1.05, .014, .806], [.13, sx*.90, .135*b, .020, sz+.085], [.20, sx*1.22, .175*b, .022, sz+.020], [.32, sx*1.30, .215*b, .010, .585], [.48, sx*1.34*full, .255*b, -.005, .430], [.64, .43*b*full, .335, -.030, .300], [.80, .56*b*flare, .450*flare, -.050, .190], [1.0, .66*b*flare, .545*flare, -.060, hem_z]])
    from scipy.interpolate import PchipInterpolator as PI
    rx, ry, cy, z = (PI(K[:, 0], K[:, k])(v) for k in (1, 2, 3, 4)); c, s = np.cos(th)[None], np.sin(th)[None]; n = 2.25; k = (np.abs(c)**n+np.abs(s)**n)**(-1/n)
    w = 1+.030*smooth(.15, .6, v)*np.sin(th*17+v*5)+.022*smooth(.3, .9, v)*np.sin(th*29+1.3); P = np.stack(np.broadcast_arrays(rx*k*c*w, cy+ry*k*s*w, z+.006*np.sin(th*11)*smooth(.2, 1, v)), -1)
    U = np.stack(np.broadcast_arrays(th[None]/(2*np.pi), v), -1); return P, U

def sleeve_grid(p, side, nu, nt, drop=.36, wide=1.0):
    """어깨에서 두 손이 모인 곳까지: 위선은 팔을 따르고 아래는 배래로 늘어진다. u=둘레(위→앞→아래→뒤), t=0 어깨."""
    sx, sz = p['sh']; e, h = p['elbow'], p['hand']; b = p['bulk']; s = side; C = catmull([(s*(sx-.030), .03, sz-.004), (s*(sx+e[0])/2*1.04, (.03+e[1])/2, (sz+e[2])/2+.012), (s*e[0]*.99, e[1]-.05, e[2]+.012), (s*(e[0]*.52+h[0]*.5), (e[1]+h[1])/2-.055, (e[2]+h[2])/2+.010), (s*h[0]*.30, h[1]-.030, h[2]+.012)], nt)
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); t = np.linspace(0, 1, nt); up = np.array([0, 0, 1.]); a = np.linspace(0, 2*np.pi, nu+1); P = np.zeros((nt, nu+1, 3))
    top = np.interp(t, [0, .10, .3, 1], [.074, .078, .078, .068])*b; dr = np.interp(t, [0, .18, .45, .75, 1], [.095, .13, .22, drop*.92, drop])*wide; hw = np.interp(t, [0, .12, .3, .7, 1], [.074, .082, .088, .085, .066])*b*wide
    for i in range(nt):
        n = np.cross(T[i], up); n /= np.linalg.norm(n)+1e-9; w = up-T[i]*(up@T[i])*.55; w /= np.linalg.norm(w); w = lerp(w, up, .65*t[i]); w /= np.linalg.norm(w); ca, sa = np.cos(a), np.sin(a); vert = np.where(ca > 0, top[i]*ca, dr[i]*np.sign(ca)*np.abs(ca)**.80); rip = 1+.05*np.sin(a*7+t[i]*9)*smooth(.2, .7, t[i]); P[i] = C[i]+w*vert[:, None]+n*(hw[i]*sa*np.where(ca > 0, 1, 1-.35*np.abs(ca)**2)*rip)[:, None]
    A, Tt = np.meshgrid(a/(2*np.pi), t); return P, np.stack([A, Tt], -1)

CFG = {
    'yangban': dict(torso=dict(full=1.10, flare=1.0), sleeve=dict(drop=.355, wide=1.0), mass=.22, bend=.9, tension=14),
    'gaksi':   dict(torso=dict(full=1.12, flare=1.06, neck=.098), sleeve=dict(drop=.330, wide=1.05), mass=.24, bend=1.6, tension=16),
    'beom':    dict(torso=dict(full=1.08, flare=1.04, neck=.120), sleeve=dict(drop=.300, wide=1.02), mass=.34, bend=4.0, tension=20),
}

def simulate(key, nu=168, nv=132, su=64, st=84, frames=46, quality=7):
    t0 = time.time(); reset(); sc = bpy.context.scene; p, c = POSE[key], CFG[key]; os.makedirs(OUT+'sim', exist_ok=True)
    body = body_mesh(p); floor = rounded_box('floor', 3, 3, .06, 0, 1, None, (0, 0, -.03)); cu = rounded_box('cu', .74, .74, .10, .035, 4, None, (0, 0, .05)); add_mod(cu, 'SUBSURF', levels=1, render_levels=1); apply_mods(cu)
    for o, th in ((body, .006), (floor, .004), (cu, .005)):
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_add(type='COLLISION'); o.collision.thickness_outer = th; o.collision.cloth_friction = 12; o.collision.use_culling = False
    Pt, Ut = torso_grid(p, nu, nv, **c['torso']); parts = [('torso', Pt)]+[(f'sl{s}', sleeve_grid(p, s, su, st, **c['sleeve'])[0]) for s in (-1, 1)]; V, F, pin, rng, off = [], [], [], {}, 0
    for name, P in parts:
        nvv, nuu = P.shape[0], P.shape[1]-1; V.append(P[:, :-1].reshape(-1, 3)); idx = np.arange(nvv*nuu).reshape(nvv, nuu); a, b, cc, d = idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]; F.append(np.stack([a, b, cc, d], -1).reshape(-1, 4)+off); rng[name] = (off, nvv, nuu); w = np.zeros((nvv, nuu))
        if name == 'torso': w[:3] = 1; w[3:8] = np.linspace(.7, .05, 5)[:, None]
        else: w[:4] = 1; w[4:8] = np.linspace(.6, .05, 4)[:, None]; top = np.abs(np.arange(nuu)/nuu-0) < .06; top |= np.arange(nuu)/nuu > .94; w[-5:][:, top] = .8
        pin.append(w.ravel()); off += nvv*nuu
    o = mesh('cloth', np.concatenate(V), np.concatenate(F)); vg = o.vertex_groups.new(name='pin'); W = np.concatenate(pin)
    for k in np.unique(np.round(W, 3)):
        if k > 0: vg.add(np.nonzero(np.round(W, 3) == k)[0].tolist(), float(k), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); st_ = m.settings; st_.quality = quality; st_.mass = c['mass']; st_.air_damping = 2.5; st_.tension_stiffness = c['tension']; st_.compression_stiffness = c['tension']*.8; st_.shear_stiffness = c['tension']*.35; st_.bending_stiffness = c['bend']; st_.tension_damping = 6; st_.compression_damping = 6; st_.shear_damping = 5; st_.vertex_group_mass = 'pin'; st_.pin_stiffness = 1.5
    m.collision_settings.distance_min = .006; m.collision_settings.collision_quality = 3; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .005; m.collision_settings.self_friction = 5
    m.point_cache.frame_start = 1; m.point_cache.frame_end = frames; sc.frame_end = frames
    for fr in range(1, frames+1):
        sc.frame_set(fr)
        if fr % 10 == 0: print(key, 'frame', fr, round(time.time()-t0, 1), 's', flush=True)
    dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).data; co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); R = {}
    for name, (of, a, b) in rng.items(): R[name] = co[of:of+a*b].reshape(a, b, 3)
    np.savez_compressed(OUT+f'sim/{key}.npz', **R); print(key, 'SIM done', round(time.time()-t0, 1), 's'); return R

def relax(P, w, it=30):
    """격자(가로 순환)의 뭉침을 w(0..1) 만큼 평활."""
    P = P.copy()
    for _ in range(it):
        up = np.concatenate([P[:1], P[:-1]]); dn = np.concatenate([P[1:], P[-1:]]); A = (np.roll(P, 1, 1)+np.roll(P, -1, 1)+up+dn)/4; P += (A-P)*w[..., None]*.6
    return P

def hug(P, key, w, off=.012, it=10):
    """평활 뒤 꺼진 어깨를 몸(SDF) 바깥으로 되밀며 조금씩 고른다 → 자연스러운 어깨선."""
    p = POSE[key]; e = .004; X = np.eye(3)*e
    for k in range(it):
        d = body_sdf(P, p)-off; g = np.stack([body_sdf(P+X[i], p)-body_sdf(P-X[i], p) for i in range(3)], -1); g /= np.linalg.norm(g, axis=-1, keepdims=True)+1e-9; P = P+g*(np.clip(-d, 0, .05)*w*.8)[..., None]; P = relax(P, w*.55, 3) if k < it-2 else P
    return P

def cling(P, key, w, off, it=9):
    """표면을 몸(SDF)에서 정확히 off 만큼 떨어지게 양쪽에서 당긴다 → 몸판과 소매가 한 살갗처럼 이어진다."""
    p = POSE[key]; X = np.eye(3)*.004
    for _ in range(it): g = np.stack([body_sdf(P+X[i], p)-body_sdf(P-X[i], p) for i in range(3)], -1); g /= np.linalg.norm(g, axis=-1, keepdims=True)+1e-9; P = P-g*(np.clip(body_sdf(P, p)-off, -.04, .04)*w*.7)[..., None]
    return P
def sew(T, P, side):
    """소매의 첫 부분을 몸판 표면에 꿰맨다: 진동선에서 2mm 올라서고 그 안쪽은 몸판 밑으로 들어간다. 돌려주는 q 는 진동선에서 잰 소매 길이(0..1)"""
    from mathutils.bvhtree import BVHTree; nv, nu, _ = T.shape; I = np.arange(nv*nu).reshape(nv, nu); tr = BVHTree.FromPolygons(T.reshape(-1, 3).tolist(), np.stack([I[:-1], np.roll(I, -1, 1)[:-1], np.roll(I, -1, 1)[1:], I[1:]], -1).reshape(-1, 4).tolist()); nv, nu, _ = P.shape; t = np.linspace(0, 1, nv)[:, None]*np.ones((1, nu)); a = (np.arange(nu)/nu if side > 0 else 1-np.arange(nu)/nu)[None]*np.ones((nv, 1)); q = t-.050*(.5-.5*np.cos(2*np.pi*a)); w = smooth(1., 0., (q-.085)/(.175-.095*(.5-.5*np.cos(2*np.pi*a)))); off = np.interp(q, [0, .045, .070, .090, .115, .26], [-.016, -.010, -.0035, .0010, .0024, .0060]); P = P.copy()
    for i, k in np.argwhere(w > .001): h = tr.find_nearest(Vector(P[i, k])); n = np.array(h[1]); c = np.array(h[0]); n = n if n@(c-np.array([0, .03, c[2]*.4+.40])) > 0 else -n; P[i, k] = lerp(P[i, k], c+n*off[i, k], w[i, k])
    return relax(P, smooth(.110, .15, q)*smooth(.40, .24, q)*.9, 26), q
def press(T, R, m=.010, lo=.50):
    """소매 속으로 들어온 몸판을 가까운 쪽으로 밀어낸다: 무릎 옷감은 소매 밑으로, 배 앞은 소매 뒤로. 소매가 무릎에 얹히고, 부리 안쪽이 비어 보인다"""
    from mathutils.bvhtree import BVHTree; dz, dy = np.zeros(T.shape[:2]), np.zeros(T.shape[:2]); up, dn, bk = Vector((0, 0, 1)), Vector((0, 0, -1)), Vector((0, 1, 0))
    for s in (-1, 1):
        P = R[f'sl{s}']; P = P[int(P.shape[0]*lo):]; e = P[-1]-P[-6]; P = np.concatenate([P, (P[-1]+e/(np.linalg.norm(e, axis=-1, keepdims=True)+1e-9)*.030)[None]]); nv, nu, _ = P.shape; I = np.arange(nv*nu).reshape(nv, nu); tr = BVHTree.FromPolygons(P.reshape(-1, 3).tolist(), np.stack([I[:-1], np.roll(I, -1, 1)[:-1], np.roll(I, -1, 1)[1:], I[1:]], -1).reshape(-1, 4).tolist()); l_, h_ = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
        for i, k in np.argwhere(np.all((T > l_) & (T < h_), -1)):
            q = Vector(T[i, k]); a, b = tr.ray_cast(q, dn), tr.ray_cast(q, up)
            if a[0] is None or b[0] is None: continue
            c = tr.ray_cast(q, bk); d1 = T[i, k, 2]-a[0].z+m; d2 = c[0].y-T[i, k, 1]+m if c[0] is not None else 9.
            if d2 < d1 and T[i, k, 2] > .20: dy[i, k] = max(dy[i, k], d2)
            else: dz[i, k] = max(dz[i, k], d1)
    one = np.ones(dz.shape); f, g = dz.copy(), dy.copy()
    for _ in range(10): f = np.maximum(relax(f[..., None], one, 2)[..., 0], dz); g = np.maximum(relax(g[..., None], one, 2)[..., 0], dy)
    T = T.copy(); T[..., 2] = np.maximum(T[..., 2]-f, np.minimum(T[..., 2], .112)); T[..., 1] += g; return T
def arm_d(P, key):
    """위팔 살갗까지의 거리(양쪽 중 가까운 쪽)."""
    p = POSE[key]; b = p['bulk']; e = p['elbow']; return np.minimum(*[capsule(P, (s*p['sh'][0], .03, p['sh'][1]), (s*e[0], e[1], e[2]), .066*b, .060*b) for s in (-1, 1)])
def dens(P, k=2):
    """세로·가로 k 배로 촘촘히(3차 보간, 가로 순환)."""
    from scipy.interpolate import CubicSpline as CS; nv, nu, _ = P.shape; Q = CS(np.arange(nu+1), np.concatenate([P, P[:, :1]], 1), axis=1, bc_type='periodic')(np.arange(nu*k)/k); return CS(np.arange(nv), Q, axis=0)(np.linspace(0, nv-1, (nv-1)*k+1))

# ───────────── 주름 조각: 재단선을 따라 놓은 굵은 주름 → 잔주름. 등성이 한쪽은 가파르고 그 밑에 골이 진다 ─────────────
def untangle(P, it=8, lo=.42):
    """주름이 겹쳐 뒤집히거나 뭉친 칸만 찾아 편다(골 끝에서 삐져나오던 구겨진 조각)"""
    from scipy.ndimage import gaussian_filter as gf, maximum_filter as mx; md = ('nearest', 'wrap')
    for _ in range(it):
        n = np.cross(np.gradient(P, axis=0), np.roll(P, -1, 1)-np.roll(P, 1, 1)); ar = np.linalg.norm(n, axis=-1, keepdims=True); n /= ar+1e-12; m = np.stack([gf(n[..., i], 3., mode=md) for i in range(3)], -1); m /= np.linalg.norm(m, axis=-1, keepdims=True)+1e-9; bad = (n*m).sum(-1) < lo
        for k in (0, 1): f = (n*np.roll(n, 1, k)).sum(-1) < .25; f[0] &= k > 0; bad |= f
        bad[:2] = bad[-2:] = False
        if not bad.any(): break
        P = relax(P, np.clip(gf(mx(bad.astype(float), size=(9, 9), mode=md), 2., mode=md), 0, 1), 14)
    return P

class Sculpt:
    def __init__(s, key, R):
        from scipy.spatial import cKDTree; from mathutils.bvhtree import BVHTree
        s.key, s.P, s.N, s.D = key, R, {}, {}
        for n, P in R.items(): q = np.cross(np.roll(P, -1, 1)-np.roll(P, 1, 1), np.gradient(P, axis=0)); q /= np.linalg.norm(q, axis=-1, keepdims=True)+1e-12; s.N[n] = q*(-1 if n == 'torso' else 1); s.D[n] = np.zeros(P.shape[:2])
        s.names = list(R); s.kd = cKDTree(np.concatenate([R[n].reshape(-1, 3) for n in s.names])); s.kn = np.concatenate([s.N[n].reshape(-1, 3) for n in s.names]); V, F, s.of, o = [], [], [], 0
        for n in s.names: P = R[n]; nv, nu, _ = P.shape; I = np.arange(nv*nu).reshape(nv, nu); F.append(np.stack([I[:-1], np.roll(I, -1, 1)[:-1], np.roll(I, -1, 1)[1:], I[1:]], -1).reshape(-1, 4)+o); V.append(P.reshape(-1, 3)); o += nv*nu; s.of.append(sum(len(f) for f in F))
        s.tree = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(F).tolist())
    def at(s, x, z): h = s.tree.ray_cast(Vector((x, -1.2, z)), Vector((0, 1, 0))); return None if h[0] is None else np.array(h[0])
    def crease(s, side, z):
        """그 높이에서 몸판이 소매 밑으로 들어가는 자리의 x."""
        for x in np.arange(.06, .40, .004):
            h = s.tree.ray_cast(Vector((side*x, -1.2, z)), Vector((0, 1, 0)))
            if h[0] is not None and h[2] >= s.of[0] and h[0].y > -.24: return side*x
        return side*.22
    def sl(s, side, a, t):
        """소매 위의 점. a: 0 위 · .25 앞 · .5 밑 (좌우 같은 뜻)"""
        P = s.P[f'sl{side}']; nv, nu, _ = P.shape; a = (a if side > 0 else 1-a) % 1*nu; t = np.clip(t, 0, 1)*(nv-1); i, j = int(t), int(a); f, g = t-i, a-j; i2, j2 = min(i+1, nv-1), (j+1) % nu; j %= nu; return (P[i, j]*(1-g)+P[i, j2]*g)*(1-f)+(P[i2, j]*(1-g)+P[i2, j2]*g)*f
    def fold(s, pts, H, W, turn=1, tin=.14, tout=.5, soft=1.0, steep=.50, trough=.48, mouth=.42, on=None, wob=.30, ph=0.):
        """pts: 표면 근처의 길(3D). H 높이, W 반폭(m), turn: 가파른 쪽. mouth: 당겨진 시작점의 좁은 정도"""
        pts = [q for q in pts if q is not None]
        if len(pts) < 2: return
        n = 56; Q = catmull(pts, n) if len(pts) > 2 else np.linspace(pts[0], pts[1], n); Q = np.asarray(Q); _, k = s.kd.query(Q, 6); Nn = s.kn[k].mean(1); from scipy.ndimage import gaussian_filter1d as gf; Nn = gf(Nn, 3, axis=0, mode='nearest'); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)+1e-9
        T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)+1e-9; B = np.cross(T, Nn)*turn; B /= np.linalg.norm(B, axis=1, keepdims=True)+1e-9; u_ = np.linspace(0, 1, n); ph = ph or float(np.abs(pts[0]).sum()*97 % 6.28); Q = Q+B*(W*wob*np.sin(u_*7.5+ph)*np.sin(u_*np.pi))[:, None]; L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; Ln = L_[-1]; lo, hi = Q.min(0)-3.2*W, Q.max(0)+3.2*W
        for nm in (on or s.names):
            P = s.P[nm]; m = np.all((P > lo) & (P < hi), -1)
            if not m.any(): continue
            X = P[m]; NX = s.N[nm][m]; i = np.concatenate([((X[c:c+20000, None]-Q[None])**2).sum(-1).argmin(1) for c in range(0, len(X), 20000)]); r = X-Q[i]; al = (r*T[i]).sum(1); t = (L_[i]+al)/Ln; over = np.maximum(np.maximum(-t, t-1), 0)*Ln; t = np.clip(t, 0, 1); w = W*(mouth+(1-mouth)*t**.65); q = (r*B[i]).sum(1)/w; up = (r*Nn[i]).sum(1)
            pr = np.exp(-(q/np.where(q < 0, soft, steep))**2)-trough*np.exp(-((q-1.12)/.46)**2); h = H*smooth(0, tin, t)*smooth(1, 1-tout, t)*(1+.18*np.sin(t*9+ph*2)); s.D[nm][m] += h*pr*np.exp(-(over/w)**2)*smooth(.10, .55, (NX*Nn[i]).sum(1))*np.exp(-(up/.045)**2)
    def done(s, lim=.020, it=3):
        R = {}
        for n, P in s.P.items(): D = np.where(s.D[n] > 0, lim*np.tanh(s.D[n]/lim), lim*.7*np.tanh(s.D[n]/lim/.7)); R[n] = relax(P+s.N[n]*D[..., None], np.full(P.shape[:2], .18 if n == 'torso' else .34), it)
        return R

def tailor(key, R, seam):
    """옷마다의 주름. 허생원: 바스락거리는 모시(또렷하고 많은 주름) · 각시: 두꺼운 비단 · 범 영감: 솜 누비(적고 통통한 주름). 점은 앞에서 본 (x, z)"""
    S = Sculpt(key, R); r = np.random.default_rng(dict(yangban=4, gaksi=8, beom=12)[key]); sx, sz = POSE[key]['sh']; ex, _, ez = POSE[key]['elbow']; hz = POSE[key]['hand'][2]; hh, ww = dict(yangban=(1., 1.), gaksi=(1.05, 1.08), beom=(1.35, 1.65))[key]; few = key == 'beom'; st = 2 if few else 1; zb = dict(yangban=.612, gaksi=.640, beom=.60)[key]
    for s in (-1, 1):
        j = lambda a=.005: r.uniform(-a, a); A = lambda x, z: S.at(s*x+j(), z+j()); c = lambda z: abs(S.crease(s, z)); K = lambda: (r.uniform(.85, 1.18)*hh, r.uniform(.9, 1.12)*ww); cz = hz+.030; cx = c(cz+.03)   # (cx, cz): 팔오금
        def F(pts, H, W, tn, **k): a, b = K(); S.fold([A(*q) for q in pts], H*a, W*b, tn*s, **k)
        # 앞품: 어깨와 진동에서 띠의 매듭 쪽으로 모이는 당김 주름, 띠 밑에서는 부챗살로 벌어진다
        for p, H, W, tn in [([(sx*.84, sz+.055), (sx*.70, sz+.005), (sx*.50, zb+.052), (sx*.30, zb+.010)], .0105, .020, -1), ([(c(sz-.02)+.016, sz-.004), (sx*.76, sz-.034), (sx*.56, zb+.034), (sx*.42, zb+.008)], .0125, .017, 1), ([(c(sz-.06)+.012, sz-.046), (sx*.80, zb+.030), (sx*.64, zb+.006)], .0090, .013, 1), ([(sx*.60, sz+.062), (sx*.50, sz+.012), (sx*.34, zb+.060), (sx*.16, zb+.014)], .0060, .015, -1),
                            ([(sx*.44, zb-.008), (sx*.54, zb-.055), (sx*.62, zb-.110), (sx*.66, zb-.170)], .0125, .019, -1), ([(sx*.68, zb-.006), (sx*.78, zb-.045), (sx*.85, zb-.100)], .0095, .015, -1), ([(sx*.22, zb-.010), (sx*.27, zb-.065), (sx*.30, zb-.130)], .0085, .015, -1)][::st]: up = p[0][1] > zb; F(p, H, W, tn, tin=.22 if up else .10, tout=.28 if up else .50, mouth=.85 if up else .42)
        S.fold([S.at(s*(c(z)+dx), z) for z, dx in ((sz-.052, .010), (zb+.030, .009), (zb-.015, .009), (zb-.065, .010), (cz+.040, .012))], .0150*(1.15 if few else 1), .0175*(1.2 if few else 1), s, tin=.22, tout=.25, mouth=1, soft=1.25, steep=.60, trough=.0, wob=.10, on=[f'sl{s}'])   # 팔과 몸 사이: 소매 쪽에 말린 천 한 줄이 품 위로 겹친다(술띠 끝이 그 밑으로 들어간다)
        # 위팔: 진동에서 팔오금으로
        U = lambda f, z: cx+(ex+.055-cx)*f*np.interp(z, [cz, sz], [1, .55])   # 위팔 앞면의 가로 자리(0 안쪽 ~ 1 바깥 윤곽)
        for p, H, W, tn in [([(.60, sz+.045), (.55, sz-.045), (.38, sz-.130), (.12, cz+.050)], .0135, .019, 1), ([(.26, sz+.012), (.23, sz-.060), (.13, cz+.085)], .0085, .013, 1), ([(.96, sz-.005), (.86, sz-.100), (.62, cz+.085), (.26, cz+.026)], .0130, .021, 1), ([(1.0, sz-.110), (.96, cz+.065), (.70, cz-.004)], .0100, .019, 1)][::1 if key == 'yangban' else 2]:
            F([(U(f, z), z) for f, z in p], H, W, tn, tin=.16, tout=.26, mouth=.7)
        # 팔오금: 눌려 접힌 깊은 주름이 부챗살로
        for p, H, W, tn in [([(.02, cz+.022), (.35, cz+.036), (.74, cz+.060)], .0125, .014, -1), ([(.02, cz+.002), (.36, cz-.008), (.86, cz+.004)], .0160, .018, -1), ([(.00, cz-.016), (.30, cz-.050), (.76, cz-.072)], .0125, .016, -1)][1 if key == 'gaksi' else 0:2 if key == 'gaksi' else 3:st]:
            F([(U(f, z), z) for f, z in p], H, W, tn, tin=.07, tout=.70, mouth=.5)
        # 늘어진 소매: 팔오금에서 배래·부리 쪽으로 처지는 큰 주름
        for p, H, W, tn in [([(1.02, cz-.018), (1.06, cz-.090), (1.18, cz-.160), (1.34, cz-.225)], .0120, .021, 1), ([(.96, cz-.010), (.86, cz-.080), (.84, cz-.160), (.90, cz-.245)], .0165, .025, 1), ([(.84, cz-.006), (.66, cz-.070), (.55, cz-.150), (.51, cz-.240)], .0135, .021, 1), ([(.66, cz-.004), (.46, cz-.066), (.34, cz-.140), (.28, cz-.225)], .0110, .017, 1), ([(.44, cz-.004), (.28, cz-.055), (.18, cz-.125), (.14, cz-.19)], .0070, .012, 1)][::st]:
            F([(f*cx, z) for f, z in p], H, W, tn, tin=.18, tout=.40, mouth=.42)
        # 잔주름: 큰 주름 사이를 따라 짧고 가늘게
        for _ in range(dict(yangban=9, gaksi=4, beom=0)[key]): f0, z0 = r.uniform(.05, .75), cz+r.uniform(-.045, .075); d = r.uniform(.12, .26); F([(U(f0, z0), z0), (U(f0+d*.5, z0+(z0-cz)*.3), z0+(z0-cz)*.25), (U(f0+d, z0), z0+(z0-cz)*.6)], .0034, .0068, r.choice((-1, 1)), tin=.3, tout=.6, mouth=.7)
        for _ in range(dict(yangban=8, gaksi=4, beom=0)[key]): f0 = r.uniform(.15, 1.05); z0 = cz-r.uniform(.015, .10); l_ = r.uniform(.05, .10); F([(f0*cx, z0), (f0*cx*.95, z0-l_*.5), (f0*cx*.93, z0-l_)], .0030, .0070, 1, tin=.3, tout=.6, mouth=.7)
    # 겉섶: 깃 끝에서 무릎으로 내려가는 겹친 앞자락의 가장자리(얇은 단이 진다)
    nk = CFG[key]['torso'].get('neck', .105); S.fold([S.at(-nk*x, z) for x, z in ((.80, .535), (.96, .500), (1.04, .455), (1.08, .400))], .0042*(2.2 if few else 1), .012*ww, 1, tin=.05, tout=.1, soft=2.2, steep=.22, trough=.30, mouth=1, wob=.12)
    # 진동 솔기: 가는 골과 홈질에 오그라든 잔주름
    for n, q in seam.items(): S.D[n] *= .12+.88*smooth(.100, .175, q); nu = q.shape[1]; a = np.arange(nu)/nu*2*np.pi; pk = np.sin(a*19+1.7*np.sin(a*3+r.uniform(0, 6)))*.5+np.sin(a*31+r.uniform(0, 6))*.3; S.D[n] += -.0016*np.exp(-((q-.100)/.0085)**2)+.0013*(1. if not few else .6)*pk*np.exp(-((q-.128)/.024)**2)
    # 어깨 비탈에서 솔기를 넘어 위팔로 흘러내리는 넓은 주름: 두 천에 함께 놓여 솔기에서 끊기지 않는다
    for s in (-1, 1):
        for p, H, W, tn in [([(.55, .080), (.92, .048), (1.13, -.010), (1.16, -.085)], .0085, .0235, 1), ([(.80, .034), (1.00, -.004), (1.05, -.070)], .0060, .0165, 1)][::st]: S.fold([S.at(s*sx*x+r.uniform(-.004, .004), sz+dz) for x, dz in p], H*hh, W*ww, tn*s, tin=.34, tout=.42, mouth=.60, soft=1.3, steep=.62, trough=.34, wob=.16)
    # 띠 아래로 풀리는 세로 주름
    j = lambda a=.005: r.uniform(-a, a)
    for x in ((-.020, .034) if not few else (.0,)): S.fold([S.at(x*.86+j(), zb-.006), S.at(x+j(), zb-.060), S.at(x*1.10+j(), zb-.115), S.at(x*1.18+j(), zb-.175)], .0060*hh*r.uniform(.8, 1.2), .014*ww*r.uniform(.9, 1.2), 1 if x > 0 else -1, tin=.10, tout=.45, mouth=.35)
    if not few:   # 띠에 물린 잔주름: 위는 볼록하게 부풀고 아래로 흩어진다
        for i, x in enumerate(np.linspace(-.165, .165, 19)): x += j(.005); up, dn = r.uniform(.022, .050), r.uniform(.028, .062); S.fold([S.at(x*1.04, zb+up), S.at(x, zb), S.at(x*1.05+j(.004), zb-dn)], .0050*hh*r.uniform(.6, 1.25), .0072*ww*r.uniform(.8, 1.2), r.choice((-1, 1)), tin=.45, tout=.5, mouth=1, on=['torso'])
    return S.done()
def cavity(P):
    """골진 정도 0..1(이웃 평균보다 꺼진 깊이): 정점색 B 로 나가 주름 골을 어둡게 한다"""
    n = np.cross(np.roll(P, -1, 1)-np.roll(P, 1, 1), np.gradient(P, axis=0)); n /= np.linalg.norm(n, axis=-1, keepdims=True)+1e-12; c = P.reshape(-1, 3).mean(0); n = n*(1 if (n*(P-P.mean(1, keepdims=True))).sum() > 0 else -1); one = np.ones(P.shape[:2]); A = relax(P, one, 7); B = relax(A, one, 45); q = ((A-P)*n).sum(-1)/.0015*.55+((B-A)*n).sum(-1)/.0052*.80; return relax(np.clip(q, 0, 1)[..., None], one, 1)[..., 0]

GOOD = {'beom': -1, 'yangban': 1}   # 어깨가 제대로 붙은 쪽(x 부호)
_R = {}
def load(key, folds=True):
    """시뮬레이션 결과를 다듬는다: 진동(어깨 이음매)을 한 살갗으로 잇고, 격자를 촘촘히 한 뒤 주름을 조각한다."""
    if (key, folds) in _R: return {k: v.copy() for k, v in _R[key, folds].items()}
    d = np.load(OUT+f'sim/{key}.npz'); R = {}; sx, sz = POSE[key]['sh']
    for n in d.files:
        P = d[n].astype(float); nv = P.shape[0]; v = np.linspace(0, 1, nv)[:, None]*np.ones((1, P.shape[1]))
        if n == 'torso':
            R[n] = relax(P, np.clip(.05+.9*smooth(.085, .02, v)+.45*smooth(.90, .99, v), 0, 1), 24); m = smooth(.44, .30, v)*smooth(.045, .11, v)*smooth(.42, .74, np.abs(R[n][..., 0])/sx); R[n] = hug(relax(R[n], m, 90), key, smooth(.52, .34, v)*smooth(.05, .12, v), .014)
        else:
            s = -1 if n == 'sl-1' else 1; P = relax(P, .05+.95*smooth(.26, .10, v), 24); P = relax(P, smooth(.34, .14, v), 90); P = hug(P, key, smooth(.46, .30, v), .021); R[n] = P
    if key in GOOD: # 한쪽 어깨만 주저앉은 시뮬레이션: 온전한 쪽 어깨를 거울처럼 옮기고, 소맷자락은 제 주름을 그대로 둔다
        g = GOOD[key]; m = np.array([-1., 1, 1]); T = R['torso']; nv, nu, _ = T.shape; v = np.linspace(0, 1, nv)[:, None]; M_ = T[:, (nu//2-np.arange(nu)) % nu]*m; R['torso'] = lerp(T, M_, (smooth(-.05, .05, -g*T[..., 0])*smooth(.62, .40, v))[..., None])
        A, B = R[f'sl{g}'], R[f'sl{-g}']; nv, nu, _ = A.shape; v = np.linspace(0, 1, nv)[:, None]; R[f'sl{-g}'] = lerp(B, A[:, -np.arange(nu) % nu]*m, np.broadcast_to(smooth(.72, .42, v), (nv, nu))[..., None])
    for s in (-1, 1):   # 팔오금에 파고든 골을 펴고(깊은 골이 구멍처럼 보인다) 소매의 자잘한 구김을 고른다: 주름은 뒤에서 새로 놓는다
        P = R[f'sl{s}']; t = np.linspace(0, 1, P.shape[0])[:, None]*np.ones((1, P.shape[1])); R[f'sl{s}'] = relax(P, smooth(.36, .46, t)*(.75-.45*smooth(.90, 1, t)), 70)
    # 진동: 몸판은 살에서 14mm, 소매는 솔기에서 2mm 만 올라앉아 이어지고 팔을 따라 서서히 부푼다. 솔기는 바깥 위에서 겨드랑이로 비스듬히 내려간다
    T = R['torso']; v = np.linspace(0, 1, T.shape[0])[:, None]*np.ones((1, T.shape[1])); R['torso'] = cling(T, key, smooth(.50, .36, v)*smooth(.06, .13, v)*smooth(.040, .020, arm_d(T, key)), .014)
    for s in (-1, 1):
        P = R[f'sl{s}']; nv, nu, _ = P.shape; t = np.linspace(0, 1, nv)[:, None]*np.ones((1, nu)); a = (np.arange(nu)/nu if s > 0 else 1-np.arange(nu)/nu)[None]*np.ones((nv, 1)); q = t-.060*(.5-.5*np.cos(2*np.pi*a)); off = np.interp(q, [0, .05, .075, .10, .16, .40], [-.030, -.004, .0110, .0160, .0168, .021]); P = cling(P, key, smooth(.42, .20, t), off); R[f'sl{s}'] = P
    R = {n: dens(P, 2 if n == 'torso' else 3) for n, P in R.items()}
    from scipy.spatial import cKDTree; SEAM = {}
    T = R['torso']; vv = np.linspace(0, 1, T.shape[0])[:, None]; bk = smooth(.09, .20, T[..., 1])*smooth(.12, .22, vv); T = R['torso'] = relax(T, bk*.9, 60)   # 등 쪽은 어느 카메라에도 보이지 않는다: 매끈하게 두어 삼각형을 아낀다
    ds = np.minimum(*[cKDTree(R[f'sl{s}'].reshape(-1, 3)).query(T.reshape(-1, 3))[0] for s in (-1, 1)]).reshape(T.shape[:2]); hid = smooth(.105, .045, ds)*smooth(.62, .50, vv)*smooth(sz-.030, sz-.085, T[..., 2]); R['torso'] = relax(T, relax(hid[..., None], np.ones(hid.shape), 8)[..., 0], 160)   # 팔에 가린 옆구리: 골에서 삐져나오던 구김을 편다
    T = R['torso']; n = np.cross(np.gradient(T, axis=0), np.roll(T, -1, 1)-np.roll(T, 1, 1)); n /= np.linalg.norm(n, axis=-1, keepdims=True)+1e-12; R['torso'] = press(T+n*(relax((hid*smooth(.50, .85, np.abs(n[..., 0])))[..., None], np.ones(hid.shape), 6)*.022), R)   # 옆으로 선 면은 소매 속까지 밀어 넣는다: 팔과 몸 사이로 뒤가 비치지 않게
    for s in (-1, 1): R[f'sl{s}'], SEAM[f'sl{s}'] = sew(R['torso'], R[f'sl{s}'], s)
    T = R['torso']; nm = lambda P, o: (lambda q: o*q/(np.linalg.norm(q, axis=-1, keepdims=True)+1e-12))(np.cross(np.gradient(P, axis=0), np.roll(P, -1, 1)-np.roll(P, 1, 1))); Tn = nm(T, 1); dv = np.zeros(T.shape[:2])
    for n, q in SEAM.items(): ds, i = cKDTree(R[n].reshape(-1, 3)).query(T.reshape(-1, 3)); al = (nm(R[n], -1).reshape(-1, 3)[i]*Tn.reshape(-1, 3)).sum(1); qi = q.ravel()[i]; dv = np.maximum(dv, (smooth(.092, .130, qi)*smooth(.42, .30, qi)*smooth(.045, .018, ds)*smooth(.35, .75, al)).reshape(dv.shape))   # 솔기를 지난 몸판은 소매 밑으로 가라앉는다
    cr = np.zeros(T.shape[:2]); vv = np.linspace(0, 1, T.shape[0])[:, None]
    for n, q in SEAM.items(): ds, i = cKDTree(R[n].reshape(-1, 3)).query(T.reshape(-1, 3)); qi = q.ravel()[i]; cr = np.maximum(cr, (smooth(.13, .19, qi)*smooth(.62, .50, qi)*smooth(.050, .004, ds)).reshape(cr.shape)*smooth(.62, .50, vv))
    R['torso'] = T-Tn*(relax(dv[..., None], np.ones(dv.shape), 6)*.0125+relax(cr[..., None], np.ones(cr.shape), 14)*.012)
    if key == 'yangban': T = R['torso']; th = np.arctan2(T[..., 1]-.02, T[..., 0]); z = T[..., 2]-(.612+.014*np.sin(th)); rr = np.hypot(T[..., 0], T[..., 1]-.02); k = 1-(.0140*np.exp(-(z/.020)**2)-.0070*np.exp(-((z-.050)/.030)**2)-.0040*np.exp(-((z+.055)/.032)**2))/np.maximum(rr, .05); T[..., 0] *= k; T[..., 1] = (T[..., 1]-.02)*k+.02   # 술띠가 조인 자리: 위아래로 옷이 부풀어 오른다
    if folds: R = {n: untangle(P) for n, P in tailor(key, R, SEAM).items()}; R['torso'] = press(R['torso'], R, .006)   # 주름이 놓인 뒤에도 소매 속은 비어 있어야 한다
    for _ in range(6 if folds else 0):
        T = press(R['torso'], R, .004)
        if np.abs(T-R['torso']).max() < 1e-6: break
        R['torso'] = T
    _R[key, folds] = R; return {k: v.copy() for k, v in R.items()}

if __name__ == '__main__':
    if sys.argv[1] == 'sim': simulate(sys.argv[2], *(int(x) for x in sys.argv[3:]))
    if sys.argv[1] == 'look':
        key = sys.argv[2]; reset(20, 640, 640); d = load(key); cl = mat_tex('cloth', color=(.80, .76, .68), rough=.75, double=True); 
        for n in d:
            P = d[n]; P = np.concatenate([P, P[:, :1]], 1); o = grid_surface(n, P, mat=cl); add_mod(o, 'SUBSURF', levels=1, render_levels=1)
        rounded_box('cu', .74, .74, .10, .035, 4, mat_tex('cu', color=(.35, .08, .08), rough=.8), (0, 0, .05)); rounded_box('fl', 6, 6, .1, 0, 1, mat_tex('fl', color=(.3, .2, .13), rough=.6), (0, 0, -.05)); studio_rig((0, 0, .45), 2.2, 34, .35)
        render(OUT+f'{key}_a.png', camera((.0, -3.1, .95), (0, 0, .46), 22)); render(OUT+f'{key}_b.png', camera((-2.1, -2.2, 1.15), (0, 0, .46), 22)); sheet([OUT+f'{key}_a.png', OUT+f'{key}_b.png'], OUT+f'{key}_look.png', 2, 640)
