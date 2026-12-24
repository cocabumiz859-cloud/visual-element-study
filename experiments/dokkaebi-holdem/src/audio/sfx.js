// 효과음 목록: 이름마다 변주 수, 목표 라우드니스, 잔향으로 보내는 양, 그리는 법.
// gen 은 모노 배열, [왼쪽, 오른쪽], 또는 { dry, gaya, geo } 층 묶음을 돌려준다(gaya·geo 층은 각 악기 울림통을 거친다).
import { makeRng, mix, edges, filt } from './dsp.js';
import * as F from './foley.js';
import * as D from './drums.js';
import { pluckJob } from './hand.js';
import { hz } from './score.js';
import { PLUCK_PRE } from './strings.js';
import { daegeum } from './winds.js';
import { stir, huff } from './stir.js';

/** 뜯은 음 여러 개를 한 층에 그린다. list=[[초, 음, 세기, 주법, 길이],...] */
function* strum(sr, dur, inst, list, seed) {
  const x = new Float32Array(Math.round(dur * sr)); let k = 0;
  for (const [t, n, vel, orn = '', ring = 1.2] of list) mix(x, yield* pluckJob(inst, { n, vel, orn, ring }, seed + k++).gen(sr), sr, t + .02 - PLUCK_PRE);
  return edges(x, sr, .001, .35);
}
/** 장구 가락. list=[[초, 'K'|'T'|'O'|'g'|'r', 세기],...] 왼쪽에 북편, 오른쪽에 채편 */
function* janggu(sr, dur, list, seed) {
  const ch = [new Float32Array(Math.round(dur * sr)), new Float32Array(Math.round(dur * sr))]; let k = seed * 17;
  const put = (x, t, g, p) => { mix(ch[0], x, sr, t + .02, g * Math.cos(p)); mix(ch[1], x, sr, t + .02, g * Math.sin(p)); };
  for (const [t, c, v] of list) {
    k += 7;
    if (c === 'K' || c === 'O') put(yield* D.kung(sr, v, k), t, .8, .68);
    if (c === 'T' || c === 'O') put(yield* D.deok(sr, v * .9, k + 1, .3), t + .004, .55, .95);
    if (c === 'g') { put(yield* D.deok(sr, v * .5, k + 1, .5), t - .075, .5, .95); put(yield* D.deok(sr, v, k + 2, .3), t, .55, .95); }
    if (c === 'r') for (let j = 0, u = 0; j < 5; j++) { put(yield* D.deok(sr, v * (.85 - .13 * j), k + j, .55), t + u, .45, .95); u += .052 - .003 * j; }
  }
  return ch;
}
function* breath(sr, dur, at, notes, g, seed) {
  const x = new Float32Array(Math.round(dur * sr)); let k = 0;
  const L = notes.map(([t, n, d, v, o = {}]) => ({ t, d, f: hz(n), v, leg: k++ > 0, ...o })), z = L[L.length - 1];
  mix(x, yield* daegeum(sr, { dur: z.t + z.d + .35, seed, notes: L }), sr, at + .02, g);
  return edges(x, sr, .002, .1);
}
const dup = (x, g) => { const y = new Float32Array(x.length); for (let i = 0; i < y.length; i++) y[i] = x[i] * g; return y; };
const pair = (a, b, g) => { for (let i = 0; i < a.length; i++) a[i] += (b[i] || 0) * g; };

const WIN_SMALL = [
  { d: 2.7, g: [[0, 'G3', .50], [.068, 'C4', .52], [.134, 'D4', .56], [.198, 'G4', .64], [.292, 'C4', .62, '', 1.8], [.300, 'C5', .92, 'v', 1.8]], j: [[.30, 'O', .62]], b: .42 },
  { d: 2.8, g: [[0, 'D5', .74], [.092, 'C5', .58], [.18, 'A4', .56], [.268, 'G4', .58], [.40, 'C4', .55, '', 1.7], [.43, 'C5', .90, 'v', 1.8]], j: [[.43, 'O', .60], [.79, 'T', .34], [.95, 'K', .42]], b: .80 },
  { d: 2.7, g: [[0, 'G4', .45], [.086, 'G4', .55], [.168, 'G4', .66], [.246, 'G4', .78], [.325, 'G3', .60, '', 1.6], [.334, 'D5', .88, 'j', .5], [.70, 'C5', .70, 'v', 1.6]], j: [[.334, 'O', .60], [.70, 'g', .34]], b: .74 },
];
const G1 = [[0, 'O', .85], [.4, 'g', .6], [.6, 'K', .7], [1.0, 'r', .55], [1.2, 'K', .8], [1.6, 'g', .62], [1.8, 'K', .75], [2.2, 'r', .7], [2.4, 'O', 1]];
const WIN_BIG = [
  { g: [[0, 'G3', .6], [.004, 'G4', .82], [.4, 'A4', .62], [.6, 'C5', .84, 'j', .4], [1.0, 'D5', .66], [1.2, 'E5', .90, 'j', .2], [1.4, 'D5', .62], [1.6, 'C5', .62], [1.8, 'D5', .84], [2.0, 'C5', .6], [2.2, 'A4', .62], [2.30, 'G3', .6, '', 2.4], [2.335, 'C4', .66, '', 2.4], [2.37, 'G4', .72, '', 2.4], [2.405, 'C5', 1.0, 'v', 2.4]],
    w: [[0, 'D5', .34, .5], [.35, 'E5', .25, .55], [.6, 'G5', .58, .72, { vib: 1 }], [1.2, 'A5', .3, .7], [1.5, 'G5', .3, .66], [1.8, 'C6', 1.75, .82, { vib: 1.2, swell: .3 }]] },
  { g: [[0, 'C4', .6], [.004, 'C5', .84], [.2, 'D5', .56], [.4, 'E5', .64], [.6, 'G5', .86, 'j', .3], [1.0, 'E5', .62], [1.2, 'D5', .86, 'v', .3], [1.6, 'E5', .58], [1.7, 'D5', .54], [1.8, 'C5', .82], [2.0, 'A4', .6], [2.2, 'G4', .62], [2.30, 'G3', .6, '', 2.4], [2.335, 'D4', .62, '', 2.4], [2.37, 'G4', .70, '', 2.4], [2.405, 'C5', 1.0, 'v', 2.4]],
    w: [[0, 'G5', .5, .66, { gr: [200, 0], grd: .06 }], [.6, 'E5', .3, .58], [.9, 'D5', .3, .55], [1.2, 'E5', .3, .62], [1.5, 'G5', .3, .7], [1.8, 'G5', 1.85, .84, { gr: [240, 0], grd: .07, vib: 1.2, end: 'rise', rise: 60 }]] },
];
const LOSE = [
  { g: [[.38, 'G4', .66, 'V', .7], [1.10, 'F4', .42, '', .3], [1.32, 'Eb4', .44, '', .3], [1.54, 'D4', .60, 'k', .7], [2.24, 'C4', .56, 't', 1.7]], k: [[0, 'G2', .50, '', .3], [.075, 'C3', .5, '', .3], [.15, 'C2', .85, '', 2.2], [2.26, 'G2', .62, 'V', 1.6]],
    w: [[1.52, [[0, 'Eb5', .28, .36], [.28, 'D5', .34, .40], [.62, 'C5', 1.35, .42, { end: 'fall', fall: 230, vib: .8, rel: .4 }]]]] },
  { g: [[.10, 'C5', .62, 'v', .5], [.62, 'Bb4', .46, '', .3], [.86, 'G4', .60, 'V', .8], [1.62, 'F4', .40, '', .25], [1.82, 'D4', .54, 'k', .6], [2.42, 'G3', .56, 't', 1.6]], k: [[0, 'C2', .8, '', 1.6], [1.62, 'Eb3', .55, 'k', .6], [2.42, 'G2', .72, 'V', 1.7]],
    w: [[1.60, [[0, 'G5', .30, .34], [.30, 'F5', .22, .34], [.52, 'D5', 1.40, .40, { gr: [110], grd: .16, end: 'fall', fall: 260, vib: .7, rel: .45 }]]]] },
];

const bell = (hits, f, len) => function* (sr, v) {
  const r = makeRng(881 + v * 13), ch = [new Float32Array(Math.round(len * sr)), new Float32Array(Math.round(len * sr))], F0 = f * (1 + (r() - .5) * .01);
  for (const [t, a] of hits[v % hits.length]) for (let c = 0; c < 2; c++) { const q = makeRng(v * 100 + Math.round(t * 1000) + c * 7); yield* D.bellTap(ch[c], sr, t, a, F0, q, .4); }
  for (const x of ch) edges(x, sr, .0002, .8);
  return ch;
};

// 별자리: 별이 하나씩 켜질 때마다 한 음씩 올라 다섯째 별이 풍경과 같은 음(C7)에 닿는다. 내가 이겼으면 평조, 도깨비가 이겼으면 계면조
const STAR_NOTES = ['D6', 'Eb6', 'E6', 'F6', 'G6', 'A6', 'Bb6', 'C7'];
export const STAR_STEPS = { warm: [0, 2, 4, 5, 7], cool: [1, 3, 4, 6, 7] };

/**
 * 이름: { n 변주 수, who 도깨비 셋의 소리가 차례로 들어 있음, l 목표 LUFS(순간 최댓값. 배열이면 변주마다 돌아가며), top 허용 봉우리(없으면 1.5), p 정자 잔향, v 골짜기 잔향, pr 음높이 흔들림(±센트), gr 세기 흔들림(±dB), cap 동시 발음, pri 굽는 순서, duck 음악 낮춤(dB), gen }
 */
export const SFX = {
  uiHover: { n: 3, l: -36, p: .10, v: 0, pr: 20, gr: 1.5, cap: 2, pri: 0, gen: (sr, v) => F.uiHover(sr, 300 + v) },
  uiPress: { n: 3, l: -28, p: .16, v: 0, pr: 30, gr: 1, cap: 3, pri: 0, gen: (sr, v) => F.uiPress(sr, 330 + v * 3) },
  uiConfirm: { n: 3, l: -22, p: .30, v: .05, pr: 6, gr: .8, cap: 2, pri: 0, *gen(sr, v) {
    const A = [['G4', 'D5'], ['A4', 'D5'], ['D4', 'G4']][v], dry = new Float32Array(Math.round(.6 * sr));
    mix(dry, yield* D.moktakHit(sr, .30, 40 + v), sr, .02, .28); mix(dry, yield* D.kung(sr, .42, 50 + v), sr, .10, .40); // 낙관을 꾹 눌러 찍듯
    return { dry: edges(dry, sr, .001, .1), gaya: yield* strum(sr, 2.1, 'gaya', [[0, A[0], .50, '', 1], [.088, A[1], .72, 'v', 1.3]], 60 + v * 5) };
  } },
  cardDeal: { n: 4, l: -27, p: .14, v: 0, pr: 55, gr: 1.8, cap: 6, pri: 0, gen: (sr, v) => F.cardDeal(sr, 101 + v * 7) },
  cardFlip: { n: 4, l: -24, p: .16, v: 0, pr: 50, gr: 1.5, cap: 4, pri: 0, gen: (sr, v) => F.cardFlip(sr, 131 + v * 7) },
  cardSlide: { n: 3, l: -28, p: .12, v: 0, pr: 60, gr: 1.5, cap: 4, pri: 0, gen: (sr, v) => F.cardSlide(sr, 161 + v * 7) },
  coin: { n: 4, l: -26, p: .16, v: 0, pr: 45, gr: 1.8, cap: 6, pri: 0, gen: (sr, v) => F.coin(sr, 191 + v * 7) },
  coinStack: { n: 3, l: -23, p: .16, v: 0, pr: 35, gr: 1.5, cap: 4, pri: 0, gen: (sr, v) => F.coinStack(sr, 221 + v * 7) },
  knock: { n: 4, l: -21.5, p: .11, v: .01, pr: 35, gr: 1.2, cap: 3, pri: 0, gen: (sr, v) => F.knock(sr, 251 + v * 7) },
  coinPour: { n: 3, l: -19.5, p: .18, v: 0, pr: 25, gr: 1, cap: 2, pri: 1, duck: 2, gen: (sr, v) => F.coinPour(sr, 281 + v * 7) },
  foldSigh: { n: 6, who: true, l: -24.5, p: .26, v: .04, pr: 25, gr: 1, cap: 3, pri: 1, gen: (sr, v) => (v % 3 === 2 ? huff(sr, 311 + v * 7, (v / 3) | 0) : F.foldSigh(sr, 311 + v * 7, v % 3)) },
  stir: { n: 9, who: true, l: [-32, -33.5, -28.5], p: .24, v: .03, pr: 40, gr: 1.5, cap: 3, pri: 2, gen: (sr, v) => stir(sr, 761 + v * 7, v % 3, (v / 3) | 0) },
  heartbeat: { n: 3, l: -22, p: .05, v: 0, pr: 15, gr: .8, cap: 2, pri: 1, gen: (sr, v) => D.heartHit(sr, 1, 341 + v, .26 + v * .012) },
  buk: { n: 3, l: -17.5, p: .30, v: .10, pr: 14, gr: 1, cap: 4, pri: 1, duck: 1.5, gen: (sr, v) => D.bukHit(sr, .95, 371 + v * 3, 1.3) },
  cardBurn: { n: 3, l: -22, p: .22, v: .05, pr: 30, gr: 1, cap: 3, pri: 1, gen: (sr, v) => F.cardBurn(sr, 401 + v * 7) },
  flameWhoosh: { n: 3, l: -19, p: .24, v: .10, pr: 40, gr: 1.2, cap: 4, pri: 1, duck: 1.5, gen: (sr, v) => F.flameWhoosh(sr, 431 + v) },
  moktak: { n: 3, l: -22, p: .28, v: .05, pr: 12, gr: 1, cap: 3, pri: 1, gen: (sr, v) => D.moktakHit(sr, .9, 461 + v * 3) },
  jing: { n: 2, l: -14, p: .16, v: .34, pr: 8, gr: .8, cap: 2, pri: 1, duck: 4, late: 1.6, gen: (sr, v) => D.jingHit(sr, v ? .84 : 1, 491 + v, 122, 11) },
  winSmall: { n: 3, l: -15.5, p: .30, v: .06, pr: 0, gr: .5, cap: 2, pri: 2, duck: 4, *gen(sr, v) {
    const w = WIN_SMALL[v], dry = yield* janggu(sr, w.d, w.j, 70 + v), g = yield* strum(sr, w.d, 'gaya', w.g, 80 + v * 20);
    for (let c = 0; c < 2; c++) yield* D.bellTap(dry[c], sr, w.b, .10, 1975.5, makeRng(5 + v + c), .5);
    return { dry: dry.map((x) => edges(x, sr, .0005, .5)), gaya: g };
  } },
  star: { n: 8, l: -29.5, p: .34, v: .14, pr: 3, gr: 1, cap: 6, pri: 2, gen: (sr, v) => D.yanggeum(sr, hz(STAR_NOTES[v]), .55, 741 + v * 5) },
  levelUp: { macro: true, n: 5, l: -16, duck: 5 },
  flameOut: { n: 3, l: -15.5, p: .26, v: .22, pr: 25, gr: .8, cap: 2, pri: 2, duck: 4, late: .8, gen: (sr, v) => F.flameOut(sr, 521 + v) },
  winBig: { n: 2, l: -8.2, top: 3.4, p: .26, v: .14, pr: 0, gr: .3, cap: 1, pri: 2, duck: 12, late: .8, *gen(sr, v) {
    const w = WIN_BIG[v], d = 6.4, dry = yield* janggu(sr, d, G1, 90 + v), j = yield* D.jingHit(sr, .8, 560 + v, 122, 4);
    for (let c = 0; c < 2; c++) { mix(dry[c], j[c], sr, 2.42, .34); mix(dry[c], yield* D.bukHit(sr, .95, 95 + v, 1.3), sr, 2.42, .52); mix(dry[c], yield* D.bukHit(sr, .6, 97 + v, 1.3), sr, .02, .40); }
    { const m = yield* breath(sr, d, .6, w.w, .30, 700 + v); pair(dry[0], m, 1); yield; pair(dry[1], m, .82); yield; }
    return { dry: dry.map((x) => edges(x, sr, .0005, 1)), gaya: yield* strum(sr, d, 'gaya', w.g, 800 + v * 40), geo: yield* strum(sr, d, 'geo', [[0, 'C2', .85, '', 1.1], [1.2, 'G2', .7, '', 1], [2.4, 'C2', 1, '', 2.6]], 900 + v * 40) };
  } },
  lose: { n: 2, l: -12.2, top: 2.4, p: .30, v: .12, pr: 0, gr: .3, cap: 1, pri: 2, duck: 10, late: .8, *gen(sr, v) {
    const w = LOSE[v], d = 5.2, m = yield* breath(sr, d, w.w[0][0], w.w[0][1], .30, 720 + v);
    yield; const m2 = dup(m, .8); yield;
    return { dry: [m, m2], gaya: yield* strum(sr, d, 'gaya', w.g, 840 + v * 40), geo: yield* strum(sr, d, 'geo', w.k, 940 + v * 40) };
  } },
  windbell: { n: 3, l: -25, p: .20, v: .22, pr: 8, gr: 1.5, cap: 3, pri: 2, gen: bell([[[.01, .70], [.62, .34], [1.02, .20]], [[.01, .50], [.31, .62], [1.24, .26], [1.55, .14]], [[.01, .62], [.93, .22]]], 1975.5, 5.6) },
  maskCreak: { n: 3, l: -27.5, p: .22, v: .02, pr: 60, gr: 1.5, cap: 3, pri: 2, gen: (sr, v) => F.maskCreak(sr, 591 + v * 7) },
  snowStep: { n: 4, l: -27, p: .06, v: .05, pr: 60, gr: 1.5, cap: 7, pri: 0, gen: (sr, v) => F.snowStep(sr, 621 + v * 7) },
  woodStep: { n: 3, l: -25, p: .24, v: .02, pr: 40, gr: 1.2, cap: 4, pri: 0, gen: (sr, v) => F.woodStep(sr, 641 + v * 7) },
  lanternCreak: { n: 3, l: -34, p: .22, v: .04, pr: 60, gr: 1.5, cap: 2, pri: 2, gen: (sr, v) => F.lanternCreak(sr, 651 + v * 7) },
  rumble: { n: 2, l: -20.5, p: .10, v: .10, pr: 30, gr: 1, cap: 2, pri: 2, duck: 2, gen: (sr, v) => F.rumble(sr, 681 + v) },
  rooster: { n: 2, l: -21, p: .03, v: .75, pr: 12, gr: .6, cap: 1, pri: 3, duck: 5, late: 1.5, *gen(sr, v) {
    const x = new Float32Array(Math.round(6.6 * sr)), a = yield* F.rooster(sr, 711 + v * 7), b = yield* F.rooster(sr, 733 + v * 5, { f0: [905, 760][v], long: .85 });
    yield* filt(a, sr, ['lp', 3600, .5]); yield* filt(b, sr, ['lp', 1900, .5]); // 이웃 마을의 닭이 멀리서 받는다
    mix(x, a, sr, .01, 1); mix(x, b, sr, 3.35 + v * .4, .26); return edges(x, sr, .002, .4);
  } },
};

/** 여러 소리를 엮는 신호. 경(更)마다 북을 경 수만큼 치고 징으로 닫는다: 옛 밤시각 알림 */
export function macro(name, o, r) {
  if (name !== 'levelUp') return null;
  const n = Math.max(1, Math.min(5, Math.round(o.level || 1))), L = []; let t = 0, g = n > 3 ? .40 : .50;
  for (let i = 0; i < n; i++) { L.push({ name: 'buk', at: t, gain: .78 + .22 * (i + 1) / n, rate: 1 }); t += g * (1 + (r() - .5) * .03); g *= .955; }
  L.push({ name: 'jing', at: t + .16, gain: .92, rate: 1 });
  return L;
}

/** 음악·환경이 쓰는 낱소리 */
export const PERC = {
  kung: { n: 4, gen: (sr, v) => D.kung(sr, [.9, .8, .6, .45][v], 1201 + v * 5) },
  deok: { n: 4, gen: (sr, v) => D.deok(sr, [.85, .75, .6, .45][v], 1231 + v * 5, [.15, .25, .4, .6][v]) },
  roll: { n: 2, *gen(sr, v) { const x = new Float32Array(Math.round(.7 * sr)); for (let j = 0, u = .002; j < 5 + v; j++) { mix(x, yield* D.deok(sr, .7 - .09 * j, 1261 + v * 9 + j, .6), sr, u, .9); u += .050 - .002 * j; } return edges(x, sr, .0004, .1); } },
  rim: { n: 3, gen: (sr, v) => D.bukRim(sr, [.8, .65, .5][v], 1291 + v * 5) },
  bukM: { n: 3, gen: (sr, v) => D.bukHit(sr, [.8, .65, .5][v], 1321 + v * 5, 1.12) },
};
