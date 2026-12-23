// 박살 난 뒤의 몇 초. "쩍" 하고 멈췄다가 와르르 쏟아지고, 공이 있던 자리에는 타고 있던 산토끼 한 마리만 남는다.
// 토끼는 두리번거리다 "여기로 갔으면 살았을" 틈으로 깡충깡충 빠져나간다.
import { clamp, damp, R } from "../../core/kit.js";
import { KINDS, sizeText, twoSizes } from "./kinds.js";
import { RIDER } from "./ball.js";
import { HARE, TRUE_COLOR } from "./materials.js";

export const FREEZE = 0.13; // 쩍: 멈춤과 정적
const GRAVITY = 26;
const ALMOST = 1.15; // 이보다 덜 컸으면 "모자랐다", 더 컸으면 "옆으로 비켰어야"
const SIT = 1.1; // 토끼가 두리번거리는 초
const HOP = { up: 4.4, speed: 5.6 };
const BUNNY_SIZE = 1.15;

export class Ending {
  constructor(s, ball) {
    const k = s.killer;
    this.t = -FREEZE;
    this.x = s.x;
    this.z = -s.z;
    this.D = s.D;
    this.burst = false;
    this.tremble = 1;
    this.foe = { id: k.id, k: k.k, S: k.S, q: k.q, x: k.x, z: -k.z };
    this.mode = k.q <= ALMOST || k.safe === null ? "height" : "side";
    this.safeX = k.safe ?? s.x + Math.sign(s.x - k.x || 1) * (1 + KINDS[k.k].w * 2 * k.q);
    this.side = Math.sign(this.safeX - s.x) || 1;
    // 박혀 있던 것들은 좌우로 흩어진다. 가운데는 토끼 자리로 비워 둔다
    this.debris = ball.spill().map((o) => {
      const d = o.dir.x < 0 ? -1 : 1;
      return {
        ...o,
        at: [s.x + o.dir.x, 1 + o.dir.y * 0.8, this.z + o.dir.z * 0.6],
        v: [d * R(3.4, 8), R(6, 12), R(-1.5, 4)],
        rot: [R(6.28), R(6.28)],
        w: [R(-9, 9), R(-9, 9)],
      };
    });
    this.bunny = {
      x: s.x,
      y: 1.5,
      z: this.z + 0.4,
      vx: Math.sign(k.x - s.x || 1) * 0.7, // 상대 쪽으로 튀어, 둘을 나란히 비추는 화면 안에 내려앉는다
      vy: 10.5,
      vz: 1.5,
      face: 0,
      flip: -2.2, // 가장 높이 떴을 때 얼굴이 이쪽을 본다
      sit: -1,
      hops: 0,
      sat: false,
    };
  }

  /** 결과 화면에 건넬 글자. 모두 실제로 계산한 값이다. */
  words() {
    const over = (this.foe.q - 1) * 100,
      short = over < 0.1 ? Math.max(0.01, over).toFixed(2) : over < 10 ? over.toFixed(1) : Math.round(over),
      [[score, unit], foe] = twoSizes(this.D, this.foe.S),
      gap = sizeText(Math.abs(this.safeX - this.x) * this.D * 0.5, -1).join("");
    return {
      value: Math.floor(this.D * 10) / 10,
      score,
      unit,
      line: this.mode === "height" ? `${short}% 모자랐다` : `${this.side < 0 ? "왼쪽" : "오른쪽"}으로 ${gap}만`,
      sub: `${KINDS[this.foe.k].name} ${foe.join("")}`,
    };
  }

  step(dt, fx, ear) {
    this.t += dt;
    if (this.t < 0) return;
    this.tremble = Math.max(0, this.tremble - dt * 1.1);
    if (!this.burst) {
      this.burst = true;
      fx.shatter(this.x, this.z);
      fx.shed(this.foe.x, this.foe.z, 2 * this.foe.q);
      ear.rabbit();
    }
    for (const o of this.debris) this.#tumble(o, dt, fx);
    this.#bunny(dt, fx, ear);
  }

  #tumble(o, dt, fx) {
    o.v[1] -= GRAVITY * dt;
    for (let i = 0; i < 3; i++) o.at[i] += o.v[i] * dt;
    o.rot[0] += o.w[0] * dt;
    o.rot[1] += o.w[1] * dt;
    if (o.at[1] > 0.02 || o.v[1] >= 0) return;
    const hard = -o.v[1];
    o.at[1] = 0.02;
    o.v[1] = hard > 4 ? hard * 0.35 : 0;
    o.v[0] *= 0.5;
    o.v[2] *= 0.5;
    o.w[0] *= 0.4;
    o.w[1] *= 0.4;
    if (hard > 4) fx.step(o.at[0], o.at[2], 0.34);
    else o.rot[0] = damp(o.rot[0], Math.round(o.rot[0] / 1.571) * 1.571, 12, dt);
  }

  #bunny(dt, fx, ear) {
    const b = this.bunny;
    if (b.sit > 0) {
      b.sit -= dt;
      const k = 1 - b.sit / SIT; // 왼쪽, 오른쪽, 정면
      b.face = k < 0.4 ? -0.8 : k < 0.75 ? 0.8 : 0;
      b.turn = damp(b.turn ?? 0, b.face, 16, dt);
      if (b.sit <= 0) this.#leap(b);
      return;
    }
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (!b.sat) b.flip += dt * 9;
    if (b.y > 0) return;
    b.y = 0;
    fx.step(b.x, b.z, b.sat ? 0.26 : 0.5);
    ear.hop(b.hops++);
    if (!b.sat) {
      b.sat = true;
      b.sit = SIT;
      b.flip = 0;
      b.turn = 0;
      return;
    }
    this.#leap(b);
  }
  /** 살 수 있던 틈으로 한 번 깡충 */
  #leap(b) {
    const past = b.z < this.foe.z + 0.5,
      tx = this.safeX,
      tz = past ? b.z - 9 : this.foe.z + 0.2,
      d = Math.hypot(tx - b.x, tz - b.z) || 1,
      k = HOP.speed / d;
    b.vx = (tx - b.x) * k;
    b.vz = (tz - b.z) * k;
    b.vy = HOP.up;
    b.turn = Math.atan2(b.vx, b.vz);
  }

  paint(w) {
    if (this.t < 0) return;
    for (const o of this.debris) w.prop(o.k, o.at[0], o.at[1], o.at[2], o.size, o.rot[1], o.rot[0], TRUE_COLOR[KINDS[o.k].id]);
    const b = this.bunny,
      air = b.y > 0.03,
      squash = air ? 1 + clamp(b.vy * 0.025, -0.1, 0.22) : 0.86 + 0.14 * clamp((SIT - b.sit) * 6) + Math.sin(this.t * 9) * 0.02;
    if (this.foe.z - b.z < 60)
      w.prop(
        RIDER.k, b.x, b.y, b.z, BUNNY_SIZE, b.turn ?? 0, b.sat ? clamp(-b.vy * 0.06, -0.35, 0.3) * (air ? 1 : 0) : b.flip, HARE,
        squash,
      );
  }

  /** 두 키를 견주는 선에 쓸 화면 좌표. P(x, y) 는 공이 있던 깊이의 점을 화면으로 옮긴다. */
  lines(P) {
    const r = P(this.x + 1, 1)[0] - P(this.x, 1)[0],
      [bx, by] = P(this.x, 1),
      fw = KINDS[this.foe.k].w * 2 * this.foe.q * r;
    return {
      ball: { x: bx, y: by, r, top: P(0, 2)[1] },
      foe: { x: P(this.foe.x, 1)[0], r: fw, top: P(0, 2 * this.foe.q)[1] },
      safe: { x: P(this.safeX, 1)[0], y: by, r },
      mode: this.mode,
      k: this.t - 0.35,
    };
  }
}
