// 하늘: 노을 → 밤 → 아침. 큰 해(달), 구름, 기러기, 먼 산, 그리고 부엉이가 앉은 언덕과 그루터기.
import { css, mix, dice, hash } from "./paint.js";
import { clamp, lerp, TAU } from "../../core/kit.js";
import { FLARE } from "./palette.js";

const { sin, cos, max, min, abs } = Math;
const DARK = "#0b1f1d",
  DIM = 0.84; //  부엉이가 눈을 뜨면 하늘은 이 색 쪽으로 이만큼 어두워진다
const SUNK = 0.42; //                   해 중심이 지평선 위로 반지름의 몇 배에 떠 있나
/** 달의 바다(얼룩): x, y, 가로, 세로, 기울기. 반지름 = 1 */
const MARIA = [
  [-0.42, -0.34, 0.26, 0.17, 0.5],
  [-0.3, -0.62, 0.07, 0.16, -0.35],
  [-0.16, -0.6, 0.06, 0.16, 0.1],
  [0.05, -0.12, 0.2, 0.26, 0.3],
  [0.44, 0.24, 0.24, 0.12, -0.5],
  [0.5, -0.44, 0.1, 0.08, 0],
  [-0.62, 0.22, 0.12, 0.08, 0.4],
];
/** 기러기 떼: 맨 앞에서부터의 자리 */
const GEESE = [
  [0, 0],
  [-1, 0.5],
  [-1.05, -0.42],
  [-2.05, 1],
  [-2.1, -0.9],
  [-3.1, 1.45],
  [-3.2, -1.35],
];

export class Sky {
  constructor() {
    this.t = 0;
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.R = min(0.33 * W, 0.28 * H); // 해 반지름
    const r = dice(77),
      wide = W > H;
    this.far = this.#ridge(H * 0.12, wide ? 11 : 6, 3);
    this.mid = this.#ridge(H * 0.07, wide ? 16 : 8, 9);
    this.stars = Array.from({ length: wide ? 110 : 70 }, () => ({
      x: r(0, W),
      y: r(0, 1) * r(0.3, 1),
      s: r(0.7, 2),
      p: r(0, 6),
    }));
    this.clouds = Array.from({ length: 6 }, () => ({
      x: r(0, 1),
      y: r(0.08, 0.95),
      w: r(0.35, 0.8),
      h: r(0.012, 0.024),
      v: r(0.004, 0.012),
    }));
  }
  /** 산등성이 한 줄(지평선이 y = 0) */
  #ridge(amp, n, seed) {
    const { W, H } = this,
      r = dice(seed),
      p = new Path2D(),
      at = (i) => (-0.1 + (i / n) * 1.2) * W;
    let y = 0;
    p.moveTo(at(0), 0.3 * H);
    for (let i = 0; i <= n; i++) {
      const x = at(i),
        next = -amp * r(0.25, 1) * (0.55 + 0.9 * abs(x / W - 0.5));
      if (i) p.quadraticCurveTo(x - (0.6 * W) / n, min(y, next) - amp * r(0, 0.18), x, next);
      else p.lineTo(x, next);
      y = next;
    }
    p.lineTo(at(n), 0.3 * H);
    p.closePath();
    return p;
  }
  /** 해(달) 중심의 높이 */
  discY(hor, zoom) {
    return hor - this.R * zoom * SUNK;
  }

  /** o: { hor 지평선, zoom 하늘 배율, r 시각(0~10), lit 0..1 부엉이 눈빛 } */
  draw(g, p, { hor, zoom, r, lit }) {
    const { W, H } = this,
      R = this.R * zoom,
      cx = W / 2,
      cy = this.discY(hor, zoom),
      dim = (c) => css(mix(c, DARK, lit * DIM));
    const q = g.createLinearGradient(0, 0, 0, hor);
    q.addColorStop(0, dim(p.skyT));
    q.addColorStop(0.45, dim(p.skyM));
    q.addColorStop(1, dim(p.skyB));
    g.fillStyle = q;
    g.fillRect(-40, -60, W + 80, hor + 80);
    this.#stars(g, p, hor, clamp((r - 2.4) / 1.4) * clamp((9 - r) / 1.2));
    const wide = R * 2.5,
      halo = g.createRadialGradient(cx, cy, R * 0.7, cx, cy, wide),
      air = 1 - lit * 0.8;
    halo.addColorStop(0, css(p.glow, 0.75 * air));
    halo.addColorStop(0.35, css(p.glow, 0.28 * air));
    halo.addColorStop(1, css(p.glow, 0));
    g.fillStyle = halo;
    g.fillRect(cx - wide, cy - wide, wide * 2, hor + 20 - (cy - wide));
    // 해는 두 라운드 동안 지고, 달은 셋째부터 떠서 여덟째에 지고, 마지막에 아침 해가 뜬다(값은 반지름의 몇 배만큼 가라앉았나)
    const sun = r < 3 ? clamp((r - 0.6) / 1.9) * 1.55 : clamp((10 - r) / 0.9) * 1.6;
    const moon = r < 5 ? clamp((4.2 - r) / 1.8) * 1.7 : clamp((r - 7.6) / 1.5) * 1.7;
    if (sun < 1.5) this.#disc(g, cx, cy + sun * R, R, dim(p.disc));
    if (moon < 1.6) this.#disc(g, cx, cy + moon * R, R, dim(p.disc), dim(mix(p.disc, p.glow, 0.32)));
    this.#clouds(g, css(mix(p.cloud, DARK, lit * DIM), 0.62), hor);
    this.#geese(g, css(mix(p.mid, DARK, lit)), hor, clamp((3 - r) / 1.2) + clamp((r - 9.4) * 2));
    g.save();
    g.translate(W / 2, hor + 2);
    g.scale(lerp(1, zoom, 0.6), zoom);
    g.translate(-W / 2, 0);
    g.fillStyle = dim(p.far);
    g.fill(this.far);
    g.fillStyle = dim(p.mid);
    g.fill(this.mid);
    g.restore();
  }
  #stars(g, p, hor, night) {
    if (night <= 0.02) return;
    g.fillStyle = css(p.disc);
    for (const s of this.stars) {
      g.globalAlpha = max(0, night * (0.45 + 0.4 * sin(this.t * 1.7 + s.p)));
      g.fillRect(s.x, s.y * hor, s.s, s.s);
    }
    g.globalAlpha = 1;
  }
  #disc(g, x, y, R, color, stain) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    if (!stain) return;
    g.fillStyle = stain;
    g.beginPath();
    for (const [a, b, w, h, t] of MARIA) {
      g.moveTo(x + (a + w * cos(t)) * R, y + (b + w * sin(t)) * R);
      g.ellipse(x + a * R, y + b * R, w * R, h * R, t, 0, TAU);
    }
    g.fill();
  }
  #clouds(g, color, hor) {
    const { W, H } = this;
    g.fillStyle = color;
    for (const c of this.clouds) {
      const w = c.w * max(W, H * 0.6),
        x = ((c.x + this.t * c.v) % 1.5) * (W + w) - w * 0.75,
        y = hor * (0.18 + c.y * 0.74),
        h = c.h * H;
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + w * 0.2, y - h * 1.5, x + w * 0.42, y - h * 0.4, x + w * 0.56, y - h * 1.3);
      g.bezierCurveTo(x + w * 0.72, y - h * 1.6, x + w * 0.9, y - h * 0.3, x + w, y);
      g.bezierCurveTo(x + w * 0.7, y + h * 0.7, x + w * 0.3, y + h * 0.5, x, y);
      g.fill();
    }
  }
  /** 노을과 아침 하늘을 건너는 기러기 */
  #geese(g, color, hor, a) {
    if (a <= 0.02) return;
    const { W, H } = this,
      s = H * 0.0125,
      x0 = (((this.t * 0.045 + 0.1) % 1.6) - 0.2) * (W + s * 10),
      y0 = hor * 0.47;
    g.globalAlpha = min(1, a);
    g.strokeStyle = color;
    g.lineWidth = s * 0.26;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    GEESE.forEach(([i, j], n) => {
      const x = x0 + i * s * 2.1,
        y = y0 + j * s * 1.5 + sin(this.t * 1.3 + n) * s * 0.2 - x * 0.03,
        f = sin(this.t * 6 - n * 0.8) * 0.5;
      g.moveTo(x - s, y - s * f);
      g.quadraticCurveTo(x - s * 0.45, y - s * (0.3 + f * 0.6), x, y);
      g.quadraticCurveTo(x + s * 0.45, y - s * (0.3 + f * 0.6), x + s, y - s * f);
    });
    g.stroke();
    g.globalAlpha = 1;
  }

  /** 부엉이가 앉은 언덕과 그루터기. (x,y) 부엉이 발밑, k 부엉이 키. 언덕 꼭대기는 y + 0.2k */
  knoll(g, p, x, y, k, hor, lit) {
    const dark = "#060d0b",
      { W, H } = this,
      top = y + k * 0.2,
      foot = max(hor + H * 0.014, top + k * 0.06),
      w = max(k * 1.5, W * 0.3),
      rise = max(4, foot - top);
    const body = css(mix(p.knoll, dark, lit * 0.5)),
      edge = css(mix(mix(p.knoll, p.rim, 0.42), dark, lit * 0.4));
    const Y = (u) => top + rise * (1 - (1 - u * u) ** 1.6) * (1 + 0.04 * sin(u * 9)); // u = -1..1
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(x - w, foot + 4);
    for (let i = -20; i <= 20; i++) g.lineTo(x + (i / 20) * w, Y(i / 20));
    g.lineTo(x + w, foot + 4);
    g.fill();
    for (const front of [false, true]) {
      // 볕 받은 풀 끝 → 그 앞의 그늘진 풀
      g.fillStyle = front ? body : edge;
      g.beginPath();
      for (let i = -34; i <= 34; i++) {
        const u = i / 34.5,
          bx = x + u * w,
          h = max(4, k * (0.045 + 0.05 * hash(i))) * (front ? 0.78 : 1),
          b = w / 34;
        const bend = (hash(i + 90) - 0.5) * k * 0.05 + sin(this.t * 1.4 + i * 0.5) * k * 0.008;
        g.moveTo(bx - b, Y(u) + 2);
        g.lineTo(bx + bend, Y(u) - h);
        g.lineTo(bx + b, Y(u) + 2);
      }
      g.fill();
    }
    g.save();
    g.translate(x, y);
    g.scale(k / 100, k / 100);
    this.#stump(g, mix(mix(p.knoll, p.soilNear, 0.55), dark, 0.15 + lit * 0.4), mix(p.rim, FLARE.tip, lit));
    g.restore();
  }
  #stump(g, bark, rim) {
    g.fillStyle = css(bark);
    g.beginPath();
    g.moveTo(-24, 1);
    for (const [x, y] of [
      [-20, -2],
      [-12, 0.5],
      [-5, -1],
      [4, 0.6],
      [13, -1.4],
      [22, 0.5],
      [25, 3],
    ])
      g.lineTo(x, y);
    g.bezierCurveTo(23, 9, 25, 15, 32, 20);
    g.quadraticCurveTo(36, 23, 43, 25);
    g.lineTo(-42, 25);
    g.quadraticCurveTo(-34, 22, -30, 18);
    g.bezierCurveTo(-24, 13, -24.6, 8, -24, 1);
    g.fill();
    g.strokeStyle = css(mix(bark, rim, 0.32)); // 나무껍질 골
    g.lineWidth = 1.1;
    g.lineCap = "round";
    g.beginPath();
    for (const x of [-17, -9, 10, 18]) {
      g.moveTo(x, 3);
      g.quadraticCurveTo(x * 0.96, 12, x * 1.25, 21);
    }
    g.stroke();
    g.strokeStyle = css(rim); // 양옆의 볕
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(-27, 14);
    g.quadraticCurveTo(-24.4, 9, -23.6, 1.4);
    g.lineTo(-20, -1.4);
    g.lineTo(-13, 0.8);
    g.moveTo(27, 14);
    g.quadraticCurveTo(24.4, 9, 24.4, 3.4);
    g.lineTo(21.4, 1);
    g.lineTo(14, -0.8);
    g.stroke();
  }
}
