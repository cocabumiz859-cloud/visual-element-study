"""나전(자개) 벡터 화구 — 상 테두리 나전칠기를 그리는 도구.

좌표는 언제나 실물 치수(mm). 화가(painter) 방식으로 뒤에서 앞으로 조각을 얹으며,
새 조각은 먼저 자기 둘레 gap(mm)만큼을 옻칠로 비운 뒤 채운다 → 조각 사이에 또렷한 옻칠 골이 남는다.

채널
  pearl : 자개가 덮인 곳(0..1)
  g     : 자개 조각마다 다른 난수(타찰법으로 깨진 조각 하나하나가 다른 값)
  eng   : 모조법 새김선 + 타찰 금
  wire  : 황동선(꼰 금속선)과 황동 점
  glow  : 시각 표시용 메달리온 글자
"""
import math
import numpy as np
import cairo

TAU = 2*math.pi


# ───────────────────────── 곡선 도구 ─────────────────────────
def cr(pts, n=60, closed=False):
    """점들을 지나는 구심(centripetal) Catmull-Rom 곡선."""
    p = np.asarray(pts, float)
    if closed: p = np.vstack([p[-1], p, p[0], p[1]])
    else: p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]])
    m = len(p)-3; k = max(2, int(math.ceil(n/m))); out = []
    for i in range(m):
        a, b, c, d = p[i:i+4]
        t0 = 0; t1 = t0+max(1e-6, np.linalg.norm(b-a))**.5; t2 = t1+max(1e-6, np.linalg.norm(c-b))**.5; t3 = t2+max(1e-6, np.linalg.norm(d-c))**.5
        t = np.linspace(t1, t2, k, endpoint=False)[:, None]
        A1 = (t1-t)/(t1-t0)*a+(t-t0)/(t1-t0)*b; A2 = (t2-t)/(t2-t1)*b+(t-t1)/(t2-t1)*c; A3 = (t3-t)/(t3-t2)*c+(t-t2)/(t3-t2)*d
        B1 = (t2-t)/(t2-t0)*A1+(t-t0)/(t2-t0)*A2; B2 = (t3-t)/(t3-t1)*A2+(t-t1)/(t3-t1)*A3
        out.append((t2-t)/(t2-t1)*B1+(t-t1)/(t2-t1)*B2)
    q = np.vstack(out)
    return q if closed else np.vstack([q, p[-2]])


def bez(p0, p1, p2, p3, n=24):
    t = np.linspace(0, 1, n)[:, None]; p0, p1, p2, p3 = map(lambda q: np.asarray(q, float), (p0, p1, p2, p3))
    return (1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3


def arclen(p): return np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]


def resample(p, step=None, n=None):
    s = arclen(p); L = s[-1]
    if n is None: n = max(2, int(round(L/step))+1)
    t = np.linspace(0, L, n); return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], -1)


def tangents(p):
    t = np.gradient(p, axis=0); return t/(np.linalg.norm(t, axis=1, keepdims=True)+1e-12)


def normals(p):
    t = tangents(p); return np.stack([-t[:, 1], t[:, 0]], -1)   # 진행 방향의 왼쪽


def ribbon(p, w):
    """중심선 p 와 너비 w(배열 또는 수) → 닫힌 다각형."""
    n = normals(p); w = np.broadcast_to(np.asarray(w, float), (len(p),))[:, None]/2
    return np.vstack([p+n*w, (p-n*w)[::-1]])


def ellipse(c, rx, ry=None, rot=0., n=28):
    ry = rx if ry is None else ry; t = np.arange(n)/n*TAU; x, y = rx*np.cos(t), ry*np.sin(t); ca, sa = math.cos(rot), math.sin(rot)
    return np.stack([c[0]+x*ca-y*sa, c[1]+x*sa+y*ca], -1)


def rotm(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s], [s, c]])


def unit(a): return np.array([math.cos(a), math.sin(a)])


# ───────────────────────── 조각 ─────────────────────────
class Piece:
    """자개(또는 황동) 한 조각."""
    __slots__ = ('polys', 'gap', 'eng', 'kind', 'g', 'shard', 'glow', 'bold', 'cells', 'cracks', 'jit', 'lines')

    def __init__(s, polys, gap=.62, eng=None, kind='pearl', g=None, shard=9., glow=False, bold=0., cells=None, cracks=None, jit=.34, lines=None):
        s.polys = [np.asarray(q, float) for q in (polys if isinstance(polys, (list, tuple)) else [polys])]
        s.gap, s.eng, s.kind, s.g, s.shard, s.glow, s.bold, s.cells, s.cracks, s.jit = gap, eng or [], kind, g, shard, glow, bold, cells, cracks, jit
        s.lines = lines or []

    def xf(s, M, t, sc=1.):
        """선형 변환 M(2×2) 후 평행이동 t. 선 두께는 sc 배."""
        f = lambda q: np.asarray(q, float)@M.T+t
        return Piece([f(q) for q in s.polys], s.gap, [(f(l), w*sc if sc < 1 else w) for l, w in s.eng], s.kind, s.g, s.shard, s.glow, s.bold,
                     None if s.cells is None else [(f(q), g) for q, g in s.cells], None if s.cracks is None else [f(q) for q in s.cracks], s.jit, [(f(l), w) for l, w in s.lines])


def place(pieces, at=(0, 0), rot=0., scale=1., mirror=False, squash=None):
    """조각 무리를 옮긴다. mirror: 좌우 뒤집기(x→-x) 먼저. squash=(각도, 비율): 그 방향으로 눌러 비스듬한 시점을 만든다."""
    M = np.eye(2)*scale
    if mirror: M = M@np.diag([-1, 1])
    if squash: R = rotm(squash[0]); M = R@np.diag([squash[1], 1])@R.T@M
    M = rotm(rot)@M; at = np.asarray(at, float)
    return [p.xf(M, at, scale) for p in pieces]


def _clip_half(poly, p, n):
    """볼록 다각형을 (x-p)·n >= 0 쪽만 남긴다."""
    d = (poly-p)@n; out = []
    m = len(poly)
    for i in range(m):
        a, b = d[i], d[(i+1) % m]
        if a >= 0: out.append(poly[i])
        if a*b < 0: out.append(poly[i]+(poly[(i+1) % m]-poly[i])*(a/(a-b)))
    return np.array(out) if len(out) >= 3 else None


def shatter(polys, size, rng):
    """타찰법: 조각을 감싸는 상자를 긴 변에 대략 수직인 금으로 되풀이해 쪼갠다. (셀 다각형들, 금 선분들)"""
    P = np.vstack(polys); c = P.mean(0); Q = P-c
    if len(Q) > 3:
        w, V = np.linalg.eigh(Q.T@Q+np.eye(2)*1e-9)
    else: V = np.eye(2)
    q = Q@V; lo, hi = q.min(0)-1.5, q.max(0)+1.5
    box = np.array([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]]); cells = []; cuts = []; todo = [box]
    while todo:
        b = todo.pop(); e = np.ptp(b, axis=0); area = .5*abs(np.dot(b[:, 0], np.roll(b[:, 1], 1))-np.dot(b[:, 1], np.roll(b[:, 0], 1)))
        inner = np.minimum(b.max(0), hi-1.5)-np.maximum(b.min(0), lo+1.5)
        if max(inner) < size*1.25 or area < size*size*.75 or len(cells)+len(todo) > 40 or rng.random() < .06:
            cells.append(b); continue
        ax = int(np.argmax(inner)); a = rng.normal(0, .42)+(0 if ax == 0 else math.pi/2); n = np.array([math.cos(a), math.sin(a)])
        p = b.mean(0)+(rng.random(2)-.5)*e*.34
        A, B = _clip_half(b, p, n), _clip_half(b, p, -n)
        if A is None or B is None: cells.append(b); continue
        d = (b-p)@n; pts = []
        for i in range(len(b)):
            u, v = d[i], d[(i+1) % len(b)]
            if u*v < 0: pts.append(b[i]+(b[(i+1) % len(b)]-b[i])*(u/(u-v)))
        if len(pts) == 2:
            s0, s1 = np.array(pts); k = rng.integers(1, 3); t = np.linspace(0, 1, k+2)[:, None]; L = np.linalg.norm(s1-s0)
            l = s0+(s1-s0)*t; l[1:-1] += n*rng.normal(0, .018*L, (k, 1)); cuts.append(l)
        todo += [A, B]
    f = lambda x: x@V.T+c
    return [f(b) for b in cells], [f(l) for l in cuts]


# ───────────────────────── 화판 ─────────────────────────
class Canvas:
    CH = ('pearl', 'g', 'eng', 'wire', 'glow')

    def __init__(s, W, H, fmap, seed=0, dup=0):
        """fmap: (N,2) mm → (N,2) px. dup: 가로로 이만큼(px) 밀어 한 번 더 그릴 폭(원통 이음새용)."""
        s.W, s.H, s.fmap, s.dup = W, H, fmap, dup; s.rng = np.random.default_rng(seed); s.n = 0
        s.buf = {}; s.ctx = {}
        st = cairo.ImageSurface.format_stride_for_width(cairo.FORMAT_A8, W)
        for k in s.CH:
            b = np.zeros((H, st), np.uint8); s.buf[k] = b; sf = cairo.ImageSurface.create_for_data(b, cairo.FORMAT_A8, W, H, st); c = cairo.Context(sf)
            c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_antialias(cairo.ANTIALIAS_NONE if k == 'g' else cairo.ANTIALIAS_GOOD); s.ctx[k] = c

    def arr(s, k): return s.buf[k][:, :s.W]

    def _frame(s, polys, fmap):
        c = np.mean([q.mean(0) for q in polys], 0); e = .05
        J = np.stack([(fmap(c[None]+[[e, 0]])-fmap(c[None]-[[e, 0]]))[0], (fmap(c[None]+[[0, e]])-fmap(c[None]-[[0, e]]))[0]], -1)/(2*e)
        p0 = fmap(c[None])[0]; return J, p0, (np.linalg.inv(J) if np.isfinite(J).all() and np.isfinite(p0).all() else None)

    @staticmethod
    def _path(c, qs, close=True):
        for q in qs:
            it = iter(q.tolist()); c.move_to(*next(it)); lt = c.line_to
            for a in it: lt(*a)
            if close: c.close_path()

    def _near(s, fm, x0):
        """이음새에 걸친 조각이 호출마다 다른 쪽으로 접히지 않게, 늘 x0 에 가까운 쪽 사본을 쓴다."""
        def f(P): q = fm(P); return q-[round((q[:, 0].mean()-x0)/s.dup)*s.dup, 0]
        return f

    def draw(s, pieces, fmap=None):
        fm0 = fmap or s.fmap
        for p in (pieces if isinstance(pieces, (list, tuple)) else [pieces]):
            bb = fm0(np.vstack(p.polys))
            if not np.isfinite(bb).all(): continue
            fm = s._near(fm0, bb[:, 0].mean()) if s.dup else fm0
            lo, hi = bb.min(0), bb.max(0)
            if hi[0] < -8 or lo[0] > s.W+8 or hi[1] < -8 or lo[1] > s.H+8: continue        # 화면 밖
            J, p0, Ji = s._frame(p.polys, fm)
            if Ji is None: continue
            st = s.rng.bit_generator.state
            loc = lambda q: (fm(np.asarray(q, float))-p0)@Ji.T
            qs = [loc(q) for q in p.polys]
            xs = np.vstack([q@J.T+p0 for q in qs]); offs = [0]
            if s.dup:
                if xs[:, 0].min() < 4: offs.append(s.dup)
                if xs[:, 0].max() > s.dup-4: offs.append(-s.dup)
            for o in offs:
                s.rng.bit_generator.state = st; s._draw1(p, J, p0+[o, 0], qs, loc)
            s.n += 1

    def _draw1(s, p, J, p0, qs, loc):
        M = cairo.Matrix(J[0, 0], J[1, 0], J[0, 1], J[1, 1], p0[0], p0[1]); C = s.ctx; rng = s.rng
        for k in ('pearl', 'eng', 'wire', 'glow'):      # 둘레를 옻칠로 비운다
            c = C[k]; c.set_matrix(M); c.new_path(); s._path(c, qs); c.set_operator(cairo.OPERATOR_DEST_OUT); c.set_source_rgba(0, 0, 0, 1)
            if p.gap+p.bold > 0: c.fill_preserve(); c.set_line_width(2*(p.gap+p.bold)); c.stroke()
            else: c.fill()
            c.set_operator(cairo.OPERATOR_OVER)
        if p.kind == 'cut': return
        tgt = ['pearl' if p.kind == 'pearl' else 'wire']+(['glow'] if p.glow else [])
        for k in tgt:
            c = C[k]; c.new_path(); s._path(c, qs); c.set_source_rgba(0, 0, 0, float(p.glow) if k == 'glow' else 1)
            if p.bold: c.fill_preserve(); c.set_line_width(2*p.bold); c.stroke()
            else: c.fill()
        if p.lines:
            for k in tgt:
                c = C[k]; c.set_operator(cairo.OPERATOR_DEST_OUT)
                for l, w in p.lines: c.set_line_width(w); c.new_path(); s._path(c, [loc(l)], False); c.stroke()
                c.set_operator(cairo.OPERATOR_OVER)
        if p.kind != 'pearl': return
        base = rng.random() if p.g is None else p.g
        if p.cells is not None: cells = [(loc(q), g) for q, g in p.cells]; cracks = [loc(q) for q in (p.cracks or [])]
        elif p.shard: cl, ck = shatter(p.polys, p.shard, rng); cells = [(loc(q), None) for q in cl]; cracks = [loc(q) for q in ck]
        else: cells = [(None, None)]; cracks = []
        c = C['g']; c.set_matrix(M); c.set_operator(cairo.OPERATOR_SOURCE); lw = 2*(max(p.gap*.6, .3)+p.bold)
        for q, g in cells:
            v = (base+(rng.random()-.5)*2*p.jit) if g is None else g
            v = abs(v % 2.); v = 2-v if v > 1 else v; v = .012+.988*v        # 0 은 '자개 없음'으로 비워 둔다
            c.save(); c.set_source_rgba(0, 0, 0, v)
            if q is not None: c.new_path(); s._path(c, [q]); c.clip()
            c.new_path(); s._path(c, qs); c.fill_preserve(); c.set_line_width(lw); c.stroke(); c.restore()
        if p.eng or cracks:
            c = C['eng']; c.save(); c.new_path(); s._path(c, qs); c.clip()
            for l in cracks: c.set_source_rgba(0, 0, 0, .55+.4*rng.random()); c.set_line_width(.20+.10*rng.random()); c.new_path(); s._path(c, [l], False); c.stroke()
            c.set_source_rgba(0, 0, 0, .92)
            for l, w in p.eng: c.set_line_width(w); c.new_path(); s._path(c, [loc(l)], False); c.stroke()
            c.restore()

    def cut(s, line, w, fmap=None):
        """자개 위에 옻칠 선을 낸다(골)."""
        fm = fmap or s.fmap; fm = s._near(fm, fm(line)[:, 0].mean()) if s.dup else fm; J, p0, Ji = s._frame([line], fm); q = (fm(line)-p0)@Ji.T; M = cairo.Matrix(J[0, 0], J[1, 0], J[0, 1], J[1, 1], p0[0], p0[1])
        for k in ('pearl', 'eng', 'wire', 'glow'):
            c = s.ctx[k]; c.set_matrix(M); c.new_path(); s._path(c, [q], False); c.set_operator(cairo.OPERATOR_DEST_OUT); c.set_source_rgba(0, 0, 0, 1); c.set_line_width(w); c.stroke(); c.set_operator(cairo.OPERATOR_OVER)


# ───────────────────────── 무늬: 줄기·덩굴손 ─────────────────────────
def stem(path, w0=1.45, w1=1.1, seg=8., rng=None, gap=.55, taper_end=False, taper_start=False, kind='pearl'):
    """끊음질 줄기: 가는 자개 띠를 토막 내어 이어 붙인 곡선. 토막마다 빛깔이 다르다."""
    rng = rng or np.random.default_rng(0); p = resample(np.asarray(path, float), .7); s = arclen(p); L = s[-1]
    w = w0+(w1-w0)*s/L
    if taper_end: w = w*np.clip((L-s)/min(L*.5, 7.), .28, 1)**.8
    if taper_start: w = w*np.clip(s/min(L*.4, 6.), .35, 1)**.8
    cuts = [0.]
    while cuts[-1] < L-seg*.7: cuts.append(cuts[-1]+seg*(.7+.6*rng.random()))
    if len(cuts) > 1 and L-cuts[-1] < seg*.5: cuts.pop()
    cuts.append(L); n = normals(p); cells = []; cracks = []; g = rng.random()
    at = lambda t: (np.array([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]), np.array([np.interp(t, s, n[:, 0]), np.interp(t, s, n[:, 1])]))
    for a, b in zip(cuts[:-1], cuts[1:]):
        a2, b2 = a-(2 if a == 0 else 0), b+(2 if b == L else 0); m = (s >= a) & (s <= b); q = np.vstack([at(a)[0], p[m], at(b)[0]]); nn = np.vstack([at(a)[1], n[m], at(b)[1]])
        if a == 0: q[0] -= tangents(p)[0]*2
        if b == L: q[-1] += tangents(p)[-1]*2
        cells.append((np.vstack([q+nn*2, (q-nn*2)[::-1]]), (g+rng.normal(0, .28)) % 1.))
        if b < L: c, m2 = at(b); sk = rng.normal(0, .35); t = np.array([m2[1], -m2[0]]); cracks.append(np.array([c+m2*1.6+t*sk, c-m2*1.6-t*sk]))
    return Piece([ribbon(p, w)], gap=gap, cells=cells, cracks=cracks, kind=kind)


def ball(c, r, rng=None, kind='pearl', gap=.5): return Piece([ellipse(c, r, n=18)], gap=gap, shard=0, kind=kind)


def curl(p0, a0, L, k0, k1, n=60):
    """오일러 나선: 시작점 p0, 방향 a0, 길이 L, 곡률 k0→k1 (1/mm)."""
    s = np.linspace(0, L, n); th = a0+k0*s+(k1-k0)*s**2/(2*L); d = np.stack([np.cos(th), np.sin(th)], -1); ds = L/(n-1)
    return np.asarray(p0, float)+np.vstack([[0, 0], np.cumsum((d[1:]+d[:-1])*.5*ds, 0)])


# ───────────────────────── 무늬: 잎 ─────────────────────────
def _leaf_width(t, lobes, depth, fat=.42):
    """잎 반너비 곡선(0..1). lobes>0 이면 앞쪽으로 눕는 톱니/갈래."""
    env = np.sin(np.pi*np.clip(t, 0, 1)**(.62+fat*.35))**.86*(1-.10*t)
    if lobes:
        x = (t*(lobes+.35)) % 1.; saw = np.where(x < .72, np.sin(np.clip(x/.72, 0, 1)*np.pi/2)**.9, np.cos(np.clip((x-.72)/.28, 0, 1)*np.pi/2)**1.1); env = env*(1-depth*(1-saw))
    return env


def leaf(spine, W, lobes=0, depth=.34, rng=None, asym=0., split=True, vein=True, shard=8.5, gap=.6, half=.34):
    """중심맥(spine: 밑동→끝)을 따라 휘는 잎. 가운데 골로 좌우 두 조각을 나눠 붙인다. W: 최대 반너비(mm)."""
    rng = rng or np.random.default_rng(0); p = resample(np.asarray(spine, float), n=64); L = arclen(p)[-1]; t = np.linspace(0, 1, 64); n = normals(p); out = []
    g0 = rng.random()
    for side in (1, -1):
        w = W*_leaf_width(np.clip(t+(0 if side > 0 else .018), 0, 1), lobes, depth)*(1+side*asym); hg = half*np.clip(np.minimum(t/.10, (1-t)/.14), 0, 1)
        edge = p+n*(side*np.maximum(w, hg)[:, None]); mid = p+n*(side*hg[:, None])
        if not split:
            if side > 0: first = edge; continue
            poly = np.vstack([first, edge[::-1]]); eng = []
        else: poly = np.vstack([mid, edge[::-1]]); eng = []
        if vein and W > 2.2:
            nv = max(3, int(L/3.4)); sides = (side,) if split else (1, -1)
            for sd in sides:
                for k in range(nv):
                    a = .10+.72*k/(nv-1); b = min(.99, a+.17+.05*rng.random()); i, j = int(a*63), int(b*63)
                    q0 = p[i]+n[i]*sd*.3; wj = W*_leaf_width(np.array([b]), lobes, depth)[0]*(.80 if lobes else .84); q2 = p[j]+n[j]*sd*wj; q1 = (q0+q2)/2+tangents(p)[i]*(L*.022)
                    tt = np.linspace(0, 1, 7)[:, None]; eng.append(((1-tt)**2*q0+2*(1-tt)*tt*q1+tt**2*q2, .30))
            if not split: eng.append((p[3:-3], .42))
        out.append(Piece([poly], gap=gap if split else gap, eng=eng, g=(g0+side*.13) % 1, shard=shard, jit=.22))
    return out


def leaf_trio(base, a, L, rng, lobes=2, W=.30, bend=.25):
    """모란 잎(삼출엽): 가운데 큰 잎 + 양옆 작은 잎."""
    base = np.asarray(base, float); out = []
    for da, k, off in ((.95, .66, .10), (-.95, .66, .10), (0, 1., .16)):
        a2 = a+da*(1+rng.normal(0, .06)); l = L*k*(1+rng.normal(0, .05)); b = base+unit(a)*L*off*(0 if da else 1); s = curl(b, a2-(.22*np.sign(da) if da else bend*.4), l, (.5*np.sign(da) if da else bend)/l, (.75*np.sign(da) if da else bend)/l, 40)
        out += leaf(s, l*W*(1.0 if da else 1.06), lobes, .30, rng)
    return out


# ───────────────────────── 무늬: 꽃 ─────────────────────────
def petal_poly(L, W, scal=3, amp=.10, tip=.0, base=.16, waist=.66, rng=None, n=88):
    """밑동 (0,0), +Y 로 뻗는 꽃잎. 끝은 scal 개의 물결로 패인다."""
    rng = rng or np.random.default_rng(0)
    half = np.array([[base*W, 0], [base*W*1.25, .10*L], [.62*W, .34*L], [.97*W, waist*L], [.90*W, .84*L], [.56*W, .965*L], [0, (1+tip)*L]])
    pts = np.vstack([half[:-1]*[-1, 1], half[::-1]]); q = cr(pts, n)
    if scal:
        s = arclen(q); s /= s[-1]; lo, hi = .27, .73; x = np.clip((s-lo)/(hi-lo), 0, 1); ph = rng.normal(0, .03)
        b = np.abs(np.sin(np.pi*(x*scal+ph)))**.62; env = np.clip(np.minimum(x, 1-x)/.10, 0, 1); dep = amp*L*(1-b)*env
        q = q-normals(q)*dep[:, None]*1.0
        # 진행 방향(왼→끝→오른)에서 왼쪽 법선은 바깥이므로 빼면 안쪽으로 패인다
    return q


def petal(L, W, rng, scal=3, amp=.10, veins=5, tip=0., base=.16, waist=.66, shard=7.5, gap=.62, g=None, inner_line=False):
    """모조법으로 결을 새긴 꽃잎 한 장(밑동 원점, +Y)."""
    q = petal_poly(L, W, scal, amp, tip, base, waist, rng); eng = []
    f = np.linspace(-.78, .78, veins) if veins > 1 else ([0.] if veins else [])
    prof_t = np.array([0, .10, .34, waist, .84, .965]); prof_w = np.array([base, base*1.25, .62, .97, .90, .62])*W
    for i, k in enumerate(f):
        t0 = .16+.10*abs(k)+.05*rng.random(); t1 = (.90-.16*k*k)*(1-.06*rng.random())-(.10 if i % 2 else 0); t = np.linspace(t0, t1, 12); eng.append((np.stack([np.interp(t, prof_t, prof_w)*k*(.86+.0*t), t*L], -1), .30))
    if inner_line: q2 = petal_poly(L*.80, W*.80, scal, amp, tip, base, waist, rng); eng.append((q2+[0, .05*L], .30))
    return Piece([q], gap=gap, eng=eng, shard=shard, g=g, jit=.20)


def lotus(L, W, rng, gap=.42, g=None):
    """연판문 꽃잎: 곧은 옆선, 둥글고 살짝 뾰족한 끝, 속에 한 겹 새김."""
    h = lambda k, y0: np.array([[W*k*.86, y0], [W*k, y0+L*.30*k], [W*k*.93, y0+L*.62*k], [W*k*.52, y0+L*.90*k], [0, y0+L*k*1.02]])
    def out(k, y0): a = h(k, y0); return cr(np.vstack([a[:-1]*[-1, 1], a[::-1]]), 40)
    return Piece([out(1., 0)], gap=gap, shard=0, g=g, eng=[(out(.62, L*.06), .34), (np.array([[0, L*.12], [0, L*.52]]), .30)])


def ring(n, r, L, W, rng, a0=0., off=(0, 0), order=None, jitter=.05, lean=(0, 0), **kw):
    """꽃잎 고리. lean: 이 방향으로 기울어 가까운 잎이 길어진다."""
    out = []; idx = list(range(0, n, 2))+list(range(1, n, 2)) if order is None else order; ln = np.asarray(lean, float)
    for i in idx:
        a = a0+TAU*i/n+rng.normal(0, jitter); d = unit(a); k = 1+float(d@ln)+rng.normal(0, .035); q = petal(L*k, W*(.35+.65*k)*(1+rng.normal(0, .04)), rng, **kw)
        out += place([q], np.asarray(off, float)+d*r*k, a-math.pi/2)
    return out


def peony_front(R, rng, face=(-.10, .10), stamens=True):
    """정면(살짝 비스듬한) 모란. face: 꽃이 바라보는 쪽(안쪽 켜가 이만큼·R 밀린다)."""
    f = np.asarray(face, float)*R; ln = -np.asarray(face, float)*.75; a0 = rng.random()*TAU; out = []
    out += ring(9, .40*R, .60*R, .335*R, rng, a0, f*.0, scal=3, amp=.085, veins=5, lean=ln, shard=.36*R)
    out += ring(8, .20*R, .56*R, .300*R, rng, a0+.35, f*.5, scal=3, amp=.095, veins=5, lean=ln*.8, shard=.34*R)
    out += ring(6, .06*R, .44*R, .250*R, rng, a0+.2, f*.95, scal=2, amp=.11, veins=3, lean=ln*.4, shard=.34*R)
    c = f*1.1
    if stamens:
        m = 11
        for i in range(m): a = a0+TAU*i/m; out.append(Piece([ellipse(c+unit(a)*.205*R*(1+rng.normal(0, .05)), max(.60, .032*R), n=12)], gap=.40, shard=0, kind='wire'))
        for i in range(5): out += place([petal(.155*R, .085*R, rng, scal=0, veins=0, shard=0, gap=.42)], c, a0+TAU*i/5)
        out.append(Piece([ellipse(c, .042*R, n=12)], gap=.35, shard=0, kind='wire'))
    return out


def peony_side(R, rng, open_=1., stem_dir=None):
    """옆모습 모란(축 +Y, 꽃받침이 원점 아래). 고려·조선 모란당초의 부채꼴 꽃."""
    out = []; b = np.array([0, -.36*R])
    def P(a, L, W, **kw): return place([petal(L*R*(1+rng.normal(0, .03)), W*R*(1+rng.normal(0, .04)), rng, **kw)], b, a+rng.normal(0, .025))
    # 맨 뒤: 위로 솟은 잎
    for a in (-.62, .62, -.24, .24): out += P(a*open_, 1.30, .36, scal=3, amp=.07, shard=.40*R)
    # 양옆으로 늘어지는 넓은 잎
    for a in (-1.62, 1.62): out += P(a*open_, .98, .33, scal=3, amp=.09, waist=.60, shard=.36*R)
    for a in (-1.12, 1.12): out += P(a*open_, 1.16, .38, scal=3, amp=.08, shard=.38*R)
    # 가운데 켜
    for a in (-.70, .70): out += P(a*open_, .96, .33, scal=3, amp=.09, shard=.36*R)
    out += P(0, 1.04, .34, scal=3, amp=.08, shard=.36*R)
    # 앞 켜: 오므린 잎
    for a in (-.98, .98): out += P(a*open_, .70, .27, scal=2, amp=.10, veins=3, shard=.34*R)
    for a in (-.36, .36): out += P(a*open_, .74, .27, scal=2, amp=.10, veins=3, shard=.34*R)
    out += P(0, .52, .22, scal=0, veins=3, shard=.34*R)
    # 꽃받침
    for a, l in ((-1.15, .34), (1.15, .34), (-.5, .30), (.5, .30), (0, .27)): out += place(leaf([[0, 0], [0, l*R*.5], [0, l*R]], .085*R, 0, rng=rng, split=False, vein=False, shard=0), b-[0, .05*R], a)
    out.append(Piece([ellipse(b-[0, .04*R], .115*R, .085*R)], shard=0, kind='wire'))
    return out


def bud(R, rng):
    """꽃봉오리(축 +Y)."""
    out = []; b = np.array([0, -.8*R])
    def P(a, L, W, **kw): return place([petal(L*R, W*R, rng, **kw)], b, a)
    for a in (-.50, .50): out += P(a, 1.55, .44, scal=2, amp=.06, veins=3, waist=.56)
    for a in (-.20, .20): out += P(a, 1.78, .44, scal=0, veins=3, waist=.52)
    out += P(0, 1.42, .40, scal=0, veins=3, waist=.50, tip=.05)
    for a, l in ((-.85, .72), (.85, .72), (0, .62)): out += place(leaf([[0, 0], [0, l*R*.5], [0, l*R]], .17*R, 0, rng=rng, split=False, vein=False, shard=0), b-[0, .08*R], a)
    out.append(Piece([ellipse(b-[0, .06*R], .20*R, .15*R, n=16)], shard=0, kind='wire'))
    return out


def mum(R, rng, n=16):
    """국화: 가는 꽃잎 두 켜와 황동 꽃술."""
    a0 = rng.random(); out = []
    out += ring(n, .34*R, .66*R, .62*math.pi*R/n*.80, rng, a0, scal=0, veins=1, jitter=.012, waist=.70, base=.30, shard=0, gap=.48, order=range(n))
    out += ring(n//2+1, .17*R, .40*R, .36*math.pi*R/(n//2)*.62, rng, a0+.2, scal=0, veins=0, jitter=.012, waist=.66, base=.30, shard=0, gap=.48, order=range(n//2+1))
    out.append(Piece([ellipse((0, 0), .17*R, n=18)], shard=0, gap=.5, kind='wire'))
    return out


# ───────────────────────── 무늬: 나비 ─────────────────────────
def butterfly(S, rng, fold=.62):
    """나비(머리 +Y, 날개폭 약 2S). fold: 오른쪽 날개를 접어 비스듬히 난 모습."""
    fw = np.array([[.05, .12], [.30, .52], [.66, .86], [.96, 1.0], [1.06, .90], [1.00, .66], [.90, .42], [.80, .20], [.46, .08], [.10, .01]])
    hw = np.array([[.05, .03], [.40, .06], [.76, .06], [.92, -.10], [.90, -.34], [.74, -.54], [.66, -.76], [.60, -.98], [.50, -.96], [.50, -.70], [.36, -.60], [.16, -.36]])
    F, H = cr(fw, 90, True), cr(hw, 100, True); out = []
    def side(m, sx):
        T = np.diag([m*sx*S, S]); o = []
        def scl(P, k, root): return root+(P-root)*k
        rF, rH = np.array([.06, .08]), np.array([.08, .0]); rad = lambda root, a0, a1, r0, r1, n: [(np.stack([root+unit(a)*r0, root+unit(a+.05)*r1]), .32) for a in np.linspace(a0, a1, n)]
        o.append(Piece([H], shard=.42, eng=rad(rH, -1.35, .02, .55, 1.0, 11), jit=.2)); o.append(Piece([scl(H, .66, rH)*[1, 1]], shard=.36, eng=rad(rH, -1.2, -.05, .18, .62, 6), gap=.62/S))
        for a, r in ((-.20, .70), (-.50, .72), (-.82, .72)): o.append(Piece([ellipse(rH+unit(a)*r, .050)], shard=0, gap=.5/S))
        o.append(Piece([F], shard=.44, eng=rad(rF, .12, 1.06, .72, 1.36, 14), jit=.2)); o.append(Piece([scl(F, .70, rF)], shard=.36, eng=rad(rF, .25, 1.0, .2, .9, 5), gap=.62/S))
        o.append(Piece([scl(cr(np.array([[.12, .14], [.34, .46], [.52, .60], [.60, .50], [.46, .26]]), 40, True), .92, rF)], shard=0, gap=.62/S))
        for a, r in ((.30, .86), (.52, .98), (.72, 1.10)): o.append(Piece([ellipse(rF+unit(a)*r, .052)], shard=0, gap=.5/S))
        for p in o: p.shard *= S; p.gap = .62
        return [p.xf(T, np.zeros(2)) for p in o]
    out += side(1, fold); out += side(-1, 1.)
    for m, sx in ((1, .75), (-1, 1.)):
        a = curl((.03*m*S, .20*S), math.pi/2-m*.38, .72*S, -m*.3/S, -m*2.4/S, 30); out.append(Piece([ribbon(a, np.linspace(.75, .5, 30))], shard=0, gap=.4, kind='wire')); out.append(ball(a[-1], .75, kind='wire', gap=.3))
    # 몸통 세 마디
    out.append(Piece([ellipse((0, -.22*S), .060*S, .27*S)], shard=0, eng=[(np.array([[-.1*S, y*S], [.1*S, y*S]]), .3) for y in (-.40, -.32, -.24, -.16, -.08)]))
    out.append(Piece([ellipse((0, .09*S), .075*S, .115*S)], shard=0)); out.append(Piece([ellipse((0, .235*S), .058*S, .058*S)], shard=0))
    return out


# ───────────────────────── 무늬: 학 ─────────────────────────
def feather(b, a, L, W, bend, rng, g=None, shaft=True, gap=.5, tip=.8):
    """깃털 하나: 밑동 b, 방향 a."""
    s = curl(b, a-bend*.5, L, bend/L, bend/L, 26); t = np.linspace(0, 1, 26); w = W*np.clip(.62+.38*np.sin(np.pi*np.clip(t*1.1, 0, 1)), 0, 1)*np.clip((1-t)/.16, 0, 1)**.5*np.clip(t/.06+.55, 0, 1); w[-1] = 0
    n = normals(s); poly = np.vstack([s+n*w[:, None]*.5, (s-n*w[:, None]*.5)[::-1]]); eng = [(s[2:-3], .28)] if shaft else []
    return Piece([poly], gap=gap, eng=eng, shard=max(5., L*.55), g=g, jit=.16)


def crane(S, rng, near=1., far=.86):
    """나는 학(머리 +X, 다리 -X). S: 몸 기준 길이(mm). 날개를 위아래로 편 운학문 자세."""
    out = []; lerp = lambda a, b, t: np.asarray(a, float)*(1-t)+np.asarray(b, float)*t
    # 다리
    for dy, l in ((.020, 1.02), (-.030, .94)):
        leg = cr([(-.36, dy), (-.70, dy*1.6-.02), (-.36-l*.72, dy*2.2-.075)], 24)*S; out.append(Piece([ribbon(leg, np.linspace(1.25, .8, len(leg)))], shard=0, gap=.45))
        e = leg[-1]
        for d in (-.30, .06, .40): out.append(Piece([ribbon(np.stack([e, e+unit(math.pi+.20+d)*.085*S]), .72)], shard=0, gap=.25))
    # 꽁지
    for i, a in enumerate(np.linspace(-.46, .46, 7)): out.append(feather(np.array([-.28, -.01+.03*a])*S, math.pi-a*.9, (.36+.05*math.cos(a*3))*S, .078*S, a*.3, rng, g=(.55+.05*i) % 1))
    def wing(m, k, back):
        """m=+1 위 날개, -1 아래 날개. k 크기."""
        o = []; sh, wr, tp = np.array([.10, .05*m]), np.array([.30, .46*m])*[1, k], np.array([.04-back, 1.0*m])*[1, k]; f = 1 if m > 0 else -1; gg = rng.random()*.3
        # 첫째날개깃(손끝) — 바깥에서 안으로
        np_, ns = 9, 9
        for i in range(ns):       # 둘째날개깃(팔)
            t = i/(ns-1); b = lerp(sh, wr, t); a = math.pi-f*lerp(.10, .62, t); o.append(feather(b*S, a, lerp(.40, .55, t)*S*k, .098*S*k, f*.20, rng, g=(gg+.32+.05*i) % 1))
        for i in range(np_):
            t = i/(np_-1); b = lerp(wr, tp, t*.62); a = math.pi-f*lerp(.70, 1.52, t**.9); o.append(feather(b*S, a, lerp(.57, .62, math.sin(t*2.2))*S*k, .092*S*k, f*.26, rng, g=(gg+.75+.045*i) % 1))
        for i in range(8):        # 덮깃 두 켜
            t = i/7; b = lerp(sh, wr, t); a = math.pi-f*lerp(.10, .62, t); o.append(feather(b*S+unit(a)*.0, a, lerp(.22, .30, t)*S*k, .098*S*k, f*.12, rng, g=(gg+.15+.03*i) % 1, shaft=False))
        for i in range(7):
            t = i/6; b = lerp(wr, tp, t*.60); a = math.pi-f*lerp(.68, 1.50, t); o.append(feather(b*S, a, lerp(.31, .24, t)*S*k, .092*S*k, f*.12, rng, g=(gg+.2+.03*i) % 1, shaft=False))
        # 앞 가장자리 뼈
        e = cr(np.array([[.02, .02*m], [.16, .20*m], sh*0+wr+[.020, 0], lerp(wr, tp, .38)+[.030, 0], lerp(wr, tp, .72)+[.012, 0]]), 40)*S
        o.append(Piece([ribbon(e, np.interp(np.linspace(0, 1, len(e)), [0, .2, .5, .8, 1], [.02, .105, .10, .075, .02])*S*k)], shard=5., eng=[(e[4:-4], .28)])); return o
    out += wing(-1, far, .10)
    # 몸
    body = cr(np.array([(-.34, .0), (-.22, .085), (.02, .125), (.24, .085), (.36, .030), (.35, -.020), (.22, -.075), (.0, -.110), (-.22, -.065)]), 60, True)*S
    sc = []
    for r in range(4):
        for i in range(4+(r % 2)):
            c = np.array([-.17+.095*r, (-.075+.045*i-(.022 if r % 2 else 0))])*S; t = np.linspace(-1.1, 1.1, 8); sc.append((c+np.stack([-np.cos(t), np.sin(t)], -1)*.040*S, .28))
    out.append(Piece([body], shard=.20*S, eng=sc))
    out += wing(1, near, .02)
    # 목·머리·부리
    nk = cr([(.27, .0), (.44, .045), (.62, .030), (.78, .075), (.90, .105)], 40)*S; out.append(Piece([ribbon(nk, np.interp(np.linspace(0, 1, len(nk)), [0, .3, .8, 1], [.12, .075, .052, .055])*S)], shard=.16*S, eng=[(nk[3:-6]+[0, .012*S], .28)]))
    bk = np.array([(.955, .148), (1.17, .168), (.958, .100)])*S; out.append(Piece([bk], shard=0, gap=.4)); out.append(Piece([ellipse(np.array([.915, .120])*S, .058*S, .043*S, .25)], shard=0, gap=.4))
    out.append(Piece([ellipse(np.array([.915, .150])*S, .034*S, .020*S, .25)], shard=0, gap=.3, kind='wire'))
    return out


# ───────────────────────── 무늬: 구름 ─────────────────────────
def cloud(S, rng, tail=1.):
    """여의(영지)머리 구름 + 흐르는 꼬리(-X 쪽). 소용돌이는 옻칠 골로 판다."""
    out = []; sp = lambda c, r0, a0, turns, k, n=46: np.asarray(c, float)+np.stack([np.cos(a0+k*np.linspace(0, turns*TAU, n)), np.sin(a0+k*np.linspace(0, turns*TAU, n))], -1)*np.linspace(r0, r0*.16, n)[:, None]
    if tail:
        for (y0, L, w, c) in ((-.10, 1.55, .20, .20), (-.44, 1.95, .20, -.10), (-.28, 2.75, .27, .06)):
            s = cr([(.10, y0+.04), (-.55, y0-.05), (-.30*L-.35, y0+c*.7), (-.62*L-.2, y0+c*.1), (-.85*L-.1, y0+c*1.2), (-L-.1, y0+c*1.0)], 70)*S*[tail, 1]; t = np.linspace(0, 1, len(s))
            out.append(Piece([ribbon(s, w*S*np.clip(1-t, 0, 1)**.6*np.clip(.6+t*2, 0, 1)+.04)], shard=7., gap=.55, eng=[(s[8:-12], .28)]))
    half = np.array([(0, -.20), (.26, -.34), (.62, -.42), (.94, -.22), (1.00, .10), (.80, .36), (.52, .38), (.50, .60), (.34, .88), (0, 1.0)])
    H = np.vstack([half, (half[1:-1]*[-1, 1])[::-1]]); c = []
    for k in (1, -1): c.append((sp((.60*k, -.02), .30, math.pi/2 if k > 0 else math.pi/2, 1.35, k)*S, .62))
    c += [(sp((.0, .52), .30, -math.pi*.75, 1.2, -1)*S, .62), (cr([(-.50, .36), (-.26, .16), (0, .10), (.26, .16), (.50, .36)], 24)*S, .62)]
    out.append(Piece([cr(H, 90, True)*S], shard=S*.62, lines=c)); return out


# ───────────────────────── 글자 ─────────────────────────
def glyph_polys(font, ch, size, tol=14):
    """fontTools 글꼴에서 글자 윤곽을 다각형으로. 잉크 상자 중심이 원점, em=size(mm)."""
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    gs = font.getGlyphSet(); nm = font.getBestCmap()[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[nm].draw(pen); out = []; cur = []
    for op, a in pen.value:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a); p0 = cur[-1]
            for i in range(len(pts)-1):
                c = pts[i]; e = pts[i+1] if i == len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2, (pts[i][1]+pts[i+1][1])/2)
                for t in np.linspace(0, 1, tol)[1:]: cur.append(((1-t)**2*p0[0]+2*(1-t)*t*c[0]+t*t*e[0], (1-t)**2*p0[1]+2*(1-t)*t*c[1]+t*t*e[1]))
                p0 = e
        elif op == 'curveTo': cur += [tuple(q) for q in bez(cur[-1], *a, tol)[1:]]
        elif op in ('closePath', 'endPath'):
            if len(cur) > 2: out.append(np.array(cur, float))
            cur = []
    P = np.vstack(out); c = (P.min(0)+P.max(0))/2; k = size/font['head'].unitsPerEm; return [(q-c)*k for q in out]


# ───────────────────────── 미리보기용 자개 빛 ─────────────────────────
def film_rgb(g, slope=0., sat=.30):
    """박막 간섭색 근사(미리보기·대체 색 지도용). g: 조각 난수, slope: 보는 각도 변화(nm)."""
    t = 335+235*np.asarray(g, float)+slope; f = np.stack([.5-.5*np.cos(4*np.pi*1.54*t/l) for l in (625., 540., 455.)], -1)
    f = f/(f.max(-1, keepdims=True)*.6+.4); m = f.mean(-1, keepdims=True); c = np.array([.86, .87, .84])*(.72+.22*m+sat*(f-m)); return np.clip(c, 0, 1)


def shade_flat(cv, light=(.35, .5), bg=(.030, .022, .018)):
    """화판을 평면 자개처럼 칠한 RGB(0..1 sRGB)."""
    m = cv.arr('pearl').astype(np.float32)/255; g = cv.arr('g').astype(np.float32)/255; e = cv.arr('eng').astype(np.float32)/255; w = cv.arr('wire').astype(np.float32)/255
    H, W = m.shape; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); sl = 70*np.sin(X/W*9+Y/H*4+g*6)
    c = film_rgb(g, sl)*(.74+.36*np.sin(g*37)[..., None]**2); c = c*(1-.72*e[..., None]); br = np.array([.86, .62, .28])
    out = np.array(bg)*np.ones((H, W, 1)); out = out*(1-m[..., None])+c*m[..., None]; out = out*(1-w[..., None])+br*w[..., None]; return np.clip(out, 0, 1)
