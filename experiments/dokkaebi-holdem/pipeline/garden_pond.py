"""언 연못: 얼음판과 마스크, 괴석, 억새, 얼어붙은 연대, 징검돌."""
from garden_util import *
from garden_tex import M, T, mix, C
from garden_ground import ground_z, shoreline, shore_sd, footsteps, stones_layout, WIND, UVS
import cairo
from scipy.ndimage import map_coordinates

# ───────── 얼음 ─────────
def ice_outline(off=.05):
    S = shoreline(260); e = np.roll(S, -1, 0)-np.roll(S, 1, 0); return S+unit(np.stack([e[:, 1], -e[:, 0]], -1))*off
def ice_bbox(): S = ice_outline(); return S[:, 0].min(), S[:, 0].max(), S[:, 1].min(), S[:, 1].max()

LOTUS = [(-5.55, -5.05), (-5.95, -4.55), (-5.25, -5.55), (-6.35, -4.95), (-5.75, -5.65), (-6.75, -4.15), (-4.95, -5.95), (-6.15, -5.45), (-7.35, -4.6), (-6.9, -5.3), (-2.35, -6.75), (-2.75, -6.35), (-2.05, -7.25), (-5.45, -6.35)]

def make_ice():
    """평면 UV(경계 상자) 얼음 지도 4종. mask: R=얼음 위 눈, G=금·갇힌 기포, B=서리 거칠기"""
    n = 2048; x0, x1, y0, y1 = ice_bbox(); X, Y = uvgrid(n); wx = x0+X*(x1-x0); wy = y1-Y*(y1-y0); px = n/(x1-x0); r = np.random.default_rng(301)
    from skimage.draw import polygon2mask
    from scipy.ndimage import distance_transform_edt
    S = shoreline(500); ins = polygon2mask((n, n), np.stack([(y1-S[:, 1])/(y1-y0)*n, (S[:, 0]-x0)/(x1-x0)*n], -1)); di = distance_transform_edt(ins)/px     # 물가까지 안쪽 거리(m)
    a = wx*WIND[0]+wy*WIND[1]; c = -wx*WIND[1]+wy*WIND[0]; f = lambda u, v, o, s: fb2(u.astype(np.float32), v.astype(np.float32), o, s)
    n1 = f(wx/.9, wy/.9, 5, 302); strk = f(a/2.6+.5*f(wx/1.3, wy/1.3, 3, 306), c/.42, 5, 303); br = f(a/.30, c/.11, 4, 304); big = f(wx/2.3, wy/2.3, 3, 305)
    # R: 가장자리에서 흘러든 눈 + 바람 줄무늬(타이틀에서 정자 그림자가 비칠 가운데는 비워 둔다)
    lane = np.exp(-(((wx+3.9)*.93+(wy+7.6)*-.37)/1.35)**2)*np.exp(-((wy+7.6)/2.6)**2); sh = smooth(1, 0, di/(.20+.42*np.clip(n1+.55, 0, 1.5))+.35*br); st = smooth(.10, .40, strk+.42*big+.30*br-.42*lane-.06); R = np.clip(np.maximum(sh, st*.95), 0, 1)
    for (lx, ly) in LOTUS+[(q[0], q[1]) for q in ROCKS]:        # 줄기 뒤로 끌린 눈 꼬리
        u = (wx-lx)*WIND[0]+(wy-ly)*WIND[1]; v = -(wx-lx)*WIND[1]+(wy-ly)*WIND[0]; R = np.maximum(R, smooth(.35, .9, np.exp(-(v/(.05+.05*np.clip(u, 0, 1)))**2)*np.exp(-np.maximum(u, 0)/.32)*(u > -.05)*np.exp(-(np.minimum(u, 0)/.03)**2)+.25*br))
    # G: 금(주 균열 → 곁가지 → 잔금)과 기포
    s = cairo.ImageSurface(cairo.FORMAT_A8, n, n); q = cairo.Context(s); q.set_line_cap(cairo.LINE_CAP_ROUND); pl = cairo.ImageSurface(cairo.FORMAT_A8, n, n); p2 = cairo.Context(pl)
    def crack(x, y, ang, ln, w, lvl):
        pts = [(x, y)]; ph = 0
        while ph < ln and -40 < x < n+40 and -40 < y < n+40:
            d = r.uniform(18, 60)*(1.6 if lvl == 0 else 1); ang += r.normal()*.16+(r.random() < .10)*r.choice([-.7, .7]); x += math.cos(ang)*d; y += math.sin(ang)*d; ph += d; pts.append((x, y))
            if lvl < 2 and r.random() < (.17 if lvl == 0 else .12): crack(x, y, ang+r.choice([-1, 1])*r.uniform(.6, 1.35), ln*r.uniform(.12, .38), w*.55, lvl+1)
        for i in range(len(pts)-1): q.set_line_width(max(.7, w*(1-i/len(pts)*.75)*r.uniform(.5, 1.3))); q.set_source_rgba(0, 0, 0, r.uniform(.55, 1)); q.move_to(*pts[i]); q.line_to(*pts[i+1]); q.stroke()
        if lvl < 2 and len(pts) > 5:        # 균열면: 금 한쪽으로 비스듬히 번지는 흰 막
            i = r.integers(0, len(pts)-4); m = pts[i:i+r.integers(4, 9)]; nn = (-math.sin(ang), math.cos(ang)); off = r.uniform(14, 46)*r.choice([-1, 1]); g = cairo.LinearGradient(m[0][0], m[0][1], m[0][0]+nn[0]*off, m[0][1]+nn[1]*off); g.add_color_stop_rgba(0, 0, 0, 0, .55); g.add_color_stop_rgba(1, 0, 0, 0, 0); p2.set_source(g); p2.move_to(*m[0]); [p2.line_to(*z) for z in m[1:]]; [p2.line_to(z[0]+nn[0]*off, z[1]+nn[1]*off) for z in m[::-1]]; p2.close_path(); p2.fill()
    for sx, sy, ag, ln, w in [(.10, .46, -.12, 1.0, 5), (.34, .98, -1.05, 1.1, 4.5), (.98, .70, 2.75, .9, 4), (.55, .30, 1.9, .55, 3.5), (.20, .20, .75, .8, 4), (.72, .95, -1.9, .6, 3.2), (.42, .55, .35, .5, 3)]: crack(sx*n, sy*n, ag, ln*n, w, 0)
    def arr(z): z.flush(); return np.frombuffer(z.get_data(), np.uint8).reshape(n, z.get_stride())[:, :n]/255.
    line = arr(s).copy(); plane = blur(arr(pl), 1.2)*(.55+.45*f(wx/.05, wy/.4, 3, 310)); b = cairo.ImageSurface(cairo.FORMAT_A8, n, n); q = cairo.Context(b)
    for _ in range(46):                      # 기포 무리: 아래에서 올라오다 층층이 갇힌 흰 원반
        cx, cy = r.random(2)*n; sp = r.uniform(18, 95)
        for _ in range(r.integers(5, 26)):
            x, y = cx+r.normal()*sp, cy+r.normal()*sp*.8; rad = min(15, 1.6+r.exponential(3.4)); q.set_source_rgba(0, 0, 0, r.uniform(.18, .5)); q.arc(x, y, rad, 0, 7); q.fill(); q.set_line_width(max(.8, rad*.16)); q.set_source_rgba(0, 0, 0, r.uniform(.5, .95)); q.arc(x, y, rad, 0, 7); q.stroke()
    bub = arr(b); net = smooth(.030, .004, np.abs(f(wx/.34+.25*n1, wy/.34, 2, 311)))*smooth(.12, .5, f(wx/1.2, wy/1.2, 2, 312))*.32; G = np.clip(line+plane*.55+bub*.8+net, 0, 1)
    # B: 서리
    fe = f(a/.16, c/.05, 4, 313); B = np.clip(.14+.34*smooth(-.1, .5, n1+.5*big)+.42*smooth(.55, .0, di)+.12*fe+.30*blur(line, 7)+.10*f(wx/.03, wy/.03, 2, 314)-.10*lane, 0, 1)
    dep = norm01(f(wx/1.6, wy/1.6, 4, 315)); col = mix(C('#0a1a22'), C('#1f3d48'), np.clip(.15+.55*dep+.35*smooth(.9, 0, di), 0, 1)); col = mix(col, C('#5d7a86'), B*.30); col = mix(col, C('#cfdde6'), np.clip(G*.85, 0, 1)); col = mix(col, C('#e9eef5'), R)
    h = R*(1+.35*br+.25*n1)*4.0-line*1.2+.6*f(wx/.7, wy/.7, 2, 316)*3; nrm = normal_map(blur(h, .8), .42, wrap=False)
    return dict(col=col, nrm=nrm, orm=orm(1, np.clip(.05+.45*B+.35*G*.5+.80*R, .04, .95), 0), mask=np.stack([R, G, B], -1))

def ice_tex(): return cached('gar_ice', make_ice, (ice_outline, ice_bbox), ('col', 'nrm', 'orm', 'mask'))

def build_ice():
    """연못의 얼음판. UV 는 둘레 상자에 펴 바른 평면이고 눈·금·서리는 gar_ice_mask 에 담는다"""
    S = resample_closed(ice_outline(), .16); x0, x1, y0, y1 = ice_bbox(); g = np.stack(np.meshgrid(np.arange(x0, x1, 1.1), np.arange(y0, y1, 1.1)), -1).reshape(-1, 2); sd, _ = poly_sd(g, S); P = np.vstack([S, g[sd < -.5]]); t = delaunay(P); sd, _ = poly_sd(P[t].mean(1), S); t = t[sd < 0]
    tx = ice_tex(); m = mat_tex('gar_ice', tx['col'], tx['nrm'], tx['orm']); b = Buf(); b.add(np.c_[P, np.full(len(P), IZ)], t, np.stack([(P[:, 0]-x0)/(x1-x0), (P[:, 1]-y0)/(y1-y0)], -1), nrm=(0, 0, 1)); o = b.build('gar_ice', m, 'none', split_nrm=True); o['mask'] = os.path.basename(tx['mask']); o['bbox'] = [x0, x1, y0, y1]; return [o]

# ───────── 물건 윗면에 눈 얹기 ─────────
def snow_on(buf, objs, lo, hi, thick, res=.022, slope=1.15, zmin=-9., seed=0, w=.07, min_area=.004, step=.05, smooth_px=1.4, over=.016, gate=None, grid=None):
    """위에서 광선을 떨어뜨려 윗면 높이를 얻고, 완만한 곳마다 윤곽을 따 눈 덩이(puff)를 얹는다."""
    from scipy.ndimage import gaussian_filter
    from skimage.measure import find_contours
    xs = np.arange(lo[0], hi[0], res); ys = np.arange(lo[1], hi[1], res); X, Y = np.meshgrid(xs, ys); z, nz, hit = drop_ray(objs)(np.stack([X.ravel(), Y.ravel()], -1)); z = z.reshape(X.shape); hit = hit.reshape(X.shape); zf = np.where(hit, z, z[hit].min()-.3 if hit.any() else 0); wt = gaussian_filter(hit*1., smooth_px)+1e-6; zs = gaussian_filter(np.where(hit, z, 0.), smooth_px)/wt; gy, gx = np.gradient(zs, res); m = hit & (np.hypot(gx, gy) < slope) & (zs > zmin)
    if gate is not None: m &= gate(X, Y, zs)
    mf = gaussian_filter(m*1., 1.3); mf[0] = mf[-1] = 0; mf[:, 0] = mf[:, -1] = 0; n = 0; bs = lambda P: map_coordinates(zs, [(P[:, 1]-lo[1])/res, (P[:, 0]-lo[0])/res], order=1, mode='nearest')
    for c in find_contours(mf, .5):
        if len(c) < 8 or np.hypot(*(c[0]-c[-1])) > 1.5: continue
        q = np.stack([lo[0]+c[:, 1]*res, lo[1]+c[:, 0]*res], -1)[:-1]; ar = (q[:, 0]*np.roll(q[:, 1], -1)-np.roll(q[:, 0], -1)*q[:, 1]).sum()/2
        if abs(ar) < min_area or (ar > 0) != (_inside_val(mf, c) > .5): continue
        t = thick*min(1., (abs(ar)/.10)**.30); ww = min(w, math.sqrt(abs(ar))*.42); puff(buf, q, bs, t, ww, min(step, ww*.8), seed+n, over, sink=.012, grid=grid); n += 1
    return n

def _inside_val(mf, c):
    """윤곽 안쪽 값(구멍 윤곽을 걸러내기 위함)"""
    from skimage.draw import polygon
    r, k = polygon(c[:, 0], c[:, 1], mf.shape); return mf[r, k].mean() if len(r) else 0.

# ───────── 괴석 ─────────
def scholar_rock(seed, target, res=52):
    """태호석 같은 괴석: 기울어 쌓인 덩어리에 뚫린 구멍과 패임. 높이 1 로 정규화된 오브젝트"""
    from skimage.measure import marching_cubes
    rg = np.random.default_rng(seed); g = np.linspace(-.62, .62, res); gz = np.linspace(-.16, 1.12, int(res*1.05)); X, Y, Z = np.meshgrid(g, g, gz, indexing='ij'); P = np.stack([X, Y, Z], -1); Q = P+np.stack([fb3(P*2.1+k*9.3, 3, seed+k) for k in range(3)], -1)*.11; d = np.full(X.shape, 9.); c = np.zeros(2); n = 5
    for i in range(n):
        t = i/(n-1); ce = np.array([c[0], c[1], .05+.80*t]); r = np.array([rg.uniform(.24, .33)*(1-.42*t)+(.05 if i == n-2 else 0), rg.uniform(.19, .27)*(1-.38*t)+(.05 if i == n-2 else 0), rg.uniform(.17, .24)]); q = np.linalg.norm((Q-ce)/r, axis=-1); e = (q-1)*r.min(); h = np.clip(.5+.5*(d-e)/.07, 0, 1); d = d*(1-h)+e*h-.07*h*(1-h); c = c+rg.normal(size=2)*np.array([.095, .06])
    for _ in range(5):                      # 꿰뚫린 구멍
        o = np.array([rg.normal()*.10, 0, rg.uniform(.22, .88)]); ax = unit(np.array([rg.normal()*.45, 1., rg.normal()*.35])); v = Q-o; k = np.linalg.norm(v-ax*(v@ax)[..., None]*np.array([1, 1, 1]), axis=-1)*np.array(1.)-rg.uniform(.045, .085); h = np.clip(.5-.5*(d+k)/.05, 0, 1); d = d*(1-h)-k*h+.05*h*(1-h)
    for _ in range(34):                     # 물에 닳은 패임
        o = np.array([rg.normal()*.24, rg.normal()*.20, rg.uniform(.02, .95)]); k = np.linalg.norm((Q-o)*np.array([1, 1, .8]), axis=-1)-rg.uniform(.035, .075); h = np.clip(.5-.5*(d+k)/.035, 0, 1); d = d*(1-h)-k*h+.035*h*(1-h)
    d = d-.040*fb3(P*np.array([5.5, 5.5, 3.2]), 3, seed+20, ridged=True)-.018*fb3(P*13, 2, seed+21); V, F, _, _ = marching_cubes(d, 0.); V = V*np.array([g[1]-g[0], g[1]-g[0], gz[1]-gz[0]])+np.array([g[0], g[0], gz[0]]); from scipy.sparse.csgraph import connected_components
    from scipy.sparse import coo_matrix
    k, lab = connected_components(coo_matrix((np.ones(len(F)*2), (F[:, [0, 1]].ravel(), F[:, [1, 2]].ravel())), (len(V), len(V))), directed=False); big = np.argmax(np.bincount(lab)); F = F[lab[F[:, 0]] == big]; b = Buf(); u = np.unique(F); m = np.full(len(V), -1); m[u] = np.arange(len(u)); b.add(V[u], m[F][:, ::-1]); o = b.build('_rk', M('gar_rock'))
    me = o.data; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -.10], context='FACES'); bm.to_mesh(me); bm.free(); add_mod(o, 'DECIMATE', ratio=min(1, target/len(me.polygons))); apply_mods(o); return o

def build_rocks():
    """연못가의 괴석 다섯과 그 위에 얹힌 눈"""
    from garden_stone import vertex_ao, recolor
    rs, sn = [], Buf()
    for (x, y, H, sd, rot), tgt in zip(ROCKS, (2300, 900, 700, 520, 1000)):
        o = scholar_rock(sd, tgt, 52 if H > 1 else 40); g = float(ground_z(x, y, False)[0]); o.data.transform(Matrix.Translation((x, y, g-.10*H))@Matrix.Rotation(rot, 4, 'Z')@Matrix.Diagonal(((H*.92, H*.92, H*1.02, 1) if H > .7 else (H*1.5, H*1.35, H*.95, 1)))); o.data.update(); box_uv(o, 1/.9, sd); shade(o, 62); ao = vertex_ao(o, 20, .30*H)
        recolor(o, lambda P, N, c: np.clip((.45+.60*np.clip(ao*1.3, 0, 1))[:, None]*(1+.18*fb3(P/.35, 3, 91)[:, None])*lerp(np.array([.62, .72, .52]), np.array([1., 1., 1.02]), smooth(.0, .45, P[:, 2:3]-g+.12*fb3(P/.2, 2, 92)[:, None])), 0, 1)); h = .62*H; snow_on(sn, [o], (x-h*(1 if H > .7 else 1.5), y-h*(1 if H > .7 else 1.5)), (x+h*(1 if H > .7 else 1.5), y+h*(1 if H > .7 else 1.5)), .070+.055*H**.5, .020 if H > .7 else .014, 1.55, g+.03, sd, .085*H**.4, .0016*H, .045 if H > .7 else .035, 1.6, .020, grid=.085); rs.append(o)
    o = join(rs, 'gar_rocks'); s = sn.build('gar_rocks_snow', M('gar_snowcap')); tag(o, 'yard'); print('rocks', tris([o]), tris([s])); return [o, s]

# ───────── 억새와 갈대 ─────────
REEDS = [(-4.95, -4.10, .34, 12), (-7.75, -2.25, .36, 11), (-3.60, -4.78, .24, 7), (-2.15, -10.02, .26, 8), (-1.75, -5.35, .20, 6), (-6.05, -2.85, .22, 6)]
def build_reeds():
    """억새 포기: 눈에 눌려 바람 가는 쪽으로 휜 마른 줄기, 긴 잎, 깃털 이삭과 그 위의 눈"""
    rg = np.random.default_rng(99); b, sn = Buf(), Buf(); wd = np.r_[WIND, 0]; dry = to_lin(np.array(hexc('#cdb88c'))); dk = to_lin(np.array(hexc('#8a7048'))); pl = to_lin(np.array(hexc('#e9e0cd')))
    def blade(p, w, c0, c1, sway, side=None, fold=.0):
        T_ = unit(np.gradient(p, axis=0)); s = unit(np.cross(T_, side if side is not None else rg.normal(size=3))); n = len(p); t = np.linspace(0, 1, n); q = np.stack([p-s*w[:, None], p+s*w[:, None]], 1).reshape(-1, 3); b.add(q, toward(q, quads(n, 2)), None, np.repeat(lerp(c0, c1, t[:, None]), 2, 0), np.c_[np.repeat(lerp(sway[0], sway[1], t**1.4), 2), np.full(2*n, sway[2])])
    for x, y, R, n in REEDS:
        for i in range(n):
            a = rg.uniform(0, 6.28); f = R*math.sqrt(rg.random()); o = np.array([x+math.cos(a)*f, y+math.sin(a)*f*.7, 0]); o[2] = float(ground_z(o[0], o[1], False)[0])-.04; H = rg.uniform(.75, 1.30); ph = rg.random(); lean = unit(wd*rg.uniform(.35, 1.1)+np.array([math.cos(a), math.sin(a), 0])*.55); bend = rg.uniform(.35, .95); t = np.linspace(0, 1, 8); ang = bend*1.25*t**1.7; ds = H/7; p = [o]
            for k in range(1, 8): p.append(p[-1]+ds*(lean*math.sin(ang[k])+np.array([0, 0, 1.])*math.cos(ang[k])))
            p = np.array(p); hue = rg.uniform(.75, 1.15); blade(p, np.linspace(.0050, .0022, 8), dk*hue, dry*hue, (0, .8, ph), np.cross(lean, (0, 0, 1))+rg.normal(size=3)*.4)
            for j in range(3):          # 긴 잎
                k = rg.integers(1, 5); d = unit(np.array([rg.normal(), rg.normal(), 0])+lean*.8); ln = rg.uniform(.35, .65); s = np.linspace(0, 1, 6)[:, None]; q = p[k]+d*ln*s*.8+np.array([0, 0, 1.])*(ln*(.75*s-1.15*s**2)); w = .0060*np.sin(np.pi*np.clip(np.linspace(.12, 1, 6), 0, 1))**.6; blade(q, w, dry*hue*.75, dry*hue*1.05, (.1*k, .1*k+.45, ph))
            T_ = unit(p[-1]-p[-3]); dr = unit(lean*.8+np.array([0, 0, -.55]))          # 깃털 이삭: 한쪽으로 고개 숙인 은빛 술
            for j in range(16):
                t0 = j/15; o2 = p[-1]-T_*(.20*(1-t0)-.01); d = unit(T_*(1.0-.25*t0)+dr*.35+rg.normal(size=3)*.22); ln = rg.uniform(.11, .18)*(1-.25*t0); s = unit(np.cross(d, rg.normal(size=3)))*.0036; m_ = o2+d*ln*.5; e_ = o2+d*ln*.92+dr*ln*.34; snowy = rg.random() < .30; c1 = np.array([.72, .76, .82]) if snowy else pl*rg.uniform(.85, 1.15); Q = np.array([o2-s*.6, o2+s*.6, m_+s*1.5, m_-s*1.5, e_]); f4 = np.array([[0, 1, 2, 3]]); fl = (toward(Q, f4) != f4).any(); b.add(Q, [f4[:, ::-1], np.array([[4, 2, 3]])] if fl else [f4, np.array([[3, 2, 4]])], None, np.array([dry*.8, dry*.8, c1*.9, c1*.9, c1]), (.85, ph))
            for j in range(2):              # 이삭에 매달린 작은 눈덩이
                if rg.random() < .35: continue
                c = p[-1]-T_*rg.uniform(.0, .16)+np.array([0, 0, .008]); r = rg.uniform(.010, .019); a_ = np.linspace(0, 2*np.pi, 6)[:-1]; e1 = unit(np.cross(T_, (0, 0, 1))); Q = np.vstack([[c+T_*r*1.7*math.cos(z)+e1*r*math.sin(z)-np.array([0, 0, .3*r]) for z in a_], [c+np.array([0, 0, r*.95])]]); i_ = np.arange(5); f_ = np.c_[i_, (i_+1) % 5, np.full(5, 5)]; sn.add(Q, [outward(Q, f_), outward(Q, np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4]]))], Q[:, :2]*1.1, (1, 1, 1), (.85, ph))
        # 포기 밑동의 짧은 마른 잎 뭉치
        for i in range(n*3): a = rg.uniform(0, 6.28); f = R*rg.uniform(.3, 1.2); o = np.array([x+math.cos(a)*f, y+math.sin(a)*f*.75, 0]); o[2] = float(ground_z(o[0], o[1], False)[0])-.03; d = np.array([math.cos(a), math.sin(a), 0])*.5+wd*.4; ln = rg.uniform(.12, .34); s = np.linspace(0, 1, 4)[:, None]; blade(o+d*ln*s*.8+np.array([0, 0, 1.])*(ln*(1.3*s-1.0*s**2)), .0055*np.array([1, .9, .6, .1]), dk*.9, dry*rg.uniform(.7, 1.), (0, .3, rg.random()))
    o = [b.build('gar_reeds', M('gar_reed'), 'none', sway=True), sn.build('gar_reeds_snow', M('gar_snowcap'), 'none', sway=True)]; print('reeds', {x.name: tris([x]) for x in o}); return o

# ───────── 얼어붙은 연대 ─────────
def build_lotus():
    """얼음을 뚫고 꺾인 연줄기, 고개 숙인 연밥, 서리 맞아 우산처럼 오므라든 연잎. 달빛을 등지고 있어 색은 바랜 갈색에 서리를 듬뿍 섞는다"""
    from garden_pine import clod
    rg = np.random.default_rng(111); r2 = np.random.default_rng(112); b, sn = Buf(), Buf(); br, dk, fr = [to_lin(np.array(hexc(h))) for h in ('#b48f60', '#6c5238', '#d8dce0')]; up = np.array([0, 0, 1.])
    for i, (x, y) in enumerate(LOTUS):
        H = rg.uniform(.26, .70) if i != 10 else .54+0*rg.random(); a = rg.uniform(0, 6.28); d = np.array([math.cos(a), math.sin(a), 0]); d2 = rotz(rg.normal()*.7)@d; kind = [0, 2, 0, 3, 1, 0, 2, 1, 3][i % 9]; o = np.array([x, y, IZ-.02]); ln = rg.uniform(.02, .28)      # 곧게 올라가다 날카롭게 꺾인다
        e1 = o+d*H*ln+np.array([0, 0, H]); L2 = H*rg.uniform(.45, .85); dip = rg.uniform(.35, 1.05); e2 = e1+(d2*math.cos(dip)-np.array([0, 0, 1.])*math.sin(dip))*L2; e2[2] = max(e2[2], IZ+.05); pts = [o, e1, e2] if kind != 3 else [o, e1]
        if kind == 1: m0 = lerp(e1, e2, .55)+np.array([0, 0, .06*H]); pts = [o, e1, m0, e2-np.array([0, 0, .05*H])]
        if kind == 2: pts = [o, e1, e1+d2*.05-np.array([0, 0, .02])]
        p = np.vstack([np.linspace(pts[j], pts[j+1], 5 if j == 0 else 3)[:-1] for j in range(len(pts)-1)]+[pts[-1]]); p[1:-1] += rg.normal(size=(len(p)-2, 3))*.0045; rs = np.linspace(.0098, .0070, len(p)); V, F, uv, _ = tube(p, rs, 5, .3, 2., i*.3, None); k = np.minimum(np.arange(len(V))//6, len(p)-1); lit = smooth(.1, .9, (V[:, 2]-p[k, 2])/rs[k])*np.minimum(1, np.linalg.norm(np.gradient(p, axis=0)[:, :2], axis=1)/.03)[k]     # lit: 비스듬한 줄기 위쪽에 앉은 서리
        b.add(V, F, uv, lerp(lerp(dk, br, np.clip((V[:, 2:3]-IZ)/.35, .15, 1))*rg.uniform(.85, 1.15), fr, .18+.55*lit[:, None])); T_ = unit(p[-1]-p[-2]); M_ = basis_from(T_, spin=rg.uniform(0, 6))
        if kind in (0, 1):          # 연밥
            R = rg.uniform(.034, .048); prof = [(.010, 0), (.45*R, .12*R), (.80*R, .65*R), (1.0*R, 1.15*R), (1.04*R, 1.30*R), (.96*R, 1.36*R), (.45*R, 1.30*R), (.004, 1.28*R)]; P, uv = lathe_arr(prof, 10, .4, rfun=lambda TH, K, R_, Z: R_*(1+.07*np.sin(5*TH+i)+.05*np.sin(3*TH))); c = np.repeat(np.array([.8, .9, 1., 1.05, 1.1, .75, .55, .5]), 11)[:, None]*lerp(dk, br, .75); n = (P*np.array([1, 1, 0])).reshape(-1, 3)@M_.T/R; q = P.reshape(-1, 3)@M_.T+p[-1]; b.add(q, quads(8, 11), uv.reshape(-1, 2), lerp(c, fr, np.clip(.16+.62*smooth(.1, .9, n[:, 2:3])+.25*(np.repeat(np.arange(8), 11) == 4)[:, None], 0, .8)))
            c0 = np.array([q[:, 0].mean(), q[:, 1].mean()]); t = np.linspace(0, 2*np.pi, 11)[:-1]; r = R*1.02; puff(sn, np.c_[c0[0]+r*np.cos(t)*(1+.15*np.sin(2*t+i)), c0[1]+r*.9*np.sin(t)], lambda P, z=q[:, 2].max(): np.full(len(P), z-.016), .030, r*.8, r*.62, i, .003, grid=r)
        elif kind == 2:             # 오므라든 연잎: 잎맥을 따라 접히며 축 늘어진 우산. 등마루와 가장자리에 서리, 위에는 눈
            R = rg.uniform(.11, .17)+.03; nu = 22; ph, tl = r2.uniform(0, 6.28), r2.uniform(.18, .42); Mt = basis_from((math.cos(ph)*tl, math.sin(ph)*tl, 1.)); a_ = np.linspace(0, 2*np.pi, nu); rr = np.array([.03, .28, .52, .74, .90, 1.]); A, Q = np.meshgrid(a_, rr); fd = np.abs(np.sin(3.5*A+ph)); nz = gn3(np.stack([np.cos(A)*Q*2.2+i, np.sin(A)*Q*2.2, Q], -1), 21); nz[:, -1] = nz[:, 0]
            rho = R*(.06+.84*Q**.85)*(1-.34*Q*(1-fd))*(1+.10*np.sin(2*A+ph))*(1-.10*(Q > .95))*(1+.16*nz*Q); zz = -R*(.05*Q+.90*Q**2.1*(.66+.34*(1-fd))+.16*nz*Q*Q); c0 = p[-1]+up*.010; P = np.stack([rho*np.cos(A), rho*np.sin(A), zz], -1)@Mt.T+c0; P[:, -1] = P[:, 0]
            c = lerp(dk, br*1.1, (.30+.70*fd)[..., None])*(1+.22*np.cos(14*A+2*ph)*Q)[..., None]; f = np.clip(.12+.62*smooth(.70, .20, Q)+.36*smooth(.55, 1., fd)*Q+.42*(Q > .85)+.45*nz, .05, .88); b.add(P.reshape(-1, 3), quads(6, nu, flip=True), None, lerp(c, fr, f[..., None]).reshape(-1, 3))
            def seat(q, c0=c0, n=Mt[:, 2], R=R): v = q-c0[:2]; Q = np.clip(np.hypot(*v.T)/(.88*R), 0, 1)**1.18; return c0[2]+.004-(v@n[:2])/n[2]-R*(.05*Q+.72*Q**2.1)
            t = np.linspace(0, 2*np.pi, 13)[:-1]; cx = c0[:2]+Mt[:2, 2]*R*-.10; puff(sn, np.c_[cx[0]+R*.52*np.cos(t)*(1+.18*np.sin(3*t+ph)), cx[1]+R*.50*np.sin(t)*(1+.12*np.cos(2*t+ph))], seat, .036, .062, .045, i, .004, grid=.055)
        if kind != 2: clod(sn, e1+up*.010, .021, .020, r2, (0, 0), 6, 0, 0., 0.)      # 꺾인 마디에 얹힌 눈
        # 줄기 밑동 둘레의 얼음 테와 눈
        t = np.linspace(0, 2*np.pi, 9)[:-1]; r = rg.uniform(.028, .055)*1.15; puff(sn, np.c_[x+WIND[0]*.02+r*np.cos(t)*1.3, y+WIND[1]*.02+r*np.sin(t)], lambda P: np.full(len(P), IZ), .016, r*.9, r*.7, i, .0, sink=.004, grid=r)
    o = [b.build('gar_lotus', M('gar_reed'), 'yard'), sn.build('gar_lotus_snow', M('gar_snowcap'), 'yard')]; print('lotus', {x.name: tris([x]) for x in o}); return o

# ───────── 징검돌 ─────────
def build_stones():
    """반쯤 묻힌 징검돌과 그 위의 눈, 발자국 곁에 튄 눈 부스러기"""
    from garden_stone import boulder, weather
    b, sn = Buf(), Buf(); L_ = stones_layout(); rg = np.random.default_rng(124); G = []
    for x, y, a, sx, sy, sd, bury in L_: t = np.arange(8)*np.pi/4; g = float(ground_z(x+.50*np.cos(t), y+.50*np.sin(t), False).mean()); G.append(g); boulder(b, (x, y, g-.026), sx, sy, .17, sd, 16, 7, 1.0, np.array([1.06, 1.04, 1.02])*rg.uniform(.86, 1.08), rot=a)
    o = b.build('gar_steppingstones', M('gar_granite')); shade(o, 60); weather(o, .45, .35, 14, GZ, 12)
    top = drop_ray([o])
    def bed(P):                            # 돌 윗면 → 돌 밖은 땅. 눈이 묻힌 쪽 모서리를 타고 넘어 땅으로 이어진다
        z, nz, h = top(P); gz = ground_z(P[:, 0], P[:, 1], False); return np.where(h & (nz > .3), np.maximum(z, gz), gz)
    for k, ((x, y, a, sx, sy, sd, bury), g) in enumerate(zip(L_, G)):     # 바람받이 쪽 돌등만 초승달처럼 드러나고 나머지는 눈에 덮인다
        t = np.linspace(0, 2*np.pi, 25)[:-1]; c, s_ = math.cos(a), math.sin(a); lee = np.cos(t+a-bury); bare = rg.uniform(.10, .30) if k % 4 else rg.uniform(.42, .60); f = 1.02-bare*np.clip(-lee+.25, 0, 1.25)**1.3+rg.uniform(.10, .24)*np.clip(lee, 0, 1)**1.5+.055*np.sin(3*t+k)+.045*np.sin(5*t+2*k); u = np.cos(t)*sx*.5*f; v = np.sin(t)*sy*.5*f
        puff(sn, np.c_[x+u*c-v*s_, y+u*s_+v*c], bed, rg.uniform(.034, .050), .10, .055, k, .012, grid=.075, lump=.22)
    oc = np.array([[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1.]]); fc = np.array([[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]])
    for f in footsteps():                  # 발끝이 차올린 눈 부스러기
        for _ in range(int(rg.integers(3, 7))):
            u, v = rg.uniform(.16, .42), rg.normal()*.09; c, s_ = math.cos(f[2]), math.sin(f[2]); x, y = f[0]+u*c-v*s_, f[1]+u*s_+v*c; r = rg.uniform(.006, .017); V = (oc*(1+rg.uniform(-.3, .3, (5, 3))))@rotz(rg.uniform(0, 6)).T*r*np.array([1, 1, .9]); z = float(ground_z(x, y, True)[0]); V[:, 2] = np.maximum(V[:, 2], -.3*r); sn.add(V+np.array([x, y, z]), fc, V[:, :2]*3, (1, 1, 1))
    s = sn.build('gar_steppingstones_snow', M('gar_snowcap')); print('stones', len(L_), tris([o]), tris([s])); return [o, s]

if __name__ == '__main__':
    for w in sys.argv[1:] or ['ice', 'rocks', 'reeds', 'lotus', 'stones']: fresh(); save_part(w, globals()['build_'+w]())
