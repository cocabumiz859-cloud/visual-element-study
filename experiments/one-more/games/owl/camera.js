// 카메라. 세계 단위는 쥐의 키 = 1. 쥐 뒤 D, 높이 hC 에서 앞(부엉이 쪽)을 본다.
// 빨라지면 화각이 벌어지며 쥐에게 바짝 붙고(세상이 늘어나 보인다), 멈추면 다시 조여든다(부엉이가 성큼 다가온다).
import { Spring, damp, lerp, ease, clamp } from "../../core/kit.js";

const { sin, exp, max } = Math;
const REST = { hor: 0.56, horWide: 0.6, F: 0.66, hC: 1.45, D: 4 }; // hor·F 는 화면 높이 비율. horWide 는 가로 화면
const FAST = { hor: 0.045, F: 0.4, hC: 0.3, D: 1.3 }; //               가장 빠를 때 위 값에서 달라지는 양
const SWIFT = 42; //                                                    화면이 "빠르다"고 느끼기 시작하는 속도(m/s)
const FOV = 0.45; //                                                    화각이 벌어질 때 하늘(해·부엉이)이 작아지는 정도

export class Camera {
  constructor() {
    this.punch = new Spring(0, 160, 15); // 화각 튕김(+ 조여듦, - 벌어짐)
    this.lag = new Spring(0, 90, 12); //    쥐가 앞서 튀어 나간 거리(+), 카메라가 따라붙은 거리(-)
    this.reset();
  }
  reset() {
    this.z = 0; //  쥐의 세계 위치(카메라가 따라가는 곳)
    this.x = 0;
    this.q = 0; //  속도감 0..1
    this.end = null; // 끝난 뒤의 고정 구도
    this.punch.set(0);
    this.lag.set(0);
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.rest = W > H ? REST.horWide : REST.hor;
  }
  /** v: 속도(m/s), look: 부엉이가 보고 있는가 */
  step(real, v, look, t) {
    const goal = 1 - exp(-v / SWIFT),
      { H } = this;
    this.q = damp(this.q, goal, goal > this.q ? 10 : 7, real);
    this.punch.step(real);
    this.lag.step(real);
    if (this.end) return;
    const q = this.q;
    this.hor = (this.rest + FAST.hor * q) * H;
    this.F = REST.F * H * (1 - FAST.F * q + (look ? 0.05 : 0) + this.punch.x * 0.05);
    this.hC = REST.hC - FAST.hC * q;
    this.D = max(1.6, REST.D - FAST.D * q + this.lag.x);
    this.x = sin(t * 2.1) * 0.06 * q;
  }
  /** 해와 부엉이의 배율 */
  get zoom() {
    return this.end ? this.end.zoom : (this.F / (REST.F * this.H)) ** FOV;
  }
  /** 가만히 서 있을 때의 지평선(글자 줄의 기준) */
  get stillHor() {
    return (this.end ? this.end.hor : this.rest) * this.H;
  }

  /** 끝난 뒤의 구도로. hor 지평선, zoom 하늘 배율, F 화각, foot 쥐(꽃)의 발 높이 — 모두 화면 높이 비율. k 0..1 로 옮겨 간다. */
  settle({ hor, zoom, F, foot }, k = 1) {
    const { H } = this,
      u = ease.io2(clamp(k));
    this.from ??= { hor: this.hor, F: this.F, D: this.D, hC: this.hC, zoom: this.zoom };
    const a = this.from,
      f = F * REST.F * H;
    this.end = { hor: lerp(a.hor / H, hor, u), zoom: lerp(a.zoom, zoom, u) };
    this.hor = this.end.hor * H;
    this.F = lerp(a.F, f, u);
    this.hC = lerp(a.hC, REST.hC, u);
    this.D = lerp(a.D, (f * REST.hC) / ((foot - hor) * H), u);
    this.x = 0;
    if (k >= 1) this.from = null;
  }

  /** 쥐에게서 앞으로 dz 떨어진 점 → [화면x, 화면y, 배율]. 카메라 뒤면 배율이 음수 */
  project(x, y, dz) {
    const d = this.D + dz,
      k = d > 0.05 ? this.F / d : -1;
    return [this.W / 2 + (x - this.x) * k, this.hor + (this.hC - y) * k, k];
  }
}
