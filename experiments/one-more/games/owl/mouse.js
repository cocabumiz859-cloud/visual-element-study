// 등줄쥐. 관절을 3차원 점으로 두고 카메라로 비춰 그리는 종이 인형.
// 쥐 좌표: 발밑 (0,0,0), x 오른쪽, y 위, z 앞(부엉이 쪽). 정수리까지의 키 = 1.
import { bake, put, sym, css, mix, dice } from "./paint.js";
import { clamp, lerp, damp } from "../../core/kit.js";
import { putBloom } from "./flower.js";

const TAU = Math.PI * 2;
const { sin, cos, PI, hypot, max, min, abs } = Math;
const INK = "#14100e";

// ---- 미리 굽는 조각(단위: 키 = 100)
const TORSO = [
  [0, -50],
  [10, -50, 17, -46, 21, -36],
  [29, -22, 34, -8, 32, 6],
  [30, 19, 18, 27, 0, 27],
];
const SKULL = [
  [0, -23],
  [13, -23, 23, -17, 26, -5],
  [29, 8, 22, 21, 0, 22],
];

/** 짧은 털 획. at(i/n) → [x, y, 방향] */
function fur(g, n, at, len, color, w, r) {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const [x, y, a] = at(i / n);
    g.moveTo(x, y);
    g.lineTo(x + cos(a) * len * r(0.6, 1.2), y + sin(a) * len * r(0.6, 1.2));
  }
  g.stroke();
}
/** 위쪽 가장자리에만 남는 역광 */
function rim(g, path, color, w, dy, y0 = -50, y1 = 30) {
  const q = g.createLinearGradient(0, y0, 0, y1);
  q.addColorStop(0, css(color));
  q.addColorStop(0.55, css(color, 0.75));
  q.addColorStop(0.9, css(color, 0));
  g.save();
  path();
  g.clip();
  path();
  g.strokeStyle = q;
  g.lineWidth = w;
  g.translate(0, dy);
  g.stroke();
  g.restore();
}
const blob = (g, color, ...ovals) => {
  g.fillStyle = css(color);
  g.beginPath();
  for (const [x, y, a, b, rot = 0] of ovals) {
    g.moveTo(x + a * cos(rot), y + a * sin(rot));
    g.ellipse(x, y, a, b, rot, 0, TAU);
  }
  g.fill();
};

function paintTorso(g, p) {
  const r = dice(3),
    path = () => sym(g, TORSO);
  path();
  g.fillStyle = css(p.fur);
  g.fill();
  g.save();
  path();
  g.clip();
  blob(g, p.furLo, [0, 26, 40, 24], [-30, 4, 12, 34, 0.2], [30, 4, 12, 34, -0.2]);
  blob(g, p.furHi, [0, -34, 15, 13]);
  const down = (x) => PI / 2 - x * 0.012;
  fur(
    g,
    90,
    () => {
      const y = r(-44, 22),
        x = r(-1, 1) * (16 + (y + 44) * 0.22);
      return [x, y, down(x)];
    },
    6,
    css(p.furHi, 0.5),
    1.1,
    r,
  );
  fur(
    g,
    70,
    () => {
      const y = r(-30, 24),
        x = r(-1, 1) * (18 + (y + 44) * 0.2);
      return [x, y, down(x)];
    },
    6,
    css(p.furLo, 0.7),
    1.2,
    r,
  );
  g.fillStyle = css(p.stripe); // 등줄
  g.beginPath();
  g.moveTo(-3, -52);
  g.quadraticCurveTo(-5.4, -14, -2, 24);
  g.lineTo(2, 24);
  g.quadraticCurveTo(5.4, -14, 3, -52);
  g.fill();
  fur(
    g,
    34,
    (k) => [(k < 0.5 ? -1 : 1) * 3.6, -48 + (k % 0.5) * 140, PI / 2 + (k < 0.5 ? 0.35 : -0.35)],
    5,
    css(p.stripe),
    1.3,
    r,
  );
  g.restore();
  rim(g, path, p.rim, 3.4, 1.6);
}
function paintNape(g, p) {
  const r = dice(8),
    path = () => sym(g, SKULL);
  path();
  g.fillStyle = css(p.fur);
  g.fill();
  g.save();
  path();
  g.clip();
  blob(g, p.furLo, [0, 22, 32, 13]);
  blob(g, p.furHi, [0, -14, 17, 9]);
  fur(g, 60, () => [r(-22, 22), r(-20, 14), PI / 2 + r(-0.3, 0.3)], 5, css(p.furHi, 0.5), 1.1, r);
  fur(g, 40, () => [r(-24, 24), r(-10, 20), PI / 2 + r(-0.3, 0.3)], 5, css(p.furLo, 0.7), 1.2, r);
  g.fillStyle = css(p.stripe);
  g.beginPath();
  g.moveTo(0, -20);
  g.quadraticCurveTo(-4.6, 2, -3.2, 24);
  g.lineTo(3.2, 24);
  g.quadraticCurveTo(4.6, 2, 0, -20);
  g.fill();
  g.restore();
  rim(g, path, p.rim, 3.4, 1.8);
}
/** 앞 얼굴. 눈과 입은 표정마다 달라서 매번 그린다(mug). */
function paintFace(g, p) {
  const r = dice(6),
    path = () => sym(g, SKULL);
  path();
  g.fillStyle = css(p.fur);
  g.fill();
  g.save();
  path();
  g.clip();
  blob(g, p.furHi, [0, -17, 16, 7]);
  blob(g, p.belly, [-9, 13, 12, 11, 0.3], [9, 13, 12, 11, -0.3], [0, 6, 7, 9]);
  fur(g, 46, () => [r(-24, 24), r(-20, 2), PI / 2 + r(-0.4, 0.4)], 4.5, css(p.furLo, 0.55), 1.1, r);
  g.restore();
  rim(g, path, p.rim, 3.2, 1.8);
}
/** 귀: 붙은 자리가 (0,0), 위로 뻗은 나뭇잎꼴 */
function earPath(g, k = 1) {
  g.beginPath();
  g.moveTo(-5 * k, k);
  g.bezierCurveTo(-17 * k, -8 * k, -19 * k, -27 * k, -8 * k, -38 * k);
  g.bezierCurveTo(-3 * k, -43 * k, 4 * k, -43 * k, 8 * k, -38 * k);
  g.bezierCurveTo(18 * k, -28 * k, 16 * k, -8 * k, 5 * k, k);
  g.closePath();
}
/** 해를 등지면 속이 비치는 귀. 오른쪽 귀(torn)에는 뜯긴 자국이 있다: 한두 번 살아남은 쥐가 아니다. */
function paintEar(g, p, torn) {
  earPath(g);
  g.fillStyle = css(p.fur);
  g.fill();
  g.save();
  g.translate(0, -4);
  earPath(g, 0.76);
  const q = g.createRadialGradient(0, -20, 1, 0, -18, 20);
  q.addColorStop(0, css(p.earHi));
  q.addColorStop(0.7, css(p.ear));
  q.addColorStop(1, css(mix(p.ear, p.fur, 0.6)));
  g.fillStyle = q;
  g.fill();
  g.restore();
  g.strokeStyle = css(p.ear);
  g.lineWidth = 1;
  g.lineCap = "round";
  g.beginPath();
  for (const a of [-0.42, -0.08, 0.26]) {
    g.moveTo(0, -5);
    g.quadraticCurveTo(sin(a) * 8, -16, sin(a) * 18, -16 - cos(a) * 16);
  }
  g.stroke();
  rim(g, () => earPath(g), p.rim, 4.4, 1.8, -42, 6);
  if (!torn) return;
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.moveTo(19, -33);
  g.lineTo(6, -29);
  g.lineTo(18, -23);
  g.fill();
  g.globalCompositeOperation = "source-over";
}

// ---- 그때그때 그리는 모양
/** 두 원을 잇는 매끈한 덩어리. a, b = [x, y, 반지름] */
function hull(g, a, b) {
  const d = hypot(b[0] - a[0], b[1] - a[1]) || 1e-6,
    t = Math.atan2(b[1] - a[1], b[0] - a[0]),
    k = Math.acos(clamp((a[2] - b[2]) / d, -1, 1));
  g.beginPath();
  g.arc(a[0], a[1], a[2], t + k, t - k + TAU);
  g.arc(b[0], b[1], b[2], t - k, t + k);
  g.closePath();
}
/** 점들을 지나는 매끈한 띠. half(0..1) = 반폭(세계 단위), up = 살짝 위로 올려 볕 받는 쪽을 만든다 */
function ribbon(g, pts, half, up) {
  const L = [],
    R = [],
    n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[max(0, i - 1)],
      b = pts[min(n - 1, i + 1)],
      q = pts[i],
      d = hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    const w = half(i / (n - 1)) * q[2],
      nx = (-(b[1] - a[1]) / d) * w,
      ny = ((b[0] - a[0]) / d) * w,
      y = q[1] + up * q[2];
    L.push([q[0] + nx, y + ny]);
    R.push([q[0] - nx, y - ny]);
  }
  const run = (A) => {
    for (let i = 1; i < A.length - 1; i++)
      g.quadraticCurveTo(A[i][0], A[i][1], (A[i][0] + A[i + 1][0]) / 2, (A[i][1] + A[i + 1][1]) / 2);
    g.lineTo(...A.at(-1));
  };
  g.beginPath();
  g.moveTo(...L[0]);
  run(L);
  R.reverse();
  g.lineTo(...R[0]);
  run(R);
  g.closePath();
}

// ---- 자세
// py 엉덩이 높이, lean 앞으로 숙임, roll 옆으로 기울임, hy 고개(0 뒤통수 / PI 이쪽을 봄), hr 갸웃,
// ear 귀(0 쫑긋 ~ 1 뒤로 누움), sq 위아래로 늘어남, prop 꽃인 척(1).
// 손발은 쥐 좌표의 절대 위치 [x,y,z]. 왼쪽(hl, fl)만 적으면 오른쪽(hR, fR)은 대칭.
const HAND = [-0.3, 0.38, 0.08],
  FOOT = [-0.15, 0, 0];
const flip = ([x, y, z]) => [-x, y, z];
function pose(o) {
  const base = { py: 0.3, pz: 0, lean: 0, roll: 0, hp: 0, hy: 0, hr: 0, ear: 0.1, sq: 1, prop: 0, hl: HAND, fl: FOOT, ...o };
  return { ...base, hR: o.hR ?? flip(base.hl), fR: o.fR ?? flip(base.fl) };
}
export const POSE = {
  idle: pose({ hl: [-0.24, 0.4, 0.14] }),
  crouch: pose({ py: 0.24, lean: 0.5, hl: [-0.24, 0.16, 0.42], fl: [-0.18, 0, -0.12], ear: 0.3 }),
  slide: pose({
    py: 0.22,
    pz: -0.04,
    lean: -0.62,
    hp: -0.1,
    hl: [-0.52, 0.66, 0.1],
    hR: [0.56, 0.74, 0.02],
    fl: [-0.2, 0.05, 0.42],
    ear: -0.5,
  }),
  // 멈칫: 아슬아슬하게 멈춘 자세들
  tiptoe: pose({
    py: 0.4,
    pz: 0.1,
    lean: 0.42,
    roll: 0.1,
    hl: [-0.5, 0.86, -0.1],
    hR: [0.56, 0.7, -0.16],
    fl: [-0.05, 0, 0.1],
    fR: [0.24, 0.36, -0.36],
    ear: -0.2,
    hy: PI,
    hp: 0.1,
  }),
  crane: pose({
    py: 0.36,
    roll: -0.16,
    hl: [-0.52, 0.98, 0],
    hR: [0.5, 1.02, 0],
    fl: [-0.02, 0, 0],
    fR: [0.2, 0.3, 0.16],
    hy: PI,
    ear: 0,
  }),
  splits: pose({ py: 0.14, hl: [-0.5, 0.52, 0.05], fl: [-0.55, 0.02, 0.02], hy: PI, ear: 0.2 }),
  handstand: pose({
    py: 0.66,
    roll: PI,
    hr: PI * 0.2 + 0.12,
    hl: [0.27, 0.03, 0.05],
    fl: [0.12, 1.02, 0],
    fR: [-0.34, 0.9, -0.1],
    hy: PI,
    ear: 0.1,
  }),
  // 시치미: 일찍 멈춰서 여유 있는 자세들
  flower: pose({
    py: 0.35,
    roll: 0.05,
    hl: [-0.3, 0.5, -0.22],
    hy: PI,
    hr: 0.16,
    fl: [0, 0, 0],
    fR: [0.12, 0.2, -0.12],
    ear: 0.25,
    prop: 1,
  }),
  tree: pose({ py: 0.34, hl: [-0.34, 1.12, 0], fl: [-0.07, 0, 0], hy: PI }),
  statue: pose({ py: 0.33, roll: 0.08, hl: [-0.24, 0.3, 0], hR: [0.5, 0.94, 0.05], fl: [-0.12, 0, 0], hy: PI, hr: -0.1 }),
  sit: pose({ py: 0.17, lean: -0.1, hl: [-0.26, 0.12, -0.12], fl: [-0.24, 0.06, 0.34], hy: PI, ear: 0.2 }),
  // 들켰다
  panic: pose({ py: 0.46, lean: -0.1, hl: [-0.5, 0.98, -0.05], fl: [-0.36, 0.14, 0.05], hy: PI, ear: -0.3, sq: 1.1 }),
  // 새벽까지 살아남았다
  cheer: pose({ py: 0.38, hl: [-0.36, 1.14, 0], fl: [-0.2, 0, 0], ear: -0.1 }),
};
const KEYS = ["py", "pz", "lean", "roll", "hp", "hy", "hr", "ear", "sq", "prop"],
  VECS = ["hl", "hR", "fl", "fR"];
/** 자세를 고쳐 쓸 수 있게 베낀다. into 를 주면 그 자리에 덮어쓴다. */
export function copyPose(p, into = {}) {
  for (const k of KEYS) into[k] = p[k];
  for (const k of VECS) into[k] = [...p[k]];
  return into;
}

// ---- 꼬리의 기본 모양(엉덩이 기준). side 옆으로, up 위로, back 뒤(카메라 쪽)로, curl 끝이 말린 정도
const JOINTS = 12,
  LINK = 0.112;
export const TAIL = {
  rest: { side: 0.62, up: 0.62, back: 0.5, curl: 0.5, sway: 0.07, beat: 2.4, k: 70 }, //  서 있을 때: 옆으로 느긋한 물음표
  run: { side: 0.42, up: 0.46, back: 1.05, curl: 0, sway: 0.15, beat: 17, k: 260 }, //     달릴 때: 뒤로 쭉 뻗어 펄럭임
  brake: { side: 0.42, up: 1.1, back: 0.05, curl: 0.2, sway: 0.16, beat: 21, k: 120 }, // 멈출 때: 앞으로 쏠려 치솟음
  shock: { side: 0.86, up: 0.86, back: 0.3, curl: 0, sway: 0.012, beat: 60, k: 900 }, //  얼어붙음: 막대기처럼 뻣뻣
};

export class Mouse {
  constructor() {
    this.p = {};
    this.t = 0;
    this.rest();
    this.gx = 0; //        겁먹은 눈동자가 보는 쪽
    this.gy = -0.6;
    this.ghosts = []; //   안 보일 만큼 빠른 발의 잔상 [x, y, z, 진하기]
  }
  /** 용수철의 여운까지 지우고 가만히 등지고 선다. */
  rest() {
    copyPose(POSE.idle, this.p);
    this.v = Object.fromEntries(KEYS.map((k) => [k, 0]));
    this.tail = Array.from({ length: JOINTS }, (_, i) => ({ x: 0, y: 0.2, z: -0.24 - i * LINK, vx: 0, vy: 0, vz: 0 }));
    this.stepTail(0.7, TAIL.rest);
    this.face = "calm"; // calm | fear | joy
    this.eye = 1; //       0 이면 눈을 감음
  }
  /** px: 화면에서 쥐 키의 최대 픽셀. dark = 눈빛을 등졌을 때의 색. jobs 를 다 하고 commit() 하면 갈아입는다. */
  prep(p, dark, px) {
    const next = {},
      k = px / 100;
    const jobs = [() => (next.skin = this.#sprites(p, k))];
    if (this.darkPx !== px) jobs.push(() => ((next.dark = this.#sprites(dark, k)), (this.darkPx = px)));
    return { jobs, commit: () => Object.assign(this, next) };
  }
  #sprites(c, k) {
    const head = [-30, -27, 60, 52],
      ear = [-22, -45, 44, 50];
    return {
      c,
      torso: bake(-38, -54, 76, 84, k, (g) => paintTorso(g, c)),
      nape: bake(...head, k, (g) => paintNape(g, c)),
      front: bake(...head, k, (g) => paintFace(g, c)),
      ear: bake(...ear, k, (g) => paintEar(g, c, false)),
      torn: bake(...ear, k, (g) => paintEar(g, c, true)),
    };
  }

  // ---- 움직임
  /** 목표 자세로 용수철처럼 다가간다. k 가 크면 뻣뻣하고 c 가 작으면 출렁인다. */
  to(target, dt, k = 420, c = 26) {
    const n = max(1, Math.ceil(dt * 240)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      for (const q of KEYS) {
        this.v[q] += (-k * (this.p[q] - target[q]) - c * this.v[q]) * h;
        this.p[q] += this.v[q] * h;
      }
    }
    for (const q of VECS) for (let i = 0; i < 3; i++) this.p[q][i] = damp(this.p[q][i], target[q][i], k / 16, dt);
  }
  /** 꼬리: 기본 모양으로 끌려가되 끝으로 갈수록 늦게 따라온다. */
  stepTail(dt, shape, lean = 0) {
    const T = this.tail,
      hip = this.spine(-0.06),
      n = max(1, Math.ceil(dt * 180)),
      h = dt / n,
      wag = this.t * shape.beat;
    this.t += dt;
    for (let s = 0; s < n; s++) {
      T[0].x = hip[0];
      T[0].y = max(0.08, hip[1] - 0.12);
      T[0].z = hip[2] - 0.24;
      for (let i = 1; i < JOINTS; i++) {
        const q = T[i],
          u = i / (JOINTS - 1),
          stiff = shape.k * lerp(2.4, 0.7, u),
          soft = 2 * Math.sqrt(stiff) * 0.42;
        const x = T[0].x + shape.side * sin(u * (1.4 + shape.curl * 1.6)) + sin(wag - u * 4) * shape.sway * u + lean * u;
        const y = T[0].y + shape.up * u ** 1.5 + cos(wag * 0.7 - u * 3) * shape.sway * 0.35 * u,
          z = T[0].z - shape.back * sin(u * 1.35);
        q.vx += (stiff * (x - q.x) - soft * q.vx) * h;
        q.vy += (stiff * (y - q.y) - soft * q.vy) * h;
        q.vz += (stiff * (z - q.z) - soft * q.vz) * h;
        q.x += q.vx * h;
        q.y += q.vy * h;
        q.z += q.vz * h;
      }
      for (let i = 1; i < JOINTS; i++) {
        // 마디 길이는 늘 같게
        const a = T[i - 1],
          b = T[i],
          dx = b.x - a.x,
          dy = b.y - a.y,
          dz = b.z - a.z,
          k = LINK / (hypot(dx, dy, dz) || 1e-6);
        b.x = a.x + dx * k;
        b.y = max(0.03, a.y + dy * k);
        b.z = a.z + dz * k;
      }
    }
  }
  /** 엉덩이에서 척추를 따라 d 만큼 올라간 점 */
  spine(d) {
    const p = this.p,
      c = cos(p.lean);
    return [sin(p.roll) * c * d, p.py + cos(p.roll) * c * d, p.pz + sin(p.lean) * d];
  }
  headAt() {
    const p = this.p,
      a = this.spine(0.31),
      l = p.lean * 0.55 + p.hp,
      c = cos(l);
    return [a[0] + sin(p.roll * 0.8) * c * 0.21, a[1] + cos(p.roll * 0.8) * c * 0.21, a[2] + sin(l) * 0.21];
  }

  // ---- 그리기
  /**
   * cam(x,y,z) → [화면x, 화면y, 배율]. mode: "skin" | "dark" | 색 문자열(한 색 그림자). shake: 부들부들(세계 단위)
   * 부위마다 깊이를 매겨 먼 것부터 그린다.
   */
  draw(g, cam, mode = "skin", shake = 0) {
    const flat = mode !== "skin" && mode !== "dark",
      S = flat ? null : this[mode],
      p = this.p;
    const j = () => (shake ? (Math.random() - 0.5) * shake : 0),
      at = (v) => cam(v[0] + j(), v[1] + j(), v[2]);
    const facing = abs((((p.hy % TAU) + TAU) % TAU) - PI) <= PI / 2; // 얼굴이 이쪽을 보는가
    const k = {
      g,
      at,
      S,
      C: S?.c,
      mode,
      flat,
      facing,
      hip: this.spine(0),
      chest: this.spine(0.3),
      head: this.headAt(),
      rx: cos(p.roll),
      ry: -sin(p.roll),
    };
    const parts = [
      [(k.hip[2] + k.chest[2]) / 2, () => this.#torso(k)],
      [facing ? min(k.head[2], k.chest[2] - 0.16) : k.head[2], () => this.#head(k)],
      [-0.4, () => this.#drawTail(g, cam, flat ? mode : null, k.C)],
    ];
    if (!flat && this.ghosts.length) parts.push([0.04, () => this.#blurFeet(g, cam, k.C)]);
    for (const [m, f] of [
      [-1, p.fl],
      [1, p.fR],
    ])
      parts.push([f[2] * 0.5 + k.hip[2] - 0.02, () => this.#leg(k, m, f)]);
    for (const [m, h] of [
      [-1, p.hl],
      [1, p.hR],
    ])
      parts.push([h[2] * 0.7 + k.chest[2] * 0.3 + (h[2] < k.chest[2] - 0.08 ? -0.12 : 0.05), () => this.#arm(k, m, h)]);
    parts.sort((a, b) => b[0] - a[0]);
    for (const q of parts) q[1]();
  }
  /** 관절에서 손발까지 휘어지는 팔다리. 길이 len 이 남으면 bend 쪽으로 굽는다. */
  #limb({ g, at }, from, to, w, color, bend, len) {
    const a = at(from),
      b = at(to),
      s = (a[2] + b[2]) / 2,
      L = len * s,
      dx = b[0] - a[0],
      dy = b[1] - a[1];
    const d = min(hypot(dx, dy) || 1e-6, L * 0.999),
      o = Math.sqrt(max(0, L * L - d * d)) * 0.5 * bend;
    g.strokeStyle = color;
    g.lineWidth = w * s;
    g.lineCap = g.lineJoin = "round";
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.quadraticCurveTo((a[0] + b[0]) / 2 - (dy / d) * o, (a[1] + b[1]) / 2 + (dx / d) * o, b[0], b[1]);
    g.stroke();
    return [b, Math.atan2(dy, dx)];
  }
  #leg(k, m, f) {
    const { g, hip, C, mode, flat } = k,
      from = [hip[0] + m * 0.14 * k.rx, hip[1] - 0.1 + m * 0.14 * k.ry, hip[2]];
    const [b] = this.#limb(k, from, [f[0], f[1] + 0.05, f[2]], 0.15, flat ? mode : css(C.furLo), m * 0.5, 0.34),
      s = b[2];
    const sole = clamp((f[1] - 0.08) * 6) * (f[2] < 0.05 ? 1 : 0),
      x = b[0] + m * 0.015 * s; // 뒤로 차올린 발은 발바닥이 보인다
    g.fillStyle = flat ? mode : css(C.skin);
    g.beginPath();
    g.ellipse(x, b[1] + 0.02 * s, 0.1 * s, lerp(0.055, 0.125, sole) * s, m * 0.1, 0, TAU);
    g.fill();
    if (flat) return;
    if (sole > 0.4) {
      g.fillStyle = css(C.skinLo);
      g.beginPath();
      g.ellipse(x, b[1] + 0.05 * s, 0.05 * s, 0.045 * s, 0, 0, TAU);
      for (const t of [-1, 0, 1]) {
        const y = b[1] - (0.05 - abs(t) * 0.014) * s;
        g.moveTo(x + (t * 0.05 + 0.02) * s, y);
        g.arc(x + t * 0.05 * s, y, 0.02 * s, 0, TAU);
      }
      g.fill();
    } else {
      g.lineWidth = 0.012 * s;
      g.strokeStyle = css(C.skinLo);
      g.beginPath();
      for (const t of [-1, 1]) {
        g.moveTo(x + t * 0.032 * s, b[1]);
        g.lineTo(x + t * 0.036 * s, b[1] + 0.06 * s);
      }
      g.stroke();
    }
  }
  /** 빠를 때: 지나온 자리에 옅은 발을 겹쳐 바퀴처럼 보이게 */
  #blurFeet(g, cam, C) {
    g.fillStyle = css(C.skin);
    for (const [x, y, z, a] of this.ghosts) {
      const b = cam(x, y + 0.05, z);
      g.globalAlpha = a;
      g.beginPath();
      g.ellipse(b[0], b[1], 0.1 * b[2], 0.1 * b[2], 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  #arm(k, m, h) {
    const { g, chest, C, mode, flat } = k,
      from = [chest[0] + m * 0.19 * k.rx, chest[1] + 0.01 + m * 0.19 * k.ry, chest[2]];
    const [b, a] = this.#limb(k, from, h, 0.095, flat ? mode : css(C.fur), m * (h[1] > chest[1] ? 0.6 : -0.6), 0.4),
      s = b[2];
    g.fillStyle = g.strokeStyle = flat ? mode : css(C.skin);
    g.beginPath();
    g.arc(b[0], b[1], 0.052 * s, 0, TAU);
    g.fill();
    g.lineWidth = 0.03 * s;
    g.beginPath();
    for (const t of [-0.6, 0, 0.6]) {
      g.moveTo(b[0], b[1]);
      g.lineTo(b[0] + cos(a + t) * 0.09 * s, b[1] + sin(a + t) * 0.09 * s);
    }
    g.stroke();
  }
  #torso({ g, at, hip, chest, S, mode, flat }) {
    const a = at(hip),
      b = at(chest),
      s = (a[2] + b[2]) / 2,
      p = this.p;
    if (flat) {
      hull(g, [a[0], a[1], 0.31 * a[2]], [b[0], b[1], 0.22 * b[2]]);
      g.fillStyle = mode;
      g.fill();
      return;
    }
    const L = hypot(b[0] - a[0], b[1] - a[1]) / (0.3 * s),
      k = s / 100; // 앞으로 숙이면 짧고 통통하게
    g.save();
    g.translate(a[0], a[1]);
    g.rotate(Math.atan2(b[0] - a[0], a[1] - b[1]));
    g.scale(k * (2 - p.sq) * (1 + (1 - min(1, L)) * 0.12), k * p.sq * lerp(0.62, 1, clamp(L)));
    put(g, S.torso);
    g.restore();
  }
  #head(k) {
    const { g, at, head, S, C, mode, flat, facing } = k,
      p = this.p,
      q = at(head),
      s = q[2] / 100,
      tilt = p.roll * 0.8 + p.hr;
    const petals = p.prop > 0.05 ? p.prop * 0.86 : 0;
    if (flat) {
      this.#ears(k);
      g.fillStyle = mode;
      g.beginPath();
      g.ellipse(q[0], q[1], (0.27 + petals * 0.2) * q[2], (0.235 + petals * 0.2) * q[2], 0, 0, TAU);
      g.fill();
      return;
    }
    if (petals) {
      // 꽃인 척: 무궁화 한가운데에 얼굴
      g.save();
      g.translate(q[0], q[1]);
      g.rotate(p.hr + (1 - p.prop) * 2.4);
      g.scale(s * petals, s * petals);
      putBloom(g);
      g.restore();
    } else if (facing) this.#ears(k);
    g.save();
    g.translate(q[0], q[1]);
    g.rotate(tilt);
    g.scale(s, s);
    put(g, facing ? S.front : S.nape);
    if (facing) this.#mug(g, C);
    g.restore();
    if (!facing) this.#ears(k);
  }
  #ears({ g, at, head, S, mode, flat }) {
    const p = this.p,
      tilt = p.roll * 0.8 + p.hr;
    for (const m of [-1, 1]) {
      const x = head[0] + sin(tilt) * 0.1 + m * 0.155 * cos(p.roll),
        y = head[1] + 0.13 - m * 0.155 * sin(p.roll + p.hr),
        q = at([x, y, head[2]]),
        k = q[2] / 100;
      g.save();
      g.translate(q[0], q[1]);
      g.rotate(m * (0.5 + max(0, p.ear) * 0.75) + tilt);
      g.scale(k, k * lerp(1, 0.66, clamp(abs(p.ear))));
      if (flat) {
        earPath(g);
        g.fillStyle = mode;
        g.fill();
      } else put(g, m > 0 ? S.torn : S.ear);
      g.restore();
    }
  }
  #drawTail(g, cam, flat, C) {
    const pts = this.tail.map((q) => cam(q.x, q.y, q.z));
    ribbon(g, pts, (u) => lerp(0.05, 0.003, u ** 0.9), 0);
    g.fillStyle = flat ?? css(C.skinLo);
    g.fill();
    if (flat) return;
    ribbon(g, pts, (u) => lerp(0.027, 0.001, u ** 0.9), -0.012);
    g.fillStyle = css(C.skin);
    g.fill();
  }
  /** 표정 */
  #mug(g, C) {
    const fear = this.face === "fear",
      joy = this.face === "joy";
    g.lineCap = "round";
    for (const m of [-1, 1]) {
      const x = m * 10.5,
        y = -3;
      if (fear) {
        // 튀어나올 듯한 흰자, 점 같은 눈동자, 처진 눈썹
        g.fillStyle = "#fff";
        g.strokeStyle = css(C.stripe);
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(x, y, 7.8, 8.8, 0, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = INK;
        g.beginPath();
        g.arc(x + this.gx * 3, y + this.gy * 3.6, 2.1, 0, TAU);
        g.fill();
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x - 5 * m, y - 13.4);
        g.lineTo(x + 4 * m, y - 10.8);
        g.stroke();
      } else if (joy) {
        g.strokeStyle = INK;
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(x, y + 2, 5, 1.1 * PI, 1.9 * PI);
        g.stroke();
      } else {
        g.fillStyle = INK;
        g.beginPath();
        g.ellipse(x, y, 4.2, 5 * this.eye, 0, 0, TAU);
        g.fill();
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(x - 1.4, y - 1.8, 1.4 * this.eye, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = css(C.skin);
    g.beginPath();
    g.ellipse(0, 6, 4.4, 3.4, 0, 0, TAU);
    g.fill();
    g.strokeStyle = css(C.stripe);
    g.lineWidth = 1.5;
    if (fear) {
      // 악문 이
      g.fillStyle = "#fff";
      g.beginPath();
      g.roundRect(-7.5, 11, 15, 7, 2.2);
      g.fill();
      g.stroke();
      g.lineWidth = 0.9;
      g.beginPath();
      for (const x of [-3.75, 0, 3.75]) {
        g.moveTo(x, 11);
        g.lineTo(x, 18);
      }
      g.moveTo(-7.5, 14.5);
      g.lineTo(7.5, 14.5);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(0, 9);
      g.lineTo(0, 12);
      g.moveTo(-5, 11.5);
      g.quadraticCurveTo(-2.6, 15, 0, 12);
      g.quadraticCurveTo(2.6, 15, 5, 11.5);
      g.stroke();
    }
    g.strokeStyle = css(C.belly, 0.9);
    g.lineWidth = 0.9;
    g.beginPath();
    for (const m of [-1, 1]) {
      for (const a of [-0.16, 0.06, 0.28]) {
        g.moveTo(m * 12, 9 + a * 8);
        g.lineTo(m * 33, 7 + a * 26);
      }
    }
    g.stroke();
  }
}
