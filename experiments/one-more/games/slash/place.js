// 베기 — 어디에 놓을까: 쾅 찍히는 글씨의 자리, 끝 그림의 구도, 결과 글씨 밑의 안개.
import { clamp, hypot, lerp } from "../../core/kit.js";

/** 끝 그림에서 결과 글씨가 앉고 남는 빈 자리(화면 높이의 비율, 세로 화면·가로 화면)와, 장면이 거기 안 들어갈 때 물러나는 한도 */
const FRAME = { tall: 0.6, wide: 0.43, far: 0.6 };
/** 꼭 보여야 하는 여백(위, 아래): 땅에 꽂힌 칼에서 나부끼는 목도리까지, 화살촉까지 */
const HERO_ROOM = [13, 9], LINE_ROOM = [4, 5];

/** 점에서 선분까지의 거리. */
function off(x, y, q) {
  const dx = q.x1 - q.x0, dy = q.y1 - q.y0;
  const k = clamp(((x - q.x0) * dx + (y - q.y0) * dy) / (dx * dx + dy * dy || 1));
  return hypot(x - q.x0 - dx * k, y - q.y0 - dy * k);
}

/** 크기 size 의 글씨가 앉을 자리 [x, y]: 획 e 둘레에서 획과 적과 검객, 아직 남은 글씨 old 를 가장 덜 가리는 곳. a 는 획의 각도 */
export function seat(s, cam, e, a, size, old) {
  const hw = size, hh = size * 0.7, away = 8 + size * 0.75; // 글씨의 반폭·반높이, 획에서 떨어질 거리
  const W = s.w / 2 / cam.z, H = s.h / 2 / cam.z; // 지금 화면에 보이는 반폭·반높이
  const c = Math.cos(a), n = Math.sin(a);
  let best = null, low = 1e9;
  const weigh = (far, k, side) => {
    const x = clamp(lerp(e.x0, e.x1, k) - n * side * away * far, cam.x - W + hw + 2, cam.x + W - hw - 2);
    const y = clamp(lerp(e.y0, e.y1, k) + c * side * away * far, cam.y - H + 15 / cam.z + hh, cam.y + H - hh - 3);
    let bad = Math.abs(k - 0.5) + (far - 1) * 1.5; // 획 한가운데 가까이가 가장 좋다
    if (side * c > 0) bad += 0.3; // 되도록 위쪽
    bad += clamp(1 - Math.abs((y - e.y0) * c - (x - e.x0) * n) / away) * 6; // 화면 끝에 밀려 획 위로 올라앉으면
    if (Math.abs(s.x - x) < hw + 6 && Math.abs(s.y - y) < hh + 6) bad += 5; // 검객을 가리면
    for (const f of s.foes) if (Math.abs(f.x - x) < hw + 3 && Math.abs(f.y - y) < hh + 4) bad++; // 적을 가리면
    for (const q of old) if (Math.abs(q.x - x) < hw + q.size / cam.z && Math.abs(q.y - y) < hh + (q.size * 0.7) / cam.z) bad += 5; // 앞 글씨와 겹치면
    if (bad >= low) return;
    low = bad;
    best = [x, y];
  };
  for (const far of [1, 1.6, 2.3]) for (const k of [0.5, 0.2, 0.8]) for (const side of [-1, 1]) weigh(far, k, side);
  return best;
}

/**
 * 끝 그림의 구도. 마지막 장면(검객 e 와 놓친 획 show)이 결과 글씨에 가리지 않게 밀거나 물러난다.
 * → { place 결과 글씨의 자리, z 배율, oy 세로로 민 거리, (sx,sy) 낙관 자리 }
 */
export function framing(s, e, show) {
  const open = s.h * (s.w > s.h ? FRAME.wide : FRAME.tall); // 글씨가 앉고 남는 높이
  const line = show ? [show.y0, show.y1] : [e.y];
  const y0 = Math.min(e.y - HERO_ROOM[0], Math.min(...line) - LINE_ROOM[0]); // 꼭 보여야 하는 구간
  const y1 = Math.max(e.y + HERO_ROOM[1], Math.max(...line) + LINE_ROOM[1]);
  const low = (y0 + y1) / 2 < s.h * 0.55; // 장면이 위쪽이면 글씨는 아래로
  const z = clamp(open / (y1 - y0), FRAME.far, 1);
  // 글씨에 걸리는 만큼만 밀어 올린다(내린다). 그래도 모자라면 검객 쪽을 살린다
  const oy = low
    ? Math.max(-y0 * z, Math.min(0, open - y1 * z))
    : Math.min(s.h - y1 * z, Math.max(s.h * (1 - z), s.h - open - y0 * z));
  // 낙관은 오른쪽 구석에. 거기가 검객이나 점선, 가장 짙은 획(최고의 한 획)과 겹치면 왼쪽
  const spot = (x) => ({ sx: x, sy: ((low ? Math.max(11, open * 0.26) : s.h - 14) - oy) / z });
  const room = ({ sx, sy }) => Math.min(hypot(sx - e.x, sy - e.y), ...[show, s.best].map((q) => (q ? off(sx, sy, q) : 99)));
  const r = spot(s.w - 15), l = spot(15);
  return { place: low ? "bottom" : "top", z, oy, ...(room(r) > 17 || room(r) > room(l) ? r : l) };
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
