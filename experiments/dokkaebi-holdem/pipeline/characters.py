"""도깨비 셋 조립: 천 시뮬레이션 옷 + 깃·띠·댕기 + 관모·장신구 + 나무탈. 로컬 원점 = 방석 밑, 얼굴 = -Y.
`python characters.py look <이름> [spp]` 미리보기 · `python characters.py tex` 직물/장신구 텍스처"""
from kit import *
import robes, masks
from mathutils.bvhtree import BVHTree
WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); OUT = WORK+'/chars/'; TEX = OUT+'tex/'
PIVOT = np.array([0, .02, .88]); MASK_POS = np.array([0, -.055, 1.105])

# ───────────── 팔레트(장신구 전용 한 장짜리 재질) ─────────────
PAL = dict(gold=('#e0a94a', .24, 1), jade=('#5f9f7c', .16, 0), coral=('#c8321f', .26, 0), pearl=('#efe6d8', .20, 0), amber=('#b8601c', .12, 0), black=('#0c0a0a', .30, 0), brass=('#b98a3e', .32, 1), ivory=('#ddcfae', .42, 0),
           silver=('#c9ccd2', .26, 1), dark=('#2a1a12', .45, 0), bamboo=('#a8803f', .42, 0), navy=('#141d3f', .55, 0), crimson=('#8f1720', .52, 0), white=('#e9e4da', .60, 0), pine=('#1f4d3f', .50, 0), snow=('#dfe8f5', .75, 0))
PKEYS = list(PAL)
def pal_uv(k): i = PKEYS.index(k); return ((i % 4+.5)/4, (i//4+.5)/4)
def palette_mat():
    n = 128; c = np.zeros((n, n, 3)); o = np.zeros((n, n, 3)); q = n//4
    for i, k in enumerate(PKEYS): h, r, m = PAL[k]; y, x = (3-i//4)*q, (i % 4)*q; c[y:y+q, x:x+q] = hexc(h); o[y:y+q, x:x+q] = (1, r, m)
    p = TEX+'chr_orn'; save_png(p+'_col.png', c, False); save_png(p+'_orm.png', o, False); return mat_tex('chr_orn', p+'_col.png', None, p+'_orm.png', coat=.3, coat_rough=.12, double=True)
def paint_pal(o, k): lay = o.data.uv_layers.get('UVMap') or o.data.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', np.tile(np.array(pal_uv(k), np.float32), len(o.data.loops))); return o

# ───────────── 직물 텍스처 ─────────────
def silk(n, amt=.5, seed=0):
    """고운 평직: 올이 하나하나 보이지 않고, 굵기가 고르지 않은 실이 가로세로로 은은히 비친다(모시·명주)"""
    x, y = uvgrid(n); k = n//4; a = np.sin(x*2*np.pi*k); b = np.sin(y*2*np.pi*k); r = np.random.default_rng(seed); t = lambda s: blur(np.repeat(r.normal(size=(1, n)), n, 0), 0) if s else np.repeat(r.normal(size=(n, 1)), n, 1); slub = t(1)*(.6+.4*fbm(n, n, 5, 60, 3, seed=seed+1))+t(0)*(.6+.4*fbm(n, n, 60, 5, 3, seed=seed+2)); return (a*b*.5+.5+slub*.22)*amt
def weave(n, k=128, amt=.5):
    x, y = uvgrid(n); a = np.sin(x*2*np.pi*k)*.5+.5; b = np.sin(y*2*np.pi*k)*.5+.5; s = np.sin((x+y)*2*np.pi*k/4)*.5+.5; return (a*s+b*(1-s))*amt
def cloud_pattern(n, seed=0, reps=3, lw=.0045):
    """운문단: 말린 구름 넝쿨 무늬(타일링) 0..1"""
    import cairo
    S = cairo.ImageSurface(cairo.FORMAT_A8, n, n); g = cairo.Context(S); g.scale(n, n); g.set_line_width(lw); g.set_line_cap(cairo.LINE_CAP_ROUND); r = np.random.default_rng(seed)
    def cloud(cx, cy, s, fl):
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                g.save(); g.translate(cx+ox, cy+oy); g.scale(s*fl, s)
                for (x, y, a0, rad, tw) in [(-.34, .02, .4, .20, 1), (.02, -.10, .1, .27, 1), (.36, .03, -.3, .19, -1)]:
                    g.new_path()
                    for i in range(60): t = i/59; q = a0*math.pi+tw*t*3.6*math.pi; R = rad*(1-t*.86); (g.line_to if i else g.move_to)(x+R*math.cos(q), y+R*math.sin(q))
                    g.save(); g.identity_matrix(); g.scale(n, n); g.set_line_width(lw); g.stroke(); g.restore()
                g.new_path(); g.move_to(-.56, .16); g.curve_to(-.3, .34, -.1, .20, .1, .26); g.curve_to(.3, .32, .48, .24, .86, .30); g.save(); g.identity_matrix(); g.scale(n, n); g.stroke(); g.restore()
                g.new_path(); g.move_to(-.10, .32); g.curve_to(.2, .42, .5, .36, .72, .46); g.save(); g.identity_matrix(); g.scale(n, n); g.stroke(); g.restore(); g.restore()
    for j in range(reps):
        for i in range(reps): cloud((i+.5*(j % 2)+.25)/reps, (j+.5)/reps, .30/reps*1.35, 1 if (i+j) % 2 else -1)
    return np.ndarray((n, n), np.uint8, S.get_data(), strides=(S.get_stride(), 1)).astype(float)/255
def flower_gold(n, seed=0, reps=3):
    """금박 꽃무늬: 여덟 잎 연화 + 잎사귀, 어긋난 배열(타일링)"""
    x, y = uvgrid(n); m = np.zeros((n, n))
    for j in range(reps*2):
        for i in range(reps):
            cx, cy = (i+.5*(j % 2)+.25)/reps, (j+.5)/(reps*2); dx = (x-cx+.5) % 1-.5; dy = (y-cy+.5) % 1-.5; r = np.hypot(dx, dy)*reps*2; a = np.arctan2(dy, dx); pet = .34+.10*np.abs(np.cos(a*4)); ring = smooth(.03, .0, np.abs(r-pet)-.035); core = smooth(.115, .095, r); mid = smooth(.02, 0, np.abs(r-.20-.03*np.cos(a*8))-.018); vein = smooth(.045, .02, np.abs(np.sin(a*4)))*smooth(.22, .25, r)*smooth(pet-.04, pet-.07, r)
            m = np.maximum.reduce([m, ring, core, mid, vein*.9])
            for q in (.25, .75, 1.25, 1.75): px, py = dx*reps*2-.62*math.cos(q*math.pi), dy*reps*2-.62*math.sin(q*math.pi); u = px*math.cos(q*math.pi)+py*math.sin(q*math.pi); v = -px*math.sin(q*math.pi)+py*math.cos(q*math.pi); m = np.maximum(m, smooth(.012, -.004, np.abs(v)-.060*np.sqrt(np.clip(1-(u/.15)**2, 0, 1)))*(np.abs(u) < .15))
    return m
def fabric(name, base, dark, pat=None, pat_col=None, gold=None, n=1024, rough=.55, pat_rough=-.16, wk=170, seed=1, bump=1., fine=False, mott=.10, patk=.9):
    f = fbm(n, n, 4, 4, 6, seed=seed); g = fbm(n, n, 90, 3, 3, seed=seed+1)*.5+fbm(n, n, 3, 90, 3, seed=seed+2)*.5; c = np.array(hexc(base))*(1+mott*f[..., None]+(.10 if not fine else .045)*g[..., None]); c = lerp(c, np.array(hexc(dark)), np.clip(.35*fbm(n, n, 2, 2, 4, seed=seed+3)+.10, 0, 1)[..., None]*.5); h = weave(n, wk, .5)+g*.35 if not fine else silk(n, .42, seed)+g*.10; r = rough+.05*f; m = np.zeros((n, n))
    if pat is not None: c = c*(1-pat[..., None]*.55)+np.array(hexc(pat_col or base))*1.12*pat[..., None]*.55; h = h+pat*patk; r = r+pat*pat_rough
    if gold is not None: w = smooth(-.30, -.05, fbm(n, n, 30, 30, 4, seed=seed+7)+.12)*gold; c = c*(1-w[..., None])+np.array(hexc('#d9a441'))*w[..., None]; r = r*(1-w)+.30*w; m = w; h = h+w*.5
    save_png(TEX+f'{name}_col.png', c); save_png(TEX+f'{name}_nrm.png', normal_map(h, .55*bump)); save_png(TEX+f'{name}_orm.png', orm(1, np.clip(r, .2, .95), m))
def textures(force=False):
    os.makedirs(TEX, exist_ok=True); done = TEX+'.v5'
    if os.path.exists(done) and not force: return
    fabric('chr_ivory', '#e3ddd0', '#cfc5b3', cloud_pattern(1024, 1, 3), '#f3eee3', seed=3, rough=.50, fine=True, mott=.05, patk=.55, pat_rough=-.13); fabric('chr_crimson', '#8e1420', '#4d0a12', gold=flower_gold(1024, 2, 3), seed=5, rough=.46); fabric('chr_white', '#e8e3d8', '#cbc2b2', seed=9, rough=.62)
    n = 1024; x, y = uvgrid(n); k = 26; q = np.abs((x*k) % 1-.5)*2; puff = np.sqrt(np.clip(1-q**2.4, 0, 1)); st = (np.sin(y*2*np.pi*150)*.5+.5)*smooth(.84, .95, q); wr = fbm(n, n, 40, 14, 4, seed=4); f = fbm(n, n, 4, 4, 5, seed=6); c = np.array(hexc('#2b49a4'))*(1+.18*f[..., None]+.12*wr[..., None]); c = lerp(c, np.array(hexc('#0d1540')), (smooth(.55, 1, q)*.60)[..., None]); c = lerp(c, np.array(hexc('#8ea3dc')), (st*.45+np.clip(puff*.16+.10*wr, 0, .3))[..., None]*.55)
    save_png(TEX+'chr_quilt_col.png', c); save_png(TEX+'chr_quilt_nrm.png', normal_map(puff*7+st*1.4+wr*1.5*puff+weave(n, 200, .35), .55)); save_png(TEX+'chr_quilt_orm.png', orm(lerp(1, .55, smooth(.6, 1, q)), .74+.06*wr, 0))
    # 활옷 소매: 위(어깨)→아래(소매끝) 한 장. 색동 띠와 자수 놓은 흰 한삼
    w, h = 1024, 2048; x, y = np.meshgrid((np.arange(w)+.5)/w, (np.arange(h)+.5)/h); G = np.tile(flower_gold(512, 2, 3), (4, 2)); C = np.array(hexc('#8e1420'))*np.ones((h, w, 1)); C = C*(1+.10*fbm(h, w, 8, 4, 5, seed=5)[..., None]); mt = G*smooth(.55, .545, y)*smooth(-.3, -.05, fbm(h, w, 60, 30, 3, seed=12)+.12); C = paint3(C, '#d9a441', mt)
    bands = [(.555, .600, '#1f3f8a'), (.600, .610, '#d9a441'), (.610, .655, '#d8a02a'), (.655, .665, '#e9e2d0'), (.665, .710, '#b3202a'), (.710, .720, '#d9a441'), (.720, .765, '#1e6b52'), (.765, .775, '#e9e2d0'), (.775, .815, '#6a2f7a'), (.815, .825, '#d9a441')]
    for a, b, k_ in bands: e = smooth(a-.0012, a+.0012, y)*smooth(b+.0012, b-.0012, y); C = paint3(C, k_, e); mt = np.maximum(mt*(1-e), e*(1. if k_ == '#d9a441' else 0))
    e = smooth(.824, .827, y); C = paint3(C, '#ece7dc', e); mt = mt*(1-e); H = np.tile(weave(512, 90, .5), (4, 2)); peony, leaf, cen = embroidery(w, h); C = paint3(C, '#c22a3c', peony); C = paint3(C, '#f0b6b0', peony*smooth(.2, .7, fbm(h, w, 60, 30, 3, seed=2)+.35)*.6); C = paint3(C, '#23705a', leaf); C = paint3(C, '#e2ab38', cen); H = H+(peony+leaf+cen)*1.6*(.6+.4*np.sin((x*w+y*h)*.9)); f2 = fbm(h, w, 8, 4, 5, seed=8)
    save_png(TEX+'chr_saekdong_col.png', C); save_png(TEX+'chr_saekdong_nrm.png', normal_map(H, .5)); save_png(TEX+'chr_saekdong_orm.png', orm(1, np.clip(lerp(.50+.05*f2, .30, mt), .2, .9), mt))
    # 말총: 알파. 삿갓: 대나무 엮음
    w, h = 1024, 512; x, y = np.meshgrid((np.arange(w)+.5)/w, (np.arange(h)+.5)/h); rad = np.sin(x*2*np.pi*128)*.5+.5; cir = np.sin(y*2*np.pi*48)*.5+.5; al = np.clip(.30+.48*rad**3+.42*cir**3+.10*fbm(h, w, 4, 6, 4, seed=3), 0, 1); al = np.maximum(al, smooth(.955, .97, y)); al = np.maximum(al, smooth(.03, .015, y)); from PIL import Image
    Image.fromarray((np.dstack([np.full((h, w), .045), np.full((h, w), .040), np.full((h, w), .042), al])*255).astype(np.uint8)).save(TEX+'chr_horsehair_col.png'); save_png(TEX+'chr_horsehair_nrm.png', normal_map(rad*2+cir*2, .5))
    n = 1024; x, y = uvgrid(n); k = 16; u, v = x*k, y*k; ch = (np.floor(u)+np.floor(v)) % 2; a = np.abs(u % 1-.5)*2; b = np.abs(v % 1-.5)*2; hh = np.where(ch > .5, np.sqrt(np.clip(1-a**3, 0, 1))*(.75+.25*np.cos((v % 1-.5)*np.pi)), np.sqrt(np.clip(1-b**3, 0, 1))*(.75+.25*np.cos((u % 1-.5)*np.pi))); fib = np.where(ch > .5, fbm(n, n, 4, 220, 3, seed=2), fbm(n, n, 220, 4, 3, seed=3)); tone = hash_cells(np.floor(np.where(ch > .5, u, v)), np.floor(np.where(ch > .5, v/3, u/3))); c = ramp(np.clip(.45+.35*(tone-.5)+.25*fib+.2*fbm(n, n, 4, 4, 5, seed=8), 0, 1), [(0, hexc('#4d3418')), (.5, hexc('#94713a')), (1, hexc('#c9a662'))]); c = c*np.clip(hh*1.25, .18, 1)[..., None]
    save_png(TEX+'chr_bamboo_col.png', c); save_png(TEX+'chr_bamboo_nrm.png', normal_map(hh*9+fib*1.6, .5)); save_png(TEX+'chr_bamboo_orm.png', orm(np.clip(hh*1.3, .2, 1), .50+.12*fib, 0)); open(done, 'w').write('ok')
def hash_cells(a, b): return np.modf(np.abs(np.sin(a*12.9898+b*78.233)*43758.5453))[0]
def paint3(C, col, m): return C*(1-m[..., None])+np.array(hexc(col))*m[..., None]
def embroidery(w, h):
    x, y = np.meshgrid((np.arange(w)+.5)/w, (np.arange(h)+.5)/h); P = np.zeros((h, w)); Lf = P.copy(); Ce = P.copy(); r_ = np.random.default_rng(6)
    for i in range(5):
        for (cy, s) in ((.905, .050), (.965, .032)):
            cx = (i+.5+(.5 if cy > .93 else 0))/5; dx = ((x-cx+.5) % 1-.5); dy = (y-cy)*2; r = np.hypot(dx, dy)/s; a = np.arctan2(dy, dx); pet = .78+.18*np.abs(np.cos(a*2.5+i)); P = np.maximum(P, smooth(pet+.04, pet-.04, r)*(1-.6*smooth(.10, .02, np.abs(r-.52-.08*np.cos(a*5))))); Ce = np.maximum(Ce, smooth(.26, .20, r))
            for q in (.15, .85, 1.3, 1.75): lx, ly = dx/s-1.30*math.cos(q*math.pi), dy/s-1.30*math.sin(q*math.pi); u = lx*math.cos(q*math.pi)+ly*math.sin(q*math.pi); v = -lx*math.sin(q*math.pi)+ly*math.cos(q*math.pi); Lf = np.maximum(Lf, smooth(.03, -.02, np.abs(v)-.19*np.sqrt(np.clip(1-(u/.46)**2, 0, 1)))*(np.abs(u) < .46)*(1-.5*smooth(.05, .01, np.abs(v))))
    P *= (y > .84); return P*(1-Ce), Lf*(1-P)*(y > .84), Ce

MATS = {}
def M(name):
    if name in MATS and MATS[name].name in bpy.data.materials: return MATS[name]
    t = TEX+name; K = dict(chr_ivory=dict(sheen=.35), chr_crimson=dict(sheen=.35), chr_white=dict(sheen=.3), chr_quilt=dict(sheen=.5), chr_saekdong=dict(sheen=.3), chr_bamboo={}, chr_horsehair=dict(alpha=True, rough=.42))[name]
    m = mat_tex(name, t+'_col.png', t+'_nrm.png', None if name == 'chr_horsehair' else t+'_orm.png', double=True, **K); MATS[name] = m; return m

# ───────────── 옷 부품 ─────────────
def cloth_obj(name, P, tile, mat, uvfull=False, len_u=2.6, len_v=1.35):
    P = np.concatenate([P, P[:, :1]], 1); nv, nu = P.shape[:2]; u = np.linspace(0, 1, nu)[None]*np.ones((nv, 1)); v = np.linspace(0, 1, nv)[:, None]*np.ones((1, nu)); uv = np.stack([u, 1-v], -1) if uvfull else np.stack([u*round(len_u/tile), v*len_v/tile], -1); return grid_surface(name, P, uv, mat=mat)
def bvh(objs):
    V, F, o = [], [], 0
    for ob in objs: v = [ob.matrix_world@x.co for x in ob.data.vertices]; V += v; F += [[i+o for i in p.vertices] for p in ob.data.polygons]; o += len(v)
    return BVHTree.FromPolygons(V, F)
def front(tree, x, z, off=.004, y0=-1.2):
    h = tree.ray_cast(Vector((x, y0, z)), Vector((0, 1, 0))); return None if h[0] is None else np.array(h[0])+np.array(h[1])*off*(1 if h[1].y < 0 else -1)
def band(name, C, W, thick, mat, tile=.3, tree=None, lift=.004, uvk=None, back=.004):
    """중심선 C(n,3) 를 따라 폭 W 의 도톰한 띠. tree 가 있으면 표면에 붙인다."""
    n = len(C); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)+1e-9; m = 7; s = np.linspace(-1, 1, m); W = np.broadcast_to(W, (n,)); lift = np.broadcast_to(lift, (n,)); Nn = np.zeros((n, 3))
    for i in range(n):
        if tree is not None: h = tree.find_nearest(Vector(C[i])); nn = np.array(h[1]); nn *= np.sign(nn@(C[i]-np.array([0, .03, C[i][2]])*np.array([1, 1, 1])+1e-9)) or 1
        else: nn = C[i]-np.array([0, .03, C[i][2]]); nn[2] = 0
        Nn[i] = nn/(np.linalg.norm(nn)+1e-9)
    from scipy.ndimage import gaussian_filter1d as gf
    Nn = gf(Nn, 3, axis=0, mode='nearest'); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; P = np.zeros((n, m*2+1, 3)); uv = np.zeros((n, m*2+1, 2))
    for i in range(n):
        b = np.cross(T[i], Nn[i]); top = [C[i]+b*W[i]*q*.5+Nn[i]*(lift[i]+thick*(1-abs(q)**4)) for q in s]; bot = [C[i]+b*W[i]*q*.5-Nn[i]*back for q in s[::-1]]; P[i] = np.array(top+bot+[top[0]]); uv[i, :, 0] = np.r_[(s+1)/2, (s[::-1]+1)/2, 0]*W[i]/tile if uvk is None else np.r_[(s+1)/2, (s[::-1]+1)/2, 0]*uvk; uv[i, :, 1] = L_[i]/tile
    return grid_surface(name, P, uv, mat=mat)
def bead(r, seg=10, squash=1.0): return [(1e-5, -r*squash)]+[(r*math.cos(a), r*squash*math.sin(a)) for a in np.linspace(-math.pi/2+.35, math.pi/2-.35, max(4, seg//2))]+[(1e-5, r*squash)]
def scatter(name, proto_profile, pts, segs=10, scale=None, dirs=None, pal='gold'):
    """같은 회전체를 여러 점에 놓아 한 메시로."""
    p = np.asarray(proto_profile, float); t = np.linspace(0, 2*np.pi, segs+1)[:-1]; ring = np.stack([p[:, 0:1]*np.cos(t), p[:, 0:1]*np.sin(t), np.repeat(p[:, 1:2], segs, 1)], -1); nv = len(p); V, F, o = [], [], 0; idx = np.arange(nv*segs).reshape(nv, segs); f = np.stack([idx[:-1], np.roll(idx, -1, 1)[:-1], np.roll(idx, -1, 1)[1:], idx[1:]], -1).reshape(-1, 4)
    for i, q in enumerate(pts):
        R = np.eye(3)
        if dirs is not None: R = np.array(Vector(dirs[i]).to_track_quat('Z', 'Y').to_matrix())
        V.append((ring.reshape(-1, 3)*(1 if scale is None else scale[i]))@R.T+np.array(q)); F.append(f+o); o += nv*segs
    ob = mesh(name, np.concatenate(V), np.concatenate(F), mat=MATS['chr_orn']); return paint_pal(ob, pal)
def tube(name, pts, r, pal=None, mat=None, n=8, scale=None, tile=.05, steps=None):
    pts = np.asarray(pts, float); q = catmull(pts, steps or max(8, len(pts)*8)) if len(pts) > 2 else np.linspace(pts[0], pts[1], steps or 8); sc = None if scale is None else np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(scale)), scale); o = sweep(name, q, circle(r, n), sc, mat or MATS['chr_orn'], (1/tile, 1/tile)); return paint_pal(o, pal) if pal else o
def rev(name, prof, pal, segs=24, loc=(0, 0, 0), rot=None): o = lathe(name, prof, segs, MATS['chr_orn']); paint_pal(o, pal); o.location = loc; o.rotation_euler = rot or (0, 0, 0); apply_xform(o); return o

def cuff(name, P, mat, back=.26, th=.0042):
    """소매 부리: 도톰하게 말아 넣은 단과 안감. 단은 소매 끝을 살짝 덮어 틈이 없고, 안감은 가까운 골 가운데 가장 깊은 곳보다도 안쪽을 지나는 고른 관이다. 흔들림(sway)은 소매와 같은 값을 쓴다"""
    from scipy.ndimage import minimum_filter, gaussian_filter as gf; md = ('nearest', 'wrap'); nv, nu, _ = P.shape; nm = lambda Q: (lambda q: q/(np.linalg.norm(q, axis=-1, keepdims=True)+1e-12))(np.cross(np.roll(Q, -1, 1)-np.roll(Q, 1, 1), np.gradient(Q, axis=0))); N = nm(P); T = P[-1]-P[-4]; T /= np.linalg.norm(T, axis=-1, keepdims=True)+1e-9
    rows, vs = [P[-3]+N[-3]*.0003, P[-2]+N[-2]*.0009], [1-2/(nv-1), 1-1/(nv-1)]
    for a in np.linspace(0, np.pi, 6): rows.append(P[-1]+N[-1]*(.0010-(th+.0010)*.5*(1-math.cos(a)))+T*math.sin(a)*th*.62); vs.append(1.)
    S = robes.relax(P, np.full((nv, nu), .8), 50); S[-1] = P[-1]; Ns = nm(robes.relax(S, np.ones((nv, nu)), 12)); dv = gf(minimum_filter(np.minimum(((P-S)*Ns).sum(-1), 0), size=(15, 13), mode=md), 3., mode=md); cen = S.mean(1, keepdims=True)
    for k in np.unique(np.rint(np.geomspace(1, nv*back, 19)).astype(int)): i = nv-1-k; f = k/(nv*back); g = lerp(P[i]-N[i]*th, S[i]+Ns[i]*(dv[i][:, None]-th-.0085*smooth(.05, .26, f)), smooth(0, .15, f)); rows.append(g+(cen[i]-g)*(.05*smooth(.05, .36, f)+.22*f**1.5)); vs.append(i/(nv-1))
    for q in (.45, .75, .985): rows.append(lerp(rows[-1], np.broadcast_to(cen[i], rows[-1].shape), q)); vs.append(vs[-1])   # 관 끝을 어둠으로 막는다: 소매를 들어도 속이 비치지 않게
    o = cloth_obj(name, np.array(rows), .30, mat, False, .9, .30); o['v'] = json.dumps(vs); return o
def sway_of(v, a): return smooth(.10, .55, v)*(.35+.65*smooth(.2, -.6, np.cos(a*2*np.pi)))

def strands(name, roots, dirs, out, length, cols, per=8, w=.0020, spread=.0085, seed=0, curl=.35, pinch=.62, wild=.09, rows=(0, .36, .72, 1.)):
    """모피: 뿌리 하나에서 가는 올 per 가닥이 나와 끝으로 갈수록 붓끝처럼 모인다. 올 하나는 납작한 띠(삼각형 다섯 개)이고 법선만 둥글게 준다.
    out: 뿌리마다 바깥쪽, cols: 뿌리마다 네 줄(뿌리→끝)의 색"""
    u_ = lambda x: x/(np.linalg.norm(x, axis=-1, keepdims=True)+1e-9); r = np.random.default_rng(seed); P = np.asarray(roots, float); D = u_(np.asarray(dirs, float)); O = u_(np.asarray(out, float)); N = len(P); L = np.ones(N)*np.asarray(length); t = np.array(rows); T1 = t[:, None]
    U = u_(np.cross(D, r.normal(size=(N, 3)))); V = np.cross(D, U); ph = r.random((N, per))*2*np.pi; q = spread*np.sqrt(r.random((N, per))); off = (U[:, None]*np.cos(ph)[..., None]+V[:, None]*np.sin(ph)[..., None])*q[..., None]; ln = (L[:, None]*(.68+.44*r.random((N, per))))[..., None, None]
    sway = r.normal(size=(N, 1, 1, 3))*.13+r.normal(size=(N, per, 1, 3))*wild; S = P[:, None, None]+off[:, :, None]*(1-pinch*T1**1.4)+D[:, None, None]*ln*T1+(np.array([0, 0, -1.])*curl+sway)*ln*T1**2
    T = u_(np.gradient(S, axis=2)); Oo = np.broadcast_to(O[:, None, None], T.shape); B = u_(np.cross(T, Oo)); an = r.normal(size=(N, per, 1, 1))*.55; B = B*np.cos(an)+np.cross(T, B)*np.sin(an); F = np.cross(B, T); F *= np.where((F*Oo).sum(-1, keepdims=True) < 0, -1, 1)
    h = w*.5*(.70+.65*r.random((N, per, 1, 1)))*np.array([.85, 1., .74, 0])[:, None]; nl = lambda s: u_(u_(F*.72+B*.70*s)*.62+Oo*.38); X, Y, Nx, Ny = S-B*h, S+B*h, nl(-1), nl(1); k = np.arange(N*per)[:, None]*7; vs = lambda a, b: np.stack([a[:, :, 0], b[:, :, 0], a[:, :, 1], b[:, :, 1], a[:, :, 2], b[:, :, 2], a[:, :, 3]], 2).reshape(-1, 3)
    C = np.asarray(cols, float)[:, None]*(.80+.42*r.random((N, per, 1, 1))); C = np.clip(vs(C, C), 0, 1); f4 = np.concatenate([np.array([0, 1, 3, 2])+k, np.array([2, 3, 5, 4])+k]).tolist(); f3 = (np.array([4, 5, 6])+k).tolist()
    m = MATS.get('chr_fur') or mat_tex('chr_fur', rough=.78, vc=True, sheen=.4); MATS['chr_fur'] = m; o = mesh(name, vs(X, Y), f4+f3, np.tile(np.stack([np.zeros(7), np.repeat(t, 2)[:7]], -1), (N*per, 1)), m, True, C); o.data.normals_split_custom_set_from_vertices(vs(Nx, Ny).tolist()); return o
lin = lambda h: tuple(to_lin(hexc(h)))

def neckline(tree, key):
    """깃의 중심선: 안섶(겉깃 밑에서 끝난다) → 목 뒤 → 겉섶. 오른쪽(보는 이 기준) 깃이 위로 여며진다."""
    from scipy.ndimage import gaussian_filter1d as gf
    r = robes.CFG[key]['torso'].get('neck', .105)*1.02; neck = lambda s: [(s*r*.74, r*.66, .842), (s*r*1.0, .012, .836), (s*r*.93, -r*.50, .817)]; under = [(.70, .768), (.36, .710), (.03, .664)]; over = [(.70, .768), (.34, .708), (-.08, .648), (-.52, .582), (-.92, .520)] if key != 'gaksi' else [(.70, .768), (.34, .708), (-.04, .660), (-.18, .641)]   # 각시는 띠 밑에서 끝난다
    side = lambda s, E: neck(s)+[tuple(h) for h in (front(tree, s*r*x, z, .003) for x, z in E) if h is not None]; C = catmull(side(-1, under)[::-1]+[(0, r*.94, .844)]+side(1, over), 132); return gf(C, 2.2, axis=0, mode='nearest')
def collar(tree, key, w=.050, mat_in='chr_white', mat_out='chr_ivory'):
    """깃과 동정"""
    C = neckline(tree, key); k0 = int(np.argmax(C[:, 1])); t = np.linspace(0, 1, len(C)); lift = .0028+.0062*smooth(.42, .72, t); git = band(f'{key}_git', C, w, .0042, M(mat_out), .3, None, lift)
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = C-np.array([0, .03, 0]); N[:, 2] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); B = np.cross(T, N); up = 1 if B[len(C)//2][2] > 0 else -1; lo = lambda I: next((i for i in I if C[i][2] < .706), I[-1]); q = slice(lo(range(k0, 0, -1)), lo(range(k0, len(C)))+1); m = q.stop-q.start; D = C[q]+B[q]*up*w*.37; e = np.minimum(np.arange(m), m-1-np.arange(m)); return [git, band(f'{key}_dongjeong', D, w*.46*np.clip(e/6, .25, 1), .0030, M(mat_in), .3, None, lift[q]+.0036, None, .0072)]   # 동정은 깃을 안팎으로 감싼다
def lapel(tree, key, w=.066, h=.0165, mat='chr_quilt'):
    """솜을 둔 둥근 깃: 통통하게 말린 단면이 목을 돌아 가슴에서 여며진다. 끝은 둥글게 오므라든다."""
    C = neckline(tree, key); n = len(C); from scipy.ndimage import gaussian_filter1d as gf
    t = np.linspace(0, 1, n); T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = np.array([(lambda q, c: q*(1 if q@(c-np.array([0, .03, c[2]-.05])) > 0 else -1))(np.array(tree.find_nearest(Vector(c))[1]), c) for c in C]); N = gf(N, 5, axis=0, mode='nearest'); N /= np.linalg.norm(N, axis=1, keepdims=True); B = np.cross(T, N); B /= np.linalg.norm(B, axis=1, keepdims=True); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; d = np.minimum(L_, L_[-1]-L_); cap = np.sqrt(np.clip(1-(1-np.clip(d/.030, 0, 1))**2, .0, 1))*.97+.03
    W = w*(.86+.20*smooth(.55, .85, t))*cap; H = h*(.75+.35*smooth(.5, .8, t))*cap; lift = .0015+.0070*smooth(.42, .72, t); m = 22; ph = np.linspace(0, 2*np.pi, m+1); c, s_ = np.cos(ph), np.sin(ph); X = np.sign(c)*np.abs(c)**.85*.5; Y = np.where(s_ > 0, np.abs(s_)**.72, -.38*np.abs(s_)**.6); C = C+B*(.0045*np.sin(L_*21+.7))[:, None]
    wr = 1+.055*np.sin(L_*150+1.2*np.sin(L_*37))[:, None]*np.clip(s_, 0, 1)[None]; P = C[:, None]+B[:, None]*(X[None]*W[:, None])[..., None]+N[:, None]*(lift[:, None]+Y[None]*H[:, None]*wr)[..., None]; uv = np.stack([np.broadcast_to(np.r_[0, np.cumsum(np.hypot(np.diff(X)*w, np.diff(Y)*h))]/.36, (n, m+1)), np.broadcast_to(L_[:, None]/.36, (n, m+1))], -1); return [grid_surface(f'{key}_lapel', P, uv, mat=M(mat))]

def ring_on(tree, z, off=.006, n=96, tilt=0):
    P = []
    for a in np.linspace(0, 2*np.pi, n+1): d = Vector((math.cos(a), math.sin(a), 0)); h = tree.ray_cast(Vector((0, .02, z+tilt*math.sin(a)))+d*1.1, -d); P.append(np.array(h[0])+np.array(d)*off if h[0] is not None else np.array((0, .02, z))+np.array(d)*.25)
    P = np.array(P); r = np.hypot(P[:, 0], P[:, 1]-.02); from scipy.ndimage import maximum_filter1d, gaussian_filter1d; r2 = np.maximum(gaussian_filter1d(maximum_filter1d(r, 5, mode='wrap'), 3, mode='wrap'), r); k = (r2/r)[:, None]; return np.concatenate([P[:, :1]*k, (P[:, 1:2]-.02)*k+.02, P[:, 2:]], 1)
def tassel(name, top, L_, pal, r=.010, n=26, knot='gold', seed=0, tree=None):
    """술: 매듭 구슬 + 실 다발. tree 를 주면 실이 옷의 굴곡을 타고 늘어진다"""
    rr = np.random.default_rng(seed); top = np.array(top, float); o = [scatter(name+'k', bead(r*1.05), [top], 12, pal=knot), rev(name+'c', [(r*.55, 0), (r*.9, -.004), (r*.95, -.016), (r*.8, -.020)], knot, 14, tuple(top-np.array([0, 0, r*.9])))]
    if tree is not None:
        for i in range(n):
            x = top[0]+r*.8*(rr.random()*2-1); y = top[1]-r*.3*rr.random(); L1 = L_*(.88+.14*rr.random()); w = 1+.55*rr.random(); of = .0022+.0042*rr.random(); P = []
            for t in np.linspace(0, 1, 7):
                z = top[2]-r*1.5-L1*t; xx = top[0]+(x-top[0])*(1+(w-1)*t); h = front(tree, xx, z, of); y = y if h is None or abs(h[1]-y) > .045 else min(h[1], y+.002); P.append((xx, y, z))
            o.append(tube(name+f't{i}', P, .0013, pal, n=4, steps=9))
        return join(o, name)
    for i in range(n): a = rr.random()*6.283; q = r*.8*math.sqrt(rr.random()); b = top+np.array([q*math.cos(a), q*math.sin(a), -r*1.6]); e = b+np.array([math.cos(a)*r*.55*rr.random(), math.sin(a)*r*.55*rr.random(), -L_*(.9+.12*rr.random())]); o.append(tube(name+f't{i}', [b, (b+e)/2+np.array([math.cos(a), math.sin(a), 0])*r*.25, e], .0013, pal, n=4, steps=5))
    return join(o, name)

# ───────────── 허생원 ─────────────
def tuck(C, key, body, near=.052, deep=.0085):
    """띠가 팔과 몸 사이 골로 돌아 들어가게 한다: 골 가까이에서는 둥글린 둘레를 버리고 옷 표면을 그대로 타다가 소매 밑으로 스며든다(끝이 뚝 끊기지 않게)"""
    from scipy.spatial import cKDTree; from scipy.ndimage import gaussian_filter1d as gf; R = robes.load(key); d = np.minimum(*[cKDTree(R[f'sl{s}'].reshape(-1, 3)).query(C)[0] for s in (-1, 1)]); k = gf(smooth(near, near*.30, d), 1.3, mode='wrap'); O = C-np.array([0, .02, 0]); O[:, 2] = 0; r = np.linalg.norm(O, axis=1); O /= r[:, None]+1e-9; rt = r.copy()
    for i in range(len(C)): h = body.ray_cast(Vector(np.array([0, .02, C[i][2]])+O[i]*1.1), Vector(-O[i])); rt[i] = np.hypot(h[0].x, h[0].y-.02) if h[0] is not None else r[i]
    rt = np.minimum(gf(rt, 1.4, mode='wrap')+.0030, r); return C+O*gf((rt-r)*k-deep*smooth(.45, 1, k), 1.0, mode='wrap')[:, None]
def yangban_parts(tree, body):
    B, H = [], []; B += collar(tree, 'yangban', .052, 'chr_white', 'chr_ivory'); wrap = bvh([bpy.data.objects['yangban_torso']]+B[:1])
    # 술띠: 가는 끈 두 줄이 앞으로 처지며 감기고, 고를 낸 매듭에서 술 두 가닥이 옷 위로 늘어진다
    for dz, tl, r_ in ((.007, .013, .0050), (-.006, .019, .0050)):
        C = ring_on(wrap, .612+dz, .0030, tilt=tl); C[:, 2] += .0016*np.sin(np.linspace(0, 2*np.pi, len(C))*7+dz*400)
        C = tuck(C, 'yangban', body); B.append(tube('yb_cord', C[::2], r_, 'crimson', n=8, steps=230))
    f = front(body, .045, .597, .015); up_ = np.array([0, 0, 1.]); B += [scatter('yb_kn', bead(.0118), [f, f+np.array([.004, -.004, -.013])], 12, pal='crimson')]
    for sx, dr in ((-1, .010), (1, .004)):   # 고 두 개
        B.append(tube('yb_lp', [f+np.array([0, -.004, 0]), f+np.array([sx*.022, -.010, .012]), f+np.array([sx*.046, -.008, .004+dr*.4]), f+np.array([sx*.044, -.010, -.013]), f+np.array([sx*.018, -.010, -.010]), f+np.array([0, -.005, -.004])], .0044, 'crimson', n=7, steps=34))
    for x0, L_, dr, sd in ((.056, .046, .012, 1), (.036, .030, -.010, 2)):
        P = [f+np.array([(x0-.045)*.6, -.006, -.012])]; y_ = P[0][1]
        for t in np.linspace(.12, 1, 12): z = .597-.012-L_*t; h = body.ray_cast(Vector((x0+dr*t, -1.2, z)), Vector((0, 1, 0)))[0]; y_ = min(y_+.0016, y_ if h is None else h.y-.0058); P.append(np.array([x0+dr*t, y_, z]))   # 옷의 결에 밀려 옆으로 꺾이지 않게 앞뒤로만 옷을 탄다
        P = np.array(P); from scipy.ndimage import gaussian_filter1d as gf; P[:, 0] = gf(P[:, 0], 1.6, mode='nearest'); P[:, 1] = np.minimum(gf(P[:, 1], 1.4, mode='nearest'), P[:, 1]+.002)
        B += [tube('yb_c', P, .0046, 'crimson', n=7, steps=40), tassel('yb_t', P[-1]+np.array([0, -.004, -.006]), .058, 'crimson', .0098, 40, 'gold', sd, body)]
    # 탕건 + 갓
    H.append(rev('yb_tang', [(.120, 1.118), (.134, 1.122), (.141, 1.150), (.140, 1.190), (.126, 1.235), (.100, 1.258), (.092, 1.310), (.083, 1.342), (.04, 1.352), (1e-4, 1.353)], 'black', 40, (0, .035, 0))); hz = 1.264; hy = .018
    br = [(.112, hz+.004), (.150, hz+.006), (.200, hz+.004), (.255, hz-.002), (.305, hz-.011), (.345, hz-.022), (.352, hz-.025)]; P = lathe('yb_brim', br, 96, M('chr_horsehair')); setuv_polar(P, 6, 1); cr = [(.114, hz+.002), (.110, hz+.045), (.106, hz+.095), (.102, hz+.135), (.100, hz+.160)]; Q = lathe('yb_crown', cr, 64, M('chr_horsehair')); setuv_polar(Q, 3, 1); T_ = lathe('yb_top', [(1e-4, hz+.171), (.05, hz+.170), (.086, hz+.167), (.100, hz+.160)], 64, M('chr_horsehair')); setuv_polar(T_, 3, 1)
    for o in (P, Q, T_): o.location = (0, hy, 0); o.rotation_euler = (math.radians(5), 0, 0); o.location.z = .0; pv = Vector((0, hy, hz)); o.matrix_basis = Matrix.Translation(pv)@Matrix.Rotation(math.radians(6), 4, 'X')@Matrix.Translation(-Vector((0, 0, hz))); apply_xform(o); H.append(o)
    for z_, r_, w_ in ((hz+.004, .1155, .0042), (hz-.025, .3525, .0026), (hz+.160, .1005, .0024)): o = rev('yb_r', [(r_+w_*math.cos(a), z_+w_*math.sin(a)) for a in np.linspace(0, 2*np.pi, 9)], 'black', 96); o.matrix_basis = Matrix.Translation(Vector((0, hy, hz)))@Matrix.Rotation(math.radians(6), 4, 'X')@Matrix.Translation(-Vector((0, 0, hz))); apply_xform(o); H.append(o)
    # 호박 갓끈: 관자놀이에서 턱 밑으로 모여 가슴까지
    pts = {}; 
    for s in (-1, 1): pts[s] = catmull([(s*.150, -.045, 1.246), (s*.160, -.075, 1.14), (s*.142, -.120, 1.01), (s*.082, -.152, .930), (s*.0075, -.168, .8895)], 36)
    drop = catmull([(0, -.172, .874), (.013, -.193, .815), (.010, -.228, .73), (.020, -.262, .648)], 38); a_, b_, c_ = [], [], []
    for s in (-1, 1):
        for i, q in enumerate(pts[s]): (a_ if i % 3 else b_).append(q)
    for i, q in enumerate(drop): (a_ if i % 3 else c_).append(q)
    H += [scatter('yb_bd1', bead(.0068, 10), a_, 10, pal='amber'), scatter('yb_bd2', bead(.0082, 10, 1.15), b_, 10, pal='black'), scatter('yb_bd3', bead(.0090, 10, 1.15), c_, 10, pal='jade'), scatter('yb_bdk', bead(.0128, 14), [(0, -.170, .8865)], 14, pal='gold'), tassel('yb_t3', drop[-1]+np.array([0, 0, -.008]), .060, 'navy', .009, 26, 'gold', 5)]
    return B, H
def setuv_polar(o, ru, rv):
    lay = o.data.uv_layers['UVMap']; n = len(o.data.loops); uv = np.empty(n*2, np.float32); lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 0] = uv[:, 0]/max(uv[:, 0].max(), 1e-6)*ru; uv[:, 1] = 1-uv[:, 1]/max(uv[:, 1].max(), 1e-6)*rv; lay.data.foreach_set('uv', uv.ravel())

# ───────────── 연화 각시 ─────────────
def flower_orn(name, c, n, r, petal='gold', core='pearl', k=6):
    """금속 꽃: 둥근 잎 k 장 + 가운데 구슬. n = 바깥 방향"""
    n = np.array(n, float); n /= np.linalg.norm(n); u = np.cross(n, (0, 0, 1.)); u = u/np.linalg.norm(u) if np.linalg.norm(u) > .1 else np.array([1., 0, 0]); v = np.cross(n, u); P, D = [], []
    for i in range(k): a = i/k*2*math.pi; d = u*math.cos(a)+v*math.sin(a); P.append(np.array(c)+d*r*.58); D.append(n+d*.35)
    return [scatter(name+'p', [(1e-5, -.12*r), (.36*r, -.06*r), (.43*r, .02*r), (.30*r, .09*r), (1e-5, .07*r)], P, 10, dirs=D, pal=petal), scatter(name+'c', bead(r*.27, 10), [np.array(c)+n*r*.16], 10, pal=core)]
def gaksi_parts(tree, body):
    B, H = [], []; B += collar(tree, 'gaksi', .048, 'chr_white', 'chr_crimson'); C = tuck(ring_on(body, .640, .004, tilt=-.010), 'gaksi', body); B.append(band('gk_belt', C[:-1][np.r_[0:len(C)-1, 0]], .058, .004, M('chr_crimson'), .16, None, .006))
    # 가채: 뒷머리 덩이 + 양 귀밑으로 흐르는 낭자머리
    hm = MATS.get('chr_hair') or mat_tex('chr_hair', color=(.052, .042, .040), rough=.34, sheen=.25, vc=False); MATS['chr_hair'] = hm; n = 72; th = np.linspace(0, 2*np.pi, n+1); ph = np.linspace(-.44*np.pi, .5*np.pi, 40); T, F_ = np.meshgrid(th, ph); st = 1+.018*np.sin(T*46+F_*3)*np.cos(F_)+.010*np.sin(T*23+1); X = .146*np.cos(F_)**.86*np.cos(T)*st; Y = .052+.128*np.cos(F_)**.86*np.sin(T)*st; Z = 1.125+.172*np.sin(F_)*st; H.append(grid_surface('gk_hair', np.stack([X, Y, Z], -1), np.stack([T/6.28*6, F_], -1), mat=hm)); s_ = 1+.03*np.sin(T*30+F_*8); H.append(grid_surface('gk_bun', np.stack([.074*np.cos(F_)*np.cos(T)*s_*1.35, .165+.060*np.cos(F_)*np.sin(T)*s_, .985+.056*np.sin(F_)*s_], -1), np.stack([T, F_], -1), mat=hm))
    for s in (-1, 1): H.append(sweep('gk_lock', catmull([(s*.128, .01, 1.13), (s*.146, .02, 1.05), (s*.128, .065, .985), (s*.07, .13, .975)], 26), circle(.034, 14)*np.array([1, 1.25]), np.interp(np.linspace(0, 1, 26), [0, .3, .7, 1], [.7, 1.0, 1.05, .8]), hm))
    # 용잠: 쪽을 가로지르는 긴 금비녀 + 앞댕기
    H.append(tube('gk_pin', [(-.265, .118, .992), (0, .150, .985), (.265, .118, .992)], .0062, 'gold', n=10, steps=30)); 
    for s in (-1, 1):
        e = np.array([s*.265, .118, .992]); H += [scatter('gk_ph', bead(.0135, 12, 1.2), [e], 12, pal='gold'), scatter('gk_pj', bead(.0088, 10), [e+np.array([s*.017, 0, .002])], 10, pal='coral')]; H += flower_orn('gk_pf', e+np.array([-s*.012, -.014, .004]), (s*.3, -1, .2), .018, 'gold', 'jade')
        C = catmull([(s*.224, .112, .986), (s*.232, .092, .960), (s*.236, .078, .915), (s*.232, .070, .865), (s*.226, .066, .812)], 26); H.append(band('gk_ribbon', C, np.interp(np.linspace(0, 1, 26), [0, .25, .9, 1], [.022, .040, .046, .046]), .0016, M('chr_crimson'), .15, None, .001)); H.append(scatter('gk_rb', bead(.0060, 8), [C[-1]+np.array([0, k*.013, -.007]) for k in (-1, 0, 1)], 8, pal='pearl'))
    # 화관
    cz = 1.262; cy = -.004; H.append(rev('gk_cap', [(.070, cz-.012), (.074, cz), (.072, cz+.030), (.077, cz+.062), (.080, cz+.070), (.060, cz+.078), (1e-4, cz+.082)], 'black', 12, (0, cy, 0)))
    for z_, r_ in ((cz-.008, .0745), (cz+.031, .0735), (cz+.068, .0815)): H.append(rev('gk_cr', [(r_+.0032*math.cos(a), z_+.0032*math.sin(a)) for a in np.linspace(0, 2*np.pi, 9)], 'gold', 48, (0, cy, 0)))
    for i in range(9): a = math.radians(-90+(i-4)*36); d = np.array([math.cos(a), math.sin(a), 0]); H += flower_orn(f'gk_f{i}', np.array([0, cy, cz+.012])+d*.0765, d+np.array([0, 0, .1]), .0150, 'gold', ('coral', 'jade', 'pearl')[i % 3], 6); H += [scatter('gk_sb', bead(.0055, 8), [np.array([0, cy, cz+.050])+d*.0785], 8, pal=('jade', 'pearl', 'coral')[i % 3])]
    top = []; rr = np.random.default_rng(4)
    for i in range(7): a = math.radians(-90+(i-3)*30); d = np.array([math.cos(a), math.sin(a), 0]); b0 = np.array([0, cy, cz+.074])+d*.060; e = b0+d*(.030+.012*rr.random())+np.array([0, 0, .040+.022*(1-abs(i-3)/3)]); H.append(tube('gk_sp', [b0, (b0+e)/2+np.array([0, 0, .012]), e], .0023, 'gold', n=6, steps=10)); H += flower_orn('gk_tr', e, d+np.array([0, 0, .5]), .0125, 'gold', ('pearl', 'coral', 'pearl', 'jade')[i % 4], 5)
    H.append(scatter('gk_topj', bead(.013, 14), [(0, cy, cz+.095)], 14, pal='coral')); H += flower_orn('gk_topf', (0, cy, cz+.084), (0, 0, 1), .030, 'gold', 'gold', 8)
    # 이마로 드리운 구슬발
    dr = []
    for i in range(-4, 5):
        x = i*.0165; y0 = -math.sqrt(max(.080**2-x*x, 0))+cy
        for k in range(4 if abs(i) < 4 else 3): dr.append((x, y0-.006-.004*k, cz-.020-.0098*k))
    H.append(scatter('gk_dr', bead(.0040, 8), dr, 8, pal='pearl')); H.append(scatter('gk_drc', bead(.0052, 8, 1.3), [(i*.0165, -math.sqrt(max(.080**2-(i*.0165)**2, 0))+cy-.022-(0 if abs(i) < 4 else -.004), cz-.020-.0098*(4 if abs(i) < 4 else 3)-.002) for i in range(-4, 5)], 8, pal='coral')); return B, H

# ───────────── 범 영감 ─────────────
def beom_parts(tree, body):
    B, H = [], []; B += lapel(tree, 'beom')
    f = front(bvh([bpy.data.objects['beom_torso']]+B[:1]), -.087, .5535, .0010)
    if f is not None: B += [scatter('bm_btr', bead(.0152, 22, .42), [f], 22, dirs=[(-.20, -1, .10)], pal='gold'), scatter('bm_bt', bead(.0112, 18, .74), [f+np.array([-.0010, -.0052, .0005])], 18, dirs=[(-.20, -1, .10)], pal='amber')]   # 깃 끝을 여미는 호박 단추(금테)
    B += stole(bvh([bpy.data.objects[f'beom_{n}'] for n in ('torso', 'sl-1', 'sl1')]+B[:1])); H += mane()
    for s in (-1, 1):   # 귀와 수염
        e = grid_ear(s); H.append(e)
        for i in range(5): b = MASK_POS+np.array([s*(.040+.006*i), -.098+.005*i, -.048-.007*(i % 3)]); a = (-.30+.17*i); H.append(tube('bm_wh', [b, b+np.array([s*.07, -.014, .012+.035*a]), b+np.array([s*.155, .010, .004+.10*a]), b+np.array([s*.225, .050, -.022+.15*a])], .0023, 'ivory', n=5, scale=[1, .88, .62, .22], steps=16))
    # 삿갓: 살짝 젖혀 쓴 대오리 갓 + 쌓인 눈
    hz = 1.268; prof = [(1e-4, hz+.222), (.018, hz+.216), (.058, hz+.184), (.122, hz+.136), (.198, hz+.084), (.275, hz+.038), (.340, hz+.003), (.368, hz-.009)]; o = lathe('bm_sat', prof, 96, M('chr_bamboo')); setuv_len(o, .22, 9); i_ = lathe('bm_sati', [(a*.985+1e-5, b-.011) for a, b in prof], 96, M('chr_bamboo')); setuv_len(i_, .22, 9); i_.data.flip_normals(); rim = rev('bm_rim', [(.367+.0070*math.cos(a), hz-.014+.0066*math.sin(a)) for a in np.linspace(0, 2*np.pi, 11)], 'bamboo', 96); knob = rev('bm_knob', [(1e-4, hz+.252), (.010, hz+.250), (.015, hz+.240), (.013, hz+.230), (.022, hz+.221), (.024, hz+.210)], 'bamboo', 16); hat = [o, i_, rim, knob]
    for k in range(12): a = k/12*2*np.pi; hat.append(tube('bm_rib', [(math.cos(a)*q[0]*1.004, math.sin(a)*q[0]*1.004, q[1]+.0025) for q in prof[1:]], .0026, 'bamboo', n=5, steps=18))
    sm = MATS.get('chr_snow') or mat_tex('chr_snow', color=(.86, .91, .98), rough=.72); MATS['chr_snow'] = sm; nu, nv = 120, 40; t = np.linspace(0, 2*np.pi, nu+1); v = np.linspace(0, 1, nv); T, Vv = np.meshgrid(t, v); lim = .252+.045*np.sin(T*3+1)+.028*np.sin(T*7+2)+.016*np.sin(T*13); lim = lim-.075*np.exp(-((((T-4.5+np.pi) % (2*np.pi))-np.pi)/.55)**2); rr_ = Vv*lim+1e-4; pz = np.interp(rr_, [q[0] for q in prof], [q[1] for q in prof]); hh = .0165*np.clip(1-Vv**5, 0, 1)**.5*(1+.35*np.sin(T*5+rr_*22)*Vv+.25*np.sin(T*11-rr_*31)*Vv); sn = grid_surface('bm_snow', np.stack([rr_*np.cos(T), rr_*np.sin(T), pz+hh-.003*Vv**12], -1), np.stack([T, Vv], -1), mat=sm); sn.data.flip_normals(); hat.append(sn)
    X = Matrix.Translation(Vector((0, .045, hz)))@Matrix.Rotation(math.radians(-13), 4, 'X')@Matrix.Rotation(math.radians(-4), 4, 'Y')@Matrix.Translation(-Vector((0, 0, hz)))
    for h in hat: h.matrix_basis = X; apply_xform(h); H.append(h)
    # 장죽: 호랑이 담배 피우던 시절. 입꼬리에 물고 앞으로 비스듬히
    a = MASK_POS+np.array([-.058, -.070, -.078]); b = a+np.array([-.265, -.250, -.120]); q = lambda t: a+(b-a)*t+np.array([0, 0, -.018])*math.sin(t*math.pi); H += [tube('bm_pipe', [q(.10), q(.4), q(.7), q(.93)], .0062, 'bamboo', n=10, steps=30), tube('bm_mouth', [q(-.05), q(.03), q(.115)], .0072, 'brass', n=10, scale=[.7, .75, 1.05], steps=12), tube('bm_bowln', [q(.915), q(.96), q(1.0), q(1.0)+np.array([-.010, -.010, .014])], .0078, 'brass', n=10, steps=16), rev('bm_bowl', [(.006, -.012), (.013, -.006), (.0165, .006), (.0170, .016), (.0145, .0165), (.0125, .008), (1e-4, .005)], 'brass', 20, tuple(q(1.0)+np.array([-.012, -.012, .022])))]
    for t_ in (.25, .5, .75): H.append(scatter('bm_nd', bead(.0076, 10, .5), [q(t_)], 10, dirs=[b-a], pal='bamboo'))
    beom_parts.pipe = tuple(q(1.0)+np.array([-.012, -.012, .036])); return B, H
def pelt(root, mid, band, tips, r, n, tone):
    """뿌리마다 네 줄의 색: 어두운 속털 → 몸 빛깔 → 밝은 띠 → 끝(둘 가운데 하나). tone: 뿌리마다의 밝기"""
    c = np.array([lin(root), lin(mid), lin(band)]); e = np.array([lin(h) for h in tips])[r.integers(0, len(tips), n)]; return np.concatenate([np.repeat(c[None], n, 0), e[:, None]], 1)*np.asarray(tone)[:, None, None]
def stole(tree):
    """털목도리: 깃과 어깨 위에 얹힌 두툼한 띠. 몸의 높이를 재어 그 위에 두께를 주고, 바깥·아래로 흐르는 올을 심는다. 밑에는 짙은 속털 한 장."""
    from scipy.ndimage import gaussian_filter as gf, maximum_filter as mf
    r = np.random.default_rng(3); na, nk, nr = 120, 26, 64; A = np.arange(na)/na*2*np.pi; K = np.linspace(0, 1, nk); fr = np.cos(A+np.pi/2)*.5+.5; q = np.linspace(.060, .310, nr); G = np.empty((na, nr)); dx, dy = np.cos(A)*1.10, np.sin(A)*.98
    for i in range(na):
        for j in range(nr): h = tree.ray_cast(Vector((dx[i]*q[j], .020+dy[i]*q[j], 1.3)), Vector((0, 0, -1))); G[i, j] = h[0][2] if h[0] is not None else 0
    G = np.where(q[None] < .108, .858, np.maximum(G, .40)); G = gf(mf(np.concatenate([G]*3), (7, 7), mode='nearest'), (3.2, 2.4), mode='nearest')[na:2*na]; ds = np.hypot(np.diff(q)[None]*np.hypot(dx, dy)[:, None], np.diff(G, axis=1)); L_ = np.concatenate([np.zeros((na, 1)), np.cumsum(ds, 1)], 1); W = .196+.040*fr   # 몸을 따라 잰 너비가 고르다
    rad = np.stack([np.interp(K*W[i], L_[i], q) for i in range(na)]); Z = np.stack([np.interp(K*W[i], L_[i], G[i]) for i in range(na)]); rad, Z = (gf(np.concatenate([m]*3), (2.4, .8), mode='nearest')[na:2*na] for m in (rad, Z)); S = np.stack([dx[:, None]*rad, .020+dy[:, None]*rad, Z], -1)
    def frame(S): dk = np.gradient(S, axis=1); da = (np.roll(S, -1, 0)-np.roll(S, 1, 0))/2; n_ = np.cross(da, dk); n_ /= np.linalg.norm(n_, axis=-1, keepdims=True); n_ *= np.where(n_[..., 2:3] < 0, -1, 1); return n_, dk/np.linalg.norm(dk, axis=-1, keepdims=True)
    n_, _ = frame(S); S = S+n_*(.004+.034*np.sin(np.pi*K**.80))[None, :, None]-np.array([0, 0, 1.])*(.070*smooth(.15, 0, K))[None, :, None]; n_, dk = frame(S)
    N = 2000; k = (np.arange(N)*.61803398875) % 1; k = k**.90; a = r.random(N)*na; i0 = a.astype(int); f = (a-i0)[:, None]; j = k*(nk-1); j0 = np.minimum(j.astype(int), nk-2); g = (j-j0)[:, None]; at = lambda Q: (Q[i0, j0]*(1-g)+Q[i0, j0+1]*g)*(1-f)+(Q[(i0+1) % na, j0]*(1-g)+Q[(i0+1) % na, j0+1]*g)*f
    p, nn, fl = at(S), at(n_), at(dk); tw = np.cross(nn, fl); w = np.sin(a/na*2*np.pi*5+k*3)*.22; d = fl*(.55+.55*k)[:, None]+nn*(.80-.42*k)[:, None]+tw*w[:, None]+r.normal(size=(N, 3))*.13; tone = .74+.26*np.sin(a/na*2*np.pi*3+1.3)*np.sin(k*4)+.42*r.random(N)**1.6
    fur = strands('bm_fur', p-nn*.006, d, nn, .046+.034*k+.012*r.random(N), pelt('#0b0706', '#35241a', '#9c7d5e', ('#150d0a', '#1d130e', '#d6c09e', '#5e4431'), r, N, tone), 8, .0021, .0095, 5, .30)
    U = np.concatenate([S, S[:1]])-np.concatenate([n_, n_[:1]])*.007; under = grid_surface('bm_furu', U[::2, ::2], np.zeros((na//2+1, (nk+1)//2, 2)), mat=MATS['chr_fur'], colors=np.broadcast_to(np.array(lin('#1a110c')), U[::2, ::2].shape)); return [under, fur]
def mane():
    """갈기: 탈 둘레의 긴 털과, 탈 테두리에서 갈기까지를 메우는 짧은 털(옆으로 돌아보아도 탈이 떠 보이지 않게)"""
    r = np.random.default_rng(4); R, D, O, Ln, C = [], [], [], [], []; blk, cream, org = ('#080504', '#140c08', '#1c120d', '#0b0706'), ('#3a2a1e', '#9c8466', '#efe2c6', '#fff6e2'), ('#2a1206', '#9a4a16', '#e39a48', '#f3c27a')
    def tone(a, z): s = math.sin(a*11+.6)*.5+.5; return np.array([lin(h) for h in (blk if s > .80 else cream if z < -.02 and s < .45 else org)])*(.78+.44*r.random())
    for i in range(980):
        a = r.random()*2*np.pi; q = r.random(); x, z = math.cos(a), math.sin(a)
        if z > .80: continue
        p = np.array([x*(.156+.012*q), .046+.030*q, z*(.148+.012*q)]); R.append(MASK_POS+p); D.append(np.array([x, .28+.45*q, z*.85-.12])+r.normal(size=3)*.12); O.append([x*.55, -.75, z*.55]); Ln.append(.050+.042*r.random()+.016*max(0, -z)); C.append(tone(a, p[2]))
    for i in range(620):
        a = r.random()*2*np.pi; q = r.random(); x, z = math.cos(a), math.sin(a)
        if z > .90: continue
        p = np.array([x*(.140+.016*q), .004+.044*q, z*(.134+.014*q)]); R.append(MASK_POS+p); D.append(np.array([x*(.55+.25*q), .95-.25*q, z*.5-.10])+r.normal(size=3)*.12); O.append([x, .1, z]); Ln.append(.036+.026*r.random()); C.append(tone(a, p[2]))
    H = [strands('bm_mane', R, D, O, Ln, C, 7, .0019, .0080, 8, .16)]; R, D, O, Ln, C = [], [], [], [], []
    for s in (-1, 1):   # 귀: 테두리의 짧은 털과 귓속의 흰 털
        M_ = np.array(Matrix.Rotation(s*math.radians(32), 3, 'Y')); b = MASK_POS+np.array([s*.122, .020, .098])
        for i in range(150):
            v = r.random(); u = r.choice([-1, 1]); w = .044*math.sqrt(max(0, 1-v**2.6))+.004; edge = i < 105; u *= 1 if edge else r.random()*.62; q = np.array([u*w, .012*u*u+(.004 if edge else -.012), v*.066]); d = np.array([u*(1-v*.55)*(1. if edge else .25), .15 if edge else -.45, .30+.75*v]); R.append(M_@q+b); D.append(M_@d+r.normal(size=3)*.10); O.append([0, -1, .1]); Ln.append(.014+.012*r.random() if edge else .020+.014*r.random()); C.append(np.array([lin(h) for h in (blk if edge else ('#4a3626', '#b79a78', '#efe2c6', '#fff6e2'))])*(.8+.4*r.random()))
    return H+[strands('bm_earfur', R, D, O, Ln, C, 6, .0015, .0050, 9, .10)]
def setuv_len(o, tile, ru): lay = o.data.uv_layers['UVMap']; n = len(o.data.loops); uv = np.empty(n*2, np.float32); lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); uv[:, 0] = uv[:, 0]/uv[:, 0].max()*ru; uv[:, 1] = uv[:, 1]/tile; lay.data.foreach_set('uv', uv.ravel())
def grid_ear(s):
    n, m = 34, 22; u = np.linspace(-1, 1, n); v = np.linspace(0, 1, m); U_, V_ = np.meshgrid(u, v); w = .044*np.sqrt(np.clip(1-V_**2.6, 0, 1))+.004; X = U_*w; Z = V_*.066; Y = -.020*(1-U_**2)*(1-V_*.6)+.016*(1-U_**2); P = np.stack([X, Y+.012*U_**2, Z], -1); R = np.array(Matrix.Rotation(s*math.radians(32), 3, 'Y')); P = P@R.T+MASK_POS+np.array([s*.122, .020, .098]); k_ = (smooth(.80, .42, np.abs(U_)+.05*np.sin(V_*31+U_*9))*smooth(.92, .62, V_))[..., None]; c = lerp(np.array(lin('#1a120d')), lerp(np.array(lin('#8d5a3a')), np.array(lin('#e8d6bb')), V_[..., None]**.6), k_); m_ = MATS['chr_fur'] if 'chr_fur' in MATS else None; return grid_surface('bm_ear', P, np.zeros((m, n, 2)), mat=m_, colors=c)

# ───────────── 조립 ─────────────
FAB = dict(yangban=('chr_ivory', 'chr_ivory'), gaksi=('chr_crimson', 'chr_saekdong'), beom=('chr_quilt', 'chr_quilt')); PARTS = dict(yangban=yangban_parts, gaksi=gaksi_parts, beom=beom_parts); TILE = dict(yangban=.42, gaksi=.30, beom=.36)
def assemble(key, maskN=1024, mask_m=150):
    textures(); MATS.clear(); masks_reg = None; MATS['chr_orn'] = palette_mat(); R = robes.load(key); a, b = FAB[key]; robe = [cloth_obj(f'{key}_torso', R['torso'], TILE[key], M(a))]
    for s in (-1, 1): robe.append(cloth_obj(f'{key}_sl{s}', R[f'sl{s}'], TILE[key], M(b), key == 'gaksi', .9, .85))
    if key == 'beom': MATS['chr_fur'] = mat_tex('chr_fur', rough=.78, vc=True, sheen=.4, double=True)
    tree = bvh(robe); B, H = PARTS[key](tree, bvh(robe[:1]))
    for s in (-1, 1): robe.append(cuff(f'{key}_cuff{s}', R[f'sl{s}'], M('chr_white')))
    os.makedirs(masks.OUT+'tex', exist_ok=True)
    mk = masks.build_mask(key, maskN, mask_m); mk.location = MASK_POS; mk.rotation_euler = (math.radians(3), 0, 0); apply_xform(mk); return robe, B, H, mk

def bake_ao(objs, extra=(), rays=40, reach=.45):
    """정점 AO(BVH 광선) + 이웃 평활. 정점색 R=AO, G=흔들림, B=예비. 털은 색*AO."""
    dg = bpy.context.evaluated_depsgraph_get(); tree = bvh(list(objs)+list(extra)); r = np.random.default_rng(1); k = np.arange(rays)+.5; ph = k*2.399963; ct = np.sqrt(1-k/rays); st = np.sqrt(k/rays); base = np.stack([st*np.cos(ph), st*np.sin(ph), ct], -1); ray = tree.ray_cast
    for o in objs:
        me = o.data; n = len(me.vertices); co = np.empty(n*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(n*3, np.float32); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); ao = np.ones(n); u = np.cross(no, np.where(np.abs(no[:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); u /= np.linalg.norm(u, axis=1, keepdims=True)+1e-9; v = np.cross(no, u); a = r.random(n)*6.283
        for i in range(n):
            c, s_ = math.cos(a[i]), math.sin(a[i]); d = (base[:, :1]*c-base[:, 1:2]*s_)*u[i]+(base[:, :1]*s_+base[:, 1:2]*c)*v[i]+base[:, 2:3]*no[i]; p = Vector(co[i]+no[i]*.0035); h = 0.
            for q in d.tolist():
                t = ray(p, q, reach)[3]
                if t is not None: h += 1-(t/reach)**.5*.65
            ao[i] = 1-h/rays
        E = np.empty(len(me.edges)*2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
        for _ in range(3): s2, c2 = ao.copy(), np.ones(n); np.add.at(s2, E[:, 0], ao[E[:, 1]]); np.add.at(s2, E[:, 1], ao[E[:, 0]]); np.add.at(c2, E[:, 0], 1); np.add.at(c2, E[:, 1], 1); ao = s2/c2
        ao = np.clip(ao*1.12, .04, 1); at = me.color_attributes.get('Color'); fur = at is not None and any(m and m.name == 'chr_fur' for m in me.materials); C = np.ones((n, 4), np.float32)
        if at is not None: q = np.empty(n*4, np.float32); at.data.foreach_get('color', q); C = q.reshape(-1, 4)
        if fur: C[:, :3] = C[:, :3]*(ao[:, None]*.75+.25)
        else: C[:, 0] = ao; C[:, 1] = np.array(o.get('sway', 0.)) if not isinstance(o.get('sway'), str) else SWAY[o.name]; C[:, 2] = CAV.get(o.name, 0)
        at = at or me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); at.data.foreach_set('color', C.ravel()); me.color_attributes.active_color = at
SWAY, CAV = {}, {}
def export(key):
    t0 = time.time(); reset(); robe, B, H, mk = assemble(key, 1024, 126); R = robes.load(key)
    for o, n in zip(robe, ('torso', 'sl-1', 'sl1')):
        P = R[n]; nv, nu = P.shape[:2]; v = np.linspace(0, 1, nv)[:, None]*np.ones((1, nu+1)); a = np.linspace(0, 1, nu+1)[None]*np.ones((nv, 1)); o['sway'] = 'x'; SWAY[o.name] = (smooth(.45, 1, v)*.25 if n == 'torso' else sway_of(v, a)).ravel(); cv = robes.cavity(P); CAV[o.name] = np.concatenate([cv, cv[:, :1]], 1).ravel()
    for o in robe[3:]: vs = np.array(json.loads(o['v'])); nu = len(o.data.vertices)//len(vs); o['sway'] = 'x'; SWAY[o.name] = sway_of(vs[:, None]*np.ones((1, nu)), np.linspace(0, 1, nu)[None]*np.ones((len(vs), 1))).ravel(); CAV[o.name] = (smooth(1., 1-.62*(1-vs.min()), vs)[:, None]*np.ones((1, nu))).ravel()   # 안감은 깊을수록 어둡다
    fur = [o for o in B+H if o.data.materials and o.data.materials[0].name == 'chr_fur']; cu = rounded_box('cu', .74, .74, .10, .035, 2, None, (0, 0, .05)); Bn = [o for o in B if o not in fur]; Hn = [o for o in H if o not in fur]; Hm = [o for o in Hn if o.name.startswith(('bm_wh', 'bm_pipe', 'bm_mouth', 'bm_bowl', 'bm_nd'))]; Hn = [o for o in Hn if o not in Hm]   # 수염과 장죽은 갓이 아니라 탈에 붙는다
    bake_ao(robe+[mk], [o for o in H if o not in fur]+[cu]); b = join(Bn, f'{key}_trim'); h = join(Hn, f'{key}_hat'); hm = [join(Hm, f'{key}_maskorn')] if Hm else []; bake_ao([b, h]+hm, robe+[mk]); out = [join(robe, f'{key}_robe'), b, h, mk]+hm; fb = [o for o in fur if o.name.startswith('bm_fur')]; fh = [o for o in fur if o not in fb]
    if fb: bake_ao(fb, out[:1], 16, .12); out.append(join(fb, f'{key}_collarfur'))
    if fh: bake_ao(fh, [mk], 16, .10); out.append(join(fh, f'{key}_mane'))
    mk.name = f'{key}_mask'
    for o in out:
        if o.name.split('_')[1] in ('hat', 'mask', 'maskorn', 'mane'): o.data.transform(Matrix.Translation(-Vector(PIVOT)))
        for m in o.data.materials: print(' ', o.name, m.name)
    import pack; ms = [d for o in out for d in pack.corner_arrays(o)]; sim = pack.simplify; Q = []
    def coarse(a, st): lo, ex = a.min(0), np.maximum(np.ptp(a, 0), 1e-6); return (lo+np.minimum(np.rint((a-lo)/ex*65535/st)*st, 65535)/65535*ex).astype(np.float32)   # 눈에 안 보이는 끝자리를 버려 파일을 줄인다(자리 0.1mm)
    for d in ms:
        if d['name'].endswith('_robe'): d['pos'] = coarse(d['pos'], 8); d['uv'] = coarse(d['uv'], 4); d['col'] = np.rint(d['col']*255/np.array([4, 8, 8, 255]))*np.array([4, 8, 8, 255])/255; d['col'] = np.clip(d['col'], 0, 1).astype(np.float32)
    for d in ms: rb = d['name'].endswith('_robe'); d['strand'] = d['mat'] == 'chr_fur'; pack.simplify = (lambda tri, q, ex, ue, err, light, bend: sim(tri, q, ex, ue, err, light*3.6, bend*1.55)) if rb else sim; Q.append(pack.quantize(d, None, (.00045 if key == 'beom' else .00051) if rb else .00035, .0025))   # 옷은 넓은 면이라 빛깔·법선 허용치를 넓힌다: 주름마다 삼각형이 몰리지 않게
    pack.simplify = sim; pack.write_pak(OUT+f'char_{key}.png', Q); print({o.name: tris([o]) for o in out}, round(time.time()-t0, 1), 's')

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'tex': textures(True)
    if cmd == 'export': export(sys.argv[2])
    if cmd == 'look':
        key = sys.argv[2]; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 24; reset(spp, 640, 640); robe, B, H, mk = assemble(key, 768); print(key, 'tris', tris(robe), tris(B), tris(H), tris([mk])); rounded_box('cu', .74, .74, .10, .035, 4, mat_tex('cu', color=(.30, .05, .07), rough=.8), (0, 0, .05)); rounded_box('fl', 8, 8, .1, 0, 1, mat_tex('fl', color=(.22, .13, .08), rough=.5), (0, 0, -.05))
        night_rig(eave=.6)
        for l in bpy.data.objects:
            if l.type == 'LIGHT' and l.data.type != 'SUN': l.location -= Vector((0, 1.40, 0))
        light('POINT', (0, .04, .90), 9, dict(yangban=(.13, .44, 1), gaksi=(.42, .2, 1), beom=(.06, .86, .46))[key], .05)
        render(OUT+f'{key}_a.png', camera((0, -2.55, 1.28), (0, 0, .86), 28)); render(OUT+f'{key}_b.png', camera((-1.25, -1.70, 1.30), (0, 0, .92), 28)); sheet([OUT+f'{key}_a.png', OUT+f'{key}_b.png'], OUT+f'{key}_look.png', 2, 640)
