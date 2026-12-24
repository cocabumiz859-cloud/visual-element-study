"""석등, 장독대, 기와 얹은 돌담."""
from garden_util import *
from garden_tex import M, _wallstones, mix, C
from garden_ground import ground_z

# ───────── 공통: 둥글린 팔각 ─────────
FR = [0, .055, .20, .5, .80, .945]
def oct_th(fr=FR): return np.r_[np.concatenate([(k+np.array(fr))*np.pi/4 for k in range(8)]), 2*np.pi]
def oct_r(th, p=30):
    """안쪽 반지름 1 인 모서리 굴린 팔각형의 반지름. 꼭짓점은 th = k·45°"""
    s = sum(np.maximum(0, np.cos(th-(k+.5)*np.pi/4))**p for k in range(8)); return 1/s**(1/p)
def cornerness(th): return np.abs(((th/(np.pi/4)) % 1)-.5)*2      # 1 = 꼭짓점, 0 = 면 가운데

def ringstack(rows, th, p=30, uvs=1/.8, rf=None, zf=None):
    """rows [(안반지름, z, 원형정도)] → 격자 점, UV"""
    rows = [(*r, 0)[:3] for r in rows]; o = oct_r(th, p); P = np.zeros((len(rows), len(th), 3)); R = np.array([r*((1-c)*o+c) for r, z, c in rows]); Z = np.repeat(np.array([z for _, z, _ in rows])[:, None], len(th), 1)
    if rf: R = rf(R, Z, th[None], np.arange(len(rows))[:, None])
    if zf: Z = zf(R, Z, th[None], np.arange(len(rows))[:, None])
    P[..., 0], P[..., 1], P[..., 2] = R*np.cos(th), R*np.sin(th), Z; seg = np.linalg.norm(np.diff(P, axis=0), axis=2).max(1); v = np.r_[0, np.cumsum(seg)]; rm = max(r for r, _, _ in rows); return P, np.stack(np.broadcast_arrays(th[None]*rm*uvs, v[:, None]*uvs), -1)

def soft(rows, b=.008):
    """단면 꼭짓점을 작은 모따기로 나눈다: [(r,z,c)] 의 꺾인 점마다 앞뒤 두 점"""
    rows = [np.array((*r, 0)[:3], float) for r in rows]; out = [rows[0]]
    for a, q, c in zip(rows[:-2], rows[1:-1], rows[2:]):
        d0, d1 = a[:2]-q[:2], c[:2]-q[:2]; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); k = min(b, l0*.4, l1*.4); cs = (d0@d1)/(l0*l1+1e-9)
        if cs < -.985: out.append(q)
        else: out += [q+np.r_[d0/l0*k, 0], q+np.r_[d1/l1*k, 0]]
    return [tuple(x) for x in out+[rows[-1]]]

def vertex_ao(o, n=22, dist=.35, others=(), seed=0):
    """정점마다 반구로 광선을 쏘아 틈새 정도(0=꽉 막힘..1=트임)를 잰다. 때·이끼 얼룩의 바탕."""
    from mathutils.bvhtree import BVHTree
    rg = np.random.default_rng(seed); me = o.data; N = len(me.vertices); co = np.empty(N*3, np.float32); nr = np.empty(N*3, np.float32); me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', nr); co, nr = co.reshape(-1, 3), nr.reshape(-1, 3); dg = bpy.context.evaluated_depsgraph_get(); bv = [BVHTree.FromObject(x, dg) for x in (o, *others)]; q = rg.normal(size=(n, 3)); q /= np.linalg.norm(q, axis=1, keepdims=True); out = np.zeros(N)
    for i in range(N):
        d = q*np.sign(q@nr[i])[:, None]; w = d@nr[i]; p = Vector((co[i]+nr[i]*.004).tolist()); s = 0.
        for k in range(n):
            h = min([x[3] for x in (b.ray_cast(p, Vector(d[k].tolist()), dist) for b in bv) if x[3] is not None], default=dist); s += w[k]*(h/dist)
        out[i] = s/(w.sum()+1e-9)
    return out

def recolor(o, f):
    """정점색을 f(좌표, 노멀, 기존색) 으로 다시 칠한다."""
    me = o.data; N = len(me.vertices); co, nr, c = np.empty(N*3, np.float32), np.empty(N*3, np.float32), np.empty(N*4, np.float32); me.vertices.foreach_get('co', co); me.vertices.foreach_get('normal', nr); ca = me.color_attributes['Color']; ca.data.foreach_get('color', c); c = c.reshape(-1, 4); c[:, :3] = np.clip(f(co.reshape(-1, 3), nr.reshape(-1, 3), c[:, :3]), 0, 1); ca.data.foreach_set('color', c.ravel()); return o

MOSS = np.array([.34, .46, .16])
def weather(o, moss=1., dirt=1., seed=0, base=None, n=22, dist=.30):
    """돌에 세월 입히기: 틈의 때, 아래쪽 이끼, 빗물 자국"""
    ao = vertex_ao(o, n, dist, seed=seed); z0 = base if base is not None else GZ
    def f(P, N, c):
        nz = fb3(P/.16, 4, 70+seed); nb = fb3(P/.55, 3, 71+seed); cav = np.clip((.86-ao)/.55, 0, 1); d = np.clip(cav*1.15+.25*nz, 0, 1)*dirt; c = c*(1-.50*d[:, None]*np.array([.85, .95, 1.1])); h = P[:, 2]-z0; m = np.clip(smooth(.10, .55, cav+.55*nz+.35*nb+.30*np.clip(N[:, 2], -.3, 1))*smooth(1.5, .1, h)*1.0+smooth(.35, .7, nz+.5*cav)*.35*smooth(2.4, .6, h), 0, 1)*moss; c = c*(1-m[:, None])+c*MOSS*1.55*m[:, None]; return c*(1+.10*nb[:, None])
    return recolor(o, f)

# ───────── 석등 ─────────
def lotus(th, t, amp, npet=8, th0=0.):
    """연꽃잎 돋을새김(m): t 0=뿌리 → 1=꽃잎 끝. 두 볼로 나뉜 겹잎, 도톰한 테, 사이로 비치는 뒷잎"""
    x = np.abs((((th-th0)/(2*np.pi/npet)+.5) % 1-.5)*2); w = np.where(t < .5, lerp(.66, .97, smooth(0, .5, t)), .97*np.clip(1-np.clip((t-.5)/.5, 0, 1)**2.3, 0, 1)**.62)+1e-3; q = x/w; e = smooth(1.02, .84, q); dome = np.sqrt(np.clip(1-np.clip(q, 0, 1)**2.2, 0, 1)); lob = np.exp(-(x/.085)**2)*smooth(.12, .40, t)*smooth(.95, .75, t); rim = np.exp(-((q-.80)/.10)**2)*smooth(.15, .4, t)
    m = e*(.46+.54*dome-.34*lob+.13*rim)*(1+.42*smooth(.60, .98, t)); x2 = 1-x; w2 = .62*np.clip(1-np.clip((t-.40)/.60, 0, 1)**2., 0, 1)**.6+1e-3; m2 = .40*smooth(1., .80, x2/w2)*(.6+.4*np.sqrt(np.clip(1-np.clip(x2/w2, 0, 1)**2, 0, 1)))*smooth(.2, .5, t); h = amp*np.maximum(m, m2)*smooth(0, .16, t); ed = np.exp(-((q-1.03)/.09)**2)*smooth(.03, .2, t)*(x2/w2 > .55)+.6*np.exp(-((x2/w2-1.05)/.16)**2)*smooth(.35, .6, t)*(q > 1); return h, np.clip(ed+.45*lob*e, 0, 1)

def _bud(b, c, d, h=.085, w=.034, seg=8):
    """귀꽃: 추녀 끝에 바깥으로 살짝 굽은 도톰한 봉오리"""
    pr = [(0, .0), (.62, .02), (1., .26), (.92, .50), (.55, .74), (.20, .92), (.0, 1.)]; a = np.linspace(0, 2*np.pi, seg+1); t = np.array([-d[1], d[0], 0]); d = np.array([d[0], d[1], 0]); P = np.array([[c+t*(r*w*math.cos(q))+d*(r*w*.62*math.sin(q)+.030*z*z)+np.array([0, 0, z*h]) for q in a] for r, z in pr]); uv = np.stack(np.meshgrid(a*.05, np.array([z for _, z in pr])*.1), -1); b.add(P.reshape(-1, 3), quads(len(pr), seg+1, flip=True), uv.reshape(-1, 2))

def build_lantern():
    """팔각 석등: 지대석·연꽃 받침·기둥·화사석·지붕돌·보주와 눈, 창살, 안쪽 한지 불빛"""
    gz = float(ground_z(SLANT[0], SLANT[1])[0]); b = Buf(); z = GZ-.06; th = oct_th(); thd = np.linspace(0, 2*np.pi, 8*9+1); thu = np.linspace(0, 2*np.pi, 8*12+1)
    def add(rows, thx=th, p=30, **k): P, uv = ringstack(rows, thx, p, **k); b.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2)); return P
    # 지대석(네모 받침)
    R4 = lambda a, p=26: 1/sum(np.maximum(0, np.cos(a-k*np.pi/2))**p for k in range(4))**(1/p); t4 = np.r_[np.concatenate([(k+np.array([-.5, -.47, -.40, -.2, .2, .40, .47]))*np.pi/2 for k in range(4)]), 3.5*np.pi/2]; rows = soft([(.50, z), (.50, z+.17), (.47, z+.20), (.30, z+.21)], .010); P = np.stack([np.stack([r*R4(t4)*np.cos(t4), r*R4(t4)*np.sin(t4), np.full(len(t4), h)], -1) for r, h, _ in rows]); b.add(P.reshape(-1, 3), quads(*P.shape[:2]), np.stack(np.broadcast_arrays(t4[None]*.62, np.cumsum(np.r_[0, np.hypot(*np.diff(np.array(rows)[:, :2], axis=0).T)])[:, None]*1.25), -1).reshape(-1, 2)); z += .205
    add(soft([(.375, z-.02), (.375, z+.085), (.350, z+.105), (.33, z+.108)], .008)); z += .100                       # 하대 팔각 굽
    def petals(prof, z0, H_, n, thx, flip):       # flip=True 면 끝이 아래(복련)
        tt = np.linspace(0, 1, n); rr = np.interp(tt, *np.array(prof).T); hz = z0+H_*tt**(.85 if flip else 1.05); P, uv = ringstack([(r, h, 1.) for r, h in zip(rr, hz)], thx); dr, dz = np.gradient(rr), np.gradient(hz); l = np.hypot(dr, dz); h, ed = lotus(thx[None], (1-tt if flip else tt)[:, None], .040, th0=np.pi/8); nr, nz = dz/l, -dr/l; P[..., 0] += h*nr[:, None]*np.cos(thx); P[..., 1] += h*nr[:, None]*np.sin(thx); P[..., 2] += h*nz[:, None]*.8; c = 1-.62*ed; b.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2), np.repeat(c.reshape(-1, 1), 3, 1))
    H_ = .215; petals([(0, .345), (.18, .352), (.40, .338), (.62, .300), (.80, .250), (.92, .205), (1., .172)], z, H_, 10, thd, True); z += H_
    add(soft([(.172, z-.005), (.180, z+.012), (.180, z+.036), (.158, z+.052), (.150, z+.07)], .005)+[(.120, z+.071)]); z += .062
    hs = .66; add(soft([(.142, z-.01), (.137, z+.10), (.133, z+hs*.44), (.150, z+hs*.455), (.152, z+hs*.50), (.150, z+hs*.545), (.133, z+hs*.56), (.137, z+hs-.10), (.142, z+hs)], .005)); z += hs          # 간주석(가운데 마디)
    add([(.120, z-.011)]+soft([(.150, z-.01), (.170, z+.012), (.170, z+.036), (.155, z+.050)], .005)+[(.130, z+.051)]); z += .045
    H_ = .175; petals([(0, .158), (.2, .196), (.45, .250), (.7, .297), (.88, .322), (1., .330)], z, H_, 12, thu, False); z += H_
    add([(.24, z-.030)]+soft([(.330, z-.012), (.372, z), (.378, z+.030), (.366, z+.055), (.27, z+.064), (.10, z+.066)], .007)); z += .062; zc = z
    o = b.build('_sl', M('gar_granite'))
    # 화사석(불방): 네 면에 화창, 나머지 네 면에는 얕은 액자
    Hc, Rc = .400, .238; bm = bmesh.new(); vb = [bm.verts.new((Rc/math.cos(np.pi/8)*math.cos(k*np.pi/4), Rc/math.cos(np.pi/8)*math.sin(k*np.pi/4), zc)) for k in range(8)]; vt = [bm.verts.new((v.co.x, v.co.y, zc+Hc)) for v in vb]; win = []; blank = []
    for k in range(8): f = bm.faces.new((vb[k], vb[(k+1) % 8], vt[(k+1) % 8], vt[k])); (win if k % 2 == 1 else blank).append(f)
    fw = 2*Rc*math.tan(np.pi/8)
    for f in win+blank:
        c = f.calc_center_median(); n = Vector((c.x, c.y, 0)).normalized(); tx = Vector((-n.y, n.x, 0)); isw = f in win; hw, h0, h1, dp = (fw*.355, zc+.070, zc+Hc-.062, .060) if isw else (fw*.36, zc+.060, zc+Hc-.055, .010)
        r = bmesh.ops.inset_individual(bm, faces=[f], thickness=.02)
        for v in f.verts: s = 1 if (v.co-c).dot(tx) > 0 else -1; u = v.co.z > c.z; v.co = n*(Rc)+tx*s*hw+Vector((0, 0, h1 if u else h0))
        if isw:      # 창틀 한 단 들이고 안쪽으로 판다
            bmesh.ops.inset_individual(bm, faces=[f], thickness=.012, depth=-.010); e = bmesh.ops.extrude_discrete_faces(bm, faces=[f])['faces'][0]; bmesh.ops.translate(bm, vec=-n*dp, verts=list(e.verts)); bmesh.ops.delete(bm, geom=[e], context='FACES')
        else: bmesh.ops.inset_individual(bm, faces=[f], thickness=.010, depth=-dp)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); eg = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .3]; bmesh.ops.bevel(bm, geom=eg, offset=.0055, segments=2, profile=.6, affect='EDGES', clamp_overlap=True); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); me = bpy.data.meshes.new('_ch'); bm.to_mesh(me); bm.free(); ch = link(bpy.data.objects.new('_ch', me)); me.materials.append(M('gar_granite')); box_uv(ch, 1/.8, 3); shade(ch, 35); me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT').data.foreach_set('color', np.ones(len(me.vertices)*4, np.float32)); z = zc+Hc
    # 옥개석: 처마가 살짝 들린 팔각 지붕돌
    b = Buf(); Re = .485
    def zr(R, Z, a, k): c = cornerness(a); w = np.clip((R/oct_r(a)-.29)/(Re-.29), 0, 1.1); return Z+.044*c**2.2*w**1.6
    def rr_(R, Z, a, k): return R*(1+.035*cornerness(a)**4*(R > .36))
    rows = soft([(.05, z-.006), (.268, z-.006), (.268, z+.014), (.306, z+.017), (.306, z+.032), (.350, z+.036), (.468, z+.046), (Re, z+.054), (Re, z+.084), (.468, z+.096), (.40, z+.117), (.32, z+.154), (.24, z+.203), (.175, z+.252), (.135, z+.290), (.115, z+.300)], .006)
    P, uv = ringstack(rows, th, 34, rf=rr_, zf=zr); hip = np.exp(-((1-cornerness(th))/.16)**2)[None]*np.array([smooth(z+.10, z+.13, h)*smooth(z+.30, z+.27, h) for _, h, _ in rows])[:, None]; P[..., 2] += .013*hip; b.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2)); zt = z+.298
    for k in range(8): a = k*np.pi/4; d = np.array([math.cos(a), math.sin(a)]); _bud(b, np.array([*(d*(Re*1.054*1.035-.040)), z+.052+.044+.024]), d)
    add_f = lambda rows, seg=20: (lambda P: b.add(P[0].reshape(-1, 3), quads(*P[0].shape[:2]), P[1].reshape(-1, 2)))(lathe_arr(rows, seg, 1))
    zf = zt; add_f([(.115, zf-.01), (.118, zf+.012), (.100, zf+.026), (.070, zf+.036), (.062, zf+.052), (.092, zf+.066), (.098, zf+.080), (.088, zf+.094), (.056, zf+.104), (.050, zf+.116), (.078, zf+.140), (.087, zf+.170), (.080, zf+.198), (.056, zf+.226), (.026, zf+.250), (.004, zf+.268)])
    rf = b.build('_rf', M('gar_granite')); top = zf+.262
    # 창살: 세로 하나, 가로 둘
    bars = []; panes = Buf(); wd = mat_tex('gar_lattice', color=hexc('#2a1a10'), rough=.7)
    for k in (1, 3, 5, 7):
        a = (k+.5)*np.pi/4; n = np.array([math.cos(a), math.sin(a), 0]); tx = np.array([-n[1], n[0], 0]); hw, h0, h1 = fw*.355-.012, zc+.082, zc+Hc-.074; c = n*(Rc-.046)
        for sx, sz, dx, dz in [(.009, h1-h0+.02, 0, (h0+h1)/2), (hw*2+.02, .009, 0, h0+(h1-h0)*.34), (hw*2+.02, .009, 0, h0+(h1-h0)*.67)]: x = rounded_box('_bar', sx, .009, sz, .0015, 1, wd, tuple(c+tx*dx+np.array([0, 0, dz])), (0, 0, a+np.pi/2)); bars.append(x)
        q = n*(Rc-.055); g = [q+tx*u*(hw+.006)+np.array([0, 0, h0-.006+(h1-h0+.012)*v]) for v in (0, .5, 1) for u in (-1, 0, 1)]; panes.add(g, quads(3, 3), [(u, v) for v in (0, .5, 1) for u in (0, .5, 1)], nrm=n)
    st = [x for x in (o, ch, rf)]; [shade(x, 32) for x in st]; o = join(st, 'gar_stonelantern'); shade(o, 34); weather(o, 1., 1., 3, GZ)
    # 눈
    s = Buf(); zz = z
    def cap(rows, seed, tilt=.0, seg=40, oc=0., lump=.10, corner=0.):      # 두툼한 눈 모자(팔각~원형)
        a = np.linspace(0, 2*np.pi, seg+1); P = []; k = np.linspace(0, 1, len(rows))
        for (r, h), kk in zip(rows, k): R = r*(oc*oct_r(a, 14)+(1-oc)); nz = gn3(np.stack([np.cos(a)*R/.13, np.sin(a)*R/.13, np.full_like(a, h/.13+seed)], -1), seed); R = R*(1+lump*.45*nz); H = h+lump*.10*gn3(np.stack([np.cos(a)*r/.17+3, np.sin(a)*r/.17, np.full_like(a, seed*1.)], -1), seed+1)*(r > .01)+tilt*np.cos(a+1.1)*r+corner*cornerness(a)**2.2*(1-kk)**1.5; P.append(np.stack([R*np.cos(a), R*np.sin(a), H], -1))
        P = np.array(P); P[:, -1] = P[:, 0]; uv = np.stack([P[..., 0], P[..., 1]+P[..., 2]], -1)*1.1+seed*.3; s.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2))
    cap([(.440, zz+.078), (.482, zz+.090), (.500, zz+.118), (.492, zz+.150), (.455, zz+.182), (.395, zz+.212), (.32, zz+.248), (.24, zz+.290), (.175, zz+.330), (.13, zz+.348), (.09, zz+.352), (.050, zz+.345)], 3, .02, 48, .85, .10, .05)
    cap([(.070, top-.075), (.090, top-.066), (.098, top-.040), (.090, top-.008), (.066, top+.020), (.034, top+.036), (.001, top+.040)], 5, .10, 20)
    ob = drop_ray([o])
    for k in range(8):               # 앙련 판석 위, 불방 둘레에 남은 눈
        if k in (1, 6): continue
        a0, a1 = k*np.pi/4+.05, (k+1)*np.pi/4-.02; a = np.linspace(a0, a1, 9); c = np.vstack([np.c_[.365*np.cos(a), .365*np.sin(a)], np.c_[.262*np.cos(a[::-1]), .262*np.sin(a[::-1])]]); puff(s, c, lambda P: np.full(len(P), zc-.004), .030+.012*(k % 3), .035, .035, 20+k, .006)
    z0 = GZ-.06+.205
    q = np.linspace(0, 2*np.pi, 57); P = np.array([np.stack([r*(R4(q, 10)*w+(1-w))*np.cos(q), r*(R4(q, 10)*w+(1-w))*np.sin(q), h+.012*gn2(q*2+r*9, q*0+r*7, 5)], -1) for r, h, w in [(.470, z0-.040, 1), (.505, z0-.035, 1), (.512, z0-.008, 1), (.495, z0+.022, .95), (.45, z0+.044, .8), (.40, z0+.052, .4), (.365, z0+.040, 0), (.350, z0+.0, 0)]]); P[:, -1] = P[:, 0]; s.add(P.reshape(-1, 3), quads(*P.shape[:2]), (P[..., :2]*1.1).reshape(-1, 2)); so = s.build('gar_stonelantern_snow', M('gar_snowcap')); gl = panes.build('gar_stonelantern_glow', M('gar_glow'), 'none', split_nrm=True); lat = join(bars, 'gar_stonelantern_lattice'); lat.data.color_attributes.new('Color', 'BYTE_COLOR', 'POINT').data.foreach_set('color', np.ones(len(lat.data.vertices)*4, np.float32)) if 'Color' not in lat.data.color_attributes else None
    ctr = Vector((0, 0, zc+Hc*.45)); gl.data.transform(Matrix.Translation(-ctr)); Rz = Matrix.Translation((SLANT[0], SLANT[1], 0))@Matrix.Rotation(SLANT_ROT, 4, 'Z')@Matrix.Rotation(-np.pi/8+np.pi/2+np.pi/4, 4, 'Z')      # 화창 한 면이 정자(남쪽)를 본다
    for x in (o, so, lat): x.data.transform(Rz); x.data.update(); tag(x, 'yard')
    gl.data.transform(Rz.to_3x3().to_4x4()); gl.location = Rz@ctr; tag(gl, 'none'); print('lantern', {x.name: tris([x]) for x in (o, so, lat, gl)}, 'top', round(top, 2), 'chamber', tuple(round(v, 3) for v in gl.location)); return [o, so, lat, gl]

# ───────── 장독대 ─────────
def boulder(b, c, sx, sy, sz, seed, seg=12, rows=6, flat=.5, tint=(1, 1, 1), uvs=1/.8, rot=0., cut=None):
    """둥글게 닳은 막돌 하나(납작한 초타원체 + 잡음). cut: 이 높이 아래는 만들지 않는다"""
    a = np.linspace(0, 2*np.pi, seg+1); e = np.linspace(-np.pi*.42, np.pi/2, rows); ce, se = np.cos(e)[:, None], np.sin(e)[:, None]; p = 2/(2+2.2*flat); f = lambda v: np.sign(v)*np.abs(v)**p; X = f(ce)*f(np.cos(a)); Y = f(ce)*f(np.sin(a)); Z = np.repeat(f(se), seg+1, 1); P = np.stack([X, Y, Z], -1); n = fb3(P*1.15+seed*7.1, 3, seed); P = P*(1+.17*n[..., None]); P[:, -1] = P[:, 0]; P = P*np.array([sx, sy, sz])/2; R = rotz(rot); P = P@R.T+np.asarray(c, float)
    uv = np.stack([a[None]*(sx+sy)/4*uvs+seed*.37+0*e[:, None], np.repeat((e*.5*(sz+sx*.5)*uvs)[:, None], seg+1, 1)+seed*.21], -1); b.add(P.reshape(-1, 3), quads(rows, seg+1), uv.reshape(-1, 2), np.asarray(tint)*(1+.12*n.reshape(-1, 1)))

JARS = [  # 단 안쪽 좌표(u 오른쪽, v 뒤쪽), 높이, 최대 반지름, 모양, 뚜껑. 왼쪽 끝은 낮게 비운다: 상 앞에서 보면 바로 앞이 각시의 쪽진 머리와 댕기다
    (-.24, .38, .98, .345, 1, 0), (.46, .36, .90, .325, 0, 1), (1.02, .30, .66, .245, 1, 0), (-.52, -.14, .62, .235, 0, 0), (.06, -.12, .56, .225, 2, 0), (.60, -.16, .60, .225, 1, 1), (1.05, -.18, .40, .165, 2, 0), (-.26, -.47, .36, .150, 1, 1), (.30, -.48, .29, .130, 2, 0)]
SHAPE = [[(0, .60), (.02, .615), (.10, .70), (.25, .855), (.42, .965), (.56, 1.), (.68, .985), (.79, .91), (.87, .79), (.915, .70), (.935, .675), (.95, .69), (.965, .735), (.985, .74), (1., .705)],
         [(0, .56), (.02, .575), (.10, .665), (.25, .83), (.42, .955), (.58, 1.), (.70, .975), (.80, .89), (.88, .77), (.92, .69), (.94, .665), (.955, .68), (.97, .72), (.987, .725), (1., .69)],
         [(0, .64), (.02, .66), (.10, .76), (.25, .91), (.42, 1.), (.55, 1.), (.67, .955), (.78, .87), (.86, .775), (.91, .71), (.935, .69), (.95, .705), (.965, .75), (.985, .755), (1., .72)]]

def build_jang():
    """장독대: 막돌로 두른 낮은 단, 옹기 아홉 점과 뚜껑, 소복한 눈"""
    x0, y0, wd, dp = JANG; R = rotz(JANG_ROT); g = float(ground_z(x0, y0, False)[0]); zt = GZ+.30; rg = np.random.default_rng(55); W_ = lambda u, v, z=0.: R@np.array([u, v, z])+np.array([x0, y0, 0]); st, jr, sn = Buf(), Buf(), Buf()
    # 단: 막돌 두 줄 둘러쌓기(보이는 남·동·서쪽)
    for rw, (z, hh) in enumerate([(GZ+.05, .20), (GZ+.215, .17)]):
        def run(p0, p1, n0, dep):
            Ln = np.hypot(*(np.array(p1)-p0)); d = unit(np.array(p1)-p0); x = 0; a = math.atan2(d[1], d[0]); k = 0
            while x < Ln-.05:
                w = rg.uniform(.20, .42); w = min(w, Ln-x) if Ln-x-w > .14 else Ln-x; c = np.array(p0)+d*(x+w/2); q = W_(c[0], c[1]); boulder(st, (q[0], q[1], z+rg.uniform(-.012, .012)), w*1.05, dep*rg.uniform(.9, 1.1), hh*rg.uniform(1.0, 1.14), int(rg.integers(1, 999)), 10, 5, .9, np.array([1, 1, 1])*rg.uniform(.80, 1.10)*np.array([1, rg.uniform(.94, 1), rg.uniform(.88, .98)]), rot=a+JANG_ROT); x += w; k += 1
        h, e = wd/2, dp/2; run((-h, -e), (h, -e), 0, .26); run((h, -e), (h, e), 0, .26); run((-h, e), (-h, -e), 0, .26)
    for (ua, va), (ub, vb) in (((-h, -e), (h, -e)), ((h, -e), (h, e)), ((-h, e), (-h, -e))): V = np.array([W_(u_*.965, v_*.94, z_) for z_ in (GZ-.12, zt-.04) for u_, v_ in ((ua, va), (ub, vb))]); st.add(V, outward(V, np.array([[0, 1, 3, 2]]), W_(0, 0, GZ+.1)), [(0, 0), (1.6, 0), (0, .4), (1.6, .4)], (.10, .09, .085))     # 돌 틈으로 비치는 속흙
    so = st.build('_jb', M('gar_granite')); shade(so, 60)
    # 단 위의 눈(항아리 둘레는 얇다)
    c = np.array([W_(u, v)[:2] for u, v in closed_spline([(-wd/2-.02, -dp/2-.02), (-wd*.25, -dp/2-.06), (0, -dp/2-.03), (wd*.25, -dp/2-.07), (wd/2+.02, -dp/2-.01), (wd/2+.05, 0), (wd/2+.02, dp/2+.04), (0, dp/2+.05), (-wd/2-.02, dp/2+.04), (-wd/2-.05, 0)], 70)]); jp = np.array([W_(j[0], j[1])[:2] for j in JARS]); jrad = np.array([j[3]*.6 for j in JARS])
    def th(P): d = (np.linalg.norm(P[:, None]-jp[None], axis=2)-jrad).min(1); return .085+.030*smooth(.0, .10, d)*(1+fb2(P[:, 0]/.3, P[:, 1]/.3, 2, 5))-.045*smooth(.06, .0, d)
    puff(sn, c, lambda P: np.full(len(P), zt-.035), th, .10, .075, 9, .02, grid=.115)
    cols = [np.array(q) for q in [(1, 1, 1), (.80, .74, .70), (1.12, 1.02, .92), (.92, .80, .72), (.72, .70, .72)]]
    for k, (u, v, H, rm, sh, ld) in enumerate(JARS):
        p = W_(u, v); z0 = zt+.012; seg = 24 if H > .7 else (20 if H > .45 else 16); tl = np.array([rg.normal()*.012, rg.normal()*.012]); t0 = rg.uniform(0, 6.28); tint = cols[rg.integers(0, 5)]*rg.uniform(.85, 1.05); K = np.array(SHAPE[sh]); K = K[[0, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14]] if H > .45 else K[[0, 2, 3, 5, 7, 8, 10, 12, 14]]
        P, uv = lathe_arr([(r*rm, z*H) for z, r in K], seg, 1, rfun=lambda TH, KK, R_, Z: R_*(1+.010*np.sin(2*TH+k)+.006*np.sin(3*TH+2*k)), t0=t0); uv[..., 1] = P[..., 2]/H; P[..., 2] += z0; P[..., 0] += p[0]+tl[0]*(P[..., 2]-z0); P[..., 1] += p[1]+tl[1]*(P[..., 2]-z0); jr.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2), tint)
        rl = rm*(.80 if sh != 2 else .84); zl = z0+H-.012; lh = .30*rm+.030                                                          # 뚜껑: 넓은 전, 두 단, 꼭지
        lid = [(rl*.80, 0.), (rl*1.0, .002), (rl*1.03, .013), (rl*1.01, .027), (rl*.88, .038), (rl*.62, .034+lh*.42)]; P, uv = lathe_arr(lid, seg, 1, t0=t0); uv[..., 1] = .60+.12*np.linspace(0, 1, len(lid))[:, None]; tx, ty = rg.normal(size=2)*.035; P[..., 2] += zl+P[..., 0]*tx+P[..., 1]*ty; P[..., 0] += p[0]+tl[0]*H; P[..., 1] += p[1]+tl[1]*H; jr.add(P.reshape(-1, 3), quads(*P.shape[:2]), uv.reshape(-1, 2), tint*rg.uniform(.85, 1.1))
        # 소복한 눈 모자
        sh_ = rg.uniform(.42, .66)*rl+.030; ro = rl*rg.uniform(1.00, 1.06); ox, oy = rg.normal(size=2)*rl*.05; a = np.linspace(0, 2*np.pi, (20 if H > .45 else 14)+1); prof = [(.94, .022), (1.03, .030+sh_*.12), (1.02, .030+sh_*.42), (.88, .030+sh_*.70), (.60, .030+sh_*.92), (.003, .030+sh_*1.02)]; Q = []
        for r, h in prof: n1 = gn3(np.stack([np.cos(a)*r*1.5+k*3.3, np.sin(a)*r*1.5, np.full_like(a, h/sh_*1.2)], -1), 7); rr = ro*r*(1+.075*n1); Q.append(np.stack([rr*np.cos(a)+ox*h/sh_, rr*np.sin(a)+oy*h/sh_, h+zl+.10*sh_*n1*(h > .035)+rr*np.cos(a)*tx+rr*np.sin(a)*ty], -1))
        Q = np.array(Q); Q[:, -1] = Q[:, 0]; Q[..., 0] += p[0]+tl[0]*H; Q[..., 1] += p[1]+tl[1]*H; sn.add(Q.reshape(-1, 3), quads(*Q.shape[:2]), (np.stack([Q[..., 0]+Q[..., 2]*.5, Q[..., 1]+Q[..., 2]*.7], -1)*1.1).reshape(-1, 2))
        if k in (0, 1, 3):    # 바람받이(북서) 어깨에 얇게 달라붙은 눈: 둘레가 들쭉날쭉한 한 겹
            a0 = 2.25+rg.normal()*.35 if k != 1 else 3.4; aw = rg.uniform(1.1, 1.5); na, nz = 13, 5; al = np.linspace(-1, 1, na); S_ = np.zeros((nz, na, 3)); kk = np.array(SHAPE[sh]); lo_ = .74-.10*np.sqrt(np.clip(1-al**2, 0, 1))+.035*np.sin(al*7+k); hi_ = .905-.05*np.abs(al)**3
            for i, q in enumerate(np.linspace(0, 1, nz)): zf = lerp(lo_, hi_, q); rf = np.interp(zf, kk[:, 0], kk[:, 1])*rm; tk = .016*np.sqrt(np.clip(1-al**2, 0, 1))*math.sin(math.pi*min(1., q*.9+.02))**.6; an = a0+al*aw*.5; S_[i] = np.stack([(rf+tk-.003)*np.cos(an), (rf+tk-.003)*np.sin(an), zf*H+tk*.6+z0], -1)
            S_[..., 0] += p[0]+tl[0]*(S_[..., 2]-z0); S_[..., 1] += p[1]+tl[1]*(S_[..., 2]-z0)
            if k != 1: sn.add(S_.reshape(-1, 3), quads(nz, na), (S_[..., :2]*1.1).reshape(-1, 2))      # 둘째 것은 앞 항아리 틈으로 솜뭉치처럼 보여서 뺀다
    jo = jr.build('gar_jars', M('gar_onggi')); so.name = so.data.name = 'gar_jangdok_base'; weather(so, .55, .75, 9, GZ, 16)
    ao = vertex_ao(jo, 14, .30, (so,)); recolor(jo, lambda P, N, c: c*(.50+.50*np.clip(ao*1.15, 0, 1))[:, None]); sno = sn.build('gar_jangdok_snow', M('gar_snowcap')); print('jang', {x.name: tris([x]) for x in (so, jo, sno)}); return [so, jo, sno]

# ───────── 기와 얹은 돌담 ─────────
GAP = (-2.15, 1.40)             # 북쪽 담이 트인 곳(x). 상 앞에서 보면 각시의 머리 뒤가 훤히 열린다
PIER = (.30, .40, 1.25)         # 트인 곳 양옆을 맺는 기둥담: 반폭(x), 반깊이(y), 몸체 높이
def wall_runs():
    """담 구간들: (시작, 끝, 안쪽 법선). 안쪽 = 정자를 바라보는 면. 트인 쪽 끝은 기둥담 속에 3 cm 묻힌다"""
    k = 2*PIER[0]-.03; return [((-15.9, WALL_Y), (GAP[0]-k, WALL_Y), (0, -1)), ((GAP[1]+k, WALL_Y), (WALL_X, WALL_Y), (0, -1)), ((WALL_X, WALL_Y), (WALL_X, -4.6), (-1, 0))]

def make_damjang():
    """눈 맞은 토석담: 가로 3.8 m × 세로 0.95 m 타일. 볕에 바랜 밝은 막돌과 회를 섞은 흙 반죽, 돌 어깨와 줄눈에 낀 눈, 바람이 때려 붙인 눈"""
    H, WW = 512, 2048; hs, i, m = _wallstones(H, WW, 101); fine = fbm(H, WW, 48, 192, 3, seed=102); mid = fbm(H, WW, 6, 24, 6, seed=103); clay = fbm(H, WW, 8, 32, 6, seed=104); f1, f2, j = worley(H, WW, 50, 200, 105)
    ear = .22+.12*clay+.05*fine+.05*smooth(.4, .1, f1)*(j > .7); h = lerp(ear, np.maximum(hs+.16*mid+.04*fine, ear), m)
    pal = [C('#c8c1b5'), C('#b9b0a3'), C('#a3a1a0'), C('#cfc1a9'), C('#b8b1ac'), C('#999ca0'), C('#c1aa8e'), C('#d8d3ca'), C('#aea496'), C('#bfbeba')]; ci = (i*10).astype(int) % 10; c = np.stack([np.choose(ci, [q[z] for q in pal]) for z in range(3)], -1); k = blur(worley(H, WW, 200, 800, 106)[2], .5); c = c*(.90+.22*k[..., None])*(1+.20*mid[..., None])
    c = mix(c, c*np.array([1.06, .98, .86]), smooth(.0, .4, fbm(H, WW, 5, 20, 5, seed=111))*.6); q = fbm(H, WW, 7, 28, 6, seed=107)+.1*fine; c = mix(c, C('#8f957f')*(.85+.3*k[..., None]), smooth(.24, .38, q)*.38)
    cl = mix(C('#a8906a'), C('#d3bf9b'), norm01(clay)); cl = mix(cl, C('#e2d3b2'), smooth(.78, .95, warp(norm01(fbm(H, WW, 60, 24, 3, seed=108)), clay*40, fine*30))*.6); c = np.clip(mix(cl, c, m), 0, 1)          # 회(石灰)를 섞어 밝은 반죽, 드문드문 짚여물
    hb = blur(h, 2.5)-blur(h, 22); ao = np.clip(.62+.9*(hb+.28), .40, 1); c = c*(.62+.42*ao[..., None]); g = blur(h, 2.2); up = np.roll(g, 7, 0)-np.roll(g, -7, 0); ys = np.linspace(1, 0, H)[:, None]          # up: 위쪽을 향한 어깨(행 0 = 위)
    led = smooth(.10, .28, -up+.09*mid)*smooth(-.12, .16, fbm(H, WW, 4, 16, 5, seed=109)+.06+.26*(i-.5)); gust = fbm(H, WW, 2, 7, 6, seed=112)+.35*fbm(H, WW, 14, 56, 4, seed=113)
    stick = smooth(.03, .22, gust+.55*np.clip(.45-h, -.3, .4)+.16*(1-ys)**2-.10*m*smooth(.5, .9, h)+.03*fine); sn = np.clip(blur(np.maximum(led, stick*.96), .9)*1.15, 0, 1); c = mix(c, C('#e9edf4')*(.97+.03*fine[..., None]), sn*.95); h2 = h*(1-.35*sn)+sn*(.30+.06*mid)
    mo = smooth(.20, .46, fbm(H, WW, 6, 24, 5, seed=110)+.30*(1-ys)-.14)*(1-m*.5)*(1-sn); c = mix(c, C('#6b7350')*(.85+.4*norm01(fine)[..., None]), mo*.35); return dict(col=c, nrm=normal_map(h2, 17), orm=orm(np.clip(.78+.30*(ao-.4), 0, 1), np.clip(.88-.10*m*(k > .6)*(1-sn)+.05*fine, .5, 1), 0))

GUI = [(.363, .314), (.567, .543), (.141, .535), (.554, .916), (.186, .105), (.464, .102), (.616, .535), (.062, .924), (.262, .094), (.797, .115)]      # 담 그림에서 가장 밝고 큰 돌들의 한가운데(uv): 귀돌·받침돌이 저마다 한 덩이로 보이게 빌려 쓴다
def ashlar(buf, c, sx, sy, sz, seed, flat=1.1, tint=(1, 1, 1), rot=0.):
    """담과 같은 돌로 된 도드라진 돌 하나"""
    t = Buf(); boulder(t, c, sx, sy, sz, seed, 10, 5, flat, tint, rot=rot); V = t.v[0]-np.asarray(c, float); q = V@rotz(rot); u, v = GUI[seed % len(GUI)]; t.uv[0] = np.c_[u+(q[:, 0]+q[:, 1]*.6)*.52/3.8, v+q[:, 2]*.52/.95]; buf.merge(t)

def uplift(o, k):
    """눈은 빛이 속으로 스며 번지고, 눈밭 앞의 담은 되비친 빛을 듬뿍 받는다: 법선을 위로 k 만큼 기울여 그늘진 옆면도 하늘빛을 넉넉히 받게 한다"""
    me = o.data; n = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('normal', n); n = n.reshape(-1, 3); me.normals_split_custom_set_from_vertices(unit(n+np.array([0, 0, k])*(n[:, 2:3] > -.3)).tolist()); return o

def damjang(): t = cached('gar_damjang', make_damjang, (_wallstones,)); return mat_tex('gar_damjang', t['col'], t['nrm'], t['orm'], vc=True)

GRY = np.array([.42, .46, .55])      # 비바람에 바랜 기와 끝(화강석 결 위에 얹는 틴트). 기와 재질은 밤에 새까매져서 처마 끝의 무늬가 안 보인다
def sukiwa(tile, end, B, yo, yi, hi_, hi, col, u0=0., r=.050):
    """수키와 한 줄과 그 끝의 수막새. B(y, x, h) → 좌표, y 는 처마 쪽으로 커진다. (yo, 0) 처마 → (yi, hi_) 마루"""
    a = np.linspace(-.12, np.pi+.12, 7 if hi else 5); P = np.array([[B(y, r*math.cos(t), h+r*math.sin(t)+.018) for t in a] for y, h in ((yo, 0.), (yi, hi_))]); k = len(a)//2; o = np.cross(P[0, k]-P[0, k-1], P[1, k-1]-P[0, k-1])[2]; tile.add(P.reshape(-1, 3), quads(2, len(a), flip=o < 0), np.stack(np.meshgrid(a*r*2, [0, .4]), -1).reshape(-1, 2)+u0, col)
    nd = 10 if hi else 6; rk = (1, .74) if hi else (1,); D = np.array([B(yo+.004+.007*(j == 1), (r+.006)*math.cos(t)*k_, .018+(r+.006)*math.sin(t)*k_) for j, k_ in enumerate(rk) for t in np.arange(nd)*2*np.pi/nd]+[B(yo-.002 if hi else yo+.006, 0, .018)]); i = np.arange(nd); j = (i+1) % nd; sg = np.cross(D[1]-D[0], D[-1]-D[0])@(B(1., 0, 0)-B(0., 0, 0)) < 0
    f = [np.c_[i, j, nd+j, nd+i], np.c_[nd+i, nd+j, np.full(nd, 2*nd)]] if hi else [np.c_[i, j, np.full(nd, nd)]]; cc = np.r_[np.full(nd, .8), np.full(nd, 1.25), .6] if hi else np.r_[np.full(nd, 1.), .8]; end.add(D, [q[:, ::-1] if sg else q for q in f], D[:, [0, 2]]*2, GRY*col*cc[:, None])

def amkiwa(tile, end, B, x0, x1, yo, yi, hi_, hi, col, u0=0.):
    """암키와(오목한 골)와 드리운 암막새"""
    nx = 5 if hi else 3; xs = np.linspace(x0, x1, nx); sag = -.026*np.sin(np.pi*np.linspace(0, 1, nx)); P = np.array([[B(y, x, h+g) for x, g in zip(xs, sag)] for y, h in ((yo+.004, -.052), (yo, .006), (yi, hi_))]); o = np.cross(P[1, 1]-P[1, 0], P[2, 0]-P[1, 0])[2]; uv = np.stack(np.meshgrid(xs*2, [0, .12, .5]), -1).reshape(-1, 2)+u0; Q = P.reshape(-1, 3); end.add(Q[:2*nx], quads(2, nx, flip=o < 0), uv[:2*nx], GRY*col*.85); tile.add(Q[nx:], quads(2, nx, flip=o < 0), uv[nx:], col*.85)

def pier(face, tile, end, snow, stone, x, rg, k0):
    """트인 곳을 맺는 기둥담: 담보다 한 뼘 높은 몸체, 귀돌, 네모지붕 기와, 도톰한 눈 모자, 발치에 감긴 눈"""
    hx, hy, Hp = PIER; c = np.array([x, WALL_Y]); q = .035; co = [(hx, -hy+q), (hx, 0), (hx, hy-q), (hx-q, hy), (0, hy), (-hx+q, hy), (-hx, hy-q), (-hx, 0), (-hx, -hy+q), (-hx+q, -hy), (0, -hy), (hx-q, -hy)]; co = np.array(co+co[:1]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(co, axis=0), axis=1))]; v = np.linspace(0, 1, 7); P = np.zeros((7, 13, 3))
    for i, t in enumerate(v): b = 1+.10*(1-t); w = 1+.030*gn2(s*2.3+k0, np.full(13, t*3.1), 82); P[i, :, :2] = c+co*b*w[:, None]; P[i, :, 2] = GZ-.10+(Hp+.10)*t
    P[:, -1] = P[:, 0]; face.add(P.reshape(-1, 3), quads(7, 13), np.stack(np.broadcast_arrays(s[None]/3.8+k0*.29, (P[..., 2]-GZ)/.95+.04), -1).reshape(-1, 2), (1., .985, .96))
    for sx in (-1, 1):                     # 앞 두 모서리의 귀돌: 길고 짧은 것이 엇갈린다
        z = GZ+.02; j = int(sx > 0)
        while z < GZ+Hp-.10: h = min(rg.uniform(.17, .25), GZ+Hp-.012-z); a, b = (.36, .24) if j % 2 else (.24, .36); ashlar(face, (x+sx*(hx*(1+.08*(GZ+Hp-z))-a*.5+.022), WALL_Y-hy*(1+.08*(GZ+Hp-z))+b*.5-.022, z+h/2), a*rg.uniform(.94, 1.04), b, h*1.06, int(rg.integers(1, 999)), 1.1, np.ones(3)*rg.uniform(.84, 1.05)); z += h; j += 1
    zs = GZ+Hp; e = (hx+.055, hy+.055); a = np.linspace(0, 2*np.pi, 25); se = lambda p, a=a: (np.abs(np.cos(a))**p+np.abs(np.sin(a))**p)**(-1/p); cs, sn_ = np.cos(a), np.sin(a); S = np.array([np.stack([x+e[0]*f*se(14)*cs, WALL_Y+e[1]*f*se(14)*sn_, np.full(25, zs+z)], -1) for f, z in ((.90, -.012), (.985, -.004), (1., .008), (1., .036), (.97, .048), (.6, .05))]); stone.add(S.reshape(-1, 3), quads(6, 25), np.stack(np.broadcast_arrays(a[None]*.5, np.linspace(0, .3, 6)[:, None]), -1).reshape(-1, 2), (1., .98, .95))          # 몸체와 지붕 사이의 갓돌
    ex, ey, z0, rs = hx+.15, hy+.14, zs+.052, .25; V = np.array([[sx*ex*k, sy*ey*k, z] for k, z in ((.93, -.034), (.965, .016)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]+[[0, 0, rs]])+np.array([x, WALL_Y, z0]); j = np.arange(4); tile.add(V, [np.c_[j, (j+1) % 4, (j+1) % 4+4, j+4], np.c_[j+4, (j+1) % 4+4, np.full(4, 8)], np.array([[3, 2, 1, 0]])], V[:, :2]*2+V[:, 2:3], (.55, .52, .50))      # 암막새 틈으로 담 너머가 새지 않게 받치는 평고대와 물매
    for n, t, w, r_ in (((0, -1), (1, 0), ex, ey), ((1, 0), (0, 1), ey, ex), ((-1, 0), (0, -1), ey, ex)):      # 남·동·서 세 면의 기왓골(북쪽은 아무도 못 본다)
        n, t = np.array(n, float), np.array(t, float); m = int(round(2*w/.150)); xs = (np.arange(m+1)/m*2-1)*(w-.045); jit = rg.normal(size=(m+1, 2))*.004; sl = lambda y: (r_-y)/r_*rs
        for i, xo in enumerate(xs): B = lambda y, dx, h, xo=xo, i=i: np.r_[c+n*y+t*(xo+dx), z0+.014+h+jit[i, 0]]; yi = max(abs(xo)/w*r_, .03); col = np.ones(3)*rg.uniform(.8, 1.15); sukiwa(tile, end, B, r_+jit[i, 1], yi, sl(yi)*.98, True, col, xo, .042)
        for i in range(m): xm = (xs[i]+xs[i+1])/2; B = lambda y, dx, h, xm=xm: np.r_[c+n*y+t*(xm+dx), z0+.014+h]; yi = max(abs(xm)/w*r_, .03); g = (xs[1]-xs[0])/2-.018; amkiwa(tile, end, B, -g, g, r_-.012, yi, sl(yi), True, np.ones(3)*rg.uniform(.75, 1.05), xm)
    # 눈 모자: 처마를 살짝 넘어 부푼 덩이
    a = np.linspace(0, 2*np.pi, 29); n1 = gn3(np.stack([np.cos(a)*1.5+k0*3.3, np.sin(a)*1.5, 0*a], -1), 7); n2 = gn3(np.stack([np.cos(a)*4.2+k0, np.sin(a)*4.2, 0*a], -1), 9); Q = []
    for f, z in ((.91, -.026), (1.01, -.022), (1.065, .042), (1.055, .150), (.985, .235), (.85, .300), (.64, .355), (.35, .395), (.004, .408)): lipd = max(0, 1-z/.12); R_ = f*(1+.035*n1+.022*n2*(f > .5)); Q.append(np.stack([x+ex*R_*se(5.5-2.6*min(1, z/.3), a)*np.cos(a), WALL_Y+ey*R_*se(5.5-2.6*min(1, z/.3), a)*np.sin(a), z0+.010+z*(1+.16*n1)+.030*n2*lipd-.022*lipd*(n1 > 0)], -1))
    Q = np.array(Q); Q[:, -1] = Q[:, 0]; snow.add(Q.reshape(-1, 3), quads(*Q.shape[:2]), np.stack([Q[..., 0]+Q[..., 2]*.5, Q[..., 1]+Q[..., 2]*.7], -1).reshape(-1, 2)*1.1)
    # 발치에 감긴 눈: 바람 그늘(남동)에 더 높이
    a = np.linspace(0, 2*np.pi, 25); n1 = gn3(np.stack([np.cos(a)*1.3+k0*5, np.sin(a)*1.3, 0*a+4], -1), 5); hh = .27+.10*np.cos(a+.9)+.10*n1; Q = []
    for d in (-.05, .07, .20, .37, .60, .86): r = se(6, a); X = x+(hx*1.08*r+d*(1+.25*n1))*np.cos(a); Y = WALL_Y+(hy*1.08*r+d*(1+.25*n1))*np.sin(a); t = np.clip(d/.86, 0, 1); Q.append(np.stack([X, Y, ground_z(X, Y, False)+hh*(1-t)**1.7-.02*t], -1))
    Q = np.array(Q); Q[:, -1] = Q[:, 0]; snow.add(Q.reshape(-1, 3), quads(*Q.shape[:2], flip=True), (Q[..., :2]*1.1).reshape(-1, 2))

def build_wall():
    """돌담: 돌과 흙을 섞어 쌓은 몸체, 기와 물매, 지붕을 두툼하게 덮은 눈, 발치에 몰아 쌓인 눈, 밑줄의 받침돌. 트인 곳 양 끝은 기둥담으로 맺는다"""
    rg = np.random.default_rng(66); face, tile, end, snow, stone, dr = Buf(), Buf(), Buf(), Buf(), Buf(), Buf(); Hb, T_ = .93, .23      # 몸체 높이, 반두께
    for ri, (p0, p1, nn) in enumerate(wall_runs()):
        p0, p1, nn = np.array(p0, float), np.array(p1, float), np.array(nn, float); d = unit(p1-p0); Ln = np.linalg.norm(p1-p0); at = lambda s: p0+d*np.asarray(s)[..., None]; w0, w1 = (ri == 1), (ri == 0)           # 기둥담에 닿는 쪽
        top = lambda s, g=ri: GZ+Hb+.035*gn2(np.asarray(s)/3.1+g*5.7, np.zeros_like(np.asarray(s, float))+g, 80)+.012*gn2(np.asarray(s)/.7, np.zeros_like(np.asarray(s, float))+g+3., 81)     # 세월에 조금 내려앉은 윗선
        n = int(Ln/.27)+1; s = np.linspace(0, Ln, n); v = np.linspace(0, 1, 5); P = np.zeros((5, n, 3)); q = at(s)
        for i, t in enumerate(v): z = (GZ-.10)+(top(s)-GZ+.10)*t; bu = .040*(1-t)+.018*gn2(s/.8+ri*9, np.full(n, t*2.2), 82); P[i, :, :2] = q+nn*(T_+bu)[:, None]; P[i, :, 2] = z
        fl = np.cross(np.r_[d, 0], (0, 0, 1))@np.r_[nn, 0] < 0; face.add(P.reshape(-1, 3), quads(5, n, flip=fl), np.stack(np.broadcast_arrays(s[None]/3.8+ri*.37, (P[..., 2]-GZ)/.95), -1).reshape(-1, 2))
        # 처마 밑(흙 물매)과 기와 끝
        ov, sl = .155, .47; yo = T_+ov             # 내민 길이, 물매, 처마 끝
        ex = np.array([[T_-.04, -.004], [T_+ov-.03, .010]]); P = np.zeros((2, n, 3))
        for i, (y, h) in enumerate(ex): P[i, :, :2] = q+nn*y; P[i, :, 2] = top(s)+h
        tile.add(P.reshape(-1, 3), quads(2, n, flip=fl), np.stack(np.broadcast_arrays(s[None]*2, np.array([[0], [.4]])), -1).reshape(-1, 2), (.60, .54, .48)); m = int(Ln/.205)
        i2 = np.unique(np.r_[np.arange(0, n, 2), n-1]); P = np.zeros((2, len(i2), 3))      # 기왓골 틈으로 담 너머가 새어 보이지 않게 받치는 어두운 물매(실제로는 알매흙)
        for i, y in enumerate((T_+ov-.028, .02)): P[i, :, :2] = q[i2]+nn*y; P[i, :, 2] = top(s[i2])-.012+(T_+ov-y)*sl*.92
        tile.add(P.reshape(-1, 3), quads(2, len(i2), flip=fl), np.stack(np.broadcast_arrays(s[None, i2]*2, np.array([[0], [.8]])), -1).reshape(-1, 2), (.26, .23, .21))
        for k in range(m+1):
            sk = Ln*(k/m); c = at(sk); hi = ri < 2 and -8.6 < c[0] < 7.2; zt = float(top(np.array([sk]))[0]); y1 = yo+rg.normal()*.007; dz = rg.normal()*.004; col = np.array([1, 1, 1])*rg.uniform(.75, 1.15); B = lambda y, x, h: np.r_[c+nn*y+d*x, zt+.030+h+dz]; sukiwa(tile, end, B, y1, T_-.05, (y1-T_+.05)*sl*.92, hi, col, sk)
            if k < m: y2 = T_+ov-.012+rg.normal()*.005; amkiwa(tile, end, B, .028, Ln/m-.028, y2, T_-.05, (y2-T_+.05)*sl*.92, hi, col*rg.uniform(.8, 1.05), sk)
        # 지붕을 덮은 두툼한 눈: 식빵처럼 어깨가 둥글고 윗면은 거의 평평해 달빛을 받는다. 처마 끝은 기와를 넘어 드리우기도, 미끄러져 기왓골이 드러나기도 한다
        s = np.linspace(0, Ln, int(Ln/(.15 if ri < 2 else .22))+1); ns = len(s); g1 = lambda w, k, sd: gn2(s/w+ri*7.3+k, np.full(ns, k*1.7), sd); lo = .012+.050*g1(.62, 2., 83)+.030*g1(.19, 1., 84)+.15*smooth(.42, .72, g1(1.7, 4., 88)); near = np.zeros(ns)
        if w0: near = np.maximum(near, smooth(.35, .0, s))
        if w1: near = np.maximum(near, smooth(.35, .0, Ln-s))
        lo = np.clip(lo, -.030, .20)*(1-near)+.055*near; th = np.clip(.185+.055*g1(1.1, 5., 85)+.020*g1(.24, 6., 86), .09, .28)-.35*np.clip(lo-.06, 0, 1); rt = .105+.035*g1(1.5, 7., 89)+.012*g1(.3, 8., 90); yl = yo-lo; zq = top(s)+.030; tz = lambda y: (yo-np.abs(y))*sl+.022; hang = .040*np.clip(-lo/.030, 0, 1); q = at(s); zr = yo*sl+.045+rt; zs_ = tz(yl)+th; P = []
        for dy, k_, hh in ((-.060, 0, -.030), (.002, 0, -.028-hang), (.022, 0, .010-hang*.8), (.026, .42, 0), (.004, .74, 0), (-.040, .93, 0), (-.100, 1.05, 0)): P.append((yl+dy, tz(yl)+th*k_+hh))
        for f in (.62, .30, .0, -.45, -1.): u = 1-abs(f); y = f*(yl-.10); e6 = tz(yl)+th*1.05; P.append((y, e6+(zr-e6)*smooth(0, 1, u)+.010*gn2(s/.33, f*3+9+0*s, 87)) if f > -1 else (y-.08, tz(yo-.05)+0*s))
        P = np.array([np.c_[q+nn*np.broadcast_to(y, (ns,))[:, None], zq+h] for y, h in P]); mi = ns//2; o = np.cross(P[8, mi+1]-P[8, mi], P[9, mi]-P[8, mi])[2]; snow.add(P.reshape(-1, 3), quads(len(P), ns, flip=o < 0), np.stack(np.broadcast_arrays(s[None]*1.1+ri*.3, np.cumsum([0, .05, .035, .06, .06, .05, .06, .10, .10, .10, .15, .2])[:, None]*1.1), -1).reshape(-1, 2))
        # 발치에 몰아 쌓인 눈: 담을 타고 오르다 스러지며 마당으로 번진다. 높낮이가 커서 담 아랫선이 자로 잰 듯하지 않다
        s = np.linspace(0, Ln, int(Ln/.21)+1); ns = len(s); hd = np.clip(.20+.20*gn2(s/1.55+ri*11.3, np.full(ns, 3.), 91)+.07*gn2(s/.52+ri*5, np.full(ns, 4.), 92), .015, .50); hd = np.maximum(hd, .20*smooth(1.0, .2, s if w0 else Ln-s if w1 else s*0+9)); wd = .62+.9*hd+.22*gn2(s/1.3+ri*3, np.full(ns, 5.), 93); q = at(s); tt = np.array([0, .06, .17, .32, .52, .76, 1.]); P = np.zeros((7, ns, 3))
        for i, t in enumerate(tt): xy = q+nn*(T_-.01+t*wd+.03*gn2(s/.4, np.full(ns, t*4), 94)*(t > 0))[:, None]; P[i, :, :2] = xy; P[i, :, 2] = ground_z(xy[:, 0], xy[:, 1], False)+hd*((1-t)**1.75-.10*math.exp(-(t/.05)**2))-.022*t**3
        dr.add(P.reshape(-1, 3), quads(7, ns, flip=not fl), (P[..., :2]*1.1).reshape(-1, 2)); x = .1
        while x < Ln-.2:                       # 눈이 얕은 곳에 드러나는 큰 받침돌(실제 요철)
            w = rg.uniform(.26, .56); hl = float(np.interp(x+w/2, s, hd))
            if hl < .19 and rg.random() < .75 and (ri != 2 or x > 3): c = at(x+w/2)+nn*(T_+.030); ashlar(face, (c[0], c[1], GZ+.20+hl+rg.uniform(-.02, .05)), w, rg.uniform(.14, .20), rg.uniform(.22, .32), int(rg.integers(1, 999)), .9, np.ones(3)*rg.uniform(.80, 1.05), rot=math.atan2(d[1], d[0]))
            x += w+rg.uniform(0, .25)
    for k, x in enumerate((GAP[0]-PIER[0], GAP[1]+PIER[0])): pier(face, tile, end, snow, stone, x, rg, k+1.)
    gr = M('gar_granite'); o = [face.build('gar_wall', damjang()), tile.build('gar_wall_tiles', M('gar_tile')), end.build('gar_wall_tileends', gr), snow.build('gar_wall_snow', M('gar_snowcap')), stone.build('gar_wall_stones', gr), dr.build('gar_wall_drift', M('gar_snowcap'))]; shade(o[1], 50); shade(o[2], 40); uplift(o[0], .45); uplift(o[3], .75); uplift(o[5], .55)
    recolor(o[0], lambda P, N, c: c*(1-.16*np.exp(-((P[:, 2:3]-GZ-Hb)/.10)**2))*(1+.10*fb3(P/1.3, 3, 90)[:, None])); print('wall', {x.name: tris([x]) for x in o}, sum(tris([x]) for x in o)); return o

if __name__ == '__main__':
    which = sys.argv[1:] or ['lantern', 'jang', 'wall']
    for w in which: fresh(); save_part(w, globals()['build_'+w]())
