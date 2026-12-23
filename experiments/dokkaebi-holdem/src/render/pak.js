// .pak 메시 묶음 읽기(pipeline/pack.py 와 짝). gzip 은 브라우저 내장 DecompressionStream 으로 푼다.
import { BufferGeometry, BufferAttribute } from '../../vendor/three.js';
import { fetchBlob } from './textures.js';

async function inflate(blob) { const b = new Uint8Array(await blob.arrayBuffer()); if (b[0] !== 0x1f || b[1] !== 0x8b) return b; const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')); return new Uint8Array(await new Response(s).arrayBuffer()); }
const unz = v => (v & 1) ? -((v + 1) / 2) : v / 2;
function wide(b, o, n, k) { const out = new Uint16Array(n * k); for (let j = 0; j < k; j++) { const p = o + j * 3 * n; let a = 0; for (let i = 0, q = j; i < n; i++, q += k) { a += unz(b[p + i] | b[p + n + i] << 8 | b[p + 2 * n + i] << 16); out[q] = a; } } return out; }
function bytes(b, o, n, k, stride, T = Uint8Array) { const out = new T(n * stride); if (stride > k && T === Uint8Array) out.fill(255); for (let j = 0; j < k; j++) { const p = o + j * n; let a = 0; for (let i = 0, q = j; i < n; i++, q += stride) { a = (a + b[p + i]) & 255; out[q] = a; } } return out; }
function index(b, o, c, n) { const I = n > 65535 ? new Uint32Array(c) : new Uint16Array(c); let a = 0; for (let i = 0; i < c; i++) { a += unz(b[o + i] | b[o + c + i] << 8 | b[o + 2 * c + i] << 16); I[i] = a; } return I; }
/** → [{ name, mat, geometry, lite }] + .meta. lite 는 같은 정점을 쓰는 성긴 삼각형(거울 속·저사양용) */
export async function loadPak(url) {
  const b = await inflate(await fetchBlob(url)); if (String.fromCharCode(...b.subarray(0, 4)) !== 'DKP1') throw new Error('pak 형식 오류: ' + url); const jl = new DataView(b.buffer, b.byteOffset).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + jl))), base = 8 + jl;
  const out = H.meshes.map(m => {
    const n = m.nv, g = new BufferGeometry(), A = m.at, at = k => base + A[k][0]; const p = wide(b, at('pos'), n, 3), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + p[i] / 65535 * m.ex[i % 3]; g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(bytes(b, at('nrm'), n, 3, 4, Int8Array), 4, true)); const u = wide(b, at('uv'), n, 2), UV = new Float32Array(n * 2); for (let i = 0; i < n * 2; i++) UV[i] = m.ul[i & 1] + u[i] / 65535 * m.ue[i & 1]; g.setAttribute('uv', new BufferAttribute(UV, 2));
    if (A.col) g.setAttribute('color', new BufferAttribute(bytes(b, at('col'), n, 4, 4), 4, true)); for (const k of ['la', 'lb', 'lc']) if (A[k]) g.setAttribute(k, new BufferAttribute(bytes(b, at(k), n, 3, 4), 4, true));
    g.setIndex(new BufferAttribute(index(b, at('idx'), m.ni, n), 1)); g.computeBoundingSphere(); const r = { name: m.name, mat: m.mat, geometry: g };
    if (A.lod) { const h = r.lite = new BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new BufferAttribute(index(b, at('lod'), m.nl, n), 1)); h.boundingSphere = g.boundingSphere; } return r;
  }); out.meta = H.meta; return out;
}
