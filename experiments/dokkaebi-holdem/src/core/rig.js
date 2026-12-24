// 카메라 감독: 이름 붙은 자리 사이를 미끄러지고, 숨 쉬듯 흔들리고, 마우스를 따라 살짝 고개를 돌린다.
import { Vector3, Matrix4, Quaternion } from '../../vendor/three.js';
import { Ease, lerp, damp } from './time.js';
import { b2t } from '../config.js';

const V = (x, y, z) => new Vector3(x, y, z);
const catmull = (P, t) => { const n = P.length - 1, f = Math.min(n - 1e-6, t * n), i = Math.floor(f), u = f - i, g = k => P[Math.max(0, Math.min(n, k))], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); const q = k => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u); return V(q('x'), q('y'), q('z')); };

/** 초점 너머를 얼마나 흐릴까: 1 이면 렌즈 그대로, 작을수록 먼 산과 매화 가지가 또렷하다 */
const FAR = .42;
export class Rig {
  constructor(stage) {
    this.stage = stage; this.eng = stage.eng; this.cam = stage.eng.camera; this.pos = V(0, 1.24, 1.86); this.at = V(0, .665, -.55); this.fov = 45; this.focus = 2.2; this.range = 1.15; this.ap = .010; this.far = 1; this.roll = 0;
    this.mx = this.my = this.sx = this.sy = 0; this.shakeAmt = 0; this.side = this.sideTo = 0; this.sway = 1; this.name = 'table'; this.job = 0; this._m = new Matrix4(); this._q = new Quaternion();
  }
  /** 이름 → {pos, at, fov, focus, range, ap} */
  shot(name) {
    const L = this.stage.layout, S = this.stage.spirits, d = (p, a) => p.distanceTo(a), port = L.port, tall = L.aspect < 1.02;
    if (name === 'title') return tall ? { pos: V(-4.2, .95, 14.8), at: V(-.35, 1.75, 0), fov: 50, focus: 14.9, range: 9, ap: .0018, far: .16 } : { pos: V(-3.4, .71, 13.8), at: V(-1.0, 1.19, 0), fov: 40.5, focus: 13.8, range: 8, ap: .0018, far: .16 };
    if (name === 'sky') return { pos: port ? V(0, 1.55, 2.35) : V(0, 1.16, 1.70), at: port ? V(-.10, 1.42, -.9) : V(-.16, 1.12, -.9), fov: L.cam.fov + 3, focus: 600, range: 590, ap: .0012 };
    // 내가 빈손이 된 밤: 같은 자리에서 웃는 도깨비들에게 초점을 맞춘다
    if (name === 'loss') return { ...this.shot('sky'), focus: port ? 3.1 : 2.6, range: 1.5, ap: .009, far: .42 };
    // 바닥과 승부 장면은 지금 중요한 쪽(lookX)으로 조금 기운다
    const lx = this.stage.lookX || 0, lean = c => ({ ...c, pos: c.pos.clone().add(V(lx * .25, 0, 0)), at: c.at.clone().add(V(lx, 0, 0)) });
    if (name === 'allin') return { ...lean(L.camAllin), focus: port ? 2.7 : 2.05, range: port ? 1.5 : 1.12, ap: .013 };
    // 올인: 턴에는 왼쪽으로 돌아 들어가고, 리버에는 바닥 패 위로 떠오르며 다가간다
    if (name === 'turn') return { ...this.shot('allin'), ...lean(port ? { pos: V(-.17, 1.76, 2.80), at: V(.02, .73, -.38) } : { pos: V(-.27, .98, 1.72), at: V(.02, .735, -.60) }), fov: L.camAllin.fov - 1 };
    if (name === 'river') return { ...this.shot('allin'), ...lean(port ? { pos: V(.03, 1.83, 2.72), at: V(0, .69, -.34) } : { pos: V(.05, 1.12, 1.66), at: V(0, .642, -.48) }), fov: L.camAllin.fov - 1 };
    if (name === 'board') return { ...lean(L.camBoard), focus: port ? 2.6 : 1.95, range: port ? 1.1 : .80, ap: .012 };
    if (name === 'dawn') return { pos: port ? V(0, 1.7, 2.75) : V(-.25, 1.18, 1.85), at: port ? V(.1, .95, -.6) : V(.25, .92, -.6), fov: L.cam.fov + 4, focus: 3, range: 2.2, ap: .008, far: .5 }; if (name === 'daybreak') return { ...this.shot('dawn'), ...(port ? { pos: V(-.5, 1.30, 1.30), at: V(.914, 1.38, -.385), fov: 62 } : {}), focus: 600, range: 598, ap: .0012 };
    if (name[0] === 's' && +name[1]) { const i = +name[1], a = S[i].anchor(1.02), c = L.cam.pos.clone().lerp(a, port ? .36 : .40); c.y = lerp(c.y, 1.05, .55); return { pos: c, at: a.clone().add(V(0, port ? -.02 : .11, 0)).lerp(V(0, .6, 0), .10), fov: port ? 40 : 39, focus: d(c, a), range: .55, ap: .018 }; }
    // 빈손이 된 도깨비의 탈이 떨어진 자리
    if (name[0] === 'f' && +name[1]) { const i = +name[1], a = S[i].anchor(port ? .18 : .30), c = L.cam.pos.clone().lerp(a, port ? .60 : .36); c.y = port ? 1.10 : lerp(c.y, 1.12, .5); return { pos: c, at: a, fov: port ? 48 : 40, focus: d(c, a), range: .75, ap: .016 }; }
    return { ...L.cam, focus: port ? 2.85 : 2.20, range: port ? 1.70 : 1.18, ap: .010 };
  }
  _set(s) { this.pos.copy(s.pos); this.at.copy(s.at); this.fov = s.fov; this.focus = s.focus; this.range = s.range; this.ap = s.ap; this.far = s.far ?? FAR; }
  cut(name) { this.job++; this.name = name; this._set(this.shot(name)); }
  go(name, dur = 1.2, ease = Ease.io3) {
    if (this.stage.reduced) { this.name = name; this.cut(name); return Promise.resolve(); } const id = ++this.job, a = { pos: this.pos.clone(), at: this.at.clone(), fov: this.fov, focus: this.focus, range: this.range, ap: this.ap, far: this.far }, b = { far: FAR, ...this.shot(name) }; this.name = name;
    return this.stage.clock.to(dur, k => { if (id !== this.job) return; this.pos.lerpVectors(a.pos, b.pos, k); this.at.lerpVectors(a.at, b.at, k); for (const q of ['fov', 'focus', 'range', 'ap', 'far']) this[q] = lerp(a[q], b[q], k); }, { ease });
  }
  /** 눈밭에서 정자 안 내 자리까지 이어지는 한 번의 긴 움직임 */
  enter(dur = 7.5) {
    if (this.stage.reduced) { this.cut('table'); return Promise.resolve(); } const id = ++this.job, a = this.shot('title'), b = this.shot('table'), from = this.pos.clone(), at0 = this.at.clone(); this.name = 'table'; const P = [from, V(lerp(from.x, 0, .42), .62, 9.2), V(-1.05, .86, 6.2), V(-.18, 1.20, 3.9), b.pos.clone()], A = [at0, V(-.7, 1.75, 0), V(-.25, 1.30, 0), V(0, .95, -.3), b.at.clone()];
    let left; const gone = new Promise(r => { left = r; }), walk = this.stage.clock.to(dur, (k, t) => { if (id !== this.job) return left(); this.pos.copy(catmull(P, k)); this.at.copy(catmull(A, k)); const w = Ease.io(Math.max(0, (t - .35) / .65)); this.fov = lerp(a.fov, b.fov, w); const dd = Math.max(1.5, this.pos.length() - .2); this.focus = lerp(dd, b.focus, w * w); this.range = lerp(a.range * Math.min(1, dd / 13), b.range, w); this.ap = lerp(a.ap, b.ap, w); this.far = lerp(a.far, FAR, w); }, { ease: t => { const q = t * t * (3 - 2 * t); return q * .75 + (1 - (1 - t) ** 2.2) * .25; } }); return Promise.race([walk, gone]);
  }
  shake(a) { if (!this.stage.reduced) this.shakeAmt = Math.min(1, this.shakeAmt + a); }
  pointer(x, y) { this.mx = x; this.my = y; }
  update(t, dt) {
    const c = this.cam, k = this.stage.reduced ? 0 : 1; this.sx = damp(this.sx, this.mx, 2.4, dt); this.sy = damp(this.sy, this.my, 2.4, dt); this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.4); const s = this.shakeAmt ** 2 * .050, dist = this.pos.distanceTo(this.at);
    const w = this.sway * k, ox = (Math.sin(t * .31) * .010 + Math.sin(t * .73 + 1) * .004) * w, oy = (Math.sin(t * .42 + 2) * .007 + Math.sin(t * .97) * .0025) * w; const par = Math.min(.085, dist * .024) * k;
    c.position.copy(this.pos); c.up.set(0, 1, 0); const f = this._f || (this._f = V(0, 0, 0)), r = this._r || (this._r = V(0, 0, 0)); f.copy(this.at).sub(this.pos).normalize(); r.crossVectors(f, c.up).normalize(); c.position.addScaledVector(r, this.sx * par + ox + s * Math.sin(t * 61)).addScaledVector(c.up, -this.sy * par * .55 + oy + s * Math.sin(t * 53 + 1)); c.lookAt(this.at.x + s * Math.sin(t * 47) * .6, this.at.y + s * Math.cos(t * 41) * .6, this.at.z); if (this.roll) c.rotateZ(this.roll);
    // 가로로 든 휴대폰에서 액수 창이 열리면 고개를 조금 돌려, 가려질 도깨비를 창 옆으로 내보낸다
    this.side = this.stage.reduced ? this.sideTo : damp(this.side, this.sideTo, 5, dt); if (Math.abs(this.side) > 1e-4) c.rotateOnWorldAxis(this._y || (this._y = V(0, 1, 0)), -this.side);
    if (Math.abs(c.fov - this.fov) > 1e-4) { c.fov = this.fov; c.updateProjectionMatrix(); } const L = this.eng.look; L.focus = this.focus; L.range = this.range; L.aperture = this.ap; L.far = this.far; c.updateMatrixWorld();
  }
}
export { b2t };
