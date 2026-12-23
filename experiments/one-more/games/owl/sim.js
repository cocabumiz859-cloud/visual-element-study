// 무궁화 — 순수 규칙.
// 누르면 달리고 떼면 멈춘다. 부엉이가 노래를 다 부르고 눈을 떴을 때 움직이고 있으면 끝.
// 오래 누를수록 폭발적으로 빨라지므로, 빠를수록 일찍 놓아야 한다. 규칙은 이것뿐이다.
import { rr, rng } from "../../core/kit.js";

export const LETTERS = [..."무궁화꽃이피었습니다"];

export const RULE = {
  rounds: 10,
  // 달리기: 누르는 순간 kick 으로 튀어 나가고, 그 뒤 v' = m·(accel + grow·v).  m 은 꼬리에 붙은 불이 만드는 배수
  kick: 8, //          m/s (m 을 곱한다)
  accel: 6, //         m/s²
  grow: 1, //          1/s. 빠를수록 더 빨리 빨라진다: 1초에 32, 1.5초에 57
  top: 75, //          m/s (m 을 곱한다)
  brake: 80, //        떼면 줄어드는 속도(m/s², m 을 곱한다). 불이 아무리 붙어도 최고 속도에서 멈추는 데는 언제나 0.94초
  still: 0.5, //       이보다 느리면 "멈췄다"(m/s)
  // 부엉이(초)
  turn: 0.2, //          "다" 뒤 고개를 돌리는 동안의 유예
  look: [0.55, 0.75], // 눈을 뜨고 있는 시간
  breath: 0.12, //       고개를 되돌리고 다음 노래까지
  minBeat: 0.11, //      글자 하나의 가장 짧은 길이. 남은 점만 세면 언제나 안전한 때를 알 수 있다
  haste: 0.25, //        마지막 라운드까지 노래가 이만큼 빨라진다
  // 아슬아슬 멈춤
  near: 0.25, //       눈 뜨기 직전 이 안에 멈추면 불이 한 칸
  nearer: 0.1, //      이 안이면 두 칸
  fire: 1.15, //       한 칸마다 곱해지는 배수
  fireMax: 8, //       가장 많이 쌓이는 칸. 이때 m = 3.06: 0.6초면 최고 속도(초속 229m)에 닿는다
  dash: 20, //         이 속도(m/s, m 을 곱한다) 이상에서 멈춰야 아슬아슬로 친다(끝에 톡 치는 꼼수 막기)
};

// ---- 노래 박자. 글자 열 개의 길이(초)를 돌려준다. 앞 몇 글자가 서로 닮아서 "설마 지금부터 빨라지나?" 하게 된다.
const ten = (fn) => LETTERS.map((_, i) => fn(i));
export const BEATS = {
  even: () => ten(() => 0.26),
  lurch: () => ten((i) => (i < 5 ? 0.36 : 0.12)), //           느리게 다섯, 갑자기 빠르게 다섯
  rush: () => ten(() => 0.14), //                              전부 빠르게
  drawl: (s) => ten((i) => (i ? 0.135 : rr(s, 0.75, 1.05))), // 첫 글자를 길게 끌고 후다닥
  tease: (s) => ten((i) => (i === 8 ? 0.22 + rr(s, 0.5, 0.8) : 0.22)), // "다" 앞에서 뜸
  climb: () => ten((i) => 0.42 * Math.pow(0.12 / 0.42, i / 9)), // 점점 빨라짐
  relax: () => ten((i) => 0.12 * Math.pow(0.42 / 0.12, i / 9)), // 빠르다가 느려짐
};
/** 라운드마다 나올 수 있는 박자. 처음 둘은 고르게(저절로 배운다), 뒤로 갈수록 짓궂게. */
const MENU = [
  ["even"],
  ["even"],
  ["climb", "tease", "relax"],
  ["lurch", "drawl", "climb"],
  ["rush", "tease", "lurch"],
  ["drawl", "relax", "climb", "lurch"],
  ["tease", "rush", "lurch", "drawl"],
  ["relax", "climb", "tease", "even"],
  ["lurch", "drawl", "rush", "tease"],
  ["tease", "lurch", "climb", "drawl"],
];

export function create(seed) {
  const s = {
    // 규약
    r: seed | 0,
    ev: [],
    t: 0,
    over: false,
    bust: false,
    why: "",
    value: 0,
    // 노래
    round: 0, //      지금 몇 번째 노래인지(1부터)
    phase: "song", // song → turn → look
    song: null, //    { kind, beat:[길이×10], at:[시작 시각×10], end, open, close }
    sung: 0, //       지금까지 부른 글자 수
    // 쥐
    x: 0, //          달린 거리(m)
    v: 0, //          속도(m/s)
    down: false, //   누르고 있는가
    safeX: 0, //      마지막으로 무사히 멈춘 곳
    fire: 0, //       꼬리의 불(칸)
    m: 1, //          그 배수
    from: 0, //       이번에 떼기 시작한 속도
    // 마지막으로 누른 / 뗀 / 멈춘 시각, 그리고 누르고 있는 동안 "지금 떼면 살 수 있던" 마지막 시각
    onT: 0,
    offT: 0,
    stopT: 0,
    lastSafe: 0,
    spare: 0, //      라운드마다 남긴 시간의 합
    miss: null, //    잡혔을 때 { late | held | wait, lost }
  };
  nextSong(s);
  return s;
}

const brakeOf = (s) => RULE.brake * s.m;
/** 지금 떼면 멈추는 데 걸리는 시간(초) */
export const stopTime = (s, v = s.v) => v / brakeOf(s);
const canStop = (s) => s.t + stopTime(s) <= s.song.open;

function nextSong(s) {
  const n = s.round++,
    menu = MENU[n].filter((k) => k !== s.song?.kind),
    kind = menu[Math.floor(rng(s) * menu.length)] ?? "even";
  const pace = n < 2 ? 0.28 / 0.26 : 1 - (RULE.haste * n) / (RULE.rounds - 1);
  const beat = BEATS[kind](s).map((d) => Math.max(RULE.minBeat, d * pace));
  let t = s.t + (n ? RULE.breath : 0);
  const at = beat.map((d) => {
    const a = t;
    t += d;
    return a;
  });
  s.song = { kind, beat, at, end: t, open: t + RULE.turn, close: t + RULE.turn + rr(s, ...RULE.look) };
  s.phase = "song";
  s.sung = 0;
  s.stopT = s.t;
  s.ev.push({ t: "round", n: s.round, kind });
}

export function step(s, u, dt) {
  if (s.over) return;
  s.t += dt;
  run(s, !!u.down, dt);
  sing(s);
}

// ---- 쥐
function run(s, down, dt) {
  if (down !== s.down) {
    s.down = down;
    if (down) {
      s.onT = s.t;
      if (canStop(s)) s.lastSafe = s.t; // 누르지 않았더라면 살 수 있었다
      s.v = Math.max(s.v, RULE.kick * s.m);
      s.ev.push({ t: "run", v: s.v });
    } else {
      s.from = s.v;
      s.offT = s.t;
      s.ev.push({ t: "brake", v: s.v });
    }
  }
  if (down) {
    s.v = Math.min(RULE.top * s.m, s.v + s.m * (RULE.accel + RULE.grow * s.v) * dt);
    if (canStop(s)) s.lastSafe = s.t;
  } else if (s.v > 0) {
    const b = brakeOf(s),
      left = s.v / b;
    if (left <= dt) {
      s.x += (s.v * left) / 2;
      s.v = 0;
      s.stopT = s.t - dt + left;
      s.ev.push({ t: "stop", from: s.from, spare: s.song.open - s.stopT });
      return;
    }
    s.v -= b * dt;
  }
  s.x += s.v * dt;
}

// ---- 부엉이
function sing(s) {
  const o = s.song;
  if (s.phase === "song") {
    while (s.sung < 10 && s.t >= o.at[s.sung]) {
      s.ev.push({ t: "syl", i: s.sung, dur: o.beat[s.sung] });
      s.sung++;
    }
    if (s.t >= o.end) {
      s.phase = "turn";
      s.ev.push({ t: "turn" });
    }
  }
  if (s.phase === "turn" && s.t >= o.open) {
    s.phase = "look";
    if (s.v > RULE.still) return caught(s, s.down ? "held" : "late");
    s.ev.push({ t: "open", near: isNear(s), spare: spareOf(s) });
  }
  if (s.phase === "look") {
    if (s.v > RULE.still) return caught(s, "moved");
    if (s.t >= o.close) survive(s);
  }
}

const spareOf = (s) => Math.max(0, s.song.open - s.stopT);
const isNear = (s) => s.from >= RULE.dash * s.m && spareOf(s) <= RULE.near;

function survive(s) {
  const spare = spareOf(s),
    gain = s.x - s.safeX,
    had = s.fire;
  s.safeX = s.value = s.x;
  s.spare += spare;
  if (isNear(s)) {
    const add = spare <= RULE.nearer ? 2 : 1;
    s.fire = Math.min(RULE.fireMax, s.fire + add);
    s.ev.push({ t: "sweet", peak: true, n: s.fire, add, spare, gain });
  } else {
    s.fire = 0;
    s.ev.push({ t: "safe", lost: had, spare, gain });
  }
  s.m = Math.pow(RULE.fire, s.fire);
  if (s.round >= RULE.rounds) {
    s.over = true;
    s.why = "dawn";
    s.ev.push({ t: "dawn", spare: s.spare });
    return;
  }
  nextSong(s);
}

function caught(s, how) {
  const o = s.song;
  s.over = s.bust = true;
  s.why = how;
  s.value = s.safeX;
  s.miss = {
    lost: s.x - s.safeX,
    late: how === "late" ? s.t - o.open + stopTime(s) : 0, //   멈추기까지 모자랐던 시간
    held: how === "held" ? o.open - s.lastSafe : 0, //           이만큼 전에만 놓았어도
    wait: how === "moved" ? Math.max(0, o.close - s.t) : 0, //   이만큼만 더 참았으면
  };
  s.ev.push({ t: "caught", why: how, ...s.miss });
}
