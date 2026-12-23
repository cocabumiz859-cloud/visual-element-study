// 화면에 뜨는 것 셋: 지금 이고 있는 값(탑 꼭대기 옆, 함께 흔들린다), 벌어 둔 돈(매달린 간판), 매달린 시계. 모두 화면 px 로 그린다.
import { TAU, clamp, damp, inv, Spring, comma } from "../../core/kit.js";
import { C } from "./sim.js";
import { INK, PAL, ink, oval, box, line, money, price } from "./draw.js";

const HIDE = -1.6; // 위로 숨은 정도(자기 키의 배수)
const won = (v) => "₩" + comma(v);
/** 돈 글자의 폭(글자 크기의 배수). Jua 글자마다 잰 값이고, 여기 없는 숫자는 모두 0.615 */
const GLYPH = { "₩": 0.8, ",": 0.285, 1: 0.41 };
export const moneyWidth = (text) => [...text].reduce((w, c) => w + (GLYPH[c] ?? 0.615), 0);
const coin = () => (Math.random() < 0.5 ? -1 : 1);

/** 장수가 늘수록 붉어지는 돈 글자. */
const STYLE = [
  { from: 11, fill: "#fff", stroke: PAL.red, rim: true }, // rim: 바깥에 먹선 한 겹 더
  { from: 8, fill: PAL.red, stroke: "#fff" },
  { from: 5, fill: "#b8241c", stroke: "#fff" },
  { from: 0, fill: INK, stroke: "#fff" },
];
const styleOf = (n) => STYLE.find((q) => n >= q.from);
/** 지금 이고 있는 값. 탑 꼭대기 옆에서 함께 흔들리고, 두 배가 될 때마다 쾅 부푼다. */
export class PriceTag {
  constructor() {
    this.pop = new Spring(1, 420, 15);
    this.rot = new Spring(0, 160, 10);
    this.reset();
  }
  reset() {
    this.t = 0;
    this.n = 0;
    this.value = 0;
    this.text = "";
    this.show = 0; // 0 숨음 … 1 보임
    this.side = 1; // 탑의 어느 쪽에 붙는가
    this.stay = 0; // 이 시간 동안은 쪽을 바꾸지 않는다(반대쪽에 "착!" 이 떠 있다)
    this.k = 1; // side 를 부드럽게 따라가는 값
    this.up = 0; // 0 옆자리 … 1 탑 위(왕관)
    this.size = 30;
    this.x = this.y = this.room = 0;
    this.W = 390; // 화면 폭
    this.pop.set(1);
    this.rot.set(0);
  }
  /** 두 배가 되는 순간. power 1 보통, 1.7 착! */
  bump(n, value, power) {
    this.n = n;
    this.value = value;
    this.show = 1;
    this.pop.kick(5.5 * power + n * 0.35);
    this.rot.kick(coin() * 1.6 * power);
  }
  /** (x,y) 꼭대기의 화면 자리, S = 1m 의 px */
  update(dt, s, x, y, S, W, H, danger) {
    this.t += dt;
    this.n = s.n;
    this.W = W;
    this.pop.step(dt);
    this.rot.step(dt);
    this.show = damp(this.show, s.n && !s.over && !s.unload ? 1 : 0, 14, dt);
    if (!s.n) return;
    this.text = won(this.value);
    const screen = Math.min(W, H),
      big = clamp(screen / 560, screen < 390 ? 0.7 : 0.86, 1.8),
      half = S * 0.5,
      beside = () => (this.side > 0 ? W - x : x) - half - 14; // 옆자리의 폭
    this.size = damp(this.size, Math.min((30 + this.n * 2.9) * big, (W - 34) / moneyWidth(this.text)), 16, dt);
    const w = moneyWidth(this.text) * this.size;
    this.stay -= dt;
    // 넓은 쪽에 붙는다. 탑이 낮아 숫자가 작을 때는 자리가 모자랄 때만 옮긴다(잰걸음마다 쟁반 앞을 오가지 않게)
    if (this.stay <= 0 && (this.n > 4 || beside() < w)) {
      if (x > W * 0.56) this.side = -1;
      else if (x < W * 0.44) this.side = 1;
    }
    this.k = damp(this.k, this.side, 10, dt);
    // 옆자리에 들어가면 옆에, 숫자가 너무 커지면 왕관처럼 탑 위로 떠오른다
    const room = beside();
    this.up = damp(this.up, clamp((w - room) / (w * 0.22)), 9, dt);
    const shiver = danger > 0.6 ? inv(0.6, 1, danger) * 3 : 0;
    this.x = clamp(x + this.k * (half + 6 + w / 2), w / 2 + 14, W - w / 2 - 14) + Math.sin(this.t * 71) * shiver;
    this.y = Math.max(y - this.size * 0.22 - this.up * (S * 0.62 + this.size * 0.28), 76) + Math.cos(this.t * 83) * shiver;
    this.room = clamp((2 * Math.min(this.x, W - this.x)) / (w + this.size * 0.4) - 1, 0, 0.3); // 화면 밖으로 넘치지 않고 옆으로 부풀 수 있는 여유
  }
  draw(g) {
    if (this.show < 0.05 || !this.text) return;
    const k = Math.max(0.05, this.pop.x * this.show),
      half = (moneyWidth(this.text) * this.size) / 2,
      swell = Math.max(0, k - 1) * half * (1 - this.up), // 부풀 때 탑을 파고들지 않게 바깥쪽으로 밀린다
      edge = Math.min(half * k + this.size * 0.16, this.W / 2); // 화면 밖으로는 나가지 않는다
    g.save();
    g.translate(clamp(this.x + this.k * swell, edge, this.W - edge), this.y);
    g.rotate(-0.05 * this.k + this.rot.x * 0.05);
    g.scale(k, k);
    price(g, this.text, 0, 0, this.size, styleOf(this.n));
    g.restore();
  }
  /** 테이블에 닿은 순간: 보이던 그대로(자리·크기·색)를 넘겨주고 사라진다. */
  hand() {
    const { x, y, size, text, n, room } = this;
    this.show = 0;
    return { x, y, size, text, room, ...styleOf(n) };
  }
  /** 무너질 때: 글자마다 자리를 돌려준다. */
  letters() {
    const w = moneyWidth("0") * this.size;
    return [...this.text].map((c, i) => ({ c, x: this.x + (i - (this.text.length - 1) / 2) * w }));
  }
}

/** 벌어 둔 돈: 줄에 매달린 흰 간판. 동전이 꽂힐 때마다 흔들린다. 가로 화면은 오른쪽 위, 세로 화면은 가운데 위. */
export class MoneySign {
  constructor() {
    this.swing = new Spring(0, 60, 3.2);
    this.pop = new Spring(1, 460, 17);
    this.drop = new Spring(HIDE, 90, 11);
    this.reset();
  }
  reset() {
    this.shown = 0; // 지금까지 센 돈
    this.text = won(0); // 간판에 적힌 글자
    this.record = false; // 최고 기록을 넘어선 판은 간판이 빨갛게 달아오른다
    this.w = 0;
    this.swing.set(0);
    this.pop.set(1);
    this.drop.set(HIDE);
  }
  /** left: 시계가 차지한 왼쪽 폭 */
  layout(W, H, left) {
    this.wide = W > H;
    this.fs = this.wide ? clamp(H * 0.053, 26, 60) : clamp(W * 0.082, 24, 54);
    this.h = this.fs * 1.5;
    this.top = this.fs * (this.wide ? 0.65 : 0.5);
    this.W = W;
    this.left = left;
  }
  hit(part) {
    this.shown += part;
    this.pop.kick(2.6);
    this.swing.kick(coin() * 0.5);
  }
  update(dt, real, away) {
    this.swing.step(dt);
    this.pop.step(dt);
    this.drop.t = away ? HIDE : 0;
    this.drop.step(dt);
    if (Math.abs(real - this.shown) < 1) this.shown = real;
    this.text = won(Math.round(this.shown / C.BASE) * C.BASE); // 세는 동안에도 천 원 단위로
    const w = (moneyWidth(this.text) + 0.9) * this.fs;
    this.w = w > this.w ? w : damp(this.w, w, 18, dt);
    this.x = this.wide ? this.W - 34 - Math.max(this.w, this.fs * 5) / 2 : Math.max(this.W / 2, this.left + 10 + this.w / 2);
    this.y = this.top + this.h / 2;
  }
  draw(g) {
    if (this.drop.x < -1.3) return;
    const { w, h, fs, top, record } = this,
      swell = 1 + (this.pop.x - 1) * 0.35;
    const board = () => box(g, -w / 2, -h / 2, w, h, 10);
    g.save();
    g.translate(this.x, this.drop.x * (top + h + 10) - 10);
    g.rotate(this.swing.x * 0.12);
    for (const side of [-1, 1]) line(g, [side * (w / 2 - 14), 0, side * (w / 2 - 14), top + 14], 3.5);
    g.translate(0, top + 10 + h / 2);
    g.scale(swell, swell);
    board();
    ink(g, record ? PAL.red : "#fffaf0");
    g.save();
    board();
    g.clip();
    g.fillStyle = record ? "#ffd83a" : PAL.red;
    g.fillRect(-w / 2, h / 2 - 7, w, 8);
    g.restore();
    board();
    ink(g, null, 4.5);
    money(g, this.text, 0, -1, fs, record ? "#fff" : INK, null);
    g.restore();
  }
}

/** 천장에 매달린 둥근 시계. 마지막 10초에는 붉어지고 커지며, 똑딱일 때마다 흔들린다. */
export class HangingClock {
  constructor() {
    this.drop = new Spring(HIDE, 90, 11);
    this.swing = new Spring(0, 70, 3.4);
    this.side = 1;
  }
  reset() {
    this.drop.set(HIDE);
    this.swing.set(0);
  }
  layout(W, H) {
    const wide = W > H;
    this.r = clamp(Math.min(W * 0.085, H * 0.06), 24, 64);
    this.rod = this.r * (wide ? 0.55 : 0.38);
    this.x = this.r * 1.35 + (wide ? 26 : 8);
    this.right = this.x + this.r * 1.1;
  }
  tick(power) {
    this.side = -this.side;
    this.swing.kick(this.side * power);
  }
  update(dt, away) {
    this.drop.t = away ? HIDE : 0;
    this.drop.step(dt);
    this.swing.step(dt);
  }
  /** k = 하루가 지난 정도 0..1, hot = 막판의 붉은 기운 0..1 */
  draw(g, k, hot, t) {
    if (this.drop.x < -1.4) return;
    const r = this.r * (1 + hot * 0.22);
    g.save();
    g.translate(this.x, this.drop.x * (this.rod + r * 2) - 8);
    g.rotate(this.swing.x * 0.1);
    line(g, [0, 0, 0, this.rod + 14], 3.5);
    g.translate(0, this.rod + 8 + r);
    drawClock(g, r, k, hot, t);
    g.restore();
  }
}

/** 시계 그림. k=0(12시)…1(1시), hot 0..1 = 마지막 10초의 붉은 기운. 가운데가 원점, 반지름 r */
function drawClock(g, r, k, hot, t) {
  const at = (turn, q) => [Math.sin(turn * TAU) * r * q, -Math.cos(turn * TAU) * r * q];
  g.save();
  if (hot) {
    const beat = 1 + Math.max(0, Math.sin(t * TAU)) ** 6 * 0.1 * hot; // 초마다 두근
    g.scale(beat, beat);
  }
  g.fillStyle = "rgba(150,80,0,.3)";
  oval(g, r * 0.1, r * 0.14, r * 1.05);
  g.fill();
  oval(g, 0, 0, r);
  ink(g, hot ? "#ffd9cf" : "#fffaf0", r * 0.17);
  oval(g, 0, 0, r * 0.92);
  ink(g, null, r * 0.1, hot ? PAL.red : PAL.mint);
  // 지나간 시간은 색칠된 부채꼴
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, r * 0.84, -Math.PI / 2, -Math.PI / 2 + k * TAU);
  g.closePath();
  g.fillStyle = hot ? "#ff8f7f" : "#ffdf80";
  g.fill();
  for (let i = 0; i < 12; i++) line(g, [...at(i / 12, i % 3 ? 0.76 : 0.68), ...at(i / 12, 0.82)], r * (i % 3 ? 0.05 : 0.09));
  line(g, [0, 0, ...at(k / 12, 0.42)], r * 0.13);
  line(g, [...at(k, -0.14), ...at(k, 0.7)], r * 0.09, PAL.red);
  oval(g, 0, 0, r * 0.1);
  ink(g, INK);
  g.restore();
}
