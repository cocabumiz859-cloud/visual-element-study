// 공간과 울림통: 합성곱용 임펄스 응답을 계산으로 만든다.
//  - 월하정: 마루와 서까래 반사가 먼저 오고, 사방이 눈으로 트여 짧고 어둡게 사라지는 잔향
//  - 골짜기: 담장 너머 산에서 돌아오는 아득한 울림(징·닭 울음·대금 원경용)
//  - 가야금·거문고 울림통, 그리고 함께 떠는 다른 줄들
import { TAU, makeRng, white, filt, modes, scale, decayInto } from './dsp.js';

const energy = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s); };

/** 대역별로 다른 속도로 사라지는 확산 잔향. bands=[[중심Hz, T60, 세기],...] */
function* tail(sr, n, seed, bands, fadeIn) {
  const out = new Float32Array(n), a = Math.round(fadeIn[0] * sr), b = Math.round(fadeIn[1] * sr);
  let k = 0;
  for (const [f, T, g] of bands) {
    const x = yield* white(n, seed + 977 * ++k);
    yield* filt(x, sr, ['bp', f, 0.8], ['bp', f, 0.6], ['lp', f * 1.9, 0.7]);
    const d = Math.exp(-6.9078 / (T * sr)); let e = g;
    for (let i = 0; i < n;) { const m = Math.min(n, i + 65536); e = decayInto(out, x, i, m, e, d, a, b); i = m; yield; }
  }
  return out;
}

/** 정자 안 잔향(스테레오) */
export function* pavilionIR(sr) {
  const n = Math.round(1.75 * sr), r = makeRng(3107), ch = [];
  for (let c = 0; c < 2; c++) {
    const t = yield* tail(sr, n, 41 + c * 7919, [
      [130, 1.1, 0.8], [280, 1.28, 0.95], [620, 1.2, 0.95], [1300, 0.98, 0.8], [2700, 0.66, 0.55], [5200, 0.4, 0.27], [9500, 0.22, 0.09]], [0.010, 0.050]);
    ch.push(scale(t, 1 / energy(t)));
  }
  // 초기 반사: 마루, 서까래, 기둥, 담장. [지연ms, 세기, 좌우(-1..1), 어두움Hz]
  const early = [[1.9, 0.30, 0.05, 7000], [8.3, 0.42, -0.12, 4200], [9.9, 0.30, 0.55, 3600], [11.7, 0.30, -0.6, 3600], [13.4, 0.24, 0.25, 3200],
    [16.1, 0.26, -0.35, 3000], [18.8, 0.22, 0.75, 2800], [21.7, 0.20, -0.8, 2600], [25.9, 0.17, 0.4, 2400], [31.2, 0.15, -0.5, 2200],
    [38.0, 0.12, 0.65, 2000], [46.5, 0.10, -0.7, 1800], [61.0, 0.13, 0.5, 1500], [69.0, 0.11, -0.55, 1400]];
  for (const [ms, g, pan, f] of early) for (let c = 0; c < 2; c++) {
    // 서까래가 잘게 흩뜨린 반사: 짧은 저역통과 무리
    const at = Math.round((ms + (c ? pan : -pan) * 0.32) * sr / 1000), gg = g * (c ? 1 + pan * 0.7 : 1 - pan * 0.7) * 0.5;
    for (let j = 0; j < 5; j++) {
      const o = at + Math.round(j * j * 0.00011 * sr * (1 + r())), k = Math.exp(-TAU * f / sr); let y = 0; const a = gg * (j ? 0.42 / j : 1) * (j & 1 ? -1 : 1) * (0.8 + 0.4 * r());
      for (let i = 0; i < 90 && o + i < n; i++) { y = i ? y * k : a * (1 - k) * 2.2; ch[c][o + i] += y; }
    }
  }
  for (const x of ch) yield* filt(x, sr, ['hp', 70, 0.7]);
  const e = (energy(ch[0]) + energy(ch[1])) / 2;
  for (const x of ch) { scale(x, 1 / e); for (let i = 0, m = Math.round(0.15 * sr); i < m; i++) x[n - 1 - i] *= i / m; }
  return ch;
}

/** 눈 덮인 골짜기 잔향(스테레오). 산등성이 메아리가 늦게 온다 */
export function* valleyIR(sr) {
  const n = Math.round(3.2 * sr), ch = [];
  for (let c = 0; c < 2; c++) {
    const t = yield* tail(sr, n, 271 + c * 6151, [[150, 3.4, 0.8], [330, 3.2, 1.0], [720, 2.7, 0.85], [1500, 1.9, 0.5], [2900, 1.1, 0.18], [5600, 0.6, 0.04]], [0.045, 0.24]);
    scale(t, 1 / energy(t));
    // 등성이 메아리: 흐릿한 덩어리
    let k = 0;
    for (const [at, g, w, f] of [[0.33, 0.34, 0.045, 1700], [0.61, 0.24, 0.07, 1300], [0.94, 0.15, 0.09, 1000], [1.36, 0.08, 0.12, 800]]) {
      const m = Math.round(w * 9 * sr), x = yield* white(m, 913 + 31 * ++k + c * 17);
      yield* filt(x, sr, ['lp', f, 0.6], ['lp', f, 0.6], ['hp', 160, 0.7]);
      for (let i = 0; i < m; i++) { const u = i / sr; x[i] *= (u / w) * Math.exp(1 - u / w); }
      const e = g / energy(x), o = Math.round((at + (c ? 0.011 * (k & 1 ? 1 : -1) : 0)) * sr);
      for (let i = 0; i < m && o + i < n; i++) t[o + i] += x[i] * e;
      yield;
    }
    ch.push(t);
  }
  const e = (energy(ch[0]) + energy(ch[1])) / 2;
  for (const x of ch) { scale(x, 1 / e); for (let i = 0, m = Math.round(0.8 * sr); i < m; i++) x[n - 1 - i] *= (i / m) * (i / m) * (3 - 2 * i / m); }
  return ch;
}

/** 나무 울림통: 고유 진동 묶음 + 직접음 + 촘촘히 겹친 얇은 판의 짧은 울림 */
function* body(sr, len, list, direct, plate, seed) {
  const x = new Float32Array(Math.round(len * sr)), r = makeRng(seed), L = [];
  for (const [f, g, Q] of list) {
    const T = 6.9078 * Q / (Math.PI * f);            // Q → T60
    // 앞판·뒷판·공기가 서로 다른 위상으로 퍼져 나간다
    for (const d of [-1, 1]) L.push([f * (1 + d * (0.018 + 0.02 * r())), g * TAU * f / (2 * Q * sr) * 1.5, T * (0.8 + 0.4 * r()), r() * TAU]);
  }
  yield* modes(x, sr, L);
  const m = Math.round(0.03 * sr), y = yield* white(m, seed + 5);
  yield* filt(y, sr, ['hp', 500, 0.6], ['lp', 7000, 0.6]);
  for (let i = 0; i < m; i++) x[i] += y[i] * plate * Math.exp(-i / (0.0032 * sr));
  x[0] += direct * 0.7; x[1] += direct * 0.3;
  return x;
}

/** 산조 가야금: 오동나무 통 + 나머지 열두 줄의 공명 */
export function* gayageumIR(sr, tuning) {
  const x = yield* body(sr, 2.3, [
    [96, 0.8, 11], [143, 0.75, 17], [189, 0.8, 20], [236, 0.9, 22], [281, 0.8, 24], [337, 0.85, 26], [404, 0.9, 27], [486, 1.15, 26], [552, 0.9, 28], [640, 0.8, 30],
    [748, 0.75, 30], [841, 1.0, 30], [972, 1.05, 30], [1108, 0.9, 28], [1251, 1.1, 27], [1423, 0.8, 27], [1617, 0.75, 26], [1838, 0.8, 25], [2076, 1.0, 24], [2341, 0.95, 22],
    [2640, 0.7, 20], [2985, 0.6, 18], [3390, 0.5, 16], [3890, 0.4, 14], [4500, 0.3, 12], [5400, 0.22, 10], [6600, 0.15, 9]], 0.6, 0.10, 72);
  // 함께 떠는 줄: 공진 이득이 대략 0.05 가 되도록
  const r = makeRng(9), L = [];
  for (const f of tuning) for (let h = 1; h <= 4; h++) {
    const s = 1.5 + f * h / 330, a = 0.075 / h * 2 * s / sr;
    L.push([f * h * (1 + (r() - 0.5) * 0.0016), a * (r() < 0.5 ? -1 : 1), 6.9078 / s, r() * 6.28, 0.02]);
  }
  yield* modes(x, sr, L);
  const e = energy(x.subarray(0, Math.round(0.2 * sr)));
  scale(x, 1 / e);
  for (let i = 0, m = Math.round(0.9 * sr); i < m; i++) x[x.length - 1 - i] *= (i / m) * (i / m) * (3 - 2 * i / m);
  return [x];
}

/** 거문고: 두툼한 통, 술대가 때리는 대모 언저리의 낮은 막울림 */
export function* geomungoIR(sr) {
  const x = yield* body(sr, 0.5, [
    [72, 0.9, 9], [108, 1.0, 13], [151, 1.0, 15], [203, 1.0, 17], [262, 0.95, 18], [331, 0.95, 20], [418, 1.0, 20], [527, 0.85, 20], [655, 0.8, 20], [804, 0.75, 20],
    [980, 0.7, 19], [1190, 0.62, 18], [1450, 0.55, 17], [1780, 0.45, 15], [2200, 0.38, 13], [2750, 0.28, 12], [3500, 0.2, 10], [4600, 0.13, 9]], 0.5, 0.08, 64);
  const e = energy(x); scale(x, 1 / e);
  for (let i = 0, m = Math.round(0.1 * sr); i < m; i++) x[x.length - 1 - i] *= i / m;
  return [x];
}
