"""월하정 — 기하 도우미. 메시 누적기(MB), 부재 쓸기, 외곽선 압출, 공용 조각 윤곽(그림과 모델이 같은 윤곽을 쓴다)."""
import math
import numpy as np
import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
import kit as K

TAU = 2*math.pi


# ───────────────────────── 메시 누적기 ─────────────────────────
class MB:
    """정점·면·루프 UV·정점색을 모아 재질 하나짜리 오브젝트로 만든다."""
    def __init__(s, name, mat):
        s.name, s.mat = name, mat
        s.V, s.C, s.LV, s.LU, s.S = [], [], [], [], []
        s.n = 0

    def add(s, V, F, uv, col=None):
        """V (n,3), F (m,k) 배열 또는 길이가 섞인 리스트, uv: 정점별 (n,2) 또는 루프별 (Σk,2)/(m,k,2)."""
        V = np.asarray(V, float).reshape(-1, 3)
        if isinstance(F, np.ndarray) and F.ndim == 2:
            lv = F.ravel().astype(np.int64); sz = np.full(len(F), F.shape[1], np.int64)
        else:
            lv = np.fromiter((i for f in F for i in f), np.int64); sz = np.fromiter((len(f) for f in F), np.int64)
        uv = np.asarray(uv, float)
        if uv.ndim == 3 or (len(uv) == len(lv) and len(uv) != len(V)): lu = uv.reshape(-1, 2)
        else: lu = uv.reshape(-1, 2)[lv]
        assert len(lu) == len(lv), (len(lu), len(lv))
        c = np.ones((len(V), 3)) if col is None else np.broadcast_to(np.asarray(col, float), (len(V), 3))
        s.V.append(V); s.C.append(np.array(c)); s.LV.append(lv+s.n); s.LU.append(lu); s.S.append(sz); s.n += len(V)
        return s

    def extend(s, other, M=None, flip=False, tint=None):
        """다른 누적기의 내용을 4x4 변환해 붙인다."""
        for V, C, lv, lu, sz in zip(other.V, other.C, other.LV, other.LU, other.S):
            pass
        V = np.concatenate(other.V); C = np.concatenate(other.C); lv = np.concatenate(other.LV); lu = np.concatenate(other.LU); sz = np.concatenate(other.S)
        if M is not None:
            M = np.asarray(M, float); V = V@M[:3, :3].T+M[:3, 3]
            if np.linalg.det(M[:3, :3]) < 0: flip = not flip
        if flip:
            st = np.r_[0, np.cumsum(sz)[:-1]]; idx = np.arange(len(lv)); own = np.repeat(np.arange(len(sz)), sz)
            rev = st[own]+(sz[own]-1-(idx-st[own])); lv = lv[rev]; lu = lu[rev]
        if tint is not None: C = C*np.asarray(tint, float)
        s.V.append(V); s.C.append(C); s.LV.append(lv+s.n); s.LU.append(lu); s.S.append(sz); s.n += len(V)
        return s

    @property
    def tris(s): return int(sum((z-2).sum() for z in s.S))

    def arrays(s):
        return np.concatenate(s.V), np.concatenate(s.C), np.concatenate(s.LV), np.concatenate(s.LU), np.concatenate(s.S)

    def make(s, sharp=38, weighted=True, weld=0.0):
        """Blender 오브젝트로 굽는다. weighted: 넓은 면이 평평해 보이도록 넓은 면과 좁은 모따기 사이를 끊는다(crease 참고).
        weld: 이 거리(m) 안에서 같은 쪽을 보는 정점을 하나로 합친다(weld_facing 참고). 이때 정점색은 면 모서리마다 따로 둔다."""
        V, C, lv, lu, sz = s.arrays()
        if weld > 0: C = C[lv]; V, lv = weld_facing(V, lv, sz, weld)
        me = bpy.data.meshes.new(s.name)
        me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
        me.loops.add(len(lv)); me.loops.foreach_set('vertex_index', lv.astype(np.int32))
        me.polygons.add(len(sz)); me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(sz)[:-1]].astype(np.int32))
        me.update(calc_edges=True)
        lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', lu.astype(np.float32).ravel())
        ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER' if weld > 0 else 'POINT'); c4 = np.ones((len(C), 4), np.float32); c4[:, :3] = np.clip(C, 0, 1); ca.data.foreach_set('color', c4.ravel())
        me.polygons.foreach_set('use_smooth', np.ones(len(sz), bool))
        if s.mat: me.materials.append(s.mat)
        me.validate(clean_customdata=False)
        o = K.link(bpy.data.objects.new(s.name, me))
        if sharp: o.data.set_sharp_from_angle(angle=math.radians(sharp))
        if weighted: crease(o.data)
        return o


def weld_facing(V, lv, sz, eps, dot=.9):
    """맞댄 두 토막의 같은 자리·같은 쪽 정점만 합친다. 빛을 정점마다 굽기 때문에 따로 두면 표본 잡음만큼 이음매에 톤 차이가 생긴다.
    마구리와 옆면처럼 방향이 다른 정점은 남겨 둔다(합치면 법선이 비스듬해져 엉뚱한 빛을 받는다)."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    st = np.r_[0, np.cumsum(sz)[:-1]]; f = np.repeat(np.arange(len(sz)), sz); nx = np.arange(len(lv))+1; nx[st+sz-1] = st; fn = np.add.reduceat(np.cross(V[lv], V[lv[nx]]), st); N = np.zeros_like(V); np.add.at(N, lv, fn[f]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    pr = cKDTree(V).query_pairs(eps, output_type='ndarray'); pr = pr[(N[pr[:, 0]]*N[pr[:, 1]]).sum(1) > dot]
    for _ in range(4):   # 한 면의 이웃 두 점이 합쳐져 면이 찌그러지는 자리는 빼고 다시 묶는다
        lab = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(len(V),)*2), directed=False)[1]; bad = lab[lv] == lab[lv[nx]]
        if not bad.any(): break
        w = np.zeros(len(V), bool); w[lv[bad]] = w[lv[nx[bad]]] = True; pr = pr[~(w[pr[:, 0]] | w[pr[:, 1]])]
    first = np.full(lab.max()+1, -1); first[lab[::-1]] = np.arange(len(V))[::-1]; return V[first], lab[lv]


def crease(me, ratio=.34, narrow=.016, amin=4.):
    """넓은 면과 좁은 모따기가 만나는 변을 날카로운 변으로 끊는다. 면적 가중 노멀과 거의 같은 인상을 사용자 노멀 없이 얻는다.
    사용자 노멀은 굽는 단계에서 긴 변을 쪼갤 때 뒤틀려 모서리에 물결무늬 하이라이트를 남기므로 쓰지 않는다."""
    nl, nf, ne = len(me.loops), len(me.polygons), len(me.edges)
    get = lambda c, k, n, t: (lambda a: (c.foreach_get(k, a), a)[1])(np.empty(n, t))
    le = get(me.loops, 'edge_index', nl, np.int32); lt = get(me.polygons, 'loop_total', nf, np.int32); no = get(me.polygons, 'normal', nf*3, np.float32).reshape(-1, 3); ar = get(me.polygons, 'area', nf, np.float32)
    ev = get(me.edges, 'vertices', ne*2, np.int32).reshape(-1, 2); co = get(me.vertices, 'co', len(me.vertices)*3, np.float32).reshape(-1, 3); ln = np.linalg.norm(co[ev[:, 0]]-co[ev[:, 1]], axis=1)
    own = np.repeat(np.arange(nf), lt); od = np.argsort(le, kind='stable'); cnt = np.bincount(le, minlength=ne); st = np.r_[0, np.cumsum(cnt)[:-1]]; two = np.where(cnt == 2)[0]; f1, f2 = own[od[st[two]]], own[od[st[two]+1]]
    w1, w2 = ar[f1]/np.maximum(ln[two], 1e-6), ar[f2]/np.maximum(ln[two], 1e-6); lo, hi = np.minimum(w1, w2), np.maximum(w1, w2); ang = np.degrees(np.arccos(np.clip((no[f1]*no[f2]).sum(1), -1, 1)))
    sh = get(me.edges, 'use_edge_sharp', ne, bool); sh[two[(ang > amin) & (lo < hi*ratio) & (lo < narrow)]] = True; me.edges.foreach_set('use_edge_sharp', sh); me.update()


def rotz(k, origin=(0, 0, 0)):
    """z 축 회전 4x4 (라디안)."""
    M = np.eye(4); c, s_ = math.cos(k), math.sin(k); M[0, :2] = c, -s_; M[1, :2] = s_, c
    o = np.array([*origin, 1.]); M[:3, 3] = o[:3]-(M[:3, :3]@o[:3]); return M


def frame(ex, ey, ez, o):
    """축 벡터와 원점 → 4x4."""
    M = np.eye(4); M[:3, 0] = ex; M[:3, 1] = ey; M[:3, 2] = ez; M[:3, 3] = o; return M


def trans(x, y, z): M = np.eye(4); M[:3, 3] = x, y, z; return M


# ───────────────────────── 격자/쓸기 ─────────────────────────
def grid_faces(nv, nu, flip=False):
    i, j = np.meshgrid(np.arange(nv-1), np.arange(nu-1), indexing='ij'); a = i*nu+j
    F = np.stack([a, a+1, a+nu+1, a+nu], -1).reshape(-1, 4)
    return F[:, ::-1] if flip else F


def add_grid(mb, P, UV, col=None, flip=False, mask=None):
    """P (nv,nu,3), UV (nv,nu,2). mask (nv-1,nu-1) 가 거짓인 칸은 뺀다(쓰지 않는 정점도 정리)."""
    nv, nu = P.shape[:2]; F = grid_faces(nv, nu, flip); V = P.reshape(-1, 3); U = np.asarray(UV).reshape(-1, 2)
    C = None if col is None else np.broadcast_to(col, (nv, nu, 3)).reshape(-1, 3)
    if mask is not None:
        F = F[np.asarray(mask).ravel()]
        if len(F) == 0: return mb
        used = np.zeros(len(V), bool); used[F.ravel()] = True; re = np.cumsum(used)-1
        F = re[F]; V = V[used]; U = U[used]; C = None if C is None else C[used]
    return mb.add(V, F, U, C)


def rrect(w, h, b, seg=2):
    """둥근 직사각형 단면. 변마다 (아래, 오른, 위, 왼) 점 목록을 돌려준다. 이웃 변은 모서리 호의 가운데 점을 공유한다."""
    b = min(b, w*.49, h*.49); n = max(1, seg); x, y = w/2, h/2
    def arc(cx, cy, a0):
        t = a0+np.linspace(0, math.pi/2, 2*((n+1)//2)+1); return np.stack([cx+b*np.cos(t), cy+b*np.sin(t)], -1)
    BR, TR, TL, BL = arc(x-b, -y+b, -math.pi/2), arc(x-b, y-b, 0), arc(-x+b, y-b, math.pi/2), arc(-x+b, -y+b, math.pi)
    m = len(BR)//2
    return [np.vstack([BL[m:], BR[:m+1]]), np.vstack([BR[m:], TR[:m+1]]), np.vstack([TR[m:], TL[:m+1]]), np.vstack([TL[m:], BL[:m+1]])]


def ring_from_sides(sides):
    """변 목록 → (고리 점 (M,2), 모서리별 (변 번호, s0, s1)) s 는 변 안에서 0..1 호길이."""
    pts, edges = [], []
    for k, sd in enumerate(sides):
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sd, axis=0), axis=1))]; l /= l[-1]
        for i in range(len(sd)-1): pts.append(sd[i]); edges.append((k, l[i], l[i+1]))
    return np.array(pts), edges


def path_frames(path, up=(0, 0, 1)):
    """경로의 접선·오른쪽·위 프레임. 오른쪽 = T × up."""
    p = np.asarray(path, float); T = np.gradient(p, axis=0) if len(p) > 2 else np.repeat((p[1]-p[0])[None], 2, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True); up = np.asarray(up, float); up = np.array([0, 1., 0]) if abs(T[0]@up) > .97 else up; R = np.cross(T, up); R /= np.linalg.norm(R, axis=1, keepdims=True); return T, R, np.cross(R, T)


def sweep_sides(mb, path, sides, sideuv, useg, col=None, caps=(None, None), up=(0, 0, 1), scale=None, skip=(), capbox=None, twist=None):
    """변 목록으로 된 닫힌 단면(반시계, 앞에서 끝쪽을 볼 때 오른쪽·위 기준)을 경로를 따라 쓸어낸다. 정점은 공유하고 UV 만 변마다 따로 준다.
    sideuv: 변마다 (v0, v1) 또는 None(만들지 않음). useg: 구간마다 (u0,u1), 또는 변마다 그 목록.
    caps: 끝면 UV 사각형 (u0,v0,u1,v1) 또는 None. scale: 경로 점마다 (가로,세로) 배율."""
    path = np.asarray(path, float); N = len(path); T, R, U = path_frames(path, up); pts, edges = ring_from_sides(sides); M = len(pts)
    sc = np.ones((N, 2)) if scale is None else np.asarray(scale, float).reshape(N, 2)
    P = path[:, None]+R[:, None]*(pts[None, :, 0:1]*sc[:, None, 0:1])+U[:, None]*(pts[None, :, 1:2]*sc[:, None, 1:2])
    per_side = isinstance(useg, dict) or (isinstance(useg, list) and len(useg) == len(sides) and np.ndim(useg[0]) == 2 and N-1 != len(useg))
    F, UV = [], []
    for i in range(N-1):
        for j, (k, s0, s1) in enumerate(edges):
            if k in skip or sideuv[k] is None: continue
            u0, u1 = useg[k][i] if per_side else useg[i]
            v0, v1 = sideuv[k]; a, b = v0+(v1-v0)*s0, v0+(v1-v0)*s1; jn = (j+1) % M
            F.append((i*M+j, (i+1)*M+j, (i+1)*M+jn, i*M+jn)); UV.append(((u0, a), (u1, a), (u1, b), (u0, b)))
    C = None
    if col is not None:
        col = np.asarray(col, float); C = np.broadcast_to(col[:, None] if col.ndim == 2 and len(col) == N else col, (N, M, 3)).reshape(-1, 3)
    mb.add(P.reshape(-1, 3), np.array(F), np.array(UV), C)
    lo, hi = pts.min(0), pts.max(0)
    for e, cap in enumerate(caps):
        if cap is None: continue
        i = 0 if e == 0 else N-1; q = (pts-lo)/(hi-lo); u0, v0, u1, v1 = cap
        if e == 0: q = q*[-1, 1]+[1, 0]
        uv = np.stack([u0+(u1-u0)*q[:, 0], v0+(v1-v0)*q[:, 1]], -1); f = list(range(M))
        mb.add(P[i], [f if e == 0 else f[::-1]], np.zeros((M, 2)), None if C is None else C.reshape(N, M, 3)[i]); mb.LU[-1] = (uv if e == 0 else uv[::-1]).copy()
    return P


def sweep_box(mb, path, w, h, bevel, sideuv, useg, seg=2, **kw):
    """둥근 사각 부재. 변 순서: 0 아래(왼→오), 1 오른(아래→위), 2 위(오→왼), 3 왼(위→아래). 오른쪽 = 진행방향 × up."""
    return sweep_sides(mb, path, rrect(w, h, bevel, seg), sideuv, useg, **kw)


def round_sides(r, cuts, n, ry=None):
    """원 단면을 각도 구간으로 나눈 변 목록. cuts: 각도(도) 경계 목록(마지막 = 첫값+360). n: 구간마다 분할 수."""
    out = []
    for a, b, m in zip(cuts[:-1], cuts[1:], n): t = np.radians(np.linspace(a, b, m+1)); out.append(np.stack([r*np.cos(t), (ry or r)*np.sin(t)], -1))
    return out


def sweep_tube(mb, path, r, n, vrange, useg, col=None, up=(0, 0, 1), caps=(False, False), capuv=None, a0=0.0, arc=TAU, ry=None, inset=.0):
    """원형(타원) 관. r: 스칼라 또는 점마다. v 는 둘레, u 는 길이. arc<2π 면 열린 관. a0: 시작 각(오른쪽=0, 위=π/2).
    caps/capuv: 끝 원판(UV 사각형)."""
    path = np.asarray(path, float); N = len(path); T, R, U = path_frames(path, up); r = np.broadcast_to(np.asarray(r, float), (N,)); q = r if ry is None else np.broadcast_to(np.asarray(ry, float), (N,))
    t = a0+np.linspace(0, arc, n+1); closed = abs(arc-TAU) < 1e-6; m = n if closed else n+1
    P = path[:, None]+R[:, None]*(r[:, None, None]*np.cos(t)[None, :, None])+U[:, None]*(q[:, None, None]*np.sin(t)[None, :, None])
    P = P[:, :m]; v = np.linspace(vrange[0], vrange[1], n+1); useg = np.asarray(useg, float)
    i, j = np.meshgrid(np.arange(N-1), np.arange(n), indexing='ij'); i, j = i.ravel(), j.ravel(); jn = (j+1) % m if closed else j+1
    F = np.stack([i*m+j, (i+1)*m+j, (i+1)*m+jn, i*m+jn], -1)
    UV = np.stack([np.stack([useg[i, 0], v[j]], -1), np.stack([useg[i, 1], v[j]], -1), np.stack([useg[i, 1], v[j+1]], -1), np.stack([useg[i, 0], v[j+1]], -1)], 1)
    C = None
    if col is not None: col = np.asarray(col, float); C = np.broadcast_to(col[:, None] if col.ndim == 2 else col, (N, m, 3)).reshape(-1, 3)
    mb.add(P.reshape(-1, 3), F, UV, C)
    for e in (0, 1):
        if not caps[e]: continue
        i = 0 if e == 0 else N-1; u0, v0, u1, v1 = capuv; c = np.cos(t[:n]); s_ = np.sin(t[:n]); sgn = -1 if e == 0 else 1
        uv = np.stack([(u0+u1)/2+(u1-u0)/2*c*sgn, (v0+v1)/2+(v1-v0)/2*s_], -1); f = list(range(n))
        mb.add(P[i][:n], [f if e == 0 else f[::-1]], uv, None if C is None else C.reshape(N, m, 3)[i][:n])
        mb.LU[-1] = (uv if e == 0 else uv[::-1]).copy()
    return P


def lathe_add(mb, prof, n, uvf=None, col=None, origin=(0, 0, 0), arc=TAU, a0=0., squash=None):
    """회전체. prof [(r,z)] 아래→위(바깥이 오른쪽). uvf(u01, s_len, i) → uv; 기본은 실측 길이."""
    p = np.asarray(prof, float); t = a0+np.linspace(0, arc, n+1); s_ = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    P = np.stack([p[:, 0:1]*np.cos(t), p[:, 0:1]*np.sin(t), np.repeat(p[:, 1:2], n+1, 1)], -1)
    if squash is not None: P = P*np.asarray(squash)
    P = P+np.asarray(origin); rm = p[:, 0].max(); per = max(1, round(TAU*rm*1.0*2))/2
    if uvf is None: UV = np.stack(np.broadcast_arrays(np.linspace(0, 1, n+1)[None]*per, s_[:, None]), -1)
    else: UV = uvf(np.linspace(0, 1, n+1)[None], s_[:, None])
    C = None
    if col is not None: col = np.asarray(col, float); C = col[:, None] if col.ndim == 2 else col
    # 이음새 정점을 공유하도록 마지막 열은 첫 열로 접는다(노멀 이음새 방지)
    N = len(p); closed = abs(arc-TAU) < 1e-6; m = n if closed else n+1; F, L = [], []
    i, j = np.meshgrid(np.arange(N-1), np.arange(n), indexing='ij'); i, j = i.ravel(), j.ravel(); jn = (j+1) % m if closed else j+1
    F = np.stack([i*m+j, i*m+jn, (i+1)*m+jn, (i+1)*m+j], -1); L = np.stack([UV[i, j], UV[i, j+1], UV[i+1, j+1], UV[i+1, j]], 1)
    # 반지름 0 인 줄은 삼각형으로 퇴화시킨다
    cc = None if C is None else np.broadcast_to(C, (N, n+1, 3))[:, :m].reshape(-1, 3)
    V = P[:, :m].reshape(-1, 3)
    z0 = p[i, 0] < 1e-6; z1 = p[i+1, 0] < 1e-6
    q = ~(z0 | z1); base = mb.n
    mb.add(V, F[q] if q.any() else np.zeros((0, 4), int), L[q] if q.any() else np.zeros((0, 4, 2)), cc)
    for m_, sel, ix in ((z0, (0, 2, 3), 0), (z1, (0, 1, 2), 1)):
        if m_.any():
            f = F[m_][:, list(sel)].copy(); u = L[m_][:, list(sel)]
            # 꼭짓점 하나로 모은다
            row = i[m_][0]+ix; f = np.where(f//m == row, row*m, f)
            mb.LV.append(f.ravel()+base); mb.LU.append(u.reshape(-1, 2)); mb.S.append(np.full(len(f), 3))
    return P


# ───────────────────────── 2D 윤곽 ─────────────────────────
def bez(cmds, res=6):
    """[('M',p),('L',p),('C',c1,c2,p),('Q',c,p)] → 점 배열. res: 곡선 하나의 분할 수."""
    out = []; cur = None
    for c in cmds:
        k = c[0]; q = [np.array(x, float) for x in c[1:]]
        if k == 'M': out.append(q[0]); cur = q[0]
        elif k == 'L': out.append(q[0]); cur = q[0]
        else:
            t = np.linspace(0, 1, res+1)[1:, None]
            if k == 'C': a, b, d = q[:3]; pts = (1-t)**3*cur+3*(1-t)**2*t*a+3*(1-t)*t*t*b+t**3*d
            else: a, d = q[:2]; pts = (1-t)**2*cur+2*(1-t)*t*a+t*t*d
            out += list(pts); cur = pts[-1]
    return dedup(np.array(out))


def dedup(p, eps=1e-5):
    keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > eps]; p = p[keep]
    if len(p) > 2 and np.linalg.norm(p[0]-p[-1]) < eps: p = p[:-1]
    return p


def mirror_x(p):
    """x>=0 쪽 반 윤곽(아래 가운데→위 가운데)을 좌우 대칭으로 완성."""
    q = p[::-1]*[-1, 1]; return dedup(np.vstack([p, q]))


def area2(p): x, y = p[:, 0], p[:, 1]; return .5*np.sum(x*np.roll(y, -1)-np.roll(x, -1)*y)


def ccw(p): return p if area2(p) > 0 else p[::-1]


def inset(p, d):
    """닫힌 다각형을 안쪽으로 d 만큼(미터 제한 있음). p 는 반시계."""
    a = np.roll(p, 1, 0); b = np.roll(p, -1, 0); e0 = p-a; e1 = b-p; e0 /= np.linalg.norm(e0, axis=1, keepdims=True)+1e-12; e1 /= np.linalg.norm(e1, axis=1, keepdims=True)+1e-12
    n0 = np.stack([-e0[:, 1], e0[:, 0]], -1); n1 = np.stack([-e1[:, 1], e1[:, 0]], -1); m = n0+n1; l = np.linalg.norm(m, axis=1, keepdims=True); m = m/np.maximum(l, 1e-6)
    c = np.clip((m*n0).sum(1, keepdims=True), .45, 1); return p+m*d/c


def inside(p, poly):
    """짝홀 규칙 점 포함 검사. p (n,2)."""
    x, y = p[:, 0:1], p[:, 1:2]; a = poly[None]; b = np.roll(poly, -1, 0)[None]
    c = ((a[..., 1] > y) != (b[..., 1] > y)) & (x < (b[..., 0]-a[..., 0])*(y-a[..., 1])/(b[..., 1]-a[..., 1]+1e-15)+a[..., 0]); return c.sum(1) % 2 == 1


def triangulate(outer, holes=()):
    loops = [outer]+list(holes); V = np.vstack(loops); E = []; o = 0
    for l in loops: n = len(l); E += [(o+i, o+(i+1) % n) for i in range(n)]; o += n
    vs, _, fs, ov, _, _ = delaunay_2d_cdt([Vector(v) for v in V], E, [], 0, 1e-7, True)
    W = np.array([[v[0], v[1]] for v in vs]); F = np.array([f for f in fs], int); c = W[F].mean(1); ok = inside(c, outer)
    for h in holes: ok &= ~inside(c, h)
    F = F[ok]; re = np.array([o_[0] if len(o_) else -1 for o_ in ov]); F = re[F]; F = F[(F >= 0).all(1)]
    a = V[F]; e1, e2 = a[:, 1]-a[:, 0], a[:, 2]-a[:, 0]; s_ = e1[:, 0]*e2[:, 1]-e1[:, 1]*e2[:, 0]; F[s_ < 0] = F[s_ < 0][:, ::-1]; return V, F


def extrude(mb, outer, holes, t, bevel, M, uvf, edgeuv, col=None, back=True, front=True, bseg=1, relief=None, edge_col=None):
    """윤곽(바깥 반시계)을 두께 t 로 압출. 로컬 (x,y,z=두께축, 앞면 +z). M: 4x4 로 월드 배치.
    uvf(P2)->uv (앞뒤 면), edgeuv(s01, z01)->uv (옆면; s 는 둘레 길이 m)."""
    M = np.asarray(M, float); outer = ccw(np.asarray(outer, float)); holes = [ccw(np.asarray(h, float))[::-1] for h in holes]
    tmp = MB('t', None)
    ins = [inset(outer, bevel)]+[inset(h, bevel) for h in holes]  # 구멍은 시계방향이라 같은 식으로 재질 쪽이 줄어든다
    Vi, F = triangulate(ins[0], ins[1:])
    for sgn, on in ((1, front), (-1, back)):
        if not on: continue
        z = np.full((len(Vi), 1), sgn*t/2)
        if relief is not None: z = z+sgn*relief(Vi)[:, None]
        tmp.add(np.hstack([Vi, z]), F if sgn > 0 else F[:, ::-1], uvf(Vi), col)
    for lo, li in zip([outer]+holes, ins):
        n = len(lo); s_ = np.r_[0, np.cumsum(np.linalg.norm(np.roll(lo, -1, 0)-lo, axis=1))]
        rows = [(li, t/2)]
        for k in range(1, bseg+1):
            a = k/bseg*math.pi/2; f = 1-math.cos(math.pi/2-a) if bseg > 1 else 0.; rows.append((lo*(1-f)+li*f if bseg > 1 else lo, t/2-bevel*(1-math.cos(a) if bseg > 1 else 1)))
        rows = rows+[(q, -z) for q, z in rows[::-1]]; R = len(rows)
        P = np.stack([np.hstack([q, np.full((n, 1), z)]) for q, z in rows]); zz = np.array([z for _, z in rows])/t+.5
        i, j = np.meshgrid(np.arange(R-1), np.arange(n), indexing='ij'); i, j = i.ravel(), j.ravel(); jn = (j+1) % n
        Fq = np.stack([i*n+j, (i+1)*n+j, (i+1)*n+jn, i*n+jn], -1)
        UV = np.stack([edgeuv(s_[j], zz[i]), edgeuv(s_[j], zz[i+1]), edgeuv(s_[j+1], zz[i+1]), edgeuv(s_[j+1], zz[i])], 1)
        sel = np.ones(len(Fq), bool)
        tmp.add(P.reshape(-1, 3), Fq[sel], UV[sel], edge_col if edge_col is not None else col)
    mb.extend(tmp, M, flip=False); return mb


def boxed(mb, c, size, bevel, uvf, M=None, seg=2, col=None, skip=()):
    """둥근 상자. uvf(face_axis, sign, P(…,3)) → uv(…,2). c: 중심, size: (sx,sy,sz). skip: ('x+','z-',..) 안 만들 면."""
    c = np.asarray(c, float); hs = np.asarray(size, float)/2; b = min(bevel, hs.min()*.9); n = seg
    def side(h):
        # 한 변의 좌표: 모서리 호의 45° 까지만 이 면이 가진다
        a = np.linspace(math.pi/4, math.pi/2, n//2+1) if n > 1 else np.array([math.pi/4])
        return a
    tmp = MB('t', None); a = np.linspace(0, math.pi/4, max(1, n//2)+1)
    # 면 격자: 가운데 평면 + 각 변의 호 절반
    for ax in range(3):
        for sg in (1, -1):
            key = 'xyz'[ax]+('+' if sg > 0 else '-')
            if key in skip: continue
            u, v = [(1, 2), (2, 0), (0, 1)][ax]
            def coords(h): inner = h-b; e = inner+b*np.sin(a); return np.r_[-e[::-1], e], np.r_[a[::-1], a]
            cu, au = coords(hs[u]); cv, av = coords(hs[v]); U, W = np.meshgrid(cu, cv); AU, AV = np.meshgrid(au, av)
            P = np.zeros(U.shape+(3,)); inU, inV = np.clip(U, -(hs[u]-b), hs[u]-b), np.clip(W, -(hs[v]-b), hs[v]-b)
            du, dv = U-inU, W-inV
            # 둥근 모서리: 중심에서 반지름 b 인 구/원기둥 위의 점
            tu, tv = np.tan(AU)*np.sign(du), np.tan(AV)*np.sign(dv); d = np.stack([tu, tv, np.ones_like(tu)], -1); d /= np.linalg.norm(d, axis=-1, keepdims=True)
            P[..., u] = inU+b*d[..., 0]; P[..., v] = inV+b*d[..., 1]; P[..., ax] = sg*(hs[ax]-b+b*d[..., 2]); P = P+c
            add_grid(tmp, P, uvf(ax, sg, P), col, flip=(sg < 0))
    mb.extend(tmp, M); return mb


def fix_weld(o, d=1e-5):
    K.add_mod(o, 'WELD', merge_threshold=d); K.apply_mods(o); return o


# ───────────────────────── 공용 조각 윤곽 (단위: m) ─────────────────────────
def _cm(cmds): return [(c[0],)+tuple((p[0]/100, p[1]/100) for p in c[1:]) for c in cmds]


# 초익공: 창방 뺄목을 새 부리처럼 위로 들린 쇠서(앙서)로 깎은 것. x=기둥 중심에서 바깥, y=0 이 창방 밑
IKG1 = bez(_cm([('M', (0, 0)), ('L', (15.5, 0)), ('C', (20.5, -.6), (26, .6), (28.6, 4.2)), ('C', (29.8, 6.2), (29.0, 8.3), (26.9, 8.4)),
                ('C', (30.2, 7.6), (34.0, 8.9), (35.7, 11.6)), ('C', (39.8, 15.4), (44.0, 18.6), (50.5, 27.2)), ('C', (45.0, 24.2), (40.5, 21.9), (35.5, 20.9)),
                ('C', (33.2, 20.4), (31.6, 20.9), (30.6, 22.0)), ('L', (0, 22))]), 5)
# 이익공: 구름처럼 둥글게 말린 두 번째 쇠서. y=0 이 주두 허리
IKG2 = bez(_cm([('M', (0, 0)), ('L', (13.0, 0)), ('C', (17.5, -.4), (21.5, .8), (22.8, 3.4)), ('C', (23.5, 5.0), (22.4, 6.3), (21.0, 6.0)),
                ('C', (24.5, 5.2), (28.0, 6.0), (30.5, 8.4)), ('C', (34.0, 11.4), (37.5, 13.6), (43.0, 19.6)), ('C', (37.5, 18.0), (33.0, 16.4), (28.5, 15.9)),
                ('C', (26.6, 15.7), (25.4, 16.2), (24.6, 17.0)), ('L', (0, 17))]), 4)
# 화반: 연잎 화분 모양. 좌우 대칭의 오른쪽 반
_hw = bez(_cm([('M', (0, 0)), ('L', (6.2, 0)), ('C', (7.4, .8), (7.6, 2.0), (6.6, 3.0)), ('C', (11.0, 2.2), (17.0, 3.6), (19.6, 8.0)), ('C', (21.0, 10.6), (19.8, 13.2), (17.2, 12.8)),
               ('C', (18.0, 15.0), (16.0, 17.0), (13.4, 15.9)), ('C', (13.0, 18.0), (11.6, 19.2), (9.6, 19.4)), ('L', (9.6, 22)), ('L', (0, 22))]), 5)
HWABAN = mirror_x(_hw)
# 계자다리: x=난간 안쪽 면에서 바깥, y=바닥에서 위 (닭다리처럼 휘어 오른다)
GYEJA = bez(_cm([('M', (0, 0)), ('L', (6.6, 0)), ('C', (7.0, 3.6), (8.6, 6.4), (10.4, 9.4)), ('C', (11.6, 11.6), (11.7, 14.0), (10.4, 15.6)), ('C', (9.4, 16.8), (8.4, 16.4), (8.3, 15.4)),
                 ('C', (8.8, 18.6), (10.2, 21.0), (12.4, 23.6)), ('C', (15.2, 26.8), (16.9, 30.0), (16.6, 34.0)), ('L', (16.2, 41.0)), ('L', (9.8, 41.0)),
                 ('C', (10.2, 36.2), (9.2, 32.6), (6.4, 28.8)), ('C', (3.2, 24.6), (.6, 20.0), (.2, 13.0)), ('L', (0, 9.0))]), 4)
# 하엽: 돌난대를 받치는 연잎. x=난간 길이 방향, y=0 이 줄기 끝
_hy = bez(_cm([('M', (0, 0)), ('L', (2.3, 0)), ('C', (2.6, 1.2), (3.6, 1.5), (4.6, 1.4)), ('C', (5.0, 2.6), (6.0, 3.1), (7.0, 3.2)), ('C', (7.2, 4.4), (8.0, 5.4), (9.2, 5.9)),
               ('C', (9.9, 6.9), (9.5, 8.4), (8.4, 8.8)), ('C', (6.4, 7.6), (3.2, 7.0), (0, 7.0))]), 3)
HAYEOP = mirror_x(_hy)
# 궁창 안상(코끼리 눈) 구멍. 좌우 대칭 오른쪽 반, 가운데가 원점
_as = bez(_cm([('M', (0, -3.3)), ('L', (7.6, -3.3)), ('C', (10.8, -3.3), (13.4, -2.0), (13.9, .3)), ('C', (12.6, 1.0), (12.0, 2.6), (9.6, 3.1)), ('C', (8.0, 3.4), (6.6, 2.6), (5.4, 3.3)),
               ('C', (4.2, 4.0), (2.0, 3.2), (0, 5.4))]), 5)
ANSANG = mirror_x(_as)


# 낙양각: 기둥과 창방이 만나는 안쪽 모서리를 두르는 넝쿨 투각. x=기둥 면에서 안쪽, y=0 이 창방 밑(아래로 음수)
def _nakyang():
    o = bez(_cm([('M', (0, 0)), ('L', (0, -52)), ('C', (2.6, -51.4), (4.2, -49.2), (3.9, -46.6)), ('C', (3.6, -44.6), (2.2, -43.8), (1.6, -44.6)), ('C', (2.2, -42.0), (3.6, -40.0), (5.6, -38.6)),
                 ('C', (7.8, -36.6), (8.6, -33.4), (7.2, -31.0)), ('C', (6.2, -29.6), (4.8, -29.4), (4.2, -30.4)), ('C', (4.6, -27.0), (6.4, -24.6), (8.8, -22.8)),
                 ('C', (12.4, -20.6), (14.4, -17.2), (13.4, -14.0)), ('C', (12.6, -12.0), (10.8, -11.6), (10.0, -12.8)), ('C', (12.4, -9.4), (16.6, -9.0), (19.6, -10.8)),
                 ('C', (22.8, -12.4), (26.4, -11.4), (27.8, -8.6)), ('C', (28.4, -7.2), (27.8, -6.0), (26.6, -6.2)), ('C', (29.6, -5.0), (33.4, -5.2), (36.0, -6.8)),
                 ('C', (39.0, -8.2), (42.2, -7.4), (43.4, -5.2)), ('C', (43.8, -4.0), (43.2, -3.2), (42.4, -3.4)), ('C', (46.0, -2.4), (52.0, -2.6), (58.0, -2.4)), ('L', (58.0, 0))]), 4)
    def leaf(cx, cy, l, w, a, n=11):
        t = np.linspace(0, TAU, n, endpoint=False); r = np.stack([l*np.cos(t), w*np.sin(t)*(1-.55*np.cos(t))*.86], -1); c, s_ = math.cos(a), math.sin(a)
        return (r@np.array([[c, s_], [-s_, c]])+[cx, cy])/100
    h = [leaf(6.4, -6.6, 3.2, 2.2, math.radians(-45)), leaf(4.4, -15.6, 3.6, 1.8, math.radians(-78)), leaf(3.6, -25.6, 2.8, 1.0, math.radians(-95)), leaf(3.8, -34.6, 2.5, 1.35, math.radians(-70)),
         leaf(15.8, -5.0, 3.4, 1.7, math.radians(-8)), leaf(24.0, -6.6, 2.4, 1.6, math.radians(-30)), leaf(8.6, -13.4, 1.6, 1.0, math.radians(-60))]
    return o, h


NAKYANG, NAKYANG_H = _nakyang()


def bbox(p, pad=0.0):
    return (p[:, 0].min()-pad, p[:, 1].min()-pad, p[:, 0].max()+pad, p[:, 1].max()+pad)


# ───────────────────────── 지붕 곡선 (한 면 기준: x = 처마를 따라, d = 가운데에서 바깥 거리) ─────────────────────────
import layout as L
E0, E1 = L.EAVE_HALF, L.EAVE_CORNER; LIFT = L.EAVE_CORNER_Z-L.EAVE_Z


def bow(x, q=2.3):
    """0(가운데)..1(추녀 끝) 로 올라가는 처마 곡선. 앙곡·안허리곡에 함께 쓴다."""
    return np.minimum(np.abs(np.asarray(x, float))/E1, 1.08)**q


def eave_d(x): return E0+(E1-E0)*bow(x, 2.2)              # 기와 끝(처마 끝) 평면 거리 — 안허리곡
def bu_d(x): return eave_d(x)-.055                          # 부연 끝
def raf_d(x): return bu_d(x)-.43                            # 서까래 끝
def lift(x): return LIFT*bow(x, 2.5)                        # 처마선이 들리는 높이 — 앙곡


def tile_bed(x, d):
    """기와 바닥면(암키와 밑)의 높이. 처마는 완만하고 꼭대기로 갈수록 가파르다."""
    s = E0-np.asarray(d, float); z0 = L.EAVE_Z+.128; b = .32; top = L.ROOF_TOP_Z-.05; c = (top-z0-b*E0)/E0**2
    corner = LIFT-(b*(E0-E1)+c*(E0-E1)**2)
    return z0+b*s+c*s*s+corner*bow(x, 2.5)


RAF_R = .045; RAF_SLOPE = .42; Z_RAF_END = 2.625            # 서까래 반지름·기울기·가운데 끝 축 높이


def raf_plane(d):
    """가운데 평연(平椽) 축이 놓이는 경사면 높이(앙곡 전)."""
    return Z_RAF_END+(raf_d(0.)-np.asarray(d, float))*RAF_SLOPE


def side_xf(k):
    """면 번호 k (0=남, 1=동, 2=북, 3=서) 의 회전. 로컬: x=오른쪽, 바깥=-y."""
    return rotz(k*math.pi/2)
