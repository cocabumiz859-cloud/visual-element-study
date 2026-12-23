// 미리 그려 두는 그림들: 바위 턱(주상절리), 소라·전복·진주조개·큰 진주, 빛, 물방울.
// 모두 1 = 1m 로 그리고, 한 번 구운 뒤에는 drawImage 만 한다. 고르기 화면(poster.js)도 같은 그림을 쓴다.
import { TAU, clamp, lerp } from "../../core/kit.js";
import { seeded } from "../../core/dsp.js";
import { LEDGES, COLUMN } from "./sim.js";
import { water, rgb, mixc, PEARL } from "./sea.js";

/** 폭 w, 높이 h(m) 를 1m=q픽셀로 담는 캔버스. 원점은 (ox, oy). */
export function bake(w, h, q, ox, oy, paint) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w * q));
  c.height = Math.max(1, Math.ceil(h * q));
  const g = c.getContext("2d");
  g.scale(q, q);
  g.translate(ox, oy);
  paint(g);
  return { c, w, h, ox, oy };
}
/**
 * 1m=was픽셀로 구운 그림을 1m=q픽셀 화면에 그대로 써도 되는가. 기기가 버거우면 껍데기가 판 도중에 해상도를
 * 0.42배까지 내린다. 그때마다 다시 구우면 멈칫하므로 줄여 쓰고, 커질 때와 훨씬 작은 창이 될 때만 새로 굽는다.
 */
export const fits = (was, q) => !!was && q < was * 1.12 && q > was * 0.4;
/** 구운 그림을 (x, y) 에. flip=-1 이면 좌우로 뒤집는다. */
export function put(g, s, x, y, k = 1, flip = 1, rot = 0) {
  if (flip === 1 && !rot) {
    g.drawImage(s.c, x - s.ox * k, y - s.oy * k, s.w * k, s.h * k);
    return;
  }
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.scale(flip * k, k);
  g.drawImage(s.c, -s.ox, -s.oy, s.w, s.h);
  g.restore();
}

/**
 * 붓끝. 원점과 두 축을 잡아 두면 (u, v) 로 점을 찍는다. 점마다 배열을 만들지 않으므로
 * 매 프레임 그리는 자잘한 것들(물고기, 얼굴)에 쓴다. 쓰레기가 쌓이면 그것을 치우느라 화면이 멈칫한다.
 */
export const pen = {
  g: null,
  x: 0,
  y: 0,
  ux: 1,
  uy: 0,
  vx: 0,
  vy: 1,
  at(g, x, y, ux, uy, vx, vy) {
    this.g = g;
    this.x = x;
    this.y = y;
    this.ux = ux;
    this.uy = uy;
    this.vx = vx;
    this.vy = vy;
  },
  X(u, v) {
    return this.x + this.ux * u + this.vx * v;
  },
  Y(u, v) {
    return this.y + this.uy * u + this.vy * v;
  },
  move(u, v) {
    this.g.moveTo(this.X(u, v), this.Y(u, v));
  },
  line(u, v) {
    this.g.lineTo(this.X(u, v), this.Y(u, v));
  },
  /** (a, b) 쪽으로 휘며 (u, v) 까지 */
  bend(a, b, u, v) {
    this.g.quadraticCurveTo(this.X(a, b), this.Y(a, b), this.X(u, v), this.Y(u, v));
  },
  curl(a, b, c, d, u, v) {
    this.g.bezierCurveTo(this.X(a, b), this.Y(a, b), this.X(c, d), this.Y(c, d), this.X(u, v), this.Y(u, v));
  },
};

// ---- 바위 턱
/** 깊이 d 에서 빛을 lit(0..1)만큼 받은 현무암 색 */
export function rock(d, lit) {
  if (d < 0) return mixc([22, 32, 36], [176, 200, 186], lit * 0.62); // 물 밖
  const day = Math.exp(-d / 17),
    amb = 0.22 + 0.6 * Math.exp(-d / 26),
    base = [20, 33, 37].map((v) => v * amb),
    sun = [92, 168, 152];
  return mixc(
    base.map((v, i) => v + sun[i] * day * lit),
    water(d),
    0.24 + 0.2 * day,
  ); // 물빛을 머금어야 앞의 해녀가 도드라진다
}
export function paintLedge(k, d, q) {
  const L = LEDGES[k],
    w = COLUMN,
    H = L.length < 3 ? 4 : 5.6, // 물에 잠겨 사라지기까지의 길이(m). 가느다란 기둥은 짧게
    x0 = L[0][0] - w * 0.75, // 빈 테두리도 칠하는 값은 똑같이 든다. 꼭 필요한 만큼만
    x1 = L[L.length - 1][0] + w * 0.75,
    r = seeded(k * 97 + Math.round(d) * 13 + 5);
  return bake(x1 - x0, H + 0.9, q, -x0, 0.9, (g) => {
    const day = Math.exp(-d / 17);
    // 뒤에 숨은 기둥 몇 개로 덩어리를 키운다
    for (let i = 0; i < L.length - 1; i++)
      if (r() < 0.75)
        column(
          g,
          (L[i][0] + L[i + 1][0]) / 2 + (r() - 0.5) * 0.2,
          Math.max(L[i][1], L[i + 1][1]) * 0.5 - 0.1 + r() * 0.35,
          w * 1.05,
          H,
          d + 5,
          0.45,
          r,
        );
    for (const i of L.map((_, i) => i).sort((a, b) => L[a][1] - L[b][1]))
      column(g, L[i][0], L[i][1], w * (0.98 + r() * 0.08), H, d, 1, r);
    // 이끼와 산호말: 얕을수록 푸르다
    for (const [cx, cy] of L)
      for (let i = 0; i < 15; i++) {
        const a = (r() - 0.5) * w * 0.92,
          s = 0.03 + r() * 0.07;
        g.fillStyle = rgb(mixc(rock(d, 0.9), r() < 0.7 ? [70, 142, 112] : [150, 190, 170], 0.3 + day * 0.3), 0.6);
        g.beginPath();
        g.ellipse(cx + a, cy + (r() - 0.5) * 0.12, s * 1.7, s * 0.6, 0, 0, TAU);
        g.fill();
      }
    // 아래로 갈수록 물에 잠겨 사라진다
    g.globalCompositeOperation = "destination-out";
    const f = g.createLinearGradient(0, 1.5, 0, H - 0.2);
    f.addColorStop(0, "rgba(0,0,0,0)");
    f.addColorStop(0.45, "rgba(0,0,0,.5)");
    f.addColorStop(1, "#000");
    g.fillStyle = f;
    g.fillRect(x0, 0, x1 - x0, H + 1);
  });
}
/** 육각 돌기둥 하나. d<0 이면 물 밖(햇빛) */
export function column(g, x, top, w, H, d, lit, r) {
  const h = 0.2,
    a = w / 2,
    b = w * (0.22 + r() * 0.06),
    j = () => (r() - 0.5) * 0.05;
  const P = [
    [-a, 0 + j()],
    [-b, -h / 2 + j()],
    [b, -h / 2 + j()],
    [a, 0 + j()],
    [b + j(), h / 2 + j()],
    [-b + j(), h / 2 + j()],
  ].map(([u, v]) => [x + u, top + v]);
  const face = (i, m, l) => {
    g.fillStyle = rgb(rock(d, l * lit));
    g.beginPath();
    g.moveTo(...P[i]);
    g.lineTo(...P[m]);
    g.lineTo(P[m][0], top + H);
    g.lineTo(P[i][0], top + H);
    g.fill();
  };
  face(0, 5, 0.5);
  face(5, 4, 0.27);
  face(4, 3, 0.1);
  // 가로로 갈라진 마디
  for (let y = top + 0.35 + r() * 0.5; y < top + H * 0.8; y += 0.4 + r() * 0.85) {
    const t = (r() - 0.5) * 0.08;
    for (const [dy, l, al] of [
      [0, -0.05, 0.75],
      [0.035, 0.75, 0.4],
    ]) {
      g.strokeStyle = rgb(rock(d, Math.max(0, l) * lit), al);
      if (l < 0) g.strokeStyle = `rgba(0,8,12,${al * 0.7})`;
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(P[0][0], y + dy - h / 2);
      g.lineTo(P[5][0], y + dy + t);
      g.lineTo(P[4][0], y + dy + t * 0.5);
      g.lineTo(P[3][0], y + dy - h / 2);
      g.stroke();
    }
  }
  // 거친 겉
  for (let i = 0; i < 26; i++) {
    const u = r(),
      y = top + 0.15 + r() ** 1.4 * H * 0.7;
    g.fillStyle = r() < 0.5 ? "rgba(0,10,14,.22)" : rgb(rock(d, 0.8 * lit), 0.22);
    g.fillRect(x - a + u * w, y, 0.02 + r() * 0.05, 0.03 + r() * 0.16);
  }
  // 윗면
  g.fillStyle = rgb(rock(d, 1 * lit));
  g.beginPath();
  P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  g.fill();
  g.strokeStyle = rgb(mixc(rock(d, 1), [210, 245, 230], 0.1 + 0.35 * Math.exp(-d / 17)), 0.8 * lit);
  g.lineWidth = 0.028;
  g.beginPath();
  g.moveTo(...P[0]);
  g.lineTo(...P[5]);
  g.lineTo(...P[4]);
  g.lineTo(...P[3]);
  g.stroke();
}

// ---- 담을 것들. 반지름을 1 로 놓고 그린 뒤 크기를 맞춘다.
const INK = "#0d2a30";
export const SIZE = [0.34, 0.37, 0.42, 0.52]; // 소라, 전복, 진주조개, 큰 진주의 반지름(m)
const blob = (g, x, y, rx, ry, rot, fill) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fill();
};

/** 진주 한 알 */
export function pearl(g, x, y, r) {
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  f.addColorStop(0, "#fffdf8");
  f.addColorStop(0.35, "#ffeadb");
  f.addColorStop(0.75, "#f6c4aa");
  f.addColorStop(1, "#c98a78");
  blob(g, x, y, r, r, 0, f);
  blob(g, x - r * 0.34, y - r * 0.4, r * 0.24, r * 0.15, -0.6, "rgba(255,255,255,.95)");
  g.strokeStyle = "rgba(190,240,230,.55)";
  g.lineWidth = r * 0.09;
  g.beginPath();
  g.arc(x, y, r * 0.86, 0.5, 1.9);
  g.stroke();
}
function conch(g) {
  // 뿔소라
  const body = () => {
    g.beginPath();
    g.moveTo(0.92, -0.86);
    g.quadraticCurveTo(0.52, -0.9, 0.2, -0.62);
    g.quadraticCurveTo(-0.45, -0.62, -0.78, -0.08);
    g.quadraticCurveTo(-1.0, 0.62, -0.38, 0.88);
    g.quadraticCurveTo(0.3, 0.98, 0.62, 0.36);
    g.quadraticCurveTo(0.92, 0.02, 0.76, -0.3);
    g.quadraticCurveTo(0.98, -0.52, 0.92, -0.86);
  };
  const horns = [
    [-0.62, -0.32, -2.55, 0.5],
    [-0.26, -0.56, -2.0, 0.52],
    [0.16, -0.66, -1.72, 0.42],
    [-0.86, 0.12, 3.05, 0.42],
    [0.5, -0.82, -1.75, 0.26],
    [0.72, 0.16, 0.25, 0.34],
    [0.52, 0.52, 0.7, 0.32],
  ];
  const horn = (x, y, a, l, w) => {
    g.beginPath();
    g.moveTo(x + Math.cos(a + 1.57) * w, y + Math.sin(a + 1.57) * w);
    g.quadraticCurveTo(
      x + Math.cos(a) * l * 0.5,
      y + Math.sin(a) * l * 0.5,
      x + Math.cos(a - 0.35) * l,
      y + Math.sin(a - 0.35) * l,
    );
    g.lineTo(x + Math.cos(a - 1.57) * w, y + Math.sin(a - 1.57) * w);
    g.fill();
  };
  g.fillStyle = g.strokeStyle = INK;
  g.lineJoin = "round";
  g.lineWidth = 0.17;
  body();
  g.stroke();
  g.fill();
  for (const h of horns) horn(h[0], h[1], h[2], h[3] + 0.1, 0.22);
  g.fillStyle = "#c7dccb";
  for (const h of horns) horn(...h, 0.13);
  const f = g.createLinearGradient(-0.6, -0.8, 0.5, 0.9);
  f.addColorStop(0, "#eef3e2");
  f.addColorStop(0.45, "#a9c9b8");
  f.addColorStop(1, "#4b7f7c");
  g.fillStyle = f;
  body();
  g.fill();
  g.save();
  body();
  g.clip();
  g.lineCap = "round"; // 나선 골
  for (const [a, b, c, d, e, h, w, col] of [
    [0.9, -0.3, 0.55, -0.6, 0.16, -0.66, 0.1, "#3c6d6c"],
    [0.72, 0.1, 0.3, -0.36, -0.72, -0.2, 0.11, "#3c6d6c"],
    [0.96, -0.55, 0.76, -0.78, 0.5, -0.86, 0.07, "#3c6d6c"],
    [0.6, 0.02, 0.2, -0.46, -0.6, -0.32, 0.05, "#f6faea"],
    [0.8, -0.38, 0.5, -0.66, 0.22, -0.7, 0.045, "#f6faea"],
  ]) {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(a, b);
    g.quadraticCurveTo(c, d, e, h);
    g.stroke();
  }
  g.restore();
  // 벌어진 입: 살빛 안쪽이 나선을 따라 그늘로 말려 들어간다
  const lip = (k) => {
    g.beginPath();
    g.moveTo(0.16 * k - 0.3, -0.12 * k + 0.3);
    g.bezierCurveTo(-0.3 - 0.3 * k, 0.3 - 0.34 * k, -0.3 - 0.62 * k, 0.3 + 0.06 * k, -0.3 - 0.42 * k, 0.3 + 0.44 * k);
    g.bezierCurveTo(-0.3 - 0.1 * k, 0.3 + 0.7 * k, -0.3 + 0.52 * k, 0.3 + 0.42 * k, -0.3 + 0.16 * k, 0.3 - 0.12 * k);
  };
  g.fillStyle = "#2e5557";
  lip(1.12);
  g.fill();
  g.fillStyle = "#fff3e8";
  lip(0.96);
  g.fill();
  const m = g.createLinearGradient(-0.62, 0.62, 0.0, 0.12);
  m.addColorStop(0, "#ffe3d2");
  m.addColorStop(0.5, "#f0b89f");
  m.addColorStop(1, "#6d3f3a");
  g.fillStyle = m;
  lip(0.78);
  g.fill();
}
function abalone(g) {
  // 전복: 자개 빛 도는 안쪽
  g.save();
  g.rotate(-0.2);
  blob(g, 0, 0.05, 1.02, 0.72, 0, INK);
  blob(g, 0, 0.02, 0.95, 0.65, 0, "#35605f");
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    g.strokeStyle = "rgba(190,225,205,.5)";
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(Math.cos(a) * 0.8, Math.sin(a) * 0.54);
    g.lineTo(Math.cos(a) * 0.94, Math.sin(a) * 0.64);
    g.stroke();
  }
  const f = g.createLinearGradient(-0.8, -0.4, 0.8, 0.4);
  [
    ["#dff5ea", 0],
    ["#8fd6cc", 0.2],
    ["#fbe6d8", 0.42],
    ["#f2b9a6", 0.58],
    ["#a9e0d2", 0.78],
    ["#f7f3e6", 1],
  ].forEach(([c, k]) => f.addColorStop(k, c));
  blob(g, 0.02, 0.0, 0.79, 0.52, 0, f);
  g.lineCap = "round";
  for (const [r, c, w] of [
    [0.6, "rgba(255,255,255,.5)", 0.05],
    [0.42, "rgba(70,150,150,.35)", 0.07],
    [0.26, "rgba(255,255,255,.45)", 0.05],
  ]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.ellipse(0.12, 0.04, r, r * 0.6, 0.1, 2.6, 5.6);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const a = 3.55 + i * 0.32;
    blob(g, Math.cos(a) * 0.72, Math.sin(a) * 0.47, 0.062, 0.05, 0, INK);
  }
  blob(g, -0.36, -0.2, 0.2, 0.08, -0.45, "rgba(255,255,255,.9)");
  g.restore();
}
function shell(g, big) {
  // 입 벌린 진주조개. big 이면 물결 입술의 큰 조개
  const n = big ? 7 : 9,
    lip = big ? 0.13 : 0.05,
    fan = (cy, ry, up) => {
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const k = i / 40,
          a = Math.PI * k,
          wob = 1 + lip * Math.cos(k * n * TAU);
        const x = -Math.cos(a) * 1.0 * wob,
          y = cy + (up ? -1 : 1) * Math.sin(a) * ry * wob;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
    };
  // 위 껍데기(뒤)
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.lineWidth = 0.16;
  fan(0.12, 0.98, true);
  g.stroke();
  let f = g.createLinearGradient(0, -0.9, 0, 0.2);
  f.addColorStop(0, "#d9efe2");
  f.addColorStop(0.25, "#86bfb4");
  f.addColorStop(1, "#1f5058");
  g.fillStyle = f;
  g.fill();
  g.save();
  g.clip();
  g.translate(0, 0.12);
  g.scale(0.83, 0.83);
  g.translate(0, -0.12);
  fan(0.12, 0.98, true);
  f = g.createRadialGradient(0, 0.05, 0.1, 0, 0, 1);
  f.addColorStop(0, "#fff4ea");
  f.addColorStop(0.5, "#f7d3bf");
  f.addColorStop(0.85, "#9fd8cb");
  f.addColorStop(1, "#5aa39e");
  g.fillStyle = f;
  g.fill();
  g.strokeStyle = "rgba(255,255,255,.35)";
  g.lineWidth = 0.045;
  for (let i = 1; i < n; i++) {
    const a = Math.PI * (i / n);
    g.beginPath();
    g.moveTo(-Math.cos(a) * 0.3, 0.1 - Math.sin(a) * 0.3);
    g.lineTo(-Math.cos(a), 0.1 - Math.sin(a) * 0.95);
    g.stroke();
  }
  g.restore();
  // 아래 껍데기(앞)
  const R = big ? 0.43 : 0.3;
  blob(g, 0, 0.16, 0.9, 0.24, 0, "#7a4a42");
  pearl(g, 0, big ? -0.08 : 0.0, R);
  g.strokeStyle = INK;
  g.lineWidth = 0.14;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const k = i / 40;
    const x = lerp(-1, 1, k),
      y = 0.2 + lip * 0.9 * Math.cos(k * n * TAU) + 0.12 * Math.sin(k * Math.PI);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.quadraticCurveTo(0.86, 0.92, 0, 0.94);
  g.quadraticCurveTo(-0.86, 0.92, -1, 0.2);
  g.closePath();
  g.stroke();
  f = g.createLinearGradient(0, 0.1, 0, 0.95);
  f.addColorStop(0, "#cfe9da");
  f.addColorStop(0.22, "#6fa9a2");
  f.addColorStop(1, "#16404a");
  g.fillStyle = f;
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = "rgba(8,34,40,.45)";
  g.lineWidth = 0.05;
  for (let i = 1; i < n; i++) {
    const x = lerp(-1, 1, i / n);
    g.beginPath();
    g.moveTo(x, 0.2);
    g.quadraticCurveTo(x * 0.8, 0.6, x * 0.3, 0.95);
    g.stroke();
  }
  g.restore();
}
export const paintItem = (k, q) =>
  bake(3, 3, q * SIZE[k], 1.5, 1.5, (g) => (k === 0 ? conch(g) : k === 1 ? abalone(g) : shell(g, k === 3)));
/** 그물 안에 담겼을 때: 진주는 알맹이만 */
export const paintCatch = (k, q) =>
  bake(2.6, 2.6, q, 1.3, 1.3, (g) => (k === 0 ? conch(g) : k === 1 ? abalone(g) : pearl(g, 0, 0, k === 2 ? 0.72 : 1)));

// ---- 빛과 물방울
/** 부드러운 빛 덩이. 반지름 1. */
export const paintGlow = (q, c = PEARL, core = 0.5) =>
  bake(2, 2, q, 1, 1, (g) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      f.addColorStop(k, rgb(c, clamp((1 - k) ** 2.4 * (1 - core) + Math.exp(-k * k * 22) * core)));
    }
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
  });
/** 뽀얀 물안개 한 덩이 */
export const paintMist = (q) =>
  bake(2, 2, q, 1, 1, (g) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    f.addColorStop(0, "rgba(255,255,255,1)");
    f.addColorStop(0.45, "rgba(255,255,255,.62)");
    f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
  });
/** 번져 나가는 빛의 고리. 테두리가 흐려서 계기판의 선으로 보이지 않는다. */
export const paintHalo = (q) =>
  bake(2, 2, q, 1, 1, (g) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let i = 0; i <= 14; i++) {
      const k = i / 14,
        d = (k - 0.64) / (k < 0.64 ? 0.24 : 0.17); // 안팎 모두 부드럽게 스러져야 원반이 아니라 번지는 빛으로 보인다
      f.addColorStop(k, rgb([118, 236, 212], 0.66 * Math.exp(-d * d)));
    }
    g.fillStyle = f;
    g.fillRect(-1, -1, 2, 2);
  });
/** 반짝임: 네 갈래 */
export const paintSpark = (q) =>
  bake(2, 2, q, 1, 1, (g) => {
    g.fillStyle = "#fff6ec";
    for (const [a, b] of [
      [1, 0.09],
      [0.09, 0.72],
    ]) {
      g.beginPath();
      g.moveTo(-a, 0);
      g.quadraticCurveTo(0, 0, 0, -b);
      g.quadraticCurveTo(0, 0, a, 0);
      g.quadraticCurveTo(0, 0, 0, b);
      g.quadraticCurveTo(0, 0, -a, 0);
      g.fill();
    }
  });
/** 물방울: 테두리와 위쪽 반짝임만 또렷하다 */
export const paintBubble = (q) =>
  bake(2.2, 2.2, q, 1.1, 1.1, (g) => {
    const f = g.createRadialGradient(0, 0, 0.5, 0, 0, 1);
    f.addColorStop(0, "rgba(225,255,248,.10)");
    f.addColorStop(0.75, "rgba(225,255,248,.22)");
    f.addColorStop(1, "rgba(235,255,250,.75)");
    g.fillStyle = f;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.strokeStyle = "rgba(245,255,252,.9)";
    g.lineCap = "round";
    g.lineWidth = 0.17;
    g.beginPath();
    g.arc(0, 0, 0.7, 3.5, 4.7);
    g.stroke();
    blob(g, 0.36, 0.42, 0.15, 0.1, -0.7, "rgba(245,255,252,.7)");
  });
