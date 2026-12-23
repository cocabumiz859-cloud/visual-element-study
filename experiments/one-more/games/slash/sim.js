// 베기 — 순수 규칙. 화면도 소리도 모른다. 길이 단위: 경기장 넓이가 14500 이 되게(세로 84×172, 가로 157×92). 검객 키가 11쯤.
//
// 누르면 세상이 느려지고(집중), 놓으면 그 획을 따라 순간이동하며 걸린 적을 모두 벤다.
// 한 획에 벤 수의 제곱이 점수다. 적의 "내려치는 칼" 하나만 사람을 죽인다.
// 헛치면 비틀거리고, 그 빈틈을 본 적들이 달려든다. 그래서 겨누지 않고 마구 두드리는 손은 오래 못 간다(봇 mash 가 지킨다).
import { TAU, clamp, hypot, inv, lerp, ri, rng, rr } from "../../core/kit.js";

// ---- 숫자 모음 ---------------------------------------------------------------
export const RULE = {
  // 획
  MIN: 14, // 획의 길이: 가장 짧게
  MAX: 62, //           가장 길게
  BAND: 3.4 + 2.6, // 획에서 이만큼 안쪽이면 베인다(붓 굵기 + 적 반지름)
  EDGE: 6, // 검객이 설 수 있는 가장자리 여백
  TOP: 12, // 위쪽은 삿갓이 잘리지 않게 넉넉히

  // 집중(누르고 있는 동안)
  SLOW: 0.25, // 세상의 빠르기
  FOCUS: 1.0, // 집중이 이어지는 시간
  FOCUS_PER: 0.12, // 직전에 벤 수마다 더해 주는 집중
  FOCUS_MAX: 2.2, // 더해도 여기까지
  FOCUS_OUT: 0.9, // 다 쓴 뒤 이만큼에 걸쳐 원래 빠르기로

  // 벤 뒤
  STOP: [0, 0.06, 0.09, 0.13, 0.18, 0.24, 0.29, 0.33, 0.36, 0.38, 0.4, 0.42], // 벤 수마다의 정적. 다음 누름이 오면 즉시 풀린다
  POP: 0.038, // 정적 뒤 하나씩 터지는 간격
  ECHO: 0.3, // 터지는 동안 세상의 빠르기
  CALM: 0.6, // 앞 획에서 이만큼 지나야 정적과 여운이 온전하다. 쉴 새 없이 그으면 짧아진다(여섯 이상 벤 것은 언제나 온전히)
  HURRY: 0.7, // 가장 서둘렀을 때 정적과 여운이 줄어드는 몫. 멈춘 세상 속에 숨어 영원히 살지 못하게

  // 적
  SEE: 8, // 이 안에 들면 멈춰서 칼을 든다
  REACH: 9, // 내려칠 때 이 안에 있으면 죽는다
  REST: 0.5, // 헛친 뒤 숨 고르기
  NAP: 1.2, // 첫 장면의 졸음. 판이 흐르기 시작하고 이만큼 지나면 가까운 놈부터 깬다(처음 벤 뒤 넋 놓고 구경할 틈)
  RUN: 50, // 멀리 있는 적이 뛰어오는 빠르기
  GAP: 4.6, // 서로 밀어내는 거리
  POUNCE: 30, // 검객이 비틀거리는 동안 이 안의 적은 뛰어서 달려든다
  IN: { side: 5, top: 11, foot: 4 }, // 가장자리에서 이만큼은 들어와야(몸이 다 보여야) 칼을 들 수 있고, 한번 들어오면 도로 나가지 않는다

  // 새 대형
  PRESS: 1.5, // 적이 이미 많아도 이만큼 지나면 한 대형 더 들어온다
  CAP: 44, // 그래도 이보다 많아지지는 않는다
  HUNT: 4, // 비어 있는 쪽(달아날 구멍)을 막으러 오는 정도
  HOME: 26, // 화면의 넓은 쪽에서 오는 정도. 싸움이 구석에 갇히지 않는다

  // 셈
  PEAK: 4, // 이만큼 베면 대박
  GREED_N: 6, // 이만큼 벨 수 있었는데
  GREED_T: 1.7, // 마지막 획 뒤 이보다 오래 더 기다리다 죽으면 '욕심'
};
const R = RULE;
/** 판이 흐를수록 거세지는 것들. [초, 값] 사이를 곧게 잇는다. */
export const RAMP = {
  raise: [[0, 0.95], [10, 0.68], [20, 0.46], [34, 0.36], [50, 0.22], [60, 0.1]], // 칼을 들고 있는 시간(피할 틈)
  walk: [[0, 10], [30, 20], [46, 38]], // 다가오는 빠르기
  near: [[0, 27], [20, 24], [40, 11]], // 이보다 가까우면 살금살금, 멀면 점점 뛴다
  crowd: [[0, 8], [8, 18], [16, 32], [28, 42]], // 살아 있는 적을 이만큼으로 채운다
  wave: [[0, 1.3], [16, 0.6]], // 대형과 대형 사이의 최소 간격
  guard: [[40, 0.21], [56, 0.09]], // 무적: 돌진하는 0.09초 + 착지 직후. 끝으로 갈수록 착지한 자리가 위험하다
  trip: [[5, 0.35], [15, 0.45]], // 헛치면 비틀거리는 시간
  open: [[5, 1], [15, 0.6]], // 비틀거리는 틈을 본 적이 칼을 들고 있는 시간(raise 의 몇 배)
};
const ramp = (key, t) => {
  const c = RAMP[key];
  let i = 1;
  while (i < c.length - 1 && t > c[i][0]) i++;
  const [a, x] = c[i - 1], [b, y] = c[i];
  return lerp(x, y, clamp((t - a) / (b - a)));
};

// ---- 상태 ---------------------------------------------------------------------
/** view: { w, h, wait }  wait=true 면 첫 입력 전까지 적이 졸고 있다(위험 없음). */
export function create(seed, view) {
  const w = view?.w ?? 100, h = view?.h ?? 204;
  const s = {
    r: seed | 0, // 난수
    ev: [], // 이번에 일어난 사건들
    t: 0, over: false, bust: false, why: "", value: 0,
    w, h,

    on: !view?.wait, // 판이 흐르는가
    age: 0, // 판이 흐른 시간(정적은 빼고). 난이도는 이것만 본다
    flow: 1, // 지금 세상의 빠르기

    // 검객
    x: w / 2, y: h * 0.57, face: 1,
    inv: 0, // 남은 무적
    trip: 0, // 남은 비틀거림

    // 겨눔
    was: false, // 직전에 누르고 있었나
    aim: false, ax: w / 2, ay: 0, // 겨누는 중인가, 획의 끝점
    hold: 0, focus: R.FOCUS, // 누르고 있은 시간, 이번 집중의 길이
    queue: null, // 비틀거리는 동안 그은 획

    // 벤 뒤
    stop: 0, echo: 0, // 남은 정적과 여운

    // 적과 다음 대형
    foes: [], nid: 1,
    next: 1.9, wave: 0, from: 0, // 다음 대형까지, 지금까지의 대형 수, 지난번에 온 쪽

    // 셈과 기억
    cuts: 0, kills: 0, since: 0, // 획 수, 벤 수, 마지막 획 뒤로 흐른 시간
    best: null, // 이번 판 최고의 획
    past: [], tick: 0, miss: null, // 조금 전 자리들, 죽은 뒤 찾아낸 "이렇게 그었으면"
  };
  firstRow(s);
  return s;
}

/** 첫 장면: 한 줄로 졸고 있는 넷. 그으면 넷이 한 번에 베인다는 것을 그림으로 가르친다. */
function firstRow(s) {
  const wide = s.w > s.h, side = rng(s) < 0.5 ? -1 : 1;
  const a = wide ? (side < 0 ? Math.PI : 0) - side * rr(s, 0.12, 0.42) : -Math.PI / 2 + side * rr(s, 0.3, 0.72);
  s.face = side; // 검객은 그쪽을 보고 서 있다
  for (let i = 0; i < 4; i++) {
    const d = 19 + i * 7.4;
    addFoe(s, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, "nap", R.NAP + i * 0.09);
  }
}
function addFoe(s, x, y, st = "walk", k = 0) {
  s.foes.push({ id: s.nid++, x, y, vx: 0, vy: 0, st, k, v: rr(s, 0.95, 1.05), look: ri(s, 0, 2), in: false });
}

// ---- 획 -----------------------------------------------------------------------
/** 포인터가 가리키는 곳을 실제로 그을 수 있는 끝점으로(길이 제한, 화면 안). */
export function reach(s, x, y) {
  let dx = x - s.x, dy = y - s.y, d = hypot(dx, dy);
  if (d < 0.01) {
    dx = s.face;
    dy = 0;
    d = 1;
  }
  const L = clamp(d, R.MIN, R.MAX);
  return [clamp(s.x + (dx / d) * L, R.EDGE, s.w - R.EDGE), clamp(s.y + (dy / d) * L, R.TOP, s.h - R.EDGE)];
}
/** (x0,y0)→(x1,y1) 획에 걸린 적들. 가까운 쪽부터. */
export function lineup(foes, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, L = hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, out = [];
  for (const f of foes) {
    const px = f.x - x0, py = f.y - y0, along = px * ux + py * uy, k = clamp(along, 0, L);
    if (hypot(px - ux * k, py - uy * k) <= R.BAND) out.push({ f, k: along });
  }
  return out.sort((a, b) => a.k - b.k);
}
const LENS = [16, 24, 32, 40, 48, 55, 62];
/** 여기서 그을 수 있는 최고의 한 획(방향 dirs × 길이 7). 같은 수면 짧은 획. */
export function bestLine(at, foes, w, h, dirs = 72, turn = 0) {
  const best = { n: 0, x0: at.x, y0: at.y, x1: at.x, y1: at.y, a: 0, L: 0 };
  for (let i = 0; i < dirs; i++) {
    const a = turn + (i / dirs) * TAU, ux = Math.cos(a), uy = Math.sin(a);
    for (const L of LENS) {
      const x1 = clamp(at.x + ux * L, R.EDGE, w - R.EDGE);
      const y1 = clamp(at.y + uy * L, R.TOP, h - R.EDGE);
      const dx = x1 - at.x;
      const dy = y1 - at.y;
      const D = hypot(dx, dy);
      if (D < R.MIN * 0.6) break;
      let n = 0;
      for (const f of foes) {
        const px = f.x - at.x;
        const py = f.y - at.y;
        const k = clamp((px * dx + py * dy) / D, 0, D);
        const qx = px - (dx / D) * k;
        const qy = py - (dy / D) * k;
        if (qx * qx + qy * qy <= R.BAND * R.BAND) n++;
      }
      if (n > best.n) {
        best.n = n;
        best.x1 = x1;
        best.y1 = y1;
        best.a = a;
        best.L = D;
      }
    }
  }
  return best;
}

/** 누름: 집중이 시작된다. 남은 정적은 바로 풀린다(연출이 플레이어를 기다리게 하지 않는다). */
function press(s) {
  s.aim = true;
  s.hold = 0;
  s.stop = 0;
  s.echo = 0;
  s.queue = null;
  if (!s.on) {
    s.on = true;
    s.ev.push({ t: "start" });
  }
  s.ev.push({ t: "press" });
}
/** 놓음: 획 끝으로 순간이동하고, 걸린 적을 모두 벤다. */
function cut(s, tx, ty) {
  const [x1, y1] = reach(s, tx, ty);
  const x0 = s.x;
  const y0 = s.y;
  const hit = lineup(s.foes, x0, y0, x1, y1);
  const n = hit.length;
  if (Math.abs(x1 - x0) > 0.5) s.face = x1 > x0 ? 1 : -1;
  s.x = x1;
  s.y = y1;
  s.inv = ramp("guard", s.age);
  const fresh = s.cuts ? Math.max(clamp(s.since / R.CALM), clamp((n - 3) / 3)) : 1; // 앞 획에서 숨을 고르고 그었는가
  s.cuts++;
  s.since = 0;
  if (!n) {
    // 벨 것이 아예 없는 종이 위에서는 비틀거리지 않는다. 마음껏 그어 보라고.
    const empty = !s.foes.some((f) => f.in || f.st === "nap");
    if (!empty) s.trip = ramp("trip", s.age);
    s.focus = R.FOCUS;
    s.ev.push({ t: "whiff", x0, y0, x1, y1, free: empty });
    return;
  }
  const gain = n * n * 100;
  const dead = new Set(hit.map((q) => q.f.id));
  s.foes = s.foes.filter((f) => !dead.has(f.id));
  s.value += gain;
  s.kills += n;
  s.focus = Math.min(R.FOCUS_MAX, R.FOCUS + n * R.FOCUS_PER);
  const calm = lerp(1 - R.HURRY, 1, fresh);
  s.stop = R.STOP[Math.min(n, R.STOP.length - 1)] * calm;
  s.echo = (n * R.POP + 0.12) * calm;
  if (!s.best || n > s.best.n) s.best = { n, x0, y0, x1, y1, i: s.cuts };
  const victims = hit.map(({ f, k }) => ({ id: f.id, x: f.x, y: f.y, look: f.look, st: f.st, k }));
  s.ev.push({ t: "slash", n, gain, x0, y0, x1, y1, cut: victims, peak: n >= R.PEAK });
}

// ---- 대형: 몇 초마다 "한 획에 여럿"의 기회가 되도록 짜서 들여보낸다 --------------
/** 검객에게서 a 방향으로 화면 가장자리까지의 거리. */
function toEdge(s, a) {
  const c = Math.cos(a);
  const n = Math.sin(a);
  const tx = c > 1e-6 ? (s.w - s.x) / c : c < -1e-6 ? -s.x / c : 1e9;
  const ty = n > 1e-6 ? (s.h - s.y) / n : n < -1e-6 ? -s.y / n : 1e9;
  return Math.min(tx, ty);
}
/** 들어올 방향: 코앞은 안 되고, 너무 멀지 않고, 지금 비어 있는 쪽(달아날 구멍)을 막으며. */
function gate(s, avoid = s.from) {
  let best = 0, score = 1e9;
  const cx = 1 - (2 * s.x) / s.w, cy = 1 - (2 * s.y) / s.h; // 가운데가 어느 쪽인가(-1..1)
  for (let i = 0; i < 14; i++) {
    const a = rng(s) * TAU;
    const d = toEdge(s, a);
    const c = Math.cos(a);
    const n = Math.sin(a);
    const apart = Math.acos(clamp(Math.cos(a - avoid), -1, 1));
    let busy = 0;
    for (const f of s.foes) {
      const x = f.x - s.x, y = f.y - s.y;
      if (x * c + y * n > 0.6 * hypot(x, y)) busy++;
    }
    const q =
      (d < 38 ? 400 - d : Math.abs(d - 58) * 0.25) +
      Math.max(0, 1.2 - apart) * 24 +
      busy * R.HUNT -
      (c * cx + n * cy) * R.HOME +
      rng(s) * 16;
    if (q < score) {
      score = q;
      best = a;
    }
  }
  return best;
}
/** 일렬 종대: 줄지어 온다. 앞이나 뒤에서 그으면 한 번에 다 베인다. */
function column(s, a, n) {
  const D = toEdge(s, a) + 5;
  for (let i = 0; i < n; i++) {
    const d = D + i * 6.2;
    addFoe(s, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d);
  }
}
/** 활 모양: 넓게 벌려 온다. 가까이 올수록 한 줄로 모인다. */
function bow(s, a, n) {
  const D = toEdge(s, a) + 5, wide = rr(s, 0.75, 1.25);
  for (let i = 0; i < n; i++) {
    const b = a + (i / (n - 1) - 0.5) * wide, d = Math.max(D, toEdge(s, b) + 5);
    addFoe(s, s.x + Math.cos(b) * d, s.y + Math.sin(b) * d);
  }
}
/** 떼: 해바라기 씨처럼 빽빽하게 뭉쳐 온다. */
function swarm(s, a, n) {
  const D = toEdge(s, a) + 11, cx = s.x + Math.cos(a) * D, cy = s.y + Math.sin(a) * D;
  for (let i = 0; i < n; i++) {
    const q = i * 2.4 + a, r = 3.4 * Math.sqrt(i + 0.3);
    addFoe(s, cx + Math.cos(q) * r, cy + Math.sin(q) * r);
  }
}
/** 새 대형 하나. 시간이 갈수록 어려운 모양이 섞이고 수가 는다. */
function spawn(s) {
  const t = s.age, a = gate(s), room = R.CAP + 4 - s.foes.length;
  s.wave++;
  let kind = "column";
  const q = rng(s);
  if (t > 24 && q < 0.38) kind = "swarm";
  else if (t > 8 && q < 0.62) kind = "pincer";
  else if (t > 3.5 && q < 0.82) kind = "bow";
  const more = clamp(t / 45) * 2; // 뒤로 갈수록 한 대형이 두셋씩 커진다
  if (kind === "column") column(s, a, Math.min(room, ri(s, 4, 5) + Math.round(more)));
  else if (kind === "bow") bow(s, a, Math.min(room, ri(s, 5, 6) + Math.round(more)));
  else if (kind === "pincer") {
    const n = Math.min(room >> 1, ri(s, 3, 4) + Math.round(more * 0.6));
    column(s, a, n);
    column(s, gate(s, a), n);
  } else swarm(s, a, Math.min(room, ri(s, 8, 9) + Math.round(more * 1.5)));
  s.from = a;
  s.next = ramp("wave", t);
  s.ev.push({ t: "wave", kind, a });
}

// ---- 한 칸 ---------------------------------------------------------------------
/** 지금 세상의 빠르기. 실제 시간 dt 를 쓰며 집중·정적을 소모한다. */
function flowOf(s, dt) {
  if (s.stop > 0) {
    s.stop = Math.max(0, s.stop - dt);
    return 0;
  }
  if (s.aim && s.trip <= 0) {
    s.hold += dt;
    const k = clamp((s.hold - s.focus) / R.FOCUS_OUT);
    return lerp(R.SLOW, 1, k * k);
  }
  if (s.echo > 0) {
    s.echo = Math.max(0, s.echo - dt);
    return R.ECHO;
  }
  return 1;
}
/**
 * u = { down, x, y, go, drop }. dt=0 도 된다(입력이 온 순간 바로 반영).
 * go = 누르지 않아도 판을 시작한다. drop = 지금 겨눈 것을 긋지 않고 거둔다.
 */
export function step(s, u, dt) {
  if (s.over) return;
  s.t += dt;
  if (u.go && !s.on) {
    s.on = true;
    s.ev.push({ t: "start" });
  }
  const down = !!u.down;
  if (down && !s.was) press(s);
  if (s.aim) {
    [s.ax, s.ay] = reach(s, u.x, u.y);
    if (Math.abs(s.ax - s.x) > 0.5) s.face = s.ax > s.x ? 1 : -1;
  }
  if (u.drop) s.aim = false;
  if (!down && s.was && s.aim) {
    s.aim = false;
    if (s.trip > 0) s.queue = [u.x, u.y];
    else cut(s, u.x, u.y);
  }
  s.was = down;
  if (dt <= 0) return;

  const w = dt * (s.flow = flowOf(s, dt));
  if (s.trip > 0) {
    s.trip = Math.max(0, s.trip - dt);
    if (s.trip === 0 && s.queue) {
      // 비틀거리는 동안 그은 획은 잊지 않는다
      const [x, y] = s.queue;
      s.queue = null;
      cut(s, x, y);
    }
  }
  if (s.on) {
    s.since += dt;
    if (s.flow > 0) s.age += dt; // 정적은 판의 시간으로 치지 않는다. 크게 벨수록 손해 보는 일이 없게
  }
  if (!s.on || w <= 0) return;
  s.inv = Math.max(0, s.inv - w);

  s.next -= w;
  if (s.foes.length <= 2) s.next = Math.min(s.next, 0.25); // 할 일 없는 시간을 만들지 않는다
  const room = s.foes.length < ramp("crowd", s.age);
  if ((s.next <= 0 && room) || (s.next < -R.PRESS && s.foes.length < R.CAP)) spawn(s);
  remember(s, dt);
  moveFoes(s, w);
}

/** 적: walk 다가온다 → raise 멈춰 칼을 든다 → 내려친다 → rest 숨 고른다 → 다시 walk. nap 은 첫 장면의 졸음. */
function moveFoes(s, w) {
  const F = s.foes;
  const turn = 1 - Math.exp(-7 * w);
  const walk = ramp("walk", s.age);
  const near = ramp("near", s.age);
  const run = Math.max(R.RUN, walk);
  const open = s.trip > 0; // 헛쳐서 빈틈을 보였다
  for (const f of F) {
    const dx = s.x - f.x, dy = s.y - f.y, d = hypot(dx, dy) || 1;
    if (f.st === "walk") {
      const haste = open && d < R.POUNCE ? 1 : inv(near, near + 21, d);
      const v = f.v * lerp(walk, run, haste) + Math.max(0, d - 70) * 0.7;
      f.vx += ((dx / d) * v - f.vx) * turn;
      f.vy += ((dy / d) * v - f.vy) * turn;
      if (d < R.SEE && f.in) {
        f.st = "raise";
        f.k = ramp("raise", s.age) * (open ? ramp("open", s.age) : 1);
        f.vx = f.vy = 0;
        s.ev.push({ t: "raise", id: f.id, x: f.x, y: f.y, sec: f.k });
      }
    } else {
      f.vx = f.vy = 0;
      if ((f.k -= w) <= 0) {
        if (f.st === "raise") {
          const hit = d <= R.REACH && s.inv <= 0;
          f.st = "rest";
          f.k = R.REST;
          s.ev.push({ t: "swing", id: f.id, x: f.x, y: f.y, hit });
          if (hit) return die(s, f);
        } else f.st = "walk";
      }
    }
    f.x += f.vx * w;
    f.y += f.vy * w;
  }
  // 서로 겹치지 않게 살짝 밀어낸다. 칼을 든 적은 버티고 선다.
  const push = Math.min(0.5, 9 * w);
  for (let i = 0; i < F.length; i++)
    for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j], dx = b.x - a.x, dy = b.y - a.y;
      if (dx > R.GAP || dx < -R.GAP || dy > R.GAP || dy < -R.GAP) continue;
      const d = hypot(dx, dy) || 0.01;
      if (d >= R.GAP) continue;
      const m = ((R.GAP - d) / d) * push;
      const wa = a.st === "walk" ? 1 : 0.1;
      const wb = b.st === "walk" ? 1 : 0.1;
      const k = m / (wa + wb);
      a.x -= dx * k * wa;
      a.y -= dy * k * wa;
      b.x += dx * k * wb;
      b.y += dy * k * wb;
    }
  // 다 들어왔는가. 한 번 들어온 적은 화면 밖으로 나가지 않는다
  const { side, top, foot } = R.IN;
  for (const f of F) {
    if (!f.in) f.in = f.x > side && f.x < s.w - side && f.y > top && f.y < s.h - foot;
    else {
      f.x = clamp(f.x, side, s.w - side);
      f.y = clamp(f.y, top, s.h - foot);
    }
  }
}

/** 0.4초 전을 보여 주려고 자리만 가볍게 기억한다(실제 시간 0.1초마다, 최근 6장). */
function remember(s, dt) {
  if ((s.tick -= dt) > 0) return;
  s.tick = 0.1;
  const seen = s.foes.filter((f) => f.in || f.st === "nap");
  s.past.push({ t: s.t, x: s.x, y: s.y, f: seen.map((f) => ({ id: f.id, x: f.x, y: f.y })) });
  if (s.past.length > 6) s.past.shift();
}
/** 끝. 0.4초 전 자리에서 그을 수 있었던 최고의 획을 찾아 둔다(결과 화면의 "아깝다"). */
function die(s, f) {
  s.over = true;
  s.why = s.aim ? "hold" : s.trip > 0 ? "trip" : "stand";
  const then = [...s.past].reverse().find((p) => p.t <= s.t - 0.38) ?? s.past[0] ?? { x: s.x, y: s.y, f: s.foes };
  s.miss = bestLine(then, then.f, s.w, s.h);
  s.miss.ago = s.t - (then.t ?? s.t);
  s.miss.ids = lineup(then.f, s.miss.x0, s.miss.y0, s.miss.x1, s.miss.y1).map((q) => q.f.id);
  s.bust = s.miss.n >= R.GREED_N && s.since >= R.GREED_T; // 벨 수 있었는데 더 모으다 죽었다 = 욕심
  s.ev.push({ t: "dead", id: f.id, x: s.x, y: s.y, fx: f.x, fy: f.y, bust: s.bust });
}
/** 지난 상태 past 에서 어디로든 한 획 그었으면 살았을까? 실제로 이어서 돌려 보고 살아남는 선을 돌려준다(없으면 null). */
export function wayOut(past) {
  for (const L of [40, 60, 24])
    for (let i = 0; i < 16; i++) {
      const c = structuredClone(past), a = (i / 16) * TAU;
      const [x, y] = reach(c, c.x + Math.cos(a) * L, c.y + Math.sin(a) * L);
      step(c, { down: true, x, y }, 0);
      step(c, { down: false, x, y }, 0);
      for (let k = 0; k < 90 && !c.over; k++) step(c, { down: false, x, y }, 1 / 100);
      if (!c.over) return { x0: past.x, y0: past.y, x1: x, y1: y };
    }
  return null;
}
