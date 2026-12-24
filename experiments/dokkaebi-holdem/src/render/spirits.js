// 도깨비 셋: 빈 옷 + 떠 있는 탈 + 목깃에서 솟는 혼불. 표정은 탈의 각도로, 속내는 불꽃으로 드러난다.
import * as T from '../../vendor/three.js';
import { lit, U } from './material.js';
import { SpiritFire } from './fire.js';
import { LAYER } from './engine.js';
import { FIRE_COLORS, SEAT_R } from '../config.js';

export const KEYS = ['', 'yangban', 'gaksi', 'beom'];
const PIVOT = new T.Vector3(0, .88, -.02);
/** 갓의 자리: 머리 좌표에서 모자통 밑동의 한가운데, 앞으로 6도 숙었다 (pipeline/characters.py 의 hz·hy) */
const HAT = new T.Matrix4().makeRotationX(6 * Math.PI / 180).setPosition(0, .384, .002);
const spring = (o, k, tgt, dt, f = 5) => { const w = f, d = tgt - o[k]; const v = o['v_' + k] = (o['v_' + k] || 0) + (d * w * w - (o['v_' + k] || 0) * 2 * w * .82) * dt; o[k] += v * dt; };

// 옷: 숨·흔들림·기울임·어깨 돌리기·소매 들기·무너짐·소멸(가장자리가 타는 듯한 사라짐)
const BODY_V = /* glsl */`uniform vec4 uPose; /* x 옆기울, y 앞기울, z 숨, w 팔 */ uniform vec2 uFall; uniform float uPh, uTw; out vec3 vL;
uniform vec4 uNest, uBrim; uniform vec3 uNestN, uBrimN; /* 떨어진 탈의 뒷면과 갓 챙: 한가운데(xyz)와 바라보는 쪽. w 는 얼마나 떨어졌는가 */
/* 무너진 옷더미의 높이: 방석을 덮은 주름, 탈이 눕는 자리는 탈 뒷면에 꼭 맞고 갓 챙 밑으로는 솟지 않는다. L 은 겹의 두께 */
float heap(vec2 w, float L, out float val){ float e=max(abs(w.x),abs(w.y))/.47; e*=e*e; float b=.096*max(0.,1.-e*e)+.012;
 float a=vnoise(w*6.5+uPh*3.1), r=1.-abs(2.*vnoise(w*10.+uPh*5.7+a*1.6)-1.), f=max((a-.5)*.07+r*r*.040+(vnoise(w*26.+uPh)-.5)*.010+.018,0.);
 vec2 d=w-uNest.xz; float l=length(d), u=(1.-smoothstep(.12,.25,l))*uNest.w; val=smoothstep(0.,.055,f)*mix(1.,smoothstep(.09,.24,l),uNest.w);
 float h=mix(b+f,clamp(uNest.y-dot(uNestN.xz,d)/max(uNestN.y,.4)-.012-L*.88,b-.03-L*.5,.30),u);
 if(uBrim.w>0.){ vec2 q=w-uBrim.xz; float g=uBrim.y-dot(uBrimN.xz,q)/max(uBrimN.y,.4)-.010-L*.5; h=mix(h,min(h,g),(1.-smoothstep(.34,.42,length(q)))*uBrim.w); } return h; }`;
/** lay: 무너졌을 때 겹의 두께. 위에 있던 천일수록 안쪽·위쪽에 접혀 쌓여 겹끼리 뚫고 나오지 않는다 */
const BODY_M = (sway, lay = .055) => /* glsl */`vL=position; float hh=sat(p.y/.85); float sw=${sway}; float t=uTime; vec3 q0=p;
 float br=uPose.z; p.xz*=1.+.021*br*smoothstep(.25,.62,p.y)*(1.-smoothstep(.70,.82,p.y)); p.y+=.008*br*smoothstep(.4,.8,p.y);
 p.x+=uPose.x*hh*hh; p.z+=uPose.y*hh*hh; float w1=sin(t*1.3+uPh+q0.y*7.+q0.x*3.)*.6+sin(t*2.1+uPh*2.+q0.x*9.)*.4; p.z+=sw*w1*.0065; p.x+=sw*sin(t*1.05+uPh+q0.z*6.)*.005; p.y+=sw*uPose.w*.105*smoothstep(-.05,.35,q0.z); p.z+=sw*uPose.w*.085*smoothstep(-.05,.35,q0.z);
 { float tw=uTw*smoothstep(.12,.80,q0.y), ct=cos(tw), st=sin(tw); mat2 R=mat2(ct,-st,st,ct); p.xz=R*p.xz; n.xz=R*n.xz; }
 if(uFall.x>0.){ float lag=sat(uFall.x*1.7-(1.-hh)*.45), k=lag*lag*(3.-2.*lag), s=1.06-.47*p.y, val, v1; vec2 w=p.xz*s, dy=-.47*p.xz; const float E=.012, L=${lay.toFixed(3)};
  float h0=heap(w,L,val), hx=(heap(w+vec2(E,0.),L,v1)-h0)/E, hz=(heap(w+vec2(0.,E),L,v1)-h0)/E; vec3 Jx=vec3(s,hx*s,0.), Jz=vec3(0.,hz*s,s), Jy=vec3(dy.x,hx*dy.x+hz*dy.y+L,dy.y);
  vec3 m=n.x*cross(Jy,Jz)+n.y*cross(Jz,Jx)+n.z*cross(Jx,Jy); p=mix(p,vec3(w.x,h0+L*p.y,w.y),k); n=normalize(mix(n,normalize(m),k)); vC.r*=mix(1.,.40+.60*val,k); vC.b=mix(vC.b,1.-val,k*.6); }`;
/** 갓끈과 댕기: 매단 점(y0, z0) 아래는 고개를 따라 돌지 않고 제 무게로 늘어진다. x0 이 있으면 그보다 바깥쪽 가닥만 */
const HANG = (y0, z0, x0 = 0) => /* glsl */`{ float k=smoothstep(${y0.toFixed(3)},${(y0 - .13).toFixed(3)},p.y)${x0 ? `*smoothstep(${(x0 - .03).toFixed(3)},${x0.toFixed(3)},abs(p.x))` : ''}; if(k>0.){ float a=uHang.x*k, b=uHang.y*k, ca=cos(a), sa=sin(a), cb=cos(b), sb=sin(b); vec3 o=vec3(${x0 ? `sign(p.x)*${x0.toFixed(3)}` : '0.'},${y0.toFixed(3)},${z0.toFixed(3)}), d=p-o; mat2 X=mat2(ca,sa,-sa,ca), Z=mat2(cb,sb,-sb,cb); d.yz=X*d.yz; d.xy=Z*d.xy; p=o+d; n.yz=X*n.yz; n.xy=Z*n.xy; } }`;
const DIS_F = /* glsl */`uniform vec2 uFall; uniform vec3 uFireC; in vec3 vL;`;
const DIS_FN = /* glsl */`float disField(vec3 q){return vfbm(q.xy*9.+q.z*7.)*.75+vfbm(q.zx*23.+q.y*17.)*.25;}`;
const DIS_S = /* glsl */`if(uFall.y>0.){ float f=disField(vL)*.72+.28*sat(vL.y*1.1), b=uFall.y*1.10-.05; float e=f-b; if(e<0.)discard; s.albedo*=mix(1.,.04,smoothstep(.10,.01,e)); s.emis+=mix(uFireC*3.,vec3(2.5)+uFireC*8.,smoothstep(.03,0.,e))*smoothstep(.045,0.,e); }`;

export class Spirit {
  /** pak: char_<key>.pak 의 메시 목록, tex(name,{srgb}) → Texture */
  constructor(eng, seat, pak, tex) {
    this.eng = eng; this.seat = seat; this.key = KEYS[seat]; this.color = FIRE_COLORS[seat]; this.root = new T.Group(); this.head = new T.Group(); this.head.position.copy(PIVOT); this.root.add(this.head); this.hat = seat === 2 ? null : new T.Group(); if (this.hat) this.root.add(this.hat); eng.scene.add(this.root);
    const C = this.C = { uPose: { value: new T.Vector4() }, uFall: { value: new T.Vector2() }, uNest: { value: new T.Vector4(0, 0, 0, 0) }, uNestN: { value: new T.Vector3(0, 1, 0) }, uBrim: { value: new T.Vector4(0, 0, 0, 0) }, uBrimN: { value: new T.Vector3(0, 1, 0) }, uPh: { value: seat * 2.1 }, uTw: { value: 0 }, uHang: { value: new T.Vector2() }, uFireC: { value: new T.Vector3(...this.color) }, uEye: { value: 1 } }; const col = n => tex(n + '_col', { srgb: true }), dat = n => tex(n);
    const own = { 'FIRE_W(i)': `(i==${seat}?.32:1.)`, FIRE_WRAP: '0.02' };
    const F = (name, o, sway = 'vC.g') => lit({ name, vcol: true, defines: own, uniforms: C, vertPars: BODY_V, vertMain: BODY_M(sway, o.lay), fragPars: DIS_F + DIS_FN, side: T.DoubleSide, discardPars: DIS_F + DIS_FN, discard: 'if(uFall.y>0.&&disField(vL)*.72+.28*sat(vL.y*1.1)<uFall.y*1.10-.05)discard;', ...o, surf: `${o.ao === false ? '' : 's.ao*=vC.r;'} ${o.cav || ''} ${o.surf || ''} ${DIS_S}` });
    const H = (name, o) => lit({ name, vcol: true, uniforms: C, vertPars: 'uniform vec2 uFall, uHang; out vec3 vL;', vertMain: 'vL=position+vec3(0.,.88,0.);' + (o.hang ? HANG(...o.hang) : ''), fragPars: DIS_F + DIS_FN + 'uniform float uEye;', ...o, surf: `${o.ao === false ? '' : 's.ao*=vC.r;'} ${o.surf || ''} ${DIS_S}` });
    const m3 = n => ({ col: col(n), nrm: dat(n + '_nrm'), orm: dat(n + '_orm') });
    // 천은 안쪽에서 비치는 혼불을 조금 통과시킨다
    const cav = 's.albedo*=mix(vec3(1.),s.albedo*.55+.20,vC.b);';   // 주름 골(vC.b): 옷감 제 빛깔로 짙어진다
    const inner = k => `s.emis+=uFireC*s.albedo*${k}*exp(-max(0.,.80-vL.y)*9.)*smoothstep(.17,.05,length(vL.xz-vec2(0.,-.01)))*(gl_FrontFacing?.6:2.2);`;
    const mats = {
      chr_ivory: () => F('chr_ivory', { maps: m3('chr_ivory'), cav, sheen: .35, sheenCol: [1, .95, .86], trans: .10, nrm: .35, surf: inner(1.6) }), chr_crimson: () => F('chr_crimson', { maps: m3('chr_crimson'), cav, sheen: .30, sheenCol: [1, .35, .28], trans: .08, surf: inner(1.6) }), chr_white: () => F('chr_white', { maps: m3('chr_white'), cav: 's.albedo*=1.-.93*vC.b;', sheen: .12, trans: .12, surf: inner(1.2) }), chr_quilt: () => F('chr_quilt', { defines: { 'FIRE_W(i)': `(i==${seat}?.25:1.)`, FIRE_WRAP: '.16', STAR_LIGHT: '.55' }, maps: m3('chr_quilt'), cav, sheen: .55, sheenCol: [.36, .50, 1], nrm: 1.2, surf: '' + inner(1.2) }), chr_saekdong: () => F('chr_saekdong', { maps: m3('chr_saekdong'), cav, sheen: .16, sheenCol: [1, .8, .7], trans: .08 }),
      chr_orn: () => F('chr_orn', { maps: { col: col('chr_orn'), orm: dat('chr_orn_orm') }, coat: .35, coatRough: .10 }), chr_fur: () => F('chr_fur', { defines: { FIRE_WRAP: '.1', NO_FLIP: 1, 'FIRE_W(i)': `(i==${seat}?.34*s.specOcc:1.)` }, surf: 's.specOcc=mix(1.,.12,smoothstep(.115,.205,length(vL.xz*vec2(.91,1.02)-vec2(0.,-.02))));', ao: false, vc: 'tint', rough: .72, sheen: .45, sheenCol: [.8, .62, .46], trans: .10, lay: .10 }, '.35'),
    };
    const headMats = {
      chr_orn: () => H('chr_orn_h', { hang: [null, [.03, .11], [.10, -.05, .20]][seat], maps: { col: col('chr_orn'), orm: dat('chr_orn_orm') }, coat: .35, coatRough: .10, side: T.DoubleSide }), chr_bamboo: () => H('chr_bamboo', { defines: { 'FIRE_W(i)': `(i==${seat}?.34:1.)` }, maps: m3('chr_bamboo'), side: T.DoubleSide, surf: 'if(!gl_FrontFacing||s.Ng.y<0.)s.albedo*=.55;' }), chr_hair: () => H('chr_hair', { color: [.0042, .0034, .0032], rough: .36, surf: 'float hs=vnoise(vec2(uv.x*150.,uv.y*2.));s.rough=.28+.25*hs;s.albedo*=.7+hs;s.specOcc=.8;' }), chr_snow: () => H('chr_snow', { color: [.70, .80, .95], rough: .78, trans: .3, surf: 's.albedo*=.9+.2*vnoise(vL.xz*90.);' }), chr_fur: () => H('chr_mane', { defines: { NO_FLIP: 1, 'FIRE_W(i)': `(i==${seat}?.55:1.)` }, ao: false, vc: 'tint', rough: .70, sheen: .4, sheenCol: [1, .75, .5], trans: .10, side: T.DoubleSide }),
      chr_white: () => H('chr_white_h', { maps: m3('chr_white'), side: T.DoubleSide }), chr_crimson: () => H('chr_crimson_h', { hang: seat === 2 ? [.10, -.05, .20] : null, maps: m3('chr_crimson'), side: T.DoubleSide }),
      chr_horsehair: () => H('chr_horsehair', { defines: { 'FIRE_W(i)': `(i==${seat}?.05:1.)` }, maps: { col: col('chr_horsehair'), nrm: dat('chr_horsehair_nrm') }, rough: .42, ao: false, side: T.DoubleSide, transparent: true, depthWrite: true, cast: true, surf: 's.albedo=vec3(.010,.009,.010); s.alpha=1.-pow(max(1.-s.alpha,0.),1./clamp(abs(dot(gN,s.V)),.30,1.)); s.specOcc=.22;s.F0*=.5;s.alpha=max(s.alpha,mix(.60,.93,smoothstep(1.268,1.285,vL.y)));', discard: 'if(texture(tCol,uv).a<.42+.35*ign(gl_FragCoord.xy))discard;' }),
      ['mask_' + this.key]: () => H('mask', { defines: { FACE_FILL: ['', '2.0', '.25', '.9'][seat] }, maps: { col: tex('mask_' + this.key + '_col', { srgb: true }), nrm: dat('mask_' + this.key + '_nrm'), orm: dat('mask_' + this.key + '_orm') }, ormNoMetal: true, metal: 0, coat: .42, coatRough: .20, side: T.DoubleSide, surf: `float hole=orm.b; if(!gl_FrontFacing){ s.albedo=vec3(.10,.055,.03); s.emis+=uFireC*.55*smoothstep(.12,.45,abs(dot(s.Ng,s.V))); } s.emis+=(uFireC*1.05+uFireC*uFireC*.5)*hole*hole*uEye*(.55+.45*vnoise(vL.xy*38.+vec2(0.,-uTime*1.3))); s.coat*=1.-hole;` }),
    };
    const cache = {}, get = (set, n, tag) => cache[tag + n] || (cache[tag + n] = (set[n] || (() => { console.warn('재질 없음', n); return F('x', { color: [1, 0, 1] }); }))());
    this.meshes = []; for (const o of pak) { const inHead = /_(hat|mask|mane)/.test(o.name), m = new T.Mesh(o.geometry, get(inHead ? headMats : mats, o.mat, inHead ? 'h' : 'b')); m.name = o.name; m.frustumCulled = false; m.layers.enable(LAYER.CAST); m.layers.enable(LAYER.REFLECT); (this.hat && /_hat/.test(o.name) ? this.hat : inHead ? this.head : this.root).add(m); eng.casters.push(m); this.meshes.push(m); if (o.lite) eng.lite(m, o.geometry, o.lite, inHead && o.mat !== 'chr_fur'); if (o.mat === 'chr_horsehair') m.renderOrder = 3; if (/_mask$/.test(o.name)) this.maskMesh = m; if (seat !== 2 && !inHead && o.mat === 'chr_white') (this.lining ||= []).push(m); }
    this.fire = new SpiritFire(eng, { color: this.color, seed: seat * 3.1 + .7, half: [.27, seat === 1 ? .56 : .47, .27], intensity: 1.8, veil: seat === 1 });
    // 목표값(연출이 바꾸는 값)과 현재값
    this.want = { pitch: 0, yaw: 0, roll: 0, leanX: 0, leanZ: 0, arm: 0, power: 1, flare: 0, calm: 0, still: 0, gutter: 0, eye: 1, lift: 0 }; this.st = { ...this.want, tw: 0 }; this.gaze = new T.Vector3(0, .5, 0); this.fall = 0; this.dissolve = 0; this.alive = true; this.light = 1; this.talk = 0; this.nod = 0; this.shake = 0; this.headDrop = 0; this.hatOff = 0; this.camYaw = 0; this._hq = new T.Quaternion(); this._hr2 = new T.Quaternion(); this._hz = new T.Vector3(0, 0, 1); this._hp = new T.Vector3(); this._hc = seat === 1 ? new T.Vector3(0, .385, 0) : new T.Vector3(0, .40, -.02);
  }
  /** cam: 카메라 자리. 고개를 아무리 돌려도 탈이 옆모습만 남지 않게 한다 */
  place(deg, cam) { const a = deg * Math.PI / 180; this.root.position.set(Math.cos(a) * SEAT_R, 0, -Math.sin(a) * SEAT_R); this.root.rotation.y = Math.atan2(-this.root.position.x, -this.root.position.z); this.root.updateMatrixWorld(); this.pos = this.root.position; if (cam) { const c = this.root.worldToLocal(cam.clone()); this.camYaw = Math.atan2(c.x, c.z); } }
  /** 상대 월드 위치(이름표·말풍선용) */
  anchor(y = 1.42, out = new T.Vector3()) { return out.set(0, y, 0).applyMatrix4(this.root.matrixWorld); }
  /** still: 얼어붙은 듯 멎는 불, gutter: 꺼질 듯 까물거리는 불, eye: 눈구멍의 밝기. 말하지 않으면 풀린다 */
  setTell({ pitch, flare, calm, power, lean, roll, still = 0, gutter = 0, eye = 1 } = {}) { const w = this.want; w.still = still; w.gutter = gutter; w.eye = eye; if (pitch != null) w.pitch = pitch; if (flare != null) w.flare = flare; if (calm != null) w.calm = calm; if (power != null) w.power = power; if (lean != null) w.leanZ = lean; if (roll != null) w.roll = roll; }
  update(t, dt) {
    const s = this.st, w = this.want, ph = this.seat * 2.1; dt = Math.min(dt, .05); for (const k of ['pitch', 'roll', 'leanX', 'leanZ', 'arm', 'lift']) spring(s, k, w[k], dt, k === 'arm' ? 7 : 5); for (const k of ['power', 'flare', 'calm', 'still', 'gutter', 'eye']) s[k] += (w[k] - s[k]) * Math.min(1, dt * 4);
    // 시선: 바라볼 점을 로컬로 바꿔 요/피치
    const g = this.root.worldToLocal(this._g ? this._g.copy(this.gaze) : (this._g = this.gaze.clone())); const yaw = Math.max(-.95, Math.min(.95, Math.atan2(g.x, Math.max(g.z, .05)))), pit = Math.max(-.42, Math.min(.30, Math.atan2(g.y - 1.10, Math.hypot(g.x, g.z)) * .75)); const to = yaw * .80; spring(s, 'yaw', Math.max(this.camYaw - .73, Math.min(this.camYaw + .73, to)), dt, 4.2); spring(s, 'tw', this.fall > 0 ? 0 : to * .36, dt, 2.3); s.gp = s.gp ?? pit; s.gp += (pit - s.gp) * Math.min(1, dt * 4);
    const br = Math.sin(t * 1.25 + ph) * .5 + .5; const bob = Math.sin(t * .92 + ph * 1.7) * .0075 + Math.sin(t * 1.7 + ph) * .003; const nod = this.nod > 0 ? Math.sin((1 - this.nod) * Math.PI * 4) * .10 * this.nod : 0, shk = this.shake > 0 ? Math.sin((1 - this.shake) * Math.PI * 7) * .16 * this.shake : 0; this.nod = Math.max(0, this.nod - dt * 1.25); this.shake = Math.max(0, this.shake - dt * 1.1); const tk = this.talk > 0 ? (Math.sin(t * 17) * .5 + Math.sin(t * 11.3 + 1)) * .020 * Math.min(1, this.talk * 3) : 0; this.talk = Math.max(0, this.talk - dt);
    // 혼불 위에 뜬 탈: 몸의 기울임을 따라가되 조금 늦게
    const h = this.head; h.position.set(PIVOT.x + s.leanX * 1.08, PIVOT.y + bob + s.lift - this.headDrop, PIVOT.z + s.leanZ * 1.08 - this.headDrop * .05); h.rotation.order = 'YXZ'; const vy = s.v_yaw || 0, up = Math.max(this.hat ? -.20 : -.32, Math.min(.60, s.pitch + s.gp)) - Math.min(.055, Math.abs(vy) * .035); h.rotation.set(-up + nod + tk - this.headDrop * .92, s.yaw + shk + Math.sin(t * .43 + ph) * .025, s.roll + Math.sin(t * .61 + ph * 2) * .018);
    // 갓과 삿갓은 탈과 함께 떠 있다가, 불이 꺼지면 옆으로 벗겨져 나가 곁에 떨어진다(탈을 뚫고 지나가지 않게 먼저 옆으로, 나중에 아래로)
    if (this.hat) { const H = this.hat, k = this.hatOff, q = H.quaternion.setFromEuler(h.rotation), c = this._hc, p = H.position.copy(c).applyQuaternion(q).add(h.position); if (k > 0) { const sd = this.seat === 1 ? -1 : 1, e = this._he || (this._he = new T.Euler(.10, .5 * sd, -.16 * sd)); const hk = 1 - (1 - k) ** 2.6, b = Math.sin(Math.PI * k), x = .40 * sd, y = .115, z = .26; p.set(p.x + (x - p.x) * hk + .20 * sd * b, p.y + (y - p.y) * k * k + .20 * b, p.z + (z - p.z) * hk); q.slerp(this._hq.setFromEuler(e), k); q.premultiply(this._hr2.setFromAxisAngle(this._hz, -.55 * sd * b)); } p.sub(this._hp.copy(c).applyQuaternion(q)); }
    // 늘어진 끈: 고개를 따라가지 않으려다 조금 흔들린다
    { const w0 = 6.2, sw = (k, tgt) => { const v = s['v_' + k] = (s['v_' + k] || 0) + ((tgt - (s[k] || 0)) * w0 * w0 - (s['v_' + k] || 0) * 2 * w0 * .24) * dt; return s[k] = (s[k] || 0) + v * dt; }; const free = 1 - Math.min(1, this.headDrop * 1.4); this.C.uHang.value.set((sw('hx', h.rotation.x * .22) - h.rotation.x) * free, (sw('hz', h.rotation.z * .3 - vy * .05) - h.rotation.z) * free); }
    // 소매 안감은 옷이 납작해지면 겉감을 뚫고 나오므로 반쯤 무너졌을 때 거둔다
    if (this.lining) for (const m of this.lining) m.visible = this.fall < .5;
    const u = this.C; u.uTw.value = s.tw; u.uPose.value.set(s.leanX, s.leanZ, br, s.arm); u.uFall.value.set(this.fall, this.dissolve); if (this.fall > 0) { h.updateMatrix(); u.uNestN.value.set(0, 0, 1).applyQuaternion(h.quaternion); const q = this._nq || (this._nq = new T.Vector3()); q.set(0, .224, .060).applyMatrix4(h.matrix); const k = Math.max(0, Math.min(1, (this.headDrop - .45) / .40)); u.uNest.value.set(q.x, q.y, q.z, k * k * (3 - 2 * k)); if (this.seat === 1) { const H = this.hat; q.copy(this._hc).applyQuaternion(H.quaternion).add(H.position); u.uBrim.value.set(q.x, q.y, q.z, this.hatOff ** 3); u.uBrimN.value.set(0, 1, 0).applyQuaternion(H.quaternion); } } const f = this.fire, dip = s.gutter > .01 ? Math.max(0, Math.min(1, .55 * Math.sin(t * 5.3 + ph) * Math.sin(t * 2.1 + 1) + .55 * Math.sin(t * 11.7) * Math.sin(t * 3.9 + ph) + .42)) : 0, burn = 1 - s.gutter * (.22 + .62 * dip); f.power = s.power * this.light * burn; f.uniforms.uFlare.value = s.flare; f.uniforms.uCalm.value = s.calm; u.uEye.value = s.eye * f.flicker * this.light * Math.min(1, s.power) * (.4 + .6 * burn) * (1 + 1.1 * s.flare);
    const tall = f.mesh.scale.y = 1 + .30 * s.flare; f.mesh.position.copy(h.position).add((this._o || (this._o = new T.Vector3())).set(0, (this.seat === 1 ? .52 : .43) + f.h.y * (tall - 1), -.015)).applyMatrix4(this.root.matrixWorld); f.uniforms.uLean.value.set(Math.sin(t * .7 + ph) * .03 - s.leanX * .3 - vy * .05, 0, -.04 - s.leanZ * .3).applyAxisAngle(new T.Vector3(0, 1, 0), this.root.rotation.y); const fy = this.root.rotation.y + h.rotation.y; f.uniforms.uFace.value.set(Math.sin(fy), Math.cos(fy)); if (this.seat === 1) { h.updateMatrix(); f.uniforms.uHat.value.multiplyMatrices(this.root.matrixWorld, h.matrix).multiply(HAT).invert(); } f.update(dt, s.still);
    const L = this.light * s.power * burn * f.flicker * (1 + s.flare * .55); U.uFirePos.value[this.seat].set(0, .985 - this.headDrop, .015).applyMatrix4(this.root.matrixWorld); U.uFireCol.value[this.seat].set(...this.color).multiplyScalar(1.15 * L);
  }
}
