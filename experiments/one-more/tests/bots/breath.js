// 물숨을 하는 네 사람. 화면에 보이는 것만 보고, 0.2초쯤 늦게 판단하고, 손끝이 조금씩 흔들린다.
import { rng, rr } from "../../core/kit.js";
import { RULE, margin, speedOf } from "../../games/breath/sim.js";

const SEE = { x: 4.4, up: 5, down: 8.5 }; // 세로 화면과 가로 화면의 중간쯤
const gauss = (m) => (rng(m) + rng(m) + rng(m) + rng(m) - 2) * 1.732;

/** 눈에 보이는 것 중 가장 남는 장사(늘어날 돈 ÷ 드는 시간). ok 로 거른다. */
function covet(s, ok = () => true) {
  let best = null,
    top = 0;
  const V = speedOf(s.n);
  for (const o of s.items) {
    if (o.st) continue;
    const dx = o.x - s.x,
      dy = o.y - s.y;
    if (Math.abs(dx) > SEE.x || dy > SEE.down || dy < -SEE.up || !ok(o, dx, dy)) continue;
    const cost = 0.25 + Math.max(0.1, Math.hypot(dx, dy) - 1) / V + Math.max(0, dy) / V + s.need * 0.026;
    const score = ((s.sum + o.v) * (s.n + 1) - s.sum * s.n) / cost;
    if (score > top) {
      top = score;
      best = o;
    }
  }
  return best;
}

/** 0.2초마다 plan 을 불러 가고 싶은 곳을 정하고, 그쪽으로 손을 뻗는다. */
function hand(s, mem, dt, plan, shaky) {
  mem.wait = (mem.wait ?? 0) - dt;
  if (mem.wait <= 0) {
    mem.wait = rr(mem, 0.18, 0.25);
    mem.goal = plan();
    mem.off = (mem.off ?? 0) * 0.6 + gauss(mem) * shaky * 0.8;
  }
  const g = mem.goal,
    dx = g.x - s.x,
    dy = g.y - s.y,
    a = Math.atan2(dy, dx) + mem.off;
  return { x: Math.cos(a), y: Math.sin(a), thrust: g.thrust ?? 1 };
}
const above = (s) => ({ x: s.x, y: s.y - 6 });

/** 내려가기 → 담기 → 올라오기. o 로 성격을 정한다. */
function diver(o) {
  return (s, mem, dt) => {
    if (mem.deep === undefined) {
      mem.deep = rr(mem, ...o.deep);
      mem.max = o.max ? Math.round(rr(mem, ...o.max)) : 99;
      mem.err = gauss(mem) * (o.err ?? 0);
      mem.lag = 0;
    }
    const plan = () => {
      if (!mem.home && o.home(s, mem)) {
        mem.home = true;
        if (o.more1 && rng(mem) < o.more1) mem.last = covet(s, (q, dx, dy) => Math.hypot(dx, dy) < 5.5);
      }
      if (mem.last) {
        if (mem.last.st === 0 && Math.hypot(mem.last.x - s.x, mem.last.y - s.y) < 7) return mem.last;
        mem.last = null;
      } // "저기 하나만 더"
      if (mem.home) {
        // 올라가는 길: 숨이 허락한다고 믿는 만큼만 곁눈질한다
        const spare = margin(s) + (o.dare ?? 0) + mem.err;
        const it =
          spare > 0.15 &&
          s.n < mem.max &&
          covet(
            s,
            (q, dx, dy) =>
              dy < -0.3 && Math.abs(dx) < o.side && Math.abs(dx) < 0.5 - dy * 0.9 && Math.abs(dx) * 0.25 + s.need * 0.026 < spare,
          );
        return it || above(s);
      }
      if (!mem.there && s.y < mem.deep - 3) {
        // 내려가는 길
        const it = s.n < o.early && covet(s, (q, dx, dy) => dy > 0.5 && Math.abs(dx) < 0.8 + dy * 0.5 && Math.abs(dx) < o.side);
        if (it) return it;
        const glow = covet(s, (q, dx, dy) => dy > 4);
        return { x: glow ? glow.x : s.x, y: s.y + 6 };
      }
      mem.there = true; // 바라던 깊이에 왔다. 이제 둘러보며 줍는다
      // 한번 마음먹은 것은 손에 넣을 때까지 쫓는다. 사람은 두 물건 사이에서 맴돌지 않는다
      if (!mem.want || mem.want.st || s.t - mem.since > 2.5) {
        mem.want = covet(s, (q) => q.y < mem.deep + (o.more ?? 4)) ?? covet(s); // 이 깊이에 더 없으면 저 아래 반짝이는 것
        mem.since = s.t;
      }
      return mem.want ?? { x: s.x * 0.8, y: s.y + 6 }; // 아무것도 안 보이면 더 내려가 본다
    };
    return hand(s, mem, dt, plan, mem.home ? o.shaky * 0.6 : o.shaky);
  };
}

export const policies = {
  // 숨을 안 보고 줍다가 심장 소리에 놀라 올라간다
  novice: diver({
    deep: [10, 30],
    early: 99,
    side: 3,
    shaky: 0.3,
    home: (s, m) => {
      if (s.edged || s.out) m.lag += 0.2;
      return m.lag > 0.7 + Math.abs(gauss(m)) * 0.5;
    },
    dare: -9,
  }),
  // 12m 쯤에서 서너 개, 숨이 반이면 돌아온다
  safe: diver({
    deep: [11, 14],
    early: 1,
    side: 3,
    shaky: 0.14,
    max: [3, 4],
    home: (s, m) => s.breath < 0.5 || s.n >= m.max,
    dare: -9,
  }),
  // 깊이 들어가 눈금 앞에서 돌아온다
  normal: diver({
    deep: [26, 34],
    early: 4,
    side: 2.4,
    shaky: 0.12,
    err: 0.35,
    home: (s, m) => margin(s) + m.err < RULE.breath * 0.1,
    dare: -0.9,
  }),
  // 빗금 한가운데서 돌아서려다 "저기 하나만 더". 올라가다가도 하나 더 집는다. 자주 틀린다
  greedy: diver({
    deep: [45, 54],
    early: 3,
    side: 2.6,
    shaky: 0.12,
    err: 0.8,
    more: 7,
    more1: 1,
    home: (s, m) => margin(s) + m.err < -1.2,
    dare: 2.0,
  }),
};

export const escapes = () => [(s) => ({ x: 0, y: -1, thrust: 1 })];

/** 이 게임의 죽음은 돌아설 때 정해진다. 그래서 눈금이 정직한지를 잰다. */
export function judge({ S, N }) {
  const up = { x: 0, y: -1, thrust: 1 },
    lines = [];
  let ok = true;
  const states = []; // 봇들이 실제로 지나간 순간들 + 아무렇게나 만든 순간들
  for (const name of ["safe", "normal", "greedy", "novice"])
    for (let seed = 1; seed <= Math.max(20, N / 3); seed++) {
      const s = S.create(seed),
        mem = { r: (seed * 7919) | 0, t: 0 };
      let k = 0,
        r = { r: seed };
      while (!s.over && k++ < 6000) {
        const u = policies[name](s, mem, 1 / 60);
        S.step(s, u, 1 / 120);
        S.step(s, u, 1 / 120);
        s.ev = [];
        if (!s.over && s.dived && !s.out && s.n && rng(r) < 0.012) states.push(structuredClone(s)); // 빈손이면 끝나지 않으니 잴 것이 없다
      }
    }
  const r = { r: 77 };
  for (let i = 0; i < N * 2; i++) {
    const s = S.create(1000 + i);
    s.dived = s.earnest = true;
    s.x = rr(r, -16, 16);
    s.y = rr(r, 2, 60);
    s.vx = rr(r, -4.5, 4.5);
    s.vy = rr(r, -4.5, 4.5);
    s.n = Math.floor(rr(r, 1, 16));
    s.sum = 100;
    S.step(s, up, 1e-6);
    s.ev = [];
    states.push(s);
  }
  const run = (s) => {
    while (!s.over) S.step(s, up, 1 / 120);
    return s;
  };
  // ① 눈금 직전 ② 빗금 안 ③ 오차 ④ 넘으면
  let a = 0,
    A = 0,
    b = 0,
    B = 0,
    c = 0,
    C = 0,
    worst = 0,
    sum = 0,
    m = 0;
  const badA = [],
    badB = [];
  for (const s0 of states) {
    const need = S.climb(s0);
    if (need > 26 || need < 0.6) continue;
    const s1 = structuredClone(s0);
    s1.vents = [];
    s1.breath = 1;
    const t0 = s1.t;
    run(s1);
    const e = s1.t - t0 - need;
    if (!s1.bust) {
      worst = Math.max(worst, Math.abs(e));
      sum += Math.abs(e);
      m++;
    }
    const s2 = structuredClone(s0);
    s2.breath = (need + 0.1) / S.RULE.breath;
    run(s2);
    A++;
    if (s2.why === "surface") a++;
    else badA.push([s0.y.toFixed(1), s0.n]);
    const s3 = structuredClone(s0);
    s3.vents = [];
    s3.breath = Math.max(0.001, need - rr(r, 0.12, 1.88)) / S.RULE.breath;
    if (s3.breath * 28 > need - 2) {
      run(s3);
      B++;
      if (s3.why === "mulsum") b++;
      else badB.push([s0.y.toFixed(1), s0.n, s3.why]);
    }
    if (need > 2.6) {
      const s4 = structuredClone(s0);
      s4.vents = [];
      s4.breath = (need - 2.15) / S.RULE.breath;
      run(s4);
      C++;
      if (s4.why === "drown") c++;
    }
  }
  ok = a === A && b === B && worst <= 0.3;
  lines.push(
    `breath: 상황 ${A}개에서 곧장 올라가 봄`,
    `① 눈금 직전(+0.1초)에 올라가면 산다: ${a}/${A}`,
    `② 빗금 안(0.12~1.88초 넘김)이면 두 배로 산다: ${b}/${B}`,
    `③ 눈금 오차: 평균 ${(sum / m).toFixed(3)}초, 최대 ${worst.toFixed(3)}초 (0.3초 이내)`,
    `④ 빗금을 넘으면(2.15초) 죽는다: ${c}/${C} (물방울 기둥 없을 때)`,
    ok ? "통과: 피할 수 없던 죽음 0건" : `미달 ${JSON.stringify(badA.slice(0, 5))} ${JSON.stringify(badB.slice(0, 5))}`,
  );
  return { ok, text: lines.join("\n") };
}
