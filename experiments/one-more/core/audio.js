// 소리 엔진. dsp.js 로 구운 파형을 지연 없이 틀고, 바람·굴림처럼 계속 나는 소리는 실시간으로 조절한다.
//
//   sfx ─┐                      ┌─ (send) 울림
//   amb ─┴─ 먹먹함(저역통과) ─ 눌러 담기(컴프레서) ─ 부드러운 한계 ─ 음량 ─ 스피커
//   top ───────────────────────┘            (top 은 hush/muffle 을 타지 않는다)
//   눌러 담기는 정말 큰 소리에만 걸리게 해 두었다. 작은 소리까지 키우면 터지는 순간이 덜 터진다.
import { SR, noise, room, seamless } from "./dsp.js";

const ROOM = "(울림)";
export const NOISES = { white: () => seamless(noise(2.1, "white", 3)), pink: () => seamless(noise(2.6, "pink", 4)), brown: () => seamless(noise(3.1, "brown", 5)), [ROOM]: () => room(1.5, 0.45) };

/** 울림 파형은 장치와 빠르기(표본율)가 똑같아야 붙는다. 태블릿·휴대폰은 대개 48000 이라 거기에 맞춰 늘이고, 크기도 그만큼 맞춘다. */
function fit(x, rate) {
  if (rate === SR) return x; const k = SR / rate, y = new Float32Array(Math.floor((x.length - 1) / k)); for (let i = 0; i < y.length; i++) { const p = i * k, j = p | 0; y[i] = (x[j] + (x[j + 1] - x[j]) * (p - j)) * k; } return y;
}

export class Sound {
  constructor() {
    this.ctx = null; this.muted = false; this.vol = 0.9; this.defs = new Map(Object.entries(NOISES)); this.raw = new Map(); this.bufs = new Map(); this.wait = new Set(); this.last = new Map(); this.live = new Set(); this.seqs = new Set(); this.voices = 0; this.shelf = new Map(); this.game = ""; this.woke = -1e9;
    /** 배열을 넣어 두면 재생 요청이 모두 기록된다(시험용). */
    this.log = null; this.clock = 0;
  }

  // ---- 켜기·끄기
  /** 장치와 배선은 첫 손길보다 먼저 만들어 둔다. 만드는 데 40ms 넘게 걸려서, 누르는 순간에 하면 첫 손맛이 끊긴다. 소리는 unlock() 전까지 잠들어 있다. */
  prepare() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (this.ctx || !AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* 지원하지 않음 */ }
    try { this.attach(new AC({ latencyHint: "interactive" })); } catch { /* 소리가 없어도 게임은 된다 */ }
  }
  /** 사용자 동작 안에서 불러야 한다. 여러 번 불러도 된다. */
  unlock() {
    this.prepare(); if (!this.ctx || this.offline) return;
    if (this.ctx.state !== "running") { if (navigator.userActivation?.hasBeenActive !== false) this.woke = performance.now(); this.ctx.resume().catch(() => {}); }
    if (!this.keep) this.#iosSilentSwitch(); else if (this.keep.paused) this.keep.play().catch(() => {});
    this.#flush();
  }
  /** 지금 낸 소리가 바로 들리는가. 잠든 장치에 쌓아 두면 깨어나는 순간 한꺼번에 터진다(깨어나는 중 0.25초는 봐 준다). */
  get awake() { return !!this.ctx && (this.offline || this.ctx.state === "running" || performance.now() - this.woke < 250); }
  #flush() { if (this.wait.size && this.awake) { for (const start of [...this.wait]) start(); this.wait.clear(); } }
  /** 아이폰 무음 스위치가 켜져 있어도 들리게: 소리 없는 <audio> 를 하나 돌려 재생 채널을 바꾼다. */
  #iosSilentSwitch() {
    try {
      if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return;
      const n = 2205, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
      w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 22050, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
      const a = document.createElement("audio"); a.loop = true; a.src = "data:audio/wav;base64," + btoa(String.fromCharCode(...b)); a.setAttribute("playsinline", ""); a.play().catch(() => {}); this.keep = a;
    } catch { /* 없어도 게임은 된다 */ }
  }
  pause() { this.keep?.pause(); if (this.ctx?.state === "running") this.ctx.suspend().catch(() => {}); }
  resume() { this.keep?.play().catch(() => {}); if (this.ctx && this.ctx.state !== "running") this.ctx.resume().catch(() => {}); }
  mute(on) { this.muted = on; if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : this.vol, this.ctx.currentTime, 0.015); }

  /** 어떤 오디오 컨텍스트에든(시험용 오프라인 포함) 배선을 만든다. */
  attach(ctx, offline = false) {
    this.ctx = ctx; this.offline = offline; const G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.bufs.clear(); this.sfx = G(); this.amb = G(); this.top = G(); this.hushG = G(); this.send = G(); this.wet = G(0.55); this.wetH = G(); this.out = G(this.muted ? 0 : this.vol);
    this.lp = ctx.createBiquadFilter(); this.lp.type = "lowpass"; this.lp.frequency.value = 20000; this.lp.Q.value = 0.4;
    const c = ctx.createDynamicsCompressor(); c.threshold.value = -6; c.knee.value = 4; c.ratio.value = 6; c.attack.value = 0.003; c.release.value = 0.12;
    const s = ctx.createWaveShaper(), k = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i - 1024) / 1024 * 1.6; k[i] = Math.tanh(x * 1.15) * 0.92; } s.curve = k; const pre = G(1 / 1.6);
    this.sfx.connect(this.hushG); this.amb.connect(this.hushG); this.hushG.connect(this.lp); this.lp.connect(c); this.top.connect(c);
    c.connect(pre); pre.connect(s); s.connect(this.out); this.out.connect(ctx.destination);
    // 울림은 스피커까지 다 이은 뒤에 붙인다. 울림이 안 되는 기기에서도 나머지 소리는 나야 한다.
    try {
      const v = ctx.createConvolver(); v.normalize = false; const ir = this.bake(ROOM).map((x) => fit(x, ctx.sampleRate)), ib = ctx.createBuffer(2, ir[0].length, ctx.sampleRate); ir.forEach((x, i) => ib.copyToChannel(x, i)); v.buffer = ib;
      this.send.connect(v); v.connect(this.wet); this.wet.connect(this.wetH); this.wetH.connect(this.lp);
    } catch (e) { console.warn("울림 없이 소리를 냅니다:", e); }
    this.#flush(); return this;
  }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  // ---- 재료 등록과 미리 굽기
  /** {이름: () => Float32Array 또는 [왼쪽, 오른쪽]}. id 를 주면 일꾼(oven.js)이 미리 구워 둔 것을 가져다 쓴다. */
  define(map, id = "") {
    this.game = id; for (const [k, f] of Object.entries(map)) { if (this.defs.get(k) !== f) { this.defs.set(k, f); this.raw.delete(k); this.bufs.delete(k); } const x = this.shelf.get(id + "/" + k); if (x && !this.raw.has(k)) this.raw.set(k, x); } return this;
  }
  /** 일꾼이 구워 보낸 파형을 받아 둔다. 지금 열린 게임 것이면 바로 쓸 수 있게 꽂는다. */
  stock(id, name, x) { if (id !== "base") this.shelf.set(id + "/" + name, x); if ((id === "base" || id === this.game) && this.defs.has(name) && !this.raw.has(name)) this.raw.set(name, x); }
  /** 이 이름들이 다 구워졌는가 */
  ready(names) { return names.every((n) => this.raw.has(n)); }
  /** 파형 계산. 오디오 장치가 없어도 되므로 첫 터치 전에 미리 끝내 둘 수 있다. */
  bake(name) { let x = this.raw.get(name); if (x) return x; const f = this.defs.get(name); if (!f) { console.warn("없는 소리:", name); return null; } x = f(); if (x instanceof Float32Array) x = [x]; this.raw.set(name, x); return x; }
  buf(name) {
    if (typeof name !== "string") return name;
    let b = this.bufs.get(name); if (b) return b; const x = this.bake(name); if (!x) return null;
    b = this.ctx.createBuffer(x.length, x[0].length, SR); x.forEach((c, i) => b.copyToChannel(c, i)); this.bufs.set(name, b); return b;
  }
  /** 화면이 멈추지 않게 조금씩 나눠 굽고, 장치가 있으면 바로 틀 수 있는 모양으로 담아 둔다. */
  async prebake(names) { for (const n of [...Object.keys(NOISES), ...names]) if (!(this.ctx ? this.bufs : this.raw).has(n) && this.defs.has(n)) { this.ctx ? this.buf(n) : this.bake(n); await new Promise((r) => setTimeout(r, 4)); } }

  // ---- 틀기
  /**
   * 구운 소리를 튼다. o: g 크기, rate 빠르기(=음높이), det 무작위 음높이 흔들림(기본 0.03),
   * pan -1..1, send 울림, t 몇 초 뒤, lp 저역통과 Hz, bus "sfx"|"amb"|"top", gap 같은 소리 최소 간격
   */
  play(name, o = {}) {
    if (this.log) this.log.push({ at: +this.clock.toFixed(3), name, g: o.g ?? 1, rate: o.rate ?? 1, t: o.t ?? 0 });
    if (!this.awake || this.voices > this.#room(o)) return null;
    const now = this.ctx.currentTime, t = now + (o.t ?? 0), key = typeof name === "string" ? name : "?"; if (!(o.t > 0)) { if (now - (this.last.get(key) ?? -1) < (o.gap ?? 0.012)) return null; this.last.set(key, now); }
    const b = this.buf(name); if (!b) return null;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (o.det ?? 0.03)); g.gain.value = (o.g ?? 1) * (1 + (Math.random() * 2 - 1) * 0.06);
    this.#route(s, g, o); s.start(t, o.from ?? 0); this.voices++; s.onended = () => { this.voices--; g.disconnect(); }; return s;
  }
  /** 한꺼번에 낼 수 있는 소리 수. 붐빌 때는 작은 소리부터 버린다. */
  #room(o) { return o.prio || o.bus === "top" ? 110 : (o.g ?? 1) < 0.3 ? 46 : 72; }
  #route(src, g, o) {
    let n = src; if (o.lp) { const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; n.connect(f); n = f; }
    n.connect(g); n = g; if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); n.connect(p); n = p; }
    n.connect(this[o.bus ?? "sfx"]); if (o.send) { const s = this.ctx.createGain(); s.gain.value = o.send; n.connect(s); s.connect(this.send); }
  }
  /** 실시간 전자음. o: f 시작Hz, to 끝Hz, type, a, h, d, g, t, pan, send, lp, bus */
  osc(o) {
    if (this.log) this.log.push({ at: +this.clock.toFixed(3), name: "osc", g: o.g ?? 0.3, rate: o.f, t: o.t ?? 0 });
    if (!this.awake || this.voices > this.#room(o)) return; const t = this.ctx.currentTime + (o.t ?? 0), a = o.a ?? 0.003, h = o.h ?? 0, d = o.d ?? 0.2, G = o.g ?? 0.3, s = this.ctx.createOscillator(), g = this.ctx.createGain();
    s.type = o.type ?? "sine"; s.frequency.setValueAtTime(o.f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + (o.slide ?? a + h + d));
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(G, t + a); g.gain.setValueAtTime(G, t + a + h); g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + d);
    this.#route(s, g, o); s.start(t); s.stop(t + a + h + d + 0.02); this.voices++; s.onended = () => { this.voices--; g.disconnect(); };
  }
  /**
   * 계속 나는 소리(바람, 굴림, 물, 긴장음). 돌려받은 손잡이로 매 프레임 조절한다.
   * h.g(크기, 초), h.rate(빠르기, 초), h.f(필터Hz, 초), h.pan(-1..1), h.stop(초)
   */
  loop(name, o = {}) {
    const self = this, want = { g: o.g ?? 0, rate: o.rate ?? 1, f: o.f ?? 20000, pan: 0 }; let s, g, f, p, dead = false;
    const T = (param, v, sec) => { if (param && !dead && Number.isFinite(v)) param.setTargetAtTime(v, self.ctx.currentTime, Math.max(0.004, (sec ?? 0.05) / 3)); };
    const start = () => {
      const b = self.buf(name); if (!b || dead) return; const c = self.ctx; s = c.createBufferSource(); g = c.createGain(); f = c.createBiquadFilter(); p = c.createStereoPanner?.();
      s.buffer = b; s.loop = true; s.playbackRate.value = want.rate; g.gain.value = 0; f.type = o.type ?? "lowpass"; f.frequency.value = Math.min(want.f, 20000); f.Q.value = o.q ?? 0.7; s.connect(f); f.connect(g); let n = g; if (p) { p.pan.value = want.pan; g.connect(p); n = p; }
      n.connect(self[o.bus ?? "amb"]); if (o.send) { const q = c.createGain(); q.gain.value = o.send; n.connect(q); q.connect(self.send); } s.start(0, Math.random() * b.duration * 0.9); T(g.gain, want.g, 0.06);
    };
    const h = {
      g(v, sec) { want.g = v; T(g?.gain, v, sec); }, rate(v, sec) { want.rate = v; T(s?.playbackRate, v, sec); }, f(v, sec) { want.f = v; T(f?.frequency, Math.min(v, 20000), sec); }, pan(v) { want.pan = v; T(p?.pan, v, 0.05); },
      stop(sec = 0.08) { if (dead) return; T(g?.gain, 0, sec); dead = true; self.live.delete(h); self.wait.delete(start); try { s?.stop(self.ctx.currentTime + sec + 0.1); } catch { /* 이미 멈춤 */ } },
    };
    this.live.add(h); if (this.awake) start(); else this.wait.add(start); return h;
  }
  /** 박자 맞춰 부르기. step() 은 다음 칸까지의 초를 돌려준다. fn(칸번호, 몇초뒤) 안에서 play(..., {t}) 로 예약한다. */
  seq(step, fn) {
    const q = { i: 0, next: this.t + 0.05, on: true, stop: () => { q.on = false; this.seqs.delete(q); } }; q.run = () => { if (!q.on || !this.ctx || (this.ctx.state !== "running" && !this.offline)) { q.next = Math.max(q.next, this.t + 0.02); return; } if (this.t - q.next > 0.3) q.next = this.t + 0.02; while (q.next < this.t + 0.1) { fn(q.i++, Math.max(0, q.next - this.t)); q.next += Math.max(0.02, step()); } }; this.seqs.add(q); return q;
  }
  /** 매 프레임 껍데기가 부른다. */
  frame(dt) { this.clock += dt; this.#flush(); for (const q of this.seqs) q.run(); }
  stopAll() { for (const h of [...this.live]) h.stop(0.05); for (const q of [...this.seqs]) q.stop(); if (this.ctx) { this.muffle(0, 0.02); for (const n of [this.hushG, this.wetH]) { n.gain.cancelScheduledValues(this.t); n.gain.setValueAtTime(1, this.t); } this.amb.gain.cancelScheduledValues(this.t); this.amb.gain.setValueAtTime(1, this.t); } }

  // ---- 극적인 정적
  /** 배경음만 level 로 낮췄다가 돌아온다. */
  duck(level = 0.2, hold = 0.2, rel = 0.4) { if (!this.ctx) return; const g = this.amb.gain, t = this.t; g.cancelScheduledValues(t); g.setTargetAtTime(level, t, 0.012); g.setTargetAtTime(1, t + hold, rel / 3); }
  /** top 버스만 남기고 울림까지 전부 조용히. 터지기 직전의 숨 멎는 순간에. delay 초 뒤에 시작할 수도 있다. */
  hush(hold = 0.2, rel = 0.05, level = 0.02, delay = 0) {
    if (this.log) this.log.push({ at: +this.clock.toFixed(3), name: "(정적)", g: level, rate: 1, t: hold }); if (!this.ctx) return; const t = this.t + delay;
    for (const n of [this.hushG, this.wetH]) { const g = n.gain; g.cancelScheduledValues(t); g.setTargetAtTime(level, t, 0.008); g.setTargetAtTime(1, t + hold, Math.max(0.004, rel / 3)); }
  }
  /** 먹먹하게(물속, 집중). freq 0 이면 원래대로. */
  muffle(freq = 0, sec = 0.15) { if (!this.ctx) return; const f = this.lp.frequency, t = this.t; f.cancelScheduledValues(t); f.setTargetAtTime(freq || 20000, t, Math.max(0.005, sec / 3)); }
}
