// 정자·눈밭·상. Blender 에서 구운 정점 조명을 입힌 정적 메시와, 흔들리는 몇 가지(등·풍경·방석)를 만든다.
import * as T from '../../vendor/three.js';
import { lit, U } from './material.js';
import { loadTex, TEX } from './textures.js';
import { loadPak } from './pak.js';
import { LAYER } from './engine.js';
import { SEAT_R, ICE_Y, RIM_Y, LANTERN } from '../config.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
/** 눈: 달빛에 반짝이는 결정 + 속으로 스미는 푸른 빛 */
const SNOW = 'vec3 sg=floor(vP*230.); float sh_=hash12(sg.xz+sg.y*17.); float glnt=pow(sat(dot(normalize(vec3(hash12(sg.xy+3.)-.5,hash12(sg.yz+9.),hash12(sg.zx+5.)-.5)),normalize(s.V+uMoonDir))),46.)*step(.93,sh_); float fd=distance(vP,cameraPosition); s.emis+=(vec3(.75,.88,1.2)*.55*(1.-uDawn)+vec3(1.5,1.,.7)*uDawn)*glnt*smoothstep(13.,3.,fd)*2.2;';
const PAPER = 'float q_=uWarm; s.emis*=q_; ';
/** 눈밭의 또렷한 그림자: 위에서 내려다보며 따로 구운 빛 그림을 정점 조명 위에 덮는다 */
const GROUND_PARS = 'uniform sampler2D tGA,tGB; uniform vec4 uGRect; uniform vec2 uGK;', GROUND = '{ vec2 g=vec2((vP.x-uGRect.x)/(uGRect.y-uGRect.x),(vP.z-uGRect.z)/(uGRect.w-uGRect.z)), e_=abs(g-.5); float in_=smoothstep(.498,.470,max(e_.x,e_.y)); vec3 qa=texture(tGA,g).rgb,qb=texture(tGB,g).rgb; a=mix(a,qa*qa*uGK.x,in_); b=mix(b,qb*qb*uGK.y,in_); }';
/** 바람: 꼭짓점 색의 네 번째 값이 흔들리는 정도 */
const SWAY = 'float sw_=color.a*color.a; wp.x+=.030*sw_*sin(uTime*.9+wp.x*.6+wp.y*.8); wp.z+=.018*sw_*sin(uTime*1.3+wp.z*.7);';

export class World {
  constructor(stage, M) { this.stage = stage; this.eng = stage.eng; this.M = M; this.spots = {}; for (const k in M.spots || {}) this.spots[k] = Array.isArray(M.spots[k][0]) ? M.spots[k].map(p => V(...p)) : V(...M.spots[k]); this.mats = {}; this.sway = []; this.cushions = []; }
  async load(u) {
    const M = this.M, e = this.eng, tex = {}, get = (n, o) => (tex[n] ||= loadTex(u(n + '.webp'), { ...o, name: n })); const jobs = [], T_ = {}; for (const [n, m] of Object.entries(M.mats)) for (const k of m.t) { if (m.src) continue; const f = `${n}_${k}`; jobs.push(get(f, { srgb: k === 'col' || k === 'emit', repeat: !m.clamp, scale: m.keep ? Math.max(TEX.scale, .5) : TEX.scale }).then(t => { T_[f] = t; })); }
    if (!M.ground) console.warn('눈밭의 그림자 그림이 없습니다 (manifest.ground)'); const paks = Promise.all(M.scene.map(n => loadPak(u(n)))); const gl = M.ground ? ['a', 'b'].map(k => get('gar_ground_l' + k, { repeat: false, scale: 1 })) : []; const env = get('env', { repeat: true, repeatY: false, mips: false, aniso: false, scale: 1 }); await Promise.all(jobs); const E = await env; U.tEnv.value = E; U.uEnvScale.value = M.env.scale; M.env.w.forEach((c, i) => U.uShW.value[i].set(...c)); M.env.c.forEach((c, i) => U.uShC.value[i].set(...c)); U.uLm.value.set(...M.lm); this.tex = T_; if (gl.length) { const G = M.ground, r = G.rect; this.ground = { bakedLight: GROUND, fragPars: GROUND_PARS, uniforms: { tGA: { value: await gl[0] }, tGB: { value: await gl[1] }, uGRect: { value: new T.Vector4(r[0], r[1], -r[3], -r[2]) }, uGK: { value: new T.Vector2(G.A, G.B) } } }; }
    for (const pak of await paks) for (const o of pak) this._mesh(o); this._button();
  }
  _maps(n) { const m = this.M.mats[n], r = {}; for (const k of m.t) r[k] = this.tex[`${m.src || n}_${k}`]; return r; }
  material(n) {
    if (this.mats[n]) return this.mats[n]; const m = this.M.mats[n], fx = this.stage.table; if (!m) { console.warn('재질 없음', n); return this.mats[n] = lit({ name: n, color: [1, 0, 1] }); } const maps = this._maps(n); let r;
    if (n === 'tab_rim') r = fx.rim(maps, m); else if (n === 'tab_cloth') r = fx.cloth(maps, m); else if (n === 'gar_ice') r = this._ice(maps, m);
    else { const dyn = m.dyn, snow = /snow|gar_ground/.test(n), o = { name: n, baked: !dyn, dynShadow: !!m.sh, maps, color: m.color, rough: m.rough, metal: m.metal, nrm: m.nrm, coat: m.coat || 0, coatRough: m.coatRough, sheen: m.sheen || 0, vc: m.vc ? 'tint' : undefined, side: m.double ? T.DoubleSide : T.FrontSide, surf: (snow ? SNOW : '') + (maps.emit || m.emit ? PAPER : '') + (m.alpha ? 's.alpha=sat((s.alpha-.42)/max(fwidth(s.alpha),1e-3)+.5); if(s.alpha<.02)discard;' : ''), emis: maps.emit || m.emit ? (maps.emit ? [1, 1, 1] : m.emitCol || [1, 1, 1]).map(c => c * (m.emit || 1)) : undefined, trans: m.trans || 0, cast: !!dyn, discard: m.alpha ? 'if(texture(tCol,uv).a<.42)discard;' : '', a2c: !!m.alpha }; if (!m.t.includes('col')) o.color = m.color; if (m.vc && /^gar_/.test(n)) o.vertWorld = SWAY; if (n === 'gar_snow' && this.ground) Object.assign(o, this.ground); r = lit(o); }
    return this.mats[n] = r;
  }
  _ice(maps, m) {
    const R = this.eng.reflU, G = this.ground; return lit({ name: 'gar_ice', baked: true, bakedLight: G?.bakedLight, maps: { nrm: maps.nrm }, color: [.012, .022, .034], rough: .10, metal: 0, nrm: .5, uniforms: { ...R, ...G?.uniforms, tMask: { value: maps.mask }, uOnIce: this.uIce = { value: 0 } }, fragPars: (G?.fragPars || '') + 'uniform sampler2D tMask,tRefl; uniform mat4 uReflM; uniform float uOnIce;',
      surf: `vec3 mk=texture(tMask,uv).rgb; float sn=smoothstep(.30,.62,mk.r+.20*(vfbm(vP.xz*7.)-.5)); s.albedo=mix(mix(s.albedo,vec3(.16,.24,.31),mk.g*.75+mk.b*.30),vec3(.80,.86,.93),sn); s.rough=mix(.05+.30*mk.b+.22*mk.g,.85,sn); s.specOcc=mix(.10,1.,sn); ${SNOW.replace('glnt*smooth', 'glnt*sn*smooth')}`,
      post: 'if(uOnIce>.5){ vec4 q=uReflM*vec4(vP,1.); vec2 ru=q.xy/q.w+(s.N.xz-gN.xz)*vec2(.05,.10); float nv=max(dot(gN,s.V),0.); float f=.04+.96*pow(1.-nv,5.); vec3 rf=textureLod(tRefl,ru,1.+5.*s.rough).rgb; col=mix(col,rf*.96,f*(1.-sn)*(1.-mk.b*.45)); }' });
  }
  _mesh(o) {
    if (!this.M.mats[o.mat]) { console.warn('재질 없음', o.mat); return; }
    const e = this.eng, m = new T.Mesh(o.geometry, this.material(o.mat)), n = o.name; m.name = n; if (o.mat !== 'gar_ice' && (/^gar_/.test(o.mat) || /far/.test(n))) m.layers.enable(LAYER.OUTDOOR); const g = this.M.nodes?.[n];
    if (/cushion/.test(n)) { for (let i = 1; i < 4; i++) { const c = i === 1 ? m : new T.Mesh(o.geometry, m.material); (this.cushions[i] ||= new T.Group()).add(c); c.layers.enable(LAYER.CAST); e.casters.push(c); if (!this.cushions[i].parent) e.scene.add(this.cushions[i]); } return; }
    const layers = q => { if (/^(tab_|pav_)/.test(o.mat) && !/^tab_(rim|cloth)$/.test(o.mat)) q.layers.enable(LAYER.REFLECT); if (/lantern|glow/.test(n)) q.layers.enable(LAYER.REFLECT); if (q !== m) q.layers.mask = m.layers.mask; };
    if (g) { const base = n.split('.')[0]; layers(m); (g.at || [g.pivot]).forEach((p, i) => { const q = i ? new T.Mesh(o.geometry, m.material) : m, k = base + i; layers(q); let v = (this.pivots ||= {})[k]; if (!v) { v = this.pivots[k] = new T.Group(); v.position.set(...p); if (/bell/.test(base)) v.rotation.y = i * 1.3; e.scene.add(v); if (g.kind !== 'still') this.sway.push({ g: v, kind: g.kind || 'lantern', ph: Math.random() * 6 }); } v.add(q); }); this.meshes = (this.meshes || []).concat(m); return; }
    layers(m); e.scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix(); if (o.lite) e.lite(m, o.geometry, o.lite); this.meshes = (this.meshes || []).concat(m);
  }
  _button() { // 딜러 표식: 옥으로 깎은 고리
    const g = new T.LatheGeometry([[.0065, 0], [.021, 0], [.0235, .0016], [.0240, .0040], [.0225, .0062], [.0175, .0070], [.0150, .0060], [.0100, .0060], [.0080, .0070], [.0065, .0060], [.0065, 0]].map(p => new T.Vector2(...p)), 56); const m = lit({ name: 'button', color: [.56, .84, .66], rough: .22, coat: .9, coatRough: .06, trans: .8, side: T.DoubleSide, surf: 's.albedo*=.7+.7*vfbm(vP.xz*70.+vP.y*90.); s.emis+=vec3(.02,.055,.03)*uWarm;' }); const b = this.button = new T.Mesh(g, m); b.scale.setScalar(1.42); b.position.set(0, -5, 0); b.layers.enable(LAYER.CAST); b.layers.enable(LAYER.REFLECT); this.eng.casters.push(b); this.eng.scene.add(b);
  }
  cushion(i, deg) { const c = this.cushions[i]; if (!c) return; const a = deg * Math.PI / 180; c.position.set(Math.cos(a) * SEAT_R, 0, -Math.sin(a) * SEAT_R); c.rotation.y = Math.atan2(-c.position.x, -c.position.z); }
  update(t) {
    for (const s of this.sway) { if (s.kind === 'bell') { s.g.rotation.x = Math.sin(t * 1.9 + s.ph) * .07 + Math.sin(t * 3.1 + s.ph) * .03; s.g.rotation.z = Math.sin(t * 1.5 + s.ph * 2) * .08; } else { s.g.rotation.x = Math.sin(t * .83 + s.ph) * .012; s.g.rotation.z = Math.sin(t * .71 + s.ph * 1.7) * .016; } }
    const e = this.eng, out = e.camera.position.z > 5.2; e.reflPlane = out ? ICE_Y : RIM_Y; e.reflectOutdoor = out; if (this.uIce) this.uIce.value = out ? 1 : 0; U.uLantPos.value.set(LANTERN.x + Math.sin(t * .71) * .004, LANTERN.y, LANTERN.z + Math.sin(t * .83) * .003);
  }
}
