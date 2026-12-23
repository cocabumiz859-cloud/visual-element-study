// 다섯 게임이 함께 쓰는 손맛 도구. DOM 을 만지지 않으므로 node 에서도 그대로 불러 쓸 수 있다.
// (규칙) sim.js 는 여기서 수학·난수만 쓰고, 파티클·흔들림·시계는 view.js 에서만 쓴다.

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, v) => clamp((v - a) / (b - a));
export const remap = (v, a, b, c, d) => c + (d - c) * inv(a, b, v);
export const hypot = Math.hypot;
/** 프레임률과 무관하게 a 를 b 로 당긴다. rate 가 클수록 빠르다(10 이면 약 0.1초). */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const comma = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

export const ease = {
  in2: (t) => t * t, in3: (t) => t * t * t, in5: (t) => t ** 5,
  out2: (t) => 1 - (1 - t) ** 2, out3: (t) => 1 - (1 - t) ** 3, out5: (t) => 1 - (1 - t) ** 5,
  io2: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2),
  outExpo: (t) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
  outBack: (t, s = 1.9) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-9 * t) * Math.sin((t * 9 - 0.75) * (TAU / 3)) + 1),
  smooth: (t) => t * t * (3 - 2 * t),
};

// ---- 난수: 상태를 o.r(정수 하나)에 담아 sim 상태를 통째로 복제(structuredClone)할 수 있게 한다.
export function rng(o) {
  o.r = (o.r + 0x6d2b79f5) | 0;
  let t = Math.imul(o.r ^ (o.r >>> 15), 1 | o.r);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rr = (o, a, b) => a + (b - a) * rng(o);
export const ri = (o, a, b) => a + Math.floor(rng(o) * (b - a + 1));
export const pick = (o, arr) => arr[(rng(o) * arr.length) | 0];
/** 화면 효과용 난수(재현할 필요 없는 것만). */
export const R = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

/** 부드러운 1차원 노이즈(-1..1). 흔들림·일렁임용. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, h = (n) => { const s = Math.sin((n + seed * 57.31) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return lerp(h(i), h(i + 1), ease.smooth(f));
}

// ---- 용수철: 눌림·튕김·숫자 튀기 등 모든 여운에 쓴다.
export class Spring {
  constructor(x = 0, k = 320, c = 18) { this.x = this.t = x; this.v = 0; this.k = k; this.c = c; }
  kick(v) { this.v += v; return this; }
  set(x) { this.x = this.t = x; this.v = 0; return this; }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.t) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}

// ---- 화면 흔들림: add(0..1)=충격량, kick(dx,dy)=한 방향으로 밀림(px), punch(z)=확대 튕김.
export class Shake {
  constructor(max = 22) { this.max = max; this.t = 0; this.time = R(100); this.kx = new Spring(0, 620, 25); this.ky = new Spring(0, 620, 25); this.pz = new Spring(0, 380, 21); this.x = this.y = this.r = this.z = 0; this.calm = 1; }
  add(a) { this.t = Math.min(1, this.t + a); }
  kick(dx, dy) { this.kx.v += dx * 38; this.ky.v += dy * 38; }
  punch(z) { this.pz.v += z * 30; }
  step(dt) {
    this.time += dt; this.t = Math.max(0, this.t - dt * 1.7);
    const s = this.t * this.t * this.calm, T = this.time * 26;
    this.x = noise1(T, 1) * s * this.max + this.kx.step(dt) * this.calm;
    this.y = noise1(T, 2) * s * this.max + this.ky.step(dt) * this.calm;
    this.r = noise1(T, 3) * s * 0.05; this.z = this.pz.step(dt) * this.calm;
  }
  /** 2D 캔버스에 적용. (cx,cy) 를 중심으로 확대·회전한다. 바깥에서 save/restore 할 것. */
  apply(g, cx, cy) { g.translate(cx + this.x, cy + this.y); g.rotate(this.r); g.scale(1 + this.z, 1 + this.z); g.translate(-cx, -cy); }
}

// ---- 게임 시계: hit()=타격 순간 멈춤, slow()=슬로모션. frame 에서 step(실제dt) 이 게임dt 를 돌려준다.
export class Clock {
  constructor() { this.reset(); }
  reset() { this.stop = 0; this.scale = 1; this.hold = 0; this.rate = 6; }
  hit(sec) { this.stop = Math.max(this.stop, sec); }
  slow(scale, hold, rate = 6) { this.scale = scale; this.hold = hold; this.rate = rate; }
  step(real) {
    if (this.stop > 0) { const u = Math.min(this.stop, real); this.stop -= u; real -= u; if (real <= 1e-6) return 0; }
    if (this.hold > 0) this.hold -= real; else this.scale = damp(this.scale, 1, this.rate, real);
    return real * this.scale;
  }
}

// ---- 파티클(2D). kind: dot | rect | streak | ring | tri | 함수(g,p,k)
export class Particles {
  constructor(max = 1400) { this.a = []; this.free = []; this.max = max; }
  clear() { while (this.a.length) this.free.push(this.a.pop()); }
  /** n 개를 만들고 init(p,i) 로 채운다. */
  emit(n, init) {
    for (let i = 0; i < n; i++) {
      if (this.a.length >= this.max) return;
      const p = this.free.pop() || {};
      p.x = p.y = p.vx = p.vy = p.age = p.rot = p.vr = p.grav = p.delay = 0; p.drag = 0; p.life = 0.5; p.size = 4; p.end = 0; p.w = 1; p.alpha = 1; p.color = "#fff"; p.kind = "dot"; p.floor = Infinity; p.bounce = 0.4; p.data = null; p.fade = 1;
      init(p, i); this.a.push(p);
    }
  }
  step(dt) {
    const a = this.a;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      if (p.age >= p.life) { this.free.push(p); a[i] = a[a.length - 1]; a.pop(); continue; }
      p.vy += p.grav * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > p.floor) { p.y = p.floor; p.vy *= -p.bounce; p.vx *= 0.7; p.vr *= 0.6; }
    }
  }
  draw(g) {
    for (const p of this.a) {
      if (p.delay > 0) continue;
      const k = p.age / p.life, s = lerp(p.size, p.end, k), al = p.alpha * (p.fade ? 1 - k ** (p.fade * 2) : 1);
      if (s <= 0.05 && p.kind !== "ring") continue;
      g.globalAlpha = al; g.fillStyle = g.strokeStyle = p.color;
      const K = p.kind;
      if (K === "dot") { g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.fill(); }
      else if (K === "streak") { const v = Math.hypot(p.vx, p.vy) || 1, L = Math.min(v * 0.035 * p.w, 60) + s; g.lineWidth = s; g.lineCap = "round"; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (p.vx / v) * L, p.y - (p.vy / v) * L); g.stroke(); }
      else if (K === "ring") { g.lineWidth = Math.max(0.3, p.w * (1 - k)); g.beginPath(); g.arc(p.x, p.y, Math.max(0, lerp(p.size, p.end, ease.out3(k))), 0, TAU); g.stroke(); }
      else if (K === "rect" || K === "tri") {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, p.w);
        if (K === "rect") g.fillRect(-s, -s, s * 2, s * 2); else { g.beginPath(); g.moveTo(0, -s); g.lineTo(s, s); g.lineTo(-s, s * 0.7); g.fill(); }
        g.restore();
      } else if (typeof K === "function") K(g, p, k, s);
    }
    g.globalAlpha = 1;
  }
}

/** 튀어 오르며 사라지는 글자. */
export class Floaters {
  constructor() { this.a = []; }
  clear() { this.a.length = 0; }
  add(text, x, y, o = {}) { this.a.push({ text, x, y, age: 0, life: o.life ?? 0.9, size: o.size ?? 28, color: o.color ?? "#fff", stroke: o.stroke, vy: o.vy ?? -46, rot: o.rot ?? 0, font: o.font ?? "sans-serif", weight: o.weight ?? 400 }); if (this.a.length > 40) this.a.shift(); }
  step(dt) { for (let i = this.a.length - 1; i >= 0; i--) { const f = this.a[i]; f.age += dt; f.y += f.vy * dt; f.vy *= Math.exp(-3 * dt); if (f.age > f.life) this.a.splice(i, 1); } }
  draw(g) {
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    for (const f of this.a) {
      const k = f.age / f.life, s = f.age < 0.16 ? ease.outBack(f.age / 0.16, 3) : 1;
      g.save(); g.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1; g.translate(f.x, f.y); g.rotate(f.rot); g.scale(s, s); g.font = `${f.weight} ${f.size}px ${f.font}`;
      if (f.stroke) { g.lineWidth = f.size * 0.18; g.strokeStyle = f.stroke; g.strokeText(f.text, 0, 0); }
      g.fillStyle = f.color; g.fillText(f.text, 0, 0); g.restore();
    }
  }
}

/** 화면 전체 번쩍임. draw 는 변환 없이 부를 것. */
export class Flash {
  constructor() { this.a = 0; this.rate = 8; this.color = "#fff"; this.calm = 1; }
  hit(color, a = 0.8, rate = 9) { this.color = color; this.a = a * this.calm; this.rate = rate; }
  step(dt) { this.a = damp(this.a, 0, this.rate, dt); if (this.a < 0.004) this.a = 0; }
  draw(g, w, h) { if (this.a) { g.globalAlpha = this.a; g.fillStyle = this.color; g.fillRect(0, 0, w, h); g.globalAlpha = 1; } }
}

/** dt 를 최대 1/120 초로 쪼개 sim.step 을 부른다. 화면 주사율과 상관없이 같은 물리. */
export function advance(step, s, input, dt) {
  const n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n;
  if (dt > 0) for (let i = 0; i < n; i++) step(s, input, h);
}
/** sim 이 쌓아 둔 사건을 꺼내 처리한다. drain.log 에 배열을 넣어 두면 모두 기록된다(시험용). */
export function drain(s, fn) { if (s.ev.length) { const e = s.ev; s.ev = []; for (const x of e) { if (drain.log) drain.log.push({ at: s.t, ...x }); fn(x); } } }
drain.log = null;

export function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
