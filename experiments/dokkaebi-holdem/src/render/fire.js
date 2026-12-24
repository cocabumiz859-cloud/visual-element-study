// 도깨비불: 3D 잡음을 광선 행진으로 적분하는 부피 불꽃, 떠도는 혼불, 불티, 촛불. 모두 FX 씬(심도 뒤)에서 그린다.
import * as T from '../../vendor/three.js';
import { U } from './material.js';
import { COMMON } from './glsl.js';
import { FIRE_COLORS } from '../config.js';

/** 타일링되는 64³ 잡음: R 부드러운 펄린 fbm, G 다른 씨앗 fbm, B 세포(혀처럼 갈라지는 결), A 고주파 */
export function noiseVolume(n = 64) {
  const G = (f, seed) => { let s = seed * 7919 + 13; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; const g = new Float32Array(f * f * f * 3); for (let i = 0; i < f * f * f; i++) { const z = r() * 2 - 1, a = r() * 6.2832, q = Math.sqrt(1 - z * z); g[i * 3] = q * Math.cos(a); g[i * 3 + 1] = q * Math.sin(a); g[i * 3 + 2] = z; } return g; };
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10), out = new Float32Array(n * n * n * 4);
  const add = (ch, f, amp, seed) => { const g = G(f, seed), c = new Array(n); for (let i = 0; i < n; i++) { const p = (i + .5) / n * f, b = Math.floor(p), t = p - b; c[i] = [b % f, (b + 1) % f, t, fade(t)]; }
    let o = ch; for (let z = 0; z < n; z++) { const [z0, z1, tz, wz] = c[z]; for (let y = 0; y < n; y++) { const [y0, y1, ty, wy] = c[y]; const a = (z0 * f + y0) * f, b = (z0 * f + y1) * f, d = (z1 * f + y0) * f, e = (z1 * f + y1) * f; for (let x = 0; x < n; x++, o += 4) { const [x0, x1, tx, wx] = c[x]; const D = (k, X, Y, Z) => g[k * 3] * X + g[k * 3 + 1] * Y + g[k * 3 + 2] * Z;
      const l = (p, q, w) => p + (q - p) * w; out[o] += amp * l(l(l(D(a + x0, tx, ty, tz), D(a + x1, tx - 1, ty, tz), wx), l(D(b + x0, tx, ty - 1, tz), D(b + x1, tx - 1, ty - 1, tz), wx), wy), l(l(D(d + x0, tx, ty, tz - 1), D(d + x1, tx - 1, ty, tz - 1), wx), l(D(e + x0, tx, ty - 1, tz - 1), D(e + x1, tx - 1, ty - 1, tz - 1), wx), wy), wz); } } } };
  add(0, 4, .9, 1); add(0, 8, .45, 2); add(0, 16, .22, 3); add(1, 5, .9, 4); add(1, 10, .45, 5); add(1, 20, .2, 6); add(3, 16, .8, 7); add(3, 32, .4, 8);
  { const f = 6; let s = 99; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, P = Array.from({ length: f * f * f }, () => [r(), r(), r()]); let o = 2; for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const X = (x + .5) / n * f, Y = (y + .5) / n * f, Z = (z + .5) / n * f, a = X | 0, b = Y | 0, c = Z | 0; let m = 9; for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[((c + k + f) % f * f + (b + j + f) % f) * f + (a + i + f) % f], dx = a + i + q[0] - X, dy = b + j + q[1] - Y, dz = c + k + q[2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } out[o] = Math.sqrt(m) * 1.1 - .5; } }
  const u8 = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) u8[i] = Math.max(0, Math.min(255, (out[i] * .85 + .5) * 255)); const t = new T.Data3DTexture(u8, n, n, n); t.format = T.RGBAFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
let NOISE = null; export const noiseTex = () => NOISE || (NOISE = noiseVolume());

export const PRE = /* glsl */`precision highp float; precision highp sampler2D; precision highp sampler3D; layout(location=0) out vec4 o; ${COMMON}
uniform sampler2D tDepth; uniform vec2 uRes, uNF; uniform float uTime; uniform vec3 cameraPosition; uniform mat4 viewMatrix;
float sceneZ(){float z=texelFetch(tDepth,ivec2(gl_FragCoord.xy),0).r;return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}
float viewZ(vec3 p){return -(viewMatrix*vec4(p,1.)).z;}
`;

// ───────────── 부피 불꽃 ─────────────
// kind 0: 목깃에서 솟아 탈 뒤로 타오르는 혼불 / 1: 카드·바닥에서 타는 짧은 불
const VOL_V = `precision highp float; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const VOL_F = PRE + /* glsl */`
#ifdef VEIL
#define FACE_TOP .36
#else
#define FACE_TOP .76
#endif
in vec3 vW; uniform sampler3D tNoise; uniform mat4 uInv; uniform vec3 uHalf, uCol, uLean; uniform float uInt, uFlare, uCalm, uSeed, uKind, uDens, uPhase; uniform mat4 uHat; uniform vec2 uFace;
// fil: 불기둥 둘레를 따라 위로 흐르는 실결, she: 바깥에 얇게 어리는 불의 막
float dens(vec3 p,out float core,out float fil,out float she){
  float h=(p.y+uHalf.y)/(2.*uHalf.y); vec3 q=p;
  float sway=h*h; q.xz-=uLean.xz*sway*1.0; q.x-=(.030*sin(uPhase*1.65+h*5.+uSeed)+.016*sin(uPhase*3.2+h*9.+uSeed*2.))*sway*(1.-uCalm*.7)*(2.+1.6*uFlare);
  float t=uPhase; vec3 np=vec3(q.x*2.7,q.y*1.55-t*.62,q.z*2.7)+vec3(uSeed*1.7,uSeed*.31,uSeed*.77);
  vec4 n=texture(tNoise,np); vec4 n2=texture(tNoise,np*2.13+vec3(n.r*.22,-t*.25,n.g*.2)); 
  float w; if(uKind<.5){ w=mix(.050,.150,smoothstep(0.,.27,h)); w*=1.-smoothstep(.40,1.02,h)*.98; w*=1.+.16*uFlare; } else { w=.115*(1.-pow(h,.75))+.004; }
  float r=length(q.xz*vec2(1.,uKind<.5?1.18:1.)); float amp=mix(.030,.165,smoothstep(.12,.85,h))*(1.+.5*uFlare)*(1.-.35*uCalm); if(uKind>.5)amp*=.62;
  float fl=uKind<.5?sat(uFlare):0., tp=smoothstep(.36,.96,h)*fl; /* 치솟을수록 위가 여러 갈래 혀로 가늘어진다 */
  float e=w-r-(1.7+1.5*tp)*max(r-mix(.150,.040,tp),0.)-tp*.13*smoothstep(.44,.60,n.g)+(n.r-.5)*amp*1.5+(texture(tNoise,vec3(q.x*3.1+uSeed,q.y*4.6-t*1.9,q.z*3.1)).g-.5)*.17*smoothstep(.05,.17,r)*smoothstep(.10,.30,h)+(n2.g-.5)*amp*.75-(.5-abs(n2.b-.5))*amp*.10*h; 
  vec2 dq=q.xz/(r+.03); float s3=texture(tNoise,vec3(dq.x*.55+n.r*.35,q.y*.75-t-r*1.2,dq.y*.55+n.g*.35)+uSeed*.37).r; fil=sat(1.-abs(s3-.5)*4.); fil*=fil; she=exp(-sq((e-.012)*83.));
  core=sat(e/(w+.02)); float d=smoothstep(0.,.055,e); d*=smoothstep(0.,.045,h)*(1.-smoothstep(.86,1.,h))*(1.-smoothstep(.84,.99,length(p.xz)/uHalf.x)); d*=mix(1.,.45+1.1*n2.r,smoothstep(.2,.8,h)); if(uKind<.5)d*=1.-smoothstep(.015,.075,dot(p.xz,uFace)+(n.g-.5)*.05)*smoothstep(.10,.20,h)*(1.-smoothstep(FACE_TOP,FACE_TOP+.14,h)); /* 불은 탈과 관모의 뒤에서만 탄다 */ return d; }
void main(){
  vec3 rd=normalize(vW-cameraPosition); vec3 lo=(uInv*vec4(cameraPosition,1.)).xyz, ld=(uInv*vec4(rd,0.)).xyz; vec3 iv=1./ld, a=(-uHalf-lo)*iv, b=(uHalf-lo)*iv, mn=min(a,b), mx=max(a,b); float t0=max(max(max(mn.x,mn.y),mn.z),.02), t1=min(min(mx.x,mx.y),mx.z);
  float cosv=-(viewMatrix*vec4(rd,0.)).z; float zS=sceneZ()/cosv;
#ifdef VEIL
  /* 갓: 불은 말총 모자통 안에서 타다가 꼭대기로 솟는다. 모자통 벽 너머의 불은 어둡게 비치고, 속의 탕건과 양태는 불을 막는다 */
  vec3 hO=(uHat*vec4(cameraPosition,1.)).xyz, hD=(uHat*vec4(rd,0.)).xyz; float tV=1e5;
  { vec3 q=hO+hD*zS; if(length(q.xz)<.126&&q.y>.010&&q.y<.186){ tV=zS; zS=1e4;
      float A=dot(hD.xz,hD.xz),B=dot(hO.xz,hD.xz),D=B*B-A*(dot(hO.xz,hO.xz)-.0078); if(D>0.){ float k=(-B-sqrt(D))/A; if(hO.y+hD.y*k<.086)zS=k; } float k=(.088-hO.y)/hD.y; if(k>0.&&length(hO.xz+hD.xz*k)<.088)zS=min(zS,k); } }
#endif
  t1=min(t1,zS); if(t1<=t0)discard;
  float n=float(STEPS), dt=(t1-t0)/n, t=t0+dt*(.32+.36*fract(ign(gl_FragCoord.xy)+fract(uTime*7.31))); vec3 L=vec3(0.); float T=1.;
  vec3 hot=mix(uCol,vec3(1.),.18), mid=mix(uCol,sqrt(uCol),.18), edge=uCol*uCol*vec3(1.1,.80,1.25)+uCol*.08;
  for(int i=0;i<STEPS;i++){ vec3 p=lo+ld*t; float c,f,sh; float d=dens(p,c,f,sh);
#ifdef VEIL
    { vec3 q=hO+hD*t; float rm=.102+max(q.y-.158,0.)*1.7; d*=1.-smoothstep(rm-.020,rm,length(q.xz))*smoothstep(-.03,.0,q.y); }
#endif
    if(d>.002){ float h=(p.y+uHalf.y)/(2.*uHalf.y); vec3 e=mix(edge,mid,smoothstep(.02,.32,c)); e=mix(e,hot,sat(smoothstep(.40,1.,c)*.15*(1.-h*.7)+f*.45+sh*.2))*(.10+1.5*f+.3*sh); float s=1.-exp(-d*dt*uDens); 
#ifdef VEIL
    if(t>tV)e*=.15;
#endif
    L+=T*e*s*(1.+.3*smoothstep(.35,1.,c)); T*=1.-min(s*1.4,.95); } t+=dt; }
  L*=uInt*2.1; float soft=smoothstep(0.,.06,zS-t0); o=vec4(L*soft,(1.-T)*.55*min(uInt,1.)*soft); if(o.a+L.r+L.g+L.b<.002)discard; }`;

export class SpiritFire {
  constructor(eng, { color, half = [.27, .46, .27], kind = 0, seed = 1, dens = 11, intensity = 3.2, veil = false }) {
    this.h = new T.Vector3(...half); this.uniforms = { ...eng.fxU, uTime: U.uTime, tNoise: { value: noiseTex() }, uInv: { value: new T.Matrix4() }, uHalf: { value: this.h }, uCol: { value: new T.Vector3(...color) }, uLean: { value: new T.Vector3() }, uInt: { value: 1 }, uFlare: { value: 0 }, uCalm: { value: 0 }, uSeed: { value: seed }, uKind: { value: kind }, uDens: { value: dens }, uPhase: { value: seed * 5 }, uHat: { value: new T.Matrix4() }, uFace: { value: new T.Vector2(0, 1) } };
    this.mat = new T.RawShaderMaterial({ glslVersion: T.GLSL3, name: 'spiritFire', vertexShader: VOL_V, fragmentShader: VOL_F, uniforms: this.uniforms, defines: { STEPS: eng.q.fireSteps, ...(veil ? { VEIL: 1 } : {}) }, transparent: true, depthTest: false, depthWrite: false, side: T.BackSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation });
    this.mesh = new T.Mesh(new T.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2), this.mat); this.mesh.renderOrder = 5; this.base = intensity; this.power = 1; this.on = 1; this.flicker = 1; this.seed = seed; eng.fx.add(this.mesh); this.eng = eng;
  }
  setSteps(n) { if (this.mat.defines.STEPS !== n) { this.mat.defines.STEPS = n; this.mat.needsUpdate = true; } }
  /** 불의 시간은 따로 쌓는다: 빨라지거나 멎어도 무늬가 튀지 않는다. still 1 이면 불꽃이 얼어붙은 듯 멎는다 */
  update(dt, still = 0) {
    const u = this.uniforms, s = this.seed, live = (1 - still) ** 1.6; u.uPhase.value += dt * (1.15 + .9 * u.uFlare.value) * (1 - .4 * u.uCalm.value) * live; const t = this.ft = (this.ft || 0) + dt * live; this.flicker = 1 + .10 * Math.sin(t * 7.3 + s) * Math.sin(t * 3.1 + s * 2) + .06 * Math.sin(t * 17.7 + s * 3) + .05 * Math.sin(t * 29.1 + s); this.mesh.updateMatrixWorld(); this.uniforms.uInv.value.copy(this.mesh.matrixWorld).invert(); this.uniforms.uInt.value = this.base * this.power * this.on * (.75 + .25 * this.flicker); this.mesh.visible = this.on * this.power > .01;
  }
}

// ───────────── 떠도는 혼불 (작은 물방울꼴 불) + 촛불: 카메라를 보는 판 ─────────────
const FL_V = `precision highp float; in vec3 position; in vec4 iPos, iCol, iPar; uniform mat4 viewMatrix, projectionMatrix; uniform float uTime; out vec2 vQ; out vec4 vCol; out vec4 vPar; out float vZ;
void main(){vQ=position.xy; vCol=iCol; vPar=iPar; vec3 up=vec3(0.,1.,0.); vec3 r=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])); vec3 f=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); up=normalize(mix(up,cross(f,r),.35)); vec3 w=iPos.xyz+(r*position.x*.62+up*(position.y+.55))*iPos.w; vec4 v=viewMatrix*vec4(w,1.); vZ=-v.z; gl_Position=projectionMatrix*v;}`;
const FL_F = PRE + /* glsl */`in vec2 vQ; in vec4 vCol, vPar; in float vZ; uniform sampler3D tNoise;
void main(){ float zs=sceneZ(); float so=smoothstep(-.004,.03,zs-vZ); if(so<=0.||vCol.a<.003)discard; vec2 q=vQ; float s=vPar.x, k=vPar.y; float h=q.y*.5+.5; float t=uTime*(k>.5?1.9:.9); vec3 np=vec3(q.x*.32+s,q.y*.22-t*.55,s*.37+t*.05); vec4 n=texture(tNoise,np); vec4 n2=texture(tNoise,np*2.3+n.g*.2);
  q.x+=((n.r-.5)*.9+(n2.r-.5)*.45)*h*h*(k>.5?.34:1.05); float hh=(q.y+.78)/1.62; float w=k>.5? .165*sqrt(sat(hh*3.2))*pow(sat(1.-hh),.80)*2.0 : .40*pow(sat(hh*2.6),.55)*pow(sat(1.-hh),1.05)*1.75; float e=w-abs(q.x); float c=sat(e/(w+.03)); float a=smoothstep(0.,.10,e)*step(0.,hh)*step(hh,1.);
  float halo=exp(-dot(vQ*vec2(1.1,1.)+vec2(0.,.22),vQ*vec2(1.1,1.)+vec2(0.,.22))*5.2)*(1.-smoothstep(.75,1.,length(vQ))); vec3 col=vCol.rgb; vec3 hot=mix(col,vec3(1.),k>.5?.35:.75); vec3 L=mix(col*.9,hot,smoothstep(.15,.85,c))*a*(.7+1.5*c); if(k>.5)L*=mix(vec3(.25,.40,1.1),vec3(1.),smoothstep(.02,.24,hh)); L+=col*halo*(k>.5?.10:.16); o=vec4(L*vCol.a*so,a*.25*min(vCol.a,1.)*so); }`;
export class Flamelets {
  constructor(eng, max = 48) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.max = max; this.a = {}; for (const k of ['iPos', 'iCol', 'iPar']) { this.a[k] = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.a[k]); } g.instanceCount = 0; this.g = g;
    this.mesh = new T.Mesh(g, new T.RawShaderMaterial({ glslVersion: T.GLSL3, name: 'flamelets', vertexShader: FL_V, fragmentShader: FL_F, uniforms: { ...eng.fxU, uTime: U.uTime, tNoise: { value: noiseTex() } }, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; eng.fx.add(this.mesh); this.items = [];
  }
  add(o) { const it = { pos: new T.Vector3(), size: .05, color: [1, 1, 1], alpha: 1, seed: this.items.length * 1.37, candle: false, ...o }; this.items.push(it); return it; }
  remove(it) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
  update() { let n = 0; const { iPos, iCol, iPar } = this.a; for (const f of this.items) { if (f.alpha < .004 || n >= this.max) continue; iPos.setXYZW(n, f.pos.x, f.pos.y, f.pos.z, f.size); iCol.setXYZW(n, f.color[0], f.color[1], f.color[2], f.alpha); iPar.setXYZW(n, f.seed, f.candle ? 1 : 0, 0, 0); n++; } this.g.instanceCount = n; for (const k in this.a) this.a[k].needsUpdate = true; this.mesh.visible = n > 0; }
}

// ───────────── 불티: CPU 가 뿌리고 GPU 가 날린다 ─────────────
const SP_V = `precision highp float; in vec3 iPos, iVel; in vec4 iCol; in vec4 iT; uniform mat4 viewMatrix, projectionMatrix; uniform float uTime; uniform vec2 uRes; out vec4 vC; out float vZ;
void main(){float a=(uTime-iT.x)/iT.y; if(a<0.||a>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;} float t=a*iT.y; float dr=iT.w; float k=(1.-exp(-dr*t))/dr; vec3 p=iPos+iVel*k+vec3(0.,iCol.a*t*t*.5,0.); p.x+=sin(t*5.1+iPos.z*40.)*.018*t; p.z+=cos(t*4.3+iPos.x*37.)*.018*t; vec4 v=viewMatrix*vec4(p,1.); vZ=-v.z; gl_Position=projectionMatrix*v; float s=iT.z*(1.-a*.55); float px=s*projectionMatrix[1][1]*uRes.y*.5/vZ; gl_PointSize=clamp(px*2.4,1.6,64.); float f=min(px*2.4/1.6,1.); vC=vec4(iCol.rgb*f*f,(1.-a)*smoothstep(0.,.08,a)*(.65+.35*sin(uTime*31.+iPos.x*91.)));}`;
const SP_F = PRE + `in vec4 vC; in float vZ; void main(){ if(sceneZ()<vZ-.003)discard; vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); float a=exp(-r*7.)*1.+exp(-r*28.)*2.4; o=vec4(vC.rgb*a*vC.a,0.); }`;
export class Sparks {
  constructor(eng, max = 1400) {
    const g = new T.BufferGeometry(); this.max = max; this.i = 0; this.a = { iPos: 3, iVel: 3, iCol: 4, iT: 4 }; for (const k in this.a) { const n = this.a[k]; this.a[k] = new T.BufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.a[k]); } for (let i = 0; i < max; i++) this.a.iT.setXYZW(i, -99, 1, 0, 1); g.setAttribute('position', this.a.iPos); g.setDrawRange(0, max);
    this.mesh = new T.Points(g, new T.RawShaderMaterial({ glslVersion: T.GLSL3, name: 'sparks', vertexShader: SP_V, fragmentShader: SP_F, uniforms: { ...eng.fxU, uTime: U.uTime }, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; eng.fx.add(this.mesh); this.dirty = false;
  }
  /** p, v: Vector3 / 배열 난수 폭은 호출하는 쪽에서. col: [r,g,b], life 초, size m, rise 가속, drag */
  emit(x, y, z, vx, vy, vz, col, life = 1, size = .004, rise = .2, drag = 1.6, delay = 0) { const i = this.i = (this.i + 1) % this.max, a = this.a; a.iPos.setXYZ(i, x, y, z); a.iVel.setXYZ(i, vx, vy, vz); a.iCol.setXYZW(i, col[0], col[1], col[2], rise); a.iT.setXYZW(i, U.uTime.value + delay, life, size, drag); this.dirty = true; }
  burst(p, n, col, { speed = .5, up = .4, life = 1.2, size = .004, rise = .2, drag = 1.8, spread = .02, gain = 6 } = {}) { const c = col.map(v => (v * .75 + .25) * gain); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, z = Math.random() * 2 - 1, q = Math.sqrt(1 - z * z), s = speed * (.25 + Math.random()); this.emit(p.x + (Math.random() - .5) * spread, p.y + (Math.random() - .5) * spread, p.z + (Math.random() - .5) * spread, q * Math.cos(a) * s, z * s * .6 + up * (.4 + Math.random()), q * Math.sin(a) * s, c, life * (.5 + Math.random()), size * (.6 + Math.random() * .8), rise, drag); } }
  update() { if (this.dirty) { for (const k in this.a) this.a[k].needsUpdate = true; this.dirty = false; } }
}
export { FIRE_COLORS };
