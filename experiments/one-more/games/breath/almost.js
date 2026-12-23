// "아깝다" 한 줄에 쓸 셈. 살아 나온 판을 되짚어, 화면에 보였는데 지나친 것을 마저 담고도 살아 나올 수 있었는지
// 헤엄쳐 온 길에서 정말로 벗어나 헤엄쳐 본다. 빈말은 한마디도 하지 않는다.
import { RULE, left, len, liftAt, multAt, speedOf, speedTo } from "./sim.js";

const SEEN = { x: 3, y: 7 }; // 그때 화면에 보이던 넓이(±m). 보지도 못한 것을 아까워할 수는 없다
const MOST = 5; // 이보다 많이 더 담아야 하면 "조금만 더"가 아니다
const SPARE = 0.5; // 사람다운 여유(초)
const STEP = 0.02;
const CATCH = 0.15; // 닿은 것이 그물에 들어오기까지(초)
const FADE = Math.exp(-RULE.swimK * STEP); // 한 걸음 동안 옛 속도가 남는 비율

/**
 * 바닥에서 이만큼(sec) 더 버티다가 똑같은 길로 올라왔더라면 { sec, total }: 수면을 앞두고 숨이 끊기고,
 * 물숨으로 마저 올라와 SPARE 초를 남기고 살아 나온다. 그때 걸렸을 배수까지 셈한 돈이다. 더 벌지 못하면 null
 */
export function linger(s) {
  const at = s.path.findLast((p) => p.t <= s.t - RULE.dark + SPARE),
    total = at ? Math.round(s.sum * s.n * multAt(at.y)) : 0;
  return total > s.value ? { sec: at.left, total } : null;
}

/** 더 담을 수 있었던 것 가운데 가장 큰돈이 되는 하나 { k, n, total }. 없으면 null */
export function almost(s) {
  const have = left(s) - SPARE;
  // 물살을 거슬러 버틴 길이 뒤에 남아 있으면, 더 무거운 몸으로도 해냈으리라고 장담할 수 없다. 그 뒤부터만 따진다
  const sure = 1 + s.path.findLastIndex((p) => liftAt(s, p.x, p.y) > 0.5 && p.vy > -1);
  let best = null;
  for (const o of s.items) {
    if (o.st !== 0) continue;
    const way = shortcut(s.path, sure, o, have);
    const got = way && detour(s, o, way);
    if (!got || got.late > have || got.n > MOST) continue;
    if (!best || got.total > best.total) best = got;
  }
  return best;
}

/** o 를 담으러 길의 i 에서 벗어나 j 로 돌아올 때 가장 덜 늦는 두 곳. 눈대중이라 빠르다. */
function shortcut(path, from, o, have) {
  let best = null,
    least = have;
  for (let i = from; i < path.length; i++) {
    const p = path[i];
    if (Math.abs(o.x - p.x) > SEEN.x || Math.abs(o.y - p.y) > SEEN.y) continue;
    const V = speedOf(p.n + 1),
      go = reachTo(o, p) / V;
    // 그 사이에 담은 것이 있으면 벗어나느라 그것을 놓친다. 그런 길은 안 된다
    for (let j = i; j < path.length && path[Math.min(j + 1, path.length - 1)].n === p.n; j++) {
      const late = go + reachTo(o, path[j]) / V - (p.left - path[j].left);
      if (late < least) {
        least = late;
        best = [i, j];
      }
    }
  }
  return best;
}
const reachTo = (o, p) => Math.max(0, len(o.x - p.x, o.y - p.y) - RULE.reach);

/** 정말로 헤엄쳐 본다: i 에서 o 에게 갔다가 j 로. 가는 길에 저절로 담기는 것들과 그 무게, 물방울 기둥의 물살까지. */
function detour(s, o, [i, j]) {
  const K = RULE.swimK,
    from = s.path[i],
    to = s.path[j];
  let { x, y, vx, vy, n } = from,
    t = 0,
    aim = o;
  const around = s.items.filter((q) => (q.st === 0 || q.when > from.t) && Math.abs(q.x - x) < 7 && Math.abs(q.y - y) < 11);
  const taken = new Set(),
    due = [],
    more = []; // 새로 담게 되는 것들
  let worth = 0;
  for (; t < 9; t += STEP) {
    const dx = aim.x - x,
      dy = aim.y - y,
      d = len(dx, dy) || 1;
    if (aim === to && d < 0.4) break;
    const V = speedTo(n, dy / d),
      tx = (dx / d) * V,
      ty = (dy / d) * V - liftAt(s, x, y, dy / d);
    x += tx * STEP + ((vx - tx) * (1 - FADE)) / K;
    y += ty * STEP + ((vy - ty) * (1 - FADE)) / K;
    vx = tx + (vx - tx) * FADE;
    vy = ty + (vy - ty) * FADE;
    for (const q of around) {
      if (taken.has(q) || len(q.x - x, q.y - y) > RULE.reach) continue;
      taken.add(q);
      due.push(t + CATCH);
      if (q === o) aim = to;
      if (q.st !== 0) continue; // 어차피 나중에 담은 것
      more.push(q);
      worth += q.v;
    }
    while (due.length && due[0] <= t) {
      due.shift();
      n++;
    }
  }
  const V = speedOf(n),
    turn = len(vx - to.vx, vy - to.vy) / (K * V), // 원래 가던 쪽으로 몸을 돌리는 시간
    heavier = (to.left - left(s)) * (Math.pow(RULE.heavy, -more.length) - 1); // 늘어난 무게로 마저 올라오는 시간
  return {
    k: o.k,
    n: more.length,
    total: (s.sum + worth) * (s.n + more.length),
    late: t - (from.left - to.left) + turn + heavier,
    more,
    i,
    j,
  };
}
