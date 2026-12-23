// 사람 흉내 봇. 눈은 0.2초 늦고(반응 지연), 겨냥은 조금씩 빗나가고, 손(포인터)은 부드럽게 움직인다.
import { rng, rr, clamp, lerp } from "../../core/kit.js";
import { C, topX, topY } from "../../games/tray/sim.js";

export const view = { half: 2.9 };
/** 표준편차가 약 1인 난수 */
const gauss = (o) => {
  let v = 0;
  for (let i = 0; i < 6; i++) v += rng(o);
  return (v - 3) * 1.41;
};

/** 지금 상태를 적어 두고 delay 초 전에 보았던 것을 돌려준다. */
function look(s, m, delay) {
  const q = (m.q ??= []);
  let bend = 0; // 출렁임 말고 "원래 굽은 모양"
  for (const o of s.off) bend += o;
  q.push({ lean: topX(s) - s.x, bend, danger: s.danger });
  while (q.length > Math.round(delay * 60)) q.shift();
  return q[0];
}
/** 손: 가고 싶은 자리로 부드럽게 따라가는 포인터. fast 휙휙 정도, vmax 손 빠르기(m/초), amax 살살 움직이는 정도(m/초²) */
function hand(m, goal, fast, vmax, dt, amax = 200) {
  m.hx ??= 0;
  m.hv ??= 0;
  const a = clamp(fast * fast * (goal - m.hx) - 2 * fast * m.hv, -amax, amax);
  m.hv = clamp(m.hv + a * dt, -vmax, vmax);
  m.hx += m.hv * dt;
  return { x: m.hx };
}
/** 다음에 받을 쟁반의 자리: 아직 꼭대기를 지나지 않은 것 가운데 가장 먼저 올 것. 없으면 요리사가 가는 곳 */
function next(s, m, delay) {
  let d = null;
  for (const e of s.drops) if (e.y > topY(s) - 0.1 && (!d || e.y < d.y)) d = e;
  const id = d ? d.id : s.id,
    x = d ? d.x : s.chef.to;
  if (m.id !== id) {
    m.id = id;
    m.seen = m.t;
    m.err = gauss(m);
  }
  if (m.t - m.seen > delay * 0.6) m.tx = x; // 새 쟁반으로 눈을 옮기는 데 걸리는 시간
  return m.tx ?? x;
}
/** 이제 와서는 어설프게 걸칠 것 같은 쟁반(0.28초 안에 닿는다)이 오면 비켜설 자리, 없으면 null */
function dodge(s, lean, edge) {
  for (const d of s.drops) {
    const above = d.y - topY(s),
      off = d.x - s.x - lean;
    if (above > 0 && (d.vy + Math.sqrt(d.vy ** 2 + 2 * C.GRAV * above)) / C.GRAV < 0.28 && Math.abs(off) > edge && Math.abs(off) < 0.75) return s.x - Math.sign(off) * 0.5;
  }
  return null;
}

/**
 * P: delay 반응 지연, aim 겨냥 오차(m), lead 탑이 기운 만큼 미리 받쳐 주는 정도, calm 출렁임에 속지 않는 정도,
 *    v·fast·soft 손 놀림 [낮은 탑, 높은 탑], bank 내려놓는 장수의 범위, clock 시계를 보는가, fear 이만큼 위태로우면 내려놓음, skip 어설픈 쟁반을 피하는 거리
 */
function play(P) {
  return (s, m, dt) => {
    const see = look(s, m, P.delay),
      n = s.n,
      k = clamp((n - 3) / 7);
    if (m.plan === undefined || (n === 0 && m.had)) {
      m.plan = Math.round(rr(m, P.bank[0], P.bank[1])); // 이번에는 몇 장까지
      m.spare = rr(m, 0.2, 1.2); // 마지막에 몇 초를 남기고 출발하는가. 사람은 어림을 잘못해 종소리에 붙잡히기도 한다
    }
    m.had = n;
    const vmax = lerp(P.v[0], P.v[1], k),
      fast = lerp(P.fast[0], P.fast[1], k),
      soft = lerp(90, P.soft, k); // 높이 쌓일수록 살살
    // 시간이 다 되어 가거나, 목표 장수를 채웠거나, 겁이 나면 테이블로
    const left = C.DAY - s.t,
      far = s.touch - Math.abs(s.x),
      rush = P.clock && n > 0 && left < far / (vmax * 0.8) + m.spare,
      scared = P.fear && n >= 4 && see.danger > P.fear;
    if (n >= m.plan || rush || scared) m.home = true;
    if (n === 0 || s.unload) m.home = false;
    if (m.home) {
      const side = s.x + s.v * 0.2 >= 0 ? 1 : -1,
        goal = side * (s.reach + 0.3);
      return rush ? hand(m, goal, fast * 0.9, vmax * 1.15, dt, soft * 2) : hand(m, goal, fast * 0.6, vmax * 0.9, dt, soft);
    }
    const inside = (x) => (P.clock ? clamp(x, 0.1 - s.touch, s.touch - 0.1) : x), // 저도 모르게 내려놓지 않게(초보는 그런 것까지는 모른다)
      away = P.skip && n >= 6 ? dodge(s, see.lean, P.skip) : null,
      goal = next(s, m, P.delay) + m.err * P.aim - lerp(see.lean, see.bend, P.calm) * P.lead;
    return hand(m, inside(away ?? goal), fast, vmax, dt, soft);
  };
}

/**
 * 꼼수: 테이블에서 back m 물러선 자리(없으면 한가운데)에 붙박이로 서서 near m 안에 떨어지는 것만 받는다.
 * n 장이 되거나, 3초 넘게 받지 못하거나, 시간이 다 되면 살살 가져다 놓는다. 이쪽이 보통보다 많이 벌면 게임이 아니다.
 */
function lazy({ back, near = 0, n, v }) {
  return (s, m, dt) => {
    const at = back === undefined ? 0 : s.touch - back;
    if (s.n !== m.had) m.last = m.t;
    m.had = s.n;
    if (s.unload || !s.n) m.home = 0;
    else if (s.n >= n || m.t - m.last > 3 || C.DAY - s.t < (s.touch - Math.abs(s.x)) / v + 0.5) m.home ||= at || topX(s) >= s.x ? 1 : -1;
    const d = near && s.drops.find((e) => e.y > topY(s) && Math.abs(e.x - at) < near),
      goal = m.home ? m.home * s.reach : d ? d.x - (topX(s) - s.x) * 0.9 : at,
      most = (m.home ? v : 3) * dt;
    m.hx = (m.hx ?? 0) + clamp(goal - (m.hx ?? 0), -most, most);
    return { x: m.hx };
  };
}

export const policies = {
  novice: play({ delay: 0.3, aim: 0.26, lead: 0.4, calm: 0.3, v: [8, 7], fast: [13, 12], soft: 90, bank: [4, 12], clock: false }), // 떨어지는 것만 쫓다가 가끔 "저기 갖다 줘야 하나?"
  safe: play({ delay: 0.22, aim: 0.15, lead: 0.8, calm: 0.8, v: [6, 5], fast: [11, 9], soft: 30, bank: [3, 3], clock: true }),
  normal: play({ delay: 0.22, aim: 0.15, lead: 0.85, calm: 0.7, v: [6, 3.8], fast: [11, 7.5], soft: 18, bank: [6, 7], clock: true, fear: 0.9, skip: 0.34 }),
  greedy: play({ delay: 0.2, aim: 0.13, lead: 0.9, calm: 0.8, v: [5.5, 3], fast: [10, 6], soft: 10, bank: [10, 13], clock: true, skip: 0.3 }),
  pro: play({ delay: 0.18, aim: 0.07, lead: 0.95, calm: 1, v: [4.5, 2.4], fast: [9, 5.5], soft: 7, bank: [13, 15], clock: true, skip: 0.26 }),
  cheatStill: lazy({ n: 16, v: 0.8 }), // 가만히 서서 받을 만큼 받고 천천히 배달
  cheatHug: lazy({ back: 0.9, near: 1.2, n: 8, v: 1.5 }), // 테이블 가까이 서서 가까운 것만(0.2~0.9m, 5~14장을 훑어 가장 많이 번 것)
  cheatDrip: lazy({ back: 0.3, near: 1.2, n: 2, v: 3 }), // 테이블 옆에 붙어서 한두 장씩
};

/** 되감은 뒤 해 볼 수 있는 움직임들. */
export function escapes(s0) {
  const R = s0.reach + 0.3;
  /** x 까지 손을 v m/초로 옮기기 */
  const goTo = (x, v) => (s, m, dt) => {
    m.hx ??= s.x;
    m.hv ??= s.v;
    return hand(m, x, 7, v, dt);
  };
  /** 기운 쪽으로 받쳐 주기: 꼭대기가 벗어난 거리와 속도에 비례해 따라간다 */
  const support = (gain, damping) => (s, m, dt) => {
    m.hx ??= s.x;
    const lean = topX(s) - s.x,
      speed = (s.n ? s.tv[s.n - 1] : s.v) - s.v;
    m.hx = clamp(m.hx + (gain * lean + damping * speed) * 6 * dt, -R, R);
    return { x: m.hx };
  };
  const out = [(s) => ({ x: s.x })]; // 멈추기
  for (const v of [1.5, 3, 6]) out.push(goTo(-R, v), goTo(R, v)); // 테이블로
  for (const gain of [0.3, 0.6, 1, 1.6]) out.push(support(gain, 0), support(gain, 0.12));
  for (const d of [-1, -0.5, -0.25, 0.25, 0.5, 1]) for (const v of [2, 5]) out.push(goTo(clamp(s0.x + d, -R, R), v)); // 조금 비키기
  return out;
}
export const lead = 0.6; // 이만큼 되감으면 살릴 수 있어야 한다(초)
/** 1시 종은 죽음이 아니라 마감이다. */
export const isDeath = (s) => s.why === "topple";
