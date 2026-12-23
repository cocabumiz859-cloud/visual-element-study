// 소리 연출: 언제, 무엇을, 얼마나 크게. 재료는 sounds.js.
//  - 노래하는 동안은 계속 쌓이고(북, 목탁, 바람, 발소리), 눈을 뜨는 순간 전부 끊긴다.
//  - top 버스는 정적(hush)을 뚫고 들린다: 눈 뜨는 소리, 심장, 비명, 불.
import { clamp, lerp, damp } from "../../core/kit.js";

const { max } = Math;
const ECHO = 0.55; //           core/audio.js 의 울림 크기. 정적 동안 울림 꼬리도 끊었다가 되돌린다
const CODA = 0.055; //          글자 끝을 닫는 시간
const BREEZE = 0.05; //         가만히 있어도 들리는 들판의 바람. 이것마저 끊기니까 정적이 무섭다
const PUMP = 0.75; //           글자가 울리는 순간 바람·불·흙 소리가 이만큼 물러선다. 노래가 또렷해지고 박자가 출렁인다
const MURMUR = 0.4; //          첫 누름을 기다리며 부엉이가 혼자 흥얼거릴 때의 크기
const CUT = 0.05; //            지난 판의 소리를 거두는 시간
const HUM = { 1: 1, 7: 1.12 }; // 콧소리로 닫히는 글자(궁, 습)와 그 음높이
const CLIMB = [0, 0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // 불이 n 칸일 때 음이 올라가는 반음 수(다섯 음 음계)
const note = (semi) => 2 ** (semi / 12); // 반음 수 → 빠르기
const CHORD = [0, 7, -12, 12, -5]; // 그 음에 차례로 얹는 음(반음). 아슬아슬할수록, 밤이 깊을수록 여럿이 함께 울린다

export class Audio {
  constructor(snd) {
    this.snd = snd;
    this.coda = []; // 지난 판의 마지막 소리들
  }
  /** 새 판. 껍데기가 stopAll() 로 다 끊은 뒤라서 계속 나는 소리를 다시 건다. */
  begin() {
    const { snd } = this;
    // 새벽 가락이나 꽃 소리의 꼬리가 새 노래에 얹히지 않게 눈 깜짝할 사이에 거둔다
    for (const src of this.coda.splice(0)) src?.stop(snd.t + CUT);
    snd.top?.gain.setTargetAtTime(0, snd.t, CUT / 5);
    this.wind = snd.loop("wind", { bus: "amb", f: 400 });
    this.gravel = snd.loop("gravel", { bus: "sfx" });
    this.squeal = snd.loop("squeal", { bus: "sfx" });
    this.bugs = snd.loop("crickets", { bus: "amb" });
    this.fire = snd.loop("fire", { bus: "sfx" });
    this.echo(ECHO, 0.01);
    this.hush = false;
    this.pump = 0; // 방금 글자나 목뼈가 울렸으면 1
  }
  /** 바람을 뺀 모든 소리를 혼잣말처럼 작게, 또는 제 크기로. */
  soft(on) {
    const { snd } = this;
    for (const bus of [snd.sfx, snd.top]) bus?.gain.setTargetAtTime(on ? MURMUR : 1, snd.t + CUT, 0.004);
  }
  /** 판이 끝날 때의 소리. 다음 판이 시작되면 끊는다. */
  #last(name, o) {
    this.coda.push(this.snd.play(name, { bus: "top", ...o }));
  }
  /** 울림 크기를 sec 빠르기로 바꾼다. after 초 뒤부터 */
  echo(v, sec, after = 0) {
    this.snd.wet?.gain.setTargetAtTime(v, this.snd.t + after, sec);
  }
  /** v 속도(m/s), q 속도감, over 불이 밀어 올린 속도감, slide 미끄러지는 중, fire 불 칸, night 0..1, song 노래가 나아간 정도 0..1 */
  frame({ v, q, over, slide, fire, night, song, alive, dt }) {
    this.pump = damp(this.pump, 0, 7, dt);
    const room = 1 - PUMP * this.pump,
      live = alive ? room : 0,
      swell = lerp(0.4, 1.15, song); // 빠르기는 금세 꼭대기에 닿으므로, 노래가 "다"로 갈수록 바람과 불이 차오르게 한다
    this.wind.g(BREEZE + live * swell * 0.5 * q ** 1.6 * (1 + 2.4 * over), 0.04);
    this.wind.f(lerp(620, 3400, q) + 3100 * over, 0.08);
    this.wind.rate(lerp(0.8, 1.25, q) + 0.55 * over, 0.1);
    const k = slide ? clamp(v / 60) : 0;
    this.gravel.g(live * 0.5 * k ** 0.8, 0.03);
    this.gravel.rate(lerp(0.7, 1.3, k), 0.05);
    this.squeal.g(live * 0.16 * k ** 1.2, 0.03);
    this.squeal.rate(lerp(0.62, 1.2, k), 0.04);
    this.bugs.g(lerp(0.035, 0.1, night), 0.4);
    this.fire.g(live * swell * (fire ? 0.06 + 0.055 * fire : 0), 0.05);
  }

  // ---- 쥐
  /** 땅을 박찬다. boost 0..1: 쌓인 불이 로켓처럼 뿜는다 */
  kick(k, boost) {
    this.snd.play("kick", { g: 0.26 + 0.26 * k });
    if (boost) this.snd.play("ignite", { g: 0.3 * boost * k, rate: 1.5 });
  }
  foot(q, over) {
    this.snd.play("step", { g: 0.1 + 0.15 * q + 0.1 * over, rate: 0.9 + q * 0.35 + 0.2 * over, gap: 0.03, det: 0.1 });
  }
  brake(k) {
    this.snd.play("dig", { g: 0.25 + 0.3 * k });
  }
  stop(k) {
    this.snd.play("stop", { g: 0.2 + 0.4 * k });
  }

  // ---- 부엉이
  /** 노래 한 글자. dur 초 만에 끊는다. "무"는 나직하게, "다!"는 크게. 라운드가 갈수록 조금 높고 다급하게, 바람과 불을 뚫고 들리게 크게. */
  sing(i, dur, round) {
    const { snd } = this,
      rate = 1 + 0.011 * (round - 1),
      last = i === 9,
      g = (last ? 0.55 : 0.28 + 0.021 * i) * (1 + 0.05 * (round - 1));
    this.pump = 1;
    this.#voice("v" + i, dur, { g, rate, send: last ? 0.5 : 0.2 });
    if (HUM[i] && dur > 0.17) this.#voice("hum", 0.12, { g: g * 0.8, rate: rate * HUM[i], t: dur - 0.085 });
    snd.play("drum", { g: (last ? 0.38 : 0.16 + 0.02 * i) + round * 0.01, rate: last ? 0.8 : 1, send: last ? 0.3 : 0 });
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
  /** 고개가 n 번에 나눠 도는 중 k 번째. 삐걱, 삐걱… 마지막은 우드득! */
  creak(k, n) {
    const { snd } = this;
    this.pump = 1;
    if (k === n - 1) snd.play("crack", { g: 0.54 });
    else snd.play("creak", { g: 0.62 + (0.3 * k) / n, rate: 0.86 + (0.34 * k) / n, send: 0.25, det: 0.01 });
  }
  /** 눈을 떴다: 온 세상이 조용해지고 심장만 뛴다. hold = 눈 뜨고 있을 시간, hair = 코앞까지 온다 */
  open(near, hold, hair) {
    const { snd } = this;
    snd.hush(hold, 0.05);
    this.echo(0, 0.006);
    this.hush = true;
    snd.play("ting", { g: near ? 0.5 : 0.4, rate: hair ? 0.84 : 1, bus: "top", det: 0.01 });
    // 심장은 나직하게, 두 번째는 일찍: 불이 터지기 직전이 비어 있어야 크게 들린다
    snd.play("heart", { g: hair ? 0.4 : near ? 0.24 : 0.2, t: 0.11, bus: "top", det: 0.01 });
    snd.play("heart", { g: near ? 0.2 : 0.18, t: near ? 0.3 : 0.42, bus: "top", det: 0.01 });
  }
  #wake() {
    if (!this.hush) return;
    this.hush = false;
    this.echo(ECHO, 0.03);
  }
  /**
   * 아슬아슬! n 칸째 불: 쌓일수록 음이 올라간다. big 0..1: 욕심의 크기만큼 크게.
   * 가장 큰 소리에는 더 키울 자리가 없으므로, 작은 대박을 작게 두어 차이를 만든다. hair: 머리카락 한 올 차이면 불길이 한 번 더 밀려온다
   */
  sweet(n, big, hair, round) {
    const { snd } = this;
    this.#wake();
    const roar = 0.28 + 1.6 * big ** 5;
    snd.play("phew", { g: 0.3, bus: "top" });
    snd.play("ignite", { g: roar, rate: 0.94 + n * 0.03, bus: "top", send: 0.05 + 0.2 * big });
    if (hair) snd.play("ignite", { g: roar * 0.9, rate: 0.8, t: 0.11, bus: "top", send: 0.2 });
    CHORD.slice(0, 1 + hair + (round > 5) + (round > 7) + (round > 9)).forEach((k, i) =>
      snd.play("chime", { g: 0.28 + 0.22 * big, rate: note(CLIMB[n] + k), t: 0.05 + i * 0.07, bus: "top", send: 0.35, det: 0 }),
    );
  }
  /** 무사히 멈췄다. 쌓은 불 lost 칸을 잃었으면 올라갔던 음이 한 칸씩 굴러 내려온다. */
  safe(lost) {
    const { snd } = this;
    this.#wake();
    snd.play("lock", { g: 0.45 });
    if (!lost) return;
    snd.play("fizzle", { g: 0.7 + 0.06 * lost, rate: 1 - 0.03 * lost, bus: "top" });
    for (let i = 0; i < lost; i++) snd.play("chime", { g: 0.24, rate: note(CLIMB[lost - i] - 5), t: 0.04 + i * 0.05, bus: "top", det: 0 });
  }

  // ---- 끝
  /** wait = 비명 전의 정적(초) */
  caught(wait) {
    const { snd } = this;
    snd.hush(1.1, 0.3);
    this.echo(0, 0.006); // 비명 직전까지는 노래의 울림도 남기지 않는다
    this.echo(ECHO, 0.01, wait - 0.01);
    this.hush = false;
    this.#last("scream", { g: 0.52, t: wait, send: 0.3, det: 0.02 });
    this.#last("wings", { g: 0.95, t: wait + 0.05 });
  }
  swallow() {
    this.#last("gulp", { g: 1, send: 0.12 });
  }
  bloom() {
    this.#last("bloom", { g: 1.1, send: 0.4 });
  }
  /** 놓은 자리에 발바닥이 탁. 노래하던 북과 목탁 그대로: "바로 이 박자였다" */
  stamp() {
    this.#last("drum", { g: 0.6, rate: 1.2, det: 0 });
    this.#last("tok", { g: 0.8, det: 0 });
  }
  /** 꼬마들의 "와아". g 크기, t 몇 초 뒤 */
  flag(g = 0.55, t = 0) {
    this.#last("cheer", { g, t, send: 0.25 });
  }
  post(q) {
    this.snd.play("pass", { g: 0.12 + 0.3 * q, pan: 0.6, rate: 0.9 + q * 0.4 });
  }
  /** 부엉이가 눈을 감고 해가 터지기까지의 숨죽임(sec 초) */
  dusk(sec) {
    this.snd.hush(sec, 0.02);
  }
  /** 해가 터진다: 불길이 세 번 밀려오고(마지막은 아주 낮고 길게) 꼬마들이 와아, 그 위로 새벽 가락. 가장 큰 대박과 크기는 같고 훨씬 오래간다 */
  dawn(n) {
    this.#wake();
    this.#last("ignite", { g: 1.8, rate: 0.9, send: 0.3 });
    this.#last("ignite", { g: 1.8, rate: 0.6, send: 0.3, t: 0.13 });
    this.#last("ignite", { g: 1.2, rate: 0.5, send: 0.3, t: 0.35 });
    this.#last("cheer", { g: 1.5, send: 0.4, det: 0, t: 0.03 });
    this.#last("cheer", { g: 1.2, rate: 1.12, send: 0.4, det: 0, t: 0.2 });
    this.#last("chime", { g: 0.5, rate: note(CLIMB[n]), send: 0.35, det: 0, t: 0.05 });
    this.#last("dawn", { g: 1.6, send: 0.4, det: 0, t: 0.36 });
    this.#last("birds", { g: 0.35, send: 0.3, det: 0, t: 0.9 });
  }
}
