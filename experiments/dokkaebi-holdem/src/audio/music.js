// 음악 지휘자: 악보의 가락을 장면·긴장·밤의 깊이에 맞춰 엮는다.
// 메기고 받는 짜임, 두세 판에 한 번 찾아오는 침묵, 같은 가락의 조금씩 다른 손놀림으로 오래 들어도 물리지 않게 한다.
import { makeRng, clamp, lerp, smooth } from './dsp.js';
import * as S from './score.js';
import { gestures, pluckJob, breaths, stringOf } from './hand.js';
import { PLUCK_PRE } from './strings.js';
import { daegeum, ajaeng } from './winds.js';
import { hz, midi } from './score.js';

const LEAD = { str: 3.2, dae: 6.0, aj: 6.0, perc: 1.8, cue: .8, fn: .2 }; // 몇 초 앞서 굽고 예약하는가

export class Music {
  constructor(au) {
    this.au = au; this.r = makeRng(au.seed + 7); this.tension = 0; this.night = 0; this.take = null; this.bag = new Map(); this.lv = 1; // 여린 장면은 손은 여리게 두고 소리만 조금 가까이 당긴다
  }

  // ───────────── 장면 전환 ─────────────

  start(scene, delay = .25) {
    const c = this.au.ctx, t = c.currentTime, old = this.take;
    if (old) { // 앞 장면은 울림을 남기고 물러난다
      const f = { allin: .30, win: .35, lose: .45, title: .9, table: .8, dawn: 1.1 }[scene] || .6;
      old.alive = false; old.q.length = 0; for (const k in old.g) old.g[k].gain.setTargetAtTime(0, t, f);
      const kill = () => { for (const k in old.g) try { old.g[k].disconnect(); } catch (_) { /* 이미 끊김 */ } for (const s of old.src) try { s.stop(); } catch (_) { /* 이미 멈춤 */ } old.src.clear(); };
      if (this.au.offline) this.au._later(t + f * 7, kill); else setTimeout(kill, f * 7000);
    }
    const g = {}; for (const k of ['gaya', 'geo', 'dae', 'perc']) { g[k] = c.createGain(); g[k].gain.value = 1; g[k].connect(this.au.bus[k]); }
    this.lv = { title: 1.15, allin: 1.36, lose: 1.45, dawn: .95, win: .74 }[scene] || 1;
    this.take = { scene, alive: true, g, q: [], src: new Set(), str: new Map(), head: t + delay, gen: this[scene] ? this[scene]() : this.table() };
    this.setTension(this.tension);
  }

  setTension(x) {
    this.tension = x; const k = this.take; if (!k) return;
    // 북소리는 다음 장단을 기다리지 않고 바로 긴장을 따라간다
    const v = k.scene === 'table' ? lerp(.62, 1, smooth(.1, .8, x)) : 1; if (Math.abs(v - (k.pv ?? 9)) < .012) return; k.pv = v; // 프레임마다 불러도 괜찮게
    const p = k.g.perc.gain, t = this.au.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, .8);
  }

  tick(now) {
    const k = this.take; if (!k) return;
    for (let i = 0; k.head < now + 7 && i < 8; i++) {
      this.T = k.head; const r = k.gen.next(); if (r.done) { k.head = Infinity; break; }
      k.head += r.value; k.q.sort((a, b) => a.t - b.t);
    }
    while (k.q.length) { // 때가 가까운 것부터 굽는다
      let j = -1; for (let i = 0; i < k.q.length && k.q[i].t < now + 8; i++) if (k.q[i].t - LEAD[k.q[i].type] < now) { j = i; break; }
      if (j < 0) break; this._stage(k, k.q.splice(j, 1)[0], now);
    }
  }

  put(t, e) { e.t = t; this.take.q.push(e); }

  // ───────────── 굽고 예약하기 ─────────────

  _stage(k, e, now) {
    const au = this.au, wait = e.t - now, pri = wait < 1.2 ? 0 : 1;
    if (e.type === 'fn') { e.fn(e.t); return; }
    if (e.type === 'cue') { if (e.name === 'heartbeat' && e.t < au.surge) e.gain *= 1.3; au._cue(e.name, e.t, e); return; }
    if (e.type === 'perc') { au._perc(e.name, e.v, (b) => this._voice(k, b, e.t, { bus: 'perc', gain: e.gain, pan: e.pan, rate: e.rate || 1 })); return; }
    if (e.type === 'str') {
      const j = pluckJob(e.inst, e.g, this.r.int(2));
      au._note(j.key, pri, j.gen, (b) => this._voice(k, b, e.t - PLUCK_PRE, { bus: e.inst === 'geo' ? 'geo' : 'gaya', gain: e.gain, pan: e.pan, string: stringOf(e.g.n, e.inst) }), wait);
      return;
    }
    if (e.type === 'dae') au._note(null, pri, (sr) => daegeum(sr, e.opt), (b) => this._voice(k, b, e.t, { bus: 'dae', gain: e.gain, pan: e.pan }), wait);
    if (e.type === 'aj') au._note(e.key, pri, (sr) => ajaeng(sr, e.opt), (b) => this._voice(k, b, e.t, { bus: 'geo', gain: e.gain, pan: e.pan }), wait);
  }

  _voice(k, buf, t, o) {
    const c = this.au.ctx, now = c.currentTime; if (!k.alive) return;
    if (t < now) { if (now - t > .09) return; t = now; }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; if (o.rate && o.rate !== 1) s.playbackRate.value = o.rate; g.gain.value = o.gain ?? 1; s.connect(g);
    let end = g; if (o.pan && c.createStereoPanner) { end = c.createStereoPanner(); end.pan.value = o.pan; g.connect(end); } end.connect(k.g[o.bus]);
    s.start(t); k.src.add(s); s.onended = () => { k.src.delete(s); try { end.disconnect(); g.disconnect(); s.disconnect(); } catch (_) { /* 이미 끊김 */ } };
    if (o.string) { // 같은 줄을 다시 뜯으면 앞 울림은 손끝에 막힌다
      const L = k.str.get(o.string) || []; k.str.set(o.string, L);
      const choke = (v, at) => { v.g.gain.setTargetAtTime(0, Math.max(now, at - .002), .009); try { v.s.stop(at + .12); } catch (_) { /* 이미 멈춤 */ } };
      let prev = null, next = null; for (const v of L) { if (v.t <= t && (!prev || v.t > prev.t)) prev = v; if (v.t > t && (!next || v.t < next.t)) next = v; }
      const me = { t, s, g }; if (prev) choke(prev, t); if (next) choke(me, next.t);
      L.push(me); if (L.length > 6) L.splice(0, L.length - 6);
    }
  }

  // ───────────── 손 ─────────────

  /** 되풀이를 피해 하나 고르기 */
  pick(key, arr) {
    let b = this.bag.get(key); if (!b || !b.left.length) { const last = b && b.last; b = { left: arr.map((_, i) => i), last }; if (arr.length > 1 && last !== undefined) b.left = b.left.filter((i) => i !== last); this.bag.set(key, b); }
    const i = b.left.splice(this.r.int(b.left.length), 1)[0]; b.last = i; return arr[i];
  }

  /** 같은 가락도 매번 조금 다르게: 꾸밈을 바꾸거나 곁음을 덜어 낸다 */
  vary(N, amt = .3) {
    const r = this.r, out = []; out.beats = N.beats;
    N.forEach((q, i) => {
      const p = { ...q }, prev = out[out.length - 1];
      if (i && i < N.length - 1 && q.d <= .5 && !q.orn && r() < amt * .35 && prev && Math.abs(prev.b + prev.d - q.b) < .01) { prev.d += q.d; return; }
      if (q.d >= 2 && !/[VtkcrV]/.test(q.orn)) p.orn = r() < amt ? q.orn.replace('v', '') + (r() < .5 ? 'j' : 'v') : q.orn || 'v';
      if (q.d >= 1 && !/[opr]/.test(q.orn) && r() < amt * .28) p.orn += midi(q.n) > 58 ? (r() < .6 ? 'o' : 'p') : 'p';
      out.push(p);
    });
    return out;
  }

  /** 가락을 뜯는다 */
  lead(N, T, spb, o = {}) {
    const r = this.r, vel = o.vel ?? .66, inst = o.inst || 'gaya', hum = o.hum ?? .010, geo = inst === 'geo'; let i = 0;
    for (const q of N) {
      const pos = q.b / N.beats, arch = .08 * Math.sin(Math.PI * clamp(pos * 1.08)), reg = geo ? 0 : (midi(q.n) - 64) * .0055, last = ++i === N.length;
      const v = clamp(vel + q.v + arch + reg + (r() - .5) * .08 - (last ? .04 : 0), .2, 1.08), t = T + q.b * spb + (o.rub || 0) * Math.sin(Math.PI * pos) * spb + (r() - .5) * 2 * hum;
      for (const g of gestures(q, q.d * spb, v, inst, r)) this.put(t + g.dt * (o.quick || 1), { type: 'str', inst, g, gain: (o.gain ?? 1) * this.lv, pan: o.pan ?? (geo ? .20 : -.16) });
    }
  }
  /** 거문고 낮은 줄 */
  low(N, T, spb, o = {}) { this.lead(N, T, spb, { inst: 'geo', vel: .62, hum: .008, ...o }); }
  /** 대금 한 가락 */
  sing(N, T, spb, o = {}) { for (const b of breaths(N, spb, o.vel ?? .52, this.r.int(1e6))) this.put(T + b.at * spb + (this.r() - .5) * .03, { type: 'dae', opt: b.opt, gain: (o.gain ?? 1) * .34 * this.lv, pan: o.pan ?? .10 }); }
  /** 장구 한 장단 */
  beat(pat, T, spb, o = {}) {
    const r = this.r, g0 = o.gain ?? .6, hum = o.hum ?? .006, P = (name, v, t, gain, pan) => this.put(t, { type: 'perc', name, v, gain: gain * g0 * this.lv, pan, rate: 1 + (r() - .5) * .02 });
    [...pat].forEach((c, i) => {
      if (c === '.') return; const t = T + i * spb + (r() - .5) * 2 * hum, a = .88 + .22 * r();
      if (c === 'O') { P('kung', 0, t, a, -.14); P('deok', 1, t + .003, a * .62, .20); }
      else if (c === 'K') P('kung', 1, t, a * .92, -.14); else if (c === 'k') P('kung', 2 + r.int(2), t, a * .62, -.14);
      else if (c === 'T') P('deok', r.int(2), t, a * .72, .20); else if (c === 't') P('deok', 2 + r.int(2), t, a * .46, .20);
      else if (c === 'g') { P('deok', 3, t - .072, a * .34, .20); P('deok', 1, t, a * .66, .20); }
      else if (c === 'r') P('roll', r.int(2), t, a * .50, .20); else if (c === 'R') P('rim', r.int(3), t, a * .5, .05);
      else if (c === 'B') P('bukM', r.int(2), t, a, 0);
    });
  }
  /** 아쟁의 긴 활 하나. 들머리 없이 차올랐다 스러진다. slide 면 반음 위에서 꺾어 내려앉는다 */
  bow(n, T, dur, o = {}) {
    const v = this.r.int(2), d = Math.round(dur * 2) / 2, sl = o.slide ? 96 : 0, at = d * .42;
    this.put(T, { type: 'aj', key: ['aj', n, d, sl, v].join('|'), gain: o.gain ?? .30, pan: o.pan ?? .06, opt: { f: hz(n), dur: d, seed: 6100 + v * 37 + midi(n), press: .5 + .12 * v, vib: o.vib ?? 16, bend: sl ? (t) => sl * (1 - smooth(at, at + .28, t)) : undefined } });
  }

  // ───────────── 첫 화면: 진양조 ─────────────

  *title() {
    const B = S.TITLE, J = S.JANGDAN.jinyang, r = this.r; let n = 0;
    yield 1.0;
    for (;;) {
      const s = 1.42 + .10 * r(), T = this.T, u = 6 * s, form = n === 0 ? 'solo' : this.pick('tf', ['duo', 'dae', 'solo', 'air']);
      const low = (i, v = .60) => this.low(this.pick('tl', B.low), T + i * u, s, { vel: v });
      if (form === 'air') { // 숨 고르기: 바람과 풍경에 자리를 내준다
        low(0, .52); this.lead(this.vary(this.pick('th', B.hae), .4), T + u, s, { vel: .50, rub: .05, hum: .02 }); yield 3 * u; n++; continue;
      }
      low(0); if (form === 'duo' || r() < .5) low(2, .54); if (form !== 'dae') low(1, .44); if (r() < .6) low(3, .48);
      if (form === 'dae') {
        this.sing(this.pick('td', B.daeKi), T, s, { vel: .46 }); this.lead(this.vary(this.pick('tg', B.gyeong)), T + u, s, { vel: .54, rub: .05, hum: .02 });
        this.lead(this.vary(this.pick('tk', B.gyeol)), T + 2 * u, s, { vel: .60, rub: .05, hum: .02 }); this.sing(this.pick('te', B.daeHae), T + 3 * u, s, { vel: .44 });
      } else {
        this.lead(this.vary(this.pick('ti', B.ki)), T, s, { vel: .60, rub: .05, hum: .02 }); this.lead(this.vary(this.pick('tg', B.gyeong)), T + u, s, { vel: .57, rub: .05, hum: .02 });
        this.lead(this.vary(this.pick('tk', B.gyeol)), T + 2 * u, s, { vel: .65, rub: .05, hum: .02 }); this.lead(this.vary(this.pick('th', B.hae)), T + 3 * u, s, { vel: .54, rub: .07, hum: .02 });
        if (form === 'duo') { for (let i = 0; i < 4; i++) this.beat(J[i], T + i * u, s, { gain: .34, hum: .012 }); if (r() < .7) this.sing(this.pick('te', B.daeHae), T + 3 * u, s, { vel: .36, gain: .8 }); }
      }
      n++; yield 4 * u + (r() < .4 ? 3 + 5 * r() : .8);
    }
  }

  // ───────────── 상 앞 ─────────────

  _class(c) { const x = this.tension; if (x > .68 || (c === 2 && x > .58)) return 2; if (x > .38 || (c >= 1 && x > .30)) return 1; return 0; }
  /** 밤이 깊을수록 평조에서 계면조로, 새벽이 가까우면 다시 풀린다 */
  mode() {
    const n = this.night, r = this.r(), warm = n < .22 ? .75 : n < .45 ? .3 : n > .88 ? .4 : .08;
    if (r < warm) return { L: S.PYEONGJO, f: (x) => x };
    if (this.r() < .30) { const up = this.r() < .4; return { L: S.KYEMYEON, f: (x) => S.toG(x, up), g: true }; }
    return { L: S.KYEMYEON, f: (x) => x };
  }

  *table() {
    let c = this._class(0), n = 0; yield .5;
    for (;;) { c = this._class(c); this.lv = [1.28, 1.08, .93][c]; const M = this.mode(); if (c === 0) yield* this.calm(M, n); else if (c === 1) yield* this.mid(M, n); else yield* this.high(n); n++; }
  }
  _moved(c) { return this._class(c) !== c; }

  *calm(M, n) {
    const r = this.r, s = .88 - .10 * this.tension, u = 12 * s, L = M.L, id = L === S.KYEMYEON ? 'k' : 'p';
    let call = null; const gay = (role, v = .56) => { const N = M.f(this.pick(id + role, L[role])); if (role === 'open') call = N; this.lead(this.vary(N, .4), this.T, s, { vel: v, rub: .10, hum: .016 }); };
    const bass = (v = .50) => this.low(M.g ? S.toG(this.pick(id + 'b', L.bass), 1) : this.pick(id + 'b', L.bass), this.T, s, { vel: v });
    const F = this.pick('cf', [0, 1, 2]);
    const steps = F === 0 ? ['ob', 'g', 'db', 'cb', '-'] : F === 1 ? ['db', 'c', '-', 'sj', 'ob', 'g'] : ['ob', 'cb', 's', '-', 'd', 'g'];
    for (const st of steps) {
      if (st === '-') { if (r() < .6) this.low(S.parse(M.g ? 'G2V,/6' : 'C2,/6'), this.T + 1, s, { vel: .46 }); yield 6.5 + 6 * r(); }
      else {
        if (st[0] === 's') gay('sparse'); if (st[0] === 'o') gay('open', .58); if (st[0] === 'c') gay('close', .56);
        if (st[0] === 'd') this.sing(M.f(this.pick(id + 'd', L.dae)), this.T, s, { vel: .42 });
        if (st[0] === 'g') { const N = call && r() < .55 ? this.vary(S.answer(call, 48), .2) : M.f(this.pick(id + 'g', L.geo)); call = null; this.low(N, this.T, s, { vel: .54 }); }
        if (st[1] === 'b') bass(); if (st[1] === 'j') { this.beat(this.pick('j0', S.JANGDAN.jungmori0), this.T, s, { gain: .40 }); bass(.44); }
        yield u;
      }
      if (this._moved(0)) return;
    }
    if (n % 3 === 2) yield 5 + 6 * r();
  }

  *mid(M, n) {
    const r = this.r, s = .775 - .09 * smooth(.35, .68, this.tension), u = 12 * s, L = M.L, id = L === S.KYEMYEON ? 'k' : 'p';
    const J = (g = .58) => this.beat(this.pick('j1', S.JANGDAN.jungmori1), this.T, s, { gain: g }), J0 = () => this.beat(this.pick('j0', S.JANGDAN.jungmori0), this.T, s, { gain: .46 });
    let call = null; const gay = (role, v = .66, f = M.f) => { const N = f(this.pick(id + role, L[role])); if (role === 'open') call = N; this.lead(this.vary(N), this.T, s, { vel: v }); };
    const low = (role, v = .60, f = M.f) => this.low(M.g && role === 'bass' ? S.toG(this.pick(id + 'b', L.bass), 1) : f(this.pick(id + role[0], L[role])), this.T, s, { vel: v });
    const F = this.pick('mf', [0, 1, 2]);
    const steps = [['o', 'g', 'c', 'd', 'o2', 'c'], ['g', 'o', 'D', 'c', 'c2', '-'], ['o', 'c', 'D', 'o', 'g', 'c', '-']][F];
    for (const st of steps) {
      if (st === 'o') { gay('open'); low('bass'); J(); } else if (st === 'c') { gay('close', .68); low(r() < .5 ? 'geo' : 'bass', .58); J(); }
      else if (st === 'o2' || st === 'c2') { const f = L === S.KYEMYEON && !M.g ? (x) => S.toG(x, st === 'o2') : M.f; gay(st[0] === 'o' ? 'open' : 'close', .70, f); this.low(L === S.KYEMYEON && !M.g ? S.toG(this.pick(id + 'b', L.bass), 1) : this.pick(id + 'b', L.bass), this.T, s, { vel: .60 }); J(.62); }
      else if (st === 'd') { this.sing(M.f(this.pick(id + 'd', L.dae)), this.T, s, { vel: .56 }); low('geo', .56); J0(); }
      else if (st === 'D') { this.sing(M.f(this.pick(id + 'd', L.dae)), this.T, s, { vel: .60 }); gay('sparse', .50); low('bass'); J(.52); }
      else if (st === 'g') { if (call && r() < .6) { this.low(this.vary(S.answer(call, 48), .2), this.T, s, { vel: .66 }); call = null; } else low('geo', .66); J(.50); }
      if (st === '-') yield 5 + 4 * r(); else yield u;
      if (this._moved(1)) return;
    }
  }

  /** 범 내려온다: 엇모리. 두 장단이 한 토막 */
  *high(n) {
    const r = this.r, s = .292 - .036 * smooth(.6, 1, this.tension), u = 20 * s, E = S.EOTMORI, k = this.take;
    const J = (heavy, g = .74) => { const J1 = S.JANGDAN.eotmori1, J2 = S.JANGDAN.eotmori2, a = this.pick('e1', J1), b = this.pick('e2', J2); this.beat(heavy ? b : a, this.T, s, { gain: g, hum: .004 }); this.beat(b, this.T + 10 * s, s, { gain: g, hum: .004 }); };
    const geo = (v = .72) => { const g = this.pick('eg', E.geo); this.low(g, this.T, s, { vel: v, hum: .005 }); this.low(r() < .6 ? g : this.pick('eg', E.geo), this.T + 10 * s, s, { vel: v, hum: .005 }); };
    const gay = (role, v) => this.lead(this.vary(this.pick('e' + role, E[role]), .2), this.T, s, { vel: v, hum: .005 });
    if (n % 2 === 0) { geo(.76); J(false, .62); yield u; if (this._moved(2)) return; }
    for (const st of this.pick('hf', ['rrhdr-', 'rhrdh-', 'drrhr-', 'rgrhd-', 'rrghr-'])) {
      if (st === '-') { this.beat('O.........', this.T, s, { gain: .8 }); this.low(S.parse("C2p!/10"), this.T, s, { vel: .8 }); if (r() < .6) this.beat('......kkKK', this.T + 14 * s, s, { gain: .5 }); yield 24 * s; }
      else { if (st === 'r') gay('riff', .74); if (st === 'h') gay('high', .78); if (st === 'g') { this.low(S.answer(this.pick('eriff', E.riff), 48), this.T, s, { vel: .80, hum: .005 }); J(true, .8); yield u; if (this._moved(2)) return; continue; } if (st === 'd') { this.sing(this.pick('ed', E.dae), this.T, s, { vel: .72 }); if (r() < .6) this.lead(this.vary(this.pick('eriff', E.riff), .5), this.T, s, { vel: .52, gain: .7 }); } geo(); J(st !== 'r'); yield u; }
      if (this._moved(2)) return;
    }
  }

  // ───────────── 모두 걸기 ─────────────

  /** 심장이 점점 빨라진다. 네 박마다 켜가 하나씩 쌓이고, 스무 초쯤에 모두 숨을 멎었다가 북이 다시 깨운다 */
  *allin() {
    const r = this.r, A = S.ALLIN; let k = 0, n = 0;
    const rate = (i) => 58 + 27 * (1 - Math.exp(-i / 24)) + 8 * clamp((this.tension - .5) * 2);
    const ARC = ['heart', 'geo', 'trem', 'geo', 'pulse', 'climb', 'hold'], ROUND = ['strike', 'trem', 'geo', 'pulse', 'climb', 'hold'];
    this.low(S.parse("C2pV!/8"), this.T + .35, 1, { vel: .74 }); yield .3;
    for (;;) {
      const st = n < ARC.length ? ARC[n] : ROUND[(n - ARC.length) % ROUND.length], T = this.T, x = clamp(n / 6), quiet = st === 'hold';
      let t = 0; for (let b = 0; b < 4; b++) { this.put(T + t, { type: 'cue', name: 'heartbeat', gain: (quiet ? 1.12 : lerp(.60, .92, x)) * (.96 + .08 * r()), rate: .98 + .06 * x, music: true, quiet: true }); t += 60 / rate(k + b); }
      const s = t / 4; k += 4;
      // 바탕: 아쟁 두 줄이 엇갈려 차올랐다 스러진다. 숨 멎는 마디에는 활도 멎는다
      if (!quiet && st !== 'climb') { if (n % 2 === 0) this.bow('G2', T + (n ? 0 : .8) * s, 6 * s, { gain: lerp(.22, .32, x), pan: -.10, vib: 24, slide: n % 4 === 2 }); else this.bow(st === 'pulse' ? 'Db3' : 'C3', T + .3 * s, 5.4 * s, { gain: lerp(.16, .24, x), pan: .16, vib: 32 }); }
      if (st === 'geo') this.low(this.pick('ag', A.geo), T, s, { vel: lerp(.58, .72, x), hum: .012 });
      if (st === 'trem') { this.low(S.parse('C2V,/4'), T, s, { vel: .56 }); this.lead(this.pick('at', A.trem), T, s, { vel: .46, hum: .015 }); }
      if (st === 'pulse' || st === 'climb') this.low(this.pick('ap', A.pulse), T, s, { vel: st === 'climb' ? .72 : .60, hum: .006 });
      if (st === 'climb') { this.lead(this.pick('ac', A.climb), T, s, { vel: .54, gain: .84, hum: .006 }); for (let i = 0; i < 12; i++) this.put(T + t - s * 2.2 * (1 - i / 12), { type: 'perc', name: 'bukM', v: 1, gain: .06 + .036 * i, pan: 0, rate: .94 + .01 * r() }); } // 달려드는 북
      if (quiet) this.sing(this.pick('ah', A.hold), T, s, { vel: .40, gain: .62 }); // 대금 한 줄기만 남는다
      if (st === 'strike') { this.put(T + .004, { type: 'cue', name: 'buk', gain: .62, music: true, quiet: true }); this.low(S.parse("C2pV!/4"), T, s, { vel: .82 }); }
      n++; yield t;
    }
  }

  // ───────────── 새벽 ─────────────

  *dawn(quiet = false) {
    const D = S.DAWN, r = this.r, s = .80; let n = 0; const u = 12 * s, q = quiet ? .8 : 1;
    const gay = (v = .54) => this.lead(this.vary(this.pick('dg', D.gay), .25), this.T, s, { vel: v * q, hum: .012 }), bass = (v = .52) => this.low(this.pick('db', D.bass), this.T, s, { vel: v * q });
    const J = (g) => { const P = S.JANGDAN.semachi; this.beat(P[r.int(2)] + P[2 + r.int(2)], this.T, s, { gain: g }); };
    yield quiet ? 1.5 : .8; if (!quiet && this.au._recent('rooster', 3)) yield 3.4; // 닭 울음이 홀로 새벽을 가르게 비켜 준다
    for (;;) {
      const F = n === 0 && !quiet ? ['g', 'D', 'Dj', 'sj', 'Dj', '-'] : quiet ? this.pick('dq', [['g', '-', 'd', '-'], ['s', '-', 'g', '-'], ['d', '-', 's', '-']]) : this.pick('df', [['sj', 'Dj', 'Dj', 'g', '-'], ['D', 's', 'Dj', 'Dj', '-'], ['g', 'Dj', 'sj', 'D', '-']]);
      for (const st of F) {
        if (st === '-') { if (r() < .5) this.low(S.parse('C2,/6'), this.T, s, { vel: .42 }); yield (quiet ? 9 : 4) + 6 * r(); continue; }
        if (st[0] === 'g') { gay(.56); bass(.46); } if (st[0] === 's') { this.lead(this.vary(this.pick('ds', D.solo), .3), this.T, s, { vel: .60 * q, rub: .06 }); bass(); }
        if (st[0] === 'D' || st[0] === 'd') { this.sing(this.pick('dd', D.dae), this.T, s, { vel: .54 * q }); gay(st[0] === 'D' ? .48 : .40); bass(.50); }
        if (st[1] === 'j') J(.38); yield u;
      }
      n++;
    }
  }

  // ───────────── 맺음 ─────────────

  *win() {
    const W = S.WIN, r = this.r, s = .212, u = 12 * s; yield .25;
    if (this.au._recent('rooster', 3)) { // 이긴 새벽: 닭이 홀로 울고, 도깨비불이 하나씩 스러지는 동안 새벽 가락 한 장단, 그리고 해가 다 오르면 춤
      const D = S.DAWN, v = .78, lv = this.lv; yield 3.2; this.lv = .95;
      this.sing(this.pick('dd', D.dae), this.T, v, { vel: .52 }); this.lead(this.vary(this.pick('dg', D.gay), .25), this.T, v, { vel: .46, hum: .012 }); this.low(this.pick('db', D.bass), this.T, v, { vel: .50 });
      yield 11.5 * v; this.lv = lv;
    }
    if (this.au._recent('winBig', 2.5)) yield 4.7; // 큰 승리 소리가 먼저 말하게 비켜 준다
    else { this.lead(S.parse('G3/.4 C4/.4 D4/.4 G4/.4 C5v!/3'), this.T, s * .9, { vel: .7 }); this.beat('..O', this.T - .1, s, { gain: .7 }); yield 6 * s; }
    for (let i = 0; i < 4; i++) {
      this.sing(W.dae[i], this.T, s, { vel: .62 }); this.lead(W.gay[i], this.T, s, { vel: .62 }); this.low(W.bass[i], this.T, s, { vel: .64 });
      this.beat(i === 3 ? 'O.gK.rO.....' : S.JANGDAN.gutgeori[i & 1], this.T, s, { gain: .66 }); yield u;
    }
    this.put(this.T + .02, { type: 'cue', name: 'buk', gain: .5, quiet: true, music: true }); this.put(this.T + .03, { type: 'cue', name: 'jing', gain: .42, quiet: true, music: true });
    this.lead(S.parse('G3p\'/.5 D4/.5 G4/.5 C5v\'/6'), this.T, .42, { vel: .66 }); this.low(S.parse("C2p'/8"), this.T, .42, { vel: .7 });
    yield 7 + 2 * r(); yield* this.dawn(true);
  }

  *lose() {
    const L = S.LOSE, r = this.r, s = 1.02; yield .4; if (this.au._recent('lose', 2.5)) yield 4.0;
    this.bow('C3', this.T + 6 * s, 9 * s, { gain: .10, vib: 26 }); this.bow('G2', this.T + 15 * s, 8 * s, { gain: .10, vib: 22 });
    for (let i = 0; i < 2; i++) { this.lead(L.gay[i], this.T, s, { vel: .54, rub: .10, hum: .018 }); this.sing(L.dae[i], this.T, s, { vel: .40 }); this.low(L.bass[i], this.T, s, { vel: .54 }); yield 12 * s; }
    this.put(this.T + 1.2, { type: 'cue', name: 'windbell', gain: .55, pan: .3, quiet: true }); yield 10 + 4 * r();
    for (;;) { // 불 꺼진 자리: 바람 사이로 가끔 한 마디
      if (r() < .3) this.sing(this.pick('kd', S.KYEMYEON.dae), this.T, .98, { vel: .34, gain: .8 }); else this.lead(this.vary(this.pick('ks', S.KYEMYEON.sparse), .4), this.T, .98, { vel: .46, rub: .1, hum: .02 });
      if (r() < .6) this.low(S.parse('C2,/6'), this.T, .98, { vel: .44 }); yield 12 + 6 + 9 * r();
    }
  }
}
