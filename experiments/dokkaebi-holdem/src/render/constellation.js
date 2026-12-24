// 별자리: 승부를 가른 다섯 장을 빛줄기로 잇는다. 상에 수놓인 천문도에 별자리가 하나 더 뜨는 연출이자, 어느 다섯 장이 이겼는지 알려 주는 표시.
import * as T from '../../vendor/three.js';
import { U } from './material.js';
import { PRE } from './fire.js';

const V = `precision highp float; in vec3 position; in vec4 iA, iB; uniform mat4 viewMatrix, projectionMatrix; uniform float uK; out vec2 vQ; out float vZ; flat out vec2 vS;
void main(){ vQ=position.xy; vS=vec2(iA.w,iB.w); vec3 a=(viewMatrix*vec4(iA.xyz,1.)).xyz, b=(viewMatrix*vec4(iB.xyz,1.)).xyz, p;
  if(iA.w>.5){ float k=clamp((uK-iB.w)*2.6,0.,1.); p=a+vec3(position.xy*.040*(k+1.1*k*(1.-k)),0.); }
  else { vec2 d=b.xy/-b.z-a.xy/-a.z; d/=max(length(d),1e-5); p=mix(a,b,position.x*.5+.5)+vec3(vec2(-d.y,d.x)*position.y*.013,0.); }
  vZ=-p.z; gl_Position=projectionMatrix*vec4(p,1.); }`;
const F = PRE + /* glsl */`in vec2 vQ; in float vZ; flat in vec2 vS; uniform float uK, uAlpha; uniform vec3 uCol;
void main(){ if(sceneZ()<vZ-.014)discard; float L=0.;
  if(vS.x>.5){ float k=sat((uK-vS.y)*2.6), r=dot(vQ,vQ); vec2 q=abs(vQ); float tw=.80+.20*sin(uTime*4.6+vS.y*2.4);
    L=(exp(-r*85.)*6.+exp(-r*10.)*.34+(exp(-q.x*42.-q.y*5.)+exp(-q.y*42.-q.x*5.))*1.7)*tw*k*(1.-smoothstep(.55,1.,r)); }
  else { float k=sat(uK-vS.y), x=vQ.x*.5+.5, y=vQ.y*vQ.y; float on=1.-smoothstep(k-.04,k,x), gap=smoothstep(.03,.13,x)*(1.-smoothstep(.87,.97,x));
    L=(exp(-y*70.)*1.7+exp(-y*7.)*.13)*on*gap*(.74+.26*sin(x*8.-uTime*3.2+vS.y)); if(k>.001&&k<.999)L+=exp(-sq((x-k)*15.)-y*12.)*2.6; }
  vec3 c=mix(uCol,vec3(1.),sat(L*.15))*L*uAlpha; if(c.r+c.g+c.b<.004)discard; o=vec4(c,0.); }`;

export class Constellation {
  constructor(eng, max = 5) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = {}; for (const k of ['iA', 'iB']) { this.a[k] = new T.InstancedBufferAttribute(new Float32Array((max * 2 - 1) * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    this.u = { ...eng.fxU, uTime: U.uTime, uK: { value: 0 }, uAlpha: { value: 0 }, uCol: { value: new T.Vector3(1, .7, .3) } }; this.g = g; this.run = 0;
    this.mesh = new T.Mesh(g, new T.RawShaderMaterial({ glslVersion: T.GLSL3, name: 'constellation', vertexShader: V, fragmentShader: F, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; eng.fx.add(this.mesh);
  }
  /** sets: 별자리마다 별이 뜰 자리(월드) 묶음. 묶음 안에서 가장 짧은 길로 이어 하나씩 켠다. onStar(점, 몇째). slow: 큰 족보는 천천히 */
  play(sets, col, clock, onStar, slow = 1) {
    const chain = pts => { let best = pts, len = 1e9; const walk = (path, left, l) => { if (l >= len) return; if (!left.length) { len = l; best = path; return; } left.forEach((p, i) => walk([...path, p], left.filter((_, j) => j !== i), l + (path.length ? path[path.length - 1].distanceTo(p) : 0))); }; walk([], pts, 0); return best.length > 1 && best[0].x > best[best.length - 1].x ? best.slice().reverse() : best; };
    const best = [], link = []; for (const g of sets) chain(g.slice(0, 5 - best.length)).forEach((p, i) => { link.push(i > 0); best.push(p); }); const n = best.length; if (!n) return Promise.resolve();
    let m = 0; const put = (a, b, kind, i) => { this.a.iA.setXYZW(m, a.x, a.y, a.z, kind); this.a.iB.setXYZW(m, b.x, b.y, b.z, i); m++; }; best.forEach((p, i) => { put(p, p, 1, i); if (link[i]) put(best[i - 1], p, 0, i - 1); }); this.g.instanceCount = m; this.a.iA.needsUpdate = this.a.iB.needsUpdate = true;
    const id = ++this.run, u = this.u; u.uCol.value.set(...col); u.uK.value = 0; u.uAlpha.value = 1; this.mesh.visible = true; let lit = -1; return clock.to(.21 * slow * n, k => { if (this.run !== id) return; u.uK.value = k * n; const s = Math.min(n - 1, Math.floor(k * n)); while (lit < s) onStar?.(best[++lit], lit); });
  }
  fade(clock, dur = .45) { if (!this.mesh.visible) return; const id = ++this.run, a = this.u.uAlpha.value; return clock.to(dur, k => { if (this.run === id) { this.u.uAlpha.value = a * (1 - k); if (k >= 1) this.mesh.visible = false; } }); }
  hide() { this.run++; this.mesh.visible = false; }
}
