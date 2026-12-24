// 연출 감독: Night(규칙)가 내보내는 사건을 하나씩 받아 카드·엽전·도깨비·카메라·소리·글로 옮긴다.
import { Vector3, Quaternion } from '../vendor/three.js';
import { Night, LEVELS, chipsFor } from './game/holdem.js';
import { decide } from './game/ai.js';
import { describe, HAND_NAMES, RANK_WORDS, SUIT_WORDS } from './game/evaluator.js';
import { mulberry32 } from './game/cards.js';
import { pick, NARRATION } from './game/lines.js';
import { Ease, clamp, lerp } from './core/time.js';
import { TABLE_Y, FIRE_COLORS, CARD_H } from './config.js';
import { COIN_H } from './render/coins.js';
import { U } from './render/material.js';
import { brief } from './ui/hud.js';

export const SEATS = [
  { id: 'player', name: '나그네', human: true, stack: 2000 }, { id: 'yangban', name: '허생원', stack: 2000 }, { id: 'gaksi', name: '연화 각시', stack: 2000 }, { id: 'beom', name: '범 영감', stack: 2000 },
];
const GA = ['가', '이', '가', '이'];   // 이름 뒤의 이/가
/** 족보를 이루는 장수. 나머지는 키커 */
const coreN = cat => ({ 0: 1, 1: 2, 2: 4, 3: 3, 7: 4 })[cat] ?? 5;
/** 바닥 패만으로 된 족보인가: 그러면 모두의 것이다 */
const onBoard = (d, board) => d.cat > 0 && board.length > 2 && d.best.slice(0, coreN(d.cat)).every(c => board.includes(c));
/** 졌을 때 어디서 갈렸는지 */
const whyLost = (me, win) => { if (me.score >= win.score) return ''; const i = win.cat === 3 ? '이' : ''; if (me.cat !== win.cat) return `${HAND_NAMES[win.cat]}${i || '가'} ${HAND_NAMES[me.cat]}보다 높은 족보입니다`; const n = { 1: 1, 2: 2, 3: 1, 7: 1 }[me.cat] || 0, top = v => v >> (20 - 4 * n); return n && top(me.score) === top(win.score) ? `같은 ${HAND_NAMES[win.cat]}${i}지만 키커에서 졌습니다` : `더 높은 ${win.cat ? HAND_NAMES[win.cat] : '패'}에 졌습니다`; };
/** 허풍이 들통났을 때: 아까 보인 낌새(T)와 견주어 준다 */
const CAUGHT = (i, T) => i === 1 ? (T.flame > .4 ? '아까 허생원의 치솟던 불은 역시 허풍이었습니다' : '허생원이 시치미를 뗐습니다. 허풍이었습니다') : i === 2 ? (T.flame < -.6 ? '연화 각시의 멎은 불은 속임수였습니다' : '연화 각시가 걸었던 돈은 허풍이었습니다') : (T.flame < -.4 ? '아까 범 영감의 까물거리던 불, 빈손이라는 뜻이었습니다' : '범 영감이 능청을 떨었습니다. 빈손이었습니다');
const CENTER = new Vector3(0, .5, 0);
const HOUR = { 戌: 10, 亥: 11, 子: 0, 丑: 1, 寅: 2, 卯: 3 };
const FLIP = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI), Y = new Vector3(0, 1, 0), v3 = (x, y, z) => new Vector3(x, y, z);
const won = n => n.toLocaleString('ko-KR');
/** 화면을 읽어 주는 이에게 들려줄 카드 이름 */
const spoken = cs => cs.filter(c => c != null).map(c => `${SUIT_WORDS[c & 3]} ${RANK_WORDS[c >> 2]}`).join(', ');

export class Director {
  constructor({ stage, hud, audio }) { Object.assign(this, { stage, hud, audio, clock: stage.clock, gz: [0, 0, 0, 0] }); this.reset(); this.fast = false; hud.onRaising = on => { stage.rig.sideTo = on && innerHeight <= 460 && innerWidth > innerHeight ? .20 : 0; if (this.waiting) this.look(on ? this.L.bank(0) : this.eye); }; }
  reset() { this.hole = [[], [], [], []]; this.board = []; this.stage.piles = this.piles = {}; this.stacks = SEATS.map(s => s.stack); this.bets = [0, 0, 0, 0]; this.pot = 0; this.folded = [false, false, false, false]; this.out = [false, false, false, false]; this.ev = null; this.level = -1; this.drama = 0; this.stats = { hands: 0, won: 0, best: null, biggest: 0 }; this.tells = []; this.bold = []; this.eq = {}; this.potN = 1; this.lastFold = 0; this.rush = false; this.fast = false; this._stale = 0; }
  get L() { return this.stage.layout; }
  /** 나그네의 눈: 도깨비가 이쪽을 볼 때는 화면 밖의 사람과 눈이 마주친다 */
  get eye() { return this.L.cam.pos; }
  sp(i) { return this.stage.spirits[i]; }
  pan(i) { return [0, -.65, 0, .65][i] || 0; }
  /** 기다리되, 화면을 누르면 건너뛴다 */
  async hold(s) { if (this.rush) return; let skip; const p = new Promise(r => { skip = r; }); this._skip = skip; await Promise.race([this.clock.wait(s), p]); this._skip = null; }
  tap() { if (this._skip) this._skip(); else if (this.stage.playing && !this.waiting && !this.rush) { this.clock.speed = 2.7; clearTimeout(this._slow); this._slow = setTimeout(() => this.calm(), 1200); } }
  calm() { clearTimeout(this._slow); this.clock.speed = this.rush ? 8 : (this.base || 1) * (this.fast ? 1.7 : 1); }
  /** 접은 뒤 남은 판을 빨리 감는다 */
  hurry() { if (!this.fast || this.rush) return; this.rush = true; this.hud.skippable(false); this._skip?.(); this.calm(); }
  /** 불꽃의 낌새: 허생원은 치솟고, 연화는 얼어붙고, 범 영감은 까물거린다 */
  showTell(i, T) { const weak = Math.max(0, -T.flame); this.sp(i).setTell({ pitch: T.pose * (i === 1 ? .34 : .26), lean: .02, flare: Math.max(0, T.flame), calm: i === 1 ? weak * .6 : 0, still: i === 2 ? weak : 0, gutter: i === 3 ? weak : 0, power: i === 2 ? 1 + Math.max(0, T.flame) * .2 : 1 + T.flame * .20, roll: T.pose > .3 ? .05 : 0 }); }
  /** 정자에 들어선 나그네를 맞는 말 */
  greet() { const mute = (Math.random() * 3) | 0; [2, 1, 3].filter(i => !this.out[i]).forEach((i, k) => this.clock.wait(.2 + k * 1.15).then(() => { this.gazeAt(i, this.eye); this.stage.spirits[i].nod = 1; if (k !== mute) this.say(i, 'greet', 1); })); }

  // ───────────── 한 밤 ─────────────
  async night({ seed = (Math.random() * 2 ** 31) | 0, deckFor = null, seats = SEATS, onEvent, from = null, stats } = {}) {
    this.reset(); if (from) Object.assign(this.stats, stats); this.rng = mulberry32(seed); const N = this.N = new Night({ seats, rng: mulberry32(seed ^ 0x5bd1e995), deckFor, from }); const it = N.run(); let r = it.next();
    this.running = true; while (!r.done && this.running) { this.ev = r.value; onEvent?.(r.value); const f = this['on_' + r.value.type]; const reply = f ? await f.call(this, r.value) : undefined; if (this._stale) { this._stale--; this.relayout(false); } r = it.next(reply); } this.running = false; return this.result;
  }
  async on_nightStart(e) { e.seats.forEach(s => { this.stacks[s.seat] = s.stack; this.out[s.seat] = !s.stack; this.hud.seat(s.seat, { name: s.name, stack: s.stack, out: !s.stack }); }); for (let i = 0; i < 4; i++) this.restack('bank' + i, this.stacks[i], this.L.bank(i), i, { drop: true }); this.audio.play('coinPour', { gain: .5 }); await this.clock.wait(.9); }
  async on_level(e) {
    this.level = e.index; this.stage.setHour(HOUR[e.branch]); this.stage.setWatch(e.index); this.audio.setNight?.(e.index / 4); this.audio.play(e.index ? 'levelUp' : 'jing', { gain: e.index ? 1 : .7 }); this.hud.level(e); this.stage.table.pulse(1);
    if (e.index) { this.stage.rig.go('sky', 1.5); } this.hud.banner({ over: `${e.han} · ${e.hour}`, main: e.name, sub: `블라인드 ${won(e.sb)} / ${won(e.bb)}`, note: NARRATION.level[e.index].replace(/^[^,]+, /, ''), kind: 'level' }, 2.5); await this.hold(e.index ? 2.8 : 2.2); this.stage.rig.go('table', 1.3); await this.clock.wait(.35); if (e.index) this.say(this.lively(), 'level', 1);
  }
  /** 아무나 한 도깨비. inHand: 아직 패를 쥔 이 가운데서 */
  lively(inHand) { const a = [1, 2, 3].filter(i => !this.out[i] && !(inHand && this.folded[i])); return a[(this.rng() * a.length) | 0]; }
  /** 이어 칠 자리를 적어 둔다. 밤이 끝난 판이면 지운다 */
  keep() { this.onSave?.(this.N.at && { from: this.N.at, stats: { ...this.stats } }); }
  async on_handStart(e) {
    this.keep(); this.fast = this.rush = false; this.calm(); this.stats.hands++; this.hand = e; this.gained = 0; this.tells = []; this.bold = []; this.eq = {}; this.potN = 1; this.stage.lookX = 0; this.folded = [0, 1, 2, 3].map(i => !e.active.includes(i)); this.bets.fill(0); this.pot = 0; { const S = e.stacks, me = S[0], up = S.filter(v => v > me).length, total = LEVELS.length * e.handsPerLevel; this.hud.hand({ n: e.handNo, total, per: e.handsPerLevel, place: S.every(v => v === me) ? 0 : up + 1 }); this.last = e.handNo === total; } this.hud.pot(0); this.hud.mine(null); for (let i = 0; i < 4; i++) { this.hud.seat(i, { folded: this.folded[i] && !this.out[i], out: this.out[i], act: '', dealer: e.button === i, stack: e.stacks[i], turn: false, equity: null, hand: null }); if (i && !this.out[i]) this.sp(i).setTell({ pitch: 0, flare: 0, calm: 0, power: 1, lean: 0, roll: 0 }); }
    this.stage.potAside = false; this.stage.moveButton(e.button, this.clock); this.stage.table.stars(0, this.clock); await this.clock.wait(.35);
    if (this.last) { this.audio.play('jing', { gain: .6 }); this.hud.banner({ over: '동이 트기 전', main: '마지막 판', sub: '이 판이 끝나면 첫닭이 웁니다', kind: 'level' }, 2.3); await this.hold(2.4); }
  }

  // ───────────── 엽전 ─────────────
  /** 액면별 기둥으로 쌓는다. 닢이 많을수록 높이 쌓고, 내 앞의 더미와 판돈은 큰 닢(옥·금)을 앞줄에 둔다 */
  poses(center, coins, seat = 0, cols = 4) {
    const pot = center === this.L.pot, tall = coins.length > 44 ? 13 : coins.length > 28 ? 10 : 8, face = seat === 0 ? -1 : 1; if (this.L.port && !seat && !pot) cols = 3; const by = {}; coins.forEach(c => (by[c.v] ||= []).push(c)); const stacks = []; for (const v of Object.keys(by).map(Number).sort((a, b) => b - a)) for (let i = 0; i < by[v].length; i += tall) stacks.push(by[v].slice(i, i + tall)); const n = stacks.length, w = Math.min(cols, Math.max(1, Math.ceil(Math.sqrt(n * 1.7)))), out = []; if (pot) this.stage.potHalf = (w - 1) / 2 * .0605 + .034;
    const d = this.L.dir(seat), yaw = Math.atan2(d.x, d.z), r = v3(Math.cos(yaw), 0, -Math.sin(yaw)); stacks.forEach((st, k) => { const row = Math.floor(k / w), inRow = Math.min(w, n - row * w), x = (k % w - (inRow - 1) / 2) * .0605 + (row % 2) * .010, z = (row - (Math.ceil(n / w) - 1) / 2) * .056 * face; st.forEach((c, j) => { const e = c.rnd; const p = center.clone().addScaledVector(r, x + (Math.sin(e * 91 + j * 2.1)) * .0016).addScaledVector(d, z + Math.cos(e * 73 + j * 1.7) * .0016); p.y = TABLE_Y + j * COIN_H + .0004; out.push([c, p, new Quaternion().setFromAxisAngle(Y, e * 6.283)]); }); }); return out;
  }
  pile(key, center, seat) { return this.piles[key] ||= { coins: [], center, seat }; }
  /** 더미를 금액에 맞게 다시 쌓는다(남는 닢은 사라지고 모자란 닢은 나타난다) */
  restack(key, amount, center, seat, { drop = false, max = 80, dur = .28 } = {}) {
    const P = this.pile(key, center, seat); P.center = center; P.seat = seat; const want = {}; chipsFor(amount, max).forEach(c => { want[c.value] = c.count; }); const keep = []; for (const c of P.coins) { if (want[c.v] > 0) { want[c.v]--; keep.push(c); } else { this.clock.to(.16, k => { c.s = 1 - k; }).then(() => this.stage.coins.free(c)); } }
    const add = []; for (const v in want) for (let i = 0; i < want[v]; i++) { const c = this.stage.coins.spawn(+v, center); if (c) { add.push(c); keep.push(c); } } P.coins = keep; const order = this.poses(center, keep, seat); order.forEach(([c, p, q], i) => { if (add.includes(c)) { if (drop) { c.s = 1; c.pos.copy(p).add(v3(0, .35 + i * .006, 0)); c.q.setFromAxisAngle(v3(1, 0, 0), c.rnd * 5); this.glide(c, p, q, .30 + i * .013, { arc: 0, ease: Ease.in, delay: i * .010 }); } else { c.pos.copy(p); c.q.copy(q); c.s = 0; this.clock.to(.2, k => { c.s = k; }); } } else this.glide(c, p, q, dur, { arc: .01 }); });
  }
  glide(c, p, q, dur, { arc = .12, spin = 0, ease = Ease.io, delay = 0 } = {}) { const p0 = c.pos.clone(), q0 = c.q.clone(), ax = v3(Math.sin(c.rnd * 50), 0, Math.cos(c.rnd * 50)), sq = new Quaternion(); return this.clock.to(dur, (k, t) => { c.pos.lerpVectors(p0, p, k); c.pos.y += arc * 4 * t * (1 - t); c.q.slerpQuaternions(q0, q, k); if (spin) c.q.premultiply(sq.setFromAxisAngle(ax, spin * (1 - t) * Math.sin(Math.PI * t))); }, { ease, delay }); }
  /** seat 의 밑천에서 amount 만큼 앞으로 던진다 */
  async throwBet(seat, amount, { hard = false } = {}) {
    const bank = this.piles['bank' + seat], B = this.pile('bet' + seat, this.L.bet(seat), seat), chips = chipsFor(amount, hard ? Math.min(40, 18 + (amount / 250 | 0)) : 12), fresh = []; const from = bank ? bank.center : this.L.bank(seat); for (const c of chips) for (let i = 0; i < c.count; i++) { const k = this.stage.coins.spawn(c.value, from.clone().add(v3((this.rng() - .5) * .07, .02 + this.rng() * .05, (this.rng() - .5) * .07))); if (k) fresh.push(k); }
    B.coins.push(...fresh); this.restack('bank' + seat, this.stacks[seat], from, seat); const jobs = []; let n = 0; for (const [c, p, q] of this.poses(B.center, B.coins, seat)) { if (fresh.includes(c)) { const d = n * (hard ? .018 : .034), i = n++; jobs.push(this.glide(c, p, q, hard ? .46 : .38, { arc: hard ? .20 : .11 + this.rng() * .05, spin: 2.4 + this.rng() * 3, delay: d, ease: Ease.out }).then(() => { if (i < 7) this.audio.play(i % 3 === 2 ? 'coinStack' : 'coin', { pan: this.pan(seat) * .7, gain: .35 + Math.random() * .25, rate: .92 + Math.random() * .2 }); if (!hard) return; if (i === 0 || i === 3 || i === 7 || i === fresh.length - 1) this.stage.shake(.30); const y = p.y, h = .010 + c.rnd * .012; return this.clock.to(.16, (k, t) => { c.pos.y = y + h * 4 * t * (1 - t); }, { ease: Ease.lin }); })); this.clock.to((hard ? .46 : .38) + d, (k, t) => { c.glow = .5 * Math.sin(Math.PI * t); }, { ease: Ease.lin }); } else jobs.push(this.glide(c, p, q, .2, { arc: 0 })); } if (hard) this.audio.play('coinPour', { pan: this.pan(seat) * .7, gain: .8 }); await Promise.all(jobs);
  }
  setBet(i, v) { this.bets[i] = v; this.hud.bet(i, v); }
  async on_blind(e) { this.stacks[e.seat] = e.stack; this.hud.seat(e.seat, { stack: e.stack, act: e.allIn ? '올인!' : e.kind === 'sb' ? '스몰 블라인드' : '빅 블라인드', kind: e.allIn ? 'allin' : 'blind' }); if (e.seat === 0) this.hud.toast(e.allIn ? '블라인드를 내고 올인이 되었습니다' : `${e.kind === 'sb' ? '스몰' : '빅'} 블라인드 ${won(e.amount)}냥을 냈습니다`, e.allIn ? 3 : 2); this.pot += e.amount; this.setBet(e.seat, e.bet); this.hud.pot(this.pot); await this.throwBet(e.seat, e.amount); }

  // ───────────── 카드 ─────────────
  move(c, to, dur, { arc = .06, ease = Ease.io3, delay = 0, bend = 0 } = {}) { const m = c.mesh, p0 = m.position.clone(), q0 = m.quaternion.clone(), s0 = m.scale.x, s1 = to.s ?? 1, q1 = to.down ? to.q.clone().multiply(FLIP) : to.q.clone(); let st = false; c.home = { pos: to.pos.clone(), q: q1.clone(), s: s1 }; const id = c.mv = (c.mv || 0) + 1; return this.clock.to(dur, (k, t) => { if (c.mv !== id) return; if (!st) { p0.copy(m.position); q0.copy(m.quaternion); st = true; } m.position.lerpVectors(p0, to.pos, k); m.position.y += arc * 4 * t * (1 - t); m.quaternion.slerpQuaternions(q0, q1, k); m.scale.setScalar(s0 + (s1 - s0) * k); c.u.uBend.value.x = bend * Math.sin(Math.PI * t); }, { ease, delay }); }
  /** 제자리에서 뒤집어 앞면을 보인다 */
  flip(c, card, to, dur = .55, { lift = .09, delay = 0 } = {}) { const m = c.mesh, p0 = m.position.clone(), s0 = m.scale.x, qa = m.quaternion.clone(), qb = to.q.clone(); const id = c.mv = (c.mv || 0) + 1; let set = false; const mid = new Quaternion(), rot = new Quaternion(); c.home = { pos: to.pos.clone(), q: qb.clone(), s: to.s ?? 1 }; this.clock.wait(delay).then(() => this.audio.play('cardFlip', { gain: .7, pan: clamp(to.pos.x) }));
    return this.clock.to(dur, (k, t) => { if (!set) { this.stage.cards.setFace(c, card); p0.copy(m.position); qa.copy(m.quaternion); set = true; } if (c.mv !== id) return; const a = Math.PI * (1 - k); mid.copy(qa).multiply(FLIP).slerp(qb, k); m.quaternion.copy(mid).multiply(rot.setFromAxisAngle(Y, a)); m.position.lerpVectors(p0, to.pos, k); m.position.y += lift * 4 * t * (1 - t); m.scale.setScalar(s0 + ((to.s ?? 1) - s0) * k); c.u.uBend.value.y = 3.2 * Math.sin(Math.PI * t) * (1 - k); }, { ease: Ease.io3, delay }); }
  deckTop() { const d = this.L.deck; return { pos: d.pos.clone().add(v3(0, .019, 0)), q: d.q.clone() }; }
  fromDeck(card = null) { const c = this.stage.cards.spawn(card), t = this.deckTop(); c.mesh.position.copy(t.pos); c.mesh.quaternion.copy(t.q); return c; }
  async on_hole(e) {
    const jobs = []; let i = 0; for (const [seat, k] of e.order) { const delay = i++ * .145, mine = seat === 0, card = mine ? e.cards[0][k] : null; jobs.push((async () => { await this.clock.wait(delay); const c = this.fromDeck(null); c.owner = seat; c.role = 'hole'; this.hole[seat][k] = c; c.wisp = this.stage.carry(c, seat ? FIRE_COLORS[seat] : [1.5, .80, .30], mine ? .036 : .044); this.audio.play('cardDeal', { pan: this.pan(seat), gain: .55, rate: .95 + this.rng() * .12 }); const at = () => mine ? this.L.hand(k) : this.L.hole(seat, k); await this.move(c, { ...at(), down: mine }, mine ? .52 : .44, { arc: mine ? .16 : .10, bend: 2.2, ease: Ease.io }); c.u.uFloat.value = 1; if (mine) await this.flip(c, card, at(), .46, { lift: .03, delay: k ? .02 : .10 }); })()); } await Promise.all(jobs); this.mine = e.cards[0] || null; if (this.mine) this.hud.tell(`내 패, ${spoken(this.mine)}`); this.showMine(); await this.clock.wait(.15);
  }
  showMine() { if (!this.mine || this.folded[0]) return this.hud.mine(null); const b = this.boardCards || [], d = describe(this.mine, b); this.hud.mine({ ...d, shared: onBoard(d, b) }); }
  async on_street(e) {
    this.hud.tell(`${{ flop: '플롭', turn: '턴', river: '리버' }[e.name]}, ${spoken(e.cards)}`); this.hud.clearActs(this.folded[0]); this.boardCards = e.board; const jobs = [], start = e.board.length - e.cards.length; this.look(this.L.board(2).pos); this.stage.table.stars(e.board.length, this.clock); if ((e.name !== 'flop' || this.drama) && !this.rush) this.drama >= 1 ? this.stage.rig.go(e.name === 'flop' ? 'allin' : e.name, e.name === 'flop' ? .8 : 2.4) : this.stage.rig.go('board', .8);
    if (this.drama && e.name !== 'flop') { this.audio.play('heartbeat', { gain: .9 }); await this.clock.wait(e.name === 'river' ? .95 : .55); }
    e.cards.forEach((card, j) => { const k = start + j, c = this.fromDeck(null); c.role = 'board'; this.board[k] = c; const d = j * .13; jobs.push((async () => { await this.clock.wait(d); this.audio.play('cardSlide', { gain: .5 }); await this.move(c, { ...this.L.board(k), down: true }, .46, { arc: .07, bend: 1.6 }); await this.flip(c, card, this.L.board(k), this.drama ? .75 : .5, { lift: .07 }); c.u.uFloat.value = .8; this.stage.sparkle(this.L.board(k).pos, [1, .74, .34], 10); this.stage.table.pulse(.35); })()); }); await Promise.all(jobs); this.showMine(); await this.clock.wait(this.drama ? .7 : .28); if (!this.drama) this.stage.rig.go('table', 1.1);
  }

  // ───────────── 차례와 행동 ─────────────
  /** 눈길을 옮긴다. 늦게 출발한 옛 눈길이 새 눈길을 덮지 않게 번호를 매긴다 */
  gazeAt(i, at, amount = 1, delay = 0) { const id = ++this.gz[i], to = at.clone(), go = () => { if (this.gz[i] === id) this.sp(i).gaze.lerpVectors(CENTER, to, amount); }; if (delay) this.clock.wait(delay).then(go); else go(); }
  /** 모두 한곳을 본다: 범 영감은 냉큼, 허생원은 뜸을 들여, 연화는 고개를 다 돌리지 않는다 */
  look(at, except = 0) { for (const i of [1, 2, 3]) if (!this.out[i] && i !== except) this.gazeAt(i, at, [0, .80, .55, 1][i], [0, .18, .32, .05][i] + Math.random() * .15); }
  async on_turn(e) {
    const i = e.seat; this.hud.turn(i); this.look(i ? this.sp(i).anchor(1.1) : this.eye, i); if (!i) return this.myTurn(e);
    const s = this.sp(i); await new Promise(r => setTimeout(r, 0)); const d = decide(this.N.view(i), SEATS[i].id, this.rng, { samples: this.stage.eng.tierName === 'low' ? 320 : 520 }), T = d.tell, all = clamp(d.think / 1000 * .72, .95, 2.6), a = Math.min(.42 * all, .85);
    // 첫 박자: 고개를 숙여 제 패를 본다
    this.gazeAt(i, this.L.hole(i, 0).pos); s.want.leanZ = .05; s.want.arm = .22; if (d.think > 2300 && this.rng() < .4) this.say(i, 'think'); await this.clock.wait(a);
    // 둘째 박자: 고개를 들면 속마음이 불꽃과 고갯짓에 비친다
    this.gazeAt(i, this.folded[0] ? CENTER : this.eye, .9); this.tells[i] = T; this.showTell(i, T); if (Math.abs(T.pose) > .5) this.audio.play('maskCreak', { pan: this.pan(i), gain: .35 });
    if (T.flame > .5) { this.audio.play('flameWhoosh', { pan: this.pan(i), gain: .4 }); this.stage.sparks.burst(s.anchor(1.45), 14, s.color, { speed: .14, up: .30, life: 1.1, size: .0034, spread: .08, gain: 5 }); }
    await this.clock.wait(Math.max(.55, all - a)); s.want.leanZ = 0; return d.action;
  }
  async myTurn(e) {
    this.hud.tell(`내 차례. ${e.legal.toCall ? `콜하려면 ${won(e.legal.toCall)}냥` : '체크할 수 있습니다'}. 판돈 ${won(this.pot || 0)}냥`); this.fast = false; this.calm(); this.waiting = true; this.audio.play('uiHover', { gain: .4 }); this.stage.focusHand(1); const view = this.N.view(0), T = e.legal.toCall, cs = this.hole[0].filter(Boolean); this.onAsk?.(view, T ? T / (view.winnable + T) : null); this.fidget();
    if (!this.hinted && !this.autoplay) { this.hinted = 1; this.hud.toast('불꽃과 고갯짓에 도깨비의 속마음이 비칩니다', 5.5, true); } cs.forEach(c => this.clock.to(.35, k => { c.u.uGlow.value = .24 * k; }));
    const r = this.autoplay ? (await this.clock.wait(.35), this.autoplay(view)) : await this.hud.ask(e, { bb: this.hand.bb, hole: this.mine, board: e.board });
    this.hud.odds(null); cs.forEach(c => this.clock.to(.25, k => { c.u.uGlow.value *= 1 - k; })); this.waiting = false; this.stage.focusHand(0); return r;
  }
  /** 내가 고민하는 동안 기다리는 도깨비의 잔짓. 낌새로 오해받지 않게 불은 건드리지 않는다 */
  async fidget() {
    const id = this._fd = (this._fd || 0) + 1; let last = 0;
    for (;;) { await this.clock.wait(3.2 + Math.random() * 4.5); if (this._fd !== id || !this.waiting) return; const who = [1, 2, 3].filter(i => !this.out[i] && !this.folded[i] && i !== last); last = who.length ? who[(Math.random() * who.length) | 0] : 0; if (last && !this.hud.raising) this.habit(last); }
  }
  habit(i) {
    const s = this.sp(i), w = s.want, end = t => this.clock.wait(t).then(() => { w.roll = w.lift = w.leanZ = 0; if (this.waiting) this.gazeAt(i, this.eye, [0, .80, .55, 1][i]); });
    if (i === 3) { this.stage.puff(); w.leanZ = -.03; w.roll = .05; end(2.4); }                                                     // 장죽 한 모금
    else if (i === 2) { this.gazeAt(2, this.L.hole(2, (Math.random() * 2) | 0).pos); w.roll = .08; end(1.6); }                         // 제 패를 다시 들춰 본다
    else if (Math.random() < .55 && !(this.out[2] && this.out[3])) { this.gazeAt(1, this.sp(this.out[2] ? 3 : 2).anchor(1.1)); end(1.4); }   // 옆자리를 흘끗
    else { w.lift = .016; w.roll = -.06; this.audio.play('maskCreak', { pan: this.pan(1), gain: .16 }); end(1.0); }                     // 갓을 고쳐 쓴다
  }
  async on_action(e) {
    const i = e.seat, s = i ? this.sp(i) : null, pan = this.pan(i), label = { fold: '접음', check: '체크', call: '콜', bet: `걸기 ${won(e.to)}`, raise: `${won(e.to)}으로 올림` }[e.kind]; this.stacks[i] = e.stack; this.hud.turn(-1); if (i) this.hud.tell(`${SEATS[i].name}, ${e.allIn ? '올인' : label}`); this.hud.seat(i, { stack: e.stack, act: e.allIn ? '올인!' : label, kind: e.allIn ? 'allin' : e.kind });
    if (e.kind === 'fold') {
      this.folded[i] = true; this.hud.seat(i, { folded: true }); if (s) { this.lastFold = i; s.want.arm = 0; this.gazeAt(i, this.L.hole(i, 0).pos, .8); s.setTell({ pitch: -.20, flare: 0, calm: .6, power: .45, lean: -.06, eye: .35 }); this.audio.play('foldSigh', { pan, gain: .8 }); if (this.rng() < .30) this.say(i, 'fold'); }
      await this.burnHand(i); if (!i) { this.hud.mine(null); this.fast = true; this.calm(); if ([1, 2, 3].filter(k => !this.folded[k] && !this.out[k]).length > 1) this.hud.skippable(true); if (this.rng() < .30) this.say(this.lively(true), 'playerFold'); } return;
    }
    if (e.kind === 'check') { // 소매를 들었다가 상을 톡 두드린다
      if (s) { s.want.arm = 1; this.gazeAt(i, this.L.bet(i)); await this.clock.wait(.28); s.want.arm = 0; await this.clock.wait(.12); } this.audio.play('knock', { pan, gain: .8 }); this.stage.table.knock(this.L.bet(i)); if (s && this.rng() < .14) this.say(i, 'check'); await this.clock.wait(.28); return;
    }
    this.pot = e.pot; this.setBet(i, e.bet); this.hud.pot(e.pot); if (s) { s.want.arm = 1; s.want.leanZ = e.allIn ? .10 : .05; this.gazeAt(i, this.L.bet(i)); if (e.kind !== 'call') this.bold[i] = this.tells[i]; }
    if (e.allIn) {
      this.audio.play('flameWhoosh', { pan, gain: 1 }); this.audio.play('buk', { gain: 1 }); if (s) { s.want.power *= 1.25; this.say(i, 'allin', 1); await this.closeup(i); } else this.clock.wait(.7).then(() => this.say(this.lively(true), 'playerAllin', 1));
      if (!this.rush) this.hud.banner({ over: SEATS[i].name, main: '올인', sub: `${won(e.to)}냥`, kind: 'allin' }, 1.6); this.stage.shake(.4); this.setDrama(.55); if (s) this.gazeAt(i, this.L.bet(i)); await this.throwBet(i, e.amount, { hard: true }); await this.clock.wait(.55);
    } else { if (s && this.rng() < (e.kind === 'call' ? .16 : .34)) this.say(i, e.kind !== 'call' && this.tells[i]?.bluff ? 'bluff' : e.kind); await this.throwBet(i, e.amount); }
    if (s) { s.want.arm = 0; s.want.leanZ = 0; } await this.clock.wait(.16);
  }
  /** 올인하는 도깨비의 탈을 한 번 가까이 본다 */
  async closeup(i, hold = 1.05) { const r = this.stage.rig; if (this.stage.reduced || this.rush) return; this.hud.cine(true); this.gazeAt(i, this.eye); await r.go('s' + i, .75); await this.hold(hold); this.hud.cine(false); r.go('table', .85); await this.clock.wait(.35); }
  say(i, cat, force = 0) { if (!i || this.out[i] || this.rush) return; const now = this.clock.t; if (!force && now - (this._said || -9) < 3.2) return; const line = pick(SEATS[i].id, cat, this.rng); if (!line) return; this._said = now; this.hud.say(i, line); this.audio.play('stir', { who: i - 1, pan: this.pan(i), gain: .8 }); this.sp(i).talk = Math.min(2.6, .5 + line.length * .07); }
  /** 버린 패는 제 빛깔의 불에 타 사라진다 */
  async burnHand(seat) {
    const cs = this.hole[seat].filter(Boolean); this.hole[seat] = []; if (!cs.length) return; this.audio.play('cardBurn', { pan: this.pan(seat), gain: .8 }); const col = FIRE_COLORS[seat], s = seat ? this.sp(seat) : null, F = this.stage.flames; if (s) s.st.flare = .5;
    await Promise.all(cs.map(async (c, k) => {
      c.u.uBurnCol.value.set(...col); const p = c.mesh.position.clone(), m = c.mesh; if (s) p.lerp(s.anchor(.98), .62).add(v3((k - .5) * .05, .05, 0)); else p.add(v3((k - .5) * .02, .10, -.10)); const q = m.quaternion.clone().multiply(new Quaternion().setFromAxisAngle(v3(.3, 0, 1).normalize(), (k ? -1 : 1) * .35)); this.move(c, { pos: p, q, s: m.scale.x * .92 }, 1.0, { arc: 0, ease: Ease.out });
      const fl = [-1, 1].map(d => F.add({ pos: m.position.clone(), size: .03, color: col.map(v => v * 1.2), alpha: 0, seed: k * 7.1 + d * 2.3 + seat })); let last = 0;
      await this.clock.to(1.0, (v, t) => { c.u.uBurnV.value = v; fl.forEach((f, j) => { f.pos.copy(m.position); f.pos.x += (j - .5) * .042 * m.scale.x; f.pos.y += (t * 1.1 - .55) * .085 * m.scale.x; f.alpha = .9 * Math.sin(Math.PI * Math.min(1, t * 1.05)); f.size = (.026 + .026 * t) * m.scale.x; }); if (t - last > .05) { last = t; this.stage.sparks.burst(m.position, 4, col, { speed: .12, up: .35, life: .9, size: .0032, spread: .10, gain: 2.6 }); } }, { ease: Ease.io, delay: k * .06 }); fl.forEach(f => F.remove(f)); this.stage.cards.free(c);
    }));
  }
  async on_uncalled(e) { this.stacks[e.seat] = e.stack; const B = this.piles['bet' + e.seat]; this.setBet(e.seat, Math.max(0, this.bets[e.seat] - e.amount)); this.pot -= e.amount; this.hud.pot(this.pot); this.hud.seat(e.seat, { stack: e.stack }); if (B) this.restack('bet' + e.seat, this.bets[e.seat], B.center, e.seat, { max: this.bets[e.seat] >= 1000 ? 26 : 12 }); this.restack('bank' + e.seat, e.stack, this.L.bank(e.seat), e.seat); this.audio.play('coin', { pan: this.pan(e.seat) }); if (!e.seat && this.folded.filter((f, i) => !f && !this.out[i]).length > 1) this.hud.toast(`아무도 맞추지 않은 ${won(e.amount)}냥을 돌려받았습니다`, 2.8); await this.clock.wait(.35); }
  async on_collect(e) {
    const P = this.pile('pot', this.L.pot, 0); let moved = []; for (let i = 0; i < 4; i++) { const b = this.piles['bet' + i]; if (b?.coins.length) { moved.push(...b.coins); b.coins = []; } this.setBet(i, 0); } this.pot = e.total; this.potN = e.pots.length; this.stage.potAside = true; this.hud.pot(e.total, e.pots.map(p => ({ amount: p.amount, names: p.eligible.map(i => i ? SEATS[i].name.split(' ')[0] : '나').join('·') }))); if (!moved.length) return; P.coins.push(...moved); const ps = this.poses(P.center, P.coins, 0, 7); this.audio.play('coinPour', { gain: .6 }); await Promise.all(ps.map(([c, p, q], i) => this.glide(c, p, q, .42, { arc: moved.includes(c) ? .09 : 0, spin: moved.includes(c) ? 2 : 0, delay: (i % 9) * .018 }))); if (P.coins.length > chipsFor(e.total, 80).reduce((n, c) => n + c.count, 0) * 1.5 + 8) this.restack('pot', e.total, P.center, 0); this.hud.clearActs(true); await this.clock.wait(.12);
  }

  // ───────────── 승부 ─────────────
  setDrama(v) { this.drama = v; this.stage.setDrama(v); this.audio.setTension?.(v); if (v >= 1) this.audio.setScene?.('allin'); else if (!v) this.audio.setScene?.('table'); }
  async open(seat, cards, { quick = false } = {}) { const cs = this.hole[seat]; if (!cs.length || cs[0].shown) return; cs.forEach(c => { c.shown = true; }); if (seat) { this.sp(seat).want.arm = .6; await Promise.all(cs.map((c, k) => this.flip(c, cards[k], this.L.show(seat, k), quick ? .45 : .62, { lift: .08, delay: k * .08 }))); this.sp(seat).want.arm = 0; } else { this.audio.play('cardSlide', { gain: .5 }); await Promise.all(cs.map((c, k) => { c.u.uFloat.value = .6; return this.move(c, this.L.show(0, k), .6, { arc: .05, delay: k * .05 }); })); cs.forEach(c => this.stage.sparkle(c.mesh.position, [1, .8, .45], 5)); } }
  /** 모두 올인: 카메라가 먼저 자리를 잡고, 한 사람씩 패를 연다. 나는 마지막 */
  async on_reveal(e) {
    const who = Object.keys(e.hands).map(Number).sort((a, b) => (a || 9) - (b || 9)), foes = who.filter(Boolean); if (!this.folded[0]) { this.fast = this.rush = false; this.hud.sweat(true); }
    this.hud.clearActs(true); this.calm(); this.setDrama(1); this.stage.lookX = foes.length < 3 && foes.length ? foes.reduce((a, i) => a + this.L.dir(i).x, 0) / foes.length * .20 : 0; this.audio.play('jing', { gain: .8 }); this.audio.play('rumble', { gain: .7 });
    for (const i of [1, 2, 3]) if (!this.out[i] && this.folded[i]) this.sp(i).setTell({ pitch: -.06, flare: 0, calm: .6, power: .30, lean: -.04, eye: .3 });
    await this.stage.rig.go('allin', 1.0); for (const s of who) { this.look(this.L.show(s, 0).pos, s); await this.open(s, e.hands[s]); this.equity({ [s]: e.equity[s] }); await this.clock.wait(.30); } this.look(this.L.board(2).pos); await this.clock.wait(.55);
  }
  /** 승산이 바뀔 때마다 도깨비의 불과 몸이 먼저 안다 */
  equity(q) {
    for (const k in q) {
      const s = +k, v = q[k] / 100, was = this.eq[s]; this.eq[s] = v; if (!s) { this.hud.odds(v); continue; } this.hud.seat(s, { equity: q[k] }); const sp = this.sp(s), rest = () => sp.setTell({ pitch: v < .05 ? -.10 : (v - .45) * .42, lean: 0, power: v < .05 ? .55 : .78 + v * .68, flare: Math.max(0, v - .4) * .9, calm: v < .2 ? .5 : 0, gutter: v < .05 ? .6 : 0, eye: v < .05 ? .6 : 1 });
      if (v < .05 && !(was < .05)) { sp.setTell({ pitch: .22, lean: -.08, flare: 1, power: 1.2 }); sp.shake = 1; this.clock.wait(.45).then(() => { if (this.eq[s] !== v) return; this.gazeAt(s, this.eye); rest(); }); } else { rest(); if (v > .9 && !(was > .9)) { sp.nod = 1; sp.st.flare = 1.1; } }
    }
  }
  async on_equity(e) { this.equity(e.equity); await this.clock.wait(.65); }
  async on_showdown(e) {
    this.hud.clearActs(true); this.hud.odds(null); this.hud.sweat(false); if (!this.folded[0]) this.fast = this.rush = false; this.calm(); this.audio.play('buk', { gain: .7 }); this.evals = {};
    for (const s of e.order) { // 패를 여는 쪽으로 화면이 조금씩 기운다
      const h = e.hands[s], at = this.L.show(s, 0).pos; if (!this.rush) { this.stage.lookX = s ? this.L.dir(s).x * .13 : 0; this.stage.rig.go(this.drama >= 1 ? 'allin' : 'board', .7); } this.look(at, s); await this.open(s, h.cards, { quick: true }); this.evals[s] = h.eval; this.hud.seat(s, { hand: h.eval.name, sub: brief(h.eval.detail), equity: null }); if (s === 0) this.hud.mine({ ...h.eval, shared: onBoard(h.eval, this.boardCards || []) }); await this.clock.wait(.42);
    }
  }
  /** 카드가 쉬는 자리 */
  restOf(c) { if (c.role === 'board') return this.L.board(Math.max(0, this.board.indexOf(c))); const s = c.owner, k = Math.max(0, this.hole[s].indexOf(c)); return c.shown ? this.L.show(s, k) : s ? this.L.hole(s, k) : this.L.hand(k); }
  /** 승부를 가른 카드: 족보를 이루는 장은 떠오르고, 키커는 은은하게 밝고, 나머지는 물러난다 */
  spotlight(sids, dim) {
    const core = new Set(), best = new Set(); for (const s of sids) this.evals[s]?.best.forEach((c, k) => { best.add(c); if (k < coreN(this.evals[s].cat)) core.add(c); });
    for (const c of [...this.board, ...this.hole.flat()]) { if (!c || c.id == null) continue; const win = best.has(c.id) && (c.role === 'board' || sids.includes(c.owner)), hot = win && core.has(c.id), u = c.u, g0 = u.uGlow.value, d0 = u.uDim.value, r = this.restOf(c); this.clock.to(.45, k => { u.uGlow.value = lerp(g0, hot ? 1 : win ? .34 : 0, k); u.uDim.value = lerp(d0, win ? 1 : dim, k); }); this.move(c, hot ? { pos: r.pos.clone().add(v3(0, .022, .006)), q: r.q, s: (r.s ?? 1) * 1.05 } : r, .4, { arc: 0, ease: hot ? Ease.back : Ease.io }); }
  }
  /** 이긴 이에게 흘러가는 엽전의 물길: 바닥 패를 비켜 돌아간다 */
  flow(c, to, dur, delay, seat) {
    const p0 = c.pos.clone(), q0 = c.q.clone(), q1 = new Quaternion().setFromAxisAngle(Y, c.rnd * 6), d = to.clone().sub(p0), n = v3(-d.z, 0, d.x).normalize(), far = clamp(d.length() / .55, .25, 1), side = seat === 3 ? 1 : seat === 2 ? -1 : c.rnd < .5 ? -.4 : .4, w = (.12 + .07 * c.rnd) * far * side, turn = 2 + c.rnd * 3, sq = new Quaternion(), ax = v3(Math.sin(c.rnd * 50), 0, Math.cos(c.rnd * 50));
    return this.clock.to(dur, (k, t) => { const b = Math.sin(Math.PI * k); c.pos.lerpVectors(p0, to, k).addScaledVector(n, w * b); c.pos.y += (.045 + .03 * c.rnd) * b; c.q.slerpQuaternions(q0, q1, k).premultiply(sq.setFromAxisAngle(ax, turn * Math.sin(Math.PI * t) * (1 - t))); c.glow = .55 * Math.sin(Math.PI * t); }, { ease: Ease.io, delay });
  }
  async on_award(e) {
    const main = e.winners[0], w0 = main.seat, sids = e.winners.map(w => w.seat), mine = sids.includes(0), split = sids.length > 1, total = e.winners.reduce((a, w) => a + w.amount, 0), my = e.winners.find(w => w.seat === 0)?.amount || 0, cat = e.eval ? e.eval.cat : -1, lost = e.eval && !mine && !this.folded[0] && this.evals?.[0];
    const again = e.eval && !split && this._aw?.hand === this.hand.handNo && this._aw.seat === w0 && this._aw.score === e.eval.score, big = cat >= 6 && !again && !this.rush, name = SEATS[w0].name, ga = GA[w0], pre = this.potN > 1 ? (e.potIndex ? '곁돈' : '본 판돈') : ''; this._aw = { hand: this.hand.handNo, seat: split ? -1 : w0, score: e.eval?.score };
    if (e.eval && !again) {
      if (!this.rush) { this.stage.lookX = this.L.dir(w0).x * (w0 ? .10 : 0); this.stage.rig.go('board', 1.0); } this.spotlight(sids, big ? .16 : .38);
      if (big) { this.stage.setDrama(Math.max(this.drama, .85)); this.audio.play(cat === 9 ? 'jing' : 'rumble', { gain: .8 }); await this.clock.wait(.5); this.stage.table.stars(5, this.clock); }
      this.constellate(sids, mine, big ? 1.6 : 1).then(() => { if (!big) return; this.stage.table.pulse(1); this.stage.flash(this.L.board(2).pos.clone().add(v3(0, .16, .10)), mine ? [1, .62, .22] : FIRE_COLORS[w0], 1.4); for (const c of this.board) if (c) this.stage.sparks.burst(c.mesh.position, 18, mine ? [1, .74, .34] : FIRE_COLORS[w0], { speed: .34, up: .42, life: 1.7, size: .0036, spread: .10, gain: 5 }); });
    }
    for (const i of [1, 2, 3]) if (!this.out[i]) {
      const s = this.sp(i); if (sids.includes(i)) { s.setTell({ pitch: .30, flare: .8, power: 1.45, calm: 0, lean: 0 }); s.nod = 1; } else if (this.folded[i]) s.setTell({ pitch: -.08, flare: 0, power: .55, calm: .5, lean: 0, eye: .5 });
      else { s.setTell({ pitch: .16, flare: .4, power: .9, lean: -.07 }); s.shake = 1; this.clock.wait(.6).then(() => s.setTell({ pitch: -.22, flare: 0, power: .6, calm: .4, lean: 0, eye: .6 })); }
    }
    this.look(mine ? this.eye : this.sp(w0).anchor(1.1), w0); if (w0) this.gazeAt(w0, this.L.pot); if (mine) { if (!this.gained) this.stats.won++; this.gained += my; this.stats.biggest = Math.max(this.stats.biggest, this.gained); if (e.eval && (!this.stats.best || e.eval.score > this.stats.best.score)) this.stats.best = e.eval; } this.keep();
    const who = sids.map(s => SEATS[s].name).join(', '), sum = !split && e.sweep ? e.sweep : total;
    if (e.unopposed) this.hud.toast(mine ? `곁돈 ${won(total)}냥은 겨룰 이가 없어 그대로 가져옵니다` : `곁돈 ${won(total)}냥은 겨룰 이가 없어 ${name}${ga} 가져갑니다`, 3);
    else if (e.byFold) this.hud.toast(mine ? `모두 접었습니다. 판돈 ${won(total)}냥을 가져옵니다` : `모두 접어 ${name}${ga} ${won(total)}냥을 가져갑니다`, 3);
    else if (again) { if (!e.sweep) this.hud.toast(`${pre} ${won(total)}냥도 ${mine ? '가져옵니다' : `${name}의 것입니다`}`, 2.6); }   // 한 사람이 다 쓸어 갔다면 첫 글씨에 합계를 이미 적었다
    else if (this.rush) this.hud.toast(split ? `${who}${GA[sids[sids.length - 1]]} 비겨 ${won(total)}냥을 나누었습니다` : `${name}${ga} ${e.eval.name}로 ${won(sum)}냥을 가져갔습니다`, 3);
    else { const may = e.pots?.[e.potIndex]?.eligible, why = !lost ? '' : may && !may.includes(0) ? '곁돈은 돈을 더 건 이들끼리 겨룹니다' : whyLost(lost, e.eval); this.hud.banner({ over: (pre && !e.sweep ? pre + ', ' : '') + (split ? who + ' 비김' : `${name}의 승리`), main: e.eval.name, gain: split && !my ? `각 ${won(Math.min(...e.winners.map(w => w.amount)))}` : `+${won(split ? my : sum)}`, sub: brief(e.eval.detail), kind: mine ? 'win' : 'lose', cat }, (mine || lost ? 3.4 : 2.8) + (big ? 1.6 : 0)); if (why) this.hud.toast(why, 3.2); }
    this.audio.play(mine ? (sum >= 1500 || cat >= 5 ? 'winBig' : 'winSmall') : (e.eval && !this.folded[0] ? 'lose' : 'coinStack'), { gain: .85 });
    await this.clock.wait(e.byFold || again ? .25 : big ? 2.0 : .95); const P = this.piles.pot, all = P ? P.coins.slice() : [], k = e.potIndex > 0 ? Math.max(1, Math.round(all.length * e.amount / Math.max(1, this.pot))) : all.length, share = all.slice(-k), n = share.length; if (P) P.coins = P.coins.filter(c => !share.includes(c)); this.pot = Math.max(0, this.pot - e.amount); this.hud.pot(this.pot, (e.pots || []).filter(p => p.amount > 0).map(p => ({ amount: p.amount, names: p.eligible.map(i => i ? SEATS[i].name.split(' ')[0] : '나').join('·') })));
    this.audio.play('coinPour', { pan: this.pan(w0), gain: .5 }); if (sum >= 600) this.stage.flash(this.L.pot.clone().add(v3(0, .22, 0)), mine ? [1, .62, .22] : FIRE_COLORS[w0], .8);
    await Promise.all(share.map((c, j) => { const w = e.winners[j % e.winners.length], a = Math.random() * 6.283, r = .02 + Math.random() * (.050 + n * .0008), to = this.L.bank(w.seat).addScaledVector(this.L.dir(w.seat), -.075).add(v3(Math.cos(a) * r, .0006 + COIN_H * ((j / e.winners.length / 10) | 0), Math.sin(a) * r)); return this.flow(c, to, .60 + Math.random() * .12, j * Math.min(.045, 1.15 / Math.max(1, n)), w.seat).then(() => { c.glow = 0; if (n < 15 || j % 2 === 0) this.audio.play('coin', { pan: this.pan(w.seat) * .8, gain: .36, rate: .86 + .44 * j / Math.max(1, n) }); this.pile('bank' + w.seat, this.L.bank(w.seat), w.seat).coins.push(c); }); }));
    for (const w of e.winners) { this.stacks[w.seat] = w.stack; this.hud.seat(w.seat, { stack: w.stack, gain: w.amount }); this.restack('bank' + w.seat, w.stack, this.L.bank(w.seat), w.seat); this.stage.sparkle(this.L.bank(w.seat).add(v3(0, .06, 0)), w.seat ? FIRE_COLORS[w.seat] : [1, .72, .3], 26); if (w.seat && !again && this.rng() < .6) this.say(w.seat, e.byFold && !e.unopposed ? (this.tells[w.seat]?.bluff && this.rng() < .5 ? 'bluffShown' : 'winFold') : sum >= 1500 ? 'bigWin' : 'win'); }
    // 판이 끝난 뒤의 한마디: 들통난 허풍이 먼저, 그다음은 진 이의 푸념
    const losers = e.eval && !again ? [1, 2, 3].filter(i => this.evals?.[i] && !sids.includes(i) && !this.out[i]) : [], liar = this.rush ? 0 : losers.find(i => this.bold[i]?.bluff && this.evals[i].cat < 2) || 0, any = a => a[(this.rng() * a.length) | 0];
    if (liar) { this.hud.toast(CAUGHT(liar, this.bold[liar]), 4.2); this.bold[liar] = null; this.clock.wait(.7).then(() => this.say(liar, 'bluffShown', 1)); } else if (mine && this.rng() < .5) this.say(losers.length ? any(losers) : this.lastFold || this.lively(), 'playerWin'); else if (!mine && losers.length && this.rng() < .4) { const l = any(losers); this.clock.wait(.9).then(() => this.say(l, 'lose', 1)); }
    await this.hold(e.byFold ? .8 : again ? (e.sweep ? .4 : 1) : (mine || lost ? 2.4 : 1.6) + (liar ? .9 : 0));
  }
  /** 족보를 이룬 카드를 별자리로 잇는다. 별은 바닥 패와 이긴 이의 패가 마주 보는 모서리에 떠서 그림을 가리지 않는다 */
  constellate(sids, mine, slow = 1) {
    const s = mine ? 0 : sids[0], v = this.evals?.[s]; if (!v) return Promise.resolve(); const own = [...this.board, ...this.hole[s]], cs = v.best.slice(0, coreN(v.cat)).map(id => own.find(c => c && c.id === id)).filter(Boolean), sets = v.cat === 2 ? [cs.slice(0, 2), cs.slice(2)] : [cs], col = mine ? [1.25, .80, .34] : FIRE_COLORS[s].map(x => x * .8 + .28); let i = 0;
    const at = c => { const h = c.home, out = (c.role === 'board') === mine ? -1 : 1, j = i++ % 2; return v3((j - .5) * .014, out * (CARD_H / 2 + .004 + j * .006), .006).multiplyScalar(h.s).applyQuaternion(h.q).add(h.pos); };
    return this.clock.wait(.42).then(() => this.stage.constel.play(sets.map(g => g.map(at)), col, this.clock, (p, k) => { this.stage.sparks.burst(p, 5, col, { speed: .10, up: .08, life: .9, size: .0024, spread: .006, gain: 4 }); this.audio.play('star', { step: k, pan: clamp(p.x) }); }, slow));
  }
  /** 빈손이 된 도깨비: 마지막 말, 치솟는 불에 제 패가 타고, 떨어지는 탈을 따라가는 눈 */
  async on_bust(e) {
    this.fast = this.rush = false; this.calm(); if (e.seat === 0) { this.out[0] = true; this.hud.seat(0, { out: true }); return; } const i = e.seat, s = this.sp(i), r = this.stage.rig, pan = this.pan(i); this.hud.unbanner(); this.hud.seat(i, { act: '', hand: null }); this.hud.cine(true); this.gazeAt(i, this.eye); s.setTell({ pitch: -.04, flare: .3, power: 1.1 }); await r.go('s' + i, .9);
    this.say(i, 'bust', 1); this.out[i] = true; await this.clock.wait(1.5); s.setTell({ pitch: .10, flare: 1.3, power: 1.6 }); this.audio.play('flameWhoosh', { pan, gain: 1 }); this.burnHand(i); await this.clock.wait(1.1); this.audio.play('flameOut', { pan, gain: 1 }); this.hud.hush(i); this.clock.wait(.62).then(() => r.go('f' + i, 1.25)); const land = this.stage.collapse(i, this.clock, () => { this.audio.play('knock', { pan, gain: 1, rate: .62 }); this.audio.play('cardSlide', { pan, gain: .5, rate: .6 }); });
    await land; await this.clock.wait(.15); this.hud.banner({ over: '빈손이 된 도깨비', main: SEATS[i].name, sub: '불이 꺼지고 빈 옷만 남았다', kind: 'bust' }, 2.8); await this.hold(2.3); this.hud.seat(i, { out: true }); this.hud.cine(false); await r.go('table', 1.0);
  }
  async on_handEnd(e) {
    this.hud.unbanner(); this.hud.skippable(false); this.hud.sweat(false); this.hud.odds(null); this.stage.constel.fade(this.clock); if (this.drama || this.stage.drama > .01) this.setDrama(0); this.stage.lookX = 0; this.stage.rig.go('table', 1); this.boardCards = []; const all = [...this.board, ...this.hole.flat()].filter(Boolean); this.board = []; this.hole = [[], [], [], []]; this.hud.mine(null); this.hud.pot(0); for (let i = 0; i < 4; i++) this.hud.seat(i, { act: '', hand: null, equity: null }); const t = this.deckTop(); if (all.length) this.audio.play('cardSlide', { gain: .6 });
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
