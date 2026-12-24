// 연출 감독: Night(규칙)가 내보내는 사건을 하나씩 받아 카드·엽전·도깨비·카메라·소리·글로 옮긴다.
import { Vector3, Quaternion } from '../vendor/three.js';
import { Night, LEVELS, chipsFor } from './game/holdem.js';
import { decide } from './game/ai.js';
import { describe, HAND_NAMES } from './game/evaluator.js';
import { mulberry32 } from './game/cards.js';
import { pick, NARRATION } from './game/lines.js';
import { Ease, clamp } from './core/time.js';
import { TABLE_Y, FIRE_COLORS, CARD_H } from './config.js';
import { COIN_H } from './render/coins.js';
import { U } from './render/material.js';
import { brief } from './ui/hud.js';

export const SEATS = [
  { id: 'player', name: '나그네', human: true, stack: 2000 }, { id: 'yangban', name: '허생원', stack: 2000 }, { id: 'gaksi', name: '연화 각시', stack: 2000 }, { id: 'beom', name: '범 영감', stack: 2000 },
];
const GA = ['가', '이', '가', '이'], MAIN = { 1: 2, 2: 4, 3: 3, 7: 4 };   // GA: 이름 뒤의 이/가, MAIN: 족보를 이루는 장수(나머지는 키커)
/** 바닥 패만으로 된 족보인가: 그러면 모두의 것이다 */
const onBoard = (d, board) => d.cat > 0 && board.length > 2 && d.best.slice(0, MAIN[d.cat] || 5).every(c => board.includes(c));
/** 같은 족보끼리 겨뤄 졌을 때 어디서 갈렸는지 */
const whyLost = (me, win) => { if (me.cat !== win.cat || me.score >= win.score) return ''; const n = { 1: 1, 2: 2, 3: 1, 7: 1 }[me.cat] || 0, top = v => v >> (20 - 4 * n); return n && top(me.score) === top(win.score) ? `같은 ${HAND_NAMES[win.cat]}지만 키커에서 졌습니다` : `더 높은 ${win.cat ? HAND_NAMES[win.cat] : '패'}에 졌습니다`; };
const HOUR = { 戌: 10, 亥: 11, 子: 0, 丑: 1, 寅: 2, 卯: 3 };
const FLIP = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI), Y = new Vector3(0, 1, 0), v3 = (x, y, z) => new Vector3(x, y, z);
const won = n => n.toLocaleString('ko-KR');

export class Director {
  constructor({ stage, hud, audio }) { Object.assign(this, { stage, hud, audio, clock: stage.clock }); this.reset(); this.fast = false; }
  reset() { this.hole = [[], [], [], []]; this.board = []; this.piles = {}; this.stacks = SEATS.map(s => s.stack); this.bets = [0, 0, 0, 0]; this.pot = 0; this.folded = [false, false, false, false]; this.out = [false, false, false, false]; this.ev = null; this.level = -1; this.drama = 0; this.stats = { hands: 0, won: 0, best: null, biggest: 0 }; this.tells = []; this.potN = 1; this.rush = false; this.fast = false; this._stale = 0; }
  get L() { return this.stage.layout; }
  sp(i) { return this.stage.spirits[i]; }
  pan(i) { return [0, -.65, 0, .65][i] || 0; }
  /** 기다리되, 화면을 누르면 건너뛴다 */
  async hold(s) { if (this.rush) return; let skip; const p = new Promise(r => { skip = r; }); this._skip = skip; await Promise.race([this.clock.wait(s), p]); this._skip = null; }
  tap() { if (this._skip) this._skip(); else if (this.stage.playing && !this.waiting && !this.rush) { this.clock.speed = 2.7; clearTimeout(this._slow); this._slow = setTimeout(() => this.calm(), 1200); } }
  calm() { clearTimeout(this._slow); this.clock.speed = this.rush ? 8 : (this.base || 1) * (this.fast ? 1.7 : 1); }
  /** 접은 뒤 남은 판을 빨리 감는다 */
  hurry() { if (!this.fast || this.rush) return; this.rush = true; this.hud.skippable(false); this._skip?.(); this.calm(); }
  /** 불꽃의 낌새: 허생원은 치솟고, 연화는 얼어붙고, 범 영감은 까물거린다 */
  showTell(i, T) { const weak = Math.max(0, -T.flame); this.sp(i).setTell({ pitch: T.pose * .26, flare: Math.max(0, T.flame), calm: i === 1 ? weak * .6 : 0, still: i === 2 ? weak : 0, gutter: i === 3 ? weak : 0, power: i === 2 ? 1 + Math.max(0, T.flame) * .2 : 1 + T.flame * .20, roll: T.pose > .3 ? .05 : 0 }); }
  /** 정자에 들어선 나그네를 맞는 말 */
  greet() { [2, 1, 3].filter(i => !this.out[i]).forEach((i, k) => this.clock.wait(.2 + k * 1.15).then(() => { this.stage.spirits[i].gaze.set(0, 1.15, 1.6); this.stage.spirits[i].nod = 1; if (k !== 1) this.say(i, 'greet', 1); })); }

  // ───────────── 한 밤 ─────────────
  async night({ seed = (Math.random() * 2 ** 31) | 0, deckFor = null, seats = SEATS, onEvent, from = null, stats } = {}) {
    this.reset(); if (from) Object.assign(this.stats, stats); this.rng = mulberry32(seed); const N = this.N = new Night({ seats, rng: mulberry32(seed ^ 0x5bd1e995), deckFor, from }); const it = N.run(); let r = it.next();
    this.running = true; while (!r.done && this.running) { this.ev = r.value; onEvent?.(r.value); const f = this['on_' + r.value.type]; const reply = f ? await f.call(this, r.value) : undefined; if (this._stale) { this._stale--; this.relayout(false); } r = it.next(reply); } this.running = false; return this.result;
  }
  async on_nightStart(e) { e.seats.forEach(s => { this.stacks[s.seat] = s.stack; this.out[s.seat] = !s.stack; this.hud.seat(s.seat, { name: s.name, stack: s.stack, out: !s.stack }); }); for (let i = 0; i < 4; i++) this.restack('bank' + i, this.stacks[i], this.L.bank(i), i, { drop: true }); this.audio.play('coinPour', { gain: .5 }); await this.clock.wait(.9); }
  async on_level(e) {
    this.level = e.index; this.stage.setHour(HOUR[e.branch]); this.stage.setWatch(e.index); this.audio.setNight?.(e.index / 4); this.audio.play(e.index ? 'levelUp' : 'jing', { gain: e.index ? 1 : .7 }); this.hud.level(e); this.stage.table.pulse(1);
    if (e.index) { this.stage.rig.go('sky', 1.5); } this.hud.banner({ over: `${e.hour} ${e.branch}時`, main: e.name, sub: `블라인드 ${won(e.sb)} / ${won(e.bb)}`, note: NARRATION.level[e.index].replace(/^[^,]+, /, ''), kind: 'level' }, 2.5); await this.hold(e.index ? 2.8 : 2.2); this.stage.rig.go('table', 1.3); await this.clock.wait(.35); if (e.index) this.say(this.lively(), 'level', 1);
  }
  lively() { const a = [1, 2, 3].filter(i => !this.out[i]); return a[(this.rng() * a.length) | 0]; }
  async on_handStart(e) {
    this.onSave?.({ from: this.N.at, stats: { ...this.stats } }); this.fast = this.rush = false; this.calm(); this.stats.hands++; this.hand = e; this.gained = 0; this.tells = []; this.potN = 1; this.folded = [0, 1, 2, 3].map(i => !e.active.includes(i)); this.bets.fill(0); this.pot = 0; { const S = e.stacks, me = S[0], up = S.filter(v => v > me).length, total = LEVELS.length * e.handsPerLevel; this.hud.hand({ n: e.handNo, total, per: e.handsPerLevel, place: S.every(v => v === me) ? 0 : up + 1 }); if (e.handNo === total) this.hud.toast('마지막 판입니다. 이 판이 끝나면 첫닭이 웁니다', 3.4); } this.hud.pot(0); this.hud.mine(null); for (let i = 0; i < 4; i++) { this.hud.seat(i, { folded: this.folded[i] && !this.out[i], out: this.out[i], act: '', dealer: e.button === i, stack: e.stacks[i], turn: false, equity: null, hand: null }); if (i && !this.out[i]) this.sp(i).setTell({ pitch: 0, flare: 0, calm: 0, power: 1, lean: 0, roll: 0 }); }
    this.stage.potAside = false; this.stage.moveButton(e.button, this.clock); this.stage.table.stars(0, this.clock); await this.clock.wait(.35);
  }

  // ───────────── 엽전 ─────────────
  poses(center, coins, seat = 0, cols = 4) { // 액면별 기둥으로 쌓는다
    const by = {}; coins.forEach(c => (by[c.v] ||= []).push(c)); const stacks = []; for (const v of Object.keys(by).map(Number).sort((a, b) => b - a)) for (let i = 0; i < by[v].length; i += 8) stacks.push(by[v].slice(i, i + 8)); const n = stacks.length, w = Math.min(cols, Math.max(1, Math.ceil(Math.sqrt(n * 1.7)))), out = [];
    const d = this.L.dir(seat), yaw = Math.atan2(d.x, d.z), r = v3(Math.cos(yaw), 0, -Math.sin(yaw)); stacks.forEach((st, k) => { const row = Math.floor(k / w), inRow = Math.min(w, n - row * w), x = (k % w - (inRow - 1) / 2) * .0605 + (row % 2) * .010, z = (row - (Math.ceil(n / w) - 1) / 2) * .056; st.forEach((c, j) => { const e = c.rnd; const p = center.clone().addScaledVector(r, x + (Math.sin(e * 91 + j * 2.1)) * .0016).addScaledVector(d, z + Math.cos(e * 73 + j * 1.7) * .0016); p.y = TABLE_Y + j * COIN_H + .0004; out.push([c, p, new Quaternion().setFromAxisAngle(Y, e * 6.283)]); }); }); return out;
  }
  pile(key, center, seat) { return this.piles[key] ||= { coins: [], center, seat }; }
  /** 더미를 금액에 맞게 다시 쌓는다(남는 닢은 사라지고 모자란 닢은 나타난다) */
  restack(key, amount, center, seat, { drop = false, max = 26, dur = .28 } = {}) {
    const P = this.pile(key, center, seat); P.center = center; P.seat = seat; const want = {}; chipsFor(amount, max).forEach(c => { want[c.value] = c.count; }); const keep = []; for (const c of P.coins) { if (want[c.v] > 0) { want[c.v]--; keep.push(c); } else { this.clock.to(.16, k => { c.s = 1 - k; }).then(() => this.stage.coins.free(c)); } }
    const add = []; for (const v in want) for (let i = 0; i < want[v]; i++) { const c = this.stage.coins.spawn(+v, center); if (c) { add.push(c); keep.push(c); } } P.coins = keep; const order = this.poses(center, keep, seat); order.forEach(([c, p, q], i) => { if (add.includes(c)) { if (drop) { c.s = 1; c.pos.copy(p).add(v3(0, .35 + i * .006, 0)); c.q.setFromAxisAngle(v3(1, 0, 0), c.rnd * 5); this.glide(c, p, q, .30 + i * .013, { arc: 0, ease: Ease.in, delay: i * .010 }); } else { c.pos.copy(p); c.q.copy(q); c.s = 0; this.clock.to(.2, k => { c.s = k; }); } } else this.glide(c, p, q, dur, { arc: .01 }); });
  }
  glide(c, p, q, dur, { arc = .12, spin = 0, ease = Ease.io, delay = 0 } = {}) { const p0 = c.pos.clone(), q0 = c.q.clone(), ax = v3(Math.sin(c.rnd * 50), 0, Math.cos(c.rnd * 50)), sq = new Quaternion(); return this.clock.to(dur, (k, t) => { c.pos.lerpVectors(p0, p, k); c.pos.y += arc * 4 * t * (1 - t); c.q.slerpQuaternions(q0, q, k); if (spin) c.q.premultiply(sq.setFromAxisAngle(ax, spin * (1 - t) * Math.sin(Math.PI * t))); }, { ease, delay }); }
  /** seat 의 밑천에서 amount 만큼 앞으로 던진다 */
  async throwBet(seat, amount, { hard = false } = {}) {
    const bank = this.piles['bank' + seat], B = this.pile('bet' + seat, this.L.bet(seat), seat), chips = chipsFor(amount, hard ? 18 : 12), fresh = []; const from = bank ? bank.center : this.L.bank(seat); for (const c of chips) for (let i = 0; i < c.count; i++) { const k = this.stage.coins.spawn(c.value, from.clone().add(v3((this.rng() - .5) * .07, .02 + this.rng() * .05, (this.rng() - .5) * .07))); if (k) fresh.push(k); }
    B.coins.push(...fresh); this.restack('bank' + seat, this.stacks[seat], from, seat); const jobs = []; let n = 0; for (const [c, p, q] of this.poses(B.center, B.coins, seat)) { if (fresh.includes(c)) { const d = n * (hard ? .018 : .034), i = n++; jobs.push(this.glide(c, p, q, hard ? .46 : .38, { arc: hard ? .20 : .11 + this.rng() * .05, spin: 2.4 + this.rng() * 3, delay: d, ease: Ease.out }).then(() => { if (i < 7) this.audio.play(i % 3 === 2 ? 'coinStack' : 'coin', { pan: this.pan(seat) * .7, gain: .35 + this.rng() * .25, rate: .92 + this.rng() * .2 }); })); } else jobs.push(this.glide(c, p, q, .2, { arc: 0 })); } if (hard) this.audio.play('coinPour', { pan: this.pan(seat) * .7, gain: .8 }); await Promise.all(jobs);
  }
  setBet(i, v) { this.bets[i] = v; this.hud.bet(i, v); }
  async on_blind(e) { this.stacks[e.seat] = e.stack; this.hud.seat(e.seat, { stack: e.stack, act: e.allIn ? '올인!' : e.kind === 'sb' ? '스몰 블라인드' : '빅 블라인드', kind: e.allIn ? 'allin' : 'blind' }); if (e.seat === 0) this.hud.toast(`${e.kind === 'sb' ? '스몰' : '빅'} 블라인드 ${won(e.amount)}냥을 냈습니다`, 2); this.pot += e.amount; this.setBet(e.seat, e.bet); this.hud.pot(this.pot); await this.throwBet(e.seat, e.amount); }

  // ───────────── 카드 ─────────────
  move(c, to, dur, { arc = .06, ease = Ease.io3, delay = 0, bend = 0 } = {}) { const m = c.mesh, p0 = m.position.clone(), q0 = m.quaternion.clone(), s0 = m.scale.x, s1 = to.s ?? 1, q1 = to.down ? to.q.clone().multiply(FLIP) : to.q.clone(); let st = false; c.home = { pos: to.pos.clone(), q: q1.clone(), s: s1 }; const id = c.mv = (c.mv || 0) + 1; return this.clock.to(dur, (k, t) => { if (c.mv !== id) return; if (!st) { p0.copy(m.position); q0.copy(m.quaternion); st = true; } m.position.lerpVectors(p0, to.pos, k); m.position.y += arc * 4 * t * (1 - t); m.quaternion.slerpQuaternions(q0, q1, k); m.scale.setScalar(s0 + (s1 - s0) * k); c.u.uBend.value.x = bend * Math.sin(Math.PI * t); }, { ease, delay }); }
  /** 제자리에서 뒤집어 앞면을 보인다 */
  flip(c, card, to, dur = .55, { lift = .09, delay = 0 } = {}) { const m = c.mesh, p0 = m.position.clone(), s0 = m.scale.x, qa = m.quaternion.clone(), qb = to.q.clone(); const id = c.mv = (c.mv || 0) + 1; let set = false; const mid = new Quaternion(), rot = new Quaternion(); c.home = { pos: to.pos.clone(), q: qb.clone(), s: to.s ?? 1 }; this.clock.wait(delay).then(() => this.audio.play('cardFlip', { gain: .7, pan: clamp(to.pos.x) }));
    return this.clock.to(dur, (k, t) => { if (!set) { this.stage.cards.setFace(c, card); p0.copy(m.position); qa.copy(m.quaternion); set = true; } if (c.mv !== id) return; const a = Math.PI * (1 - k); mid.copy(qa).multiply(FLIP).slerp(qb, k); m.quaternion.copy(mid).multiply(rot.setFromAxisAngle(Y, a)); m.position.lerpVectors(p0, to.pos, k); m.position.y += lift * 4 * t * (1 - t); m.scale.setScalar(s0 + ((to.s ?? 1) - s0) * k); c.u.uBend.value.y = 3.2 * Math.sin(Math.PI * t) * (1 - k); }, { ease: Ease.io3, delay }); }
  deckTop() { const d = this.L.deck; return { pos: d.pos.clone().add(v3(0, .019, 0)), q: d.q.clone() }; }
  fromDeck(card = null) { const c = this.stage.cards.spawn(card), t = this.deckTop(); c.mesh.position.copy(t.pos); c.mesh.quaternion.copy(t.q); return c; }
  async on_hole(e) {
    const jobs = []; let i = 0; for (const [seat, k] of e.order) { const delay = i++ * .145, mine = seat === 0, card = mine ? e.cards[0][k] : null; jobs.push((async () => { await this.clock.wait(delay); const c = this.fromDeck(null); c.owner = seat; c.role = 'hole'; this.hole[seat][k] = c; c.wisp = this.stage.carry(c, seat ? FIRE_COLORS[seat] : [1.5, .80, .30], mine ? .036 : .044); this.audio.play('cardDeal', { pan: this.pan(seat), gain: .55, rate: .95 + this.rng() * .12 }); const at = () => mine ? this.L.hand(k) : this.L.hole(seat, k); await this.move(c, { ...at(), down: mine }, mine ? .52 : .44, { arc: mine ? .16 : .10, bend: 2.2, ease: Ease.io }); c.u.uFloat.value = 1; if (mine) await this.flip(c, card, at(), .46, { lift: .03, delay: k ? .02 : .10 }); })()); } await Promise.all(jobs); this.mine = e.cards[0] || null; this.showMine(); await this.clock.wait(.15);
  }
  showMine() { if (!this.mine || this.folded[0]) return this.hud.mine(null); const b = this.boardCards || [], d = describe(this.mine, b); this.hud.mine({ ...d, shared: onBoard(d, b) }); }
  async on_street(e) {
    this.hud.clearActs(this.folded[0]); this.boardCards = e.board; const jobs = [], start = e.board.length - e.cards.length; [1, 2, 3].forEach(i => { if (!this.out[i]) this.sp(i).gaze.set(0, .42, 0); }); this.stage.table.stars(e.board.length, this.clock); if ((e.name !== 'flop' || this.drama) && !this.rush) this.stage.rig.go('board', .8);
    if (this.drama && e.name !== 'flop') { this.audio.play('heartbeat', { gain: .9 }); await this.clock.wait(e.name === 'river' ? .95 : .55); }
    e.cards.forEach((card, j) => { const k = start + j, c = this.fromDeck(null); c.role = 'board'; this.board[k] = c; const d = j * .13; jobs.push((async () => { await this.clock.wait(d); this.audio.play('cardSlide', { gain: .5 }); await this.move(c, { ...this.L.board(k), down: true }, .46, { arc: .07, bend: 1.6 }); await this.flip(c, card, this.L.board(k), this.drama ? .75 : .5, { lift: .07 }); c.u.uFloat.value = .8; this.stage.sparkle(this.L.board(k).pos, [1, .74, .34], 10); this.stage.table.pulse(.35); })()); }); await Promise.all(jobs); this.showMine(); await this.clock.wait(this.drama ? .7 : .28); if (!this.drama) this.stage.rig.go('table', 1.1);
  }

  // ───────────── 차례와 행동 ─────────────
  look(at, except = 0) { for (const i of [1, 2, 3]) if (!this.out[i] && i !== except) this.sp(i).gaze.copy(at).add(v3((this.rng() - .5) * .2, 0, 0)); }
  async on_turn(e) {
    this.hud.turn(e.seat); const me = e.seat === 0; const p = me ? v3(0, 1.1, 1.5) : this.sp(e.seat).anchor(1.1); this.look(p, e.seat);
    if (me) { this.fast = false; this.calm(); this.waiting = true; this.audio.play('uiHover', { gain: .4 }); this.stage.focusHand(1); const view = this.N.view(0), T = e.legal.toCall; this.onAsk?.(this.mine, e.board, view.nOpponents, T ? T / (view.winnable + T) : null); if (!this.hinted && !this.autoplay) { this.hinted = 1; this.hud.toast('불꽃과 고갯짓에 도깨비의 속마음이 비칩니다', 5.5, true); } const [a, b] = this.hole[0]; [a, b].forEach(c => c && this.clock.to(.35, k => { c.u.uGlow.value = .24 * k; })); const r = this.autoplay ? (await this.clock.wait(.35), this.autoplay(view)) : await this.hud.ask(e, { bb: this.hand.bb, hole: this.mine }); this.hud.odds(null); [a, b].forEach(c => c && this.clock.to(.25, k => { c.u.uGlow.value *= 1 - k; })); this.waiting = false; this.stage.focusHand(0); return r; }
    const s = this.sp(e.seat), key = SEATS[e.seat].id; await new Promise(r => setTimeout(r, 0)); const d = decide(this.N.view(e.seat), key, this.rng, { samples: this.stage.eng.tierName === 'low' ? 320 : 520 }); const T = d.tell; s.gaze.set(0, .5, .15); s.want.leanZ = .05; this.tells[e.seat] = T; this.showTell(e.seat, T); s.want.arm = .25; if (Math.abs(T.pose) > .5) this.audio.play('maskCreak', { pan: this.pan(e.seat), gain: .35 }); if (T.flame > .5) this.audio.play('flameWhoosh', { pan: this.pan(e.seat), gain: .4 });
    if (d.think > 2300 && this.rng() < .4) this.say(e.seat, 'think'); await this.clock.wait(Math.min(2.6, d.think / 1000 * .72)); s.want.leanZ = 0; return d.action;
  }
  async on_action(e) {
    const s = e.seat ? this.sp(e.seat) : null; this.stacks[e.seat] = e.stack; this.hud.turn(-1); const pan = this.pan(e.seat); const label = { fold: '접기', check: '체크', call: `콜 ${won(e.amount)}`, bet: `걸기 ${won(e.to)}`, raise: `${won(e.to)}으로 올리기` }[e.kind]; this.hud.seat(e.seat, { stack: e.stack, act: e.allIn ? '올인!' : label, kind: e.allIn ? 'allin' : e.kind });
    if (e.kind === 'fold') { this.folded[e.seat] = true; this.hud.seat(e.seat, { folded: true }); if (s) { s.want.arm = 0; this.audio.play('foldSigh', { pan: this.pan(e.seat), gain: .8 }); if (this.rng() < .30) this.say(e.seat, 'fold'); } await this.burnHand(e.seat); if (e.seat === 0) { this.hud.mine(null); this.fast = true; this.calm(); if ([1, 2, 3].filter(i => !this.folded[i] && !this.out[i]).length > 1) this.hud.skippable(true); if (this.rng() < .30) this.say(this.lively(), 'playerFold'); } if (s) s.setTell({ pitch: -.10, flare: 0, calm: .5, power: .62 }); return; }
    if (e.kind === 'check') { this.audio.play('knock', { pan, gain: .8 }); if (s) { s.want.arm = .9; s.nod = 1; await this.clock.wait(.16); s.want.arm = .1; } this.stage.table.knock(this.L.bet(e.seat)); if (s && this.rng() < .14) this.say(e.seat, 'check'); await this.clock.wait(.30); return; }
    this.pot = e.pot; this.setBet(e.seat, e.bet); this.hud.pot(e.pot); if (s) { s.want.arm = 1; s.want.leanZ = e.allIn ? .10 : .05; }
    if (e.allIn) { this.audio.play('flameWhoosh', { pan, gain: 1 }); this.audio.play('buk', { gain: 1 }); if (s) { s.want.power *= 1.25; this.say(e.seat, 'allin', 1); await this.closeup(e.seat); } else this.clock.wait(.7).then(() => { const o = [1, 2, 3].filter(i => !this.folded[i] && !this.out[i]); if (o.length) this.say(o[(this.rng() * o.length) | 0], 'playerAllin', 1); }); if (!this.rush) this.hud.banner({ over: SEATS[e.seat].name, main: '올인', sub: `${won(e.to)}냥`, kind: 'allin' }, 1.6); this.stage.shake(.5); this.setDrama(.55); await this.throwBet(e.seat, e.amount, { hard: true }); await this.clock.wait(.55); } else { if (s && this.rng() < (e.kind === 'call' ? .16 : .34)) this.say(e.seat, e.kind !== 'call' && this.tells[e.seat]?.bluff ? 'bluff' : e.kind); await this.throwBet(e.seat, e.amount); }
    if (s) { s.want.arm = 0; s.want.leanZ = 0; } await this.clock.wait(.16);
  }
  /** 올인하는 도깨비의 탈을 한 번 가까이 본다 */
  async closeup(i, hold = 1.05) { const s = this.sp(i), g = s.gaze.clone(), r = this.stage.rig; if (this.stage.reduced || this.rush) return; this.hud.cine(true); s.gaze.set(0, 1.15, 1.9); await r.go('s' + i, .75); await this.hold(hold); s.gaze.copy(g); this.hud.cine(false); r.go('table', .85); await this.clock.wait(.35); }
  say(i, cat, force = 0) { if (!i || this.out[i] || this.rush) return; const now = this.clock.t; if (!force && now - (this._said || -9) < 3.2) return; const line = pick(SEATS[i].id, cat, this.rng); if (!line) return; this._said = now; this.hud.say(i, line); this.audio.play('stir', { who: i - 1, pan: this.pan(i), gain: .8 }); this.sp(i).talk = Math.min(2.6, .5 + line.length * .07); }
  async burnHand(seat) {
    const cs = this.hole[seat].filter(Boolean); this.hole[seat] = []; if (!cs.length) return; this.audio.play('cardBurn', { pan: this.pan(seat), gain: .8 }); const col = FIRE_COLORS[seat], s = seat ? this.sp(seat) : null; if (s) s.st.flare = 1.1;
    await Promise.all(cs.map(async (c, k) => { c.u.uBurnCol.value.set(...col); const p = c.mesh.position.clone(); if (s) p.lerp(s.anchor(.98), .62).add(v3((k - .5) * .05, .05, 0)); else p.add(v3((k - .5) * .02, .10, -.10)); const q = c.mesh.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(v3(.3, 0, 1).normalize(), (k ? -1 : 1) * .35)); this.move(c, { pos: p, q, s: c.mesh.scale.x * .92 }, 1.0, { arc: 0, ease: Ease.out }); let last = 0; await this.clock.to(1.0, (v, t) => { c.u.uBurnV.value = v; if (t - last > .05) { last = t; this.stage.sparks.burst(c.mesh.position, 4, col, { speed: .12, up: .35, life: .9, size: .0032, spread: .10, gain: 5 }); } }, { ease: Ease.io, delay: k * .06 }); this.stage.cards.free(c); }));
  }
  async on_uncalled(e) { this.stacks[e.seat] = e.stack; const B = this.piles['bet' + e.seat]; this.setBet(e.seat, Math.max(0, this.bets[e.seat] - e.amount)); this.pot -= e.amount; this.hud.pot(this.pot); this.hud.seat(e.seat, { stack: e.stack }); if (B) this.restack('bet' + e.seat, this.bets[e.seat], B.center, e.seat, { max: 12 }); this.restack('bank' + e.seat, e.stack, this.L.bank(e.seat), e.seat); this.audio.play('coin', { pan: this.pan(e.seat) }); await this.clock.wait(.35); }
  async on_collect(e) {
    const P = this.pile('pot', this.L.pot, 0); let moved = []; for (let i = 0; i < 4; i++) { const b = this.piles['bet' + i]; if (b?.coins.length) { moved.push(...b.coins); b.coins = []; } this.setBet(i, 0); } this.pot = e.total; this.potN = e.pots.length; this.stage.potAside = true; this.hud.pot(e.total, e.pots.map(p => ({ amount: p.amount, names: p.eligible.map(i => i ? SEATS[i].name.split(' ')[0] : '나').join('·') }))); if (!moved.length) return; P.coins.push(...moved); const ps = this.poses(P.center, P.coins, 0, 7); this.audio.play('coinPour', { gain: .6 }); await Promise.all(ps.map(([c, p, q], i) => this.glide(c, p, q, .42, { arc: moved.includes(c) ? .09 : 0, spin: moved.includes(c) ? 2 : 0, delay: (i % 9) * .018 }))); if (P.coins.length > 34) this.restack('pot', e.total, P.center, 0, { max: 32 }); this.hud.clearActs(true); await this.clock.wait(.12);
  }

  // ───────────── 승부 ─────────────
  setDrama(v) { this.drama = v; this.stage.setDrama(v); this.audio.setTension?.(v); if (v >= 1) this.audio.setScene?.('allin'); else if (!v) this.audio.setScene?.('table'); }
  async open(seat, cards, { quick = false } = {}) { const cs = this.hole[seat]; if (!cs.length || cs[0].shown) return; cs.forEach(c => { c.shown = true; }); if (seat) { this.sp(seat).want.arm = .6; await Promise.all(cs.map((c, k) => this.flip(c, cards[k], this.L.show(seat, k), quick ? .45 : .62, { lift: .08, delay: k * .08 }))); this.sp(seat).want.arm = 0; } else { this.audio.play('cardSlide', { gain: .5 }); await Promise.all(cs.map((c, k) => { c.u.uFloat.value = .6; return this.move(c, this.L.show(0, k), .6, { arc: .05, delay: k * .05 }); })); cs.forEach(c => this.stage.sparkle(c.mesh.position, [1, .8, .45], 5)); } }
  async on_reveal(e) { if (!this.folded[0]) { this.fast = this.rush = false; this.hud.sweat(true); } this.hud.clearActs(true); this.calm(); this.setDrama(1); this.stage.rig.go('allin', 1.4); this.audio.play('jing', { gain: .8 }); this.audio.play('rumble', { gain: .7 }); await this.clock.wait(.35); await Promise.all(Object.entries(e.hands).map(([s, c]) => this.open(+s, c))); this.equity(e.equity); await this.clock.wait(1.0); }
  equity(q) { for (const s in q) { if (+s) this.hud.seat(+s, { equity: q[s] }); else this.hud.odds(q[s] / 100); if (+s) { const sp = this.sp(+s), k = q[s] / 100; sp.setTell({ pitch: (k - .45) * .55, power: .75 + k * .75, flare: Math.max(0, k - .4), calm: k < .2 ? .7 : 0 }); } } }
  async on_equity(e) { this.equity(e.equity); await this.clock.wait(.65); }
  async on_showdown(e) {
    this.hud.clearActs(true); this.hud.odds(null); this.hud.sweat(false); if (!this.folded[0]) this.fast = this.rush = false; this.calm(); this.stage.rig.go(this.drama ? 'allin' : 'table', .9); this.audio.play('buk', { gain: .7 }); this.evals = {}; for (const s of e.order) { const h = e.hands[s]; await this.open(s, h.cards, { quick: true }); this.evals[s] = h.eval; this.hud.seat(s, { hand: h.eval.name, sub: brief(h.eval.detail), equity: null }); if (s === 0) this.hud.mine({ ...h.eval, shared: onBoard(h.eval, this.boardCards || []) }); await this.clock.wait(.42); }
  }
  async on_award(e) {
    const main = e.winners[0], sids = e.winners.map(w => w.seat), mine = sids.includes(0); const own = s => this.evals?.[s]?.best || e.eval.best; if (e.eval) { const best = new Set(sids.flatMap(own)); const all = [...this.board, ...this.hole.flat()].filter(Boolean); for (const c of all) { const win = c.id != null && best.has(c.id) && (c.role === 'board' || sids.includes(c.owner)); const u = c.u; this.clock.to(.45, k => { u.uGlow.value = win ? k : u.uGlow.value * (1 - k); u.uDim.value = win ? 1 : 1 - .62 * k; }); if (win && c.home) this.move(c, { pos: c.home.pos.clone().add(v3(0, .022, .006)), q: c.home.q, s: c.home.s * 1.05 }, .4, { arc: 0, ease: Ease.back }); } }
    if (e.eval) { const s = mine ? 0 : main.seat; this.constellate(new Set(own(s)), [s], mine); }
    const total = e.winners.reduce((a, w) => a + w.amount, 0), my = e.winners.find(w => w.seat === 0)?.amount || 0, split = sids.length > 1, lost = e.eval && !mine && !this.folded[0] && this.evals?.[0]; for (const i of [1, 2, 3]) if (!this.out[i]) { const w = sids.includes(i); this.sp(i).setTell(w ? { pitch: .30, flare: .8, power: 1.45, calm: 0 } : { pitch: -.24, flare: 0, power: .7, calm: .4 }); if (w) this.sp(i).nod = 1; else if (!this.folded[i]) this.sp(i).shake = 1; }
    this.look(mine ? v3(0, 1.1, 1.5) : this.sp(main.seat).anchor(1.1), main.seat); if (mine) { if (!this.gained) this.stats.won++; this.gained += my; this.stats.biggest = Math.max(this.stats.biggest, this.gained); if (e.eval && (!this.stats.best || e.eval.score > this.stats.best.score)) this.stats.best = e.eval; }
    const again = this._aw && this._aw.hand === this.hand.handNo && !split && this._aw.seat === main.seat && this._aw.score === e.eval?.score, pre = this.potN > 1 ? (e.potIndex ? '곁돈, ' : '본판, ') : ''; this._aw = { hand: this.hand.handNo, seat: split ? -1 : main.seat, score: e.eval?.score };
    if (e.byFold) this.hud.toast(mine ? `모두 접었습니다. 판돈 ${won(total)}냥을 가져옵니다` : `모두 접어 ${SEATS[main.seat].name}${GA[main.seat]} ${won(total)}냥을 가져갑니다`, 3);
    else if (again) this.hud.toast(`${pre.slice(0, 2)} ${won(total)}냥도 ${mine ? '가져옵니다' : `${SEATS[main.seat].name}의 것입니다`}`, 2.6);
    else if (!this.rush) { this.hud.banner({ over: pre + (split ? sids.map(s => SEATS[s].name).join(', ') + ' 비김' : `${SEATS[main.seat].name}의 승리`), main: e.eval.name, gain: split && !my ? `각 ${won(Math.min(...e.winners.map(w => w.amount)))}` : `+${won(split ? my : total)}`, sub: brief(e.eval.detail), kind: mine ? 'win' : 'lose', cat: e.eval.cat }, mine || lost ? 3.4 : 2.8); const why = lost ? whyLost(lost, e.eval) : ''; if (why) this.hud.toast(why, 3.6); }
    this.audio.play(mine ? (total >= 1500 || e.eval?.cat >= 5 ? 'winBig' : 'winSmall') : (e.eval && !this.folded[0] ? 'lose' : 'coinStack'), { gain: .85 });
    await this.clock.wait(e.byFold || again ? .25 : .85); const P = this.piles.pot; let share = P ? P.coins.slice() : []; const k = e.potIndex > 0 ? Math.max(1, Math.round(share.length * e.amount / Math.max(1, this.pot))) : share.length; share = share.slice(-k); if (P) P.coins = P.coins.filter(c => !share.includes(c)); this.pot = Math.max(0, this.pot - e.amount); this.hud.pot(this.pot); const jobs = []; this.audio.play('coinPour', { pan: this.pan(main.seat), gain: .85 }); if (total >= 600) this.stage.flash(this.L.pot.clone().add(v3(0, .22, 0)), mine ? [1, .62, .22] : FIRE_COLORS[main.seat], .8);
    share.forEach((c, i) => { const w = e.winners[i % e.winners.length], to = this.L.bank(w.seat).add(v3((this.rng() - .5) * .08, .02 + this.rng() * .05, (this.rng() - .5) * .08)); jobs.push(this.glide(c, to, new Quaternion().setFromAxisAngle(Y, c.rnd * 6), .55 + this.rng() * .1, { arc: .16 + this.rng() * .08, spin: 4, delay: i * .012, ease: Ease.io }).then(() => this.stage.coins.free(c))); }); await Promise.all(jobs);
    for (const w of e.winners) { this.stacks[w.seat] = w.stack; this.hud.seat(w.seat, { stack: w.stack, gain: w.amount }); this.restack('bank' + w.seat, w.stack, this.L.bank(w.seat), w.seat); this.stage.sparkle(this.L.bank(w.seat).add(v3(0, .06, 0)), w.seat ? FIRE_COLORS[w.seat] : [1, .72, .3], 26); if (w.seat && this.rng() < .6) this.say(w.seat, e.byFold ? (this.tells[w.seat]?.bluff && this.rng() < .5 ? 'bluffShown' : 'winFold') : total >= 1500 ? 'bigWin' : 'win'); } if (mine && this.rng() < .5) this.say(this.lively(), 'playerWin'); else if (!mine && e.eval) { const l = [1, 2, 3].find(i => i !== main.seat && !this.folded[i] && !this.out[i]); if (l && this.rng() < .4) this.clock.wait(.9).then(() => this.say(l, 'lose', 1)); } await this.hold(e.byFold ? .8 : again ? 1 : mine || lost ? 2.6 : 1.7);
  }
  /** 이긴 다섯 장을 별자리로 잇는다. 별은 바닥 패와 이긴 이의 패가 마주 보는 모서리에 떠서 그림을 가리지 않는다 */
  constellate(best, sids, mine) {
    const cs = [...this.board, ...this.hole.flat()].filter(c => c && c.id != null && c.home && best.has(c.id) && (c.role === 'board' || sids.includes(c.owner))).slice(0, 5), col = mine ? [1.25, .80, .34] : FIRE_COLORS[sids[0]].map(v => v * .8 + .28);
    const pts = cs.map((c, i) => { const out = (c.role === 'board') === mine ? -1 : 1; return v3((i % 2 - .5) * .014, out * (CARD_H / 2 + .004 + (i % 2) * .006), .006).multiplyScalar(c.home.s).applyQuaternion(c.home.q).add(c.home.pos); });
    this.clock.wait(.38).then(() => this.stage.constel.play(pts, col, this.clock, (p, i) => { this.stage.sparks.burst(p, 5, col, { speed: .10, up: .08, life: .9, size: .0024, spread: .006, gain: 4 }); this.audio.play('star', { step: i, pan: clamp(p.x) }); }));
  }
  async on_bust(e) {
    this.fast = this.rush = false; this.calm(); if (e.seat === 0) { this.out[0] = true; this.hud.seat(0, { out: true }); return; } const s = this.sp(e.seat); this.hud.seat(e.seat, { out: true, act: '', hand: null }); this.stage.rig.go('table', .8); this.say(e.seat, 'bust', 1); this.out[e.seat] = true; s.setTell({ pitch: -.3, flare: 1.3, power: 1.6 }); this.audio.play('flameWhoosh', { pan: this.pan(e.seat), gain: 1 }); await this.clock.wait(1.5); this.hud.banner({ over: '빈손이 된 도깨비', main: SEATS[e.seat].name, sub: '불이 꺼지고 빈 옷만 남았다', kind: 'bust' }, 2.8); this.audio.play('flameOut', { pan: this.pan(e.seat), gain: 1 }); await this.stage.collapse(e.seat, this.clock); await this.hold(1.4);
  }
  async on_handEnd(e) {
    this.hud.skippable(false); this.hud.sweat(false); this.hud.odds(null); this.stage.constel.fade(this.clock); if (this.drama) this.setDrama(0); this.stage.rig.go('table', 1); this.boardCards = []; const all = [...this.board, ...this.hole.flat()].filter(Boolean); this.board = []; this.hole = [[], [], [], []]; this.hud.mine(null); this.hud.pot(0); for (let i = 0; i < 4; i++) this.hud.seat(i, { act: '', hand: null, equity: null }); const t = this.deckTop(); if (all.length) this.audio.play('cardSlide', { gain: .6 });
    await Promise.all(all.map(async (c, i) => { const d = i * .028; this.clock.to(.2, k => { c.u.uGlow.value *= 1 - k; c.u.uDim.value += (1 - c.u.uDim.value) * k; }, { delay: d }); await this.move(c, { pos: t.pos, q: t.q, s: 1 }, .48, { arc: .10, delay: d, ease: Ease.io }); c.shown = false; this.stage.cards.free(c); })); this.stacks = e.stacks.slice(); for (const k in this.piles) if (k.startsWith('bet') || k === 'pot') { this.piles[k].coins.forEach(c => this.stage.coins.free(c)); this.piles[k].coins = []; } this.stage.table.stars(0, this.clock); this.fast = this.rush = false; this.calm(); await this.clock.wait(.2);
  }
  async on_nightEnd(e) { this.onSave?.(null); this.calm(); this.result = { ...e, stats: this.stats, stack: this.stacks[0] }; await this.stage.ending(e, this); }
  /** 화면 비율이 바뀌면 모든 것을 새 자리로. 날아가던 것들은 옛 자리에 내려앉으므로 사건이 끝날 때 다시 맞춘다 */
  relayout(live = true) {
    if (live && this.running) this._stale = 2;
    for (const k in this.piles) { const P = this.piles[k]; P.center = k === 'pot' ? this.L.pot : k.startsWith('bank') ? this.L.bank(+k.slice(4)) : this.L.bet(+k.slice(3)); this.poses(P.center, P.coins, P.seat, k === 'pot' ? 7 : 4).forEach(([c, p, q]) => { c.pos.copy(p); c.q.copy(q); }); }
    const put = (c, h) => { if (!c) return; c.mv = (c.mv || 0) + 1; c.home = h; c.mesh.position.copy(h.pos); c.mesh.quaternion.copy(h.q); c.mesh.scale.setScalar(h.s ?? 1); }; this.board.forEach((c, k) => put(c, this.L.board(k))); this.hole.forEach((cs, s) => cs.forEach((c, k) => put(c, c?.shown ? this.L.show(s, k) : s === 0 ? this.L.hand(k) : this.L.hole(s, k))));
  }
}
export { U, won };
