// 타악·금속 유물: 장구, 북, 징, 목탁, 풍경, 심장 소리.
// 막·판·종의 고유 진동을 하나하나 쌓는 모드 합성. 진동수 비와 감쇠는 실물 녹음을 재서 정했다.
import { TAU, makeRng, white, filt, modes, shape, mix, edges, drive, chest } from './dsp.js';

/** 짧은 잡음 타격: 대역 lo~hi, 감쇠 dec 초 */
export function* hit(sr, dur, seed, lo, hi, dec, atk = 0.0004) {
  const n = Math.max(64, Math.round(dur * sr)), x = yield* white(n, seed), a = Math.max(1, Math.round(atk * sr));
  yield* filt(x, sr, ['hp', lo, 0.6], ['lp', hi, 0.6]);
  const d = Math.exp(-1 / (dec * sr)); let e = 1;
  for (let i = 0; i < n; i++) { x[i] *= i < a ? i / a : e; if (i >= a) e *= d; }
  return x;
}

// 진폭과 음높이가 함께 움직이는 모드 하나. 회전 행렬로 돌린다. cOf(t)=센트, aOf(t)=진폭
function glideBlock(out, i, e, i0, sr, f, st, cOf, aOf) {
  let x = st[0], y = st[1], a = st[2];
  while (i < e) {
    const m = Math.min(e, i + 64), t = (i - i0) / sr, w = TAU * f * Math.pow(2, cOf(t) / 1200) / sr, c = Math.cos(w), s = Math.sin(w);
    const a1 = aOf(t + 64 / sr), da = (a1 - a) / (m - i);
    for (; i < m; i++) { const q = x * c - y * s; y = x * s + y * c; x = q; a += da; out[i] += y * a; }
    a = a1; const g = 1.5 - 0.5 * (x * x + y * y); x *= g; y *= g;
  }
  st[0] = x; st[1] = y; st[2] = a;
}
export function* glideMode(out, sr, f, cOf, aOf, ph = 0, at = 0) {
  const st = new Float64Array([Math.cos(ph), Math.sin(ph), 0]), i0 = Math.round(at * sr);
  for (let i = i0; i < out.length;) { const e = Math.min(out.length, i + 32768); glideBlock(out, i, e, i0, sr, f, st, cOf, aOf); i = e; yield; }
}

/** 장구 북편 '쿵': 손바닥으로 울리는 두꺼운 소가죽 */
export function* kung(sr, vel, seed) {
  const r = makeRng(seed), x = new Float32Array(Math.round(1.25 * sr)), f = 90.5 * (1 + (r() - 0.5) * 0.02), k = 0.35 + 0.65 * vel;
  const drop = (t) => 88 * vel * Math.exp(-t / 0.095);
  yield* glideMode(x, sr, f, drop, (t) => 0.9 * vel * Math.exp(-6.9 * t / 1.15) * Math.min(1, t / 0.0035), 0.2);
  yield* glideMode(x, sr, f * 1.52, drop, (t) => 0.30 * vel * Math.exp(-6.9 * t / 0.34) * Math.min(1, t / 0.002), 1.1);
  const L = [[2.02, 0.16, 0.5], [2.56, 0.13, 0.4], [2.84, 0.15, 0.42], [3.02, 0.12, 0.8], [3.82, 0.05, 0.4], [4.66, 0.045, 0.32], [5.4, 0.03, 0.26], [6.7, 0.022, 0.2], [8.2, 0.015, 0.16]];
  yield* modes(x, sr, L.map(([q, a, T]) => [f * q * (1 + (r() - 0.5) * 0.03), a * vel * (0.7 + 0.6 * r()) * (q > 4 ? k : 1), T, r() * TAU, 0.001]));
  mix(x, yield* hit(sr, 0.08, seed + 3, 120, 700 + 900 * vel, 0.014, 0.0012), sr, 0, 0.55 * vel * k);
  mix(x, yield* hit(sr, 0.04, seed + 4, 900, 4200, 0.006), sr, 0, 0.10 * vel * k);
  return edges(x, sr, 0.0003, 0.2);
}

/** 장구 채편 '덕': 얇은 말가죽을 대나무 열채로 */
export function* deok(sr, vel, seed, rim = 0.4) {
  const r = makeRng(seed), x = new Float32Array(Math.round(0.6 * sr)), d = 1 + (r() - 0.5) * 0.03, k = 0.4 + 0.6 * vel;
  const L = [[171, .18, .15], [253, .42, .2], [359, .52, .4], [454, .16, .36], [532, .18, .16], [702, .36, .2], [823, .22, .26], [876, .2, .15], [921, .38, .17], [1015, .12, .2], [1061, .12, .22],
    [1134, .2, .24], [1225, .12, .28], [1359, .16, .2], [1455, .1, .26], [1559, .07, .22], [1632, .07, .16], [1932, .1, .15], [2310, .07, .13], [2780, .06, .12], [3420, .04, .1], [4300, .03, .08]];
  const thin = (f) => (f < 420 ? 1 - 0.62 * rim : 1);
  yield* modes(x, sr, L.map(([f, a, T]) => [f * d * (1 + (r() - 0.5) * 0.02), a * 0.55 * vel * thin(f) * (0.65 + 0.7 * r()) * (f > 1100 ? k : 1), T * (1 - 0.25 * rim), r() * TAU]));
  mix(x, yield* hit(sr, 0.03, seed + 7, 1500, 9000, 0.0035, 0.0002), sr, 0, 0.75 * vel * k);
  mix(x, yield* hit(sr, 0.09, seed + 8, 400, 3500, 0.017, 0.0004), sr, 0, 0.30 * vel);
  return edges(x, sr, 0.0002, 0.12);
}

/** 소리북·대북. size 1=소리북, 1.35=큰북. 가운데를 친 '궁' */
export function* bukHit(sr, vel, seed, size = 1) {
  const r = makeRng(seed), len = 1.1 + 0.9 * size, x = new Float32Array(Math.round(len * sr)), f = 76 / size * (1 + (r() - 0.5) * 0.02), k = 0.35 + 0.65 * vel;
  const drop = (t) => (62 * vel) * Math.exp(-t / 0.09) + 26 * Math.exp(-t / 0.35);
  const T = 0.75 + 0.75 * size;
  yield* glideMode(x, sr, f, drop, (t) => vel * Math.min(1, t / 0.004) * (0.72 * Math.exp(-6.9 * t / (T * 0.45)) + 0.34 * Math.exp(-6.9 * t / T)), 0.1);
  yield* glideMode(x, sr, f * 1.585, drop, (t) => 0.42 * vel * Math.min(1, t / 0.003) * Math.exp(-6.9 * t / (T * 0.55)), 0.9);
  yield* glideMode(x, sr, f * 2.13, drop, (t) => 0.22 * vel * Math.min(1, t / 0.002) * Math.exp(-6.9 * t / (T * 0.42)), 2);
  const L = [[0.56, .22, .22], [2.3, .15, .9], [2.65, .12, .8], [2.92, .10, .85], [3.16, .10, .7], [3.6, .075, .75], [4.15, .06, .7], [4.7, .055, .55], [5.0, .05, .5], [5.4, .04, .5], [6.1, .035, .5], [6.7, .03, .42], [7.4, .025, .4], [8.5, .02, .34], [9.6, .015, .3], [11.4, .010, .24]];
  yield* modes(x, sr, L.map(([q, a, q2]) => [f * q * (1 + (r() - 0.5) * 0.02), a * vel * (0.7 + 0.6 * r()), q2 * size, r() * TAU, 0.001]));
  // 가죽에 닿는 북채, 나무통의 막울림
  mix(x, yield* hit(sr, 0.12, seed + 1, 90, 500 + 1100 * vel, 0.018, 0.0012), sr, 0, 0.75 * vel * k);
  mix(x, yield* hit(sr, 0.05, seed + 2, 900, 5200, 0.0055, 0.0003), sr, 0, 0.16 * vel * k);
  yield* modes(x, sr, [[213, .10, .11], [338, .08, .09], [512, .05, .07], [760, .03, .06]].map(([q, a, t]) => [q * (1 + (r() - .5) * .04), a * vel, t, r() * TAU]));
  yield* drive(x, 1.15, 0.95); return edges(yield* chest(x, sr, .75, 170, 600, 5), sr, 0.0003, 0.3);
}

/** 북통(각)을 치는 '딱' */
export function* bukRim(sr, vel, seed) {
  const r = makeRng(seed), x = new Float32Array(Math.round(0.35 * sr)), d = 1 + (r() - 0.5) * 0.05;
  yield* modes(x, sr, [[468, .30, .10], [742, .42, .09], [1180, .36, .075], [1690, .24, .06], [2380, .18, .045], [3300, .10, .035], [205, .16, .12]].map(([f, a, T]) => [f * d * (1 + (r() - .5) * .03), a * vel * (0.7 + 0.6 * r()), T, r() * TAU]));
  mix(x, yield* hit(sr, 0.03, seed + 1, 1200, 8000, 0.003, 0.0002), sr, 0, 0.55 * vel);
  return edges(x, sr, 0.0002, 0.08);
}

/** 징: 방짜 놋쇠. 1:2:3 낮은 배음이 함께 천천히 치켜 오르고, 가운데 소리가 뒤늦게 피어난다. 스테레오 */
export function* jingHit(sr, vel, seed, f0 = 122, len = 11) {
  const r = makeRng(seed), n = Math.round(len * sr), ch = [new Float32Array(n), new Float32Array(n)];
  const G = 34 + 66 * vel, up = (t) => -G * Math.exp(-Math.max(0, t - 0.22) / 2.5), flat = () => 0;
  const f = f0 * (1 + (r() - 0.5) * 0.012), hard = 0.4 + 0.6 * vel;
  const put = function* (q, a, T, atk, cOf, base) {
    const p0 = r() * TAU, spread = Math.min(1, q / 7); // 낮은 소리는 좌우 위상을 맞춰 모노에서도 비지 않게
    for (let c = 0; c < 2; c++) {
      const A = a * (0.85 + 0.3 * r());
      yield* glideMode(ch[c], sr, base * q, cOf, (t) => A * (1 - Math.exp(-t / atk)) * Math.exp(-6.9 * t / T), p0 + (c ? 0.5 + 2.6 * spread * r() : 0));
    }
  };
  // 낮은 울음: 거의 겹친 두 진동이 느린 맥놀이를 만든다 [비율, 세기, T60, 어택, 맥놀이Hz]
  for (const [q, a, T, atk, bt] of [[1, .40, 21, .010, .42], [2, .36, 14.5, .014, .55], [3, .52 * hard, 11.5, .016, .8]]) {
    yield* put(q, a * vel, T, atk, up, f);
    yield* put(q + bt / f, a * vel * 0.13, T * 0.8, atk * 2, up, f);
  }
  // 가까이 몰린 판 진동: 서로 부딪쳐 웅웅거린다 (실물에서 잰 비율)
  for (const [q, a, T, atk] of [[2.61, .075, 17, .05], [2.78, .06, 11, .05], [3.20, .12, 16, .04], [3.556, .095, 6, .06], [3.994, .055, 9.5, .09], [4.52, .13, 8.5, .22], [4.675, .05, 8.5, .2],
    [5.76, .035, 6.5, .2], [6.06, .04, 7, .16], [6.105, .045, 7.5, .16], [6.38, .05, 8, .12], [6.46, .06, 7.5, .1], [6.516, .04, 7, .12], [6.755, .22, 6.5, .06], [8.917, .085, 5.5, .1],
    [10.66, .055, 5.5, .13], [10.71, .07, 5.5, .15], [10.75, .045, 5.4, .13], [11.7, .05, 4.8, .14], [14.29, .038, 4.2, .1], [14.35, .042, 4.2, .12], [17.97, .055, 3.8, .09], [18.01, .04, 3.8, .1], [20.4, .025, 3, .08]])
    yield* put(q * (1 + (r() - 0.5) * 0.003), a * Math.pow(vel, 1.3), T, atk, flat, f0);
  for (let c = 0; c < 2; c++) {
    // 놋쇠의 자잘한 떨림: 세게 치면 판이 혼돈스럽게 떨며 잡음 같은 바탕이 0.1초쯤 부풀었다가 높은 쪽부터 꺼진다
    for (const [fc, Q, g, T] of [[330, 0.8, .62, 4.2], [760, 3, .66, 4.4], [1250, 7, .36, 4.0], [1370, 9, .26, 3.6], [1680, 9, .30, 3.4], [2100, 11, .28, 3.2], [1500, 0.5, .46, 2.3], [3300, 0.8, .30, 1.5]]) {
      const m = Math.min(n, Math.round(T * 1.2 * sr)), x = yield* white(m, seed * 31 + fc + c * 7919);
      yield* filt(x, sr, ['bp', fc, Q], ['lp', fc * 2.2, 0.7]);
      yield* shape(x, sr, (t) => (1 - Math.exp(-t / 0.045)) * Math.exp(-6.9 * t / T), g * Math.pow(vel, 2.2) * Math.sqrt(Q) * 0.62);
      mix(ch[c], x, sr);
    }
    mix(ch[c], yield* hit(sr, 0.2, seed + 9 + c, 60, 380 + 500 * vel, 0.035, 0.004), sr, 0, 0.8 * vel); // 솜방망이가 닿는 소리
    edges(ch[c], sr, 0.0005, Math.min(3, len * 0.35));
  }
  return ch;
}

/** 목탁 '똑': 속을 파낸 살구나무 */
export function* moktakHit(sr, vel, seed) {
  const r = makeRng(seed), x = new Float32Array(Math.round(0.42 * sr)), f = 662 * (1 + (r() - 0.5) * 0.035);
  yield* glideMode(x, sr, f, (t) => 38 * vel * Math.exp(-t / 0.012), (t) => 0.8 * vel * Math.min(1, t / 0.0008) * Math.exp(-6.9 * t / 0.17), 0.3);
  yield* modes(x, sr, [[f * 0.61, .16, .10], [f * 1.52, .20, .085], [f * 2.17, .22, .07], [f * 2.93, .12, .05], [f * 3.9, .07, .04], [f * 5.3, .035, .03]].map(([q, a, T]) => [q * (1 + (r() - .5) * .02), a * vel * (0.7 + 0.6 * r()), T, r() * TAU]));
  mix(x, yield* hit(sr, 0.02, seed + 2, 900, 6000, 0.0022, 0.0002), sr, 0, 0.42 * vel);
  return edges(x, sr, 0.0002, 0.1);
}

/** 작은 청동 풍경 한 번. f=밑음 */
export function* bellTap(out, sr, at, vel, f, r, far = 0) {
  const L = [], k = 0.45 + 0.55 * vel;
  for (const [q, a, T, bt] of [[1, .52, 4.6, .9], [2.672, .34, 2.7, 2.1], [5.09, .19, 1.45, 4.2], [8.21, .085, .75, 7], [11.9, .04, .4, 11]]) {
    const g = a * vel * Math.pow(k, Math.log2(q) * 0.55) * (0.72 + 0.56 * r()), p = r() * TAU;
    L.push([f * q, g, T, p, 0.0004], [f * q + bt * (0.6 + 0.8 * r()), g * (0.35 + 0.4 * r()), T * 0.85, p + 2 * r(), 0.0004]);
  }
  yield* modes(out, sr, L, at);
  mix(out, yield* hit(sr, 0.02, (r() * 1e6) | 0, 2500, 12000, 0.0016, 0.0001), sr, at, 0.10 * vel * (1 - far));
}

/** 양금 한 소리: 가는 대나무 채로 놋쇠줄 네 가닥을 톡 친다. 네 줄이 조금씩 어긋나 소리가 일렁인다 */
export function* yanggeum(sr, f, vel, seed, len = 1.9) {
  const r = makeRng(seed), x = new Float32Array(Math.round(len * sr)), L = [], B = 5e-4 * Math.pow(f / 988, 1.2), fc = 2200 + 4200 * vel, at = .118 + .02 * r();
  const four = [-1.7, -.5, .8, 2.0].map((c) => [Math.pow(2, (c + (r() - .5) * 1.2) / 1200), .7 + .6 * r(), r() * .00035]); // 줄마다 어긋난 음높이·세기·닿는 때
  for (let n = 1; n < 18; n++) {
    const g = f * n * Math.sqrt((1 + B * n * n) / (1 + B)); if (g > 15500) break;
    const a = .30 * Math.abs(Math.sin(Math.PI * n * at)) / Math.pow(n, .35) / (1 + Math.pow(g / fc, 2)), T = 3.2 / (1 + .19 * Math.pow(g / 1000, 1.6));
    four.forEach(([d, k, dt], i) => { if (n < 7 || i % 2) L.push([g * d, a * k * (n < 7 ? 1 : 1.6), T * (1 - .07 * i), -TAU * g * dt, .0003]); });
  }
  yield* modes(x, sr, L, .002);
  yield* modes(x, sr, [[268, .05, .10, .3, .0006], [437, .045, .075, 1, .0005], [702, .03, .05, 2, .0004], [1140, .02, .035, 0, .0003]], .002, vel); // 납작한 오동 상자
  mix(x, yield* hit(sr, .02, seed + 3, 2400, 9500, .0013, .0001), sr, .002, .13 * vel);
  return edges(x, sr, .0002, .5);
}

/** 심장 '두근': 가슴 안쪽에서 듣는 낮은 두 번 */
export function* heartHit(sr, vel, seed, gap = 0.27) {
  const r = makeRng(seed), x = new Float32Array(Math.round(0.95 * sr));
  const beat = function* (at, a, f, T) {
    yield* glideMode(x, sr, f, (t) => 1150 * Math.exp(-t / 0.022) + 260 * Math.exp(-t / 0.09), (t) => a * Math.min(1, t / 0.007) * Math.exp(-6.9 * t / T), 0, at);
    yield* glideMode(x, sr, f * 2.02, (t) => 700 * Math.exp(-t / 0.03), (t) => a * 0.42 * Math.min(1, t / 0.006) * Math.exp(-6.9 * t / (T * 0.55)), 0.5, at);
    const h = yield* hit(sr, 0.14, seed + Math.round(at * 100), 60, 260, 0.026, 0.006); mix(x, h, sr, at, a * 1.3);
  };
  yield* beat(0.004, vel, 47 * (1 + (r() - 0.5) * 0.04), 0.34);
  yield* beat(0.004 + gap * (1 + (r() - 0.5) * 0.05), vel * 0.72, 56 * (1 + (r() - 0.5) * 0.04), 0.26);
  yield* drive(x, 1.5, 0.9); yield* chest(x, sr, 1.5, 145, 460, 4.5);
  return edges(x, sr, 0.001, 0.2);
}
