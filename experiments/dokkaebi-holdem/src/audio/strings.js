// 명주실 발현악기(가야금·거문고) 물리 모델.
// 확장 카플러스-스트롱 고리 두 벌(수직·수평 편파)에 강성 분산, 주파수별 손실, 장력 변조,
// 왼손 농현(시간에 따라 변하는 지연 길이)을 넣었다. 울림통은 space.js 의 임펄스 응답이 맡는다.
import { TAU, makeRng, clamp, biquadCoef } from './dsp.js';

const PRE = 0.012; // 손끝이 줄에 닿는 소리가 들어가는 앞 여백(초). 재생 쪽에서 이만큼 당겨 시작한다
export const PLUCK_PRE = PRE;

const lpDelay = (a, w) => Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w;
const apDelay = (c, w) => {
  const s = Math.sin(w), k = Math.cos(w);
  return (Math.atan2(s, c + k) - Math.atan2(c * s, 1 + c * k)) / w; // (c+z^-1)/(1+c z^-1)
};

/** 고리 필터 계수: 손실 s0+s2·f² (1/s), 비조화도 B */
function loopDesign(sr, f0, B, s0, s2, M) {
  const w = TAU * f0 / sr, q = Math.max(1e-6, s2 * sr * sr / (2 * Math.PI * Math.PI * f0));
  const a = (2 * q + 1 - Math.sqrt(4 * q + 1)) / (2 * q);
  const mag = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a);
  const g = Math.min(0.99999, Math.exp(-(s0 + s2 * f0 * f0) / f0) / mag);
  const h = Math.max(3, Math.min(14, Math.floor(Math.min(5200, sr * 0.2) / f0))), wh = w * h * Math.sqrt(1 + B * h * h);
  const want = (sr / f0) * (1 - 1 / Math.sqrt(1 + B * h * h)) - (lpDelay(a, w) - lpDelay(a, wh));
  let lo = -0.96, hi = 0;
  if (want <= 0) lo = 0;
  for (let i = 0; i < 30 && lo < 0; i++) { const c = (lo + hi) / 2; if (M * (apDelay(c, w) - apDelay(c, wh)) > want) lo = c; else hi = c; }
  const c = (lo + hi) / 2;
  return { a, g, c, fix: lpDelay(a, w) + M * apDelay(c, w) };
}

/**
 * 한 음을 뜯는다.
 * o = { f:개방 주파수, dur, vel(0..1), p:뜯는 자리(0..0.5), fc:손끝 부드러움(Hz), B, s0, s2,
 *       hor:수평 편파 비율, det:편파 어긋남(센트), tm:강주 때 음높이 치솟음(센트), bend:(t)=>센트,
 *       touch:살 닿는 소리, snap:손톱·술대 소리, thump:통 치는 소리, buzz:줄 떨림, seed }
 */
export function* pluck(sr, o) {
  const r = makeRng(o.seed || 1), vel = clamp(o.vel, 0.05, 1.2);
  const f0 = o.f, M = 4, n = Math.ceil((o.dur + PRE) * sr), pre = Math.round(PRE * sr);
  const out = new Float32Array(n);
  const bend = o.bend || (() => 0);
  // 통을 바로 흔드는 수직 편파는 크게 울리고 금세 스러지며, 수평 편파는 작게 남아 오래 노래한다
  const V = loopDesign(sr, f0, o.B, o.sv ?? o.s0, o.s2v ?? o.s2, M), H = loopDesign(sr, f0, o.B, o.s0 * 1.04, o.s2, M);
  const N0 = sr / f0, size = 1 << Math.ceil(Math.log2(N0 * 1.15 + 16)), mask = size - 1;
  const dv = new Float64Array(size), dh = new Float64Array(size);
  const detH = Math.pow(2, -(o.det || 0) / 1200);

  // --- 들뜸: 뜯긴 줄의 기울기 파형(폭 p 인 펄스)을 손끝 너비로 뭉갠다 ---
  const c0 = bend(0) + (o.tm || 0) * vel * vel, NN = N0 * Math.pow(2, -c0 / 1200);
  const s = 0.1325 * sr / o.fc, p = o.p, amp = vel * Math.sqrt(p) * 1.5;
  const step = (x) => 0.5 * (1 + Math.tanh(1.05 * x / s)), sH = s * (o.soft ?? 1), stepH = (x) => 0.5 * (1 + Math.tanh(1.05 * x / sH));
  // 줄마다·뜯을 때마다 조금씩 다른 배음: 부드러운 잡음을 섞는다
  let nz = 0, nz2 = 0; const na = 0.045, nk = Math.exp(-TAU * o.fc * 0.9 / sr);
  const L = Math.ceil(NN), ang = 0.9 + 0.25 * r(); // 뜯는 방향
  for (let i = 0; i < L; i++) {
    const u = (i / NN * N0 + N0 * 0.5) % N0, h = p * N0 / 2, // 놓인 물결은 반 주기 뒤에 줄받침에 닿는다
      e = step(h - u) + step(h + u) + step(u - N0 + h) + step(N0 + h - u) - 2 - p; // 이웃 주기의 꼬리까지 더해 매끈하게
    nz = nz * nk + (r() * 2 - 1) * (1 - nk); nz2 = nz2 * nk + nz * (1 - nk);
    const x = amp * (e + na * nz2 * 6), eh = stepH(h - u) + stepH(h + u) + stepH(u - N0 + h) + stepH(N0 + h - u) - 2 - p;
    dv[i] = x * ang; dh[i] = amp * (eh + na * nz2 * 6) * (o.hor ?? 0.45);
  }
  // 고리 상태
  let w = L, a1 = 0, b1 = 0;
  const xs = new Float64Array(M * 4); // 전대역통과 상태: V x,y / H x,y
  const base = -amp * p * (ang + (o.hor ?? 0.45)), dck = Math.exp(-1 / (0.006 * sr)); let dc = base;
  const tmA = (o.tm || 0) * vel * vel, tmk = o.s0 * 2.2 + 2.5;
  let DV = NN - V.fix, DH = NN / detH - H.fix; // 현재 지연
  const buzz = o.buzz || 0;
  // 고리 필터를 미리 적셔 둔다: 줄이 이미 그 모양으로 흔들리고 있던 것처럼 시작해야 첫머리에 전기적인 '틱'이 섞이지 않는다
  const soak = (d, D, g, a, c, k0) => {
    let y1 = 0; const b = g * (1 - a), K = Math.min(1600, Math.ceil(NN * 2)), st = xs;
    for (let j = -K; j < 0; j++) {
      let q = (L - D + j) % NN; if (q < 0) q += NN; const k = Math.floor(q), f = q - k; let y = d[k % L] * (1 - f) + d[(k + 1) % L] * f;
      y1 = b * y + a * y1; y = y1;
      for (let m = 0; m < M; m++) { const z = c * (y - st[k0 + 2 * m + 1]) + st[k0 + 2 * m]; st[k0 + 2 * m] = y; st[k0 + 2 * m + 1] = z; y = z; }
    }
    return y1;
  };
  a1 = soak(dv, DV, V.g, V.a, V.c, 0); b1 = soak(dh, DH, H.g, H.a, H.c, 8);

  const run = (i, e) => {
    const { a: av, g: gv, c: cv } = V, { a: ah, g: gh, c: ch } = H, bv = gv * (1 - av), bh = gh * (1 - ah);
    while (i < e) {
      const m = Math.min(e, i + 32), t = (m) / sr;
      const NT = N0 * Math.pow(2, -(bend(t) + tmA * Math.exp(-tmk * t)) / 1200);
      const tv = NT - V.fix, th = NT / detH - H.fix, sv = (tv - DV) / (m - i), sh = (th - DH) / (m - i);
      for (; i < m; i++) {
        DV += sv; DH += sh;
        // 3차 라그랑주 보간으로 분수 지연을 읽는다
        let q = w - DV, k = Math.floor(q), f = q - k;
        let y0 = dv[(k - 1) & mask], y1 = dv[k & mask], y2 = dv[(k + 1) & mask], y3 = dv[(k + 2) & mask];
        let c3 = (y3 - y0) * 0.16666666666666666 + (y1 - y2) * 0.5, c2 = (y0 + y2) * 0.5 - y1, c1 = y2 - y0 * 0.3333333333333333 - y1 * 0.5 - y3 * 0.16666666666666666;
        let y = ((c3 * f + c2) * f + c1) * f + y1;
        const yv = y;
        a1 = bv * y + av * a1; y = a1;
        let x0 = xs[0], z = cv * (y - xs[1]) + x0; xs[0] = y; xs[1] = z;
        x0 = xs[2]; let z2 = cv * (z - xs[3]) + x0; xs[2] = z; xs[3] = z2;
        x0 = xs[4]; z = cv * (z2 - xs[5]) + x0; xs[4] = z2; xs[5] = z;
        x0 = xs[6]; z2 = cv * (z - xs[7]) + x0; xs[6] = z; xs[7] = z2;
        if (buzz > 0 && z2 > buzz) z2 = buzz + (z2 - buzz) * 0.86; // 줄이 괘에 살짝 닿는 비대칭 눌림
        dv[w & mask] = z2;

        q = w - DH; k = Math.floor(q); f = q - k;
        y0 = dh[(k - 1) & mask]; y1 = dh[k & mask]; y2 = dh[(k + 1) & mask]; y3 = dh[(k + 2) & mask];
        c3 = (y3 - y0) * 0.16666666666666666 + (y1 - y2) * 0.5; c2 = (y0 + y2) * 0.5 - y1; c1 = y2 - y0 * 0.3333333333333333 - y1 * 0.5 - y3 * 0.16666666666666666;
        y = ((c3 * f + c2) * f + c1) * f + y1;
        const yh = y;
        b1 = bh * y + ah * b1; y = b1;
        x0 = xs[8]; z = ch * (y - xs[9]) + x0; xs[8] = y; xs[9] = z;
        x0 = xs[10]; z2 = ch * (z - xs[11]) + x0; xs[10] = z; xs[11] = z2;
        x0 = xs[12]; z = ch * (z2 - xs[13]) + x0; xs[12] = z2; xs[13] = z;
        x0 = xs[14]; z2 = ch * (z - xs[15]) + x0; xs[14] = z; xs[15] = z2;
        dh[w & mask] = z2;
        w++;
        dc *= dck;
        out[pre + i] = yv + yh - dc;
      }
    }
  };
  const len = n - pre;
  for (let i = 0; i < len;) { const e = Math.min(len, i + 3072); run(i, e); i = e; yield; }
  // 살은 줄을 단번에 놓지 않는다: 울림이 몇 밀리초에 걸쳐 차오른다
  if (o.rise) { let q = 1 - o.rise[0]; const k = Math.exp(-1 / (o.rise[1] * sr)); for (let i = pre, m = Math.min(n, pre + Math.round(o.rise[1] * 7 * sr)); i < m; i++) { out[i] *= 1 - q; q *= k; } }

  // --- 닿는 소리: 살이 줄에 스치는 소리, 손톱·술대가 튕기는 소리, 통이 울리는 소리 ---
  const burst = (at, dur, dec, lo, hi, g, atk, dec2 = dec, mx = 0) => {
    const k = biquadCoef('bp', Math.sqrt(lo * hi), Math.sqrt(lo * hi) / (hi - lo), 0, sr), k2 = biquadCoef('lp', hi * 1.2, 0.6, 0, sr);
    let z1 = 0, z2 = 0, u1 = 0, u2 = 0; const i0 = Math.max(0, Math.round((PRE + at) * sr)), m = Math.min(n - i0, Math.round(dur * sr));
    for (let i = 0; i < m; i++) {
      const t = i / sr, v = (r() * 2 - 1) * (t < atk ? t / atk : (1 - mx) * Math.exp(-(t - atk) / dec) + mx * Math.exp(-(t - atk) / dec2));
      const y = k[0] * v + z1; z1 = k[1] * v - k[3] * y + z2; z2 = k[2] * v - k[4] * y;
      const q = k2[0] * y + u1; u1 = k2[1] * y - k2[3] * q + u2; u2 = k2[2] * y - k2[4] * q;
      out[i0 + i] += q * g;
    }
  };
  if (o.touch) { burst(-0.011, 0.014, 0.004, 900, 4200, o.touch * 0.10 * (0.4 + vel), 0.006); const q = o.fr || [1, 2600, 9500, 0.006, 0.05, 0.12]; burst(-0.0008, 0.16, q[3], q[1], q[2], o.touch * q[0] * vel, 0.0012, q[4], q[5]); }
  if (o.snap) burst(-0.0006, 0.04, 0.0032, 1800, 8500, o.snap * 0.7 * vel, 0.0003);
  if (o.thump) {
    burst(-0.0005, 0.09, 0.011, 90, 900, o.thump * 1.0 * vel, 0.0006);
    burst(-0.0005, 0.07, 0.006, 900, 5200, o.thump * 0.55 * vel, 0.0002);
  }
  yield;
  // 끝 다듬기
  const fo = Math.min(n, Math.round(Math.min(0.5, o.dur * 0.35) * sr));
  for (let i = 0; i < fo; i++) { const u = i / fo; out[n - 1 - i] *= u * u * (3 - 2 * u); }
  return out;
}

/** 산조 가야금 한 줄의 물성. f=실제 울리는 주파수. 손끝·마찰음 값은 실제 산조 연주의 시간×대역 평균에 맞춰 찾았다 */
export function gayageumSpec(f, vel, seed) {
  const r = makeRng(seed * 7 + 3), L = clamp(1.05 * Math.pow(f / 98, -0.6), 0.3, 1.1);
  return {
    f, vel, seed,
    p: clamp(0.092 / L * (0.88 + 0.26 * r()), 0.07, 0.28),
    fc: (480 + 5300 * Math.pow(vel, 2.2)) * (0.90 + 0.2 * r()),
    B: 5e-5 * Math.pow(f / 122, 1.1),
    s0: 0.9 + f / 330, s2: 6.2e-7, sv: 9 + 13 * r(), s2v: 1.7e-6, soft: 0.95,
    hor: 0.40 + 0.42 * r(), det: 0.5 + 4.2 * r(),
    tm: 26 * Math.pow(98 / f, 0.5), touch: 0.55, thump: 0.95 + 0.4 * r(),
    rise: [0.25, 0.0022 - 0.0008 * vel],
    fr: [(1.45 + 0.65 * r()), 2100 + 900 * r(), 9000 + 2000 * r(), 0.0060 + 0.003 * r(), 0.035, 0.07],
    snap: vel > 0.78 ? (vel - 0.78) * 0.9 : 0,
  };
}

/** 거문고: 굵은 줄, 괘에 짚은 왼손, 술대가 줄과 대모를 함께 친다 */
export function geomungoSpec(f, vel, seed) {
  const r = makeRng(seed * 11 + 5);
  return {
    f, vel, seed,
    p: 0.125 * (0.9 + 0.25 * r()),
    fc: (380 + 2900 * Math.pow(vel, 2)) * (0.92 + 0.16 * r()),
    B: 9e-5 * Math.pow(f / 80, 0.8),
    s0: 1.5 + f / 150, s2: 2.4e-6, sv: 9 + 9 * r(), s2v: 3.6e-6, soft: 1.1,
    hor: 0.55 + 0.35 * r(), det: 0.8 + 3.4 * r(),
    tm: 38 * Math.pow(80 / f, 0.4), touch: 0.3, thump: 0.75 + 0.2 * r(), buzz: 0.42,
    rise: [0.35, 0.0016], fr: [0.75, 1900, 7600, 0.007, 0.04, 0.08],
  };
}
