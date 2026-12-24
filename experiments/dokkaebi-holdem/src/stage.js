// 무대: 정자·눈밭·상·도깨비·불·눈을 한데 세우고, 시간에 따라 움직인다. 규칙은 모른다(연출 감독이 부린다).
import * as T from '../vendor/three.js';
import { Engine, LAYER } from './render/engine.js';
import { U } from './render/material.js';
import { loadTex, TEX } from './render/textures.js';
import { loadPak } from './render/pak.js';
import { Spirit, KEYS } from './render/spirits.js';
import { Flamelets, Sparks } from './render/fire.js';
import { Constellation } from './render/constellation.js';
import { Sky, Snow, Glows, Dust, Smoke } from './render/air.js';
import { Cards } from './render/cards.js';
import { Coins } from './render/coins.js';
import { TableFx } from './render/table.js';
import { World } from './render/world.js';
import { Leaves } from './render/leaves.js';
import { Clock, Ease, lerp, clamp } from './core/time.js';
import { makeLayout } from './core/layout.js';
import { Rig } from './core/rig.js';
import { LANTERN, EAVE_LANTERNS, CANDLES, FIRE_COLORS, TABLE_Y, RIM_Y, ICE_Y, azel, b2t, CARD_H } from './config.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const WARM = 1.62;   // 등불의 밝기: 굽기 때의 몇 배로 켤까
const MOONS = [[9, 5.2], [1.5, 6.6], [-6.5, 7.8], [-13, 7.6], [-19, 6.0]];   // 경마다 서쪽(왼쪽)으로 기우는 달

export class Stage {
  constructor(canvas, { tier = 'high', reduced = false, url }) {
    this.eng = new Engine(canvas, tier); this.clock = new Clock(); this.reduced = reduced; this.url = url; this.layout = makeLayout(canvas.clientWidth / Math.max(1, canvas.clientHeight)); this.spirits = []; this.playing = false; this.t = 0; this.drama = 0; this.handLift = 0; this.wisps = new Set(); this.rig = new Rig(this); this.warm = 1; this.warmTo = 1; this.dim = 1; this._flash = 0; this._pa = 0; this._ph = .06; this.potAside = false; this.lookX = 0;
  }
  async load(manifest, step) {
    const e = this.eng, u = this.url, M = manifest, tex = {}; const load = (n, o = {}) => (tex[n] ||= loadTex(u(n + '.webp'), { ...o, name: n }));
    // 도깨비 옷감·탈
    const spiritTex = {}; const want = (n, o) => { spiritTex[n] ||= load(n, { ...o, scale: TEX.scale }); return n; }; for (const n of M.chars) want(n, { srgb: /_col$/.test(n) });
    const paks = Promise.all([1, 2, 3].map(i => loadPak(u(`char_${KEYS[i]}.bin`))));
    const cards = Promise.all([...'shdc'].flatMap(s => [load(`sheet_${s}`, { srgb: true, repeat: false, scale: Math.max(TEX.scale, .71) }), load(`sheet_${s}_foil`, { repeat: false })]).concat([load('back', { srgb: true, repeat: false }), load('back_foil', { repeat: false }), load('back_nrm', { repeat: false })]));
    const coin = Promise.all([loadPak(u('coin.bin')), load('coin_nrm'), load('coin_mask')]);
    const pano = Promise.all(['pano_moon', 'pano_dawn'].map(n => load(n, { srgb: true, repeat: false, aniso: false })).concat([load('pano_alpha', { repeat: false, aniso: false }), load('moon', { srgb: true, repeat: false }), load('clouds', { repeat: true, repeatY: false }), load('pano_fx', { repeat: false, mips: false, aniso: false })]));
    this.table = new TableFx(e); this.world = new World(this, M); await Promise.all([this.world.load(u), paks, cards, coin, pano, ...Object.values(spiritTex)]); step?.(.9);
    const T_ = {}; for (const k in spiritTex) T_[k] = await spiritTex[k]; const pk = await paks; for (let i = 1; i < 4; i++) this.spirits[i] = new Spirit(e, i, pk[i - 1], n => T_[n] || (console.warn('텍스처 없음', n), null));
    const c = await cards; this.cards = new Cards(e, { sheets: { s: c[0], h: c[2], d: c[4], c: c[6] }, foils: { s: c[1], h: c[3], d: c[5], c: c[7] }, back: c[8], backFoil: c[9], backNrm: c[10] }); const k = await coin; this.coins = new Coins(e, k[0][0].geometry, { nrm: k[1], mask: k[2] });
    const p = await pano; this.sky = new Sky(e, { panoM: p[0], panoD: p[1], panoA: p[2], moon: p[3], clouds: p[4], panoF: p[5] });
    this.snow = new Snow(e, e.q.snow); this.flames = new Flamelets(e, 64); this.sparks = new Sparks(e); this.constel = new Constellation(e); this.glows = new Glows(e, 48); this.dust = new Dust(e); this.smoke = new Smoke(e, { strength: .5 }); this.leaves = new Leaves(e);
    this._lights(); this._deck(); e.reflPlane = RIM_Y; this.relayout(); step?.(1);
  }
  _lights() {
    const g = this.glows; this.gMain = g.add({ pos: LANTERN.clone(), size: .95, alpha: .46, warm: true }); for (const p of EAVE_LANTERNS) g.add({ pos: p.clone(), size: .62, alpha: .30, warm: true }); const s = this.world.spots; if (s.stone) g.add({ pos: s.stone, size: .55, alpha: .34, warm: true });
    this.candles = CANDLES.map(([x, y], i) => { const p = s.candles?.[i] || b2t(x, y, .757); g.add({ pos: p.clone().add(V(0, .02, 0)), size: .24, alpha: .42, warm: true }); return this.flames.add({ pos: p, size: .052, color: [1.9, 1.02, .40], alpha: 1.1, candle: true, seed: i * 3.3 }); });
    // 거울 속에서만 보이는 불꽃
    const mat = c => new T.RawShaderMaterial({ glslVersion: T.GLSL3, name: 'reflFire', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { uTime: U.uTime, uC: { value: V(...c) }, uP: { value: 1 } }, vertexShader: 'precision highp float; in vec3 position; in vec2 uv; uniform mat4 modelViewMatrix,projectionMatrix; out vec2 q; void main(){q=uv*2.-1.; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy; gl_Position=projectionMatrix*v;}', fragmentShader: 'precision highp float; in vec2 q; out vec4 o; uniform float uTime,uP; uniform vec3 uC; void main(){float h=q.y*.5+.5; float w=.62*sqrt(max(1.-h,0.))*smoothstep(0.,.18,h)+.02; float x=q.x+sin(h*7.-uTime*5.)*.14*h; float a=exp(-x*x/(w*w)*2.6)*smoothstep(0.,.12,h)*pow(max(1.-h,0.),.7); o=vec4((uC*2.4+vec3(.8)*a*a)*a*uP*1.5,0.);}' });
    this.reflFires = [1, 2, 3].map(i => { const m = new T.Mesh(new T.PlaneGeometry(.52, .92), mat(FIRE_COLORS[i])); m.layers.set(LAYER.REFLECT); m.frustumCulled = false; this.eng.scene.add(m); return m; });
  }
  _deck() { // 남은 패 더미
    this.deck = []; for (let i = 0; i < 9; i++) { const c = this.cards.spawn(null); c.role = 'deck'; c.k = i; this.deck.push(c); }
  }
  relayout() {
    const e = this.eng; this.layout = makeLayout(e.w / Math.max(1, e.h)); const L = this.layout; for (let i = 1; i < 4; i++) { this.spirits[i].place(L.ang[i], L.cam.pos); this.world.cushion(i, L.ang[i]); }
    // 세로 화면에서는 큰 등불을 한 뼘 올려, 등불 술이 연화의 불에 닿지 않게 한다
    const pl = this.world.pivots?.pav_lantern_main0; if (pl) pl.position.y = (pl.userData.y ??= pl.position.y) + (L.port ? .19 : 0);
    this.deck.forEach((c, i) => { c.mesh.position.copy(L.deck.pos).add(V(Math.sin(i * 2.3) * .0016, .0012 + i * .0021, Math.cos(i * 1.7) * .0014)); c.mesh.quaternion.setFromAxisAngle(V(0, 1, 0), Math.sin(i * 5.1) * .035).multiply(L.deck.q); }); if (this.btn) this.moveButton(this.btnSeat, this.clock, 0); this.constel.hide(); if (!this.walking) this.rig.cut(this.rig.name); this.onLayout?.();
  }
  resize(w, h) { const a0 = this.layout.aspect; this.eng.resize(w, h); if (this.deck && Math.abs(w / h - a0) > .01) this.relayout(); }
  // ── 이름표 자리 ──
  labelAt(i) { const L = this.layout, s = this.spirits[i], side = L.labelSide[i], p = s.anchor(L.port ? 1.06 : 1.10); const cam = this.eng.camera, r = this._lr || (this._lr = V(0, 0, 0)); r.set(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize(); if (side) p.addScaledVector(r, side * (L.port ? .24 : .35)); else p.y += .34; p.y += L.labelY[i]; return { pos: p, side }; }
  sayAt(i) { const L = this.layout; return this.spirits[i].anchor(L.port ? 1.62 : 1.56); }
  /** 머리의 화면 오른쪽(+)·왼쪽(-)으로 d 미터 떨어진 곳 */
  headSide(i, d) { const r = this._hr || (this._hr = V(0, 0, 0)); r.set(1, 0, 0).applyQuaternion(this.eng.camera.quaternion).setY(0).normalize(); return this.spirits[i].anchor(1.25).addScaledVector(r, d); }
  /** 열어 보인 두 장의 윗변 가운데 */
  showTopAt(i) { return [0, 1].map(k => { const h = this.layout.show(i, k); return V(0, CARD_H / 2 * h.s, 0).applyQuaternion(h.q).add(h.pos); }); }
  chestAt(i) { return this.spirits[i].anchor(.62); }
  /** 탈의 한가운데(d: 위로 더한 높이) */
  faceAt(i, d = 0) { const h = this.spirits[i].head.position; return this.spirits[i].anchor(h.y + .22 + d); }
  betLabelAt(i) { const L = this.layout, p = L.bet(i).clone(); p.y += .012; if (L.port) return i === 0 ? p.add(V(.15, 0, .0)) : p.add(V([0, -.135, 0, .135][i], 0, i === 2 ? -.125 : -.075)); return p.add([V(.135, 0, .012), V(-.185, 0, -.02), V(.13, .065, -.01), V(.17, 0, -.02)][i]); }
  /** 판돈: 엽전이 모이기 전에는 상 한가운데(가로 화면), 모인 뒤에는 더미 옆 */
  potLabelAt() { const L = this.layout, p = L.pot.clone().add(V((L.port ? 1 : -1) * this._ph, 0, L.port ? .004 : -.01)); return p.lerp(L.port ? V(0, TABLE_Y, .06) : V(0, TABLE_Y, .01), 1 - this._pa); }

  /** 들고 있는 내 패의 윗변: 판돈 이름표가 이보다 아래로 내려오지 않는다 */
  handTops() { const out = []; for (const c of this.cards.live) if (c.owner === 0 && c.role === 'hole' && !c.shown) { c.mesh.updateMatrixWorld(); out.push(V(0, CARD_H / 2, 0).applyMatrix4(c.mesh.matrixWorld)); } return out; }

  // ── 연출 감독이 부르는 것들 ──
  moveButton(seat, clock, dur = .7) { const b = this.btn ||= this.world.button, id = this._bm = (this._bm || 0) + 1; this.btnSeat = seat; if (!b) return; const p = this.layout.button(seat), a = b.position.clone(); if (!dur) { b.position.copy(p); return; } clock.to(dur, (k, t) => { if (this._bm !== id) return; b.position.lerpVectors(a, p, k); b.position.y += .10 * 4 * t * (1 - t); b.rotation.y = k * 6.283; }, { ease: Ease.io3 }); }
  setHour(h) { this.table.setHour(h, this.clock); }
/** 달을 하늘에서 옮긴다(방위·고도, 도) */
  moonTo(az, el, dur = 3.2) { const u = this.sky.u.uMoonV.value, a = u.clone(), b = azel(az, el), id = this._mt = (this._mt || 0) + 1; if (!dur) { u.copy(b); return; } this.clock.to(dur, k => { if (id === this._mt) u.lerpVectors(a, b, k).normalize(); }); }
  setWatch(i) { const m = MOONS[i] || MOONS[4]; if (this._w !== i) this.moonTo(...m, this._w == null && !i ? 0 : 3.2); this._w = i; }
  setDrama(v) { const a = this.drama, w = this.warmTo, u = U.uAllIn.value; this.clock.to(v ? 1.0 : 1.5, k => { this.drama = lerp(a, v, k); U.uAllIn.value = lerp(u, v, k); this.warmTo = lerp(w, 1 - (this.layout.port ? .48 : .62) * v, k); }); for (let i = 1; i < 4; i++) { const s = this.spirits[i]; if (s.alive && v >= 1) s.want.power = 1.25; } }
  shake(a) { this.rig.shake(a); }
  sparkle(p, col, n = 12) { this.sparks.burst(p, n, col, { speed: .16, up: .22, life: 1.1, size: .0030, spread: .10, gain: 4.5 }); }
  flash(p, col, k = 1) { U.uFirePos.value[0].copy(p); this._fc = col; this._flash = Math.max(this._flash, k); }
  /** 도깨비불이 카드를 나른다 */
  carry(card, color, size = .042) { const f = this.flames.add({ pos: card.mesh.position.clone(), size, color: color.map(c => c * 1.15), alpha: 0, seed: Math.random() * 40 }); const w = { card, f, a: 1, id: card.mesh.uuid + (card.life = (card.life || 0) + 1), life: card.life }; this.wisps.add(w); return w; }
  drop(w) { if (w) w.a = 0; }
  focusHand(on) { this.handTo = on ? 1 : 0; }
  /** 장죽 한 모금: 빨아들일 때 연기가 잦아들고, 내쉴 때 한 줄기 길게 오른다 */
  puff() { const u = this.smoke.u.uS, v = .5; this.clock.to(.7, k => { u.value = v * (1 - .75 * k); }).then(() => this.clock.to(.5, k => { u.value = v * (.25 + 2.5 * k); })).then(() => this.clock.to(2.6, k => { u.value = v * (2.75 - 1.75 * k); })); }
  /** 빈손이 된 도깨비: 불이 꺼지고, 옷이 무너지고, 갓이 미끄러지고, 탈이 뒤로 떨어져 하늘을 본다. onLand: 탈이 바닥에 닿는 순간 */
  async collapse(i, clock, onLand) {
    const s = this.spirits[i]; s.want.power = 1; const p = s.anchor(1.0); this.sparks.burst(p, 90, s.color, { speed: .5, up: .7, life: 2.0, size: .0042, spread: .24, gain: 7 }); this.flash(p, s.color, 1.6); await clock.to(.5, k => { s.light = 1 + k * .8; }, { ease: Ease.out }); clock.to(1.25, k => { s.light = 1.8 * (1 - k); }, { ease: Ease.out }); s.want.pitch = .12; s.want.arm = 0; await clock.wait(.25); let hit = false; const p1 = () => { hit = true; this.sparks.burst(s.anchor(.20), 46, [.7, .74, .85], { speed: .40, up: .20, life: 1.5, size: .0036, spread: .4, gain: 1.2, rise: .05 }); this.sparks.burst(s.anchor(.26), 12, s.color, { speed: .3, up: .3, life: 1.3, size: .0036, spread: .1, gain: 4 }); this.shake(.40); onLand?.(); };
    clock.to(1.15, k => { s.fall = k; }, { ease: t => t ** 2.4 }); clock.to(.85, k => { s.hatOff = k; }, { ease: Ease.io, delay: .30 }); await clock.to(.95, (k, t) => { s.headDrop = k * .87; if (t >= .72 && !hit) p1(); }, { ease: t => { const b = t < .72 ? (t / .72) ** 2 : 1 - .10 * Math.sin((t - .72) / .28 * Math.PI); return b; }, delay: .2 }); s.alive = false; await clock.wait(.5);
  }
  /** 밤의 끝: 새벽이 오거나, 셋이 사라지거나, 내가 빈손이 되거나 */
  async ending(e, dir) {
    const c = this.clock, a = dir.audio, live = [1, 2, 3].filter(i => this.spirits[i].alive); dir.hud.cine(true); a.setScene?.(e.reason === 'busted' ? 'lose' : e.won ? 'win' : 'dawn');
    if (e.reason === 'busted') { this.rig.go('loss', 3); await c.to(3.2, k => { this.warmTo = 1 - .9 * k; }); live.forEach(i => { this.spirits[i].setTell({ pitch: .32, flare: .8, power: 1.2 }); this.spirits[i].nod = 1; }); dir.say(live[0], 'win', 1); await c.wait(2.4); return; }
    this.rig.go('dawn', 5); if (e.reason === 'dawn') { a.play('rooster', { gain: 1 }); await c.wait(1.1); live.forEach((i, k) => { this.spirits[i].gaze.set(8, 1.6, -3); this.spirits[i].setTell({ pitch: .05, flare: 0, calm: .8, power: .8 }); }); dir.say(live[(Math.random() * live.length) | 0], 'dawn', 1); }
    const sun = c.to(9, k => { U.uDawn.value = k; U.uSunDir.value.copy(azel(46, 4.2 + 4.8 * Math.min(1, k * 1.05))); this.warmTo = 1 - .62 * k; this.sky.u.uClear.value = 1 - k; }, { ease: Ease.sine }); await c.wait(4.2);
    await Promise.all(live.map(async (i, n) => { await c.wait(n * .7); const s = this.spirits[i]; a.play('flameOut', { gain: .7 }); let last = 0; c.to(2.4, k => { s.light = 1 - k; }); await c.to(3.0, (k, t) => { s.dissolve = k; if (t - last > .03 && t < .85) { last = t; const p = s.anchor(.15 + (1 - t) * 1.0); this.sparks.burst(p, 12, s.color, { speed: .16, up: .5, life: 2.4, size: .0034, spread: .5, gain: 5, rise: .35 }); } }, { ease: Ease.io }); s.alive = false; }));
    this.rig.go('daybreak', 3.4);   // 모두 떠난 자리: 초점이 먼 산으로 넘어간다
    // 도깨비의 엽전은 낙엽이 된다. 이긴 밤에는 내 앞의 돈만 남아 반짝인다
    const keep = new Set(e.won ? dir.piles.bank0?.coins || [] : []), coins = this.coins.items.filter(q => !keep.has(q)); if (keep.size) c.wait(1.2).then(() => this.sparkle(this.layout.bank(0).add(V(0, .06, 0)), [1, .74, .32], 60)); coins.forEach((q, i) => { c.wait(i * .008).then(() => { this.leaves.add(q.pos, q.v); c.to(.35, k => { q.s = 1 - k; }).then(() => this.coins.free(q)); }); }); this.leaves.start(); c.wait(1.5).then(() => this.leaves.gust(this.eng.camera, 34)); await c.wait(5.6); await sun;
  }
  /** 첫 화면: 연못 건너에서 본 월하정. 달은 솔숲과 지붕 사이에 건다 */
  titleView() { this.rig.cut('title'); const tall = this.layout.aspect < 1.02; this.moonTo(tall ? 9 : -12.4, tall ? 20 : 13.5, 0); this.warm = this.warmTo = 1; }
  /** 화면을 어둡게 했다가 연다 */
  fade(v, dur) { const L = this.eng.look, a = L.fade; return this.clock.to(dur, k => { L.fade = lerp(a, v, k); }); }
  resetNight() { this.constel.hide(); this.potAside = false; this.moonTo(...MOONS[0], this.rig.name === 'title' ? 6.5 : 0); this._w = 0; U.uDawn.value = 0; U.uAllIn.value = 0; this.warm = this.warmTo = 1; this.drama = 0; this.sky.u.uClear.value = 1; for (let i = 1; i < 4; i++) { const s = this.spirits[i]; s.fall = s.dissolve = s.headDrop = s.hatOff = 0; s.alive = true; s.setTell({ pitch: 0, flare: 0, calm: 0, power: 1, lean: 0, roll: 0 }); s.want.lift = 0; if (s.light < 1) { const a = s.light; this.clock.to(1.6, k => { if (s.alive) s.light = a + (1 - a) * k; }); } } this.leaves.clear(); for (const c of this.coins.items.slice()) this.coins.free(c); for (const c of [...this.cards.live]) if (c.role !== 'deck') this.cards.free(c); }

  /** 이어서 칠 때: 이미 빈손이 된 도깨비 자리에는 빈 옷만 놓여 있다 */
  gone(i) { const s = this.spirits[i]; s.fall = s.hatOff = 1; s.headDrop = .87; s.light = 0; s.alive = false; s.want.pitch = .12; s.want.arm = 0; s.gaze.set(0, 1.1, 1.5); }

  // ── 매 프레임 ──
  update(dt) {
    const e = this.eng, g = this.clock.tick(dt); this.t += dt; this._pa += ((this.potAside ? 1 : 0) - this._pa) * Math.min(1, dt * 5); this._ph += ((this.potHalf || .06) - this._ph) * Math.min(1, dt * 5); const t = this.t; U.uTime.value = t; const fl = 1 + .035 * Math.sin(t * 9.1) * Math.sin(t * 3.7) + .022 * Math.sin(t * 23.7) + .015 * Math.sin(t * 1.3); this.warm += (this.warmTo - this.warm) * Math.min(1, dt * 5); U.uWarm.value = this.warm * fl * WARM;
    this._flash = Math.max(0, this._flash - dt * 1.6); U.uFireCol.value[0].set(...(this._fc || [1, .7, .3])).multiplyScalar(this._flash * .9);
    this.rig.update(t, dt); for (let i = 1; i < 4; i++) { const s = this.spirits[i]; s.update(t, dt); const m = this.reflFires[i - 1]; m.position.copy(s.fire.mesh.position); m.visible = s.fire.mesh.visible; m.material.uniforms.uP.value = s.fire.power * s.fire.flicker; }
    // 카드를 받치는 혼불
    for (const w of this.wisps) { const c = w.card, on = w.a > 0 && c.mesh.visible && c.life === w.life && !(c.u.uBurnV.value > .02); w.f.alpha += ((on ? .95 : 0) - w.f.alpha) * Math.min(1, dt * (on ? 5 : 9)); const p = c.mesh.position; w.f.pos.x += (p.x - w.f.pos.x) * Math.min(1, dt * 16); w.f.pos.z += (p.z - w.f.pos.z) * Math.min(1, dt * 16); w.f.pos.y += (p.y - .102 * c.mesh.scale.x - w.f.pos.y) * Math.min(1, dt * 16); if (!on && w.f.alpha < .01) { this.flames.remove(w.f); this.wisps.delete(w); } }
    const b = this.spirits[3]; if (b.fall < .02 && b.dissolve < .02) { this.smoke.mesh.visible = true; this.smoke.u.uO.value.copy(this.world.spots.pipe).applyMatrix4(b.head.matrixWorld); } else this.smoke.mesh.visible = false;
    this.world.update(t, dt); this._piles(); this.table.update(dt); this.coins.update(); this.leaves.update(t, dt); this.flames.update(); this.sparks.update(); this.glows.update(); this.snow.update(e.camera);
    const L = e.look, d = this.drama, q = U.uDawn.value, z = clamp((e.camera.position.z - 3) / 5, 0, 1), o = z * z * (3 - 2 * z);   // o: 정자 밖에서 볼수록 1
    L.exposure = lerp(lerp(1.34, 1.56, d), 1.5, o) * lerp(1, 1.08, q); L.vignette = lerp(lerp(.38, .54, d), .32, o) * lerp(1, .5, q); L.bloom = lerp(.055, .075, d); L.contrast = lerp(1.215 + .02 * d, 1.11, o) - .05 * q; return g;
  }
  /** 엽전 더미마다 둘레의 비단에 그늘을 드리운다 */
  _piles() {
    const P = this.table.u.uPile.value; let n = 0; for (const k in this.piles || {}) { if (n > 8) break; let x = 0, z = 0, m = 0; const C = this.piles[k].coins, low = c => c.pos.y < TABLE_Y + .16 && c.s > .5; for (const c of C) if (low(c)) { x += c.pos.x; z += c.pos.z; m++; } if (!m) continue; x /= m; z /= m; let r = 0; for (const c of C) if (low(c)) r = Math.max(r, Math.hypot(c.pos.x - x, c.pos.z - z)); P[n++].set(x, z, r + .030, .52 * Math.min(1, m / 4)); }
    for (; n < 9; n++) P[n].w = 0;
  }
  render(dt) { this.eng.render(dt); }
}
