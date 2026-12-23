// 화면의 유일한 계기: 해녀를 감싼 숨 고리. 그리고 그물 옆의 `합 × 개수`와 물숨에 걸린 배수, 물 위에서 치솟는 돈, 물숨의 좁아지는 시야.
import { TAU, clamp, lerp, damp, ease, comma, Spring } from "../../core/kit.js";
import { RULE } from "./sim.js";
import { ORANGE } from "./shore.js";
import { Digits } from "./digits.js";

const FULL = RULE.breath;
const HATCH = RULE.dark / FULL; // 빗금(물숨 2초)이 고리에서 차지하는 몫
const LINE = 6.6; // 고리 굵기(px)
const TICKS = 48; // 숨이 끊긴 뒤 고리 한 바퀴를 이루는 빗금의 수
const DOT_GAP = 9; // 모자란 숨을 나타내는 점 사이(px)
const WHITE = "#ffffff",
  INK = "#07404d",
  NIGHT = "1,11,16";
// 숫자 도장들: 그물 옆의 합계(하양, 담는 순간의 살빛, 곱하기표의 옥빛), 물숨에 걸린 배수, 방금 늘어난 돈, 물 위에서 치솟는 돈(먹빛, 불어난 주황), 그 돈에 박히는 배수
const SHADE = "rgba(2,28,38,.6)";
const TALLY = new Digits([28, 42], 0.17, SHADE, [WHITE, "#ffe2cf", "#cfe9e2"]);
const WAGER = new Digits([66], 0.15, SHADE, ["#ff8648"]);
const GAIN = new Digits([28, 50], 0.2, SHADE, ["#ffdcc6"]);
const PAID = new Digits([76], 0.14, "rgba(255,255,255,.8)", [INK, ORANGE]);
const STAMP = new Digits([110], 0.16, WHITE, [ORANGE]);
/** 배수 쓰는 법: ×1.7, ×2 */
const times = (m) => "×" + (m % 1 ? m.toFixed(1) : m);
let sharp = 0; // 도장을 구운 해상도
/** 도장을 굽는다. 글꼴이 도착했을 때(force)와 해상도가 올라갔을 때만 */
export function bakeDigits(dpr, force) {
  if (!force && dpr < sharp * 1.12) return;
  sharp = dpr;
  for (const d of [TALLY, WAGER, GAIN, PAID, STAMP]) d.bake(dpr);
}
const WAVE = 0.5; // 고리에서 번진 테가 스러지기까지(초)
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
    this.waves = []; // 고리에서 번져 나가는 테들
  }
  /** 큰 순간: 고리에서 테 하나가 번져 나간다. k = 크기 */
  wave(k, color) {
    this.waves.push({ k, color, t: 0 });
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
    for (const w of this.waves) w.t += dt;
    if (this.waves[0]?.t > WAVE) this.waves.shift();
  }
  /**
   * (x, y) 를 중심으로 반지름 r(px). 12시에서 시계방향으로 채워진 것이 남은 숨,
   * 주황 구슬이 "여기서 곧장 올라가는 데 드는 숨". 구슬 앞 빗금 2초는 목숨을 거는 구간이다.
   * 숨이 끊기면 그 빗금 2초만 남는다: 고리 한 바퀴가 모두 빗금이 되어 하나씩 꺼지며 조여든다.
   */
  draw(g, x, y, r, s) {
    if (this.show < 0.02) return;
    const z = clamp(r / 92, 0.85, 1.25),
      W = LINE * z * (1 + this.beat * 0.45),
      gone = s.out ? s.dark / RULE.dark : 0;
    const R = r * (0.7 + 0.3 * this.show) * (1 + this.beat * 0.045 + this.pop.x * 0.12) * (1 - 0.4 * gone);
    const full = s.out ? RULE.dark : FULL,
      have = s.out ? 1 - gone : s.breath,
      need = this.need / full;
    const last = Math.max(0, need - HATCH),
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
    for (const { k, color, t } of this.waves) {
      const q = clamp(t / WAVE);
      g.globalAlpha = this.show * (1 - q) ** 1.4;
      g.strokeStyle = color;
      g.lineWidth = W * (0.5 + 1.1 * k) * (1 - q);
      g.beginPath();
      g.arc(0, 0, R * (1 + k * ease.out3(q)), 0, TAU);
      g.stroke();
    }
    g.globalAlpha = this.show;
    g.lineCap = "butt";
    arc(0, 1, W + 6 * z, "rgba(2,28,38,.2)");
    arc(0, 1, W * 0.4, "rgba(255,255,255,.14)");
    if (s.out) this.#hatch(g, R, W * 1.15, z * 1.6, TICKS, angle(0), angle(1), angle(have), 0.16);
    else {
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
      this.#hatch(g, R, W, z, Math.max(3, Math.round(((angle(need) - angle(last)) * R) / (6.2 * z))), angle(last), angle(need), angle(have));
    }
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
  /** 빗금 n 개로 그린 2초. 숨이 닿아 있는 곳은 또렷하게, 이미 지나간 곳은 흐리게(dim) */
  #hatch(g, R, W, z, n, from, to, end, dim = 0.4) {
    const lean = 0.05,
      half = W * 0.85;
    for (const alive of [false, true]) {
      g.strokeStyle = alive ? ORANGE : `rgba(255,170,130,${dim})`;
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
const BET = 60; // 물숨에 걸린 배수의 글자 크기(px). 합계보다 두 배 크다
const ABOVE = [38, 80], // 합계의 밑줄이 화면 위 끝, 아래 끝에서 떨어져 있어야 하는 거리(px): 혼자일 때, 늘어난 돈 한 줄이 함께 있을 때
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
    this.mult = 1; // 물숨에 들어 걸린 배수
    this.lure = new Spring(0, 260, 12); // 그 배수의 튐
    this.bet = { x: 0, y: 0, size: BET }; // 그 배수가 쓰인 자리(px). 수면을 뚫으면 여기서 튀어 오른다
    this.gain = null;
  }
  add(e, z) {
    this.sum = e.sum;
    this.n = e.n;
    this.pop.kick(5 + z * 9);
    this.warm = 1;
    this.gain = { v: e.gain, z, age: 0, life: 0.95 + z * 0.4 };
  }
  /** 물숨에 들었다: 지금 나가면 돈이 이만큼 불어난다. 어둠 속에서 배수가 유혹한다. */
  dare(mult) {
    this.mult = mult;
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
      bet = this.mult > 1 ? times(this.mult) : "",
      d = bet ? WAGER.width(bet, BET * z) + gap * 1.6 : 0,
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
    if (bet) {
      const B = this.bet;
      B.size = BET * z * (1 + this.lure.x * 0.4 + beat * 0.12); // 심장과 함께 뛴다. 개수를 덮지 않게 오른쪽으로 자란다
      B.x = left + all - d + gap * 1.6 + WAGER.width(bet, B.size) / 2;
      B.y = base - 11 * z;
      WAGER.drawMid(g, bet, B.x, B.y, B.size);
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
    const y = this.low || this.side < 0 ? Math.max(size * 0.85 + 10, up) : Math.min(H - 12, down),
      half = GAIN.width(text, size) / 2 + 10,
      x = clamp(cx, half, W - half);
    g.globalAlpha = 1 - clamp((k - 0.6) / 0.4);
    GAIN.draw(g, text, x, y, size);
  }
}

/** 물이 터진 뒤의 시간표(초): 솟구친 몸이 먼저 보인다 → 돈이 나타나(from) 오른다 → 날아온 배수가 박히며(hit) 불어난다 → 결과 글자에 자리를 비켜 준다 */
export const PAY = { from: 0.16, grow: 0.24, hit: 0.36, till: 0.64, away: 0.1 };
/** L = 마지막 장면(total, mult, risk, bet), y0 = 숫자가 놓일 높이(px), aside = 화면 한가운데의 몸에서 옆으로 비켜서는 거리(px). 0 이면 몸 위 한가운데 */
export function payout(g, W, H, L, y0, aside) {
  const T = L.pay - PAY.from,
    bet = L.mult > 1;
  if (T > PAY.till) return;
  const up = ease.out3(clamp(T / PAY.grow)),
    more = bet ? ease.out3(clamp((T - PAY.hit) / PAY.grow)) : 0;
  const jolt = more > 0 ? L.risk * Math.exp(-(T - PAY.hit) * 9) : Math.exp(-Math.max(0, T) * 10); // 숫자가 바뀌는 순간의 튐
  const size = Math.min(W < 600 ? 50 : 68, H * 0.14) * (1 + 0.34 * jolt + 0.18 * more * L.risk),
    away = ease.in2(clamp((T - PAY.till + PAY.away) / PAY.away)), // 결과가 뜨기 직전, 그쪽으로 내려앉으며 스러진다
    y = Math.max(size * 0.62 + 18, y0 - up * size * 0.5) + away * size * 1.2,
    text = comma(L.total * up * lerp(1, L.mult, more)),
    half = PAID.width(comma(L.total * L.mult), size) / 2,
    x = W / 2 + (aside && aside + half);
  if (T >= 0) {
    g.globalAlpha = 1 - away;
    PAID.drawMid(g, text, x, y, size, more > 0 ? 1 : 0); // 밝은 하늘 위의 먹빛 숫자. 불어나면 테왁 빛깔로
    g.globalAlpha = 1;
  }
  const most = Math.min(size * lerp(1.3, 2.4, L.risk), aside ? H : H * 0.15); // 낮은 화면에서는 작게: 솟구치는 얼굴을 가리지 않는다
  if (bet) stamp(g, L.pay / (PAY.from + PAY.hit), T - PAY.hit, W, x, y, size, most, half * (aside ? 0.4 : 1), L);
}
/** 돈이 불어나는 까닭: 고리 곁에 걸려 있던 배수가 물보라와 함께 튀어 올라 숫자의 오른쪽 아래에 떴다가(fly 0..1), 박히는 순간(hit 0초) 돈이 뛴다. most = 가장 커졌을 때의 글자 크기(px) */
function stamp(g, fly, hit, W, x, y, size, most, half, L) {
  const sink = ease.in2(clamp(hit / 0.12));
  if (sink >= 1) return;
  const text = times(L.mult),
    leap = ease.out3(clamp(fly / 0.7)),
    drop = ease.in2(clamp((fly - 0.7) / 0.3)),
    big = lerp(lerp(L.bet.size, most, leap), size * 1.1, drop),
    wide = STAMP.width(text, big) / 2;
  const y0 = y + size * 0.5 + big * 0.42,
    x0 = Math.min(W - wide - 14, x + half + wide * 0.5);
  g.globalAlpha = 1 - sink;
  STAMP.drawMid(g, text, lerp(lerp(L.bet.x, x0, leap), x, sink), lerp(lerp(L.bet.y, y0, leap), y, sink), big * (1 - 0.4 * sink));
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
