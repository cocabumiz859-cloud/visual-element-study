// 대금: 한 호흡(여러 음)을 통째로 그려 내는 합성기.
// 배음 세기는 실제 대금의 여린 소리와 청(갈대 속막)이 우는 센 소리 사이를 숨의 압력으로 오간다.
import { TAU, makeRng, clamp, lerp, smooth, filt, biquadCoef } from './dsp.js';

// 배음별 세기(dB). 여림: 거의 기음만 / 셈: 청이 울어 10kHz 까지 평평하게 뻗는다
const SOFT = [0, -21, -27, -44, -52, -58, -62, -66, -69, -71, -73, -75, -76, -77, -78, -79, -80, -80, -80, -80, -80, -80, -80, -80];
const LOUD = [0, -13, -14, -25, -26, -26, -22, -25, -27, -28, -29, -30, -28, -30, -32, -33, -34, -34, -36, -37, -39, -41, -44, -47];
const CB = 64; // 제어 간격(표본)

/**
 * o = { dur, seed, ref, notes:[{ t, d, f, v, leg, gr, vib, end, slide }], air }
 *  t,d 초 / f Hz / v 세기 0..1 / leg 앞 음에서 이어 붙임 / gr 앞꾸밈(센트, 여러 개면 배열)
 *  vib 농음 깊이 배율 / end 'fall'|'rise'|'cut' / swell 가운데를 부풀리는 정도
 */
export function* daegeum(sr, o) {
  const r = makeRng(o.seed || 1), n = Math.ceil(o.dur * sr), nc = Math.ceil(n / CB) + 2, dt = CB / sr;
  const pit = new Float32Array(nc), dyn = new Float32Array(nc), chf = new Float32Array(nc);
  const ref = o.notes[0].f, C = (f) => 1200 * Math.log2(f / ref);

  // --- 음마다 음높이·숨 곡선을 제어 배열에 그린다 ---
  let vph = r() * TAU, drift = 0;
  const N = o.notes;
  for (let k = 0; k < N.length; k++) {
    const a = N[k], b = N[k + 1], c0 = C(a.f), prev = k ? C(N[k - 1].f) : c0;
    const t1 = b ? b.t : o.dur, end = a.t + a.d, reg = smooth(330, 1000, a.f);
    const slide = a.slide || (a.leg ? 0.024 + 0.014 * r() : 0), gr = a.gr ? (Array.isArray(a.gr) ? a.gr : [a.gr]) : null, gd = a.grd || 0.075;
    const depth = (a.vib ?? 1) * lerp(30, 24, reg) * (0.85 + 0.3 * r()), rate0 = lerp(2.9, 3.9, reg) * (0.92 + 0.16 * r()), rate1 = lerp(4.7, 5.3, reg) * (0.94 + 0.12 * r());
    const on = Math.min(0.55, a.d * 0.36), sw = a.swell ?? 0.35, atk = a.leg ? 0.03 : a.atk || lerp(0.10, 0.055, a.v);
    const scoop = a.leg ? 0 : -(28 + 30 * r());
    const i0 = Math.floor((a.t - slide * 0.5) / dt), i1 = Math.min(nc, Math.ceil(t1 / dt) + 1);
    for (let i = Math.max(0, i0); i < i1; i++) {
      const t = i * dt, u = t - a.t, x = clamp(u / a.d);
      let c = c0;
      if (slide && u < slide * 0.5) c = lerp(prev, c0, smooth(-slide * 0.5, slide * 0.5, u));
      else if (gr && u < gr.length * gd) c = c0 + gr[Math.floor(clamp(u / gd, 0, gr.length - 1))];
      if (scoop && u < 0.12) c += scoop * (1 - smooth(0, 0.11, u));
      // 농음: 곧게 뻗다가 천천히 흔들리기 시작해 점점 잘아진다
      const va = smooth(on, on + 0.55, u) * (1 - 0.55 * smooth(0.82, 1, x));
      vph += TAU * lerp(rate0, rate1, smooth(on, Math.max(on + 0.6, a.d * 0.95), u)) * dt * (1 + 0.10 * (r() - 0.5));
      drift = drift * 0.985 + (r() - 0.5) * 0.9;
      const s = Math.sin(vph);
      c += depth * va * (s + 0.12 * Math.sin(2 * vph + 0.6)) + drift * 2;
      if (a.end === 'fall') c -= (a.fall || 190) * Math.pow(smooth(0.62, 1.04, x), 1.4);
      if (a.end === 'rise') c += (a.rise || 160) * Math.pow(smooth(0.74, 1.02, x), 1.5);
      pit[i] = c;
      // 숨: 들머리 → 가운데 부풂 → 스러짐
      let p = u < 0 ? (k ? dyn[Math.max(0, i - 1)] : 0) : a.v * (1 - sw + sw * Math.pow(Math.sin(Math.PI * Math.pow(clamp(x * 0.96 + 0.04), 0.8)), 0.8) * 1.25);
      if (u >= 0 && !a.leg) p *= smooth(0, atk, u) * (1 + 0.28 * a.v * Math.exp(-Math.pow((u - atk) / 0.09, 2)));
      p *= 1 + 0.13 * va * s;
      if (a.leg && u > -0.03 && u < 0.09) { const q = Math.exp(-Math.pow((u - 0.008) / 0.017, 2)); p *= 1 - 0.42 * q; } // 손가락이 구멍을 여닫는 틈에 소리가 잠깐 여위고 숨이 샌다
      const rel = a.rel || 0.16;
      if (!b || !b.leg) p *= 1 - smooth(a.d - rel, a.d + rel * 0.35, u);
      dyn[i] = Math.max(0, p);
      chf[i] = a.leg ? (u > -0.03 && u < 0.10 ? 0.30 * (0.5 + a.v) * Math.exp(-Math.pow((u - 0.012) / 0.024, 2)) : 0) : u >= -0.02 && u < 0.16 ? (u < 0.012 ? smooth(-0.02, 0.012, u) : Math.exp(-(u - 0.012) / 0.038)) * (0.5 + a.v) : 0;
    }
    if ((k & 3) === 3) yield;
  }
  // 입술과 숨은 순간이동하지 않는다: 부드럽게
  let sp = pit[0], sd = 0; const kp = 1 - Math.exp(-dt / 0.011), kd = 1 - Math.exp(-dt / 0.016);
  for (let i = 0; i < nc; i++) { sp += (pit[i] - sp) * kp; pit[i] = sp; sd += (dyn[i] - sd) * kd; dyn[i] = sd; }
  yield;

  // --- 배음 묶음 + 숨소리 ---
  const out = new Float32Array(n), fmax = Math.min(14000, sr * 0.45), HN = SOFT.length;
  const A = new Float64Array(HN), dA = new Float64Array(HN), tilt = new Float64Array(HN), wob = new Float64Array(HN);
  for (let h = 0; h < HN; h++) { tilt[h] = h ? (r() - 0.5) * 8 : 0; wob[h] = r() * TAU; }
  let ph = 0, jit = 0, jt = 0, z1a = 0, z2a = 0, z1b = 0, z2b = 0, z1c = 0, z2c = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, seed = (o.seed * 7919) | 1;
  const airA = biquadCoef('bp', 2900, 0.55, 0, sr), airB = biquadCoef('hp', 900, 0.6, 0, sr), air = o.air ?? 1;
  let g1 = 0, g2 = 0, g3 = 0, f = ref, an = 0, nn = 0, cn = 0;

  const block = (ci, i, e) => {
    const f1 = ref * Math.pow(2, pit[ci] / 1200), p = dyn[ci], reg = smooth(360, 1050, f1);
    // 청 울림: 세게 불거나 높은 음일수록 막이 떤다
    const edge = clamp(smooth(0.30, 1.0, p) * (0.72 + 0.35 * reg) + 0.30 * reg * smooth(0.08, 0.4, p) + jit * 0.16 * p);
    const lev = Math.pow(p, 1.35), hmax = Math.min(HN, Math.floor(fmax / f1));
    for (let h = 0; h < HN; h++) {
      let d = SOFT[h] + (LOUD[h] - SOFT[h]) * edge + tilt[h] * (0.6 + 0.4 * Math.sin(ci * 0.021 + wob[h]));
      if (h && reg > 0) d -= (h === 1 ? 14 : 4) * reg * (1 - edge * 0.6);
      const v = h < hmax ? lev * Math.pow(10, d / 20) : 0;
      dA[h] = (v - A[h]) / (e - i);
    }
    // 숨소리: 관이 울려 주는 잡음(기음·둘째) + 반 토막 음역 잡음 + 취구의 바람
    const bw = Math.max(40, f1 * 0.10);
    const G1 = Math.tan(Math.PI * f1 / sr), G2 = Math.tan(Math.PI * Math.min(f1 * 2.01, sr * 0.4) / sr), G3 = Math.tan(Math.PI * f1 * (reg > 0.35 ? 0.503 : 3.02) / sr);
    const k1 = bw / f1, k2 = bw / f1 * 0.9, k3 = reg > 0.35 ? 0.22 : 0.10;
    const h1 = 1 / (1 + G1 * (G1 + k1)), h2 = 1 / (1 + G2 * (G2 + k2)), h3 = 1 / (1 + G3 * (G3 + k3));
    const an1 = air * (0.020 * Math.pow(p, 0.8) + 0.012 * p * p + 0.16 * chf[ci]), nn1 = air * (0.030 * Math.pow(p, 0.7) + 0.16 * chf[ci]), cn1 = air * (0.018 * p * smooth(0.3, 0.6, reg) + 0.05 * chf[ci]);
    const m = e - i, df = (f1 - f) / m, da = (an1 - an) / m, dn = (nn1 - nn) / m, dc = (cn1 - cn) / m, W = TAU / sr, H = Math.min(HN, hmax + 1);
    for (; i < e; i++) {
      f += df; ph += f * W; an += da; nn += dn; cn += dc;
      if (ph > TAU) { ph -= TAU; jt = r() * 2 - 1; }
      jit += (jt - jit) * 0.012;
      const c = Math.cos(ph), c2 = 2 * c; let p0 = 1, p1 = c, s = 0;
      for (let h = 0; h < H; h++) { const a = (A[h] += dA[h]); s += a * p1; const q = c2 * p1 - p0; p0 = p1; p1 = q; }
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0; const w = seed * 4.656612873077393e-10, wm = w * (0.72 + 0.28 * c);
      let hp = (wm - (G1 + k1) * z1a - z2a) * h1, bp = G1 * hp + z1a, lp = G1 * bp + z2a; z1a = G1 * hp + bp; z2a = G1 * bp + lp; let q = bp * 1.0;
      hp = (wm - (G2 + k2) * z1b - z2b) * h2; bp = G2 * hp + z1b; lp = G2 * bp + z2b; z1b = G2 * hp + bp; z2b = G2 * bp + lp; q += bp * 0.55;
      hp = (wm - (G3 + k3) * z1c - z2c) * h3; bp = G3 * hp + z1c; lp = G3 * bp + z2c; z1c = G3 * hp + bp; z2c = G3 * bp + lp;
      const v = airA[0] * w + y1; y1 = airA[1] * w - airA[3] * v + y2; y2 = airA[2] * w - airA[4] * v;
      const b = airB[0] * v + u1; u1 = airB[1] * v - airB[3] * b + u2; u2 = airB[2] * v - airB[4] * b;
      out[i] = s + q * nn + bp * cn + b * an;
    }
    f = f1; an = an1; nn = nn1; cn = cn1;
    for (let h = 0; h < HN; h++) if (h >= H) A[h] = 0;
  };
  for (let ci = 1, i = 0; i < n; ci++) { const e = Math.min(n, i + CB); block(Math.min(ci, nc - 1), i, e); i = e; if ((ci & 31) === 0) yield; }
  return out;
}

/**
 * 아쟁의 긴 소리 하나. 활이 줄을 붙잡았다 놓치는 마찰을 그대로 푼 도파관 모형이라 거친 결이 저절로 생긴다.
 * o = { f, dur, seed, press:활 누르는 힘 0..1, vib:농현(센트), bend:(t)=>센트, up:차오르는 시간, dn:스러지는 시간 }
 */
export function* ajaeng(sr, o) {
  const r = makeRng(o.seed || 1), n = Math.round((o.dur + .5) * sr), x = new Float32Array(n), size = 1 << Math.ceil(Math.log2(sr / o.f + 32)), mask = size - 1;
  const db = new Float64Array(size), dn = new Float64Array(size), beta = .125 + .012 * r(), up = o.up ?? o.dur * .42, down = o.dn ?? o.dur * .36, pr = o.press ?? .55, vib = o.vib ?? 18, bend = o.bend || (() => 0);
  let w = 0, lp = 0, seed = (o.seed * 9973) | 1, sl = 0, jit = 0, jt = 0, ph = r() * TAU;
  const run = (i, e) => {
    while (i < e) {
      const m = Math.min(e, i + 48), t = i / sr, env = smooth(0, up, t) * (1 - smooth(o.dur - down, o.dur, t));
      jt += (r() - .5) * .9; jt *= .92; ph += TAU * (3.1 + .9 * smooth(0, o.dur, t)) * 48 / sr;
      const c = bend(t) + vib * Math.sin(ph) * smooth(up * .5, up * 1.2, t) + jt * 2.2, N = sr / (o.f * Math.pow(2, c / 1200)) - 1.2, Db = N * beta, Dn = N * (1 - beta);
      const vb = (.028 + .040 * env) * (t < o.dur ? 1 : Math.exp(-(t - o.dur) * 9)), slope = 3 - 2 * pr, kl = .29 + .09 * env, lev = .02 + .98 * Math.pow(env, 1.5);
      for (; i < m; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0; const ns = seed * 4.656612873077393e-10; sl += (ns - sl) * .22;
        let q = w - Db, k = Math.floor(q), f = q - k; const br0 = db[k & mask] * (1 - f) + db[(k + 1) & mask] * f;
        q = w - Dn; k = Math.floor(q); f = q - k; const nu = -(dn[k & mask] * (1 - f) + dn[(k + 1) & mask] * f) * .995;
        lp += (br0 - lp) * kl; const br = -lp * .962, dv = vb * (1 + .10 * sl) - br - nu; // 활 속도와 줄 속도의 차이
        let g = Math.abs(dv * slope) + .75; g = 1 / (g * g); g *= g; if (g > .98) g = .98;
        const nv = dv * g; dn[w & mask] = br + nv; db[w & mask] = nu + nv; w++; x[i] = (br0 + sl * .35 * vb * (.4 + g)) * lev;
      }
    }
  };
  for (let i = 0; i < n;) { const e = Math.min(n, i + 4096); run(i, e); i = e; yield; }
  // 오동나무 통: 넓고 낮은 봉우리 몇 개
  yield* filt(x, sr, ['hp', o.f * .8, .7], ['ls', 320, .6, 6], ['peak', 190, 1.4, 5], ['peak', 390, 1.8, 6], ['peak', 760, 1.6, 3], ['lp', 1700, .6], ['lp', 3600, .7]);
  let p = 0; for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } const g = .5 / (p || 1); for (let i = 0; i < n; i++) x[i] *= g;
  yield; const fo = Math.round(.45 * sr); for (let i = 0; i < fo; i++) x[n - 1 - i] *= smooth(0, 1, i / fo);
  return x;
}
