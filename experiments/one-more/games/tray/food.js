// 은쟁반과 음식 여섯 가지. 게임에서는 미리 구워 둔 그림(Sprites)으로 찍는다.
// 쟁반의 원점은 바닥 가운데, 음식의 원점은 쟁반 윗면(BED) 가운데. 단위 m, 위가 -y.
import { TAU } from "../../core/kit.js";
import { PAL, ink, oval, box, poly, line, limb } from "./draw.js";

const L = 0.036, // 바깥 먹선
  l = 0.024; // 안쪽 먹선
const PLATE_W = 0.92, // 쟁반 그림의 폭
  PLATE_H = 0.085, // 쟁반 그림의 높이
  BED = -0.08; // 음식이 놓이는 높이

/** 은쟁반 옆모습: 넓은 은색 테두리와 좁은 바닥 */
export function plate(g) {
  box(g, -0.31, -0.045, 0.62, 0.045, 0.02);
  ink(g, PAL.steelLo, l);
  const rim = () => box(g, -PLATE_W / 2, -PLATE_H - 0.018, PLATE_W, 0.082, 0.036);
  rim();
  ink(g, "#eef4f6", l);
  g.save();
  rim();
  g.clip();
  g.fillStyle = "#a9b8c0"; // 아래쪽 그늘
  g.fillRect(-0.5, -0.052, 1, 0.05);
  g.fillStyle = "#cfdade"; // 비친 빛
  g.fillRect(0.12, -0.12, 0.12, 0.07);
  g.restore();
  line(g, [-0.4, -0.076, -0.1, -0.076], 0.018, "#fff");
  rim();
  ink(g, null, l);
}

// ---- 음식들. 실루엣이 서로 다르게(뚝배기·산봉우리·네모 줄·둥근 그릇·납작·젓가락)
/** 뚝배기 김치찌개: 벌건 국물에 두부와 파 */
function stew(g) {
  for (const s of [-1, 1]) {
    box(g, s * 0.29 - 0.05, -0.2, 0.1, 0.05, 0.02); // 손잡이
    ink(g, "#2a1d1a", L);
  }
  g.beginPath();
  g.moveTo(-0.27, -0.2);
  g.quadraticCurveTo(-0.29, -0.02, -0.17, 0);
  g.lineTo(0.17, 0);
  g.quadraticCurveTo(0.29, -0.02, 0.27, -0.2);
  g.closePath();
  ink(g, "#4a322b", L);
  g.beginPath(); // 뚝배기에 비친 빛
  g.moveTo(-0.23, -0.17);
  g.quadraticCurveTo(-0.24, -0.05, -0.16, -0.03);
  ink(g, null, 0.03, "#7a5648");
  g.beginPath(); // 국물
  g.moveTo(-0.26, -0.2);
  g.quadraticCurveTo(-0.2, -0.33, 0, -0.31);
  g.quadraticCurveTo(0.2, -0.33, 0.26, -0.2);
  g.closePath();
  ink(g, "#f0441f", L);
  for (const [x, y, r] of [[-0.12, -0.262, 0.2], [0.1, -0.27, -0.15]]) {
    g.save();
    g.translate(x, y);
    g.rotate(r);
    box(g, -0.05, -0.045, 0.1, 0.085, 0.015);
    ink(g, "#fff8e8", l);
    g.restore();
  }
  for (const [x, y] of [[0, -0.235], [0.19, -0.23], [-0.2, -0.225]]) {
    oval(g, x, y, 0.026, 0.02);
    ink(g, "#5cc04a", l * 0.7);
  }
  box(g, -0.29, -0.215, 0.58, 0.055, 0.026); // 뚝배기 테두리
  ink(g, "#5f4238", L);
}
/** 고봉밥과 김치 한 접시 */
function rice(g) {
  g.beginPath();
  g.moveTo(-0.3, -0.14);
  g.bezierCurveTo(-0.3, -0.44, 0.14, -0.44, 0.14, -0.14);
  g.closePath();
  ink(g, "#fffdf6", L);
  g.beginPath(); // 밥에 진 그늘
  g.moveTo(-0.27, -0.17);
  g.bezierCurveTo(-0.27, -0.24, -0.24, -0.28, -0.2, -0.31);
  g.bezierCurveTo(-0.2, -0.22, -0.12, -0.18, 0.1, -0.17);
  g.closePath();
  ink(g, "#e3e0d3");
  for (const [x, y, r] of [[-0.12, -0.3, 0.4], [-0.02, -0.33, -0.5], [0.05, -0.25, 0.8], [-0.07, -0.23, -0.2], [-0.17, -0.22, 0.9]])
    line(g, [x, y, x + Math.cos(r) * 0.03, y + Math.sin(r) * 0.03], 0.016, "#b9b4a4"); // 밥알
  g.beginPath(); // 스테인리스 공기
  g.moveTo(-0.32, -0.16);
  g.quadraticCurveTo(-0.31, -0.01, -0.2, 0);
  g.lineTo(0.04, 0);
  g.quadraticCurveTo(0.15, -0.01, 0.16, -0.16);
  g.closePath();
  ink(g, PAL.steel, L);
  line(g, [-0.28, -0.095, 0.12, -0.095], l * 0.8, PAL.steelLo);
  line(g, [-0.27, -0.13, -0.24, -0.05], 0.022, "#fff");
  g.beginPath(); // 김치
  g.moveTo(0.19, -0.07);
  g.quadraticCurveTo(0.22, -0.17, 0.29, -0.155);
  g.quadraticCurveTo(0.38, -0.17, 0.4, -0.07);
  g.closePath();
  ink(g, PAL.red, L * 0.9);
  line(g, [0.25, -0.12, 0.31, -0.105], 0.018, "#ffb199");
  box(g, 0.175, -0.075, 0.24, 0.05, 0.02);
  ink(g, "#fff", L * 0.9);
}
/** 계란말이 다섯 토막과 케첩 지그재그 */
function eggRoll(g) {
  box(g, -0.4, -0.05, 0.8, 0.05, 0.025);
  ink(g, "#fff", L);
  for (let i = 0; i < 5; i++) {
    g.save();
    g.translate(-0.265 + i * 0.132, -0.13);
    g.rotate(-0.16);
    box(g, -0.082, -0.09, 0.164, 0.175, 0.06);
    ink(g, "#ffdf4f", L);
    g.beginPath(); // 말린 결
    g.moveTo(0.03, 0.005);
    g.bezierCurveTo(0.03, -0.045, -0.045, -0.045, -0.042, 0.012);
    g.bezierCurveTo(-0.04, 0.055, 0.045, 0.06, 0.05, 0);
    ink(g, null, l * 0.85, "#c9781a");
    oval(g, -0.005, 0.005, 0.017);
    ink(g, i % 2 ? "#e8382c" : "#3fa34d");
    g.restore();
  }
  const ketchup = [-0.32, -0.205];
  for (let i = 0; i < 8; i++) ketchup.push(-0.27 + i * 0.078, i % 2 ? -0.165 : -0.225);
  line(g, ketchup, 0.05);
  line(g, ketchup, 0.028, PAL.red);
}
/** 비빔밥: 연두 멜라민 그릇에 색색 나물과 계란 */
function bibimbap(g) {
  g.beginPath();
  g.moveTo(-0.33, -0.15);
  g.bezierCurveTo(-0.24, -0.29, 0.24, -0.29, 0.33, -0.15);
  g.closePath();
  ink(g, "#ff8a1f", L);
  g.save();
  g.clip();
  // 나물마다 [색, 왼쪽, 오른쪽]
  for (const [color, a, b] of [
    ["#3f9a3d", -0.3, -0.17],
    ["#ff8a1f", -0.17, -0.03],
    ["#fff4d6", -0.05, 0.09],
    ["#8a5230", 0.07, 0.2],
    ["#3f9a3d", 0.17, 0.31],
  ]) {
    poly(g, [a, -0.1, a + 0.05, -0.32, b + 0.02, -0.32, b, -0.1]);
    ink(g, color, l * 0.8);
  }
  g.restore();
  g.beginPath(); // 계란 흰자
  g.moveTo(-0.16, -0.215);
  g.quadraticCurveTo(-0.13, -0.275, 0, -0.27);
  g.quadraticCurveTo(0.13, -0.275, 0.17, -0.215);
  g.quadraticCurveTo(0.08, -0.19, 0, -0.2);
  g.quadraticCurveTo(-0.09, -0.185, -0.16, -0.215);
  g.closePath();
  ink(g, "#fff", l);
  g.beginPath(); // 노른자
  g.ellipse(0.005, -0.24, 0.075, 0.062, 0, Math.PI, TAU);
  g.closePath();
  ink(g, "#ffb01f", l);
  oval(g, -0.02, -0.272, 0.015, 0.01);
  ink(g, "#fff");
  g.beginPath(); // 그릇
  g.moveTo(-0.38, -0.17);
  g.quadraticCurveTo(-0.33, 0, -0.16, 0);
  g.lineTo(0.16, 0);
  g.quadraticCurveTo(0.33, 0, 0.38, -0.17);
  g.closePath();
  ink(g, "#a5dc4e", L);
  for (const [x, y] of [[-0.2, -0.1], [-0.08, -0.06], [0.05, -0.11], [0.17, -0.065], [0.26, -0.115], [-0.27, -0.125]]) {
    oval(g, x, y, 0.012); // 멜라민 점무늬
    ink(g, "#4f8f1e");
  }
  line(g, [-0.31, -0.12, -0.24, -0.05], 0.022, "#dcf5a8");
}
/** 파전 두 장: 쪽파가 쟁반 밖으로 삐져나온다 */
function pancake(g) {
  for (const [x, y, a] of [[-0.42, -0.04, 2.9], [-0.44, -0.08, 3.35], [0.42, -0.04, 0.25], [0.44, -0.085, -0.2], [-0.4, -0.12, 3.7], [0.4, -0.13, -0.6]])
    limb(g, [x * 0.8, y, x + Math.cos(a) * 0.07, y + Math.sin(a) * 0.05], 0.028, "#4fb54a", l);
  // 한 장마다 [높이, 폭의 절반, 색]
  for (const [y, w, color] of [[-0.045, 0.43, "#e58f22"], [-0.105, 0.41, "#f0a433"]]) {
    const at = (k) => -w + (k / 6) * w * 2; // 왼쪽 끝에서 k 번째 물결
    g.beginPath();
    g.moveTo(-w, y);
    for (let i = 1; i <= 6; i++) g.quadraticCurveTo(at(i - 0.5), y + (i % 2 ? 0.075 : 0.045), at(i), y + 0.02 * (i % 2));
    g.quadraticCurveTo(w + 0.03, y - 0.045, w - 0.05, y - 0.05);
    g.lineTo(-w + 0.05, y - 0.05);
    g.quadraticCurveTo(-w - 0.03, y - 0.045, -w, y);
    g.closePath();
    ink(g, color, L);
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.75 + i * w * 0.46;
      line(g, [x, y - 0.03, x + w * 0.25, y + 0.022], 0.03, i % 2 ? "#4fb54a" : "#a85a14"); // 파와 탄 자국
    }
  }
  box(g, 0.02, -0.215, 0.2, 0.06, 0.025); // 간장 종지
  ink(g, "#fff", L * 0.9);
  oval(g, 0.12, -0.212, 0.08, 0.018);
  ink(g, "#5b2a16", l);
}
/** 국수: 청화 그릇에 젓가락이 꽂힌 채 */
function noodles(g) {
  for (const x of [0.2, 0.27]) limb(g, [x - 0.12, -0.2, x + 0.09, -0.385], 0.022, "#e0572e", l);
  g.beginPath();
  g.moveTo(-0.3, -0.17);
  g.bezierCurveTo(-0.27, -0.35, -0.05, -0.36, 0.05, -0.32);
  g.bezierCurveTo(0.2, -0.34, 0.29, -0.27, 0.3, -0.17);
  g.closePath();
  ink(g, "#fff0c4", L);
  g.save();
  g.clip();
  // 면발 타래마다 [가운데 x, y, 반지름들]
  for (const [x, y, radii] of [[-0.15, -0.2, [0.05, 0.09, 0.13]], [0.08, -0.2, [0.045, 0.085, 0.125]], [0.25, -0.17, [0.06]]])
    for (const r of radii) {
      g.beginPath();
      g.arc(x, y, r, Math.PI, TAU);
      ink(g, null, 0.017, "#d9a648");
    }
  g.restore();
  // 고명: [x, y, 기울기, 색]
  for (const [x, y, a, color] of [[-0.05, -0.3, 0.3, "#ffc21f"], [0, -0.31, -0.35, "#3fa34d"], [-0.09, -0.28, -0.1, PAL.red]]) {
    const dx = Math.cos(a) * 0.055,
      dy = Math.sin(a) * 0.055;
    line(g, [x - dx, y - dy, x + dx, y + dy], 0.03, color);
  }
  g.beginPath(); // 그릇
  g.moveTo(-0.37, -0.185);
  g.quadraticCurveTo(-0.33, 0, -0.15, 0);
  g.lineTo(0.15, 0);
  g.quadraticCurveTo(0.33, 0, 0.37, -0.185);
  g.closePath();
  ink(g, "#fff", L);
  g.save();
  g.clip();
  line(g, [-0.4, -0.145, 0.4, -0.145], 0.026, PAL.blue);
  for (let i = -2; i < 3; i++) {
    oval(g, i * 0.13, -0.075, 0.034, 0.03);
    ink(g, null, 0.016, PAL.blue);
  }
  g.restore();
}
const DISHES = [stew, rice, eggRoll, bibimbap, pancake, noodles];
/** 음식마다 원래 키(쟁반 위로 솟은 높이). 위에 쟁반이 얹히면 눌린다. */
const TALL = [0.32, 0.36, 0.23, 0.29, 0.2, 0.35];
/** 쟁반 사이 간격(gap)에 맞게 눌렸을 때의 키 비율 */
export const pressed = (i, gap = 0.25) => Math.min(1, (gap - PLATE_H + 0.012) / TALL[i]);

// ---- 미리 구워 둔 그림
const CELL = { w: 1.12, h: 0.66, base: 0.12 }; // 그림칸(m). base: 쟁반 바닥 아래로 남긴 자리
const UP = CELL.base - CELL.h; // 원점에서 그림칸 위쪽 끝까지
export class Sprites {
  constructor() {
    this.res = 0;
    this.food = [];
    this.plate = null;
  }
  /** res = 1m 당 실제 픽셀. 달라졌을 때만 다시 굽는다. */
  bake(res) {
    res = Math.ceil(res);
    if (res === this.res) return;
    this.res = res;
    const paint = (draw, y) => {
      const c = document.createElement("canvas");
      c.width = Math.ceil(CELL.w * res);
      c.height = Math.ceil(CELL.h * res);
      const g = c.getContext("2d");
      g.scale(res, res);
      g.translate(CELL.w / 2, y - UP);
      draw(g);
      return c;
    };
    this.food = DISHES.map((dish) => paint(dish, BED));
    this.plate = paint(plate, 0);
  }
  /** 음식 담긴 쟁반. press 음식의 키 비율(1 = 안 눌림), hop 음식이 쟁반에서 떠오른 높이(m) */
  draw(g, i, press = 1, hop = 0) {
    const wide = 1 + (1 - press) * 0.1; // 눌리면 옆으로 퍼진다
    g.drawImage(this.food[i], (-CELL.w / 2) * wide, BED - hop + (UP - BED) * press, CELL.w * wide, CELL.h * press);
    this.drawPlate(g);
  }
  drawPlate(g) {
    g.drawImage(this.plate, -CELL.w / 2, UP, CELL.w, CELL.h);
  }
  drawFood(g, i) {
    g.drawImage(this.food[i], -CELL.w / 2, UP, CELL.w, CELL.h);
  }
}
