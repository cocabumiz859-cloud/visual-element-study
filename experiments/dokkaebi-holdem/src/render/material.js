// 씬 공용 유니폼(U)과 물리 기반 머티리얼 생성기 lit(). 구운 라이트맵(baked)과 실시간 조명을 같은 코드로 다룬다.
import { RawShaderMaterial, GLSL3, Vector3, Matrix4, Color, FrontSide, DoubleSide, NormalBlending } from '../../vendor/three.js';
import { COMMON, SCENE_UNIFORMS, LIGHTING } from './glsl.js';
import { LANTERN, MOON_DIR, azel } from '../config.js';

const v3 = (a = 0, b = 0, c = 0) => new Vector3(a, b, c);
export const U = {
  uTime: { value: 0 }, uDawn: { value: 0 }, uAllIn: { value: 0 },
  uLantPos: { value: LANTERN.clone() }, uLantCol: { value: v3(1, .56, .24).multiplyScalar(4.93) }, uWarm: { value: 1 },
  uMoonDir: { value: MOON_DIR.clone() }, uMoonCol: { value: v3(.56, .72, 1).multiplyScalar(1.25) }, uSkyCol: { value: v3(.030, .055, .125).multiplyScalar(.75) },
  uSunDir: { value: azel(74, 9) }, uSunCol: { value: v3(1, .52, .30).multiplyScalar(3.0) },
  uFirePos: { value: [v3(0, -9, 0), v3(0, -9, 0), v3(0, -9, 0), v3(0, -9, 0)] }, uFireCol: { value: [v3(), v3(), v3(), v3()] },
  uLm: { value: v3(1, 1, 1) }, uFogCol: { value: v3(.016, .030, .066) }, uFogGlow: { value: v3(.05, .085, .16) }, uFogDen: { value: .020 },
  tEnv: { value: null }, uEnvScale: { value: 1 }, uShW: { value: Array.from({ length: 9 }, () => v3()) }, uShC: { value: Array.from({ length: 9 }, () => v3()) }, uEnvCool: { value: 1 },
  tShadow: { value: null }, uShadowM: { value: new Matrix4() }, uShadowOn: { value: 1 }, uShadowTexel: { value: 1 / 2048 },
};
export const SETTINGS = { shadowTaps: 16 };
const REG = new Set();
export const eachLit = f => REG.forEach(f);

const VERT = o => /* glsl */`
precision highp float; precision highp sampler2D;
in vec3 position; in vec3 normal; in vec2 uv;
#ifdef BAKED
in vec3 la, lb, lc; out vec3 vLA, vLB, vLC;
#endif
#ifdef VCOL
in vec4 color; out vec4 vC;
#endif
#ifdef INSTANCED
in mat4 instanceMatrix;
#endif
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uTime;
out vec3 vP; out vec3 vN; out vec2 vUv;
${COMMON}
${o.vertPars || ''}
void main(){ vec3 p=position, n=normal; vUv=uv; mat4 M=modelMatrix;
#ifdef INSTANCED
  M=M*instanceMatrix;
#endif
#ifdef VCOL
  vC=color;
#endif
#ifdef BAKED
  vLA=la*la; vLB=lb*lb; vLC=lc*lc;
#endif
  ${o.vertMain || ''}
  vec4 wp=M*vec4(p,1.); vN=normalize(mat3(M)*n);
  ${o.vertWorld || ''}
  vP=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; ${o.vertEnd || ''} }`;

const FRAG = o => /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D;
in vec3 vP; in vec3 vN; in vec2 vUv;
#ifdef BAKED
in vec3 vLA, vLB, vLC;
#endif
#ifdef VCOL
in vec4 vC;
#endif
uniform mat4 viewMatrix; uniform vec3 cameraPosition;
uniform vec3 uColor, uSheenCol, uEmis; uniform float uRough, uMetal, uNrm, uCoat, uCoatRough, uSheen, uAlpha, uTrans, uSpecOcc;
uniform sampler2D tCol, tNrm, tOrm, tEmit;
layout(location=0) out vec4 outColor;
${COMMON}${SCENE_UNIFORMS}${LIGHTING}
${o.fragPars || ''}
void main(){
  Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); vec3 gN=normalize(vN);
#ifdef TWO_SIDED
  if(!gl_FrontFacing)gN=-gN;
#endif
  s.N=gN; s.Ng=gN; s.albedo=uColor; s.rough=uRough; s.metal=uMetal; s.ao=1.; s.coat=uCoat; s.coatRough=uCoatRough; s.sheen=uSheen; s.sheenCol=uSheenCol; s.emis=uEmis; s.alpha=uAlpha; s.shadowBias=0.; s.specOcc=uSpecOcc; s.trans=uTrans; vec2 uv=vUv;
  ${o.uvHook || ''}
#ifdef MAP_COL
  vec4 tc_=texture(tCol,uv); s.albedo*=tc_.rgb; s.alpha*=tc_.a;
#endif
#ifdef VC_TINT
  s.albedo*=vC.rgb*vC.rgb;
#endif
#ifdef VC_AO
  s.ao*=vC.r;
#endif
#ifdef MAP_ORM
  vec3 orm=texture(tOrm,uv).rgb; s.ao*=orm.r;
  #ifndef MAP_NR
  s.rough*=orm.g;
  #endif
  #ifndef ORM_NO_METAL
  s.metal*=orm.b;
  #endif
#endif
#ifdef MAP_NR
  { vec3 q_=texture(tNrm,uv).xyz; vec3 n_; n_.xy=q_.xy*2.-1.; n_.z=sqrt(max(1.-dot(n_.xy,n_.xy),.02)); n_.xy*=uNrm; s.N=normalize(tbn(gN,vP,uv)*n_); s.rough*=q_.z; }
#endif
#ifdef MAP_NRM
  s.N=nmap(tNrm,uv,uNrm,gN,vP);
#endif
#ifdef MAP_EMIT
  s.emis*=texture(tEmit,uv).rgb;
#endif
  ${o.surf || ''}
  s.rough=clamp(s.rough,.045,1.); s.F0=mix(vec3(.04),s.albedo,s.metal); vec3 dif=vec3(0.),spe=vec3(0.);
#ifdef BAKED
  { vec3 a=vLA*uLm.x,b=vLB*uLm.y,c=vLC*uLm.z;
    vec3 Lw=uLantPos-vP; float d2=dot(Lw,Lw); Lw/=sqrt(d2); float g0=max(dot(gN,Lw),0.);
    #define RL(L) clamp((max(dot(s.N,L),0.)+.22)/(max(dot(gN,L),0.)+.22),.35,1.7)
    float rw=mix(1.,RL(Lw),.75), rm=mix(1.,RL(uMoonDir),.75);
#ifdef DYN_SHADOW
    { float v0=sat(lum(a)/(lum(uLantCol)/d2*g0/PI*.85+.004)), sh=lantShadow(s.P,gN,0.); a=max(a-uLantCol/d2*g0/PI*v0*(1.-sh),a*.14); }
#endif
    dif=a*uWarm*rw+uMoonCol*b.r*rm+uSkyCol*b.g*mix(vec3(1.),vec3(5.5,3.4,2.6),uDawn)+uSunCol*uDawn*b.b*mix(1.,RL(uSunDir),.7)+uFireCol[1]*c.r+uFireCol[2]*c.g+uFireCol[3]*c.b;
    dif*=mix(1.,s.ao,.65);
    float vis=sat(lum(a)/(lum(uLantCol)/d2*g0/PI*.85+.004)); spe+=uLantCol*uWarm/d2*vis*lightSpec(s,Lw,.10);
    for(int i=1;i<4;i++){vec3 F=uFirePos[i]-vP;float f2=dot(F,F)+.02;F/=sqrt(f2);spe+=uFireCol[i]/f2*lightSpec(s,F,.05);}
    if(uFireCol[0].r>.001){vec3 F=uFirePos[0]-vP;float f2=dot(F,F)+.01;F/=sqrt(f2);dif+=uFireCol[0]/f2*max(dot(s.N,F),0.)/PI;spe+=uFireCol[0]/f2*lightSpec(s,F,.06);}
    float mv=sat(b.r*PI*1.2); spe+=uMoonCol*mv*lightSpec(s,uMoonDir,.02);
    s.specOcc*=sat(.25+1.6*lum(a)*uWarm+1.2*b.g); }
#else
  shadeDynamic(s,lantShadow(s.P,gN,s.shadowBias),dif,spe);
#endif
  spe+=envSpec(s);
  vec3 col=s.albedo*(1.-s.metal)*dif+spe+s.emis;
  ${o.post || ''}
#ifndef NO_FOG
  col=fog(col,vP,cameraPosition);
#endif
  if(!(dot(col,vec3(1.))<1e6))col=vec3(0.); outColor=vec4(clamp(col,0.,400.),s.alpha); }`;

/** opts: name, maps{col,nrm,orm,emit}, color, rough, metal, nrm, coat, coatRough, sheen, sheenCol, emis, alpha, trans, vc:'tint'|'ao', baked, instanced, defines, uniforms, vertPars/vertMain/vertWorld, fragPars/uvHook/surf/post, discard(깊이 패스용 GLSL) */
export function lit(o) {
  const m = o.maps || {}, D = { SHADOW_TAPS: SETTINGS.shadowTaps, ...(o.defines || {}) };
  if (m.col) D.MAP_COL = 1; if (m.nr) D.MAP_NR = 1; else if (m.nrm) D.MAP_NRM = 1; if (m.orm) D.MAP_ORM = 1; if (m.emit) D.MAP_EMIT = 1;
  if (o.vc) { D.VCOL = 1; D[o.vc === 'tint' ? 'VC_TINT' : 'VC_AO'] = 1; } if (o.vcol) D.VCOL = 1;
  if (o.baked) D.BAKED = 1; if (o.dynShadow) D.DYN_SHADOW = 1; if (o.instanced) D.INSTANCED = 1; if (o.sheen) D.SHEEN = 1; if (o.side === DoubleSide) D.TWO_SIDED = 1; if (o.ormNoMetal) D.ORM_NO_METAL = 1;
  const c = o.color ? (o.color.isColor ? o.color : new Color(...o.color)) : new Color(1, 1, 1);
  const uniforms = {
    ...U, uColor: { value: v3(c.r, c.g, c.b) }, uRough: { value: m.nr ? 1 : o.rough ?? (m.orm ? 1 : .5) }, uMetal: { value: o.metal ?? (m.orm ? 1 : 0) }, uNrm: { value: o.nrm ?? 1 }, uCoat: { value: o.coat ?? 0 }, uCoatRough: { value: o.coatRough ?? .08 },
    uSheen: { value: o.sheen ?? 0 }, uSheenCol: { value: v3(...(o.sheenCol || [1, 1, 1])) }, uEmis: { value: v3(...(o.emis || [0, 0, 0])) }, uAlpha: { value: o.alpha ?? 1 }, uTrans: { value: o.trans ?? 0 }, uSpecOcc: { value: o.specOcc ?? 1 },
    tCol: { value: m.col || null }, tNrm: { value: m.nr || m.nrm || null }, tOrm: { value: m.orm || null }, tEmit: { value: m.emit || null }, ...(o.uniforms || {}),
  };
  const mat = new RawShaderMaterial({ name: o.name || 'lit', glslVersion: GLSL3, defines: D, uniforms, vertexShader: VERT(o), fragmentShader: FRAG(o), side: o.side ?? FrontSide, transparent: !!o.transparent, blending: o.blending ?? NormalBlending, depthWrite: o.depthWrite ?? true, alphaToCoverage: !!o.a2c });
  if (o.polygonOffset) { mat.polygonOffset = true; mat.polygonOffsetFactor = o.polygonOffset; mat.polygonOffsetUnits = o.polygonOffset; }
  if (o.cast !== false) mat.userData.depth = new RawShaderMaterial({ name: (o.name || 'lit') + ':depth', glslVersion: GLSL3, defines: { ...D, DEPTH_PASS: 1 }, uniforms, side: o.shadowSide ?? DoubleSide, vertexShader: VERT(o),
    fragmentShader: `precision highp float; precision highp sampler2D; precision highp sampler3D; in vec3 vP; in vec3 vN; in vec2 vUv;\n#ifdef VCOL\nin vec4 vC;\n#endif\nuniform sampler2D tCol; uniform float uAlpha; uniform float uTime; ${COMMON} ${o.discardPars || ''} out vec4 o_; void main(){ vec2 uv=vUv; ${o.discard || ''} o_=vec4(1.); }` });
  REG.add(mat); mat.addEventListener('dispose', () => REG.delete(mat)); return mat;
}
