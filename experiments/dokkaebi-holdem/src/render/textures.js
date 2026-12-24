// 이미지 → GPU 텍스처. 저사양 단계에서는 디코드할 때 크기를 줄여 메모리를 아낀다.
import { Texture, SRGBColorSpace, NoColorSpace, RepeatWrapping, ClampToEdgeWrapping, LinearMipmapLinearFilter, LinearFilter } from '../../vendor/three.js';
export const TEX = { scale: 1, aniso: 8, maxSize: 8192, bytes: 0, onBytes: null, init: null, limit: 4, busy: 0, wait: [], half: null };

/** 한꺼번에 풀면 휴대폰 메모리가 넘친다. 몇 장씩만 풀어서 바로 그래픽 메모리로 옮기고 원본은 버린다 */
async function slot(f) { if (TEX.busy >= TEX.limit) await new Promise(r => TEX.wait.push(r)); TEX.busy++; try { return await f(); } finally { TEX.busy--; TEX.wait.shift()?.(); } }

/** 한 번 놓친 파일은 숨을 고르고 두 번 더 받아 본다 */
export async function grab(url) { for (let k = 0; ; k++) try { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url.split('/').pop()}`); return r; } catch (e) { if (k > 1) throw e; await new Promise(r => setTimeout(r, [400, 1300][k])); } }
export async function fetchBlob(url) {
  // 받다가 끊긴 파일도 처음부터 다시 받는다. 헛받은 만큼은 달을 도로 이지러뜨린다
  for (let k = 0; ; k++) {
    let got = 0; try {
      const r = await grab(url); if (!r.body || !TEX.onBytes) return await r.blob();
      const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; TEX.onBytes(value.length); } return new Blob(parts, { type: r.headers.get('content-type') || '' });
    } catch (e) { if (got) TEX.onBytes(-got); if (k > 1) throw e; await new Promise(r => setTimeout(r, [500, 1500][k])); }
  }
}
/** 휴대폰·저사양: 반으로 줄여 둔 그림(assets/half/)이 있으면 그것을 받는다. url: 이름 → 주소, map: { 이름: 배율 } */
export function useHalf(url, map) { TEX.half = { url, map }; }
export async function bitmap(blob, { scale = TEX.scale, crop } = {}) {
  const base = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let b = crop ? await createImageBitmap(blob, ...crop, base) : await createImageBitmap(blob, base); const s = Math.min(scale, TEX.maxSize / Math.max(b.width, b.height));
  if (s < 1) { const w = Math.max(4, Math.round(b.width * s)), h = Math.max(4, Math.round(b.height * s)); const c = await createImageBitmap(b, { ...base, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); b.close?.(); b = c; }
  return b;
}
export function texFrom(img, { srgb = false, repeat = true, repeatY = repeat, mips = true, aniso = true } = {}) {
  const t = new Texture(img); t.flipY = false; t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping; t.wrapT = repeatY ? RepeatWrapping : ClampToEdgeWrapping;
  t.generateMipmaps = mips; t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter; t.anisotropy = aniso ? TEX.aniso : 1; t.needsUpdate = true; return t;
}
export async function loadTex(url, o = {}) {
  const k = TEX.half?.map[o.name], blob = await fetchBlob(k ? TEX.half.url(o.name) : url); return slot(async () => {
    const img = await bitmap(blob, k ? { ...o, scale: Math.min(1, (o.scale ?? TEX.scale) / k) } : o), t = texFrom(img, o); if (TEX.init) { const { width, height } = img; TEX.init(t); img.close?.(); t.image = { width, height }; } return t;
  });
}
