"""상(床) 지오메트리: 나전 테두리, 비단판, 황동 구슬선. 길이는 코드 안에서 mm 로 다루고 메시로 넘길 때 m 로 바꾼다."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import table_rim as R
from table_art import arclen, resample, cr

MM = .001


def poly_r(a, A, rho):
    """모서리를 rho 로 굴린 정십이각형(변심거리 A)의 극반지름. a: 변 중심에서 잰 각(±15°)."""
    a = np.abs(np.asarray(a, float)); H = R.HALF; rho = np.asarray(rho, float); c = (A-rho)/math.cos(H); at = np.arctan2((A-rho)*math.tan(H), A); b = H-a
    return np.where(a <= at, A/np.cos(a), c*np.cos(b)+np.sqrt(np.clip(rho**2-(c*np.sin(b))**2, 0, None)))


def corner_angles(fine=1):
    """한 바퀴 각도 표본(모서리에 촘촘히). 첫 점과 끝 점이 같은 각(u=0,1)으로 겹친다."""
    h = np.array([0, 1.95, 3.9, 5.85, 7.75, 9.6, 11.35, 12.75, 13.7, 14.26, 14.52, 14.77, 15.0]); s = np.r_[-h[::-1][:-1], h]      # 한 변(3cm 보다 긴 변이 없어야 굽기 단계에서 다시 쪼개지지 않는다)
    a = np.concatenate([s[:-1]+30*k for k in range(12)]); a = np.sort((a % 360)); a = np.r_[a, 360.]; return np.radians(a)


def set_normals(o, N):
    """정점별 해석적 노멀을 그대로 쓴다(거울 같은 옻칠의 반사가 면마다 일그러지지 않게)."""
    N = np.asarray(N, float).reshape(-1, 3); N /= np.linalg.norm(N, axis=1, keepdims=True); o.data.normals_split_custom_set_from_vertices([tuple(n) for n in N]); return o


def orient(o):
    """이어진 조각(섬)마다 부호 있는 부피를 재서 안팎이 뒤집힌 조각만 되돌린다. 실시간에서는 뒷면을 그리지 않는다."""
    import bmesh
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.index_update(); bm.faces.ensure_lookup_table(); n = len(bm.verts); P = np.array([v.co for v in bm.verts]); E = np.array([[e.verts[0].index, e.verts[1].index] for e in bm.edges]); k, lb = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), False)
    cen = np.stack([np.bincount(lb, P[:, j], k) for j in range(3)], -1)/np.bincount(lb, minlength=k)[:, None]; vol = np.zeros(k)
    for f in bm.faces:
        v = [q.index for q in f.verts]; i = lb[v[0]]; q = P[v]-cen[i]
        for a in range(1, len(v)-1): vol[i] += np.dot(q[0], np.cross(q[a], q[a+1]))
    bad = [f for f in bm.faces if vol[lb[f.verts[0].index]] < -1e-13]
    if bad: bmesh.ops.reverse_faces(bm, faces=bad); bm.to_mesh(o.data); o.data.update()
    bm.free(); return len(bad)


def rim_mesh(mat):
    """tab_rim: 비단 가장자리에서 변죽을 넘어 옆면 아래까지."""
    th = corner_angles(); a = (th+R.HALF) % (2*R.HALF)-R.HALF; a[np.isclose(a, -R.HALF)] = R.HALF; nu = len(th)
    S = np.r_[0, 4.5, 9, 13.5, 18, 22, 25.5, 28.5, 31.5, 34.5, 37.5, 40.5, 43.5, 46.5, 50, 55, 60, R.S_LIP-3.2, R.S_LIP]; S = S[S <= R.S_LIP]; d = np.interp(S, R.LIP_S, R.LIP[:, 0]); z = np.interp(S, R.LIP_S, R.LIP[:, 1])
    Rl = poly_r(a, R.Y_LIP, 7.); rows = [(np.full(nu, R.RI)+(Rl-R.RI)*f, np.full(nu, R.Z_FIELD), np.full(nu, R.VF*f)) for f in np.linspace(0, 1, 7)[:-1]]
    rows += [(poly_r(a, R.AP-di, max(4., R.R_CORNER-di)), np.full(nu, zi), np.full(nu, R.VF+(1-R.VF)*si/R.S_LIP)) for si, di, zi in zip(S, d, z)]
    P = np.stack([np.stack([r*np.cos(th), r*np.sin(th), zz], -1) for r, zz, v in rows])*MM; uv = np.stack([np.stack([th/(2*np.pi), v], -1) for r, zz, v in rows])
    o = grid_surface('tab_rim', P, uv, mat=mat, flip=True)
    # 해석적 노멀: 단면 기울기 × 변 방향
    Tz = np.gradient(R.LIP, R.LIP_S, axis=0); N = np.zeros_like(P); rad = lambda aa: aa
    for i in range(len(rows)):
        if i < 6: N[i] = [0, 0, 1]; continue
        si = S[i-6]; td, tz = np.interp(si, R.LIP_S, Tz[:, 0]), np.interp(si, R.LIP_S, Tz[:, 1]); nr, nz = -(-tz), td*-1       # 단면 접선 (−d, z) 의 법선
        e = 1e-4; di = d[i-6]; rf = lambda t: poly_r(np.where(np.abs(t) > R.HALF, np.sign(t)*(2*R.HALF-np.abs(t)), t), R.AP-di, max(4., R.R_CORNER-di)); r0 = rf(a); dr = (rf(a+e)-rf(a-e))/(2*e)
        tx, ty = dr*np.cos(th)-r0*np.sin(th), dr*np.sin(th)+r0*np.cos(th); l = np.hypot(tx, ty); ox, oy = ty/l, -tx/l            # 평면에서 바깥 법선
        # 바깥으로 갈수록 d 가 줄어든다: 접선 = (바깥, 위) = (-td, tz) → 법선 = (-tz, -td)
        n_out, n_up = -tz, -td; N[i] = np.stack([ox*n_out, oy*n_out, np.full(nu, n_up)], -1)
    set_normals(o, N); return o


def cloth_mesh(mat, rings=25):
    """tab_cloth: 평평한 비단판. 고리마다 점을 6개씩 늘린 고른 삼각형 그물(정점에 구운 빛이 매끈하다). UV 는 평면 0..1, +Y 가 위."""
    from scipy.spatial import Delaunay
    V = np.array([(0, 0)]+[(k/rings*math.cos(a), k/rings*math.sin(a)) for k in range(1, rings+1) for a in (np.arange(6*k)+(0 if k == rings else .5*(k % 2)))/(6*k)*2*np.pi]); F = Delaunay(V).simplices; q = V[F]; ar = (q[:, 1, 0]-q[:, 0, 0])*(q[:, 2, 1]-q[:, 0, 1])-(q[:, 1, 1]-q[:, 0, 1])*(q[:, 2, 0]-q[:, 0, 0]); F = np.where(ar[:, None] < 0, F[:, ::-1], F)[np.abs(ar) > 1e-9]
    return mesh('tab_cloth', np.c_[V*L.CLOTH_R, np.full(len(V), L.TABLE_Z)], F, V*.5+.5, mat)


def bead_mesh(mat, segs=252, rep=150):
    """tab_bead: 비단과 나전 사이를 두르는 꼰 황동선."""
    c_r, c_z, r = R.RI+1.9, 361.3, 2.75; p = np.radians(np.linspace(-32, 212, 9)); t = np.linspace(0, 2*np.pi, segs+1)
    P = np.stack([np.stack([(c_r+r*np.cos(q))*np.cos(t), (c_r+r*np.cos(q))*np.sin(t), np.full(segs+1, c_z+r*np.sin(q))], -1) for q in p])*MM; uv = np.stack(np.meshgrid(t/(2*np.pi)*rep, np.linspace(0, 1, len(p))), -1); return grid_surface('tab_bead', P, uv, mat=mat)
