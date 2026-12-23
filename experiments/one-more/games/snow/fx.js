// 눈가루·파편·충격 고리 조리법. 작은 일은 작게, 큰 일은 화면이 터지게.
// 규칙: 큰 눈구름은 부딪힌 자리에 남아 금방 뒤로 지나간다. 공과 앞길을 오래 가리지 않는다.
import { clamp, lerp, R } from "../../core/kit.js";
import { SWEET, RICH } from "./sim.js";
import { KINDS } from "./kinds.js";
import { GOLD, RED, SLATE, WHITE } from "./materials.js";

const TAU = Math.PI * 2,
  ICE = [0.82, 0.92, 0.98],
  WARM = [1, 0.93, 0.7];

/** 재질마다 파편의 모양(form 가로·세로·깊이, lump 둥근 덩어리)과 속살 두 가지 색 */
const SHARD = {
  wood: {
    form: [2.1, 0.42, 0.55],
    inside: [[0.5, 0.36, 0.28], [0.72, 0.56, 0.42]],
  },
  soft: { lump: true, form: [1, 0.9, 1], inside: [WHITE, [0.9, 0.95, 0.98]] },
  plate: {
    form: [1.3, 0.34, 1.1],
    inside: [[0.45, 0.22, 0.18], [0.7, 0.4, 0.3]],
  },
  steel: {
    form: [1.7, 0.26, 0.9],
    inside: [[0.35, 0.44, 0.5], [0.75, 0.9, 0.97]],
  },
  stone: {
    form: [1.1, 0.95, 1],
    inside: [[0.52, 0.58, 0.63], [0.7, 0.76, 0.8]],
  },
  glass: {
    form: [1.35, 0.22, 1.2],
    inside: [[0.72, 0.9, 0.97], [0.85, 0.96, 1]],
  },
  ice: { form: [0.8, 1.5, 0.75], inside: [[0.75, 0.93, 1], WHITE] },
};

export class Fx {
  constructor(world, calm) {
    this.w = world;
    this.few = calm ? 0.6 : 1;
    this.debt = 0;
  }
  reset() {
    this.debt = 0;
  }

  /** 뭉게뭉게: 크고 짧은 눈구름. carry = 공을 따라 앞으로 밀려가는 속도 */
  cloud(x, y, z, n, power, size, carry = 0) {
    for (let i = 0; i < n * this.few; i++) {
      const a = R(TAU),
        p = power * R(0.3, 1),
        s = size * R(0.55, 1);
      this.w.puff(
        x + Math.cos(a) * size * 0.5, y + R(0.4) * size, z + Math.sin(a) * size * 0.4, Math.cos(a) * p, R(0.5, 3) + power * 0.25,
        Math.sin(a) * p * 0.6 - carry * R(0.1, 0.7), { size: s * 0.5, end: s, life: R(0.26, 0.5), drag: 3.2, grav: 3 },
      );
    }
  }
  /** 왕관: 작은 알갱이가 사방으로 튀어 올랐다 떨어진다 */
  crown(x, y, z, n, power, carry = 0) {
    for (let i = 0; i < n * this.few; i++) {
      const a = R(TAU),
        p = power * R(0.45, 1),
        s = R(0.07, 0.19);
      this.w.puff(
        x + Math.cos(a) * 0.4, y, z + Math.sin(a) * 0.4, Math.cos(a) * p, power * R(0.35, 1),
        Math.sin(a) * p * 0.7 - carry * R(0.5, 1.2), { size: s, end: s * 0.4, life: R(0.35, 0.75), drag: 0.9, grav: 22 },
      );
    }
  }
  /** 바닥에 낮게 퍼지는 고리 모양 눈먼지 */
  dust(x, z, n, v) {
    for (let i = 0; i < n * this.few; i++) {
      const a = (i / n) * TAU;
      this.w.puff(x + Math.cos(a), 0.15, z + Math.sin(a), Math.cos(a) * 4, 2, Math.sin(a) * 4 - v * 0.6, {
        size: 0.16,
        end: 0.34,
        life: 0.36,
      });
    }
  }

  /** 출발: 땅을 박차고 튀어 나간다 */
  go(s) {
    const z = -s.z;
    this.cloud(s.x, 0.2, z + 0.6, 9, 5, 0.7);
    this.crown(s.x, 0.3, z, 16, 8, s.v * 0.4);
    this.w.ring(s.x, z, 5, 0.5, 0.7);
  }

  /** 밀리는 쪽 반대로 눈이 뿜어진다. side = 옆 속도(0~1), cut = 방향을 꺾은 세기(0~1) */
  spray(g, s, side, cut, low) {
    const v = Math.abs(side),
      d = Math.sign(side) || 1;
    if (low) this.debt += g * (10 + v * v * 105 + cut * 120) * this.few;
    while (this.debt > 1) {
      this.debt--;
      const to = R() < v ? -d : R() < 0.5 ? -1 : 1,
        p = 1.4 + v * 7.5 + cut * 5,
        s0 = R(0.08, 0.18) + v * 0.06;
      this.w.puff(
        s.x + to * R(0.45, 0.85), 0.1, -s.z + R(-0.2, 0.7), to * p * R(0.4, 1), (0.8 + v * 5.2 + cut * 2.5) * R(0.4, 1),
        -s.v * R(0.15, 0.5),
        { size: s0, end: R(0.16, 0.36) + v * R(0.1, 0.36), life: R(0.25, 0.42) + v * 0.2, drag: 2.4, grav: 9 },
      );
    }
  }

  /** 부쉈다! first = 이 물체를 처음 크게 부순 순간(더 화려하게) */
  crush(e, s, first) {
    const q = e.ratio,
      big = clamp((q - 0.25) / 0.75),
      z = -e.z,
      h = 2 * q,
      sweet = q > SWEET,
      more = (first ? 1.35 : 1) * (1 + Math.min(Math.max(0, e.chain - 1), 8) * 0.05); // 이어 부술수록 조금씩 더
    const body = q >= RICH ? GOLD : SLATE,
      shard = SHARD[KINDS[e.kind].mat];
    for (let i = Math.round((4 + big * big * 26) * more * this.few); i > 0; i--) {
      const a = R(-1.9, 1.9),
        p = R(3, 9) * (0.6 + big * 0.8),
        size = R(0.1, 0.32) * (0.5 + big * 0.9),
        color = i % 5 < 3 ? body : i % 5 === 3 ? shard.inside[i % 2] : WHITE;
      this.w.bit(
        e.x + R(-0.4, 0.4) * h, h * R(0.15, 0.95), z + R(-0.3, 0.3), Math.sin(a) * p, R(3, 9) * (0.65 + big * 0.7),
        -s.v * R(0.75, 1.5) - Math.cos(a) * p * 0.5, size, R(0.7, 1.25), color, shard,
      );
    }
    if (q >= RICH)
      this.w.star(
        e.x, h * 0.5, z - 0.6, lerp(1.7, sweet ? 4 : 3.2, big * big) * Math.sqrt(more) * (this.few < 1 ? 0.7 : 1), GOLD,
      );
    // 몇 조각은 카메라 쪽으로 날아와 화면 옆으로 빠져나간다. 비껴 부쉈으면 그 바깥쪽으로만. 가운데(다음 갈 길)는 비워 둔다
    const off = e.x - s.x;
    if (sweet)
      for (let i = 0; i < 6; i++) {
        const d = Math.abs(off) > 0.5 ? Math.sign(off) : i % 2 ? 1 : -1,
          size = R(0.28, 0.5) / Math.sqrt(Math.max(...shard.form)); // 긴 널빤지는 그만큼 작게
        this.w.bit(
          e.x + d * R(0.4, 0.9), h * R(0.4, 0.9), z, d * R(3.5, 8), R(9, 16), -s.v * R(0, 0.2), size, 1.1,
          i % 3 ? body : WHITE, shard,
        );
      }
    this.cloud(e.x, h * 0.25, z, Math.round((3 + big * big * 9) * more), 2 + big * 7, 0.4 + big * 0.75, s.v * 0.6);
    this.crown(e.x, h * 0.5, z, Math.round((3 + big * big * 20) * more), 4 + big * 9, s.v * 0.7);
    if (big > 0.45) this.w.ring(e.x, z, 2.5 + big * 6, 0.42, 0.55 + big * 0.35, sweet ? WARM : WHITE);
  }

  /** 박살: 얼음 조각이 좌우로 쏟아지고(가운데는 토끼 자리), 넷 중 하나는 화면까지 날아온다. */
  shatter(x, z) {
    this.w.star(x, 1, z - 0.5, 4.6, RED);
    for (let i = 0; i < 60; i++) {
      const d = R() < 0.5 ? -1 : 1,
        far = i % 4 === 0;
      this.w.bit(
        x + d * R(0.7), R(0.3, 1.8), z + R(-0.3, 0.7), d * R(2.6, far ? 11 : 8), far ? R(8, 14) : R(3, 11),
        far ? R(15, 25) : R(-2, 4.5), R(0.12, 0.4), far ? 0.75 : R(1.2, 2.8), i % 6 ? WHITE : ICE,
        { form: SHARD.ice.form.map((f) => lerp(1, f, R())) },
      );
    }
    this.cloud(x, 0.7, z, 22, 11, 1.25, -4);
    this.crown(x, 1, z, 40, 14, -6);
    this.w.ring(x, z, 11, 0.7, 0.9);
    this.w.ring(x, z, 6, 0.45, 0.9);
  }
  /** 놀란 물체에서 눈이 후두둑 */
  shed(x, z, h) {
    for (let i = 0; i < 12; i++)
      this.w.puff(x + R(-0.4, 0.4) * h, h * R(0.6, 1), z + 0.4, R(-1.5, 1.5), R(0, 2), R(0.5, 2.5), {
        size: R(0.1, 0.22),
        end: 0.05,
        life: R(0.4, 0.9),
        drag: 1,
        grav: 16,
      });
  }
  /** 폭: 작은 발자국 눈먼지 */
  step(x, z, size = 0.3) {
    for (const d of [-1, 1])
      this.w.puff(x + d * 0.15, 0.08, z, d * R(0.8, 1.6), 1.2, R(-0.4, 0.6), { size: size * 0.5, end: size, life: 0.32 });
  }
}
