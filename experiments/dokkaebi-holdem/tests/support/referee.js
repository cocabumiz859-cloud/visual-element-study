/**
 * 심판: 엔진이 내보내는 사건만 보고 규칙을 처음부터 다시 따져 본다.
 *
 * holdem.js 의 코드는 하나도 빌려 쓰지 않고 방법도 일부러 다르게 했다.
 *   - 차례: 엔진은 '지금 행동해야 할 사람' 을 훑어 찾고, 심판은 줄(queue)을 세운다.
 *   - 곁 팟: 엔진은 층으로 자르고, 심판은 양파처럼 한 겹씩 벗긴다.
 *   - 족보: 엔진은 비트 연산, 심판은 21 가지 조합을 모두 본다. (bruteforce.js)
 * 다음에 와야 할 사건을 미리 정해 두고, 어긋나면 바로 던진다.
 */
import assert from 'node:assert/strict'
import { rankBest, compare } from './bruteforce.js'

const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze) }
  return o
}
const NEXT_STREET = { preflop: 'flop', flop: 'turn', turn: 'river' }
const isMoney = (x) => Number.isInteger(x) && x >= 0 && x % 10 === 0

/** 살아 있는 사람이 낸 돈을 한 겹씩 벗겨 팟을 만든다 */
function peel(put, inSeats) {
  const left = new Map(put), pots = []
  for (;;) {
    const on = inSeats.filter((s) => left.get(s) > 0)
    if (!on.length) break
    const slice = Math.min(...on.map((s) => left.get(s)))
    let amount = 0
    for (const [s, v] of left) { amount += Math.min(v, slice); left.set(s, Math.max(0, v - slice)) }
    pots.push({ amount, eligible: [...on].sort((a, b) => a - b) })
  }
  const dead = [...left.values()].reduce((a, b) => a + b, 0)
  if (dead) pots.at(-1).amount += dead
  return pots
}

export class Referee {
  constructor({ handsPerLevel = 3, hero = 0 } = {}) {
    this.handsPerLevel = handsPerLevel
    this.hero = hero
    this.expected = 'nightStart'
    this.hands = 0
    this.seen = {}          // 사건 종류별로 몇 번 보았나
    this.button = null
    this.buried = []
  }

  /** 사건 하나를 검사한다. turn 이면 뒤이어 reply 를 알려 준다. */
  watch(e) {
    deepFreeze(e)                                  // 엔진이 내준 배열을 나중에 고치면 여기서 들통난다
    assert.equal(e.type, this.expected, `다음 사건은 ${this.expected} 여야 한다`)
    this.seen[e.type] = (this.seen[e.type] ?? 0) + 1
    this['on_' + e.type](e)
    this.#invariants(e)
  }

  replied(reply) { this.reply = reply }

  #invariants(e) {
    if (!this.stacks) return
    for (const s of this.stacks) assert.ok(isMoney(s), `${e.type}: 칩은 음수가 아닌 10의 배수: ${s}`)
    const onTable = this.h ? [...this.h.put.values()].reduce((a, b) => a + b, 0) - this.h.paid : 0
    assert.equal(this.stacks.reduce((a, b) => a + b, 0) + onTable, this.total, `${e.type}: 칩의 총량 보존`)
  }

  // ── 밤과 판의 시작 ──
  on_nightStart(e) {
    this.stacks = e.seats.map((s) => s.stack)
    this.total = this.stacks.reduce((a, b) => a + b, 0)
    this.levels = e.levels
    this.level = -1
    this.habits = e.seats.map(() => ({ hands: 0, entered: 0, raised: 0, shoved: 0, acts: 0, bets: 0, faced: 0, folded: 0 }))
    this.expected = 'level'
  }

  on_level(e) {
    assert.equal(e.index, this.level + 1)
    this.level = e.index
    assert.equal(e.sb, this.levels[e.index].sb)
    assert.equal(e.bb, this.levels[e.index].bb)
    this.inLevel = 0
    this.expected = 'handStart'
  }

  #next(seat, pool) {
    for (let k = 1; k <= this.stacks.length; k++) { const s = (seat + k) % this.stacks.length; if (pool.includes(s)) return s }
  }

  on_handStart(e) {
    const active = this.stacks.map((_, i) => i).filter((i) => this.stacks[i] > 0)
    assert.deepEqual(e.stacks, this.stacks)
    assert.deepEqual(e.active, active)
    assert.equal(e.handNo, this.hands + 1)
    assert.equal(e.handInLevel, ++this.inLevel)
    assert.equal(e.handsPerLevel, this.handsPerLevel)
    assert.equal(e.level, this.level)
    if (this.button === null) assert.ok(active.includes(e.button))
    else {
      // 버튼은 칩이 있는 다음 자리로. 단, 둘만 남아 그 때문에 같은 사람이 빅 블라인드를 거푸 내게 되면 둘이 자리를 바꾼다.
      const next = this.#next(this.button, active), other = active.find((s) => s !== next)
      const again = active.length === 2 && other === this.lastBlind
      assert.equal(e.button, again ? other : next, '버튼 자리')
    }
    this.button = e.button
    this.lastBlind = e.bbSeat
    const sb = active.length === 2 ? e.button : this.#next(e.button, active)
    const bb = this.#next(sb, active)
    assert.equal(e.sbSeat, sb, '스몰 블라인드 자리')
    assert.equal(e.bbSeat, bb, '빅 블라인드 자리')
    assert.notEqual(sb, bb)
    const left = []                                 // 버튼 왼쪽부터 버튼까지
    for (let s = this.#next(e.button, active); left.length < active.length; s = this.#next(s, active)) left.push(s)
    this.h = {
      active, left, sb, bb, start: [...this.stacks],
      bet: new Map(active.map((s) => [s, 0])), put: new Map(active.map((s) => [s, 0])), paid: 0,
      in: new Set(active), street: 'preflop', board: [], runout: false,
      match: 0, step: this.levels[this.level].bb, matched: new Map(), bettor: null,
      said: [],
    }
    this.expected = 'blind'
  }

  #pay(seat, amount) {
    this.stacks[seat] -= amount
    this.h.bet.set(seat, this.h.bet.get(seat) + amount)
    this.h.put.set(seat, this.h.put.get(seat) + amount)
  }

  on_blind(e) {
    const { sb, bb } = this.levels[this.level]
    const small = this.h.match === 0 && this.h.bet.get(this.h.sb) === 0
    assert.equal(e.kind, small ? 'sb' : 'bb')
    assert.equal(e.seat, small ? this.h.sb : this.h.bb)
    assert.equal(e.amount, Math.min(this.stacks[e.seat], small ? sb : bb), '블라인드 금액')
    this.#pay(e.seat, e.amount)
    assert.equal(e.bet, e.amount)
    assert.equal(e.stack, this.stacks[e.seat])
    assert.equal(e.allIn, e.stack === 0)
    if (small) return
    this.h.match = bb
    this.expected = 'hole'
  }

  on_hole(e) {
    const { active, left } = this.h
    assert.deepEqual(e.order, [...left.map((s) => [s, 0]), ...left.map((s) => [s, 1])], '버튼 왼쪽부터 한 장씩 두 바퀴')
    assert.deepEqual(Object.keys(e.cards).map(Number), [...active].sort((a, b) => a - b))
    this.h.hole = e.cards
    this.h.used = new Set(Object.values(e.cards).flat())
    assert.equal(this.h.used.size, active.length * 2, '같은 카드가 두 번 나오지 않는다')
    for (const c of this.h.used) assert.ok(Number.isInteger(c) && c >= 0 && c < 52)
    // 줄 세우기: 빅 블라인드 왼쪽부터, 빅 블라인드가 맨 끝
    const at = left.indexOf(this.h.bb)
    this.h.queue = [...left.slice(at + 1), ...left.slice(0, at + 1)]
    this.#afterBet()
  }

  // ── 베팅 ──
  #reach(seat) { return Math.max(0, ...[...this.h.in].filter((s) => s !== seat).map((s) => this.h.bet.get(s) + this.stacks[s])) }
  #rival(seat) { return [...this.h.in].some((s) => s !== seat && this.stacks[s] > 0 && this.h.bet.get(s) + this.stacks[s] > this.h.match) }

  /** 줄 맨 앞에서 실제로 차례가 필요한 사람을 찾고, 없으면 라운드를 닫는다 */
  #afterBet() {
    const h = this.h
    while (h.in.size > 1 && h.queue.length) {
      const s = h.queue[0]
      const owes = Math.min(h.match, this.#reach(s)) - h.bet.get(s)
      if (h.in.has(s) && this.stacks[s] > 0 && (owes > 0 || this.#rival(s))) { this.expected = 'turn'; return }
      h.queue.shift()
    }
    const bets = [...h.bet.entries()].sort((a, b) => b[1] - a[1])
    h.excess = bets[0][1] > bets[1][1] && h.in.has(bets[0][0]) ? { seat: bets[0][0], amount: bets[0][1] - bets[1][1] } : null
    this.expected = h.excess ? 'uncalled' : 'collect'
  }

  on_turn(e) {
    const h = this.h, s = h.queue[0]
    assert.equal(e.seat, s, '차례')
    assert.equal(e.street, h.street)
    assert.deepEqual(e.board, h.board)
    const bet = h.bet.get(s), stack = this.stacks[s]
    const owes = Math.max(0, Math.min(h.match, this.#reach(s)) - bet)
    const fresh = !h.matched.has(s) || h.match - h.matched.get(s) >= h.step
    const canRaise = stack > owes && this.#rival(s) && fresh
    assert.deepEqual(e.legal, {
      toCall: Math.min(owes, stack), canCheck: owes === 0, canCall: owes > 0, canRaise,
      minRaiseTo: canRaise ? Math.min(h.match + h.step, bet + stack) : 0,
      maxRaiseTo: canRaise ? bet + stack : 0,
      currentBet: h.match, myBet: bet, stack, pot: [...h.put.values()].reduce((a, b) => a + b, 0),
    })
    if (canRaise) assert.ok(e.legal.minRaiseTo > h.match && e.legal.minRaiseTo <= e.legal.maxRaiseTo)
    this.legal = e.legal
    this.expected = 'action'
  }

  /** 지금 차례인 사람의 시야(night.view)가, 모두가 본 사건만 듣고 따로 적은 장부와 한 칸도 다르지 않은가 */
  sees(view) {
    const h = this.h, me = h.queue[0], sum = (list) => list.reduce((a, b) => a + b, 0)
    const all = (map) => this.stacks.map((_, s) => map.get(s) ?? 0)
    const put = all(h.put), can = put[me] + this.stacks[me]
    const live = [...h.in].sort((a, b) => a - b), after = h.left.slice(h.left.indexOf(me) + 1)
    assert.deepEqual(view, {
      seat: me, hole: h.hole[me], board: h.board, street: h.street, legal: this.legal,
      pot: sum(put), winnable: sum(put.map((x) => (x < can ? x : can))),          // 내가 낼 수 있는 금액까지만 내 것이 된다
      sb: this.levels[this.level].sb, bb: this.levels[this.level].bb, button: this.button, sbSeat: h.sb, bbSeat: h.bb,
      active: h.active, live, nOpponents: live.length - 1,
      stacks: this.stacks, bets: all(h.bet), put, startStacks: h.start,
      yetToAct: live.filter((s) => s !== me && this.stacks[s] > 0 && !h.matched.has(s)),
      behind: after.filter((s) => h.in.has(s)).length,
      history: h.said, habits: this.habits,
      handNo: this.hands + 1, handsLeft: this.levels.length * this.handsPerLevel - this.hands - 1,
    }, '시야')
  }

  /** 버릇 장부: 판마다 한 번만 세는 것(들어옴·올림·다짜고짜 올인)은 처음 본 순간에, 플랍 뒤의 행동은 볼 때마다 센다 */
  #note(e) {
    const h = this.h, log = h.tally?.[e.seat] ?? ((h.tally ??= {})[e.seat] = {}), up = e.kind === 'raise' || e.kind === 'bet'
    const count = (key) => { log[key] = (log[key] ?? 0) + 1 }
    if (h.street === 'preflop') {
      if (up || e.kind === 'call') log.entered = 1
      if (up) log.raised = 1
      if (up && e.stack === 0) log.shoved = 1
    } else {
      count('acts')
      if (up) count('bets')
      if (!this.legal.canCheck) { count('faced'); if (e.kind === 'fold') count('folded') }
    }
    h.said.push({ street: h.street, seat: e.seat, kind: e.kind, amount: e.amount, to: e.to, allIn: e.allIn, potBefore: this.legal.pot, toCall: this.legal.toCall, betBefore: this.legal.currentBet })
  }

  on_action(e) {
    const h = this.h, L = this.legal, r = this.reply
    assert.equal(e.seat, h.queue[0])
    const raised = e.kind === 'bet' || e.kind === 'raise'
    if (e.kind === 'fold') assert.equal(e.amount, 0)
    else if (e.kind === 'check') assert.ok(L.canCheck && e.amount === 0)
    else if (e.kind === 'call') assert.ok(L.canCall && e.amount === L.toCall)
    else {
      assert.ok(raised, `모르는 행동 ${e.kind}`)
      assert.ok(L.canRaise && e.to >= L.minRaiseTo && e.to <= L.maxRaiseTo && isMoney(e.to), `레이즈 범위 ${e.to}`)
      assert.equal(e.kind, h.match === 0 ? 'bet' : 'raise')
      assert.ok(e.to - h.match >= h.step || e.to === L.maxRaiseTo, '모자란 레이즈는 올인일 때만')
    }
    // 답이 이미 합법이었다면 그대로 이루어져야 한다
    if (r && typeof r === 'object') {
      if (r.kind === 'fold') assert.equal(e.kind, 'fold')
      if (r.kind === 'check' && L.canCheck) assert.equal(e.kind, 'check')
      if (r.kind === 'call' && L.canCall) assert.equal(e.kind, 'call')
      if (r.kind === 'allin' && L.canRaise) assert.equal(e.to, L.maxRaiseTo)
      if (r.kind === 'raise' && L.canRaise && isMoney(r.to) && r.to >= L.minRaiseTo && r.to <= L.maxRaiseTo) assert.equal(e.to, r.to)
    }
    this.#note(e)
    this.#pay(e.seat, e.amount)
    assert.equal(e.bet, h.bet.get(e.seat))
    assert.equal(e.to, e.bet)
    assert.equal(e.stack, this.stacks[e.seat])
    assert.equal(e.allIn, e.stack === 0 && e.amount > 0)
    assert.equal(e.pot, [...h.put.values()].reduce((a, b) => a + b, 0))
    h.queue.shift()
    if (e.kind === 'fold') h.in.delete(e.seat)
    if (raised) {
      if (e.to - h.match > h.step) h.step = e.to - h.match
      h.match = e.to
      h.bettor = e.seat
      const at = h.left.indexOf(e.seat)               // 건 사람 왼쪽부터 다시 줄을 선다
      h.queue = [...h.left.slice(at + 1), ...h.left.slice(0, at)]
    }
    h.matched.set(e.seat, h.match)
    this.#afterBet()
  }

  on_uncalled(e) {
    assert.deepEqual({ seat: e.seat, amount: e.amount }, this.h.excess, '아무도 받지 않은 돈')
    this.#pay(e.seat, -e.amount)
    assert.equal(e.stack, this.stacks[e.seat])
    this.expected = 'collect'
  }

  on_collect(e) {
    const h = this.h, inSeats = [...h.in]
    // 살아 있는 사람은 모두 같은 금액을 냈거나 올인이어야 한다
    const most = Math.max(...h.bet.values())
    for (const s of inSeats) assert.ok(h.bet.get(s) === most || this.stacks[s] === 0 || inSeats.length === 1, '베팅이 맞춰졌다')
    h.pots = peel(h.put, inSeats)
    assert.deepEqual(e.pots, h.pots, '곁 팟')
    assert.equal(e.total, [...h.put.values()].reduce((a, b) => a + b, 0))
    assert.equal(e.pots.reduce((a, p) => a + p.amount, 0), e.total)
    for (const s of h.active) h.bet.set(s, 0)
    h.potIndex = h.pots.length - 1
    if (inSeats.length === 1) this.expected = 'award'
    else if (h.street === 'river') this.expected = 'showdown'
    else {
      h.runout = inSeats.filter((s) => this.stacks[s] > 0).length < 2
      this.expected = h.runout ? 'reveal' : 'street'
    }
  }

  // ── 바닥과 공개 ──
  on_street(e) {
    const h = this.h
    assert.equal(e.name, NEXT_STREET[h.street])
    assert.equal(e.cards.length, e.name === 'flop' ? 3 : 1)
    assert.deepEqual(e.board, [...h.board, ...e.cards])
    for (const c of e.cards) { assert.ok(!h.used.has(c), '이미 나온 카드'); h.used.add(c) }
    Object.assign(h, { street: e.name, board: e.board, match: 0, step: this.levels[this.level].bb, matched: new Map(), bettor: null })
    if (h.runout) { this.expected = 'equity'; return }
    h.queue = [...h.left]
    this.#afterBet()
  }

  #equity(map) {
    const inSeats = [...this.h.in].sort((a, b) => a - b)
    assert.deepEqual(Object.keys(map).map(Number), inSeats)
    const sum = Object.values(map).reduce((a, b) => a + b, 0)
    assert.ok(Math.abs(sum - 100) < 0.21, `승률의 합 ${sum}`)
    if (this.h.board.length === 5) {
      const best = this.#winners(inSeats)
      for (const s of inSeats) assert.equal(map[s], best.includes(s) ? Math.round(1000 / best.length) / 10 : 0)
    }
  }

  on_reveal(e) {
    const inSeats = [...this.h.in].sort((a, b) => a - b)
    assert.deepEqual(e.hands, Object.fromEntries(inSeats.map((s) => [s, this.h.hole[s]])))
    this.#equity(e.equity)
    this.h.bettor = null
    this.expected = 'street'
  }

  on_equity(e) {
    this.#equity(e.equity)
    this.expected = this.h.street === 'river' ? 'showdown' : 'street'
  }

  #rank(seat) { return (this.h.ranks ??= {})[seat] ??= rankBest([...this.h.hole[seat], ...this.h.board]) }
  #winners(seats) {
    let best = []
    for (const s of seats) {
      const d = best.length ? compare(this.#rank(s), this.#rank(best[0])) : 1
      if (d > 0) best = [s]
      else if (d === 0) best.push(s)
    }
    return best
  }

  on_showdown(e) {
    const h = this.h
    assert.equal(h.board.length, 5)
    const inOrder = h.left.filter((s) => h.in.has(s))
    const at = h.bettor === null ? 0 : inOrder.indexOf(h.bettor)
    assert.deepEqual(e.order, [...inOrder.slice(at), ...inOrder.slice(0, at)], '보여 주는 순서')
    assert.deepEqual(Object.keys(e.hands).map(Number), [...h.in].sort((a, b) => a - b))
    for (const a of h.in) {
      assert.deepEqual(e.hands[a].cards, h.hole[a])
      assert.equal(e.hands[a].eval.cat, this.#rank(a)[0])
      for (const b of h.in) assert.equal(Math.sign(e.hands[a].eval.score - e.hands[b].eval.score), Math.sign(compare(this.#rank(a), this.#rank(b))))
    }
    this.expected = 'award'
  }

  on_award(e) {
    const h = this.h, pot = h.pots[h.potIndex]
    assert.equal(e.potIndex, h.potIndex--)
    assert.equal(e.amount, pot.amount)
    assert.equal(e.byFold, pot.eligible.length === 1)
    assert.equal(e.eval === null, e.byFold)
    const should = pot.eligible.length === 1 ? pot.eligible : this.#winners(pot.eligible)
    const order = h.left.filter((s) => should.includes(s))
    assert.deepEqual(e.winners.map((w) => w.seat), order, '이긴 사람')
    // 10냥씩 한 닢 한 닢 버튼 왼쪽부터 돌아가며 나눠 준 것과 같아야 한다
    const got = new Map(order.map((s) => [s, 0]))
    for (let left = pot.amount, i = 0; left > 0; left -= 10, i++) got.set(order[i % order.length], got.get(order[i % order.length]) + 10)
    for (const w of e.winners) {
      assert.equal(w.amount, got.get(w.seat), '나눈 몫')
      this.stacks[w.seat] += w.amount
      assert.equal(w.stack, this.stacks[w.seat])
    }
    h.paid += pot.amount
    if (h.potIndex < 0) this.#afterPay()
  }

  #afterPay() {
    const h = this.h
    assert.equal(h.paid, [...h.put.values()].reduce((a, b) => a + b, 0), '팟이 남김없이 돌아갔다')
    h.gone = h.active.filter((s) => this.stacks[s] === 0)
    h.goneAll = [...h.gone]
    this.expected = h.gone.length ? 'bust' : 'handEnd'
  }

  on_bust(e) {
    const h = this.h
    assert.ok(h.gone.includes(e.seat))
    h.gone = h.gone.filter((s) => s !== e.seat)
    const better = this.stacks.filter((s) => s > 0).length + h.goneAll.filter((s) => h.start[s] > h.start[e.seat]).length
    assert.equal(e.place, better + 1, '순위')
    this.buried.push(e.seat)
    this.expected = h.gone.length ? 'bust' : 'handEnd'
  }

  on_handEnd(e) {
    this.hands++
    assert.equal(e.handNo, this.hands)
    assert.deepEqual(e.stacks, this.stacks)
    assert.deepEqual(e.deltas, this.stacks.map((s, i) => s - this.h.start[i]))
    assert.equal(e.deltas.reduce((a, b) => a + b, 0), 0)
    for (const s of this.h.active) { this.habits[s].hands++; for (const [key, n] of Object.entries(this.h.tally?.[s] ?? {})) this.habits[s][key] += n }
    this.h = null
    const alive = this.stacks.filter((s) => s > 0).length
    this.reason = this.stacks[this.hero] === 0 ? 'busted' : alive === 1 ? 'cleared' : this.hands === this.levels.length * this.handsPerLevel ? 'dawn' : null
    this.expected = this.reason ? 'nightEnd' : this.inLevel === this.handsPerLevel ? 'level' : 'handStart'
  }

  on_nightEnd(e) {
    assert.equal(e.reason, this.reason)
    assert.deepEqual([...e.ranking].sort((a, b) => a - b), this.stacks.map((_, i) => i))
    const alive = e.ranking.filter((s) => this.stacks[s] > 0)
    assert.deepEqual(e.ranking.slice(0, alive.length), alive, '남은 사람이 먼저')
    for (let i = 1; i < alive.length; i++) assert.ok(this.stacks[alive[i - 1]] >= this.stacks[alive[i]], '칩이 많은 순서')
    assert.deepEqual(e.ranking.slice(alive.length), [...this.buried].reverse(), '늦게 털린 사람이 더 높다')
    const mine = this.stacks[this.hero]
    assert.equal(e.won, mine > 0 && this.stacks.every((s) => s <= mine), '승리 판정')
    assert.deepEqual(e.stacks, this.stacks)
    this.expected = null
  }
}
