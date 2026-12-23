// 베기 — 어디에 놓을까: 쾅 찍히는 글씨의 자리, 다가가는 곳, 끝 그림의 구도, 결과 글씨 밑의 안개.
import { clamp, hypot, lerp } from "../../core/kit.js";
import { HANG } from "./cast.js";

/** 끝 그림이 빈자리에 다 안 들어갈 때 물러나는 한도 */
const FAR = 0.46;
/** 꼭 보여야 하는 여백(위, 아래. 아래는 글씨의 안개가 시작되는 만큼 더): 땅에 꽂힌 칼에서 나부끼는 목도리까지, 나를 벤 놈의 뿔에서 칼끝까지, 화살촉까지 */
const HERO_ROOM = [13, 10], KILLER_ROOM = [8, 17], LINE_ROOM = [6, 10];
const SCORE = 19; // 화면 위쪽에서 점수가 튀어 오르는 데까지. 쾅 찍히는 글씨는 그 밑에 앉는다

/** 점에서 선분까지의 거리. */
function off(x, y, q) {
  const dx = q.x1 - q.x0, dy = q.y1 - q.y0;
  const k = clamp(((x - q.x0) * dx + (y - q.y0) * dy) / (dx * dx + dy * dy || 1));
  return hypot(x - q.x0 - dx * k, y - q.y0 - dy * k);
}

/** 크기 size 의 글씨가 앉을 자리 [x, y]: 화면에서 가장 빈 곳. 비슷하게 비었으면 눈이 가 있는 획 e 에 가까운 쪽. old 는 아직 남은 글씨 */
export function seat(s, cam, e, size, old) {
  const hw = size * 0.85, hh = size * 0.7; // 글씨의 반폭·반높이
  const W = Math.max(0, s.w / 2 / cam.z - hw - 2), H = s.h / 2 / cam.z; // 화면 한가운데에서 글씨가 옮겨 다닐 수 있는 만큼
  const top = cam.y - H + SCORE / cam.z + hh, foot = cam.y + H - hh - 3, mid = [lerp(e.x0, e.x1, 0.5), lerp(e.y0, e.y1, 0.5)];
  let best = null, low = 1e9;
  for (let i = 0; i <= 80; i++) {
    const x = cam.x + W * ((i % 9) / 4 - 1), y = lerp(top, foot, Math.floor(i / 9) / 8);
    /** 반지름 r 짜리가 이 자리의 글씨에 얼마나 가리나 0..1 */
    const hid = (px, py, r) => clamp((hw + r - Math.abs(px - x)) / (r * 2)) * clamp((hh + r - Math.abs(py - y)) / (r * 2));
    let bad = hypot(x - mid[0], y - mid[1]) * 0.05 + hid(s.x, s.y, 7) * 8;
    for (let k = 0; k <= 8; k++) bad += hid(lerp(e.x0, e.x1, k / 8), lerp(e.y0, e.y1, k / 8), 5) * 0.9; // 방금 그은 획
    for (const f of s.foes) bad += hid(f.x, f.y - 1, 5) * (f.st === "raise" ? 4 : 1);
    for (const q of old) bad += hid(q.x, q.y, (q.size * 0.7) / cam.z) * 4;
    if (bad >= low) continue;
    low = bad;
    best = [x, y];
  }
  return best;
}

/** 정적 동안 다가가는 곳(가로나 세로 한 축). 획 a → b 의 가운데쯤이되, 검객(b)이 화면 끝에 섰으면 그 끝을 붙박아 몸이 밀려나지 않게 한다. */
export const pivot = (a, b, size) => (b < 18 ? 0 : b > size - 18 ? size : lerp(a, b, 0.6));

/** 화면의 넓은 쪽(-1 왼, 1 오른). 쓰러지면 목도리와 삿갓이 그리로 날린다. */
export const inward = (s, x) => (x < s.w / 2 ? 1 : -1);
/** 마지막 장면(죽음 e 의 검객과 나를 벤 놈, 그었어야 할 획 show)에서 꼭 보여야 하는 세로 구간 [위, 아래] */
function scene(e, show) {
  const line = show ? [show.y0, show.y1] : [e.y];
  return [
    Math.min(e.y - HERO_ROOM[0], e.fy - KILLER_ROOM[0], Math.min(...line) - LINE_ROOM[0]),
    Math.max(e.y + HERO_ROOM[1], e.fy + KILLER_ROOM[1], Math.max(...line) + LINE_ROOM[1]),
  ];
}
/** 나를 벤 칼을 늘어뜨릴 손 k(1 앞손, -1 뒷손)와 각도 lay: "이렇게" 점선 show 에 덜 묻히는 손으로, 화면 끝에 가까울수록 곧추 세워서 */
export function hang(s, e, face, show) {
  const room = (k) => (face * k > 0 ? s.w - e.fx : e.fx); // 그 손 쪽에서 화면 끝까지
  const gap = (k) => (room(k) < 10 ? 0 : show ? off(e.fx + face * k * 9, e.fy + 3, show) : 99);
  const k = gap(1) < 7 && gap(-1) > gap(1) ? -1 : 1;
  return { k, lay: lerp(2.95, HANG, clamp((room(k) - 11) / 7)) };
}
/** 결과 글씨를 앉힐 쪽. 장면이 위쪽이면 아래로. */
export function sideOf(s, e, show) {
  const [y0, y1] = scene(e, show);
  return (y0 + y1) / 2 < s.h * 0.55 ? "bottom" : "top";
}
/**
 * 끝 그림의 구도. 마지막 장면이 결과 글씨가 비워 준 자리 free = { y, h } 에 들어오게 밀거나 물러난다.
 * → { z 배율, oy 세로로 민 거리, (sx,sy) 낙관 자리 }
 */
export function framing(s, e, show, free) {
  const [y0, y1] = scene(e, show), low = free.y === 0; // low: 글씨가 아래에 있다
  const z = clamp(free.h / (y1 - y0), FAR, 1);
  // 글씨에 걸리는 만큼만 밀어 올린다(내린다). 그래도 모자라면 검객 쪽을 살린다
  const oy = low
    ? Math.max(-y0 * z, Math.min(0, free.h - y1 * z))
    : Math.min(s.h - y1 * z, Math.max(s.h * (1 - z), free.y - y0 * z));
  // 낙관은 오른쪽 구석에. 거기가 검객과 나부끼는 목도리, 나를 벤 놈의 칼, 점선, 가장 짙은 획(최고의 한 획)과 겹치면 왼쪽
  const spot = (x) => ({ sx: x, sy: ((low ? Math.max(11, free.h * 0.26) : s.h - 14) - oy) / z });
  const scarf = { x0: e.x, y0: e.y - 4, x1: e.x + inward(s, e.x) * 26, y1: e.y - 4 };
  const killer = { x0: e.fx, y0: e.fy, x1: e.fx, y1: e.fy + 5 };
  const room = ({ sx, sy }) => Math.min(...[scarf, killer, show, s.best].map((q) => (q ? off(sx, sy, q) : 99)));
  const r = spot(s.w - 15), l = spot(15);
  return { z, oy, ...(room(r) > 17 || room(r) > room(l) ? r : l) };
}

/**
 * 결과 글씨 밑에 까는 안개. 껍데기가 이 값을 그러데이션의 색 자리에 그대로 끼워 넣으므로 단계를 나눠 줄 수 있다:
 * 한 줄 글씨 뒤는 짙게, 그 아래는 그림이 비치게.
 */
export function mist(place) {
  const c = (alpha, at) => `rgba(244,243,238,${alpha}) ${at}`;
  return place === "top"
    ? [c(0.68, "0%"), c(0.68, "54%"), c(0.84, "84%"), c(0.84, "")].join(", ")
    : [c(0.84, "16%"), c(0.68, "")].join(", ");
}
