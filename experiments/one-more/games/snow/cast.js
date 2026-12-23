// 무대 위 배우들: 밭에 놓인 물체의 표정(솟아나기·움찔·깜빡임)과 길가 풍경.
// 색은 규칙이고, 절대 거짓말하지 않는다 — 지금 부딪히면 죽는 것은 빨강끼리, 부술 값이 있는 것은 금색끼리만 깜빡인다. 회청은 잔챙이.
import { clamp, lerp, ease, Spring, R } from "../../core/kit.js";
import { RICH, SWEET } from "./sim.js";
import { KINDS } from "./kinds.js";
import { RED, GOLD, SLATE, mix3 } from "./materials.js";

const NEARLY = 0.1; // 이 안쪽으로 크면 깜빡인다
const BLINK = [3, 7]; // 깜빡이는 빠르기(Hz): 10% 클 때 → 똑같을 때
const FRENZY = [7, 11]; // 될까 안 될까: 느려진 순간 → 닿는 순간
const SOFT = 2.5; // 움직임 줄이기: 이보다 빠르지 않게, 물결처럼
const RISE = 0.5; // 멀리서 눈을 뚫고 솟아나는 데 걸리는 초
const WAVE = 150,
  CLOSE = 20; // 금색이 번져 가는 빠르기(u/s). 이 안쪽은 기다리지 않고 그 자리에서 뒤집힌다
const FAR = 78,
  BEHIND = 16; // 길가를 앞뒤로 이만큼 채운다

const SWEET_GOLD = [1, 0.87, 0.42]; // 나만 한 금색은 더 환하게 숨 쉰다
const FLASH_GOLD = [1.7, 1.12, 0.12],
  FLASH_RED = [1.6, 0.5, 0.38];
const BANK = [0.93, 0.97, 1],
  PALE = [0.74, 0.85, 0.91];
const seedOf = (id, k = 0) => {
  const s = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** 물체가 비스듬히 선 각도. 버스는 옆구리가 보이게 더 돌아선다 */
const turnOf = (id, k) => (seedOf(id) - 0.5) * (KINDS[k].id === "bus" ? 1.5 : 0.75);

export class Cast {
  constructor(world, calm) {
    this.w = world;
    this.calm = calm;
    this.look = new Map();
    this.side = [];
    this.sideZ = 0;
  }
  reset() {
    this.look.clear();
    this.side.length = 0;
    this.sideZ = -12;
    this.fresh = true; // 처음부터 놓여 있는 것은 솟아나지 않는다
  }
  forget(id) {
    this.look.delete(id);
  }
  /** 스쳐 지나간 빨강이 화들짝 놀란다 */
  startle(id, k) {
    this.look.get(id)?.jump.kick(5 + 8 * k);
  }
  /** 큰 대박에는 앞에 있는 모두가 들썩인다 */
  quake(s, k) {
    for (const o of s.obj) if (o.z > s.z) this.look.get(o.id)?.jump.kick(k * 9 * clamp(1 - (o.z - s.z) / 45));
  }

  step(dt, s) {
    for (const o of s.obj) {
      let v = this.look.get(o.id);
      if (!v) {
        v = {
          age: this.fresh ? RISE : 0,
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
        v.jump.kick(o.z - s.z < CLOSE ? 14 : 9);
      }
      const hz =
        s.brink === o.id ? lerp(FRENZY[1], FRENZY[0], clamp((o.z - s.z - 2) / 4)) : lerp(BLINK[1], BLINK[0], clamp((v.q - 1) / NEARLY));
      v.blink += dt * (this.calm ? Math.min(hz, SOFT) : hz) * 6.283;
    }
    this.fresh = false;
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
      v.wait = hold + (e.dz < CLOSE ? 0 : 0.03 * out.length + e.dz / WAVE);
      out.push([v.wait, clamp(1 - e.dz / 48)]);
    }
    return out;
  }

  #color(o, v, s) {
    const q = v.q,
      wave = Math.sin(v.blink),
      k = this.calm ? 0.5 + 0.5 * wave : +(wave > 0);
    let c;
    if (q > 1 || v.wait >= 0) c = q < 1 + NEARLY ? mix3(RED, FLASH_RED, k) : RED;
    else if (s.brink === o.id) c = mix3(GOLD, FLASH_GOLD, k);
    else if (q >= SWEET) c = mix3(GOLD, SWEET_GOLD, 0.5 + 0.5 * Math.sin(s.t * 9 + v.phase));
    else if (q >= RICH) c = GOLD;
    else c = mix3(SLATE, GOLD, clamp((q - 0.64) / 0.06) * 0.6);
    return v.flash < 0.3 && !this.calm ? mix3(FLASH_GOLD, c, v.flash / 0.3) : c;
  }

  /** 닿은 채 멈춰 있는 것: 샛노랗게 달아올라 떤다. 멈춤이 풀리면 터진다. 큰 대박일수록 크게 부풀어 떤다. */
  struck(e, D, time, m) {
    const k = this.calm ? 0 : Math.sin(time * 170) * (0.6 + m);
    this.w.prop(
      e.kind, e.x + k * 0.06, -0.02, -e.z, ((2.06 + 0.2 * m) * e.S) / D, turnOf(e.id, e.kind), k * 0.05, FLASH_GOLD, 0.93,
    );
  }

  /** end 가 있으면 끝 장면: 부딪힌 것은 부르르 떨고, 앞을 가리는 것들은 눈 속으로 가라앉는다. */
  paint(s, D, tint, time, end) {
    const w = this.w,
      sink = end ? ease.io2(clamp(end.t / 0.45)) : 0;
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
      if (s.brink === o.id && !this.calm) x += Math.sin(time * 120) * 0.035;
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
