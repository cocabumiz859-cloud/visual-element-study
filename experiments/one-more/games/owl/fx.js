// 세계 좌표(쥐 키 = 1)에 떠 있는 입자와 꼬리불. 판화 느낌이 나게 흐림 없이 납작한 두세 색으로만 그린다.
import { petal } from "./flower.js";
import { R, clamp } from "../../core/kit.js";

const { sin, cos, max, min, abs, PI } = Math;
const TAU = PI * 2;

// ---- 불꽃
/** 불꽃 혀 하나를 경로에 보탠다. 밑동 (x,y), 폭 w, 높이 h, bend 끝이 휘는 정도(-1..1) */
function tongue(g, x, y, w, h, bend) {
  const tipX = x + bend * h * 0.45,
    tipY = y - h;
  g.moveTo(x - w * 0.5, y);
  g.bezierCurveTo(x - w * 0.72, y - h * 0.36, x - w * 0.08 + bend * w * 0.5, y - h * 0.5, tipX, tipY);
  g.bezierCurveTo(x + w * 0.2 + bend * w * 0.8, y - h * 0.62, x + w * 0.72, y - h * 0.32, x + w * 0.5, y);
  g.bezierCurveTo(x + w * 0.36, y + w * 0.44, x - w * 0.36, y + w * 0.44, x - w * 0.5, y);
  g.closePath();
}
/** 칸이 쌓일수록 붉은 불 → 노란 불 → 흰 불. 마지막 칸은 무궁화 빛깔로 탄다. [겉, 가운데, 속] */
const FIRE = [
  ["#e8452a", "#ff8a35", "#ffd27a"],
  ["#e8452a", "#ff8a35", "#ffd27a"],
  ["#ee4f26", "#ff9c38", "#ffe08c"],
  ["#f25a22", "#ffb042", "#ffeca8"],
  ["#f66a24", "#ffc24c", "#fff4c4"],
  ["#fb7a2a", "#ffd25c", "#fffbe0"],
  ["#ff8c36", "#ffe070", "#ffffff"],
  ["#ff9a4a", "#ffe88c", "#ffffff"],
  ["#fb7c62", "#ffd9a0", "#ffffff"],
  ["#ee5577", "#ffb3ac", "#ffffff"],
  ["#d9306f", "#ff86b6", "#fff4f8"],
];
export const fireColors = (n) => FIRE[clamp(n, 0, FIRE.length - 1)];

/** 꼬리 끝에 붙은 불. pts = 꼬리 마디의 화면 자리, n 칸, hot: 방금 붙었을 때 1 → 0 */
export function drawFire(g, pts, n, hot, t) {
  if (n <= 0 && hot <= 0.01) return;
  const C = fireColors(n),
    tip = pts.length - 1,
    count = min(tip - 1, 2 + n);
  const size = (0.075 + 0.02 * n) * (1 + hot * 1.1),
    WIDE = [1, 0.62, 0.32],
    REACH = [1, 0.8, 0.45];
  g.lineCap = g.lineJoin = "round";
  for (let layer = 0; layer < 3; layer++) {
    const reach = max(1, count * REACH[layer]);
    g.fillStyle = g.strokeStyle = C[layer];
    g.lineWidth = size * pts[tip][2] * WIDE[layer] * 0.8; // 꼬리를 감싼 불의 몸통
    g.beginPath();
    g.moveTo(pts[tip][0], pts[tip][1]);
    for (let i = 1; i < reach; i++) g.lineTo(pts[tip - i][0], pts[tip - i][1]);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < reach; i++) {
      // 그 위로 날름거리는 혀
      const q = pts[tip - i],
        u = i / count,
        s = q[2] * size * WIDE[layer] * (1.15 - u * 0.7);
      const flick = 0.72 + 0.34 * abs(sin(t * 13 + i * 2.4)) + 0.2 * sin(t * 31 + i * 1.3);
      tongue(g, q[0], q[1], s, s * 2.5 * flick, 0.6 * sin(t * 11 + i * 1.9));
    }
    g.fill();
  }
}

// ---- 입자 그리기. (p.X, p.Y) 화면 자리, k 나이 0..1, s 화면 크기
let CLOUD = null;
/** 울퉁불퉁한 먼지구름 세 모양 */
function clouds() {
  return [0, 1, 2].map((k) => {
    const c = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + k,
        d = 0.52 + 0.12 * sin(i * 2.3 + k * 2),
        r = 0.42 + 0.16 * cos(i * 1.7 + k);
      c.moveTo(cos(a) * d * 1.15 + r, sin(a) * d * 0.8);
      c.arc(cos(a) * d * 1.15, sin(a) * d * 0.8, r, 0, TAU);
    }
    c.moveTo(0.6, 0);
    c.arc(0, 0, 0.6, 0, TAU);
    return c;
  });
}
/** 구름 한 덩이, 반지름 r. 아래는 그늘, 위는 볕 */
function billow(g, p, r, shade, sun) {
  if (r < 0.6) return;
  const c = CLOUD[floor3(p.w)];
  g.scale(r, r);
  g.fillStyle = shade;
  g.fill(c);
  g.translate(0.08, -0.2);
  g.scale(0.8, 0.7);
  g.fillStyle = sun;
  g.fill(c);
}
const DRAW = {
  /** 흙먼지: 훅 부풀며 옅어진다 */
  puff(g, p, k, s, fx) {
    g.globalAlpha = 0.95 * (1 - k ** 1.7);
    billow(g, p, min(p.cap, s * (0.4 + 0.85 * k ** 0.45)), ...fx.soil);
  },
  /** 꺼진 불의 연기: 뭉게뭉게 솟다가 오그라든다 */
  smoke(g, p, k, s) {
    billow(g, p, min(p.cap, s) * (k < 0.3 ? 0.5 + (0.5 * k) / 0.3 : 1 - ((k - 0.3) / 0.7) ** 2), p.color2, p.color);
  },
  clod(g, p, k, s) {
    s = min(s, p.cap);
    g.fillStyle = p.color;
    g.beginPath();
    g.moveTo(-s, -s * 0.4);
    g.lineTo(-s * 0.1, -s * 0.9);
    g.lineTo(s, -s * 0.2);
    g.lineTo(s * 0.4, s * 0.8);
    g.lineTo(-s * 0.7, s * 0.6);
    g.fill();
  },
  /** 날아가는 불똥 한 조각 */
  flame(g, p, k, s) {
    s = min(s, p.cap) * (1 - k) ** 0.7;
    if (s < 0.5) return;
    g.fillStyle = p.color;
    g.beginPath();
    tongue(g, 0, 0, s, s * 2.1, p.bend);
    g.fill();
    if (s < 5) return;
    g.fillStyle = p.color2;
    g.beginPath();
    tongue(g, 0, 0, s * 0.5, s * 1.1, p.bend);
    g.fill();
  },
  /** 땀방울 */
  drop(g, p, k, s) {
    g.fillStyle = p.color;
    g.beginPath();
    g.moveTo(0, -s * 1.5);
    g.bezierCurveTo(s * 0.4, -s * 0.6, s * 0.8, 0, s * 0.6, s * 0.5);
    g.bezierCurveTo(s * 0.4, s, -s * 0.4, s, -s * 0.6, s * 0.5);
    g.bezierCurveTo(-s * 0.8, 0, -s * 0.4, -s * 0.6, 0, -s * 1.5);
    g.fill();
  },
  petal(g, p, k, s) {
    g.scale(1, 0.35 + 0.65 * abs(sin(p.age * 5 + p.w)));
    if (k > 0.8) g.globalAlpha = (1 - k) * 5;
    petal(g, min(s * 1.6, p.cap), p.color);
  },
  feather(g, p, k, s) {
    g.rotate(sin(p.age * 3 + p.w) * 0.7);
    if (k > 0.85) g.globalAlpha = (1 - k) / 0.15;
    g.fillStyle = p.color;
    g.beginPath();
    g.moveTo(0, s * 2.2);
    g.bezierCurveTo(-s * 1.1, s, -s * 0.9, -s * 1.4, s * 0.2, -s * 2.3);
    g.bezierCurveTo(s * 0.9, -s * 1.2, s * 0.8, s, 0, s * 2.2);
    g.fill();
    g.strokeStyle = p.color2;
    g.lineWidth = max(0.8, s * 0.14);
    g.beginPath();
    g.moveTo(-s * 0.05, s * 3);
    g.quadraticCurveTo(-s * 0.2, 0, s * 0.15, -s * 1.9);
    for (const y of [-1.1, -0.3, 0.5]) {
      g.moveTo(-s * 0.08, s * (y + 0.4));
      g.lineTo(-s * 0.55, s * y);
      g.moveTo(-s * 0.05, s * (y + 0.4));
      g.lineTo(s * 0.5, s * y);
    }
    g.stroke();
  },
  /** 땅을 훑고 퍼지는 고리의 반쪽(half 0 = 뒤, 1 = 앞) */
  ring(g, p, k, s) {
    const r = s * (0.15 + 0.85 * (1 - (1 - k) ** 3)),
      w = s * 0.12 * (1 - k) ** 2.2;
    if (w < 0.6) return;
    g.strokeStyle = k < 0.25 ? p.color2 : p.color;
    g.lineWidth = w;
    g.beginPath();
    const lap = p.half * 0.14 * PI; // 앞쪽이 옆구리까지 살짝 감싸야 이음매가 안 보인다
    g.ellipse(0, 0, r, r * 0.27, 0, (1 + p.half) * PI - lap, (2 + p.half) * PI + lap);
    g.stroke();
  },
};
const floor3 = (w) => Math.floor(w * 10) % 3;
const STRETCH = 0.32; // 발자국 불길의 밑동이 카메라 쪽으로 늘어지는 길이(세계 단위)

export class Fx {
  constructor(most = 420) {
    CLOUD ??= clouds();
    this.most = most;
    this.a = [];
    this.free = [];
    this.soil = ["#7a4a34", "#d98f5a"]; // 흙먼지의 그늘색, 볕색. 매 프레임 바깥에서 정한다
  }
  clear() {
    while (this.a.length) this.free.push(this.a.pop());
  }
  /** n 개를 만들고 init(p, i) 로 채운다. 위치·속도는 세계 단위, cap 은 화면에서의 최대 크기(px) */
  emit(kind, n, init) {
    for (let i = 0; i < n && this.a.length < this.most; i++) {
      const p = this.free.pop() ?? {};
      Object.assign(p, {
        kind,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        size: 0.08,
        grav: 0,
        drag: 0,
        rot: 0,
        vr: 0,
        bend: 0,
        w: R(6),
        alpha: 1,
        color: "#fff",
        color2: "#fff",
        cap: 60,
        X: 0,
        Y: 0,
      });
      init(p, i);
      this.a.push(p);
    }
  }
  step(dt) {
    const a = this.a;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.free.push(p);
        a[i] = a[a.length - 1];
        a.pop();
        continue;
      }
      p.vy -= p.grav * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.vr * dt;
      if (p.y < 0.02) {
        // 땅에 닿으면 튀거나 멎는다
        p.y = 0.02;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
        p.vr *= 0.5;
      }
    }
  }
  /** 발자국을 따라 땅에 붙은 불길(lick). 낱장마다 칠하면 딱지를 쌓은 것 같다. 한 겹씩 한꺼번에 칠해 타오르는 한 줄기로 잇는다. */
  #trail(g, cam) {
    const L = [];
    for (const p of this.a) {
      if (p.kind !== "lick") continue;
      const a = cam(p.x, p.y, p.z),
        b = cam(p.x, p.y, p.z - STRETCH); // 지나온 쪽(카메라 쪽)으로 늘어진 밑동
      if (!(a[2] > 0) || !(b[2] > 0)) continue;
      const w = (k) => min(p.size * k, p.cap) * (1 - (p.age / p.life) ** 1.6);
      L.push({ a, b, wa: w(a[2]), wb: w(b[2]), f: sin(p.age * 34 + p.w * 9), p });
    }
    for (const [color, m] of [
      ["color", 1],
      ["color1", 0.66],
      ["color2", 0.34],
    ]) {
      if (!L.length) return;
      g.fillStyle = L.at(-1).p[color];
      g.beginPath();
      for (const { a, b, wa, wb, f } of L) {
        const s = wa * m;
        if (wa < 1) continue;
        g.moveTo(a[0] - s * 0.45, a[1]);
        g.lineTo(a[0] + s * 0.45, a[1]);
        g.lineTo(b[0] + wb * 0.45 * m, b[1]);
        g.lineTo(b[0] - wb * 0.45 * m, b[1]);
        g.closePath();
        tongue(g, a[0] - s * 0.35, a[1], s * 0.9, s * (1.7 + 0.7 * f), -0.5);
        tongue(g, a[0] + s * 0.35, a[1], s * 0.9, s * (1.7 - 0.7 * f), 0.5);
      }
      g.fill();
    }
  }
  /** near=true 면 쥐보다 카메라 쪽의 것만, false 면 쥐 너머의 것만. z0 = 쥐의 세계 위치 */
  draw(g, cam, z0, near) {
    if (near) this.#trail(g, cam);
    for (const p of this.a) {
      if (p.z < z0 !== near || p.kind === "lick") continue;
      const q = cam(p.x, p.y, p.z);
      if (!(q[2] > 0) || q[2] > 1600) continue;
      g.save();
      g.translate(q[0], q[1]);
      if (p.rot) g.rotate(p.rot);
      DRAW[p.kind](g, p, p.age / p.life, p.size * q[2], this);
      g.restore();
    }
  }
}
