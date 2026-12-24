// 카드: 둥근 모서리·두께·휨을 가진 메시. 금박은 진짜 금속처럼 반사하고, 접은 패는 도깨비불에 타 사라진다.
import * as T from '../../vendor/three.js';
import { lit, U } from './material.js';
import { CARD_W, CARD_H } from '../config.js';
import { LAYER } from './engine.js';

const TH = .0011;
/** 앞면(+Z)·뒷면(-Z)·옆면을 한 메시로. aPart: 0 앞, 1 뒤, 2 옆 */
function cardGeometry(w = CARD_W, h = CARD_H, r = .0088, nx = 10, ny = 14) {
  const ys = []; for (let i = 0; i <= 5; i++) ys.push(-h / 2 + r - r * Math.cos(i / 5 * Math.PI / 2)); for (let i = 1; i < ny; i++) ys.push(-h / 2 + r + (h - 2 * r) * i / ny); for (let i = 0; i <= 5; i++) ys.push(h / 2 - r + r * Math.sin(i / 5 * Math.PI / 2));
  const hw = y => { const d = Math.abs(y) - (h / 2 - r); return d <= 0 ? w / 2 : w / 2 - r + Math.sqrt(Math.max(0, r * r - d * d)); }; const P = [], N = [], UV = [], A = [], I = []; const v = (x, y, z, nx_, ny_, nz, p) => { P.push(x, y, z); N.push(nx_, ny_, nz); UV.push(x / w + .5, .5 - y / h); A.push(p); return P.length / 3 - 1; };
  for (const s of [0, 1]) { const z = s ? -TH / 2 : TH / 2, b = P.length / 3; for (const y of ys) { const q = hw(y); for (let i = 0; i <= nx; i++) v(-q + 2 * q * i / nx, y, z, 0, 0, s ? -1 : 1, s); } for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i, c = a + nx + 1; s ? I.push(a, c, a + 1, a + 1, c, c + 1) : I.push(a, a + 1, c, a + 1, c + 1, c); } }
  const ring = []; for (const y of ys) ring.push([hw(y), y]); for (const y of ys.slice().reverse()) ring.push([-hw(y), y]); const n = ring.length, b = P.length / 3; for (let i = 0; i <= n; i++) { const [x, y] = ring[i % n], [xa, ya] = ring[(i + n - 1) % n], [xb, yb] = ring[(i + 1) % n]; let tx = xb - xa, ty = yb - ya; const l = Math.hypot(tx, ty) || 1; v(x, y, TH / 2, ty / l, -tx / l, 0, 2); v(x, y, -TH / 2, ty / l, -tx / l, 0, 2); } for (let i = 0; i < n; i++) { const a = b + i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setAttribute('aPart', new T.Float32BufferAttribute(A, 1)); g.setIndex(I); return g;
}

const BEND = /* glsl */`in float aPart; out float vPart; uniform vec4 uBend; /* x: 세로 휨, y: 가로 휨, z: 모서리 들춤 0..1, w: 비틀림 */ uniform float uBurnV;
void bendCard(inout vec3 p,inout vec3 n){ float a=uBend.x*p.y, b=uBend.y*p.x; float z=.5*uBend.x*p.y*p.y+.5*uBend.y*p.x*p.x+uBend.w*p.x*p.y; vec3 g=vec3(-(b+uBend.w*p.y),-(a+uBend.w*p.x),0.); if(uBend.z>0.){ vec2 dir=normalize(vec2(.62,-1.)); float d=dot(p.xy,dir)-(.060-.085*uBend.z); if(d>0.){ float R=.034; float t=min(d/R,1.9); float hh=R*(1.-cos(t))+max(d-1.9*R,0.)*.94; float xx=R*sin(t)+max(d-1.9*R,0.)*-.32; p.xy+=dir*(xx-d); z+=hh; g.xy-=dir*sin(t)*sign(1.)*1.; n=normalize(n+vec3(-dir*tan(min(t,1.25)),0.)*n.z); } } p.z+=z; n=normalize(n+vec3(g.xy*n.z,0.)); if(uBurnV>0.){ float c=uBurnV*uBurnV; p.z+=c*.03*sin(p.x*60.+p.y*41.)+c*.055*(p.y/.09)*(p.y/.09); p.xy*=1.-.10*c; } }`;

export class Cards {
  /** tex: { sheets:{s,h,d,c}, foils:{…}, back, backFoil, backNrm } — 무늬 인덱스 0♠ 1♥ 2♦ 3♣ */
  constructor(eng, tex) { this.eng = eng; this.tex = tex; this.geo = cardGeometry(); this.pool = []; this.live = new Set(); this.proto = null; }
  _material() {
    const t = this.tex, uniforms = { uBend: { value: new T.Vector4() }, uBurnV: { value: 0 }, uBurnCol: { value: new T.Vector3(.13, .44, 1) }, uCell: { value: new T.Vector4(0, 0, 1 / 7, 1 / 2) }, tFace: { value: t.sheets.s }, tFoil: { value: t.foils.s }, tBack: { value: t.back }, tBackFoil: { value: t.backFoil }, tBackN: { value: t.backNrm }, uGlow: { value: 0 }, uGlowCol: { value: new T.Vector3(1, .72, .30) }, uSeedC: { value: Math.random() * 40 }, uDim: { value: 1 }, uFaceUp: { value: 1 }, uFloat: { value: 0 }, uFill: { value: 0 } };
    const m = lit({ name: 'card', color: [1, 1, 1], rough: .46, coat: .30, coatRough: .30, uniforms, trans: .10, side: T.FrontSide, vertPars: BEND + 'uniform float uFloat, uSeedC;', vertMain: 'vPart=aPart; bendCard(p,n);', vertWorld: 'if(uFloat>0.){float q=uSeedC*1.7; wp.y+=uFloat*(sin(uTime*1.25+q)*.0032+sin(uTime*2.1+q*2.)*.0010); wp.x+=uFloat*sin(uTime*.83+q)*.0010; }',
      fragPars: /* glsl */`in float vPart; uniform vec4 uCell; uniform sampler2D tFace,tFoil,tBack,tBackFoil,tBackN; uniform float uBurnV,uGlow,uSeedC,uDim,uFaceUp,uFill; uniform vec3 uBurnCol,uGlowCol; float burnField(vec2 u){return vfbm(u*vec2(5.2,7.4)+uSeedC)*.72+vfbm(u*23.+uSeedC)*.16+ (1.-length((u-vec2(.5,.42))*vec2(.9,.8)))*.38-.10;}`,
      surf: /* glsl */`
        float foil=0.; float edge=0.; if(vPart<.5){ if(uFaceUp>.5){ vec2 cu=uCell.xy+clamp(uv,vec2(.004),vec2(.996))*uCell.zw; vec2 gx=dFdx(uv)*uCell.zw, gy=dFdy(uv)*uCell.zw; s.albedo=textureGrad(tFace,cu,gx*.72,gy*.72).rgb; foil=textureGrad(tFoil,cu,gx,gy).r; } else s.albedo=vec3(.8,.76,.66); }
        else if(vPart<1.5){ vec2 bu=vec2(1.-uv.x,uv.y); s.albedo=texture(tBack,bu,-.4).rgb; foil=texture(tBackFoil,bu).r; s.N=nmap(tBackN,bu,.65,gN,vP); s.rough=.40; s.coat=.45; s.coatRough=.16; } else { s.albedo=vec3(.80,.74,.62); s.coat=0.; s.rough=.7; }
        if(vPart<1.5){ float mic=vnoise(uv*vec2(900.,1250.))*.5+vnoise(uv*vec2(430.,600.))*.5; s.albedo*=mix(1.,.955+.09*mic,.8); foil=smoothstep(.18,.62,foil); s.metal=foil; s.albedo=mix(s.albedo,mix(vec3(1.,.70,.30),s.albedo*1.5,.25),foil*.85); s.rough=mix(s.rough,.27+.10*mic,foil); s.coat*=1.-foil*.7; }
        s.albedo*=uDim; if(uBurnV>0.){ float f=burnField(uv), b=uBurnV*1.18-.06; float e=f-b; if(e<0.)discard; float ch=smoothstep(.20,.02,e); s.albedo*=mix(1.,.03,ch*smoothstep(0.,.1,uBurnV)); s.metal*=1.-ch; s.coat*=1.-ch; s.emis+=mix(uBurnCol*2.2,vec3(1.)*3.+uBurnCol*9.,smoothstep(.055,.0,e))*smoothstep(.075,.0,e)*smoothstep(0.,.06,uBurnV); }`,
      post: /* glsl */`if(vPart<.5)col+=s.albedo*vec3(1.,.93,.82)*uFill*(1.-.6*s.metal); if(uGlow>0.){ vec2 q=abs(uv-.5)*vec2(${CARD_W},${CARD_H}); vec2 hb=vec2(${CARD_W / 2},${CARD_H / 2}); float rr=.0088; vec2 dd=q-(hb-rr); float sd=length(max(dd,0.))+min(max(dd.x,dd.y),0.)-rr; float line=smoothstep(-.0042,-.0014,sd); float sw=.62+.38*sin((uv.x+uv.y)*5.-uTime*3.4); col+=uGlowCol*uGlow*(line*2.6*sw+smoothstep(-.022,.0,sd)*.30); }`,
      discardPars: 'uniform float uBurnV,uSeedC; in float vPart; float burnField(vec2 u){return vfbm(u*vec2(5.2,7.4)+uSeedC)*.72+vfbm(u*23.+uSeedC)*.16+(1.-length((u-vec2(.5,.42))*vec2(.9,.8)))*.38-.10;}', discard: 'if(uBurnV>0.&&burnField(uv)<uBurnV*1.18-.06)discard;' });
    return m;
  }
  /** card: 0..51 정수, 또는 null(뒷면만 아는 패) */
  spawn(card = null) {
    let c = this.pool.pop(); if (!c) { const mat = this._material(); const m = new T.Mesh(this.geo, mat); m.frustumCulled = false; m.layers.enable(LAYER.CAST); m.layers.enable(LAYER.REFLECT); c = { mesh: m, u: mat.uniforms, mat }; m.userData.card = c; this.eng.scene.add(m); this.eng.casters.push(m); }
    c.u.uBend.value.set(0, 0, 0, 0); c.u.uBurnV.value = 0; c.u.uGlow.value = 0; c.u.uDim.value = 1; c.u.uFloat.value = 0; c.u.uSeedC.value = Math.random() * 40; c.mesh.visible = true; c.mesh.scale.setScalar(1); c.mesh.quaternion.identity(); c.id = null; c.owner = -1; c.role = ''; this.setFace(c, card); this.live.add(c); return c;
  }
  setFace(c, card) { c.id = card; c.u.uFaceUp.value = card == null ? 0 : 1; c.u.uFill.value = card == null ? 0 : c.owner === 0 ? .46 : .32;   /* 읽기 좋게 앞면에만 얹는 여린 빛 */ if (card == null) return; const s = 'shdc'[card & 3], r = card >> 2; c.u.tFace.value = this.tex.sheets[s]; c.u.tFoil.value = this.tex.foils[s]; c.u.uCell.value.set((r % 7) / 7, Math.floor(r / 7) / 2, 1 / 7, 1 / 2); }
  free(c) { if (!c || !this.live.has(c)) return; c.mesh.visible = false; this.live.delete(c); this.pool.push(c); }
}
export { U };
