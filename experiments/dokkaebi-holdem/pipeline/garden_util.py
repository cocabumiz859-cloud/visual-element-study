"""눈 덮인 뜰(garden) 공용 도구: 배치 상수, 임의 좌표 노이즈, 빠른 메시 누적기, 관/회전체/눈덮개 생성기, 텍스처 캐시."""
import os, sys, math, json, hashlib, inspect
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from kit import *            # noqa: F401,F403  (공용 도구)
import layout as L

W = '/tmp/claude-0/s/291361299020/scratchpad/work/garden/'
TEX, PRE, PARTS = W+'tex/', W+'preview/', W+'parts/'
for _d in (TEX, PRE, PARTS): os.makedirs(_d, exist_ok=True)

GZ, IZ = L.GROUND_Z, L.ICE_Z

# ───────────────────────── 배치(m, Blender 좌표) ─────────────────────────
NEAR = (-11.0, 10.0, -14.0, 14.0)         # 가까운 눈밭 범위 (x0,x1,y0,y1)
PLUM = (-3.40, 6.20)                      # 홍매 밑동
SLANT = (2.42, 8.55)                      # 석등 (layout.STONE_LANTERN 근처, 구도에 맞춰 조금 옮김)
SLANT_ROT = math.radians(6)
JANG = (1.75, 10.75, 2.55, 1.35)          # 장독대 단: 중심 x,y, 폭, 깊이
JANG_ROT = math.radians(-5)
WALL_Y, WALL_X = 13.1, 11.3               # 북쪽 담 중심선 y, 동쪽 담 중심선 x
SHRUB = (-3.95, 12.25)                    # 담 앞 눈 덮인 떨기나무
PINES = dict(A=(8.7, 2.9), B=(7.3, 7.6), C=(-11.2, 9.2))
SOTDAE = [(-7.55, 1.35, 5.3), (-7.05, .55, 4.5), (-6.62, 1.75, 3.9)]   # x, y, 높이
# 연못 가장자리(반시계). layout 의 타원(POND_C, POND_R)을 바탕으로, 타이틀 화면에 얼음이 들어오도록 북서쪽으로 늘였다.
SHORE = [(-1.05, -7.7), (-1.15, -6.5), (-1.95, -5.55), (-3.15, -5.05), (-4.25, -4.75), (-5.15, -4.05), (-6.05, -3.05), (-7.25, -2.45),
         (-8.45, -2.85), (-9.05, -3.95), (-8.75, -5.25), (-8.05, -6.35), (-7.75, -7.55), (-7.45, -8.85), (-6.45, -9.95), (-4.85, -10.65),
         (-3.15, -10.55), (-1.85, -9.95), (-1.25, -8.95)]
# 괴석: x, y, 높이(m), 씨앗, 회전
ROCKS = [(-6.62, -1.98, 1.50, 3, .4), (-5.72, -2.38, .46, 5, 1.9), (-4.42, -4.12, .38, 8, 2.6), (-1.12, -5.62, .30, 11, .9), (-8.35, -2.05, .78, 14, 4.0)]
# 나그네 발자국 길: 남동쪽 앞에서 연못가를 돌아 남쪽 섬돌로
TRAIL = [(6.6, -14.4), (4.9, -12.1), (2.75, -9.95), (.95, -8.35), (-.10, -7.05), (-.42, -5.85), (-.18, -4.85), (.0, -4.15)]


# ───────────────────────── 임의 좌표 노이즈 ─────────────────────────
def _h2(ix, iy, s):
    n = (ix*374761393+iy*668265263+s*1274126177) & 0xffffffff
    n = ((n ^ (n >> 13))*1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffffff)/4294967296.

def _h3(ix, iy, iz, s):
    n = (ix*374761393+iy*668265263+iz*2147483647+s*1274126177) & 0xffffffff
    n = ((n ^ (n >> 13))*1274126177) & 0xffffffff
    n = ((n ^ (n >> 15))*668265263) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffffffff)/4294967296.

def _fd(t): return t*t*t*(t*(t*6-15)+10)

def gn2(x, y, seed=0):
    """임의 좌표 2D 그래디언트 노이즈, 약 -1..1"""
    x = np.asarray(x, float); y = np.asarray(y, float); x, y = np.broadcast_arrays(x, y)
    x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64); fx = x-x0; fy = y-y0; u = _fd(fx); v = _fd(fy)
    def g(dx, dy):
        a = _h2(x0+dx, y0+dy, seed)*2*np.pi; return np.cos(a)*(fx-dx)+np.sin(a)*(fy-dy)
    return ((g(0, 0)*(1-u)+g(1, 0)*u)*(1-v)+(g(0, 1)*(1-u)+g(1, 1)*u)*v)*1.5

def gn3(p, seed=0):
    """3D 그래디언트 노이즈. p: (...,3)"""
    p = np.asarray(p, float); i = np.floor(p).astype(np.int64); f = p-i; w = _fd(f); out = 0.
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                a = _h3(i[..., 0]+dx, i[..., 1]+dy, i[..., 2]+dz, seed)*2*np.pi; z = _h3(i[..., 0]+dx, i[..., 1]+dy, i[..., 2]+dz, seed+77)*2-1; r = np.sqrt(np.maximum(0, 1-z*z))
                d = np.cos(a)*r*(f[..., 0]-dx)+np.sin(a)*r*(f[..., 1]-dy)+z*(f[..., 2]-dz)
                out = out+d*np.where(dx, w[..., 0], 1-w[..., 0])*np.where(dy, w[..., 1], 1-w[..., 1])*np.where(dz, w[..., 2], 1-w[..., 2])
    return out*1.5

def fb2(x, y, oct=4, seed=0, gain=.5, lac=2.03, ridged=False):
    s = 0.; a = 1.; t = 0.
    for o in range(oct):
        n = gn2(np.asarray(x)*lac**o+o*17.3, np.asarray(y)*lac**o-o*9.1, seed*31+o); s = s+a*((1-2*np.abs(n)) if ridged else n); t += a; a *= gain
    return s/t

def fb3(p, oct=4, seed=0, gain=.5, lac=2.03, ridged=False):
    s = 0.; a = 1.; t = 0.; p = np.asarray(p, float)
    for o in range(oct):
        n = gn3(p*lac**o+o*np.array([17.3, -9.1, 5.7]), seed*31+o); s = s+a*((1-2*np.abs(n)) if ridged else n); t += a; a *= gain
    return s/t

def unit(v): v = np.asarray(v, float); return v/(np.linalg.norm(v, axis=-1, keepdims=True)+1e-12)


# ───────────────────────── 텍스처 캐시 ─────────────────────────
_HP = TEX+'.hash.json'
def cached(name, fn, deps=(), maps=('col', 'nrm', 'orm')):
    """fn() → {'col':배열,...}. 만든 코드가 그대로고 PNG 가 있으면 다시 만들지 않는다. 경로 dict 를 돌려준다."""
    src = inspect.getsource(fn)+''.join(inspect.getsource(d) for d in deps); h = hashlib.md5(src.encode()).hexdigest()
    try: H = json.load(open(_HP))
    except Exception: H = {}
    paths = {m: f'{TEX}{name}_{m}.png' for m in maps}
    if H.get(name) == h and all(os.path.exists(p) for p in paths.values()): return paths
    t = time.time(); r = fn()
    for m in maps: save_png(paths[m], r[m])
    try: H = json.load(open(_HP))
    except Exception: H = {}
    H[name] = h; json.dump(H, open(_HP, 'w')); print('TEX', name, round(time.time()-t, 1), 's', flush=True)
    return paths


# ───────────────────────── 메시 누적기 ─────────────────────────
class Buf:
    """정점/면/UV/색/흔들림을 모아 한 번에 메시로 만든다(수천 조각도 빠르게)."""
    def __init__(s): s.v = []; s.f = []; s.uv = []; s.c = []; s.sw = []; s.nr = []; s.n = 0; s.mi = []

    def add(s, v, f, uv=None, c=(1, 1, 1), sway=None, nrm=None, mi=0):
        """f: (M,k) 배열 또는 그 목록. c: (3,) 또는 (N,3). sway: (2,) 또는 (N,2) = (가중치, 위상)."""
        v = np.asarray(v, float).reshape(-1, 3); n = len(v)
        if n == 0: return s
        s.v.append(v); s.uv.append(np.zeros((n, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        s.c.append(np.broadcast_to(np.asarray(c, float), (n, 3)).copy()); s.sw.append(np.zeros((n, 2)) if sway is None else np.broadcast_to(np.asarray(sway, float), (n, 2)).copy())
        s.nr.append(np.full((n, 3), np.nan) if nrm is None else np.broadcast_to(np.asarray(nrm, float), (n, 3)).copy())
        for q in (f if isinstance(f, (list, tuple)) else [f]):
            q = np.asarray(q, int)
            if len(q): s.f.append(q+s.n); s.mi.append(np.full(len(q), mi))
        s.n += n; return s

    def merge(s, o, M=None):
        """다른 Buf 를 (선택적으로 4x4 변환해) 덧붙인다."""
        for v, uv, c, sw, nr in zip(o.v, o.uv, o.c, o.sw, o.nr):
            if M is not None:
                M = np.asarray(M, float); v = v@M[:3, :3].T+M[:3, 3]; nr = unit(nr@np.linalg.inv(M[:3, :3])) if not np.isnan(nr).all() else nr
            s.v.append(v); s.uv.append(uv); s.c.append(c); s.sw.append(sw); s.nr.append(nr)
        for q, mi in zip(o.f, o.mi): s.f.append(q+s.n); s.mi.append(mi)
        s.n += o.n; return s

    def tris(s): return sum(len(q)*(q.shape[1]-2) for q in s.f)

    def build(s, name, mat=None, lm='yard', smooth=True, sharp=None, sway=False, mats=None, split_nrm=False):
        """오브젝트 생성. sway=True 면 UV2 'Sway'(u=가중치, v=위상)와 정점색 알파(가중치)를 함께 남긴다."""
        v = np.vstack(s.v); uv = np.vstack(s.uv); c = np.clip(np.vstack(s.c), 0, 1); sw = np.vstack(s.sw)
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], [t for q in s.f for t in q.tolist()]); me.validate(clean_customdata=False); me.update()
        vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[vi].astype(np.float32).ravel())
        if sway: me.uv_layers.new(name='Sway').data.foreach_set('uv', sw[vi].astype(np.float32).ravel())
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); C = np.ones((len(v), 4), np.float32); C[:, :3] = c
        C[:, 3] = np.clip(sw[:, 0], 0, 1) if sway else 0.       # 알파 = 흔들림 가중치(고정된 것은 0)
        ca.data.foreach_set('color', C.ravel())
        for m in (mats or ([mat] if mat else [])): me.materials.append(m)
        if mats: me.polygons.foreach_set('material_index', np.concatenate(s.mi)[:len(me.polygons)].astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.full(len(me.polygons), bool(smooth)))
        if sharp is not None: me.set_sharp_from_angle(angle=math.radians(sharp))
        if split_nrm:
            nr = np.vstack(s.nr); bad = np.isnan(nr).any(1)
            if bad.any():
                vn = np.empty(len(v)*3, np.float32); me.vertices.foreach_get('normal', vn); nr[bad] = vn.reshape(-1, 3)[bad]
            me.normals_split_custom_set_from_vertices(unit(nr).tolist())
        o = link(bpy.data.objects.new(name, me)); tag(o, lm); return o


def quads(nv, nu, flip=False, base=0):
    """(nv,nu) 격자의 사각형 면."""
    i = np.arange(nv*nu).reshape(nv, nu)+base; q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    return q[:, ::-1] if flip else q


# ───────────────────────── 관(가지) ─────────────────────────
def frames(path, up=(0, 0, 1), sg=0.):
    """평행 이동 틀 (T,U,V). sg: 접선을 매끄럽게 하는 폭(마디 수) — 굵은 관의 고리가 서로 겹치지 않게 한다."""
    p = np.asarray(path, float); q = p
    if sg > .4: from scipy.ndimage import gaussian_filter1d; q = gaussian_filter1d(p, sg, axis=0, mode='nearest')
    T = unit(np.gradient(q, axis=0)); n = len(p); U = np.zeros_like(T)
    u = np.cross(up, T[0]); u = np.cross((1, 0, 0), T[0]) if np.linalg.norm(u) < 1e-3 else u; u = u/np.linalg.norm(u)
    for i in range(n): u = u-T[i]*(u@T[i]); u = u/(np.linalg.norm(u)+1e-12); U[i] = u
    return T, U, np.cross(T, U)

def tube(path, rad, sides=8, urep=1, vpm=2., v0=0., disp=None, cap=True, twist=0., up=(0, 0, 1), tip=True):
    """가지 관. disp(P, s, th, r) → 반지름 배율. 반환 V,F,UV,info(s,th 격자). tip=True 면 끝을 뾰족하게 닫는다."""
    p = np.asarray(path, float); r = np.broadcast_to(np.asarray(rad, float), (len(p),)); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; T, U, Vv = frames(p, up, min(len(p)*.25, .75*np.median(r)/(s[-1]/(len(p)-1)+1e-9)))
    th = np.linspace(0, 2*np.pi, sides+1)[None, :]+(twist*s)[:, None]; d = U[:, None]*np.cos(th)[..., None]+Vv[:, None]*np.sin(th)[..., None]
    P = p[:, None]+d*r[:, None, None]
    if disp is not None:
        k = disp(P, s[:, None]*np.ones_like(th), th, r[:, None]*np.ones_like(th)); k[:, -1] = k[:, 0]; P = p[:, None]+d*(r[:, None]*k)[..., None]
    uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, sides+1)[None]*urep, (v0+s*vpm)[:, None]), -1); n, m = P.shape[:2]; V = P.reshape(-1, 3); F = [quads(n, m)]; uv = uv.reshape(-1, 2)
    if cap:
        i = (n-1)*m; c = p[-1]+T[-1]*(r[-1]*1.2 if tip else 0); V = np.vstack([V, c]); uv = np.vstack([uv, uv[i:i+m].mean(0)]); k = np.arange(m-1); F.append(np.stack([i+k, i+k+1, np.full(m-1, len(V)-1)], -1))
    return V, F, uv, dict(s=s, T=T, U=U, V=Vv, n=n, m=m, p=p, r=r)


# ───────────────────────── 회전체 ─────────────────────────
def prof_len(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(p, float), axis=0).T))]

def lathe_arr(profile, segs=32, urep=1., vscale=None, rfun=None, zfun=None, t0=0.):
    """profile [(r,z)] 아래→위. rfun(th,k,r,z)→r, zfun→z 로 둘레 변형. V 는 0..1(전체 길이) 또는 vscale 곱."""
    p = np.asarray(profile, float); t = np.linspace(0, 2*np.pi, segs+1)+t0; R = np.repeat(p[:, :1], segs+1, 1); Z = np.repeat(p[:, 1:], segs+1, 1); TH = np.repeat(t[None], len(p), 0); K = np.repeat(np.arange(len(p))[:, None], segs+1, 1)
    R2 = rfun(TH, K, R, Z) if rfun else R; Z2 = zfun(TH, K, R, Z) if zfun else Z
    if rfun or zfun: R2[:, -1] = R2[:, 0]; Z2[:, -1] = Z2[:, 0]
    s = prof_len(p); v = s/s[-1] if vscale is None else s*vscale; uv = np.stack(np.broadcast_arrays(np.linspace(0, 1, segs+1)[None]*urep, v[:, None]), -1)
    return np.stack([R2*np.cos(TH), R2*np.sin(TH), Z2], -1), uv

def grid_faces(P, flip=False): return quads(P.shape[0], P.shape[1], flip)


# ───────────────────────── 들로네 / 표면 눈 ─────────────────────────
def delaunay(pts):
    from scipy.spatial import Delaunay
    t = Delaunay(pts).simplices; a, b, c = pts[t[:, 0]], pts[t[:, 1]], pts[t[:, 2]]; s = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(b[:, 1]-a[:, 1])*(c[:, 0]-a[:, 0])
    t = t[np.abs(s) > 1e-9]; s = s[np.abs(s) > 1e-9]; t[s < 0] = t[s < 0][:, ::-1]; return t

def thin_points(P, r, keep=None):
    """서로 r(점별 가능)보다 가까운 점을 솎는다. 앞쪽 점이 우선. keep: 반드시 남길 점 마스크."""
    from scipy.spatial import cKDTree
    n = len(P); r = np.broadcast_to(np.asarray(r, float), (n,)); T = cKDTree(P); alive = np.ones(n, bool); keep = np.zeros(n, bool) if keep is None else keep
    nb = T.query_ball_point(P, r)
    for i in range(n):
        if not alive[i]: continue
        for j in nb[i]:
            if j > i and alive[j] and not keep[j]: alive[j] = False
    return alive

def poly_sd(P, poly):
    """점 (M,2) 의 닫힌 다각형 부호거리(안쪽 음수)와 가장 가까운 점까지의 단위 방향(바깥쪽)."""
    P = np.asarray(P, float); A = np.asarray(poly, float); B = np.roll(A, -1, 0); E = B-A; L2 = (E**2).sum(1)+1e-15; best = np.full(len(P), 1e9); nx = np.zeros((len(P), 2)); ins = np.zeros(len(P), bool)
    for a, b, e, l in zip(A, B, E, L2):
        w = P-a; t = np.clip(w@e/l, 0, 1); q = w-t[:, None]*e; d = np.hypot(q[:, 0], q[:, 1]); m = d < best; best[m] = d[m]; nx[m] = q[m]
        c = (a[1] <= P[:, 1]) != (b[1] <= P[:, 1]); xi = a[0]+(P[:, 1]-a[1])*e[0]/(e[1]+1e-15*(e[1] == 0)); ins ^= c & (P[:, 0] < xi)
    s = np.where(ins, -1., 1.); return best*s, unit(nx)*s[:, None]

def resample_closed(c, step):
    """닫힌 곡선을 일정 간격으로 다시 찍는다."""
    c = np.asarray(c, float); q = np.vstack([c, c[:1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; n = max(6, int(round(s[-1]/step))); t = np.arange(n)/n*s[-1]
    return np.stack([np.interp(t, s, q[:, i]) for i in range(c.shape[1])], -1)

def closed_spline(pts, n):
    """닫힌 캣멀-롬 곡선."""
    p = np.asarray(pts, float); m = len(p); t = np.arange(n)/n*m; i = t.astype(int); f = (t-i)[:, None]; a, b, c, d = p[(i-1) % m], p[i % m], p[(i+1) % m], p[(i+2) % m]
    return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f**2+(3*b-a-3*c+d)*f**3)

def ccw(c):
    c = np.asarray(c, float); a = (c[:, 0]*np.roll(c[:, 1], -1)-np.roll(c[:, 0], -1)*c[:, 1]).sum(); return c if a > 0 else c[::-1]

def puff(buf, contour, base, thick, w=.08, step=.04, seed=0, over=.02, uvs=1/.9, lump=.16, sink=.01, tint=(1, 1, 1), rings=(0, .06, .22, .5, 1.), sag=0., sway=None, grid=None):
    """부푼 눈 덩이. contour: (N,2) 닫힌 윤곽, base(xy)→높이, thick: 스칼라 또는 함수(xy). w: 가장자리 둥글기 폭, over: 가장자리 밖으로 불룩하게 넘치는 양."""
    c = ccw(resample_closed(contour, step)); e = np.roll(c, -1, 0)-np.roll(c, 1, 0); n = unit(np.stack([e[:, 1], -e[:, 0]], -1)); pts = [c]; dist = [np.zeros(len(c))]
    for k in rings[1:]:
        q = c-n*(k*w); sd, _ = poly_sd(q, c); ok = np.abs(-sd-k*w) < .25*max(k*w, .004); pts.append(q[ok]); dist.append(-sd[ok])
    lo, hi = c.min(0), c.max(0); g = grid or step*1.6; X, Y = np.meshgrid(np.arange(lo[0], hi[0]+g, g), np.arange(lo[1], hi[1]+g*.866, g*.866)); X[1::2] += g*.5; q = np.stack([X.ravel(), Y.ravel()], -1); rg = np.random.default_rng(seed); q += rg.uniform(-.22, .22, q.shape)*g
    if len(q):
        sd, _ = poly_sd(q, c); ok = sd < -(w+g*.35); pts.append(q[ok]); dist.append(-sd[ok])
    P = np.vstack(pts); D = np.concatenate(dist); k = thin_points(P, step*.42, np.arange(len(P)) < len(c)); P, D = P[k], D[k]; t = delaunay(P); cen = P[t].mean(1); sd, _ = poly_sd(cen, c); t = t[sd < 1e-6]
    th = (thick(P) if callable(thick) else np.full(len(P), float(thick))); f = np.clip(D/w, 0, 1); prof = np.sqrt(np.clip(1-(1-f)**2, 0, 1)); nz = fb2(P[:, 0]/.22+seed*3.1, P[:, 1]/.22, 3, seed)
    zb = base(P); z = zb+th*prof*(1+lump*nz*2)-sink*(1-prof); b = over*np.sin(np.pi*np.clip(prof, 0, 1))*(1-f*.5); Q = P+_out(P, c, n)*b[:, None]
    V = np.c_[Q, z-sag*(1-prof)]; buf.add(V, t, P*uvs+rg.random(2), tint, sway); return V, t

def _out(P, c, n):
    from scipy.spatial import cKDTree
    d, i = cKDTree(c).query(P, k=3); w = 1/(d+1e-4); return unit((n[i]*w[..., None]).sum(1))

def drop_ray(objs_or_bvh):
    """오브젝트들의 윗면 높이를 재는 함수. f(xy) → (z, normal_z, hit)"""
    from mathutils.bvhtree import BVHTree
    bv = []
    for o in objs_or_bvh:
        me = o.data; me.calc_loop_triangles(); co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); M = np.array(o.matrix_world); co = co@M[:3, :3].T+M[:3, 3]
        ti = np.empty(len(me.loop_triangles)*3, np.int32); me.loop_triangles.foreach_get('vertices', ti); bv.append(BVHTree.FromPolygons(co.tolist(), ti.reshape(-1, 3).tolist()))
    def f(P):
        z = np.full(len(P), -1e9); nz = np.zeros(len(P))
        for i, (x, y) in enumerate(np.asarray(P, float)[:, :2]):
            for b in bv:
                h = b.ray_cast(Vector((x, y, 50)), Vector((0, 0, -1)))
                if h[0] is not None and h[0].z > z[i]: z[i] = h[0].z; nz[i] = h[1].z
        return z, nz, z > -1e8
    return f

MOON = np.array(L.azel(*L.MOON_LIGHT_AZEL))        # 달빛이 오는 방향
def toward(V, F, d=MOON):
    """얇은 양면 조각(꽃잎·잎)의 면을 빛 쪽으로 감는다. 정점 조명은 면 앞쪽의 빛만 재므로, 이렇게 해 두면 뒤에서 비쳐 드는 달빛이 카메라 쪽에서도 은은히 보인다."""
    F = np.asarray(F, int); n = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]).sum(0); return F[:, ::-1] if n@d < 0 else F

def outward(V, F, c=None):
    """볼록한 덩이의 면이 바깥을 향하게 맞춘다(런타임은 뒷면을 그리지 않는다)."""
    V = np.asarray(V, float); F = np.asarray(F, int); a = V[F[:, 0]]; n = np.cross(V[F[:, 1]]-a, V[F[:, 2]]-a); m = V[F].mean(1); c = V.mean(0) if c is None else np.asarray(c, float); return F if (n*(m-c)).sum() >= 0 else F[:, ::-1]

def rotz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def xform(R=np.eye(3), t=(0, 0, 0), s=1.): M = np.eye(4); M[:3, :3] = np.asarray(R)*s; M[:3, 3] = t; return M

def basis_from(z, up=(0, 0, 1), spin=0.):
    """z 축이 주어진 방향을 향하는 회전행렬(열벡터)."""
    z = unit(z); x = np.cross(up, z); x = np.cross((1, 0, 0), z) if np.linalg.norm(x) < 1e-3 else x; x = unit(x); y = np.cross(z, x); c, s = math.cos(spin), math.sin(spin)
    return np.stack([x*c+y*s, -x*s+y*c, z], -1)

def save_part(name, objs):
    """반복 작업용: 만든 오브젝트만 따로 .blend 로 저장."""
    p = PARTS+name+'.blend'; bpy.data.libraries.write(p, set(objs), path_remap='ABSOLUTE', fake_user=False, compress=False); print('PART', name, [f'{o.name}:{tris([o])}' for o in objs], 'tris', tris(objs), flush=True)

def load_part(name):
    p = PARTS+name+'.blend'
    with bpy.data.libraries.load(p, link=False) as (a, b): b.objects = list(a.objects)
    r = [o for o in b.objects if o]
    for o in r: link(o)
    return r

def fresh(*a, **k):
    """씬을 비우고, 사라진 머티리얼 참조도 함께 비운다."""
    import kit; kit._REG.clear(); return reset(*a, **k)
