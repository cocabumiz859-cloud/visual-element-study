// 소리 연출. 무슨 일이 있었는지만 듣고, 무엇을 얼마나 크게 언제 낼지 정한다.
//   늘 나는 소리: 굴림(낮은 울림 + 뽀드득 알갱이)      장단: 자진모리에 단계마다 악기가 한 겹씩
//   큰 것 직전에는 비운다: 닿는 순간 "딱" → 멈춤 동안 정적 → 콰앙
import { hz } from "../../core/dsp.js";
import { clamp, lerp } from "../../core/kit.js";
import { RICH, FIELD } from "./sim.js";
import { ROOT } from "./sounds.js";
import { FREEZE } from "./ending.js";

const SCALE = "pyeong"; // 레 미 솔 라 시
const rateOf = (deg) => hz(deg, ROOT, SCALE) / hz(0, ROOT, SCALE);
const BPM = [94, 150]; // 한 박(셋잇단 하나)의 빠르기: 처음 → 다 빨라졌을 때

// ---- 자진모리 한 마디 = 열두 칸. 숫자는 세기(0 이면 쉼)
const BUK = [1, 0, 0, 0.5, 0, 0, 0.8, 0, 0, 0.55, 0, 0.3];
const DEOK = [0.6, 0, 0, 0.5, 0, 0.35, 0.5, 0, 0.75, 0.4, 0.75, 0];
const KKWAENG = [0.9, 0, 0.35, 0.6, 0, 0.4, 0.9, 0, 0.45, 0.6, 0.4, 0.55];
const _ = null;
/** 거문고 네 마디. 숫자는 평조의 몇 번째 음 */
const LOW = [
  [0, _, _, 0, _, _, 3, _, _, 2, _, 1], [0, _, _, 0, _, _, -1, _, _, 0, _, _], [2, _, _, 2, _, _, 3, _, _, 2, _, 1],
  [3, _, _, 3, _, _, 4, _, 3, _, 2, 1],
];
/** 가야금 네 마디. 두 칸마다 하나씩 여섯 음이라 셋잇단과 엇갈려 굴러간다 */
const HIGH = [[5, 7, 8, 7, 5, 4], [5, 7, 9, 8, 7, 5], [7, 9, 10, 9, 7, 5], [8, 7, 5, 4, 3, 4]];
/** 악기마다 들어오는 단계와 크기. 배경은 작아야 한 방이 크다 */
const PART = {
  buk: [0, 0.2],
  deok: [0, 0.085],
  geomungo: [1, 0.13],
  kkwaeng: [2, 0.045],
  gayageum: [3, 0.1],
  jing: [4, 0.13],
  ding: [5, 0.04],
};
/** 굴림: [낮은 울림, 뽀드득] 의 바닥 크기와 빨라질수록 더해지는 크기 */
const ROLL = { rumble: [0.075, 0.06], grit: [0.03, 0.05], cut: 0.09 };
const CROWD = 30; // 이만큼 한꺼번에 울리면 꾸밈음은 쉰다
const TOP_NOTE = 13; // 이보다 높은 음은 귀가 아프다
const POP_GAP = 0.45; // 작은 것을 이 안에 또 부수면 한 음 오른다(초)
const LEVEL = { soft: 1.45, plate: 1.12, steel: 0.6, stone: 1.1, ice: 1.15 }; // 재질마다 타고난 크기가 달라 고르게 맞춘다. 크기는 욕심만 말해야 한다

export class Ear {
  constructor(snd) {
    this.snd = snd;
    this.loops = [];
    this.seq = null;
  }
  stop() {
    for (const l of this.loops) l.stop(0.05);
    this.loops = [];
    this.seq?.stop();
    this.seq = null;
  }
  reset() {
    this.stop();
    const { snd } = this;
    this.level = 0;
    this.pace = 1;
    this.speed = 0;
    this.brinkT = -1;
    this.note = 0;
    this.popT = 9;
    this.rumble = snd.loop("brown", { f: 500, q: 0.6 });
    this.grit = snd.loop("crunch", { f: 4200, q: 0.5 });
    this.tension = snd.loop("tense", { bus: "top", f: 5200 });
    this.loops = [this.rumble, this.grit, this.tension];
  }
  /** 소리 하나. 바쁠 때는 꾸밈음(o.extra)부터 뺀다 */
  play(name, o) {
    return o?.extra && this.snd.voices > CROWD ? null : this.snd.play(name, o);
  }

  // ================================================================ 늘 나는 소리
  frame(dt, s, { live, dark, side, stop }) {
    this.pace = s.pace;
    this.level = s.tier;
    this.speed = clamp((s.v - 9) / 13);
    this.x = s.x / FIELD;
    this.popT += dt;
    const v = clamp((s.v - 6) / 16),
      big = s.tier / 6,
      cut = Math.abs(side),
      on = s.over || stop ? 0 : live ? 1 : 0.75,
      quick = s.over ? 0.05 : 0.09;
    this.rumble.g(on * (ROLL.rumble[0] + ROLL.rumble[1] * v + big * 0.03), quick);
    this.rumble.f(lerp(560, 230, big) * (1 + v * 1.3 + cut * 0.6), 0.1);
    this.rumble.rate(lerp(1.2, 0.72, big) * (0.85 + v * 0.3), 0.1);
    this.rumble.pan(this.x * 0.3);
    this.grit.g(on * (ROLL.grit[0] + ROLL.grit[1] * v + cut * ROLL.cut), quick);
    this.grit.f(lerp(5200, 2300, big), 0.2);
    this.grit.rate(lerp(1, 0.72, big) * (0.7 + v * 0.55 + cut * 0.25), 0.08);
    this.grit.pan(this.x * 0.4);
    if (this.brinkT >= 0) {
      this.brinkT += dt;
      this.tension.g(0.13 * dark, 0.04);
      this.tension.rate(1 + this.brinkT * 0.75, 0.03);
      if (this.brinkT > this.beatAt) {
        this.beatAt += 0.27;
        this.play("heart", { g: 0.42, bus: "top", det: 0 });
      }
    }
  }

  // ================================================================ 장단
  #begin() {
    this.seq?.stop();
    this.seq = this.snd.seq(
      () => 60 / lerp(BPM[0], BPM[1], this.speed) / 3 / lerp(0.45, 1, this.pace),
      (n, t) => this.#beat(n, t),
    );
  }
  #beat(n, t) {
    const i = n % 12,
      bar = Math.floor(n / 12) % 4;
    const hit = (part, power, o = {}) => {
      const [from, g] = PART[part];
      if (power && this.level >= from) this.play(part, { t, g: g * power, bus: "amb", det: 0.012, extra: true, ...o });
    };
    hit("buk", BUK[i], { rate: i === 0 ? 0.94 : 1.04 });
    hit("deok", DEOK[i] * (bar === 3 && i > 8 ? 1.3 : 1), { rate: i % 3 ? 1.12 : 1, pan: 0.22 });
    hit("kkwaeng", KKWAENG[i], { rate: i % 6 ? 1.02 : 0.97, pan: -0.28 });
    const low = LOW[bar][i];
    if (low !== _) hit("geomungo", i ? 0.8 : 1, { rate: rateOf(low) });
    if (i % 2 === 0) hit("gayageum", i ? 0.75 : 1, { rate: rateOf(HIGH[bar][i / 2]), pan: 0.3, send: 0.12 });
    if (i === 0 && bar % 2 === 0) hit("jing", 1, { send: 0.2 });
    if (i % 3 === 1) hit("ding", 0.6 + 0.4 * (i % 2), { rate: rateOf(5 + ((i * 7 + bar * 3) % 5)), pan: i > 6 ? 0.5 : -0.5 });
  }

  go() {
    this.#begin();
    this.play("launch", { g: 0.5 });
    this.play("buk", { g: 0.45 });
  }
  tap() {
    this.play("puff", { g: 0.12, rate: 1.7, pan: this.x * 0.4 });
  }

  // ================================================================ 부수기
  #smash(mat, o) {
    this.play(mat, { ...o, g: o.g * (LEVEL[mat] ?? 1) });
  }
  /** 큰 것 직전의 숨 멎음 */
  hold(sec) {
    this.snd.hush(sec, 0.04, 0.04);
  }
  /** wait 초 뒤에 터진다. m = 대박의 세기(0~1). 잔챙이 < 금색 < 대박 < 가장 큰 대박이 귀로도 또렷하게 벌어져야 한다 */
  crush(e, kind, wait, m, first) {
    const q = e.ratio,
      k = clamp((q - 0.25) / 0.75),
      heavy = lerp(1.22, 0.8, this.level / 6),
      pan = clamp(e.x / 10, -0.6, 0.6),
      next = this.popT < POP_GAP ? Math.min(this.note + 1, TOP_NOTE - 1) : 0;
    if (q < RICH) {
      // 잔챙이: 뽁, 뽁, 뽁. 잇달아 부술수록 한 음씩 오르고, 그 끝의 금색이 다음 음을 받는다
      this.note = next || Math.min(e.chain, 5);
      this.popT = 0;
      this.play("gayageum", { g: 0.1, rate: rateOf(this.note), pan, extra: true });
      this.play("puff", { g: 0.08 + 0.13 * k, rate: heavy * lerp(1.6, 1.15, k), pan });
      this.#smash(kind.mat, { g: 0.06 + 0.13 * k, rate: heavy * lerp(1.7, 1.2, k), pan, det: 0.08 });
      if (q > 0.5) this.play("thud", { g: 0.1, rate: 1.25 * heavy, pan });
      return;
    }
    const chain = Math.max(Math.min(e.chain - 1, 11), next),
      note = { t: wait + 0.02, rate: rateOf(chain) },
      loud = (a, b) => lerp(a, b, m ** 1.4);
    this.popT = 9;
    if (this.brinkT >= 0) this.#clear(0.03);
    this.play("knock", { g: e.peak ? lerp(0.18, 0.26, m) : 0.13, rate: heavy, bus: "top", pan });
    this.snd.hush(wait, 0.01, 0); // 딱 — 정적 —
    if (first)
      for (let i = 0; i < 3; i++)
        this.play("kkwaeng", { t: wait + 0.06 + i * 0.075, g: 0.08 - i * 0.015, rate: 1.05 + i * 0.05, pan: 0.2 });
    if (!e.peak) {
      const more = lerp(0.85, 1.35, e.heat), // 이어 부술수록
        at = { t: wait, pan: pan * 0.6 };
      this.#smash(kind.mat, { ...at, g: lerp(0.18, 0.27, k) * more, rate: heavy, det: 0.05 });
      this.play("puff", { ...at, g: 0.16, rate: heavy });
      this.play("thud", { ...at, g: lerp(0.14, 0.22, k) * more, rate: heavy * 1.1 });
      this.play("patter", { t: wait + 0.14, g: 0.05 + 0.08 * k, rate: heavy, pan });
      this.play("gayageum", { ...note, g: 0.2 * more, send: 0.15 });
      return;
    }
    // 대박: 욕심이 클수록 크고 낮고 길게. 이 소리만 다음 정적에도 끊기지 않는다(top)
    const top = { t: wait, bus: "top", pan: pan * 0.6 };
    this.#smash(kind.mat, { ...top, g: loud(0.27, 0.8), rate: heavy, det: 0.05 });
    this.play("puff", { ...top, g: 0.22, rate: heavy });
    this.play("boom", { ...top, g: loud(0.3, 1.15), rate: heavy * lerp(1.12, 0.86, m) });
    this.play("thud", { ...top, t: wait + 0.1, g: loud(0.1, 0.55), rate: heavy * 0.7 }); // 쿠우웅 하고 남는 꼬리
    this.play("patter", { t: wait + 0.14, g: 0.1 + 0.2 * m, rate: heavy, pan });
    this.play("gayageum", { ...note, g: lerp(0.26, 0.42, m), send: 0.15 });
    if (chain > 2) this.play("ding", { ...note, g: 0.1, rate: rateOf(chain - 5) });
    this.play("jing", { t: wait, g: loud(0.07, 0.5), rate: lerp(1.2, 0.94, m), send: 0.3 });
    this.#run(wait + 0.05, chain, 2 + Math.round(6 * m), lerp(0.14, 0.28, m));
    if (m > 0.6)
      for (let i = 0; i < 4; i++)
        this.play("kkwaeng", { t: wait + 0.1 + i * 0.085, g: 0.2 * m, rate: 1 + i * 0.03, pan: i % 2 ? 0.3 : -0.3 });
  }
  /** 또르르: 가야금을 훑어 올린다 */
  #run(t, from, n, g) {
    const low = Math.min(from, TOP_NOTE - n);
    for (let i = 1; i <= n; i++)
      this.play("gayageum", {
        t: t + i * 0.045,
        g: g * (1 - (i / n) * 0.35),
        rate: rateOf(low + i),
        pan: -0.3 + (0.6 * i) / n,
        send: 0.2,
        extra: true,
      });
  }

  /** 띵, 띵, 띵: 금색이 번지는 순서대로 음이 올라간다. list = [[몇 초 뒤, 가까움], …] */
  turn(list) {
    list
      .slice(0, 6)
      .forEach(([t, near], i) => this.play("ding", { t, g: 0.09 + 0.24 * near, rate: rateOf(i), send: 0.15, det: 0.004 }));
  }
  /** 이어지던 것이 끊겼다: 맥없이 두 음 내려앉고 푸시시 */
  cool(n) {
    if (n < 3) return;
    const d = Math.min(n - 1, 11);
    [0, 2].forEach((k, i) => this.play("gayageum", { t: i * 0.1, g: 0.3 - i * 0.08, rate: rateOf(d - k - 1) * 0.5, lp: 1400 }));
    this.play("whoosh", { t: 0.05, g: 0.1, rate: 1.5 });
  }
  /** 새 단계: 징이 울리고 가야금이 끝까지 훑어 오르면 다음 악기가 들어온다. k = 단계가 높을수록 1 에 가깝게 */
  tier(n, k) {
    this.play("jing", { t: 0.12, g: 0.5 * k, rate: lerp(1.12, 0.84, n / 6), send: 0.35 });
    this.#run(0.12, 0, 10, 0.26 * k);
    this.play("whoosh", { t: 0.02, g: 0.34 * k, rate: 0.6 });
    this.play("buk", { t: 0.12, g: 0.55 * k, rate: 0.9 });
  }

  /** 내 기록을 넘었다: 꽹과리가 자지러지고 종이 줄줄이 */
  record() {
    for (let i = 0; i < 7; i++)
      this.play("kkwaeng", {
        t: 0.04 + i * 0.07,
        g: i === 6 ? 0.34 : 0.13 + i * 0.015,
        rate: 1 + i * 0.02,
        pan: i % 2 ? 0.3 : -0.3,
      });
    [5, 7, 8, 10].forEach((d, i) => this.play("ding", { t: 0.04 + i * 0.14, g: 0.22, rate: rateOf(d), send: 0.25 }));
    this.play("jing", { t: 0.46, g: 0.4, send: 0.35 });
    this.play("buk", { t: 0.46, g: 0.5 });
  }

  // ================================================================ 될까 안 될까
  brink() {
    this.brinkT = 0;
    this.beatAt = 0;
    this.snd.muffle(360, 0.09);
  }
  slip() {
    if (this.brinkT < 0) return;
    this.#clear(0.35);
    this.play("whoosh", { g: 0.3, rate: 0.85 });
  }
  #clear(sec) {
    this.brinkT = -1;
    this.tension.g(0, 0.03);
    this.snd.muffle(0, sec);
  }

  /** 휙! k = 얼마나 아슬아슬했나(0~1) */
  graze(side, k) {
    this.play("whoosh", { g: lerp(0.18, 0.8, k), rate: lerp(1.25, 0.85, this.level / 6), pan: side * 0.7, gap: 0.06 });
    if (k > 0.3) this.play("knock", { g: 0.2 * k, rate: 1.5, pan: side * 0.7 });
  }
  skid(cut, x) {
    this.play("squeak", { g: 0.1 + 0.16 * cut, rate: lerp(1.15, 0.8, this.level / 6), det: 0.12, pan: x * 0.5, gap: 0.11 });
  }
  land() {
    this.play("puff", { g: 0.17, rate: 0.85 });
  }
  thump(size) {
    this.play("puff", { g: 0.08 + 0.09 * size, rate: 0.72 });
    this.play("knock", { g: 0.05 + 0.06 * size, rate: 0.6 });
  }

  // ================================================================ 박살
  die() {
    this.brinkT = -1;
    this.tension.g(0, 0.02);
    this.seq?.stop();
    this.seq = null;
    this.snd.muffle(0, 0.01);
    this.play("crack", { g: 0.6, bus: "top", det: 0 });
    this.snd.hush(FREEZE + 0.05, 0.05, 0); // 쩍 — 정적 —
    const t = FREEZE;
    this.play("collapse", { t, g: 1.1, bus: "top", det: 0.02 });
    this.play("ice", { t, g: 0.7, bus: "top" });
    this.play("boom", { t, g: 0.62, rate: 0.82, bus: "top" });
    this.play("jing", { t: t + 0.06, g: 0.3, rate: 0.62, bus: "top", send: 0.4 });
  }
  rabbit() {
    this.play("boing", { t: 0.1, g: 0.42, bus: "top" });
  }
  hop(n) {
    this.play("hop", { g: Math.max(0.03, 0.26 * 0.84 ** n), rate: n % 2 ? 1.06 : 0.97, bus: "top" });
  }
}
