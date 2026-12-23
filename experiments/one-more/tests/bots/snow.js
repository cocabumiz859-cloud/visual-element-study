// 눈덩이 봇. 사람처럼 0.2초쯤 늦게 보고, 크기를 조금 잘못 재고, 손이 조금 빗나간다.
//   novice  눈앞의 한 줄만 보고 자주 틀린다      safe    나의 0.8배가 넘는 것은 모두 피한다
//   normal  지금 부술 수 있는 것 중 제일 큰 것    greedy  닿을 때쯤 부술 수 있을 빨간 것까지 노린다
import { rng, clamp } from "../../core/kit.js";
import { FIELD, hitR, growth, speedAt } from "../../games/snow/sim.js";

const gauss = (m) => (rng(m) + rng(m) + rng(m) + rng(m) - 2) * 0.87; // 대략 표준편차 0.5
const G = 29,
  xs = Array.from({ length: G }, (_, i) => -FIELD + (i * 2 * FIELD) / (G - 1));

/** 앞쪽 물체를 거의 같은 거리끼리 묶는다. 길을 정하는 데 상관없는 잔챙이는 뺀다. */
function rowsAhead(s, max, reachZ = 48) {
  const a = s.obj.filter((o) => o.z > s.z + 0.2 && o.z < s.z + reachZ && o.S > s.D * 0.55).sort((p, q) => p.z - q.z),
    out = [];
  for (const o of a) {
    const r = out.at(-1);
    if (r && o.z - r.z < 2.4) r.o.push(o);
    else if (out.length < max) out.push({ z: o.z, o: [o] });
    else break;
  }
  return out;
}

/** 사람이 어림한 크기 비율. 물체마다 한 번 정해진 착각이 계속 간다. */
const seen = (mem, o, D, err) => {
  mem.err ??= {};
  mem.err[o.id] ??= Math.exp(gauss(mem) * 2 * err);
  return (o.S / D) * mem.err[o.id];
};

/** depth 줄 앞까지 내다보고 가장 많이 자라는 길의 첫 자리를 고른다. */
function plan(s, mem, o) {
  const rows = rowsAhead(s, o.depth),
    v = speedAt(s.run);
  let best = -1e9,
    goal = s.x * 0.5;
  const walk = (i, x, z, D, score, first) => {
    if (i >= rows.length) {
      if (score > best) {
        best = score;
        goal = first ?? x;
      }
      return;
    }
    const r = rows[i],
      time = Math.max(0, (r.z - z - 1.4) / v - 0.08 - (i ? 0 : (o.lag ?? 0))),
      can = 14 * time * o.nimble,
      DD = o.foresee ? D * Math.exp(0.015 * time) : s.D,
      spots = [];
    for (const b of r.o) if (seen(mem, b, DD, o.err) <= o.cap && Math.abs(b.x - x) < can + 0.8) spots.push([b.x, b]);
    for (const X of xs) if (Math.abs(X - x) <= can + 0.3) spots.push([X, null]);
    let any = false;
    for (const [X, hit] of spots) {
      let g = 0,
        D2 = D,
        bad = false,
        tight = 0;
      for (const b of r.o) {
        const q = seen(mem, b, DD, o.err),
          d = Math.abs(b.x - X);
        if (d > hitR(b.k, q) + 0.7) continue;
        if (q > o.cap) {
          if (d < hitR(b.k, Math.max(q, 1.001)) + 0.12) {
            if (q > Math.max(o.cap, 0.98)) {
              bad = true;
              break;
            }
            tight += 0.3;
          } else tight += 0.02;
          if (q > 0.98) continue;
        }
        if (d < hitR(b.k, Math.min(q, 1)) - 0.1) {
          const k = growth(Math.min(q, 1));
          g += Math.log(k);
          D2 *= k;
        }
      }
      if (bad) continue;
      any = true;
      const sc =
        score +
        g * (1 - i * 0.08) -
        tight -
        Math.abs(X - x) * 0.0012 +
        (i === 0 && mem.goal !== undefined && Math.abs(X - mem.goal) < 0.6 ? 0.03 : 0); // 정한 길은 웬만하면 바꾸지 않는다
      if (hit || i > 0 || g > 0 || spots.length < 40) walk(i + 1, X, r.z, D2, sc, first ?? X);
    }
    if (!any && score - 1 + i * 0.2 > best) {
      best = score - 1 + i * 0.2;
      goal = first ?? escape(s, r, x, o, mem);
    }
  };
  // 이미 손을 떠난 명령만큼은 움직인 자리에서부터 생각한다
  const lag = o.lag ?? 0,
    x0 = clamp(s.x + clamp((mem.goal ?? s.x) - s.x, -13 * lag, 13 * lag), -FIELD, FIELD);
  walk(0, x0, s.z, s.D, 0, null);
  return goal;
}
/** 갈 데가 없을 때: 가장 덜 위험한 쪽으로. */
function escape(s, r, x, o, mem) {
  let b = -9,
    g = x;
  for (const X of xs) {
    let m = 9;
    for (const p of r.o) if (p.S > s.D) m = Math.min(m, Math.abs(p.x - X) - hitR(p.k, p.S / s.D));
    m -= Math.abs(X - x) * 0.12;
    if (m > b) {
      b = m;
      g = X;
    }
  }
  return g;
}

function human(o) {
  return (s, mem, dt) => {
    mem.q ??= [];
    mem.next ??= 0;
    mem.x ??= 0;
    if (mem.t >= mem.next) {
      mem.next = mem.t + o.think * (0.8 + rng(mem) * 0.5);
      const lost = rng(mem) < o.lapse,
        x = lost ? (mem.goal ?? 0) : plan(s, mem, o) + gauss(mem) * o.aim;
      mem.goal = x;
      mem.q.push([mem.t + o.lag * (0.85 + rng(mem) * 0.35), x]);
    }
    while (mem.q.length && mem.q[0][0] <= mem.t) mem.x = mem.q.shift()[1];
    return { x: clamp(mem.x / FIELD, -1, 1) };
  };
}

export const policies = {
  novice: human({ depth: 1, cap: 0.99, err: 0.05, think: 0.3, lag: 0.25, aim: 1.0, lapse: 0.22, nimble: 0.8, foresee: false }),
  safe: human({ depth: 2, cap: 0.8, err: 0.02, think: 0.14, lag: 0.2, aim: 0.35, lapse: 0.02, nimble: 0.8, foresee: false }),
  normal: human({ depth: 2, cap: 0.985, err: 0.025, think: 0.17, lag: 0.2, aim: 0.5, lapse: 0.05, nimble: 0.85, foresee: false }),
  greedy: human({ depth: 3, cap: 1.0, err: 0.022, think: 0.15, lag: 0.18, aim: 0.35, lapse: 0.03, nimble: 0.95, foresee: true }),
};

/** 되감은 뒤 시도할 움직임: 여러 자리로 곧장 갔다가, 그 줄을 지나면 눈앞의 빨강만 피한다. */
export const escapes = (s) =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => {
    const X = -FIELD + (i / 12) * 2 * FIELD,
      wall = s.obj.filter((o) => o.S > s.D && o.z > s.z).sort((a, b) => a.z - b.z)[0],
      until = wall ? wall.z + 0.8 : s.z + 6;
    const dodge = { depth: 2, cap: 0.97, err: 0, nimble: 1, foresee: false };
    return (c, m) => {
      if (c.z < until) return { x: X / FIELD };
      if (!(m.k = (m.k ?? 0) - 1 > 0 ? m.k - 1 : 0)) {
        m.k = 6;
        m.g = plan(c, m, dodge);
      }
      return { x: clamp(m.g / FIELD, -1, 1) };
    };
  });
