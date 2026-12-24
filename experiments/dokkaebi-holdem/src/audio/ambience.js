// 눈 내리는 밤의 공기: 솔숲과 처마를 지나는 바람, 눈에 먹먹해진 고요, 등잔불, 세 도깨비불의 울림, 새벽의 새.
import { TAU, makeRng, clamp, lerp, smooth, white, pink, filt, shape, mix, edges, loopable } from './dsp.js';
import { glideMode, hit } from './drums.js';
import { rub } from './foley.js';
import { hz } from './score.js';

// ───────────── 구워 두는 소리 ─────────────

/** 바람의 원료: 이음매 없는 분홍 잡음(스테레오) */
export function* airNoise(sr) {
  const ch = [];
  for (let c = 0; c < 2; c++) { const x = yield* pink(Math.round(13.4 * sr), 5101 + c * 77); yield* filt(x, sr, ['hp', 40, .7]); ch.push(loopable(x, sr, 1.6)); yield; }
  return ch;
}

/** 도깨비불 울림. who 0 허생원(속 빈 관) 1 연화 각시(유리) 2 범 영감(가르릉) */
export function* spiritHum(sr, who) {
  const r = makeRng(5200 + who), T = [10.7, 12.1, 11.3][who], x = new Float32Array(Math.round((T + 1.5) * sr));
  const base = hz(['G2', 'C4', 'C2'][who]);
  const P = [
    [[1, .34, .9], [2.0, .05, .6], [3, .20, 1.3], [5, .075, 1.1], [1.5, .13, .5], [7, .02, 1.7]],
    [[1, .20, .23], [1.002, .16, .31], [1.5, .17, .19], [2.0, .11, .37], [3.0, .06, .43], [4.02, .035, .6], [6.01, .014, .8]],
    [[1, .36, .5], [2, .26, .7], [3, .17, .4], [1.5, .10, .3], [4, .06, .9], [5, .03, .6]],
  ][who];
  for (const [q, a, w] of P) for (const s of [-1, 1]) {
    const p = r() * TAU, p2 = r() * TAU, dt = who === 1 ? 2.2 : 3.4;
    yield* glideMode(x, sr, base * q, (t) => s * dt + (who === 0 ? 11 * Math.sin(TAU * 5.1 * t + p) * (.4 + .6 * Math.sin(TAU * .23 * t + p2)) : 3 * Math.sin(TAU * .4 * t + p)), (t) => a * (.62 + .38 * Math.sin(TAU * w * t + p2)), p);
  }
  if (who === 2) { // 범의 가르릉: 들숨과 날숨에 맞춰 목젖이 1초에 스물 몇 번 떤다
    const g = yield* white(x.length, 5290), e = new Float32Array(x.length); let ph = 0, br = 0, am = 1;
    const run = (i, m) => {
      for (; i < m; i++) {
        const t = i / sr, c = (t % 3.767) / 3.767, inh = c < .42, u = inh ? c / .42 : (c - .42) / .58, a = Math.pow(Math.sin(Math.PI * u), .55) * (inh ? .50 : 1);
        ph += (inh ? 24.6 : 21.7) * (1 + .05 * Math.sin(t * 2.3)) / sr; if (ph >= 1) { ph -= 1; am = .7 + .6 * r(); } br += (a - br) * .0008; e[i] = br * am * (ph < .05 ? ph / .05 : Math.exp(-(ph - .05) * 18)); x[i] *= .16 + .14 * br;
      }
    };
    for (let i = 0; i < x.length;) { const m = Math.min(x.length, i + 8192); run(i, m); i = m; yield; }
    const y = g; for (let i = 0; i < y.length;) { const m = Math.min(y.length, i + 32768); for (; i < m; i++) y[i] *= e[i]; yield; }
    const k = y.slice(); yield* filt(y, sr, ['bp', 300, .7]); yield* filt(k, sr, ['bp', 1200, .9], ['lp', 3000, .6]); mix(x, y, sr, 0, 2.4); yield; mix(x, k, sr, 0, .85); yield;
  }
  // 불꽃이 공기를 핥는 소리
  const n = yield* white(x.length, 5300 + who); yield* filt(n, sr, ['bp', [420, 1500, 240][who], [1.1, 1.6, 1][who]], ['lp', [1200, 4200, 800][who], .7]);
  const K = Array.from({ length: 160 }, () => r()), fl = (t) => { const u = t * [11, 7, 9][who], i = u | 0, f = u - i; return .35 + .9 * lerp(K[i % 160], K[(i + 1) % 160], f * f * (3 - 2 * f)); };
  yield* shape(n, sr, fl); mix(x, n, sr, 0, [.34, .11, .22][who]);
  return loopable(x, sr, 1.5);
}

/** 등잔 심지가 타는 소리 */
export function* lanternLoop(sr) {
  const r = makeRng(5401), T = 9.1, x = yield* white(Math.round((T + 1) * sr), 5402); yield* filt(x, sr, ['bp', 520, .7], ['hp', 180, .7], ['lp', 1300, .7]);
  const K = Array.from({ length: 200 }, () => r()); yield* shape(x, sr, (t) => { const u = t * 13, i = u | 0, f = u - i; return .3 + 1.0 * Math.pow(lerp(K[i % 200], K[(i + 1) % 200], f), 2); });
  for (let k = 0; k < 30; k++) mix(x, yield* hit(sr, .012, 5410 + k, 2200, 8000, .0009 + .0012 * r()), sr, .3 + r() * (T - .8), .7 * r() * r() * r());
  return loopable(x, sr, 1);
}

/** 처마나 솔가지에서 눈덩이가 푹 떨어진다 */
export function* snowSlump(sr, v) {
  const r = makeRng(5501 + v), x = new Float32Array(Math.round(1.9 * sr)), T = .42 + .1 * r();
  mix(x, yield* rub(sr, T + .1, 5510 + v, (t) => 900 + 700 * t, .6, [[0, 0], [T * .5, .18], [T, .34], [T + .1, 0]], { rate: 60, depth: .55, soft: .006 }), sr, 0, .8);
  mix(x, yield* hit(sr, .6, 5520 + v, 55, 260, .10, .035), sr, T, 1.1); mix(x, yield* hit(sr, .4, 5530 + v, 240, 1100, .07, .030), sr, T - .01, .45);
  mix(x, yield* rub(sr, .9, 5540 + v, 1900, .6, [[0, 0], [.05, .20], [.25, .11], [.9, 0]], { rate: 130, depth: .85, soft: .003 }), sr, T + .02, .6); // 부스러기
  return edges(x, sr, .01, .2);
}

/** 새벽 새: 짧은 휘파람 몇 마디 */
export function* bird(sr, v) {
  const r = makeRng(5601 + v), x = new Float32Array(Math.round(1.5 * sr)), F = [3350, 4100, 2750, 3700][v % 4];
  const S = [[[0, .10, 0, 420], [.15, .10, 0, 420], [.30, .22, 300, -500]], [[0, .05, 700, -200], [.085, .05, 700, -200], [.17, .05, 700, -200], [.255, .05, 700, -200], [.34, .07, 700, -500]], [[0, .30, -100, 160], [.42, .16, 380, 60]], [[0, .07, -300, 500], [.12, .07, -300, 500], [.27, .28, 200, -260]]][v % 4];
  for (const [t, d, a, b] of S) {
    const w = 26 + 12 * r(); yield* glideMode(x, sr, F, (u) => lerp(a, b, clamp(u / d)) + 28 * Math.sin(TAU * w * u), (u) => (u < d ? Math.pow(Math.sin(Math.PI * clamp(u / d)), .7) * .5 : 0), 0, t + .01);
    yield* glideMode(x, sr, F * 2, (u) => lerp(a, b, clamp(u / d)), (u) => (u < d ? Math.sin(Math.PI * clamp(u / d)) * .04 : 0), 1, t + .01);
  }
  return edges(x, sr, .002, .05);
}

// ───────────── 살아 움직이는 환경 ─────────────

/** 장면마다의 바람·고요·불 세기 */
const AIR = {
  title: { wind: .40, hush: .7, lamp: .7, hum: .55, bell: 1.0 }, table: { wind: .28, hush: .6, lamp: 1, hum: 1, bell: .55 },
  allin: { wind: .13, hush: .55, lamp: .8, hum: 1.5, bell: 0 }, dawn: { wind: .19, hush: .6, lamp: .4, hum: .4, bell: .6 },
  win: { wind: .19, hush: .6, lamp: .6, hum: .4, bell: .4 }, lose: { wind: .42, hush: .7, lamp: .4, hum: .5, bell: .5 },
};

export class Ambience {
  constructor(au) { this.au = au; this.r = makeRng(au.seed + 31); this.on = false; this.flames = [0, 0, 0]; this.scene = 'title'; this.night = 0; this.nextGust = 0; this.nextSlump = 0; this.nextBird = 0; this.base = .5; }

  start(out, sendPav, sendVal) {
    if (this.on) return; this.on = true;
    const c = this.au.ctx, g = (v) => { const n = c.createGain(); n.gain.value = v; return n; }, bq = (t, f, q) => { const n = c.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; return n; };
    this.out = g(1); this.out.connect(out);
    this.gale = g(0); this.gale.connect(this.out); const pan = c.createStereoPanner ? c.createStereoPanner() : g(1); this.pan = pan; pan.connect(this.gale);
    // 바람길: 솔숲(가운데), 솔잎 끝(높은 쉬익), 처마 틈(가는 휘파람), 멀리 산을 넘는 낮은 숨, 눈의 고요
    this.w = { pine: g(0), tip: g(0), eave: g(0), eave2: g(0), low: g(0), hush: g(0) };
    const chain = (k, dst, ...n) => { let p = this.src = this.src || g(1); for (const q of n) { p.connect(q); p = q; } p.connect(this.w[k]); this.w[k].connect(dst); return n; };
    [this.fPine] = chain('pine', pan, bq('bandpass', 620, .45), bq('lowpass', 2600, .5));
    chain('tip', pan, bq('highpass', 2400, .5), bq('lowpass', 6800, .5));
    [this.fE1] = chain('eave', pan, bq('bandpass', 335, 11)); [this.fE2] = chain('eave2', pan, bq('bandpass', 520, 14));
    chain('low', this.gale, bq('lowpass', 125, .8)); chain('hush', this.out, bq('lowpass', 480, .4), bq('highpass', 130, .5));
    this.galeP = g(0); this.w.eave.connect(this.galeP); this.w.eave2.connect(this.galeP); this.galeP.connect(sendPav);
    this.au.pcm('amb:air', 1, airNoise, (b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.src); s.start(c.currentTime, 3.1); this.airOn = true; this._gust(c.currentTime, true); });
    this.lamp = g(0); this.lamp.connect(this.out);
    this.au.pcm('amb:lamp', 2, lanternLoop, (b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.lamp); s.start(); });
    // 도깨비불 셋: 서 · 북 · 동
    this.hum = [-.62, 0, .62].map((p, i) => {
      const f = bq('lowpass', 300, .5), v = g(0), q = c.createStereoPanner ? c.createStereoPanner() : g(1); if (q.pan) q.pan.value = p;
      f.connect(v); v.connect(q); q.connect(this.out); const s = g(.3); q.connect(s); s.connect(sendPav);
      this.au.pcm('amb:hum' + i, 2, (sr) => spiritHum(sr, i), (b) => { const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.connect(f); n.start(c.currentTime, i * 1.7); });
      return { f, v };
    });
    const t = c.currentTime; this.nextGust = t + 2.5; this.nextSlump = t + 24 + 30 * this.r(); this.nextBird = t + 4; this.nextIdle = t + 22 + 10 * this.r();
    this.apply(1.5);
  }

  /** 장면은 바로, 밤과 불 세기는 다음 박자에 모아 옮긴다(화면이 프레임마다 불러도 괜찮게) */
  set(k, v) { this[k] = v; if (!this.on) return; if (k === 'scene') { this.apply(1.4); if (v === 'allin') this._gust(this.au.ctx.currentTime, false, .12); } else this.dirty = true; }

  /** 장면·밤·불 세기를 마디에 옮긴다 */
  apply(tau) {
    const c = this.au.ctx, t = c.currentTime, A = AIR[this.scene] || AIR.table, to = (p, v, k = tau) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); };
    const wind = A.wind * (1 - .45 * smooth(.6, 1, this.night)); to(this.gale.gain, wind, Math.max(tau, .8)); to(this.galeP.gain, .35 * wind, Math.max(tau, .8));
    to(this.w.hush.gain, .052 * A.hush * (1 + .25 * this.night)); to(this.lamp.gain, .040 * A.lamp);
    this.hum.forEach((h, i) => {
      const x = clamp(+this.flames[i] || 0, 0, 1.6), lv = [.060, .046, .118][i]; // 세기가 오르면 밝고 크게
      to(h.v.gain, lv * A.hum * Math.pow(x, 1.3), .35); to(h.f.frequency, [220, 700, 260][i] + [900, 3800, 1400][i] * Math.pow(x, 1.6), .35);
    });
    this.done = [this.night, ...this.flames]; this.dirty = false;
  }

  /** 지금 이 순간의 바람 빠르기 0..1 */
  _speed(t) { const L = this.curve; if (!L || !L.length) return .1; if (t <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (t < L[i][0]) return lerp(L[i - 1][1], L[i][1], (t - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); return L[L.length - 1][1]; }

  /** 바람 한 자락. 빠르기 곡선 하나를 그리고, 숲·솔잎·처마·산이 저마다 다른 거듭제곱으로 그 빠르기를 따른다 */
  _gust(t, soft, force) {
    const r = this.r, A = AIR[this.scene] || AIR.table;
    const pk = force ?? (soft ? .35 : .35 + .65 * Math.pow(r(), .8)), up = soft ? 2.4 : 1.8 + 2.6 * r(), hold = .3 + 1.6 * r(), dn = 3.2 + 3.6 * r(), rest = .16 + .12 * r(), v0 = this._speed(t), D = up + hold + dn;
    const L = [[t, v0]]; let fl = 0;
    for (let u = .2; ; u += .2) { // 5분의 1초마다 한 점: 큰 숨결 위에 잔 소용돌이를 얹는다
      const e = Math.min(u, D); fl = fl * .55 + (r() - .5) * .34; const x = e < up ? lerp(v0, pk, smooth(0, up, e)) : e < up + hold ? pk : lerp(pk, rest, smooth(0, dn, e - up - hold));
      L.push([t + e, Math.max(.05, x * (1 + fl))]); if (e >= D) break;
    }
    this.curve = L; const W = this.w, follow = (p, f) => { p.cancelScheduledValues(t); p.setValueAtTime(f(v0), t); for (let i = 1; i < L.length; i++) p.linearRampToValueAtTime(f(L[i][1]), L[i][0]); };
    // 이웃한 대역은 부호를 뒤집어 둔다. 같은 잡음에서 나온 소리라 그대로 더하면 경계에서 서로를 지운다
    follow(W.pine.gain, (x) => .235 * Math.pow(x, 1.15)); follow(W.tip.gain, (x) => -.100 * Math.pow(x, 1.9)); follow(W.low.gain, (x) => -.26 * Math.pow(x, 1.1));
    follow(W.eave.gain, (x) => .62 * Math.pow(x, 2.6)); follow(W.eave2.gain, (x) => .36 * Math.pow(x, 3.1));
    const e = 290 + 90 * r(), p0 = 160 * r(); follow(this.fPine.frequency, (x) => 390 + (520 + p0) * x); follow(this.fE1.frequency, (x) => e * (.90 + .34 * x)); follow(this.fE2.frequency, (x) => e * 1.62 * (.92 + .28 * x));
    if (this.pan.pan) { const d = r() < .5 ? -1 : 1; this.pan.pan.setTargetAtTime(d * .28 * pk, t, up * .6); this.pan.pan.setTargetAtTime(-d * .12, t + up + hold, dn * .6); }
    // 센 바람이 지나간 끝에 풍경이 운다
    if (!soft && !force && pk > .62 && r() < .62 * A.bell + (pk - .62)) this.au._cue('windbell', t + up * (.8 + .5 * r()), { pan: .34 + .22 * r(), gain: (.20 + .34 * pk * r()) * Math.min(1, A.bell + .15) });
    if (!soft && !force && pk > .74 && r() < .30) this.au._cue('lanternCreak', t + up + r(), { pan: -.38, gain: .45 + .4 * r() });
    return D;
  }

  tick(t) {
    if (this.on && this.dirty) { const now = [this.night, ...this.flames]; if (now.some((x, i) => Math.abs(x - this.done[i]) > .006)) this.apply(.5); else this.dirty = false; }
    if (!this.on || !this.airOn) return; const r = this.r;
    if (t >= this.nextGust) { const d = this._gust(t + .05, false, this.scene === 'allin' ? .10 + .1 * r() : undefined); this.nextGust = t + d * (.72 + .4 * r()) + 1.5 + 6 * r() * r(); }
    if (t >= this.nextSlump) { this.nextSlump = t + 38 + 60 * r(); const v = r.int(2); if (this.scene !== 'allin' && this.scene !== 'win') this.au._raw('amb:slump' + v, (sr) => snowSlump(sr, v), t + .3, { gain: .10 + .08 * r(), pan: r() * 1.4 - .7, val: .35, pav: .15 }); }
    if (t >= this.nextIdle) { // 불이 살아 있는 도깨비가 가끔 자리에서 뒤척인다: 갓끈 구슬, 떨잠, 낮은 그르렁
      this.nextIdle = t + 16 + 28 * r(); const L = [0, 1, 2].filter((i) => this.flames[i] > .15);
      if (L.length && this.scene === 'table' && !this.au._recent('stir', 9)) { const i = L[r.int(L.length)]; this.au._cue('stir', t + .3 + r(), { who: i, pan: [-.55, 0, .55][i], gain: .45 + .25 * r(), quiet: true }); }
    }
    if (t >= this.nextBird) { this.nextBird = t + 3.5 + 10 * r(); if (this.scene === 'dawn' || (this.scene === 'win' && this.night > .9)) { const v = r.int(4), n = 1 + r.int(3), p = r() * 1.5 - .75, g = .016 + .024 * r(); for (let i = 0; i < n; i++) this.au._raw('amb:bird' + v, (sr) => bird(sr, v), t + .3 + i * (.9 + .5 * r()), { gain: g * (1 - .2 * i), pan: p, val: .7, pav: 0, rate: .97 + .06 * r() }); } }
  }
}
