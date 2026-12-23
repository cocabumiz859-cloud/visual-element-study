// 베기 — 순수 규칙. 화면도 소리도 모른다. 길이 단위: 경기장 넓이가 14500 이 되게(세로 84×172, 가로 157×92). 검객 키가 11쯤.
//
// 누르면 세상이 느려지고(집중), 놓으면 그 획을 따라 순간이동하며 걸린 적을 모두 벤다.
// 한 획에 벤 수의 제곱이 점수다. 적의 "내려치는 칼" 하나만 사람을 죽인다.
// 헛치면 비틀거리고, 그 빈틈을 본 적들이 달려든다. 그래서 겨누지 않고 마구 두드리는 손은 오래 못 간다(봇 cheatMash 가 지킨다).
import { TAU, clamp, hypot, inv, lerp, ri, rng, rr } from "../../core/kit.js";

// ---- 숫자 모음 ---------------------------------------------------------------
export const RULE = {
  // 획
  MIN: 14, // 획의 길이: 가장 짧게
  MAX: 62, //           가장 길게
  BAND: 3.4 + 2.6, // 획에서 이만큼 안쪽이면 베인다(붓 굵기 + 적 반지름)
  EDGE: 8.5, // 검객이 설 수 있는 가장자리 여백. 삿갓과 몸이 화면 끝에 잘리지 않게
  TOP: 12, // 위쪽은 삿갓이 잘리지 않게 넉넉히

  // 집중(누르고 있는 동안). 이어지는 시간은 RAMP.focus
  SLOW: 0.25, // 세상의 빠르기
  FOCUS_PER: 0.05, // 직전에 벤 수마다 더해 주는 집중
  FOCUS_OUT: 0.4, // 다 쓴 뒤 이만큼에 걸쳐 원래 빠르기로

  // 벤 뒤
  STOP: [0, 0.05, 0.06, 0.08, 0.11, 0.17, 0.2, 0.23, 0.27, 0.29, 0.31, 0.33], // 벤 수마다의 정적. 다음 누름이 오면 즉시 풀린다
  STILL: [0.36, 0.56], // 가장 큰 단(rank 3)의 긴 정적: 여섯을 벴을 때, 스물둘 넘게 벴을 때
  NICK: [0.48, 0.06], // 떨어지기 직전(실제로 이만큼 남은) 칼을 받아 베면 정적이 이만큼까지 길어진다
  ROLL: [0.042, 0.013, 0.36], // 정적 뒤 하나씩 터지는 간격: 처음, 많이 벴을 때의 끝, 아무리 많아도 다 합쳐 이만큼
  BREATH: [0.06, 0.135], // 마지막 하나 앞에서 멈추는 숨: 적게 벴을 때, 많이 벴을 때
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
  TRIP: [0.35, 0.5], // 헛치면 비틀거리는 시간. 숨을 고르고 그었을 때, 쉴 새 없이 그었을 때
  OPEN: [1, 0.25], // 그 틈을 본 적이 칼을 들고 있는 시간(raise 의 몇 배). 위와 같은 둘
  POUNCE: 30, // 검객이 비틀거리는 동안 이 안의 적은
  LEAP: 70, // 이 빠르기로 달려든다
  IN: { side: 5, top: 11, foot: 4 }, // 가장자리에서 이만큼은 들어와야(몸이 다 보여야) 칼을 들 수 있고, 한번 들어오면 도로 나가지 않는다

  // 새 대형
  FIRST: 0.7, // 첫 대형이 들어오는 때. 졸던 넷을 베고 고개를 들면 벌써 몰려오고 있다
  PRESS: 1.5, // 적이 이미 많아도 이만큼 지나면 한 대형 더 들어온다
  CAP: 60, // 그래도 이보다 많아지지는 않는다
  TAIL: 0.6, // 앞 무리의 꼬리를 물고 같은 길로 오는 몫. 뒤에 또 오는 것이 보여야 "하나만 더"가 생긴다
  DOOR: 38, // 검객에게서 이보다 가까운 가장자리로는 들어오지 않는다
  HUNT: 4, // 비어 있는 쪽(달아날 구멍)을 막으러 오는 정도
  HOME: 26, // 화면의 넓은 쪽에서 오는 정도. 싸움이 구석에 갇히지 않는다

  // 셈
  PEAK: 6, // 이만큼 베면 대박
  GREED_N: 6, // 이만큼 벨 수 있었는데
  GREED_T: 1.7, // 마지막 획 뒤 이보다 오래 더 기다리다 죽으면 '욕심'
};
const R = RULE;
/** 판이 흐를수록 거세지는 것들. [초, 값] 사이를 곧게 잇는다. */
export const RAMP = {
  focus: [[0, 0.8], [20, 0.65], [45, 0.4], [80, 0.2]], // 누르고 있을 때 집중이 이어지는 시간
  raise: [[0, 0.95], [10, 0.68], [20, 0.46], [34, 0.36], [50, 0.27], [60, 0.2]], // 칼을 들고 있는 시간(피할 틈). 끝까지 사람 눈에 보일 만큼은 둔다
  walk: [[0, 10], [30, 20], [46, 44]], // 다가오는 빠르기. 뒤로 갈수록 조여드는 맛은 칼이 아니라 걸음이 낸다
  near: [[0, 27], [20, 24], [40, 11]], // 이보다 가까우면 살금살금, 멀면 점점 뛴다
  crowd: [[0, 12], [6, 24], [12, 38], [24, 54]], // 살아 있는 적을 이만큼으로 채운다. 적게 베면 쌓이고, 크게 베면 숨통이 트인다
  wave: [[0, 1], [8, 0.6], [24, 0.35]], // 대형과 대형 사이의 최소 간격
  rash: [[3, 0], [8, 1]], // 쉴 새 없이 긋다 헛친 손이 치르는 값(TRIP·OPEN 의 앞 값에서 뒤 값으로)
  guard: [[40, 0.21], [56, 0.09]], // 무적: 돌진하는 0.09초 + 착지 직후. 끝으로 갈수록 착지한 자리가 위험하다
};
const ramp = (key, t) => {
  const c = RAMP[key];
  let i = 1;
  while (i < c.length - 1 && t > c[i][0]) i++;
  const [a, x] = c[i - 1], [b, y] = c[i];
  return lerp(x, y, clamp((t - a) / (b - a)));
};

/**
 * 획의 단: 0 가볍게 · 1 묵직하게 · 2 짧은 반전 · 3 긴 정적과 칠흑 같은 반전.
 * 세상이 뒤집히는 것은 이번 판에서 손꼽히는 획뿐이다(best 는 여태 최고). 열씩 베는 것이 예사가 되면 열로는 뒤집히지 않는다. 자주 오는 것은 대박이 아니니까.
 */
export function rank(n, best) {
  if ((n > best && n >= R.PEAK) || n >= 16) return 3;
  if (n >= 8 && n >= best * 0.9) return 2;
  return n >= 5 || (n > best && n === 4) ? 1 : 0; // 넷은 이번 판 첫 획일 때만
}
/** n 명을 벤 뒤 i 번째(0부터) 놈이 터지고 다음 놈까지의 간격(초). 많이 벨수록, 뒤로 갈수록 촘촘한 드르르륵이 되고 마지막 하나 앞에서 숨을 멈춘다. */
export function beat(n, i) {
  const many = clamp((n - 4) / 7), [a, b, all] = R.ROLL, end = lerp(a, b, many), rolls = n - 2;
  if (i >= rolls) return lerp(...R.BREATH, many);
  return lerp(a, end, i / Math.max(1, rolls - 1)) * Math.min(1, all / ((rolls * (a + end)) / 2));
}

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
    trip: 0, open: 1, // 남은 비틀거림, 그 틈을 본 적이 칼을 들고 있는 시간(몇 배)

    // 겨눔
    was: false, // 직전에 누르고 있었나
    aim: false, ax: w / 2, ay: 0, // 겨누는 중인가, 획의 끝점
    hold: 0, focus: ramp("focus", 0), // 누르고 있은 시간, 이번 집중의 길이
    queue: null, // 비틀거리는 동안 그은 획

    // 벤 뒤
    stop: 0, echo: 0, // 남은 정적과 여운

    // 적과 다음 대형
    foes: [], nid: 1,
    next: R.FIRST, wave: 0, from: 0, // 다음 대형까지, 지금까지의 대형 수, 지난번에 온 쪽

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
/** 놓음: 획 끝으로 순간이동하고, 걸린 적을 모두 벤다. near 는 코앞의 칼 { id, left 떨어지기까지 실제로 남은 초 } */
function cut(s, tx, ty, near) {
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
    // 깨어 있는 적이 없으면 비틀거리지 않는다. 졸고 있는 첫 장면과 빈 종이에서는 마음껏 그어 보라고.
    const empty = !s.foes.some((f) => f.in && f.st !== "nap");
    if (!empty) {
      const rash = ramp("rash", s.age) * (1 - fresh * fresh);
      s.trip = lerp(...R.TRIP, rash);
      s.open = lerp(...R.OPEN, rash);
    }
    s.focus = ramp("focus", s.age);
    s.ev.push({ t: "whiff", x0, y0, x1, y1, free: empty });
    return;
  }
  const gain = n * n * 100;
  const dead = new Set(hit.map((q) => q.f.id));
  s.foes = s.foes.filter((f) => !dead.has(f.id));
  s.value += gain;
  s.kills += n;
  s.focus = ramp("focus", s.age) + n * R.FOCUS_PER;
  const calm = lerp(1 - R.HURRY, 1, fresh), top = rank(n, s.best?.n ?? 0);
  const nick = near && dead.has(near.id) ? clamp(1 - near.left / R.NICK[0]) : 0; // 떨어지기 직전의 칼을 얼마나 아슬아슬하게 받아 벴나 0..1
  s.stop = (top === 3 ? lerp(...R.STILL, clamp((n - R.PEAK) / 16)) : R.STOP[Math.min(n, R.STOP.length - 1)]) * calm + nick * R.NICK[1];
  s.echo = 0.15;
  for (let i = 0; i < n - 1; i++) s.echo += beat(n, i);
  s.echo *= calm;
  if (!s.best || n > s.best.n) s.best = { n, x0, y0, x1, y1, i: s.cuts };
  const victims = hit.map(({ f, k }) => ({ id: f.id, x: f.x, y: f.y, look: f.look, st: f.st, k }));
  s.ev.push({ t: "slash", n, gain, x0, y0, x1, y1, cut: victims, rank: top, nick, near: near?.id, peak: n >= R.PEAK });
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
      (d < R.DOOR ? 400 - d : Math.abs(d - 58) * 0.25) +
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
/** 앞 무리의 꼬리가 있는 방향. 그 길이 막혔으면(가장자리가 코앞이거나 앞 무리가 없으면) null */
function follow(s) {
  const f = s.foes.findLast((q) => q.st === "walk"), a = f && Math.atan2(f.y - s.y, f.x - s.x);
  return f && toEdge(s, a) >= R.DOOR ? a : null;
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
  const t = s.age, a = (rng(s) < R.TAIL ? follow(s) : null) ?? gate(s), room = R.CAP + 4 - s.foes.length;
  s.wave++;
  let kind = "column";
  const q = rng(s);
  if (t > 24 ? q < 0.38 : s.wave === 4) kind = "swarm"; // 첫 떼는 네 번째로 꼭 온다: 누구나 10초 안에 한 획으로 여섯 넘게 베는 맛을 본다
  else if (t > 8 && q < 0.62) kind = "pincer";
  else if (t > 3.5 && q < 0.82) kind = "bow";
  const more = clamp(t / 45) * 2; // 뒤로 갈수록 한 대형이 두셋씩 커진다
  if (kind === "column") column(s, a, Math.min(room, ri(s, 5, 6) + Math.round(more)));
  else if (kind === "bow") bow(s, a, Math.min(room, ri(s, 6, 7) + Math.round(more)));
  else if (kind === "pincer") {
    const n = Math.min(room >> 1, ri(s, 4, 5) + Math.round(more * 0.6));
    column(s, a, n);
    column(s, gate(s, a), n);
  } else swarm(s, a, Math.min(room, ri(s, 9, 11) + Math.round(more * 1.5)));
  s.from = a;
  s.next = ramp("wave", t);
  s.ev.push({ t: "wave", kind, a });
}

// ---- 한 칸 ---------------------------------------------------------------------
/** 누르고 있은 지 hold 초일 때 세상의 빠르기. 집중이 다하면 서서히 원래대로 */
const dream = (s, hold) => lerp(R.SLOW, 1, clamp((hold - s.focus) / R.FOCUS_OUT) ** 2);
/** 지금 세상의 빠르기. 실제 시간 dt 를 쓰며 집중·정적을 소모한다. */
function flowOf(s, dt) {
  if (s.stop > 0) {
    s.stop = Math.max(0, s.stop - dt);
    return 0;
  }
  if (s.aim && s.trip <= 0) return dream(s, (s.hold += dt));
  if (s.echo > 0) {
    s.echo = Math.max(0, s.echo - dt);
    return R.ECHO;
  }
  return 1;
}
/** 지금 자리에 닿는 칼 가운데 가장 먼저 떨어질 것(없으면 undefined). */
export const nextBlade = (s) =>
  s.foes.filter((f) => f.st === "raise" && hypot(f.x - s.x, f.y - s.y) < R.REACH + 0.5).sort((a, b) => a.k - b.k)[0];
/** 칼의 시계: 하던 대로 계속하면(누르고 있으면 누른 채로) 세상의 시간 k 초가 흐르기까지 실제로 몇 초인가. */
export function fuse(s, k) {
  let t = s.stop;
  if (s.aim && s.trip <= 0) for (const dt = 1 / 60; k > 0 && t < 9; t += dt) k -= dream(s, s.hold + t) * dt;
  else {
    const e = Math.min(s.echo, k / R.ECHO);
    t += e;
    k -= e * R.ECHO;
  }
  return t + Math.max(0, k);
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
    const f = nextBlade(s), near = f && { id: f.id, left: fuse(s, f.k) };
    s.aim = false;
    if (s.trip > 0) s.queue = [u.x, u.y];
    else cut(s, u.x, u.y, near);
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
      const v = f.v * (open && d < R.POUNCE ? R.LEAP : lerp(walk, run, inv(near, near + 21, d))) + Math.max(0, d - 70) * 0.7;
      f.vx += ((dx / d) * v - f.vx) * turn;
      f.vy += ((dy / d) * v - f.vy) * turn;
      if (d < R.SEE && f.in) {
        f.st = "raise";
        f.k = ramp("raise", s.age) * (open ? s.open : 1);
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
/** 되짚을 순간: 지난 장면들 past 가운데 죽은 바로 그 자리에 서 있던, 0.4초쯤 전(방금 옮겨 왔으면 옮겨 온 직후). */
export function before(s, past) {
  const here = past.filter((p) => p.x === s.x && p.y === s.y);
  return here.findLast((p) => p.t <= s.t - 0.38) ?? here[0] ?? past.at(-1);
}
/**
 * 끝. 0.4초 전에 그을 수 있었던 최고의 획을 찾아 둔다(결과 화면의 "아깝다").
 * 겨누고 있던 선도 그만큼 좋았으면 바로 그 선, 화면에 마지막으로 떠 있던 그 수다: 그냥 놓을걸.
 */
function die(s, f) {
  s.over = true;
  s.why = s.aim ? "hold" : s.trip > 0 ? "trip" : "stand";
  const then = before(s, s.past) ?? { x: s.x, y: s.y, f: s.foes };
  const best = bestLine(then, then.f, s.w, s.h, 240), own = s.aim ? lineup(s.foes, s.x, s.y, s.ax, s.ay) : [];
  const mine = own.length >= best.n * 0.9;
  s.miss = mine ? { n: own.length, x0: s.x, y0: s.y, x1: s.ax, y1: s.ay } : best;
  s.miss.ids = (mine ? own : lineup(then.f, best.x0, best.y0, best.x1, best.y1)).map((q) => q.f.id);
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
