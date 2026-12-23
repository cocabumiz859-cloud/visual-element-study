// 물숨의 규칙만 담는다. 길이는 m, 시간은 초. y 는 깊이(아래로 갈수록 크다), 수면이 0.
// (x, y) 는 해녀의 몸 한가운데. 그림과 소리는 여기 없다.
import { rr, ri, rng, pick, clamp, lerp } from "../../core/kit.js";

export const RULE = {
  speed: 4.5, // 빈 그물로 힘껏 헤엄칠 때 (m/s)
  heavy: 0.985, // 하나 담을 때마다 올라가는 빠르기에 곱한다
  swimK: 3.4, // 힘껏 찰 때 뜻한 빠르기를 따라잡는 세기 (1/초)
  glideK: 0.85, // 힘을 뺐을 때. 작을수록 오래 미끄러진다
  breath: 28, // 힘껏 헤엄치면 숨이 이만큼 간다 (초)
  rest: 42, // 미끄러지기만 하면
  dark: 2, // 물숨: 숨이 끊긴 뒤 버티는 시간 (초)
  alarm: 2.5, // 여유가 이만큼(초) 남으면 심장이 먼저 뛴다. 내려가는 중이라면 눈금을 넘기 1초쯤 전이다
  stake: 6, // 이만큼(m) 아래에서 숨이 끊기면 두 배. 얕을수록 덜 준다: 목숨을 건 만큼만 받는다
  reach: 1.5, // 이 안에 들어온 것은 손에 빨려 온다. 숨 고리의 반지름이기도 하다
  plunge: 7, // 첫 자맥질 빠르기 (m/s)
  earnest: 2, // 여기까지는 내려가야 손을 뻗는다 (m). 들어가자마자 되돌아 나온 것은 잠수가 아니니, 하나 스쳤다고 판이 끝나서는 안 된다
  wide: 18,
  floor: 63.5,
  lift: 3, // 물방울 기둥이 밀어 올리는 빠르기 (m/s)
  slice: 0.7, // 아래로 힘껏 차면 물방울 기둥의 힘을 이만큼은 가르고 지나간다. 기둥은 살 길이지 벽이 아니다
  price: (d) => Math.round(10 * Math.exp(d / 12)),
};

/** 길이. Math.hypot 은 부를 때마다 배열을 만들어, 쌓이면 화면이 멈칫한다 */
export const len = (x, y) => Math.sqrt(x * x + y * y);

// 눈금 셈(climb)이 앞날을 헤엄쳐 보는 걸음
const STEP = 0.02; // 한 걸음 (초)
const TURN = 55; // 휘어진 길은 이만큼 걷는다 (1.1초)
const FLIGHT = 7.5; // 닿은 것이 그물에 들어오기까지의 걸음 (0.15초)
const FADE = Math.exp(-RULE.swimK * STEP); // 한 걸음 동안 옛 속도가 남는 비율
const GRAZE = 0.09; // 손끝에 스치는 폭(m). 이만큼은 눈금이 셈한 대로 담기거나 지나친다 (고리의 선 하나 두께)

const BIG = 25; // 이보다 깊은 데(진주가 나는 데)서 담는 것은 대박이다. 얕은 데서는 다섯째마다

const TRAIL = 0.2; // 헤엄친 자취를 적는 사이(초). 판이 끝나고 almost.js 가 이 길을 되짚는다

/** 바위 턱 모양. 기둥마다 [가운데 x, 꼭대기 y(아래가 +)]. 그림도 이 모양 그대로 그린다. */
export const COLUMN = 0.78; // 기둥 하나의 너비
export const LEDGES = [
  [
    [-0.8, 0.45],
    [0, 0],
    [0.78, 0.25],
  ],
  [
    [-1.15, 0.4],
    [-0.38, 0],
    [0.4, 0.12],
    [1.18, 0.75],
  ],
  [
    [-1.55, 0.7],
    [-0.78, 0.15],
    [0, 0],
    [0.78, 0.3],
    [1.56, 1.0],
  ],
  [
    [-1.55, 0.95],
    [-0.78, 0.35],
    [0, 0.05],
    [0.78, 0],
    [1.56, 0.4],
  ],
  [
    [-2.33, 1.1],
    [-1.55, 0.4],
    [-0.78, 0.1],
    [0, 0],
    [0.78, 0.14],
    [1.56, 0.45],
    [2.34, 1.25],
  ],
  [
    [-0.42, 0.32],
    [0.36, 0],
  ],
];
const PILLAR = 5; // 마지막 것은 가느다란 기둥 둘. 하나씩 놓인 것들이 바다를 바위로 메우지 않게

/** 바다의 놓임새 */
const SEA = {
  first: [3.7, 7.6], // 뛰어들면 0.6초 안에 닿는 턱과, 그다음 턱의 깊이(m)
  row: [4.1, 4.8], // 턱이 늘어선 줄 사이(m)
  bed: 62.6, // 바닥 진주밭의 깊이(m)
};
/**
 * 깊이마다 턱이 서는 모양. to = 이 깊이까지, col = 한 줄 안에서 턱 사이(m), crowd = 턱이 설 확률, n = 놓이는 개수의 후보들.
 * 얕은 데는 하나씩 고루 흩어 놓는다: 내려가며 하나를 집어도 옆에 하나가 남아, 올라오는 길에 다시 손짓한다.
 * 깊은 데는 남의 손이 덜 타서 무리 지어 있다.
 */
const SPREAD = [
  { to: 28, col: 4.2, crowd: 0.5, n: [1, 1, 1, 1, 2] },
  { to: 40, col: 6, crowd: 0.72, n: [1, 2, 3] },
  { to: 99, col: 6, crowd: 0.74, n: [2, 3, 4] },
];
/** 개수에 어울리는 턱의 모양(LEDGES 의 번호) [부터, 까지] */
const SHAPE = { 1: [PILLAR, PILLAR], 2: [0, 1], 3: [1, 3], 4: [2, 4] };
const APART = 1.1; // 서로 다른 턱의 물건 사이 가장 가까운 거리(m). 조개 하나의 크기
/**
 * 곁눈질: 어디서 곧게 오르내리든 옆으로 near~far(m) 떨어진 곳, 위아래 h(m) 안에 탐나는 것이 하나는 있다. 손은 안 닿고 눈에는 보이는 거리다.
 * 수면이 보이는 last(m) 안에서는 더 촘촘하다(hLast): 다 왔는데, 숨이 없는데, 하나가 더 있다.
 */
const LURE = { from: 3.9, near: 1.4, far: 2.8, h: 3.4, last: 7.5, hLast: 2.1, side: 14, sideLast: 10 };

/** 이 깊이에서 숨이 끊기면 걸리는 배수(1~2). 화면에 보이는 숫자 그대로 곱하도록 소수 한 자리로 끊는다 */
export const multAt = (y) => Math.round(10 + 10 * clamp(y / RULE.stake)) / 10;

/** 깊이에 따라 놓인 것의 종류: 0 소라, 1 전복, 2 진주조개, 3 큰 진주 */
const kindAt = (d) => (d < 11.5 ? 0 : d < 25 ? 1 : d < 39 ? 2 : 3);

export function create(seed) {
  const s = {
    r: seed | 0,
    ev: [],
    t: 0,
    over: false,
    bust: false,
    why: "",
    value: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: RULE.plunge,
    dx: 0,
    dy: 1,
    thrust: 1,
    dived: false, // 한번 잠수하기 전에는 수면이 끝이 아니다
    earnest: false, // 이번 자맥질에서 손을 뻗을 만큼 내려갔는가
    breath: 1,
    dark: 0,
    out: false,
    mult: 1, // 지금 살아 나가면 돈에 곱할 배수. 숨이 끊긴 순간의 깊이가 정한다
    n: 0,
    sum: 0,
    need: 0, // need = 여기서 곧장 올라가는 데 드는 시간(초)
    edged: false,
    doomed: false,
    riding: false,
    ledges: [],
    items: [],
    vents: [],
    path: [], // 헤엄친 자취
    mark: 0, // 다음 자취를 적을 때
  };
  lay(s);
  s.items.sort((a, b) => b.y - a.y); // 깊은 것부터: climb() 이 올라가는 차례대로 무게를 더한다
  s.need = climb(s);
  return s;
}

// ---- 바닷속 꾸미기
function lay(s) {
  const side = rng(s) < 0.5 ? -1 : 1;
  ledge(s, side * rr(s, 0.5, 1.1), SEA.first[0], 0, 2);
  ledge(s, -side * rr(s, 0.6, 1.3), SEA.first[1], 1, 2);
  let odd = 0; // 줄마다 반 칸씩 어긋나게
  for (let y = 6; y < 59.5; y += rr(s, ...SEA.row), odd ^= 1) {
    const { col, crowd, n: many } = SPREAD.find(({ to }) => y < to),
      left = -Math.floor(15 / col) * col + (odd * col) / 2;
    for (let cx = left; cx <= 15.1; cx += col) {
      const x = cx + rr(s, -col / 4, col / 4),
        d = y + rr(s, -0.9, 0.9);
      if (d < 11 && Math.abs(x) < 4.6) continue; // 첫 두 턱 자리
      if (rng(s) > crowd) continue;
      const n = pick(s, many);
      ledge(s, clamp(x, -16.5, 16.5), d, ri(s, ...SHAPE[n]), n);
    }
  }
  lure(s);
  // 바닥의 진주밭
  for (let cx = -14; cx <= 14; cx += 5.6) ledge(s, cx + rr(s, -1, 1), SEA.bed, 4, 5);
  // 위로 뿜는 물방울 기둥. 토막토막 끊겨 있다: 1, 2초 늦은 사람을 가끔 살려 낼 뿐, 수면까지 데려다주는 승강기가 아니다
  const v = rng(s) < 0.5 ? -1 : 1;
  s.vents.push({ x: v * rr(s, 3.2, 5.8), top: rr(s, 8, 12), bot: rr(s, 20, 24), w: 1.25, ph: rr(s, 0, 6) });
  s.vents.push({ x: -v * rr(s, 3.2, 7), top: rr(s, 28, 32), bot: rr(s, 40, 44), w: 1.35, ph: rr(s, 0, 6) });
  if (rng(s) < 0.6) s.vents.push({ x: rr(s, -6, 6), top: rr(s, 48, 52), bot: 63, w: 1.4, ph: rr(s, 0, 6) });
}
/** 좁은 세로 화면에서도 내려가고 올라오는 내내 "저기 하나만 더" 가 있게, 빈 자리마다 작은 턱을 하나씩 세운다. */
function lure(s) {
  const { from, near, far } = LURE,
    mid = (near + far) / 2,
    half = (far - near) / 2;
  for (let y = from; y < 58; y += 1.6) {
    const last = y < LURE.last,
      h = last ? LURE.hLast : LURE.h,
      side = last ? LURE.sideLast : LURE.side;
    for (let x = -side; x <= side; x += 1.2) {
      const beside = (o) => Math.abs(o.y - y) < h && Math.abs(Math.abs(o.x - x) - mid) < half;
      if (s.items.some(beside)) continue;
      const off = (rng(s) < 0.5 ? -1 : 1) * rr(s, near + 0.2, far - 0.2);
      ledge(s, clamp(x + off, -16.5, 16.5), y + rr(s, -0.5, 0.8), PILLAR, 1);
    }
  }
}
/** 턱 하나를 세우고 높은 자리부터 n 개를 놓는다. 이웃한 턱의 것과 겹치는 자리는 비워 둔다. */
function ledge(s, x, y, k, n) {
  const L = LEDGES[k],
    id = s.ledges.length,
    flip = rng(s) < 0.5 ? -1 : 1;
  s.ledges.push({ x, y, k, flip, seed: ri(s, 1, 9999) });
  const seats = [...L].sort((a, b) => a[1] - b[1]).slice(0, n);
  for (const [dx, dy] of seats) {
    const ix = x + dx * flip,
      d = y + dy - 0.26;
    if (s.items.some((o) => o.ledge !== id && Math.abs(o.x - ix) < APART && Math.abs(o.y - d) < APART)) continue;
    s.items.push({ x: ix, y: d, v: RULE.price(d), k: kindAt(d), st: 0, sp: 0, on: false, ledge: id });
  }
}

/** 물방울 기둥은 살짝 휘어 있다. */
export const ventX = (v, y) => v.x + Math.sin(y * 0.22 + v.ph) * 0.55;
/** 이 자리에서 물이 밀어 올리는 빠르기 (m/s). down = 아래로 차는 정도(0..1) */
export function liftAt(s, x, y, down = 0) {
  let f = 0;
  for (const v of s.vents) {
    if (y < v.top || y > v.bot) continue;
    const d = Math.abs(x - ventX(v, y)) / v.w;
    if (d < 1) f = Math.max(f, d < 0.6 ? 1 : 1 - (d - 0.6) / 0.4);
  }
  return f * RULE.lift * (1 - RULE.slice * Math.max(0, down));
}
/** n 개를 담은 몸이 힘껏 올라가는 빠르기 (m/s) */
export const speedOf = (n) => RULE.speed * Math.pow(RULE.heavy, n);
/** 어느 쪽으로 가느냐(down: 1 = 곧장 아래)까지 따진 빠르기. 무게는 내려갈 때는 붙잡지 않는다. 돌아설 때 비로소 느껴진다 */
export const speedTo = (n, down) => lerp(speedOf(n), RULE.speed, Math.max(0, down));

// climb() 이 매번 다시 쓰는 그릇
const close = [], // 1초 안에 스칠 만한 것들
  due = []; // 손에 빨려 오는 중인 것들이 그물에 담길 걸음

/**
 * 여기서 힘껏 곧장 올라가면 몇 초 뒤에 수면에 닿는가. 숨 고리의 눈금이 바로 이 값이라 정직해야 한다.
 * 몸을 돌리는 처음 1초는 휘어진 길이라 잘게 나누어 정말로 헤엄쳐 보고, 그 위로는 곧은 길이라 식으로 푼다.
 * 가는 길에 저절로 담길 것들의 무게까지 셈하고, 그것들에 on 을 적어 둔다. 손끝에 스치는 것은 pull() 이 이 셈을 따른다.
 */
export function climb(s) {
  const K = RULE.swimK,
    R = RULE.reach + GRAZE / 2;
  let { x, y, vx, vy, n } = s;
  let V = speedOf(n);

  // 1) 휘어진 길
  let landed = 0; // due 에서 이미 담긴 수
  close.length = due.length = 0;
  for (const o of s.items) {
    if (o.st === 1) due.push(FLIGHT * 0.5);
    if (o.st !== 0) continue;
    o.on = false;
    if (Math.abs(o.x - x) < R + 1.5 && o.y < y + R + 0.6 && o.y > y - 6.5) close.push(o);
  }
  for (let i = 0; i < TURN; i++) {
    const x0 = x,
      y0 = y,
      slip = vy + V;
    x = clamp(x + (vx * (1 - FADE)) / K, -RULE.wide, RULE.wide);
    y += (slip * (1 - FADE)) / K - V * STEP;
    vx *= FADE;
    vy = slip * FADE - V;
    if (y <= 0) return (i + y0 / (y0 - y || 1)) * STEP;
    for (const o of close)
      if (!o.on && near(o, x0, y0, x, y) < R) {
        o.on = true;
        due.push(i + FLIGHT);
      }
    for (; landed < due.length && due[landed] <= i; landed++) V = speedOf(++n);
  }

  // 2) 곧은 길. 물건은 깊은 것부터 늘어서 있으므로 만나는 차례대로 무게를 더한다
  let t = TURN * STEP + (y + (vy + V) / K) / V;
  const heavier = (h) => {
    t += Math.max(0, h) * (1 / speedOf(n + 1) - 1 / speedOf(n));
    n++;
  };
  for (; landed < due.length; landed++) heavier(y - V / K);
  const drift = vx / K; // 옆으로 더 흘러갈 거리
  for (const o of s.items) {
    if (o.st !== 0 || o.on || o.y > y || Math.abs(o.x - x) > R + 0.5) continue;
    const dx = Math.abs(o.x - x - drift * (1 - Math.exp((-K * (y - o.y)) / V)));
    if (dx >= R) continue;
    o.on = true;
    // 닿은 뒤 그물에 들어오고(FLIGHT) 물이 붙잡아 느려질 때까지(1/K) 조금 더 올라가 있다
    heavier(o.y + Math.sqrt(R * R - dx * dx) - V * (FLIGHT * STEP + 1 / K));
  }
  return t;
}
/** 점 o 에서 선분까지의 거리 */
function near(o, x0, y0, x1, y1) {
  const dx = x1 - x0,
    dy = y1 - y0,
    k = clamp(((o.x - x0) * dx + (o.y - y0) * dy) / (dx * dx + dy * dy || 1));
  return len(o.x - x0 - dx * k, o.y - y0 - dy * k);
}
/**
 * 곧장 올라가서는 늦었을 때 남은 살 길: 비스듬히 올라가 타면, 돌아가는 값을 치르고도 가장 많이 버는 물방울 기둥의 x.
 * 화면의 빛은 이것만 가리킨다. 가까이 있어도 돌아가는 값이 더 비싼 기둥은 살 길이 아니다. 없으면 null
 */
export function refuge(s) {
  const V = speedOf(s.n);
  let best = null,
    most = 0.2; // 적어도 이만큼(초)은 벌어야 길이다
  for (const v of s.vents) {
    if (s.y > v.bot + 8) continue; // 아직 저 위 화면 밖이다
    const d = Math.abs(ventX(v, s.y) - s.x),
      y = Math.min(s.y - d * 0.7, v.bot), // 닿는 깊이
      up = s.y - y,
      gain = (y - v.top) * (1 / V - 1 / (V + RULE.lift)) - (len(d, up) - up) / V;
    if (gain <= most) continue;
    most = gain;
    best = ventX(v, y);
  }
  return best;
}
/** 남은 숨으로 힘껏 헤엄칠 수 있는 시간(초). */
export const left = (s) => s.breath * RULE.breath;
/** 눈금까지 남은 여유(초). 0 보다 작으면 물숨 구간, -2 보다 작으면 늦었다. */
export const margin = (s) => (s.out ? -s.dark : left(s)) - s.need;

// ---- 한 걸음. u = { x, y, thrust }: 가고 싶은 방향과 힘(0..1)
export function step(s, u, dt) {
  if (s.over) return;
  s.t += dt;
  let ux = u.x || 0,
    uy = u.y || 0,
    th = clamp(u.thrust || 0);
  const m = Math.hypot(ux, uy);
  if (m > 1e-6) {
    ux /= m;
    uy /= m;
  } else th = 0;
  if (!s.dived) {
    // 첫 자맥질은 무조건 아래로
    th = 1;
    uy = Math.max(uy, 0.75);
    const q = Math.hypot(ux, uy);
    ux /= q;
    uy /= q;
    if (s.y > 1.6) s.dived = true;
  }
  if (s.y > RULE.earnest) s.earnest = true;
  s.thrust = th;
  if (th > 0) {
    s.dx = ux;
    s.dy = uy;
  }
  // 헤엄: 저항이 속도에 비례하는 물. 속도와 위치를 모두 정확한 식으로 옮긴다(눈금과 어긋나지 않게)
  const V = speedTo(s.n, uy),
    K = lerp(RULE.glideK, RULE.swimK, th),
    lift = liftAt(s, s.x, s.y, uy * th),
    e = Math.exp(-K * dt);
  let tx = ux * V * th,
    ty = uy * V * th - lift;
  if (Math.abs(s.x) > RULE.wide - 1.5 && s.x * tx > 0) tx *= clamp((RULE.wide - Math.abs(s.x)) / 1.5);
  s.x += tx * dt + ((s.vx - tx) * (1 - e)) / K;
  s.vx = tx + (s.vx - tx) * e;
  s.y += ty * dt + ((s.vy - ty) * (1 - e)) / K;
  s.vy = ty + (s.vy - ty) * e;
  if (Math.abs(s.x) > RULE.wide) {
    s.x = clamp(s.x, -RULE.wide, RULE.wide);
    s.vx = 0;
  }
  if (s.y > RULE.floor) {
    s.y = RULE.floor;
    s.vy = Math.min(0, s.vy);
  }
  if (!s.dived && s.y < 0) s.y = 0;
  if (lift > 1 !== s.riding) {
    s.riding = lift > 1;
    s.ev.push({ t: s.riding ? "ride" : "leave" });
  }

  pull(s, dt);

  // 숨
  const use = lerp(1 / RULE.rest, 1 / RULE.breath, th);
  if (!s.out) {
    s.breath -= use * dt;
    if (s.breath <= 0) {
      s.breath = 0;
      s.out = true;
      s.mult = multAt(s.y);
      s.ev.push({ t: "blackout", y: s.y, mult: s.mult, total: s.sum * s.n });
    }
  } else s.dark += dt;
  if (s.t >= s.mark) {
    s.mark += TRAIL;
    s.path.push({ t: s.t, x: s.x, y: s.y, vx: s.vx, vy: s.vy, n: s.n, left: left(s) });
  }
  s.need = climb(s);

  if (s.dived && s.y <= 0) return s.n ? finish(s, true) : breathe(s);
  if (s.dark >= RULE.dark) return finish(s, false);
  const spare = margin(s);
  if (!s.out) {
    if (!s.edged && spare < 0) {
      s.edged = true;
      s.ev.push({ t: "edge", y: s.y });
    } else if (s.edged && spare > 0.5) {
      s.edged = false;
      s.ev.push({ t: "relief", peak: true });
    }
  }
  if (!s.doomed && spare < -RULE.dark) {
    s.doomed = true;
    s.ev.push({ t: "doom", y: s.y });
  } else if (s.doomed && spare > -RULE.dark + 0.15) {
    s.doomed = false;
    s.ev.push({ t: "hope", peak: true });
  }
}

/** 빈손으로 나왔다: 셈할 것이 없으니 판도 끝나지 않는다. 숨만 새로 채우고 다시 뛰어들 채비를 한다. */
function breathe(s) {
  s.ev.push({ t: "breathe", vy: s.vy });
  s.dived = s.earnest = s.out = s.edged = s.doomed = s.riding = false;
  s.breath = s.mult = 1;
  s.dark = s.y = s.vx = 0;
  s.vy = RULE.plunge;
  s.path = [];
  s.mark = s.t;
  s.need = climb(s);
}

/** 손 닿는 것들이 빨려 오고, 닿으면 담긴다. */
function pull(s, dt) {
  for (const o of s.items) {
    if (o.st === 2) continue;
    const dx = s.x - o.x,
      dy = s.y - o.y,
      d2 = dx * dx + dy * dy;
    if (o.st === 0) {
      const R = RULE.reach + (o.on ? GRAZE : 0);
      if (d2 < R * R && s.earnest) {
        o.st = 1;
        o.sp = 3;
        o.when = s.t;
        s.ev.push({ t: "reach", x: o.x, y: o.y, k: o.k });
      } else continue;
    }
    const d = Math.sqrt(d2) || 1;
    o.sp += 70 * dt;
    o.x += (dx / d) * Math.min(d, o.sp * dt) + s.vx * dt * 0.7;
    o.y += (dy / d) * Math.min(d, o.sp * dt) + s.vy * dt * 0.7;
    if (d < 0.35) {
      const was = s.sum * s.n;
      o.st = 2;
      s.n++;
      s.sum += o.v;
      const big = s.n >= 5 && (s.y >= BIG || s.n % 5 === 0);
      s.ev.push({
        t: "take",
        v: o.v,
        k: o.k,
        n: s.n,
        sum: s.sum,
        gain: s.sum * s.n - was,
        x: s.x,
        y: s.y,
        peak: big || undefined,
      });
    }
  }
}

function finish(s, alive) {
  s.over = true;
  const total = s.sum * s.n,
    mult = s.mult;
  s.value = alive ? Math.round(total * mult) : 0;
  s.bust = !alive;
  s.why = !alive ? "drown" : s.out ? "mulsum" : "surface";
  if (alive)
    s.ev.push({
      t: "surface",
      mult,
      total,
      value: s.value,
      n: s.n,
      breath: s.breath,
      dark: s.dark,
      peak: mult > 1 || total >= 2000 || undefined,
    });
  else s.ev.push({ t: "drown", x: s.x, y: s.y, mult, total, n: s.n });
}
