// 화면에 뜨는 것 넷: 지금 이고 있는 값(탑 꼭대기 옆, 함께 흔들린다), 방금 번 돈(별을 깔고 쾅), 벌어 둔 돈(매달린 간판), 매달린 시계. 모두 화면 px 로 그린다.
import { TAU, clamp, lerp, damp, inv, ease, Spring, comma } from "../../core/kit.js";
import { C } from "./sim.js";
import { INK, PAL, ink, oval, box, line, burst, money, price } from "./draw.js";

const HIDE = -1.6; // 위로 숨은 정도(자기 키의 배수)
const won = (v) => "₩" + comma(v);
/** 돈 글자의 폭(글자 크기의 배수). Jua 글자마다 잰 값이고, 여기 없는 숫자는 모두 0.615 */
const GLYPH = { "₩": 0.8, ",": 0.285, 1: 0.41 };
const moneyWidth = (text) => [...text].reduce((w, c) => w + (GLYPH[c] ?? 0.615), 0);
const coin = () => (Math.random() < 0.5 ? -1 : 1);

/** 장수가 늘수록 붉어지는 돈 글자. */
const STYLE = [
  { from: 11, fill: "#fff", stroke: PAL.red, rim: true }, // rim: 바깥에 먹선 한 겹 더
  { from: 8, fill: PAL.red, stroke: "#fff" },
  { from: 5, fill: "#b8241c", stroke: "#fff" },
  { from: 0, fill: INK, stroke: "#fff" },
];
const styleOf = (n) => STYLE.find((q) => n >= q.from);
const CROUCH = 0.52; // 쟁반이 내려올 때 가격표가 움츠러드는 배율
/** 지금 이고 있는 값. 탑 꼭대기 옆에서 함께 흔들린다. 쟁반이 내려오면 움츠려 비켜 주고, 받는 순간 두 배가 되어 쾅 돌아온다. */
export class PriceTag {
  constructor() {
    this.pop = new Spring(1, 420, 15);
    this.rot = new Spring(0, 160, 10);
    this.reset();
  }
  reset() {
    this.t = 0;
    this.n = 0;
    this.text = "";
    this.show = 0; // 0 숨음 … 1 보임
    this.side = 1; // 탑의 어느 쪽에 붙는가
    this.stay = 0; // 이 시간 동안은 쪽을 바꾸지 않는다(반대쪽에 "착!" 이 떠 있다)
    this.k = 1; // side 를 부드럽게 따라가는 값
    this.up = 0; // 0 옆자리 … 1 탑 위(왕관)
    this.low = 0; // 움츠린 정도 0..1
    this.jump = false; // 방금 커졌다: 자리도 단숨에 옮긴다
    this.full = this.size = 30; // 다 폈을 때와 지금의 글자 크기
    this.x = this.y = 0;
    this.W = 390; // 화면 폭
    this.room = 390; // 가장 크게 부풀 때 쓸 수 있는 폭
    this.pop.set(1);
    this.rot.set(0);
  }
  /** 두 배가 되는 순간. power 1 보통, 1.7 착! */
  bump(n, value, power) {
    this.n = n;
    this.text = won(value);
    this.show = 1;
    this.low = 0;
    this.jump = true;
    this.pop.kick(5.5 * power + n * 0.35);
    this.rot.kick(coin() * 1.6 * power);
  }
  /** (x,y) 꼭대기의 화면 자리, S = 1m 의 px, near: 쟁반이 막 내려앉으려 한다 */
  update(dt, s, x, y, S, W, H, danger, near) {
    this.t += dt;
    this.n = s.n;
    this.W = W;
    this.pop.step(dt);
    this.rot.step(dt);
    this.show = damp(this.show, s.n && !s.over && !s.unload ? 1 : 0, 14, dt);
    if (!s.n) return;
    const screen = Math.min(W, H),
      big = clamp(screen / 560, screen < 390 ? 0.7 : 0.86, 1.8),
      half = S * 0.5,
      wide = moneyWidth(this.text),
      beside = () => (this.side > 0 ? W - x : x) - half - 14; // 옆자리의 폭
    this.low = damp(this.low, near ? 1 : 0, near ? 26 : 8, dt);
    this.room = W > H ? beside() + 4 : W - 10; // 가로 화면은 늘 탑 옆에, 세로 화면은 넘치면 탑 위에
    this.full = damp(this.full, Math.min((30 + this.n * 2.9) * big, (this.room - 24) / (wide * 1.2)), 16, dt); // 쾅 부풀 자리를 남긴다
    this.size = this.full * lerp(1, CROUCH, this.low);
    const w = wide * this.size;
    this.stay -= dt;
    // 넓은 쪽에 붙는다. 탑이 낮아 숫자가 작을 때는 자리가 모자랄 때만 옮긴다(잰걸음마다 쟁반 앞을 오가지 않게)
    if (this.stay <= 0 && (this.n > 4 || beside() < w)) {
      if (x > W * 0.56) this.side = -1;
      else if (x < W * 0.44) this.side = 1;
    }
    this.k = damp(this.k, this.side, 10, dt);
    // 옆자리에 들어가면 옆에, 숫자가 너무 커지면 왕관처럼 탑 위로 떠오른다
    const up = clamp((w - beside()) / (w * 0.1));
    this.up = this.jump ? up : damp(this.up, up, 9, dt);
    this.jump = false;
    const shiver = danger > 0.45 ? inv(0.45, 1, danger) * 3.5 : 0;
    this.x = clamp(x + this.k * (half + 6 + w / 2), w / 2 + 14, W - w / 2 - 14) + Math.sin(this.t * 71) * shiver;
    this.y = Math.max(y - this.size * 0.22 - this.up * (S * 0.62 + this.size * 0.28), 76) + Math.cos(this.t * 83) * shiver;
  }
  draw(g) {
    if (this.show < 0.05 || !this.text) return;
    const style = styleOf(this.n),
      k = Math.max(0.05, this.pop.x * this.show),
      w = (moneyWidth(this.text) + (style.rim ? 0.5 : 0.3)) * this.size, // 테까지 친 폭
      kx = Math.min(k, this.room / w), // 부풀 때도 화면 밖으로 나가지 않는다. 옆이 막히면 위아래로 부푼다
      swell = (Math.max(0, kx - 1) * w * (1 - this.up)) / 2, // 탑을 파고들지 않게 바깥쪽으로 밀린다
      edge = (w * kx) / 2 + 5;
    g.save();
    g.translate(clamp(this.x + this.k * swell, edge, this.W - edge), this.y);
    g.rotate(-0.05 * this.k + this.rot.x * 0.05);
    g.scale(kx, Math.min(k, kx * 1.25));
    price(g, this.text, 0, 0, this.size, style);
    g.restore();
  }
  /** 테이블에 닿은 순간: 보이던 그대로(자리·크기·색)를 넘겨주고 사라진다. */
  hand() {
    const { x, y, size, text, n } = this;
    this.show = 0;
    return { x, y, size, text, look: styleOf(n) };
  }
  /** 무너질 때: 글자마다 자리를 돌려준다. */
  letters() {
    const w = moneyWidth("0") * this.size;
    return [...this.text].map((c, i) => ({ c, x: this.x + (i - (this.text.length - 1) / 2) * w }));
  }
}

const FLIGHT = 0.2; // 방금 번 돈이 간판까지 날아가는 시간
/** 방금 번 돈. 이고 있던 가격표가 쾅 부풀었다가(큰돈이면 별을 깔고) 간판으로 날아가 꽂힌다. */
export class Prize {
  constructor() {
    this.reset();
  }
  reset() {
    this.on = false;
  }
  /** from: PriceTag.hand(), to: 부풀 자리 {x, y, w 들어갈 폭, size 가장 큰 글자, tall 위로 늘린 배율}, stay: 머무는 시간, stars: 뒤에 까는 별의 겹 수(0..2) */
  bang(from, { x, y, w, size, tall }, stay, stars, rot) {
    const wide = moneyWidth(from.text);
    Object.assign(this, { on: true, t: 0, from, x, y, size: Math.min(size, w / wide), tall, wide, stay, stars, rot });
  }
  /** 간판에 꽂힌 프레임에만 참 */
  update(dt) {
    if (!this.on) return false;
    this.t += dt;
    this.on = this.t < this.stay + FLIGHT;
    return !this.on;
  }
  draw(g, sign) {
    if (!this.on) return;
    const { t, from, size, tall, stay, stars, wide } = this,
      come = ease.out3(clamp(t / 0.07)),
      go = ease.in3(clamp((t - stay) / FLIGHT)),
      slam = 1 + (stars > 1 ? 0.55 : 0.2) * Math.exp(-t * 26), // 별은 크게 나타나 제자리로 내리꽂힌다
      pop = 1 + 0.14 * Math.exp(-t * 11) * Math.sin(t * 34);
    g.save();
    g.translate(lerp(lerp(from.x, this.x, come), sign.x, go), lerp(lerp(from.y, this.y, come), sign.y, go));
    g.rotate(this.rot * (1 - go));
    if (stars) {
      const r = (wide * 0.5 + 0.75) * size * slam * (1 - go);
      for (let i = stars; i > 0; i--) {
        g.save();
        g.scale(1, 0.44 + tall * 0.1);
        burst(g, r * (0.62 + i * 0.12), r * (0.88 + i * 0.16), 15, i * 0.2 + t * (i > 1 ? 0.5 : -0.15));
        ink(g, i > 1 ? "#ffe14d" : PAL.red, size * 0.13);
        g.restore();
      }
    }
    const k = lerp(lerp(from.size, size, come) * pop, sign.fs, go);
    g.scale(1, lerp(1, tall, come * (1 - go)));
    price(g, from.text, 0, 0, k, stars ? { fill: "#fff", stroke: INK } : from.look);
    g.restore();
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
  /** 방금 번 돈이 통째로 날아와 쾅. k = 욕심의 크기 0..1 */
  slam(k) {
    this.pop.kick(5 + k * 12);
    this.swing.kick(coin() * (1 + k * 4));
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
