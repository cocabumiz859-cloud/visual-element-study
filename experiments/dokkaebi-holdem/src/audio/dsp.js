// 소리 합성에 쓰는 순수 계산 도구 모음.
// 긴 계산은 모두 제너레이터(function*)로 되어 있어 중간중간 yield 한다.
// bake.js 의 굽기 큐가 이 yield 지점마다 시간을 재서 메인 스레드를 오래 붙잡지 않는다.

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const db = (d) => Math.pow(10, d / 20);
export const cents = (c) => Math.pow(2, c / 1200);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const BLK = 8192; // 가벼운 계산에서 yield 사이의 표본 수

/** 씨앗이 있는 난수기 (mulberry32) */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (n) => Math.floor(f() * n);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  f.gauss = () => (f() + f() + f() + f() - 2) * 1.22; // 근사 정규분포(σ≈0.7)
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

/** 꺾은선 포락선. pts=[[t,v],...], 각 점의 세 번째 값은 그 점까지 오는 구간의 곡률(1=직선, >1 느리게 시작) */
export function envelope(pts) {
  const n = pts.length;
  let k = 0;
  return (t) => {
    if (t <= pts[0][0]) return pts[0][1];
    if (t >= pts[n - 1][0]) return pts[n - 1][1];
    if (t < pts[k][0]) k = 0;
    while (k < n - 2 && t >= pts[k + 1][0]) k++;
    const a = pts[k], b = pts[k + 1];
    let u = (t - a[0]) / (b[0] - a[0] || 1e-9);
    const c = b[2];
    if (c === 's') u = u * u * (3 - 2 * u); else if (c) u = Math.pow(u, c);
    return a[1] + (b[1] - a[1]) * u;
  };
}

/** 백색 잡음 */
export function* white(n, seed, amp = 1) {
  const x = new Float32Array(n);
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x5bd1e995) | 0;
  const g = amp * 4.656612873077393e-10;
  for (let i = 0; i < n;) {
    const e = Math.min(n, i + BLK * 2);
    for (; i < e; i++) { s = (Math.imul(s, 1664525) + 1013904223) | 0; x[i] = s * g; }
    yield;
  }
  return x;
}

/** 분홍 잡음 (Paul Kellet 근사) */
export function* pink(n, seed, amp = 1) {
  const x = yield* white(n, seed, amp * 0.22);
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0;
  for (let i = 0; i < n;) {
    const end = Math.min(n, i + BLK);
    for (; i < end; i++) {
      const w = x[i];
      a = 0.99886 * a + w * 0.0555179; b = 0.99332 * b + w * 0.0750759; c = 0.969 * c + w * 0.153852;
      d = 0.8665 * d + w * 0.3104856; e = 0.55 * e + w * 0.5329522; f = -0.7616 * f - w * 0.016898;
      x[i] = a + b + c + d + e + f + g + w * 0.5362; g = w * 0.115926;
    }
    yield;
  }
  return x;
}

/** 표준 2차 필터 계수 (RBJ) */
export function biquadCoef(type, f, q, gain, sr) {
  const w = TAU * Math.min(f, sr * 0.49) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  const A = Math.pow(10, (gain || 0) / 40);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lp': b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'hp': b1 = -(1 + c); b0 = b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'notch': b0 = 1; b1 = -2 * c; b2 = 1; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'ap': b0 = 1 - al; b1 = -2 * c; b2 = 1 + al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; break;
    case 'peak': b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; break;
    case 'ls': {
      const r = 2 * Math.sqrt(A) * al;
      b0 = A * (A + 1 - (A - 1) * c + r); b1 = 2 * A * (A - 1 - (A + 1) * c); b2 = A * (A + 1 - (A - 1) * c - r);
      a0 = A + 1 + (A - 1) * c + r; a1 = -2 * (A - 1 + (A + 1) * c); a2 = A + 1 + (A - 1) * c - r; break;
    }
    default: { // 'hs'
      const r = 2 * Math.sqrt(A) * al;
      b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r);
      a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r;
    }
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

function biquadBlock(x, i, e, k, st) {
  const b0 = k[0], b1 = k[1], b2 = k[2], a1 = k[3], a2 = k[4];
  let z1 = st[0], z2 = st[1];
  for (; i < e; i++) {
    const v = x[i], y = b0 * v + z1;
    z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; x[i] = y;
  }
  st[0] = z1; st[1] = z2;
}

/** 고정 2차 필터를 제자리에서 적용. chain=[[type,f,q,gain],...] */
export function* filt(x, sr, ...chain) {
  for (const [type, f, q = 0.707, gain = 0] of chain) {
    const k = Float64Array.from(biquadCoef(type, f, q, gain, sr)), st = new Float64Array(2);
    for (let i = 0; i < x.length;) { const e = Math.min(x.length, i + BLK); biquadBlock(x, i, e, k, st); i = e; yield; }
  }
  return x;
}

/** 시간에 따라 움직이는 상태변수 필터. fOf(t)=중심 주파수, qOf(t)=Q, mode: 'lp'|'bp'|'hp' */
export function* sweep(x, sr, fOf, qOf, mode = 'bp') {
  const n = x.length, dt = 32;
  let a = 0, b = 0, g = 0, k = 1;
  const q = typeof qOf === 'number' ? () => qOf : qOf;
  const block = (i, e) => {
    for (; i < e;) {
      const t = i / sr;
      g = Math.tan(Math.PI * Math.min(0.45, Math.max(10, fOf(t)) / sr)); k = 1 / q(t);
      const h = 1 / (1 + g * (g + k)), m = Math.min(e, i + dt);
      for (; i < m; i++) {
        const v = x[i], hp = (v - (g + k) * a - b) * h, bp = g * hp + a, lp = g * bp + b;
        a = g * hp + bp; b = g * bp + lp;
        x[i] = mode === 'lp' ? lp : mode === 'hp' ? hp : bp * k;
      }
    }
  };
  for (let i = 0; i < n;) { const e = Math.min(n, i + BLK); block(i, e); i = e; yield; }
  return x;
}

/** 진폭 포락선 곱하기. ev: (t)=>값 또는 점 배열 */
export function* shape(x, sr, ev, gain = 1) {
  const f = typeof ev === 'function' ? ev : envelope(ev), n = x.length, dt = 32;
  let v = f(0) * gain;
  for (let i = 0; i < n;) {
    const e = Math.min(n, i + BLK);
    for (; i < e;) {
      const m = Math.min(e, i + dt), w = f(m / sr) * gain, d = (w - v) / (m - i);
      for (; i < m; i++) { x[i] *= v; v += d; }
      v = w;
    }
    yield;
  }
  return x;
}

// 안쪽 고리는 반드시 일반 함수로 둔다 (제너레이터 안의 고리는 엔진이 잘 최적화하지 못한다)
function modeBlock(out, i, e, st, c1, c2, atk0, atkN) {
  let y1 = st[0], y2 = st[1];
  if (atkN > 0 && i < atk0 + atkN) {
    const m = Math.min(e, atk0 + atkN);
    for (; i < m; i++) { const y = c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[i] += y * (i - atk0) / atkN; }
  }
  for (; i < e; i++) { const y = c1 * y1 + c2 * y2; y2 = y1; y1 = y; out[i] += y; }
  st[0] = y1; st[1] = y2;
}

/** 감쇠 사인파 묶음을 out 에 더한다. list=[[주파수, 진폭, T60초, 위상(라디안)=0, 어택초=0],...] */
export function* modes(out, sr, list, at = 0, gain = 1) {
  const i0 = Math.max(0, Math.round(at * sr)), st = new Float64Array(2);
  let c = 0;
  for (const [f, a, T, ph = 0, atk = 0] of list) {
    if (f > sr * 0.46 || f < 5 || !(T > 0)) continue;
    const r = Math.exp(-6.9078 / (T * sr)), w = TAU * f / sr;
    const end = Math.min(out.length, i0 + Math.ceil(T * 1.35 * sr)); // −81dB 까지
    const c1 = 2 * r * Math.cos(w), c2 = -r * r;
    // y[n]=A r^n sin(wn+ph)
    st[0] = a * gain * Math.sin(ph - w) / r; st[1] = a * gain * Math.sin(ph - 2 * w) / (r * r);
    const na = Math.round(atk * sr);
    for (let i = i0; i < end;) {
      const e = Math.min(end, i + 65536); modeBlock(out, i, e, st, c1, c2, i0, na); c += e - i; i = e;
      if (c > 150000) { c = 0; yield; }
    }
  }
  yield;
  return out;
}

/** 지수 감쇠를 곱해 더하기: dst[i] += x[i]·g·d^i (앞쪽 a..b 표본에서 서서히 열린다) */
export function decayInto(dst, x, i, e, g, d, a, b) {
  for (; i < e; i++) { dst[i] += x[i] * g * (i < a ? 0 : i < b ? (i - a) / (b - a) : 1); g *= d; }
  return g;
}

/** src 를 dst 의 at(초) 위치에 더한다 */
export function mix(dst, src, sr, at = 0, g = 1) {
  const o = Math.round(at * sr), n = Math.min(src.length, dst.length - o);
  for (let i = Math.max(0, -o); i < n; i++) dst[o + i] += src[i] * g;
  return dst;
}

function bend(y, x, i, e, k, b, z) { for (; i < e; i++) y[i] = Math.tanh(x[i] * k + b) - z; }
/** 작은 스피커에서도 낮은 북이 들리게: 낮은 소리에서 배음을 우려내 lo~hi 대역만 g 만큼 얹는다(귀가 빠진 밑음을 채워 듣는다) */
export function* chest(x, sr, g, lo = 150, hi = 480, k = 3) {
  const p = peak(x) || 1, y = new Float32Array(x.length), z = Math.tanh(.4); yield;
  for (let i = 0; i < x.length;) { const e = Math.min(x.length, i + 32768); bend(y, x, i, e, k / p, .4, z); i = e; yield; }
  yield* filt(y, sr, ['hp', lo, .7], ['hp', lo, .7], ['lp', hi, .6]); mix(x, y, sr, 0, g * p); yield; return x;
}

/** 부드러운 포화 */
export function* drive(x, k = 1, out = 1) {
  const n = 1 / Math.tanh(k);
  for (let i = 0; i < x.length;) { const e = Math.min(x.length, i + BLK); for (; i < e; i++) x[i] = Math.tanh(x[i] * k) * n * out; yield; }
  return x;
}

export function peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > p) p = a; } return p; }
export function scale(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }

/** 앞뒤를 다듬는 짧은 페이드 */
export function edges(x, sr, fin = 0.0005, fout = 0.01) {
  const a = Math.max(1, Math.round(fin * sr)), b = Math.max(1, Math.round(fout * sr)), n = x.length;
  for (let i = 0; i < a && i < n; i++) x[i] *= i / a;
  for (let i = 0; i < b && i < n; i++) x[n - 1 - i] *= i / b;
  return x;
}

/** 이음매 없는 반복: 끝 xf 초를 앞부분에 등전력으로 겹친다. 길이가 xf 만큼 줄어든 새 배열을 돌려준다 */
export function loopable(x, sr, xf) {
  const m = Math.round(xf * sr), n = x.length - m, y = x.slice(0, n);
  for (let i = 0; i < m; i++) { const u = (i / m) * Math.PI / 2; y[i] = x[i] * Math.sin(u) + x[n + i] * Math.cos(u); }
  return y;
}

/** BS.1770 K-가중 뒤 순간 라우드니스 최댓값(LUFS). 채널 배열을 받는다 */
export function* loudness(chs, sr, win = 0.4) {
  const n = chs[0].length, w = Math.max(64, Math.round(win * sr)), hop = Math.max(16, w >> 2);
  const acc = new Float64Array(Math.ceil(n / hop) + 1);
  const K = Math.tan(Math.PI * 1681.97 / sr), Vh = Math.pow(10, 3.99984 / 20), Vb = Math.pow(Vh, 0.49967), Q = 0.70717;
  let a0 = 1 + K / Q + K * K;
  const s1 = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  const H = Math.tan(Math.PI * 38.1355 / sr), P = 0.50033; a0 = 1 + H / P + H * H;
  const s2 = [1, -2, 1, 2 * (H * H - 1) / a0, (1 - H / P + H * H) / a0];
  for (const c of chs) {
    let z1 = 0, z2 = 0, u1 = 0, u2 = 0;
    for (let i = 0; i < n;) {
      const e = Math.min(n, i + hop); let s = 0;
      for (let j = i; j < e; j++) {
        const v = c[j], y = s1[0] * v + z1; z1 = s1[1] * v - s1[3] * y + z2; z2 = s1[2] * v - s1[4] * y;
        const o = y + u1; u1 = -2 * y - s2[3] * o + u2; u2 = y - s2[4] * o; s += o * o;
      }
      acc[(i / hop) | 0] += s; i = e;
      if (((i / hop) & 15) === 0) yield;
    }
  }
  let best = 0; const k = 4, m = acc.length;
  for (let i = 0; i < m; i++) { let s = 0; for (let j = 0; j < k && i - j >= 0; j++) s += acc[i - j]; if (s > best) best = s; }
  return -0.691 + 10 * Math.log10(best / w + 1e-12);
}
