// 이 게임의 그림체: 굵은 먹선 + 단색 면. 단위는 m(1 = 1m), 화면처럼 아래쪽이 +y 이고 땅이 y=0 이다.
import { TAU } from "../../core/kit.js";

export const INK = "#1d1a16";
export const PAL = {
  wall: "#ffc518",
  wallLo: "#f4ae00",
  floor: "#f29a12",
  floorHi: "#ffb52e",
  red: "#e8382c",
  redLo: "#b8241c",
  white: "#fffaf0",
  skin: "#ffcb9a",
  skinLo: "#f0a877",
  cheek: "#ff8a75",
  hair: "#3b2219",
  hairHi: "#80503a",
  mint: "#4fd1ae",
  mintLo: "#2fa98a",
  pink: "#ff3f87",
  pinkLo: "#d42068",
  blue: "#2c63d8",
  blueLo: "#1c449c",
  steel: "#e4ebee",
  steelLo: "#aab7be",
};

/** 지금까지 만든 길을 칠하고 테두리를 긋는다. lw=0 이면 테두리 없음. */
export function ink(g, fill, lw = 0, line = INK) {
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (lw) {
    g.lineWidth = lw;
    g.strokeStyle = line;
    g.lineJoin = g.lineCap = "round";
    g.stroke();
  }
}
export function oval(g, x, y, rx, ry = rx, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
}
export function box(g, x, y, w, h, r = 0) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
export function poly(g, pts, close = true) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[i], pts[i + 1]);
  if (close) g.closePath();
}
/** 둥근 막대(팔다리). 먹선까지 한 번에. pts=[x,y,…] 를 부드럽게 잇는다. */
export function limb(g, pts, w, fill, lw) {
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  if (lw) {
    g.lineWidth = w + lw * 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  g.lineWidth = w;
  g.strokeStyle = fill;
  g.stroke();
}
export function line(g, pts, w, color = INK) {
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) i ? g.lineTo(pts[i], pts[i + 1]) : g.moveTo(pts[i], pts[i + 1]);
  g.lineWidth = w;
  g.strokeStyle = color;
  g.stroke();
}
/** 여러 동그라미를 한 덩어리로(뽀글머리·연기·구름). c=[x,y,r,…] */
export function cloud(g, c, fill, lw, edge = INK) {
  if (lw) {
    g.fillStyle = edge;
    g.beginPath();
    for (let i = 0; i < c.length; i += 3) {
      g.moveTo(c[i] + c[i + 2] + lw, c[i + 1]);
      g.arc(c[i], c[i + 1], c[i + 2] + lw, 0, TAU);
    }
    g.fill();
  }
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < c.length; i += 3) {
    g.moveTo(c[i] + c[i + 2], c[i + 1]);
    g.arc(c[i], c[i + 1], c[i + 2], 0, TAU);
  }
  g.fill();
}
/** 두 마디 팔: 어깨에서 손까지, 팔꿈치 자리를 돌려준다. bend=±1 굽는 쪽 */
export function elbow(ax, ay, bx, by, l1, l2, bend) {
  const dx = bx - ax,
    dy = by - ay,
    d = Math.min(Math.hypot(dx, dy) || 1e-6, (l1 + l2) * 0.999),
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l1 * l1 - a * a)),
    L = Math.hypot(dx, dy) || 1e-6;
  return [ax + (dx / L) * a - (dy / L) * h * bend, ay + (dy / L) * a + (dx / L) * h * bend];
}
/** 뾰족뾰족한 만화 폭발 무늬 길. */
export function burst(g, r0, r1, n, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU,
      r = i % 2 ? r0 : r1;
    i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}
/** 돈 글자. Jua 에는 ₩ 가 없어서 W 에 가로줄 두 개를 그어 만든다. (x,y)는 가운데. */
export function money(g, text, x, y, size, fill, stroke, w = 0.2) {
  g.font = `${size}px Jua, "Black Han Sans", sans-serif`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.lineJoin = g.lineCap = "round";
  const body = "W" + text.replace("₩", ""),
    full = g.measureText(body).width,
    W = g.measureText("W").width,
    x0 = x - full / 2,
    bars = () => {
      g.beginPath();
      for (const q of [-0.1, 0.09]) {
        g.moveTo(x0 - size * 0.03, y + size * q);
        g.lineTo(x0 + W, y + size * q);
      }
    };
  if (stroke) {
    g.strokeStyle = stroke;
    for (const k of [1, 0.82, 0.6]) {
      g.lineWidth = size * w * k; // 굵은 테 하나로는 6·8·9 의 작은 구멍에 바탕이 비친다
      g.strokeText(body, x0, y);
    }
    bars();
    g.lineWidth = size * (w + 0.075);
    g.stroke();
  }
  g.fillStyle = fill;
  g.fillText(body, x0, y);
  bars();
  g.lineWidth = size * 0.075;
  g.strokeStyle = fill;
  g.stroke();
}
/** 굵은 테를 두른 가격. rim 이면 테 바깥에 먹선을 한 겹 더(백만 원부터의 빨간 가격표) */
export function price(g, text, x, y, size, { fill, stroke, rim }) {
  if (rim) money(g, text, x, y, size, INK, INK, 0.46);
  money(g, text, x, y, size, fill, stroke, rim ? 0.32 : 0.28);
}
/** 외곽선 글자 한 덩어리. */
export function word(g, text, x, y, size, fill, stroke, w = 0.2) {
  g.font = `${size}px Jua, "Black Han Sans", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  if (stroke) {
    g.lineWidth = size * w;
    g.strokeStyle = stroke;
    g.strokeText(text, x, y);
  }
  g.fillStyle = fill;
  g.fillText(text, x, y);
}
