// 고르기 화면 그림: 휘청이는 쟁반 탑을 이고 버티는 바로 그 순간.
// 세로로 긴 기둥에는 요리사부터 발끝까지 탑 전체를, 가로로 긴 칸에는 질린 얼굴과 칸 위로 뚫고 나가는 탑을. 제목은 왼쪽 아래에 얹힌다.
import { clamp, comma } from "../../core/kit.js";
import { C, price } from "./sim.js";
import { PAL, oval, price as priceText } from "./draw.js";
import { Sprites, pressed } from "./food.js";
import { drawHero, pose } from "./hero.js";
import { drawChef, person, FOLK } from "./people.js";
import { drawRays, paintAwning, paintSill, COUNTER, OPEN } from "./stage.js";

const MENU = [1, 0, 4, 2, 3, 5, 1, 4, 2, 0, 3, 5, 4, 1, 2, 3]; // 아래에서 위로 쌓인 음식 번호
const SWAY = 1.25; // 탑과 몸이 흔들리는 빠르기(rad/초)
const STALL = "#dd9200", // 좌판 앞판
  STALL_TOP = "#ffd45e"; // 좌판 윗면
const spr = new Sprites();

export default function poster(g, w, h, t) {
  const dpr = g.getTransform().a || 1;
  g.fillStyle = PAL.wall;
  g.fillRect(0, 0, w, h);
  (h > w ? tall : wide)(g, w, h, t, dpr);
}

/** 세로 기둥: 위에서 다음 쟁반을 내미는 요리사, 아래에서 버티는 아주머니, 그 사이에 휘는 탑. */
function tall(g, w, h, t, dpr) {
  const S = Math.min(w / 3, h / 8.2), // 1m 의 px
    ground = h - Math.max(118, h * 0.17),
    X = w / S, // 화면 밖까지 넉넉히
    sill = Math.min(ground / S - 0.95, 7.2), // 창턱 높이(m)
    n = clamp(Math.floor((sill - C.HEAD - 1.45) / C.H), 4, 15);
  spr.bake(S * dpr);
  g.save();
  g.translate(w * 0.52, ground);
  g.scale(S, S);
  drawRays(g, 0, -3.6, h / S, t * 0.12, 0.75);
  kitchen(g, X, sill, t);
  band(g, X, 1.62, 0, PAL.wallLo);
  crowd(g, w / 2 / S + 0.4, t);
  band(g, X, COUNTER, 0, STALL);
  band(g, X, COUNTER, COUNTER - 0.1, STALL_TOP);
  band(g, X, 0.3, -4, PAL.floor);
  band(g, X, 0.3, 0.22, PAL.floorHi);
  g.fillStyle = "rgba(107,46,0,.4)";
  oval(g, 0, 0.03, 0.46, 0.07);
  g.fill();
  hero(g, t);
  const top = tower(g, n, t, 0.62);
  g.restore();
  cash(g, n, w * 0.5, ground - (top + 0.62) * S, Math.min((w - 40) / 6.2, 60), t);
}

/** 가로 칸: 오른쪽에 가슴까지만 나온 주인공과 칸 위로 뚫고 나가는 탑, 왼쪽 위에는 돈. */
function wide(g, w, h, t, dpr) {
  const S = h / 2.6,
    X = w / S,
    size = Math.min(h * 0.22, w * 0.088);
  spr.bake(S * dpr);
  g.save();
  g.translate(w * 0.72, h + 0.8 * S);
  g.scale(S, S);
  drawRays(g, 0, -1.7, X, t * 0.12, 0.8);
  band(g, X, 1.36, 0, PAL.wallLo);
  for (const [x, who] of [[-1.02, 6], [1.02, 1], [1.72, 3]]) {
    g.save();
    g.translate(x, -0.72);
    person(g, FOLK[who], { face: -Math.sign(x) * 0.8, look: [-Math.sign(x), -0.9], mouth: 3, up: 0.9, bob: -Math.abs(Math.sin(t * 5 + who)) * 0.1 });
    g.restore();
  }
  band(g, X, 0.98, 0, STALL);
  band(g, X, 0.98, 0.9, STALL_TOP);
  hero(g, t);
  tower(g, 12, t, 1.5);
  g.restore();
  cash(g, 12, 18 + size * 3.1, h * 0.26, size, t);
}

/** 땅에서 높이 from → to (m) 사이를 채운 띠 */
function band(g, X, from, to, color) {
  g.fillStyle = color;
  g.fillRect(-X, -from, X * 2, from - to);
}
/** 2층 창: 요리사가 좌우로 왔다 갔다 하며 다음 쟁반을 내민다. */
function kitchen(g, X, sill, t) {
  const x = Math.sin(t * 0.8) * 0.25;
  g.save();
  g.translate(0, -sill);
  band(g, X, OPEN, -0.05, "#6e2413");
  g.save();
  g.translate(x, 0);
  drawChef(g, { look: 0, up: 0, mood: "wow", bob: Math.sin(t * 3) * 0.02 });
  g.restore();
  paintAwning(g, X);
  paintSill(g, X);
  g.translate(x, -0.03);
  spr.draw(g, 1, 1);
  g.restore();
}
/** 좌판 뒤에서 손을 흔드는 구경꾼들 */
function crowd(g, X, t) {
  for (let i = 0, x = -X; x < X; x += 0.72, i++) {
    g.save();
    g.translate(x, 0.05 - COUNTER);
    g.scale(0.86, 0.86);
    person(g, FOLK[(i * 4 + 2) % 9], {
      face: clamp(-x * 0.5, -0.8, 0.8),
      look: [clamp(-x, -1, 1), -0.9],
      mouth: 2 + (i % 2),
      up: 0.9,
      bob: -Math.abs(Math.sin(t * 5 + i * 1.7)) * 0.09,
    });
    g.restore();
  }
}
/** 두 팔을 휘저으며 버티는 주인공 */
function hero(g, t) {
  const turn = t * 9,
    r = 0.13;
  const hand = (side, phase) => [side * 0.6 + Math.cos(turn + phase) * r, -1.12 + Math.sin(turn + phase) * r];
  drawHero(
    g,
    pose({
      mood: "scare",
      t,
      look: [Math.sin(t * SWAY) * 0.5, -0.9],
      tilt: Math.sin(t * SWAY + 0.4) * 0.1,
      feet: [[-0.2, 0, 0], [0.2, 0, 0]],
      hair: [Math.sin(t * 2.5) * 0.012, 0],
      apron: Math.sin(t * SWAY) * 0.12,
      sweat: 1,
      hands: [hand(-1, 0), hand(1, 2.4)],
    }),
  );
}
/** 뱀처럼 휘는 탑. n 장, amp 꼭대기가 휘는 폭(m). 꼭대기 높이를 돌려준다. */
function tower(g, n, t, amp) {
  const bend = (k) => amp * (k / n) ** 1.5 * Math.sin(t * SWAY - k * 0.2 + 0.7);
  for (let i = 0; i < n; i++) {
    const food = MENU[i % MENU.length],
      slope = (bend(i + 1.5) - bend(i + 0.5)) / C.H;
    g.save();
    g.translate(bend(i + 1), -C.HEAD - i * C.H - Math.abs(Math.sin(t * 2.5 + i)) * 0.006);
    g.rotate(clamp(slope * 0.55, -0.24, 0.24));
    spr.draw(g, food, i === n - 1 ? 1 : pressed(food));
    g.restore();
  }
  return C.HEAD + n * C.H;
}
/** 두근거리는 돈: 실제로 n 장이면 이만큼이다. 큰돈은 빨강에 먹선 */
function cash(g, n, x, y, size, t) {
  const text = "₩" + comma(price(n)),
    hot = n > 10,
    beat = 1 + Math.max(0, Math.sin(t * 2.5)) ** 8 * 0.06;
  g.save();
  g.translate(x, y);
  g.rotate(-0.06 + Math.sin(t * SWAY) * 0.02);
  g.scale(beat, beat);
  priceText(g, text, 0, 0, size, hot ? { fill: "#fff", stroke: PAL.red, rim: true } : { fill: PAL.red, stroke: "#fff" });
  g.restore();
}
