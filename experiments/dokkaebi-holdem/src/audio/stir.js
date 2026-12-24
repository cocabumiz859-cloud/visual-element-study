// 도깨비의 기척. 사람 목소리는 내지 않고, 몸에 지닌 것이 내는 작은 소리로 누구인지 알린다.
// 허생원은 갓끈의 밀화 구슬이 달그락거리고, 연화 각시는 족두리의 떨잠이 파르르 떨고, 범 영감은 목구멍 깊이 그르렁댄다.
import { TAU, makeRng, clamp, cents, envelope, filt, modes, mix, edges, peak } from './dsp.js';
import { hit } from './drums.js';
import { rub, vowelNoise } from './foley.js';

// ───────────── 범 영감의 목: 성대 떨림과 숨을 목구멍 공명(직렬 포먼트)과 콧길에 통과시킨다 ─────────────

// 열쇠 그림의 칸: 시각, 음높이, 목청 세기, 숨 세기, 첫째·둘째·셋째 공명, 콧소리(0..1), 거칠기(0..1), 성대 열린 비율
const N = 10;

/** 그림 K 를 따라 목소리를 낸다. o = { f4, f5, bw:공명 너비 배율, tilt:목청의 부드러움(Hz), sub:한 번 걸러 약해지는 떨림, vib, am:[Hz, 깊이] } */
function* tract(sr, seed, K, o = {}) {
  const r = makeRng(seed), dur = K[K.length - 1][0], n = Math.round((dur + .08) * sr), out = new Float32Array(n), bw = o.bw || 1;
  const p = K[0].slice(), q = K[0].slice(), sm = 1 - Math.exp(-32 / (.0065 * sr)); // 입 모양은 한순간에 바뀌지 않는다
  const F = 7, B = new Float64Array(F), C = new Float64Array(F), A = new Float64Array(F), y1 = new Float64Array(F), y2 = new Float64Array(F);
  let zb = 0, zc = 0, za = 1, z1 = 0, z2 = 0, k = 0, ph = r(), jit = 0, amp = 1, odd = 0, tl = 0, tk = 0, nl = 0, slow = 0, aph = r();
  const pole = (i, f, b) => { const c = -Math.exp(-TAU * b / sr), d = 2 * Math.exp(-Math.PI * b / sr) * Math.cos(TAU * f / sr); B[i] = d; C[i] = c; A[i] = 1 - d - c; };
  const run = (i, e) => {
    while (i < e) {
      const m = Math.min(e, i + 32), t = i / sr; while (k < K.length - 2 && t >= K[k + 1][0]) k++;
      const a = K[k], b = K[Math.min(K.length - 1, k + 1)], u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0])) : 1;
      for (let j = 1; j < N; j++) { q[j] = a[j] + (b[j] - a[j]) * u; p[j] += (q[j] - p[j]) * (i ? sm : 1); }
      const [, f0, av, ah, f1, f2, f3, nz, ro, oq] = p; slow += ((r() * 2 - 1) - slow) * .06; jit += ((r() * 2 - 1) - jit) * .3;
      const hz = f0 * cents(28 * slow * 3 + (o.vib || 0) * Math.sin(TAU * 5.3 * t)) * (1 + jit * (.006 + .11 * ro)), w = bw * (1 + .7 * nz);
      pole(0, f1, (62 + f1 * .055) * w); pole(1, f2, (72 + f2 * .032) * w); pole(2, f3, (110 + f3 * .026) * w); pole(3, o.f4 || 3500, 240 * w); pole(4, o.f5 || 4300, 320 * w); pole(5, 270, 95); pole(6, 6200, 1400);
      { const zf = 270 + 680 * nz, c = -Math.exp(-TAU * 110 / sr), d = 2 * Math.exp(-Math.PI * 110 / sr) * Math.cos(TAU * zf / sr), g = 1 / (1 - d - c); za = g; zb = -d * g; zc = -c * g; }
      tk = 1 - Math.exp(-TAU * (o.tilt || 2600) * (.45 + .55 * av) / sr);
      for (; i < m; i++) {
        ph += hz / sr; if (ph >= 1) { ph -= 1; odd ^= 1; amp = (1 - (.05 + .75 * ro) * r()) * (odd ? 1 : 1 - (o.sub || 0)); }
        const x = ph / oq, fl = x < 1 ? 6.75 * x * x * (1 - x) : 0, dg = x < 1 ? 2 * x - 3 * x * x : 0; // 성대가 열렸다 탁 닫힌다
        tl += (dg * amp - tl) * tk; const wn = r() * 2 - 1; nl += (wn - nl) * .80;
        let v = tl * av * 1.5 + nl * ah * (.45 + .75 * fl);
        if (o.am) { aph += o.am[0] * (1 + .25 * jit) / sr; if (aph >= 1) aph -= 1; const s = Math.sin(Math.PI * aph); const dp = o.am[1] * clamp(av * 1.7); v *= 1 - dp + dp * s * s; }
        const z = za * v + zb * z1 + zc * z2; z2 = z1; z1 = v; v = z;
        for (let j = 0; j < F; j++) { const y = A[j] * v + B[j] * y1[j] + C[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; v = y; }
        out[i] = v;
      }
    }
  };
  for (let i = 0; i < n; i += 2048) { run(i, Math.min(n, i + 2048)); yield; }
  return out;
}

/** 나무탈 안쪽의 빈 울림과 입구멍 */
function* mask(x, sr, f = 1) { yield* filt(x, sr, ['hp', 85, .6], ['peak', 430 * f, 1.3, 4], ['peak', 1080 * f, 1.6, 3], ['peak', 2300 * f, 1.4, -3], ['lp', 5600, .6]); return x; }

//    시각  높이 목청 숨    F1   F2   F3    코  거침 열림
const GROWL = [
  [[0, 54, 0, .1, 380, 820, 2000, .1, .7, .5], [.10, 60, .55, .30, 400, 830, 2000, .1, .65, .5], [.30, 67, .95, .45, 440, 860, 2050, .1, .6, .47], [.56, 62, .80, .40, 420, 840, 2050, .1, .6, .48], [.80, 54, .36, .22, 380, 820, 2000, .2, .7, .52], [.98, 48, 0, 0, 360, 800, 2000, .2, .8, .6]],
  [[0, 60, 0, .1, 420, 860, 2050, 0, .6, .5], [.07, 70, .60, .40, 480, 880, 2050, 0, .60, .5], [.22, 78, 1.0, .60, 540, 920, 2100, 0, .62, .46], [.36, 80, .95, .64, 530, 950, 2150, .1, .66, .46], [.52, 74, .60, .40, 440, 900, 2100, .2, .65, .5], [.72, 60, .28, .20, 380, 840, 2050, .3, .7, .55], [.88, 50, 0, 0, 360, 820, 2000, .3, .8, .6]],
  [[0, 52, 0, .1, 360, 800, 1950, .1, .7, .5], [.06, 58, .50, .30, 390, 820, 1980, .1, .7, .5], [.16, 63, .80, .40, 420, 840, 2000, .1, .65, .48], [.27, 56, .22, .30, 390, 820, 1980, .1, .7, .55], [.36, 60, .60, .36, 410, 830, 2000, .1, .65, .5], [.52, 64, .90, .44, 440, 850, 2020, .1, .6, .47], [.74, 55, .40, .24, 390, 820, 1980, .2, .7, .52], [.92, 47, 0, 0, 360, 800, 1950, .2, .8, .6]],
];
function* growl(sr, seed, take) {
  const r = makeRng(seed + 5), g = .96 + .08 * r(), s = .94 + .12 * r(), K = GROWL[take].map((k) => { const a = k.slice(); a[0] *= s; a[1] *= g; return a; });
  const x = yield* tract(sr, seed, K, { f4: 2900, f5: 3700, tilt: 4600, bw: 1.15, sub: .35, am: [[23, .45], [24, .42], [21, .50]][take] }); return yield* mask(x, sr, .82);
}

/** 범 영감이 패를 덮는다: 낮게 그르렁대다가 김이 빠지며 긴 숨으로 풀린다 */
const HUFF = [
  [[0, 60, 0, .1, 430, 870, 2050, 0, .6, .5], [.07, 69, .60, .35, 480, 890, 2070, 0, .6, .5], [.20, 77, 1.0, .45, 540, 930, 2110, 0, .6, .46], [.40, 70, .80, .45, 500, 900, 2090, .05, .62, .5], [.60, 61, .40, .35, 440, 860, 2050, .1, .7, .56], [.86, 50, 0, 0, 380, 830, 2000, .1, .8, .65]],
  [[0, 55, 0, .1, 400, 850, 2000, 0, .8, .5], [.10, 61, .55, .36, 440, 860, 2050, 0, .8, .5], [.28, 66, .95, .48, 480, 880, 2080, 0, .76, .47], [.52, 62, .72, .44, 460, 870, 2060, .05, .8, .5], [.74, 54, .34, .32, 420, 840, 2030, .1, .85, .56], [1.0, 46, 0, 0, 370, 810, 2000, .1, .9, .7]],
];
export function* huff(sr, seed, take) {
  const r = makeRng(seed + 5), v = take & 1, g = .96 + .08 * r(), s = .95 + .10 * r(), K = HUFF[v].map((k) => { const a = k.slice(); a[0] *= s; a[1] *= g; return a; }), at = [.22, .32][v] * s, d = [1.20, 1.35][v] * s, k = .96 + .08 * r();
  const y = yield* tract(sr, seed, K, { f4: 2900, f5: 3700, tilt: 4600, bw: 1.15, sub: .35, am: [[23, .46], [20, .54]][v] }); yield* mask(y, sr, .82);
  const x = new Float32Array(Math.round((at + d + .10) * sr)), ev = envelope([[0, 0], [d * .20, .30, 2], [d * .38, 1, 's'], [d * .58, .58], [d * .80, .18], [d, 0]]); mix(x, y, sr, 0, .75 / (peak(y) || 1));
  const F = [[590, 430, 170, 1], [1040, 800, 210, .75], [2080, 1880, 320, .44], [3050, 2850, 440, .26]].map(([a, b, w, q]) => [a * k, b * k, w, q]);
  mix(x, yield* vowelNoise(sr, Math.round(d * sr), seed + 9, F, ev, null), sr, at, [.72, .64][v]); return edges(x, sr, .006, .12);
}

// ───────────── 허생원의 갓끈 ─────────────

/** 밀화 구슬이 서로 부딪는다: 나무도 돌도 아닌 송진 굳은 소리. 흰 도포가 함께 바스락거린다 */
function* beads(sr, seed, take) {
  const r = makeRng(seed), x = new Float32Array(Math.round([.82, .96, .70][take] * sr));
  for (const [t0, g, n, gap] of [[[.03, 1, 7, .020], [.31, .55, 5, .034]], [[.02, .55, 4, .030], [.23, 1, 8, .021], [.56, .40, 4, .040]], [[.03, .9, 9, .024]]][take]) {
    let t = t0; for (let i = 0; i < n; i++) {
      const a = g * (.30 + .70 * r()) * Math.pow(.88, i), k = .84 + .34 * r(); // 구슬마다 크기가 다르다
      yield* modes(x, sr, [[1420 * k, .16 * a, .016, r() * 6, .0002], [2850 * k, .30 * a, .013, r() * 6, .0001], [4550 * k, .20 * a, .009, r() * 6, .0001], [7300 * k, .10 * a, .006, r() * 6, 0]], t);
      mix(x, yield* hit(sr, .008, (seed + i * 31 + Math.round(t0 * 100)) | 0, 2200, 9500, .0011, .0001), sr, t, .34 * a); t += gap * (.45 + 1.25 * r()) * (1 + .10 * i);
    }
  }
  const d = x.length / sr - .10; mix(x, yield* rub(sr, d, seed + 3, (t) => 2500 + 900 * Math.sin(t * 9), .7, [[0, 0], [d * .18, .8, 's'], [d * .42, .35], [d * .62, .55], [d, 0, .7]], { rate: 260, depth: .75, soft: .0012 }), sr, .01, .10);
  return x;
}

// ───────────── 연화 각시의 떨잠 ─────────────

/** 용수철 끝의 금꽃과 구슬이 파르르 떨며 스친다. 꽃잎마다 모양이 달라 울림도 제각각이다 */
function* hairpin(sr, seed, take) {
  const r = makeRng(seed), x = new Float32Array(Math.round(1.25 * sr)), P = Array.from({ length: 9 }, (_, i) => { const f = 3500 * Math.pow(2, (i + r() * .8) * .152); return [f, f * (1.004 + .009 * r()), f * (1.36 + .20 * r()), f * (1.86 + .24 * r()), f * (2.45 + .3 * r())]; });
  for (const [t0, g, rate, dec] of [[[.02, 1, 12.5, .22]], [[.02, .55, 14, .14], [.24, 1, 11.5, .23]], [[.02, .85, 10.6, .28]]][take]) {
    for (let i = 0; i < 20; i++) {
      const t = i / (rate * 2) * (1 + .010 * i) + (r() - .5) * .024, a = g * Math.min(1, .40 + .30 * i) * Math.exp(-t / dec) * (.30 + .70 * r()) * (i & 1 ? .75 : 1); if (a < .025 || (i > 2 && r() < .20)) continue;
      const q = P[r.int(P.length)], T = (.13 + .12 * r()) * Math.pow(4000 / q[0], .7), h = Math.pow(a, .35), at = Math.max(0, t0 + t);
      yield* modes(x, sr, [[q[0], .20 * a, T, r() * 6, .0004], [q[1], .16 * a, T * .8, r() * 6, .0004], [q[2], .19 * a * h, T * .6, r() * 6, .0003], [q[3], .14 * a * h, T * .42, r() * 6, .0002], [q[4], .09 * a * h, T * .3, r() * 6, .0002]], at);
      mix(x, yield* hit(sr, .007, seed + i * 17, 4200, 13000, .0009, .0001), sr, at, .06 * a);
    }
  }
  const d = .5; mix(x, yield* rub(sr, d, seed + 9, 3100, .6, [[0, 0], [.10, .7, 's'], [.24, .4], [d, 0, .7]], { rate: 320, depth: .7, soft: .0012 }), sr, .01, .045); // 비단 소매
  return x;
}

/** who 0 허생원, 1 연화 각시, 2 범 영감. take 0..2 */
export function* stir(sr, seed, who, take) {
  const x = yield* [beads, hairpin, growl][who](sr, seed, take); return edges(x, sr, .0008, .06);
}
