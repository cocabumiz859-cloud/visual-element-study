// 주인공 눈덩이의 몸: 굴림, 폴짝, 눌림과 늘어남, 그리고 몸에 박혀 함께 구르는 것들.
import * as THREE from "../../vendor/three.module.min.js";
import { clamp, damp, ease, Spring, R } from "../../core/kit.js";
import { KINDS } from "./kinds.js";
import { TRUE_COLOR, HARE } from "./materials.js";

const SINK = 0.09; // 눈에 파묻힌 깊이
const GRAVITY = 42;
const STICK_MAX = 18; // 함께 구르는 것의 수(넘치면 가장 작은 것부터 떨어진다)
const STICK_MIN = 0.13; // 이보다 작아 보이면 눈 속에 묻혀 버린다
const RABBIT = KINDS.findIndex((k) => k.id === "rabbit");
export const RIDER = { k: RABBIT, size: 0.92, dir: new THREE.Vector3(0.5, 0.72, 0.48).normalize() }; // 처음부터 타고 있는 산토끼 한 마리

const UP = new THREE.Vector3(0, 1, 0),
  axis = new THREE.Vector3(),
  v = new THREE.Vector3(),
  size3 = new THREE.Vector3();
const turn = new THREE.Quaternion(),
  none = new THREE.Quaternion(),
  spin = new THREE.Matrix4(),
  local = new THREE.Matrix4();

export class Ball {
  constructor() {
    this.roll = new THREE.Quaternion();
    this.pop = new Spring(1, 460, 17);
    this.matrix = new THREE.Matrix4();
    this.stuck = [];
    this.reset();
  }
  reset() {
    this.roll.setFromEuler(new THREE.Euler(0.4, 0.3, 0.2));
    this.pop.set(1);
    this.stuck.length = 0;
    this.hop = this.hopV = 0;
    this.lean = 0;
    this.bump = 0;
    this.hot = 0;
    this.landed = false;
    this.thumps = [];
    this.riderQ = this.#stand(RIDER.dir, 0.4);
    this.stick(0, 7.2, new THREE.Vector3(-0.72, 0.4, 0.52));
    this.stick(1, 9.2, new THREE.Vector3(-0.3, -0.7, -0.55)); // 처음부터 뭔가 박혀 있어야 구르는 게 보인다
  }
  /** 바깥을 보고 서는 방향 */
  #stand(dir, a) {
    return new THREE.Quaternion().setFromUnitVectors(UP, dir).multiply(new THREE.Quaternion().setFromAxisAngle(UP, a));
  }
  jump(v) {
    this.hopV = Math.max(this.hopV, v);
  }

  /** 부순 것을 몸에 박는다. dir 은 세계 방향(공 가운데 → 바깥) */
  hit(k, S, dir) {
    this.stick(k, S, dir.normalize().applyQuaternion(turn.copy(this.roll).invert()));
  }
  stick(k, S, dir) {
    if (this.stuck.length >= STICK_MAX)
      this.stuck.splice(this.stuck.reduce((m, o, i) => (o.S < this.stuck[m].S ? i : m), 0), 1);
    this.stuck.push({ k, S, dir: dir.clone(), q: this.#stand(dir, R(Math.PI * 2)), age: 0, low: false, size: 0 });
  }

  /** dt 실제 초, g 게임 초, (dx, dz) 이번에 움직인 거리, D 화면이 따라가는 지름 */
  step(dt, g, s, dx, dz, D) {
    const far = Math.hypot(dx, dz);
    this.landed = false;
    this.thumps.length = 0;
    // 굴러간 거리 = 돌아간 각도(반지름 1)
    if (far > 1e-6) {
      axis.set(-dz / far, 0, -dx / far);
      this.roll.premultiply(turn.setFromAxisAngle(axis, far)).normalize();
    }

    this.pop.step(dt);
    this.hot = Math.max(Math.min(s.chain, 8) * 0.06, this.hot - dt * 3); // 이어 부수는 동안에는 식지 않는다
    this.lean = damp(this.lean, s.vx / 14, 16, dt);
    this.bump = damp(this.bump, 0, 9, dt);
    this.hopV -= GRAVITY * g;
    this.hop += this.hopV * g;
    if (this.hop <= 0) {
      if (this.hopV < -5) {
        this.landed = true;
        this.bump = 1;
      }
      this.hop = this.hopV = 0;
    }

    // 박힌 것이 바닥에 닿으면 덜컹
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const o = this.stuck[i],
        r = Math.min(o.S / D, 1);
      o.age += g;
      o.size = 2 * r * (0.62 - 0.14 * r) * ease.outBack(clamp(o.age / 0.18 + 0.4));
      if (o.size < STICK_MIN) {
        this.stuck.splice(i, 1);
        continue;
      }
      const down = v.copy(o.dir).applyQuaternion(this.roll).y;
      if (down < -0.86 && !o.low) {
        o.low = true;
        if (o.size > 0.5 && this.hop <= 0) {
          this.jump(1.6 + o.size);
          this.thumps.push(o);
        }
      } else if (down > -0.5) o.low = false;
    }
  }

  /** 지금 모습의 변환 행렬. swell = 방금 커진 만큼(1 이상), crack = 깨지기 직전의 떨림 */
  shape(s, swell, crack) {
    const p = this.pop.x * swell,
      wide = clamp(Math.abs(this.lean)) * 0.09,
      flat = this.bump * 0.1,
      stretch = clamp(this.hopV * 0.012, -0.06, 0.1);
    const sx = p * (1 + wide + flat) * (1 + crack),
      sy = p * (1 - wide * 0.7 - flat + stretch),
      sz = p * (1 + flat * 0.6);
    this.y = (1 - SINK) * sy + this.hop;
    spin.makeRotationFromQuaternion(this.roll);
    return this.matrix.compose(v.set(s.x, this.y, -s.z), none, size3.set(sx, sy, sz)).multiply(spin);
  }

  paint(w) {
    const put = (k, dir, q, size, color) => {
      local.compose(v.copy(dir).multiplyScalar(0.93 - size * 0.1), q, size3.set(size, size, size)).premultiply(this.matrix);
      w.propM(k, local, color);
    };
    for (const o of this.stuck) put(o.k, o.dir, o.q, o.size, TRUE_COLOR[KINDS[o.k].id]);
    put(RIDER.k, RIDER.dir, this.riderQ, RIDER.size, HARE);
  }

  /** 박살 난 뒤: 박혀 있던 것들의 지금 세계 방향과 크기 */
  spill() {
    return this.stuck.map((o) => ({
      k: o.k,
      dir: o.dir.clone().applyQuaternion(this.roll),
      size: clamp(o.size * 1.15, 0.3, 1.25),
    }));
  }
}
