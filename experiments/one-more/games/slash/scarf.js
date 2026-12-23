// 긴 주홍 목도리. 마디를 이은 줄(위치 기반 물리)이라 돌진하면 길게 끌리고, 멈추면 바람에 나부낀다.
import { clamp, hypot, lerp, noise1 } from "../../core/kit.js";
import { RED } from "./ink.js";

export class Scarf {
  /** n 마디, 길이 len, 폭 wide(단위 좌표). drag 가 크면 덜 출렁인다 */
  constructor(n, len, wide, seed = 0, drag = 2.6) {
    this.n = n;
    this.seg = len / (n - 1);
    this.wide = wide;
    this.seed = seed;
    this.drag = drag;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.pull = 1;
    this.time = seed * 9;
    this.L = new Float32Array(n * 4);
  }
  place(x, y, dir) {
    for (let i = 0; i < this.n; i++) {
      this.x[i] = x + dir * i * this.seg * 0.9;
      this.y[i] = y + i * 0.12;
      this.vx[i] = this.vy[i] = 0;
    }
    this.pull = 1;
  }
  /** 돌진: (x0,y0)에서 (x1,y1)로 순간이동한 자리에 길게 늘어진다. */
  whip(x0, y0, x1, y1) {
    const L = hypot(x1 - x0, y1 - y0) || 1;
    const ux = (x1 - x0) / L;
    const uy = (y1 - y0) / L;
    const all = this.seg * (this.n - 1);
    const far = clamp(L * 0.96, all * 0.9, all * 3.4);
    this.pull = far / all;
    for (let i = 0; i < this.n; i++) {
      const k = i / (this.n - 1), d = k * far, w = Math.sin(k * 9 + this.seed * 2) * 1.5 * k;
      this.x[i] = x1 - ux * d - uy * w;
      this.y[i] = y1 - uy * d + ux * w;
      this.vx[i] = ux * 30 * k;
      this.vy[i] = uy * 30 * k;
    }
  }
  /** (ax,ay) 매듭 자리, (wx,wy) 바람. */
  step(dt, ax, ay, wx, wy) {
    if (dt <= 0) return;
    this.time += dt;
    this.pull = lerp(1, this.pull, Math.exp(-7 * dt));
    const { x, y, vx, vy, n } = this;
    const k = Math.exp(-this.drag * dt);
    const seg = this.seg * this.pull;
    const ox = x.slice();
    const oy = y.slice();
    for (let i = 1; i < n; i++) {
      const t = this.time * 7.5 - i * 0.62;
      const gust = 1 + 0.5 * noise1(this.time * 1.3, this.seed);
      const dx = x[i] - x[i - 1];
      const dy = y[i] - y[i - 1];
      const d = hypot(dx, dy) || 1;
      const f = Math.sin(t) * 46 * (0.35 + i / n);
      vx[i] = (vx[i] + (wx * gust - (dy / d) * f) * dt) * k;
      vy[i] = (vy[i] + (wy * gust + (dx / d) * f + 16) * dt) * k;
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
    }
    x[0] = ax;
    y[0] = ay;
    for (let it = 0; it < 5; it++)
      for (let i = 1; i < n; i++) {
        const dx = x[i] - x[i - 1];
        const dy = y[i] - y[i - 1];
        const d = hypot(dx, dy) || 0.001;
        const m = d > seg ? (d - seg) / d : d < seg * 0.7 ? ((d - seg * 0.7) / d) * 0.4 : 0;
        const a = i === 1 ? 0 : 0.5;
        if (!m) continue;
        x[i - 1] += dx * m * a;
        y[i - 1] += dy * m * a;
        x[i] -= dx * m * (1 - a);
        y[i] -= dy * m * (1 - a);
      }
    for (let i = 1; i < n; i++) {
      vx[i] = clamp((x[i] - ox[i]) / dt, -260, 260);
      vy[i] = clamp((y[i] - oy[i]) / dt, -260, 260);
    }
  }
  /** 바람 불기: (px,py) 둘레의 마디를 (fx,fy) 로 민다(포인터가 지나갈 때). */
  blow(px, py, fx, fy, r) {
    for (let i = 1; i < this.n; i++) {
      const d = hypot(this.x[i] - px, this.y[i] - py);
      if (d < r) {
        const k = 1 - d / r;
        this.vx[i] += fx * k;
        this.vy[i] += fy * k;
      }
    }
  }
  draw(g, color = RED) {
    const { x, y, n, L } = this, thin = 1 / Math.sqrt(Math.max(1, this.pull));
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      const dx = x[b] - x[a];
      const dy = y[b] - y[a];
      const d = hypot(dx, dy) || 1;
      const k = i / (n - 1);
      const w =
        this.wide *
        0.5 *
        thin *
        (0.62 + 0.75 * Math.sin(Math.min(1, k * 1.25) * 2.2)) *
        (0.86 + 0.24 * Math.sin(this.time * 5 - i * 0.9));
      L[i * 4] = x[i] - (dy / d) * w;
      L[i * 4 + 1] = y[i] + (dx / d) * w;
      L[i * 4 + 2] = x[i] + (dy / d) * w;
      L[i * 4 + 3] = y[i] - (dx / d) * w;
    }
    g.moveTo(L[0], L[1]);
    for (let i = 1; i < n - 1; i++)
      g.quadraticCurveTo(L[i * 4], L[i * 4 + 1], (L[i * 4] + L[i * 4 + 4]) / 2, (L[i * 4 + 1] + L[i * 4 + 5]) / 2);
    const e = (n - 1) * 4, ex = x[n - 1] - x[n - 2], ey = y[n - 1] - y[n - 2]; // 끝은 찢긴 듯 두 갈래
    g.lineTo(L[e] + ex * 0.9, L[e + 1] + ey * 0.9);
    g.lineTo(x[n - 1] - ex * 0.5, y[n - 1] - ey * 0.5);
    g.lineTo(L[e + 2] + ex * 0.4, L[e + 3] + ey * 0.4);
    for (let i = n - 2; i > 0; i--)
      g.quadraticCurveTo(
        L[i * 4 + 2], L[i * 4 + 3], (L[i * 4 + 2] + L[i * 4 - 2]) / 2, (L[i * 4 + 3] + L[i * 4 - 1]) / 2,
      );
    g.lineTo(L[2], L[3]);
    g.closePath();
    g.fill();
  }
}
