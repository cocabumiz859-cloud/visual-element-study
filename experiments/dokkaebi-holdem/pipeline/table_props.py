"""상 둘레의 소품: 나비촛대 · 주칠 소반(청자 병·잔·메밀묵 놋그릇) · 달항아리 · 청동 향로 · 도깨비방망이(새끼줄·금줄) · 방석.
모두 mm 로 짓고 메시로 넘길 때 m 로 바꾼다. 원점은 바닥 중심(방망이는 손잡이 끝)."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
import kit as K, layout as L
from table_art import cr, butterfly, curl, unit, resample, arclen, TAU
from table_body import weld
from table_geo import MM

UPZ = np.array([0, 0, 1.])


def smooth_profile(p, n=3, sharp=70):
    """꺾인 단면 점들의 모서리를 짧은 호로 굴린다(각이 완만한 점은 그대로 스플라인 취급)."""
    return np.asarray(p, float)


def turn(name, prof, segs, mat, U=(0., 1.), V=None, vscale=None, rot=0., angle=38):
    """물레(회전체): prof (r,z) mm 아래→위. V=(v0,v1) 이면 단면 길이를 그 구간에, vscale 이면 mm 당 v."""
    p = np.asarray(prof, float); t = np.linspace(0, TAU, segs+1)+rot; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; v = V[0]+(V[1]-V[0])*s/s[-1] if V else s*vscale
    P = np.stack([p[:, 0:1]*np.cos(t), p[:, 0:1]*np.sin(t), np.repeat(p[:, 1:2], segs+1, 1)], -1)*MM; uv = np.stack(np.broadcast_arrays(U[0]+(U[1]-U[0])*np.linspace(0, 1, segs+1), v[:, None]), -1); o = K.grid_surface(name, P, uv, mat=mat); fix_poles(o); K.shade(o, angle); return o


def fix_poles(o):
    """축 위로 모인 점의 찌그러진 면을 지운다."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.dissolve_degenerate(bm, dist=1e-6, edges=bm.edges[:]); bm.to_mesh(o.data); bm.free(); o.data.update()


def tube(name, path, r, mat, sides=8, uv=(1., 1.), uoff=0., cap=True, flat=1., up=(0, 0, 1)):
    """path (N,3) mm 를 따라가는 관. r: 수 또는 배열."""
    path = np.asarray(path, float); r = np.broadcast_to(np.asarray(r, float), (len(path),)); o = K.sweep(name, path*MM, K.circle(1., sides)*[1, flat], r*MM, mat, (uv[0]/TAU, uv[1]), cap=cap, up=up)
    if uoff:
        l = o.data.uv_layers[0].data; a = np.empty(len(l)*2, np.float32); l.foreach_get('uv', a); a[0::2] += uoff; l.foreach_set('uv', a)
    return o


def cr3(pts, n):
    p = np.asarray(pts, float); return K.catmull(p, n)


def xf(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    """제자리에서 변환을 정점에 적용(mm)."""
    from mathutils import Euler
    M = Matrix.Translation(Vector(loc)*MM)@Euler(rot).to_matrix().to_4x4()@Matrix.Diagonal((*scale, 1)); o.data.transform(M); o.data.update(); return o


def uv_xf(o, s=(1, 1), t=(0, 0)):
    l = o.data.uv_layers[0].data; a = np.empty(len(l)*2, np.float32); l.foreach_get('uv', a); a = a.reshape(-1, 2)*s+t; l.foreach_set('uv', a.astype(np.float32).ravel()); return o


# ───────────────────────── 나비촛대 ─────────────────────────
FLAME = (0., 0., 790.)          # 촛대 원점 기준 불꽃 중심(mm)
CS = [(0, 1), (66, 1), (72, 0), (77, 0), (80.5, 1.6), (82, 5), (81.4, 8.4), (78.6, 10.4), (74.5, 10.8), (73, 12.4), (71.5, 15.4), (66, 19), (55, 23.4), (44, 28), (34.5, 34), (27, 42), (21.6, 52), (18, 63), (16, 74), (15.4, 82), (17.6, 84.6), (20.6, 87.4), (21.6, 91), (20.6, 94.6), (17.4, 97.4), (13.6, 99.4), (12.2, 104), (11.4, 130), (11, 170), (11.4, 205),
      (13, 211), (15.4, 212.6), (16.4, 215.6), (15.2, 218.4), (13.6, 220), (15.6, 225), (21.6, 232), (26.4, 241), (28, 251), (26.4, 261), (21, 270.6), (15.4, 276), (13.4, 279.6), (15.6, 281.6), (16.2, 284.6), (14.8, 287.4), (11.8, 290), (10.6, 300), (10, 360), (9.8, 420), (10.2, 462), (12.6, 467), (15.8, 470), (16.8, 474), (15.8, 478), (12.6, 481), (10.2, 485), (9.6, 500), (9.4, 560), (9.8, 588), (13.4, 592), (15.4, 596), (14.6, 600.4), (17.4, 604), (26, 606.6), (38, 609.4), (48.4, 614.6), (53.4, 621.4), (55, 624), (54.6, 625.8), (53, 625.6), (50.6, 621.4), (45, 616.6), (36, 613.4), (24, 611.6), (16.4, 611.4), (14.6, 613), (14.2, 617), (14, 640), (15.8, 642.4), (16.2, 645), (15.2, 647.4), (12.4, 647.6), (11.6, 645), (11.6, 640)]


def butterfly_plate(mat, W=250.):
    """촛불 뒤에 서는 나비 반사판: 두 겹 날개를 앞으로 살짝 접은 놋쇠판. UV 는 정면 투영."""
    from table_tex import WING_UP as up, WING_LO as lo
    parts = []
    def solid(poly, y0, th, fold):
        cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = th/2; cu.bevel_depth = 1.5; cu.bevel_resolution = 0; cu.offset = -1.5; sp = cu.splines.new('POLY'); sp.points.add(len(poly)-1); sp.points.foreach_set('co', np.c_[poly, np.zeros(len(poly)), np.ones(len(poly))].astype(np.float32).ravel()); sp.use_cyclic_u = True; ob = K.link(bpy.data.objects.new('w', cu)); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob); o = K.link(bpy.data.objects.new('wing', me))
        me.materials.clear(); me.materials.append(mat); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); 
        bm.to_mesh(me); bm.free(); n = len(me.vertices); co = np.empty(n*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); x, y, z = co.T
        uvl = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); uv = np.stack([.5+x/270., .5+(y-6)/270.], -1)[vi]; uvl.data.foreach_set('uv', uv.astype(np.float32).ravel())
        d = y0+z-fold*np.abs(x)/125.; co2 = np.stack([x, d, y], -1); me.vertices.foreach_set('co', (co2*MM).astype(np.float32).ravel()); me.update(); return o
    for sx in (1, -1):
        for poly, y0, f in ((lo, 2.6, 13.), (up, 0., 22.)):
            q = resample(np.vstack([poly, poly[:1]]), n=46)[:-1]*[sx, 1]; q = q if sx > 0 else q[::-1]; parts.append(solid(q, y0, 1.2, f))
    return parts


def build_candlestick(mb, mw, mx):
    """촛대 하나: tab_brass 몸, tab_wing 나비 반사판, 밀랍 초. 앞(-Y)이 상을 본다."""
    body = [turn('cs', CS, 20, mb, (0, 2), vscale=1/150.)]
    # 반사판 받침: 기둥을 무는 고리에서 뒤로 휘어 올라간다
    arm = cr3([(0, 9, 556), (0, 26, 556), (0, 46, 566), (0, 57, 592), (0, 58.5, 640), (0, 58, 700), (0, 57.5, 900)], 14); body += [tube('arm', arm, 3.6, mb, 7, (.2, 3.)), turn('clip', [(10.4, 548), (13.6, 549), (14.6, 552), (14.6, 560), (13.6, 563), (10.4, 564)], 14, mb, (0, 1), vscale=1/150.)]
    knob = turn('kn', [(0, -7), (4, -6.4), (6.4, -3), (6.6, 1), (4.6, 5), (3.4, 8), (4.4, 11), (3.4, 15), (0, 18)], 10, mb, (0, .5), vscale=1/150.); body.append(xf(knob, (0, 58, 902)))
    plates = butterfly_plate(mw)
    for p in plates: xf(p, (0, 50, 806))
    # 나비 몸통과 더듬이
    bd = cr3([(0, 0, -44), (0, -1, -20), (0, -2, 0), (0, -2, 18), (0, -1, 34), (0, -.5, 43)], 16); rb = np.interp(np.linspace(0, 1, 16), [0, .15, .35, .52, .66, .78, .9, 1], [1.6, 4.4, 6., 4.6, 6.6, 5.6, 6.2, 2.4]); b = tube('bd', bd, rb, mw, 10, (.05, .5)); uv_xf(b, (1, .2), (.47, .4)); body.append(xf(b, (0, 47, 806)))
    for s in (1, -1): an = cr3([(0, 0, 40), (s*6, -4, 56), (s*17, -7, 76), (s*30, -8, 88), (s*37, -8, 86), (s*36, -8, 80), (s*32, -8, 82)], 14); body.append(xf(tube('an', an, np.linspace(1.7, 1.2, 14), mb, 5, (.1, 3.)), (0, 47, 806)))
    # 초: 녹아 흘러내린 어깨
    t = np.linspace(0, TAU, 19); rng = np.random.default_rng(3); prof = [(11.2, 641), (11.2, 690), (11.1, 730), (11.4, 741), (11.0, 746), (9.4, 747.4), (7.2, 745.2), (4, 743.6), (0, 743.2)]; P = np.array([[((r+(1.5 if 700 < z < 745 else .4)*max(0, math.sin(a*3+1)*math.sin(a*2))) *math.cos(a), (r+(1.5 if 700 < z < 745 else .4)*max(0, math.sin(a*3+1)*math.sin(a*2)))*math.sin(a), z+(2.4*math.sin(a+.7) if z > 735 and r > 5 else 0)) for a in t] for r, z in prof])*MM
    uv = np.stack(np.broadcast_arrays(np.linspace(.01, .24, 19), np.linspace(.76, .99, len(prof))[:, None]), -1); c = K.grid_surface('wax', P, uv, mat=mx); fix_poles(c); drip = tube('dr', cr3([(10.6, -3, 742), (12.2, -3.4, 728), (12.4, -3.5, 708), (12.3, -3.4, 694)], 8), [2.0, 2.3, 2.2, 2.9, 2.6, 2.7, 3.0, 1.2], mx, 6); uv_xf(drip, (0, 0), (.1, .85)); wk = tube('wk', cr3([(0, 0, 742), (.4, .2, 750), (1.4, .2, 757)], 5), [.9, .85, .8, .75, .4], mx, 5); uv_xf(wk, (0, 0), (.62, .62)); body += [c, drip, wk]
    for p in plates: weld(p); K.shade(p, 30)
    return K.join(body+plates, 'tab_candlestick')


# ───────────────────────── 소반 상차림 ─────────────────────────
def planar_uv(o, k, off=(0, 0), nz=.75):
    """위아래를 보는 면은 평면 UV(1/mm = k)로 바꾼다."""
    me = o.data; l = me.uv_layers[0].data
    for p in me.polygons:
        if abs(p.normal.z) > nz:
            for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; l[li].uv = (c.x/MM*k+off[0], c.y/MM*k+off[1])
    return o


def cell_uv(o, i, j, k=.0016, seed=0):
    """잔 재료 지도의 (i,j) 칸 안에 작은 물체의 UV 를 넣는다."""
    me = o.data; rng = np.random.default_rng(seed); c = np.array([(i+.5)/4, 1-(j+.5)/4])+rng.uniform(-.04, .04, 2); l = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices)*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]/MM
    uv = c+np.clip(np.stack([co[:, 0]+co[:, 2]*.6, co[:, 1]+co[:, 2]*.4], -1)*k, -.075, .075); l.data.foreach_set('uv', uv.astype(np.float32).ravel()); return o


CEL = [(38, 0), (39.6, 1.6), (39.8, 7), (43, 12), (54.5, 22.5), (67, 40), (75.4, 61), (78, 83), (75.6, 106), (67, 130), (53.5, 153), (39.5, 173), (28, 191), (20.4, 207), (16.2, 223), (14.8, 238), (16.2, 252), (21, 265.6), (28.6, 276), (34.6, 281.4), (36.2, 283.6), (35.4, 285.2), (33, 284.2), (26, 276.8), (18.4, 265), (13.2, 250), (11.8, 238), (12.2, 224), (0, 220)]
CUP = [(0, 2.4), (15, 2.4), (15.8, 0), (19, 0), (20, 1.4), (20.4, 4.4), (25, 9), (31.4, 18.6), (35.4, 30), (36.6, 36.4), (35.9, 37.8), (34.4, 37), (32.6, 30), (28, 19), (20, 11), (0, 8.6)]
BOWL = [(0, 3.4), (30, 3.4), (31, 0), (38, 0), (39.6, 1.8), (40, 7), (48, 11.6), (62, 24), (72, 42), (76.4, 59), (79.4, 63.4), (79.8, 65.6), (78.4, 67), (75.6, 66.4), (73.8, 61), (69.4, 43), (60, 27), (46, 16.4), (0, 13.4)]


def build_soban(mj, mc, mb, mx):
    """주칠 소반 하나에 청자 병·잔 둘·메밀묵 한 그릇. 재질별로 네 오브젝트를 돌려준다."""
    T = 240.; red = []; cel = []; br = []; mk = []; HR = math.radians
    top = turn('st', [(0, 229), (150, 229), (171, 230.4), (185, 232.6), (190.6, 236.4), (192.4, 241), (191.4, 246), (188.4, 248.6), (184.6, 248.4), (180.6, 245.4), (176, 241.4), (171, 240.1), (166, 240), (146, 240), (124, 240), (102, 240), (80, 240), (57, 240), (32, 240), (0, 240)], 44, mj, (0, 3), vscale=1/400.); planar_uv(top, 1/400., (.5, .5)); red.append(top)
    # 치마판: 물결 끝을 한 풍혈
    n = 96; t = np.linspace(0, TAU, n+1); ph = (t/TAU*8+.0) % 1; dp = 40-20*np.abs(np.sin(np.pi*ph))**.62+4*np.exp(-((ph-.5)/.07)**2); R_ = lambda r, z: np.stack([r*np.cos(t), r*np.sin(t), z], -1)*MM
    rows = [R_(152., np.full(n+1, 230.)), R_(153.5, 230-dp+2.2), R_(152, 230-dp), R_(146, 230-dp+.4), R_(145, np.full(n+1, 230.))]; uv = np.stack([np.stack([t/TAU*2.5, np.full(n+1, v)], -1) for v in (.1, .17, .176, .19, .27)]); red.append(K.shade(K.grid_surface('sa', np.array(rows), uv, mat=mj, flip=True), 40))
    # 다리와 족대
    for q in range(4):
        a = HR(45+90*q); path = cr3([(147, 0, 232), (160, 0, 212), (166, 0, 186), (160, 0, 148), (149, 0, 108), (142.6, 0, 70), (146, 0, 38), (158, 0, 17), (171, 0, 9.5), (177, 0, 10.5)], 18); pr = np.array([[-1, -.62], [-.62, -1], [.62, -1], [1, -.62], [1, .30], [.45, .78], [0, 1.0], [-.45, .78], [-1, .30]])[::-1]*[11.5, 8.5]
        o = K.sweep('sl', path*MM, pr*MM, np.interp(np.linspace(0, 1, 18), [0, .16, .35, .62, .8, .93, 1], [1.55, 1.5, 1.2, .84, .86, 1.16, .8]), mj, (4, 2.6), up=(0, 1, 0)); red.append(xf(K.shade(o, 45), rot=(0, 0, a)))
    ring = turn('sr', [(149, 0), (149, 6.6), (150.6, 8.8), (153, 9.6), (164, 9.6), (166.6, 8.6), (168, 6.4), (168, 1), (167, 0)][::1], 48, mj, (0, 3), vscale=1/400.); K.mesh; flip_n(ring); red.append(ring)
    # 청자 병과 잔
    b = turn('cb', CEL, 36, mc, (0, 1), vscale=1/380.); cel.append(xf(b, (-80, 70, T), (0, 0, 1.15)))
    for i, (x, y) in enumerate(((-26, -96), (-98, -58))): c = turn('cc', CUP, 22, mc, (.1+.4*i, .5+.4*i), (.70, .86)); cel.append(xf(c, (x, y, T))); d = turn('mk', [(33.0, 31.2), (32.4, 31.5), (0, 31.5)] if i == 0 else [(30.2, 24.2), (29.6, 24.5), (0, 24.5)], 20, mx, (0, 1), (0, 1)); cell_uv(d, 3, 0, .001); mk.append(xf(d, (x, y, T)))
    # 놋그릇과 메밀묵
    B = np.array([62., -2., T]); br.append(xf(turn('bw', BOWL, 34, mb, (0, 1), vscale=1/150.), B))
    rng = np.random.default_rng(7); blk = [(-34, -20, 44, .2, 0), (4, -38, 43, 1.2, 0), (36, -12, 44, 2.0, 0), (30, 28, 45, .6, 0), (-10, 34, 44, 2.7, 0), (-42, 14, 45, 1.5, 0), (-2, -4, 46, .5, 0), (-20, -14, 61, .9, .10), (18, -20, 61, 2.2, -.08), (17, 17, 62, .1, .08), (-17, 18, 61, 1.9, -.1), (0, 0, 77, .75, .05)]
    for i, (x, y, z, r, tl) in enumerate(blk): o = K.rounded_box('mu', 43*MM, 25*MM, 16*MM, 2.6*MM, 2, mx); cell_uv(o, 1, 0, .0021, i); mk.append(xf(o, B+[x, y, z], (tl, rng.uniform(-.1, .1), r)))
    top_z = lambda x, y: 86. if math.hypot(x, y) < 17 else (71 if math.hypot(x, y) < 40 else 54)
    for i in range(16):
        a, r = rng.random()*TAU, rng.uniform(0, 38); x, y = r*math.cos(a), r*math.sin(a); z = top_z(x, y); L_ = rng.uniform(13, 24); q = cr3([(-L_/2, 0, -1.5), (-L_/5, rng.normal(0, 2), 1.2), (L_/5, rng.normal(0, 2), 1.4), (L_/2, 0, rng.uniform(-3, 1))], 6); o = K.sweep('gm', q*MM, np.array([[-1.5, 0], [0, .28], [1.5, 0], [0, -.28]])*MM, None, mx, cap=False); cell_uv(o, 2, 0, .001, i); mk.append(xf(o, B+[x, y, z], (0, 0, rng.random()*TAU)))
    for i in range(9):
        a, r = rng.random()*TAU, rng.uniform(0, 26); x, y = r*math.cos(a), r*math.sin(a); L_ = rng.uniform(12, 20); q = cr3([(-L_/2, 0, -1), (-L_/6, rng.normal(0, 3), 2.4), (L_/6, rng.normal(0, 3), 2.2), (L_/2, 0, -1)], 7); o = tube('gc', q, .62, mx, 4, cap=False); cell_uv(o, 0, 1, .001, i); mk.append(xf(o, B+[x, y, top_z(x, y)+1], (0, 0, rng.random()*TAU)))
    for i in range(26):
        a, r = rng.random()*TAU, rng.uniform(0, 44); x, y = r*math.cos(a), r*math.sin(a); o = turn('ss', [(0, -1.7), (.95, -.5), (.8, .8), (0, 1.9)], 5, mx, (0, .1), (0, .1)); cell_uv(o, 1, 1, .001, i); mk.append(xf(o, B+[x, y, top_z(x, y)+.9], (1.4, rng.random()*3, rng.random()*TAU)))
    # 놋수저
    sp = cr3([(-96, 0, 5.2), (-60, 0, 6.6), (0, 0, 6.2), (50, 0, 3.2), (66, 0, 2.6)], 12); h = K.sweep('sh', sp*MM, np.array([[-1, -.35], [1, -.35], [1, .35], [-1, .35]])[::-1]*3.0*MM, np.interp(np.linspace(0, 1, 12), [0, .1, .6, 1], [1.25, 1.1, .8, .8]), mb, (6, 6)); g = np.linspace(0, TAU, 17); rr = [0, .45, .78, .96, 1.0, 1.02]; hz = [-3.2, -2.6, -1.0, 1.1, 1.7, .9]; Pq = np.array([[(84+24*r*math.cos(a), 17.5*r*math.sin(a), 4.4+z+ (0)) for a in g] for r, z in zip(rr, hz)])*MM; bw = K.grid_surface('sb', Pq, np.stack(np.broadcast_arrays(np.linspace(0, .4, 17), np.array(rr)[:, None]*.2), -1), mat=mb); fix_poles(bw); m = bw.modifiers.new('s', 'SOLIDIFY'); m.thickness = 1.1*MM; m.offset = -1; K.apply_mods(bw)
    for o in (h, bw): br.append(xf(o, (62, -101, T), (0, 0, .50)))
    for i in (0, 1): c = tube('cp', cr3([(-100, 0, 3), (0, 0, 3), (100, 0, 3)], 4), [2.3, 2.3, 2.0, 1.4], mb, 6, (.2, 4)); br.append(xf(c, (74+5*i, -121-6*i, T), (0, 0, .50+.02*i)))
    return [K.join(red, 'tab_soban'), K.join(cel, 'tab_celadon'), K.join(br, 'tab_bowl'), K.join(mk, 'tab_muk')]


def flip_n(o):
    me = o.data; me.flip_normals(); me.update(); return o


# ───────────────────────── 달항아리 ─────────────────────────
def build_moonjar(mp):
    """위아래 반구를 이어 붙인 백자. 살짝 기운 어깨가 사람 손을 말해 준다."""
    body = cr(np.array([(82, 12), (92, 18.6), (130, 45), (168, 87), (193, 137), (203.4, 184), (204.6, 211), (200.6, 243), (187, 290), (163, 331), (131, 363), (106, 378)], float), 33); prof = np.vstack([[(80, 0), (82.2, 1.6), (82.4, 7)], body, [(98.4, 382), (95.4, 386), (94.6, 392), (95, 399), (94, 402.4), (91, 403.8), (88.4, 402.4), (87.4, 398), (87.6, 389), (92, 381), (104, 371), (128, 352), (152, 322), (160, 288), (120, 262), (0, 256)]])
    o = turn('mj', prof, 56, mp, (0, 1), (0, 1)); me = o.data; n = len(me.vertices); co = np.empty(n*3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)/MM; th = np.arctan2(co[:, 1], co[:, 0]); z = co[:, 2]; r = np.hypot(co[:, 0], co[:, 1]); b = np.sin(np.clip(z/400, 0, 1)*math.pi); k = 1+b*(.010*np.sin(th+1.1)+.006*np.sin(2*th+.4))+.0035*b*np.sin(3*th+z/60); lift = 2.6*np.sin(th+2.4)*np.clip((z-240)/160, 0, 1); co[:, 0] = np.cos(th)*r*k; co[:, 1] = np.sin(th)*r*k; co[:, 2] += lift; me.vertices.foreach_set('co', (co*MM).astype(np.float32).ravel()); me.update(); o.name = 'tab_moonjar'; o.data.name = 'tab_moonjar'; K.shade(o, 40); return o


# ───────────────────────── 향로 ─────────────────────────
SMOKE = (0., 0., 236.)
def build_burner(mz):
    """청동 세발 향로: 운기문 띠, 고리 귀, 투각 뚜껑에 연봉 꼭지."""
    MMW = 460.; HR = math.radians
    bp = [(0, 62), (40, 63.4), (66, 73.6), (82, 90), (91, 113), (90.6, 133), (82, 147), (74, 153), (71.6, 158), (71.6, 166), (76, 171.6), (88, 174), (93, 175.6), (94.6, 178.4), (93.4, 181), (89, 182), (85, 181), (84, 176)]; lid = [(84.6, 180), (90.4, 181), (92, 184), (90.8, 187.4), (88, 190), (86.4, 196), (80, 211), (68, 224.6), (52, 234.6), (38, 240), (28.4, 243), (26, 246), (27.4, 249), (25.4, 252), (18, 254), (13, 257), (12, 261)]; fin = [(12, 260), (17, 263), (23.4, 270), (25.6, 279), (24, 289), (18.6, 299.6), (11, 308), (4.4, 315), (0, 318.4)]
    P = [turn('bb', bp, 40, mz, (0, 1), vscale=1/MMW), uv_xf(turn('bl', lid, 40, mz, (0, 1), vscale=1/MMW), (1, 1), (0, 235/MMW))]
    # 연봉 꼭지: 꽃잎 골
    f = turn('bf', cr(np.array(fin, float), 14), 24, mz, (0, .6), (.093, .150)); me = f.data; co = np.array([v.co for v in me.vertices]); th = np.arctan2(co[:, 1], co[:, 0]); k = 1+.09*np.abs(np.sin(th*3))-.03; co[:, 0] *= k; co[:, 1] *= k; me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.update(); P.append(f)
    for s in (1, -1):      # 고리 귀
        q = cr3([(s*82, -21, 174), (s*88, -23, 192), (s*96, -23.5, 214), (s*102, -19, 232), (s*104.5, 0, 240), (s*102, 19, 232), (s*96, 23.5, 214), (s*88, 23, 192), (s*82, 21, 174)], 20); P.append(tube('be', q, np.interp(np.linspace(0, 1, 20), [0, .3, .5, .7, 1], [6.6, 5.2, 6.4, 5.2, 6.6]), mz, 8, (.1, .6), .1))
    for i in range(3):      # 짐승 다리
        a = HR(90+120*i); q = cr3([(54, 0, 92), (76, 0, 82), (92, 0, 64), (93, 0, 44), (84.6, 0, 26), (84, 0, 13), (94, 0, 6.4), (103, 0, 6.8)], 16); r = np.interp(np.linspace(0, 1, 16), [0, .2, .38, .55, .72, .84, .93, 1], [12, 20, 19, 12.4, 9.4, 10.8, 11.4, 5.4]); o = tube('bg', q, r, mz, 10, (.15, 1.2), .3, up=(0, 1, 0)); z = o.data.vertices
        for v in z: v.co.z = max(v.co.z, 0)
        P.append(xf(o, rot=(0, 0, a)))
    o = K.join(P, 'tab_burner'); K.shade(o, 42); return o


# ───────────────────────── 도깨비방망이 ─────────────────────────
CLUB_L = 780.
def build_club(mw):
    """옹이 진 통나무 방망이. 쇠 돌기는 일본 오니의 것이라 쓰지 않는다: 새끼줄을 감고, 머리에는 한지 조각을 끼운 금줄을 두른다.
    원점 = 손잡이 끝(바닥에 닿는 곳), +Z 로 머리."""
    rng = np.random.default_rng(21); pf = cr(np.array([(0, 0), (15, .6), (24, 5), (27.5, 14), (25, 24), (20.4, 33), (19, 60), (19.4, 130), (20.6, 200), (24, 260), (31, 330), (41, 410), (51.6, 490), (59.4, 570), (62.4, 640), (59, 700), (48, 742), (31, 768), (12, 779), (0, 780)], float), 57); seg = 26; t = np.linspace(0, TAU, seg+1); Pp = np.stack([pf[:, 0:1]*np.cos(t), pf[:, 0:1]*np.sin(t), np.repeat(pf[:, 1:2], seg+1, 1)], -1)
    z = Pp[..., 2]; hd = K.smooth(190, 420, z); kn = [(rng.random()*TAU, rng.uniform(250, 745), rng.uniform(17, 34), rng.uniform(8, 21)) for _ in range(30)]; bump = np.zeros_like(z); r0 = np.hypot(Pp[..., 0], Pp[..., 1])
    for a, zz, w, h in kn: d = (t[None]-a+np.pi) % TAU-np.pi; bump += h*np.exp(-((d*np.maximum(r0, 24))**2+((z-zz)*.8)**2)/w**2)
    bump += (4.6*np.sin(2*t[None]+z/82)+3.0*np.sin(3*t[None]-z/60+1)+1.8*np.sin(5*t[None]+z/40))*hd; bump -= 9*np.exp(-((z-455-14*np.sin(t[None]+.6))/26)**2)*hd; r = r0+bump*np.clip(r0/20, 0, 1)*K.smooth(170, 300, z); bend = 9*np.sin(z/CLUB_L*math.pi*1.1)+K.smooth(260, 780, z)*14*np.sin(z/150.); Q = np.stack([r*np.cos(t)+bend, r*np.sin(t), z], -1); uv = np.stack(np.broadcast_arrays(t/TAU*.75, pf[:, 1:2]/CLUB_L*.998+.001), -1); body = K.grid_surface('cw', Q*MM, uv, mat=mw); fix_poles(body); K.shade(body, 60); parts = [body]
    # 가죽끈 감은 손잡이
    s = np.linspace(40, 190, 9); gr = turn('cg', np.vstack([[(19, 38)], np.c_[np.interp(s, [40, 190], [22.6, 24.4]), s], [(20.6, 192.4)]]), 18, mw, (.876, .999), (0, 1.0)); parts.append(xf(gr, (0, 0, 0)))
    for v in gr.data.vertices: v.co.x += 9*MM*math.sin(v.co.z/MM/CLUB_L*math.pi*1.1)
    zs = pf[:, 1]
    def skin(a, zz, out):
        """나무 겉의 점: 둘레각 a, 높이 zz 에서 바깥으로 out mm."""
        fi = np.interp(zz, zs, np.arange(len(zs))); i0 = int(min(fi, len(zs)-2)); f = fi-i0; tj = (a % TAU)/TAU*seg; j0 = int(tj) % seg; g = tj-int(tj); p = (Q[i0, j0]*(1-g)+Q[i0, j0+1]*g)*(1-f)+(Q[i0+1, j0]*(1-g)+Q[i0+1, j0+1]*g)*f; c = Q[i0, :-1].mean(0)*(1-f)+Q[i0+1, :-1].mean(0)*f; d = p-c; d[2] = 0; return p+d/np.linalg.norm(d)*out, d/np.linalg.norm(d)
    ROPE = dict(sides=7, uv=(.108, 2.84), uoff=.7505)
    def coil(z0, turns, r, a0, tilt=0., pitch=None):
        """새끼줄 똬리: 겉을 따라 감긴다. tilt: 비스듬히 걸친 정도(mm)."""
        n = int(turns*20)+1; A = a0+np.linspace(0, turns*TAU, n); pit = pitch or r*1.86; pth = [skin(a, z0+pit*(a-a0)/TAU+tilt*math.sin(a), r*.72)[0] for a in A]; parts.append(tube('cn', np.array(pth), r, mw, **ROPE)); return np.array(pth)
    def tail(p0, a, L_, r, sw):
        """풀어진 끝: 나무 겉에서 떠올라 제 무게로 늘어진다. 방망이가 기대 선 각도를 되돌려 땅 쪽으로 드리운다."""
        out = np.array([math.cos(a), math.sin(a), 0]); dn = np.array([-math.sin(math.radians(-26.5)), -.03, -math.cos(math.radians(26.5))]); q = [p0, p0+out*9+dn*8, p0+out*13+dn*(L_*.45)+np.array([sw*.4, 0, 0]), p0+out*10+dn*L_+np.array([sw, 0, 0])]; parts.append(tube('ct', cr3(q, 9), np.linspace(r, r*.72, 9), mw, **ROPE)); return q[-1], dn
    f_ = -math.pi/2      # 나그네 쪽
    coil(30, 1.9, 4.6, .4); coil(188, 2.1, 4.6, 1.1); c1 = coil(300, 4.6, 6.4, f_-.35)
    for da, ln, sw in ((-.30, 118, -9), (.22, 92, 12)): tail(skin(f_+da, 328, 6)[0], f_+da, ln, 5.2, sw)
    kp, kd = skin(f_-.05, 328, 10); parts.append(tube('ck', cr3([kp+np.array([-15, 0, 7]), kp+kd*7+np.array([-3, 0, 2]), kp+kd*7+np.array([4, 0, -3]), kp+np.array([15, 0, -8])], 9), 6.6, mw, **ROPE))
    g1 = coil(566, 2.05, 5.6, f_+.9, tilt=20)
    for m, (da, ln, tw) in enumerate(((-.95, 78, .3), (-.38, 96, -.25), (.20, 84, .2), (.78, 92, -.3), (1.9, 80, .2), (3.3, 86, -.2))):      # 금줄에 끼운 한지 조각
        a = f_+da; p, d = skin(a, 566+20*math.sin(a)+4, 9); side = np.array([-d[1], d[0], 0]); dn = np.array([math.sin(math.radians(26.5)), 0, -math.cos(math.radians(26.5))]); rows = []
        for u in np.linspace(0, 1, 6):
            c = p+d*(4+10*math.sin(u*2.6))+dn*(ln*u-7); w = 8.4*(1-.1*u); t_ = side*math.cos(tw*u*3)+d*math.sin(tw*u*3); rows.append([c-t_*w, c+t_*w])
        G_ = np.array(rows); uv_ = np.stack(np.broadcast_arrays(np.array([[.8648, .8722]]), np.linspace(.1, .9, 6)[:, None]), -1); parts.append(K.grid_surface('cp', G_*MM, uv_, mat=mw)); parts.append(K.grid_surface('cp2', G_[:, ::-1]*MM-np.array([d*.35*MM]), uv_, mat=mw))
    return K.join(parts, 'tab_club')


# ───────────────────────── 방석 ─────────────────────────
CUSH = .825      # 아틀라스에서 방석 윗면이 차지하는 폭
def build_cushion(mu):
    """누비 비단 방석: 꺼진 가운데, 꼰 끈 두름, 네 귀 술."""
    A = 370.; g = np.r_[0, .13, .27, .41, .54, .65, .74, .815, .872, .915, .948, .973, .990, 1.]; g = np.r_[-g[::-1][:-1], g]; U, V = np.meshgrid(g, g); rng = np.random.default_rng(2); nf = lambda sd: K.perlin(256, 256, 11, 11, sd); N1, N2 = nf(5), nf(6)
    e = np.sqrt(np.clip(1-np.abs(U)**3.6, 0, 1)*np.clip(1-np.abs(V)**3.6, 0, 1)); X = A*U*(1-.040*(1-V**2)*np.abs(U)**3); Y = A*V*(1-.040*(1-U**2)*np.abs(V)**3); zs = 40-24*(np.abs(U*V))**5; sm = lambda N, a, b: N[((a*.5+.5)*254).astype(int), ((b*.5+.5)*254).astype(int)]
    wr = 3.4*np.exp(-(1-np.abs(U))/.13)*sm(N1, V, np.abs(U)*.12)*2.2+3.4*np.exp(-(1-np.abs(V))/.13)*sm(N2, U, np.abs(V)*.12)*2.2; r2 = (X**2+(Y*1.05)**2); sink = 40*np.exp(-r2/(2*150**2))
    ztop = zs+66*e**.72-sink*e+wr*np.clip(e*2.2, 0, 1); zbot = np.maximum(zs-64*e**.62, 1.2)
    uv = np.stack([(U*.5+.5)*CUSH, 1-(1-(V*.5+.5))*CUSH], -1); P = [K.grid_surface('kt', np.stack([X, Y, ztop], -1)*MM, uv, mat=mu)]
    k = np.r_[0, 4, 8, 11, 13, 15, 18, 22, 26]; bv = np.stack([.03+.10*(U*.5+.5)[np.ix_(k, k)]*CUSH*0+(U*.5+.5)[np.ix_(k, k)]*CUSH, uv[np.ix_(k, k)][..., 1]], -1); full = np.arange(27); bi = np.r_[0, 1, 2, 3, 5, 8, 13, 18, 21, 23, 24, 25, 26]
    # 아랫면은 가장자리 줄이 윗면과 같은 점을 쓰도록 바깥 둘레를 그대로 둔다
    P.append(K.grid_surface('kb', np.stack([X, Y, zbot], -1)*MM, uv, mat=mu, flip=True))
    # 두름끈
    i = np.arange(26); per = np.concatenate([np.stack([X[0, i], Y[0, i], zs[0, i]], -1), np.stack([X[i, 26], Y[i, 26], zs[i, 26]], -1), np.stack([X[26, 26-i], Y[26, 26-i], zs[26, 26-i]], -1), np.stack([X[26-i, 0], Y[26-i, 0], zs[26-i, 0]], -1)]); per = np.vstack([per, per[:1]]); q = np.stack([np.interp(np.linspace(0, 1, 129), np.linspace(0, 1, len(per)), per[:, j]) for j in range(3)], -1); L_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; T_ = np.roll(q[:-1], -1, 0)-np.roll(q[:-1], 1, 0); T_ = np.vstack([T_, T_[:1]]); T_ /= np.linalg.norm(T_, axis=1, keepdims=True); nx = np.cross(T_, UPZ); nx /= np.linalg.norm(nx, axis=1, keepdims=True); up = np.cross(nx, T_); h = np.linspace(0, TAU, 9); tubeP = q[None]+(nx[None]*np.cos(h)[:, None, None]+up[None]*np.sin(h)[:, None, None])*7.4; tubeP[..., 2] = np.maximum(tubeP[..., 2], .6); uvp = np.stack(np.broadcast_arrays(CUSH+.012+.05*(h/TAU)[:, None], L_[None]/220.), -1); P.append(K.grid_surface('kp', tubeP*MM, uvp, mat=mu, flip=True))
    # 귀 술: 매듭 둘과 실타래
    for k_ in range(4):
        a = math.pi/4+k_*math.pi/2; c = np.array([math.cos(a), math.sin(a), 0]); base = c*A*math.sqrt(2)*.995+[0, 0, 16]; j = np.random.default_rng(k_).normal(0, .14); d = np.array([math.cos(a+j), math.sin(a+j), 0]); parts = []
        cord = cr3([base-c*6, base+c*10+[0, 0, 2], base+d*22+[0, 0, -2]], 6); parts.append(uv_xf(tube('tc', cord, 3.4, mu, 6), (0, 0), (CUSH+.03, .3)))
        def lie(prof, segs, at, uvr, fl=1.):
            o = turn('tl', prof, segs, mu, *uvr); M = Matrix.Translation(Vector(at)*MM)@Vector((d[0], d[1], -.03)).to_track_quat('Z', 'Y').to_matrix().to_4x4(); o.data.transform(Matrix.Diagonal((1, 1, 1, 1))); o.data.transform(M)
            for v in o.data.vertices: v.co.z = max(.0006, at[2]*MM+(v.co.z-at[2]*MM)*fl)
            return o
        kx = base+d*28+[0, 0, -3]; parts.append(lie([(0, -9), (6, -8), (9.6, -4), (10.4, 0), (9.6, 4), (6, 8), (0, 9)], 10, kx, ((CUSH+.012, CUSH+.062), (0, .2)))); hx = kx+d*12; parts.append(lie([(4, -4), (8.4, -2.4), (9.6, 2), (9.4, 8), (8, 12), (8.6, 14)], 10, hx, ((CUSH+.012, CUSH+.062), (.3, .42)), .9)); sx = hx+d*12
        sk = lie([(7.4, 0), (9.6, 8), (12, 26), (14.6, 48), (17, 68), (18.6, 82), (15, 84), (0, 80)], 16, sx, ((CUSH+.075, .998), (.02, .98)), .62); parts.append(sk); P += parts
    o = K.join(P, 'tab_cushion'); weld(o, 2e-5); K.shade(o, 60); return o


# ───────────────────────── 미리보기 배치 ─────────────────────────
def studio(what, M):
    if what == 'candle': o = build_candlestick(M('brass'), M('wing'), M('misc')); return [o], ((-.55, -1.45, .80), (0, 0, .47), 38)
    if what == 'wing': o = build_candlestick(M('brass'), M('wing'), M('misc')); return [o], ((-.16, -.62, .86), (0, .02, .80), 30)
    if what == 'soban': return build_soban(M('juchil'), M('celadon'), M('brass'), M('misc')), ((-.20, -.98, .74), (0, 0, .27), 34)
    if what == 'muk': return build_soban(M('juchil'), M('celadon'), M('brass'), M('misc')), ((.10, -.42, .54), (.0, .0, .29), 34)
    if what == 'moonjar': return [build_moonjar(M('porcelain'))], ((-.3, -1.35, .56), (0, 0, .20), 25)
    if what == 'burner': return [build_burner(M('bronze'))], ((-.25, -.95, .42), (0, 0, .155), 25)
    if what == 'club': o = build_club(M('club')); o.location = (-.12, 0, .0); o.rotation_euler = (0, math.radians(17), 0); return [o], ((-.4, -1.9, .75), (0, 0, .38), 28)
    if what == 'cushion': return [build_cushion(M('cushion'))], ((-.62, -1.35, .72), (0, 0, .03), 34)
    raise KeyError(what)
