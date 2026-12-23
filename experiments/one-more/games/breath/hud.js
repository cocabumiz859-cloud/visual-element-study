// 화면의 유일한 계기: 해녀를 감싼 숨 고리. 그리고 그물 옆의 `합 × 개수`, 물 위에서 치솟는 돈, 물숨의 좁아지는 시야.
import { TAU, clamp, lerp, damp, ease, comma, Spring } from "../../core/kit.js";
import { RULE } from "./sim.js";
import { ORANGE } from "./shore.js";
import { Digits } from "./digits.js";

const FULL = RULE.breath;
const HATCH = RULE.dark / FULL; // 빗금(물숨 2초)이 고리에서 차지하는 몫
const LINE = 6.6; // 고리 굵기(px)
const DOT_GAP = 9; // 모자란 숨을 나타내는 점 사이(px)
const WHITE = "#ffffff",
  INK = "#07404d",
  NIGHT = "1,11,16";
// 숫자 도장들: 그물 옆의 합계(하양, 담는 순간의 살빛, 곱하기표의 옥빛, 물숨에 걸린 ×2 의 주황), 방금 늘어난 돈, 물 위에서 치솟는 돈(먹빛, 두 배의 주황), 날아드는 ×2
const SHADE = "rgba(2,28,38,.6)";
const TALLY = new Digits([28, 42], 0.17, SHADE, [WHITE, "#ffe2cf", "#cfe9e2", "#ff8648"]);
const GAIN = new Digits([28, 50], 0.2, SHADE, ["#ffdcc6"]);
const PAID = new Digits([76], 0.14, "rgba(255,255,255,.8)", [INK, ORANGE]);
const TWICE = new Digits([90], 0.18, WHITE, [ORANGE]);
let sharp = 0; // 도장을 구운 해상도
/** 도장을 굽는다. 글꼴이 도착했을 때(force)와 해상도가 올라갔을 때만 */
export function bakeDigits(dpr, force) {
  if (!force && dpr < sharp * 1.12) return;
  sharp = dpr;
  for (const d of [TALLY, GAIN, PAID, TWICE]) d.bake(dpr);
}
const angle = (f) => -Math.PI / 2 + clamp(f) * TAU; // 고리 위의 자리(0..1) → 12시에서 시계방향 각도

export class Ring {
  constructor() {
    this.reset();
  }
  reset() {
    this.show = 0; // 나타난 정도
    this.beat = 0; // 심장이 뛴 여운
    this.hot = 0; // 주황으로 바뀐 정도
    this.need = 0; // 부드럽게 따라가는 눈금
    this.pop = new Spring(0, 300, 16); // 큰 사건 때 튀는 크기
  }
  /** 심장이 뛴다 */
  thump(k = 1) {
    this.beat = Math.max(this.beat, k);
  }
  step(dt, s, on) {
    this.show = damp(this.show, on ? 1 : 0, on ? 9 : 14, dt);
    this.beat = damp(this.beat, 0, 7, dt);
    this.need = damp(this.need, s.need, 22, dt);
    this.hot = damp(this.hot, s.edged || s.out ? 1 : 0, 16, dt);
    this.pop.step(dt);
  }
  /**
   * (x, y) 를 중심으로 반지름 r(px). 12시에서 시계방향으로 채워진 것이 남은 숨,
   * 주황 구슬이 "여기서 곧장 올라가는 데 드는 숨". 구슬 앞 빗금 2초는 목숨을 거는 구간이다.
   */
  draw(g, x, y, r, s) {
    if (this.show < 0.02) return;
    const z = clamp(r / 92, 0.85, 1.25),
      W = LINE * z * (1 + this.beat * 0.45);
    const R = r * (0.7 + 0.3 * this.show) * (1 + this.beat * 0.045 + this.pop.x * 0.12);
    // 물숨에 들면 눈금판이 2초짜리로 바뀐다: 남은 2초와 남은 길
    const full = s.out ? RULE.dark : FULL,
      have = (s.out ? RULE.dark - s.dark : s.breath * FULL) / full,
      need = this.need / full;
    const hatch = s.out ? 0 : HATCH,
      last = Math.max(0, need - hatch),
      hot = this.hot > 0.5,
      main = hot ? ORANGE : WHITE;
    const spot = (a, rad) => [Math.cos(a) * rad, Math.sin(a) * rad];
    const arc = (a, b, width, color) => {
      if (b - a < 0.0005) return;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, R, angle(a), angle(b));
      g.stroke();
    };
    const bead = (a, rad, size, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(...spot(a, rad), size, 0, TAU);
      g.fill();
    };

    g.save();
    g.translate(x, y);
    g.globalAlpha = this.show;
    g.lineCap = "butt";
    arc(0, 1, W + 6 * z, "rgba(2,28,38,.2)");
    arc(0, 1, W * 0.4, "rgba(255,255,255,.14)");
    // 돌아갈 숨(가늘게)과 써도 되는 숨(굵게)
    arc(0, Math.min(have, last), hot ? W : W * 0.55, hot ? ORANGE : "rgba(255,255,255,.6)");
    arc(need, have, W, main);
    // 모자란 숨: 빗금까지 비어 있는 자리를 점으로 비워 보인다. 물방울 기둥을 타면 이 틈이 메워진다
    if (last > have) {
      const a0 = angle(have),
        a1 = angle(last),
        n = Math.floor(((a1 - a0) * R) / (DOT_GAP * z));
      for (let i = 1; i <= n; i++) bead(a0 + (i / (n + 0.5)) * (a1 - a0), R, 1.9 * z * (1 + this.beat * 0.5), "#ffb48e");
    }
    if (hatch) this.#hatch(g, R, W, z, angle(last), angle(need), angle(have));
    bead(angle(have), R, W * 0.78, main); // 숨의 끝
    if (need < 1) {
      // 눈금: 테왁 빛깔 구슬
      const a = angle(need);
      g.strokeStyle = WHITE;
      g.lineWidth = 3 * z;
      g.beginPath();
      g.moveTo(...spot(a, R - W * 0.9));
      g.lineTo(...spot(a, R + W * 1.3));
      g.stroke();
      bead(a, R + W * 2.1, 7.4 * z, WHITE);
      bead(a, R + W * 2.1, 5.6 * z, ORANGE);
    }
    g.restore();
  }
  /** 빗금 2초. 숨이 닿아 있는 곳은 또렷하게, 이미 지나간 곳은 흐리게 */
  #hatch(g, R, W, z, from, to, end) {
    const n = Math.max(3, Math.round(((to - from) * R) / (6.2 * z))),
      lean = 0.05,
      half = W * 0.85;
    for (const alive of [false, true]) {
      g.strokeStyle = alive ? ORANGE : "rgba(255,170,130,.4)";
      g.lineWidth = 2.7 * z;
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = lerp(from, to, i / n);
        if (a <= end !== alive) continue;
        g.moveTo(Math.cos(a - lean) * (R - half), Math.sin(a - lean) * (R - half));
        g.lineTo(Math.cos(a + lean) * (R + half), Math.sin(a + lean) * (R + half));
      }
      g.stroke();
    }
  }
}

/** 그물 옆 숫자 `900 × 6` */
const FINS = 0.27; // 곧게 섰을 때 오리발이 고리 밖으로 나오는 길이(고리 반지름의 몇 배). 합계는 그만큼 물러난다
const ABOVE = [28, 66], // 합계의 밑줄이 화면 위 끝, 아래 끝에서 떨어져 있어야 하는 거리(px): 혼자일 때, 늘어난 돈 한 줄이 함께 있을 때
  BELOW = [14, 58];
export class Tally {
  constructor() {
    this.reset();
  }
  reset() {
    this.sum = this.n = this.shown = 0; // 진짜 합, 개수, 지금 보여 주는 합(뒤따라 오른다)
    this.pop = new Spring(0, 420, 17);
    this.x = 0;
    this.side = -1; // 그물의 좌우 치우침, 고리의 위(-1) 아래(1)
    this.flank = -1; // 누운 전화기에서 고리의 왼쪽(-1) 오른쪽(1)
    this.low = false;
    this.tall = this.far = 0; // 몸이 곧게 선 정도와, 그것을 뒤따르는 합계의 물러남
    this.in = 0;
    this.warm = 0; // 자리를 옮긴 뒤 다시 나타나는 정도, 방금 담은 살빛
    this.room = 0; // 늘어난 돈에게 자리를 내준 정도
    this.rich = false; // 최고 기록을 넘어섰다: 끝까지 살빛으로 빛난다
    this.two = 0; // 물숨에 들어 두 배가 걸린 정도
    this.lure = new Spring(0, 260, 12); // 그 ×2 의 튐
    this.gain = null;
  }
  add(e, z) {
    this.sum = e.sum;
    this.n = e.n;
    this.pop.kick(5 + z * 9);
    this.warm = 1;
    this.gain = { v: e.gain, z, age: 0, life: 0.95 + z * 0.4 };
  }
  /** 물숨에 들었다: 지금 나가면 두 배다. 어둠 속에서 ×2 가 유혹한다. */
  dare() {
    this.two = 1;
    this.lure.kick(15);
  }
  /** 지금 나가면 신기록이다. */
  crown() {
    this.rich = true;
    this.pop.kick(16);
  }
  /** 숫자는 언제나 그물 쪽(가는 방향의 반대)에 있어 앞을 가리지 않는다. dx, dy = 해녀에서 그물까지(m), low = 누운 전화기(위아래에 자리가 없어 고리 옆에 쓴다) */
  place(dx, dy, low) {
    const side = dy > 0.4 ? 1 : dy < -0.4 ? -1 : this.side,
      flank = dx > 0.6 ? 1 : dx < -0.6 ? -1 : this.flank;
    if (low ? flank !== this.flank : side !== this.side) this.in = 0;
    this.side = side;
    this.flank = flank;
    this.low = low;
    this.x = dx;
    this.tall = clamp((Math.abs(dy) - 0.3) / 0.6);
  }
  step(dt) {
    this.pop.step(dt);
    this.lure.step(dt);
    this.warm = damp(this.warm, 0, 3, dt);
    this.in = damp(this.in, 1, 14, dt);
    this.far = damp(this.far, this.tall, 7, dt);
    this.room = this.gain ? damp(this.room, 1, 24, dt) : damp(this.room, 0, 4, dt);
    this.shown = Math.abs(this.sum - this.shown) < 1 ? this.sum : damp(this.shown, this.sum, 16, dt);
    if (this.gain && (this.gain.age += dt) > this.gain.life) this.gain = null;
  }
  /** (x, y)=해녀 자리, r=고리 반지름(px). 고리 바로 바깥에 합계를, 그 바깥에 방금 늘어난 돈을 쓴다. 둘 다 가는 앞길은 가리지 않는다. */
  draw(g, x, y, r, W, H, beat = 0, alpha = 1) {
    if (!this.n) return;
    const z = clamp(r / 98, 0.9, 1.2),
      s = this.side,
      gap = 6 * z;
    // 늘어난 돈이 떠 있는 동안에는 그 한 줄이 들어갈 자리를 화면 끝에 남겨 둔다. 낮은 창에서도 두 숫자가 겹치지 않는다
    const out = y + s * (r * (1 + FINS * this.far) + 34 * z) + (s > 0 ? 23 : 2) * z,
      base = this.low ? y + 12 * z : clamp(out, lerp(...ABOVE, this.room) * z, H - lerp(...BELOW, this.room) * z);
    const sum = comma(this.shown),
      n = String(this.n),
      warm = this.rich || this.warm > 0.4 ? 1 : 0; // 방금 담았거나 신기록이면 살빛
    const a = TALLY.width(sum, 24 * z),
      b = TALLY.width("×", 18 * z),
      c = TALLY.width(n, 34 * z),
      d = this.two ? TALLY.width("×2", 36 * z) + gap * 1.6 : 0,
      all = a + b + c + d + gap * 2;
    const past = r + (this.flank > 0 ? 38 : 20) * z, // 오른쪽에는 눈금이 고리 밖으로 나와 있다
      spot = this.low ? x + this.flank * (past + all / 2) : x + this.x * r * 0.25,
      cx = clamp(spot, all / 2 + 12, W - all / 2 - 12),
      left = cx - all / 2;
    // 담는 순간 저마다 제자리에서 튄다
    const bump = (text, at, size, k, fill) => TALLY.draw(g, text, at, base + size * 0.3 * (k - 1), size * k, fill);
    g.save();
    g.globalAlpha = this.in * alpha;
    bump(sum, left + a / 2, 24 * z, 1 + this.pop.x * 0.1, warm);
    bump("×", left + a + gap + b / 2, 18 * z, 1, 2);
    bump(n, left + all - d - c / 2, 34 * z, 1 + this.pop.x * 0.32, warm);
    if (this.two) {
      const k = 1 + this.lure.x * 0.5 + beat * 0.12; // 심장과 함께 뛴다
      bump("×2", left + all - (d - gap * 1.6) / 2, 36 * z, k, 3);
    }
    if (this.gain && alpha === 1) this.#gain(g, cx, base, z, W, H);
    g.restore();
  }
  /** 방금 늘어난 돈: 합계 바깥쪽에서 크게 튀어나와 합계 곁으로 다가붙었다가 스러진다. */
  #gain(g, cx, base, z, W, H) {
    const G = this.gain,
      k = G.age / G.life,
      full = (20 + G.z * 20) * z,
      size = full * (1 + 0.5 * Math.exp(-G.age * 14)),
      text = "+" + comma(G.v);
    const away = 26 * z * (1 - ease.out3(clamp(k * 1.6))), // 아직 다가붙지 않은 거리
      up = base - 36 * z - away,
      down = base + 12 * z + full * 0.8 + away;
    const y = this.low || this.side < 0 ? Math.max(size * 0.85, up) : Math.min(H - 12, down),
      half = GAIN.width(text, size) / 2 + 10,
      x = clamp(cx, half, W - half);
    g.globalAlpha = 1 - clamp((k - 0.6) / 0.4);
    GAIN.draw(g, text, x, y, size);
  }
}

/** 물 위로 나온 돈이 치솟는 시간표(초): 나타나 오른다 → 물숨이면 ×2 가 날아와 → 박히며 두 배 → 결과 글자에 자리를 비켜 준다 */
const PAY = { from: 0.14, grow: 0.28, stamp: 0.2, twice: 0.4, till: 0.76, away: 0.1 };
/** L = 마지막 장면, high = 숫자가 놓일 높이를 정하는 함수(솟은 정도 0..1 → y px) */
export function payout(g, W, L, high) {
  const T = L.pay - PAY.from;
  if (T < 0 || T > PAY.till || !L.n) return;
  const up = ease.out3(clamp(T / PAY.grow)),
    dbl = L.two ? ease.out3(clamp((T - PAY.twice) / PAY.grow)) : 0;
  const hit = L.two && T > PAY.twice ? Math.exp(-(T - PAY.twice) * 9) : Math.exp(-T * 10); // 숫자가 바뀌는 순간의 튐
  const size = (W < 600 ? 50 : 68) * (1 + 0.34 * hit + 0.18 * dbl),
    away = ease.in2(clamp((T - PAY.till + PAY.away) / PAY.away)), // 결과가 뜨기 직전, 그쪽으로 내려앉으며 스러진다
    y = Math.max(size * 0.62 + 8, high(up)) + away * size * 1.2,
    text = comma(L.total * up * (1 + dbl));
  g.globalAlpha = 1 - away;
  PAID.drawMid(g, text, W / 2, y, size, dbl > 0 ? 1 : 0); // 밝은 하늘 위의 먹빛 숫자. 두 배가 되면 테왁 빛깔로
  g.globalAlpha = 1;
  if (L.two) stamp(g, T, W, y, size, PAID.width(text, size) / 2);
}
/** 두 배가 되는 까닭: ×2 가 날아와 숫자에 박히는 순간 돈이 두 배로 뛴다. */
function stamp(g, T, W, y, size, half) {
  const fly = clamp((T - PAY.stamp) / (PAY.twice - PAY.stamp)),
    sink = clamp((T - PAY.twice) / 0.12);
  if (fly <= 0 || sink >= 1) return;
  const big = size * lerp(2.4, 1.05, ease.out3(fly)),
    k = ease.in2(sink);
  // 숫자의 오른쪽 어깨에서 날아든다. 위쪽에 자리가 없으면(가로 화면) 그만큼 옆으로 비켜 숫자를 가리지 않는다
  const y0 = Math.max(big * 0.62 + 6, y - size * 0.75),
    aside = lerp(0.72, 0.2, clamp((y - y0) / (size * 0.75))),
    x0 = Math.min(W - big * 0.75, W / 2 + half + big * aside);
  g.globalAlpha = Math.min(1, fly * 3) * (1 - k);
  TWICE.drawMid(g, "×2", lerp(x0, W / 2, k), lerp(y0, y, k), big * (1 - 0.4 * k));
  g.globalAlpha = 1;
}

/** 좁아지는 시야: (x, y) 둘레 반지름 r(px) 만 보이고 바깥은 어둡다. a = 짙기 */
const FALL = [
  [0, 0],
  [0.3, 0],
  [0.42, 0.22],
  [0.58, 0.7],
  [0.78, 0.96],
  [0.97, 1],
]; // [거리, 어두움]. 그 너머는 모두 캄캄하다
const FAINT = 0.03; // 가장 어두운 구석조차 이보다 옅으면 눈에 보이지 않는다. 화면을 통째로 칠하는 값만 든다
/** 거리 k 의 어두움 */
function fall(k) {
  const i = FALL.findIndex(([at]) => at >= k);
  if (i < 0) return 1;
  const [a, u] = FALL[Math.max(0, i - 1)],
    [b, v] = FALL[i];
  return lerp(u, v, (k - a) / (b - a || 1));
}
let shape = null; // 마지막으로 쓴 그라데이션. 가장자리의 어둠은 거의 움직이지 않으므로 다시 쓴다
export function iris(g, W, H, x, y, r, a = 1) {
  const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)); // 가장 먼 구석까지
  if (a * fall((far / Math.max(1, r)) * 0.42) < FAINT) return;
  const S = shape;
  if (!S || S.g !== g || Math.abs(S.x - x) > 0.3 || Math.abs(S.y - y) > 0.3 || Math.abs(S.r - r) > 0.3) {
    const f = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r) / 0.42);
    for (const [k, v] of FALL) f.addColorStop(k, `rgba(${NIGHT},${v})`);
    shape = { g, x, y, r, f };
  }
  g.globalAlpha = a;
  g.fillStyle = shape.f;
  g.fillRect(0, 0, W, H);
  g.globalAlpha = 1;
}
