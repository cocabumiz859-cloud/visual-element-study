// 연출용 시간: 게임 시계를 따르는 트윈과 기다림. speed 를 올리면 모든 연출이 함께 빨라진다.
export const Ease = {
  lin: t => t, in: t => t * t, out: t => 1 - (1 - t) * (1 - t), io: t => t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), in3: t => t * t * t, out3: t => 1 - (1 - t) ** 3, io3: t => t < .5 ? 4 * t * t * t : 1 - 4 * (1 - t) ** 3, out5: t => 1 - (1 - t) ** 5,
  back: t => { const c = 1.55; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }, sine: t => .5 - .5 * Math.cos(Math.PI * t),
};
export class Clock {
  constructor() { this.t = 0; this.speed = 1; this.jobs = new Set(); }
  tick(dt) { dt *= this.speed; this.t += dt; for (const j of [...this.jobs]) { j.e += dt; if (j.e < j.delay) continue; const k = Math.min(1, (j.e - j.delay) / j.dur); j.fn(j.ease(k), k); if (k >= 1) { this.jobs.delete(j); j.res(true); } } return dt; }
  /** dur 초 동안 fn(보간값, 진행률) */
  to(dur, fn, { ease = Ease.io, delay = 0 } = {}) { return new Promise(res => this.jobs.add({ e: 0, dur: Math.max(dur, 1e-4), fn, ease, delay, res })); }
  wait(s) { return s <= 0 ? Promise.resolve() : this.to(s, () => {}); }
  clear() { this.jobs.clear(); }
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
