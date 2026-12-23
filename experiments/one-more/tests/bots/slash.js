// 베기를 하는 여섯 사람. 본 것에 늦게 반응하고, 겨누는 데 시간이 들고, 손이 조금 빗나간다.
import { RULE, fuse, lineup, reach } from "../../games/slash/sim.js";
import { TAU, clamp, damp, hypot, lerp, rng, rr } from "../../core/kit.js";

export const view = { w: 84, h: 172 }; // 휴대폰 세로(390×796)에서 view.js 가 쓰는 경기장 크기

/** 칼을 든 적을 보고 rt 초쯤 지났는가(사람의 반응 지연). 매 프레임 불러야 본 때를 기억한다. */
function alarmed(s, mem, rt) {
  mem.see ??= {};
  let hot = false;
  for (const f of s.foes) {
    if (f.st !== "raise" || hypot(f.x - s.x, f.y - s.y) > RULE.REACH + 1) {
      delete mem.see[f.id];
      continue;
    }
    mem.see[f.id] ??= mem.t + rr(mem, rt * 0.75, rt * 1.45);
    if (mem.t >= mem.see[f.id]) hot = true;
  }
  return hot;
}
/** 적이 많을수록 고르는 데 오래 걸린다(서른이면 1.75배). */
const busy = (s) => 1 + s.foes.length / 40;
/** 끝점 근처가 얼마나 비었는가(가장 가까운, 베이지 않는 적까지의 거리). */
function landing(s, x, y, hit) {
  let m = 60;
  const dead = new Set(hit.map((q) => q.f.id));
  for (const f of s.foes) if (!dead.has(f.id)) m = Math.min(m, hypot(f.x - x, f.y - y));
  return m;
}
/** 방향 dirs 개 × 길이 넷을 따져 점수가 가장 높은 획. rate(벤 수, 끝점이 빈 정도) */
function choose(s, mem, dirs, rate) {
  let best = null, top = -1e9;
  const turn = rng(mem) * TAU;
  for (let i = 0; i < dirs; i++) {
    const a = turn + (i / dirs) * TAU;
    for (const L of [20, 34, 48, 62]) {
      const [x, y] = reach(s, s.x + Math.cos(a) * L, s.y + Math.sin(a) * L);
      const hit = lineup(s.foes, s.x, s.y, x, y);
      const q = rate(hit.length, landing(s, x, y, hit));
      if (q > top) {
        top = q;
        best = { x, y, n: hit.length };
      }
    }
  }
  return best;
}
/**
 * 손: want(s) 가 획을 정하면 누르고 → aim 초 동안 겨누고 → 놓는다. 놓은 뒤 rest 초는 쉰다.
 * miss 는 손이 빗나가는 정도(라디안).
 */
function hand(s, mem, { want, aim, rest, miss, rt }) {
  const hot = alarmed(s, mem, rt); // 코앞에서 칼이 번쩍이는가
  mem.px ??= s.x;
  mem.py ??= s.y - 20;
  mem.free ??= rr(mem, 0.25, 0.5);
  if (mem.go) {
    // 겨누는 중: 손이 목표까지 미끄러진다
    mem.go.k += 1 / 60;
    const k = clamp(mem.go.k / mem.go.sec);
    mem.px = lerp(mem.go.x0, mem.go.x, k);
    mem.py = lerp(mem.go.y0, mem.go.y, k);
    if (k >= 1) {
      const big = mem.go.n;
      mem.go = null;
      mem.free0 = mem.t + 0.12;
      mem.free = mem.t + rr(mem, rest * 0.7, rest * 1.4) * busy(s) + (big >= 5 ? 0.3 : big >= 3 ? 0.12 : 0);
      return { down: false, x: mem.px, y: mem.py };
    }
    return { down: true, x: mem.px, y: mem.py };
  }
  // 쉬는 중에도 번쩍이는 칼에는 놀란다
  if (mem.t < mem.free && !(hot && mem.t > mem.free0)) return { down: false, x: mem.px, y: mem.py };
  const w = s.on ? want(hot) : mem.t > 0.4 && choose(s, mem, 72, (n) => n);
  if (!w) return { down: false, x: mem.px, y: mem.py };
  const e = (rng(mem) + rng(mem) - 1) * miss;
  const dx = w.x - s.x;
  const dy = w.y - s.y;
  const c = Math.cos(e);
  const n = Math.sin(e);
  mem.go = {
    k: 0, sec: rr(mem, aim * 0.75, aim * 1.4) * busy(s), n: w.n,
    x0: mem.px, y0: mem.py, // 손이 지금 있는 곳에서
    x: s.x + dx * c - dy * n, y: s.y + dx * n + dy * c, // 살짝 빗나간 목표까지
  };
  return { down: true, x: mem.px, y: mem.py };
}
const nearest = (s) => {
  let b = null, m = 1e9;
  for (const f of s.foes) {
    const d = hypot(f.x - s.x, f.y - s.y);
    if (d < m) {
      m = d;
      b = f;
    }
  }
  return [b, m];
};

export const policies = {
  // 처음 해 보는 사람: 가까운 적을 톡톡
  novice: (s, mem) =>
    hand(s, mem, {
      aim: 0.14, rest: 0.6, miss: 0.22, rt: 0.27,
      want: () => {
        const [f, d] = nearest(s);
        if (!f || d > 34) return null;
        return { x: f.x + (f.x - s.x) * 0.25, y: f.y + (f.y - s.y) * 0.25, n: 1 };
      },
    }),
  // 조심하는 사람: 25 안에 들어오면 바로 한둘 베며 빈 곳으로
  safe: (s, mem) =>
    hand(s, mem, {
      aim: 0.18, rest: 0.28, miss: 0.08, rt: 0.22,
      want: () => {
        const [f, d] = nearest(s);
        if (!f || d > 25) return null;
        return choose(s, mem, 24, (n, free) => (n === 0 ? -60 : n <= 2 ? 0 : -40 * (n - 2)) + Math.min(free, 34));
      },
    }),
  // 보통 사람: 셋 이상이거나 위험하면 벤다
  normal: (s, mem) =>
    hand(s, mem, {
      aim: 0.32, rest: 0.3, miss: 0.09, rt: 0.23,
      want: (hot) => {
        if (!hot && (mem.look = (mem.look ?? 0) + 1) % 5) return null;
        const c = choose(s, mem, 48, (n, free) => n * 10 + Math.min(free, 14) * (hot ? 1.6 : 0.8));
        return hot || c.n >= 3 ? c : null;
      },
    }),
  // 욕심쟁이: "이번엔 몇까지 모을까"를 정해 놓고 버틴다. 그 전에 칼이 올라오면 그제야 벤다
  greedy: (s, mem) =>
    hand(s, mem, {
      aim: 0.26, rest: 0.25, miss: 0.06, rt: 0.2,
      want: (hot) => {
        if (mem.cuts !== s.cuts) {
          mem.cuts = s.cuts;
          mem.goal = 6 + Math.floor(rng(mem) * 9);
        }
        if (!hot && (mem.look = (mem.look ?? 0) + 1) % 6) return null;
        const c = choose(s, mem, 48, (n, free) => n * 10 + Math.min(free, 12) * 0.9);
        return hot || c.n >= mem.goal ? c : null;
      },
    }),
  // 누른 채 버티는 사람: 베자마자 다시 누르고, 누른 채 손끝으로 좋은 줄을 따라다니며 "하나만 더"를 기다린다.
  // 칼이 올라와도 놓지 않고, 가장 먼저 떨어질 칼의 시계를 읽어 떨어지기 직전에야 놓는다. 가끔은 너무 오래 버틴다
  holder: (s, mem) => {
    mem.free ??= rr(mem, 0.3, 0.6);
    if (!mem.down) {
      if (mem.t < mem.free) return { down: false, x: mem.px ?? s.x, y: mem.py ?? s.y - 20 };
      Object.assign(mem, { down: true, line: null, goal: 9 + Math.floor(rng(mem) * 8) });
    }
    mem.look = (mem.look ?? 0) + 1;
    if (!mem.line || mem.look % 9 === 0) {
      const now = mem.line ? lineup(s.foes, s.x, s.y, ...reach(s, mem.line.x, mem.line.y)).length : -1;
      const c = choose(s, mem, 36, (n) => n);
      if (c.n > now) mem.line = { ...c, at: mem.t + rr(mem, 0.12, 0.24) * busy(s) }; // 더 좋은 줄이 보이면 손끝을 옮긴다
    }
    mem.px = damp(mem.px ?? s.x, mem.line.x, 16 / busy(s), 1 / 60);
    mem.py = damp(mem.py ?? s.y - 20, mem.line.y, 16 / busy(s), 1 / 60);
    const blade = Math.min(...s.foes.filter((f) => f.st === "raise" && hypot(f.x - s.x, f.y - s.y) < RULE.REACH + 1).map((f) => f.k));
    if (blade === Infinity) mem.nerve = 0.32 + (rng(mem) + rng(mem) - 1) * 0.4; // 이번 칼은 떨어지기 몇 초 전까지 버틸까
    const late = fuse(s, blade) < mem.nerve, n = lineup(s.foes, s.x, s.y, ...reach(s, mem.px, mem.py)).length;
    if (!(n && late) && !(mem.t > mem.line.at && n >= mem.goal)) return { down: true, x: mem.px, y: mem.py };
    mem.down = false;
    mem.free = mem.t + rr(mem, 0.1, 0.22) * busy(s) + (n >= 5 ? 0.15 : 0);
    return { down: false, x: mem.px, y: mem.py };
  },
  // 꼼수: 보지도 않고 아무 데나 마구 두드린다(1초에 서너 번). 이 손이 조심하는 손을 이기면 규칙이 고장 난 것이다
  cheatMash: (s, mem) => {
    if (mem.tap) {
      const { x, y } = mem.tap;
      mem.tap = null;
      return { down: false, x, y };
    }
    if (mem.t < (mem.free ??= 0.5)) return { down: false, x: s.x, y: s.y };
    mem.free = mem.t + rr(mem, 0.2, 0.4);
    mem.tap = { x: rng(mem) * s.w, y: rng(mem) * s.h };
    return { down: true, ...mem.tap };
  },
};

/** 되감은 뒤 해 볼 것: 24방향으로 곧장 돌진하고, 그다음은 칼이 올라오면 빈 곳으로. */
export const escapes = () =>
  Array.from({ length: 24 }, (_, i) => (s, mem) => {
    mem.k = (mem.k ?? 0) + 1;
    const a = (i / 24) * TAU;
    if (mem.k <= 2) return { down: mem.k === 1, x: s.x + Math.cos(a) * 60, y: s.y + Math.sin(a) * 60 };
    if (s.queue) return { down: false, x: s.x, y: s.y }; // 비틀거리며 그어 둔 획이 나가기를 기다린다
    if (mem.out) {
      const o = mem.out;
      mem.out = null;
      return { down: false, x: o.x, y: o.y };
    }
    if (s.foes.some((f) => f.st === "raise" && hypot(f.x - s.x, f.y - s.y) < RULE.REACH + 1)) {
      mem.out = choose(s, mem, 24, (n, free) => (n ? 8 : 0) + Math.min(free, 40));
      return { down: true, x: mem.out.x, y: mem.out.y };
    }
    return { down: false, x: s.x, y: s.y };
  });
export const lead = 0.5; // 죽기 몇 초 전으로 되감을까
export const fairBots = ["novice", "normal", "greedy", "holder", "cheatMash"]; // 마구 두드리다 죽어도 억울하지는 않아야 한다
