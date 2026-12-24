"""카드 그림 엔진 — 붓선·채색·바림·금박을 벡터로 그려 '색 판'과 '금박 판'을 동시에 만든다.

좌표 단위는 마스터 카드 픽셀(768×1074, y 아래쪽). 모든 그리기는 색 판과 금박 판에 똑같이 겹쳐지므로
금박 위에 다른 것을 덧칠하면 금박 판에서도 그 자리가 지워진다.
"""
import cairo, math, os, functools
import numpy as np
from contextlib import contextmanager
from scipy.ndimage import gaussian_filter, map_coordinates

CW, CH = 768, 1074
ROOT = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/cards/'
FONTS = ROOT+'fonts/'

# ───────────────────────── 안료 ─────────────────────────
INK = '#1a1614'      # 먹
RED = '#b32318'      # 진사
GOLD = '#dba94a'     # 금박
GOLD_D = '#b07f2a'   # 어두운 금(금니 그늘)
PAPER = '#f5eee0'    # 한지
SKINLINE = '#6e3a2a' # 살결 윤곽(대자색)


def hexc(s):
    if not isinstance(s, str): return tuple(s)
    s = s.lstrip('#'); return tuple(int(s[i:i+2], 16)/255 for i in (0, 2, 4))


def mix(a, b, t): a, b = hexc(a), hexc(b); return tuple(x+(y-x)*t for x, y in zip(a, b))
def dark(c, t=.3): return mix(c, '#140c0a', t)
def lite(c, t=.3): return mix(c, '#fff6e4', t)


# ───────────────────────── 곡선 ─────────────────────────
def _hobby_open(z, curl=1.0):
    n = len(z)-1
    if n == 1: return [(z[0], z[0]+(z[1]-z[0])/3, z[1]-(z[1]-z[0])/3, z[1])]
    dz = np.diff(z); d = np.maximum(np.abs(dz), 1e-9); a = np.angle(dz)
    psi = np.zeros(n+1); psi[1:n] = (a[1:]-a[:-1]+np.pi) % (2*np.pi)-np.pi
    A = np.zeros((n+1, n+1)); b = np.zeros(n+1)
    A[0, 0] = curl+2; A[0, 1] = 2*curl+1; b[0] = -(2*curl+1)*psi[1]
    for k in range(1, n):
        A[k, k-1] = 1/d[k-1]; A[k, k] = 2/d[k-1]+2/d[k]; A[k, k+1] = 1/d[k]; b[k] = -2/d[k-1]*psi[k]-1/d[k]*psi[k+1]
    A[n, n-1] = 2*curl+1; A[n, n] = curl+2
    th = np.linalg.solve(A, b); ph = -psi-th
    return _segs(z, dz, th[:-1], ph[1:])


def _hobby_closed(z):
    n = len(z); dz = np.roll(z, -1)-z; d = np.maximum(np.abs(dz), 1e-9); a = np.angle(dz)
    psi = (a-np.roll(a, 1)+np.pi) % (2*np.pi)-np.pi; A = np.zeros((n, n)); b = np.zeros(n)
    for k in range(n):
        p, q = (k-1) % n, (k+1) % n
        A[k, p] += 1/d[p]; A[k, k] += 2/d[p]+2/d[k]; A[k, q] += 1/d[k]; b[k] = -2/d[p]*psi[k]-1/d[k]*psi[q]
    th = np.linalg.solve(A, b); ph = -psi-th
    return _segs(np.r_[z, z[:1]], dz, th, np.roll(ph, -1))


def _segs(z, dz, th, ph):
    s2 = math.sqrt(2); s5 = math.sqrt(5); out = []
    for k in range(len(dz)):
        t, p = th[k], ph[k]
        def rho(t, p):
            return (2+s2*(math.sin(t)-math.sin(p)/16)*(math.sin(p)-math.sin(t)/16)*(math.cos(t)-math.cos(p)))/(1+.5*(s5-1)*math.cos(t)+.5*(3-s5)*math.cos(p))/3
        r, s = max(.05, min(rho(t, p), 3)), max(.05, min(rho(p, t), 3))
        out.append((z[k], z[k]+np.exp(1j*t)*dz[k]*r, z[k+1]-np.exp(-1j*p)*dz[k]*s, z[k+1]))
    return out


def _sample(segs, step):
    P = []
    for a, b, c, d in segs:
        L = abs(b-a)+abs(c-b)+abs(d-c); n = max(2, int(L/step)+1); t = np.arange(n)/n; u = 1-t
        P.append(u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d)
    P.append(np.array([segs[-1][3]])); return np.concatenate(P)


def H(pts, closed=False, step=1.6):
    """점들을 지나는 유려한 곡선(METAPOST 의 Hobby 스플라인). 점이 (x,y,1) 이면 그 점은 모난 꺾임."""
    pts = [tuple(p) for p in pts]; cor = [len(p) > 2 and bool(p[2]) for p in pts]; z = np.array([complex(p[0], p[1]) for p in pts])
    keep = [0]+[i for i in range(1, len(z)) if abs(z[i]-z[i-1]) > 1e-6]; z = z[keep]; cor = [cor[i] for i in keep]
    if closed and abs(z[0]-z[-1]) < 1e-6: z = z[:-1]; cor = cor[:-1]
    n = len(z)
    if closed and not any(cor): w = _sample(_hobby_closed(z), step)[:-1]
    else:
        if closed:
            k = cor.index(True); z = np.r_[z[k:], z[:k+1]]; cor = cor[k:]+cor[:k+1]
        brk = [0]+[i for i in range(1, len(z)-1) if cor[i]]+[len(z)-1]; parts = []
        for a, b in zip(brk[:-1], brk[1:]): parts.append(_sample(_hobby_open(z[a:b+1]), step)[:-1])
        w = np.concatenate(parts+[z[-1:]])
        if closed: w = w[:-1]
    return np.stack([w.real, w.imag], -1)


def Hc(pts, step=1.6): return H(pts, True, step)
def P(pts): return np.asarray(pts, float).reshape(-1, 2)


def path(d, step=1.6):
    """SVG 문자열(M L H V C S Q A Z) → 윤곽 목록."""
    import re
    tok = re.findall(r'[MLHVCSQZmlhvcsqz]|-?\d*\.?\d+(?:e-?\d+)?', d); i = 0; cur = 0j; st = 0j; out = []; pl = []; last = None; cmd = None
    def num():
        nonlocal i; v = float(tok[i]); i += 1; return v
    while i < len(tok):
        if tok[i].isalpha(): cmd = tok[i]; i += 1
        rel = cmd.islower(); C = cmd.upper(); o = cur if rel else 0j
        if C == 'M': cur = o+complex(num(), num()); st = cur; pl and out.append(pl); pl = [cur]; cmd = 'l' if rel else 'L'; last = None
        elif C == 'L': cur = o+complex(num(), num()); pl.append(cur); last = None
        elif C == 'H': cur = complex((cur.real if rel else 0)+num(), cur.imag); pl.append(cur); last = None
        elif C == 'V': cur = complex(cur.real, (cur.imag if rel else 0)+num()); pl.append(cur); last = None
        elif C in 'CSQ':
            if C == 'C': b = o+complex(num(), num()); c = o+complex(num(), num()); e = o+complex(num(), num())
            elif C == 'S': b = 2*cur-last if last is not None else cur; c = o+complex(num(), num()); e = o+complex(num(), num())
            else: q = o+complex(num(), num()); e = o+complex(num(), num()); b = cur+2/3*(q-cur); c = e+2/3*(q-e)
            pl += list(_sample([(cur, b, c, e)], step)[1:]); last = c; cur = e
        elif C == 'Z': out.append(pl); pl = []; cur = st; last = None
    if pl: out.append(pl)
    return [np.stack([np.real(p), np.imag(p)], -1) for p in out if len(p) > 1]


def circ(x, y, r, ry=None, n=None, a0=0, a1=2*np.pi, rot=0):
    """원/타원/호."""
    ry = r if ry is None else ry; full = abs(a1-a0) >= 2*np.pi-1e-6; n = n or max(int(9+7*abs(a1-a0)), int(max(r, ry)*abs(a1-a0)/1.6)); t = np.linspace(a0, a1, n, endpoint=not full)
    p = np.stack([r*np.cos(t), ry*np.sin(t)], -1); c, s = math.cos(rot), math.sin(rot); return p@np.array([[c, s], [-s, c]])+(x, y)


def star(x, y, r, r2, n, rot=-np.pi/2): t = rot+np.arange(2*n)*np.pi/n; q = np.where(np.arange(2*n) % 2, r2, r); return np.stack([x+q*np.cos(t), y+q*np.sin(t)], -1)
def rect(x, y, w, h): return P([(x, y), (x+w, y), (x+w, y+h), (x, y+h)])


def rrect(x, y, w, h, r):
    q = np.linspace(0, np.pi/2, max(4, int(r))); c = []
    for cx, cy, a in ((x+w-r, y+r, -np.pi/2), (x+w-r, y+h-r, 0), (x+r, y+h-r, np.pi/2), (x+r, y+r, np.pi)): c.append(np.stack([cx+r*np.cos(a+q), cy+r*np.sin(a+q)], -1))
    return np.concatenate(c)


def spiral(x, y, r0, r1, turns, a0=0, n=None, p=1.0):
    """(x,y) 중심, r0(바깥)→r1(안) 로 감기는 나선. turns 음수 = 반대로 감김."""
    n = n or int(40+abs(turns)*max(r0, r1)*4); t = np.linspace(0, 1, n); r = r0+(r1-r0)*t**p; a = a0+turns*2*np.pi*t; return np.stack([x+r*np.cos(a), y+r*np.sin(a)], -1)


def mir(p, cx=0.0):
    """세로축 x=cx 대칭."""
    if isinstance(p, list): return [mir(q, cx) for q in p]
    q = np.array(p, float); q[:, 0] = 2*cx-q[:, 0]; return q[::-1]


def xf(p, x=0, y=0, s=1.0, rot=0.0, fx=False, sy=None):
    """점(목록)에 배율→회전→이동. fx = 좌우 뒤집기."""
    if isinstance(p, list): return [xf(q, x, y, s, rot, fx, sy) for q in p]
    q = np.array(p, float)*(s if sy is None else np.array([s, sy]))
    if fx: q[:, 0] *= -1
    c, k = math.cos(rot), math.sin(rot); return q@np.array([[c, k], [-k, c]])+(x, y)


def resample(p, step=1.6, closed=False):
    p = np.asarray(p, float)
    if closed: p = np.vstack([p, p[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(2, int(d[-1]/step)+1); t = np.linspace(0, d[-1], n)
    q = np.stack([np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])], -1); return q[:-1] if closed else q


def along(p, t):
    """폴리라인의 길이 비율 t(스칼라/배열) 위치와 접선 각도."""
    p = np.asarray(p, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; s = np.asarray(t, float)*d[-1]
    x, y = np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1]); e = max(d[-1]*.004, .5)
    tx = np.interp(s+e, d, p[:, 0])-np.interp(s-e, d, p[:, 0]); ty = np.interp(s+e, d, p[:, 1])-np.interp(s-e, d, p[:, 1]); return np.stack([x, y], -1), np.arctan2(ty, tx)


def between(a, b, t, n=None):
    """두 곡선 사이를 t 로 보간한 곡선(천 결·머리카락 결)."""
    n = n or max(len(a), len(b)); u = np.linspace(0, 1, n); pa, _ = along(a, u); pb, _ = along(b, u); return pa+(pb-pa)*np.asarray(t).reshape(-1, 1) if np.ndim(t) else pa+(pb-pa)*t


def bbox(p):
    q = np.concatenate(p) if isinstance(p, list) else p; return q[:, 0].min(), q[:, 1].min(), q[:, 0].max(), q[:, 1].max()


# ───────────────────────── 붓선 ─────────────────────────
PROF = {
    'both': [(0, .12), (.08, .62), (.3, 1), (.6, .95), (.9, .5), (1, .06)],
    'in':   [(0, .10), (.12, .62), (.4, 1), (.8, 1), (1, .85)],
    'out':  [(0, .85), (.15, 1), (.5, .92), (.85, .45), (1, .05)],
    'flat': [(0, .8), (.1, 1), (.9, 1), (1, .8)],
    'mid':  [(0, .05), (.25, .55), (.5, 1), (.75, .55), (1, .05)],
    'even': [(0, 1), (1, 1)],
    'brush': [(0, .55), (.06, 1.05), (.2, .85), (.55, .95), (.85, .55), (1, .04)],
    'hook': [(0, .9), (.1, 1.15), (.3, .8), (.7, .7), (.95, .28), (1, .05)],
}


def _prof(prof, t):
    k = PROF[prof] if isinstance(prof, str) else prof; x = [q[0] for q in k]; y = [q[1] for q in k]
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(x, y)(t) if len(k) > 2 else np.interp(t, x, y)


def ink_poly(p, w, prof='both', jit=.0, seed=0, nib=None):
    """폭이 변하는 붓선 → 채울 다각형. nib=(각도, 세기): 방향에 따라 굵기를 바꾸는 납작붓 효과."""
    p = np.asarray(p, float)
    if len(p) < 2: return np.zeros((0, 2))
    d = np.hypot(*np.diff(p, axis=0).T); p = p[np.r_[True, d > 1e-6]]
    if len(p) < 2: return np.zeros((0, 2))
    if len(p) < 6: p = resample(p, max(.4, np.hypot(*np.ptp(p, axis=0))/14))
    d = np.hypot(*np.diff(p, axis=0).T); s = np.r_[0, np.cumsum(d)]; t = s/s[-1]; g = np.gradient(p, axis=0); g /= np.hypot(*g.T)[:, None]+1e-9
    ww = w*np.maximum(_prof(prof, t), .02)
    if jit: r = np.random.default_rng(seed); k = r.random(3)*6.28; ww = ww*(1+jit*(np.sin(s*.045+k[0])+.6*np.sin(s*.11+k[1])+.4*np.sin(s*.23+k[2])))
    if nib: a = np.arctan2(g[:, 1], g[:, 0]); ww = ww*(1+nib[1]*np.cos(2*(a-nib[0])))
    n = np.stack([-g[:, 1], g[:, 0]], -1)*ww[:, None]*.5
    def cap(c, v, m):   # 둥근 붓끝
        a = np.linspace(0, np.pi, 7)[1:-1]; u = np.array([v[1], -v[0]])*m; return c+np.outer(np.cos(a), v)+np.outer(np.sin(a), u)
    return np.concatenate([p+n, cap(p[-1], n[-1], 1), (p-n)[::-1], cap(p[0], -n[0], 1)])


def outline_poly(p, w, light=(-.45, -.9), k=.4, lo=.45):
    """닫힌 외곽선: 빛 반대쪽이 굵고 빛 쪽이 가는 선(윤곽의 강약)."""
    p = resample(p, 1.5, True); g = np.roll(p, -1, 0)-np.roll(p, 1, 0); g /= np.hypot(*g.T)[:, None]+1e-9; n = np.stack([g[:, 1], -g[:, 0]], -1)
    area = np.sum(p[:, 0]*np.roll(p[:, 1], -1)-np.roll(p[:, 0], -1)*p[:, 1]);
    if area < 0: n = -n
    L = np.array(light)/np.hypot(*light); ww = w*np.clip(1-k*(n@L), lo, 2); ww = gaussian_filter(ww, 6, mode='wrap'); a = p+n*ww[:, None]*.5; b = p-n*ww[:, None]*.5
    return [a, b[::-1]]


# ───────────────────────── 그림판 ─────────────────────────
class Art:
    def __init__(s, w=CW, h=CH, scale=2):
        s.w, s.h, s.s = w, h, scale
        s.C = cairo.ImageSurface(cairo.Format.RGBA128F, w*scale, h*scale); s.c = cairo.Context(s.C); s.c.scale(scale, scale)
        s.F = cairo.ImageSurface(cairo.FORMAT_ARGB32, w*scale, h*scale); s.f = cairo.Context(s.F); s.f.scale(scale, scale)
        s.M = np.eye(3); s.k = 1.0; s._seed = 1

    # 변환 스택 ---------------------------------------------------------
    @contextmanager
    def at(s, x=0, y=0, sc=1.0, rot=0.0, fx=False, sy=None):
        o, k = s.M, s.k; c, d = math.cos(rot), math.sin(rot); sy = sc if sy is None else sy; q = -1 if fx else 1
        s.M = o@np.array([[c, -d, x], [d, c, y], [0, 0, 1.]])@np.diag([sc*q, sy, 1.]); s.k = k*math.sqrt(abs(sc*sy))
        try: yield s
        finally: s.M, s.k = o, k

    def t(s, p):
        if isinstance(p, list): return [s.t(q) for q in p]
        p = np.asarray(p, float); return p if s.M is None else p@s.M[:2, :2].T+s.M[:2, 2]

    @staticmethod
    def _emit(c, p):
        c.new_path()
        for q in (p if isinstance(p, list) else [p]):
            if len(q) < 2: continue
            q = q.tolist(); c.move_to(*q[0]); lt = c.line_to
            for x, y in q[1:]: lt(x, y)
            c.close_path()

    def _raw(s, p, col, a, foil, rule=cairo.FILL_RULE_WINDING):
        r, g, b = hexc(col)
        for c, src in ((s.c, (r, g, b, a)), (s.f, (foil, foil, foil, a))): c.set_fill_rule(rule); s._emit(c, p); c.set_source_rgba(*src); c.fill()

    @staticmethod
    def _foil(col, foil): return (1.0 if col in (GOLD, GOLD_D) else 0.0) if foil is None else float(foil)

    # 채색 -------------------------------------------------------------
    def fill(s, p, col=INK, a=1.0, foil=None, eo=False): s._raw(s.t(p), col, a, s._foil(col, foil), cairo.FILL_RULE_EVEN_ODD if eo else cairo.FILL_RULE_WINDING); return s

    def ink(s, p, w=3.0, col=INK, prof='both', a=1.0, jit=.05, foil=None, nib=None):
        """붓선. p 는 폴리라인 하나 또는 목록."""
        ps = p if isinstance(p, list) else [p]; s._seed += 1
        s._raw([ink_poly(s.t(q), w*s.k, prof, jit, s._seed+i, nib) for i, q in enumerate(ps)], col, a, s._foil(col, foil)); return s

    def line(s, p, w=2.0, col=INK, a=1.0, closed=False, foil=None, join=cairo.LINE_JOIN_ROUND, cap=cairo.LINE_CAP_ROUND):
        """굵기가 고른 선(금선·기하 문양)."""
        ps = s.t(p); ps = ps if isinstance(ps, list) else [ps]; r, g, b = hexc(col); fo = s._foil(col, foil)
        for c, src in ((s.c, (r, g, b, a)), (s.f, (fo, fo, fo, a))):
            c.new_path(); c.set_line_width(w*s.k); c.set_line_join(join); c.set_line_cap(cap); c.set_miter_limit(6)
            for q in ps:
                q = q.tolist(); c.move_to(*q[0])
                for x, y in q[1:]: c.line_to(x, y)
                if closed: c.close_path()
            c.set_source_rgba(*src); c.stroke()
        return s

    def edge(s, p, w=4.0, col=INK, a=1.0, k=.4, light=(-.45, -.9), foil=None):
        """닫힌 도형의 강약 있는 외곽선."""
        ps = p if isinstance(p, list) else [p]
        for q in ps: s._ring(s.t(q), w*s.k, col, a, k, light, s._foil(col, foil))
        return s

    def _ring(s, q, w, col, a, k, light, foil):
        A, B = outline_poly(q, w, light, k); r, g, b = hexc(col)
        for c, src in ((s.c, (r, g, b, a)), (s.f, (foil, foil, foil, a))):
            c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD); c.new_path()
            for z in (A, B):
                z = z.tolist(); c.move_to(*z[0])
                for x, y in z[1:]: c.line_to(x, y)
                c.close_path()
            c.set_source_rgba(*src); c.fill()

    @contextmanager
    def clip(s, p, eo=False):
        q = s.t(p)
        for c in (s.c, s.f): c.save(); c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD if eo else cairo.FILL_RULE_WINDING); s._emit(c, q); c.clip()
        try: yield s
        finally: s.c.restore(); s.f.restore()

    # 바림(번짐) --------------------------------------------------------
    def _mask(s, p, pad):
        """변환된 도형을 A8 로 굽는다 → (배열, x0, y0) 픽셀 단위."""
        x0, y0, x1, y1 = bbox(p); S = s.s; X0 = max(-200, int(math.floor(x0*S-pad))); Y0 = max(-200, int(math.floor(y0*S-pad))); X1 = min(s.w*S+200, int(math.ceil(x1*S+pad))); Y1 = min(s.h*S+200, int(math.ceil(y1*S+pad)))
        w, h = max(1, X1-X0), max(1, Y1-Y0); f = cairo.ImageSurface(cairo.FORMAT_A8, w, h); c = cairo.Context(f); c.translate(-X0, -Y0); c.scale(S, S); s._emit(c, p); c.set_source_rgba(1, 1, 1, 1); c.fill(); f.flush()
        return np.ndarray((h, f.get_stride()), np.uint8, f.get_data())[:, :w].astype(np.float32)/255, X0, Y0

    def _paint_mask(s, m, X0, Y0, col, a, foil=None):
        h, w = m.shape; r, g, b = hexc(col); st = cairo.ImageSurface.format_stride_for_width(cairo.FORMAT_A8, w); buf = np.zeros((h, st), np.uint8)
        dn = np.random.default_rng(h*w).random(m.shape, np.float32); buf[:, :w] = np.clip(m*a*255+dn*(m > .002), 0, 255).astype(np.uint8)
        f = cairo.ImageSurface.create_for_data(memoryview(buf), cairo.FORMAT_A8, w, h, st)
        tg = [(s.c, (r, g, b))]+([(s.f, (foil,)*3)] if foil is not None else [])
        for c, src in tg: c.save(); c.scale(1/s.s, 1/s.s); c.set_source_rgb(*src); c.mask_surface(f, X0, Y0); c.restore()

    def soft(s, p, col, a=.5, sig=8, foil=None):
        """가장자리가 번지는 얼룩(볼터치, 그늘). clip 안에서 쓰면 그 안에만 칠해진다."""
        q = s.t(p); sg = sig*s.k*s.s; m, x, y = s._mask(q, sg*3+2); s._paint_mask(gaussian_filter(m, sg), x, y, col, a, foil); return s

    def rim(s, p, col, a=.5, sig=10, dx=0, dy=0, gain=1.6):
        """도형 안쪽 가장자리를 따라 스미는 바림. dx,dy = 그늘이 지는 쪽(양수: 오른쪽/아래)."""
        q = s.t(p); S = s.s; sg = sig*s.k*S; m, x, y = s._mask(q, sg*2+4+max(abs(dx), abs(dy))*S); b = gaussian_filter(m, sg)
        if dx or dy: b = np.roll(b, (-int(round(dy*s.k*S)), -int(round(dx*s.k*S))), (0, 1))
        s._paint_mask(np.clip(m*(1-b)*gain, 0, 1)*m, x, y, col, a); return s

    def grad(s, p, c0, c1, p0, p1, a0=1.0, a1=1.0, foil=0):
        """두 점 사이 직선 그러데이션으로 채우기."""
        q = s.t(p); A, B = s.t(P([p0, p1])); g = cairo.LinearGradient(*A, *B); g.add_color_stop_rgba(0, *hexc(c0), a0); g.add_color_stop_rgba(1, *hexc(c1), a1)
        s.c.set_fill_rule(cairo.FILL_RULE_WINDING); s._emit(s.c, q); s.c.set_source(g); s.c.fill()
        if foil is not None:
            g2 = cairo.LinearGradient(*A, *B); g2.add_color_stop_rgba(0, foil, foil, foil, a0); g2.add_color_stop_rgba(1, foil, foil, foil, a1); s._emit(s.f, q); s.f.set_source(g2); s.f.fill()
        return s

    # 무늬 반복 ----------------------------------------------------------
    def tile(s, area, motif, w, h, rot=0.0, sc=1.0, ox=0, oy=0, brick=0.5, a=1.0):
        """area 안에 무늬 motif=[(윤곽목록, 색, 금박)] 를 w×h 격자로 반복(brick: 줄마다 어긋남 비율)."""
        x0, y0, x1, y1 = bbox(area); cx, cy = (x0+x1)/2, (y0+y1)/2; R = math.hypot(x1-x0, y1-y0)/2+max(w, h)*sc; nx, ny = int(R/(w*sc))+2, int(R/(h*sc))+2; c, d = math.cos(rot), math.sin(rot); off = []
        for j in range(-ny, ny+1):
            for i in range(-nx, nx+1):
                u, v = (i+(brick if j % 2 else 0))*w*sc+ox, j*h*sc+oy; X, Y = cx+u*c-v*d, cy+u*d+v*c
                if x0-w*sc < X < x1+w*sc and y0-h*sc < Y < y1+h*sc: off.append((X, Y))
        with s.clip(area):
            for paths, col, foil in motif:
                base = [xf(q, 0, 0, sc, rot) for q in paths]; s._raw(s.t([q+o for o in off for q in base]), col, a, float(foil))
        return s

    # 결과 --------------------------------------------------------------
    def arrays(s):
        """(rgb 프리멀티 해제 전, alpha, foil) float32"""
        s.C.flush(); s.F.flush(); H, W = s.h*s.s, s.w*s.s
        c = np.ndarray((H, W, 4), np.float32, s.C.get_data()).copy(); f = np.ndarray((H, s.F.get_stride()//4, 4), np.uint8, s.F.get_data())[:, :W, 2].astype(np.float32)/255
        return c[..., :3], c[..., 3], f


# ───────────────────────── 한지 바탕 ─────────────────────────
def _noise(h, w, cells, seed, oct=5, gain=.5, asp=1.0):
    r = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); a = 1.; tot = 0
    for o in range(oct):
        ny, nx = max(2, int(cells*2**o*h/w*asp))+3, int(cells*2**o)+3; g = r.random((ny, nx)).astype(np.float32); Y = np.linspace(1, ny-2.001, h); X = np.linspace(1, nx-2.001, w)
        out += a*map_coordinates(g, np.meshgrid(Y, X, indexing='ij'), order=3, mode='nearest'); tot += a; a *= gain
        if cells*2**(o+1) > w/3: break
    return out/tot-.5


@functools.lru_cache(maxsize=4)
def hanji(w, h, seed=7, dens=1.0):
    """따뜻한 상아빛 한지: 닥 섬유, 발 무늬, 옅은 구름결. 밝고 깨끗하게 유지한다. (h,w,3) sRGB 0..1"""
    r = np.random.default_rng(seed); base = np.array(hexc(PAPER), np.float32); S = w/CW
    big = _noise(h, w, 3, seed, 3); mid = _noise(h, w, 22, seed+1, 3); fine = _noise(h, w, 240, seed+2, 2)
    def fibres(n, L, lw, seed, curl=.6):
        q = np.random.default_rng(seed); f = cairo.ImageSurface(cairo.FORMAT_A8, w, h); c = cairo.Context(f); c.scale(S, S); c.set_line_cap(cairo.LINE_CAP_ROUND)
        for i in range(n):
            x, y = q.random()*CW, q.random()*h/S; a = q.normal(0, .9)+(np.pi/2 if q.random() < .35 else 0); l = L*(.35+q.random()**2*1.3); k = q.normal(0, curl); k2 = q.normal(0, curl); m = 10; pts = []
            for j in range(m+1): pts.append((x, y)); x += math.cos(a)*l/m; y += math.sin(a)*l/m; a += (k+(k2-k)*j/m)/m*2
            c.set_line_width(lw*(.5+q.random())); c.set_source_rgba(1, 1, 1, .25+.75*q.random()); c.move_to(*pts[0])
            for p in pts[1:]: c.line_to(*p)
            c.stroke()
        f.flush(); return np.ndarray((h, f.get_stride()), np.uint8, f.get_data())[:, :w].astype(np.float32)/255
    lt = fibres(int(620*dens), 120, 1.0, seed+10); dk = fibres(int(210*dens), 90, .75, seed+11); sp = fibres(int(46*dens), 26, 1.7, seed+12, 1.6)
    yy = np.arange(h)[:, None]/S; laid = np.sin(yy*2*np.pi/5.2+big*7)*.5
    L = 1+big*.026+mid*.018+fine*.020+gaussian_filter(lt, .5*S)*.020-gaussian_filter(dk, .5*S)*.034-gaussian_filter(sp, .6*S)*.045+laid*.0035
    tint = np.stack([np.zeros_like(L), -big*.004-sp*.010, -big*.022-mid*.010-dk*.012-sp*.03], -1)
    return np.clip(base*L[..., None]+tint, 0, 1).astype(np.float32)


def grain(w, h, seed=3):
    """안료가 종이에 스민 미세 얼룩(곱하기용, 평균 1)."""
    return 1+_noise(h, w, 9, seed, 3)*.05+_noise(h, w, 420, seed+1, 1)*.032


@functools.lru_cache(maxsize=2)
def _leaf(w, h, seed=5):
    """금박 결: 잔주름과 미세한 색 차."""
    a = _noise(h, w, 7, seed, 4); b = np.abs(_noise(h, w, 36, seed+1, 3)); c = _noise(h, w, 300, seed+2, 2); return 1+a*.16-np.exp(-(b/.012)**2)*.05+c*.09


@functools.lru_cache(maxsize=2)
def _sheet(w, h, seed=7):
    """카드 한 장보다 넉넉한 한지 전지 한 장. 카드마다 다른 자리를 오려 쓴다(디스크 캐시)."""
    W, H_ = int(w*1.45), int(h*1.35); fn = ROOT+f'tmp/hanji_{W}x{H_}_{seed}.npy'
    if os.path.exists(fn): return np.load(fn)
    a = hanji(W, H_, seed, 1.9); os.makedirs(ROOT+'tmp', exist_ok=True); np.save(fn, a); return a


@functools.lru_cache(maxsize=4)
def _grain_leaf(w, h):
    fn = ROOT+f'tmp/grain_{w}x{h}.npz'
    if os.path.exists(fn): z = np.load(fn); return z['g'], z['l']
    g, l = grain(w, h).astype(np.float32), _leaf(w, h).astype(np.float32); np.savez(fn, g=g, l=l); return g, l


def compose(art, seed=0, bg=None):
    """그림판 + 한지 → (rgb, foil) float32 (art 해상도)."""
    rgb, al, fo = art.arrays(); h, w = al.shape; g, lf = _grain_leaf(w, h); g, lf = g[..., None], lf[..., None]
    if bg is None:
        sh = _sheet(w, h); r = np.random.default_rng(seed); y, x = int(r.integers(sh.shape[0]-h)), int(r.integers(sh.shape[1]-w)); pg = sh[y:y+h, x:x+w]
        if seed % 2: pg = pg[:, ::-1]
        if seed % 4 > 1: pg = pg[::-1]
        lum = 1+((pg/np.array(hexc(PAPER), np.float32)).mean(-1, keepdims=True)-1)*.55
    else: pg = bg; lum = 1.0
    f3 = fo[..., None]; out = pg*(1-al[..., None])+rgb*(g*lum*(1-f3)+lf*f3)
    return np.clip(out, 0, 1), fo


def to8(a): a = np.clip(a, 0, 1)*255; return np.clip(a+np.random.default_rng(0).random(a.shape)-.5+.5, 0, 255).astype(np.uint8)


def resize(a, w, h):
    from PIL import Image
    f = lambda x: np.asarray(Image.fromarray(x.astype(np.float32)).resize((w, h), Image.LANCZOS)); return np.clip(np.stack([f(a[..., i]) for i in range(a.shape[2])], -1) if a.ndim == 3 else f(a), 0, 1)


def save(path, a):
    from PIL import Image
    os.makedirs(os.path.dirname(path), exist_ok=True); Image.fromarray(to8(a)).save(path, compress_level=3); return path


FONT_URL = dict(SourceSerif4='ofl/sourceserif4/SourceSerif4%5Bopsz,wght%5D.ttf', ZenAntique='ofl/zenantique/ZenAntique-Regular.ttf')      # 둘 다 SIL OFL 1.1


def font_file(name):
    """글꼴 경로. 없으면 구글 폰트 저장소에서 받아 둔다."""
    p = FONTS+name+'.ttf'
    if not os.path.exists(p):
        import urllib.request; os.makedirs(FONTS, exist_ok=True); urllib.request.urlretrieve('https://raw.githubusercontent.com/google/fonts/main/'+FONT_URL[name], p)
    return p



# ───────────────────────── 글꼴 윤곽 ─────────────────────────
@functools.lru_cache(maxsize=None)
def _font(name, axes=()):
    from fontTools.ttLib import TTFont
    f = TTFont(font_file(name))
    if axes:
        from fontTools.varLib.instancer import instantiateVariableFont
        f = instantiateVariableFont(f, dict(axes))
    sub = {}
    if 'GSUB' in f:
        g = f['GSUB'].table
        for fr in g.FeatureList.FeatureRecord:
            if fr.FeatureTag == 'lnum':
                for li in fr.Feature.LookupListIndex:
                    for st in g.LookupList.Lookup[li].SubTable:
                        st = getattr(st, 'ExtSubTable', st)
                        if hasattr(st, 'mapping'): sub.update(st.mapping)
    return f, f.getGlyphSet(), f.getBestCmap(), sub


@functools.lru_cache(maxsize=None)
def _glyph(name, axes, ch, step=2.0):
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    f, gs, cm, sub = _font(name, axes); g = cm[ord(ch)]; g = sub.get(g, g); pen = DecomposingRecordingPen(gs); gs[g].draw(pen); out = []; pl = []; cur = 0j; Z = lambda q: complex(q[0], q[1]); upm = f['head'].unitsPerEm; st = step*upm/300
    for op, a in pen.value:
        if op == 'moveTo': cur = Z(a[0]); pl = [cur]
        elif op == 'lineTo': cur = Z(a[0]); pl.append(cur)
        elif op == 'curveTo': pl += list(_sample([(cur, Z(a[0]), Z(a[1]), Z(a[2]))], st)[1:]); cur = Z(a[2])
        elif op == 'qCurveTo':
            q = list(a)
            if q[-1] is None: q = [Z(v) for v in q[:-1]]; e0 = (q[0]+q[-1])/2; cur = e0; pl = [cur]; q.append(e0)
            else: q = [Z(v) for v in q]
            for i in range(len(q)-1): e = q[i+1] if i == len(q)-2 else (q[i]+q[i+1])/2; pl += list(_sample([(cur, cur+2/3*(q[i]-cur), e+2/3*(q[i]-e), e)], st)[1:]); cur = e
        elif op in ('closePath', 'endPath'):
            if len(pl) > 2: out.append(np.stack([np.real(pl), -np.imag(pl)], -1)/upm)
            pl = []
    return out, gs[g].width/upm


def glyph(name, ch, axes=()):
    """글리프 윤곽(1em 단위, y 아래쪽, 기준선 y=0) 과 폭."""
    return _glyph(name, tuple(sorted(dict(axes).items())), ch)
