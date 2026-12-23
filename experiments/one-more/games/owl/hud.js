// 화면 글자: 부엉이를 두르는 노래 열 글자, 달린 거리, 끝난 뒤의 "어디까지 눌렀나" 띠.
import { PINK } from "./flower.js";
import { LETTERS } from "./sim.js";
import { clamp, lerp, ease, damp, comma, R, TAU } from "../../core/kit.js";

const { sin, cos, PI, max, min, hypot } = Math;
const FONT = '"Black Han Sans", sans-serif';
export const CREAM = "#fff6e2",
  INK = "#0c2320";
const EYE = "#fff3b0",
  HOT = "#ffb627",
  PAD = "#e0705c"; //       쥐 발바닥 살
const TOES = [
  [-0.55, -0.12],
  [-0.2, -0.48],
  [0.2, -0.48],
  [0.55, -0.12],
];
export const STAMP = 0.2; // 끝난 뒤 시간 띠에 발바닥이 찍히는 때(초)
const FIRST = (172 * PI) / 180,
  LAST = (8 * PI) / 180, // 첫 글자와 "다"의 각도(오른쪽이 0, 반시계)
  TICKS = 40; //            호의 길이를 재는 눈금 수
const POP = 0.13; //  글자가 튀어나오는 시간
const BIG = 1.34; //  지금 부르는 글자의 크기
const SUNG = 0.85; // 다 부른 글자의 크기. 눈길은 아직 안 부른 점에 머물러야 한다
export const BAND = 1.35; // 끝난 뒤 글자 줄에서 귀깃까지의 틈(글자 크기 기준). 그 사이로 시간 띠가 지나간다
const INSET = 0.82; //       글자 줄에서 시간 띠까지(글자 크기 기준)

/** 글자 하나를 테두리까지 미리 굽는다(기준 크기 100px). */
function glyph(ch, k, fill, line, w, outer) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d"),
    pad = 26,
    y = pad + 92;
  g.font = `100px ${FONT}`;
  const tw = g.measureText(ch).width;
  c.width = Math.ceil((tw + pad * 2) * k);
  c.height = Math.ceil((116 + pad * 2) * k);
  g.scale(k, k);
  g.font = `100px ${FONT}`;
  g.textBaseline = "alphabetic";
  g.lineJoin = "round";
  if (outer) {
    g.lineWidth = w + 14;
    g.strokeStyle = outer;
    g.strokeText(ch, pad, y + 5);
  }
  g.lineWidth = w;
  g.strokeStyle = line;
  g.strokeText(ch, pad, y + 5); // 아래로 두꺼운 테두리
  g.strokeText(ch, pad, y);
  g.fillStyle = fill;
  g.fillText(ch, pad, y);
  return { c, w: c.width / k, h: c.height / k, tw, pad };
}

export class Hud {
  constructor() {
    this.slots = LETTERS.map((_, i) => ({ on: false, age: 9, tilt: 0, at: i / 9 })); // at: 호를 따라 나아간 정도 0..1
    this.pop = 0; //    거리 숫자가 도장처럼 찍히는 정도
    this.t = 0;
    this.ready = false; // 글꼴이 와서 글자를 구웠는가
  }
  clear() {
    this.pop = 0;
    this.proud = false; // 이미 최고 기록을 넘었는가. 내 거리가 "다"와 같은 분홍으로 빛난다
  }
  resize(W, H) {
    const tall = H > W;
    Object.assign(this, {
      W,
      H,
      tall,
      size: tall ? min(46, W * 0.112) : min(60, H * 0.08),
      num: tall ? min(84, W * 0.21, H * 0.125) : min(104, H * 0.14),
    });
    this.numAt = tall ? [W / 2, H * 0.078] : [W * 0.14, H * 0.16];
  }
  /** 글꼴이 준비된 뒤, 크기가 바뀔 때마다 한 번 */
  bake(dpr) {
    const kL = (this.size * 1.7 * dpr) / 100,
      kN = (this.num * 1.15 * dpr) / 100;
    this.letters = LETTERS.map((ch, i) => (i === 9 ? glyph(ch, kL, PINK, CREAM, 17, INK) : glyph(ch, kL, CREAM, INK, 20)));
    const digits = (...look) => Object.fromEntries([..."0123456789,m"].map((ch) => [ch, glyph(ch, kN, ...look)]));
    this.mine = digits(CREAM, INK, 15); // 이미 내 것인 거리
    this.best = digits(PINK, CREAM, 13, INK); // 그것이 최고 기록일 때
    this.risk = digits(HOT, INK, 15); // 아직 걸려 있는 거리
    this.ready = true;
  }
  /** 글자 줄의 자리: 해(반지름 R, 중심 cx·cy)를 두르되, 부엉이 귀깃(top)이 높아지면 그 위로 늘어난다. */
  wrap(R, cx, cy, top, live) {
    this.cx = cx;
    this.cy = cy;
    this.rx = R + this.size * (this.tall ? 0.86 : 0.84);
    this.ry = min(max(this.rx, cy - top + this.size * (live ? 0.1 : BAND)), cy - this.roof(live));
    // 찌그러진 호를 각도로 나누면 옆구리가 벌어진다. 길이로 재야 점 간격이 박자 그대로 보인다
    let len = 0,
      was = this.#at(FIRST);
    this.ruler = Array.from({ length: TICKS + 1 }, (_, i) => {
      const now = this.#at(lerp(FIRST, LAST, i / TICKS));
      len += hypot(now[0] - was[0], now[1] - was[1]);
      was = now;
      return len;
    });
  }
  /** 글자 줄이 더 올라가면 안 되는 높이. 판 중(live)의 세로 화면에서는 거리 숫자 바로 아래 */
  roof(live) {
    return live && this.tall ? this.numAt[1] + this.num * 0.5 + this.size * 0.85 : this.size * 0.7;
  }
  /** 호를 따라 u(0..1)만큼 나아간 자리의 각도 */
  #turn(u) {
    const goal = clamp(u) * this.ruler[TICKS];
    let i = 1;
    while (i < TICKS && this.ruler[i] < goal) i++;
    const [a, b] = [this.ruler[i - 1], this.ruler[i]];
    return lerp(FIRST, LAST, (i - 1 + (goal - a) / (b - a)) / TICKS);
  }
  /** 각도 a, 안쪽으로 inset 만큼 들어간 자리 */
  #at(a, inset = 0) {
    return [this.cx + cos(a) * (this.rx - inset), this.cy - sin(a) * (this.ry - inset)];
  }

  // ---- 노래
  sing(i) {
    Object.assign(this.slots[i], { on: true, age: 0, tilt: R(-0.25, 0.25) });
  }
  /** 새 노래: 빈 점 열 개가 차례로 돋는다. pace: 글자마다 나아간 정도(sim.js). 점 사이가 곧 박자다. */
  drop(pace) {
    this.slots.forEach((s, i) => {
      s.on = false;
      s.age = -i * 0.012;
      s.at = pace[i];
    });
  }
  /** 거리 숫자를 도장처럼 쾅. k: 세기 */
  stamp(k = 1) {
    this.pop = k;
  }
  step(dt) {
    this.t += dt;
    for (const s of this.slots) s.age += dt;
    this.pop = damp(this.pop, 0, 9, dt);
  }
  #put(g, s, x, y, size, rot) {
    const k = size / 100;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(k, k);
    g.drawImage(s.c, -s.w / 2, -s.h / 2 - 2, s.w, s.h);
    g.restore();
  }
  /** cur: 지금 부르는 글자(크게), beat: 박자의 들썩임 0..1, soft: 혼잣말처럼 작게 부르면 1 */
  song(g, cur, beat, alpha, soft = 0) {
    if (!this.ready || alpha <= 0) return;
    g.globalAlpha = alpha;
    const { slots } = this,
      full = this.size * (1 - 0.25 * soft),
      len = this.ruler[TICKS],
      left = slots.filter((s) => !s.on).length,
      hop = left <= 3 ? 1 + 0.6 * beat : 1, // 이제 놓아야 한다: 남은 점들이 박자마다 펄쩍 뛴다
      gap = (i) => (slots[i + 1] && slots[i] ? (slots[i + 1].at - slots[i].at) * len : full); // i 와 i+1 사이(px)
    slots.forEach((s, i) => {
      if (!s.on) return;
      const a = this.#turn(s.at),
        [x, y] = this.#at(a),
        k = clamp(s.age / POP),
        rest = min(full * SUNG, min(gap(i - 1), gap(i)) * 1.3), // 몰린 글자는 서로 겹치지 않을 만큼 줄인다
        now = i === cur ? full * (BIG + beat * 0.12) : lerp(full * BIG, rest, clamp((s.age - POP) / 0.12));
      const size = now * lerp(1.55, 1, ease.out3(k)) * (i === 9 ? 1.18 : 1),
        edge = size * 0.7;
      this.#put(g, this.letters[i], clamp(x, edge, this.W - edge), y, size, (PI / 2 - a) * 0.34 + s.tilt * (1 - k));
    });
    // 남은 점은 글자에 가려지면 안 된다: 맨 위에
    slots.forEach((s, i) => s.on || this.#dot(g, ...this.#at(this.#turn(s.at)), i === 9, ease.outBack(clamp(s.age / 0.2)) * hop));
    g.globalAlpha = 1;
  }
  /** 아직 안 부른 자리. 남은 점이 이 게임의 유일한 정보다. */
  #dot(g, x, y, last, k) {
    const u = this.size / 44, // 세로 화면에서 1
      r = (last ? 12 : 8) * u * k;
    if (r <= 0) return;
    disc(g, x, y, r + (last ? 6.5 : 3) * u, INK);
    if (last) disc(g, x, y, r + 3.5 * u, CREAM); // 분홍 불길 옆에서도 또렷하게
    disc(g, x, y, r, last ? PINK : CREAM);
  }

  // ---- 거리
  /** q: 속도감 0..1, risk 0..1: 이번 라운드에 걸린 거리. 멈춰 설 때까지는 내 것이 아니라서 숫자가 달아오르고 떨린다. a: 진하기 */
  distance(g, v, q, risk, a = 1) {
    if (!this.ready) return;
    const { W, tall } = this,
      [cx, y] = this.numAt,
      text = comma(Math.floor(v)),
      wide = [...text].reduce((w, c) => w + this.mine[c].tw, 0) + this.mine.m.tw * 0.56 + 4; // 크기 100 일 때의 너비
    const fit = min(1, ((tall ? 0.8 : 0.24) * W) / ((wide * this.num) / 100)), // 네 자리가 되면 글자 줄과 부딪치지 않게 줄인다
      size = min(this.num * fit * (1 + this.pop * 0.28 + risk * 0.06), (84 * W) / wide), // 아무리 세게 찍어도 화면 안에
      k = size / 100,
      km = k * 0.56,
      x0 = max(W * 0.03, cx - (wide * k) / 2),
      jig = [...text].map(() => R(-1, 1) * q * q * size * 0.035);
    for (const [D, alpha] of [
      [this.proud ? this.best : this.mine, 1],
      [this.risk, risk],
    ]) {
      if (alpha * a < 0.02) continue;
      g.globalAlpha = alpha * a;
      let x = x0;
      [...text].forEach((c, i) => {
        const d = D[c];
        g.drawImage(d.c, x - d.pad * k, y - d.h * k * 0.5 + jig[i], d.w * k, d.h * k);
        x += d.tw * k;
      });
      g.drawImage(D.m.c, x + 4 * k - D.m.pad * km, y + size * 0.4 - D.m.h * km * 0.82, D.m.w * km, D.m.h * km);
    }
    g.globalAlpha = 1;
  }

  // ---- 끝난 뒤: 노래 줄 안쪽의 시간 띠
  /** 시각 → 각도. "다" 뒤로는 눈 뜨는 순간까지 한 마디, 눈을 감는 순간까지 또 한 마디가 아래로 이어진다. */
  #angle({ at, open, close }, t) {
    if (t < at[9]) return this.#turn((t - at[0]) / (at[9] - at[0]));
    const tail = max(0.38, (this.size * 1.2) / (this.ry - this.size * INSET)); // 낮은 화면에서도 발바닥이 들어설 만큼
    return LAST - tail * (t < open ? (t - at[9]) / (open - at[9]) : 1 + 0.9 * min(1, (t - open) / (close - open)));
  }
  /**
   * 크림색 = 누르고 있던 동안, 분홍 = 넘겨 버린 만큼, 발바닥 = 놓은 순간, 화살 = 놓았어야 할 순간, 눈 = 부엉이가 눈 뜬 순간.
   * k: 띠가 그려지기 시작한 뒤 흐른 시간(초). 발바닥은 STAMP 초에 쾅 찍히고, 거기서 화살까지 분홍이 자란다.
   */
  verdict(g, s, k) {
    if (k <= 0) return;
    const o = s.song,
      w = this.size * 0.25,
      rim = w * 0.36, //    테두리 두께
      r = w * 1.15, //      눈과 발바닥의 반지름
      inset = this.size * INSET,
      grow = ease.out3(clamp(k / 0.24)),
      u = clamp((k - STAMP) / 0.22);
    const arc = (a, b, width, color, out = 0) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.ellipse(this.cx, this.cy, this.rx - inset + out, this.ry - inset + out, 0, -a, -b);
      g.stroke();
    };
    /** 시각 t0 부터 t1 까지의 띠 */
    const band = (t0, t1, width, color) => {
      const [a, b] = [this.#angle(o, t0), this.#angle(o, t1)];
      if (a - b > 0.002) arc(a, b, width, color);
    };
    g.lineCap = "round";
    // 놓은 순간(또는 눈 뜬 순간까지 누르고 있었으면 그때)과 놓았어야 할 순간
    const moved = s.why === "moved",
      from = moved ? s.t : s.why === "held" ? o.open : s.offT,
      ideal = moved ? o.close : s.lastSafe,
      edge = lerp(from, ideal, u); // 분홍이 자라며 크림색을 먹어 들어간다
    band(o.at[0], moved ? o.close : o.open, w + rim * 2.6, INK);
    if (moved) band(o.open, o.close, w, EYE);
    else band(max(s.onT, o.at[0]), u > 0 ? edge : lerp(o.at[0], from, grow), w, CREAM);
    if (u > 0) {
      const px = 1 / (this.rx - inset), // 띠 위의 1px 이 몇 라디안인가
        ends = [this.#angle(o, from), this.#angle(o, edge)],
        [a, b] = [max(...ends), min(...ends)],
        paw = b - (r + rim * 1.6) * px; // 발바닥은 분홍 틈을 가리지 않게 그 바로 바깥에 선다
      if (s.why === "late") this.#paw(g, ...this.#at(paw, inset), r * ease.outBack(clamp(u * 1.6), 3), PI / 2 - paw, rim);
      // 넘긴 만큼은 바깥쪽으로 두 배 넘게 굵게: 0.01초를 넘겼어도 보여야 한다
      g.lineCap = "butt";
      arc(a + rim * px, b - rim * px, w * 2.2 + rim * 2, INK, w * 0.6);
      arc(a, b, w * 2.2, PINK, w * 0.6);
    }
    const [ex, ey] = this.#at(this.#angle(o, o.open), inset);
    disc(g, ex, ey, r + rim, INK);
    disc(g, ex, ey, r, EYE);
    disc(g, ex, ey, r * 0.42, INK);
    if (u > 0) this.#pointer(g, this.#angle(o, ideal), inset, w * ease.outBack(clamp(u * 1.5 - 0.5)));
  }
  /** 쥐 발바닥 도장. 발가락은 달리던 쪽(호를 따라 오른쪽)을 본다 */
  #paw(g, x, y, r, rot, rim) {
    if (r <= 0) return;
    disc(g, x, y, r + rim, INK);
    disc(g, x, y, r, CREAM);
    g.save();
    g.translate(x, y);
    g.rotate(rot + PI / 2);
    g.scale(r, r);
    g.fillStyle = PAD;
    g.beginPath();
    g.ellipse(0, 0.26, 0.44, 0.34, 0, 0, TAU);
    for (const [a, b] of TOES) {
      g.moveTo(a + 0.17, b);
      g.ellipse(a, b, 0.17, 0.22, 0, 0, TAU);
    }
    g.fill();
    g.restore();
  }
  /** 띠를 안쪽에서 가리키는 화살 */
  #pointer(g, a, inset, r) {
    const nudge = sin(this.t * 6) * 2,
      [x, y] = this.#at(a, inset + r * 1.1 + nudge);
    g.save();
    g.translate(x, y);
    g.rotate(PI / 2 - a);
    for (const [c, s] of [
      [INK, r * 1.25],
      [CREAM, r * 0.84],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, -s * 0.9);
      g.lineTo(s * 0.95, s * 0.8);
      g.lineTo(-s * 0.95, s * 0.8);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
}
function disc(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
