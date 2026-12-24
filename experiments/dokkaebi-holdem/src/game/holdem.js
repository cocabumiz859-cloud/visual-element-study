/**
 * 노리밋 텍사스 홀덤, 하룻밤.
 *
 * Night#run() 은 동기 제너레이터다. 일어나는 일을 하나씩 평범한 객체로 내보내고,
 * type 이 'turn' 인 사건에서만 답({kind, to?})을 받는다.
 *
 *   const night = new Night({ seats, rng })
 *   const it = night.run()
 *   let r = it.next()
 *   while (!r.done) r = it.next(await handle(r.value))
 *
 * 자리: 0 = 나그네(남) · 1 = 서 · 2 = 북 · 3 = 동. 차례는 0→1→2→3 (시계 방향).
 * 돈의 단위는 냥이고 모든 금액은 10의 배수다.
 *
 * 'to' 와 'bet' 은 언제나 '이번 베팅 라운드에 그 사람이 내놓은 총액'이고,
 * 'amount' 는 그 사건으로 움직인 액수다.
 */
import { freshDeck, shuffle, mulberry32 } from './cards.js'
import { evaluate, equityOf, tellApart } from './evaluator.js'

export const UNIT = 10

/** 다섯 경(更) = 블라인드 다섯 단계 */
export const LEVELS = [
  { name: '초경', han: '初更', hour: '술시', branch: '戌', sb: 10, bb: 20 },
  { name: '이경', han: '二更', hour: '해시', branch: '亥', sb: 20, bb: 40 },
  { name: '삼경', han: '三更', hour: '자시', branch: '子', sb: 50, bb: 100 },
  { name: '사경', han: '四更', hour: '축시', branch: '丑', sb: 100, bb: 200 },
  { name: '오경', han: '五更', hour: '인시', branch: '寅', sb: 200, bb: 400 },
]

const STREETS = ['preflop', 'flop', 'turn', 'river']
const NEW_CARDS = { flop: 3, turn: 1, river: 1 }

// ── 순수 도우미 ──────────────────────────────────────────────────────────

/** 패를 받는 순서: 버튼 바로 왼쪽부터 시계 방향. (둘만 남으면 빅 블라인드가 먼저, 버튼이 마지막) */
export function dealOrder(active, button) {
  return [...active.filter((s) => s > button), ...active.filter((s) => s <= button)]
}

/**
 * 각자 이번 판에 낸 돈으로 팟을 나눈다. 팟을 가르는 것은 살아 있는 사람의 금액뿐이고,
 * 접은 사람의 돈은 해당하는 층에 그대로 남는다. [0] 이 메인 팟.
 * @param {number[]} put 자리별로 이번 판에 낸 총액
 * @param {boolean[]} live 자리별로 아직 패를 쥐고 있는지
 */
export function sidePots(put, live) {
  const tiers = [...new Set(put.filter((v, i) => live[i] && v > 0))].sort((a, b) => a - b)
  const pots = []
  let floor = 0
  for (const tier of tiers) {
    let amount = 0
    const eligible = []
    for (let i = 0; i < put.length; i++) {
      amount += Math.min(put[i], tier) - Math.min(put[i], floor)
      if (live[i] && put[i] >= tier) eligible.push(i)
    }
    pots.push({ amount, eligible })
    floor = tier
  }
  // 접은 사람이 살아 있는 누구보다 많이 냈다면 그 돈도 맨 위 팟에 남는다.
  if (pots.length) for (const v of put) pots[pots.length - 1].amount += Math.max(0, v - floor)
  return pots
}

/** 답을 가장 가까운 합법 행동으로 고친다. 어떤 값이 와도 던지지 않는다. */
export function coerceAction(reply, legal) {
  const kind = reply !== null && typeof reply === 'object' ? reply.kind : reply
  const fold = { kind: 'fold', to: legal.myBet }
  const stay = legal.canCheck
    ? { kind: 'check', to: legal.myBet }
    : { kind: 'call', to: legal.myBet + legal.toCall }
  switch (kind) {
    case 'fold': return fold
    case 'call': return stay
    case 'allin': return legal.canRaise ? { kind: 'raise', to: legal.maxRaiseTo } : stay
    case 'bet':
    case 'raise': {
      if (!legal.canRaise) return stay
      const asked = reply.to
      const want = typeof asked === 'number' || typeof asked === 'string' ? Number(asked) : NaN
      const to = Number.isNaN(want) ? legal.minRaiseTo : Math.round(want / UNIT) * UNIT
      return { kind: 'raise', to: Math.max(legal.minRaiseTo, Math.min(legal.maxRaiseTo, to)) }
    }
    default: return legal.canCheck ? stay : fold   // 'check' 도 여기로: 낼 돈이 있으면 접은 것으로 본다
  }
}

const COINS = [1000, 500, 100, 50, 10]
const SPLIT = [2, 5, 2, 5]   // 큰 닢 하나를 바로 아래 닢으로 바꾸면 몇 개가 되는가

/**
 * 금액을 엽전 더미로 나눈다. 합은 언제나 정확하고, 액수가 클수록 더미도 커 보이며,
 * 되도록 여러 가지 닢이 섞이게 한다. (7990 같은 끝자리가 아니면 max 개 이하)
 * @returns {{value:number, count:number}[]} 큰 닢부터
 */
export function chipsFor(amount, max = 14) {
  let rest = Math.max(0, Math.floor(amount / UNIT) * UNIT)
  if (!rest) return []
  // 자리가 넉넉하면 더 수북하게. 2,000냥을 넘으면 액수에 비례해 쌓여, 큰돈이 한눈에 커 보인다
  const roomy = max > 26, R = roomy ? 6 : 3
  const target = Math.min(max, 1 + (max > 14 ? 2.6 : 1.4) * Math.log2(rest / UNIT) + (roomy ? Math.max(0, rest - 2000) / UNIT * 0.08 : 0))
  const base = COINS.map((v) => { const n = Math.floor(rest / v); rest -= n * v; return n })
  let best = base, bestCost = Infinity
  // 닢마다 0~2 개(자리가 넉넉하면 5 개)까지 헐어 보고 가장 보기 좋은 조합을 고른다.
  for (let code = 0; code < R ** 4; code++) {
    const n = base.slice()
    let ok = true
    for (let i = 0, q = code; i < 4 && ok; i++, q = Math.floor(q / R)) {
      const broken = q % R
      n[i] -= broken
      n[i + 1] += broken * SPLIT[i]
      ok = n[i] >= 0
    }
    if (!ok) continue
    const count = n.reduce((a, b) => a + b, 0)
    const kinds = n.filter(Boolean).length
    const cost = Math.abs(count - target) + (count > max ? 100 : 0) - kinds * 0.8
    if (cost < bestCost - 1e-9) { best = n; bestCost = cost }
  }
  return COINS.map((value, i) => ({ value, count: best[i] })).filter((c) => c.count > 0)
}

/**
 * 연출·시험용으로 쌓은 덱. 지정한 자리에 지정한 패가 가고 바닥이 지정한 대로 깔린다.
 * new Night({ deckFor: (info) => stackDeck({ ...info, hole: { 0: [48, 49] }, board: [...] }) })
 */
export function stackDeck({ active, button, hole = {}, board = [], rng = Math.random }) {
  const used = new Set([...Object.values(hole).flat(), ...board])
  const rest = shuffle(freshDeck().filter((c) => !used.has(c)), rng)
  const deck = []
  for (let k = 0; k < 2; k++) for (const s of dealOrder(active, button)) deck.push(hole[s]?.[k] ?? rest.pop())
  for (let i = 0; i < 5; i++) {
    if (i === 0 || i > 2) deck.push(rest.pop())   // 버리는 카드
    deck.push(board[i] ?? rest.pop())
  }
  return deck.concat(rest)
}

// ── 하룻밤 ───────────────────────────────────────────────────────────────

export class Night {
  /**
   * @param {object} o
   * @param {{id:string,name:string,human?:boolean,stack:number}[]} o.seats
   * @param {typeof LEVELS} [o.levels]
   * @param {number} [o.handsPerLevel]
   * @param {() => number} [o.rng] [0,1) 난수
   * @param {number|null} [o.firstButton] 첫 판의 버튼 자리. 없으면 rng 로 뽑는다.
   * @param {(info:{handNo:number,button:number,active:number[]}) => number[]|null|undefined} [o.deckFor] 덱 바꿔치기
   * @param {object|null} [o.from] 이어서 치기. 전에 적어 둔 `at`: { handNo 마친 판 수, stacks, button 다음 판의 버튼, out, habits }
   * @param {number} [o.samples] 프리플랍 올인에서 공개 승률을 어림할 표본 수 (플랍부터는 모든 경우를 세므로 정확하다)
   */
  constructor({ seats, levels = LEVELS, handsPerLevel = 3, rng = Math.random, firstButton = null, deckFor = null, from = null, samples = 12000 }) {
    this.seats = seats.map((s, seat) => ({
      seat, id: s.id, name: s.name, human: !!s.human, stack: Math.floor(s.stack / UNIT) * UNIT,
    }))
    this.levels = levels
    this.handsPerLevel = handsPerLevel
    this.rng = rng
    this.firstButton = firstButton
    this.deckFor = deckFor
    this.samples = samples
    this.n = seats.length
    this.hero = Math.max(0, this.seats.findIndex((s) => s.human))
    this.from = from
    this.stacks = from ? from.stacks.slice() : this.seats.map((s) => s.stack)
    this.out = from ? from.out.slice() : []   // 털린 자리, 먼저 털린 순서
    // 이어 칠 자리. 판을 돌리기 직전의 상태이며, 승부가 나면 첫 award 앞에서 다음 판의 것으로 바뀐다. 밤이 끝났으면 null
    this.at = null
    this.hand = null     // 지금 판의 상태
    // 누구나 본 것만 적어 두는 버릇 장부: 받은 판, 자진해서 들어온 판, 올린 판, 다짜고짜 올인한 판,
    // 플랍 뒤 행동·베팅 횟수, 플랍 뒤 베팅을 마주한 횟수와 그때 접은 횟수
    this.habits = this.seats.map((_, i) => ({ hands: 0, entered: 0, raised: 0, shoved: 0, acts: 0, bets: 0, faced: 0, folded: 0, ...from?.habits?.[i] }))
    // 승률 표본은 따로 둔 난수로 뽑는다. 올인 여부가 다음 판의 패를 바꾸지 않게.
    this.sampler = mulberry32(Math.floor(rng() * 4294967296))
  }

  get alive() { return this.stacks.map((_, i) => i).filter((i) => this.stacks[i] > 0) }

  /** s 다음으로 칩이 있는 자리 */
  #after(s, pool) {
    for (let k = 1; k <= this.n; k++) if (pool.includes((s + k) % this.n)) return (s + k) % this.n
    return s
  }

  *run() {
    yield {
      type: 'nightStart',
      seats: this.seats.map((s) => ({ ...s, stack: this.stacks[s.seat] })),
      levels: this.levels.map((l, index) => ({ index, ...l })),
    }
    const first = this.alive, F = this.from
    let button = F ? F.button : first.includes(this.firstButton) ? this.firstButton : first[Math.floor(this.rng() * first.length)]
    let handNo = F ? F.handNo : 0
    for (let level = Math.floor(handNo / this.handsPerLevel); level < this.levels.length; level++) {
      yield { type: 'level', index: level, ...this.levels[level] }
      for (let handInLevel = handNo % this.handsPerLevel + 1; handInLevel <= this.handsPerLevel; handInLevel++) {
        this.at = { handNo, stacks: this.stacks.slice(), button, out: this.out.slice(), habits: this.habits.map((h) => ({ ...h })) }
        yield* this.#playHand({ handNo: ++handNo, handInLevel, level, button })
        const over = this.stacks[this.hero] === 0 ? 'busted' : this.alive.length < 2 ? 'cleared' : null
        if (over) { yield this.#end(over); return }
        button = this.#nextButton(button)
      }
    }
    yield this.#end('dawn')
  }

  /**
   * 버튼은 칩이 있는 다음 자리로 옮긴다. 털린 자리는 건너뛴다.
   * 다만 둘만 남는 순간 그대로 옮기면 방금 빅 블라인드를 낸 사람이 연거푸 또 내는 수가 있다.
   * 그래서 둘이 치는 판에서는 언제나 직전의 빅 블라인드가 버튼(스몰 블라인드)을 넘겨받는다. (대회 규칙과 같다)
   */
  #nextButton(button, alive = this.alive) {
    const { bbSeat } = this.hand
    return alive.length === 2 && alive.includes(bbSeat) ? bbSeat : this.#after(button, alive)
  }

  /** 승부가 난 판의 뒤. 엽전이 아직 날아가는 중에 창을 닫아도 다음 판부터 이어 칠 수 있게 미리 셈해 둔다 */
  #ahead(stacks) {
    const h = this.hand, alive = stacks.map((_, i) => i).filter((i) => stacks[i] > 0)
    if (!stacks[this.hero] || alive.length < 2 || h.no >= this.levels.length * this.handsPerLevel) return null
    return {
      handNo: h.no, stacks, button: this.#nextButton(h.button, alive),
      out: [...this.out, ...this.#broke(stacks)], habits: this.habits.map((x) => ({ ...x })),
    }
  }

  #end(reason) {
    const mine = (s) => (s === this.hero ? 0 : 1)
    const ranking = [
      ...this.alive.sort((a, b) => this.stacks[b] - this.stacks[a] || mine(a) - mine(b) || a - b),
      ...this.out.slice().reverse(),
    ]
    const won = reason === 'cleared' || (reason === 'dawn' && this.stacks[this.hero] >= Math.max(...this.stacks))
    return { type: 'nightEnd', reason, ranking, won, stacks: this.stacks.slice() }
  }

  // ── 한 판 ──────────────────────────────────────────────────────────────

  *#playHand({ handNo, handInLevel, level, button }) {
    const { sb, bb } = this.levels[level]
    const active = this.alive
    const headsUp = active.length === 2
    const sbSeat = headsUp ? button : this.#after(button, active)   // 둘만 남으면 버튼이 스몰 블라인드
    const bbSeat = this.#after(sbSeat, active)
    const zeros = () => new Array(this.n).fill(0)
    const h = this.hand = {
      no: handNo, inLevel: handInLevel, level, sb, bb, button, sbSeat, bbSeat, active,
      startStacks: this.stacks.slice(),
      deck: this.deckFor?.({ handNo, button, active: active.slice() }) ?? shuffle(freshDeck(), this.rng),
      top: 0,                    // 덱에서 다음에 나올 카드
      hole: {}, board: [], street: 'preflop',
      folded: this.stacks.map((s) => s === 0),
      bets: zeros(),             // 이번 라운드에 내놓은 돈
      put: zeros(),              // 이번 판에 내놓은 돈
      acted: zeros().map(() => false),
      currentBet: 0,             // 맞춰야 하는 금액
      lastRaise: bb,             // 마지막 '제대로 된' 레이즈의 크기
      aggressor: -1,             // 이번 라운드의 마지막 공격자
      history: [],
    }

    yield {
      type: 'handStart', handNo, handInLevel, handsPerLevel: this.handsPerLevel, level, sb, bb,
      button, sbSeat, bbSeat, active: active.slice(), stacks: this.stacks.slice(),
    }
    yield this.#blind(sbSeat, 'sb', sb)
    yield this.#blind(bbSeat, 'bb', bb)
    h.currentBet = bb            // 빅 블라인드가 모자라게 냈어도 콜 금액은 온전한 빅 블라인드다

    const order = []
    for (let k = 0; k < 2; k++) for (const s of dealOrder(active, button)) {
      (h.hole[s] ??= []).push(h.deck[h.top++])
      order.push([s, k])
    }
    yield { type: 'hole', order, cards: this.#cards(active) }

    let runout = false           // 더 걸 사람이 없어 바닥만 까는 중인가
    for (const street of STREETS) {
      if (street !== 'preflop') {
        h.top++                  // 한 장 버리고
        const cards = h.deck.slice(h.top, h.top += NEW_CARDS[street])
        h.board.push(...cards)
        h.street = street
        yield { type: 'street', name: street, cards, board: h.board.slice() }
      }
      if (runout) {
        yield { type: 'equity', equity: this.#equity() }
        continue
      }
      yield* this.#bettingRound(street)
      yield* this.#settle()
      const live = this.#live()
      if (live.length === 1) break
      if (street !== 'river' && live.filter((s) => this.stacks[s] > 0).length < 2) {
        runout = true
        h.aggressor = -1
        yield { type: 'reveal', hands: this.#cards(live), equity: this.#equity() }
      }
    }

    this.#remember()
    yield* this.#payOut()
    yield* this.#bury()
    yield {
      type: 'handEnd', handNo, stacks: this.stacks.slice(),
      deltas: this.stacks.map((s, i) => s - h.startStacks[i]),
    }
  }

  #remember() {
    for (const s of this.hand.active) {
      const mine = this.hand.history.filter((a) => a.seat === s)
      const early = mine.filter((a) => a.street === 'preflop')
      const late = mine.filter((a) => a.street !== 'preflop')
      const up = (a) => a.kind === 'raise' || a.kind === 'bet'
      const log = this.habits[s]
      log.hands++
      if (early.some((a) => a.kind === 'call' || a.kind === 'raise')) log.entered++
      if (early.some(up)) log.raised++
      if (early.some((a) => up(a) && a.allIn)) log.shoved++
      log.acts += late.length
      log.bets += late.filter(up).length
      log.faced += late.filter((a) => a.toCall > 0).length
      log.folded += late.filter((a) => a.toCall > 0 && a.kind === 'fold').length
    }
  }

  #live() { return this.hand.active.filter((s) => !this.hand.folded[s]) }

  #cards(seats) { return Object.fromEntries(seats.map((s) => [s, this.hand.hole[s].slice()])) }

  #equity() {
    const live = this.#live()
    const eq = equityOf(live.map((s) => this.hand.hole[s]), this.hand.board, this.samples, this.sampler)
    return Object.fromEntries(live.map((s, i) => [s, Math.round(eq[i] * 1000) / 10]))
  }

  /** 칩을 앞으로 내민다. 모자라면 있는 만큼만(올인). */
  #push(seat, amount) {
    const h = this.hand
    const paid = Math.min(amount, this.stacks[seat])
    this.stacks[seat] -= paid
    h.bets[seat] += paid
    h.put[seat] += paid
    return paid
  }

  #blind(seat, kind, size) {
    const amount = this.#push(seat, size)
    const stack = this.stacks[seat]
    return { type: 'blind', seat, kind, amount, bet: this.hand.bets[seat], stack, allIn: stack === 0 }
  }

  /** 이 사람이 맞춰야 할 금액. 남은 상대가 모두 그보다 적게밖에 못 낸다면 거기까지만 맞추면 된다. */
  #callTo(seat) {
    let reach = 0
    for (const o of this.#live()) if (o !== seat) reach = Math.max(reach, this.hand.bets[o] + this.stacks[o])
    return Math.min(this.hand.currentBet, reach)
  }

  /** 지금 더 걸면 따라올 수 있는 상대가 있는가 */
  #hasRival(seat) {
    const h = this.hand
    return this.#live().some((o) => o !== seat && this.stacks[o] > 0 && h.bets[o] + this.stacks[o] > h.currentBet)
  }

  #needsTurn(seat) {
    const h = this.hand
    if (h.folded[seat] || this.stacks[seat] === 0) return false
    if (this.#callTo(seat) > h.bets[seat]) return true
    return !h.acted[seat] && this.#hasRival(seat)     // 체크할 권리, 그리고 빅 블라인드의 옵션
  }

  /** 이 자리가 지금 할 수 있는 일 */
  legal(seat) {
    const h = this.hand
    const myBet = h.bets[seat], stack = this.stacks[seat]
    const owe = Math.max(0, this.#callTo(seat) - myBet)
    const toCall = Math.min(owe, stack)
    // 이미 행동한 사람은 그 뒤로 판이 '온전한 레이즈' 만큼 커졌을 때만 다시 올릴 수 있다.
    const reopened = !h.acted[seat] || h.currentBet - myBet >= h.lastRaise
    const canRaise = reopened && stack > owe && this.#hasRival(seat)
    const maxRaiseTo = canRaise ? myBet + stack : 0
    return {
      toCall, canCheck: toCall === 0, canCall: toCall > 0, canRaise,
      minRaiseTo: canRaise ? Math.min(h.currentBet + h.lastRaise, maxRaiseTo) : 0,
      maxRaiseTo, currentBet: h.currentBet, myBet, stack, pot: this.#pot(),
    }
  }

  #pot() { return this.hand.put.reduce((a, b) => a + b, 0) }

  *#bettingRound(street) {
    const h = this.hand
    if (street !== 'preflop') {
      h.currentBet = 0
      h.lastRaise = h.bb
      h.acted.fill(false)
      h.aggressor = -1
    }
    let from = street === 'preflop' ? h.bbSeat : h.button
    while (this.#live().length > 1) {
      let seat = -1
      for (let k = 1; k <= this.n && seat < 0; k++) if (this.#needsTurn((from + k) % this.n)) seat = (from + k) % this.n
      if (seat < 0) return
      const legal = this.legal(seat)
      const reply = yield { type: 'turn', seat, legal: { ...legal }, street, board: h.board.slice() }
      yield this.#act(seat, coerceAction(reply, legal), legal, street)
      from = seat
    }
  }

  #act(seat, { kind, to }, legal, street) {
    const h = this.hand
    const amount = this.#push(seat, to - h.bets[seat])
    let shown = kind
    if (kind === 'fold') h.folded[seat] = true
    if (kind === 'raise') {
      if (h.currentBet === 0) shown = 'bet'
      // 모자란 올인은 판돈만 올릴 뿐 '레이즈 크기' 를 바꾸지 않는다.
      h.lastRaise = Math.max(h.lastRaise, to - h.currentBet)
      h.currentBet = to
      h.aggressor = seat
    }
    h.acted[seat] = true
    const stack = this.stacks[seat]
    const allIn = stack === 0 && amount > 0
    h.history.push({
      street, seat, kind: shown, amount, to, allIn,
      potBefore: legal.pot, toCall: legal.toCall, betBefore: legal.currentBet,
    })
    return { type: 'action', seat, kind: shown, amount, to, bet: h.bets[seat], stack, allIn, pot: this.#pot() }
  }

  /** 라운드가 끝나면: 아무도 받지 못한 돈은 돌려주고, 나머지를 가운데로 모은다. */
  *#settle() {
    const h = this.hand
    let top = -1, most = 0, next = 0
    h.bets.forEach((b, s) => {
      if (b > most) { next = most; most = b; top = s } else if (b > next) next = b
    })
    if (most > next && !h.folded[top]) {
      const amount = most - next
      h.bets[top] -= amount
      h.put[top] -= amount
      this.stacks[top] += amount
      yield { type: 'uncalled', seat: top, amount, stack: this.stacks[top] }
    }
    h.bets.fill(0)
    h.pots = sidePots(h.put, h.folded.map((f) => !f))
    yield { type: 'collect', pots: this.#potList(), total: this.#pot() }
  }

  #potList() { return this.hand.pots.map((p) => ({ amount: p.amount, eligible: p.eligible.slice() })) }

  *#payOut() {
    const h = this.hand
    const live = this.#live()
    const seatsFromLeft = dealOrder(live, h.button)
    const evals = {}
    const shown = (s) => ({ ...evals[s], best: evals[s].best.slice() })   // 밖에는 사본만: 받은 쪽이 고쳐도 승패가 바뀌지 않는다
    if (live.length > 1) {
      tellApart(live.map((s) => evaluate([...h.hole[s], ...h.board]))).forEach((e, i) => { evals[live[i]] = e })
      // 리버에서 마지막으로 건 사람이 먼저 보여 준다. 아무도 걸지 않았으면 버튼 왼쪽부터.
      const lead = h.aggressor >= 0 ? seatsFromLeft.indexOf(h.aggressor) : 0
      yield {
        type: 'showdown',
        order: [...seatsFromLeft.slice(lead), ...seatsFromLeft.slice(0, lead)],
        hands: Object.fromEntries(live.map((s) => [s, { cards: h.hole[s].slice(), eval: shown(s) }])),
      }
    }
    const plan = h.pots.map(({ amount, eligible }) => {
      const byFold = eligible.length === 1            // 겨룰 사람이 모두 접었다
      const best = byFold ? 0 : Math.max(...eligible.map((s) => evals[s].score))
      const takers = seatsFromLeft.filter((s) => eligible.includes(s) && (byFold || evals[s].score === best))
      const share = Math.floor(amount / takers.length / UNIT) * UNIT
      let odd = amount - share * takers.length        // 나누어떨어지지 않는 돈은 버튼 왼쪽부터 10냥씩
      const parts = takers.map((seat) => {
        const extra = Math.min(UNIT, odd)
        odd -= extra
        return { seat, amount: share + extra }
      })
      return { amount, byFold, takers, parts }
    })
    const after = this.stacks.slice()
    for (const p of plan) for (const w of p.parts) after[w.seat] += w.amount
    this.at = this.#ahead(after)
    // sweep: 팟이 여럿인데 한 사람이 모두 가져갈 때 그 합계. unopposed: 승부는 났지만 이 곁 팟만은 겨룰 이가 없었다.
    const sweep = plan.length > 1 && plan.every((p) => p.takers.length === 1 && p.takers[0] === plan[0].takers[0]) ? plan.reduce((a, p) => a + p.amount, 0) : 0
    // 곁 팟부터 나누고 메인 팟을 마지막에.
    for (let potIndex = h.pots.length - 1; potIndex >= 0; potIndex--) {
      const { amount, byFold, takers, parts } = plan[potIndex]
      const winners = parts.map((w) => ({ ...w, stack: this.stacks[w.seat] += w.amount }))
      h.pots[potIndex].amount = 0
      yield { type: 'award', potIndex, amount, winners, eval: byFold ? null : shown(takers[0]), byFold, unopposed: byFold && live.length > 1, sweep, pots: this.#potList() }
    }
    h.put.fill(0)
  }

  /** 이번 판에 빈손이 된 자리. 여럿이면 판 시작 때 적게 가졌던 쪽이 더 낮은 순위라 앞에 온다. */
  #broke(stacks) {
    const start = this.hand.startStacks
    return this.hand.active.filter((s) => stacks[s] === 0).sort((a, b) => start[a] - start[b] || b - a)
  }

  /** 빈손이 된 자리를 내보낸다. */
  *#bury() {
    const start = this.hand.startStacks
    const gone = this.#broke(this.stacks)
    const left = this.alive.length
    for (const seat of gone) {
      this.out.push(seat)
      yield { type: 'bust', seat, place: left + 1 + gone.filter((s) => start[s] > start[seat]).length }
    }
  }

  // ── 도깨비의 눈 ────────────────────────────────────────────────────────

  /**
   * 그 자리에서 정당하게 알 수 있는 것만 담은 시야. ai.js 의 decide() 에 그대로 넘긴다.
   * 남의 패와 덱은 들어 있지 않다.
   */
  view(seat) {
    const h = this.hand
    const live = this.#live()
    const byPosition = dealOrder(live, h.button)      // 플랍 뒤에 행동하는 순서
    const mine = h.put[seat] + this.stacks[seat]      // 이 자리가 이번 판에 걸 수 있는 최대
    return {
      seat,
      hole: h.hole[seat].slice(),
      board: h.board.slice(),
      street: h.street,
      legal: this.legal(seat),
      pot: this.#pot(),
      winnable: h.put.reduce((a, p) => a + Math.min(p, mine), 0),   // 팟 가운데 내가 이기면 가질 수 있는 몫
      sb: h.sb, bb: h.bb, button: h.button, sbSeat: h.sbSeat, bbSeat: h.bbSeat,
      active: h.active.slice(),
      live,                                           // 아직 패를 쥔 자리
      nOpponents: live.length - 1,
      stacks: this.stacks.slice(),
      bets: h.bets.slice(),
      put: h.put.slice(),
      startStacks: h.startStacks.slice(),
      yetToAct: live.filter((s) => s !== seat && !h.acted[s] && this.stacks[s] > 0),
      behind: byPosition.length - 1 - byPosition.indexOf(seat),   // 플랍 뒤 나보다 늦게 행동하는 사람 수 (0 = 가장 유리)
      history: h.history.map((a) => ({ ...a })),
      habits: this.habits.map((x) => ({ ...x })),     // 오늘 밤 지난 판들에서 모두가 본 버릇
      handNo: h.no,
      handsLeft: this.levels.length * this.handsPerLevel - h.no,  // 이 판이 끝나고 남는 판 수
    }
  }
}
