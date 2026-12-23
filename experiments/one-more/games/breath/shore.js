// 물 밖과 수면: 제주 바다의 하늘과 오름, 검은 주상절리, 출렁이는 물결, 테왁, 갈매기.
import { TAU, clamp, lerp, damp, Spring } from "../../core/kit.js";
import { seeded } from "../../core/dsp.js";
import { bake, fits, put, column } from "./paint.js";
import { TOP, water, rgb } from "./sea.js";

const X0 = -27,
  DX = 0.16,
  N = 338;
export const ORANGE = "#ff6a2b";

export class Shore {
  constructor() {
    this.h = new Float32Array(N);
    this.v = new Float32Array(N);
    this.t = 0;
    this.tewak = { x: 0.75, tilt: new Spring(0, 60, 5), dip: new Spring(0, 90, 6) };
    this.gulls = [];
    this.flock(0);
  }
  /** 하늘은 화면 크기에, 바위는 1m=q 픽셀에 맞춰 굽는다. 해상도만 내려갔다면 이미 구운 것을 줄여 쓴다. */
  bake(W, H, ppm, dpr) {
    const q = ppm * dpr;
    if (W !== this.W || H !== this.H || dpr > this.dpr) {
      this.W = W;
      this.H = H;
      this.dpr = dpr;
      this.sky = paintSky(W * 1.24, H * 0.8, Math.min(1.5, dpr) * 0.85, ppm);
    }
    if (fits(this.q, q)) return;
    this.q = q;
    this.rocks = [3, 8, 14].map((k) => paintStack(k, q * 0.85));
  }
  calm() {
    this.h.fill(0);
    this.v.fill(0);
  }
  /** 수면의 높이(m, 아래가 +) */
  y(x) {
    const i = (x - X0) / DX,
      a = clamp(Math.floor(i), 0, N - 2),
      k = clamp(i - a),
      t = this.t;
    return (
      TOP -
      lerp(this.h[a], this.h[a + 1], k) -
      0.05 * Math.sin(x * 0.8 + t * 1.1) -
      0.032 * Math.sin(x * 1.9 - t * 1.7) -
      0.014 * Math.sin(x * 4.3 + t * 2.9)
    );
  }
  slope(x) {
    return Math.atan2(this.y(x + 0.2) - this.y(x - 0.2), 0.4);
  }
  /** x 자리를 누르거나(+) 솟구치게(-) 한다. */
  push(x, power, wide = 0.4) {
    for (let i = 0; i < N; i++) {
      const d = (X0 + i * DX - x) / wide;
      if (d > -3 && d < 3) this.v[i] -= power * Math.exp(-d * d) * (1 - d * d * 0.5);
    }
  }
  /** herX = 테왁이 뒤따라갈 자리, pull = 따라가는 세기. 물 위에 나와 있으면 손으로 끌어당기므로 빠르다. */
  step(dt, herX, pull) {
    this.t += dt;
    const n = Math.max(1, Math.ceil(dt * 120)),
      h = dt / n,
      H = this.h,
      V = this.v;
    for (let q = 0; q < n; q++) {
      for (let i = 1; i < N - 1; i++) V[i] += ((H[i - 1] + H[i + 1] - 2 * H[i]) * 950 - H[i] * 9 - V[i] * 1.5) * h;
      for (let i = 1; i < N - 1; i++) H[i] = clamp(H[i] + V[i] * h, -1.1, 1.3);
    }
    const T = this.tewak;
    T.x = damp(T.x, herX, pull, dt);
    T.tilt.t = this.slope(T.x);
    T.tilt.step(dt);
    T.dip.step(dt);
    for (const g of this.gulls) {
      g.t += dt;
      g.x += g.vx * dt;
      g.y += Math.sin(g.t * 0.8 + g.p) * 0.12 * dt + g.vy * dt;
      g.vy = damp(g.vy, 0, 0.7, dt);
      g.f += dt * (g.rush > 0 ? 17 : 5.5 + 3 * Math.sin(g.t * 0.6 + g.p));
      g.rush -= dt;
    }
  }
  /** 갈매기 떼. rush=1 이면 놀라 날아오른다. */
  flock(rush, x = 0) {
    if (!rush) {
      this.gulls = [
        [-2.3, -3.2, 0.34],
        [1.5, -4.2, 0.26],
        [6, -3.4, 0.3],
        [-7, -4.4, -0.3],
      ].map(([a, b, v], i) => ({ x: a, y: b, vx: v, vy: 0, t: i * 2, p: i * 1.7, f: i, rush: 0, z: 0.8 + (i % 2) * 0.25 }));
      return;
    }
    this.gulls = Array.from({ length: 7 }, (_, i) => {
      const d = i % 2 ? 1 : -1,
        k = i / 7;
      return {
        x: x + d * (0.7 + k * 2.4),
        y: TOP - 0.7 - k * 1.1,
        vx: d * (0.7 + k * 1.1),
        vy: -1.9 - k * 1.3,
        t: i,
        p: i * 1.3,
        f: i * 0.9,
        rush: 1.6,
        z: 0.72 + (i % 3) * 0.2,
      };
    });
  }

  /** 물결선 위쪽을 잘라 하늘을 그린다(화면 좌표). */
  above(g, cam, W, H) {
    const sx = (x) => W / 2 + (x - cam.x) * cam.ppm,
      sy = (y) => H / 2 + (y - cam.y) * cam.ppm,
      line = sy(TOP);
    if (line < -cam.ppm * 1.4) return false;
    g.save();
    this.#line(g, cam, W, H, 0);
    g.lineTo(W + 40, -60);
    g.lineTo(-40, -60);
    g.closePath();
    g.clip();
    const S = this.sky,
      par = clamp(cam.x / 20, -1, 1) * W * 0.11;
    g.fillStyle = "#c3e6e0";
    g.fillRect(-40, -60, W + 80, line + 60);
    g.drawImage(S.c, W / 2 - S.w / 2 - par, line - S.h + 2, S.w, S.h);
    g.restore();
    return true;
  }
  /** 물 위쪽만 그려지게 자른다(화면 좌표). 부르는 쪽이 save/restore 한다. */
  clipAir(g, cam, W, H, off = 0) {
    this.#line(g, cam, W, H, off);
    g.lineTo(W + 40, -900);
    g.lineTo(-40, -900);
    g.closePath();
    g.clip();
  }
  #line(g, cam, W, H, off) {
    const st = 6,
      u = 1 / cam.ppm;
    g.beginPath();
    for (let x = -42; x <= W + 42; x += st) {
      const y = H / 2 + (this.y(cam.x + (x - W / 2) * u) + off - cam.y) * cam.ppm;
      x === -42 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
  }
  /** 물가의 검은 기둥 바위. 수면이 안 보이는 동안 자리를 잡아 두어, 어디로 올라오든 그림의 양옆을 받친다. */
  frame(x, hw) {
    const near = hw < 5 ? hw + 0.75 : hw * 0.62;
    this.stand = [x - near, x + near + 0.35, x - near - 4.6, x + near + 5.2, x - near - 10, x + near + 11];
  }
  rocksIn(g, cam) {
    this.stand.forEach((x, i) => {
      if (Math.abs(x - cam.x) < cam.hw + 3.4) put(g, this.rocks[(i * 2 + 1) % 3], x, TOP, 1, i % 2 ? 1 : -1);
    });
  }
  drawGulls(g) {
    for (const b of this.gulls) {
      const f = Math.sin(b.f),
        z = b.z * 0.62,
        d = b.vx < 0 ? -1 : 1;
      g.save();
      g.translate(b.x, b.y);
      g.scale(z * d, z);
      g.lineJoin = g.lineCap = "round";
      for (const s of [-1, 1]) {
        const w = s < 0 ? 0.92 : 1,
          tx = s * 0.95 * w,
          ty = -0.34 * f + 0.02,
          mx = s * 0.42 * w,
          my = -0.3 - 0.2 * f;
        g.fillStyle = s < 0 ? "#dbe9e6" : "#ffffff";
        g.beginPath();
        g.moveTo(s * 0.03, -0.05);
        g.quadraticCurveTo(mx, my, tx, ty);
        g.quadraticCurveTo(mx * 0.95, my + 0.19, s * 0.03, 0.1);
        g.fill();
        g.fillStyle = "#38565c";
        g.beginPath();
        g.moveTo(tx, ty);
        g.quadraticCurveTo(tx - s * 0.12, ty - 0.085, tx - s * 0.23, ty - 0.085);
        g.lineTo(tx - s * 0.2, ty - 0.005);
        g.fill();
      }
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.ellipse(0.04, 0.03, 0.25, 0.085, 0.08, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(0.27, 0, 0.07, 0, TAU);
      g.fill();
      g.fillStyle = "#e9b36a";
      g.beginPath();
      g.moveTo(0.33, -0.015);
      g.lineTo(0.43, 0.025);
      g.lineTo(0.33, 0.035);
      g.fill();
      g.restore();
    }
  }
  drawTewak(g) {
    const T = this.tewak;
    g.save();
    g.translate(T.x, this.y(T.x) + T.dip.x * 0.2);
    g.rotate(T.tilt.x * 0.8);
    tewak(g);
    g.restore();
  }
  /** 몸 앞을 지나는 얇은 물막과 하얀 물결선(화면 좌표) */
  front(g, cam, W, H) {
    const line = H / 2 + (TOP - cam.y) * cam.ppm;
    if (line < -cam.ppm * 1.5 || line > H + cam.ppm * 1.5) return;
    const p = cam.ppm;
    this.#line(g, cam, W, H, 0);
    g.lineTo(W + 42, line + p * 1.1);
    g.lineTo(-42, line + p * 1.1);
    g.closePath();
    const f = g.createLinearGradient(0, line - p * 0.2, 0, line + p * 1.1);
    f.addColorStop(0, "rgba(150,226,214,.62)");
    f.addColorStop(0.35, "rgba(72,184,180,.26)");
    f.addColorStop(1, "rgba(40,160,164,0)");
    g.fillStyle = f;
    g.fill();
    g.lineCap = "round";
    for (const [o, w, c] of [
      [0.1, 0.05, "rgba(255,255,255,.25)"],
      [0.0, 0.055, "rgba(255,255,255,.95)"],
    ]) {
      this.#line(g, cam, W, H, o);
      g.strokeStyle = c;
      g.lineWidth = w * p;
      g.stroke();
    }
  }
}

/** 테왁: 그물로 감싼 주황 부표. 원점이 수면, 1 = 1m */
export function tewak(g) {
  const f = g.createLinearGradient(0, -0.42, 0, 0.3);
  f.addColorStop(0, "#ffa063");
  f.addColorStop(0.4, ORANGE);
  f.addColorStop(1, "#b43a14");
  g.fillStyle = f;
  g.beginPath();
  g.ellipse(0, -0.09, 0.42, 0.34, 0, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(255,240,226,.85)";
  g.lineWidth = 0.028;
  g.beginPath();
  for (const k of [-0.62, 0, 0.62]) {
    g.moveTo(k * 0.16, -0.42);
    g.quadraticCurveTo(k * 0.78, -0.12, k * 0.3, 0.24);
  }
  g.moveTo(-0.415, -0.06);
  g.quadraticCurveTo(0, 0.09, 0.415, -0.06);
  g.moveTo(-0.31, -0.31);
  g.quadraticCurveTo(0, -0.2, 0.31, -0.31);
  g.stroke();
  g.fillStyle = "#2a3b3f";
  g.beginPath();
  g.ellipse(0, -0.44, 0.07, 0.045, 0, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.6)";
  g.beginPath();
  g.ellipse(-0.17, -0.26, 0.1, 0.045, -0.5, 0, TAU);
  g.fill();
}

// ---- 하늘: 옥빛 하늘, 한라산과 오름, 성산일출봉
function paintSky(W, H, q, ppm) {
  return bake(W, H, q, 0, 0, (g) => {
    const r = seeded(9),
      hz = H - ppm * 0.62,
      u = ppm; // hz: 먼 수평선
    let f = g.createLinearGradient(0, 0, 0, hz);
    f.addColorStop(0, "#9fd8d4");
    f.addColorStop(0.5, "#cdeae2");
    f.addColorStop(1, "#f4f8ec");
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
    const sx = W * 0.3,
      sy = hz - u * 3.0;
    f = g.createRadialGradient(sx, sy, 0, sx, sy, u * 4);
    f.addColorStop(0, "rgba(255,255,248,.95)");
    f.addColorStop(0.12, "rgba(255,255,246,.9)");
    f.addColorStop(0.16, "rgba(255,255,244,.4)");
    f.addColorStop(1, "rgba(255,255,244,0)");
    g.fillStyle = f;
    g.fillRect(0, 0, W, hz);
    // 길게 누운 구름
    for (let i = 0; i < 16; i++) {
      const x = r() * W,
        y = hz - u * (0.9 + r() * 5.6),
        w = u * (0.9 + r() * 2.6);
      g.fillStyle = `rgba(255,255,255,${0.16 + r() * 0.26})`;
      for (let k = 0; k < 5; k++) {
        g.beginPath();
        g.ellipse(x + (r() - 0.5) * w, y + (r() - 0.5) * u * 0.16, w * (0.2 + r() * 0.36), u * (0.05 + r() * 0.1), 0, 0, TAU);
        g.fill();
      }
    }
    const hill = (pts, col) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(pts[0][0], hz + 2);
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = pts[i],
          [c, d] = pts[i + 1];
        g.quadraticCurveTo(a, hz - b, (a + c) / 2, hz - (b + d) / 2);
      }
      const e = pts[pts.length - 1];
      g.lineTo(e[0], hz - e[1]);
      g.lineTo(e[0], hz + 2);
      g.fill();
    };
    const c = W / 2;
    hill(
      [
        [c - u * 9, 0],
        [c - u * 5, u * 0.35],
        [c - u * 2.2, u * 1.15],
        [c - u * 1.3, u * 1.42],
        [c - u * 0.7, u * 1.36],
        [c + u * 0.6, u * 0.8],
        [c + u * 3.4, u * 0.3],
        [c + u * 8, 0],
      ],
      "#b9dbd3",
    );
    for (const [x, w, h] of [
      [-4.6, 1.5, 0.5],
      [-2.9, 1.2, 0.42],
      [-1.4, 0.9, 0.3],
      [4.6, 1.6, 0.5],
      [6.4, 1.3, 0.62],
    ])
      hill(
        [
          [c + u * (x - w), 0],
          [c + u * (x - w * 0.35), u * h],
          [c + u * (x + w * 0.2), u * h * 0.96],
          [c + u * (x + w), 0],
          [c + u * (x + w + 0.1), 0],
        ],
        "#97c5bd",
      );
    // 성산일출봉: 왕관처럼 깎아지른 봉우리
    const ix = c + u * 1.75,
      S = (x, y) => [ix + x * u, hz - y * u];
    g.fillStyle = "#6fa9a4";
    g.beginPath();
    [
      [-1.15, 0],
      [-1.0, 0.16],
      [-0.82, 0.72],
      [-0.7, 0.86],
      [-0.55, 0.82],
      [-0.42, 0.93],
      [-0.22, 0.88],
      [-0.05, 0.97],
      [0.16, 0.9],
      [0.34, 0.94],
      [0.5, 0.82],
      [0.62, 0.84],
      [0.76, 0.56],
      [1.1, 0.24],
      [1.7, 0.12],
      [2.3, 0],
    ].forEach((p, i) => (i ? g.lineTo(...S(...p)) : g.moveTo(...S(...p))));
    g.fill();
    g.fillStyle = "rgba(40,96,98,.45)";
    for (const [a, b, w] of [
      [-0.7, 0.8, 0.09],
      [-0.46, 0.84, 0.07],
      [-0.2, 0.82, 0.12],
      [0.1, 0.86, 0.08],
      [0.36, 0.84, 0.1],
      [0.58, 0.72, 0.07],
    ]) {
      g.beginPath();
      g.moveTo(...S(a, b));
      g.lineTo(...S(a + w, b - 0.03));
      g.lineTo(...S(a + w * 0.4, 0.06));
      g.lineTo(...S(a - w * 0.3, 0.05));
      g.fill();
    }
    // 먼 바다와 윤슬
    f = g.createLinearGradient(0, hz, 0, H);
    f.addColorStop(0, "#8fcdc6");
    f.addColorStop(1, "#3ba7a6");
    g.fillStyle = f;
    g.fillRect(0, hz, W, H - hz + 2);
    for (let i = 0; i < 170; i++) {
      const k = r(),
        y = hz + 2 + k * k * (H - hz),
        x = r() * W;
      g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.55 * Math.exp(-(((x - sx) / (u * 2.2)) ** 2))})`;
      g.fillRect(x, y, u * (0.06 + k * 0.34) * (0.5 + r()), Math.max(1, u * 0.018 * (1 + k)));
    }
  });
}
/** 물 위로 솟은 주상절리 무리. 원점이 수면이고, 물에 잠긴 아래쪽은 물빛으로 사라진다. */
function paintStack(seed, q) {
  const r = seeded(seed),
    w = 0.62,
    n = 6;
  return bake(n * w + 1.2, 8.4, q, (n * w) / 2 - 0.2, 3.4, (g) => {
    const C = [];
    for (let i = 0; i < n; i++) C.push([(i - n / 2 + 0.9) * w, -(0.25 + 2.1 * (i / (n - 1)) ** 1.5 * (0.75 + r() * 0.5))]); // 바깥으로 갈수록 높다
    for (let i = 1; i < n; i++) if (r() < 0.7) column(g, C[i][0] - w * 0.5, C[i][1] - 0.15 - r() * 0.3, w * 1.05, 9, -1, 0.6, r);
    for (const [x, y] of C.sort((a, b) => a[1] - b[1])) column(g, x, y, w * (0.98 + r() * 0.1), 9, -1, 1, r);
    // 물에 잠긴 부분은 물빛을 입고 흐려진다
    g.globalCompositeOperation = "source-atop";
    let f = g.createLinearGradient(0, -0.05, 0, 3.2);
    f.addColorStop(0, rgb(water(1.4), 0.5));
    f.addColorStop(1, rgb(water(4), 0.85));
    g.fillStyle = f;
    g.fillRect(-4, 0, 9, 6);
    g.globalCompositeOperation = "destination-out";
    f = g.createLinearGradient(0, 0.6, 0, 4.6);
    f.addColorStop(0, "rgba(0,0,0,0)");
    f.addColorStop(1, "#000");
    g.fillStyle = f;
    g.fillRect(-4, 0.6, 9, 6);
  });
}
