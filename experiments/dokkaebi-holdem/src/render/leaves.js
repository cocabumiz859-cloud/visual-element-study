// 새벽이 오면 도깨비에게 딴 엽전은 낙엽으로 돌아간다: 상 위에 내려앉았다가 바람에 실려 정자 밖으로 날려 간다.
import * as T from '../../vendor/three.js';
import { lit } from './material.js';
import { LAYER } from './engine.js';

function leafGeometry() { const P = [], N = [], UV = [], I = [], n = 7; for (let j = 0; j <= n; j++) for (let i = -1; i <= 1; i++) { const v = j / n, w = Math.sin(Math.PI * Math.min(1, v * 1.04) ** .8) * .5 * (1 - .25 * v) + .004; P.push(i * w * .062, Math.abs(i) * .008 + Math.sin(v * 3.1) * .010, (v - .5) * .092); N.push(-i * .25, 1, 0); UV.push(i * .5 + .5, v); } for (let j = 0; j < n; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g; }
const TINT = { 10: [.24, .10, .035], 50: [.42, .13, .035], 100: [.55, .27, .06], 500: [.86, .50, .06], 1000: [.50, .055, .025] };

export class Leaves {
  constructor(eng, max = 240) {
    this.max = max; this.items = []; const g = leafGeometry(); this.k = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('iK', this.k);
    this.mat = lit({ name: 'leaf', instanced: true, color: [1, 1, 1], rough: .62, trans: .75, side: T.DoubleSide, vertPars: 'in vec4 iK; out vec4 vK;', vertMain: 'vK=iK;', fragPars: 'in vec4 vK;', surf: 'float mid=abs(uv.x-.5); float vein=smoothstep(.035,.0,mid)+.55*smoothstep(.10,.0,abs(fract(uv.y*6.-mid*2.6)-.5))*step(.02,mid); s.albedo=vK.rgb*(.72+.5*vfbm(uv*vec2(5.,9.)+vK.w*40.))*(1.-.35*vein); s.rough=.55+.2*vein;' });
    this.mesh = new T.InstancedMesh(g, this.mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.layers.enable(LAYER.CAST); this.mesh.layers.enable(LAYER.REFLECT); eng.scene.add(this.mesh); eng.casters.push(this.mesh); this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.s = new T.Vector3(); this.p = new T.Vector3(); this.blow = -1;
  }
  add(p, v) { if (this.items.length >= this.max) return; const r = Math.random; this.items.push({ p: p.clone(), v, t: 0, r: [r(), r(), r(), r()], d: r() * 1.6 }); }
  start() { this.blow = 0; }
  /** 카메라 바로 앞을 스쳐 가는 잎들: 끝 화면으로 넘어가는 다리 */
  gust(cam, n) { const r = Math.random, f = new T.Vector3(), s = new T.Vector3(), K = Object.keys(TINT); cam.getWorldDirection(f); s.crossVectors(f, cam.up).normalize(); for (let i = 0; i < n && this.items.length < this.max; i++) { const d = .55 + r() * .9; this.items.push({ p: cam.position.clone().addScaledVector(f, d).addScaledVector(s, -d * (1.0 + r() * .5)).add(new T.Vector3(0, (r() - .62) * d * .9, 0)), v: K[(r() * K.length) | 0], t: 0, r: [r(), r(), r(), r()], d: r() * 1.7, fly: [s.x, s.z, .55 + r() * .7], at: this.blow }); } }
  clear() { this.items.length = 0; this.blow = -1; this.mesh.visible = false; this.mesh.count = 0; }
  update(t, dt) {
    if (!this.items.length) return; if (this.blow >= 0) this.blow += dt; let n = 0; for (const l of this.items) {
      l.t += dt; if (l.fly) { const q = Math.max(0, this.blow - l.at - l.d); if (!q || q > 3.4) continue; const [a, b, c, d] = l.r, x = q * l.fly[2]; this.p.set(l.p.x + l.fly[0] * x, l.p.y + Math.sin(q * 2.2 + a * 9) * .07 - q * .03, l.p.z + l.fly[1] * x); this.e.set(q * (2 + 4 * b), d * 6.283 + q * 1.5, q * (2 + 3 * a)); this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.setScalar(.55 + .4 * c)); this.mesh.setMatrixAt(n, this.m); const k = TINT[l.v]; this.k.setXYZW(n, k[0], k[1], k[2], a); n++; continue; } const g = Math.max(0, this.blow - .35 - l.d * .5), [a, b, c, d] = l.r, up = Math.min(1, l.t * 2.4), gx = g * g; this.p.set(l.p.x + gx * (.55 + .5 * a) + Math.sin(g * 2.6 + a * 9) * .16 * Math.min(1, g), l.p.y + .012 * up + Math.min(1, g * 1.4) * (.16 + .30 * b) + Math.sin(g * 3.1 + b * 7) * .10 * Math.min(1, g) + g * .10, l.p.z - gx * (.10 + .32 * c) + Math.cos(g * 2.1 + c * 8) * .15 * Math.min(1, g)); if (gx > 40) continue;
      const w = Math.min(1, g * 2); this.e.set((a - .5) * .5 + w * (g * (3 + 4 * b)), d * 6.283 + g * (1 + 2 * c), (b - .5) * .5 + w * g * (2 + 3 * a)); this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.setScalar(up * (.75 + .55 * d))); this.mesh.setMatrixAt(n, this.m); const k = TINT[l.v] || TINT[10]; this.k.setXYZW(n, k[0], k[1], k[2], a); n++;
    } this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true;
  }
}
