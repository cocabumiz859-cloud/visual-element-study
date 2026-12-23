// 물방울·물보라·반짝임. 모두 1 = 1m 좌표에서 움직인다.
import { Particles, TAU, R, ease, lerp, clamp } from "../../core/kit.js";
import { put } from "./paint.js";
import { len } from "./sim.js";
import { TOP } from "./sea.js";

const DRAG = 1.9; // 물방울이 받는 물의 저항
const G = 9.8;
const KNOTS = 10; // 물줄기 하나를 그리는 마디 수
const SLACK = 0.66; // 물줄기의 꼬리는 머리보다 이만큼 느리게 뿜긴다. 그래서 길게 늘어난다
const NECK = 0.78; // 꼬리(0)와 머리(1) 사이에서 가장 가는 자리. 여기가 끊어지면 머리가 물방울이 되어 날아간다
const LX = new Float64Array(KNOTS),
  LY = new Float64Array(KNOTS),
  RX = new Float64Array(KNOTS),
  RY = new Float64Array(KNOTS); // 물줄기의 두 가장자리. 매번 다시 쓴다

export class Juice {
  constructor() {
    this.under = new Particles(520);
    this.air = new Particles(420);
    this.mist = new Particles(60);
    this.foam = [];
    this.jets = [];
    this.art = null;
  }
  clear() {
    this.under.clear();
    this.air.clear();
    this.mist.clear();
    this.foam.length = this.jets.length = 0;
  }
  /** 물덩이나 물줄기가 아직 물 위에 있는가 */
  get rough() {
    return this.foam.length + this.jets.length > 0;
  }
  /** 물속 것과 물 밖 것을 따로 움직인다. surf(x) = 그 자리의 수면 높이 */
  step(dt, surf) {
    this.under.step(dt);
    this.air.step(dt);
    this.mist.step(dt);
    this.#foam(dt, surf);
    this.#fall(dt);
    for (const p of this.under.a)
      if (p.data === "bubble") {
        p.x += Math.sin(p.age * 9 + p.rot * 7) * dt * 0.35;
        if (p.y < surf(p.x) + 0.05) p.age = p.life;
      }
    for (const p of this.air.a) if (p.vy > 0 && p.y > surf(p.x) + 0.08) p.age = p.life;
  }
  // ---- 물속
  /** 물방울 n 개가 (vx,vy) 쪽으로 흩어지며 떠오른다. lift = 뜨는 힘, grow = 스러질 때까지 몇 배로 커지나 */
  bubbles(x, y, n, o = {}) {
    const A = this.art;
    this.under.emit(n, (p) => {
      const a = R(TAU),
        v = R(o.v ?? 1);
      p.x = x + Math.cos(a) * R(o.r ?? 0.15);
      p.y = y + Math.sin(a) * R(o.r ?? 0.15);
      p.vx = (o.vx ?? 0) + Math.cos(a) * v;
      p.vy = (o.vy ?? 0) + Math.sin(a) * v;
      p.grav = -(o.lift ?? 2.6);
      p.drag = DRAG;
      p.life = R(o.life ?? 1.6) * 0.6 + 0.35;
      p.rot = R(1);
      const z = R(1);
      p.size = (0.025 + z * z * z * 0.13) * (o.z ?? 1);
      p.end = p.size * (o.grow ?? 1.15);
      p.alpha = o.a ?? 0.9;
      p.fade = 2;
      p.data = "bubble";
      p.delay = R(o.spread ?? 0);
      p.kind = (g, q, k, s) => put(g, A.bubble, q.x, q.y, s);
    });
  }
  /** 오르막에서 함께 치솟는 물방울 하나. 발밑에서 올라와 몸의 양옆을 앞질러 가고, 얕아질수록 부푼다. */
  escort(x, y, vx, vy, z) {
    const side = R(1) < 0.5 ? -1 : 1,
      speed = -vy + R(0.4, 3.4);
    this.bubbles(x + side * R(0.15, 1.35), y + R(0.4, 3.4), 1, {
      vx: vx * 0.6,
      vy: -speed,
      v: 0.2,
      z,
      lift: speed * DRAG,
      grow: 1.7,
      life: 2.2,
    });
  }
  /** 담는 순간: 빛이 물속으로 번지고 알갱이가 튄다. z = 늘어난 돈의 크기(0..1) */
  pick(x, y, z, vx, vy) {
    this.#light("glow", x, y, 0.5 + z * 0.6, 1.0 + z * 2.4, 0.2 + z * 0.22, 0.42);
    this.#light("halo", x, y, 0.25, 1.3 + z * 4.4, 0.36 + z * 0.3, 0.14 + z * 0.14);
    this.under.emit(Math.round(5 + z * 22), (p) => {
      const a = R(TAU),
        v = (1.2 + R(2.6)) * (0.7 + z * 1.4);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(a) * v + vx * 0.5;
      p.vy = Math.sin(a) * v + vy * 0.5;
      p.drag = 3.2;
      p.grav = -0.5;
      p.life = 0.3 + R(0.5) + z * 0.3;
      p.size = 0.1 + R(0.13) + z * 0.1;
      p.end = 0;
      p.rot = R(3);
      p.vr = R(-5, 5);
      p.kind = (g, q, k, s) => put(g, this.art.spark, q.x, q.y, s, 1, q.rot);
    });
  }
  /** 큰 순간: 물속으로 빛의 테가 크게 번져 나간다. k = 크기 */
  bloom(x, y, k) {
    this.#light("glow", x, y, 1.6, 2.4 + 2.2 * k, 0.5, 0.3 + 0.12 * k);
    this.#light("halo", x, y, 1.8, 3.4 + 3.4 * k, 0.55, 0.45 + 0.2 * k);
  }
  /** 더해지는 빛 한 덩이가 from 에서 to 까지 커지며 사라진다. 몸 뒤에서 번져, 아무리 눈부셔도 검은 몸은 또렷하다. */
  #light(name, x, y, from, to, life, alpha) {
    this.mist.emit(1, (p) => {
      p.x = x;
      p.y = y;
      p.life = life;
      p.alpha = alpha;
      p.fade = 1;
      p.size = from;
      p.end = to;
      p.kind = (g, q, k) => {
        g.globalCompositeOperation = "lighter";
        put(g, this.art[name], q.x, q.y, lerp(q.size, q.end, ease.out3(k)));
        g.globalCompositeOperation = "source-over";
      };
    });
  }
  // ---- 물 밖
  /** 물보라. power 0..1. up=true 면 솟구칠 때(위로), 아니면 뛰어들 때(양옆으로) */
  splash(x, power, up) {
    // 물알갱이
    this.air.emit(Math.round(26 + power * 130), (p) => {
      const side = R(1) < 0.5 ? -1 : 1,
        big = R(1) ** 3,
        a = -Math.PI / 2 + side * (up ? 0.06 + R(1) ** 1.6 * 0.8 : 0.25 + R(0.8)),
        v = (2.4 + R(1) ** 0.8 * (up ? 8.2 : 4.4)) * (0.55 + power * 0.62);
      p.x = x + side * R(0.32);
      p.y = TOP - R(0.12);
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v;
      p.grav = 9.8;
      p.drag = 0.3 + R(0.5);
      p.life = 1.6 + R(0.6);
      p.size = (0.018 + big * 0.075) * (0.8 + power * 0.5);
      p.end = p.size * 0.6;
      p.color = R(1) < 0.7 ? "#ffffff" : "#bfe9e1";
      p.alpha = 0.95;
      p.fade = 4;
      if (big < 0.12) {
        p.kind = "streak";
        p.w = 0.7;
      } else p.kind = "dot";
    });
    // 뽀얀 물안개. 몸 뒤에서 피어올라 솟구치는 몸이 또렷하게 보인다
    this.mist.emit(Math.round(power * 20), (p) => {
      p.x = x + R(-0.4, 0.4);
      p.y = TOP - R(0.2);
      p.vx = R(-1.9, 1.9) * (0.6 + power);
      p.vy = -R(1, up ? 5.4 : 2.4) * (0.5 + power * 0.7);
      p.grav = 5;
      p.drag = 1.7;
      p.life = 0.5 + R(0.4) + power * 0.25;
      p.size = 0.22 + R(0.22) * (1 + power);
      p.end = p.size * 2.6;
      p.alpha = 0.42;
      p.fade = 0.8;
      p.kind = (g, q, k, s) => put(g, this.art.mist, q.x, q.y, s);
    });
  }
  /**
   * 하얗게 부서지는 물기둥. 크고 작은 물덩이가 겹쳐 한 덩어리로 솟았다가 알알이 흩어진다.
   * v = 가장 높이 솟는 속도(m/s), wide = 밑동의 폭(m), lean = 옆으로 벌어지는 정도
   */
  gush(x, v, wide, lean = 0.4) {
    const n = Math.round(30 + v * wide * 5);
    for (let i = 0; i < n; i++) {
      const u = R(-1, 1),
        k = R(1) ** 0.75,
        tall = v * (1 - 0.62 * Math.abs(u) ** 1.5) * (0.16 + 0.84 * k),
        front = i % 5 < 1; // k: 0 밑동의 큰 덩이 … 1 꼭대기의 작은 알
      this.foam.push({
        x: x + u * wide * 0.5,
        y: TOP + 0.1,
        vx: u * lean * tall + R(-0.5, 0.5),
        vy: -tall * (front ? 0.6 : 1),
        r: (0.05 + wide * 0.17 * (0.4 + R(1))) * (1.1 - 0.82 * k),
        age: 0,
        front,
      });
    }
  }
  /**
   * 수면이 찢기며 솟는 물줄기들. 왕관처럼 가운데는 높고 가장자리는 바깥으로 눕는다.
   * n = 줄기 수, v = 가장 높이 솟는 속도(m/s), wide = 밑동의 폭(m)
   */
  crown(x, n, v, wide) {
    for (let i = 0; i < n; i++) {
      const u = ((i + R(0.1, 0.9)) / n) * 2 - 1,
        front = i % 8 === 1, // 몸 앞의 것은 낮게. 얼굴을 가리지 않는다
        k = R(1), // 0 굵고 낮은 것 … 1 가늘고 높은 것
        tall = v * (1 - 0.42 * Math.abs(u) ** 1.3) * lerp(0.5, 1, k) * (front ? 0.5 : 1);
      this.jets.push({
        x: x + u * wide * 0.5,
        vx: u * tall * 0.55 + R(-1.1, 1.1),
        vy: tall,
        bend: R(-2.4, 2.4) + u * 1.2, // 꼬리로 갈수록 옆으로 휘는 정도(m/s)
        run: R(0.13, 0.25), // 뿜기는 시간(초)
        r: wide * lerp(0.095, 0.035, k) * R(0.8, 1.2),
        age: R(-0.05, 0),
        front,
      });
    }
  }
  #fall(dt) {
    const J = this.jets;
    for (let i = J.length - 1; i >= 0; i--) {
      const j = J[i];
      j.age += dt;
      if (j.age > (2 * j.vy) / G + 0.05) {
        J[i] = J[J.length - 1];
        J.pop();
      }
    }
  }
  /** 물줄기 하나의 테두리. 머리는 둥글고, 수면에서 떨어진 꼬리는 가늘다. 물덩이(ellipse)와 같은 쪽으로 돌려 그려야 겹친 자리가 비지 않는다. */
  #jet(g, j, grow, dy) {
    if (j.age <= 0) return;
    // 늘어난 줄기는 끊어지고, 꼬리는 머리로 빨려 들어가 물방울이 된다
    const loose = clamp((j.age - j.run) / 0.3),
      longest = lerp(3.4, j.r * 2, ease.out2(loose)), // 지금 늘어나 있을 수 있는 길이(m)
      spent = Math.min(j.age, j.run) * Math.min(1, longest / (j.vy * SLACK * j.age)),
      rooted = j.age < j.run ? 1 : Math.exp(-(j.age - j.run) * 14), // 아직 수면에 붙어 있는 정도
      thin = Math.exp(-j.age * 0.7),
      root = lerp(0.05, 1.5, rooted),
      neck = lerp(0.4 * Math.exp(-j.age * 2), 0.95, loose); // 목은 갈수록 가늘어지다가, 끊어지면 물방울의 어깨가 된다
    let hx = 0,
      hy = 0,
      px = 0,
      py = 0;
    for (let k = 0; k < KNOTS; k++) {
      const e = (spent * (KNOTS - 1 - k)) / (KNOTS - 1), // 꼬리부터 머리까지
        a = j.age - e,
        f = 1 - SLACK * (e / j.run),
        x = j.x + (j.vx * f + j.bend * (e / j.run)) * a,
        y = TOP + 0.08 + dy - (j.vy * f * a - (G / 2) * a * a);
      if (k === 0) {
        px = x;
        py = y + 0.01;
      }
      const m = len(x - px, y - py) || 1,
        u = k / (KNOTS - 1),
        w =
          j.r *
          grow *
          thin *
          (u < NECK ? lerp(root, neck, ease.smooth(u / NECK)) : lerp(neck, 1, ease.smooth((u - NECK) / (1 - NECK))));
      const nx = ((y - py) / m) * w,
        ny = (-(x - px) / m) * w;
      LX[k] = x + nx;
      LY[k] = y + ny;
      RX[k] = x - nx;
      RY[k] = y - ny;
      px = hx = x;
      py = hy = y;
    }
    const n = KNOTS - 1,
      a = Math.atan2(LY[n] - hy, LX[n] - hx);
    g.moveTo(LX[0], LY[0]);
    for (let k = 1; k < n; k++) g.quadraticCurveTo(LX[k], LY[k], (LX[k] + LX[k + 1]) / 2, (LY[k] + LY[k + 1]) / 2);
    g.lineTo(LX[n], LY[n]);
    g.arc(hx, hy, len(LX[n] - hx, LY[n] - hy), a, a + Math.PI);
    for (let k = n - 1; k > 0; k--) g.quadraticCurveTo(RX[k], RY[k], (RX[k] + RX[k - 1]) / 2, (RY[k] + RY[k - 1]) / 2);
    g.lineTo(RX[0], RY[0]);
    g.closePath();
  }
  #foam(dt, surf) {
    const F = this.foam;
    for (let i = F.length - 1; i >= 0; i--) {
      const p = F[i];
      p.age += dt;
      p.vy += 9.8 * dt;
      p.vx *= Math.exp(-0.6 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r *= Math.exp(-dt * (0.7 + p.age * 1.5));
      if (p.vy > 0 && p.y > surf(p.x) + p.r) {
        F[i] = F[F.length - 1];
        F.pop();
      }
    }
  }
  /** front=false 는 몸 뒤, true 는 몸 앞의 물덩이와 물줄기 */
  drawFoam(g, front) {
    for (const [grow, dy, color] of [
      [1.16, 0.05, "#a4dcd2"],
      [1, 0, "#dff3ee"],
      [0.82, -0.035, "#ffffff"],
    ]) {
      // 그늘, 물빛 도는 몸, 해를 받는 위쪽
      g.fillStyle = color;
      g.beginPath();
      for (const j of this.jets) if (j.front === front) this.#jet(g, j, grow, dy);
      for (const p of this.foam) {
        if (p.front !== front) continue;
        const v = len(p.vx, p.vy),
          a = Math.atan2(p.vy, p.vx),
          long = p.r * grow * (1 + v * 0.07),
          thin = (p.r * grow) / (1 + v * 0.035);
        g.moveTo(p.x + Math.cos(a) * long, p.y + dy + Math.sin(a) * long);
        g.ellipse(p.x, p.y + dy, long, thin, a, 0, TAU);
      }
      g.fill();
    }
  }
  /** 물 밖으로 나온 몸에서 떨어지는 물 */
  drip(x, y, vx, vy) {
    this.air.emit(1, (p) => {
      p.x = x + R(-0.2, 0.2);
      p.y = y + R(-0.5, 0.4);
      p.vx = vx * 0.5 + R(-0.5, 0.5);
      p.vy = vy * 0.6 + R(-0.4, 0.6);
      p.grav = 9.8;
      p.life = 0.9;
      p.size = 0.018 + R(0.028);
      p.end = p.size;
      p.kind = "streak";
      p.w = 1.1;
      p.color = "#ffffff";
    });
  }
}

/** 떠다니는 부유물: 깊이감과 속도감. 화면에 맞춰 되감기는 점들이라 개수가 늘 같다. */
export class Drift {
  constructor() {
    this.p = Array.from({ length: 96 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.35 + (i % 3) * 0.4,
      s: Math.random(),
      w: Math.random() * TAU,
    }));
  }
  draw(g, cam, W, H, t, vx, vy, a) {
    if (a <= 0.01) return;
    g.lineCap = "round";
    const M = 40,
      bw = W + M * 2,
      bh = H + M * 2;
    for (let L = 0; L < 3; L++) {
      const par = 0.35 + L * 0.4;
      g.beginPath();
      for (let i = L; i < this.p.length; i += 3) {
        const q = this.p[i],
          wx = q.x * bw + Math.sin(t * 0.5 + q.w) * 14 - cam.x * cam.ppm * par,
          wy = q.y * bh + Math.cos(t * 0.4 + q.w) * 10 - cam.y * cam.ppm * par - t * 5;
        const x = (((wx % bw) + bw) % bw) - M,
          y = (((wy % bh) + bh) % bh) - M;
        g.moveTo(x, y);
        g.lineTo(x + vx * par * cam.ppm * 0.022 + 0.01, y + vy * par * cam.ppm * 0.022 + 0.01);
      }
      g.strokeStyle = `rgba(214,244,236,${a * (0.3 + L * 0.22)})`;
      g.lineWidth = (0.9 + L * 0.75) * clamp(cam.ppm / 61, 0.8, 1.3);
      g.stroke();
    }
  }
}
