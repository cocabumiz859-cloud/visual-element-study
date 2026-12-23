// 무궁화 한 송이. 꽃은 미리 굽고 줄기와 잎은 매번 그린다(피어나는 움직임 때문에).
import { bake, put, dice } from "./paint.js";
const TAU = Math.PI * 2,
  { sin, cos, PI, max, min } = Math;
export const PINK = "#d9306f";

/** 꽃잎 하나: 밑동이 (0,0), 위로 50. 가장자리가 물결친다. */
function petalPath(g) {
  g.beginPath();
  g.moveTo(0, 2);
  g.bezierCurveTo(-9, -8, -27, -20, -25, -37);
  g.bezierCurveTo(-24, -46, -15, -50, -9, -48.5);
  g.quadraticCurveTo(-4, -47, 1, -50.5);
  g.bezierCurveTo(10, -54, 23, -49, 25, -37);
  g.bezierCurveTo(26, -22, 8, -9, 0, 2);
  g.closePath();
}
function paintBloom(g) {
  const r = dice(7);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.rotate((i / 5) * TAU + 0.12);
    petalPath(g);
    const q = g.createRadialGradient(0, 0, 4, 0, -4, 52);
    q.addColorStop(0, "#7d0d3a");
    q.addColorStop(0.24, "#a5174d");
    q.addColorStop(0.42, PINK);
    q.addColorStop(0.8, "#ee5f93");
    q.addColorStop(1, "#f990b5");
    g.fillStyle = q;
    g.fill();
    g.save();
    petalPath(g);
    g.clip();
    g.lineCap = "round"; // 가운데에서 뻗는 붉은 살과 잎맥
    for (let k = -4; k <= 4; k++) {
      const a = k * 0.16 + r(-0.03, 0.03),
        L = 26 - Math.abs(k) * 1.6 + r(-2, 4);
      g.strokeStyle = "#8b0f42";
      g.lineWidth = 2.6 - Math.abs(k) * 0.28;
      g.beginPath();
      g.moveTo(sin(a) * 3, -cos(a) * 3);
      g.quadraticCurveTo(sin(a) * L * 0.6, -cos(a) * L * 0.6, sin(a * 1.2) * L, -cos(a * 1.2) * L);
      g.stroke();
      g.strokeStyle = "rgba(255,214,228,.42)";
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(sin(a) * L, -cos(a) * L);
      g.quadraticCurveTo(sin(a * 1.3) * 38, -cos(a * 1.3) * 38, sin(a * 1.45) * 47, -cos(a * 1.45) * 47);
      g.stroke();
    }
    g.fillStyle = "rgba(110,6,48,.28)";
    g.beginPath();
    g.moveTo(0, 4);
    g.quadraticCurveTo(20, -20, 27, -44);
    g.lineTo(40, -30);
    g.lineTo(10, 10);
    g.fill();
    g.restore();
    petalPath(g);
    g.strokeStyle = "rgba(255,226,236,.7)";
    g.lineWidth = 1.1;
    g.stroke();
    g.restore();
  }
  // 꽃술 기둥
  g.save();
  g.rotate(0.35);
  g.strokeStyle = "#e9b85a";
  g.lineWidth = 6.4;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -19);
  g.stroke();
  g.strokeStyle = "#fff0b8";
  g.lineWidth = 4.2;
  g.beginPath();
  g.moveTo(-0.6, -1);
  g.lineTo(-0.6, -19);
  g.stroke();
  for (let i = 0; i < 26; i++) {
    const y = -3 - (i / 26) * 19,
      a = r(0, TAU),
      x = cos(a) * 5;
    g.fillStyle = i % 3 ? "#fff6cf" : "#f3cf6d";
    g.beginPath();
    g.arc(x, y + sin(a) * 1.5, r(1.3, 2.1), 0, TAU);
    g.fill();
  }
  g.fillStyle = "#fffbe6";
  g.beginPath();
  g.arc(0, -23.5, 2.8, 0, TAU);
  g.fill();
  g.restore();
}
function leaf(g, x, y, s, a, c, hi) {
  // 세 갈래로 살짝 파인 톱니 잎
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(s, s);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-5, -5);
  g.lineTo(-9, -9);
  g.lineTo(-8, -13);
  g.lineTo(-13, -17);
  g.lineTo(-8, -19);
  g.lineTo(-7, -25);
  g.lineTo(-3.4, -26);
  g.lineTo(0, -36);
  g.lineTo(3.4, -26);
  g.lineTo(7, -25);
  g.lineTo(8, -19);
  g.lineTo(13, -17);
  g.lineTo(8, -13);
  g.lineTo(9, -9);
  g.lineTo(5, -5);
  g.closePath();
  g.fillStyle = c;
  g.fill();
  g.strokeStyle = hi;
  g.lineWidth = 1.3;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, -1);
  g.lineTo(0, -29);
  g.moveTo(0, -9);
  g.lineTo(-6, -15);
  g.moveTo(0, -9);
  g.lineTo(6, -15);
  g.stroke();
  g.restore();
}
let bloom = null, // 구운 꽃송이
  bk = 0; //         구운 크기(px)
/** px: 꽃 지름의 최대 픽셀 */
export function bakeFlower(px) {
  if (bloom && bk >= px) return;
  bk = px;
  bloom = bake(-56, -56, 112, 112, px / 100, paintBloom);
}
/**
 * (x,y) 에 뿌리, 키 h. open 0..1 피어난 정도(1 을 조금 넘겨도 된다), sway 기울기, stem·stemHi 꽃대의 그늘색과 볕색
 */
export function drawFlower(g, x, y, h, { open = 1, sway = 0, stem = "#2f6b4a", stemHi = "#7fb87a" } = {}) {
  if (!bloom) bakeFlower(160);
  const k = h / 100,
    up = min(1, open * 1.6),
    top = -66 * up,
    bx = sway * 26 * up;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.lineCap = "round";
  g.strokeStyle = stem;
  g.lineWidth = 4.4;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(-3, top * 0.5, bx, top);
  g.stroke();
  const lo = max(0, min(1, open * 2));
  leaf(g, -1, top * 0.14, 0.95 * lo, -1.15 + sway * 0.3, stem, stemHi);
  leaf(g, 0, top * 0.24, 1.0 * lo, 1.05 + sway * 0.3, stem, stemHi);
  leaf(g, -1.4, top * 0.5, 0.72 * lo, -0.85 + sway * 0.4, stem, stemHi);
  const b = max(0, open * 1.5 - 0.5);
  g.translate(bx, top);
  g.rotate(sway * 0.5 + (1 - min(1, b)) * 1.6);
  if (b < 0.35) {
    g.fillStyle = stemHi;
    g.beginPath();
    g.ellipse(0, -5, 5, 8, 0, 0, TAU);
    g.fill();
    g.fillStyle = PINK;
    g.beginPath();
    g.ellipse(0, -11, 4, 7, 0, 0, TAU);
    g.fill();
  }
  if (b > 0) {
    const s = 0.62 * b;
    g.scale(s, s);
    put(g, bloom);
  }
  g.restore();
}
/** 꽃송이만(지름 약 100). 쥐가 얼굴을 끼워 넣고 꽃인 척할 때 쓴다. */
export const putBloom = (g) => {
  if (!bloom) bakeFlower(160);
  put(g, bloom);
};
/** 흩날리는 꽃잎 조각 */
export function petal(g, s, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, s * 0.5);
  g.bezierCurveTo(-s * 0.7, 0, -s * 0.45, -s * 0.7, 0, -s * 0.5);
  g.bezierCurveTo(s * 0.45, -s * 0.7, s * 0.7, 0, 0, s * 0.5);
  g.fill();
}
