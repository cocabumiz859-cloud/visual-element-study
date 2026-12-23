// 무대 위 배우들: 밭에 놓인 물체의 표정(솟아나기·움찔·깜빡임)과 길가 풍경.
// 색은 규칙이다 — 빨강은 나보다 큰 것, 빨강↔주황은 거의 다 된 것, 금색은 부술 값이 있는 것, 회청은 잔챙이.
import { clamp, lerp, ease, Spring, R } from "../../core/kit.js";
import { RICH, SWEET } from "./sim.js";
import { KINDS } from "./kinds.js";
import { RED, ORANGE, GOLD, SLATE, mix3 } from "./materials.js";

const NEARLY = 0.1; // 이 안쪽으로 크면 빨강↔주황으로 깜빡인다
const BLINK = [3.2, 13]; // 깜빡이는 빠르기(Hz): 10% 클 때 → 똑같을 때
const FRENZY = 19; // 될까 안 될까: 미친 듯이 깜빡이는 빠르기(Hz)
const RISE = 0.5; // 멀리서 눈을 뚫고 솟아나는 데 걸리는 초
const WAVE = 150; // 금색이 번져 가는 빠르기(u/s)
const FAR = 78,
  BEHIND = 16; // 길가를 앞뒤로 이만큼 채운다

const SWEET_GOLD = [1, 0.87, 0.42]; // 나만 한 금색은 더 환하게 숨 쉰다
const FLASH_GOLD = [1.5, 1.45, 1.3],
  FLASH_RED = [1.5, 0.95, 0.85];
const BANK = [0.93, 0.97, 1],
  PALE = [0.74, 0.85, 0.91];
const seedOf = (id, k = 0) => {
  const s = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** 물체가 비스듬히 선 각도. 버스는 옆구리가 보이게 더 돌아선다 */
const turnOf = (id, k) => (seedOf(id) - 0.5) * (KINDS[k].id === "bus" ? 1.5 : 0.75);

export class Cast {
  constructor(world) {
    this.w = world;
    this.look = new Map();
    this.side = [];
    this.sideZ = 0;
  }
  reset() {
    this.look.clear();
    this.side.length = 0;
    this.sideZ = -12;
  }
  forget(id) {
    this.look.delete(id);
  }

  step(dt, s) {
    for (const o of s.obj) {
      let v = this.look.get(o.id);
      if (!v) {
        v = {
          age: o.z < s.z + 30 ? RISE : 0,
          rot: turnOf(o.id, o.k),
          phase: seedOf(o.id, 2) * 6.28,
          blink: 0,
          flash: 9,
          wait: -1,
          jump: new Spring(0, 260, 13),
          q: 1,
        };
        this.look.set(o.id, v);
      }
      v.age += dt;
      v.flash += dt;
      v.jump.step(dt);
      v.q = o.S / s.D;
      // 금색으로 바뀌며 움찔
      if (v.wait >= 0 && (v.wait -= dt) < 0) {
        v.wait = -1;
        v.flash = 0;
        v.jump.kick(9);
      }
      if (v.q > 1 && v.q < 1 + NEARLY) v.blink += dt * lerp(BLINK[1], BLINK[0], (v.q - 1) / NEARLY) * 6.283;
    }
    if (this.look.size > s.obj.length + 40) {
      const ids = new Set(s.obj.map((o) => o.id));
      for (const id of this.look.keys()) if (!ids.has(id)) this.look.delete(id);
    }
    while (this.sideZ < s.z + FAR) {
      this.sideZ += R(1.6, 3.4);
      for (const d of [-1, 1]) if (R() < 0.82) this.#scenery(d, s);
    }
    this.side = this.side.filter((o) => o.z > s.z - BEHIND);
  }

  /** 길가: 눈 더미와, 이 단계의 물체들이 옅은 배경으로 */
  #scenery(d, s) {
    if (R() < 0.6) {
      this.side.push({ bank: true, x: d * R(8.9, 12.5), z: this.sideZ, S: s.D * R(0.35, 1.05), rot: R(6.28) });
      return;
    }
    const S = s.D * R(0.8, 3.4) * (1 + (this.sideZ - s.z) * 0.004),
      fits = KINDS.map((k, i) => (S > k.lo && S < k.hi ? i : -1)).filter((i) => i >= 0);
    if (fits.length)
      this.side.push({ k: fits[(R() * fits.length) | 0], x: d * (R(12, 26) + S / s.D), z: this.sideZ, S, rot: R(-0.7, 0.7) });
  }

  /** 빨강이 금색이 된 것들. hold 초 뒤 가까운 것부터 물결처럼 번진다. 소리가 따라 울리도록 [늦는 초, 가까움 0~1] 을 돌려준다. */
  turn(list, hold) {
    const out = [];
    for (const e of list.filter((e) => e.dz > 0).sort((a, b) => a.dz - b.dz)) {
      const v = this.look.get(e.id);
      if (!v) continue;
      v.wait = hold + 0.05 + clamp(e.dz / WAVE, 0, 0.32) + out.length * 0.03;
      out.push([v.wait, clamp(1 - e.dz / 48)]);
    }
    return out;
  }

  #color(o, v, s) {
    const q = v.q;
    let c;
    if (v.wait >= 0 || (q > 1 && q < 1 + NEARLY)) c = Math.sin(v.blink) > 0 ? ORANGE : RED;
    else if (q > 1) c = RED;
    else if (q >= SWEET) c = mix3(GOLD, SWEET_GOLD, 0.5 + 0.5 * Math.sin(s.t * 9 + v.phase));
    else if (q >= RICH) c = GOLD;
    else c = mix3(SLATE, GOLD, clamp((q - 0.64) / 0.06) * 0.6);
    if (v.flash < 0.3) c = mix3(FLASH_GOLD, c, v.flash / 0.3);
    // 될까 안 될까: 마지막 순간에는 누구도 모른다
    if (s.brink === o.id) {
      const k = (this.frenzy * FRENZY) % 1;
      c = k < 0.34 ? (q > 1 ? FLASH_RED : FLASH_GOLD) : k < 0.67 ? RED : GOLD;
    }
    return c;
  }

  /** 닿은 채 멈춰 있는 것: 하얗게 달아올라 납작하게 떤다. 멈춤이 풀리면 터진다. */
  struck(e, D, time) {
    const k = Math.sin(time * 170);
    this.w.prop(
      e.kind, e.x + k * 0.05, -0.02, -e.z, (2.06 * e.S) / D, turnOf(e.id, e.kind), k * 0.04, k > 0 ? FLASH_GOLD : GOLD, 0.93,
    );
  }

  /** end 가 있으면 끝 장면: 부딪힌 것은 부르르 떨고, 앞을 가리는 것들은 눈 속으로 가라앉는다. */
  paint(s, D, tint, time, end) {
    const w = this.w,
      sink = end ? ease.io2(clamp(end.t / 0.45)) : 0;
    this.frenzy = time;
    for (const o of s.obj) {
      const v = this.look.get(o.id);
      if (!v) continue;
      const id = KINDS[o.k].id,
        size = (2 * o.S) / D,
        foe = end?.foe.id === o.id,
        front = end && !foe && o.z < s.z + 0.6 ? sink : 0;
      const rise = v.age < RISE ? ease.outBack(clamp(v.age / RISE), 1.4) : 1;
      let x = o.x,
        y = -0.02 - (1 - rise) * size * 0.6 + Math.max(0, v.jump.x) * 1.2 - front * size * 1.15,
        tilt = 0,
        tall = (1 + clamp(v.jump.x, -0.3, 0.4)) * (0.35 + 0.65 * rise);
      if (id === "rabbit") {
        const h = Math.abs(Math.sin(time * 4.4 + v.phase));
        y += h * size * 0.13;
        tall *= 0.94 + h * 0.1;
      } else if (id === "pine" || id === "twig") tilt = Math.sin(time * 1.7 + v.phase) * 0.025;
      if (s.brink === o.id) x += Math.sin(time * 120) * 0.035;
      if (foe && end.t > 0) {
        const k = end.tremble;
        x += Math.sin(end.t * 70) * 0.09 * k;
        tilt += Math.sin(end.t * 53) * 0.05 * k;
        tall *= 1 + Math.sin(end.t * 26) * 0.05 * k;
      }
      if (front < 1) w.prop(o.k, x, y, -o.z, size, v.rot, tilt, foe ? RED : this.#color(o, v, s), tall);
    }
    const haze = mix3(PALE, tint.fog, 0.35);
    for (const o of this.side) {
      const size = (2 * o.S) / D,
        front = end && o.z < s.z + 1.5 ? sink : 0;
      if (size < 0.12 || front >= 1) continue;
      if (o.bank) w.mound(o.x, -o.z, size, o.rot, BANK, front);
      else w.prop(o.k, o.x, -0.03 - front * size * 1.1, -o.z, size, o.rot, 0, haze);
    }
  }
}
