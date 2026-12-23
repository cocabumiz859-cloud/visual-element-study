// 카메라. 구르는 동안은 한 박자 늦게 따라오고, 끝나면 앞으로 내려와 두 키를 나란히 보여 준다.
import { clamp, damp, lerp, ease, Spring } from "../../core/kit.js";
import { KINDS } from "./kinds.js";

// 세로 화면 / 가로 화면의 자리.  h 높이, b 뒤로 물러난 거리, y 공이 놓이는 화면 높이(-1 아래 ~ 1 위), follow 옆으로 따라가는 정도
const TALL = { fov: 60, h: 10, b: 12, y: -0.52, follow: 0.56 };
const WIDE = { fov: 42, h: 7.4, b: 12.6, y: -0.48, follow: 0.42 };

const LATE = 8.5; // 옆으로 따라가는 빠르기(작을수록 늦다)
const FAST_FOV = 7; // 빨라질수록 넓어지는 화각
const BRINK_IN = 0.15; // 될까 안 될까: 이만큼 다가간다
const CHAIN_IN = 0.08; // 잇달아 부술수록 다가가는 최대치
const READY_IN = 0.2; // 시작 전에는 가까이서 본다
const END_FOV = 40,
  END_MOVE = [0.08, 0.6]; // 끝 장면: 화각, 움직이기 시작하는 때와 걸리는 초
const TEXT_H = { tall: 255, wide: 330, low: 215 }; // 결과 글자가 화면 아래에서 차지하는 높이(px): 세로, 가로, 아주 낮은 가로

const half = (fov) => Math.tan((fov * Math.PI) / 360);
/** 눈높이 eye, 거리 b 에서 높이 y 인 점을 화면 높이 ndc 에 놓으려면 고개를 얼마나 숙이나 */
const tilt = (eye, y, b, ndc, fov) => Math.atan2(eye - y, b) + Math.atan(ndc * half(fov));

/** 화면 비율에 맞춰 두 자리를 섞는다. */
export function shape(W, H) {
  const k = clamp((W / H - 0.62) / 0.9),
    out = {};
  for (const n in TALL) out[n] = lerp(TALL[n], WIDE[n], k);
  return out;
}
/** 공이 가로로 1u 움직일 때 손가락은 몇 px 움직여야 하나. 공은 늘 손가락 바로 위에 온다. */
export function pxPerU(W, H) {
  const c = shape(W, H);
  return (H / (2 * Math.hypot(c.h - 1, c.b) * half(c.fov))) * (1 - c.follow);
}

export class Camera {
  constructor(calm) {
    this.calm = calm;
    this.zoom = new Spring(0, 300, 20);
    this.reset(false);
  }
  reset(ready) {
    this.x = this.vx = 0;
    this.intro = ready ? 1 : 0;
    this.zoom.set(0);
    this.near = this.chain = 0;
    this.from = null;
    this.k = 0;
    this.eye = [0, 9, 9];
    this.pitch = 0.6;
    this.yaw = this.roll = 0;
    this.fov = 50;
  }
  /** 화각 튕김. 음수면 확 다가갔다 물러나고, 양수면 확 물러났다 다가온다. */
  punch(v) {
    this.zoom.kick(v * (this.calm ? 0.4 : 1));
  }

  /** 구르는 동안. near = 될까 안 될까(0~1), focusX = 그때 공과 상대의 가운데 */
  follow(dt, W, H, s, { live, near, focusX, lean }) {
    const c = shape(W, H),
      run = clamp((s.v - 9) / 13);
    this.x = damp(this.x, lerp(s.x * c.follow, focusX, near * 0.6), LATE, dt);
    this.vx = damp(this.vx, s.vx, 5, dt);
    this.zoom.step(dt);
    if (live) this.intro = damp(this.intro, 0, 4.2, dt);
    this.chain = damp(this.chain, Math.min(1, s.chain / 9), 3, dt);
    this.near = near;
    const inn = 1 - this.chain * CHAIN_IN - near * BRINK_IN - this.intro * READY_IN;
    const h = c.h * inn * (1 - this.intro * 0.22 - near * 0.12),
      b = c.b * inn;
    this.fov = c.fov + run * FAST_FOV + clamp(this.zoom.x, -9, 13) - near * 5;
    this.pitch = tilt(h, 1, b, c.y + this.intro * 0.12 + near * 0.1, this.fov);
    this.eye = [this.x - this.vx * 0.02, h, -s.z + b];
    this.yaw = lean * 0.012;
    this.roll = -lean * 0.03 * (this.calm ? 0.3 : 1);
  }

  /** 끝 장면. 공이 있던 자리와 상대(그리고 살 수 있던 자리)가 한 화면에 들어오는 곳으로. */
  settle(dt, W, H, e) {
    this.zoom.step(dt);
    this.from ??= { eye: [...this.eye], pitch: this.pitch, yaw: this.yaw, fov: this.fov, roll: this.roll };
    const k = (this.k = ease.io3(clamp((e.t - END_MOVE[0]) / END_MOVE[1]))),
      a = this.from,
      q = e.foe.q,
      tall = H > W;
    const top = Math.max(2, 2 * q),
      wide = KINDS[e.foe.k].w * 2 * q,
      xs = [e.x - 1, e.x + 1, e.foe.x - wide, e.foe.x + wide];
    if (e.mode === "side") xs.push(e.safeX - 1, e.safeX + 1);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      t = half(END_FOV);
    const free = clamp((H - TEXT_H[tall ? "tall" : H < 412 ? "low" : "wide"]) / H, 0.3, 0.75); // 글자 위로 남는 화면의 몫. 견주는 그림은 그 한가운데에
    const b = Math.max((top + 0.9) / (2 * t) / (free * (tall ? 0.47 : 0.68)), (x1 - x0 + 0.7) / (2 * t * (W / H))); // 키와 폭이 다 들어오는 거리
    const eyeY = 2.1 + q * 0.7,
      to = { eye: [(x0 + x1) / 2, eyeY, e.z + b], pitch: tilt(eyeY, top * 0.5, b, 1 - 2 * free * 0.55, END_FOV) };
    this.eye = a.eye.map((v, i) => lerp(v, to.eye[i], k));
    this.pitch = lerp(a.pitch, to.pitch, k);
    this.yaw = lerp(a.yaw, 0, k);
    this.roll = lerp(a.roll, 0, k);
    this.fov = lerp(a.fov, END_FOV, k) + clamp(this.zoom.x, -6, 8) * (1 - k);
  }

  /** 바라보는 점(눈에서 10u 앞) */
  get look() {
    const c = Math.cos(this.pitch),
      [x, y, z] = this.eye;
    return [x + Math.sin(this.yaw) * c * 10, y - Math.sin(this.pitch) * 10, z - Math.cos(this.yaw) * c * 10];
  }
}
