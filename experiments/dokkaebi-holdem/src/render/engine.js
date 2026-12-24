// 렌더 파이프라인: 등불 그림자맵 → 평면 반사 → HDR MSAA 본 패스 → 피사계 심도 → 불꽃·눈(FX) → 블룸 → AgX 그레이딩 → FXAA
import * as T from '../../vendor/three.js';
import { TEX } from './textures.js';
import { U } from './material.js';
import { COMMON } from './glsl.js';
import { LANTERN, TIERS } from '../config.js';

const FS = body => `precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 o; ${COMMON}\n${body}`;
const VS = `in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const LAYER = { WORLD: 0, CAST: 1, REFLECT: 2, OUTDOOR: 3 };

class Pass {
  constructor(frag, uniforms = {}, defines = {}, blending = T.NoBlending) {
    this.m = new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: 'precision highp float;' + VS, fragmentShader: FS(frag), uniforms, defines, depthTest: false, depthWrite: false, blending, transparent: blending !== T.NoBlending });
    this.u = uniforms;
  }
}

export class Engine {
  constructor(canvas, tier = 'high') {
    this.touch = matchMedia('(pointer: coarse)').matches;
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]shot/.test(location.search) });
    r.autoClear = false; r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.info.autoReset = false; r.setPixelRatio(1);
    this.canvas = canvas; this.scene = new T.Scene(); this.fx = new T.Scene(); this.scene.matrixWorldAutoUpdate = true;
    TEX.init = t => this.r.initTexture(t); this.camera = new T.PerspectiveCamera(45, 16 / 9, .05, 900); this.camera.layers.enable(LAYER.OUTDOOR);   // REFLECT 만 켠 물체(불꽃의 반영)는 거울 속에서만 보인다
    this.casters = []; this.lites = []; this.look = { exposure: 1.5, focus: 2.3, range: 1.15, aperture: .010, maxBlur: 9, bloom: .055, bloomThr: 0, vignette: .32, sat: 1.12, contrast: 1.10, grain: .020, ca: .0004, tint: new T.Vector3(1, 1, 1), lift: new T.Vector3(0, 0, 0), fade: 0, warmHi: .06, coolLo: .05 };
    this.fsq = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.fsq.frustumCulled = false; this.fsqCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsqScene = new T.Scene(); this.fsqScene.add(this.fsq);
    this.reflPlane = null; this.reflectOutdoor = false; this.scaleAuto = 1; this.auto = true; this._ft = []; this.frame = 0;
    this._initShadow(); this._initPasses(); this.setTier(tier);
  }

  setTier(name) {
    this.tierName = name; const q = this.q = TIERS[name]; U.uShadowTaps.value = q.shadowTaps;
    this.shRT.setSize(q.shadow, q.shadow); U.uShadowTexel.value = 1 / q.shadow; this.p.dof.m.defines.TAPS = q.dofTaps; this.p.dof.m.needsUpdate = true; this.scaleAuto = 1; this.probe(); for (const [m, a, b, keep] of this.lites) m.geometry = this.useLite(keep) ? b : a; if (this.w) this.resize(this.w, this.h, true);
  }

  /** 성긴 삼각형: 거울 속 장면에는 늘, 저사양·휴대폰에서는 본 화면에도 쓴다 */
  /** keep: 얼굴처럼 가까이 보는 것. 휴대폰에서도 저사양만 아니면 온전한 모양을 쓴다 */
  lite(m, full, few, keep = false) { this.lites.push([m, full, few, keep]); m.geometry = this.useLite(keep) ? few : full; }
  useLite(keep) { return this.q.lite || (this.touch && !keep); }
  /** 다시 재 본다: 첫 화면이나 숨은 창에서 브라우저가 스스로 늦춘 프레임을 버거움으로 오해하지 않게 */
  probe() { this._cap = this._try = null; this._good = this._up = 0; this._ft.length = 0; }

  /** 크기는 적어만 두고 다음 그리기 직전에 바꾼다. 그린 뒤에 바꾸면 그 프레임이 지워져 검게 번쩍인다 */
  resize(w, h, force) { if (!force && w === this.w && h === this.h) return; this.w = w; this.h = h; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (this.main) this._dirty = true; else this._fit(); }
  _fit() {
    this._dirty = false; const { w, h, q } = this; let pr = Math.min(q.dpr, window.devicePixelRatio || 1); const px = w * h * pr * pr; if (px > q.pixels) pr *= Math.sqrt(q.pixels / px); pr *= this.scaleAuto; if (this.forceRatio) pr = this.forceRatio;
    const W = this.W = Math.max(64, Math.round(w * pr)), H = this.H = Math.max(64, Math.round(h * pr)); this.r.setSize(W, H, false);
    const mk = (a, b, o = {}) => new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
    this.rts?.forEach(t => { t.depthTexture?.dispose(); t.dispose(); }); const hw = W >> 1, hh = H >> 1;
    const dt = new T.DepthTexture(W, H, T.UnsignedIntType); dt.minFilter = dt.magFilter = T.NearestFilter;
    this.main = mk(W, H, { samples: q.msaa, depthBuffer: true, depthTexture: dt }); this.half = mk(hw, hh); this.dofRT = mk(hw, hh); this.comp = mk(W, H); this.ldr = mk(W, H, { type: T.UnsignedByteType });
    this.bl = []; let a = hw, b = hh; for (let i = 0; i < q.bloomLv && a > 6 && b > 6; i++) { this.bl.push([mk(a, b), mk(a, b)]); a >>= 1; b >>= 1; }
    const rw = Math.round(W * q.reflect), rh = Math.round(H * q.reflect); this.refl = mk(rw, rh, { depthBuffer: true, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true }); this.reflU.tRefl.value = this.refl.texture; this.reflU.uReflRes.value.set(rw, rh);
    this.rts = [this.main, this.half, this.dofRT, this.comp, this.ldr, this.refl, ...this.bl.flat()]; this.fxU.tDepth.value = dt; this.fxU.uRes.value.set(W, H); this.onResize?.(W, H);
  }

  _initShadow() {
    this.shCam = new T.PerspectiveCamera(124, 1, .14, 3.6); this.shCam.position.copy(LANTERN); this.shCam.up.set(0, 0, -1); this.shCam.lookAt(LANTERN.x, 0, LANTERN.z); this.shCam.updateMatrixWorld(); this.shCam.layers.set(LAYER.CAST);
    const dt = new T.DepthTexture(1024, 1024, T.UnsignedIntType); dt.minFilter = dt.magFilter = T.NearestFilter; this.shRT = new T.WebGLRenderTarget(1024, 1024, { depthTexture: dt, depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); U.tShadow.value = dt;
    U.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(this.shCam.projectionMatrix).multiply(this.shCam.matrixWorldInverse);
  }

  _shadow() {
    const r = this.r, keep = []; for (const m of this.casters) if (m.visible) { keep.push(m, m.material); m.material = m.material.userData.depth || m.material; }
    for (const l of this.lites) { l[3] = l[0].geometry; l[0].geometry = l[2]; } r.setRenderTarget(this.shRT); r.clear(true, true, false); r.render(this.scene, this.shCam); for (const l of this.lites) l[0].geometry = l[3]; for (let i = 0; i < keep.length; i += 2) keep[i].material = keep[i + 1];
  }

  _initPasses() {
    const c = this.camera; this.reflU = { tRefl: { value: null }, uReflM: { value: new T.Matrix4() }, uReflRes: { value: new T.Vector2() } }; this.fxU = { tDepth: { value: null }, uRes: { value: new T.Vector2() }, uNF: { value: new T.Vector2(c.near, c.far) } };
    this.reflCam = new T.PerspectiveCamera(); const V2 = () => ({ value: new T.Vector2() });
    this.p = {
      coc: new Pass(`uniform sampler2D tA,tDepth; uniform vec2 uPx,uNF; uniform vec4 uD; uniform float uFar; // focus, aperture*H, max, range · 초점 너머의 흐림 비율
        float cocAt(vec2 q){float z=textureLod(tDepth,q,0.).r;float d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));float q_=d-uD.x;float c=clamp(sign(q_)*max(abs(q_)-uD.w,0.)/d*uD.y,-uD.z,uD.z);return c>0.?c*uFar:c;}
        void main(){vec4 a=vec4(0.);float cm=0.,w=0.;for(int i=0;i<4;i++){vec2 q=vUv+(vec2(i&1,i>>1)-.5)*uPx;float c=cocAt(q);vec3 s=min(texture(tA,q).rgb,vec3(60.));float k=1./(1.+max(max(s.r,s.g),s.b)*.15);a.rgb+=s*k;w+=k;cm=abs(c)>abs(cm)?c:cm;}o=vec4(a.rgb/w,cm);}`,
        { tA: { value: null }, tDepth: { value: null }, uPx: V2(), uNF: this.fxU.uNF, uD: { value: new T.Vector4() }, uFar: this.uFar = { value: 1 } }),
      dof: new Pass(`uniform sampler2D tA; uniform vec2 uPx; uniform float uMax;
        void main(){vec4 c=texture(tA,vUv);float cs=abs(c.a)*.5;vec3 col=c.rgb;float tot=1.;float rad=.55,ang=ign(gl_FragCoord.xy)*6.283;float step_=uMax*.5*uMax*.5/float(TAPS)*.5;
        for(int i=0;i<TAPS;i++){ang+=2.39996323;rad=sqrt((float(i)+.7)/float(TAPS))*uMax*.5;vec4 s=textureLod(tA,vUv+vec2(cos(ang),sin(ang))*uPx*rad,0.);float ss=abs(s.a)*.5;if(s.a>c.a)ss=clamp(ss,0.,cs*2.);float m=smoothstep(rad-.75,rad+.75,ss);col+=mix(col/tot,s.rgb,m);tot+=1.;}
        o=vec4(col/tot,cs*2.);}`, { tA: { value: null }, uPx: V2(), uMax: { value: 9 } }, { TAPS: 32 }),
      comp: new Pass(`uniform sampler2D tA,tB,tDepth; uniform vec2 uNF; uniform vec4 uD; uniform float uFar; void main(){vec4 a=texture(tA,vUv);float z=textureLod(tDepth,vUv,0.).r;float d=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));float q_=d-uD.x;float c=min(max(abs(q_)-uD.w,0.)/d*uD.y,uD.z)*(q_>0.?uFar:1.);vec4 b=texture(tB,vUv);o=vec4(mix(a.rgb,b.rgb,smoothstep(.5,1.8,max(c,b.a*step(.6,c)))),1.);}`,
        { tA: { value: null }, tB: { value: null }, tDepth: { value: null }, uNF: this.fxU.uNF, uD: { value: new T.Vector4() }, uFar: this.uFar }),
      copy: new Pass(`uniform sampler2D tA; void main(){o=vec4(texture(tA,vUv).rgb,1.);}`, { tA: { value: null } }),
      down: new Pass(`uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst; vec3 t(vec2 d){vec3 c=texture(tA,vUv+d*uPx).rgb;return uFirst>.5?c/(1.+lum(c)*.06):c;}
        void main(){vec3 a=t(vec2(0))*.125+(t(vec2(-1,-1))+t(vec2(1,-1))+t(vec2(-1,1))+t(vec2(1,1)))*.125+(t(vec2(-2,0))+t(vec2(2,0))+t(vec2(0,-2))+t(vec2(0,2)))*.0625+(t(vec2(-2,-2))+t(vec2(2,-2))+t(vec2(-2,2))+t(vec2(2,2)))*.03125;o=vec4(max(a,vec3(0.)),1.);}`, { tA: { value: null }, uPx: V2(), uFirst: { value: 0 } }),
      up: new Pass(`uniform sampler2D tA,tB; uniform vec2 uPx; uniform float uMix; vec3 t(vec2 d){return texture(tA,vUv+d*uPx).rgb;} void main(){vec3 a=(t(vec2(-1,-1))+t(vec2(1,-1))+t(vec2(-1,1))+t(vec2(1,1))+2.*(t(vec2(-1,0))+t(vec2(1,0))+t(vec2(0,-1))+t(vec2(0,1)))+4.*t(vec2(0)))/16.;o=vec4(mix(texture(tB,vUv).rgb,a,uMix),1.);}`, { tA: { value: null }, tB: { value: null }, uPx: V2(), uMix: { value: .62 } }),
      final: new Pass(`uniform sampler2D tA,tBloom; uniform vec2 uRes; uniform float uExp,uBloom,uVig,uSat,uCon,uGrain,uCA,uFade,uT,uHi,uLo; uniform vec3 uTint,uLift;
        vec3 agx(vec3 c){const mat3 A=mat3(vec3(.6274,.0691,.0164),vec3(.3293,.9195,.0880),vec3(.0433,.0113,.8956)),B=mat3(vec3(1.6605,-.1246,-.0182),vec3(-.5876,1.1329,-.1006),vec3(-.0728,-.0083,1.1187));
          const mat3 I=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859)),O=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
          c=I*(A*c);c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=c*c,x4=x2*x2;c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
          c=max(c,0.);c=pow(c,vec3(uCon));float l=dot(c,vec3(.2126,.7152,.0722));c=max(l+uSat*(c-l),0.);c=O*c;c=pow(max(c,0.),vec3(2.2));return clamp(B*c,0.,1.);}
        void main(){vec2 d=vUv-.5;float r2=dot(d,d);vec2 off=d*r2*uCA*6.;vec3 c=vec3(texture(tA,vUv-off).r,texture(tA,vUv).g,texture(tA,vUv+off).b);vec3 b=texture(tBloom,vUv).rgb;c=mix(c,b,uBloom);
          float asp=uRes.x/uRes.y;float v=1.-uVig*smoothstep(.12,.95,length(d*vec2(mix(1.,asp,.45),1.))*1.35);c*=v*uExp*uTint;c=agx(c+uLift);
          float l=lum(c);c+=vec3(.05,.012,-.045)*uHi*smoothstep(.25,.9,l)+vec3(-.03,.004,.06)*uLo*(1.-smoothstep(0.,.35,l))*smoothstep(0.,.05,l);c=sat3(c);
          c=mix(12.92*c,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));float g=hash12(gl_FragCoord.xy+fract(uT)*vec2(311.,173.))-.5;float g2=hash12(gl_FragCoord.yx+fract(uT*1.7)*vec2(97.,231.))-.5;c+=(g+g2)*uGrain*(1.-.6*l)+(g-g2)/255.;c*=1.-uFade;o=vec4(sat3(c),1.);}`,
        { tA: { value: null }, tBloom: { value: null }, uRes: this.fxU.uRes, uExp: { value: 1 }, uBloom: { value: .05 }, uVig: { value: .3 }, uSat: { value: 1 }, uCon: { value: 1 }, uGrain: { value: .02 }, uCA: { value: 0 }, uFade: { value: 0 }, uT: { value: 0 }, uHi: { value: 0 }, uLo: { value: 0 }, uTint: { value: this.look.tint }, uLift: { value: this.look.lift } }),
      fxaa: new Pass(`uniform sampler2D tA; uniform vec2 uPx; float L(vec2 d){return dot(textureLod(tA,vUv+d*uPx,0.).rgb,vec3(.299,.587,.114));}
        void main(){vec3 m=texture(tA,vUv).rgb;float M=dot(m,vec3(.299,.587,.114)),nw=L(vec2(-1,-1)),ne=L(vec2(1,-1)),sw=L(vec2(-1,1)),se=L(vec2(1,1));float mn=min(M,min(min(nw,ne),min(sw,se))),mx=max(M,max(max(nw,ne),max(sw,se)));if(mx-mn<max(.045,mx*.11)){o=vec4(m,1.);return;}
        vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));float k=max((nw+ne+sw+se)*.03125,.0078125);d=clamp(d/(min(abs(d.x),abs(d.y))+k),-8.,8.);
        // 고른 하늘에 뜬 눈송이·별 같은 작은 점은 테두리가 아니니 깎지 않는다(털끝처럼 둘레가 어수선한 곳은 다듬는다)
        vec2 n=d/max(length(d),1e-4);float e1=L(n),e2=L(-n),f1=L(n*2.5),f2=L(n*-2.5),pt=smoothstep(.10,.36,(M-max(e1,e2))/(mx-mn))*(1.-smoothstep(.06,.22,(max(f1,f2)-min(min(f1,f2),mn))/(mx-mn)));d*=uPx;vec3 a=.5*(textureLod(tA,vUv+d*(1./3.-.5),0.).rgb+textureLod(tA,vUv+d*(2./3.-.5),0.).rgb);vec3 b=a*.5+.25*(textureLod(tA,vUv-d*.5,0.).rgb+textureLod(tA,vUv+d*.5,0.).rgb);float lb=dot(b,vec3(.299,.587,.114));o=vec4(mix(lb<mn||lb>mx?a:b,m,pt),1.);}`, { tA: { value: null }, uPx: V2() }),
    };
  }

  draw(pass, target) { this.fsq.material = pass.m; this.r.setRenderTarget(target); this.r.render(this.fsqScene, this.fsqCam); }

  /** y = 높이 평면에 비친 장면. three 의 Reflector 와 같은 방식(카메라를 거울 반대편으로 옮기고 근평면을 거울면에 맞춘다). */
  _reflect() {
    const y = this.reflPlane, c = this.camera, m = this.reflCam, up = new T.Vector3(0, 1, 0); if (y == null || c.position.y <= y + .01) return false;
    m.layers.mask = 0; m.layers.set(LAYER.REFLECT); if (this.reflectOutdoor) m.layers.enable(LAYER.OUTDOOR);
    const P = c.position, R = new T.Matrix4().extractRotation(c.matrixWorld); const view = new T.Vector3(P.x, 2 * y - P.y, P.z); const look = new T.Vector3(0, 0, -1).applyMatrix4(R).add(P); const tgt = new T.Vector3(look.x, 2 * y - look.y, look.z);
    const u = new T.Vector3(0, 1, 0).applyMatrix4(R).reflect(up); m.position.copy(view); m.up.copy(u); m.lookAt(tgt); m.near = c.near; m.far = c.far; m.updateMatrixWorld(); m.projectionMatrix.copy(c.projectionMatrix);
    this.reflU.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const pl = new T.Plane().setFromNormalAndCoplanarPoint(up, new T.Vector3(0, y, 0)).applyMatrix4(m.matrixWorldInverse), cp = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = m.projectionMatrix.elements, q = new T.Vector4((Math.sign(cp.x) + pm[8]) / pm[0], (Math.sign(cp.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]); cp.multiplyScalar(2 / cp.dot(q)); pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1 - .003; pm[14] = cp.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const auto = this.scene.matrixWorldAutoUpdate; this.onReflect?.(true); for (const l of this.lites) { l[3] = l[0].geometry; l[0].geometry = l[2]; } this.r.setRenderTarget(this.refl); this.r.clear(true, true, false); this.r.render(this.scene, m); for (const l of this.lites) l[0].geometry = l[3]; this.onReflect?.(false); this.scene.matrixWorldAutoUpdate = auto; return true;
  }

  render(dt) {
    if (this._dirty) this._fit(); const r = this.r, L = this.look, p = this.p, W = this.W, H = this.H, c = this.camera; r.info.reset(); this.frame++; c.updateMatrixWorld();
    this._shadow(); this._reflect();
    r.setRenderTarget(this.main); r.clear(true, true, false); r.render(this.scene, c);
    let src = this.main; const maxB = L.maxBlur * H / 1080, D = new T.Vector4(L.focus, L.aperture * H * 2.2, maxB, L.range); this.uFar.value = L.far ?? 1;
    if (L.aperture > 0 && maxB > 1) {
      p.coc.u.tA.value = this.main.texture; p.coc.u.tDepth.value = this.main.depthTexture; p.coc.u.uPx.value.set(1 / W, 1 / H); p.coc.u.uD.value.copy(D); this.draw(p.coc, this.half);
      p.dof.u.tA.value = this.half.texture; p.dof.u.uPx.value.set(2 / W, 2 / H); p.dof.u.uMax.value = maxB; this.draw(p.dof, this.dofRT);
      p.comp.u.tA.value = this.main.texture; p.comp.u.tB.value = this.dofRT.texture; p.comp.u.tDepth.value = this.main.depthTexture; p.comp.u.uD.value.copy(D); this.draw(p.comp, this.comp);
    } else { p.copy.u.tA.value = this.main.texture; this.draw(p.copy, this.comp); }
    r.setRenderTarget(this.comp); r.render(this.fx, c);
    const n = this.bl.length; let s = this.comp.texture, sw = W, sh = H; for (let i = 0; i < n; i++) { p.down.u.tA.value = s; p.down.u.uPx.value.set(1 / sw, 1 / sh); p.down.u.uFirst.value = i ? 0 : 1; this.draw(p.down, this.bl[i][0]); s = this.bl[i][0].texture; sw = this.bl[i][0].width; sh = this.bl[i][0].height; }
    for (let i = n - 2; i >= 0; i--) { const a = this.bl[i + 1][i + 1 === n - 1 ? 0 : 1]; p.up.u.tA.value = a.texture; p.up.u.uPx.value.set(1 / a.width, 1 / a.height); p.up.u.tB.value = this.bl[i][0].texture; this.draw(p.up, this.bl[i][1]); }
    const f = p.final.u; f.tA.value = this.comp.texture; f.tBloom.value = this.bl[0][1].texture; f.uExp.value = L.exposure; f.uBloom.value = L.bloom; f.uVig.value = L.vignette; f.uSat.value = L.sat; f.uCon.value = L.contrast; f.uGrain.value = L.grain; f.uCA.value = L.ca; f.uFade.value = L.fade; f.uT.value = U.uTime.value; f.uHi.value = L.warmHi; f.uLo.value = L.coolLo; this.draw(p.final, this.ldr);
    p.fxaa.u.tA.value = this.ldr.texture; p.fxaa.u.uPx.value.set(1 / W, 1 / H); this.draw(p.fxaa, null);
    if (this.auto && dt) this._adapt(dt);
  }

  /** 버거우면 내부 해상도를 낮춘다. 낮춰도 빨라지지 않으면(절전 모드의 30프레임 제한, CPU 병목) 헛수고이므로 되돌린다. */
  _adapt(dt) {
    if (document.hidden || dt > .6) return; const F = this._ft; F.push(dt); if (F.length < 70 && !(F.length >= 14 && F.reduce((a, b) => a + b) > 1)) return;
    const a = F.slice().sort((x, y) => x - y)[F.length >> 1], goal = this._cap ? this._cap * 1.12 : 1 / 48, T0 = this._try; F.length = 0; let s = this.scaleAuto;
    if (a > goal) {
      if (this._good && s > this._good + .01) { s = this._good; this._up = 9; }   // 한 번 넘친 크기로는 다시 올라가지 않는다
      else if (T0 && T0.s - s > .36 && a > T0.a * .93) { s = T0.s; this._cap = a; this._try = null; }
      else if (s > .451) { this._try = T0 || { a, s }; s *= Math.max(.70, Math.min(.95, Math.sqrt(goal / a))); }
      else if (a > 1 / 28) { this.onStruggle?.(); }
    } else { this._try = null; this._good = s; if (a < 1 / 58.5 && s < 1 && !(this._up > 3)) { s *= 1.06; this._up = (this._up || 0) + .5; } }
    s = Math.max(.45, Math.min(1, s)); if (Math.abs(s - this.scaleAuto) > .015) { this.scaleAuto = s; this.resize(this.w, this.h, true); }
  }
  /** 셰이더를 미리 컴파일해 첫 장면의 끊김을 없앤다. */
  async warm(onStep) { const r = this.r; if (r.compileAsync) { await r.compileAsync(this.scene, this.camera); onStep?.(.6); await r.compileAsync(this.fx, this.camera); } const keep = this.casters.map(m => m.material); this.casters.forEach(m => { m.material = m.material.userData.depth || m.material; }); if (r.compileAsync) await r.compileAsync(this.scene, this.shCam); this.casters.forEach((m, i) => { m.material = keep[i]; }); onStep?.(1); }
}
