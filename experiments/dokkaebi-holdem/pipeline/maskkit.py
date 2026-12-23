"""나무탈 조각 도구. 반구를 방위등거리로 펼친 UV 원판 위에서 높이(h)·색·거칠기를 함께 조각한다.
 앞에서 본 좌표 q=(qx,qy): qy 는 -1(턱끝)~+1(이마 끝), qx 는 ±asp. 모든 이목구비는 이 좌표의 곡선으로 새긴다."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt

TH = math.radians(86)

class Face:
    def __init__(s, n=1024, W=.132, H=.160, D=.088, width=((-1, 1), (1, 1)), depth=((-1, 1), (1, 1)), flat=.82, seed=1, wobble=.010):
        s.n, s.W, s.H, s.D, s.flat, s.seed = n, W, H, D, flat, seed
        g = (np.arange(n)+.5)/n*2-1; s.U, s.V = np.meshgrid(g, -g)
        s.rho = np.hypot(s.U, s.V)+1e-9; s.inside = s.rho <= 1.0
        s.width, s.depth = np.array(width, float), np.array(depth, float)
        r = np.sin(np.clip(s.rho, 0, 1.045)*TH); s.fx, s.fy = r*s.U/s.rho, r*s.V/s.rho; s.asp = W/H
        # 손으로 깎은 느낌: 좌우가 아주 살짝 어긋나도록 좌표를 휜다
        wx = gaussian_filter(np.random.default_rng(seed).normal(size=(64, 64)), 5); wy = gaussian_filter(np.random.default_rng(seed+9).normal(size=(64, 64)), 5)
        up = lambda a: np.kron(a/np.abs(a).max(), np.ones((n//64, n//64)))
        s.qx = s.fx*s.asp*s._wmul(s.fy)+gaussian_filter(up(wx), n/48)*wobble; s.qy = s.fy+gaussian_filter(up(wy), n/48)*wobble
        s.h = np.zeros((n, n)); s.fine = np.zeros((n, n)); s.hole = np.zeros((n, n)); s.Q = np.stack([s.qx, s.qy], -1)
        s.px = 2/n*(H*math.sin(TH)/1.0)   # 중심부 텍셀 크기(m) 근사
    def _spl(s, tab, y):
        from scipy.interpolate import PchipInterpolator
        return PchipInterpolator(tab[:, 0], tab[:, 1])(np.clip(y, tab[0, 0], tab[-1, 0]))
    def _wmul(s, fy): return s._spl(s.width, fy)
    # ── 곡선까지의 거리장 ──
    def curve(s, pts, R=.35, n=260, mirror=False):
        out = []
        for sg in ((1, -1) if mirror else (1,)):
            P = catmull([(sg*x, y) for x, y in pts], n) if len(pts) > 2 else np.linspace(*[np.array((sg*x, y)) for x, y in pts], n)
            T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)+1e-12
            lo, hi = P.min(0)-R, P.max(0)+R; m = (s.qx > lo[0]) & (s.qx < hi[0]) & (s.qy > lo[1]) & (s.qy < hi[1])
            d = np.full(s.h.shape, 9.); t = np.zeros(s.h.shape); side = np.zeros(s.h.shape); q = s.Q[m]
            if len(q):
                dd, i = cKDTree(P).query(q); d[m] = dd; t[m] = i/(n-1); v = q-P[i]; side[m] = sg*np.sign(T[i, 0]*v[:, 1]-T[i, 1]*v[:, 0])
            out.append((d, t, side))
        if len(out) == 1: return out[0]
        a, b = out; k = a[0] < b[0]; return tuple(np.where(k, x, y) for x, y in zip(a, b))
    @staticmethod
    def prof(p, t): return np.interp(t, np.linspace(0, 1, len(p)), p) if hasattr(p, '__len__') else p
    @staticmethod
    def taper(t, a=.12, b=.12):   # 0 이면 그 끝은 점점 줄이지 않고 둥글게 마감(거리장이 캡을 만든다)
        return (smooth(0, a, t) if a > 0 else 1)*(smooth(0, b, 1-t) if b > 0 else 1)
    # ── 조각칼들 (단위: 거리 q, 높이 m) ──
    def ridge(s, pts, w, a, mirror=False, ends=(.15, .15), p=2.0, add=True):
        d, t, _ = s.curve(pts, R=np.max(w)*4, mirror=mirror); v = s.prof(a, t)*np.exp(-(d/s.prof(w, t))**p)*s.taper(t, *ends)
        if add: s.h += v
        return v
    def groove(s, pts, w, a, mirror=False, ends=(.2, .2), lip=.35):
        """칼로 파낸 홈: 가운데는 깊고 양 옆에 살짝 솟은 살."""
        d, t, _ = s.curve(pts, R=np.max(w)*6, mirror=mirror); W = s.prof(w, t); A = s.prof(a, t)*s.taper(t, *ends)
        v = -A*np.exp(-(d/W)**1.6)+lip*A*np.exp(-((d-2.1*W)/(1.3*W))**2); s.h += v; return v
    def fold(s, pts, w, a, side=1, mirror=False, ends=(.2, .2), sharp=.16):
        """살이 접힌 단: side 쪽은 부풀고 반대쪽은 급히 꺼진다."""
        d, t, sd = s.curve(pts, R=np.max(w)*4, mirror=mirror); W = s.prof(w, t); A = s.prof(a, t)*s.taper(t, *ends); sd = sd*side
        v = np.where(sd > 0, A*np.exp(-(d/W)**1.5), A*np.exp(-(d/(W*sharp))**1.5)); s.h += v; return v
    def bump(s, cx, cy, rx, ry, a, rot=0, mirror=False, p=2.0, add=True):
        tot = 0
        for sg in ((1, -1) if mirror else (1,)):
            c, k = math.cos(rot*sg), math.sin(rot*sg); x, y = s.qx-cx*sg, s.qy-cy; u, v = (x*c+y*k)/rx, (-x*k+y*c)/ry
            tot = tot+a*np.exp(-(u*u+v*v)**(p/2))
        if add: s.h += tot
        return tot
    def region(s, upper, lower, soft=.006, mirror=False):
        """위 곡선과 아래 곡선 사이(같은 x 구간) 영역 마스크 0..1. 눈구멍·입 모양."""
        tot = np.zeros(s.h.shape)
        for sg in ((1, -1) if mirror else (1,)):
            up, lo = catmull(upper, 200), catmull(lower, 200); x = s.qx*sg; o = np.argsort(up[:, 0]); yu = np.interp(x, up[o, 0], up[o, 1], left=-9, right=-9); o = np.argsort(lo[:, 0]); yl = np.interp(x, lo[o, 0], lo[o, 1], left=9, right=9)
            tot = np.maximum(tot, smooth(-soft, soft, np.minimum(yu-s.qy, s.qy-yl)))
        return tot
    def carve(s, m, depth, wall=.0): s.h = lerp(s.h, s.h-depth, m)
    # ── 3D ──
    def base(s, U, V):
        rho = np.hypot(U, V)+1e-9; a = np.clip(rho, 0, 1.0)*TH; r = np.sin(a); fx, fy = r*U/rho, r*V/rho
        return np.stack([fx*s.W*s._wmul(fy), -s.D*s._spl(s.depth, fy)*np.cos(a)**s.flat, fy*s.H], -1)
    def surface(s, m=200, hmap=None):
        """disc 격자 → (P, UV). hmap 을 법선 방향으로 밀어낸다."""
        from scipy.ndimage import map_coordinates
        g = np.linspace(-1, 1, m); a, b = np.meshgrid(g, g); U = a*np.sqrt(1-b*b/2); V = b*np.sqrt(1-a*a/2)
        e = 1e-3; f = lambda u, v: s.base(u, v)
        du = f(U*(1-e*2)+e, V*(1-e*2))-f(U*(1-e*2)-e, V*(1-e*2)); dv = f(U*(1-e*2), V*(1-e*2)+e)-f(U*(1-e*2), V*(1-e*2)-e)
        N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True)+1e-12
        hm = s.h if hmap is None else hmap
        c = [((1-V)/2*s.n-.5), ((U+1)/2*s.n-.5)]; hh = map_coordinates(hm, c, order=1, mode='nearest')
        return f(U, V)+N*hh[..., None], np.stack([(U+1)/2, (V+1)/2], -1), N
    def shell(s, name, mat, m=200, thick=.011, target=None, back_mat=None):
        """앞면 + 테두리를 말아 넣은 두께 + 안쪽면."""
        P, uv, N = s.surface(m); o = grid_surface(name, P, uv, mat=mat)
        ring = np.r_[np.arange(m), np.arange(1, m)*m+m-1, (m*m-1-np.arange(1, m)), (np.arange(m-2, 0, -1)*m)]
        bp, buv = P.reshape(-1, 3)[ring], uv.reshape(-1, 2)[ring]; bn = N.reshape(-1, 3)[ring]
        cen = np.array([0, 0, 0]); K = len(ring); rows, ruv = [bp], [buv]
        inward = bp*np.array([1, 0, 1]); inward /= np.linalg.norm(inward, axis=1, keepdims=True)+1e-9
        for k in range(1, 6):
            a = k/5*math.pi; off = -inward*thick*.5*(1-math.cos(a))+np.array([0, 1, 0])*thick*.5*math.sin(a)*1.1
            rows.append(bp+off); ruv.append(buv*(1-.012*k)+.5*.012*k)
        rows.append((bp+(-inward*thick)+np.array([0, -.02, 0]))*np.array([.93, 1, .93])); ruv.append(buv*.93+.035)
        Pp = np.stack(rows); Uv = np.stack(ruv); Pp = np.concatenate([Pp, Pp[:, :1]], 1); Uv = np.concatenate([Uv, Uv[:, :1]], 1)
        e = grid_surface(name+'_edge', Pp, Uv, mat=mat, flip=True)
        bm = bmesh.new(); bm.from_mesh(o.data); bm2 = e.data; bm.from_mesh(bm2); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bpy.data.objects.remove(e)
        o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool))
        # 앞을 향하는지 확인
        c = np.zeros(3); s0 = sum((np.array(p.normal)[1]*p.area for p in o.data.polygons))
        if s0 > 0: o.data.flip_normals()
        if target and tris([o]) > target: add_mod(o, 'DECIMATE', ratio=target/tris([o])); apply_mods(o)
        return o
    # ── 표면 마감 ──
    def chisel(s, amt=.00035, cell=(46, 40), seed=5):
        """조각도 자국: 얕은 오목면들이 이어진 결."""
        f1, f2, idv = worley(s.n, s.n, *cell, seed=seed); f1 = warp(f1, *(fbm(s.n, s.n, 6, 6, 3, seed=seed+k)*s.n/60 for k in (1, 2))); s.fine += amt*(f1**2-.3)*1.6; return idv
    def grain(s, amt=.00012, seed=7):
        g = fbm(s.n, s.n, 3, 64, 5, gain=.6, seed=seed); g = warp(g, fbm(s.n, s.n, 2, 3, 3, seed=seed+3)*s.n/26, 0*g); s.fine += amt*g; return norm01(g)
    def edges(s, sig=(2.2, 4.5)):
        """손이 닿아 닳는 날카로운 모서리만(+)."""
        k = s.n/1024; H = s.h/s.px/k; tot = 0
        for q in sig: tot = tot+np.tanh((H-gaussian_filter(H, q*k))/(q*.10))/len(sig)
        return np.clip(tot, 0, 1)
    def cavity(s, sig=(3, 9, 26)):
        """오목(+)/볼록(-) 지도: 때가 끼는 곳과 닳는 곳."""
        k = s.n/1024; tot = 0; H = (s.h+s.fine)/s.px/k
        for q in sig: tot = tot+np.tanh((gaussian_filter(H, q*k)-H)/(q*.16))/len(sig)
        return tot
    def ao(s, sig=(6, 18, 44)):
        k = s.n/1024; H = s.h/s.px/k; o = 0
        for q in sig: o = o+np.clip((gaussian_filter(H, q*k)-H)/(q*.42), 0, 1)/len(sig)
        return 1-np.clip(o*1.25, 0, .93)
    def normal(s, mesh_h=None, strength=1.0):
        """메시에 이미 들어간 높이를 뺀 나머지 + 잔 디테일의 노멀맵."""
        res = s.fine+(0 if mesh_h is None else s.h-mesh_h); return normal_map(res/(2/s.n*s.H*TH), strength, wrap=False)

def paint(base, col, m): return base*(1-m[..., None])+np.asarray(col)*m[..., None]
