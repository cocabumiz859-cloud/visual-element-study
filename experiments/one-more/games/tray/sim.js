// 쟁반 — 순수 규칙. 단위는 m·초, x 는 오른쪽이 +, y 는 땅에서 위로 +.
// 머리에 쟁반을 받아 쌓고(한 장마다 값이 두 배), 무너지기 전에 양쪽 끝 테이블에 내려놓는다.
import { clamp, lerp, rng } from "../../core/kit.js";

/** 손맛을 정하는 숫자들. 모두 봇(tests/bots/tray.js)과 필름을 보며 맞췄다. [a, b] 는 "처음엔 a, 끝에는 b". */
export const C = {
  DAY: 59.9, // 12시 → 1시 (1초 = 1분)
  LAST: 10, // 마지막 몇 초: 시계가 붉어지고 요리사가 마구 던진다

  // --- 쟁반과 탑의 크기
  W: 0.9, // 쟁반 폭
  H: 0.25, // 한 장이 차지하는 높이(음식이 눌린 뒤)
  HEAD: 1.72, // 머리 위 똬리 높이 = 첫 쟁반이 앉는 곳

  // --- 받기
  CATCH: [0.56, 0.46], // 이 안이면 받는다. 낮은 탑은 넉넉하게, 높은 탑은 모서리에 걸친 쟁반을 억지로 받지 않게
  PERFECT: 0.13, // 이 안이면 "착!"
  LATE: 0.12, // 꼭대기를 이만큼 지난 것까지는 받아 준다
  GRAZE: { reach: 0.8, vx: 2.5, vy: 2.2 }, // 받지는 못해도 이 안이면 탑 모서리에 맞고 바깥으로 튕겨 나간다(쟁반이 탑을 뚫고 지나가지 않게)
  STICK: 0.7, // 어긋난 거리의 이만큼이 그대로 남는다
  FIX: 0.5, // "착!" 하면 아래 쟁반들의 어긋남이 이만큼으로 준다
  MERCY: 0.84, // 받는 순간 바로 죽지는 않게: 새 쟁반이 만드는 위태로움의 최대
  REST: 0.72, // 받은 직후 가만히 서 있으면 반드시 산다: 출렁임을 뺀, 어긋난 모양만의 위태로움의 최대

  // --- 주인공
  ACC: [52, 20], // 최대 가속도: 빈손 → 12장
  VMAX: [7.6, 5.2], // 최대 속도: 빈손 → 12장
  NEAR: 9, // 목표에 다가갈수록 늦추는 정도
  GRIP: 26, // 발이 땅을 붙드는 힘(클수록 즉답)

  // --- 탑의 용수철 사슬
  K: 820, // 한 장일 때의 뻣뻣함
  SOFT: 0.37, // 장마다 낭창해지는 정도
  DAMP: 0.14, // 출렁임이 잦아드는 정도(클수록 빨리 멎는다)
  LEAN: 0.45, // 장마다 커지는 "기운 쪽으로 더 기울려는 힘"
  SWAY: 0.0035, // 다섯 장부터 저절로 생기는 흔들림(m, 장마다)
  JERK: 11, // 이보다 급하게 움직이면 쟁반들이 뒤로 미끄러진다 → 기운 쪽으로 홱 받치면 다시 가운데로 온다
  SLIDE: 0.022, // 그때 미끄러지는 정도
  HEAL: 1.6, // 낮은 탑은 어긋남이 저절로 바로잡힌다(1/초). 다섯 장이면 사라진다

  // --- 무너짐
  LIMIT: 0.45, // 위쪽 전부의 무게중심이 받치는 쟁반 가운데에서 이만큼(폭의 절반) 벗어나면 거기서부터 넘어간다
  NECK: 0.1, // 머리 바로 위 칸은 목으로 버티므로 이만큼 더 봐준다
  SLIP: 0.62, // 위태로움이 이 정도를 넘은 칸은 가만히 있어도 조금씩 흘러내린다
  CREEP: 0.08, // 흘러내리는 빠르기
  HOLD: 0.26, // 한계를 이만큼 오래 넘어야 진짜로 무너진다(그 사이 받치면 산다)
  SAVE: [0.7, 0.45], // 위태로움이 앞의 값을 넘었다가 뒤의 값 아래로 돌아오면 "휴~"

  // --- 요리사
  GAP: [1.15, 0.75], // 던지는 간격
  LAST_GAP: [0.6, 0.45], // 마지막 LAST 초의 간격: 높은 탑, 낮은 탑
  LAST_FAR: 1, // 그때 다음 자리까지 거리의 최대(쏟아지는 대신 가까이. 그래야 큰 탑을 하나 더 쌓아 볼 만하다)
  HOP: 0.55, // 다음 자리까지 거리의 최소
  FAR: [1.5, 2.2], // 최대
  AWAY: 0.7, // 탑이 낮지 않으면 주인공이 서 있는 자리에서 적어도 이만큼 떨어진 곳에 던진다(가만히 서서 받아먹지 못하게)
  GRAV: 15, // 쟁반이 떨어지는 가속도
  TOSS: 3, // 던질 때 위로 띄우는 속도
  // 탑이 낮을 때(공중의 것까지 QUICK 장이 안 될 때)는 뜸 들이지 않고 가까운 자리에 내리꽂듯 연달아 던진다
  QUICK: 4,
  QUICK_GAP: [0.8, 0.6], // 그때의 간격
  QUICK_FAR: 1, // 다음 자리까지 거리의 최대
  QUICK_TOSS: -2, // 던지는 속도(− 는 아래로). 맨 첫 장이 1초 안에 닿는 것도 이 덕분이다
  AGAIN: 0.45, // 내려놓으면 요리사가 그 테이블 쪽으로 달려와 (적어도 이만큼 뒤에) 바로 다시 던진다
  DASH: 12, // 그때 달려오는 빠르기(m/초)
  HANDS: 0.12, // 창턱에 얹어 둔 쟁반의 높이
  ROOM: 1.65, // 탑 꼭대기와 창턱 사이가 이보다 좁아지면 요리사가 한 층 올라간다(그때 카메라도 물러난다. 가로 화면은 일곱 장째)

  // --- 테이블
  REACH: 0.95, // 경기장 끝에서 이만큼 안쪽이 주인공이 갈 수 있는 끝
  TOUCH: 0.25, // 거기서 이만큼 앞까지만 와도 내려놓은 것이다(몸이 테이블에 닿아 보이면 닿은 것이다)
  LUNGE: 0.2, // 탑이 넘어가는 중이면 이만큼 더 앞이어도 된다(몸이 벌써 테이블에 닿아 보인다. 거기서 무너지면 억울하다)
  PUT: 0.055, // 한 장 내려놓는 시간
  BASE: 1000, // 첫 장 값
};

export const price = (n) => (n > 0 ? C.BASE * 2 ** (n - 1) : 0);
/** 경기장: half 는 폭의 절반, floors 는 창턱 높이들. 세로 화면은 좁고 높게, 가로 화면은 넓고 낮게(낮을수록 가까이 찍는다). */
const TALL = { half: 2.9, floors: [6, 8.4, 10.8], wide: false },
  WIDE = { half: 3.2, floors: [4.9, 7.3, 9.7], wide: true };
export const arena = (w, h) => (w < h * 0.9 ? TALL : WIDE);
/** 탑 꼭대기 높이. */
export const topY = (s) => C.HEAD + s.n * C.H;
/** 탑 꼭대기의 가로 위치. */
export const topX = (s) => (s.n ? s.tx[s.n - 1] : s.x);

export function create(seed, view) {
  const half = view?.half ?? TALL.half;
  const s = {
    r: seed | 0,
    ev: [],
    t: 0,
    over: false,
    bust: false,
    why: "",
    value: 0,
    half,
    reach: half - C.REACH, // 주인공이 갈 수 있는 끝
    touch: half - C.REACH - C.TOUCH, // 여기를 넘으면 내려놓는다
    zone: half - C.REACH - 0.5, // 쟁반이 떨어지는 구간
    floors: view?.floors ?? TALL.floors,
    wide: !!view?.wide,
    x: 0, // 주인공
    v: 0,
    a: 0,
    // 탑: 아래에서 위로. tx 자리, tv 속도, off 어긋난 채 놓인 거리, food 음식 번호
    n: 0,
    tx: [],
    tv: [],
    off: [],
    food: [],
    danger: 0, // 위태로움. 1이면 한계
    hot: 0, // 이번 위기의 가장 위태로웠던 순간
    overT: 0, // 한계를 넘은 채 버틴 시간
    saveAt: -9, // 마지막 "휴~"
    sway: 0,
    // 공중의 쟁반들과 요리사
    drops: [],
    id: 0, // 지금까지 던진 장수
    bag: [], // 섞어 둔 음식 순서
    dish: 0, // 다음에 던질 음식
    chef: { to: 0, from: 0, at: 0, floor: 0 },
    throwAt: 0.06,
    // 내려놓는 중
    unload: 0, // 남은 장수
    unloadN: 0,
    unloadT: 0,
    unloadSide: 1,
    // 판이 끝난 뒤 한마디에 쓸 기록
    lost: 0, // 날린 돈과 장수
    lostN: 0,
    best: 0, // 한 번에 내려놓은 가장 큰 돈과 장수
    bestN: 0,
    high: 0, // 가장 높이 쌓은 장수
    catches: 0,
    perfects: 0,
    misses: 0,
    breakAt: -1,
  };
  s.dish = food(s);
  return s;
}

/** 주인공 걸음. 시작 전 빈 시장에서도 이것만 불러 논다. */
export function move(s, u, dt) {
  const k = clamp(s.n / 12),
    A = lerp(C.ACC[0], C.ACC[1], k),
    V = lerp(C.VMAX[0], C.VMAX[1], k);
  const want = clamp(Number.isFinite(u?.x) ? u.x : s.x, -s.reach, s.reach),
    d = want - s.x,
    D = Math.abs(d);
  const vd = Math.sign(d) * Math.min(V, D * C.NEAR, Math.sqrt(1.7 * A * D));
  s.a = clamp((vd - s.v) * C.GRIP, -A, A);
  s.v += s.a * dt;
  s.x += s.v * dt;
  if (Math.abs(s.x) > s.reach) {
    s.x = Math.sign(s.x) * s.reach;
    if (s.v * s.x > 0) s.v = 0;
  }
}

export function step(s, u, dt) {
  if (s.over) return;
  s.t += dt;
  move(s, u, dt);
  chef(s, u);
  fall(s, dt);
  tower(s, dt);
  if (s.over) return;
  table(s, dt);
  if (s.t >= C.DAY) bell(s);
}

// ---- 요리사: 던지자마자 다음 자리로 달려가 있으므로 떨어질 자리가 늘 미리 보인다.
function chef(s, u) {
  const c = s.chef;
  if (s.id === 0) c.to = clamp(Number.isFinite(u?.x) ? u.x : s.x, -s.zone, s.zone); // 맨 첫 장은 손이 가리키는 자리로 곧장(첫 "착!"은 누구나)
  if (s.t < s.throwAt) return;
  const y0 = s.floors[c.floor] + C.HANDS;
  s.drops.push({ id: s.id++, x: c.to, y: y0, y0, vy: low(s) ? C.QUICK_TOSS : C.TOSS, food: s.dish, t: 0 });
  s.dish = food(s);
  s.ev.push({ t: "throw", x: c.to, y: y0, id: s.id - 1 });
  const p = clamp(s.t / C.DAY),
    easy = low(s);
  run(s, nextSpot(s, c.to, p), last(s) ? C.LAST_GAP[+easy] : lerp(...(easy ? C.QUICK_GAP : C.GAP), p));
  climb(s, topY(s));
}
/** 탑 꼭대기(높이 y)가 창턱에 가까워지면 한 층 위로, 탑이 사라지면 도로 아래로. */
function climb(s, y) {
  let f = 0;
  while (f < s.floors.length - 1 && s.floors[f] < y + C.ROOM) f++;
  if (f === s.chef.floor) return;
  s.chef.floor = f;
  s.ev.push({ t: "floor", floor: f });
}
const last = (s) => s.t > C.DAY - C.LAST;
/** 탑이 아직 낮은가(날아오는 것까지 세어서). */
const low = (s) => s.n + s.drops.length < C.QUICK;
/** 요리사가 자리를 옮겨 sec 초 뒤에 던진다. */
function run(s, to, sec) {
  const c = s.chef;
  c.from = c.to;
  c.at = s.t;
  c.to = to;
  s.throwAt = s.t + sec;
}
/**
 * 다음에 떨어질 자리. 창턱을 열두 칸으로 나눠 훑으며 가장 마땅한 곳을 고른다:
 * 직전 자리와 주인공이 서 있는 자리는 피하고(탑이 낮을 때는 서서도 받게 둔다), 되도록 한달음에 닿을 만한 곳.
 */
function nextSpot(s, x0, p) {
  const easy = low(s),
    far = easy ? C.QUICK_FAR : last(s) ? C.LAST_FAR : lerp(C.FAR[0], C.FAR[1], p);
  let best = 0,
    score = -99;
  for (let i = 0; i < 12; i++) {
    const x = s.zone * ((i + rng(s)) / 6 - 1),
      hop = Math.abs(x - x0),
      d = Math.abs(x - s.x),
      near = Math.max(0, C.HOP - hop) + (easy ? 0 : Math.max(0, C.AWAY - d)),
      v = rng(s) - d * 0.35 - near * 30 - Math.max(0, hop - far) * 6;
    if (v > score) {
      score = v;
      best = x;
    }
  }
  return best;
}
/** 여섯 가지 음식을 섞어 골고루. */
function food(s) {
  if (!s.bag.length) {
    s.bag = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) {
      const j = (rng(s) * (i + 1)) | 0;
      [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]];
    }
  }
  return s.bag.pop();
}

function fall(s, dt) {
  for (let i = s.drops.length - 1; i >= 0; i--) {
    const d = s.drops[i],
      y = topY(s),
      was = d.y;
    d.t += dt;
    d.vy -= C.GRAV * dt;
    d.y += d.vy * dt;
    if (d.side) d.x = clamp(d.x + d.side * C.GRAZE.vx * dt, -s.half, s.half);
    if (d.vy < 0 && d.y <= y && was > y - C.LATE) {
      // 꼭대기를 지나는 순간(과 아주 조금 뒤까지)
      const dx = d.x - topX(s);
      if (Math.abs(dx) < lerp(C.CATCH[0], C.CATCH[1], clamp((s.n - 3) / 4))) {
        s.drops.splice(i, 1);
        land(s, d, dx);
        continue;
      }
      if (s.n && !d.side && d.y <= y - C.LATE && Math.abs(dx) < C.GRAZE.reach) {
        d.side = Math.sign(dx);
        d.vy = C.GRAZE.vy;
        d.t = 0; // 그림이 돌리기 시작할 때
        s.ev.push({ t: "graze", x: d.x, y: d.y, side: d.side, n: s.n });
      }
    }
    if (d.y <= 0) {
      s.drops.splice(i, 1);
      s.misses++;
      s.ev.push({ t: "miss", x: d.x, food: d.food, id: d.id, n: s.n });
    }
  }
}

function land(s, d, dx) {
  if (s.unload) finishUnload(s);
  const perfect = Math.abs(dx) < C.PERFECT,
    bx = topX(s),
    v = s.n ? s.tv[s.n - 1] : s.v;
  if (perfect) for (let i = 0; i < s.n; i++) s.off[i] *= C.FIX;
  let off = dx * (perfect ? 0.3 : C.STICK);
  s.tx.push(bx + off);
  s.tv.push(v);
  // 얹자마자 넘어갈 자리면 조금 안쪽에 앉는다
  for (let i = 0; i < 8 && risk(s, s.n + 1).d > C.MERCY; i++) {
    off *= 0.8;
    s.tx[s.n] = bx + off;
  }
  s.off.push(off);
  s.food.push(d.food);
  s.n++;
  const rest = still(s);
  if (rest > C.REST) for (let i = 0; i < s.n; i++) s.off[i] *= C.REST / rest; // 새 쟁반의 무게에 아래 것들이 조금 안으로 밀려 앉는다
  s.catches++;
  if (perfect) s.perfects++;
  if (s.n > s.high) s.high = s.n;
  s.ev.push({
    t: "catch",
    n: s.n,
    perfect,
    dx,
    x: d.x,
    y: d.y,
    vy: d.vy,
    food: d.food,
    id: d.id,
    won: price(s.n),
    peak: perfect && s.n >= 7,
  });
}

// ---- 탑: 쟁반마다 아래 것에 용수철로 매달린 사슬.
// 위에 얹힌 장수만큼 아래 칸이 뻣뻣하므로(무게가 누르니까) 탑 전체가 낚싯대처럼 휜다. 높을수록 느리고 크게 출렁인다.
// 뻣뻣한 사슬이라 새 속도를 한꺼번에 풀어(삼중대각) 어떤 높이에서도 터지지 않게 한다.
const P = new Float64Array(64),
  Q = new Float64Array(64);
function tower(s, dt) {
  const n = s.n;
  if (!n) {
    s.danger = s.hot = s.overT = 0;
    return;
  }
  const k = C.K / (1 + C.SOFT * (n - 1)),
    h = dt * (k * C.DAMP + k * dt),
    lean = C.LEAN * n,
    busy = s.unload > 0;
  s.sway += dt * 6;
  const hx = s.x + Math.sin(s.sway) * Math.max(0, n - 4) * C.SWAY; // 다섯 장부터는 가만히 서 있어도 살랑인다
  const pull = (i) => (i < n ? (n - i) * k * (s.tx[i] - (i ? s.tx[i - 1] : hx) - s.off[i]) : 0);
  for (let i = 0; i < n; i++) {
    const lo = h * (n - i),
      hi = i < n - 1 ? h * (n - i - 1) : 0,
      m = 1 + lo + hi - (i ? lo * P[i - 1] : 0);
    const rhs = s.tv[i] + dt * (pull(i + 1) - pull(i) + lean * (s.tx[i] - s.x)) + (i ? lo * Q[i - 1] : lo * s.v);
    P[i] = hi / m;
    Q[i] = rhs / m;
  }
  for (let i = n - 1; i >= 0; i--) s.tv[i] = Q[i] + (i < n - 1 ? P[i] * s.tv[i + 1] : 0);
  const high = clamp((n - 3) / 4),
    heal = 1 - C.HEAL * clamp((5 - n) / 4) * dt; // 낮은 탑은 저절로 가지런해진다
  const slide = busy ? 0 : -Math.sign(s.a) * Math.max(0, Math.abs(s.a) - C.JERK) * C.SLIDE * high * dt;
  for (let i = 0; i < n; i++) {
    s.tx[i] += s.tv[i] * dt;
    s.off[i] = s.off[i] * heal + slide;
  }
  const { d: worst, at } = risk(s, n, busy ? 0 : C.CREEP * high * dt);
  s.danger = busy ? 0 : worst;
  if (busy) {
    s.hot = s.overT = 0;
    return;
  }
  // 무너질 뻔하다 살아남
  if (s.danger > s.hot) s.hot = s.danger;
  if (s.hot > C.SAVE[0] && s.danger < C.SAVE[1]) {
    if (n >= 4 && s.t - s.saveAt > 2.5) {
      s.saveAt = s.t;
      s.ev.push({ t: "save", n, hot: s.hot, peak: true });
    }
    s.hot = 0;
  }
  if (s.danger < C.SAVE[1]) s.hot = s.danger;
  s.overT = s.danger >= 1 ? s.overT + dt : 0;
  if (s.overT > C.HOLD) topple(s, at);
}

/** 얼마나 위태로운가(1이면 넘어간다): 각 칸마다 "그 위 전부의 무게중심"이 받치는 쟁반 끝에 얼마나 가까운지. creep>0 이면 위태로운 칸을 조금 흘려 내린다. */
function risk(s, n, creep = 0) {
  let sum = 0,
    worst = 0,
    at = 0;
  for (let i = n - 1; i >= 0; i--) {
    sum += s.tx[i];
    const m = sum / (n - i) - (i ? s.tx[i - 1] : s.x),
      d = Math.abs(m) / (C.LIMIT + (i ? 0 : C.NECK));
    if (d > worst) {
      worst = d;
      at = i;
    }
    if (creep && d > C.SLIP) s.off[i] += Math.sign(m) * (d - C.SLIP) * creep;
  }
  return { d: worst, at };
}

/** 출렁임 없이 가만히 서 있을 때의 위태로움. 어긋나게 쌓인 모양만 본다. */
function still(s) {
  let sum = 0,
    worst = 0;
  for (let i = s.n - 1; i >= 0; i--) {
    sum += s.off[i] * (s.n - i); // 칸 i 위 전부가 함께 밀려난 만큼
    worst = Math.max(worst, Math.abs(sum) / (s.n - i) / (C.LIMIT + (i ? 0 : C.NECK)));
  }
  return worst;
}

function topple(s, at) {
  s.over = true;
  s.bust = true;
  s.why = "topple";
  s.lost = price(s.n);
  s.lostN = s.n;
  s.breakAt = at;
  s.ev.push({
    t: "topple",
    n: s.n,
    at,
    side: Math.sign(topX(s) - (at ? s.tx[at - 1] : s.x)) || 1,
    lost: s.lost,
    gap: s.touch - Math.abs(s.x),
  });
}

// ---- 테이블: 닿는 순간 모두 내 돈. 쟁반은 위에서부터 한 장씩 날아가 놓인다.
function table(s, dt) {
  if (s.unload) {
    s.unloadT -= dt;
    while (s.unload && s.unloadT <= 0) {
      put(s);
      s.unloadT += C.PUT;
    }
    return;
  }
  if (!s.n || Math.abs(s.x) < s.touch - (s.overT ? C.LUNGE : 0)) return;
  const n = s.n,
    won = price(n),
    side = Math.sign(s.x);
  s.value += won;
  s.unload = s.unloadN = n;
  s.unloadT = 0;
  s.unloadSide = side;
  if (won > s.best) {
    s.best = won;
    s.bestN = n;
  }
  s.ev.push({ t: "bank", n, won, side, left: C.DAY - s.t, peak: n >= 6, air: sweep(s) });
  const near = side * (s.zone - 0.3);
  run(s, near, Math.max(C.AGAIN, n * C.PUT + 0.1, Math.abs(near - s.chef.to) / C.DASH + 0.15));
  climb(s, C.HEAD);
}
/** 내려놓는 순간 하늘에 있던 쟁반은 손님이 받아 더미에 얹는다. 잔칫상 한가운데서 그릇이 깨지지 않게. 머리 위로 떨어지는 것만 그대로 둔다. */
function sweep(s) {
  const mine = (d) => Math.abs(d.x - s.x) < C.CATCH[0],
    air = s.drops.filter((d) => !mine(d)).map(({ x, y, food }) => ({ x, y, food }));
  s.drops = s.drops.filter(mine);
  return air;
}
function put(s) {
  const i = s.n - 1,
    x = s.tx.pop(),
    v = s.tv.pop(),
    f = s.food.pop();
  s.off.pop();
  s.n--;
  s.unload--;
  s.ev.push({
    t: "put",
    k: s.unloadN - s.unload - 1,
    of: s.unloadN,
    i,
    x,
    y: C.HEAD + i * C.H,
    v,
    food: f,
    side: s.unloadSide,
    last: s.unload === 0,
  });
}
function finishUnload(s) {
  while (s.unload) put(s);
}

// ---- 1시 정각
function bell(s) {
  finishUnload(s);
  s.over = true;
  s.why = "bell";
  s.lost = price(s.n);
  s.lostN = s.n;
  s.bust = s.n >= 3 && s.lost > s.value * 0.1; // 이고 있던 것이 번 돈에 견줘 아까울 만큼이면
  s.ev.push({ t: "bell", n: s.n, lost: s.lost, need: s.n ? timeToTable(s) : 0 });
}
/** 지금 이 자세에서 가까운 테이블까지 곧장 가면 몇 초 걸리는가(실제 걸음 규칙으로 계산). */
function timeToTable(s) {
  let best = 9;
  for (const side of [-1, 1]) {
    const c = { n: s.n, x: s.x, v: s.v, a: 0, reach: s.reach };
    let t = 0;
    while (t < 5 && c.x * side < s.touch) {
      move(c, { x: side * s.reach }, 1 / 240);
      t += 1 / 240;
    }
    best = Math.min(best, t);
  }
  return best;
}
