// 손에 잡히는 소리와 도깨비 소리: 패, 엽전, 옻칠 상, 도깨비불, 한숨, 닭, 나무 삐걱임, 눈.
// 모두 제너레이터이며 Float32Array(모노) 또는 [왼쪽, 오른쪽] 을 돌려준다.
import { TAU, makeRng, clamp, lerp, smooth, envelope, white, filt, sweep, shape, modes, mix, edges, drive, chest, biquadCoef } from './dsp.js';
import { hit, glideMode, moktakHit } from './drums.js';

const buf = (sr, s) => new Float32Array(Math.round(s * sr));

/** 감쇠 사인 알갱이 하나를 더한다 */
function grain(out, sr, at, f, dec, amp, ph = 0) {
  const i0 = Math.round(at * sr), n = Math.min(out.length - i0, Math.ceil(dec * 7 * sr)), r = Math.exp(-1 / (dec * sr)), w = TAU * f / sr;
  const c1 = 2 * r * Math.cos(w), c2 = -r * r; let y1 = amp * Math.sin(ph - w) / r, y2 = amp * Math.sin(ph - 2 * w) / (r * r);
  for (let i = Math.max(0, -i0); i < n; i++) { const y = c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[i0 + i] += y; }
}

/** 튀는 불티·부서지는 결정: 넓은 대역의 잡음 한 톨 (사인 알갱이보다 음정이 느껴지지 않는다) */
function pop(out, sr, at, f, q, dec, amp, r) {
  const i0 = Math.round(at * sr), n = Math.min(out.length - i0, Math.ceil(dec * 6 * sr)), k = biquadCoef('bp', f, q, 0, sr), d = Math.exp(-1 / (dec * sr)); let z1 = 0, z2 = 0, e = amp * 2.2;
  for (let i = Math.max(0, -i0); i < n; i++) { const v = (r() * 2 - 1) * e, y = k[0] * v + z1; e *= d; z1 = k[1] * v - k[3] * y + z2; z2 = k[2] * v - k[4] * y; out[i0 + i] += y; }
}

/** 거친 결: 불규칙한 알갱이 포락선을 곱해 종이·비단이 스치는 질감을 만든다 */
function roughen(x, sr, seed, rate, depth, soft) {
  const r = makeRng(seed), k = 1 - Math.exp(-1 / (soft * sr)); let left = 0, tgt = 1, v = 1;
  for (let i = 0; i < x.length; i++) {
    if (left-- <= 0) { left = -Math.log(1 - r() * 0.999) / rate * sr; tgt = (1 - depth) + depth * -Math.log(1 - r() * 0.98) * 0.9; }
    v += (tgt - v) * k; x[i] *= v;
  }
}

/** 스치는 소리. fOf 중심 주파수 곡선, ev 세기 곡선 */
export function* rub(sr, dur, seed, fOf, q, ev, o = {}) {
  const x = yield* white(Math.round(dur * sr), seed);
  yield* sweep(x, sr, typeof fOf === 'function' ? fOf : () => fOf, q, 'bp');
  if (o.lp) yield* filt(x, sr, ['lp', o.lp, 0.7]);
  if (o.hp) yield* filt(x, sr, ['hp', o.hp, 0.7]);
  roughen(x, sr, seed + 17, o.rate || 200, o.depth ?? 0.7, o.soft || 0.0016);
  yield;
  return yield* shape(x, sr, ev);
}

/** 비단 깐 상에 닿는 낮은 툭 */
function* padThump(out, sr, at, a, seed, f = 168) {
  const r = makeRng(seed);
  yield* modes(out, sr, [[f, a * .60, .062], [f * 1.46, a * .40, .05], [f * 2.31, a * .20, .036], [f * 3.4, a * .09, .024]].map(([q, g, T]) => [q * (1 + (r() - .5) * .06), g, T, r() * 1.2, 0.0008]), at);
  mix(out, yield* hit(sr, 0.05, seed + 1, 110, 900, 0.008, 0.001), sr, at, a * 0.7);
}

// ───────────── 패 ─────────────

/** 패 한 장이 날아와 비단 위에 앉는다 */
export function* cardDeal(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 0.46), fly = 0.125 + 0.03 * r(), e = 0.047 + 0.01 * r();
  // 손끝에서 튕겨 나감: 종이가 종이를 훑고 놓이는 순간의 '착'
  mix(x, yield* rub(sr, 0.075, seed + 1, (t) => 1900 + 3400 * smooth(0, e, t), 1.1, [[0, 0], [e * .75, .75, 1.7], [e, 1.0], [e + .009, .16, .5], [.075, 0]], { rate: 700, depth: .35, soft: .0006 }), sr, 0, .62);
  mix(x, yield* hit(sr, 0.03, seed + 2, 1500, 8200, 0.0024, 0.0003), sr, e - 0.001, 0.30);
  grain(x, sr, e, 610 + 160 * r(), 0.006, 0.08, 0.4); grain(x, sr, e, 1270 + 260 * r(), 0.004, 0.07, 1);
  // 공기를 가르는 짧은 숨
  mix(x, yield* rub(sr, fly + 0.05, seed + 3, (t) => 900 + 1500 * smooth(0, fly, t), 0.8, [[0, 0], [fly * .55, .16, 's'], [fly + .02, .03], [fly + .05, 0]], { rate: 60, depth: .4, soft: .006 }), sr, e - .012, 1);
  // 앉음: 비단과 나무, 종이 뺨, 미끄러짐
  const at = e + fly; yield* padThump(x, sr, at, 0.50 + 0.1 * r(), seed + 4, 160 + 25 * r());
  mix(x, yield* hit(sr, 0.05, seed + 5, 700, 6200, 0.0048, 0.0003), sr, at, 1.45);
  grain(x, sr, at, 930 + 200 * r(), 0.007, 0.13, 0.3);
  mix(x, yield* rub(sr, 0.17, seed + 6, (t) => 3300 - 1500 * smooth(0, .15, t), 1.0, [[0, 0], [.006, .55], [.05, .20, .6], [.15, 0, .7]], { rate: 600, depth: .40, soft: .0008 }), sr, at + .002, 0.62);
  return edges(x, sr, 0.0006, 0.04);
}

/** 패를 뒤집는다: 들리고, 휘었다가, 탁 */
export function* cardFlip(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 0.42), T = 0.135 + 0.03 * r();
  mix(x, yield* rub(sr, 0.075, seed + 1, (t) => 2600 + 1400 * t / 0.07, 1.2, [[0, 0], [.022, .5, 1.4], [.05, .22], [.075, 0]], { rate: 380, depth: .7, soft: .0008 }), sr, 0, 0.9);
  // 휘는 종이의 잔떨림
  const n = 3 + r.int(3); let t = 0.052 + 0.01 * r();
  for (let k = 0; k < n && t < T - 0.012; k++) {
    const a = 0.24 * (0.6 + 0.6 * r()) * (1 - k * 0.12);
    mix(x, yield* hit(sr, 0.02, seed + 10 + k, 1100, 5200, 0.0019, 0.0003), sr, t, a * 1.2); grain(x, sr, t, 1500 + 900 * r(), 0.0032, a * 0.5, r() * 6);
    t += 0.010 + 0.007 * r();
  }
  mix(x, yield* rub(sr, T + 0.03, seed + 3, (t) => 700 + 1500 * smooth(0, T, t), 0.7, [[0, 0], [T * .7, .20, 's'], [T, .10], [T + .03, 0]], { rate: 70, depth: .4, soft: .005 }), sr, 0.01, 0.9);
  // 탁
  yield* padThump(x, sr, T, 0.62 + 0.12 * r(), seed + 4, 178 + 22 * r());
  mix(x, yield* hit(sr, 0.05, seed + 5, 650, 6800, 0.0050, 0.0002), sr, T, 1.25);
  mix(x, yield* hit(sr, 0.02, seed + 6, 2500, 11000, 0.0013, 0.0001), sr, T, 0.5);
  grain(x, sr, T, 1080 + 260 * r(), 0.0065, 0.22, .4); grain(x, sr, T, 2150 + 300 * r(), 0.004, 0.12, 1.4);
  const b = T + 0.021 + 0.009 * r(); mix(x, yield* hit(sr, 0.03, seed + 7, 800, 5600, 0.0034, 0.0003), sr, b, 0.32);
  mix(x, yield* rub(sr, 0.11, seed + 8, 2600, 0.9, [[0, .22], [.11, 0, .6]], { rate: 240, depth: .75 }), sr, T + .006, 0.6);
  return edges(x, sr, 0.0006, 0.05);
}

/** 패를 비단 위로 밀어 준다 */
export function* cardSlide(sr, seed) {
  const r = makeRng(seed), d = 0.29 + 0.09 * r(), pk = 0.35 + 0.2 * r(), x = buf(sr, d + 0.1);
  const v = (t) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t / d), Math.log(.5) / Math.log(pk))), 1.25);
  mix(x, yield* rub(sr, d + .05, seed + 1, (t) => 1700 + 1900 * v(t), 0.85, (t) => v(t), { rate: 900, depth: .34, soft: .0008 }), sr, 0, 1.0);
  mix(x, yield* rub(sr, d + .05, seed + 2, (t) => 5200 + 1500 * v(t), 0.9, (t) => v(t) * v(t), { rate: 1200, depth: .35, soft: .0005 }), sr, 0, 0.40);
  mix(x, yield* rub(sr, d + .05, seed + 3, 310, 0.8, (t) => v(t), { rate: 90, depth: .30, soft: .006 }), sr, 0, 0.26);
  mix(x, yield* hit(sr, 0.03, seed + 4, 600, 3600, 0.004, 0.0008), sr, d * 0.94, 0.16);
  return edges(x, sr, 0.004, 0.05);
}

/** 패에 도깨비불이 옮겨 붙어 사그라진다 */
export function* cardBurn(sr, seed) {
  const r = makeRng(seed), D = 1.9, ch = [buf(sr, D), buf(sr, D)];
  const flick = Array.from({ length: 24 }, () => 0.55 + 0.9 * r()), fl = (t) => { const u = t * 13, i = u | 0, f = u - i; return lerp(flick[i % 24], flick[(i + 1) % 24], f * f * (3 - 2 * f)); };
  const body = envelope([[0, 0], [.05, .9, .6], [.12, 1], [.26, .50], [.6, .24], [1.1, .10], [1.7, 0]]);
  for (let c = 0; c < 2; c++) {
    // 확 붙는 불길
    const w = yield* white(Math.round(1.75 * sr), seed + 3 + c); yield* sweep(w, sr, (t) => 210 + 900 * smooth(0, .12, t) * Math.exp(-t / .42) + 240 * fl(t), 0.75, 'bp');
    yield* shape(w, sr, (t) => body(t) * (0.55 + 0.55 * fl(t))); mix(ch[c], w, sr, 0, 0.95);
    const h = yield* white(Math.round(1.75 * sr), seed + 5 + c); yield* filt(h, sr, ['hp', 2600, .6], ['lp', 8500, .6]);
    yield* shape(h, sr, (t) => body(t) * 0.09 * fl(t + .31)); mix(ch[c], h, sr);
  }
  // 종이가 오그라들며 튀는 불티: 드물게 크고, 대개는 아주 작다
  let q = 0;
  for (let t = .045; t < 1.5;) {
    const a = .62 * Math.pow(r(), 3.6) * (1 - .5 * t / 1.5) + .035, p = r(), f = 900 + 4200 * r() * r(), d = .0006 + .0034 * Math.pow(r(), 2);
    for (let c = 0; c < 2; c++) { const g = a * Math.sqrt(c ? p : 1 - p) * 1.4; pop(ch[c], sr, t, f, .9, d, g * 2.0, r); if (a > .3) pop(ch[c], sr, t + .0004, 420, .8, .006, g * 1.1, r); }
    t += -Math.log(1 - r() * .999) / (30 + 135 * Math.exp(-Math.pow((t - .40) / .32, 2))); if ((++q & 7) === 0) yield;
  }
  // 바스락 말려드는 소리
  for (let c = 0; c < 2; c++) mix(ch[c], yield* rub(sr, 1.2, seed + 9 + c * 10, (u) => 3000 - 900 * u - 250 * c, .8, [[0, 0], [.12, .28], [.5, .20], [1.2, 0]], { rate: 150, depth: .80, soft: .0014 }), sr, .06 + .02 * c, .62);
  // 귀기: 유리병 주둥이를 스치는 숨처럼, 음정이 있는 듯 없는 듯한 울림
  const base = 740.82 * (1 + (r() - .5) * .006);
  for (const [k, a, on] of [[1, 1, .10], [1.5, .72, .2], [2, .30, .3]]) for (let c = 0; c < 2; c++) {
    const w = yield* white(Math.round(1.8 * sr), seed + 60 + c + Math.round(k * 10)), w1 = 2.6 + 1.6 * r();
    yield* sweep(w, sr, (u) => base * k * Math.pow(2, (60 * u * u - 60 * Math.exp(-u / .1) + 10 * Math.sin(TAU * w1 * u + c)) / 1200), 46, 'bp');
    yield* shape(w, sr, (u) => smooth(on, on + .35, u) * (1 - smooth(.95, 1.75, u))); mix(ch[c], w, sr, 0, .72 * a);
  }
  for (const y of ch) edges(y, sr, 0.002, 0.15);
  return ch;
}

// ───────────── 엽전 ─────────────

/** 엽전 하나가 부딪힌다. f=밑 고유 진동, ring=울림 길이 배율 */
function coinHit(out, sr, at, vel, f, ring, r, dull = 0) {
  // 네모 구멍 때문에 마주 보는 두 진동이 살짝 어긋난다
  for (const [q, a, T] of COIN) {
    const ff = f * q * (1 + (r() - .5) * .016); if (ff > 17000) continue;
    const g = a * vel * (.35 + 1.1 * r()) * Math.pow(Math.max(.15, vel), Math.log2(q + 1) * .28) * (1 - dull * clamp((q - .8) * .4)), d = T * ring / 6.9 * (.75 + .5 * r()), ph = r() * 6;
    grain(out, sr, at, ff, d, g, ph); if (a > .3) grain(out, sr, at, ff * (1.004 + .007 * r()), d * .8, g * .55, ph + 1);
  }
}
const COIN = [[.44, .15, .03], [1, .48, .19], [1.34, .15, .09], [1.71, .40, .14], [2.05, .15, .07], [2.32, .33, .11], [2.86, .16, .06], [3.3, .15, .05], [3.86, .20, .06], [4.3, .14, .045]];
/** 겹친 엽전끼리 잘게 떨며 부딪는 소리 */
function* chatter(out, sr, at, vel, r, n = 4) {
  let t = at, g = .004 + .004 * r();
  for (let k = 0; k < n; k++) { coinHit(out, sr, t, vel * (.5 + .6 * r()), 3300 * (1 + (r() - .5) * .34), .28, r, .1); mix(out, yield* tinkle(sr, (r() * 1e6) | 0, vel), sr, t, .5 * vel * r()); t += g; g *= 1 + .6 * (r() - .35); vel *= .82; }
}
function* tinkle(sr, seed, vel) { return yield* hit(sr, 0.012, seed, 3200, 14000, 0.0009 + .0004 * vel, 0.0001); }

/** 엽전 한 닢을 놓는다: 딸깍, 그리고 기울어 잦아드는 소리 */
export function* coin(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 0.62), f = 3150 * (1 + (r() - .5) * .16); let t = 0.002, v = 0.9, gap = 0.074 + 0.03 * r();
  const n = 5 + r.int(3);
  for (let k = 0; k < n; k++) {
    coinHit(x, sr, t, v, f * (1 + (r() - .5) * .01), k ? .75 : 1.15, r, .15);
    mix(x, yield* tinkle(sr, seed + 20 + k, v), sr, t, .42 * v);
    if (k < 2) yield* padThump(x, sr, t, .34 * v, seed + 40 + k, 214 + 20 * r());
    t += gap; gap *= .60 + .1 * r(); v *= .50 + .14 * r(); if (gap < .006) break;
  }
  return edges(x, sr, 0.0002, 0.12);
}

/** 여러 닢을 차르륵 쌓는다 */
export function* coinStack(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 0.95), n = 5 + r.int(3); let t = 0.003, gap = 0.088 + .02 * r();
  for (let k = 0; k < n; k++) {
    const last = k === n - 1, v = (last ? .95 : .55 + .3 * r()), f = 3150 * (1 + (r() - .5) * .22);
    coinHit(x, sr, t, v, f, .62, r, .2); coinHit(x, sr, t + .0004, v * .7, 3150 * (1 + (r() - .5) * .22), .5, r, .2);
    mix(x, yield* tinkle(sr, seed + 20 + k, v), sr, t, .5 * v);
    yield* chatter(x, sr, t + .007 + .006 * r(), v * .34, r, 3 + r.int(3)); // 포개지며 잘게 떤다
    yield* padThump(x, sr, t, (last ? .5 : .18), seed + 60 + k, 190 + 26 * r());
    t += gap * (.85 + .3 * r()); gap *= .86;
  }
  mix(x, yield* rub(sr, .16, seed + 5, 5200, 1.2, [[0, .25], [.16, 0, .5]], { rate: 330, depth: .9, soft: .0006 }), sr, t - gap * .5, .35);
  return edges(x, sr, 0.0002, 0.16);
}

/** 판돈 한 무더기가 비단을 쓸며 밀려온다 */
export function* coinPour(sr, seed) {
  const r = makeRng(seed), D = 2.15, ch = [buf(sr, D), buf(sr, D)], H = [];
  const den = envelope([[0, 10], [.10, 58], [.24, 74], [.38, 26], [.52, 70], [.70, 62], [.86, 22], [1.0, 44], [1.16, 26], [1.4, 9], [1.72, 2]]);
  for (let t = 0.01; t < 1.72;) { H.push(t); t += -Math.log(1 - r() * .999) / Math.max(2, den(t)); }
  const lev = envelope([[0, .35], [.16, .9], [.36, .6], [.56, 1], [.84, .55], [1.02, .85], [1.75, .36]]);
  let k = 0;
  for (const t of H) {
    const v = lev(t) * (.10 + .95 * Math.pow(r(), 2.6)), f = 3100 * (1 + (r() - .5) * .42), p = clamp(.5 + (t / 1.7 - .5) * .5 + (r() - .5) * .55), s = (r() * 1e6) | 0;
    for (let c = 0; c < 2; c++) { const q = makeRng(s); coinHit(ch[c], sr, t + (c ? .00025 : 0) * (p - .5), v * .62 * Math.sqrt(c ? p : 1 - p) * 1.4, f, .34 + .42 * (s % 7) / 7, q, .15); }
    if (v > .22) mix(ch[p > .5 ? 1 : 0], yield* tinkle(sr, s, v), sr, t, .42 * v);
    if (v > .45 && r() < .6) yield* chatter(ch[p > .5 ? 1 : 0], sr, t + .006, v * .42, r, 3 + r.int(4));
    if ((++k & 7) === 0) yield;
  }
  for (let c = 0; c < 2; c++) {
    mix(ch[c], yield* rub(sr, 1.75, seed + 3 + c, (t) => 1500 + 900 * lev(t), .7, [[0, 0], [.2, .5], [.7, .55], [1.2, .28], [1.75, 0]], { rate: 220, depth: .45, soft: .003 }), sr, 0, .13);
    mix(ch[c], yield* rub(sr, 1.75, seed + 6 + c, 175, .8, [[0, 0], [.18, .8], [.6, .8], [1.1, .3], [1.6, 0]], { rate: 38, depth: .6, soft: .010 }), sr, 0, .24);
    edges(ch[c], sr, 0.004, 0.3);
  }
  yield* padThump(ch[0], sr, .05, .35, seed + 8, 150); yield* padThump(ch[1], sr, .07, .35, seed + 9, 158);
  return ch;
}

// ───────────── 상과 나무 ─────────────

/** 옻칠 상을 손마디로 똑똑 */
export function* knock(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 0.66), gap = 0.168 + 0.032 * r(), d = 1 + (r() - .5) * .07;
  for (let k = 0; k < 2; k++) {
    const at = 0.003 + k * gap, v = (k ? .80 : 1) * (.92 + .16 * r()), e = d * (1 + (r() - .5) * .04);
    // 손가락 마디가 옻칠한 상판을 두드린다: 가운데 음역의 짧은 '똑', 통울림은 뒤에서 받치기만 한다
    yield* modes(x, sr, [[164, .07, .10], [236, .12, .10], [318, .17, .095], [421, .28, .10], [538, .46, .085], [676, .56, .072], [835, .62, .060], [1010, .60, .052], [1240, .56, .044], [1530, .46, .036], [1890, .34, .030], [2380, .22, .024], [3150, .11, .018]]
      .map(([f, a, T]) => [f * e * (1 + (r() - .5) * .035), a * v * (.65 + .7 * r()), T, r() * 6.28, .0004]), at);
    mix(x, yield* hit(sr, .06, seed + 3 + k, 520, 2700, .0075, .0004), sr, at, 1.25 * v);
    mix(x, yield* hit(sr, .02, seed + 6 + k, 2600, 8000, .0016, .0002), sr, at, .34 * v);
  }
  return edges(x, sr, 0.0004, 0.12);
}

/** 삐걱임: 붙었다 미끄러지는 불규칙한 펄스가 나무의 공진을 두드린다 */
function* creak(sr, dur, seed, rateOf, ampOf, reson, jit, soft = 3600, snag = 0) {
  const n = Math.round(dur * sr), src = new Float32Array(n), r = makeRng(seed); let drift = 0, alt = 0, dbl = 0, step = 0, hold = 0, dip = 1;
  for (let i = 20; i < n - 4;) {
    if (snag && --hold < 0) { hold = 6 + r.int(26); dbl = r() < .55 ? .25 + .6 * r() : 0; step = (r() - .5) * .10 * snag; dip = r() < .22 ? .25 : .7 + .5 * r(); }
    alt = 1 - alt; const t = i / sr, R = rateOf(t) * (1 + step), rough = 1 - smooth(60, 170, R), a = ampOf(t) * (snag ? dip * (1 - snag * dbl * alt) : 1) * (1 - .45 * rough + (r() - .5) * (.16 + 1.1 * rough + .3 * snag));
    src[i] += a; src[i + 1] -= a * .4; if (r() < .15 + .3 * rough) src[Math.min(n - 1, i + 30 + r.int(70))] += a * .3;
    drift = drift * .8 + (r() - .5) * jit; // 이웃한 펄스끼리는 비슷하게 어긋난다
    i += Math.max(24, Math.round(sr / R * (1 + drift + (r() - .5) * jit * (.4 + 4 * rough))));
  }
  yield* filt(src, sr, ['lp', soft, .6], ['lp', soft * 1.5, .6]);
  const out = new Float32Array(n), y = new Float32Array(n);
  for (const [f, Q, g] of reson) { y.set(src); yield* filt(y, sr, ['bp', f * (1 + (r() - .5) * .04), Q]); mix(out, y, sr, 0, g * Math.sqrt(Q)); }
  return out;
}

/** 나무 탈이 뒤틀리며 나는 소리: 짧게 '뜩' 걸렸다가 '끼이익' 하고 미끄러진다 */
export function* maskCreak(sr, seed) {
  const r = makeRng(seed), F = 1 + (r() - .5) * .12, x = buf(sr, 1.25), R = [[540, 7, .55], [767, 8.4, .85], [1110, 11, 1.0], [1590, 11, .95], [2220, 11, .80], [3220, 10, .63], [4660, 8.4, .47], [7120, 7, .32]].map(([f, q, g]) => [f * F * (1 + (r() - .5) * .05), q, g]);
  // 마찰로 붙었다 미끄러지기를 1초에 수백 번: 펄스가 고르기 때문에 음정 섞인 신음으로 들린다
  const go = function* (at, d, a, b, c, g, k) {
    const e = envelope([[0, 0], [d * .16, .75, 1.4], [d * .45, 1, 's'], [d * .72, .62], [d, 0, .8]]);
    mix(x, yield* creak(sr, d, seed + k, (t) => { const u = t / d; return F * (u < .5 ? lerp(a, b, smooth(0, .5, u)) : lerp(b, c, smooth(.5, 1, u))); }, e, R, .020, 4900, .08), sr, at, 3.0 * g);
    mix(x, yield* rub(sr, d, seed + 5 + k, 1700, .7, (t) => e(t), { rate: 260, depth: .6, soft: .0014 }), sr, at, .10 * g);
  };
  const d1 = .09 + .05 * r(), t2 = d1 + .05 + .07 * r(), d2 = .50 + .22 * r(), b = 470 + 90 * r();
  yield* go(.004, d1, b * .60, b * .78, b * .64, .50, 20); yield* go(t2, d2, b * (.34 + .08 * r()), b, b * (.94 + .10 * r()), 1, 40);
  // 마지막에 '딱' 하고 자리를 잡는다
  const e = t2 + d2 * .98; yield* modes(x, sr, [[352, .12, .07], [640, .14, .05], [1090, .10, .034], [1830, .06, .022]].map(([f, g, T]) => [f * F * (1 + (r() - .5) * .06), g, T, r() * 6]), e);
  mix(x, yield* hit(sr, .03, seed + 2, 600, 4200, .003), sr, e, .16);
  yield* filt(x, sr, ['hp', 250, .7]); return edges(x, sr, .003, .14);
}
/** 처마 고리에 걸린 등롱이 바람에 흔들린다: 쇠고리가 쇠못을 비비는 짧은 '끽, 끽' */
export function* lanternCreak(sr, seed) {
  const r = makeRng(seed), x = buf(sr, 2.0), F = 1 + (r() - .5) * .14, n = 2 + r.int(2); let at = .02;
  for (let i = 0; i < n; i++) {
    const d = .085 + .07 * r(), f = F * (i & 1 ? 545 : 640) * (1 + (r() - .5) * .05), g = [1, .62, .38][i];
    const y = yield* creak(sr, d, seed + 11 * i, (t) => f * (1 - .05 * t / d + .010 * Math.sin(TAU * 31 * t)), envelope([[0, 0], [d * .25, .7, 1.5], [d * .5, 1], [d * .78, .4], [d, 0, .7]]), [[1010, 9, 1], [1390, 12, .4], [2060, 14, .7], [2620, 13, .55], [3580, 12, .4], [5150, 10, .28], [7100, 8, .12]].map(([q, Q, a]) => [q * F, Q, a]), .010, 5200);
    mix(x, y, sr, at, g * 3.6); mix(x, yield* rub(sr, d * 1.2, seed + 3 + i, 3800, .8, [[0, 0], [d * .4, .3], [d * 1.2, 0]], { rate: 300, depth: .6 }), sr, at, .10 * g);
    at += i & 1 ? .62 + .25 * r() : .15 + .08 * r();
  }
  mix(x, yield* rub(sr, 1.5, seed + 4, (t) => 2300 + 500 * Math.sin(t * 5), .7, [[0, 0], [.3, .035], [.7, .018], [1.0, .03], [1.5, 0]], { rate: 70, depth: .7, soft: .004 }), sr, .1, 1); // 한지 부스럭
  return edges(x, sr, .003, .3);
}

/** 옻칠 단추를 누르는 작은 톡 */
export function* uiPress(sr, seed) {
  const x = buf(sr, .22), r = makeRng(seed); mix(x, yield* moktakHit(sr, .62, seed), sr, 0, .0);
  const f = 1010 * (1 + (r() - .5) * .06);
  yield* modes(x, sr, [[f, .46, .055, .3], [f * 1.63, .22, .035, 1], [f * 2.41, .10, .022, 2], [231, .34, .055, .4, .001], [352, .2, .04, .9, .001]], .0015);
  mix(x, yield* hit(sr, .02, seed + 1, 900, 5200, .0022, .0003), sr, .0015, .40);
  return edges(x, sr, .0004, .06);
}

/** 자개를 스치는 손끝 */
export function* uiHover(sr, seed) {
  const x = buf(sr, .30), r = makeRng(seed), g = [1481.6, 1666.8, 2222.4][seed % 3];
  mix(x, yield* rub(sr, .045, seed, 3600, 1.1, [[0, 0], [.010, .5], [.045, 0, .6]], { rate: 400, depth: .6, soft: .0008 }), sr, 0, .55);
  yield* modes(x, sr, [[620 * (1 + (r() - .5) * .06), .14, .028, .4, .0008], [g, .055, .17, 0, .004], [g * 2.005, .022, .11, 1, .003], [g * 3.01, .010, .07, 2, .002]], .008);
  return edges(x, sr, .001, .08);
}

// ───────────── 눈 ─────────────

/** 뽀드득: 눌린 눈이 켜켜이 무너지며 서로 붙었다 미끄러진다 */
export function* snowStep(sr, seed) {
  const r = makeRng(seed), x = buf(sr, .72), t2 = .15 + .05 * r(), k = 1 + (r() - .5) * .14;
  // 뒤꿈치가 눈 겉을 깨며 가라앉고(빠드득), 무게가 앞으로 넘어가며 앞꿈치가 마저 다진다
  for (const [at, d, g, c, i] of [[.004, .20 + .04 * r(), 1, 1150, 0], [t2, .17 + .05 * r(), .66 + .16 * r(), 1600, 1]]) {
    const e = envelope([[0, 0], [.014, .55, .7], [.040, 1, 's'], [d * .5, .46], [d, 0, .75]]);
    mix(x, yield* rub(sr, d, seed + 7 + i * 20, (t) => k * c * (1.25 - .35 * t / d), .50, e, { rate: 1100, depth: .62, soft: .0005 }), sr, at, 1.25 * g);
    mix(x, yield* rub(sr, d, seed + 8 + i * 20, k * 3900, .7, e, { rate: 1500, depth: .70, soft: .0003 }), sr, at, .40 * g);
    mix(x, yield* rub(sr, d, seed + 9 + i * 20, 330 * k, .8, e, { rate: 160, depth: .45, soft: .004 }), sr, at, .60 * g); // 푹 꺼지는 무게
    // 결정끼리 눌려 미끄러지는 '뽀드득'
    const q = .070 + .035 * r(), f = (i ? 330 : 250) * (1 + (r() - .5) * .2), ev = envelope([[0, 0], [q * .35, 1, 1.3], [q, 0]]);
    mix(x, yield* creak(sr, q, seed + 40 + i, (t) => f * (1 + .42 * t / q), ev, [[880, 5, .8], [1450, 5, 1], [2300, 5, .7], [3600, 4, .3]], .045, 4200), sr, at + .022 + .02 * r(), 1.35 * g);
    for (let j = 0; j < 20; j++) pop(x, sr, at + .006 + d * .9 * Math.pow(r(), 1.5), 1100 + 3600 * r(), 1.1, .0007 + .0020 * r(), .95 * g * Math.pow(r(), 2.2), r); // 드문드문 깨지는 살얼음
  }
  yield* filt(x, sr, ['hp', 150, .7], ['lp', 8200, .6]);
  return edges(x, sr, .002, .1);
}

/** 정자 마루에 올라서는 발: 두꺼운 널이 속으로 울고, 이음매가 가늘게 삐걱인다 */
export function* woodStep(sr, seed) {
  const r = makeRng(seed), x = buf(sr, .95), k = 1 + (r() - .5) * .10;
  for (const [at, g, f] of [[.004, 1, 1], [.115 + .03 * r(), .46, 1.22]]) { // 뒤꿈치, 앞꿈치
    yield* modes(x, sr, [[74, .62, .15], [118, .50, .13], [187, .34, .10], [262, .22, .085], [371, .13, .07], [540, .075, .05], [820, .035, .035]].map(([q, a, T]) => [q * k * f * (1 + (r() - .5) * .05), a * g, T, r() * 1.2, .0016]), at);
    mix(x, yield* hit(sr, .10, seed + Math.round(at * 1000), 70, 620, .016, .0022), sr, at, .62 * g);
    mix(x, yield* rub(sr, .10, seed + 3 + Math.round(at * 1000), 1500 * f, .6, [[0, 0], [.006, .16], [.03, .05], [.10, 0]], { rate: 420, depth: .6, soft: .001 }), sr, at, g); // 신에 묻은 눈가루
  }
  const f0 = 40 + 14 * r(), t0 = .16 + .05 * r(); // 이음매
  mix(x, yield* creak(sr, .34, seed + 21, (t) => f0 * (1 + .5 * Math.sin(3 * t)), envelope([[0, 0], [.07, .8, 's'], [.18, .45], [.34, 0]]), [[430, 9, .7], [760, 10, 1], [1240, 10, .5], [2050, 8, .2]], .06, 2600), sr, t0, .16 + .14 * r());
  yield* chest(x, sr, .35, 170, 560, 4); return edges(x, sr, .001, .2);
}

/** 도깨비불이 확 피어오른다 */
export function* flameWhoosh(sr, seed) {
  const r = makeRng(seed), D = 1.55, ch = [buf(sr, D), buf(sr, D)], pk = .20 + .05 * r();
  const F = Array.from({ length: 40 }, () => r()), fl = (t, s) => { const u = t * 17 + s, i = u | 0, f = u - i; return .62 + .62 * lerp(F[i % 40], F[(i + 1) % 40], f * f * (3 - 2 * f)); };
  for (let c = 0; c < 2; c++) {
    const w = yield* white(Math.round(D * sr), seed + c); yield* sweep(w, sr, (t) => 150 + 1050 * smooth(0, pk, t) * Math.exp(-Math.max(0, t - pk) / .24) + 120 * fl(t, c * 5), .62, 'bp');
    yield* shape(w, sr, (t) => Math.pow(smooth(0, pk, t), 1.5) * Math.exp(-Math.max(0, t - pk) / .27) * fl(t, c * 5) * (1 - smooth(1.2, 1.5, t))); mix(ch[c], w, sr, 0, 1.25);
    const l = yield* white(Math.round(D * sr), seed + 5 + c * (r() < 2 ? 1 : 0)); yield* filt(l, sr, ['lp', 150, .8], ['hp', 45, .7]); // 뱃속을 미는 낮은 공기
    yield* shape(l, sr, (t) => Math.pow(smooth(0, pk * .8, t), 2) * Math.exp(-Math.max(0, t - pk * .8) / .20)); mix(ch[c], l, sr, 0, 3.4);
    const h = yield* white(Math.round(D * sr), seed + 9 + c); yield* filt(h, sr, ['hp', 3300, .6], ['lp', 9500, .6]);
    yield* shape(h, sr, (t) => Math.pow(smooth(0, pk, t), 2.5) * Math.exp(-Math.max(0, t - pk) / .17) * fl(t, 9 + c)); mix(ch[c], h, sr, 0, .20);
  }
  // 귀기 어린 목소리: 숨이 '우–' 하고 울리는 관
  const f0 = [185.2, 246.94, 277.8][seed % 3];
  for (let c = 0; c < 2; c++) for (const [k, a] of [[1, .10], [2, .062], [3, .020], [4.01, .012]]) {
    const p = r() * 6; yield* glideMode(ch[c], sr, f0 * k * (1 + (c ? 1 : -1) * .003), (t) => -520 * Math.exp(-t / .07) - 160 * smooth(.35, 1.4, t) + 22 * Math.sin(TAU * 6.2 * t + p), (t) => a * Math.pow(smooth(.02, pk + .06, t), 1.5) * Math.exp(-Math.max(0, t - pk - .06) / .30) * (1 - smooth(1.2, 1.5, t)), p);
  }
  for (let i = 0; i < 26; i++) { const t = pk * .7 + .9 * Math.pow(r(), 1.6), c = r.int(2); grain(ch[c], sr, t, 1500 + 4200 * r() * r(), .0008 + .0018 * r(), .16 * Math.pow(r(), 2) * Math.exp(-t / .6), r() * 6); }
  for (const x of ch) edges(x, sr, .004, .2);
  return ch;
}

// 모음 공명을 지나는 숨. form=[[시작Hz, 끝Hz, 폭Hz, 세기],...]
function* vowelNoise(sr, n, seed, form, ev, src) {
  const out = new Float32Array(n), D = n / sr, t0 = src ? new Float32Array(n) : null;
  for (const [a, b, bw, g] of form) {
    let x = t0; if (src) x.set(src); else x = yield* white(n, seed + Math.round(a));
    yield* sweep(x, sr, (t) => lerp(a, b, smooth(0, D, t)), (a + b) / 2 / bw, 'bp'); mix(out, x, sr, 0, g);
  }
  return yield* shape(out, sr, ev);
}
// 목청 떨림: 숨 섞인 펄스열. 음높이는 32표본마다 새로 읽는다
function* glottis(n, sr, seed, fOf, open, jit) {
  const x = new Float32Array(n), r = makeRng(seed); let ph = 0, j = 0, a = 1, lp = 0;
  const run = (i, e) => {
    while (i < e) {
      const m = Math.min(e, i + 32); j += ((r() * 2 - 1) * jit - j) * .25; const d = fOf(i / sr) * (1 + j) / sr;
      for (; i < m; i++) {
        ph += d; if (ph >= 1) { ph -= 1; a = 1 - jit * 4 * r(); }
        let v = 0; if (ph < open) { const u = ph / open; v = Math.sin(Math.PI * u) * Math.sin(Math.PI * u * u); } // 둥근 열림, 빠른 닫힘
        lp += (v * a - lp) * .6; x[i] = lp - open * .33;
      }
    }
  };
  for (let i = 0; i < n; i += 6144) { run(i, Math.min(n, i + 6144)); yield; }
  return x;
}
/** 범 영감: 목구멍을 긁는 낮은 '크흐음'. 성대가 날카롭게 닫히고, 걸걸하게 세기가 들쭉날쭉하다 */
function* growl(sr, seed) {
  const r = makeRng(seed), d = 1.22 + .24 * r(), n = Math.round(d * sr), src = new Float32Array(n), k = 1 + (r() - .5) * .08, f0 = 91 * k, f1 = 70 * k, open = .56, out = buf(sr, d + .06);
  const nz = yield* white(n, seed + 3), ev = envelope([[0, 0], [d * .08, .55, .8], [d * .24, 1], [d * .52, .70], [d * .80, .28], [d, 0]]); let ph = 0, a = 1, sub = 0, dr = 0, q = 0;
  const run = (i, e) => {
    for (; i < e; i++) {
      if ((i & 31) === 0) dr += ((r() * 2 - 1) * .035 - dr) * .2;
      ph += lerp(f0, f1, Math.pow(i / n, .8)) * (1 + dr) / sr; if (ph >= 1) { ph -= 1; sub++; a = (1 - .70 * r()) * (sub & 1 ? 1 : .86) * (r() < .12 ? .35 : 1); }
      const u = ph / open; q += ((u < 1 ? Math.sin(Math.PI * Math.pow(u, 1.8)) : 0) * a - q) * .35; src[i] = (q - open * .35) * .80 + nz[i] * (.05 + q) * 1.40;
    }
  };
  for (let i = 0; i < n; i += 4096) { run(i, Math.min(n, i + 4096)); yield; }
  const y = new Float32Array(n);
  for (const [f, w, bw, g] of [[482, .72, 120, 1], [1190, .78, 170, .9], [2120, .85, 300, .5], [3800, .9, 480, .28]]) { y.set(src); yield* sweep(y, sr, (t) => k * f * lerp(1, w, smooth(0, d, t)), f / bw, 'bp'); mix(out, y, sr, 0, g); }
  yield* shape(out, sr, (t) => (t < d ? ev(t) : 0)); const h = yield* white(n, seed + 7); yield* filt(h, sr, ['hp', 1500, .6], ['lp', 6000, .6]); yield* shape(h, sr, ev); mix(out, h, sr, 0, .016);
  return edges(out, sr, .012, .12);
}

/** 덮으며 새는 한숨. 0 허생원(헛기침 섞인 '허어'), 1 연화 각시(가는 '하아'), 2 범 영감(그르렁) */
export function* foldSigh(sr, seed, who = 0) {
  if (who % 3 === 2) return yield* growl(sr, seed);
  const r = makeRng(seed);
  const V = [
    { d: 1.15, f0: [142, 88], jit: .022, open: .72, vo: .26, br: 1, F: [[640, 480, 150, 1], [1150, 900, 190, .72], [2450, 2300, 300, .40], [3500, 3250, 420, .22]], e: [[0, 0], [.09, .55, .9], [.24, 1], [.5, .62], [.85, .22], [1.15, 0]] },
    { d: 1.30, f0: [262, 188], jit: .014, open: .85, vo: .10, br: 1, F: [[800, 610, 170, .85], [1420, 1180, 210, .75], [2850, 2650, 320, .42], [4100, 3900, 480, .24]], e: [[0, 0], [.13, .50, 1.4], [.32, 1, 's'], [.62, .66], [1.0, .20], [1.3, 0]] },
  ][who % 3];
  const k = 1 + (r() - .5) * .07, d = V.d * (1 + (r() - .5) * .12), n = Math.round(d * sr), x = buf(sr, d + .06), sc = d / V.d;
  const ev = envelope(V.e.map(([t, v, c]) => [t * sc, v, c])), F = V.F.map(([a, b, w, g]) => [a * k, b * k, w, g]);
  const g = yield* glottis(n, sr, seed + 1, (t) => k * lerp(V.f0[0], V.f0[1], Math.pow(t / d, .8)), V.open, V.jit);
  mix(x, yield* vowelNoise(sr, n, seed, F, ev, null), sr, 0, 1.9 * V.br);
  mix(x, yield* vowelNoise(sr, n, seed, F, (t) => ev(t) * Math.sqrt(Math.max(0, 1 - t / d)), g), sr, 0, 3.4 * V.vo);
  // 숨길의 바람 소리
  const h = yield* white(n, seed + 7); yield* filt(h, sr, ['hp', 1800, .6], ['lp', 7000, .6]); yield* shape(h, sr, ev); mix(x, h, sr, 0, .07 * V.br);
  return edges(x, sr, .012, .12);
}

/** 도깨비 하나가 꺼진다: 빨려들고, 훅, 긴 한숨처럼 가라앉는 귀성, 연기, 쿵 */
export function* flameOut(sr, seed) {
  const r = makeRng(seed), D = 3.3, ch = [buf(sr, D), buf(sr, D)], T = .46 + .05 * r();
  for (let c = 0; c < 2; c++) {
    // 빨려드는 바람
    const w = yield* white(Math.round((T + .02) * sr), seed + c); yield* sweep(w, sr, (t) => 260 + 1900 * Math.pow(t / T, 2.2), 1.0, 'bp'); yield* shape(w, sr, (t) => Math.pow(clamp(t / T), 2.6) * (1 - smooth(T - .008, T + .012, t))); mix(ch[c], w, sr, 0, 1.5);
    // 훅
    const p = yield* white(Math.round(.7 * sr), seed + 4 + c); yield* sweep(p, sr, (t) => 190 + 900 * Math.exp(-t / .07), .6, 'bp'); yield* shape(p, sr, (t) => Math.min(1, t / .006) * Math.exp(-t / .12)); mix(ch[c], p, sr, T, 1.7);
    // 연기
    const s = yield* white(Math.round(2.4 * sr), seed + 8 + c); yield* sweep(s, sr, (t) => 5200 * Math.exp(-t / 1.1) + 900, .7, 'bp'); roughen(s, sr, seed + 31 + c, 45, .6, .01); yield* shape(s, sr, (t) => smooth(0, .12, t) * Math.exp(-t / .62)); mix(ch[c], s, sr, T + .03, .20);
  }
  // 가라앉는 귀성: 숨 섞인 목소리가 두 옥타브 가까이 스러진다
  const top = [370.4, 415.7, 329.3][seed % 3], m = Math.round(2.5 * sr), cry = (t) => top * Math.pow(2, (-1750 * (1 - Math.exp(-t / .75)) + (16 + 46 * t) * Math.sin(TAU * (5.2 - .5 * t) * t)) / 1200);
  const FM = [[520, 330, 120, 1], [980, 720, 170, .5], [2500, 2200, 320, .16], [3600, 3300, 450, .07]], fade = (t) => Math.min(1, t / .02) * Math.exp(-t / .58) * (1 - smooth(1.9, 2.45, t));
  for (let c = 0; c < 2; c++) {
    const g = yield* glottis(m, sr, seed + 21 + c, (t) => cry(t) * (c ? 1.004 : .997), .86, .02);
    mix(ch[c], yield* vowelNoise(sr, m, seed + 23 + c, FM, fade, g), sr, T, .92);
    mix(ch[c], yield* vowelNoise(sr, m, seed + 27 + c, FM, (t) => fade(t) * (1 + .4 * Math.sin(TAU * 5.2 * t)), null), sr, T, 1.5);
    for (const [k, a] of [[1, .050], [2, .014]]) { const p = r() * 6; yield* glideMode(ch[c], sr, top * k, (t) => 1200 * Math.log2(cry(t) / top), (t) => a * fade(t), p, T); }
  }
  // 땅으로 스며드는 낮은 공기
  for (let c = 0; c < 2; c++) {
    const l = yield* white(Math.round(1.6 * sr), seed + 12 + c); yield* filt(l, sr, ['lp', 95, .8], ['hp', 32, .7]); yield* shape(l, sr, (t) => smooth(0, .07, t) * Math.exp(-t / .34)); mix(ch[c], l, sr, T - .02, 5.2);
  }
  for (let i = 0; i < 30; i++) { const t = T + .05 + 1.6 * Math.pow(r(), 1.7); grain(ch[r.int(2)], sr, t, 1400 + 3800 * r(), .001 + .002 * r(), .10 * Math.pow(r(), 2) * Math.exp(-(t - T) / .8), r() * 6); }
  for (const x of ch) edges(x, sr, .004, .5);
  return ch;
}

/** 낮은 울림: 마루 밑에서 올라오는 기운 */
export function* rumble(sr, seed) {
  const r = makeRng(seed), D = 3.4, ch = [buf(sr, D), buf(sr, D)], W = [1.1 + .5 * r(), 2.3 + r(), 4.1 + r()], P = [r() * 6, r() * 6, r() * 6];
  const ev = envelope([[0, 0], [.45, .75, 1.6], [1.1, 1, 's'], [2.0, .62], [3.4, 0, .8]]), un = (t) => .72 + .18 * Math.sin(W[0] * TAU * t + P[0]) + .12 * Math.sin(W[1] * TAU * t + P[1]) + .08 * Math.sin(W[2] * TAU * t + P[2]);
  const mono = yield* white(Math.round(D * sr), seed); yield* filt(mono, sr, ['lp', 62, .9], ['lp', 78, .7], ['hp', 24, .7]); yield* shape(mono, sr, (t) => ev(t) * un(t));
  for (let c = 0; c < 2; c++) {
    mix(ch[c], mono, sr, 0, 13);
    const m = yield* white(Math.round(D * sr), seed + 3 + c); yield* filt(m, sr, ['bp', 118, .8], ['lp', 260, .7]); yield* shape(m, sr, (t) => ev(t) * un(t + .2) * .9); mix(ch[c], m, sr, 0, 2.2);
    // 창살과 상다리가 덜덜 떤다
    const y = yield* creak(sr, D, seed + 11 + c, () => 27 + 4 * (c ? 1 : -1), (t) => Math.pow(ev(t), 2) * un(t) * .5, [[290, 8, .8], [470, 9, .7], [810, 9, .4], [1350, 8, .22]], .12, 1800); mix(ch[c], y, sr, 0, .5);
    yield* drive(ch[c], 1.2, .95); yield* chest(ch[c], sr, .7, 160, 560, 4.5); edges(ch[c], sr, .02, .6);
  }
  return ch;
}

// ───────────── 닭 ─────────────

export const CROW = {
  f0: 772, long: 1.0, formants: [[991, 1.75, .04], [1220, 2.3, .46], [1678, 5.5, .82], [2263, 8.4, .83], [2612, 5.1, .095], [5640, 4.9, .08], [6740, 3.5, .047]],
  jit: .36, shim: .67, base: .011, baseShim: .09, sub: .32, wild: .13, width: .21, breath: .25,
};
/**
 * 새벽 닭: 꼬–끼–오오오. 목청 펄스가 목과 부리의 공명을 지난다.
 * 실제 수탉처럼 센 대목에서 펄스의 간격과 세기가 제멋대로 흔들려 거칠게 깨지고, 끝으로 갈수록 맑아진다
 */
export function* rooster(sr, seed, o = {}) {
  const P = { ...CROW, ...o }, r = makeRng(seed), k = P.f0 / 815 * (1 + (r() - .5) * .04), L = P.long * (1 + (r() - .5) * .22), W = P.wild;
  const a = .03 + .02 * r(), s2 = a + .33 + .05 * r(), s3 = s2 + .27 + .05 * r(), e3 = s3 + L, D = e3 + .5, n = Math.round(D * sr);
  const f0 = envelope([[0, 610], [a + .03, 650], [a + .11, 700], [a + .18, 660], [a + .25, 560], [s2 - .02, 740], [s2 + .05, 905], [s2 + .14, 880], [s2 + .24, 790], [s3, 800], [s3 + .10, 868], [s3 + L * .3, 850], [s3 + L * .55, 822], [e3 - .12, 800], [e3, 770], [e3 + .10, 690], [e3 + .22, 560]].map(([t, f]) => [t, f * k, 's']));
  const am = envelope([[0, 0], [a, 0], [a + .02, .34], [a + .08, .5], [a + .18, .42], [a + .25, 0], [s2 - .015, 0], [s2 + .02, .9], [s2 + .09, 1], [s2 + .18, .62], [s2 + .235, .26], [s3 - .01, .36], [s3 + .05, .92], [s3 + L * .25, 1], [s3 + L * .5, .82], [e3 - .15, .70], [e3, .55], [e3 + .07, .36], [e3 + .2, .10], [e3 + .28, 0]]);
  // 거침: 0 맑음 ~ 1 깨짐
  const ro = envelope([[0, .7], [a + .05, .65], [a + .25, .9], [s2, .5], [s2 + .05, .15], [s2 + .15, .25], [s2 + .2, .85], [s3 + .06, .9], [s3 + L * W * .8, .8], [s3 + L * W, .12], [e3 - .1, .05], [e3 + .04, .25], [e3 + .08, .85], [e3 + .28, 1]]);
  const src = new Float32Array(n), hw = P.width * .001 * sr, pulse = (pos, amp) => {
    const i0 = Math.max(0, Math.ceil(pos - hw)), i1 = Math.min(n - 1, Math.floor(pos + hw));
    for (let i = i0; i <= i1; i++) { const u = (i - pos) / hw; src[i] += amp * (.5 + .5 * Math.cos(Math.PI * u)) * (1 - 1.15 * u); }
  };
  let t = a, alt = 1, dr = 0, q = 0;
  while (t < e3 + .28) {
    const c = ro(t), f = f0(t) * (1 + .004 * Math.sin(TAU * 7 * t)), j = P.base + P.jit * c * c;
    dr = dr * .6 + (r() - .5) * j * 1.6; alt = -alt;
    const sb = P.sub * smooth(.3, .9, c) * (.4 + .6 * r());
    pulse(t * sr, am(t) * Math.max(.05, 1 + (r() - .5) * 2 * (P.baseShim + P.shim * c * c)) * (1 + alt * sb));
    t += 1 / f * Math.max(.4, 1 + dr + (r() - .5) * j); if ((++q & 255) === 0) yield;
  }
  // 숨이 새는 소리도 같은 목을 지난다
  const w = yield* white(n, seed + 5); for (let i = 0; i < n;) { const m = Math.min(n, i + 64), g = P.breath * am(i / sr) * (.5 + 1.6 * ro(i / sr)); for (; i < m; i++) src[i] += w[i] * g; }
  yield;
  const x = new Float32Array(n), y = new Float32Array(n);
  for (const [f, Q, g] of P.formants) { y.set(src); yield* filt(y, sr, ['bp', f * (.985 + .03 * r()), Q]); mix(x, y, sr, 0, g); }
  yield* filt(x, sr, ['hp', 420, .7]);
  return edges(x, sr, .004, .05);
}
