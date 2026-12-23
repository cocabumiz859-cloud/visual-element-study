// 눈덩이의 규칙. 화면·소리·시간 함수는 하나도 모른다. 상태는 통째로 복제할 수 있는 값만 담는다.
//
// 길이 단위 u = 공 반지름(늘 1). 물체의 자리(x, z)는 u 로 적고, 진짜 크기는 s.D(공 지름 cm)와 o.S(물체 키 cm)에만 있다.
// 그래서 내가 커지면 자리는 그대로인 채 모든 물체가 S/D 배로 쪼그라든다.
import { rng, rr, ri, clamp, lerp, ease } from "../../core/kit.js";
import { KINDS, tierOf } from "./kinds.js";

// ---- 구르기
export const FIELD = 7; // 공 중심이 갈 수 있는 반폭
export const START = 20; // 처음 지름(cm)
const V0 = 9.5,
  V1 = 22,
  RAMP = 75; // 구르는 속도: 처음, 끝, 다 빨라지는 데 걸리는 초
const SIDE = 14; // 가로 최고 속도
const PULL = 12,
  GRIP = 24; // 가고 싶은 자리로 당기는 세기, 속도가 붙는 빠르기(둘이 합쳐 살짝 미끄러진다)
const AUTO = 0.015; // 저절로 자라는 비율(1초에)

// ---- 부수기
export const SWEET = 0.86; // 이만큼 비슷한 것을 부수면 크게 자란다(대박)
export const RICH = 0.7; // 이 위로는 부술 값이 있다(금색)
const EAT = 0.55,
  EAT_SWEET = 0.95; // 부순 부피에서 내 몸이 되는 몫
const CHAIN_GAP = 1.7; // 이 안에 또 부수면 이어진다(초)

// ---- 될까 안 될까: 나와 크기가 거의 같은 것에 박기 직전 시간이 느려진다. 넉넉히 이긴 것에는 걸지 않는다
export const BRINK = [0.98, 1.07];
const LEAD = [0.1, 0.3]; // 7% 차이 → 똑같을 때, 몇 초 전부터 느려지나(느려지기 전의 초)
const SLOW = 0.35; // 얼마나 느려지나
const SLOW_SIDE = 0.35; // 느려진 동안 옆으로는 이만큼 덜 느려진다(마지막까지 빠져나갈 수 있게)

// ---- 줄 만들기
const AHEAD = 48; // 이만큼 앞까지 미리 놓는다
const ROW = [9.2, 11.8]; // 줄 간격
const EDGE = 6.5; // 물체가 놓이는 반폭
const HOLE = 1.3; // 지나갈 틈의 최소 폭(공 중심 기준)
const MAX_STEP = 4.3; // 어디에 있든 이 안에 살 자리가 있어야 한다(0.5초 안에 갈 수 있는 거리)
const KIND = 7; // 처음 이만큼의 줄은 봐준다: 가만히 있어도 빨강이 비껴가고, 한 줄에 빨강이 둘 이상 서지 않는다
const RATE = [0.004, 0.022]; // 1u 구를 때마다 자라는 몫(로그)의 아래위
const ROOM = 0.4; // 먹으러 가는 길은 빨강에서 이만큼 더 떨어져 있다

// ---- 뽁뽁뽁 길
const POP = 0.13; // 작은 것과 작은 것 사이(초)
const SNACK = [0.27, 0.36]; // 작은 것의 크기(내 지름의 몇 배)
const SNACK_MAX = 0.5; // 뒤집어 주려고 키울 때도 여기까지
const JUST = 1.012,
  AMPLE = 1.055; // 늘 먹던 만큼 길을 먹으면 끝의 빨강보다 이만큼 커진다: 박기 직전에 간신히 / 넉넉하게

const BACK = [0.5, 1]; // 죽고 나서 "여기로 갔으면 살았다"를 따져 볼 때 되돌아가는 초. 0.5초 전에는 벌써 갈 곳이 없었으면 1초 전으로

export const growth = (q) => Math.cbrt(1 + (q >= SWEET ? EAT_SWEET : EAT) * q * q * q);
/** 공 중심과 물체 중심이 이만큼 가까워지면 닿는다. 부술 것은 넉넉하게, 못 부술 것은 봐주면서. */
export const hitR = (k, q) => (q <= 1 ? 1.05 + KINDS[k].w * 2 * q : 0.8 + KINDS[k].w * 1.8 * q);
/** 눈에 보이는 반폭 */
export const halfW = (k, q) => KINDS[k].w * 2 * q;
export const speedAt = (run) => lerp(V0, V1, clamp(run / RAMP));

/** x = 처음 놓이는 자리(다시 할 때는 손가락이 있는 곳) */
export function create(seed, x) {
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
    x: x ?? 0,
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
    brink: 0, // 지금 느려지게 만든 물체의 번호
    killer: null,
    past: [],
    gone: [], // 방금까지의 내 자취와 방금 부순 것들(죽었을 때 되돌아가 볼 만큼만)
  };
  lay(s);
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
  s.obj = s.obj.filter((o) => o.z < s.z + 3);
  lay(s);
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
  remember(s);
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
        if (gap < 1) s.ev.push({ t: "graze", id: o.id, side: Math.sign(dx), q, gap, x: o.x, z: o.z });
      }
    }
  }
  if (s.chain && s.run - s.chainT > CHAIN_GAP) {
    s.ev.push({ t: "cool", n: s.chain });
    s.chain = 0;
  }

  // 5. 줄: 지나온 줄로 이 사람이 얼마나 빨리 자라는지 재고, 앞쪽에 새 줄과 길을 놓는다
  while (s.rows.length && s.rows[0].end < s.z) {
    const { end, ate, n } = s.rows.shift();
    if (ate > 1) s.knack = lerp(s.knack, ate / n, 0.25);
    s.rate = lerp(s.rate, clamp(Math.log(s.D / s.mark[1]) / (end - s.mark[0]), RATE[0], RATE[1]), 0.2);
    s.mark = [end, s.D];
  }
  while (s.rowZ < s.z + AHEAD) addRow(s);
  for (let i = 0; i < 2 && i < s.rows.length; i++) if (!s.rows[i].way) path(s, s.rows[i]);
}

/** 지금 길로 가면 곧 부딪칠, 나와 크기가 거의 같은 물체. 없으면 null */
function aim(s) {
  let best = null,
    soon = 9;
  for (const o of s.obj) {
    const dz = o.z - s.z;
    if (dz < 0 || dz > 12) continue;
    const q = o.S / s.D;
    if (q < BRINK[0] || q > BRINK[1]) continue;
    const R = hitR(o.k, q),
      dx = Math.abs(o.x - s.x - s.vx * 0.05);
    if (dx >= R) continue;
    const left = (dz - Math.sqrt(R * R - dx * dx)) / s.v;
    if (left < lerp(LEAD[1], LEAD[0], Math.abs(q - 1) / (BRINK[1] - 1)) && left < soon) {
      soon = left;
      best = o;
    }
  }
  return best;
}

function grow(s, D) {
  const g = D / s.D;
  s.D = s.value = D;
  for (const o of s.obj)
    if (o.z > s.fixZ) o.S *= g; // 길이 놓이지 않은 먼 줄은 아직 크기가 정해지지 않았다: 나와 함께 자라 있다가 길이 놓일 때 굳는다
    else if (o.red && o.S <= D) {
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
  for (const r of s.rows) if (o.dot && r.way === o.way) r.ate++;
  s.gone.push(o);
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
  if (s.ghost) return;
  s.bust = q <= 1.15 || s.chain > 0;
  s.why = q <= 1.15 ? "almost" : s.chain ? "chain" : "wall";
  s.value = s.D;
  s.killer = { id: o.id, k: o.k, S: o.S, x: o.x, z: o.z, q, safe: refuge(s, BACK[0]) ?? refuge(s, BACK[1]) ?? null };
  s.ev.push({ t: "shatter", id: o.id, kind: o.k, ratio: q, bust: s.bust });
}

// ================================================================ "왼쪽으로 40cm만"
/** 되돌아가 볼 만큼만 자취를 남긴다. */
function remember(s) {
  const { t, x, vx, z, v, run, pace, D, tier, brink, chain, chainT } = s;
  if (!(t < s.past.at(-1)?.t + 0.04)) s.past.push({ t, x, vx, z, v, run, pace, D, tier, brink, chain, chainT });
  while (s.past[1]?.t <= t - BACK[1]) s.past.shift();
  while (s.gone[0]?.z < s.past[0].z - 3) s.gone.shift();
}
/** back 초 전으로 돌아가 곧장 갔다면 정말로 살았을 가장 가까운 자리. 어림하지 않고 같은 규칙으로 굴려 본다. 되도록 둘레 0.3u 가 다 살 자리인 곳. */
function refuge(s, back) {
  const from = s.past.findLast((p) => p.t <= s.t - back) ?? s.past[0],
    near = [...s.gone, ...s.obj].filter((o) => o.z > from.z - 3 && o.z < s.z + 14),
    run = { "-1": 0, 1: 0 };
  let thin;
  const lives = (x) => {
    const c = { ...from, ghost: true, ev: [], past: [], gone: [], rows: [], rowZ: Infinity, obj: near.map((o) => ({ ...o })) };
    while (!c.over && c.z < s.z + 4) step(c, { x: x / FIELD }, 1 / 120);
    return !c.over;
  };
  for (let d = 0.15; d < SIDE * back; d += 0.15)
    for (const side of [-1, 1]) {
      const x = s.x + side * d;
      run[side] = Math.abs(x) <= FIELD && lives(x) ? run[side] + 1 : 0;
      if (run[side]) thin ??= x;
      if (run[side] === 3) return x - side * 0.15;
    }
  return thin;
}

// ================================================================ 줄 만들기
// 한 줄은 "사다리"다. 닿을 때쯤의 내 크기를 짐작해 그 둘레로 한 칸씩 커지는 물체 서너 개를 놓는다.
// 그래서 내가 얼마나 컸든 그 줄에는 늘 "지금 부술 수 있는 제일 큰 것"과 "앞의 것을 부숴야만 부술 수 있는 빨간 것"이 함께 있다.
// 줄마다 하나는 아무것도 못 먹고 와도 확실히 부술 수 있고, 앞줄에서 무엇을 부쉈든 이 줄의 금색 하나에는 닿을 수 있다. 그래서 금색 길이 끊기지 않는다.

/** 새 판의 첫 줄들 */
function lay(s) {
  Object.assign(s, {
    rowZ: s.z + 9.6,
    rowN: 0,
    prevZ: s.z - 20, // 앞줄의 끝
    freeZ: s.z - 20, // 앞줄의 빨강을 다 지나 옆으로 갈 수 있게 되는 곳
    spots: [s.x], // 앞줄에서 먹었을 법한 자리들. 첫째는 확실한 것이 있던 자리
    calm: 3, // 다음 잔칫상까지 남은 줄
    knack: 0.7, // 이 사람은 따라가기로 한 길의 알을 얼마나 알뜰히 먹나(0~1)
    tease: 9, // 다음 "간신히"까지 남은 줄. 처음 열 줄 동안은 길을 믿어도 된다
    rows: [],
    rate: 0.011, // 이 사람이 1u 구를 때마다 자라는 몫(로그)
    mark: [s.z, s.D], // 마지막으로 잰 자리와 그때의 지름
    tail: { x: s.x, z: s.z + 1 }, // 뽁뽁뽁 길의 끝
  });
  while (s.rowZ < s.z + AHEAD) addRow(s);
  path(s, s.rows[0]);
  path(s, s.rows[1]);
}

function addRow(s) {
  const n = s.rowN++,
    z = s.rowZ,
    v = s.v + 0.6,
    hard = clamp((s.run + (z - s.z) / v) / 65);
  const low = s.D; // 아무것도 안 부숴도 이만큼은 된다(확실). 이보다 작은 것은 크기가 굳을 때 벌써 금색이다
  const want = s.D * Math.exp(s.rate * (z - (s.rows.at(-2)?.end ?? s.z))); // 여기 닿을 때쯤의 지름(짐작): 크기가 굳은 뒤로도 두 줄을 더 부수며 온다
  const reach = Math.min(6, (SIDE * 0.6 * (z - s.prevZ - 3)) / v); // 앞줄에서 부수고 여기까지 옆으로 여유 있게 가는 거리
  let span = rr(s, ...ROW),
    L;
  if (n < 3) s.spots = (L = opening(s, n)).map((o) => o.x);
  else if (n > 5 && s.calm <= 0 && rng(s) < 0.45) {
    L = feast(s, low, want, reach);
    span += 5;
    s.calm = ri(s, 3, 6);
  } else {
    L = ladder(s, low, want, reach, hard, v);
    s.calm--;
  }
  s.freeZ = Math.max(...L.map((o) => o.z + block(o, low)));
  const end = L.at(-1); // 잔칫상은 길다
  s.prevZ = Math.max(z, end.z);
  for (const o of L) add(s, o);
  s.rows.push({ z, end: s.prevZ, endX: end.z > z + 2 ? end.x : null, way: 0, n: 0, ate: 0 }); // endX = 잔칫상이 끝나는 자리. n, ate = 길에 놓인 알, 그중 먹은 알
  s.rowZ = z + (s.prevZ - z) * 0.6 + span;
}

function add(s, o) {
  o.id = ++s.id;
  o.red = o.S > s.D;
  o.by = false;
  s.obj.push(o);
}
const thing = (s, S, x, z) => ({ k: kindFor(s, S), x: clamp(x, -EDGE, EDGE), z, S });
/** 지름이 D 일 때 못 부술 것이 앞뒤로 길을 막는 길이(부술 수 있으면 0) */
const block = (o, D) => (o.S > D ? 0.6 * hitR(o.k, o.S / D) : 0);
/** 지름이 D 일 때 x 로 지나가면 빨강에서 room 넘게 떨어지나 */
const clear = (L, D, x, room, but) => L.every((o) => o === but || o.S <= D || Math.abs(x - o.x) > hitR(o.k, o.S / D) + room);

/** 첫 세 줄: 1초 안에 대박, 옆으로 가야 먹는 금색, 그 뒤로 길을 먹어야 금색이 되는 빨강. 금색을 먹으러 간 사람만 빨강을 만난다. 규칙은 이 3초가 다 가르친다. */
function opening(s, n) {
  const x = clamp(s.x, -3.5, 3.5),
    side = (s.side ??= rng(s) < 0.5 ? -1 : 1),
    put = (q, dx, dz = 0) => thing(s, START * q, x + dx, s.rowZ + dz);
  if (n === 0)
    return [0.5, 0.78, 0.95, 0.78, 0.5].map((q, i) => put(q * rr(s, 0.98, 1.01), (i - 2) * 2.7 + (i - 2 ? rr(s, -0.3, 0.3) : 0), i === 2 ? 0 : rr(s, -0.7, 0.7)));
  if (n === 1) return [put(0.97, side * rr(s, 1.6, 3)), put(0.5, -side * 2.6), put(0.45, side * 6)];
  return [put(0.78, -side * 3.4), put(1.15, side * rr(s, 2.1, 3.2))]; // 빨강의 크기는 첫 대박을 먹은 뒤의 나와 견준 것
}

/**
 * 사다리 한 줄. 앞줄에서 먹었을 법한 자리(spots)를 가장 넓은 틈에서 둘로 갈라,
 * 확실한 것은 앞줄의 확실한 것이 든 쪽에서, 비슷한 것은 나머지 쪽에서 닿는 곳에 놓는다.
 * 지킬 것을 다 지킬 때까지 다시 놓아 보고, 안 되면 큰 것부터 치운다.
 */
function ladder(s, low, want, reach, hard, v) {
  const rung = rr(s, 1.16, 1.25),
    top = want * rr(s, 0.84, 0.92),
    sizes = [Math.min(want * rr(s, 0.7, 0.78), low * 0.96), top]; // 확실한 것, 비슷한 것
  if (s.rowN <= KIND) sizes.push(low * rr(s, 0.72, 0.96));
  else {
    sizes.push(top * rung); // 앞의 것을 부숴야 부술 수 있는 것
    if (rng(s) < 0.05 + hard * 0.9) sizes.push(top * rung * rr(s, 1.12, 1.3)); // 두 번 이어야 하는 것
    if (rng(s) < hard * 0.9) sizes.push(want * rr(s, 1.5, 1.9 + hard * 0.8)); // 못 부술 벽
  }
  const list = sizes.map((S) => ({ S, k: kindFor(s, S) })),
    [from] = s.spots,
    a = [...s.spots].sort((p, q) => p - q),
    cut = a[2] - a[1] > a[1] - a[0] ? 2 : 1,
    sides = [a.slice(0, cut), a.slice(cut)];
  if (sides[1].includes(from)) sides.reverse();
  const spans = [span([from, ...sides[0]], reach), span(sides[1].length ? sides[1] : [from], reach)];
  for (let i = 1; ; i++) {
    const L = scatter(s, list, want, spans);
    if (L) {
      const [sure] = L,
        room = Math.min(...L.map((o) => o.z - block(o, low))) - s.freeZ, // 앞줄을 지나 이 줄에 막히기까지
        step = Math.min(MAX_STEP, SIDE * Math.max(0, room / v - 0.06));
      if (clear(L, low, sure.x, ROOM) && open(L, low, step) && (s.rowN > KIND || clear(L, low, s.x, 0))) {
        s.spots = L.slice(0, 3).map((o) => o.x);
        return L;
      }
    }
    if (i % 40 === 0 && list.length > 1) list.splice(list.indexOf(list.reduce((p, q) => (q.S > p.S ? q : p))), 1);
  }
}
/** 이 자리들 모두에서 닿는 곳. 그런 데가 없으면 첫 자리에서 닿는 곳 */
function span(xs, reach) {
  const lo = Math.max(-EDGE, ...xs.map((x) => x - reach)),
    hi = Math.min(EDGE, ...xs.map((x) => x + reach));
  return lo < hi ? [lo, hi] : span([xs[0]], reach);
}
/** 하나씩 겹치지 않게 놓는다. 앞의 둘은 맡은 자리들에서 닿는 곳에, 나머지는 아무 데나. 놓을 데가 없으면 null */
function scatter(s, list, want, spans) {
  const L = [],
    r = (o) => halfW(o.k, o.S / want);
  for (const o of list) {
    const [lo, hi] = spans[L.length] ?? [-EDGE, EDGE];
    let x, i = 0;
    do {
      if (i++ > 6) return null;
      x = rr(s, lo, hi);
    } while (L.some((p) => Math.abs(p.x - x) < r(p) + r(o) + 0.3));
    L.push({ ...o, x, z: s.rowZ + rr(s, -1.1, 1.1) });
  }
  return L;
}

/** 잔칫상: 확실히 부술 것들이 구불구불 이어진다. 잘 따라가면 다 먹는다. */
function feast(s, low, want, reach) {
  const a = rr(s, 2.2, 4.2) * (rng(s) < 0.5 ? -1 : 1),
    [lo, hi] = span(s.spots, reach),
    c = clamp(rr(s, -2.2, 2.2), lo, hi),
    L = [0, 1, 2, 3, 4].map((i) =>
      thing(s, Math.min(want * rr(s, 0.66, 0.9), low * rr(s, 0.84, 0.96)), c + a * Math.sin(i * 1.25), s.rowZ + i * 2.75),
    );
  for (const o of L.slice(0, 3)) o.way = -1; // 다음 길은 이 셋은 먹고 온 사람에게 맞춘다
  s.spots = [L[4].x];
  return L;
}

/** 이 줄이 공평한가: 모든 자리에서 step 안에 폭 HOLE 이상의 살 자리가 있는가 */
function open(L, low, step) {
  const N = 57,
    G = (FIELD * 2) / (N - 1),
    W = Math.ceil(HOLE / G),
    ok = Array.from({ length: N }, (_, i) => clear(L, low, -FIELD + i * G, 0.12));
  for (let i = 0; i < N; ) {
    let j = i;
    while (j < N && ok[j]) j++;
    if (j > i && j - i < W) ok.fill(false, i, j);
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

/** x 에서 닿을 수 있는 가장 맛있는 것. 길의 알 feed 개가 먹여 키워 줄 수 있으면 조금 더 큰 빨강이 제일 맛있다. full = 그러려면 보태야 할 부피(내 부피의 몇 배) */
function pick(L, D, x, reach, margin, feed) {
  let lead = null,
    best = 0,
    full = 0;
  for (const o of L) {
    const q = o.S / D,
      need = q > 1 ? ((q * margin) ** 3 - 1) / EAT : 0,
      score = need > feed * SNACK_MAX ** 3 ? 0 : q > 1 ? 1 + q : q;
    if (score > best && Math.abs(o.x - x) <= reach && clear(L, D, o.x, ROOM, o)) [lead, best, full] = [o, score, need];
  }
  return { lead, full };
}

/**
 * 뽁뽁뽁 길: 앞줄에서 부순 자리부터 이 줄에서 가장 맛있는 것 코앞까지, 작은 것들이 점점 커지며 한 줄로 이어진다.
 * 끝에 있는 것이 조금 더 큰 빨강이면, 길을 다 먹었을 때 꼭 그만큼 커지도록 크기를 맞춘다. 그래서 박기 직전에 금색으로 뒤집힌다.
 */
function path(s, r) {
  r.way = ++s.id;
  s.fixZ = r.end + 1.5;
  const from = s.tail,
    wait = (r.z - s.z) / s.v,
    v = speedAt(s.run + wait),
    row = s.obj.filter((o) => Math.abs(o.z - r.z) < 1.3),
    reach = (SIDE * 0.62 * (r.z - from.z - 3)) / v;
  let D = s.D * (1 + AUTO * wait); // 길을 따라온 사람이 이 길 앞에 섰을 때의 지름
  for (const o of s.obj.filter((o) => o.way && o.z > s.z && o.z < r.z - 1.3).sort((a, b) => a.z - b.z)) if (o.S <= D) D *= growth(o.S / D);

  const n = clamp(Math.round((r.z - from.z - 3) / Math.max(1.3, v * POP)) + 1, 2, 8),
    just = s.tease-- <= 0,
    feed = (n - 1) * Math.max(0.5, s.knack); // 끝의 것에 닿기 전에 먹을 알(이 사람이 늘 먹던 만큼)
  let { lead, full } = pick(row, D, from.x, reach, just ? JUST : AMPLE, feed);
  if (full && just) s.tease = ri(s, 4, 7);
  lead ??= pick(row, D, from.x, reach * 1.4, 1, 0).lead; // 멀어도 곧장 가면 닿는 금색
  let x = lead?.x ?? from.x; // 이끌 것이 없으면 가장 가까운 빈자리로
  for (let d = 0; !lead && !clear(row, D, x, ROOM) && d < FIELD; d += 0.5) x = [from.x - d, from.x + d].find((x) => Math.abs(x) < FIELD && clear(row, D, x, ROOM)) ?? x;

  const z0 = from.z + 1.5,
    z1 = lead ? lead.z - hitR(lead.k, 1) - 0.2 : r.z - 1.5, // 마지막 알은 끝엣것에 닿기 직전에 먹는다
    far = clamp(Math.abs(x - from.x) / reach), // 멀수록 곧게
    arc = rr(s, 0.7, 1.7) * (rng(s) < 0.5 ? -1 : 1) * (1 - far),
    size = (t) => 0.8 + 0.35 * t,
    S = full ? D * Math.cbrt(full / feed) : D * rr(s, ...SNACK),
    k = kindFor(s, S);
  r.n = n;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    add(s, {
      k,
      x: clamp(lerp(from.x, x, lerp(ease.smooth(t), t, far)) + arc * Math.sin(Math.PI * t), -EDGE, EDGE),
      z: lerp(z0, z1, t),
      S: Math.min(S * size(t), s.D * 0.9),
      way: r.way,
      dot: true,
    });
  }
  if (lead) lead.way = r.way;
  s.tail = r.endX === null ? { x, z: r.z } : { x: r.endX, z: r.end };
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
