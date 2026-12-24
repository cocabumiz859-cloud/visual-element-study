"""석등, 장독대, 기와 얹은 돌담."""
from garden_util import *
from garden_tex import M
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

JARS = [  # 단 안쪽 좌표(u 오른쪽, v 뒤쪽), 높이, 최대 반지름, 모양, 뚜껑
    (-.92, .34, .86, .315, 0, 0), (-.24, .38, .98, .345, 1, 0), (.46, .36, .90, .325, 0, 1), (1.02, .30, .66, .245, 1, 0), (-1.02, -.20, .52, .205, 1, 1), (-.52, -.14, .62, .235, 0, 0), (.06, -.12, .56, .225, 2, 0), (.60, -.16, .60, .225, 1, 1), (1.05, -.18, .40, .165, 2, 0), (-.80, -.48, .32, .140, 2, 0), (-.26, -.47, .36, .150, 1, 1), (.30, -.48, .29, .130, 2, 0)]
SHAPE = [[(0, .60), (.02, .615), (.10, .70), (.25, .855), (.42, .965), (.56, 1.), (.68, .985), (.79, .91), (.87, .79), (.915, .70), (.935, .675), (.95, .69), (.965, .735), (.985, .74), (1., .705)],
         [(0, .56), (.02, .575), (.10, .665), (.25, .83), (.42, .955), (.58, 1.), (.70, .975), (.80, .89), (.88, .77), (.92, .69), (.94, .665), (.955, .68), (.97, .72), (.987, .725), (1., .69)],
         [(0, .64), (.02, .66), (.10, .76), (.25, .91), (.42, 1.), (.55, 1.), (.67, .955), (.78, .87), (.86, .775), (.91, .71), (.935, .69), (.95, .705), (.965, .75), (.985, .755), (1., .72)]]

def build_jang():
    """장독대: 막돌로 두른 낮은 단, 옹기 열두 점과 뚜껑, 소복한 눈"""
    x0, y0, wd, dp = JANG; R = rotz(JANG_ROT); g = float(ground_z(x0, y0, False)[0]); zt = GZ+.30; rg = np.random.default_rng(55); W_ = lambda u, v, z=0.: R@np.array([u, v, z])+np.array([x0, y0, 0]); st, jr, sn = Buf(), Buf(), Buf()
    # 단: 막돌 두 줄 둘러쌓기(보이는 남·동·서쪽)
    for rw, (z, hh) in enumerate([(GZ+.05, .20), (GZ+.215, .17)]):
        def run(p0, p1, n0, dep):
            Ln = np.hypot(*(np.array(p1)-p0)); d = unit(np.array(p1)-p0); x = 0; a = math.atan2(d[1], d[0]); k = 0
            while x < Ln-.05:
                w = rg.uniform(.20, .42); w = min(w, Ln-x) if Ln-x-w > .14 else Ln-x; c = np.array(p0)+d*(x+w/2); q = W_(c[0], c[1]); boulder(st, (q[0], q[1], z+rg.uniform(-.012, .012)), w*1.05, dep*rg.uniform(.9, 1.1), hh*rg.uniform(1.0, 1.14), int(rg.integers(1, 999)), 10, 5, .9, np.array([1, 1, 1])*rg.uniform(.62, .95)*np.array([1, rg.uniform(.94, 1), rg.uniform(.86, .98)]), rot=a+JANG_ROT); x += w; k += 1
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
        if k in (0, 1, 2, 5):    # 바람받이(북서) 어깨에 얇게 달라붙은 눈: 둘레가 들쭉날쭉한 한 겹
            a0 = 2.25+rg.normal()*.35 if k != 2 else 3.4; aw = rg.uniform(1.1, 1.5); na, nz = 13, 5; al = np.linspace(-1, 1, na); S_ = np.zeros((nz, na, 3)); kk = np.array(SHAPE[sh]); lo_ = .74-.10*np.sqrt(np.clip(1-al**2, 0, 1))+.035*np.sin(al*7+k); hi_ = .905-.05*np.abs(al)**3
            for i, q in enumerate(np.linspace(0, 1, nz)): zf = lerp(lo_, hi_, q); rf = np.interp(zf, kk[:, 0], kk[:, 1])*rm; tk = .016*np.sqrt(np.clip(1-al**2, 0, 1))*math.sin(math.pi*min(1., q*.9+.02))**.6; an = a0+al*aw*.5; S_[i] = np.stack([(rf+tk-.003)*np.cos(an), (rf+tk-.003)*np.sin(an), zf*H+tk*.6+z0], -1)
            S_[..., 0] += p[0]+tl[0]*(S_[..., 2]-z0); S_[..., 1] += p[1]+tl[1]*(S_[..., 2]-z0)
            if k != 2: sn.add(S_.reshape(-1, 3), quads(nz, na), (S_[..., :2]*1.1).reshape(-1, 2))      # 셋째 것은 앞 항아리 틈으로 솜뭉치처럼 보여서 뺀다
    jo = jr.build('gar_jars', M('gar_onggi')); so.name = so.data.name = 'gar_jangdok_base'; weather(so, .8, 1., 9, GZ, 16)
    ao = vertex_ao(jo, 14, .30, (so,)); recolor(jo, lambda P, N, c: c*(.50+.50*np.clip(ao*1.15, 0, 1))[:, None]); sno = sn.build('gar_jangdok_snow', M('gar_snowcap')); print('jang', {x.name: tris([x]) for x in (so, jo, sno)}); return [so, jo, sno]

# ───────── 기와 얹은 돌담 ─────────
GAP = (-3.02, -1.72)            # 북쪽 담이 트인 곳(x)
def wall_runs():
    """담 구간들: (시작, 끝, 안쪽 법선). 안쪽 = 정자를 바라보는 면"""
    return [((-15.9, WALL_Y), (GAP[0], WALL_Y), (0, -1)), ((GAP[1], WALL_Y), (WALL_X, WALL_Y), (0, -1)), ((WALL_X, WALL_Y), (WALL_X, -4.6), (-1, 0))]

def build_wall():
    """돌담: 돌과 흙을 섞어 쌓은 몸체, 기와 물매, 지붕을 덮은 눈, 밑줄의 큰 받침돌"""
    rg = np.random.default_rng(66); face, tile, snow, stone = Buf(), Buf(), Buf(), Buf(); Hb, T_ = .93, .23      # 몸체 높이, 반두께
    for ri, (p0, p1, nn) in enumerate(wall_runs()):
        p0, p1, nn = np.array(p0, float), np.array(p1, float), np.array(nn, float); d = unit(p1-p0); Ln = np.linalg.norm(p1-p0); at = lambda s: p0+d*np.asarray(s)[..., None]; w0, w1 = (ri == 1), (ri == 0)           # 트인 쪽 마구리
        top = lambda s, g=ri: GZ+Hb+.035*gn2(np.asarray(s)/3.1+g*5.7, np.zeros_like(np.asarray(s, float))+g, 80)+.012*gn2(np.asarray(s)/.7, np.zeros_like(np.asarray(s, float))+g+3., 81)     # 세월에 조금 내려앉은 윗선
        n = int(Ln/.27)+1; s = np.linspace(0, Ln, n); v = np.linspace(0, 1, 5); P = np.zeros((5, n, 3)); q = at(s)
        for i, t in enumerate(v): z = (GZ-.10)+(top(s)-GZ+.10)*t; bu = .040*(1-t)+.018*gn2(s/.8+ri*9, np.full(n, t*2.2), 82); P[i, :, :2] = q+nn*(T_+bu)[:, None]; P[i, :, 2] = z
        fl = np.cross(np.r_[d, 0], (0, 0, 1))@np.r_[nn, 0] < 0; face.add(P.reshape(-1, 3), quads(5, n, flip=fl), np.stack(np.broadcast_arrays(s[None]/3.8+ri*.37, (P[..., 2]-GZ)/.95), -1).reshape(-1, 2))
        for e, on in ((0, w0), (Ln, w1)):       # 마구리(트인 곳의 끝면)와 귀돌
            if not on: continue
            sg = -1 if e == 0 else 1; k = 0 if e == 0 else -1; Q = np.stack([np.stack([P[i, k]+np.r_[-nn*f*(2*T_+.04), 0]+np.r_[d*sg*.02*(0 < f < 1), 0] for f in (0, .5, 1)]) for i in range(5)]); fl2 = np.cross(Q[0, 1]-Q[0, 0], Q[1, 0]-Q[0, 0])@np.r_[d*sg, 0] < 0; face.add(Q.reshape(-1, 3), quads(5, 3, flip=fl2), np.array([[(y*.065+.31, z) for y in (0, 1, 2)] for z in np.linspace(0, 1, 5)]).reshape(-1, 2)); zz = GZ-.02; j = 0
            while zz < GZ+Hb-.12:
                h = rg.uniform(.17, .25); h = min(h, GZ+Hb+.01-zz); lo_ = j % 2 == 0; c = at(e)-d*sg*(.10 if lo_ else .05)+nn*(T_-.10 if lo_ else T_-.16); boulder(stone, (c[0], c[1], zz+h/2), .42 if lo_ else .28, .26 if lo_ else .42, h*1.12, int(rg.integers(1, 999)), 10, 5, .95, np.array([.92, .88, .84])*rg.uniform(.8, 1.1), rot=math.atan2(d[1], d[0])); zz += h; j += 1
        # 처마 밑(흙 물매)과 기와 끝
        ov, sl, zr = .155, .47, .215                # 내민 길이, 물매, 마루 높이
        ex = np.array([[T_-.04, -.004], [T_+ov-.03, .010]]); P = np.zeros((2, n, 3))
        for i, (y, h) in enumerate(ex): P[i, :, :2] = q+nn*y; P[i, :, 2] = top(s)+h
        tile.add(P.reshape(-1, 3), quads(2, n, flip=fl), np.stack(np.broadcast_arrays(s[None]*2, np.array([[0], [.4]])), -1).reshape(-1, 2), (.45, .40, .36)); m = int(Ln/.205)
        i2 = np.unique(np.r_[np.arange(0, n, 2), n-1]); P = np.zeros((2, len(i2), 3))      # 기왓골 틈으로 담 너머가 새어 보이지 않게 받치는 어두운 물매(실제로는 알매흙)
        for i, y in enumerate((T_+ov-.028, .02)): P[i, :, :2] = q[i2]+nn*y; P[i, :, 2] = top(s[i2])-.012+(T_+ov-y)*sl*.92
        tile.add(P.reshape(-1, 3), quads(2, len(i2), flip=fl), np.stack(np.broadcast_arrays(s[None, i2]*2, np.array([[0], [.8]])), -1).reshape(-1, 2), (.26, .23, .21))
        for k in range(m+1):
            sk = Ln*(k/m); c = at(sk); hi = ri < 2 and -7.4 < c[0] < 7.2; zt = float(top(np.array([sk]))[0]); yo = T_+ov+rg.normal()*.007; r = .050; dz = rg.normal()*.004; col = np.array([1, 1, 1])*rg.uniform(.75, 1.15); base = lambda y, x, h: np.r_[c+nn*y+d*x, zt+.030+h+dz]
            a = np.linspace(-.12, np.pi+.12, 7 if hi else 5); L_ = [(yo, 0.), (T_-.05, (yo-T_+.05)*sl*.92)]; P = np.array([[base(y, r*math.cos(t), h+r*math.sin(t)+.018) for t in a] for y, h in L_]); o = np.cross(P[0, len(a)//2]-P[0, len(a)//2-1], P[1, len(a)//2-1]-P[0, len(a)//2-1])[2]; tile.add(P.reshape(-1, 3), quads(2, len(a), flip=o < 0), np.stack(np.meshgrid(a*r*2, [0, .4]), -1).reshape(-1, 2)+sk, col)                       # 수키와
            nd = 10 if hi else 6; rk = (1, .74) if hi else (1,); D = np.array([base(yo+.004+.007*(j_ == 1), (r+.006)*math.cos(t)*k_, .018+(r+.006)*math.sin(t)*k_) for j_, k_ in enumerate(rk) for t in np.arange(nd)*2*np.pi/nd]+[base(yo-.002 if hi else yo+.006, 0, .018)]); i = np.arange(nd); j = (i+1) % nd; sg = np.cross(D[1]-D[0], D[-1]-D[0])@np.r_[nn, 0] < 0; f = ([np.c_[i, j, nd+j, nd+i], np.c_[nd+i, nd+j, np.full(nd, 2*nd)]] if hi else [np.c_[i, j, np.full(nd, nd)]]); cc = np.r_[np.full(nd, .8), np.full(nd, 1.15), .55] if hi else np.r_[np.full(nd, .9), .7]; tile.add(D, [q_[:, ::-1] if sg else q_ for q_ in f], D[:, [0, 2]]*2, col*cc[:, None])                       # 수막새
            if k < m:                              # 암키와(오목한 골)와 드리운 암막새
                nx = 5 if hi else 3; xs = np.linspace(.028, Ln/m-.028, nx); sag = -.026*np.sin(np.pi*np.linspace(0, 1, nx)); yo2 = T_+ov-.012+rg.normal()*.005; P = np.array([[base(y, x, h+g_) for x, g_ in zip(xs, sag)] for y, h in ((yo2+.004, -.052), (yo2, .006), (T_-.05, (yo2-T_+.05)*sl*.92))]); o = np.cross(P[1, 1]-P[1, 0], P[2, 0]-P[1, 0])[2]; tile.add(P.reshape(-1, 3), quads(3, nx, flip=o < 0), np.stack(np.meshgrid(xs*2, [0, .12, .5]), -1).reshape(-1, 2)+sk, col*rg.uniform(.7, .95))
        # 지붕마루까지 덮은 두툼한 눈 이불: 아랫선이 들쭉날쭉
        s = np.linspace(-.04 if w0 else 0, Ln+(.04 if w1 else 0), int(Ln/(.16 if ri < 2 else .23))+1); LIP = np.array([.082, .104, .072]); s = np.r_[-LIP[::-1] if w0 else [], s, Ln+LIP if w1 else []]; ns = len(s); lo = .060+.085*(.5+.5*gn2(s/.55+ri*3, np.full(ns, 2.), 83))+.055*gn2(s/.19, np.full(ns, ri*1.), 84); lo = np.clip(lo, .012, .2); thk = .082+.040*gn2(s/1.1+ri*7, np.full(ns, 5.), 85)+.014*gn2(s/.24, np.full(ns, 6.), 86); zt = top(s)+.030; q = at(s); yo = T_+ov
        prof = [(.80, 0., -.0), (1., .008, 0.), (1.05, .030, .30), (1.02, .060, .68), (.88, .078, .92), (.62, .098, 1.0), (.30, .125, 1.02), (.0, .135, 1.03), (-.85, .078, .92), (-1.0, .02, 0.)]; P = np.zeros((len(prof), ns, 3)); ends = np.ones(ns); nar = np.ones(ns)
        if w0: ends[:3] = [-.42, .30, .82]; nar[:3] = [.93, .965, .99]
        if w1: ends[-3:] = [.82, .30, -.42]; nar[-3:] = [.99, .965, .93]
        for i, (f, _, t) in enumerate(prof): y = np.broadcast_to(f*(yo-lo) if f > 0 else f*(yo-.05), (ns,))*nar; h = (yo-np.abs(y))*sl+.040-(.105 if i == 0 else 0)+thk*t*ends+(.012*gn2(s/.33, y/.2+9, 87) if t > .5 else 0); P[i, :, :2] = q+nn*y[:, None]; P[i, :, 2] = zt+h
        mi = ns//2; o = np.cross(P[5, mi+1]-P[5, mi], P[6, mi]-P[5, mi])[2]; snow.add(P.reshape(-1, 3), quads(len(prof), ns, flip=o < 0), np.stack(np.broadcast_arrays(s[None]*1.1+ri*.3, np.cumsum([0, .04, .03, .035, .05, .08, .1, .1, .25, .06])[:, None]*1.1), -1).reshape(-1, 2))
        for e, on in ((0, w0), (-1, w1)):       # 박공: 마구리의 돌쌓기가 기와 밑까지 이어져 올라간 세모꼴
            if not on: continue
            sg = -1 if e == 0 else 1; c = np.r_[at(0. if e == 0 else Ln)+d*sg*.049, float(top(np.array([0. if e == 0 else Ln]))[0])]; V = np.array([c+np.r_[nn*y, h_] for y, h_ in ((T_+ov-.03, .006), (T_+ov-.03, .026), (T_*.5, .020+(yo-T_*.5)*sl), (0, .022+yo*sl), (-T_*.5, .020+(yo-T_*.5)*sl), (-T_-ov+.03, .026), (-T_-ov+.03, .006))]); F_ = np.array([[0, k_, k_+1] for k_ in range(1, 6)]); n_ = np.cross(V[1]-V[0], V[3]-V[0]); yy = np.array([T_+ov-.03]*2+[T_*.5, 0, -T_*.5]+[-T_-ov+.03]*2); face.add(V, F_ if n_@np.r_[d*sg, 0] > 0 else F_[:, ::-1], np.c_[.31+(T_-yy)*.26, (V[:, 2]-GZ)/.95-.28], (.86, .82, .78))
        # 밑줄의 큰 받침돌(실제 요철)
        x = .1
        while x < Ln-.2:
            w = rg.uniform(.26, .56)
            if rg.random() < .62 and (ri != 2 or x > 3): c = at(x+w/2)+nn*(T_+.035); boulder(stone, (c[0], c[1], GZ+rg.uniform(.05, .13)), w, rg.uniform(.16, .24), rg.uniform(.24, .36), int(rg.integers(1, 999)), 10, 5, .8, np.array([.80, .77, .74])*rg.uniform(.7, 1.15), rot=math.atan2(d[1], d[0]))
            x += w+rg.uniform(0, .25)
    o = [face.build('gar_wall', M('gar_wall')), tile.build('gar_wall_tiles', M('gar_tile')), snow.build('gar_wall_snow', M('gar_snowcap')), stone.build('gar_wall_stones', M('gar_granite'))]; shade(o[1], 50); shade(o[3], 60)
    recolor(o[0], lambda P, N, c: c*(1-.30*np.exp(-((P[:, 2:3]-GZ-Hb)/.16)**2))*(1+.12*fb3(P/1.3, 3, 90)[:, None])); print('wall', {x.name: tris([x]) for x in o}, sum(tris([x]) for x in o)); return o

if __name__ == '__main__':
    which = sys.argv[1:] or ['lantern', 'jang', 'wall']
    for w in which: fresh(); save_part(w, globals()['build_'+w]())
