// 빛 두 가지: 부엉이 눈에서 쏟아지는 눈빛, 그리고 꼬리에 불이 붙는 순간 피어나는 꽃불.
// 부드럽게 번지는 불빛은 초록 들판과 섞여 탁해진다. 그래서 꽃불은 판화처럼 납작한 세 겹이고, 흐려지지 않고 속부터 뚫리며 사라진다.
// 둘 다 지평선 위쪽(below = false: 부엉이 뒤)과 아래쪽(below = true: 풀밭 위, 쥐 뒤)으로 나눠 그린다. 부엉이와 쥐는 또렷하게 남는다.
import { clamp, lerp, ease, TAU } from "../../core/kit.js";

const { sin, cos, abs, max, min, sqrt } = Math;
const GLINT = "255,248,205", //      눈빛 색
  DARK = "9,24,23"; //               그 바깥의 어둠
const POOL = 1.4; //                 쥐의 발밑에 고이는 빛의 반지름(쥐 키 = 1)
const AIM = { wait: 0.1, sec: 0.12 }; // 들판을 훑던 눈빛이 쥐에게 모여들기 시작하는 때와 걸리는 시간(초)
const LAYERS = [1, 0.72, 0.45]; //   꽃불 세 겹의 크기(겉, 가운데, 속)
const BLOOM = { grow: 0.2, hollow: 0.06, gone: 0.3 }; // 꽃불이 다 퍼지는 때, 속이 뚫리기 시작하는 때, 다 사라지는 때(초)

/** 다섯 꽃잎(반지름 1) */
const petals = () => {
  const p = new Path2D(),
    N = 160;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU,
      r = 0.84 + 0.16 * sqrt(abs(cos(a * 2.5 + 0.8)));
    p.lineTo(cos(a) * r, sin(a) * r);
  }
  p.closePath();
  return p;
};
let PETALS = null;

/** 눈빛이 쥐에게 모인 정도 0..1. since: 눈 뜬 뒤 흐른 시간 */
export const aimed = (since) => ease.smooth(clamp((since - AIM.wait) / AIM.sec));

export class Light {
  constructor() {
    PETALS ??= petals();
    this.bang = null; // 피는 중인 꽃불 { t, R 반지름, colors }
    this.give = 1; //    꽃불의 크기 배수(움직임 줄이기에서는 작게)
  }
  resize(W, H) {
    Object.assign(this, { W, H });
  }
  clear() {
    this.bang = null;
  }
  /** 한쪽만 그리게 지평선에서 자른다. */
  #half(g, hor, below, fn) {
    g.save();
    g.beginPath();
    hor = Math.floor(hor) + (below ? -1 : 2); // 두 조각 사이에 실금이 가지 않게 조금 겹친다
    g.rect(-80, below ? hor : -80, this.W + 160, below ? this.H + 160 - hor : hor + 80);
    g.clip();
    fn();
    g.restore();
  }

  // ---- 꽃불
  /** size 0..1: 쥐를 감싸는 후광 ~ 온 화면. colors: [겉, 가운데, 속]. slow: 몇 배로 천천히 */
  burst(size, colors, slow = 1) {
    this.bang = { t: 0, R: this.H * lerp(0.05, 1.15, size * this.give), colors, slow };
  }
  /** frozen: 화면이 멈춘 동안에는 가장 환한 채로 거의 멎는다. */
  step(real, frozen) {
    const b = this.bang;
    if (b && (b.t += (real * (frozen ? 0.12 : 1)) / b.slow) >= BLOOM.gone) this.bang = null;
  }
  bloom(g, [x, y], hor, below) {
    if (!this.bang) return;
    const { t, R, colors } = this.bang,
      grow = 0.35 + 0.65 * ease.out3(clamp(t / BLOOM.grow)),
      hole = 1.02 * clamp((t - BLOOM.hollow) / (BLOOM.gone - BLOOM.hollow)) ** 1.6;
    LAYERS.forEach((size, i) => {
      const out = R * size * grow,
        gap = R * hole;
      if (gap >= out) return;
      const p = new Path2D();
      p.addPath(PETALS, new DOMMatrix([out, 0, 0, out, x, y]));
      if (gap > 0) p.addPath(PETALS, new DOMMatrix([gap, 0, 0, gap, x, y]));
      g.fillStyle = colors[i];
      // 아래쪽은 안쪽 겹일수록 조금 더 위에서 자른다. 같은 자리에서 자르면 가장자리에 겉의 진한 색이 실처럼 비친다
      this.#half(g, hor - below * i * 2, below, () => g.fill(p, "evenodd"));
    });
  }

  // ---- 눈빛
  /**
   * 두 눈(eyes: { x, y 두 눈의 가운데, u 부엉이 단위의 픽셀 })에서 쏟아지는 빛줄기.
   * aim 0 이면 양옆으로 갈라져 들판을 훑고, 1 이면 쥐의 발밑으로 모인다. a 진하기
   */
  beams(g, cam, { x, y, u }, a, aim, below) {
    const { H } = this,
      far = cam.hor + H * 0.02,
      wide = far - y,
      [fx, fy, k] = cam.project(0, 0, 0),
      low = lerp(far, fy + k * 0.1, aim),
      q = g.createLinearGradient(0, y, 0, low);
    q.addColorStop(0, `rgba(${GLINT},${0.75 * a})`);
    q.addColorStop(1, `rgba(${GLINT},${lerp(0.3, 0.42, aim) * a})`);
    this.#half(g, cam.hor, below, () => {
      g.fillStyle = q;
      for (const m of [-1, 1]) {
        const ex = x + m * 14 * u,
          A = lerp(ex + m * wide * 0.42, fx - m * k * 0.3, aim),
          B = lerp(ex + m * wide * 1.75, fx + m * k * 1.35, aim);
        g.beginPath();
        g.moveTo(ex - 5 * u * aim, y - 8 * u * (1 - aim));
        g.lineTo(ex + 5 * u * aim, y - 8 * u * (1 - aim));
        g.lineTo(max(A, B), low);
        g.lineTo(min(A, B), low);
        g.fill();
      }
    });
  }
  /** 쥐의 발밑에 고인 빛 웅덩이: 무대 조명처럼 혼자 들켰다 */
  pool(g, cam, a) {
    for (const [r, dense] of [
      [POOL, 0.4],
      [POOL * 0.82, 0.9],
    ]) {
      g.fillStyle = `rgba(${GLINT},${dense * a})`;
      g.beginPath();
      for (let i = 0; i < 40; i++) {
        const t = (i / 40) * TAU,
          [x, y] = cam.project(cos(t) * r, 0, sin(t) * r);
        g.lineTo(x, y);
      }
      g.fill();
    }
  }
  /** 모인 눈빛 바깥의 들판은 깜깜해진다: 쥐 혼자 무대에 남는다. 다 그린 들판 위에 덮는다. a 0..1 */
  shade(g, cam, { x, y, u }, a) {
    const { W, H } = this,
      [fx, fy, k] = cam.project(0, 0, 0),
      low = cam.project(0, 0, -POOL)[1],
      q = g.createLinearGradient(0, cam.hor - H * 0.05, 0, cam.hor + H * 0.03);
    q.addColorStop(0, `rgba(${DARK},0)`);
    q.addColorStop(1, `rgba(${DARK},${0.66 * a})`);
    g.fillStyle = q;
    g.beginPath();
    g.rect(-80, cam.hor - H * 0.05, W + 160, H * 1.2);
    g.moveTo(x - 19 * u, y);
    g.lineTo(fx - POOL * k, fy);
    g.ellipse(fx, fy, POOL * k, low - fy, 0, Math.PI, 0, true);
    g.lineTo(x + 19 * u, y);
    g.fill("evenodd");
  }
  /** 눈 둘레의 눈부심 */
  glare(g, { x, y, u }, a) {
    const r = 80 * u,
      q = g.createRadialGradient(x, y, 8 * u, x, y, r);
    q.addColorStop(0, `rgba(${GLINT},${0.5 * a})`);
    q.addColorStop(0.4, `rgba(${GLINT},${0.16 * a})`);
    q.addColorStop(1, `rgba(${GLINT},0)`);
    g.fillStyle = q;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
