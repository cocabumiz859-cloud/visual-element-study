// 부엉이의 연기: 노래하며 들썩이고, 돌아볼까 말까 움찔하고, 목을 삐걱삐걱(막판엔 홱) 돌리고, 노려보고, 돌아서고, 덮친다.
import { Owl, TALL, TOP, NECK, EYE } from "./owl.js";
import { Spring, clamp, lerp, damp, ease } from "../../core/kit.js";

const { sin, min, max, round, floor } = Math;
const NOTCH = 0.2; //      목이 한 번 삐걱 돌아가는 시간. 유예가 길면 그만큼 여러 번에 나눠 돈다
const JERK = 0.5; //       그중 실제로 움직이는 몫. 나머지는 뚝 멈춰 있다
const SIDE = 0.6; //       여기까지는 아직 뒤통수다(1 = 등짐, 0 = 우리를 봄). 움찔할 때는 이보다 더 돌지 않아서 얼굴이 안 보인다
const SNAP = 0.08; //      움찔했다가 시치미 떼고 되돌아가는 시간
const COCK = 0.2; //       움찔할 때 고개를 갸우뚱 꺾는 각도
const TURN_BACK = 0.2; //  고개를 되돌리는 시간
const STUMP = 0.2; //      발밑에서 언덕 꼭대기까지(부엉이 키 기준)
const REACH = TOP / TALL + STUMP; // 언덕 꼭대기에서 귀깃 끝까지
const SINK = [0.032, -0.055]; //     언덕 꼭대기가 지평선 위로 솟은 높이(화면 높이 비율): 멀 때, 가까울 때(지평선 앞으로 다가와 앉는다)
const LOOM = 0.09; //      눈을 뜰 때 불쑥 커지는 정도
const LEAN = { big: 1.15, low: 56, wait: 0.1 }; // 코앞까지 들이미는 얼굴: 더 커지는 배수, 내려오는 높이(부엉이 단위), 눈 뜬 뒤 다가오기 시작하는 때(초)
const PIN = 0.12; //       먹잇감을 찾았을 때의 점 같은 동공

export class Watcher {
  /** creak(k, n): 목이 n 번 가운데 k 번째로 삐걱하는 순간(0부터) */
  constructor(creak = () => {}) {
    this.creak = creak;
    this.owl = new Owl();
    this.puff = new Spring(0, 260, 16); //  들썩임
    this.tilt = new Spring(0, 90, 11); //   갸웃
    this.loom = new Spring(0, 200, 17); //  불쑥
    this.lean = new Spring(0, 260, 20); //  얼굴을 들이민 정도 0..1
    this.reset();
  }
  reset(near = 0) {
    Object.assign(this, { yaw: 1, open: 0, pupil: 0.7, gx: 0, gy: 0.5, turning: 0, returning: 0, stare: false, thrill: 0, near });
    Object.assign(this, { peek: null, perk: 0, whirl: 0, most: Infinity }); // 움찔 { t, sec, far }, 귀를 세운 정도, 목에 감긴 바람
    for (const q of [this.puff, this.tilt, this.loom, this.lean]) q.set(0);
  }
  /** 작을 때(첫 라운드)와 클 때(마지막 라운드)의 키를 화면에서 정한다. top: 가장 클 때 귀깃 끝이 올 높이 */
  resize(W, H, hor, R, top) {
    this.H = H;
    this.x = W / 2;
    this.small = R * (H > W ? 0.96 : 0.9);
    this.big = (hor - SINK[1] * H - top) / REACH;
    this.most = Infinity; // 끝난 뒤의 구도에서 넘으면 안 되는 키
  }
  /** 끝난 뒤의 구도(지평선 hor, 하늘 배율 zoom)에서 귀깃 끝이 top 위로 못 나가게 한다. k 0..1 로 움츠러든다. */
  duck(hor, zoom, top, k) {
    const goal = (hor - lerp(...SINK, this.near) * this.H * zoom - top) / REACH;
    this.most = max(goal, lerp(this.big, goal, clamp(k)));
  }
  /** 발 자리와 키 → [x, y, k]. hor 지평선, zoom 하늘 배율. still 이면 들썩임 없이(글자 줄의 기준) */
  spot(hor, zoom, still = false) {
    const k = min(this.most, lerp(this.small, this.big, this.near) * zoom) * (still ? 1 : 1 + LOOM * this.loom.x);
    return [this.x, hor - k * STUMP - lerp(...SINK, this.near) * this.H * zoom, k];
  }
  /** spot() 의 자리에서 두 눈의 한가운데와 부엉이 단위의 픽셀 { x, y, u } */
  eyes([x, y, k]) {
    const u = k / TALL,
      { x: q } = this.lean;
    return { x, y: y + (NECK + LEAN.low * q + (EYE.y - NECK) * (1 + LEAN.big * q)) * u, u: u * (1 + LEAN.big * q) };
  }

  // ---- 사건
  /**
   * 글자 하나를 sec 초 동안. power 0..1 = 라운드가 갈수록 세게.
   * "습"과 "니"에서는 귀를 세우고 돌아볼 듯 움찔한다(지금 놓아야 한다!). "다"에서는 웅크렸다가 홱 돈다.
   */
  beat(i, power, sec = 0.26) {
    this.puff.kick(i === 9 ? 55 : 40 + 10 * power);
    if (i < 9) this.tilt.kick((i % 2 ? 1 : -1) * (2.5 + 2.5 * power));
    this.peek = i === 7 || i === 8 ? { t: 0, sec, far: (0.75 + 0.25 * power) * (i === 7 ? 0.8 : 1) } : null;
    this.puff.t = i === 9 ? -1.2 : 0;
  }
  /** sec 초에 걸쳐 고개를 돌린다. */
  turn(sec = NOTCH) {
    Object.assign(this, { turning: 1e-4, sec, notches: max(1, round(sec / NOTCH)), notch: -1, peek: null });
    this.puff.t = 0;
  }
  /** stare: 쥐를 찾아냈다. thrill 0..1: 얼마나 아슬아슬했나 — 1 이면 눈동자가 코앞까지 온다 */
  look(stare, thrill = 0) {
    this.open = 1;
    this.stare = stare;
    this.thrill = stare ? thrill : 0;
  }
  turnBack() {
    this.turning = 0;
    this.returning = 1e-4;
  }
  /** 밤새 노래하고 눈을 감는다. 돌아서지도 못하고 그 자리에서 존다. */
  doze() {
    Object.assign(this, { returning: 0, turning: 0, yaw: 0, open: 0, stare: false });
  }
  catch() {
    Object.assign(this, { yaw: 0, open: 1, turning: 0, returning: 0, pupil: PIN, gx: 0, gy: 0.6 });
  }

  /** looking: 눈을 뜨고 있는가, since: 눈 뜬 뒤 흐른 시간, near: 다가온 정도 0..1 */
  step(real, dt, { looking, since, near, bust, dawn }) {
    const was = this.yaw;
    this.near = damp(this.near, near, 3, real);
    if (this.peek) this.#flinch(dt);
    if (this.turning > 0) this.#swivel(dt);
    if (this.returning > 0) {
      this.returning += real / TURN_BACK;
      this.open = max(0, 1 - this.returning * 3);
      this.yaw = ease.out2(clamp(this.returning));
      if (this.returning >= 1) this.returning = 0;
    }
    if (dawn >= 0) {
      // 아침이 오면 졸음이 쏟아진다
      this.open = max(0, 0.7 - dawn * 1.2);
      this.tilt.t = 0.3;
    } else if (looking) this.#stare(real, since);
    else if (!bust) {
      this.pupil = 0.7;
      this.tilt.t = 0;
    }
    this.whirl = max(damp(this.whirl, 0, 14, real), min(1, Math.abs(this.yaw - was) / 0.03));
    this.perk = damp(this.perk, this.peek ? this.peek.far : 0, 22, real);
    this.loom.t = looking || bust ? 1 : 0;
    if (!bust) this.lean.t = looking && since > LEAN.wait ? this.thrill : 0; // 덮칠 때는 들이민 얼굴 그대로 달려든다
    for (const q of [this.puff, this.tilt, this.loom, this.lean]) q.step(real);
  }
  /** 돌아볼 듯 고개가 돌다가, 글자가 끝나기 직전에 시치미를 떼고 되돌아간다. */
  #flinch(dt) {
    const q = this.peek,
      back = min(SNAP, q.sec * 0.45);
    q.t += dt;
    const k = ease.out3(clamp(q.t / min(0.09, q.sec * 0.5))) * (1 - ease.in2(clamp((q.t - q.sec + back) / back)));
    this.yaw = lerp(1, SIDE, q.far * k);
    if (q.t >= q.sec) this.peek = null;
  }
  /** 톱니처럼 한 칸씩: 삐걱(움직임) - 뚝(멈춤). 첫 칸에 옆까지 돌고, 다음 칸부터 얼굴이 미끄러져 나온다. */
  #swivel(dt) {
    const n = this.notches;
    this.turning = min(1, this.turning + dt / this.sec);
    const at = min(n - 1, floor(this.turning * n)),
      f = ease.io2(min(1, (this.turning * n - at) / (n > 1 ? JERK : 1)));
    if (n === 1) this.yaw = 1 - f;
    else this.yaw = at ? SIDE * (1 - (at - 1 + f) / (n - 1)) : lerp(1, SIDE, f);
    if (at === this.notch) return;
    this.notch = at;
    this.creak(at, n);
    if (n > 1) this.tilt.kick(at % 2 ? 2.2 : -2.2);
  }
  /** 아슬아슬했으면 쥐를 똑바로 노려보고, 아니면 들판을 훑는다. */
  #stare(real, since) {
    if (this.stare) {
      this.pupil = damp(this.pupil, lerp(0.36, 0.2, this.thrill), 18, real);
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
    const { yaw, open, pupil, gx, gy, perk, whirl } = this;
    const lean = { big: 1 + LEAN.big * this.lean.x, low: LEAN.low * this.lean.x };
    this.owl.draw(g, x, y, k, { yaw, open, pupil, gx, gy, perk, whirl, lean, puff: this.puff.x, tilt: this.tilt.x * 0.12 + perk * COCK });
  }
}
