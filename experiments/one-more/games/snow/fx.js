// 눈가루·파편·충격 고리 조리법. 작은 일은 작게, 큰 일은 화면이 터지게.
// 규칙: 큰 눈구름은 공 바깥쪽에서 솟아 그 자리에 남는다. 공과 앞길은 절대 가리지 않는다.
import { clamp, lerp, R } from "../../core/kit.js";
import { RICH } from "./sim.js";
import { KINDS } from "./kinds.js";
import { GOLD, RED, SLATE, WHITE } from "./materials.js";

const TAU = Math.PI * 2,
  ICE = [0.87, 0.94, 0.99],
  WARM = [1, 0.9, 0.55];
const STAR = [1.7, 2.3, 3.2, 6.4]; // 별의 크기: 가장 작은 금색 → 큰 금색, 가장 작은 욕심 → 가장 큰 욕심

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

const HUSK = { lump: true, form: [1.4, 0.46, 1.15] },
  LUMP = { lump: true, form: [1, 0.86, 0.95] }; // 눈덩이의 껍질과 속

export class Fx {
  constructor(world, calm) {
    this.w = world;
    this.few = calm ? 0.6 : 1;
    this.debt = 0;
  }
  reset() {
    this.debt = 0;
  }

  /** 뭉게뭉게: 크고 짧은 눈구름. side(-1, 1) 쪽으로만 솟는다 */
  cloud(x, y, z, n, power, size, side = 0) {
    for (let i = 0; i < n * this.few; i++) {
      const a = R(TAU),
        p = power * R(0.3, 1),
        s = size * R(0.55, 1),
        c = side ? side * Math.abs(Math.cos(a)) : Math.cos(a);
      this.w.puff(
        x + c * size * 0.5, y + R(0.4) * size, z + Math.sin(a) * size * 0.4, c * p, R(0.5, 3) + power * 0.25, Math.sin(a) * p * 0.6,
        { size: s * 0.5, end: s, life: R(0.26, 0.5), drag: 3.2, grav: 3 },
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

  /** 밀리는 쪽 반대로 눈이 뿜어진다. side = 옆 속도(0~1), cut = 방향을 꺾은 세기(0~1). 이어 부수는 동안에는 더 넉넉하게 */
  spray(g, s, side, cut, low) {
    const v = Math.abs(side),
      d = Math.sign(side) || 1,
      more = 1 + Math.min(s.chain, 6) * 0.12;
    if (low) this.debt += g * (10 + v * v * 105 + cut * 120) * more * this.few;
    while (this.debt > 1) {
      this.debt--;
      const to = R() < v ? -d : R() < 0.5 ? -1 : 1,
        p = 1.4 + v * 7.5 + cut * 5,
        s0 = (R(0.08, 0.18) + v * 0.06) * more;
      this.w.puff(
        s.x + to * R(0.45, 0.85), 0.1, -s.z + R(-0.2, 0.7), to * p * R(0.4, 1), (0.8 + v * 5.2 + cut * 2.5) * R(0.4, 1),
        -s.v * R(0.15, 0.5),
        { size: s0, end: (R(0.16, 0.36) + v * R(0.1, 0.36)) * more, life: R(0.25, 0.42) + v * 0.2, drag: 2.4, grav: 9 },
      );
    }
  }

  /** 부쉈다! m = 대박의 세기(0~1, 금색이나 잔챙이면 0), e.heat = 이어 부순 열기(0~1), first = 이 물체를 처음 크게 부순 순간(더 화려하게) */
  crush(e, s, m, first) {
    const q = e.ratio,
      rich = q >= RICH,
      big = clamp((q - 0.25) / 0.75),
      z = -e.z,
      h = 2 * q,
      off = e.x - s.x,
      out = Math.abs(off) > 0.4 ? [Math.sign(off)] : [-1, 1], // 비껴 부쉈으면 바깥쪽으로, 정면으로 부쉈으면 양옆으로
      more = (first ? 1.3 : 1) * (e.peak ? 0.9 + 1.5 * m : 1 + 0.8 * e.heat); // 욕심부린 만큼, 이어 부순 만큼
    const body = rich ? GOLD : SLATE,
      shard = SHARD[KINDS[e.kind].mat];
    // 파편은 갈 길을 비우며 좌우로 갈라져 날고, 공보다 뒤처진다
    for (let i = Math.round((4 + big * big * (e.peak ? 24 : 12)) * more * this.few); i > 0; i--) {
      const d = i % 4 ? out[i % out.length] : R(-1, 1),
        p = R(3, 9) * (0.6 + big * 0.7 + m * 0.7),
        size = R(0.1, 0.32) * (0.5 + big * 0.8),
        color = i % 5 < 3 ? body : i % 5 === 3 ? shard.inside[i % 2] : WHITE;
      this.w.bit(
        e.x + R(-0.4, 0.4) * h, h * R(0.15, 0.95), z + R(-0.3, 0.3), d * p, R(3, 9) * (0.65 + big * 0.5 + m * 0.5),
        -s.v * R(0.25, 1.05), size, R(0.45, 0.8), color, shard,
      );
    }
    if (rich) {
      const r = (e.peak ? lerp(STAR[2], STAR[3], m) : lerp(STAR[0], STAR[1], big * big) * (1 + 0.25 * e.heat)) * (first ? 1.15 : 1);
      this.w.star(off * 0.6, 1, -1.2, r * (this.few < 1 ? 0.7 : 1), GOLD, 0.15 + 0.13 * m);
    }
    // 몇 조각은 카메라 쪽으로 날아와 화면 옆으로 빠져나간다. 갈 길은 비워 둔다: 옆으로 달리는 중이면 뒤쪽으로만
    if (e.peak)
      for (let i = Math.round((3 + 7 * m) * this.few); i > 0; i--) {
        const d = Math.abs(s.vx) > 4 ? -Math.sign(s.vx) : out[i % out.length],
          size = R(0.2, 0.34) / Math.sqrt(Math.max(...shard.form)); // 긴 널빤지는 그만큼 작게
        this.w.bit(
          e.x + d * R(0.4, 0.9), h * R(0.4, 0.9), z, d * R(4.5, 10), R(9, 16), -s.v * R(0, 0.2), size, 0.7,
          i % 3 ? body : WHITE, shard,
        );
      }
    for (const d of out) {
      this.cloud(
        e.x + d * (0.5 + big * 0.7), h * 0.25, z, Math.round((e.peak ? 5 + 11 * m : 2 + big * 3) / out.length), 2 + big * 5 + m * 6,
        0.35 + big * 0.35 + m * 0.7, d,
      );
    }
    this.crown(e.x, h * 0.5, z, Math.round((3 + big * big * 14) * more), 4 + big * 7 + m * 6, s.v * 0.7);
    if (e.peak) {
      this.w.ring(e.x, z, lerp(7, 15, m), 0.42, 0.95, WARM);
      if (m > 0.45) this.w.ring(e.x, z, lerp(12, 30, m), 0.6, 0.9, GOLD);
    } else if (big > 0.45) this.w.ring(e.x, z, 2.5 + big * 4, 0.42, 0.5, WHITE);
  }

  /** 박살: 눈덩이가 눈덩이답게 부서진다. 큰 껍질 몇 장과 잔 눈덩이가 좌우로 쏟아지고(가운데는 토끼와 범인의 자리), 눈가루가 뒤따른다. 큰 것은 결과가 뜨면 스러져 살 수 있던 자리를 가리지 않는다 */
  shatter(x, z) {
    this.w.star(0, 1, -0.5, 5, RED, 0.2);
    for (let i = 0; i < 90; i++) {
      const d = i % 2 ? -1 : 1,
        far = i % 5 === 0, // 카메라까지 날아오는 것
        husk = i % 9 === 0; // 큰 껍질
      this.w.bit(
        x + d * R(0.2, 0.9), R(0.3, 1.9), z + R(-0.3, 0.7), d * R(far ? 4 : 1.6, far ? 13 : 8.5), far ? R(8, 14) : R(3, 11),
        far ? R(13, 22) : R(-3, 4.5), (husk ? R(0.5, 0.78) : R(0.1, 0.27)) * (far ? 0.6 : 1), far ? 0.75 : husk ? R(0.8, 1.3) : R(1.2, 2.8),
        i % 3 ? WHITE : ICE, husk ? HUSK : LUMP,
      );
    }
    for (const d of [-1, 1]) this.cloud(x + d * 1.3, 0.6, z + 0.3, 8, 10, 1.15, d);
    this.crown(x, 1, z, 46, 14, -6);
    this.w.ring(x, z, 11, 0.7, 0.9);
    this.w.ring(x, z, 6, 0.45, 0.9);
  }
  /** 놀란 물체에서 눈이 후두둑. k 가까웠을수록 많이 */
  shed(x, z, h, k = 0.6) {
    for (let i = 0; i < (6 + 16 * k) * this.few; i++)
      this.w.puff(x + R(-0.4, 0.4) * h, h * R(0.6, 1), z + 0.4, R(-2, 2), R(0, 2.5), R(0.5, 2.5), {
        size: R(0.12, 0.26),
        end: 0.05,
        life: R(0.4, 0.9),
        drag: 1,
        grav: 16,
      });
  }
  /** 푸시시: 달아올랐던 몸에서 김이 오른다 */
  steam(s, k) {
    for (let i = 0; i < (4 + 8 * k) * this.few; i++)
      this.w.puff(s.x + R(-0.7, 0.7), R(1.2, 2), -s.z + R(-0.4, 0.4), R(-1.4, 1.4), R(2, 5), -s.v * R(0.6, 0.95), {
        size: R(0.12, 0.2),
        end: R(0.26, 0.5),
        life: R(0.35, 0.65),
        drag: 1.2,
        grav: -3,
      });
  }
  /** 폭: 작은 발자국 눈먼지 */
  step(x, z, size = 0.3) {
    for (const d of [-1, 1])
      this.w.puff(x + d * 0.15, 0.08, z, d * R(0.8, 1.6), 1.2, R(-0.4, 0.6), { size: size * 0.5, end: size, life: 0.32 });
  }
}
