"""도깨비의 빈 옷. 앉은 몸(보이지 않음)을 충돌체로 두고 도포·원삼·누비 두루마기를 천 시뮬레이션으로 입힌다.
로컬 좌표: 원점 = 방석 밑 마루, 얼굴 방향 = -Y. `python robes.py sim <이름>` → sim/<이름>.npz (몸판·소매 격자)"""
from kit import *
from skimage import measure
OUT = os.environ.get('HOLDEM_WORK', '/tmp/claude-0/s/291361299020/scratchpad/work')+'/robes/'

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

GOOD = {'beom': -1, 'yangban': 1}   # 어깨가 제대로 붙은 쪽(x 부호)
def load(key):
    """시뮬레이션 결과를 다듬는다: 어깨 이음매는 크게 평활하고 소매 시작은 몸판 안으로 집어넣는다."""
    d = np.load(OUT+f'sim/{key}.npz'); R = {}; sx, sz = POSE[key]['sh']
    for n in d.files:
        P = d[n].astype(float); nv = P.shape[0]; v = np.linspace(0, 1, nv)[:, None]*np.ones((1, P.shape[1]))
        if n == 'torso':
            R[n] = relax(P, np.clip(.05+.9*smooth(.085, .02, v)+.45*smooth(.90, .99, v), 0, 1), 24); m = smooth(.44, .30, v)*smooth(.045, .11, v)*smooth(.42, .74, np.abs(R[n][..., 0])/sx); R[n] = hug(relax(R[n], m, 90), key, smooth(.52, .34, v)*smooth(.05, .12, v), .014)
        else:
            s = -1 if n == 'sl-1' else 1; P = relax(P, .05+.95*smooth(.26, .10, v), 24); P = relax(P, smooth(.34, .14, v), 90); P = hug(P, key, smooth(.46, .30, v), .021); c = np.array([s*(sx-.085), .028, sz-.020]); P = lerp(P, c, (smooth(.10, .0, v)*.72)[..., None]); R[n] = P
    if key in GOOD: # 한쪽 어깨만 주저앉은 시뮬레이션: 온전한 쪽 어깨를 거울처럼 옮기고, 소맷자락은 제 주름을 그대로 둔다
        g = GOOD[key]; m = np.array([-1., 1, 1]); T = R['torso']; nv, nu, _ = T.shape; v = np.linspace(0, 1, nv)[:, None]; M_ = T[:, (nu//2-np.arange(nu)) % nu]*m; R['torso'] = lerp(T, M_, (smooth(-.05, .05, -g*T[..., 0])*smooth(.62, .40, v))[..., None])
        A, B = R[f'sl{g}'], R[f'sl{-g}']; nv, nu, _ = A.shape; v = np.linspace(0, 1, nv)[:, None]; R[f'sl{-g}'] = lerp(B, A[:, -np.arange(nu) % nu]*m, np.broadcast_to(smooth(.72, .42, v), (nv, nu))[..., None])
    if key == 'yangban':
        for s, c in ((1, (.341, -.103, .486)), (-1, (-.306, -.118, .490))):   # 팔오금에 파고든 주름을 편다(깊은 골이 구멍처럼 보인다)
            P = R[f'sl{s}']; w = np.exp(-(np.linalg.norm(P-np.array(c), axis=-1)/.062)**2); R[f'sl{s}'] = relax(P, np.clip(w*1.25, 0, 1), 130)
        T = R['torso']; th = np.arctan2(T[..., 1]-.02, T[..., 0]); z = T[..., 2]-(.612+.014*np.sin(th)); r = np.hypot(T[..., 0], T[..., 1]-.02)   # 술띠가 조인 자리: 옷이 오목해지고 잔주름이 모인다
        k = 1-(.0085*np.exp(-(z/.017)**2)+.0034*np.sin(th*23+np.sin(th*5)*1.4)*np.exp(-(z/.060)**2)*np.clip(np.abs(z)/.012, .25, 1))/np.maximum(r, .05); T[..., 0] *= k; T[..., 1] = (T[..., 1]-.02)*k+.02
    return R

if __name__ == '__main__':
    if sys.argv[1] == 'sim': simulate(sys.argv[2], *(int(x) for x in sys.argv[3:]))
    if sys.argv[1] == 'look':
        key = sys.argv[2]; reset(20, 640, 640); d = load(key); cl = mat_tex('cloth', color=(.80, .76, .68), rough=.75, double=True); 
        for n in d:
            P = d[n]; P = np.concatenate([P, P[:, :1]], 1); o = grid_surface(n, P, mat=cl); add_mod(o, 'SUBSURF', levels=1, render_levels=1)
        rounded_box('cu', .74, .74, .10, .035, 4, mat_tex('cu', color=(.35, .08, .08), rough=.8), (0, 0, .05)); rounded_box('fl', 6, 6, .1, 0, 1, mat_tex('fl', color=(.3, .2, .13), rough=.6), (0, 0, -.05)); studio_rig((0, 0, .45), 2.2, 34, .35)
        render(OUT+f'{key}_a.png', camera((.0, -3.1, .95), (0, 0, .46), 22)); render(OUT+f'{key}_b.png', camera((-2.1, -2.2, 1.15), (0, 0, .46), 22)); sheet([OUT+f'{key}_a.png', OUT+f'{key}_b.png'], OUT+f'{key}_look.png', 2, 640)
