// 속도를 눈에 보이게: 세계에 박힌 점들을 셔터가 열린 시간만큼 선으로 늘인다.
// 서 있으면 자갈, 달리면 화살 같은 줄이 된다.
import { css, mix, dice } from "./paint.js";
import { clamp } from "../../core/kit.js";
import { FLARE } from "./palette.js";

const { max, min } = Math;
const PEBBLES = 46,
  STREAKS = 124;
const NEAREST = -3.4; // 카메라 쪽으로 여기까지 흐른다

export class Speed {
  constructor() {
    const r = dice(41),
      dot = () => ({ x: r(-1, 1), y: r(), z: r(), size: r(0.5, 1.3), k: r() });
    this.pebbles = Array.from({ length: PEBBLES }, dot);
    this.streaks = Array.from({ length: STREAKS }, dot);
  }
  /** 길이 span 의 띠를 끝없이 되풀이하는 점 하나 → 선의 양 끝(화면). len = 번진 길이(세계 단위) */
  #flow(cam, o, span, x, y, len) {
    const z = span - ((cam.z + o.z * span * 7) % span) + NEAREST,
      a = cam.project(x, y, max(z, 0.4 - cam.D));
    return a[2] < 0 ? null : [a, cam.project(x, y, z + len)];
  }
  #line(g, a, b, w) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  }
  /** 흙길의 자갈. pace = 1초에 지나가는 세계 거리 */
  ground(g, cam, p, pace, lit) {
    const len = min(6, pace * 0.034),
      dark = css(lit > 0.5 ? mix(FLARE.soilNear, FLARE.shade, 0.3) : mix(p.soilNear, "#0a0705", 0.45), 0.75),
      pale = css(lit > 0.5 ? "#ffffff" : mix(p.soilFar, p.tip, 0.25), 0.75);
    g.lineCap = "round";
    for (const o of this.pebbles) {
      const q = this.#flow(cam, o, 13, o.x * 0.46, 0, len);
      if (!q) continue;
      const w = q[0][2] * 0.026 * o.size;
      q[0][0] -= w * 0.5; // 멈춰 있을 때도 납작한 돌로 보이게
      q[1][0] += w * 0.5;
      g.strokeStyle = o.k > 0.5 ? pale : dark;
      this.#line(g, q[0], q[1], max(0.7, w * 0.62));
    }
  }
  /** 양옆으로 찢어지는 풀잎과 바람: 소실점을 향한 바늘. a = 진하기 0..1. 불이 밀어 올린 만큼(cam.over) 길고 굵어진다 */
  sides(g, cam, p, pace, a, wide) {
    const { over } = cam,
      len = min(16, pace * 0.11) * (1 + 0.6 * over),
      fat = 1 + 0.9 * over,
      inks = [css(mix(p.tip, p.disc, 0.35), 0.8 * a), css(mix(p.grassB, "#04100e", 0.3), 0.85 * a), css(p.disc, (0.36 + 0.3 * over) * a)];
    inks.forEach((ink, kind) => {
      g.fillStyle = ink;
      g.beginPath();
      this.streaks.forEach((o, i) => {
        if ((i % 5 === 0 ? 2 : o.k > 0.4 ? 0 : 1) !== kind) return;
        const air = kind === 2,
          side = o.x < 0 ? -1 : 1,
          x = side * ((air ? 1.1 : 0.62) + o.x * o.x * wide),
          y = air ? 1 + o.y * 2.6 : o.y * o.y * 0.9;
        const q = this.#flow(cam, o, 21, x, y, len);
        if (q) needle(g, q[0], q[1], clamp(q[0][2] * (air ? 0.006 : 0.013) * o.size * fat, 0.7, 9 * fat));
      });
      g.fill();
    });
  }
}
/** 가까운 쪽 끝 a, 먼 쪽 끝 b, 가장 굵은 곳의 반폭 w */
function needle(g, a, b, w) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.hypot(dx, dy) || 1,
    nx = (-dy / d) * w,
    ny = (dx / d) * w,
    mx = a[0] + dx * 0.22,
    my = a[1] + dy * 0.22;
  g.moveTo(a[0], a[1]);
  g.lineTo(mx + nx, my + ny);
  g.lineTo(b[0], b[1]);
  g.lineTo(mx - nx, my - ny);
  g.closePath();
}
