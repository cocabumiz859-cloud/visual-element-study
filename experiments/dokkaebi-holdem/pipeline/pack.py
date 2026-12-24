"""자체 메시 포맷: 양자화 → 바이트 평면별 델타 → 회색 PNG(픽셀 하나가 바이트 하나). 그림이라 어느 웹 호스팅에서든 그대로 전달되고, 브라우저는 DecompressionStream 으로 풀어 WASM 이 필요 없다.
머리말: 'DKP1' + JSON 길이(u32) + JSON. 메시마다 pos(u16×3) nrm(i8×3) uv(u16×2) 그리고 있으면 col(u8×4) la/lb/lc(u8×3) idx(u32 → 지그재그 델타 4바이트 평면)"""
from kit import *
import ctypes, struct, zlib

def corner_arrays(o, ints=()):
    """평가된 메시 → 재질별 {mat, pos, nrm, uv, col, la, lb, lc, idx}. 좌표는 three.js(Y-up)."""
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); nl = len(me.loops); nv = len(me.vertices)
    if not nt: return []
    g = lambda c, a, n, t=np.float32: (lambda b: (c.foreach_get(a, b), b)[1])(np.empty(n, t))
    tl = g(me.loop_triangles, 'loops', nt*3, np.int32).reshape(-1, 3); tm = g(me.loop_triangles, 'material_index', nt, np.int32); vi = g(me.loops, 'vertex_index', nl, np.int32); co = g(me.vertices, 'co', nv*3).reshape(-1, 3)
    M = np.array(o.matrix_world); co = co@M[:3, :3].T+M[:3, 3]; co = np.stack([co[:, 0], co[:, 2], -co[:, 1]], -1); cn = g(me.corner_normals, 'vector', nl*3).reshape(-1, 3); Ni = np.linalg.inv(M[:3, :3]).T; cn = cn@Ni.T; cn /= np.linalg.norm(cn, axis=1, keepdims=True)+1e-12; cn = np.stack([cn[:, 0], cn[:, 2], -cn[:, 1]], -1)
    uvl = me.uv_layers.get('UVMap') or (me.uv_layers[0] if me.uv_layers else None); uv = g(uvl.data, 'uv', nl*2).reshape(-1, 2) if uvl else np.zeros((nl, 2), np.float32); uv = np.stack([uv[:, 0], 1-uv[:, 1]], -1)   # 이미지 위쪽이 v=0
    def attr(name):
        a = me.color_attributes.get(name)
        if a is None: return None
        c = g(a.data, 'color', len(a.data)*4).reshape(-1, 4); return c[vi] if a.domain == 'POINT' else c
    ex = {k: attr(n) for k, n in dict(col='Color', la='LA', lb='LB', lc='LC').items()}; flip = np.linalg.det(M[:3, :3]) < 0; out = []; ex.update({n: g(me.attributes[n].data, 'value', nv, np.int32)[vi] for n in ints})
    for m in np.unique(tm):
        L_ = tl[tm == m]; L_ = L_[:, ::-1] if flip else L_; f = L_.ravel(); mat = o.material_slots[m].material if m < len(o.material_slots) else None
        d = dict(mat=mat.name if mat else 'none', name=o.name, pos=co[vi[f]], nrm=cn[f], uv=uv[f], idx=np.arange(len(f))); d.update({k: v[f] for k, v in ex.items() if v is not None}); d['tint'] = bool(mat and json.loads(mat.get('params', '{}')).get('vc')); out.append(d)
    return out

def merge(ds, name=None):
    """같은 재질의 조각들을 한 메시로."""
    keys = ['pos', 'nrm', 'uv', 'col', 'la', 'lb', 'lc']; r = dict(mat=ds[0]['mat'], name=name or ds[0]['name'], tint=ds[0].get('tint')); o = 0; I = []
    for d in ds: I.append(d['idx']+o); o += len(d['pos'])
    r['idx'] = np.concatenate(I)
    for k in keys:
        if any(k in d for d in ds): w = {'pos': 3, 'nrm': 3, 'uv': 2}.get(k, 4); r[k] = np.concatenate([d.get(k, np.ones((len(d['pos']), w), np.float32)) for d in ds])
    return r

def simplify(tri, q, ex, ue, err, light, bend):
    """삼각형 줄이기. 모양 err(m), 빛 light(0~1, 화면에 담기는 sqrt 값), 법선 bend(라디안) 만큼도 달라지지 않는 곳만 합친다. 정점은 그대로 쓰므로 색인만 돌려준다."""
    import meshoptimizer as mo
    P = (q['pos'].astype(np.float32)/65535*ex).astype(np.float32); at, w = [q['nrm'].astype(np.float32)/127], [err/bend]*3
    uv = q['uv'].astype(np.float32)/65535*ue; e = tri[:, [0, 1]]; du = np.linalg.norm(uv[e[:, 0]]-uv[e[:, 1]], axis=1); dp = np.linalg.norm(P[e[:, 0]]-P[e[:, 1]], axis=1); ok = du > 1e-6; k = float(np.median(dp[ok]/du[ok])) if ok.any() else 0.; at.append(uv); w += [k*.5]*2   # 결이 밀리는 거리는 모양 오차의 두 배까지
    for n, t in (('la', light), ('lb', light*1.3), ('lc', light*1.6), ('col', light*2)):
        if n in q: at.append(q[n].astype(np.float32)[:, :3]/255); w += [err/t]*3
    A = np.ascontiguousarray(np.concatenate(at, 1).astype(np.float32)); I = np.ascontiguousarray(tri.astype(np.uint32).ravel()); out = np.empty_like(I)
    P = np.ascontiguousarray(P); W = np.array(w, np.float32); f = mo.simplifier.lib.meshopt_simplifyWithAttributes; z, u = ctypes.c_size_t, ctypes.c_void_p   # 묶음 라이브러리에 인자 형식이 빠져 있어 직접 적어 준다
    f.argtypes = [u, u, z, u, z, z, u, z, u, z, u, z, ctypes.c_float, ctypes.c_uint, u]; f.restype = z
    n = f(out.ctypes.data, I.ctypes.data, len(I), P.ctypes.data, len(P), 12, A.ctypes.data, A.shape[1]*4, W.ctypes.data, len(W), None, 0, err, mo.SIMPLIFY_ERROR_ABSOLUTE, None); return out[:n].reshape(-1, 3).astype(np.int64)

def cached(tri, nv):
    """정점 캐시에 맞춘 순서."""
    import meshoptimizer as mo
    I = np.ascontiguousarray(tri.astype(np.uint32).ravel()); out = np.empty_like(I); mo.optimize_vertex_cache(out, I, len(I), nv); return out.reshape(-1, 3).astype(np.int64)

def strand_lod(tri, q):
    """털의 가벼운 색인: 올마다 뿌리 두 점과 끝점을 잇는 삼각형 하나. 올이 아닌 조각(속털 바탕, 귀)은 그대로 둔다. uv 의 v 에 올의 자리가 담겨 있다(뿌리 65535, 끝 0)."""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n = len(q['pos']); e = tri[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); _, c = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False); big = np.bincount(c[tri[:, 0]], minlength=c.max()+1) > 8; v = q['uv'][:, 1]; I = np.arange(n); s = ~big[c]; I = I[s]
    ro, ti = I[v[I] == 65535], I[v[I] == 0]; m = c.max()+1; ok = (np.bincount(c[ro], minlength=m) == 2) & (np.bincount(c[ti], minlength=m) == 1); ro, ti = ro[ok[c[ro]]], ti[ok[c[ti]]]; ro = ro[np.argsort(c[ro], kind='stable')].reshape(-1, 2); ti = ti[np.argsort(c[ti], kind='stable')]
    return np.concatenate([tri[big[c[tri[:, 0]]]], np.concatenate([ro, ti[:, None]], 1)])

def quantize(d, lm_scale=None, err=0, lod=0):
    """lm_scale: (la, lb, lc) 최댓값. 라이트는 sqrt(L/scale) 로 담는다. err: 이만큼(m)은 달라도 되는 경량화, lod: 거울·저사양용 색인의 허용 오차(m)."""
    p = d['pos']; lo, hi = p.min(0), p.max(0); ex = np.maximum(hi-lo, 1e-6); q = {'pos': np.rint((p-lo)/ex*65535).astype(np.uint16)}; n = d['nrm']; uv = d['uv']; ul, uh = uv.min(0), uv.max(0); ue = np.maximum(uh-ul, 1e-6)
    q['nrm'] = np.clip(np.rint(n*127), -127, 127).astype(np.int8); q['uv'] = np.rint((uv-ul)/ue*65535).astype(np.uint16)
    if 'col' in d: c = np.clip(d['col'][:, :4], 0, 1); q['col'] = np.rint((np.sqrt(c) if d.get('tint') else c)*255).astype(np.uint8)   # 색조는 sqrt 로 담아 어두운 쪽을 살린다
    for i, k in enumerate(('la', 'lb', 'lc')):
        if k in d: q[k] = np.clip(np.rint(np.sqrt(np.clip(d[k][:, :3]/lm_scale[i], 0, 1))*255), 0, 255).astype(np.uint8)
    rows = np.concatenate([v.reshape(len(p), -1).astype(np.int32) for v in q.values()], 1); rows = np.ascontiguousarray(rows); _, first, inv = np.unique(rows.view([('', rows.dtype)]*rows.shape[1]).ravel(), return_index=True, return_inverse=True); tri = inv.ravel()[d['idx']].reshape(-1, 3)
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]; n0 = len(tri); lo_tri = None; uq = {k: v[first] for k, v in q.items()}
    if d.get('strand'): lo_tri = strand_lod(tri, uq)
    if err and len(tri) > 60: tri = simplify(tri, uq, ex, ue, err, .012, .07)
    if lod and len(tri) > 200 and lo_tri is None: lo_tri = simplify(tri, uq, ex, ue, lod, .05, .35)
    if err: tri = cached(tri, len(first)); lo_tri = cached(lo_tri, len(first)) if lo_tri is not None and len(lo_tri) else None
    order = np.full(len(first), -1, np.int64); flat = tri.ravel() if lo_tri is None else np.concatenate([tri.ravel(), lo_tri.ravel()]); u, fi = np.unique(flat, return_index=True); seq = u[np.argsort(fi)]; order[seq] = np.arange(len(seq)); r = dict(name=d['name'], mat=d['mat'], lo=lo, ex=ex, ul=ul, ue=ue, q={k: v[seq] for k, v in uq.items()}, idx=order[tri].astype(np.uint32), nv=len(seq), n0=n0)
    if lo_tri is not None and len(lo_tri) < len(tri)*.8: r['lod'] = order[lo_tri].astype(np.uint32)
    return r

def optimize(tri, nv):
    """정점 캐시·압축에 좋게: 첫 등장 순서를 따르되 공간적으로 묶는다(간단한 격자 정렬 대신 원래 순서를 유지)."""
    return tri

def planes(a):
    """(N,k) 정수 배열 → 바이트 평면별 델타."""
    b = np.ascontiguousarray(a); w = b.dtype.itemsize; n = len(b); k = b.reshape(n, -1).shape[1]; B = b.reshape(n, k)
    if w > 1: D = B.astype(np.int64); D = np.diff(D, axis=0, prepend=np.zeros((1, k), np.int64)); m = 1 << (8*w); D = np.where(D < 0, -2*D-1, 2*D) % (2*m); D = D.astype(np.uint64); return b''.join(((D[:, j] >> np.uint64(8*z)) & np.uint64(255)).astype(np.uint8).tobytes() for j in range(k) for z in range(w+1))
    U = B.view(np.uint8); D = np.diff(U, axis=0, prepend=np.zeros((1, k), np.uint8)); return b''.join(D[:, j].tobytes() for j in range(k))

def index_planes(I):
    D = np.diff(I.astype(np.int64), prepend=0); D = np.where(D < 0, -2*D-1, 2*D).astype(np.uint32); return b''.join(((D >> (8*z)) & 255).astype(np.uint8).tobytes() for z in range(3))

def picture(raw, w=4096):
    """바이트 열 → 회색 PNG. 줄 필터는 쓰지 않는다(이미 델타라 이득이 없고, 읽는 쪽이 단순해진다). 모자라는 끝은 0 으로 채운다."""
    h = -(-len(raw)//w); B = np.frombuffer(raw.ljust(w*h, b'\0'), np.uint8).reshape(h, w); rows = np.pad(B, ((0, 0), (1, 0))).tobytes(); chunk = lambda t, d: struct.pack('>I', len(d))+t+d+struct.pack('>I', zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>II5B', w, h, 8, 0, 0, 0, 0))+chunk(b'IDAT', zlib.compress(rows, 9))+chunk(b'IEND', b'')

def write_pak(path, meshes, meta=None):
    head, body, off = [], [], 0; tot = [0, 0, 0]
    for m in meshes:
        parts = {k: planes(v) for k, v in m['q'].items()}; I = m['idx'].ravel(); ib = index_planes(I); e = dict(name=m['name'], mat=m['mat'], nv=m['nv'], ni=len(I), lo=[round(float(x), 6) for x in m['lo']], ex=[round(float(x), 6) for x in m['ex']], ul=[round(float(x), 6) for x in m['ul']], ue=[round(float(x), 6) for x in m['ue']], at={})
        for k, b in parts.items(): e['at'][k] = [off, len(b)]; body.append(b); off += len(b)
        e['at']['idx'] = [off, len(ib)]; body.append(ib); off += len(ib);
        if 'lod' in m: J = m['lod'].ravel(); jb = index_planes(J); e['nl'] = len(J); e['at']['lod'] = [off, len(jb)]; body.append(jb); off += len(jb); tot[2] += len(J)//3
        else: tot[2] += len(I)//3
        head.append(e); tot[0] += m['nv']; tot[1] += len(I)//3
    js = json.dumps(dict(meshes=head, meta=meta or {}), separators=(',', ':')).encode(); js += b' '*((4-len(js) % 4) % 4); raw = b'DKP1'+struct.pack('<I', len(js))+js+b''.join(body); z = picture(raw); os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True); open(path, 'wb').write(z); print(f'PAK {path} {len(z)//1024} KB (원본 {len(raw)//1024} KB) 정점 {tot[0]} 삼각형 {tot[1]}(가벼운 것 {tot[2]}) 메시 {len(meshes)}', flush=True)
