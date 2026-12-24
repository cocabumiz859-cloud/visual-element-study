// 메시 묶음 읽기(pipeline/pack.py 와 짝). 픽셀 하나가 바이트 하나인 회색 PNG 에 담겨 온다. 압축은 브라우저 내장 DecompressionStream 으로 푼다.
import { BufferGeometry, BufferAttribute } from '../../vendor/three.js';
import { fetchBlob } from './textures.js';

/** 내장 해제기가 없는 옛 사파리(16.0~16.3)를 위한 작은 해제기. size: 풀었을 때의 크기 */
export function unzip(b, size) {
  let p = 2, o = 0, hold = 0, bits = 0; const out = new Uint8Array(size);
  const take = k => { while (bits < k) { hold |= b[p++] << bits; bits += 8; } const v = hold & ((1 << k) - 1); hold >>>= k; bits -= k; return v; }, tree = L => { const c = new Uint16Array(16), at = new Uint16Array(17), s = new Uint16Array(L.length); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) at[i + 1] = at[i] + c[i]; L.forEach((l, i) => { if (l) s[at[l]++] = i; }); return { c, s }; };
  const sym = t => { let code = 0, first = 0, i = 0; for (let l = 1; l < 16; l++) { code |= take(1); const n = t.c[l]; if (code - n < first) return t.s[i + code - first]; i += n; first = (first + n) << 1; code <<= 1; } throw new Error('압축이 깨졌습니다'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  for (let last = 0; !last;) {
    last = take(1); const kind = take(2); if (!kind) { hold = bits = 0; const n = b[p] | b[p + 1] << 8; p += 4; out.set(b.subarray(p, p + n), o); p += n; o += n; continue; } let lt, dt;
    if (kind === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(Array(30).fill(5)); }
    else { const nl = take(5) + 257, nd = take(5) + 1, nc = take(4) + 4, cl = Array(19).fill(0); for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = take(3); const ct = tree(cl), L = []; while (L.length < nl + nd) { const s = sym(ct); if (s < 16) L.push(s); else { const v = s === 16 ? L[L.length - 1] : 0; for (let n = s === 16 ? 3 + take(2) : s === 17 ? 3 + take(3) : 11 + take(7); n--;) L.push(v); } } lt = tree(L.slice(0, nl)); dt = tree(L.slice(nl)); }
    for (;;) { const s = sym(lt); if (s < 256) out[o++] = s; else if (s === 256) break; else { const n = LB[s - 257] + take(LE[s - 257]), d = sym(dt), q = DB[d] + take(DE[d]); for (let i = 0; i < n; i++, o++) out[o] = out[o - q]; } }
  } return out;
}
async function inflate(parts, size) { const z = new Blob(parts); if (typeof DecompressionStream === 'undefined') return unzip(new Uint8Array(await z.arrayBuffer()), size); return new Uint8Array(await new Response(z.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); }
/** 회색 PNG → 바이트. 캔버스를 거치면 지문 채취를 막으려고 픽셀을 일부러 흩뜨리는 브라우저가 있어 파일을 직접 푼다. 오는 길에 다른 방식으로 다시 압축된 그림일 때만 캔버스로 푼다 */
export async function pixels(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer), z = []; let w = 0, h = 0, kind = 0;
  if (v.getUint32(0) === 0x89504e47) for (let p = 8, n; p < b.length; p += 12 + n) { n = v.getUint32(p); const t = v.getUint32(p + 4); if (t === 0x49484452) { w = v.getUint32(p + 8); h = v.getUint32(p + 12); kind = v.getUint32(p + 16); } else if (t === 0x49444154) z.push(b.subarray(p + 8, p + 8 + n)); }
  if (kind === 0x08000000) { const s = await inflate(z, (w + 1) * h), out = new Uint8Array(w * h); let y = 0, q = 0; for (; y < h && !s[q]; y++, q += w + 1) out.set(s.subarray(q + 1, q + 1 + w), y * w); if (y === h) return out; }
  const i = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(d.length / 4); for (let k = 0; k < out.length; k++) out[k] = d[k * 4]; return out;
}
const unz = v => (v & 1) ? -((v + 1) / 2) : v / 2;
function wide(b, o, n, k) { const out = new Uint16Array(n * k); for (let j = 0; j < k; j++) { const p = o + j * 3 * n; let a = 0; for (let i = 0, q = j; i < n; i++, q += k) { a += unz(b[p + i] | b[p + n + i] << 8 | b[p + 2 * n + i] << 16); out[q] = a; } } return out; }
function bytes(b, o, n, k, stride, T = Uint8Array) { const out = new T(n * stride); if (stride > k && T === Uint8Array) out.fill(255); for (let j = 0; j < k; j++) { const p = o + j * n; let a = 0; for (let i = 0, q = j; i < n; i++, q += stride) { a = (a + b[p + i]) & 255; out[q] = a; } } return out; }
function index(b, o, c, n) { const I = n > 65535 ? new Uint32Array(c) : new Uint16Array(c); let a = 0; for (let i = 0; i < c; i++) { a += unz(b[o + i] | b[o + c + i] << 8 | b[o + 2 * c + i] << 16); I[i] = a; } return I; }
/** → [{ name, mat, geometry, lite }] + .meta. lite 는 같은 정점을 쓰는 성긴 삼각형(거울 속·저사양용) */
export async function loadPak(url) {
  const b = await pixels(await fetchBlob(url)); if (String.fromCharCode(...b.subarray(0, 4)) !== 'DKP1') throw new Error('메시 형식 오류: ' + url); const jl = new DataView(b.buffer, b.byteOffset).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + jl))), base = 8 + jl;
  const out = H.meshes.map(m => {
    const n = m.nv, g = new BufferGeometry(), A = m.at, at = k => base + A[k][0]; const p = wide(b, at('pos'), n, 3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + p[i] / 65535 * m.ex[i % 3]; g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(bytes(b, at('nrm'), n, 3, 4, Int8Array), 4, true)); const u = wide(b, at('uv'), n, 2), UV = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) UV[i] = m.ul[i & 1] + u[i] / 65535 * m.ue[i & 1]; g.setAttribute('uv', new BufferAttribute(UV, 2));
    if (A.col) g.setAttribute('color', new BufferAttribute(bytes(b, at('col'), n, 4, 4), 4, true)); for (const k of ['la', 'lb', 'lc']) if (A[k]) g.setAttribute(k, new BufferAttribute(bytes(b, at(k), n, 3, 4), 4, true));
    g.setIndex(new BufferAttribute(index(b, at('idx'), m.ni, n), 1)); g.computeBoundingSphere(); const r = { name: m.name, mat: m.mat, geometry: g };
    if (A.lod) { const h = r.lite = new BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new BufferAttribute(index(b, at('lod'), m.nl, n), 1)); h.boundingSphere = g.boundingSphere; } return r;
  }); out.meta = H.meta; return out;
}
