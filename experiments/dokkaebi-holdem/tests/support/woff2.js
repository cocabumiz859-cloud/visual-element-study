/**
 * woff2 글꼴에 어떤 글자가 들어 있는지만 꺼내 본다. (Node 의 zlib 만 쓴다)
 * 화면의 글꼴은 '쓰는 글자만' 추려 담았기 때문에, 대사를 고치고 글꼴을 다시 만들지 않으면 그 글자만 딴 글씨로 나온다.
 */
import { brotliDecompressSync } from 'node:zlib'

const CMAP = 0, GLYF = 10, LOCA = 11, OTHER = 63      // woff2 표 번호 (명세의 '알려진 표' 순서)

/** @param {Buffer} file @returns {Set<number>} 유니코드 값의 집합 */
export function glyphsIn(file) {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('woff2 파일이 아니다')
  const tables = file.readUInt16BE(12), packed = file.readUInt32BE(20)
  let at = 48
  const base128 = () => { let x = 0; for (;;) { const b = file[at++]; x = x * 128 + (b & 127); if (b < 128) return x } }
  let offset = 0, cmap = null
  for (let i = 0; i < tables; i++) {
    const flags = file[at++], tag = flags & 63, version = flags >> 6
    if (tag === OTHER) at += 4
    let size = base128()
    // glyf·loca 는 판번호 3 이 '그대로', 나머지는 0 이 '그대로'. 모양을 바꿔 담은 표에는 바꾼 뒤의 길이가 따로 적힌다.
    if (tag === GLYF || tag === LOCA ? version !== 3 : version !== 0) size = base128()
    if (tag === CMAP) cmap = [offset, size]
    offset += size
  }
  const t = brotliDecompressSync(file.subarray(at, at + packed)).subarray(cmap[0], cmap[0] + cmap[1])
  const found = new Set()
  for (let i = 0; i < t.readUInt16BE(2); i++) {
    const s = t.readUInt32BE(4 + 8 * i + 4), format = t.readUInt16BE(s)
    if (format === 12) {
      for (let g = 0; g < t.readUInt32BE(s + 12); g++) for (let c = t.readUInt32BE(s + 16 + 12 * g); c <= t.readUInt32BE(s + 20 + 12 * g); c++) found.add(c)
    } else if (format === 4) {
      const n = t.readUInt16BE(s + 6), ends = s + 14, starts = ends + n + 2, deltas = starts + n, ranges = deltas + n
      for (let k = 0; k < n; k += 2) for (let c = t.readUInt16BE(starts + k); c <= t.readUInt16BE(ends + k) && c < 0xffff; c++) {
        const skip = t.readUInt16BE(ranges + k)
        const glyph = skip ? t.readUInt16BE(ranges + k + skip + 2 * (c - t.readUInt16BE(starts + k))) : (c + t.readUInt16BE(deltas + k)) & 0xffff
        if (glyph) found.add(c)
      }
    }
  }
  return found
}
