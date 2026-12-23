"""눈 얹힌 나무들(인스턴스 원형): 금강소나무(우산꼴 층층 수관), 전나무(원뿔), 상고대 핀 참나무, 덤불.
모두 정점색(선형 알베도) 하나로 칠한 저폴리 메시. LOD 0(가까움) 1(중간) 2(아주 멂)."""
from matte_core import *

SNOW = np.array([.80, .84, .90]); GREEN = np.array([.020, .038, .024]); BARK = np.array([.070, .055, .045]); REDBARK = np.array([.150, .062, .034])


class Geo:
    """정점·삼각형·색을 모으는 통."""
    def __init__(s): s.v, s.f, s.c, s.n = [], [], [], 0
    def add(s, v, f, c):
        v = np.asarray(v, np.float32).reshape(-1, 3); f = np.asarray(f, np.int64).reshape(-1, 3); s.v.append(v); s.f.append(f+s.n); s.c.append(np.broadcast_to(np.asarray(c, np.float32), v.shape)); s.n += len(v)
    def out(s): return np.vstack(s.v), np.vstack(s.f), np.clip(np.vstack(s.c), .004, .92)
    def kites(s, P, U, S, L, W, col, bend=.12):
        """잎뭉치 카드: 밑점 P 에서 U 방향으로 L, 폭 W 의 마름모(가운데가 살짝 꺾임)."""
        n = len(P); L = np.broadcast_to(L, n)[:, None]; W = np.broadcast_to(W, n)[:, None]; m = P+U*L*.45; m[:, 2] += (L*bend)[:, 0]; V = np.stack([P, m-S*W*.5, m+S*W*.5, P+U*L], 1); i = np.arange(n)[:, None]*4
        s.add(V, np.stack([i+[0, 1, 2], i+[1, 3, 2]], 1), np.repeat(np.broadcast_to(col, (n, 3)), 4, 0))
    def tube(s, path, rad, sides, col, snow=0.):
        path = np.asarray(path, float); n = len(path); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)+1e-9; a = np.cross(T, [0, 0, 1.]); k = np.linalg.norm(a, axis=1) < .05; a[k] = [1, 0, 0]; a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(a, T)
        t = np.arange(sides)/sides*2*np.pi+.3; N = a[:, None]*np.cos(t)[None, :, None]+b[:, None]*np.sin(t)[None, :, None]; V = path[:, None]+N*np.asarray(rad)[:, None, None]; i = np.arange((n-1)*sides).reshape(n-1, sides); j = np.roll(i, -1, 1)
        col = np.broadcast_to(np.asarray(col, float).reshape(-1, 1, 3) if np.ndim(col) > 1 else col, (n, sides, 3)); w = (smooth(.15, .7, N[..., 2:3])*snow); s.add(V, np.stack([np.stack([i, j, j+sides], -1), np.stack([i, j+sides, i+sides], -1)], 2), (col*(1-w)+SNOW*w).reshape(-1, 3))


def unit(v): return v/(np.linalg.norm(v, axis=-1, keepdims=True)+1e-9)


def pad(g, r, c, R, hz, q, snow):
    """구름 같은 솔잎 층 하나: 위는 눈 더미, 아래와 가장자리는 솔잎 카드."""
    seg = 9 if q > .6 else 6; th = np.arange(seg)/seg*2*np.pi+r.random()*6; rr = R*(.74+.44*r.random(seg)); el = 1+.40*r.random(); ang = r.random()*np.pi; tx, ty = r.normal(0, .24, 2); snow = snow*r.uniform(.62, 1.08)
    def pt(t, rad, z): x, y = np.cos(t)*rad*el, np.sin(t)*rad/el; return np.stack([c[0]+x*np.cos(ang)-y*np.sin(ang), c[1]+x*np.sin(ang)+y*np.cos(ang), np.broadcast_to(c[2]+z+x*tx+y*ty, x.shape)], -1)
    if snow > .05:
        k = .55+.45*snow; V = np.vstack([[c+np.array([0, 0, hz*1.0])], pt(th+.2, rr*.52*k, hz*(.80+.22*r.random(seg))), pt(th, rr*.92*k, hz*(.10+.32*r.random(seg)))]); a = 1+np.arange(seg); b = 1+(np.arange(seg)+1) % seg
        sh = np.r_[1, np.full(seg, 1.), .80+.2*r.random(seg)][:, None]; g.add(V, np.vstack([np.stack([np.zeros(seg, int), a, b], -1), np.stack([a, a+seg, b+seg], -1), np.stack([a, b+seg, b], -1)]), SNOW*sh)
    n = max(5, int(34*q)); t = r.random(n)*2*np.pi; rad = R*np.sqrt(r.uniform(.10, 1.02, n)); P = pt(t, rad, -hz*r.uniform(-.10, .75, n)); o = np.stack([np.cos(t+ang), np.sin(t+ang), r.uniform(-.75, .28, n)], -1); U = unit(o+r.normal(0, .28, (n, 3))); S = unit(np.cross(U, r.normal(0, 1, (n, 3))*[.4, .4, 1]))
    sc = 1/np.sqrt(max(q, .12)); L = R*r.uniform(.30, .55, n)*min(sc, 1.9); col = GREEN*r.uniform(.55, 1.7, (n, 1))*[1, 1, 1]; w = (r.random(n) < .30*snow)[:, None]*r.uniform(.35, .9, (n, 1)); g.kites(P, U, S, L, L*r.uniform(.38, .62, n), col*(1-w)+SNOW*w, .05)
    m = int(9*q*(1.3-snow)); 
    if m: t = r.random(m)*2*np.pi; P = pt(t, R*np.sqrt(r.random(m))*.85, hz*.45); U = unit(np.stack([np.cos(t)*.6, np.sin(t)*.6, np.ones(m)*.9], -1)+r.normal(0, .3, (m, 3))); S = unit(np.cross(U, r.normal(0, 1, (m, 3)))); L = R*r.uniform(.22, .40, m); g.kites(P, U, S, L, L*.4, GREEN*r.uniform(.8, 2.2, (m, 1)), 0)


def red_pine(seed, q=1., snow=.85, H=None):
    """금강소나무: 굽은 붉은 줄기, 아래는 비고 위에 층층이 납작한 수관."""
    r = np.random.default_rng(seed); g = Geo(); H = H or r.uniform(10, 14.5); n = 9; t = np.linspace(0, 1, n); a = r.random()*6.28; ln = r.uniform(.02, .15)*H; w = r.uniform(.15, .55)
    P = np.stack([np.cos(a)*ln*t**1.4+w*np.sin(t*5+r.random()*6)*t, np.sin(a)*ln*t**1.4+w*np.sin(t*4+r.random()*6)*t, H*.96*t], -1); rad = .20*(1-t)**.75+.03; cb = BARK*(1-smooth(.25, .6, t))[:, None]+REDBARK*smooth(.25, .6, t)[:, None]
    g.tube(P, rad*(1 if q > .5 else 1.35), 6 if q > .6 else 4, cb, .25); at = lambda z: np.array([np.interp(z, P[:, 2], P[:, k]) for k in range(3)]); zc = H*r.uniform(.36, .60); nb = int(r.integers(9, 14)*(1 if q > .5 else .80)); a0 = r.random()*6.28
    for i in range(nb):
        u = (i+.5*r.random())/nb; z = zc+(H*.93-zc)*u; A = a0+i*2.4+r.normal(0, .35); Lb = (.075*H*(1.35-u**1.7*1.05)*2.1)*r.uniform(.70, 1.18)*(.72 if i < 2 else 1); e = np.radians(r.uniform(2, 22)+u*24); b = at(z); d = np.array([np.cos(A)*np.cos(e), np.sin(A)*np.cos(e), np.sin(e)]); k = np.linspace(0, 1, 4)[:, None]
        path = b+d*Lb*k+np.array([0, 0, -.16*Lb])*k**2+r.normal(0, .05, (4, 3))*k; g.tube(path, np.linspace(.075, .022, 4)*(1 if q > .5 else 1.5), 3, REDBARK*.8, .55)
        R = Lb*r.uniform(.38, .58)+.26; pad(g, r, path[-1]+[0, 0, .05], R, R*r.uniform(.36, .60), q, snow)
        if Lb > 1.5: s = r.choice([-1, 1]); side = np.array([-np.sin(A), np.cos(A), 0]); pad(g, r, path[2]+side*s*R*.75+[0, 0, r.uniform(-.15, .4)], R*r.uniform(.6, .95), R*r.uniform(.26, .46), q, snow); pad(g, r, path[1]*.4+path[2]*.6-side*s*R*.7+[0, 0, r.uniform(-.25, .25)], R*r.uniform(.5, .82), R*r.uniform(.22, .40), q, snow)
    top = at(H*.96)
    for i in range(3): A = a0+i*2.1; pad(g, r, top+[np.cos(A)*.55, np.sin(A)*.55, .22-.24*i], .074*H*r.uniform(.8, 1.25), .50, q, snow)
    return g.out()


def fir(seed, q=1., snow=.8, H=None):
    """전나무·잣나무: 층층 원뿔. 처진 가지마다 지붕꼴 눈 더미가 얹히고 그 아래로 잎이 비어져 나온다."""
    r = np.random.default_rng(seed); g = Geo(); H = H or r.uniform(11, 17); Rm = H*r.uniform(.150, .215); z0 = H*r.uniform(.04, .13); pw = r.uniform(.72, 1.0); g.tube([[0, 0, 0], [0, 0, H*.5], [0, 0, H*.99]], [.17, .10, .015], 4, BARK, 0)
    m = 7; t = np.arange(m)/m*6.283; V = np.vstack([np.stack([np.cos(t)*Rm*.48, np.sin(t)*Rm*.48, np.full(m, z0+.3)], -1), np.stack([np.cos(t)*Rm*.25, np.sin(t)*Rm*.25, np.full(m, H*.55)], -1), [[0, 0, H*.95]]]); i = np.arange(m); j = (i+1) % m
    g.add(V, np.vstack([np.stack([i, j, j+m], -1), np.stack([i, j+m, i+m], -1), np.stack([i+m, j+m, np.full(m, 2*m)], -1)]), GREEN*.6)
    nw = int((H-z0)/(.46 if q > .6 else .72 if q > .3 else 1.5)); zs = z0+(H*.98-z0)*(np.arange(nw)/nw)**.92; up3 = lambda n, x: np.stack([np.zeros(n), np.zeros(n), np.broadcast_to(x, n)], -1)
    for k, z in enumerate(zs):
        u = (z-z0)/(H-z0); L0 = Rm*(1-u)**pw*(1+.13*np.sin(k*2.1+seed)+r.normal(0, .06))+.12; nb = max(4, int((8.5-3*u)*(1 if q > .6 else .85))); A = r.random()*6.28+np.arange(nb)/nb*6.283+r.normal(0, .20, nb); L = L0*r.uniform(.66, 1.16, nb); d = np.stack([np.cos(A), np.sin(A), np.zeros(nb)], -1); s = np.stack([-np.sin(A), np.cos(A), np.zeros(nb)], -1); dr = r.uniform(.34, .72, nb)*(1.12-.45*u); b = up3(nb, z)+r.normal(0, .05, (nb, 3)); at = lambda q_: b+d*(L*q_)[:, None]+up3(nb, L*(.10*q_-dr*q_**1.7))
        nk = 7 if q > .6 else 4 if q > .3 else 2
        for c in range(nk):
            t0 = .10+.62*(c//2)/max(1, (nk-1)//2); sd = (1 if c % 2 else -1)*(0 if c == nk-1 else 1); an = np.radians(r.uniform(28, 58, nb))*sd; dd = d*np.cos(an)[:, None]+s*np.sin(an)[:, None]; U = unit(dd-up3(nb, r.uniform(.45, 1.05, nb))); ll = L*(.46-.16*t0)*r.uniform(.8, 1.25, nb)*(1.25 if q < .5 else 1); g.kites(at(t0)-up3(nb, .05), U, unit(np.cross(U, [0, 0, 1.])+r.normal(0, .5, (nb, 3))), ll, ll*r.uniform(.30, .46, nb)*(1.6 if q < .5 else 1), GREEN*r.uniform(.5, 1.7, (nb, 1)), .04)
        w = np.clip(snow*r.uniform(.66, 1.2, nb), 0, 1.1)*(r.random(nb) < .94); T = [at(.10), at(.38), at(.72), at(1.0)] if q > .3 else [at(.12), at(.55), at(1.0)]; W = np.array([.10, .23, .17, .02] if q > .3 else [.12, .26, .03]); rows = []
        for c, (P, wd) in enumerate(zip(T, W)): h = (L*wd*w)[:, None]*r.uniform(.8, 1.2, (nb, 1)); top = up3(nb, .05+.10*L*wd*4*w); lo = up3(nb, (L*wd*w)*r.uniform(.45, .95, nb)); rows.append(np.stack([P+s*h-lo+top*.3, P+top, P-s*h-lo+top*.3], 1))
        V = np.stack(rows, 1); nr = len(rows); V = V.reshape(nb, nr*3, 3); base = np.arange(nb)[:, None]*nr*3; F = []
        for c in range(nr-1):
            for e in (0, 1): a0, a1, a2, a3 = c*3+e, c*3+e+1, c*3+e+4, c*3+e+3; F += [base+[a0, a1, a2], base+[a0, a2, a3]]
        g.add(V, np.stack(F, 1), np.repeat(SNOW*r.uniform(.84, 1.05, (nb, 1)), nr*3, 0))
    return g.out()


def oak(seed, q=1., rime=.5, H=None):
    """잎 진 참나무: 부채꼴로 갈라진 가지에 눈꽃(상고대)."""
    r = np.random.default_rng(seed); g = Geo(); H = H or r.uniform(9, 13); lv = 6 if q > .6 else 5 if q > .3 else 4; cur = [(np.zeros(3), unit(np.array([r.normal(0, .06), r.normal(0, .06), 1])), H*.27, .17)]; RI = lambda k: rime*min(1., .25+.20*k)
    for k in range(lv):
        nxt = []; tw = []
        for p, d, L, rad in cur:
            b = unit(d+r.normal(0, .13, 3)); e = p+(d+b)*.5*L
            if k <= 2: m = p+d*L*.5+r.normal(0, .03*L, 3); g.tube([p, m, e], [rad, rad*.84, rad*.70], 5 if k == 0 else 4 if q > .6 else 3, BARK*r.uniform(.8, 1.25), min(1, rime*1.3))
            else: tw.append((p, e, rad))
            nc = 3 if r.random() < (.62 if k < 3 else .45) else 2; ph = r.random()*6.28; ax = unit(np.cross(b, r.normal(0, 1, 3))); ay = np.cross(b, ax)
            for j in range(nc): a = ph+j*6.283/nc+r.normal(0, .3); sp = np.tan(np.radians(r.uniform(18, 44))); nd = unit(b+(ax*np.cos(a)+ay*np.sin(a))*sp+[0, 0, .16]); nxt.append((e if j or k > 3 else p+(e-p)*r.uniform(.8, 1), nd, L*r.uniform(.60, .84), rad*.62))
        if tw: P = np.array([t[0] for t in tw]); E = np.array([t[1] for t in tw]); R = np.array([t[2] for t in tw]); L = np.linalg.norm(E-P, axis=1); U = unit(E-P); S = unit(np.cross(U, r.normal(0, 1, P.shape))); w = np.maximum(R*2, .030 if q > .6 else .055 if q > .3 else .10); w0 = RI(k)*r.uniform(.6, 1.3, (len(P), 1)); w0 = np.clip(w0, 0, 1); ribbons(g, P, E, S, w, BARK*1.15*(1-w0)+SNOW*.92*w0)
        cur = nxt
    P = np.array([c[0] for c in cur]); D = np.array([c[1] for c in cur]); L = np.array([c[2] for c in cur])
    for j in range(3 if q > .6 else 2): U = unit(D+r.normal(0, .42, D.shape)+[0, 0, .1]); S = unit(np.cross(U, r.normal(0, 1, P.shape))); w0 = np.clip(RI(lv)*r.uniform(.7, 1.4, (len(P), 1)), 0, 1); ribbons(g, P, P+U*(L*r.uniform(.7, 1.3, len(L)))[:, None], S, np.full(len(P), .024 if q > .6 else .05 if q > .3 else .10), BARK*1.2*(1-w0)+SNOW*.95*w0)
    return g.out()


def ribbons(g, P, E, S, w, col): n = len(P); w = w[:, None]*.5; V = np.stack([P-S*w, P+S*w, E+S*w*.6, E-S*w*.6], 1); i = np.arange(n)[:, None]*4; g.add(V, np.stack([i+[0, 1, 2], i+[0, 2, 3]], 1), np.repeat(col, 4, 0))


def bush(seed, q=1., snow=.8):
    r = np.random.default_rng(seed); g = Geo()
    for i in range(int(3+3*q)): a = r.random()*6.28; d = r.random()*.9; R = r.uniform(.45, .85); pad(g, r, np.array([np.cos(a)*d, np.sin(a)*d, r.uniform(.25, .75)]), R, R*.5, q*.8, snow)
    return g.out()


def protos():
    """(이름, 종류, LOD, 정점, 면, 색) 목록. 종류 번호: 0 소나무 1 전나무 2 참나무 3 덤불."""
    o = []
    for l, q in enumerate((1., .40, .16)):
        for i in range((7, 5, 4)[l]): o.append((f'mat_pine{l}{i}', 0, l, *red_pine(100+i, q, .86+.05*(i % 5))))
        for i in range((6, 5, 4)[l]): o.append((f'mat_fir{l}{i}', 1, l, *fir(200+i, q, .84+.06*(i % 5))))
        for i in range((6, 4, 3)[l]): o.append((f'mat_oak{l}{i}', 2, l, *oak(300+i, q, .46+.12*(i % 5))))
        for i in range((3, 2, 0)[l]): o.append((f'mat_bush{l}{i}', 3, l, *bush(400+i, q)))
    return o


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import bpy, kit; from matte_scene import tree_mat, np_mesh
    which = sys.argv[1] if len(sys.argv) > 1 else 'row'; sc = kit.reset(24, 960, 540, exposure=.9); m = tree_mat(); P = protos(); print('원형', len(P), '삼각형', [(p[0], len(p[4])) for p in P if p[0].endswith('0')])
    gm = bpy.data.materials.new('snow'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.8, .84, .9, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; bpy.ops.mesh.primitive_plane_add(size=400); bpy.context.object.data.materials.append(gm)
    kit.night_rig(lantern=0, eave=0, sky=1.4, moon=1.6)
    if which == 'row':
        for k in range(3):
            L0 = [p for p in P if p[1] == k and p[2] == 0][:5]
            for i, p in enumerate(L0): o = np_mesh(p[0], p[3], p[4], p[5], m); o.location = (-15+i*7.5+(k % 2)*2, 6+k*13, 0)
        kit.render(PREV+'/tree_row.png', kit.camera((0, -26, 5), (0, 14, 6.0), 26))
        kit.render(PREV+'/tree_close.png', kit.camera((-8, -7, 5), (-7.6, 10, 6.8), 40))
    else:
        for l in range(3):
            for k in range(3):
                for i, p in enumerate([p for p in P if p[1] == k and p[2] == l][:3]): o = np_mesh(p[0], p[3], p[4], p[5], m); o.location = (-36+k*26+i*8, l*.1, (2-l)*20); 
        kit.render(PREV+'/tree_lod.png', kit.camera((0, -150, 28), (0, 0, 28), 24))
