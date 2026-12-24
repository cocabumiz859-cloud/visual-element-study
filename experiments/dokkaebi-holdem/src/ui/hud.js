// 화면 위의 글과 단추. 3D 장면의 자리(머리 옆, 베팅 앞)를 따라다니는 이름표, 먹으로 그은 큰 글씨, 자개 테를 두른 옻칠 창.
import { Vector3 } from '../../vendor/three.js';
import { HAND_NAMES } from '../game/evaluator.js';
import { starSvg, starSay } from './stars.js';
import { parseAll } from '../game/cards.js';

const MINUS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>', PLUS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg>';
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const won = n => Math.round(n).toLocaleString('ko-KR'), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ICON = {
  help: '<path d="M5 4.5h9.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"/><path d="M5 16.5a3 3 0 0 1 3-3h9.5M8.6 8h5.2"/>', sound: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z"/><path class="on" d="M15.2 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="off" d="m15.5 9.5 5 5m0-5-5 5"/>',
  gear: '<path d="M4 7h9m5 0h2M4 12h3m5 0h8M4 17h8m5 0h3"/><circle cx="15.5" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="14.5" cy="17" r="2"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', skip: '<path d="m5 5.5 7.5 6.5L5 18.5zM12.5 5.5 20 12l-7.5 6.5z"/>',
};
const icon = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`, COIN = '<i class="coin" aria-hidden="true"></i>';
/** 족보: [번호, 이름, 풀이, 보기] */
const RANKS = [[9, '같은 무늬 10·J·Q·K·A', 'As Ks Qs Js Ts'], [8, '같은 무늬로 이어진 다섯 장', '9h 8h 7h 6h 5h'], [7, '같은 숫자 네 장', 'Qs Qh Qd Qc 7d'], [6, '트리플 하나와 원페어 하나', 'Kd Kh Ks 9c 9d'], [5, '같은 무늬 다섯 장', 'Ad Jd 8d 6d 3d'], [4, '무늬 상관없이 이어진 다섯 장', '9c 8d 7s 6h 5c'], [3, '같은 숫자 세 장', '8s 8h 8d Kc 4d'], [2, '같은 숫자 두 장씩 두 벌', 'Jh Jc 5s 5d As'], [1, '같은 숫자 두 장', 'Ts Th Kd 7c 2h'], [0, '짝이 없을 때, 가장 높은 한 장', 'Ah Qc 9s 6d 3c']];
/** 길잡이의 세 묶음. 첫 화면에서 열면 흐름부터, 판에서 열면 도깨비 읽는 법부터 보인다 */
const FLOW = `<h3>한 판의 흐름</h3><p>내 손패 두 장과 바닥 패 다섯 장, 모두 일곱 장 가운데 가장 좋은 다섯 장으로 겨룹니다.</p><p>돈은 네 번 겁니다. 손패를 받고 한 번, 바닥에 세 장이 깔리고 한 번, 네 번째 장에 한 번, 다섯 번째 장에 한 번. 나머지가 모두 접으면 패를 보이지 않고 판돈을 가져갑니다.</p>
<dl class="does"><dt>접기</dt><dd>패를 버리고 이번 판에서 물러납니다</dd><dt>체크</dt><dd>돈을 내지 않고 차례를 넘깁니다</dd><dt>콜</dt><dd>앞사람이 건 만큼 맞춰 냅니다</dd><dt>걸기</dt><dd>아무도 걸지 않았을 때 먼저 돈을 겁니다</dd><dt>올리기</dt><dd>앞사람보다 더 크게 겁니다. 남들은 다시 맞추거나 접어야 합니다</dd><dt>올인</dt><dd>가진 엽전을 모두 겁니다. 상대마다 내가 건 만큼까지만 가져올 수 있고, 그보다 넘친 돈은 곁돈(사이드 팟)이 되어 남은 이들끼리 겨룹니다</dd></dl>
<h3>하룻밤</h3><p>한 경(更)에 세 판, 다섯 경이면 첫닭이 웁니다. 경이 바뀔 때마다 블라인드가 오릅니다. 셋을 모두 빈손으로 만들거나, 닭이 울 때 가장 많은 엽전을 쥐면 이깁니다.</p>`;
const READ = `<h3>도깨비 읽는 법</h3><p class="s1"><b>허생원</b> 허풍을 칠 때 고개를 젖히고 불이 치솟습니다. 진짜일 때는 오히려 점잖아집니다.</p><p class="s2"><b>연화 각시</b> 패가 좋으면 불꽃이 얼어붙은 듯 멎습니다. 조용할 때가 무섭습니다.</p><p class="s3"><b>범 영감</b> 패가 나쁘면 불이 꺼질 듯 까물거리고, 좋으면 활활 탑니다. 좀처럼 접지 않습니다.</p><p class="dimt">열에 여덟쯤은 참말입니다. 나머지 둘은 속임수고요.</p>`;
const WORDS = `<h3>자주 나오는 말</h3><dl class="does"><dt>블라인드</dt><dd>판마다 두 사람이 패를 보기 전에 먼저 내는 밑돈. 딜러의 다음 자리가 작은 것(스몰), 그다음 자리가 큰 것(빅)을 냅니다. 둘만 남으면 딜러가 작은 것을 냅니다</dd><dt>딜러</dt><dd>옥고리가 놓인 자리. 판마다 한 자리씩 돌고, 바닥 패가 깔린 뒤로는 가장 나중에 차례가 와서 유리합니다</dd><dt>키커</dt><dd>족보가 같을 때 승부를 가르는 나머지 높은 패. 무늬에는 높낮이가 없고, 키커까지 같으면 판돈을 똑같이 나누어 가집니다</dd><dt>승산</dt><dd>도깨비들이 건 돈을 보고 짐작한, 끝까지 갔을 때 이길 확률입니다</dd><dt>본전</dt><dd>콜이 본전이 되는 승산(팟 오즈). 내 승산이 이보다 높으면 길게 보아 이득입니다</dd></dl>
<div class="kb"><h3>자판</h3><p class="keys"><span><kbd>F</kbd>접기</span><span><kbd>C</kbd>체크 · 콜</span><span><kbd>R</kbd>걸기 · 올리기</span><span><kbd>←</kbd><kbd>→</kbd>액수</span><span><kbd>Enter</kbd>확정</span><span><kbd>Esc</kbd>닫기</span><span><kbd>Space</kbd>장면 넘기기</span><span><kbd>H</kbd>족보</span><span><kbd>M</kbd>소리</span></p></div>`;
const NAME = ['나', '허생원', '연화 각시', '범 영감'];

export class Hud {
  constructor(root, { cb = {}, mini = '' } = {}) {
    this.now = 0; this.jobs = new Set();
    root.parentElement.style.setProperty('--mini', `url(${mini})`); Object.assign(this, { root, cb, v: new Vector3(), seats: [{}, {}, {}, {}], bets: [0, 0, 0, 0], rolls: new Map(), shown: false, turnSeat: -1, says: {}, armed: 0 });
    root.innerHTML = `
      <div class="tag watch" aria-live="polite"><i class="seal"></i><div class="w1"><b></b><span class="hr"></span></div><em class="dots" aria-hidden="true"></em><div class="w2"><small></small><span class="left"></span></div></div>
      <nav class="tools"><button data-t="help" aria-label="족보와 규칙">${icon('help')}</button><button data-t="sound" aria-label="소리 켜고 끄기">${icon('sound')}</button><button data-t="gear" aria-label="설정">${icon('gear')}</button></nav>
      <div class="me"><div class="mine" aria-live="polite"><b></b><span></span></div><div class="purse"><small>내 밑천</small>${COIN}<b>0</b><span>냥</span><u class="btn">딜러</u></div><div class="odds"><div class="bar"><i></i><s></s></div><span></span><small></small></div><p class="split"></p></div>
      <div class="world"></div>
      <div class="acts" role="group" aria-label="내 차례"><div class="raise lacq"><div class="peek"></div><div class="amt"><output></output><p class="cost"></p><button class="x" data-x="1" aria-label="그만두기">${icon('close')}</button></div><div class="slide"><button data-s="-1" aria-label="줄이기">${MINUS}</button><input type="range" min="0" max="1000" step="1" aria-label="걸 액수"><button data-s="1" aria-label="늘리기">${PLUS}</button></div><div class="pre"></div></div><div class="row"><button class="b fold" data-a="fold"><b>접기</b><kbd>F</kbd></button><button class="b call" data-a="call"><b>콜</b><kbd>C</kbd></button><button class="b up" data-a="raise"><b>올리기</b><kbd>R</kbd></button></div></div>
      <button class="skip" data-skip="1">${icon('skip')}<span>이 판 넘기기</span></button>
      <div class="says"></div><div class="banner" aria-live="assertive"></div><div class="toast" role="status"></div><p class="sr" aria-live="polite"></p>`;
    const q = s => root.querySelector(s); this.$ = { watch: q('.watch'), world: q('.world'), me: q('.me'), acts: q('.acts'), raise: q('.raise'), row: q('.row'), says: q('.says'), banner: q('.banner'), toast: q('.toast'), purse: q('.purse b'), mine: q('.mine'), odds: q('.odds'), range: q('input'), out: q('output'), pre: q('.pre'), split: q('.split'), tools: q('.tools'), cost: q('.cost'), peek: q('.peek'), skip: q('.skip'), sr: q('.sr') };
    this.tags = [null, 1, 2, 3].map(i => i && this.$.world.appendChild(el(`<div class="who s${i}"><div class="nm"><b></b><span class="btn">딜러</span></div><div class="st"><span></span><small>냥</small></div><div class="ac"></div></div>`)));
    this.betEl = [0, 1, 2, 3].map(i => this.$.world.appendChild(el(`<div class="bet s${i}"><span class="pill">${COIN}<b></b></span></div>`))); this.potEl = this.$.world.appendChild(el(`<div class="pot"><div class="pill"><small>판돈</small>${COIN}<b></b><span>냥</span></div><p></p></div>`));
    // 마우스로 누른 단추에 초점이 남으면 다음 Space·Enter 가 그 단추를 또 누른다
    this.$.tools.addEventListener('click', e => { const b = e.target.closest('button'), t = b?.dataset.t; if (!t) return; if (e.detail) b.blur(); cb.ui?.('uiPress'); if (t === 'help') this.help(); if (t === 'gear') cb.settings?.(); if (t === 'sound') cb.mute?.(); });
    this.$.skip.addEventListener('click', () => { cb.ui?.('uiPress'); cb.skip?.(); });
    // 단추가 나타나자마자 눌린 것은 장면을 넘기려던 손짓이다. 잠깐 기다렸다가 받는다
    this.$.acts.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !this.req || (e.detail && performance.now() < this.armed)) return; if (b.dataset.x) this._raise(false); else if (b.dataset.a) this._act(b.dataset.a); else if (b.dataset.s) this._step(+b.dataset.s); else if (b.dataset.v) this._amount(+b.dataset.v); if (e.detail && this.raising) this.$.row.querySelector('.up').focus({ preventScroll: true }); }); this.$.range.addEventListener('input', () => this._amount(this._fromT(+this.$.range.value / 1000), true));
    addEventListener('keydown', e => this._key(e));
  }
  /** 글쇠는 자리(code)로 읽는다: 한글 입력 상태에서도 통한다 */
  _key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !this.req || document.querySelector('.sheet')) return; const k = e.code, arrow = /^Arrow/.test(k); if (e.repeat && !arrow) return; if ((k === 'Enter' || k === 'Space') && e.target.closest?.('button')) return; if (performance.now() < this.armed) return;
    if (k === 'KeyF') this._act('fold'); else if (k === 'KeyC') this._act('call'); else if (k === 'KeyR') { this._act('raise'); if (this.raising) this.$.row.querySelector('.up').focus({ preventScroll: true }); } else if (k === 'Enter' && this.raising) this._act('raise'); else if (k === 'Escape' && this.raising) this._raise(false); else if (this.raising && arrow) { e.preventDefault(); this._step(/Up|Right/.test(k) ? 1 : -1); }
  }
  show(on) { this.shown = on; this.cine(false); this.root.classList.toggle('live', on); this.root.inert = !on; }
  /** 클로즈업 동안 이름표와 숫자를 거둔다 */
  cine(on) { this.cineOn = on; this.root.classList.toggle('cine', on); }
  mute(m) { this.$.tools.querySelector('[data-t=sound]').classList.toggle('mute', m); }
  /** 새 밤: 지난밤의 숫자와 흐려진 이름을 지운다 */
  reset(seats, lv) { this.rolls.clear(); seats.forEach((s, i) => { this.seats[i] = {}; if (i) { this.tags[i].className = `who s${i}`; this.tags[i].querySelector('.ac').textContent = ''; } this.seat(i, { name: s.name, stack: s.stack, dealer: false, folded: false, out: false }); this.bet(i, 0); }); this.pot(0); this.mine(null); this.sweat(false); this.skippable(false); this.$.banner.className = 'banner'; if (lv) this.level(lv); }

  // ── 숫자는 굴러가며 바뀐다 ──
  roll(node, to) { const r = this.rolls.get(node) || { v: 0 }; r.from = r.v; r.to = to; r.t = 0; this.rolls.set(node, r); if (Math.abs(to - r.v) < 1) { r.v = to; node.textContent = won(to); } }
  // ── 자리 ──
  seat(i, o) {
    const s = Object.assign(this.seats[i], o); if (o.gain) this._gain(i ? this.tags[i].querySelector('.st') : this.$.me.querySelector('.purse'), o.gain); if (i === 0) { if (o.stack != null) this.roll(this.$.purse, o.stack); if ('dealer' in o) this.$.me.classList.toggle('dealer', !!o.dealer); this.$.me.classList.toggle('folded', !!s.folded); return; }
    const t = this.tags[i], q = c => t.querySelector(c); if (o.name) q('.nm b').textContent = o.name; if (o.stack != null) this.roll(q('.st span'), o.stack); if ('dealer' in o) t.classList.toggle('dealer', !!o.dealer); if ('folded' in o) t.classList.toggle('folded', !!o.folded); if ('out' in o) t.classList.toggle('out', !!o.out);
    if ('act' in o || 'hand' in o || 'equity' in o) { const a = q('.ac'); const txt = s.hand || (s.equity != null ? `${Math.round(s.equity)}%` : s.act) || '', key = txt + '|' + (s.sub || ''); if (a.dataset.k !== key) { a.dataset.k = key; a.textContent = txt; if (s.hand && s.sub) a.append(el(`<small>${s.sub}</small>`)); a.className = 'ac ' + (s.hand ? 'k-hand' : s.equity != null ? 'k-eq' : s.kind ? 'k-' + s.kind : ''); if (txt) { a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); } } }
  }
  _gain(at, v) { at.querySelector('.gain')?.remove(); const n = at.appendChild(el(`<em class="gain">+${won(v)}</em>`)); setTimeout(() => n.remove(), 2600); }
  clearActs(all) { for (let i = 1; i < 4; i++) if (all || !this.seats[i].folded) if (this.seats[i].kind !== 'allin' && !this.seats[i].folded) this.seat(i, { act: '' }); }
  turn(i) { this.turnSeat = i; this.tags.forEach((t, k) => t && t.classList.toggle('turn', k === i)); }
  bet(i, v) { this.bets[i] = v; const e = this.betEl[i], b = e.querySelector('b'); e.classList.toggle('on', v > 0); if (v > 0) this.roll(b, v); else this.rolls.delete(b); }
  /** pots: [{amount, names}] 곁돈이 있으면 누구 몫인지 함께 적는다 */
  pot(v, pots) { const b = this.potEl.querySelector('b'); this.potEl.classList.toggle('on', v > 0); this.potEl.classList.toggle('many', pots?.length > 1); if (v > 0) this.roll(b, v); else this.rolls.delete(b); if (pots !== undefined || !v) { const p = this.potEl.querySelector('p'); p.innerHTML = this.$.split.innerHTML = pots?.length > 1 ? pots.map((q, k) => `<span>${k ? '곁돈' : '본 판돈'} <b>${won(q.amount)}</b>${k ? ` <i>${q.names}</i>` : ''}</span>`).join('') : ''; } }
  level(e) { const w = this.$.watch; w.querySelector('.seal').textContent = e.branch; w.querySelector('.w1 b').textContent = e.name; w.querySelector('.hr').textContent = `${e.han} ${e.hour}`; w.querySelector('small').innerHTML = `블라인드 <b>${won(e.sb)} / ${won(e.bb)}</b>`; w.classList.remove('new'); void w.offsetWidth; w.classList.add('new'); this.lv = e; }
  /** 하룻밤의 판: 세로 한 줄이 한 경. n: 몇 번째 판, total: 하룻밤의 판 수, place: 지금 순위 */
  hand({ n, total, per, place }) { const left = total - n + 1, w = this.$.watch, dot = (r, c) => { const k = c * per + r; return `<i class="${k < n - 1 ? 'done' : k === n - 1 ? 'now' : ''}"></i>`; }; w.querySelector('.dots').innerHTML = Array.from({ length: total }, (_, k) => dot((k / (total / per)) | 0, k % (total / per))).join(''); w.querySelector('.left').innerHTML = `${left > 1 ? `첫닭까지 ${left}판` : '마지막 판'}${place ? ` <b>${place}등</b>` : ''}`; }
  /** d.shared: 바닥 패만으로 된 족보(모두의 것) */
  mine(d) { const m = this.$.mine; m.classList.toggle('on', !!d); this.curCat = d ? d.cat ?? -1 : -1; if (d) { m.classList.toggle('shared', !!d.shared); m.querySelector('b').textContent = d.name; m.querySelector('span').innerHTML = [d.shared ? '바닥 패라 모두의 것' : brief(d.detail), d.draw].filter(Boolean).join(' · ').split(' · ').map(t => `<i>${t}</i>`).join('<u> · </u>'); this.d = d; } else this.odds(null); }
  /** 승산(0..1)과 본전: 콜하려면 넘어야 하는 확률 */
  odds(p, need = null) { const o = this.$.odds; this.p = p; o.classList.toggle('on', p != null); if (p == null) return; o.style.setProperty('--p', p); o.classList.toggle('need', need != null); o.classList.toggle('good', need != null && p >= need); if (need != null) o.style.setProperty('--b', need); o.querySelector('span').innerHTML = `<i>승산</i> <b>${Math.round(p * 100)}</b>%`; o.querySelector('small').textContent = need != null ? `본전 ${Math.round(need * 100)}%` : ''; }
  /** 모두 올인한 뒤 바닥만 까는 동안: 세 사람의 승산을 크게 */
  sweat(on) { this.root.classList.toggle('sweat', on); }
  skippable(on) { this.root.classList.toggle('skippable', on); }

  // ── 내 차례 ──
  ask(e, ctx) {
    const L = this.L = e.legal; this.raising = false; this._sure = ''; this.ctx = ctx; this.armed = performance.now() + (ctx.quick ? 0 : 380); this.$.acts.classList.remove('raising'); const call = this.$.row.querySelector('.call b'), up = this.$.row.querySelector('.up'), fold = this.$.row.querySelector('.fold'); fold.querySelector('b').textContent = '접기'; fold.classList.remove('sure'); call.parentElement.classList.remove('sure'); call.innerHTML = this.callText = L.canCheck ? '체크' : L.toCall >= L.stack ? `올인 콜 <i>${won(L.stack)}</i>` : `콜 <i>${won(L.toCall)}</i>`; this.$.row.querySelector('.call').classList.toggle('check', !!L.canCheck);
    up.style.display = L.canRaise ? '' : 'none'; this.word = L.currentBet > 0 ? '올리기' : '걸기'; up.querySelector('b').textContent = this.word; fold.classList.toggle('dim', !!L.canCheck); this.bb = ctx.bb;
    if (L.canRaise) { const base = L.currentBet, p = L.pot + L.toCall, c = v => clamp(Math.round(v / 10) * 10, L.minRaiseTo, L.maxRaiseTo), list = [['최소', L.minRaiseTo], ['판돈 ½', c(base + p * .5)], ['판돈 ¾', c(base + p * .75)], ['판돈만큼', c(base + p)], ['올인', L.maxRaiseTo]].filter(([, v], i, a) => i === 0 || i === 4 || (v > L.minRaiseTo && v < L.maxRaiseTo && v !== a[i - 1][1])); this.$.pre.innerHTML = list.map(([n, v]) => `<button data-v="${v}">${n}<small>${won(v)}</small></button>`).join(''); this._amount(c(base + p * .6)); }
    this.$.peek.innerHTML = `${(ctx.hole || []).map(c => this.card(c)).join('')}${ctx.board?.length ? `<s></s>${ctx.board.map(c => this.card(c)).join('')}` : ''}<span><b>${this.d?.name || ''}</b><small></small></span>`;
    this.$.acts.classList.add('on'); this.root.classList.add('myturn'); this._lift(); return new Promise(res => { this.req = r => { this.req = null; if (this.raising) this.onRaising?.(false); this.raising = false; this.$.acts.classList.remove('on', 'raising'); this.root.classList.remove('myturn', 'raisingnow'); if (this.$.acts.contains(document.activeElement)) document.activeElement.blur(); this._used(); res(r); }; });
  }
  /** 고르고 나면 '한 번 더' 같은 물음과 길잡이는 할 일을 다했으니 거둔다 */
  _used() { const old = x => x.now || x.hint; this._tq = (this._tq || []).filter(x => !old(x)); if (this._tOn && old(this._tOn)) this._tEnd(.01); }
  /** 되돌릴 수 없는 일은 한 번 더 누르게 한다 */
  _confirm(key, sel, text, note) { if (this._sure === key) { this._sure = ''; return true; } this._sure = key; const b = this.$.row.querySelector(sel), t = b.querySelector('b'), old = t.innerHTML; t.textContent = text; b.classList.add('sure'); this.toast(note, 2.8, false, true); clearTimeout(this._st); this._st = setTimeout(() => { if (this._sure === key) this._sure = ''; if (t.textContent === text) t.innerHTML = old; b.classList.remove('sure'); }, 2800); return false; }
  _act(a) {
    const L = this.L; if (!this.req) return; if (a === 'raise') { if (!L.canRaise) return; if (!this.raising) { this.cb.ui?.('uiPress'); return this._raise(true); } this.cb.ui?.('uiConfirm'); return this.req(this.amount >= L.maxRaiseTo ? { kind: 'allin', to: L.maxRaiseTo } : { kind: 'raise', to: this.amount }); }
    if (a === 'fold' && L.canCheck && !this._confirm('fold', '.fold', '접을까?', '돈을 내지 않고도 볼 수 있습니다. 그래도 접으려면 한 번 더')) return; if (a === 'call' && !L.canCheck && L.toCall >= L.stack && !this._confirm('call', '.call', '정말 올인?', '가진 엽전을 모두 겁니다. 한 번 더 누르면 올인')) return;
    this.cb.ui?.(a === 'fold' ? 'uiPress' : 'uiConfirm'); this.req(a === 'fold' ? { kind: 'fold' } : L.canCheck ? { kind: 'check' } : { kind: 'call' });
  }
  _raise(on) { this.raising = on; this.armed = performance.now() + 320; this.$.acts.classList.toggle('raising', on); this.root.classList.toggle('raisingnow', on); this.pn = null; this.onRaising?.(on); if (on) this._amount(this.amount); else { this.$.row.querySelector('.up b').textContent = this.word; this.$.acts.classList.remove('all'); this.cb.ui?.('uiHover'); } }
  _fromT(t) { const { minRaiseTo: a, maxRaiseTo: b } = this.L; if (t >= .995) return b; const u = this.bb >= 100 ? 50 : 10, k = Math.max(1.0001, b / a), v = a * k ** t; return clamp(Math.round(v / u) * u, a, b); }
  _toT(v) { const { minRaiseTo: a, maxRaiseTo: b } = this.L; return b <= a ? 1 : Math.log(v / a) / Math.log(b / a); }
  _step(d) { const u = Math.max(10, this.bb / 2), L = this.L; this._amount(clamp(Math.round((this.amount + d * u) / 10) * 10, L.minRaiseTo, L.maxRaiseTo)); this.cb.ui?.('uiHover'); }
  _amount(v, fromRange) {
    this.amount = v; const L = this.L, $ = this.$, all = v >= L.maxRaiseTo, pay = v - L.myBet, left = L.stack - pay, t = this._toT(v), pct = this.p != null ? `승산 ${Math.round(this.p * 100)}%` : ''; if (!fromRange) $.range.value = Math.round(t * 1000); $.range.style.setProperty('--t', t); $.range.setAttribute('aria-valuetext', `${won(v)}냥`); $.out.innerHTML = `${COIN}${won(v)}<small>냥</small>`;
    $.cost.innerHTML = `<span>${L.myBet ? `<b>${won(pay)}</b>냥 더 냄` : `남는 밑천 <b>${won(left)}</b>냥`}</span><span>${L.myBet ? `남는 밑천 <b>${won(left)}</b>냥` : `판돈 <b>${won(L.pot + pay)}</b>냥`}</span>`; const s = $.peek.querySelector('small'); if (s) s.textContent = pct;
    if (this.raising) $.row.querySelector('.up b').innerHTML = all ? '올인' : this.word === '걸기' ? `${won(v)} <u>걸기</u>` : `${won(v)}<u>으로 올리기</u>`; $.acts.classList.toggle('all', all && this.raising); $.pre.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); this.cb.amount?.(all ? 1 : clamp(pay / Math.max(1, L.stack), 0, 1));
  }

  // ── 말과 큰 글씨 ──
  /** 말이 끝나기 전에 거둔다 */
  hush(i) { this.says[i]?.el.classList.add('bye'); }
  say(i, text) { this.says[i]?.el.remove(); const n = this.$.says.appendChild(el(`<p class="say s${i}"><small>${NAME[i]}</small><span></span></p>`)), sp = n.lastChild; [...text].forEach((c, k) => { const s = document.createElement('i'); s.textContent = c; s.style.animationDelay = k * 38 + 'ms'; sp.append(s); }); const o = this.says[i] = { el: n }; this.later(1.7 + text.length * .095, () => n.classList.add('bye')); this.later(2.3 + text.length * .095, () => { n.remove(); if (this.says[i] === o) delete this.says[i]; }); }
  /** 큰 글씨. 가로 화면에서는 하늘 빈자리에 세로로, 세로 화면에서는 등불 자리에 가로로 건다. cat: 족보 번호(별자리), gain: 딴 돈 */
  banner({ over = '', main, sub = '', note = '', kind = '', cat = -1, gain = '' }, dur = 2) {
    const id = this._bn = (this._bn || 0) + 1, b = this.$.banner, words = main.split(' '); b.className = 'banner'; void b.offsetWidth;
    b.innerHTML = `${cat >= 0 ? `<div class="crest">${starSvg(cat)}</div>` : ''}<div class="tall"><div class="ink"></div><div class="col"><h2>${words.map(w => `<span>${w}</span>`).join(' ')}</h2>${over ? `<p>${over}</p>` : ''}${sub && cat >= 0 ? `<p class="d">${sub.replace(/\d+/g, '<i>$&</i>')}</p>` : ''}</div></div>${gain ? `<b class="gain">${COIN}${gain}<i>냥</i></b>` : ''}${cat >= 0 ? `<small><em>${starSay(cat)}</em></small>` : sub ? `<small>${sub}${note ? `<em>${note}</em>` : ''}</small>` : ''}`;
    b.style.setProperty('--n', Math.max(...words.map(w => [...w].length))); b.style.setProperty('--w', [...main].length); b.className = `banner on ${kind}${words.length > 1 ? ' two' : ''}${cat >= 0 ? ' starry' : ''}`; this.bnBox = null; this.later(dur, () => { if (id === this._bn) b.classList.add('bye'); });
  }
  /** 다음 장면이 시작되면 앞 장면의 큰 글씨를 거둔다 */
  unbanner() { this._bn = (this._bn || 0) + 1; this.$.banner.classList.add('bye'); }
  /** 알림은 차례를 지킨다: 앞의 것은 적어도 1.6초 보이고 물러난다. now: 줄을 서지 않고 바로 */
  toast(t, dur = 2.4, hint = false, now = false) { const q = this._tq ||= []; if (now) q.length = 0; else if (q.length > 2) q.shift(); q.push({ t, dur, hint, now }); if (!this._tOn || now) this._toast(); else this._tEnd(Math.max(.06, 1.6 - (this.now - this._tAt))); }
  _toast() {
    const x = this._tq.shift(), n = this.$.toast; this.jobs.delete(this._tt); this._tOn = x; if (!x) return; n.textContent = x.t; n.classList.remove('on'); n.classList.toggle('hint', x.hint); n.classList.toggle('up', this.root.classList.contains('myturn')); void n.offsetWidth; n.classList.add('on'); this._tAt = this.now;
    this._tEnd = s => { this.jobs.delete(this._tt); this._tt = this.later(s, () => { n.classList.remove('on'); this._tt = this.later(.24, () => this._toast()); }); }; this._tEnd(this._tq.length ? Math.min(x.dur, 1.6) : x.dur);
  }
  /** 세로 화면에서 내 차례가 되면 단추 자리에 있던 알림을 거두었다가 위에 다시 단다. 차례가 끝날 때는 뜬 자리에 그대로 둔다 */
  _lift() { const x = this._tOn; if (!x || this.$.toast.classList.contains('up') || !matchMedia('(max-aspect-ratio: 1/1)').matches) return; const left = x.dur - (this.now - this._tAt); if (left > .6) this._tq.unshift({ ...x, dur: Math.max(1.4, left) }); this._tEnd(0); }
  /** 화면을 읽어 주는 이에게: 바닥 패와 도깨비의 행동 */
  tell(t) { const n = this.$.sr, s = document.createElement('span'); s.textContent = t + '. '; n.append(s); while (n.children.length > 5) n.firstChild.remove(); }

  // ── 매 프레임: 장면의 자리를 화면 좌표로 ──
  /** 큰 글씨가 차지한 자리: 말은 그 자리를 비켜 앉는다 */
  _banner() { const b = this.$.banner; if (!b.classList.contains('on') || b.classList.contains('bye')) return null; if (this.bnBox && this.frame % 20) return this.bnBox; const o = this.root.getBoundingClientRect(); let l = 1e5, t = 1e5, r = 0, m = 0; for (const c of b.children) { const q = c.getBoundingClientRect(); if (!q.width) continue; l = Math.min(l, q.left - o.left); t = Math.min(t, q.top - o.top); r = Math.max(r, q.right - o.left); m = Math.max(m, q.bottom - o.top); } return this.bnBox = [l - 14, t, r + 14, m + 14]; }
  _edges(W, H) { if (this._eW === W && this._eH === H && this.frame++ % 90) return; this._eW = W; this._eH = H; this.frame = 1; const o = this.root.getBoundingClientRect(), a = this.$.watch.getBoundingClientRect(), b = this.$.tools.getBoundingClientRect(); const css = getComputedStyle(document.documentElement), px = k => parseFloat(css.getPropertyValue(k)) || 0, m = clamp(W * .0125, 8, 24); this.edge = { l: a.right - o.left + 12, r: b.left - o.left - 12, y: Math.max(a.bottom, b.bottom) - o.top + 6, L: m + px('--sl'), R: W - m - px('--sr'), T: 8 + px('--st') }; }
  /** 화면이 그려지는 동안만 흐르는 시계. 창을 열어 두거나 다른 탭에 다녀와도 읽던 글이 그대로 남는다 */
  later(s, fn) { const j = { at: this.now + s, fn }; this.jobs.add(j); return j; }
  update(stage, dt) {
    this.now += dt; for (const j of [...this.jobs]) if (j.at <= this.now && this.jobs.delete(j)) j.fn();
    for (const [n, r] of this.rolls) if (r.t != null && r.t < 1) { r.t = Math.min(1, r.t + dt * 2.4); r.v = r.from + (r.to - r.from) * (1 - (1 - r.t) ** 3); n.textContent = won(r.t >= 1 ? r.to : Math.round(r.v / 10) * 10); if (r.t >= 1) r.v = r.to; }
    if (!this.shown) return; const W = stage.eng.w, H = stage.eng.h, cam = stage.eng.camera, v = this.v, proj = p => { v.copy(p).project(cam); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H, v.z < 1]; }, put = (n, x, y) => { n.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }; this._edges(W, H); const B = this._banner();
    // 세로 화면에서 위에 걸린 알림 띠가 있으면 말은 그 아래에 앉는다
    const n = this.$.toast, lid = n.classList.contains('up') && n.classList.contains('on') ? n.offsetTop + n.offsetHeight + 8 : 0; this.lid = (this.lid || 0) + (lid - (this.lid || 0)) * Math.min(1, dt * 12); const E = this.lid > 1 ? { ...this.edge, T: Math.max(this.edge.T, this.lid), y: Math.max(this.edge.y, this.lid) } : this.edge;
    const wide = W > H, hit = (a, b, m = 0) => a && b && a[0] < b[0] + b[2] + m && b[0] < a[0] + a[2] + m && a[1] < b[1] + b[3] + m && b[1] < a[1] + a[3] + m, Bx = B && [B[0], B[1], B[2] - B[0], B[3] - B[1]];
    for (let i = 1; i < 4; i++) {
      const t = this.tags[i], a = stage.labelAt(i), [x, y, ok] = proj(a.pos); t.style.visibility = ok ? '' : 'hidden'; const w = t.offsetWidth || 90, h = t.offsetHeight || 40; let px = x + (a.side < 0 ? -w : a.side > 0 ? 0 : -w / 2), py = y - h / 2; const over = a.side > 0 ? px + w - E.R : E.L - px; px = clamp(px, E.L, E.R - w);
      // 이름표가 길어 탈 쪽으로 밀려들면 턱 아래로 내린다
      if (wide && a.side && over > w * .18) { const [, cy] = proj(stage.chestAt(i)); py = Math.max(py, cy - h * .2); } py = clamp(py, px < E.l || px + w > E.r ? E.y + 4 : E.T, H - h - 8);
      // 세로 화면: 연 패를 가리지 않게 그 위로 올라앉는다
      { const s = this.seats[i], open = !wide && a.side && (s.hand || s.equity != null), up = open ? Math.min(0, Math.min(...stage.showTopAt(i).map(p => proj(p)[1])) - h + 3 - py) : 0; t.up = (t.up || 0) + (up - (t.up || 0)) * Math.min(1, dt * 9); py += t.up; } put(t, px, py); t.box = [px, py, w, h]; t.classList.toggle('left', a.side < 0); t.classList.toggle('mid', a.side === 0);
      const s = this.says[i]; if (s) {
        const [sx, sy] = proj(stage.sayAt(i)); let sw = s.el.offsetWidth, sh = s.el.offsetHeight, Y = clamp(sy - sh, E.T, H - sh - 8); const top = Y < E.y, lo = top ? E.l : E.L, hi = top ? E.r : E.R; let X = clamp(sx - sw / 2, lo, Math.max(lo, hi - sw));
        // 모서리 창을 피하느라 제 주인에게서 너무 멀어지면, 한 줄 내려 주인 위에 앉는다
        if (top && (hi - lo < sw || Math.abs(X + sw / 2 - sx) > sw * .4)) { Y = E.y; X = clamp(sx - sw / 2, E.L, E.R - sw); }
        // 그 자리가 탈을 가리면(좁은 화면) 가슴 앞으로 내린다
        { const [, my] = proj(stage.faceAt(i)), [, ty] = proj(stage.faceAt(i, .15)); if (s.low ||= this.cineOn || Y + sh > ty + (my - ty) * .55 && Y < my) { const [cx, cy] = proj(stage.chestAt(i)); X = clamp(cx - sw / 2, E.L, E.R - sw); Y = Math.min(cy - sh * .2, H - sh - 8); } }
        // 큰 글씨와 부딪치면 옆이나 아래로 비킨다. 허생원은 왼쪽 자리가 좁으면 줄을 바꿔 앉힌다
        if (B && X < B[2] && X + sw > B[0] && Y < B[3]) { if (wide && i !== 1 && B[2] + sw < E.r) X = Math.max(B[2], X); else if (wide && i === 1) { const [cx, cy] = proj(stage.chestAt(i)), room = Math.max(110, B[0] - E.L); if (sw > room && !s.fit) { s.fit = true; s.el.style.maxWidth = room + 'px'; sw = s.el.offsetWidth; sh = s.el.offsetHeight; } X = clamp(cx - sw / 2, E.L, Math.max(E.L, B[0] - sw)); Y = cy - sh / 2; } else Y = B[3]; }
        // 먼저 한 말과 겹치면 그 위(자리가 없으면 아래)에 앉힌다
        if (s.lift == null) { s.lift = 0; for (const k in this.says) { const o = this.says[k].box; if (this.says[k] !== s && o && X < o[0] + o[2] + 10 && o[0] < X + sw + 10 && Y < o[1] + o[3] + 6 && o[1] < Y + sh + 6) s.lift = Math.min(s.lift, o[1] - sh - 6 - Y); } if (Y + s.lift < E.T) s.lift = -s.lift; }
        // 큰 글씨 아래로 비켜 앉은 말은 다시 올라가지 않는다
        const y2 = Math.max(E.T, Y + (B && Y === B[3] ? Math.abs(s.lift) : s.lift)); s.box = [X, y2, sw, sh]; put(s.el, X, y2);
      }
    }
    // 이름표는 말과 큰 글씨에 자리를 내준다. 다만 막 한 행동이 적혀 있으면 말이 조금 겹쳐도 남는다
    for (let i = 1; i < 4; i++) { const t = this.tags[i], live = !!t.querySelector('.ac').textContent; let hid = hit(t.box, Bx, -6); for (const k in this.says) if (hit(t.box, this.says[k].box, live ? -14 : 0)) hid = true; if (t.hid !== hid) t.classList.toggle('under', t.hid = hid); }
    if (W > H && this.$.banner.classList.contains('on')) { const [a] = proj(stage.headSide(1, .37)), [b] = proj(stage.headSide(2, -.19)), x = clamp((a + b) / 2 / W, .25, .5); this.bx = this.bx ? this.bx + (x - this.bx) * Math.min(1, dt * 4) : x; this.$.banner.style.setProperty('--bx', `${(this.bx * 100).toFixed(2)}%`); } else this.bx = 0;
    // 액수 창이 열려 있으면 그 밑에 깔리는 액수는 숨긴다
    let P = null; if (this.raising) { if (!this.pn || this.frame % 12 === 0) { const o = this.root.getBoundingClientRect(), r = this.$.raise.getBoundingClientRect(); this.pn = [r.left - o.left, r.top - o.top, r.width, r.height]; } P = this.pn; } const pill = (n, x, y, hide = false) => { put(n, x, y); const q = n.firstElementChild, w = n.offsetWidth ? q.offsetWidth : 0; const c = hide || !!P && hit([x - w / 2, y - 16, w, 32], P); if (n.cov !== c) n.classList.toggle('cov', n.cov = c); };
    for (let i = 0; i < 4; i++) if (this.bets[i] > 0) { const [x, y] = proj(stage.betLabelAt(i)); pill(this.betEl[i], x, y); } { // 모인 판돈의 이름표는 더미 바로 옆에 붙고, 세로 화면에서는 들고 있는 내 패를 가리지 않는다
      const q = this.potEl.firstElementChild, list = q.nextElementSibling, a = stage._pa; let [x, y] = proj(stage.potLabelAt()); this.potEl.classList.toggle('near', (!wide || innerHeight <= 460) && a > .5); x += (wide ? -1 : 1) * a * (q.offsetWidth / 2 + 6); if (!wide && a > .02) { const tops = stage.handTops().map(p => proj(p)[1]); if (tops.length) y = Math.min(y, Math.min(...tops) - q.offsetHeight / 2 - 3); }
      // 가로 화면: (곁돈 내역까지 한 덩어리로 보아) 왼쪽 아래의 내 족보 글씨와 부딪치면 살짝 옆으로, 많이 겹치면 그 위로 올라앉는다. 족보 위에 곁돈 목록이 따로 있으면 같은 돈을 두 번 적지 않는다
      let up = 0, dx = 0, hide = false; if (wide && a > .5 && this.$.mine.classList.contains('on')) {
        if (!this.mb || !(this.frame % 10)) { const o = this.root.getBoundingClientRect(), R = document.createRange(); this.mb = [...this.$.mine.children].map(e => { R.selectNodeContents(e); const r = R.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height]; }); }
        const h = q.offsetHeight, more = list.offsetHeight ? list.offsetHeight + 6 : 0, w = Math.max(q.offsetWidth, more && list.offsetWidth), l = x + q.offsetWidth / 2 - w, m = this.mb.filter(b => hit([l, y - h / 2, w, h + more], b, 3)); if (m.length) { const need = Math.max(...m.map(b => b[0] + b[2])) + 8 - l; if (need <= 14) dx = need; else if (this.$.split.offsetHeight) hide = true; else up = this.mb[0][1] - 5 - more - h / 2 - y; }
      }
      const k = Math.min(1, dt * 9); this.potUp = (this.potUp || 0) + (up - (this.potUp || 0)) * k; this.potDx = (this.potDx || 0) + (dx - (this.potDx || 0)) * k; pill(this.potEl, x + this.potDx, y + this.potUp, hide); }
  }

  // ── 겹창 ──
  sheetOpen(title, body, { cls = '', onClose, read = false } = {}) {
    document.querySelector('.sheet')?.close?.(); const back = document.activeElement, s = el(`<div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${title}"><div class="pane lacq"><header><h2>${title}</h2><button class="x" aria-label="닫기">${icon('close')}</button></header><div class="body" tabindex="0"></div></div></div>`); s.querySelector('.body').append(...[].concat(body)); let open = true;
    const close = () => { if (!open) return; open = false; removeEventListener('keydown', key, true); s.classList.add('bye'); this.root.inert = !this.shown; this.cb.sheet?.(false); back?.focus?.({ preventScroll: true }); setTimeout(() => s.remove(), 260); onClose?.(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Tab') { const f = [...s.querySelectorAll('button,input,.body')], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } };
    s.close = close; addEventListener('keydown', key, true); s.addEventListener('click', e => { if (e.target === s || e.target.closest('.x')) { this.cb.ui?.('uiPress'); close(); } }); this.root.parentElement.append(s); this.root.inert = true; this.cb.sheet?.(true); s.querySelector(read ? '.body' : '.x').focus({ preventScroll: true }); return { el: s, close };
  }
  card(c) { const s = c & 3, r = c >> 2; return `<i class="pc" style="background-position:${(r / 12 * 100).toFixed(2)}% ${(s / 3 * 100).toFixed(2)}%"></i>`; }
  /** first: 첫 화면에서 연 길잡이. 규칙부터 보여 준다 */
  help(first = !this.shown) {
    const cur = this.shown ? this.curCat : -1, rows = RANKS.map(([k, d, c]) => `<li class="${k === cur ? 'cur' : ''}"><span class="five">${parseAll(c).map(x => this.card(x)).join('')}</span><span><b>${HAND_NAMES[k]}</b><small>${k === cur ? '지금 내 패' : d}</small></span></li>`).join(''), ranks = `<section><h3>족보 <small>위로 갈수록 센 패</small></h3><ol class="ranks">${rows}</ol></section>`, how = `<section class="how">${first ? FLOW + READ : READ + FLOW}${WORDS}</section>`;
    const h = this.sheetOpen('족보와 길잡이', el(`<div class="help${first ? ' first' : ''}">${first ? how + ranks : ranks + how}</div>`), { read: true }); if (!first) h.el.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
  }
}
/** 족보 이름이 큰 글씨로 따로 있으니 풀이에서는 이름을 덜어 낸다: '2 원페어, 에이스 키커' → '2가 두 장 · 에이스 키커' */
const iga = w => w + (/(에이스|[2459])$/.test(w) ? '가' : '이');
const brief = d => (d || '').replace(/^(\S+) 원 ?페어/, (_, w) => iga(w) + ' 두 장').replace(/^(\S+) 투 ?페어/, (_, w) => iga(w) + ' 두 장씩').replace(/^(\S+) 트리플/, (_, w) => iga(w) + ' 세 장').replace(/^(\S+) 포카드/, (_, w) => iga(w) + ' 네 장').replace(/^(\S+) 풀 ?하우스, (\S+) (?:원 ?)?페어/, (_, a, b) => `${iga(a)} 세 장, ${iga(b)} 두 장`).replace(/ 하이 (스트레이트 플러시|스트레이트|플러시)/, ' 하이').replace(/ 로열 플러시/, '').replace(/, (.+) 키커/, ' · $1 키커').replace(/ (장|키커|하이)/g, '\u00a0$1');
export { el, icon, won, brief, HAND_NAMES, COIN };
