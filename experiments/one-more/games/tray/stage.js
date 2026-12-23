// 무대: 노란 시장 골목. 움직이지 않는 그림은 Backdrop 이 층별로 미리 구워 두고(크기가 바뀔 때만 다시), 셔터와 차양은 구운 그림을 늘이고 자른다.
// 단위 m, 위가 -y, 땅(주인공 발밑)이 y=0. 뒤에서 앞으로: 벽·주방 속 → 요리사 → 차양·창턱 → 구경꾼 → 좌판.
import { TAU } from "../../core/kit.js";
import { PAL, ink, oval, box, poly, line } from "./draw.js";

export const COUNTER = 0.98; // 좌판 윗면 높이
export const OPEN = 1.34; // 주방 창의 높이
const ROLL = -OPEN - 0.6; // 차양을 말아 두는 봉의 자리(창턱 기준)
const LINE = "#b56b00", // 배경은 호박색 먹선으로 물러나 있게
  T = 0.036; // 그 굵기
const SOOT = "#3e1208", // 주방 속 먹선
  COPPER = "#a8452a"; // 걸어 둔 냄비
/** 무대가 다시 구워져도 같은 그림이 나오게 하는 난수 */
const seeded = (r) => () => (r = (r * 16807) % 2147483647) / 2147483647;

// ================================================================ 가장 뒤: 벽, 주방 속, 가게, 바닥
function paintBack(g, { X, top, floors }) {
  g.fillStyle = PAL.wall;
  g.fillRect(-X, -top, X * 2, top + 1);
  for (const f of floors) kitchen(g, X, f);
  // 좌판 뒤 어두운 가게 속
  g.fillStyle = PAL.wallLo;
  g.fillRect(-X, -2.15, X * 2, 2.2);
  const n = Math.ceil(X / 1.9);
  for (let i = -n; i <= n; i++) {
    const x = i * 1.9 + 0.95;
    box(g, x - 0.78, -1.98, 1.56, 1.2, 0.1);
    ink(g, "#eb9f00");
    for (const q of [-0.48, 0, 0.48]) GOODS[((i % 4) + 4) % 4](g, x + q, -1.98);
  }
  lowAwning(g, X);
  floor(g, X);
}
function floor(g, X) {
  g.fillStyle = PAL.floor;
  g.fillRect(-X, -0.3, X * 2, 4);
  g.fillStyle = PAL.floorHi;
  g.fillRect(-X, -0.3, X * 2, 0.09);
  // 멀어지는 타일 줄
  g.strokeStyle = "#de8500";
  g.lineWidth = 0.03;
  g.beginPath();
  for (let i = -16; i <= 16; i++) {
    g.moveTo(i * 0.62, -0.21);
    g.lineTo(i * 1.5, 2.2);
  }
  for (const y of [0.12, 0.62, 1.4]) {
    g.moveTo(-X, y);
    g.lineTo(X, y);
  }
  g.stroke();
}
/** 한 층의 주방 속: 벽돌 타일과 걸어 둔 살림들. f 는 창턱 높이 */
function kitchen(g, X, f) {
  const y = -f - OPEN,
    rand = seeded(77 + Math.round(f * 10));
  g.fillStyle = "#6e2413";
  g.fillRect(-X, y, X * 2, OPEN + 0.1);
  g.fillStyle = "#842e19";
  for (let i = -20; i < 20; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 0.62, y + 0.28 + j * 0.27, 0.6, 0.25);
  line(g, [-X, y + 0.34, X, y + 0.34], 0.05, SOOT);
  for (let x = -X + 0.4; x < X; x += 0.5 + rand() * 0.3) {
    g.save();
    g.translate(x, y + 0.34);
    line(g, [0, 0, 0, 0.14], 0.03, SOOT); // 고리
    TOOLS[(rand() * TOOLS.length) | 0](g);
    g.restore();
  }
}
/** 주방에 걸어 둔 것들. 원점은 고리 */
const TOOLS = [
  // 프라이팬
  (g) => {
    oval(g, 0, 0.3, 0.17);
    ink(g, COPPER, 0.035, SOOT);
    oval(g, 0, 0.3, 0.1);
    ink(g, "#8f3720");
  },
  // 국자
  (g) => {
    line(g, [0, 0.12, 0, 0.42], 0.045, COPPER);
    oval(g, 0, 0.47, 0.085, 0.06);
    ink(g, COPPER, 0.03, SOOT);
  },
  // 냄비
  (g) => {
    box(g, -0.15, 0.14, 0.3, 0.24, 0.04);
    ink(g, COPPER, 0.035, SOOT);
    line(g, [-0.15, 0.2, 0.15, 0.2], 0.03, "#c96040");
  },
  // 뒤집개
  (g) => {
    line(g, [0, 0.12, 0, 0.36], 0.045, COPPER);
    box(g, -0.07, 0.34, 0.14, 0.2, 0.02);
    ink(g, COPPER, 0.03, SOOT);
  },
];
/** 가게마다 걸린 물건 하나. 튀지 않게 한 톤 눌러서. (x, y)는 걸린 자리 */
const GOODS = [
  // 배추
  (g, x, y) => {
    oval(g, x, y + 0.26, 0.16, 0.2);
    ink(g, "#ffd257", T, LINE);
    line(g, [x, y + 0.12, x, y + 0.4], T * 0.8, LINE);
  },
  // 무
  (g, x, y) => {
    box(g, x - 0.09, y + 0.1, 0.18, 0.4, 0.08);
    ink(g, "#ffdc7d", T, LINE);
  },
  // 생선
  (g, x, y) => {
    oval(g, x, y + 0.28, 0.2, 0.09, 0.5);
    ink(g, "#ffc93a", T, LINE);
    poly(g, [x + 0.13, y + 0.36, x + 0.27, y + 0.36, x + 0.22, y + 0.48]);
    ink(g, "#ffc93a", T, LINE);
  },
  // 귤 세 알
  (g, x, y) => {
    for (const [a, b] of [[-0.1, 0.32], [0.1, 0.32], [0, 0.17]]) {
      oval(g, x + a, y + b, 0.1);
      ink(g, "#f58a2a", T, LINE);
    }
  },
];
/** 가게 위 낮은 처마: 벽과 가게를 가르는 진노랑 그늘 */
function lowAwning(g, X) {
  g.fillStyle = "#ffdb66";
  g.beginPath();
  g.moveTo(-X, -2.42);
  g.lineTo(X, -2.42);
  g.lineTo(X, -2.1);
  for (let x = X; x > -X; x -= 0.38) g.quadraticCurveTo(x - 0.19, -1.92, x - 0.38, -2.1);
  g.lineTo(-X, -2.1);
  g.closePath();
  ink(g, "#ffd24a", T, LINE);
  g.save();
  g.clip();
  g.fillStyle = "#f2a900";
  for (let i = -40; i < 40; i += 2) g.fillRect(i * 0.38 + (X % 0.38), -2.5, 0.38, 0.7);
  g.restore();
  line(g, [-X, -2.42, X, -2.42], T * 1.4, LINE);
}

// ================================================================ 주방 앞(요리사보다 앞). 층마다 같은 그림. 원점은 창턱
/** 빨강·하양 차양 */
export function paintAwning(g, X) {
  const w = 0.46, // 줄무늬 폭
    hem = -OPEN + 0.12,
    topY = ROLL,
    n = Math.ceil(X / w) + 1;
  const shape = () => {
    g.beginPath();
    g.moveTo(-n * w, topY);
    g.lineTo(n * w, topY);
    g.lineTo(n * w, hem);
    for (let i = n; i > -n; i--) g.arc((i - 0.5) * w, hem, w / 2, 0, Math.PI);
    g.closePath();
  };
  shape();
  ink(g, "#fffaf0");
  g.save();
  shape();
  g.clip();
  g.fillStyle = PAL.red;
  for (let i = -n; i < n; i++) if (i & 1) g.fillRect(i * w, topY, w, 1.2);
  g.fillStyle = "rgba(90,10,0,.2)";
  g.fillRect(-X * 1.1, hem - 0.13, X * 2.2, 0.5);
  g.restore();
  shape();
  ink(g, null, 0.05);
  line(g, [-n * w, hem - 0.13, n * w, hem - 0.13], 0.03);
}
/** 차양을 만 봉과 스테인리스 창턱 */
export function paintSill(g, X) {
  box(g, -X - 1, ROLL - 0.09, X * 2 + 2, 0.13, 0.04);
  ink(g, "#fff2c9", 0.05);
  g.fillStyle = "rgba(150,80,0,.28)"; // 벽에 진 그늘
  g.fillRect(-X, 0.16, X * 2, 0.24);
  box(g, -X - 1, -0.03, X * 2 + 2, 0.2, 0.03);
  ink(g, PAL.steel, 0.05);
  g.fillStyle = PAL.steelLo;
  g.fillRect(-X - 1, 0.08, X * 2 + 2, 0.062);
  line(g, [-X, 0.02, X, 0.02], 0.022, "#fff");
}
/** 아직 안 쓰는 층의 셔터. 원점은 창턱. */
function paintShutter(g, X) {
  g.fillStyle = "#f0a500";
  g.fillRect(-X, -OPEN, X * 2, OPEN + 0.02);
  g.strokeStyle = "#cf8500";
  g.lineWidth = 0.03;
  g.beginPath();
  for (let y = -OPEN + 0.24; y < 0; y += 0.13) {
    g.moveTo(-X, y);
    g.lineTo(X, y);
  }
  g.stroke();
  for (let x = -Math.floor(X / 2.4) * 2.4; x < X; x += 2.4) {
    g.fillStyle = "#d98f00";
    g.fillRect(x - 0.05, -OPEN, 0.1, OPEN);
  }
}

// ================================================================ 좌판(구경꾼보다 앞)
function paintCounter(g, X) {
  const rand = seeded(5),
    start = -Math.ceil(X / 0.95) * 0.95;
  g.fillStyle = "#dd9200";
  g.fillRect(-X, -COUNTER + 0.05, X * 2, COUNTER - 0.3);
  // 널빤지 틈과 네모 무늬
  g.strokeStyle = LINE;
  g.lineWidth = 0.028;
  g.beginPath();
  for (let x = start; x < X; x += 0.95) {
    g.moveTo(x, -COUNTER + 0.1);
    g.lineTo(x, -0.3);
  }
  g.stroke();
  for (let x = start + 0.475; x < X; x += 0.95) {
    box(g, x - 0.34, -COUNTER + 0.2, 0.68, 0.34, 0.05);
    ink(g, "#eba000", 0.028, LINE);
  }
  g.fillStyle = "rgba(120,60,0,.25)";
  g.fillRect(-X, -0.38, X * 2, 0.09);
  // 물건을 놓고 윗면으로 밑동을 덮는다
  for (let x = -Math.ceil(X / 1.12) * 1.12 + 0.56, i = 0; x < X; x += 1.12, i++) {
    g.save();
    g.translate(x + (rand() - 0.5) * 0.1, -COUNTER);
    for (const [px, py, rx, ry, color, rot = 0] of HEAPS[i % HEAPS.length]) {
      oval(g, px, py, rx, ry, rot);
      ink(g, color, 0.03, LINE);
      if (color === MELON) line(g, [px, -0.24, px, -0.02], 0.026, LINE);
    }
    g.restore();
  }
  box(g, -X - 1, -COUNTER, X * 2 + 2, 0.11, 0.03);
  ink(g, "#ffd45e", 0.034, LINE);
}
const MELON = "#c9d15a";
/** 좌판 위 물건 더미: 동그라미마다 [x, y, 가로 반지름, 세로 반지름, 색, 기울기] */
const HEAPS = [
  [[-0.2, -0.06], [0, -0.06], [0.2, -0.06], [-0.1, -0.2], [0.1, -0.2]].map(([x, y]) => [x, y, 0.105, 0.1, "#ef6a2a"]), // 감
  [-0.2, 0.08].map((x) => [x, -0.12, 0.16, 0.15, MELON]), // 멜론
  [-0.24, -0.08, 0.08, 0.24].map((x) => [x, -0.12, 0.075, 0.17, "#fff1c4", 0.12]), // 무
  [[-0.16, -0.05], [0.18, -0.05], [0.02, -0.14]].map(([x, y]) => [x, y, 0.2, 0.07, "#ffd968"]), // 부침개
];

// ================================================================ 매번 그리는 것
/** 드럼통 테이블. 원점은 윗면 가운데, 아래로 h. bounce 는 윗판이 덜컹 내려앉은 정도 */
export function drawTable(g, h, bounce = 0) {
  g.fillStyle = "rgba(90,45,0,.35)";
  oval(g, 0, h + 0.02, 0.46, 0.07);
  g.fill();
  const drum = () => {
    g.beginPath();
    g.moveTo(-0.3, 0.02);
    g.lineTo(0.3, 0.02);
    g.lineTo(0.3, h - 0.03);
    g.quadraticCurveTo(0, h + 0.05, -0.3, h - 0.03);
    g.closePath();
  };
  drum();
  ink(g, PAL.blue, 0.052);
  g.save();
  drum();
  g.clip();
  g.fillStyle = PAL.blueLo;
  g.fillRect(0.12, 0, 0.3, h + 0.1);
  g.fillStyle = "#6e97f2";
  g.fillRect(-0.24, 0, 0.055, h);
  g.restore();
  for (const y of [0.24, 0.46]) line(g, [-0.31, y, -0.1, y + 0.025, 0.12, y + 0.025, 0.31, y], 0.05);
  g.save();
  g.translate(0, bounce);
  box(g, -0.46, -0.05, 0.92, 0.1, 0.05);
  ink(g, PAL.steel, 0.046);
  line(g, [-0.36, -0.012, 0.1, -0.012], 0.024, "#fff");
  g.restore();
}

/** 벽의 방사형 햇살. (x,y) 가운데, r 길이, rot 돌아간 각도, a 또렷함 */
export function drawRays(g, x, y, r, rot, a, color = "#ffd84f") {
  g.fillStyle = color;
  g.globalAlpha = a;
  g.beginPath();
  for (let i = 0; i < 12; i++) {
    const q = rot + (i / 12) * TAU,
      w = TAU / 48;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(q - w) * r, y + Math.sin(q - w) * r);
    g.lineTo(x + Math.cos(q + w) * r, y + Math.sin(q + w) * r);
    g.closePath();
  }
  g.fill();
  g.globalAlpha = 1;
}
/** 벽에 걸린 그림 간판(글자 없이). kind: 0 생선, 1 국밥 */
export function drawSign(g, kind, size, swing) {
  g.save();
  g.scale(size, size);
  line(g, [-0.5, -0.62, 0.5, -0.62], 0.07, LINE);
  g.translate(0, -0.62);
  g.rotate(swing); // 봉에 매달려 흔들린다
  g.translate(0, 0.62);
  for (const q of [-0.3, 0.3]) line(g, [q, -0.62, q, -0.44], 0.045, LINE);
  box(g, -0.52, -0.45, 1.04, 0.9, 0.12);
  ink(g, "#ffe08a", 0.06, LINE);
  if (kind) {
    g.beginPath();
    g.moveTo(-0.34, 0.0);
    g.quadraticCurveTo(-0.3, 0.32, 0, 0.32);
    g.quadraticCurveTo(0.3, 0.32, 0.34, 0);
    g.closePath();
    ink(g, "#f0a000", 0.05, LINE);
    for (const q of [-0.16, 0, 0.16]) {
      g.beginPath();
      g.moveTo(q, -0.08);
      g.quadraticCurveTo(q + 0.09, -0.16, q, -0.22);
      g.quadraticCurveTo(q - 0.09, -0.29, q, -0.35);
      ink(g, null, 0.05, LINE);
    }
  } else {
    g.beginPath();
    g.moveTo(-0.4, 0);
    g.quadraticCurveTo(-0.12, -0.34, 0.2, 0);
    g.lineTo(0.4, -0.2);
    g.lineTo(0.4, 0.2);
    g.lineTo(0.2, 0);
    g.quadraticCurveTo(-0.12, 0.34, -0.4, 0);
    g.closePath();
    ink(g, "#f0a000", 0.05, LINE);
    oval(g, -0.22, -0.05, 0.045);
    ink(g, LINE);
    line(g, [-0.08, -0.12, -0.03, 0, -0.08, 0.12], 0.04, LINE);
  }
  g.restore();
}

// ================================================================ 미리 구운 무대: 화면 크기가 바뀔 때만 다시 굽는다
const MAX_PIXELS = 5e6; // 배경 한 장의 최대 화소(아주 큰 화면에서 메모리를 아낀다)
export class Backdrop {
  /** 한 겹 구울 때마다 쉬어 가며 굽는다. 이미 구운 겹은 건너뛴다. X 좌우, top 위, bottom 아래로 보여야 하는 거리(m). res = 1m 당 실제 픽셀. */
  *layers({ X, top, bottom, res, floors }) {
    res = Math.min(res, Math.sqrt(MAX_PIXELS / (X * 2 * (top + bottom))));
    const key = [X, top, bottom, res, ...floors].map((v) => v.toFixed(2)).join();
    this.X = X;
    for (const [name, up, down, paint] of [
      ["back", top, bottom, (g) => paintBack(g, { X, top, floors })],
      ["awning", -ROLL + 0.03, 0.35 - OPEN, (g) => paintAwning(g, X)],
      ["sill", -ROLL + 0.15, 0.42, (g) => paintSill(g, X)],
      ["shutter", OPEN, 0.02, (g) => paintShutter(g, X)],
      ["counter", COUNTER + 0.45, -0.2, (g) => paintCounter(g, X)],
    ]) {
      if (this[name]?.key === key) continue;
      const c = document.createElement("canvas");
      c.width = Math.ceil(X * 2 * res);
      c.height = Math.ceil((up + down) * res);
      const g = c.getContext("2d");
      g.scale(res, res);
      g.translate(X, up);
      paint(g);
      this[name] = { key, c, up, w: c.width / res, h: c.height / res };
      yield;
    }
  }
  /** 구운 그림을 y(m, 아래가 +) 높이에 놓는다. */
  put(g, name, y = 0) {
    const q = this[name];
    g.drawImage(q.c, -this.X, y - q.up, q.w, q.h);
  }
  /** 차양을 open(0 말림 … 1 펼침)만큼 내려 그린다. */
  putAwning(g, y, open) {
    if (open < 0.03) return;
    const q = this.awning;
    g.drawImage(q.c, -this.X, y - q.up, q.w, q.h * open);
  }
  /** 셔터를 open(0 닫힘 … 1 열림)만큼 걷어 올려 그린다. */
  putShutter(g, y, open) {
    const q = this.shutter,
      k = 1 - open;
    if (k < 0.01) return;
    g.drawImage(q.c, 0, q.c.height * open, q.c.width, q.c.height * k, -this.X, y - q.up, q.w, q.h * k);
  }
}
