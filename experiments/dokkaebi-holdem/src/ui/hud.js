// 화면 위의 글과 단추. 3D 장면의 자리(머리 옆, 베팅 앞)를 따라다니는 이름표, 세로쓰기 큰 글씨, 옻칠 단추.
import { Vector3 } from '../../vendor/three.js';
import { HAND_NAMES } from '../game/evaluator.js';
import { parseAll } from '../game/cards.js';

const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const won = n => Math.round(n).toLocaleString('ko-KR'), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wait = ms => new Promise(r => setTimeout(r, ms));
const ICON = {
  help: '<path d="M5 4.5h9.5a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3z"/><path d="M5 16.5a3 3 0 0 1 3-3h9.5M8.6 8h5.2"/>', sound: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z"/><path class="on" d="M15.2 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="off" d="m15.5 9.5 5 5m0-5-5 5"/>',
  gear: '<path d="M4 7h9m5 0h2M4 12h3m5 0h8M4 17h8m5 0h3"/><circle cx="15.5" cy="7" r="2"/><circle cx="9.5" cy="12" r="2"/><circle cx="14.5" cy="17" r="2"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const RANKS = [['royal', '로열 플러시', '같은 무늬 10·J·Q·K·A', 'As Ks Qs Js Ts'], [8, '스트레이트 플러시', '같은 무늬로 이어진 다섯 장', '9h 8h 7h 6h 5h'], [7, '포카드', '같은 숫자 네 장', 'Qs Qh Qd Qc 7d'], [6, '풀 하우스', '트리플 하나와 페어 하나', 'Kd Kh Ks 9c 9d'], [5, '플러시', '같은 무늬 다섯 장', 'Ad Jd 8d 6d 3d'], [4, '스트레이트', '무늬 상관없이 이어진 다섯 장', '9c 8d 7s 6h 5c'], [3, '트리플', '같은 숫자 세 장', '8s 8h 8d Kc 4d'], [2, '투 페어', '페어 두 벌', 'Jh Jc 5s 5d As'], [1, '원 페어', '같은 숫자 두 장', 'Ts Th Kd 7c 2h'], [0, '하이 카드', '아무것도 없으면 높은 장 싸움', 'Ah Qc 9s 6d 3c']];

export class Hud {
  constructor(root, { cb = {}, sheet = () => '' } = {}) {
    this.root = root; this.cb = cb; this.sheet = sheet; this.v = new Vector3(); this.seats = [{}, {}, {}, {}]; this.bets = [0, 0, 0, 0]; this.rolls = new Map(); this.shown = false; this.turnSeat = -1;
    root.innerHTML = `
      <div class="tag watch" aria-live="polite"><i class="seal"></i><div><b></b><span class="hr"></span><small></small><em class="dots" aria-hidden="true"></em></div></div>
      <nav class="tools"><button data-t="help" aria-label="족보와 규칙">${icon('help')}</button><button data-t="sound" aria-label="소리 켜고 끄기">${icon('sound')}</button><button data-t="gear" aria-label="설정">${icon('gear')}</button></nav>
      <div class="world"></div>
      <div class="me"><div class="purse"><small>내 밑천</small><b>0</b><span>냥</span></div><div class="mine" aria-live="polite"><b></b><span></span></div><div class="odds"><i></i><span></span></div></div>
      <div class="acts" role="group" aria-label="내 차례"><div class="raise"><div class="amt"><button data-s="-1" aria-label="줄이기">−</button><output></output><button data-s="1" aria-label="늘리기">+</button></div><input type="range" min="0" max="1000" step="1" aria-label="올릴 액수"><div class="pre"></div></div><div class="row"><button class="b fold" data-a="fold"><b>접기</b><kbd>F</kbd></button><button class="b call" data-a="call"><b>콜</b><kbd>C</kbd></button><button class="b up" data-a="raise"><b>올리기</b><kbd>R</kbd></button></div></div>
      <div class="says"></div><div class="banner" aria-live="assertive"></div><div class="toast" role="status"></div>`;
    const q = s => root.querySelector(s); this.$ = { watch: q('.watch'), world: q('.world'), me: q('.me'), acts: q('.acts'), raise: q('.raise'), row: q('.row'), says: q('.says'), banner: q('.banner'), toast: q('.toast'), purse: q('.purse b'), mine: q('.mine'), odds: q('.odds'), range: q('input'), out: q('output'), pre: q('.pre'), tools: q('.tools') };
    this.tags = [null, 1, 2, 3].map(i => i && this.$.world.appendChild(el(`<div class="who s${i}"><div class="nm"><b></b><span class="btn" title="딜러">딜러</span></div><div class="st"><span></span><small>냥</small></div><div class="ac"></div></div>`)));
    this.betEl = [0, 1, 2, 3].map(i => this.$.world.appendChild(el(`<div class="bet s${i}"><b></b></div>`))); this.potEl = this.$.world.appendChild(el('<div class="pot"><small>판돈</small><b></b><span>냥</span></div>'));
    this.$.tools.addEventListener('click', e => { const t = e.target.closest('button')?.dataset.t; if (!t) return; cb.ui?.('uiPress'); if (t === 'help') this.help(); if (t === 'gear') cb.settings?.(); if (t === 'sound') cb.mute?.(); });
    this.$.acts.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !this.req) return; if (b.dataset.a) this._act(b.dataset.a); else if (b.dataset.s) this._step(+b.dataset.s); else if (b.dataset.v) this._amount(+b.dataset.v); }); this.$.range.addEventListener('input', () => this._amount(this._fromT(+this.$.range.value / 1000), true));
    addEventListener('keydown', e => { if (e.repeat && !/Arrow/.test(e.key)) return; if (document.querySelector('.sheet')) return; if (!this.req) return; const k = e.key.toLowerCase(); if (k === 'f') this._act('fold'); else if (k === 'c' || (k === ' ' && !this.raising)) { e.preventDefault(); this._act('call'); } else if (k === 'r') this._act('raise'); else if (k === 'enter' && this.raising) this._act('raise'); else if (k === 'escape' && this.raising) this._raise(false); else if (k === 'arrowup' || k === 'arrowright') { if (this.raising) { e.preventDefault(); this._step(1); } } else if (k === 'arrowdown' || k === 'arrowleft') { if (this.raising) { e.preventDefault(); this._step(-1); } } });
  }
  show(on) { this.shown = on; this.root.classList.toggle('live', on); }
  /** 클로즈업 동안 이름표와 숫자를 거둔다 */
  cine(on) { this.root.classList.toggle('cine', on); }
  mute(m) { this.$.tools.querySelector('[data-t=sound]').classList.toggle('mute', m); }

  // ── 숫자는 굴러가며 바뀐다 ──
  roll(node, to) { const r = this.rolls.get(node) || { v: 0 }; r.from = r.v; r.to = to; r.t = 0; this.rolls.set(node, r); if (Math.abs(to - r.v) < 1) { r.v = to; node.textContent = won(to); } }
  // ── 자리 ──
  seat(i, o) {
    const s = Object.assign(this.seats[i], o); if (i === 0) { if (o.stack != null) this.roll(this.$.purse, o.stack); if ('dealer' in o) this.$.me.classList.toggle('dealer', !!o.dealer); this.$.me.classList.toggle('folded', !!s.folded); return; }
    const t = this.tags[i], q = c => t.querySelector(c); if (o.name) q('.nm b').textContent = o.name; if (o.stack != null) this.roll(q('.st span'), o.stack); if ('dealer' in o) t.classList.toggle('dealer', !!o.dealer); if ('folded' in o) t.classList.toggle('folded', !!o.folded); if ('out' in o) t.classList.toggle('out', !!o.out);
    if ('act' in o || 'hand' in o || 'equity' in o) { const a = q('.ac'); const txt = s.hand || (s.equity != null ? `승산 ${Math.round(s.equity)}%` : s.act) || ''; if (a.textContent !== txt) { a.textContent = txt; a.className = 'ac ' + (s.hand ? 'hand' : s.equity != null ? 'eq' : s.kind || ''); if (txt) { a.classList.remove('pop'); void a.offsetWidth; a.classList.add('pop'); } } }
  }
  clearActs(all) { for (let i = 1; i < 4; i++) if (all || !this.seats[i].folded) if (this.seats[i].kind !== 'allin' && !this.seats[i].folded) this.seat(i, { act: '' }); }
  turn(i) { this.turnSeat = i; this.tags.forEach((t, k) => t && t.classList.toggle('turn', k === i)); }
  bet(i, v) { this.bets[i] = v; const e = this.betEl[i]; e.classList.toggle('on', v > 0); if (v > 0) this.roll(e.firstElementChild, v); else this.rolls.delete(e.firstElementChild); }
  pot(v) { this.potEl.classList.toggle('on', v > 0); if (v > 0) this.roll(this.potEl.querySelector('b'), v); }
  level(e, n) { const w = this.$.watch; w.querySelector('.seal').textContent = e.branch; w.querySelector('b').textContent = e.name; w.querySelector('.hr').textContent = e.hour; w.querySelector('small').textContent = `밑돈 ${won(e.sb)} / ${won(e.bb)}`; w.classList.remove('new'); void w.offsetWidth; w.classList.add('new'); this.lv = e; }
  hand(e) { this.$.watch.querySelector('.dots').innerHTML = Array.from({ length: e.handsPerLevel }, (_, k) => `<i class="${k < e.handInLevel - 1 ? 'done' : k === e.handInLevel - 1 ? 'now' : ''}"></i>`).join(''); }
  mine(d) { const m = this.$.mine; m.classList.toggle('on', !!d); if (d) { m.querySelector('b').textContent = d.name; m.querySelector('span').textContent = [d.detail, d.draw].filter(Boolean).join(' · '); } else this.odds(null); }
  odds(p) { const o = this.$.odds; o.classList.toggle('on', p != null); if (p != null) { o.style.setProperty('--p', p); o.querySelector('span').innerHTML = `승산 <b>${Math.round(p * 100)}</b>%`; } }

  // ── 내 차례 ──
  ask(e, ctx) {
    const L = this.L = e.legal; this.raising = false; this.$.acts.classList.remove('raising'); const call = this.$.row.querySelector('.call b'), up = this.$.row.querySelector('.up'), fold = this.$.row.querySelector('.fold'); call.innerHTML = L.canCheck ? '체크' : L.toCall >= L.stack ? `올인 콜 <i>${won(L.stack)}</i>` : `콜 <i>${won(L.toCall)}</i>`; this.$.row.querySelector('.call').classList.toggle('check', !!L.canCheck);
    up.style.display = L.canRaise ? '' : 'none'; this.word = L.currentBet > 0 ? '올리기' : '걸기'; up.querySelector('b').textContent = this.word; fold.classList.toggle('dim', !!L.canCheck); this.bb = ctx.bb; if (L.canRaise) { const base = L.currentBet, p = L.pot + L.toCall, c = v => clamp(Math.round(v / 10) * 10, L.minRaiseTo, L.maxRaiseTo), list = [['최소', L.minRaiseTo], ['½ 판', c(base + p * .5)], ['¾ 판', c(base + p * .75)], ['한 판', c(base + p)], ['올인', L.maxRaiseTo]]; this.$.pre.innerHTML = list.filter(([n, v], i) => i === 0 || i === 4 || (v > L.minRaiseTo && v < L.maxRaiseTo)).map(([n, v]) => `<button data-v="${v}">${n}</button>`).join(''); this._amount(c(base + p * .6)); }
    this.$.acts.classList.add('on'); this.root.classList.add('myturn'); return new Promise(res => { this.req = r => { this.req = null; this.$.acts.classList.remove('on', 'raising'); this.root.classList.remove('myturn'); res(r); }; });
  }
  _act(a) {
    const L = this.L; if (!this.req) return; if (a === 'raise') { if (!L.canRaise) return; if (!this.raising) { this.cb.ui?.('uiPress'); return this._raise(true); } this.cb.ui?.('uiConfirm'); return this.req(this.amount >= L.maxRaiseTo ? { kind: 'allin', to: L.maxRaiseTo } : { kind: 'raise', to: this.amount }); }
    if (a === 'fold' && L.canCheck && !this._sure) { this._sure = true; this.note('공짜로 볼 수 있어요. 그래도 접으려면 한 번 더'); setTimeout(() => { this._sure = false; }, 2600); return; } this._sure = false; this.cb.ui?.(a === 'fold' ? 'uiPress' : 'uiConfirm'); this.req(a === 'fold' ? { kind: 'fold' } : L.canCheck ? { kind: 'check' } : { kind: 'call' });
  }
  _raise(on) { this.raising = on; this.$.acts.classList.toggle('raising', on); if (on) this._amount(this.amount); else this.$.row.querySelector('.up b').textContent = this.word; }
  _fromT(t) { const { minRaiseTo: a, maxRaiseTo: b } = this.L; if (t >= .995) return b; const u = this.bb >= 100 ? 50 : 10, k = Math.max(1.0001, b / a), v = a * k ** t; return clamp(Math.round(v / u) * u, a, b); }
  _toT(v) { const { minRaiseTo: a, maxRaiseTo: b } = this.L; return b <= a ? 1 : Math.log(v / a) / Math.log(b / a); }
  _step(d) { const u = Math.max(10, this.bb / 2), L = this.L; this._amount(clamp(Math.round((this.amount + d * u) / 10) * 10, L.minRaiseTo, L.maxRaiseTo)); this.cb.ui?.('uiHover'); }
  _amount(v, fromRange) { this.amount = v; const L = this.L, all = v >= L.maxRaiseTo; if (!fromRange) this.$.range.value = Math.round(this._toT(v) * 1000); this.$.range.style.setProperty('--t', this._toT(v)); this.$.out.innerHTML = `${won(v)}<small>냥</small>`; if (this.raising) this.$.row.querySelector('.up b').innerHTML = all ? '올인' : `${won(v)} ${this.word}`; this.$.acts.classList.toggle('all', all); this.$.pre.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); this.cb.amount?.(all ? 1 : clamp((v - L.myBet) / Math.max(1, L.stack), 0, 1)); }

  // ── 말과 큰 글씨 ──
  say(i, text) { this.says ||= {}; this.says[i]?.el.remove(); const n = this.$.says.appendChild(el(`<p class="say s${i}"><span></span></p>`)), sp = n.firstChild; [...text].forEach((c, k) => { const s = document.createElement('i'); s.textContent = c; s.style.animationDelay = k * 38 + 'ms'; sp.append(s); }); const o = this.says[i] = { el: n }; setTimeout(() => n.classList.add('bye'), 1500 + text.length * 95); setTimeout(() => { n.remove(); if (this.says[i] === o) delete this.says[i]; }, 2100 + text.length * 95); }
  async banner({ over = '', main, sub = '', kind = '', side = '' }, dur = 2) { const id = this._bn = (this._bn || 0) + 1, b = this.$.banner; b.className = 'banner'; void b.offsetWidth; b.innerHTML = `<div class="tall"><div class="ink"></div><div class="col"><h2>${main}</h2>${over ? `<p>${over}</p>` : ''}</div></div>${sub ? `<small>${sub}</small>` : ''}`; b.style.setProperty('--n', [...main].length); b.className = `banner on ${kind} ${side}`; await wait(dur * 1000); if (id === this._bn) b.classList.add('bye'); }
  toast(t, dur = 2.4) { const n = this.$.toast; n.textContent = t; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => n.classList.remove('on'), dur * 1000); }
  note(t) { this.toast(t); }

  // ── 매 프레임: 장면의 자리를 화면 좌표로 ──
  update(stage, dt) {
    for (const [n, r] of this.rolls) if (r.t != null && r.t < 1) { r.t = Math.min(1, r.t + dt * 2.4); r.v = r.from + (r.to - r.from) * (1 - (1 - r.t) ** 3); n.textContent = won(r.t >= 1 ? r.to : Math.round(r.v / 10) * 10); if (r.t >= 1) r.v = r.to; }
    if (!this.shown) return; const W = stage.eng.w, H = stage.eng.h, cam = stage.eng.camera, L = stage.layout, v = this.v, proj = p => { v.copy(p).project(cam); return [(v.x * .5 + .5) * W, (.5 - v.y * .5) * H, v.z < 1]; }; const put = (n, x, y) => { n.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; };
    for (let i = 1; i < 4; i++) { const t = this.tags[i], a = stage.labelAt(i), [x, y, ok] = proj(a.pos); t.style.visibility = ok ? '' : 'hidden'; const w = t.offsetWidth || 90, h = t.offsetHeight || 40, px = clamp(x + (a.side < 0 ? -w : a.side > 0 ? 0 : -w / 2), 8, W - w - 8); put(t, px, clamp(y - h / 2, px < 190 || px + w > W - 170 ? 84 : 10, H - h - 8)); t.classList.toggle('left', a.side < 0); t.classList.toggle('mid', a.side === 0); const s = this.says?.[i]; if (s) { const b = stage.sayAt(i), [sx, sy] = proj(b), sw = s.el.offsetWidth, sh = s.el.offsetHeight; const X = clamp(sx - sw / 2, 10, W - sw - 10), Y = clamp(sy - sh, 8, H - sh - 8);
      if (s.lift == null) { s.lift = 0; for (const k in this.says) { const o = this.says[k].box; if (this.says[k] !== s && o && X < o[0] + o[2] + 10 && o[0] < X + sw + 10 && Y < o[1] + o[3] + 6 && o[1] < Y + sh + 6) s.lift = Math.min(s.lift, o[1] - sh - 6 - Y); } }   // 먼저 한 말과 겹치면 그 위에 앉힌다
      const y2 = Math.max(8, Y + s.lift); s.box = [X, y2, sw, sh]; put(s.el, X, y2); } }
    for (let i = 0; i < 4; i++) if (this.bets[i] > 0) { const [x, y] = proj(stage.betLabelAt(i)); put(this.betEl[i], x, y); } { const [x, y] = proj(stage.potLabelAt()); put(this.potEl, x, y); }
  }

  // ── 겹창 ──
  sheetOpen(title, body, { cls = '', onClose } = {}) { document.querySelector('.sheet')?.remove(); const s = el(`<div class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${title}"><div class="pane"><header><h2>${title}</h2><button class="x" aria-label="닫기">${icon('close')}</button></header><div class="body"></div></div></div>`); s.querySelector('.body').append(...[].concat(body)); const close = () => { removeEventListener('keydown', key, true); s.classList.add('bye'); setTimeout(() => s.remove(), 260); onClose?.(); }, key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; addEventListener('keydown', key, true); s.addEventListener('click', e => { if (e.target === s || e.target.closest('.x')) { this.cb.ui?.('uiPress'); close(); } }); this.root.parentElement.append(s); s.querySelector('.x').focus({ preventScroll: true }); return { el: s, close }; }
  card(c) { const s = c & 3, r = c >> 2; return `<i class="pc" style="background-image:url(${this.sheet('shdc'[s])});background-position:${(r % 7) / 6 * 100}% ${Math.floor(r / 7) * 100}%"></i>`; }
  help() {
    const cur = this.curCat; const rows = RANKS.map(([k, n, d, c]) => `<li class="${k === cur ? 'cur' : ''}"><span class="five">${parseAll(c).map(x => this.card(x)).join('')}</span><span><b>${n}</b><small>${d}</small></span></li>`).join('');
    this.sheetOpen('족보와 길잡이', el(`<div class="help"><section><h3>족보 <small>위로 갈수록 세다</small></h3><ol class="ranks">${rows}</ol></section><section class="how"><h3>한 판의 흐름</h3><p>손패 두 장과 바닥 다섯 장, 일곱 장 가운데 가장 좋은 다섯 장으로 겨룹니다. 패를 받은 뒤, 바닥이 석 장 · 넉 장 · 다섯 장 깔릴 때마다 한 번씩 겁니다. 모두 접으면 남은 이가 판돈을 가져갑니다.</p><h3>하룻밤</h3><p>한 경(更)에 세 판, 다섯 경이면 첫닭이 웁니다. 경이 바뀔 때마다 밑돈이 오릅니다. 셋을 모두 빈손으로 만들거나, 닭이 울 때 가장 많은 엽전을 쥐면 이깁니다.</p><h3>도깨비 읽는 법</h3><p class="s1"><b>허생원</b> 허풍을 칠 때 고개를 젖히고 불이 피어오릅니다. 진짜일 때는 오히려 점잖아집니다.</p><p class="s2"><b>연화 각시</b> 패가 좋으면 불꽃이 부자연스럽게 멎습니다. 조용할 때가 무섭습니다.</p><p class="s3"><b>범 영감</b> 패가 나쁘면 불이 까물거리고, 좋으면 활활 탑니다. 좀처럼 접지 않습니다.</p><p class="dimt">열에 여덟쯤은 참말입니다. 나머지 둘은 속임수고요.</p><h3>자판</h3><p class="keys"><kbd>F</kbd> 접기 <kbd>C</kbd> 체크 · 콜 <kbd>R</kbd> 올리기 <kbd>←</kbd><kbd>→</kbd> 액수 <kbd>Enter</kbd> 확정 <kbd>M</kbd> 소리</p></section></div>`));
  }
}
export { el, icon, won, HAND_NAMES };
