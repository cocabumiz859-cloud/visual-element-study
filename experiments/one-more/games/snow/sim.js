// 눈덩이의 규칙. 화면·소리·시간 함수는 하나도 모른다. 상태는 통째로 복제할 수 있는 값만 담는다.
//
// 길이 단위 u = 공 반지름(늘 1). 물체의 자리(x, z)는 u 로 적고, 진짜 크기는 s.D(공 지름 cm)와 o.S(물체 키 cm)에만 있다.
// 그래서 내가 커지면 자리는 그대로인 채 모든 물체가 S/D 배로 쪼그라든다.
import { rng, rr, ri, clamp, lerp } from "../../core/kit.js";
import { KINDS, tierOf } from "./kinds.js";

// ---- 구르기
export const FIELD = 7; // 공 중심이 갈 수 있는 반폭
export const START = 10; // 처음 지름(cm)
const V0 = 9.5,
  V1 = 22,
  RAMP = 75; // 구르는 속도: 처음, 끝, 다 빨라지는 데 걸리는 초
const SIDE = 14; // 가로 최고 속도
const PULL = 12,
  GRIP = 24; // 가고 싶은 자리로 당기는 세기, 속도가 붙는 빠르기(둘이 합쳐 살짝 미끄러진다)
const AUTO = 0.015; // 저절로 자라는 비율(1초에)

// ---- 부수기
export const SWEET = 0.92; // 이만큼 비슷한 것을 부수면 크게 자란다(대박)
export const RICH = 0.7; // 이 위로는 부술 값이 있다(금색)
const EAT = 0.55,
  EAT_SWEET = 0.95; // 부순 부피에서 내 몸이 되는 몫
const CHAIN_GAP = 1.7; // 이 안에 또 부수면 이어진다(초)

// ---- 될까 안 될까: 크기가 7% 안쪽으로 비슷한 것에 박기 직전 시간이 느려진다
export const BRINK = 0.07;
const LEAD = [0.1, 0.3]; // 7% 차이 → 똑같을 때, 몇 초 전부터 느려지나(느려지기 전의 초)
const SLOW = 0.35; // 얼마나 느려지나
const SLOW_SIDE = 0.35; // 느려진 동안 옆으로는 이만큼 덜 느려진다(마지막까지 빠져나갈 수 있게)

// ---- 줄 만들기
const AHEAD = 48; // 이만큼 앞까지 미리 놓는다
const ROW = [9.2, 11.8]; // 줄 간격
const EDGE = 6.5; // 물체가 놓이는 반폭
const HOLE = 1.3; // 지나갈 틈의 최소 폭(공 중심 기준)
const MAX_STEP = 4.9; // 어디에 있든 이 안에 살 자리가 있어야 한다(0.5초 안에 갈 수 있는 거리)

export const growth = (q) => Math.cbrt(1 + (q >= SWEET ? EAT_SWEET : EAT) * q * q * q);
/** 공 중심과 물체 중심이 이만큼 가까워지면 닿는다. 부술 것은 넉넉하게, 못 부술 것은 봐주면서. */
export const hitR = (k, q) => (q <= 1 ? 1.05 + KINDS[k].w * 2 * q : 0.8 + KINDS[k].w * 1.8 * q);
/** 눈에 보이는 반폭 */
export const halfW = (k, q) => KINDS[k].w * 2 * q;
export const speedAt = (run) => lerp(V0, V1, clamp(run / RAMP));

export function create(seed) {
  const s = {
    r: seed | 0,
    ev: [],
    t: 0,
    over: false,
    bust: false,
    why: "",
    value: START,
    D: START,
    tier: 0,
    x: 0,
    vx: 0,
    z: 0,
    v: V0,
    run: 0,
    pace: 1,
    wait: false, // true 면 아직 시작 전: 빈 눈밭을 그냥 구른다
    obj: [],
    id: 0,
    chain: 0,
    chainT: 0,
    brink: 0, // brink = 지금 느려지게 만든 물체의 번호
    killer: null,
    // 줄 만들기가 기억하는 것
    rowZ: 9.6,
    rowN: 0,
    prevZ: -20,
    lastR: 0,
    calm: 3, // calm = 다음 잔칫상까지 남은 줄
    rows: [],
    road: 0,
    done: 0,
    mark: START,
    pull: 0.6, // road = "다 부수며 온 사람"의 누적 성장(로그), pull = 이 사람이 그 길을 얼마나 따라오나
  };
  while (s.rowZ < AHEAD) addRow(s);
  return s;
}

/** 시작 전: 빨간 것 하나 없는 눈밭. 솔방울 몇 개만 굴러다녀서 좌우로 움직여 톡톡 부수며 논다(자라지는 않는다). */
export function idle(s) {
  s.wait = true;
  s.obj = [];
  s.toyZ = 7;
  return s;
}
/** 여기서부터 진짜 판을 연다. */
export function start(s) {
  if (!s.wait) return;
  s.wait = false;
  s.obj = s.obj.filter((o) => o.z < s.z + 8);
  s.rows = [];
  s.rowN = 0;
  s.rowZ = s.z + 9.6;
  s.prevZ = s.z - 20;
  s.lastR = 0;
  s.road = s.done = 0;
  while (s.rowZ < s.z + AHEAD) addRow(s);
}
function toys(s) {
  while (s.toyZ < s.z + AHEAD) {
    s.toyZ += rr(s, 2.4, 4.6);
    const S = START * rr(s, 0.34, 0.6);
    add(s, { k: kindFor(s, S), x: rr(s, -EDGE, EDGE), z: s.toyZ, S });
  }
  for (let i = 0; i < s.obj.length; i++) {
    const o = s.obj[i],
      q = o.S / s.D,
      dx = o.x - s.x,
      dz = o.z - s.z,
      R = hitR(o.k, q);
    if (dz < -9) s.obj.splice(i--, 1);
    else if (dx * dx + dz * dz < R * R) {
      s.obj.splice(i--, 1);
      s.ev.push({
        t: "crush",
        id: o.id,
        kind: o.k,
        ratio: q,
        x: o.x,
        z: o.z,
        S: o.S,
        grow: 1,
        chain: 0,
        close: false,
        peak: false,
      });
    }
  }
}

export function step(s, u, dt) {
  if (s.over) return;
  s.t += dt;

  // 1. 될까 안 될까: 아슬아슬한 것에 박기 직전이면 시간이 늘어진다
  const near = s.wait ? null : aim(s);
  if (near && !s.brink) s.ev.push({ t: "brink", id: near.id, q: near.S / s.D });
  if (!near && s.brink) s.ev.push({ t: "slip", id: s.brink });
  s.brink = near ? near.id : 0;
  s.pace += ((near ? SLOW : 1) - s.pace) * Math.min(1, dt * (near ? 45 : 16));
  const h = dt * s.pace,
    hx = dt * lerp(s.pace, 1, SLOW_SIDE);

  // 2. 옆으로: 가고 싶은 자리로 휙, 살짝 미끄러지며
  const to = clamp(u?.x ?? 0, -1, 1) * FIELD;
  s.vx += (clamp((to - s.x) * PULL, -SIDE, SIDE) - s.vx) * Math.min(1, hx * GRIP);
  s.x += s.vx * hx;
  if (Math.abs(s.x) > FIELD) {
    s.x = clamp(s.x, -FIELD, FIELD);
    s.vx = 0;
  }

  // 3. 앞으로
  if (s.wait) {
    s.v = V0 * 0.75;
    s.z += s.v * h;
    toys(s);
    return;
  }
  s.run += h;
  s.v = speedAt(s.run);
  s.z += s.v * h;
  grow(s, s.D * (1 + AUTO * h));

  // 4. 부딪힘
  for (let i = 0; i < s.obj.length; i++) {
    const o = s.obj[i],
      dz = o.z - s.z;
    if (dz > 12) continue;
    if (dz < -9) {
      s.obj.splice(i--, 1);
      continue;
    }
    const q = o.S / s.D,
      dx = o.x - s.x,
      R = hitR(o.k, q);
    if (dx * dx + dz * dz < R * R) {
      if (q > 1) return shatter(s, o, q);
      s.obj.splice(i--, 1);
      crush(s, o, q);
      continue;
    }
    if (dz < 0 && !o.by) {
      o.by = true;
      if (q > 1) {
        const gap = Math.abs(dx) - 1 - halfW(o.k, q);
        if (gap < 1) s.ev.push({ t: "graze", side: Math.sign(dx), q, gap });
      }
    }
  }
  if (s.chain && s.run - s.chainT > CHAIN_GAP) {
    s.ev.push({ t: "cool", n: s.chain });
    s.chain = 0;
  }

  // 5. 줄: 지나온 줄로 이 사람의 실력을 재고, 앞쪽에 새 줄을 놓는다
  while (s.rows.length && s.rows[0].z < s.z) {
    const r = s.rows.shift(),
      d = r.road - s.done;
    if (d > 0.03) {
      s.pull = lerp(s.pull, clamp(Math.log(s.D / s.mark) / d, 0.3, 1.1), 0.2);
      s.done = r.road;
      s.mark = s.D;
    }
  }
  while (s.rowZ < s.z + AHEAD) addRow(s);
}

/** 지금 길로 가면 곧 부딪칠, 나와 크기가 거의 같은 물체. 없으면 null */
function aim(s) {
  let best = null,
    soon = 9;
  for (const o of s.obj) {
    const dz = o.z - s.z;
    if (dz < 0 || dz > 12) continue;
    const q = o.S / s.D,
      off = Math.abs(q - 1);
    if (off > BRINK) continue;
    const R = hitR(o.k, q),
      dx = Math.abs(o.x - s.x - s.vx * 0.05);
    if (dx >= R) continue;
    const left = (dz - Math.sqrt(R * R - dx * dx)) / s.v;
    if (left < lerp(LEAD[1], LEAD[0], off / BRINK) && left < soon) {
      soon = left;
      best = o;
    }
  }
  return best;
}

function grow(s, D) {
  s.D = s.value = D;
  for (const o of s.obj)
    if (o.red && o.S <= D) {
      o.red = false;
      s.ev.push({ t: "turn", id: o.id, q: o.S / D, dz: o.z - s.z });
    }
  const t = tierOf(D);
  if (t > s.tier) {
    s.tier = t;
    s.ev.push({ t: "tier", n: t });
  }
}

function crush(s, o, q) {
  const g = growth(q),
    rich = q >= RICH,
    close = s.brink === o.id;
  if (rich) {
    s.chain++;
    s.chainT = s.run;
  }
  if (close) s.brink = 0;
  s.ev.push({
    t: "crush",
    id: o.id,
    kind: o.k,
    ratio: q,
    x: o.x,
    z: o.z,
    S: o.S,
    grow: g,
    chain: s.chain,
    close,
    peak: q > SWEET,
  });
  grow(s, s.D * g);
}

function shatter(s, o, q) {
  s.over = true;
  s.bust = q <= 1.15 || s.chain > 0;
  s.why = q <= 1.15 ? "almost" : s.chain ? "chain" : "wall";
  s.value = s.D;
  const need = hitR(o.k, q) - Math.abs(o.x - s.x),
    side = o.x > s.x ? -1 : 1; // 가까운 쪽으로 얼마나 더 비켰어야 했나(u)
  s.killer = { id: o.id, k: o.k, S: o.S, x: o.x, z: o.z, q, need, side };
  s.ev.push({ t: "shatter", id: o.id, kind: o.k, ratio: q, bust: s.bust });
}

// ================================================================ 줄 만들기
// 한 줄은 "사다리"다. 닿을 때쯤의 내 크기를 짐작해 그 둘레로 16~20%씩 커지는 물체 서너 개를 놓는다.
// 그래서 내가 얼마나 컸든 그 줄에는 늘 "지금 부술 수 있는 제일 큰 것"과 "앞의 것을 부숴야만 부술 수 있는 빨간 것"이 함께 있다.
// 마지막으로 어디에 서 있든 살 길이 있는지 확인하고, 없으면 큰 것부터 치운다.

function addRow(s) {
  const n = s.rowN++,
    z = s.rowZ,
    far = z - s.z,
    v = s.v + 0.6,
    T = far / v,
    hard = clamp((s.run + T) / 65);
  const low = s.D * (1 + AUTO * T); // 아무것도 안 부숴도 이만큼은 된다(확실)
  const want = s.D * Math.exp(s.pull * (s.road - s.done) + AUTO * T); // 여기 닿을 때쯤의 지름(짐작)
  const L = [];
  let span = rr(s, ...ROW),
    depth = 0;

  if (n < 3) opening(s, L, n);
  else if (n > 5 && s.calm <= 0 && rng(s) < 0.45) {
    feast(s, L, low, want);
    depth = 11;
    span += 5;
    s.calm = ri(s, 3, 6);
  } else {
    ladder(s, L, want, hard);
    s.calm--;
  }

  // 살 길: 어디에 서 있든 옆으로 갈 수 있는 거리 안에 지나갈 틈(또는 확실히 부술 것)이 있어야 한다
  const big = () => L.reduce((m, o) => Math.max(m, o.S > low ? hitR(o.k, o.S / low) : 0), 0);
  const step = () => Math.min(MAX_STEP, SIDE * Math.max(0, (z - s.prevZ - 0.6 * (big() + s.lastR)) / v - 0.06));
  while (!open(L, low, step())) {
    const reds = L.filter((o) => o.S > low).sort((a, b) => b.S - a.S),
      o = reds[rng(s) < 0.6 ? 0 : ri(s, 0, reds.length - 1)];
    if (reds.length > 1) L.splice(L.indexOf(o), 1);
    else o.S = low * rr(s, 0.88, 0.98);
  }
  s.lastR = big();
  s.prevZ = z + depth;
  for (const o of L) add(s, o);
  sprinkle(s, z + depth, span - depth * 0.5, low);
  s.road += Math.log(growth(0.95));
  s.rows.push({ z: z + depth, road: s.road });
  s.rowZ = z + depth * 0.6 + span;
}

function add(s, o) {
  o.id = ++s.id;
  o.red = o.S > s.D;
  o.by = false;
  s.obj.push(o);
}
function put(s, L, S, x, dz = 0) {
  const o = { k: kindFor(s, S), x: clamp(x, -EDGE, EDGE), z: s.rowZ + dz, S };
  L.push(o);
  return o;
}

/** 첫 세 줄: 어디로 가든 와작, 금색 하나, 그리고 그걸 부숴야 금색이 되는 빨강. 규칙은 이 3초가 다 가르친다. */
function opening(s, L, n) {
  const side = (s.side ??= rng(s) < 0.5 ? -1 : 1);
  if (n === 0)
    for (let i = 0; i < 5; i++) put(s, L, START * rr(s, 0.42, 0.66), -5.4 + i * 2.7 + rr(s, -0.3, 0.3), rr(s, -0.7, 0.7));
  if (n === 1) {
    put(s, L, START * 0.98, side * rr(s, 0.8, 2.4));
    put(s, L, START * 0.5, -side * 3.2);
    put(s, L, START * 0.42, side * 5.8);
  }
  if (n === 2) {
    put(s, L, START * 1.16, side * rr(s, -2.2, 0.4));
    put(s, L, START * 0.55, side * 5.2);
  }
}

/** 사다리 한 줄. 크기 순서와 자리는 섞는다. */
function ladder(s, L, want, hard) {
  const rung = rr(s, 1.16, 1.25),
    sizes = [0.82, 0.96].map((q) => q * rr(s, 0.95, 1.04));
  sizes.push(sizes[1] * rung); // 앞의 것을 부숴야 부술 수 있는 것
  if (rng(s) < 0.35 + hard * 0.65) sizes.push(sizes[1] * rung * rr(s, 1.12, 1.3)); // 두 번 이어야 하는 것
  if (rng(s) < 0.2 + hard * 0.75) sizes.push(rr(s, 1.5, 1.9 + hard * 0.8)); // 못 부술 벽
  if (rng(s) < 0.45) sizes[0] *= rr(s, 0.5, 0.75); // 가끔은 쉬운 것이 별 볼 일 없다
  if (hard > 0.5 && rng(s) < 0.3) sizes.shift();
  // 자리: 순서를 섞어 왼쪽부터 늘어놓고, 남는 폭을 틈으로 나눈다. 넘치면 하나를 뺀다
  const W = EDGE * 2 + 2.4,
    list = sizes.map((q) => ({ S: q * want, k: kindFor(s, q * want), q }));
  for (let i = list.length - 1; i > 0; i--) {
    const j = ri(s, 0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  const wide = () => list.reduce((a, o) => a + halfW(o.k, o.q) * 2, 0);
  while (wide() > W - 1.5 && list.length > 2) list.splice(ri(s, 0, list.length - 1), 1);
  const cut = list.map(() => 0.25 + rng(s));
  cut.push(0.25 + rng(s));
  const sum = cut.reduce((a, b) => a + b, 0),
    free = Math.max(0, W - wide());
  let x = -W / 2;
  list.forEach((o, i) => {
    const r = halfW(o.k, o.q);
    x += (cut[i] / sum) * free + r;
    L.push({ k: o.k, x: clamp(x, -EDGE, EDGE), z: s.rowZ + rr(s, -1.1, 1.1), S: o.S });
    x += r;
  });
}

/** 잔칫상: 확실히 부술 것들이 구불구불 이어진다. 잘 따라가면 다 먹는다. */
function feast(s, L, low, want) {
  const a = rr(s, 2.2, 4.2) * (rng(s) < 0.5 ? -1 : 1),
    c = rr(s, -2.2, 2.2),
    ph = rr(s, -0.4, 0.4);
  for (let i = 0; i < 5; i++)
    put(s, L, Math.min(want * rr(s, 0.66, 0.9), low * rr(s, 0.84, 0.99)), c + a * Math.sin(ph + i * 1.25), i * 2.75);
}

/** 줄 사이에 흩뿌린 아주 작은 것들. 언제나 손에 뭔가 부서지게. */
function sprinkle(s, z, span, low) {
  for (let i = ri(s, 1, 3); i > 0; i--)
    add(s, { k: kindFor(s, low * 0.4), x: rr(s, -EDGE, EDGE), z: z + span * rr(s, 0.3, 0.75), S: low * rr(s, 0.2, 0.5) });
}

/** 이 줄이 공평한가: 모든 자리에서 step 안에 폭 HOLE 이상의 살 자리가 있는가 */
function open(L, low, step) {
  const N = 57,
    G = (FIELD * 2) / (N - 1),
    W = Math.ceil(HOLE / G),
    ok = [];
  for (let i = 0; i < N; i++) {
    const x = -FIELD + i * G;
    ok.push(L.every((o) => o.S <= low || Math.abs(x - o.x) > hitR(o.k, o.S / low) + 0.12));
  }
  for (let i = 0; i < N; ) {
    let j = i;
    while (j < N && ok[j]) j++;
    if (j > i && j - i < W) for (let k = i; k < j; k++) ok[k] = false;
    i = Math.max(j, i + 1);
  }
  let last = -99;
  const near = [];
  for (let i = 0; i < N; i++) {
    if (ok[i]) last = i;
    near[i] = (i - last) * G;
  }
  last = 999;
  for (let i = N - 1; i >= 0; i--) {
    if (ok[i]) last = i;
    if (Math.min(near[i], (last - i) * G) > step) return false;
  }
  return true;
}

/** 이 크기에 어울리는 물체. 크기 범위의 가운데일수록 자주 나온다. */
function kindFor(s, S) {
  let sum = 0;
  const w = KINDS.map((k) => {
    if (S < k.lo || S > k.hi) return 0;
    const m = Math.log(S / k.lo) / Math.log(k.hi / k.lo),
      v = 0.15 + Math.sin(Math.PI * Math.min(1, Math.max(0, m)));
    sum += v;
    return v;
  });
  if (!sum) return S < KINDS[0].lo ? 0 : KINDS.length - 1;
  let p = rng(s) * sum;
  for (let i = 0; i < w.length; i++) {
    p -= w[i];
    if (p <= 0 && w[i]) return i;
  }
  return w.findIndex(Boolean);
}
