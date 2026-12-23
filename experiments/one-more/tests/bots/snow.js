// 눈덩이 봇. 사람처럼 0.2초쯤 늦게 보고, 크기를 조금 잘못 재고, 손이 조금 빗나간다.
//   novice  눈앞의 한 줄만 보고 자주 틀린다         safe    금색만 먹되 멀리 가지 않고 빨강에서 넉넉히 떨어진다
//   normal  지금 금색인 것 중 제일 큰 것            greedy  길을 다 먹으면 금색이 될 빨간 것까지 믿고 간다
//   cheat…  보지도 않고 하는 꼼수. 이것이 보통보다 많이 벌면 재미가 무너진 것이다
import { rng, clamp } from "../../core/kit.js";
import { FIELD, hitR, growth, speedAt } from "../../games/snow/sim.js";

const gauss = (m) => (rng(m) + rng(m) + rng(m) + rng(m) - 2) * 0.87; // 대략 표준편차 0.5
const G = 29,
  xs = Array.from({ length: G }, (_, i) => -FIELD + (i * 2 * FIELD) / (G - 1));

/** 앞쪽 물체를 거의 같은 거리끼리 묶는다. 길을 정하는 데 상관없는 잔챙이와 뽁뽁뽁 길은 뺀다. */
function rowsAhead(s, max, reachZ = 48) {
  const a = s.obj.filter((o) => o.z > s.z + 0.2 && o.z < s.z + reachZ && o.S > s.D * 0.55 && !o.dot).sort((p, q) => p.z - q.z),
    out = [];
  for (const o of a) {
    const r = out.at(-1);
    if (r && o.z - r.z < 2.4) r.o.push(o);
    else if (out.length < max) out.push({ z: o.z, o: [o] });
    else break;
  }
  return out;
}

/**
 * 지름이 D 일 때의 크기 비율을 사람이 어림한 것. 물체마다 한 번 정해진 착각이 계속 간다.
 * 그래도 색은 보인다: 지금 금색인 것은 틀림없이 부술 수 있고, 더 크지 않는 한 빨강은 못 부순다.
 */
const seen = (mem, o, D, err, now) => {
  mem.err ??= {};
  mem.err[o.id] ??= Math.exp(gauss(mem) * 2 * err);
  const q = (o.S / D) * mem.err[o.id];
  return o.S <= now ? Math.min(q, 0.98) : D <= now ? Math.max(q, 1.001) : q;
};

/** b 로 이어지는 뽁뽁뽁 길 가운데 아직 남은 것들. x, z 에서 첫 알에 닿을 수 없으면 없는 것으로 친다. */
function wayTo(s, b, x, z, v, nimble) {
  if (!b?.way) return [];
  const way = s.obj.filter((o) => o.dot && o.way === b.way && o.z > z).sort((p, q) => p.z - q.z);
  return way.length && Math.abs(way[0].x - x) < (14 * nimble * Math.max(0, way[0].z - z)) / v + 0.9 ? way : [];
}
const eat = (D, list) => list.reduce((d, o) => (o.S <= d ? d * growth(o.S / d) : d), D);

/** depth 줄 앞까지 내다보고 가장 많이 자라는 길의 첫 자리(x)와 그리로 가는 길(way)을 고른다. */
function plan(s, mem, o) {
  const rows = rowsAhead(s, o.depth),
    v = speedAt(s.run);
  let best = -1e9,
    goal = { x: s.x * 0.5, way: [] };
  const walk = (i, x, z, D, score, first) => {
    if (i >= rows.length) {
      if (score > best) {
        best = score;
        goal = first ?? { x, way: [] };
      }
      return;
    }
    const r = rows[i],
      time = Math.max(0, (r.z - z - 1.4) / v - 0.08 - (i ? 0 : (o.lag ?? 0))),
      can = 14 * time * o.nimble,
      spots = [];
    for (const b of r.o) {
      const way = wayTo(s, b, x, z, v, o.nimble),
        // 욕심쟁이는 길을 먹으면 얼마나 클지까지 내다보고, 나머지는 지금 색만 본다
        DD = o.foresee ? eat(D * Math.exp(0.015 * time), way.slice(0, Math.ceil(way.length * o.foresee))) : s.D;
      if (seen(mem, b, DD, o.err, s.D) <= o.cap && Math.abs(b.x - x) < can + 0.8) spots.push([b.x, b, DD, way]);
    }
    for (const X of xs) if (Math.abs(X - x) <= can + 0.3) spots.push([X, null, o.foresee ? D : s.D, []]);
    let any = false;
    for (const [X, hit, DD, way] of spots) {
      let D2 = eat(D, way),
        g = Math.log(D2 / D),
        bad = false,
        tight = 0;
      for (const b of r.o) {
        const q = seen(mem, b, DD, o.err, s.D),
          d = Math.abs(b.x - X);
        if (d > hitR(b.k, q) + 0.7 + (o.shy ?? 0)) continue;
        if (q > o.cap) {
          if (d < hitR(b.k, Math.max(q, 1.001)) + 0.12 + (o.shy ?? 0)) {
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
        Math.abs(X - x) * (o.lazy ?? 0.0012) +
        (i === 0 && mem.goal !== undefined && Math.abs(X - mem.goal) < 0.6 ? 0.03 : 0); // 정한 길은 웬만하면 바꾸지 않는다
      if (hit || i > 0 || g > 0 || spots.length < 40) walk(i + 1, X, r.z, D2, sc, first ?? { x: X, way });
    }
    if (!any && score - 1 + i * 0.2 > best) {
      best = score - 1 + i * 0.2;
      goal = first ?? { x: escape(s, r, x), way: [] };
    }
  };
  // 이미 손을 떠난 명령만큼은 움직인 자리에서부터 생각한다
  const lag = o.lag ?? 0,
    x0 = clamp(s.x + clamp((mem.goal ?? s.x) - s.x, -13 * lag, 13 * lag), -FIELD, FIELD);
  walk(0, x0, s.z, s.D, 0, null);
  return goal;
}
/** 갈 데가 없을 때: 가장 덜 위험한 쪽으로. */
function escape(s, r, x) {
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
      if (rng(mem) >= o.lapse) {
        const g = plan(s, mem, o);
        mem.goal = g.x;
        mem.q.push([mem.t + o.lag * (0.85 + rng(mem) * 0.35), g.x + gauss(mem) * o.aim, g.way.map((p) => [p.z, p.x + gauss(mem) * o.aim])]);
      }
    }
    while (mem.q.length && mem.q[0][0] <= mem.t) [, mem.x, mem.way] = mem.q.shift();
    // 길을 따라가는 동안은 바로 앞 알을, 다 지나면 그 끝에 있는 것을 겨눈다
    const next = mem.way?.find(([z]) => z > s.z + s.v * 0.09 + 0.5);
    return { x: clamp((next ? next[1] : mem.x) / FIELD, -1, 1) };
  };
}

export const policies = {
  novice: human({ depth: 1, cap: 0.99, err: 0.05, think: 0.3, lag: 0.25, aim: 1.0, lapse: 0.22, nimble: 0.8, foresee: 0 }),
  safe: human({ depth: 2, cap: 0.95, err: 0.02, think: 0.16, lag: 0.2, aim: 0.35, lapse: 0.03, nimble: 0.6, foresee: 0, shy: 0.6, lazy: 0.02 }),
  normal: human({ depth: 2, cap: 0.985, err: 0.025, think: 0.17, lag: 0.2, aim: 0.5, lapse: 0.05, nimble: 0.85, foresee: 0 }),
  greedy: human({ depth: 3, cap: 1.0, err: 0.022, think: 0.15, lag: 0.18, aim: 0.35, lapse: 0.03, nimble: 0.95, foresee: 1 }),
  cheatStill: () => ({ x: 0 }),
  cheatEdge: () => ({ x: 1 }),
  cheatSway: (s, mem) => ({ x: Math.sin(mem.t * 2.4) }),
};

/** 되감은 뒤 시도할 움직임: 여러 자리로 곧장 갔다가, 그 줄을 지나면 눈앞의 빨강만 피한다. */
export const escapes = (s) =>
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => {
    const X = -FIELD + (i / 12) * 2 * FIELD,
      wall = s.obj.filter((o) => o.S > s.D && o.z > s.z).sort((a, b) => a.z - b.z)[0],
      until = wall ? wall.z + 0.8 : s.z + 6;
    const dodge = { depth: 2, cap: 0.97, err: 0, nimble: 1, foresee: 0 };
    return (c, m) => {
      if (c.z < until) return { x: X / FIELD };
      if (!(m.k = (m.k ?? 0) - 1 > 0 ? m.k - 1 : 0)) {
        m.k = 6;
        m.g = plan(c, m, dodge).x;
      }
      return { x: clamp(m.g / FIELD, -1, 1) };
    };
  });
