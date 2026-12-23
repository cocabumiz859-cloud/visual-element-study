// 화면 위에 얹는 얇은 2D 판: 지름 숫자 하나, 그리고 끝났을 때 두 키를 견주는 선.
import { Spring, clamp, ease } from "../../core/kit.js";
import { sizeText } from "./kinds.js";

const FONT = '"Black Han Sans", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const HOT = [0.9, 0.36, 0.1]; // 크게 자란 순간 숫자가 달아오르는 색
const BEST = [1, 0.78, 0.2]; // 내 기록을 넘어선 뒤로는 끝까지 금빛 숫자
const INK = "#16323f",
  RED = "#e5402a",
  PAPER = "rgba(255,255,255,.92)";
const STEP = 8; // 두 키의 차이가 아무리 작아도 이만큼은 턱이 진다(px)
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v * 255)).join(",")},${a})`;

export class Hud {
  constructor(stage) {
    this.c = document.createElement("canvas");
    this.c.style.pointerEvents = "none";
    this.c.setAttribute("aria-hidden", "true");
    stage.querySelector("canvas")?.after(this.c);
    this.g = this.c.getContext("2d");
    this.pop = new Spring(1, 420, 17);
    this.reset();
    document.fonts.load('40px "Black Han Sans"', "0123456789.,cmk만억");
  }
  reset() {
    this.pop.set(1);
    this.heat = 0;
    this.shown = 0;
    this.record = false;
    this.glow = 0;
  }
  resize(W, H, dpr) {
    this.W = W;
    this.H = H;
    const d = Math.min(2, dpr);
    this.c.width = Math.round(W * d);
    this.c.height = Math.round(H * d);
    this.g.setTransform(d, 0, 0, d, 0, 0);
  }
  destroy() {
    this.c.remove();
  }
  clear() {
    this.g.clearRect(0, 0, this.W, this.H);
  }

  /** 커졌다! k 0~1 = 얼마나, hot = 대박 */
  bump(k, hot) {
    this.pop.kick(2 + k * 4.5);
    if (hot) this.heat = 1;
  }
  /** 내 기록을 넘어섰다 */
  crown() {
    this.record = true;
    this.pop.kick(8);
  }
  step(dt, show) {
    this.pop.step(dt);
    this.pop.x = clamp(this.pop.x, 0.8, 1.32);
    this.heat = Math.max(0, this.heat - dt * 2.2);
    this.glow += ((this.record ? 1 : 0) - this.glow) * Math.min(1, dt * 14);
    this.shown += (show - this.shown) * Math.min(1, dt * 12);
  }

  /** 지름 숫자: 위쪽 가운데 하나 */
  number(cm, ink) {
    if (this.shown < 0.02) return;
    const g = this.g,
      wide = this.W > this.H,
      size = wide ? clamp(this.H * 0.115, 56, 100) : clamp(this.W * 0.2, 58, 96),
      [n, u] = sizeText(cm),
      gap = size * 0.06,
      small = size * 0.5;
    g.save();
    g.globalAlpha = this.shown;
    g.translate(this.W / 2, (wide ? 0.105 : 0.085) * this.H + size * 0.1);
    g.scale(this.pop.x, this.pop.x);
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    const width = (t, px) => {
        g.font = `${px}px ${FONT}`;
        return g.measureText(t).width;
      },
      w1 = width(n, size),
      x = -(w1 + gap + width(u, small)) / 2;
    const color = ink.map((v, i) => {
      const base = v + (BEST[i] - v) * this.glow;
      return base + (HOT[i] - base) * this.heat * (1 - this.glow);
    });
    g.lineWidth = size * 0.13;
    g.strokeStyle = color[1] > 0.5 ? "rgba(9,38,46,.86)" : "rgba(255,255,255,.84)";
    g.fillStyle = css(color);
    const write = (t, px, tx, ty) => {
      g.font = `${px}px ${FONT}`;
      g.strokeText(t, tx, ty);
      g.fillText(t, tx, ty);
    };
    write(n, size, x, 0);
    write(u, small, x + w1 + gap, size * 0.17);
    g.restore();
  }

  /**
   * 끝난 장면. ball 사라진 공의 자리, foe 부딪힌 것, safe 살 수 있던 자리(모두 화면 px), k 나타난 뒤 흐른 초.
   *   height  아깝게 모자람 → 공 꼭대기 선과 상대 꼭대기 선을 나란히 긋고 그 사이를 칠한다
   *   side    한참 큰 것에 박음 → 얼마나 비켰어야 했는지 화살표로
   */
  compare({ ball, foe, safe, mode, k }) {
    const g = this.g,
      k1 = ease.out3(clamp(k / 0.35)),
      k2 = ease.out3(clamp((k - 0.25) / 0.45));
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.globalAlpha = k1;
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.setLineDash([2, 11]);
    g.beginPath();
    g.arc(ball.x, ball.y, ball.r, 0, 7);
    g.stroke();
    g.setLineDash([]);
    if (mode === "height") this.#heights(ball, foe, k1, k2);
    else this.#aside(ball, safe, k2);
    g.restore();
  }
  #line(draw, width, color) {
    const g = this.g;
    for (const [w, c] of [[width + 4, PAPER], [width, color]]) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      draw(g);
      g.stroke();
    }
  }
  /** 공 쪽은 공 꼭대기에 먹색, 상대 쪽은 상대 꼭대기에 빨강. 가운데 생기는 턱이 모자란 만큼이다. */
  #heights(ball, foe, k1, k2) {
    const d = foe.x < ball.x ? -1 : 1,
      mid = (ball.x + d * ball.r * 0.8 + foe.x - d * foe.r) / 2 + d * 2,
      from = ball.x - d * (ball.r + 14),
      to = foe.x + d * (foe.r + 14),
      up = ball.top - Math.max(STEP, ball.top - foe.top),
      g = this.g;
    if (k2 > 0) {
      g.fillStyle = RED;
      g.globalAlpha = k2 * 0.35;
      g.fillRect(Math.min(mid, to), up, Math.abs(to - mid) * k2, ball.top - up);
    }
    g.globalAlpha = 1;
    this.#line((c) => (c.moveTo(from, ball.top), c.lineTo(from + (mid - from) * k1, ball.top)), 5, INK);
    if (k2 > 0) this.#line((c) => (c.moveTo(mid, ball.top), c.lineTo(mid, up), c.lineTo(mid + (to - mid) * k2, up)), 5, RED);
  }
  #aside(ball, safe, k) {
    const g = this.g,
      x = ball.x + (safe.x - ball.x) * k,
      y = ball.y,
      d = Math.sign(safe.x - ball.x) || 1;
    g.globalAlpha = k;
    g.lineWidth = 5;
    g.strokeStyle = INK;
    g.beginPath();
    g.arc(x, safe.y, safe.r, 0, 7);
    g.stroke();
    if (Math.abs(x - ball.x) > 6)
      this.#line(
        (c) => {
          c.moveTo(ball.x, y);
          c.lineTo(x, y);
          c.moveTo(x - d * 13, y - 12);
          c.lineTo(x, y);
          c.lineTo(x - d * 13, y + 12);
        },
        6,
        RED,
      );
  }
}
