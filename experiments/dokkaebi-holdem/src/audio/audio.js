// 도깨비 홀덤의 모든 소리. 녹음 파일 없이 전부 그 자리에서 계산해 굽는다.
//
//   const audio = new GameAudio();            // 만들자마자 한가한 틈에 효과음을 굽기 시작한다
//   button.onclick = () => audio.unlock();    // 사용자 손짓 안에서 불러야 소리가 난다
//   audio.setScene('table'); audio.play('cardDeal', { pan: -0.4 });
//
// 어떤 메서드도 예외를 던지지 않는다. 소리를 못 쓰는 환경이면 조용히 아무 일도 하지 않는다.
import { clamp, db, cents, loudness, peak, makeRng } from './dsp.js';
import { Baker } from './bake.js';
import { pavilionIR, valleyIR, gayageumIR, geomungoIR } from './space.js';
import { TUNING } from './score.js';
import { SFX, PERC, STAR_STEPS, macro } from './sfx.js';
import { Music } from './music.js';
import { Ambience } from './ambience.js';

const SR = 48000;                 // 굽는 표본율
const SCENES = ['title', 'table', 'allin', 'dawn', 'win', 'lose'];
const MUSIC = 1.72, CHAIN = 1.6;   // 음악 묶음의 기준 세기 / 마스터 사슬이 여린 소리를 깎는 양(dB)
const NOTE_BYTES = 34e6;          // 현악 낱음 보관 한도
// 판이 달아오르는 정도: 상 위에서 난 소리가 음악을 조금씩 데우고, 가만두면 식는다
const HEAT = { coin: .035, coinStack: .07, flameWhoosh: .12, buk: .05, cardDeal: -.006, knock: -.01, foldSigh: -.05, winSmall: -.12, winBig: -.10, levelUp: -.10 };
const FIRST = ['coin', 'cardDeal', 'cardFlip', 'coinPour', 'jing']; // 상 앞에 앉자마자 쓰는 소리: 먼저 굽는다
const STOPS = new Set(['cardDeal', 'levelUp', 'jing', 'maskCreak', 'coin', 'winBig', 'lose']); // 이 소리가 나면 걸음을 그친다
const curve = (v) => Math.pow(clamp(v), 1.6); // 슬라이더 → 귀에 고르게 들리는 세기

export class GameAudio {
  /** opts.context 에 OfflineAudioContext 를 주면 시험용 오프라인 렌더로 돈다. opts.prebake=false 면 미리 굽지 않는다. opts.adaptive=false 면 음악이 setTension 값만 따른다 */
  constructor(opts = {}) {
    this.opts = opts; this.ctx = null; this.dead = false; this.ready = false; this.muted = false; this.hold = false; this.offline = !!opts.context;
    this.vol = { master: 1, music: 1, sfx: 1 }; this.scene = 'title'; this.night = 0; this.tension = 0; this.flames = [0, 0, 0];
    this.seed = opts.seed ?? ((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0) % 1000003;
    this.r = makeRng(this.seed + 3); this.bank = new Map(); this.store = new Map(); this.notes = new Map(); this.noteBytes = 0;
    this.last = new Map(); this.voices = new Map(); this.wait = []; this.later = []; this.stamp = new Map(); this.duckT = 0; this.duckTo = 1; this.heat = 0; this.heatT = 0; this.surge = 0; this.left = 0; this.walk = null; this.step = 0;
    this.baker = new Baker({ sync: this.offline, slice: opts.slice || 4 });
    if (!this.offline && opts.prebake !== false) this._safe(() => this._prebake());
  }

  // ───────────── 바깥에서 부르는 것 ─────────────

  /** 클릭·터치 처리기 안에서 부른다. 여러 번 불러도 된다. 소리가 나기 시작하면 true */
  async unlock() {
    try {
      if (this.dead) return false;
      if (!this.ctx) this._open();
      if (!this.ctx) return false;
      this.hold = false;
      if (!this.offline && !this.muted && this.ctx.state !== 'running') {
        const p = this.ctx.resume(); // 손짓 안에서 바로 불러야 하므로 기다리기 전에 부른다
        await Promise.race([Promise.resolve(p).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
      }
      this._begin();
      return this.offline || this.ctx.state === 'running';
    } catch (e) { this._warn(e); return false; }
  }

  setMuted(b) {
    this.muted = !!b; if (!this.ready || this.offline) return; this._safe(() => {
      this._fade(this.muted ? 0 : curve(this.vol.master), .05); clearTimeout(this.muteT);
      if (this.muted) this.muteT = setTimeout(() => this._safe(() => { if (this.muted) this._sleep(); }), 320); else if (!this.hold) this._wake();
    });
  }

  /** 0..1 슬라이더 값. 빠진 항목은 그대로 둔다 */
  setVolume(v = {}) {
    for (const k of ['master', 'music', 'sfx']) if (v && Number.isFinite(v[k])) this.vol[k] = clamp(v[k]);
    if (this.ready) this._safe(() => { if (!this.muted) this._fade(curve(this.vol.master), .04); this._levels(.05); });
  }

  setScene(s) {
    if (!SCENES.includes(s) || (s === this.scene && this.ready && this.music && this.music.take)) return; if (this.scene === 'title' && s === 'table') this.left = Date.now(); this.scene = s; this._halt(); if (s === 'table') this._safe(() => this._soon(FIRST));
    if (s === 'title') this.heat = 0;
    if (this.ready) this._safe(() => { this.music.setTension(this._tense()); this.amb.set('scene', s); this.music.start(s); this._levels(.6); });
  }
  /** 밤의 깊이 0 초저녁 ~ 1 새벽 직전 */
  setNight(t) { this.night = clamp(+t || 0); if (this.ready) this._safe(() => { this.amb.set('night', this.night); this.music.night = this.night; }); }
  /** 판의 긴장 0..1. 장단의 빠르기·짜임·음역이 따라간다. 0 이어도 밤이 깊거나 판돈이 오가면 상 앞의 음악은 저절로 조금 달아오른다 */
  setTension(t) { this.tension = clamp(+t || 0); if (this.ready) this._safe(() => this.music.setTension(this._tense())); }
  /** 도깨비불 세기 [서, 북, 동] 0..1 */
  setFlames(a) { if (!a || a.length < 3) return; for (let i = 0; i < 3; i++) this.flames[i] = clamp(+a[i] || 0, 0, 1.6); if (this.ready) this._safe(() => this.amb.set('flames', this.flames)); }

  /** 효과음. o = { pan:-1..1, gain, rate, delay:초, variant:변주 번호(없으면 고루 섞음), who:foldSigh·stir 의 도깨비 0 허생원·1 연화 각시·2 범 영감(없으면 pan 으로 가림), level:levelUp 의 경(없으면 setNight 로 셈), walk:snowStep 으로 걷는 초(첫 화면에서 상 앞으로 막 넘어왔으면 저절로 7초, 0 이면 한 걸음), step:star 의 몇째 별 0..4(없으면 잇달아 부를 때마다 한 음씩 오른다) } */
  play(name, o = {}) { return !!this._safe(() => this._play(name, o || {})); }

  /** 화면이 가려질 때 등: 소리를 재우고 모든 계산을 멈춘다 */
  suspend() { this.hold = true; if (!this.ready || this.offline) return; this._safe(() => { this._fade(0, .03); setTimeout(() => this._safe(() => { if (this.hold) this._sleep(); }), 160); }); }
  resume() { this.hold = false; if (!this.ready || this.offline || this.muted) return; this._safe(() => { this._wake(); this._fade(curve(this.vol.master), .10); }); }

  /** 살펴보기용 수치 */
  get stats() { const s = this.baker.stat; let live = 0; for (const v of this.voices.values()) live += v.length; return { slices: s.slices, worstSliceMs: +s.worst.toFixed(2), over8ms: s.over8, jammed: s.jam, bakeMs: Math.round(s.total), jobs: s.jobs, queue: this.baker.jobs.length, noteMB: +(this.noteBytes / 1e6).toFixed(1), notes: this.notes.size, sfxVoices: live, state: this.ctx ? this.ctx.state : 'none' }; }

  // ───────────── 안쪽 ─────────────

  /** 음악이 따를 긴장: 게임이 준 값에 밤의 깊이와 판의 열기를 얹는다 */
  _tense() {
    const x = this.tension; if (this.scene !== 'table' || this.opts.adaptive === false) return x;
    const n = this.night, base = .46 * Math.pow(n, 1.15); return clamp(x + (1 - x) * .9 * (base + this._warm(0)));
  }
  _warm(d) { const t = this.ctx.currentTime; this.heat = clamp(this.heat * Math.exp(-(t - this.heatT) / 75) + d, 0, .5); this.heatT = t; return this.heat; }

  _safe(f) { if (this.dead) return undefined; try { return f(); } catch (e) { this._warn(e); return undefined; } }
  _warn(e) { if (this.warned) return; this.warned = true; try { console.warn('[소리]', e && e.message ? e.message : e); } catch (_) { /* 무시 */ } }

  /** 소리를 못 쓰는 환경: 굽던 일도 모두 버린다 */
  _die() { this.dead = true; this.baker.pause(); this.baker.jobs.length = 0; this.bank.clear(); this.store.clear(); }

  _open() {
    if (this.offline) { this.ctx = this.opts.context; return; }
    const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!C) { this._die(); return; }
    try { this.ctx = new C({ latencyHint: 'interactive', sampleRate: SR }); } catch (_) { try { this.ctx = new C(); } catch (e) { this._die(); this._warn(e); return; } }
    const c = this.ctx, wake = () => { if (!this.hold && !this.muted && c.state !== 'running' && c.state !== 'closed') Promise.resolve(c.resume()).catch(() => {}); };
    // 전화·다른 앱이 끊어 놓은 소리는 다음 손짓에 되살린다
    if (typeof window !== 'undefined') for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, wake, { passive: true });
  }

  /** 소리판(믹서)을 짠다 */
  _begin() {
    if (this.ready) { if (!this.muted) this._wake(); return; }
    const c = this.ctx, G = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
    const bq = (t, f, q, g = 0) => { const n = c.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
    const comp = (th, kn, ra, at, re) => { const n = c.createDynamicsCompressor(); n.threshold.value = th; n.knee.value = kn; n.ratio.value = ra; n.attack.value = at; n.release.value = re; return n; };
    // 마스터: 아교 압축 → 한계 압축 → 부드러운 천장 → 큰 볼륨
    this.master = G(this.muted ? 0 : curve(this.vol.master)); this.master.connect(c.destination);
    const clip = c.createWaveShaper(), N = 2049, K = new Float32Array(N); for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x), k = .72, top = .885; K[i] = Math.sign(x) * (a < k ? a : k + (top - k) * Math.tanh((a - k) / (top - k))); }
    clip.curve = K; clip.connect(this.master);
    const lim = comp(-5, 2, 20, .002, .11), limIn = G(.80), limOut = G(1 / db(1.35)); limIn.connect(lim); lim.connect(limOut); limOut.connect(clip); this.limIn = limIn;
    const glue = comp(-22, 14, 1.9, .028, .26), glueOut = G(db(-3.4)); glue.connect(glueOut); glueOut.connect(limIn); this.glue = glue;
    // 음악과 효과음은 따로 볼륨을 받는다: 바로 가는 길 d, 정자 p, 골짜기 v, 그리고 울림통으로 들어가는 길 gaya·geo
    const paths = () => ({ d: G(), p: G(), v: G(), gaya: G(), geo: G() });
    this.mus = paths(); this.fx = paths();
    // 두 공간
    const conv = () => { const k = c.createConvolver(); k.normalize = false; return k; };
    // 왼쪽·오른쪽을 따로 울린다: 계산량은 같고, 임펄스를 꽂는 일을 반씩 나눌 수 있다
    const space = (dst) => { const i = G(), sp = c.createChannelSplitter(2), mg = c.createChannelMerger(2), K = [conv(), conv()]; i.channelCount = 2; i.channelCountMode = 'explicit'; i.connect(sp); K.forEach((k, n) => { sp.connect(k, n); k.connect(mg, 0, n); }); mg.connect(dst); i.K = K; return i; };
    const pavOut = G(.62), valOut = G(.50), valLp = bq('lowpass', 3400, .5); pavOut.connect(glue); valLp.connect(valOut); valOut.connect(glue); const pav = space(pavOut), val = space(valLp);
    for (const t of [this.mus, this.fx]) { t.d.connect(glue); t.p.connect(pav); t.v.connect(val); }
    // 악기별 길. to 는 {d, p, v} 를 가진 도착지
    const bus = (to, level, p, v, ...eq) => {
      const i = G(), o = G(level), sp = G(p), sv = G(v); let n = i; for (const e of eq) { n.connect(e); n = e; } n.connect(o);
      o.connect(sp); o.connect(sv); o.connect(to.d); sp.connect(to.p); sv.connect(to.v); i.out = [o, sp, sv]; return i;
    };
    // 울림통(합성곱)은 하나씩만 두고 음악과 효과음이 함께 쓴다
    const room = { d: glue, p: pav, v: val }, box = (key, out) => { const k = conv(); k.connect(out); for (const t of [this.mus, this.fx]) { t[key].connect(k); t[key].out = out.out; } return k; };
    const kGaya = box('gaya', bus(room, .62, .34, .07, bq('highpass', 62, .6), bq('peaking', 2300, .8, 1.5))), kGeo = box('geo', bus(room, .60, .22, .04, bq('highpass', 38, .6)));
    this.bus = { gaya: this.mus.gaya, geo: this.mus.geo, dae: bus(this.mus, .62, .42, .30, bq('highpass', 170, .6), bq('highshelf', 5200, .6, -3)), perc: bus(this.mus, .86, .26, .06) };
    this.fxBus = { gaya: this.fx.gaya, geo: this.fx.geo };
    // 울림 임펄스: 굽는 대로 꽂는다. 꽂는 일 자체가 무거워(브라우저가 그 자리에서 변환한다) 한 번에 하나씩, 클릭 처리가 끝난 뒤에 나눠 한다
    let lag = 0; const ir = c.sampleRate, put = (k, x) => { const go = () => { const b = c.createBuffer(1, x.length, ir); b.copyToChannel(x, 0); k.buffer = b; }; if (this.offline) go(); else setTimeout(() => this._safe(go), 30 * ++lag); };
    const IR = (key, gen, K) => {
      const id = 'ir:' + key + ir, h = this.store.get(id), set = (x) => { this.store.delete(id); K.forEach((k, i) => put(k, x[i % x.length])); };
      if (h && h.raw) set(h.raw); else if (h) { h.cb = set; if (h.job) this.baker.hurry(h.job, 0); } else this.baker.add(() => gen(ir), 0, set);
    };
    IR('gaya', gayaIR, [kGaya]); IR('pav', pavilionIR, pav.K); IR('geo', geomungoIR, [kGeo]); IR('val', valleyIR, val.K);
    // 환경음은 아교 압축을 거치지 않아 음악에 눌려 출렁이지 않는다
    this.air = G(); this.air.connect(limIn);
    this.ready = true; this._levels(0);
    this.amb = new Ambience(this); this.amb.scene = this.scene; this.amb.night = this.night; this.amb.flames = this.flames; this.airP = G(1); this.airP.connect(pav); this.airV = G(1); this.airV.connect(val); this.amb.start(this.air, this.airP, this.airV);
    this.music = new Music(this); this.music.night = this.night; this.music.tension = this._tense(); this.music.start(this.scene, this.offline ? .1 : .5);
    if (!this.offline) { if (this.opts.prebake === false) this._prebake(); this._arm(); }
    this._tick();
    const w = this.wait; this.wait = []; const now = Date.now(); for (const q of w) if (now - q.at < 900) this._play(q.name, q.o);
  }

  _arm() { clearInterval(this.timer); this.timer = setInterval(() => this._safe(() => this._tick()), 110); }
  _sleep() { clearInterval(this.timer); this.timer = 0; this.baker.pause(); const c = this.ctx; if (c && c.state === 'running') Promise.resolve(c.suspend()).catch(() => {}); }
  _wake() { const c = this.ctx; if (!c) return; if (c.state !== 'running' && c.state !== 'closed') Promise.resolve(c.resume()).catch(() => {}); this.baker.resume(); if (!this.timer && this.ready) this._arm(); this._fade(this.muted ? 0 : curve(this.vol.master), .06); }
  _fade(v, tau) { const p = this.master.gain, t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tau); }

  _levels(tau) {
    const t = this.ctx.currentTime, m = MUSIC * curve(this.vol.music), s = curve(this.vol.sfx), to = (p, v) => (tau ? p.setTargetAtTime(v, t, tau) : (p.value = v));
    this.mvol = m; for (const k in this.mus) { to(this.mus[k].gain, m * (t < this.duckT ? this.duckTo : 1)); to(this.fx[k].gain, s); }
    if (this.air) to(this.air.gain, s); if (this.airP) { to(this.airP.gain, s); to(this.airV.gain, s); }
  }

  /** 박자마다: 음악·환경의 앞일을 짜고, 미뤄 둔 일을 한다 */
  _tick() {
    if (!this.ready) return; const t = this.ctx.currentTime;
    if (this.later.length) { const L = this.later; this.later = []; for (const q of L) if (q.t <= t) q.f(); else this.later.push(q); }
    if (this.scene === 'table') this.music.setTension(this._tense()); this.music.tick(t); this.amb.tick(t);
  }
  _later(t, f) { this.later.push({ t, f }); }

  // ───────────── 굽기와 보관 ─────────────

  _prebake() {
    // 첫 클릭을 기다리는 동안 자주 쓰는 소리부터 구워 둔다
    for (const [k, g] of [['gaya', gayaIR], ['pav', pavilionIR], ['geo', geomungoIR], ['val', valleyIR]]) { if (this.ready) break; const h = {}; this.store.set('ir:' + k + SR, h); h.job = this.baker.add(() => g(SR), 2, (x) => { h.job = null; if (h.cb) h.cb(x); else h.raw = x; }); }
    for (const [n, d] of Object.entries(SFX)) if (!d.macro) for (let v = 0; v < d.n; v++) this._entry(n, v, 3 + d.pri + (v ? .5 : 0));
    for (const [n, d] of Object.entries(PERC)) for (let v = 0; v < d.n; v++) this._percEntry(n, v, 4);
  }

  /** 효과음 한 변주의 자리. 없으면 굽기 시작한다 */
  _entry(name, v, pri, wait) {
    const key = name + ':' + v; let e = this.bank.get(key);
    if (e) { if (e.job) this.baker.hurry(e.job, pri, wait); return e; }
    const d = SFX[name]; e = { raw: null, layers: null, norm: 1, wait: [], job: null }; this.bank.set(key, e);
    e.job = this.baker.add(() => finish(d, v), pri, (r) => { e.raw = r.layers; e.norm = r.norm; e.job = null; const w = e.wait; e.wait = []; for (const f of w) this._safe(f); }, wait);
    if (this.offline) e.job = null;
    return e;
  }
  _percEntry(name, v, pri) {
    const key = 'perc:' + name + v; let e = this.bank.get(key); if (e) { if (e.job && pri < e.job.pri) e.job.pri = pri; return e; }
    e = { raw: null, buf: null, wait: [], job: null }; this.bank.set(key, e);
    e.job = this.baker.add(() => PERC[name].gen(SR, v), pri, (x) => { e.raw = [x]; e.job = null; const w = e.wait; e.wait = []; for (const f of w) this._safe(f); }); if (this.offline) e.job = null;
    return e;
  }
  _buffer(chs) { const b = this.ctx.createBuffer(chs.length, chs[0].length, SR); chs.forEach((x, i) => (b.copyToChannel ? b.copyToChannel(x, i) : b.getChannelData(i).set(x))); return b; }

  _perc(name, v, cb) { const e = this._percEntry(name, v % PERC[name].n, 0), go = () => { if (!e.buf) { e.buf = this._buffer(e.raw); e.raw = null; } cb(e.buf); }; if (e.raw || e.buf) go(); else e.wait.push(go); }

  /** 현악 낱음·대금 가락: 열쇠가 있으면 보관했다가 다시 쓴다 */
  _note(key, pri, gen, cb, wait) {
    let e = key && this.notes.get(key);
    if (e) { this.notes.delete(key); this.notes.set(key, e); if (e.buf) { cb(e.buf); return; } if (e.job) this.baker.hurry(e.job, pri, wait); e.wait.push(cb); return; }
    e = { buf: null, wait: [cb], bytes: 0, job: null }; if (key) this.notes.set(key, e);
    e.job = this.baker.add(() => gen(SR), pri, (x) => {
      e.buf = this._buffer([x]); e.job = null; const w = e.wait; e.wait = []; for (const f of w) this._safe(() => f(e.buf)); if (!key) return;
      e.bytes = x.length * 4; this.noteBytes += e.bytes; for (const [k, q] of this.notes) { if (this.noteBytes < NOTE_BYTES) break; if (q.buf && k !== key) { this.notes.delete(k); this.noteBytes -= q.bytes; } }
    }, wait);
  }
  /** 반복음·잔향처럼 하나만 있으면 되는 것 */
  pcm(key, pri, gen, cb) {
    let e = this.store.get(key); if (e && e.buf) { cb(e.buf); return; } if (e) { e.wait.push(cb); return; }
    e = { buf: null, wait: [cb] }; this.store.set(key, e); this.baker.add(() => gen(SR), pri, (x) => { e.buf = this._buffer(Array.isArray(x) ? x : [x]); const w = e.wait; e.wait = []; for (const f of w) this._safe(() => f(e.buf)); });
  }

  // ───────────── 효과음 ─────────────

  _recent(name, s) { const t = this.stamp.get(name); return t !== undefined && Math.abs(this.ctx.currentTime - t) < s; }

  /** 바로 앞(넷 넘게 있으면 그 앞까지)과 겹치지 않게 변주를 고른다. 아직 굽는 중인 것은 되도록 피해 바로 소리가 나게 한다 */
  _pickVar(name, n) {
    const L = this.last.get(name) || []; let c = Array.from({ length: n }, (_, v) => v).filter((v) => n < 2 || (v !== L[0] && (n < 4 || v !== L[1])));
    const ready = c.filter((v) => { const e = this.bank.get(name + ':' + v); return !(e && e.job); }); if (ready.length) c = ready;
    const v = c[this.r.int(c.length)]; this.last.set(name, [v, L[0]]); return v;
  }

  /** 목소리가 있는 소리: 앉은 자리(좌우)로 누구인지 가려 그 도깨비의 소리 가운데서 고른다 */
  _pickWho(name, d, o) { const p = +o.pan || 0, w = Number.isInteger(o.who) ? clamp(o.who, 0, 2) : p < -.2 ? 0 : p > .2 ? 2 : 1; return w + 3 * this._pickVar(name + '@' + w, d.n / 3); }

  _play(name, o) {
    const d = SFX[name]; if (!d) { this._warn(new Error('모르는 소리: ' + name)); return false; }
    if (!this.ready) { this.wait.push({ name, o: { ...o }, at: Date.now() }); if (this.wait.length > 12) this.wait.shift(); return false; }
    const h = HEAT[name]; if (h) this._warm(h * clamp(o.gain ?? 1));
    if (this.muted || this.hold) return false;
    const at = this.ctx.currentTime + Math.max(0, +o.delay || 0) + .003, prev = this.stamp.get(name); this.stamp.set(name, at);
    if (name === 'heartbeat' && this.scene === 'allin' && this.vol.music > .2) { this.surge = at + 5; return true; } // 음악 속에서 이미 뛰는 심장을 키운다. 심장이 둘일 수는 없다
    if (name === 'star' && !Number.isInteger(o.variant)) { this.step = Number.isInteger(o.step) ? o.step : at - prev < 1.6 ? this.step + 1 : 0; const S = this._recent('winSmall', 6) || this._recent('winBig', 6) ? STAR_STEPS.warm : STAR_STEPS.cool; const k = clamp(this.step, 0, 4); o = { ...o, variant: S[k], gain: (o.gain ?? 1) * (.80 + .08 * k) }; }
    if (name === 'snowStep') { const w = o.walk ?? (!this.walk && Date.now() - this.left < 1500 ? 7 : 0); this.left = 0; this._halt(); if (w > 0) { this._walk(w, at, o); return true; } }
    else if (STOPS.has(name)) this._halt();
    if (d.macro) { for (const q of macro(name, { level: Math.round(this.night * 4) + 1, ...o }, this.r)) this._cue(q.name, at + q.at, { gain: (o.gain ?? 1) * q.gain, pan: o.pan, rate: (o.rate || 1) * q.rate, quiet: true, big: true }); this._duck(d.duck, at, 3.2); return true; }
    this._cue(name, at, { ...o, fresh: true }); return true;
  }

  /** 눈밭을 걸어 정자에 오른다. w 초 동안 좌우 발을 번갈아 딛고 마지막 두 걸음은 마루를 밟는다. 판이 먼저 시작되면 그친다 */
  _walk(w, at, o) {
    const r = this.r, me = this.walk = { v: [] }, n = Math.max(3, Math.round(w / .60)); let t = at + .10; const gap = Array.from({ length: n }, (_, i) => 1.22 - .34 * Math.sin(Math.PI * (i + .5) / n) + (r() - .5) * .07), k = (w - .65) / gap.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const T = t, wood = i >= n - 2, side = i & 1 ? 1 : -1; t += gap[i] * k;
      const go = () => { if (this.walk === me) this._cue(wood ? 'woodStep' : 'snowStep', T, { gain: (o.gain ?? 1) * (.86 + .2 * r()) * (side > 0 ? .94 : 1), pan: (+o.pan || 0) + .11 * side, own: me }); };
      if (T - at < 1.4) go(); else this._later(T - 1.4, go); // 화면이 느려도 걸음이 늦지 않게 넉넉히 앞서 걸어 둔다
    }
  }
  /** 걸음을 그친다: 아직 딛지 않은 걸음은 거둔다 */
  _halt() { const w = this.walk; this.walk = null; if (!w || !this.ctx) return; const t = this.ctx.currentTime; for (const v of w.v) if (v.t > t + .01) for (const s of v.s) try { s.stop(t); } catch (_) { /* 이미 멈춤 */ } }
  /** 곧 쓸 소리를 굽는 줄 앞쪽으로 옮긴다 */
  _soon(names, pri = 2) { for (const n of names) for (let v = 0; v < SFX[n].n; v++) { const e = this.bank.get(n + ':' + v); if (e && e.job) this.baker.hurry(e.job, pri + (v > 1 ? .5 : 0)); } }

  /** 정해진 때에 효과음 하나. quiet 면 음악을 누르지 않는다. music 이면 음악 볼륨을 따른다 */
  _cue(name, t, o = {}) {
    const d = SFX[name]; if (!d || this.muted) return; const v = Number.isInteger(o.variant) ? ((o.variant % d.n) + d.n) % d.n : d.who ? this._pickWho(name, d, o) : this._pickVar(name, d.n), e = this._entry(name, v, 0, Math.max(0, t - this.ctx.currentTime) + (d.late || .28)), take = o.music && this.music.take;
    const go = () => { const now = this.ctx.currentTime; if ((take && !take.alive) || now - t > (d.late || .28)) return; this._fire(name, d, e, Math.max(t, now), o); };
    if (e.raw || e.layers) go(); else e.wait.push(go);
  }

  _fire(name, d, e, t, o) {
    const c = this.ctx, r = this.r; if (!e.layers) { e.layers = e.raw.map((l) => ({ to: l.to, buf: this._buffer(l.ch) })); e.raw = null; }
    const L = this.voices.get(name) || []; this.voices.set(name, L); const cap = d.cap || 3;
    while (L.length >= cap) { const x = L.shift(); x.g.gain.setTargetAtTime(0, t, .012); for (const s of x.s) try { s.stop(t + .09); } catch (_) { /* 이미 멈춤 */ } }
    const rate = clamp((+o.rate || 1) * cents((r() * 2 - 1) * (d.pr || 0)), .25, 4), g = c.createGain(), T = o.music ? this.mus : this.fx; g.gain.value = Math.max(0, o.gain ?? 1) * db((r() * 2 - 1) * (d.gr || 0)) * e.norm;
    let out = g; if (c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = clamp(+o.pan || 0, -1, 1); g.connect(out); }
    out.connect(T.d); const sends = []; for (const [k, a] of [['p', d.p], ['v', d.v]]) if (a > 0) { const s = c.createGain(); s.gain.value = a; out.connect(s); s.connect(T[k]); sends.push(s); }
    const voice = { g, t, s: [], n: e.layers.length }; if (o.own) o.own.v.push(voice); const done = () => { if (--voice.n > 0) return; const i = L.indexOf(voice); if (i >= 0) L.splice(i, 1); for (const n of [g, out, ...sends, ...(voice.x || [])]) try { n.disconnect(); } catch (_) { /* 이미 끊김 */ } };
    for (const l of e.layers) {
      const s = c.createBufferSource(); s.buffer = l.buf; if (rate !== 1) s.playbackRate.value = rate;
      if (l.to === 'dry') s.connect(g); else { const q = c.createGain(); q.gain.value = g.gain.value; s.connect(q); q.connect(this.fxBus[l.to]); (voice.x = voice.x || []).push(q); }
      s.onended = done; s.start(t); voice.s.push(s);
    }
    L.push(voice); if (d.duck && !o.quiet) this._duck(d.duck, t, Math.min(4.6, e.layers[0].buf.duration * .62));
  }

  /** 큰 소리가 날 때 음악이 잠시 물러선다 */
  _duck(d, t, len) {
    const now = this.ctx.currentTime, m = this.mvol ?? 1, to = now < this.duckT ? Math.min(this.duckTo, db(-d)) : db(-d), end = Math.max(this.duckT, t + len); this.duckT = end; this.duckTo = to;
    for (const k in this.mus) { const p = this.mus[k].gain; p.cancelScheduledValues(now); p.setTargetAtTime(m * to, Math.max(now, t - .02), .06); p.setTargetAtTime(m, end, .9); }
  }

  // 음악·환경이 쓰는 이름 없는 소리
  _raw(key, gen, t, o = {}) {
    this.pcm(key, 1, gen, (b) => {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); if (c.currentTime > t + .5) return; s.buffer = b; if (o.rate) s.playbackRate.value = o.rate; g.gain.value = o.gain ?? 1; s.connect(g); let out = g; if (c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = clamp(o.pan || 0, -1, 1); g.connect(out); }
      out.connect(this.air); const x = [g, out]; for (const [a, to] of [[o.pav, this.airP], [o.val, this.airV]]) if (a > 0) { const q = c.createGain(); q.gain.value = a; out.connect(q); q.connect(to); x.push(q); }
      s.onended = () => { for (const n of x) try { n.disconnect(); } catch (_) { /* 이미 끊김 */ } }; s.start(Math.max(t, c.currentTime));
    });
  }
}

function* gayaIR(sr) { return yield* gayageumIR(sr, TUNING); }

function lay(L, R, a, b, g, i, e) { for (; i < e; i++) { L[i] += a[i] * g; R[i] += b[i] * g; } }
function lastLoud(x, th) { let i = x.length - 1; while (i > 0 && x[i] < th && x[i] > -th) i--; return i; }
/** 들리지 않는 꼬리(제 봉우리보다 74dB 아래)를 잘라 기억 공간을 아낀다 */
function* trim(ch) {
  let p = 0, end = 0; for (const x of ch) { p = Math.max(p, peak(x)); yield; } for (const x of ch) end = Math.max(end, lastLoud(x, p * 2e-4));
  const n = Math.min(ch[0].length, end + 480), f = 480; if (n > ch[0].length * .94) return ch;
  const out = []; for (const x of ch) { const y = x.slice(0, n); for (let i = 0; i < f; i++) y[n - 1 - i] *= i / f; out.push(y); yield; } return out;
}
/** 그린 소리를 층으로 나누고 목표 라우드니스에 맞는 배율을 구한다 */
function* finish(d, v) {
  const x = yield* d.gen(SR, v), layers = [];
  if (x instanceof Float32Array) layers.push({ to: 'dry', ch: [x] }); else if (Array.isArray(x)) layers.push({ to: 'dry', ch: x });
  else for (const k of ['dry', 'gaya', 'geo']) if (x[k]) layers.push({ to: k, ch: Array.isArray(x[k]) ? x[k] : [x[k]] });
  for (const l of layers) l.ch = yield* trim(l.ch);
  // 층을 겹쳐 재고 맞춘다. 울림통을 거치는 층은 통의 공진과 버스 세기를 더한 실제 크기(잰 값)로 셈한다
  let n = 0; for (const l of layers) n = Math.max(n, l.ch[0].length); const L = new Float32Array(n), R = new Float32Array(n);
  for (const l of layers) { const g = l.to === 'gaya' ? 1.31 : l.to === 'geo' ? 1.39 : l.ch[1] ? 1 : Math.SQRT1_2, a = l.ch[0], b = l.ch[1] || a; for (let i = 0; i < a.length; i += 65536) { lay(L, R, a, b, g, i, Math.min(a.length, i + 65536)); yield; } }
  const m = yield* loudness([L, R], SR, .4), p = Math.max(peak(L), peak(R)); yield;
  return { layers, norm: Math.min(db((Array.isArray(d.l) ? d.l[v % d.l.length] : d.l) + CHAIN - m), (d.top || 1.5) / (p || 1)) };
}

export const SOUND_NAMES = Object.keys(SFX);
export const SCENE_NAMES = SCENES;
