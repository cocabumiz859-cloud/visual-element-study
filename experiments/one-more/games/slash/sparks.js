// 베기 — 튀는 것들: 먹 방울, 눈알, 주인 잃은 칼, 주홍 빛살. 모두 core 의 Particles 에 담는다(단위 좌표).
import { R, TAU, clamp } from "../../core/kit.js";
import { INK, RED } from "./ink.js";
import { FEET, eyeball, put } from "./cast.js";

const { cos, sin } = Math;

// ---- 생김새 ------------------------------------------------------------------------
const rollingEye = (g, p, k, size) => {
  g.globalAlpha = clamp((1 - k) / 0.25);
  eyeball(g, p.x, p.y, size, p.rot);
};
/** 주인을 잃고 핑그르르 날아가는 칼(p.data 가 칼 그림). 주홍 칼은 "곧 내려친다"는 뜻이라 여기서는 언제나 먹빛이다. */
const flungBlade = (g, p, k) => {
  g.globalAlpha = clamp((1 - k) / 0.2);
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  g.scale(0.78, 0.78);
  g.translate(0, 3.8);
  put(g, p.data);
  g.restore();
};
/** 칼의 번쩍: 붓끝으로 콕콕 찍은 빛살. */
const glint = (g, p, k, size) => {
  g.globalAlpha = 1;
  for (let i = 0; i < 7; i++) {
    const a = p.rot + (i / 7) * TAU, c = cos(a), n = sin(a);
    const r0 = (4 + 5 * k) * size, r1 = r0 + (i % 2 ? 3.4 : 5.6) * (1 - k) * size, w = 0.62 * (1 - k) * size; // 안쪽 끝, 바깥 끝, 굵기
    g.beginPath();
    g.moveTo(p.x + c * r0 - n * w, p.y + n * r0 + c * w);
    g.lineTo(p.x + c * r1, p.y + n * r1);
    g.lineTo(p.x + c * r0 + n * w, p.y + n * r0 - c * w);
    g.fill();
  }
};

// ---- 뿌리기 ------------------------------------------------------------------------
/** 발밑에서 튀는 먹 n 방울. dir 쪽으로 빠르기 lo..hi. 곧바로 세상이 멎어도 한 점에 뭉쳐 있지 않게 조금 튄 채로 나온다. */
export function spray(fx, n, x, y, dir, lo, hi) {
  fx.emit(n, (p) => {
    const b = dir + R(-0.9, 0.9), k = R(lo, hi), vx = cos(b) * k, vy = sin(b) * k, t = R(0.02, 0.09);
    Object.assign(p, { color: INK, x: x + vx * t, y: y + vy * t, vx, vy, drag: 5, size: R(0.2, 0.75), life: R(0.25, 0.6) });
  });
}
/** 도깨비 하나가 터진다. a 획의 각도, last 마지막 놈인가, n 이번에 벤 수, blade 칼 그림 */
export function pop(fx, f, a, last, n, blade) {
  fx.emit(last ? 24 + n * 2 : 11, (p) => {
    const b = a + (R() + R() - 1) * 1.25, k = R(20, last ? 190 : 125);
    Object.assign(p, {
      kind: R() < 0.4 ? "streak" : "dot", w: 0.5, color: INK, x: f.x, y: f.y,
      vx: cos(b) * k, vy: sin(b) * k - 12, grav: 70, drag: 3.4,
      size: R(0.25, last ? 1.5 : 1), life: R(0.22, 0.62), fade: 2,
    });
  });
  fx.emit(2, (p, i) => {
    const b = a + R(-0.9, 0.9), k = R(45, 135), size = R(0.85, 1.1);
    Object.assign(p, {
      kind: rollingEye, size, end: size, x: f.x + (i - 0.5) * 3, y: f.y - 1.5,
      vx: cos(b) * k, vy: sin(b) * k * 0.7 - R(30, 60), grav: 190, drag: 1.6, vr: R(-14, 14), life: R(0.4, 0.75),
      floor: f.y + FEET + R(-1, 5) + Math.max(0, sin(b)) * k * 0.2, bounce: 0.5,
    });
  });
  if (f.st === "nap") return; // 졸던 놈은 칼을 쥐고 있지 않다
  fx.emit(1, (p) => {
    const b = a + R(-0.8, 0.8), k = R(35, 85);
    Object.assign(p, {
      kind: flungBlade, data: blade, size: 1, end: 1, x: f.x, y: f.y - 3,
      vx: cos(b) * k, vy: sin(b) * k * 0.6 - R(55, 85), grav: 200, drag: 0.8,
      rot: R(TAU), vr: R(12, 22) * (R() < 0.5 ? -1 : 1), life: R(0.6, 0.85),
      floor: f.y + FEET + R(-1, 4), bounce: 0.3,
    });
  });
}
/** 칼의 번쩍. 치켜들 때는 주홍, 받아 벨 때는 먹빛 */
export function flash(fx, x, y, color = RED, size = 1) {
  fx.emit(1, (p) => Object.assign(p, { kind: glint, x, y, color, size, end: size, life: 0.2, rot: R(TAU) }));
}
/** 받아친 칼이 획의 방향 a 로 높이 튕겨 난다. */
export function fling(fx, x, y, a, blade) {
  fx.emit(1, (p) => Object.assign(p, {
    kind: flungBlade, data: blade, size: 1, end: 1, x, y, vx: cos(a) * 70, vy: sin(a) * 30 - 105, grav: 170, drag: 0.4,
    vr: cos(a) < 0 ? -26 : 26, life: 1.1,
  }));
}
/** 주홍 번쩍을 거둔다(베인 칼은 더 번쩍이지 않는다). */
export function douse(fx) {
  for (const p of fx.a) if (p.kind === glint) p.age = p.life;
}
/** 검객이 베인 순간 터져 나오는 먹. */
export function bleed(fx, x, y, dir) {
  fx.emit(30, (p) => {
    const b = dir + R(-0.8, 0.8), k = R(30, 150);
    Object.assign(p, {
      color: INK, x, y, vx: cos(b) * k, vy: sin(b) * k - 20, grav: 90, drag: 3, size: R(0.3, 1.2), life: R(0.3, 0.7),
    });
  });
}
