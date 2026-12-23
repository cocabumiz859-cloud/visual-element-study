// 쥐의 연기. 지금 무엇을 하는 중인지(act)에 따라 자세·표정·꼬리를 정한다.
//   idle 기다림 · run 달림 · slide 미끄러짐 · stop 막 멈춤 · wait 숨죽임 · freeze 얼어붙음 · phew 휴우 · sulk 불이 꺼졌다 · cheer 만세 · caught 들킴 · gone 없음
import { Mouse, POSE, TAIL, copyPose } from "./mouse.js";
import { R, TAU, clamp, lerp } from "../../core/kit.js";

const { sin, cos, PI, max, min, abs, floor, exp } = Math;
const NEAR_MISS = ["tiptoe", "crane", "splits", "handstand"]; // 아슬아슬하게 멈췄을 때
const INNOCENT = ["flower", "tree", "statue", "sit"]; //          일찍 멈춰 시치미를 뗄 때
const GHOSTS = [
  [0.7, 0.5],
  [1.4, 0.3],
  [2.1, 0.16],
]; //          빠른 발의 잔상 [늦은 정도, 진하기]
const SPIN = 5; //                                                출발할 때 헛도는 발이 잦아드는 빠르기
const PHEW = 0.34; //                                             한숨 돌리는 시간
const SULK = 0.45; //                                             꺼진 꼬리를 돌아보는 시간

/** 발 하나의 자리. th = 걸음 위상 */
const step = (x, th) => [x, max(0, 0.13 + 0.2 * sin(th)), 0.36 * cos(th) - 0.06];

export class Actor {
  /** hook: { foot(왼쪽 -1|오른쪽 1, q), skid(k, dt), sweat() } — 발이 땅에 닿을 때, 미끄러질 때, 땀이 날 때 */
  constructor(hook) {
    this.mouse = new Mouse();
    this.hook = hook;
    this.pose = copyPose(POSE.idle);
    this.lastPose = "";
    this.gag = false; // 꽃인 척은 처음 일찍 멈췄을 때 꼭 한 번 보여 준다
    this.reset();
  }
  reset() {
    this.act = "idle";
    this.age = 0; //    이 연기를 시작한 뒤 흐른 시간
    this.phase = 0; //  걸음 위상
    this.t = 0;
    this.glance = 0; // 기다리는 동안 손가락(마우스)이 있는 쪽 -1..1
    this.near = false;
    this.mouse.rest();
  }
  set(act) {
    this.act = act;
    this.age = 0;
  }
  /** 눈이 마주쳤다. near = 아슬아슬하게 멈췄는가 */
  freeze(near) {
    const list = (near ? NEAR_MISS : INNOCENT).filter((n) => n !== this.lastPose);
    let name = list[floor(R(list.length)) % list.length];
    if (!near && !this.gag) {
      this.gag = true;
      name = "flower";
    }
    this.frozen = this.lastPose = name;
    this.near = near;
    this.set("freeze");
  }

  /** v: 속도(m/s), q: 속도감 0..1, fire: 꼬리불 칸 */
  step(dt, { v, q, fire }) {
    const m = this.mouse;
    this.age += dt;
    this.t += dt;
    m.ghosts.length = 0;
    m.gx = 0;
    m.gy = -0.8;
    m.face = this.act === "freeze" || this.act === "caught" ? "fear" : this.act === "cheer" ? "joy" : "calm";
    if (this.act === "freeze") this.hold(dt);
    else this[this.act]?.(dt, v, q);
    const tail =
      this.act === "run"
        ? TAIL.run
        : this.act === "slide"
          ? TAIL.brake
          : this.act === "freeze" || this.act === "caught"
            ? TAIL.shock
            : TAIL.rest;
    m.stepTail(dt, tail, fire && this.act !== "slide" ? 0.34 : 0); // 불이 붙었으면 옆으로 비켜 달아 몸과 얼굴을 가리지 않는다
  }
  #like(name) {
    return copyPose(POSE[name], this.pose);
  }

  run(dt, v, q) {
    // 빨라질수록 몸이 눕고 팔은 뒤로, 발은 바퀴처럼
    const p = this.pose,
      was = floor(this.phase / PI),
      spin = v < 25 ? exp(-this.age * SPIN) : 0; // 출발할 때는 제자리에서 발부터 헛돈다
    this.phase += dt * (min(11, 2.6 + v * 0.17) + 7 * spin) * TAU;
    const a = this.phase,
      b = a + PI,
      jog = 1 - q,
      blur = max(clamp((q - 0.35) * 2), spin * 0.9);
    p.lean = lerp(0.36, 1.12, q);
    p.hp = lerp(-0.05, 0.28, q);
    p.py = 0.31 + abs(sin(a)) * (0.02 + 0.07 * jog);
    p.pz = 0;
    p.roll = sin(a) * lerp(0.15, 0.06, q);
    p.hr = -p.roll * 0.6;
    p.hy = 0;
    p.ear = lerp(0.2, 1, q);
    p.sq = 1 + 0.05 * sin(a * 2);
    p.prop = 0;
    p.fl = step(-0.15, a);
    p.fR = step(0.15, b);
    p.hl = [-0.3 - 0.12 * q, 0.5 + 0.12 * sin(b) * jog, lerp(0.26 * cos(b), -0.5, q)];
    p.hR = [0.3 + 0.12 * q, 0.5 + 0.12 * sin(a) * jog, lerp(0.26 * cos(a), -0.5, q)];
    if (blur > 0)
      for (const [late, dense] of GHOSTS)
        this.mouse.ghosts.push([...step(-0.15, a - late), dense * blur], [...step(0.15, b - late), dense * blur]);
    this.mouse.to(p, dt, 900, 40);
    if (floor(this.phase / PI) !== was) this.hook.foot(was % 2 ? 1 : -1, q);
  }
  slide(dt, v) {
    // 뒤꿈치로 버티며 팔을 휘젓는다
    const p = this.#like("slide"),
      k = clamp(v / 50),
      w = this.t * 34;
    p.hl[0] += cos(w * 0.9) * 0.06;
    p.hl[1] += sin(w) * 0.12 * k;
    p.hR[1] += sin(w * 1.13 + 1) * 0.12 * k;
    p.roll = sin(w * 0.7) * 0.07 * k;
    p.py = lerp(0.27, 0.2, k);
    p.lean = lerp(-0.4, -0.72, k);
    this.mouse.to(p, dt, 620, 30);
    if (dt > 0) this.hook.skid(k, dt);
  }
  stop(dt) {
    // 앞으로 쏠렸다가 돌아온다
    this.mouse.to(POSE.crouch, dt, 260, 15);
    if (this.age > 0.4) this.set("wait");
  }
  wait(dt) {
    // 다음 누름을 기다리며 바르르
    const p = this.#like("crouch"),
      b = sin(this.t * 13);
    p.lean = 0.34 + b * 0.03;
    p.py = 0.26 + b * 0.012;
    p.sq = 1 + b * 0.02;
    p.ear = -0.05;
    this.mouse.to(p, dt);
  }
  hold(dt) {
    this.mouse.to(POSE[this.frozen], dt, 2400, 70);
    if (R() < dt * (this.near ? 26 : 9)) this.hook.sweat();
  }
  phew(dt) {
    const p = this.#like("idle"),
      k = clamp(this.age / PHEW),
      sag = sin(PI * k);
    this.mouse.face = k < 0.7 ? "joy" : "calm";
    p.sq = 1 - 0.2 * sag;
    p.py = 0.3 - 0.07 * sag;
    p.hy = k < 0.75 ? PI : 0;
    p.hl = [-0.26, 0.12, 0.05];
    p.hR = [0.26, 0.12, 0.05];
    this.mouse.to(p, dt, 700, 34);
    if (this.age > PHEW) this.set("wait");
  }
  /** 쌓은 불이 꺼졌다: 귀를 축 늘어뜨리고 연기 나는 꼬리를 돌아본다 */
  sulk(dt) {
    const p = this.#like("idle"),
      m = this.mouse;
    m.face = "fear";
    m.gx = 0.9;
    m.gy = 0.7;
    p.hy = this.age < SULK * 0.8 ? PI : 0;
    p.hr = 0.34;
    p.ear = 0.95;
    p.sq = 0.92;
    p.py = 0.26;
    p.hl = [-0.24, 0.1, 0.05];
    p.hR = [0.24, 0.1, 0.05];
    m.to(p, dt, 700, 34);
    if (this.age > SULK) this.set("wait");
  }
  cheer(dt) {
    const p = this.#like("cheer"),
      hop = abs(sin(this.age * 7));
    p.py = 0.36 + hop * 0.3;
    p.fl[1] = p.fR[1] = hop * 0.26;
    p.hy = PI;
    p.roll = sin(this.age * 7) * 0.12;
    this.mouse.to(p, dt, 800, 36);
  }
  caught(dt) {
    this.mouse.to(POSE.panic, dt, 1500, 34);
  }
  idle(dt) {
    // 숨 쉬고, 귀를 털고, 가끔 이쪽을 돌아본다
    const p = this.#like("idle"),
      t = this.t,
      b = sin(t * 2.6),
      c = t % 5.2,
      peek = c > 2.6 && c < 4.1;
    p.sq = 1 + b * 0.022;
    p.py += b * 0.006;
    p.ear = 0.06 + max(0, sin(t * 1.9) - 0.94) * 6;
    p.lean = 0.02;
    p.hy = peek ? PI : 0;
    p.hr = (peek ? 0.14 * sin((c - 2.6) * 4) : 0.05 * sin(t * 1.1)) + this.glance * 0.3;
    p.roll = this.glance * 0.07;
    this.mouse.to(p, dt, 260, 20);
    this.mouse.eye = c > 3.2 && c < 3.32 ? 0.12 : 1;
    this.mouse.gy = 0;
  }
  /** 부들부들 떠는 정도(세계 단위) */
  get tremble() {
    return this.act === "freeze" ? (this.near ? 0.02 : 0.011) : this.act === "caught" ? 0.03 : 0;
  }
}
