// 소리 연출: 언제, 무엇을, 얼마나 크게. 재료는 sounds.js.
//  - 노래하는 동안은 계속 쌓이고(북, 목탁, 바람, 발소리), 눈을 뜨는 순간 전부 끊긴다.
//  - top 버스는 정적(hush)을 뚫고 들린다: 눈 뜨는 소리, 심장, 비명, 불.
import { clamp, lerp, damp } from "../../core/kit.js";

const { max } = Math;
const ECHO = 0.55; //           core/audio.js 의 울림 크기. 정적 동안 울림 꼬리도 끊었다가 되돌린다
const CODA = 0.055; //          글자 끝을 닫는 시간
const BREEZE = 0.05; //         가만히 있어도 들리는 들판의 바람. 이것마저 끊기니까 정적이 무섭다
const PUMP = 0.55; //           글자가 울리는 순간 바람·불·흙 소리가 이만큼 물러선다. 노래가 또렷해지고 박자가 출렁인다
const HUM = { 1: 1, 7: 1.12 }; // 콧소리로 닫히는 글자(궁, 습)와 그 음높이
const CLIMB = [0, 0, 2, 4, 7, 9, 12, 14, 16]; // 불이 n 칸일 때 음이 올라가는 반음 수(다섯 음 음계)

export class Audio {
  constructor(snd) {
    this.snd = snd;
  }
  /** 새 판. 껍데기가 stopAll() 로 다 끊은 뒤라서 계속 나는 소리를 다시 건다. */
  begin() {
    const { snd } = this;
    this.wind = snd.loop("wind", { bus: "amb", f: 400 });
    this.gravel = snd.loop("gravel", { bus: "sfx" });
    this.squeal = snd.loop("squeal", { bus: "sfx" });
    this.bugs = snd.loop("crickets", { bus: "amb" });
    this.fire = snd.loop("fire", { bus: "sfx" });
    this.echo(ECHO, 0.01);
    this.hush = false;
    this.pump = 0; // 방금 글자가 울렸으면 1
  }
  /** 울림 크기를 sec 빠르기로 바꾼다. after 초 뒤부터 */
  echo(v, sec, after = 0) {
    this.snd.wet?.gain.setTargetAtTime(v, this.snd.t + after, sec);
  }
  /** v 속도(m/s), q 속도감, slide 미끄러지는 중, fire 불 칸, night 0..1, song 노래가 나아간 정도 0..1 */
  frame({ v, q, slide, fire, night, song, alive, dt }) {
    this.pump = damp(this.pump, 0, 7, dt);
    const room = 1 - PUMP * this.pump,
      live = alive ? room : 0,
      swell = lerp(0.4, 1.15, song); // 빠르기는 금세 꼭대기에 닿으므로, 노래가 "다"로 갈수록 바람과 불이 차오르게 한다
    this.wind.g(BREEZE + live * swell * 0.5 * q ** 1.6, 0.04);
    this.wind.f(lerp(620, 3400, q), 0.08);
    this.wind.rate(lerp(0.8, 1.25, q), 0.1);
    const k = slide ? clamp(v / 60) : 0;
    this.gravel.g(live * 0.5 * k ** 0.8, 0.03);
    this.gravel.rate(lerp(0.7, 1.3, k), 0.05);
    this.squeal.g(live * 0.16 * k ** 1.2, 0.03);
    this.squeal.rate(lerp(0.62, 1.2, k), 0.04);
    this.bugs.g(lerp(0.035, 0.1, night), 0.4);
    this.fire.g(live * swell * (fire ? 0.06 + 0.035 * fire : 0), 0.05);
  }

  // ---- 쥐
  kick(k) {
    this.snd.play("kick", { g: 0.3 + 0.35 * k });
  }
  foot(q) {
    this.snd.play("step", { g: 0.1 + 0.15 * q, rate: 0.9 + q * 0.35, gap: 0.03, det: 0.1 });
  }
  brake(k) {
    this.snd.play("dig", { g: 0.25 + 0.4 * k });
  }
  stop(k) {
    this.snd.play("stop", { g: 0.2 + 0.4 * k });
  }

  // ---- 부엉이
  /** 노래 한 글자. dur 초 만에 끊는다. "무"는 나직하게, "다!"는 크게. 라운드가 갈수록 조금 높고 다급하게. */
  sing(i, dur, round) {
    const { snd } = this,
      rate = 1 + 0.011 * (round - 1),
      last = i === 9,
      g = last ? 0.66 : 0.28 + 0.021 * i;
    this.pump = 1;
    this.#voice("v" + i, dur, { g, rate, send: last ? 0.5 : 0.2 });
    if (HUM[i] && dur > 0.17) this.#voice("hum", 0.12, { g: g * 0.8, rate: rate * HUM[i], t: dur - 0.085 });
    snd.play("drum", { g: (last ? 0.6 : 0.16 + 0.02 * i) + round * 0.01, rate: last ? 0.8 : 1, send: last ? 0.3 : 0 });
    snd.play("tok", { g: 0.12 + 0.01 * i, rate: 2 ** (i / 12), det: 0 });
  }
  /** 구운 목소리를 dur 초에서 닫는다(play 로는 길이를 바꿀 수 없어서 직접 건다). */
  #voice(name, dur, { g, rate, send = 0, t = 0 }) {
    const { snd } = this,
      { ctx } = snd;
    snd.log?.push({ at: +snd.clock.toFixed(3), name, g, rate, t });
    const b = ctx && snd.buf(name);
    if (!b) return;
    const src = ctx.createBufferSource(),
      env = ctx.createGain(),
      at = snd.t + t,
      end = at + max(0.06, dur - CODA * 0.6);
    src.buffer = b;
    src.playbackRate.value = rate;
    env.gain.setValueAtTime(g, at);
    env.gain.setValueAtTime(g, end);
    env.gain.linearRampToValueAtTime(0.0001, end + CODA);
    src.connect(env);
    env.connect(snd.sfx);
    if (send) {
      const wet = ctx.createGain();
      wet.gain.value = send;
      env.connect(wet);
      wet.connect(snd.send);
    }
    src.start(at);
    src.stop(end + CODA + 0.02);
    src.onended = () => env.disconnect();
  }
  turn() {
    this.snd.play("crack", { g: 0.75 });
  }
  /** 눈을 떴다: 온 세상이 조용해지고 심장만 뛴다. hold = 눈 뜨고 있을 시간 */
  open(near, hold) {
    const { snd } = this;
    snd.hush(hold, 0.05);
    this.echo(0, 0.006);
    this.hush = true;
    snd.play("ting", { g: near ? 0.55 : 0.4, bus: "top", det: 0.01 });
    // 심장은 나직하게, 두 번째는 일찍: 불이 터지기 직전이 비어 있어야 크게 들린다
    snd.play("heart", { g: near ? 0.26 : 0.2, t: 0.11, bus: "top", det: 0.01 });
    snd.play("heart", { g: near ? 0.3 : 0.2, t: near ? 0.34 : 0.42, bus: "top", det: 0.01 });
  }
  #wake() {
    if (!this.hush) return;
    this.hush = false;
    this.echo(ECHO, 0.03);
  }
  /** 아슬아슬! n 칸째 불. 쌓일수록 음이 올라간다. */
  sweet(n, add) {
    const { snd } = this,
      up = CLIMB[n];
    this.#wake();
    snd.play("phew", { g: 0.4, bus: "top" });
    snd.play("ignite", { g: 0.9 + 0.04 * n, rate: 0.94 + n * 0.03, bus: "top", send: 0.15 });
    snd.play("chime", { g: 0.6, rate: 2 ** (up / 12), t: 0.05, bus: "top", send: 0.35, det: 0 });
    if (add > 1) snd.play("chime", { g: 0.6, rate: 2 ** ((up + 7) / 12), t: 0.13, bus: "top", send: 0.35, det: 0 });
  }
  safe(lost) {
    this.#wake();
    this.snd.play("lock", { g: 0.45 });
    if (lost) this.snd.play("fizzle", { g: 0.35 + 0.05 * lost });
  }

  // ---- 끝
  /** wait = 비명 전의 정적(초) */
  caught(wait) {
    const { snd } = this;
    snd.hush(1.1, 0.3);
    this.echo(0, 0.006); // 비명 직전까지는 노래의 울림도 남기지 않는다
    this.echo(ECHO, 0.01, wait - 0.01);
    this.hush = false;
    snd.play("scream", { g: 0.95, t: wait, bus: "top", send: 0.35, det: 0.02 });
    snd.play("wings", { g: 0.85, t: wait + 0.05, bus: "top" });
  }
  swallow() {
    this.snd.play("gulp", { g: 1, bus: "top", send: 0.12 });
  }
  bloom() {
    this.snd.play("bloom", { g: 0.5, bus: "top", send: 0.4 });
  }
  flag() {
    this.snd.play("cheer", { g: 0.55, send: 0.25 });
  }
  post(q) {
    this.snd.play("pass", { g: 0.12 + 0.3 * q, pan: 0.6, rate: 0.9 + q * 0.4 });
  }
  dawn() {
    this.#wake();
    this.snd.play("dawn", { g: 0.8, bus: "top", send: 0.4, det: 0, t: 0.05 });
    this.snd.play("birds", { g: 0.35, bus: "top", send: 0.3, det: 0, t: 0.35 });
  }
}
