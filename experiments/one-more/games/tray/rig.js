// 주인공 몸놀림: 걸음 속도·위태로움·사건을 받아 매 프레임 자세를 만든다. 모든 것이 용수철이라 한 박자씩 늦게 따라온다.
import { TAU, clamp, lerp, damp, inv, Spring, noise1, R } from "../../core/kit.js";
import { pose } from "./hero.js";

const STRIDE = [0.09, 0.3]; // 발을 내딛는 폭(m): 살살 → 전력 질주
const EYE = 1.3; // 눈높이(m)
const WORRY = 0.55; // 위태로움이 이만큼이면 겁먹은 얼굴. 웃는 얼굴보다 먼저다
const FLAIL = [0.42, 0.95]; // 위태로움이 이 사이에서 두 팔이 풍차가 된다
const LOAD = 8; // 이 장수부터는 무게가 몸에 실린다: 무릎이 떨리고, 이를 악물고, 땀이 난다

export class Rig {
  constructor() {
    this.reset();
  }
  reset() {
    this.t = 0;
    this.knees = 0; // 무거워서 무릎이 떨리는 폭
    this.act = "play"; // play | shock | aigo | win
    this.actT = 0;
    // 걸음
    this.phase = 0;
    this.dir = 1;
    this.stride = STRIDE[0];
    this.run = 0; // 0 서 있음 … 1 달림
    this.skid = 0;
    this.braking = false;
    this.steps = []; // 이번 프레임에 땅을 디딘 발(0 왼발, 1 오른발)
    // 뒤따라오는 것들
    this.tilt = new Spring(0, 240, 17);
    this.sq = new Spring(0, 520, 19);
    this.hx = new Spring(0, 150, 9);
    this.hy = new Spring(0, 210, 11);
    this.apron = new Spring(0, 110, 7);
    this.head = new Spring(0, 200, 14);
    this.hand = [-1, 1].map((side) => [new Spring(side * 0.26, 330, 22), new Spring(-0.66, 330, 22)]);
    this.fist = [1, 1];
    this.wind = 0;
    // 얼굴
    this.mood = "calm";
    this.joy = 0; // 아래 셋은 그 표정이 남은 시간(초)
    this.gasp = 0;
    this.relief = 0;
    this.hurray = 0; // 큰돈을 다 내려놓은 뒤 만세 부를 시간(초)
    this.yay = false; // 지금 만세 중인가
    this.side = 1; // "휴~" 하고 한숨을 내쉬는 쪽
    this.face = 0;
    this.look = [0, 0];
    this.blink = 1.2;
  }
  /** 쟁반이 얹혔을 때: 무릎이 굽었다 펴진다. */
  bump(k) {
    this.sq.kick(k);
    this.hy.kick(-k * 0.35);
    for (const [, y] of this.hand) y.kick(-k * 1.1);
  }
  /** 끝난 뒤 연기: shock(슬로모션) → aigo(머리 감싸기) | win(만세) */
  play(act) {
    this.act = act;
    this.actT = 0;
  }
  /** c: { target:[x,y]|null 보는 곳, danger, lean 탑이 기운 정도(m), side 던지는 쪽, flick 내려놓는 중인가 } */
  update(dt, s, c) {
    this.t += dt;
    this.actT += dt;
    this.joy = Math.max(0, this.joy - dt);
    this.gasp = Math.max(0, this.gasp - dt);
    this.relief = c.danger > WORRY ? 0 : Math.max(0, this.relief - dt);
    const v = s.v,
      a = s.over ? 0 : s.a,
      speed = Math.abs(v),
      lean = c.lean ?? 0,
      idle = s.n === 0 && inv(0.15, 1.1, speed) < 0.2;
    if (speed > 0.5) this.dir = v > 0 ? 1 : -1;
    this.yay = this.act === "win" || (this.hurray > 0 && !s.n && !c.flick);
    if (this.yay) this.hurray -= dt;
    this.walk(dt, v, a, speed, s.n);
    this.knees = s.over || this.calm ? 0 : Math.max(0, s.n - LOAD + 1) * 0.0045;
    // 기울기와 뒤따르는 것들
    this.tilt.t = clamp(v * 0.035 + a * 0.0052, -0.42, 0.42);
    this.hx.t = clamp(-v * 0.014 - a * 0.0012, -0.12, 0.12);
    this.apron.t = clamp(-v * 0.09, -0.6, 0.6) + Math.sin(this.t * 2.1) * 0.03;
    this.sq.t = Math.min(s.n * 0.008, 0.1); // 쌓을수록 짓눌린다
    this.head.t = clamp(-lean * 0.22, -0.16, 0.16) * (c.danger > 0.4 ? 1 : 0.4);
    for (const q of [this.tilt, this.hx, this.hy, this.apron, this.sq, this.head]) q.step(dt);
    this.gaze(dt, s, c, lean, idle);
    this.arms(dt, s, c, lean, idle);
    this.mood = this.moodOf(s.n, c.danger, idle);
  }
  /** 땅에 붙은 발은 미끄러지지 않게 속도와 보폭을 맞춘다. 무거우면 종종걸음 */
  walk(dt, v, a, speed, n) {
    this.run = inv(0.15, 1.1, speed);
    this.stride = lerp(STRIDE[0], STRIDE[1], inv(0.3, 7, speed)) * lerp(1, 0.6, inv(4, 12, n));
    const was = Math.floor(this.phase * 2);
    this.phase += (speed * dt) / (4 * this.stride);
    const now = Math.floor(this.phase * 2);
    this.steps.length = 0;
    if (now !== was && speed > 0.35) this.steps.push(now & 1);
    this.braking = speed > 1.6 && a * v < 0 && Math.abs(a) > 12;
    this.skid = damp(this.skid, this.braking ? 1 : 0, this.braking ? 26 : 12, dt);
  }
  /** 얼굴 돌리기, 눈동자, 깜빡임 */
  gaze(dt, s, c, lean, idle) {
    let face = 0;
    if (this.act === "play") {
      if (c.danger > 0.6) face = clamp(lean * 0.9, -0.5, 0.5);
      else if (this.relief > 0) face = this.side * 0.6;
      else if (idle) face = noise1(this.t * 0.55, 3) * 0.75; // 두리번
      else face = clamp(s.v * 0.3, -0.85, 0.85);
    }
    this.face = damp(this.face, face, idle ? 5 : 13, dt);
    let x = this.face,
      y = 0.1;
    if (c.target) {
      const dx = c.target[0] - s.x,
        dy = c.target[1] - EYE,
        m = Math.hypot(dx, dy) || 1;
      x = dx / m;
      y = -dy / m;
    } else if (idle) {
      x = noise1(this.t * 0.55 + 0.4, 3) * 1.1;
      y = noise1(this.t * 0.4, 8) * 0.5;
    }
    this.look[0] = damp(this.look[0], clamp(x, -1, 1), 16, dt);
    this.look[1] = damp(this.look[1], clamp(y, -1, 1), 16, dt);
    this.blink -= dt;
    if (this.blink < -0.11) this.blink = R(1.4, 3.6);
  }
  moodOf(n, danger, idle) {
    if (this.act !== "play") return this.act === "win" ? "joy" : this.act;
    if (this.gasp > 0) return "scare";
    if (danger > WORRY) return "scare";
    if (this.joy > 0) return "joy";
    if (this.relief > 0) return "phew";
    if (n >= LOAD || (n >= 3 && (this.run > 0.5 || danger > 0.35))) return "focus";
    if (idle) return "proud";
    return n === 0 && this.run > 0.5 ? "joy" : "calm";
  }
  /** 두 손이 가고 싶은 자리를 정한다. 손은 용수철로 따라간다. */
  arms(dt, s, c, lean, idle) {
    const n = s.n,
      t = this.t,
      d = c.danger;
    const set = (i, x, y, fist) => {
      this.hand[i][0].t = x;
      this.hand[i][1].t = y;
      this.fist[i] = fist;
    };
    this.wind += dt * lerp(7, 17, inv(0.5, 1, d));
    if (this.act === "shock") {
      set(0, -0.52, -1.66, 0);
      set(1, 0.52, -1.66, 0);
    } else if (this.act === "aigo") {
      const q = Math.sin(this.actT * 9) * 0.03; // 머리를 감싸고 흔든다
      set(0, -0.4, -1.44 + q, 0);
      set(1, 0.4, -1.44 - q, 0);
    } else if (this.yay) {
      const q = Math.abs(Math.sin(this.actT * 7)) * 0.16; // 만세
      set(0, -0.56, -1.5 - q, 1);
      set(1, 0.56, -1.5 - q, 1);
    } else if (c.flick) {
      const q = Math.sin(t * 38) * 0.16; // 착착착 내려놓는 손짓
      set(0, c.side * 0.5 - 0.12, -1.3 + q, 0);
      set(1, c.side * 0.5 + 0.12, -1.3 - q, 0);
    } else if (n === 0 && idle) {
      const q = Math.sin(t * 2.3) * 0.012; // 허리에 두 손
      set(0, -0.25, -0.66 + q, 1);
      set(1, 0.25, -0.66 + q, 1);
    } else if (n === 0) {
      const q = Math.sin(this.phase * TAU) * 0.2 * this.run; // 달리며 팔 휘젓기
      set(0, -0.34 + q * 0.5, -0.8 + q, 1);
      set(1, 0.34 + q * 0.5, -0.8 - q, 1);
    } else if (this.relief > 0 && d < 0.6) {
      const i = this.side > 0 ? 0 : 1, // 한숨 쉬는 반대쪽 손으로 이마를 훔친다
        out = i ? 1 : -1,
        q = Math.sin(this.relief * 13) * 0.07;
      set(i, out * 0.22 + q, -1.44, 0);
      set(1 - i, -out * 0.56, -1.02, 0);
    } else if (n <= 2 && d < 0.5) {
      const i = this.dir > 0 ? 1 : 0, // 한 손으로 척 받치고 한 손은 허리
        out = i ? 1 : -1;
      set(i, out * 0.4, -1.62, 0);
      set(1 - i, -out * 0.25, -0.66, 1);
    } else {
      // 두 팔 벌려 균형: 위태로울수록 풍차처럼 휘젓는다
      const k = inv(FLAIL[0], FLAIL[1], d),
        w = 0.05 + k * 0.24,
        y = -1.08 - k * 0.12,
        b = Math.sin(t * 5) * 0.02;
      set(0, -0.58 + Math.cos(this.wind) * w * 0.8, y + lean * 0.35 + Math.sin(this.wind) * w + b, 0);
      set(1, 0.58 + Math.cos(this.wind + 2.4) * w * 0.8, y - lean * 0.35 + Math.sin(this.wind + 2.4) * w - b, 0);
    }
    for (const h of this.hand) for (const q of h) q.step(dt);
  }
  /** 발 하나의 [x, y, 회전]. 딛는 발은 뒤로 밀리고, 뜬 발은 앞으로 넘어온다. 급히 설 때는 앞발로 버틴다. */
  foot(i, s) {
    const speed = Math.abs(s.v),
      p = (this.phase + i * 0.5) % 1,
      down = p < 0.5,
      u = down ? p * 2 : (p - 0.5) * 2,
      k = this.run * (1 - this.skid);
    const stepX = this.dir * this.stride * (down ? 1 - 2 * u : -1 + 2 * u),
      stepY = down ? 0 : -Math.sin(u * Math.PI) * lerp(0.05, 0.2, inv(0.5, 6, speed)),
      stepR = down ? 0 : this.dir * lerp(0.75, -0.35, u) * clamp(speed / 4);
    const restX = (i ? 1 : -1) * Math.min(0.15 + s.n * 0.012, 0.3), // 무거울수록 벌려 버틴다
      front = (i ? 1 : -1) === this.dir,
      skidX = this.dir * (front ? 0.4 : -0.12),
      skidR = front ? -this.dir * 0.34 : 0;
    return [lerp(lerp(restX, stepX, k), skidX, this.skid), lerp(stepY * k, 0, this.skid), lerp(stepR * k, skidR, this.skid)];
  }
  /** 지금 자세(hero.js 의 drawHero 가 그릴 수 있는 모양) */
  pose(s, c) {
    const d = c.danger,
      k = this.run * (1 - this.skid),
      hop = this.yay ? -Math.abs(Math.sin(this.actT * 7)) * 0.14 * (1 - this.run) : 0, // 깡충깡충
      shiver = d > 0.6 ? Math.sin(this.t * 47) * 0.012 * inv(0.6, 1, d) : 0;
    return pose({
      t: this.t,
      dir: this.dir,
      tilt: this.tilt.x + shiver,
      sq: clamp(this.sq.x + Math.sin(this.t * 38) * this.knees, -0.22, 0.3),
      bob: -Math.abs(Math.sin(this.phase * TAU)) * 0.03 * k + this.skid * 0.05 + hop,
      headY: hop,
      headR: this.head.x,
      feet: [0, 1].map((i) => {
        const f = this.foot(i, s);
        f[1] += hop;
        return f;
      }),
      hands: this.hand.map(([x, y]) => [x.x, y.x + hop]),
      fist: this.fist,
      hair: [this.hx.x, this.hy.x + Math.sin(this.t * 2.4) * 0.004],
      apron: this.apron.x,
      mood: this.mood,
      face: this.face,
      look: this.look,
      blink: this.blink < 0 ? 1 : 0,
      sweat: this.act === "play" ? Math.max(inv(0.55, 0.8, d), inv(LOAD, 13, s.n) * 0.8) : 0,
    });
  }
}
