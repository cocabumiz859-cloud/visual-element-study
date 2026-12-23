// 소리 재료를 만드는 순수 계산 모음. 음원 파일은 하나도 쓰지 않는다.
// 모두 Float32Array 를 돌려주므로 브라우저 없이 node 에서 파형을 뽑아 검사할 수 있다.
export const SR = 44100;
const TAU = Math.PI * 2;
export const len = (sec) => Math.max(1, Math.round(sec * SR));

export function seeded(seed = 1) { let r = seed | 0; return () => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 임의의 식으로 파형을 만든다. fn(t초, i) */
export function gen(sec, fn) { const n = len(sec), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = fn(i / SR, i); return x; }

/** 잡음. color: white | pink | brown */
export function noise(sec, color = "white", seed = 7) {
  const n = len(sec), x = new Float32Array(n), r = seeded(seed);
  if (color === "white") for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
  else if (color === "brown") { let b = 0; for (let i = 0; i < n; i++) { b = (b + 0.02 * (r() * 2 - 1)) / 1.02; x[i] = b * 3.5; } }
  else { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; x[i] = (a + b + c + w * 0.1848) * 0.2; } }
  return x;
}

/** 음 높이가 변하는 소리. f 는 숫자나 t→Hz 함수. type: sine | tri | saw | square | pulse */
export function tone(sec, f, type = "sine") {
  const n = len(sec), x = new Float32Array(n), F = typeof f === "function" ? f : () => f; let p = 0;
  for (let i = 0; i < n; i++) {
    const hz = F(i / SR), d = hz / SR; p += d; p -= Math.floor(p); let v;
    if (type === "sine") v = Math.sin(p * TAU);
    else if (type === "tri") v = 1 - 4 * Math.abs(p - 0.5);
    else { // polyBLEP 로 계단 잡음(에일리어싱)을 줄인다
      const blep = (t) => (t < d ? (t = t / d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0);
      if (type === "saw") v = 2 * p - 1 - blep(p);
      else { const w = type === "pulse" ? 0.18 : 0.5; let q = p + 1 - w; q -= Math.floor(q); v = (p < w ? 1 : -1) + blep(p) - blep(q); }
    }
    x[i] = v;
  }
  return x;
}

/** 주파수 변조 음. ratio=변조비, index=t→깊이(또는 숫자). 종·금속·전자음. */
export function fm(sec, f, ratio, index) {
  const F = typeof f === "function" ? f : () => f, I = typeof index === "function" ? index : () => index; let c = 0, m = 0;
  return gen(sec, (t) => { const hz = F(t); c += hz / SR; m += (hz * ratio) / SR; return Math.sin(TAU * c + I(t) * Math.sin(TAU * m)); });
}

/** 물체가 울리는 소리(모달 합성). parts=[{f,g,d(초, -60dB 까지)}]. 접시·유리·나무·돌은 이걸로 만든다. */
export function modal(sec, parts, seed = 3) {
  const n = len(sec), x = new Float32Array(n), r = seeded(seed);
  for (const p of parts) {
    if (p.f >= SR / 2.1) continue;
    const st = Math.round((p.t || 0) * SR), w = (TAU * p.f) / SR, k = Math.pow(0.001, 1 / (p.d * SR)), cr = Math.cos(w) * k, ci = Math.sin(w) * k, ph = r() * TAU;
    let a = Math.cos(ph) * p.g, b = Math.sin(ph) * p.g; const end = Math.min(n, st + Math.round(p.d * SR * 1.1));
    for (let i = st; i < end; i++) { const at = i - st < 24 ? (i - st) / 24 : 1; x[i] += b * at; const na = a * cr - b * ci; b = a * ci + b * cr; a = na; }
  }
  return x;
}
/** 재질별 배음 묶음. kind: plate(도자기) | steel(쇠그릇) | glass | wood | stone | bell | ice */
export function material(kind, f0, o = {}) {
  const r = seeded(o.seed ?? 11), D = o.decay ?? 1, out = [];
  const T = {
    plate: { m: [1, 1.51, 2.32, 2.91, 3.78, 4.62, 5.74, 7.1, 8.9], d: 0.34, tilt: 0.55, wob: 0.03 },
    steel: { m: [1, 1.34, 1.93, 2.47, 3.1, 3.86, 4.75, 5.9, 7.3, 9.1, 11.3], d: 0.95, tilt: 0.35, wob: 0.02 },
    glass: { m: [1, 2.31, 4.18, 6.45, 9.2], d: 0.55, tilt: 0.7, wob: 0.02 },
    wood: { m: [1, 2.57, 4.75, 7.4], d: 0.085, tilt: 1.1, wob: 0.03 },
    stone: { m: [1, 1.67, 2.44, 3.37, 4.6, 6.2], d: 0.07, tilt: 0.8, wob: 0.06 },
    bell: { m: [0.5, 1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166], d: 1.7, tilt: 0.75, wob: 0.004 },
    ice: { m: [1, 1.42, 2.13, 2.76, 3.9, 5.3, 7.7], d: 0.16, tilt: 0.3, wob: 0.09 },
  }[kind];
  T.m.forEach((m, i) => out.push({ f: f0 * m * (1 + (r() - 0.5) * 2 * T.wob), g: Math.pow(m < 1 ? 1 : m, -T.tilt) * (0.7 + r() * 0.6), d: (T.d * D) / Math.pow(Math.max(1, m), 0.45) }));
  return out;
}

/** 상태변수 필터. type: lp | hp | bp. f 는 숫자나 t→Hz 함수. */
export function filt(x, type, f, q = 0.8) {
  const n = x.length, y = new Float32Array(n), F = typeof f === "function" ? f : null; let lo = 0, bd = 0, g = Math.tan((Math.PI * Math.min(F ? 1000 : f, SR * 0.45)) / SR), k = 1 / q;
  for (let i = 0; i < n; i++) {
    if (F && (i & 15) === 0) g = Math.tan((Math.PI * Math.min(Math.max(10, F(i / SR)), SR * 0.45)) / SR);
    const a1 = 1 / (1 + g * (g + k)), v3 = x[i] - bd, v1 = a1 * lo + g * a1 * v3, v2 = bd + g * a1 * lo + g * g * a1 * v3;
    lo = 2 * v1 - lo; bd = 2 * v2 - bd; y[i] = type === "lp" ? v2 : type === "bp" ? v1 * k : x[i] - k * v1 - v2;
  }
  return y;
}

/** 크기 곡선: a 초 만에 커지고 h 초 유지, d 초에 걸쳐 사라짐(지수). 제자리에서 고친다. */
export function env(x, a, h, d) {
  const A = Math.max(1, a * SR), H = h * SR, k = Math.pow(0.001, 1 / Math.max(1, d * SR)); let v = 1;
  for (let i = 0; i < x.length; i++) { if (i < A) x[i] *= i / A; else if (i > A + H) { v *= k; x[i] *= v; } }
  return x;
}
export function mul(x, fn) { for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR); return x; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
/** 따뜻하게 찌그러뜨려 단단하게 만든다. k 1~8 */
export function drive(x, k = 2) { const m = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / m; return x; }
export function norm(x, peak = 0.9) { let m = 1e-9; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return gain(x, peak / m); }
/** 겹치기. parts=[ [파형, 크기=1, 시작초=0], … ] */
export function mix(...parts) {
  let n = 1; for (const [x, , t = 0] of parts) n = Math.max(n, x.length + Math.round(t * SR));
  const y = new Float32Array(n); for (const [x, g = 1, t = 0] of parts) { const o = Math.round(t * SR); for (let i = 0; i < x.length; i++) y[i + o] += x[i] * g; }
  return y;
}
/** 시작·끝 딱 소리 방지. */
export function fade(x, i = 0.001, o = 0.01) { const a = len(i), b = len(o), n = x.length; for (let k = 0; k < a && k < n; k++) x[k] *= k / a; for (let k = 0; k < b && k < n; k++) x[n - 1 - k] *= k / b; return x; }
/** 끝과 처음을 겹쳐 이음매 없는 반복음으로. */
export function seamless(x, over = 0.08) { const o = len(over), n = x.length - o, y = x.slice(0, n); for (let i = 0; i < o; i++) { const k = i / o; y[i] = x[i] * Math.sqrt(k) + x[n + i] * Math.sqrt(1 - k); } return y; }

/** 뜯는 줄 소리(가야금·베이스). bright 0..1 */
export function pluck(sec, f, bright = 0.5, sustain = 0.996, seed = 5) {
  const n = len(sec), P = SR / f, N = Math.floor(P), fr = P - N, b = noise(P / SR + 0.001, "white", seed), y = new Float32Array(n), buf = new Float32Array(N + 2); let lp = 0;
  for (let i = 0; i < N + 2; i++) { lp += (b[i % b.length] - lp) * (0.2 + bright * 0.8); buf[i] = lp; }
  let i0 = 0, prev = 0; for (let i = 0; i < n; i++) { const a = buf[i0], c = buf[(i0 + 1) % (N + 1)], v = a * (1 - fr) + c * fr; const o = (v * (0.5 + bright * 0.45) + prev * (0.5 - bright * 0.45)) * sustain; prev = v; y[i] = v; buf[i0] = o; i0 = (i0 + 1) % (N + 1); }
  return y;
}

/** 사람 목소리 같은 모음. f0 는 t→Hz. v: a e i o u eo eu (입 모양). v2 를 주면 v→v2 로 미끄러진다. */
export const VOWELS = { a: [820, 1250, 2700], e: [520, 1900, 2600], i: [290, 2300, 3000], o: [430, 780, 2650], u: [330, 760, 2500], eo: [620, 1050, 2600], eu: [360, 1350, 2500] };
export function voice(sec, f0, v, o = {}) {
  const src = tone(sec, (t) => f0(t) * (1 + 0.006 * Math.sin(TAU * 5.5 * t)), "saw"), br = noise(sec, "white", o.seed ?? 9), A = VOWELS[v], B = VOWELS[o.to ?? v], s = o.size ?? 1;
  for (let i = 0; i < src.length; i++) src[i] = src[i] * 0.8 + br[i] * (o.breath ?? 0.06);
  const G = [1, 0.55, 0.3], bw = [9, 11, 12], sl = (k) => (t) => (A[k] + (B[k] - A[k]) * Math.min(1, t / (sec * 0.6))) * s;
  return mix(...[0, 1, 2].map((k) => [filt(src, "bp", sl(k), bw[k]), G[k] * 3]), [filt(src, "lp", 400), 0.25]);
}

// ---- 바로 쓰는 타격음 틀. 게임에서는 이것들을 겹쳐 자기 소리를 만든다.
/** 묵직한 한 방. size 0(가벼움)~1(집채만 함) */
export function impact(size = 0.5, seed = 21) {
  const s = size, dur = 0.16 + s * 0.75, body = env(tone(dur, (t) => (150 - s * 85) * Math.exp(-t * (16 - s * 9)) + (62 - s * 27)), 0.001, 0.008 + s * 0.02, dur * 0.8);
  const click = env(filt(noise(0.02, "white", seed), "hp", 2400), 0.0004, 0.001, 0.014), crunch = env(filt(noise(dur * 0.6, "white", seed + 1), "lp", (t) => 5200 * Math.exp(-t * 22) + 260), 0.0006, 0.004, 0.09 + s * 0.22);
  return norm(fade(drive(mix([body, 1], [click, 0.55 - s * 0.2], [crunch, 0.6 + s * 0.35]), 1.8 + s * 1.4), 0.0003, 0.02));
}
/** 바람 가르는 소리. up=true 면 올라간다. */
export function whoosh(sec = 0.28, lo = 350, hi = 2600, up = false, seed = 31) {
  const x = filt(noise(sec, "white", seed), "bp", (t) => { const k = t / sec, b = Math.sin(Math.PI * (up ? k ** 0.6 : k ** 1.5)); return (up ? lo + (hi - lo) * k : lo + (hi - lo) * b); }, 1.5);
  return norm(fade(mul(x, (t) => Math.sin(Math.PI * Math.min(1, t / sec)) ** 1.6), 0.002, 0.01));
}
/** 와장창. kind 재질, n 조각 수 */
export function shatter(kind = "plate", n = 26, sec = 1.1, f = 1100, seed = 41) {
  const r = seeded(seed), parts = [[env(filt(noise(0.09, "white", seed), "hp", 1800), 0.0004, 0.004, 0.06), 0.9]];
  for (let i = 0; i < n; i++) { const t = i < 5 ? r() * 0.012 : Math.pow(r(), 1.7) * sec * 0.7, k = 1 - (t / sec) * 0.6; parts.push([modal(Math.min(0.5, sec - t), material(kind, f * (0.6 + r() * 2.2), { seed: seed + i, decay: 0.35 + r() * 0.7 }), seed + i), (0.2 + r() * 0.35) * k, t]); }
  return norm(fade(drive(mix(...parts), 1.6), 0.0003, 0.05));
}
/** 재질을 한 번 두드린 소리. hard 0..1 = 딱딱함 */
export function tap(kind, f, o = {}) {
  const d = o.sec ?? 0.6, h = o.hard ?? 0.5; return norm(fade(mix([modal(d, material(kind, f, o), o.seed ?? 3), 1], [env(filt(noise(0.012, "white", (o.seed ?? 3) + 1), "bp", 1500 + h * 4500, 0.7), 0.0003, 0.0008, 0.008), 0.35 + h * 0.6]), 0.0002, 0.02), o.peak ?? 0.85);
}
/** 도-레-미… 를 Hz 로. deg 는 음계 안의 몇 번째 음(옥타브 넘어가도 됨). */
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9], mpenta: [0, 3, 5, 7, 10], gyemyeon: [0, 3, 5, 7, 10], pyeong: [0, 2, 5, 7, 9] };
export function hz(deg, root = 60, scale = "penta") { const s = SCALES[scale], o = Math.floor(deg / s.length), i = deg - o * s.length; return 440 * 2 ** ((root + o * 12 + s[i] - 69) / 12); }

/** 공간 울림(임펄스 응답) 좌우 두 채널. */
export function room(sec = 1.4, bright = 0.5, seed = 51) {
  return [0, 1].map((c) => { const x = noise(sec, "white", seed + c), y = filt(x, "lp", (t) => (1200 + bright * 7000) * Math.exp((-t / sec) * 2.4) + 300); mul(y, (t) => Math.exp((-t / sec) * 6.2) * Math.min(1, t / 0.004)); let e = 0; for (const v of y) e += v * v; return gain(y, 1 / Math.sqrt(e || 1)); });
}
