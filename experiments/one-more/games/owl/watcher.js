// 부엉이의 연기: 노래하며 들썩이고, 목만 홱 돌리고, 노려보고, 돌아서고, 덮친다.
import { Owl, TALL, TOP } from "./owl.js";
import { RULE } from "./sim.js";
import { Spring, clamp, lerp, damp, ease } from "../../core/kit.js";

const { sin, min, max } = Math;
const TURN_BACK = 0.2; //  고개를 되돌리는 시간
const STUMP = 0.2; //      발밑에서 언덕 꼭대기까지(부엉이 키 기준)
const LOOM = 0.09; //      눈을 뜰 때 불쑥 커지는 정도
const PIN = 0.12; //       먹잇감을 찾았을 때의 점 같은 동공

export class Watcher {
  constructor() {
    this.owl = new Owl();
    this.puff = new Spring(0, 260, 16); //  들썩임
    this.tilt = new Spring(0, 90, 11); //   갸웃
    this.loom = new Spring(0, 200, 17); //  불쑥
    this.reset();
  }
  reset() {
    Object.assign(this, { yaw: 1, open: 0, pupil: 0.7, gx: 0, gy: 0.5, turning: 0, returning: 0, stare: false, near: 0 });
    for (const q of [this.puff, this.tilt, this.loom]) q.set(0);
  }
  /** 작을 때(첫 라운드)와 클 때(마지막 라운드)의 키를 화면에서 정한다. */
  resize(W, H, hor, R) {
    const tall = H > W;
    this.H = H;
    this.x = W / 2;
    this.small = R * (tall ? 0.96 : 0.9);
    this.big = (hor - H * (tall ? 0.19 : 0.105)) / (TOP / TALL + STUMP); // 귀깃 끝이 숫자·글자 줄 아래에 오도록
  }
  /** 발 자리와 키 → [x, y, k]. hor 지평선, zoom 하늘 배율. still 이면 들썩임 없이(글자 줄의 기준) */
  spot(hor, zoom, still = false) {
    const k = lerp(this.small, this.big, this.near) * zoom * (still ? 1 : 1 + LOOM * this.loom.x);
    return [this.x, hor - k * STUMP - lerp(0.032, 0.012, this.near) * this.H * zoom, k];
  }

  // ---- 사건
  /** 글자 하나. power 0..1 = 라운드가 갈수록 세게 */
  beat(i, power) {
    const last = i === 9;
    this.puff.kick(last ? 16 : 9 + 4 * power);
    if (!last) this.tilt.kick((i % 2 ? 1 : -1) * (0.6 + power));
  }
  turn() {
    this.turning = 1e-4;
  }
  look(stare) {
    this.open = 1;
    this.stare = stare;
  }
  turnBack() {
    this.turning = 0;
    this.returning = 1e-4;
  }
  catch() {
    Object.assign(this, { yaw: 0, open: 1, turning: 0, returning: 0, pupil: PIN, gx: 0, gy: 0.6 });
  }

  /** looking: 눈을 뜨고 있는가, since: 눈 뜬 뒤 흐른 시간, near: 다가온 정도 0..1 */
  step(real, dt, { looking, since, near, bust, dawn }) {
    this.near = damp(this.near, near, 3, real);
    if (this.turning > 0) {
      this.turning = min(1, this.turning + dt / RULE.turn);
      this.yaw = 1 - ease.io2(this.turning);
    }
    if (this.returning > 0) {
      this.returning += real / TURN_BACK;
      this.open = max(0, 1 - this.returning * 3);
      this.yaw = ease.out2(clamp(this.returning));
      if (this.returning >= 1) this.returning = 0;
    }
    if (dawn >= 0) {
      // 아침이 오면 졸음이 쏟아진다
      this.yaw = max(0, this.yaw - real * 5);
      this.open = max(0, 0.9 - dawn * 1.4);
      this.tilt.t = 0.3;
    } else if (looking) this.#stare(real, since);
    else if (!bust) {
      this.pupil = 0.7;
      this.tilt.t = 0;
    }
    this.loom.t = looking || bust ? 1 : 0;
    for (const q of [this.puff, this.tilt, this.loom]) q.step(real);
  }
  /** 아슬아슬했으면 쥐를 똑바로 노려보고, 아니면 들판을 훑는다. */
  #stare(real, since) {
    if (this.stare) {
      this.pupil = damp(this.pupil, 0.34, 18, real);
      this.gx = 0;
      this.gy = 0.85;
      this.tilt.t = 0.2 * clamp((since - 0.12) * 5);
    } else {
      this.pupil = 0.72;
      this.gx = sin(since * 9) * 0.9;
      this.gy = 0.55;
    }
  }
  draw(g, [x, y, k]) {
    const { yaw, open, pupil, gx, gy } = this;
    this.owl.draw(g, x, y, k, { yaw, open, pupil, gx, gy, puff: this.puff.x, tilt: this.tilt.x * 0.12 });
  }
}
