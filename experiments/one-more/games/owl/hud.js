// 화면 글자: 부엉이를 두르는 노래 열 글자, 달린 거리, 끝난 뒤의 "어디까지 눌렀나" 띠.
import { PINK } from "./flower.js";
import { LETTERS } from "./sim.js";
import { clamp, lerp, ease, damp, comma, R, TAU } from "../../core/kit.js";

const { sin, cos, PI, max, min } = Math;
const FONT = '"Black Han Sans", sans-serif';
export const CREAM = "#fff6e2",
  INK = "#0c2320";
const EYE = "#fff3b0",
  HOT = "#ffb627";
const FIRST = (172 * PI) / 180,
  LAST = (8 * PI) / 180; // 첫 글자와 "다"의 각도(오른쪽이 0, 반시계)
const slotAngle = (i) => lerp(FIRST, LAST, i / 9);
const POP = 0.13; //  글자가 튀어나오는 시간
const BIG = 1.34; //  지금 부르는 글자의 크기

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
    this.slots = LETTERS.map(() => ({ on: false, age: 9, tilt: 0 }));
    this.pop = 0; //    거리 숫자가 도장처럼 찍히는 정도
    this.t = 0;
    this.ready = false; // 글꼴이 와서 글자를 구웠는가
  }
  clear() {
    for (const s of this.slots) {
      s.on = false;
      s.age = 9;
    }
    this.pop = 0;
  }
  resize(W, H) {
    const tall = H > W;
    Object.assign(this, {
      W,
      H,
      tall,
      size: tall ? min(46, W * 0.112) : min(60, H * 0.08),
      num: tall ? min(84, W * 0.21) : min(104, H * 0.14),
    });
    this.numAt = tall ? [W / 2, H * 0.088] : [W * 0.14, H * 0.16];
  }
  /** 글꼴이 준비된 뒤, 크기가 바뀔 때마다 한 번 */
  bake(dpr) {
    const kL = (this.size * 1.7 * dpr) / 100,
      kN = (this.num * 1.15 * dpr) / 100;
    this.letters = LETTERS.map((ch, i) => (i === 9 ? glyph(ch, kL, PINK, CREAM, 17, INK) : glyph(ch, kL, CREAM, INK, 20)));
    const digits = (color) => Object.fromEntries([..."0123456789,m"].map((ch) => [ch, glyph(ch, kN, color, INK, 15)]));
    this.mine = digits(CREAM); // 이미 내 것인 거리
    this.risk = digits(HOT); //   아직 걸려 있는 거리
    this.ready = true;
  }
  /** 글자 줄의 자리: 해(반지름 R, 중심 cx·cy)를 두르되, 부엉이 머리(top)가 커지면 위로 늘어난다. */
  wrap(R, cx, cy, top) {
    this.cx = cx;
    this.cy = cy;
    this.rx = R + this.size * (this.tall ? 0.86 : 0.84);
    this.ry = max(this.rx, min(cy - top + this.size * 0.1, cy - this.size * 0.8));
  }
  /** 각도 a, 안쪽으로 inset 만큼 들어간 자리 */
  #at(a, inset = 0) {
    return [this.cx + cos(a) * (this.rx - inset), this.cy - sin(a) * (this.ry - inset)];
  }

  // ---- 노래
  sing(i) {
    Object.assign(this.slots[i], { on: true, age: 0, tilt: R(-0.25, 0.25) });
  }
  /** 새 노래: 빈 점 열 개가 차례로 돋는다. */
  drop() {
    this.slots.forEach((s, i) => {
      s.on = false;
      s.age = -i * 0.012;
    });
  }
  /** 거리 숫자를 도장처럼 쾅 */
  stamp() {
    this.pop = 1;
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
  /** cur: 지금 부르는 글자(크게), beat: 박자의 들썩임 0..1 */
  song(g, cur, beat, alpha) {
    if (!this.ready || alpha <= 0) return;
    g.globalAlpha = alpha;
    this.slots.forEach((s, i) => {
      const a = slotAngle(i),
        [x, y] = this.#at(a);
      if (!s.on) return this.#dot(g, x, y, i === 9, ease.outBack(clamp(s.age / 0.2)));
      const k = clamp(s.age / POP),
        now = i === cur ? BIG + beat * 0.12 : lerp(BIG, 1, clamp((s.age - POP) / 0.12));
      const size = this.size * now * lerp(1.55, 1, ease.out3(k)) * (i === 9 ? 1.18 : 1),
        edge = size * 0.7;
      this.#put(g, this.letters[i], clamp(x, edge, this.W - edge), y, size, (PI / 2 - a) * 0.34 + s.tilt * (1 - k));
    });
    g.globalAlpha = 1;
  }
  /** 아직 안 부른 자리. 남은 점의 수가 이 게임의 유일한 정보다. */
  #dot(g, x, y, last, k) {
    const r = (last ? 7.5 : 5) * (this.tall ? 1 : 1.25) * k;
    if (r <= 0) return;
    disc(g, x, y, r + 2.6, INK);
    if (last) disc(g, x, y, r + 1, CREAM);
    disc(g, x, y, last ? r - 1 : r, last ? PINK : CREAM);
  }

  // ---- 거리
  /** q: 속도감 0..1, risk 0..1: 이번 라운드에 걸린 거리. 멈춰 설 때까지는 내 것이 아니라서 숫자가 달아오르고 떨린다. */
  distance(g, v, q, risk) {
    if (!this.ready) return;
    const { W, tall } = this,
      [cx, y] = this.numAt,
      text = comma(Math.floor(v)),
      wide = [...text].reduce((w, c) => w + this.mine[c].tw, 0) + this.mine.m.tw * 0.56 + 4; // 크기 100 일 때의 너비
    const fit = min(1, ((tall ? 0.8 : 0.24) * W) / ((wide * this.num) / 100)), // 네 자리가 되면 글자 줄과 부딪치지 않게 줄인다
      size = this.num * fit * (1 + this.pop * 0.28 + risk * 0.06),
      k = size / 100,
      km = k * 0.56,
      x0 = max(W * 0.03, cx - (wide * k) / 2),
      jig = [...text].map(() => R(-1, 1) * q * q * size * 0.035);
    for (const [D, alpha] of [
      [this.mine, 1],
      [this.risk, risk],
    ]) {
      if (alpha < 0.02) continue;
      g.globalAlpha = alpha;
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
  /** 시각 → 각도. "다" 다음은 눈 뜨는 순간이 살짝 아래로 이어지게 늘인다. */
  #angle(song, t) {
    if (t <= song.at[0]) return FIRST;
    for (let i = 0; i < 9; i++)
      if (t < song.at[i + 1]) return lerp(slotAngle(i), slotAngle(i + 1), (t - song.at[i]) / song.beat[i]);
    return LAST - ((22 * PI) / 180) * min(3.2, (t - song.at[9]) / (song.open - song.at[9]));
  }
  /**
   * 크림색 = 누르고 있던 동안, 분홍 = 넘겨 버린 만큼, 화살 = 놓았어야 할 순간, 눈 = 부엉이가 눈 뜬 순간.
   * k: 띠가 그려지기 시작한 뒤 흐른 시간(초)
   */
  verdict(g, s, k) {
    if (k <= 0) return;
    const o = s.song,
      inset = this.size * 0.82,
      w = this.tall ? 11 : 14,
      grow = ease.out3(clamp(k / 0.35));
    const band = (t0, t1, width, color) => {
      const a = this.#angle(o, t0),
        b = this.#angle(o, t1);
      if (a - b < 0.002) return;
      g.strokeStyle = color;
      g.lineWidth = width;
      g.lineCap = "round";
      g.beginPath();
      g.ellipse(this.cx, this.cy, this.rx - inset, this.ry - inset, 0, -a, -b);
      g.stroke();
    };
    // 놓은 순간(또는 눈 뜬 순간까지 누르고 있었으면 그때)과 놓았어야 할 순간
    const moved = s.why === "moved",
      from = moved ? s.t : s.why === "held" ? o.open : s.offT,
      ideal = moved ? o.close : s.lastSafe;
    band(o.at[0], moved ? o.close : o.open, w + 6, "rgba(12,35,32,.78)");
    if (moved) band(o.open, o.close, w, EYE);
    else band(max(s.onT, o.at[0]), lerp(o.at[0], from, grow), w, CREAM);
    const [ex, ey] = this.#at(this.#angle(o, o.open), inset),
      r = w * 1.15;
    disc(g, ex, ey, r + 3, INK);
    disc(g, ex, ey, r, EYE);
    disc(g, ex, ey, r * 0.42, INK);
    const u = clamp((k - 0.32) / 0.22);
    if (u <= 0) return;
    band(min(from, ideal), lerp(min(from, ideal), max(from, ideal), u), w, PINK);
    this.#pointer(g, this.#angle(o, ideal), inset, w * ease.outBack(u));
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
