import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAll, mulberry32, freshDeck } from '../src/game/cards.js'
import { Night, LEVELS, UNIT, chipsFor, coerceAction, sidePots, stackDeck, dealOrder } from '../src/game/holdem.js'
import { Referee } from './support/referee.js'

const cards = (o = {}) => Object.fromEntries(Object.entries(o).map(([s, t]) => [s, parseAll(t)]))

/**
 * 짜인 판을 그대로 치러 본다. script 는 [자리, 행동, 금액?] 의 목록이고, 차례가 한 번이라도 다르면 실패한다.
 * 모든 판은 심판(Referee)도 함께 지켜본다.
 */
function play({ stacks, sb = 50, bb = 100, levels, hands = 1, button = 0, hole, board, deals, script = [], after }) {
  const night = new Night({
    seats: stacks.map((stack, i) => ({ id: `s${i}`, name: `자리${i}`, human: i === 0, stack })),
    levels: levels ?? [{ name: '시험', hour: '', branch: '', sb, bb }],
    handsPerLevel: hands, rng: mulberry32(1), firstButton: button,
    deckFor: (info) => {
      const d = deals?.[info.handNo - 1] ?? { hole, board }
      return stackDeck({ ...info, hole: cards(d.hole), board: parseAll(d.board ?? ''), rng: mulberry32(info.handNo) })
    },
  })
  const referee = new Referee({ handsPerLevel: hands })
  const events = [], turns = [], steps = [...script]
  const it = night.run()
  let r = it.next()
  while (!r.done) {
    const e = r.value
    let reply
    referee.watch(e)
    events.push(e)
    if (e.type === 'turn') {
      turns.push(e)
      const step = steps.shift()
      if (step) {
        assert.equal(e.seat, step[0], `${turns.length}번째 차례는 자리 ${step[0]}`)
        reply = { kind: step[1], to: step[2] }
      } else {
        assert.ok(after, `예정에 없던 차례: 자리 ${e.seat}, ${e.street}`)
        reply = after(e)
      }
      referee.replied(reply)
    }
    r = it.next(reply)
  }
  assert.equal(steps.length, 0, `쓰이지 않은 행동 ${JSON.stringify(steps)}`)
  const all = (type) => events.filter((e) => e.type === type)
  return { events, turns, all, one: (type) => { assert.equal(all(type).length, 1, type); return all(type)[0] }, types: events.map((e) => e.type) }
}
const checkDown = () => ({ kind: 'check' })

// ── 차례와 블라인드 ──────────────────────────────────────────────────────
test('넷이서: 블라인드 자리, 나눠 주는 순서, 프리플랍·플랍 차례', () => {
  const g = play({
    stacks: [2000, 2000, 2000, 2000], button: 0,
    script: [[3, 'call'], [0, 'call'], [1, 'call'], [2, 'check'], [1, 'check'], [2, 'check'], [3, 'check'], [0, 'check']], after: checkDown,
  })
  const s = g.one('handStart')
  assert.deepEqual([s.button, s.sbSeat, s.bbSeat], [0, 1, 2])
  assert.deepEqual(g.one('hole').order, [[1, 0], [2, 0], [3, 0], [0, 0], [1, 1], [2, 1], [3, 1], [0, 1]])
  assert.deepEqual(g.one('showdown').order, [1, 2, 3, 0], '아무도 걸지 않았으면 버튼 왼쪽부터')
})

test('둘이서: 버튼이 스몰 블라인드이고 프리플랍은 먼저, 플랍부터는 나중에 행동한다', () => {
  const g = play({
    stacks: [2000, 2000], button: 0,
    script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check']],
  })
  const s = g.one('handStart')
  assert.deepEqual([s.button, s.sbSeat, s.bbSeat], [0, 0, 1])
  assert.deepEqual(g.all('blind').map((b) => [b.seat, b.kind, b.amount]), [[0, 'sb', 50], [1, 'bb', 100]])
  assert.deepEqual(g.one('hole').order, [[1, 0], [0, 0], [1, 1], [0, 1]], '첫 장은 빅 블라인드, 마지막 장은 버튼')
})

test('버튼은 한 칸씩, 털린 자리는 건너뛰고, 둘만 남으면 둘이서 하는 규칙으로 바뀐다', () => {
  // 1판: 자리 1 이 자리 0 에게 털린다. 이후 0·2·3 이 치고, 3판에서 자리 2 도 털려 0·3 만 남는다.
  const lose = { hole: { 0: 'As Ad', 1: 'Ks Kd', 2: '7c 2d', 3: '8c 3d' }, board: 'Ah Ac 9s 5d 4h' }
  const lose2 = { hole: { 0: 'As Ad', 2: 'Ks Kd', 3: '8c 3d' }, board: 'Ah Ac 9s 5d 4h' }
  const g = play({
    stacks: [4000, 1000, 1000, 2000], hands: 5, button: 0, deals: [lose, undefined, lose2],
    script: [
      [3, 'fold'], [0, 'allin'], [1, 'allin'], [2, 'fold'],
      [2, 'fold'], [3, 'fold'],
      [3, 'fold'], [0, 'allin'], [2, 'allin'],
      [0, 'fold'],
      [3, 'fold'],
    ],
  })
  assert.deepEqual(g.all('handStart').map((h) => [h.button, h.sbSeat, h.bbSeat, h.active.join('')]), [
    [0, 1, 2, '0123'], [2, 3, 0, '023'], [3, 0, 2, '023'], [0, 0, 3, '03'], [3, 3, 0, '03'],
  ])
})

test('둘만 남는 순간에도 같은 사람이 빅 블라인드를 거푸 내지 않는다', () => {
  // 셋 중 버튼(1)이 빅 블라인드(0)에게 털렸다. 버튼을 그냥 다음 자리(2)로 옮기면 0 이 빅 블라인드를 또 내야 한다.
  const three = play({
    stacks: [2000, 1000, 2000], hands: 3, button: 1, deals: [{ hole: { 0: 'As Ad', 1: 'Ks Kd' }, board: '2c 7d 9h 4s 3c' }],
    script: [[1, 'allin'], [2, 'fold'], [0, 'call'], [0, 'fold'], [2, 'fold']],
  })
  assert.deepEqual(three.all('handStart').map((h) => [h.button, h.sbSeat, h.bbSeat]), [[1, 2, 0], [0, 0, 2], [2, 2, 0]])
  // 넷 중 버튼(2)과 맨 앞자리(1)가 한꺼번에 빅 블라인드(0)에게 털려도 마찬가지
  const four = play({
    stacks: [3000, 900, 1000, 2000], hands: 3, button: 2, deals: [{ hole: { 0: 'As Ad', 1: 'Ks Kd', 2: 'Qs Qd' }, board: '2c 7d 9h 4s 3c' }],
    script: [[1, 'allin'], [2, 'allin'], [3, 'fold'], [0, 'call'], [0, 'fold'], [3, 'fold']],
  })
  assert.deepEqual(four.all('handStart').map((h) => [h.button, h.sbSeat, h.bbSeat]), [[2, 3, 0], [0, 0, 3], [3, 3, 0]])
})

test('빅 블라인드의 옵션: 모두 콜만 했어도 올릴 수 있고, 올리면 모두가 다시 답한다', () => {
  const g = play({
    stacks: [2000, 2000, 2000, 2000], button: 0,
    script: [[3, 'call'], [0, 'call'], [1, 'call'], [2, 'raise', 400], [3, 'call'], [0, 'fold'], [1, 'call']], after: checkDown,
  })
  const option = g.turns[3].legal
  assert.deepEqual([option.toCall, option.canCheck, option.canRaise, option.minRaiseTo], [0, true, true, 200])
  assert.equal(g.turns[7].street, 'flop')
})

test('모두 접으면 빅 블라인드가 겨루지 않고 이긴다. 받지 않은 돈은 돌려받는다', () => {
  const g = play({ stacks: [2000, 2000, 2000, 2000], button: 0, script: [[3, 'fold'], [0, 'fold'], [1, 'fold']] })
  assert.deepEqual({ ...g.one('uncalled') }, { type: 'uncalled', seat: 2, amount: 50, stack: 1950 })
  assert.deepEqual(g.one('collect').pots, [{ amount: 100, eligible: [2] }])
  const a = g.one('award')
  assert.deepEqual([a.byFold, a.eval, a.amount, a.winners[0].seat], [true, null, 100, 2])
  for (const t of ['showdown', 'reveal', 'street', 'equity']) assert.equal(g.all(t).length, 0, t)
  assert.deepEqual(g.one('handEnd').deltas, [0, -50, 50, 0])
})

// ── 레이즈 ───────────────────────────────────────────────────────────────
test('최소 레이즈는 마지막 온전한 레이즈의 크기만큼', () => {
  const g = play({
    stacks: [5000, 5000, 5000, 5000], button: 0,
    script: [
      [3, 'raise', 300], [0, 'raise', 700], [1, 'fold'], [2, 'fold'], [3, 'call'],
      [3, 'bet', 150], [0, 'raise', 400], [3, 'raise', 650], [0, 'call'],
      [3, 'check'], [0, 'check'], [3, 'check'], [0, 'check'],
    ],
  })
  const min = g.turns.map((t) => t.legal.minRaiseTo)
  assert.equal(min[0], 200)               // 빅 블라인드의 두 배
  assert.equal(min[1], 500)               // 300 + (300-100)
  assert.equal(min[2], 1100)              // 700 + (700-300)
  assert.equal(min[5], 100)               // 플랍 첫 베팅의 최소는 빅 블라인드
  assert.equal(min[6], 300)               // 150 + 150
  assert.equal(min[7], 650)               // 400 + 250
  assert.equal(min[8], 900)               // 650 + 250
  assert.equal(min[9], 100)               // 거리가 바뀌면 다시 처음부터
})

test('모자란 올인은 이미 행동한 사람에게 레이즈할 권리를 돌려주지 않는다', () => {
  const g = play({
    stacks: [5000, 5000, 400, 5000], button: 0,
    // 3 이 300 으로 올림(크기 200) → 0 콜 → 1 콜 → 2 가 400 올인(100 모자람) → 3·0·1 은 콜/폴드만
    script: [[3, 'raise', 300], [0, 'call'], [1, 'call'], [2, 'allin'], [3, 'raise', 1000], [0, 'raise', 2000], [1, 'fold']], after: checkDown,
  })
  for (const i of [4, 5, 6]) assert.deepEqual([g.turns[i].legal.canRaise, g.turns[i].legal.toCall], [false, 100], `차례 ${i}`)
  assert.deepEqual(g.all('action').slice(4, 6).map((a) => a.kind), ['call', 'call'], '올리려 해도 콜로 고쳐진다')
})

test('모자란 올인 뒤에도 아직 행동하지 않은 사람은 올릴 수 있고, 최소 금액은 올인 위에 온전한 레이즈를 얹은 값', () => {
  const g = play({
    stacks: [400, 5000, 5000, 5000], button: 0,
    script: [[3, 'raise', 300], [0, 'allin'], [1, 'raise', 600], [2, 'fold'], [3, 'call']], after: checkDown,
  })
  assert.deepEqual([g.turns[2].legal.canRaise, g.turns[2].legal.minRaiseTo], [true, 600])
  assert.equal(g.turns[4].legal.canRaise, true, '그 위로 온전한 레이즈가 나오면 권리가 살아난다')
})

test('모자란 올인이 여럿 쌓여 온전한 레이즈만큼 되면 베팅이 다시 열린다', () => {
  const g = play({
    stacks: [5000, 5000, 5000, 5000, 420, 520], button: 0,
    // 자리 3 이 300(크기 200) → 4 올인 420(+120) → 5 올인 520(+100, 합쳐서 220) → 0·1·2 접고 → 3 은 다시 올릴 수 있다
    script: [[3, 'raise', 300], [4, 'allin'], [5, 'allin'], [0, 'call'], [1, 'fold'], [2, 'fold'], [3, 'raise', 1000], [0, 'fold']], after: checkDown,
  })
  assert.deepEqual([g.turns[6].legal.canRaise, g.turns[6].legal.minRaiseTo], [true, 720])
})

test('빅 블라인드보다 작은 올인 베팅에는, 체크했던 사람은 콜만 할 수 있다', () => {
  const g = play({
    stacks: [2000, 2000, 160, 2000], button: 0,
    script: [[3, 'fold'], [0, 'fold'], [1, 'call'], [2, 'check'], [1, 'check'], [2, 'allin'], [1, 'call']],
  })
  assert.deepEqual([g.turns[6].legal.canRaise, g.turns[6].legal.toCall, g.turns[6].legal.currentBet], [false, 60, 60])
})

test('상대가 모두 올인이면 올릴 수 없다', () => {
  const g = play({ stacks: [2000, 800, 2000], button: 0, script: [[0, 'fold'], [1, 'allin'], [2, 'call']] })
  assert.equal(g.turns[2].legal.canRaise, false)
  assert.equal(g.turns[2].legal.toCall, 700)
})

// ── 팟 ───────────────────────────────────────────────────────────────────
test('곁 팟: 스택이 다른 넷이 모두 올인', () => {
  const g = play({
    stacks: [300, 600, 1000, 1000], button: 0,
    hole: { 0: 'As Ad', 1: 'Ks Kd', 2: 'Qs Qd', 3: 'Js Jd' }, board: '2c 7d 9h 4s 3c',
    script: [[3, 'allin'], [0, 'allin'], [1, 'allin'], [2, 'allin']],
  })
  assert.deepEqual(g.one('collect').pots, [
    { amount: 1200, eligible: [0, 1, 2, 3] }, { amount: 900, eligible: [1, 2, 3] }, { amount: 800, eligible: [2, 3] },
  ])
  assert.deepEqual(g.all('award').map((a) => [a.potIndex, a.amount, a.winners[0].seat]), [[2, 800, 2], [1, 900, 1], [0, 1200, 0]], '곁 팟부터, 메인 팟은 마지막')
  assert.deepEqual(g.one('handEnd').stacks, [1200, 900, 800, 0])
  assert.deepEqual([g.one('bust').seat, g.one('bust').place], [3, 4])
})

test('접은 사람의 돈은 팟에 남고, 그 사람은 받을 자격이 없다', () => {
  const g = play({
    stacks: [2000, 500, 2000, 2000], button: 0,
    hole: { 1: '7s 2d', 2: 'Ks Kd', 3: 'As Ad' }, board: '4c 8d 9h Ts 3c',
    script: [[3, 'raise', 300], [0, 'call'], [1, 'allin'], [2, 'raise', 1200], [3, 'fold'], [0, 'fold']],
  })
  // 3 과 0 의 300 은 메인 팟에 들어가고, 2 가 1 보다 더 낸 700 은 돌아간다
  assert.deepEqual({ ...g.one('uncalled') }, { type: 'uncalled', seat: 2, amount: 700, stack: 1500 })
  assert.deepEqual(g.all('collect').at(-1).pots, [{ amount: 1600, eligible: [1, 2] }])
  assert.deepEqual(g.one('award').winners, [{ seat: 2, amount: 1600, stack: 3100 }])
})

test('곁 팟의 경쟁자가 뒤 거리에서 접으면, 그 팟은 겨루지 않고 넘어간다', () => {
  const g = play({
    stacks: [2000, 400, 2000], button: 0, hole: { 0: 'Ks Kd', 1: 'As Ad', 2: 'Qs Qd' }, board: '2c 7d 9h 4s 3c',
    script: [[0, 'raise', 400], [1, 'allin'], [2, 'call'], [2, 'bet', 300], [0, 'call'], [2, 'check'], [0, 'bet', 500], [2, 'fold']],
  })
  assert.deepEqual(g.all('award').map((a) => [a.potIndex, a.amount, a.byFold, a.eval === null, a.winners[0].seat]), [[1, 600, true, true, 0], [0, 1200, false, false, 1]])
})

test('곁 팟의 덧말: 겨룰 이가 없던 팟과, 한 사람이 모두 쓸어 간 판을 알려 준다', () => {
  const alone = play({
    stacks: [2000, 400, 2000], button: 0, hole: { 0: 'Ks Kd', 1: 'As Ad', 2: 'Qs Qd' }, board: '2c 7d 9h 4s 3c',
    script: [[0, 'raise', 400], [1, 'allin'], [2, 'call'], [2, 'bet', 300], [0, 'call'], [2, 'check'], [0, 'bet', 500], [2, 'fold']],
  })
  assert.deepEqual(alone.all('award').map((a) => [a.unopposed, a.sweep]), [[true, 0], [false, 0]])
  const all = play({
    stacks: [2000, 400, 1200], button: 0, hole: { 0: 'As Ad', 1: 'Ks Kd', 2: 'Qs Qd' }, board: '2c 7d 9h 4s 3c',
    script: [[0, 'raise', 1200], [1, 'allin'], [2, 'allin']],
  }).all('award')
  assert.deepEqual(all.map((a) => [a.amount, a.sweep, a.pots.map((p) => p.amount)]), [[1600, 2800, [1200, 0]], [1200, 2800, [0, 0]]])
  assert.equal(play({ stacks: [2000, 2000], script: [[0, 'fold']] }).one('award').unopposed, false)
})

test('나눠 갖기: 남는 10냥은 버튼 왼쪽부터', () => {
  const same = { 0: '2c 3d', 1: '2d 3c', 2: '2h 3h', 3: '9c 9d' }
  const board = 'As Ks Qd Jd Th'
  // 넷이 100 씩(400)을 셋이 나눈다 → 140·130·130, 여분은 버튼(2) 왼쪽에서 가장 가까운 자리 0
  const g = play({ stacks: [2000, 2000, 2000, 2000], button: 2, hole: same, board, script: [[1, 'call'], [2, 'call'], [3, 'call'], [0, 'check'], [3, 'bet', 100], [0, 'call'], [1, 'call'], [2, 'fold']], after: checkDown })
  // 바닥 스트레이트: 남은 셋(3·0·1)이 700 을 나눈다 → 240·230·230
  assert.deepEqual(g.one('award').winners.map((w) => [w.seat, w.amount]), [[3, 240], [0, 230], [1, 230]])
})

test('쇼다운과 시상에는 승부를 가른 키커가 적힌다', () => {
  const g = play({ stacks: [2000, 2000], hole: { 0: '8d Ks', 1: '5d 9d' }, board: 'Tc Td 6h Ah Jh', script: [[0, 'call']], after: checkDown })
  const { hands } = g.one('showdown')
  assert.deepEqual([hands[0].eval.detail, hands[1].eval.detail], ['10 원페어, 에이스·킹 키커', '10 원페어, 에이스·잭 키커'])
  assert.equal(g.one('award').eval.detail, hands[0].eval.detail)
})

test('곁 팟 계산은 접은 사람이 누구보다 많이 냈어도 돈을 잃어버리지 않는다', () => {
  const pots = sidePots([500, 300, 100, 0], [false, true, true, false])
  assert.deepEqual(pots, [{ amount: 300, eligible: [1, 2] }, { amount: 600, eligible: [1] }])
})

// ── 올인과 공개 ───────────────────────────────────────────────────────────
test('더 걸 사람이 없으면 패를 공개하고, 남은 바닥을 깔 때마다 승률을 알린다', () => {
  const g = play({
    stacks: [1000, 1000, 1000], button: 0, hole: { 0: 'As Ad', 1: 'Ks Kd' }, board: 'Kh 7d 2c 9s Ac',
    script: [[0, 'allin'], [1, 'allin'], [2, 'fold']],
  })
  const from = g.types.indexOf('reveal')
  assert.deepEqual(g.types.slice(from, from + 8), ['reveal', 'street', 'equity', 'street', 'equity', 'street', 'equity', 'showdown'])
  const r = g.one('reveal')
  assert.ok(Math.abs(r.equity[0] - 82) < 2.5, `AA 대 KK: ${r.equity[0]}`)
  const e = g.all('equity').map((x) => x.equity[0])
  assert.deepEqual(e, [Math.round((1000 * (1 - 0.9141414)) ) / 10, 4.5, 100], '플랍 8.6% → 턴 4.5%(44장 중 2장) → 리버 100%')
  assert.equal(g.turns.length, 3)
})

test('한 사람만 칩이 남아도 더는 묻지 않고 공개한다', () => {
  const g = play({ stacks: [3000, 700, 3000], button: 0, script: [[0, 'call'], [1, 'allin'], [2, 'call'], [0, 'fold']] })
  assert.equal(g.all('reveal').length, 1)
  assert.equal(g.turns.length, 4)
})

test('리버에서 올인하면 공개 없이 바로 쇼다운이고, 마지막에 건 사람이 먼저 보인다', () => {
  const g = play({
    stacks: [2000, 2000, 2000], button: 0,
    script: [[0, 'call'], [1, 'call'], [2, 'check'], [1, 'check'], [2, 'check'], [0, 'check'], [1, 'check'], [2, 'check'], [0, 'check'], [1, 'check'], [2, 'bet', 300], [0, 'allin'], [1, 'call'], [2, 'fold']],
  })
  assert.equal(g.all('reveal').length, 0)
  assert.deepEqual(g.one('showdown').order, [0, 1])
})

test('짧은 블라인드: 있는 만큼만 내고, 콜 금액은 온전한 빅 블라인드', () => {
  const g = play({ stacks: [2000, 2000, 30, 2000], button: 0, script: [[3, 'call'], [0, 'fold'], [1, 'call']], after: checkDown })
  assert.deepEqual(g.all('blind').map((b) => [b.amount, b.allIn]), [[50, false], [30, true]])
  assert.equal(g.turns[0].legal.toCall, 100)
  assert.deepEqual(g.all('collect').at(-1).pots, [{ amount: 90, eligible: [1, 2, 3] }, { amount: 140, eligible: [1, 3] }])
})

test('짧은 블라인드와 둘만 남으면: 상대가 낸 만큼만 맞추면 되고, 이미 맞췄으면 묻지 않는다', () => {
  const g = play({ stacks: [2000, 2000, 80], button: 0, script: [[0, 'fold'], [1, 'call']] })
  assert.deepEqual([g.turns[1].legal.toCall, g.turns[1].legal.canRaise], [30, false], '100 이 아니라 80 까지만')
  const h = play({ stacks: [2000, 2000, 30], button: 0, script: [[0, 'fold']] })
  assert.deepEqual([h.one('uncalled').seat, h.one('uncalled').amount], [1, 20])
  assert.equal(h.all('reveal').length, 1)
  const both = play({ stacks: [40, 90], button: 0 })
  assert.equal(both.turns.length, 0, '둘 다 블라인드로 올인이면 물을 것이 없다')
})

// ── 밤의 끝 ──────────────────────────────────────────────────────────────
test('새벽: 다섯 경 × 세 판을 채우면 끝나고, 가장 많이 가진 사람이 이긴다. 같으면 나그네의 승리', () => {
  const g = play({ stacks: [2000, 2000, 2000, 2000], levels: LEVELS, hands: 3, button: 0, after: (e) => ({ kind: e.legal.canCheck ? 'check' : 'fold' }) })
  assert.equal(g.all('handStart').length, 15)
  assert.deepEqual(g.all('level').map((l) => [l.index, l.name, l.hour, l.branch, l.sb, l.bb]), [
    [0, '초경', '술시', '戌', 10, 20], [1, '이경', '해시', '亥', 20, 40], [2, '삼경', '자시', '子', 50, 100],
    [3, '사경', '축시', '丑', 100, 200], [4, '오경', '인시', '寅', 200, 400],
  ])
  assert.deepEqual(g.all('handStart').map((h) => h.handInLevel), [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3])
  assert.equal(g.one('nightEnd').reason, 'dawn')
  // 비긴 밤: 한 판 돌고 같은 금액
  const tie = play({ stacks: [2000, 2000], hole: { 0: '2c 3d', 1: '2d 3c' }, board: 'As Ks Qd Jd Th', script: [[0, 'call']], after: checkDown }).one('nightEnd')
  assert.deepEqual([tie.reason, tie.won, tie.ranking], ['dawn', true, [0, 1]])
  const behind = play({ stacks: [2000, 2000], script: [[0, 'fold']] }).one('nightEnd')
  assert.deepEqual([behind.reason, behind.won, behind.ranking], ['dawn', false, [1, 0]])
})

test('셋을 모두 털면 그 자리에서 승리, 나그네가 털리면 그 자리에서 끝', () => {
  const win = play({
    stacks: [2000, 500, 700, 900], hands: 3, button: 0, hole: { 0: 'As Ad', 1: 'Ks Kd', 2: 'Qs Qd', 3: 'Js Jd' }, board: '2c 7d 9h 4s 3c',
    script: [[3, 'allin'], [0, 'allin'], [1, 'allin'], [2, 'allin']],
  })
  assert.deepEqual(win.all('bust').map((b) => [b.seat, b.place]), [[1, 4], [2, 3], [3, 2]], '같은 판에 털리면 적게 가졌던 쪽이 아래')
  const w = win.one('nightEnd')
  assert.deepEqual([w.reason, w.won, w.ranking], ['cleared', true, [0, 3, 2, 1]])
  const lose = play({
    stacks: [500, 2000, 2000, 2000], hands: 3, button: 0, hole: { 0: 'Ks Kd', 1: 'As Ad' }, board: '2c 7d 9h 4s 3c',
    script: [[3, 'fold'], [0, 'allin'], [1, 'call'], [2, 'fold']],
  })
  assert.deepEqual(lose.types.slice(-3), ['bust', 'handEnd', 'nightEnd'])
  const l = lose.one('nightEnd')
  assert.deepEqual([l.reason, l.won, l.ranking], ['busted', false, [1, 3, 2, 0]], '블라인드도 안 낸 자리 3(2000)이 자리 2(1900)보다 위')
})

// ── 도우미 ───────────────────────────────────────────────────────────────
test('답 고치기: 무엇이 와도 던지지 않고 가장 가까운 합법 행동으로', () => {
  const free = { toCall: 0, canCheck: true, canCall: false, canRaise: true, minRaiseTo: 100, maxRaiseTo: 2000, currentBet: 0, myBet: 0, stack: 2000, pot: 300 }
  const facing = { ...free, toCall: 200, canCheck: false, canCall: true, minRaiseTo: 400, currentBet: 200 }
  const capped = { ...facing, canRaise: false, minRaiseTo: 0, maxRaiseTo: 0 }
  const shut = { ...free, canRaise: false, minRaiseTo: 0, maxRaiseTo: 0 }
  const is = (reply, legal, kind, to) => assert.deepEqual(coerceAction(reply, legal), { kind, to })
  is({ kind: 'check' }, free, 'check', 0); is({ kind: 'call' }, free, 'check', 0); is({ kind: 'fold' }, free, 'fold', 0)
  is({ kind: 'check' }, facing, 'fold', 0); is({ kind: 'call' }, facing, 'call', 200)
  is({ kind: 'raise', to: 50 }, facing, 'raise', 400); is({ kind: 'raise', to: 99999 }, facing, 'raise', 2000)
  is({ kind: 'raise', to: 555 }, facing, 'raise', 560); is({ kind: 'raise', to: '700' }, facing, 'raise', 700)
  is({ kind: 'raise' }, facing, 'raise', 400); is({ kind: 'raise', to: NaN }, facing, 'raise', 400)
  is({ kind: 'raise', to: Infinity }, facing, 'raise', 2000); is({ kind: 'bet', to: 300 }, free, 'raise', 300)
  is({ kind: 'allin' }, facing, 'raise', 2000); is({ kind: 'allin' }, capped, 'call', 200); is({ kind: 'allin' }, shut, 'check', 0)
  is({ kind: 'raise', to: 500 }, capped, 'call', 200); is({ kind: 'raise', to: 500 }, shut, 'check', 0)
  for (const junk of [undefined, null, 0, 'zzz', {}, [], { kind: 7 }, { kind: null }, { kind: 'toString' }, () => 0]) { is(junk, free, 'check', 0); is(junk, facing, 'fold', 0) }
  for (const to of [Symbol('x'), {}, [], () => 0, null, '', Object.create(null), -500]) is({ kind: 'raise', to }, facing, 'raise', 400)
  is('call', facing, 'call', 200)
})

test('엽전 나누기: 합이 정확하고, 큰 닢부터, 보기 좋은 개수', () => {
  let previous = 0
  for (let a = 0; a <= 8000; a += UNIT) {
    const pile = chipsFor(a)
    assert.equal(pile.reduce((x, c) => x + c.value * c.count, 0), a)
    assert.ok(pile.every((c) => [1000, 500, 100, 50, 10].includes(c.value) && c.count > 0 && Number.isInteger(c.count)))
    assert.deepEqual([...pile].sort((x, y) => y.value - x.value), pile)
    const n = pile.reduce((x, c) => x + c.count, 0)
    // 7990 처럼 끝자리가 많은 금액은 아무리 줄여도 17닢이 든다
    assert.ok(n <= 14 || n === greedy(a), `${a}냥에 ${n}닢`)
    if ([10, 50, 200, 1000, 4000].includes(a)) { assert.ok(n >= previous, '액수가 크면 더미도 크다'); previous = n }
  }
  assert.deepEqual(chipsFor(2000), [{ value: 1000, count: 1 }, { value: 500, count: 1 }, { value: 100, count: 4 }, { value: 50, count: 1 }, { value: 10, count: 5 }])
  assert.deepEqual(chipsFor(-50), [])
  const pieces = (a, max) => chipsFor(a, max).reduce((n, c) => n + c.count, 0)
  assert.ok(pieces(2000, 18) >= 16 && pieces(2000, 18) <= 18 && pieces(6000, 32) >= 22, '큰 판에는 엽전이 수북하다')
  function greedy(a) { let n = 0; for (const v of [1000, 500, 100, 50, 10]) { n += Math.floor(a / v); a %= v } return n }
})

test('쌓은 덱: 지정한 대로 나오고 언제나 온전한 52장이다', () => {
  const rng = mulberry32(4)
  for (let i = 0; i < 200; i++) {
    const active = [0, 1, 2, 3].filter(() => rng() < 0.8)
    if (active.length < 2) continue
    const button = active[Math.floor(rng() * active.length)]
    const d = stackDeck({ active, button, hole: { [active[0]]: [51, 50] }, board: [1, 2, 3, 4], rng })
    assert.deepEqual([...d].sort((a, b) => a - b), freshDeck())
    const at = dealOrder(active, button).indexOf(active[0]), n = active.length
    assert.deepEqual([d[at], d[n + at]], [51, 50])
    assert.deepEqual([d[2 * n + 1], d[2 * n + 2], d[2 * n + 3], d[2 * n + 5]], [1, 2, 3, 4])
  }
})

test('시야(view)에는 남의 패나 덱이 들어 있지 않다', () => {
  const night = new Night({ seats: [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 })), rng: mulberry32(8) })
  const it = night.run()
  let r = it.next(), hole = null, looked = 0
  const rng = mulberry32(2)
  while (!r.done) {
    const e = r.value
    if (e.type === 'hole') hole = e.cards
    if (e.type === 'turn') {
      const v = night.view(e.seat)
      assert.deepEqual(v.hole, hole[e.seat])
      assert.deepEqual(v.legal, e.legal)
      for (const key of ['deck', 'hands', 'cards', 'others']) assert.ok(!(key in v), key)
      // 숫자 하나하나까지: 남의 패를 담은 배열이 어디에도 없다
      const arrays = JSON.stringify(v).match(/\[\d+,\d+\]/g) ?? []
      for (const [s, c] of Object.entries(hole)) if (+s !== e.seat && !c.some((x) => v.board.includes(x))) assert.ok(!arrays.includes(JSON.stringify(c)) || c.every((x) => x < 4) || JSON.stringify(c) === JSON.stringify([v.sb, v.bb]), `${s} 의 패가 보인다`)
      v.stacks[0] = -1; v.board.push(99); v.history.push({}); v.habits[0].hands = 1e9     // 시야를 고쳐도 엔진은 멀쩡해야 한다
      looked++
    }
    r = it.next(e.type === 'turn' ? { kind: rng() < 0.75 ? 'call' : 'fold' } : undefined)
  }
  assert.ok(looked > 30)
})

// ── 무작위 난타 ───────────────────────────────────────────────────────────
test('무작위 답(엉터리 포함)으로 2만 판 넘게: 모든 사건을 심판이 검사한다', () => {
  const junk = [undefined, null, 'raise', 42, {}, { kind: 'raise', to: NaN }, { kind: 'raise', to: -10 }, { kind: 'raise', to: 1e9 }, { kind: 'raise', to: 333.3 }, { kind: 'dance' }, { kind: 'bet' }]
  const seen = {}
  let hands = 0, nights = 0
  for (let seed = 1; hands < 20500; seed++, nights++) {
    const rng = mulberry32(seed)
    const n = seed % 3 ? 4 : 2 + Math.floor(rng() * 5)
    const uneven = rng() < 0.5
    const stacks = Array.from({ length: n }, () => (uneven ? 10 * (1 + Math.floor(rng() ** 2 * 400)) : 2000))
    const mood = rng()          // 밤마다 분위기가 다르다: 소심한 밤, 거친 밤
    const night = new Night({ seats: stacks.map((stack, i) => ({ id: `s${i}`, name: `${i}`, human: i === 0, stack })), levels: LEVELS, handsPerLevel: 3, rng, samples: 400 })
    const referee = new Referee()
    const it = night.run()
    let r = it.next()
    while (!r.done) {
      const e = r.value
      let reply
      try {
        referee.watch(e)
        if (e.type === 'turn') {
          referee.sees(night.view(e.seat))
          const x = rng(), L = e.legal
          if (x < 0.12) reply = junk[Math.floor(rng() * junk.length)]
          else if (x < 0.55) reply = { kind: 'call' }
          else if (x < 0.67) reply = { kind: 'check' }
          else if (x < 0.67 + 0.2 * mood) reply = { kind: 'fold' }
          else if (x < 0.96) reply = { kind: 'raise', to: L.minRaiseTo + 10 * Math.floor(rng() ** 3 * ((L.maxRaiseTo - L.minRaiseTo) / 10 + 1)) }
          else reply = { kind: 'allin' }
          referee.replied(reply)
        }
        if (e.type === 'handEnd') hands++
        r = it.next(reply)
      } catch (err) {
        err.message = `씨앗 ${seed}, ${referee.hands + 1}판, 사건 ${e.type} ${JSON.stringify(e)}: ${err.message}`
        throw err
      }
    }
    assert.equal(referee.expected, null, '밤이 끝까지 갔다')
    for (const [k, c] of Object.entries(referee.seen)) seen[k] = (seen[k] ?? 0) + c
  }
  assert.ok(hands >= 20000)
  // 모든 종류의 사건이 충분히 나왔는지 (난타가 엉뚱한 곳만 두드리지 않았는지)
  for (const type of ['uncalled', 'reveal', 'equity', 'showdown', 'award', 'bust', 'street', 'nightEnd']) assert.ok(seen[type] > 500, `${type} ${seen[type]}`)
})

test('차례가 아닌 때의 답은 무시하고, 받은 사건을 마구 고쳐도 판은 흔들리지 않는다', () => {
  const start = () => new Night({ seats: [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 })), rng: mulberry32(4), samples: 60 }).run()
  const wreck = (o) => { for (const k of Object.keys(o)) { if (o[k] && typeof o[k] === 'object') wreck(o[k]); o[k] = typeof o[k] === 'number' ? -999 : null } }
  const calm = start(), wild = start()
  let a = calm.next(), b = wild.next({ kind: 'allin' }), n = 0, shown = 0
  while (!a.done) {
    assert.deepEqual(b.value, a.value)
    const { type, legal } = structuredClone(a.value)
    if (type === 'showdown') shown++
    wreck(b.value)               // 쇼다운에 실린 족보까지 엉망으로 만들어도 이긴 사람은 그대로여야 한다
    const reply = type === 'turn' ? (legal.canRaise && n++ % 5 === 0 ? { kind: 'raise', to: legal.minRaiseTo } : { kind: 'call' }) : undefined
    a = calm.next(reply)
    b = wild.next(reply ?? { kind: 'raise', to: 500 })
  }
  assert.ok(shown > 5)
  assert.deepEqual([b, wild.next({ kind: 'call' })], [{ value: undefined, done: true }, { value: undefined, done: true }])
})

test('같은 씨앗이면 같은 밤', () => {
  const log = (seed) => {
    const rng = mulberry32(seed), out = []
    const it = new Night({ seats: [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 })), rng, samples: 400 }).run()
    let r = it.next()
    while (!r.done) { out.push(JSON.stringify(r.value)); r = it.next(r.value.type === 'turn' ? { kind: 'call' } : undefined) }
    return out.join('\n')
  }
  assert.equal(log(77), log(77))
  assert.notEqual(log(77), log(78))
  for (const line of log(5).split('\n')) assert.equal(JSON.stringify(JSON.parse(line)), line, '사건은 그대로 저장할 수 있는 평범한 객체')
})

test('패가 고르게 돌아간다: 자리마다 받은 카드가 치우치지 않는다', () => {
  const rng = mulberry32(12), seen = Array.from({ length: 4 }, () => new Array(52).fill(0))
  let hands = 0
  for (let g = 0; g < 700; g++) {
    const it = new Night({ seats: [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 })), rng, samples: 400 }).run()
    for (let r = it.next(); !r.done; r = it.next({ kind: 'check' })) {
      if (r.value.type !== 'hole') continue
      hands++
      for (const [s, c] of Object.entries(r.value.cards)) for (const x of c) seen[s][x]++
    }
  }
  const want = (hands * 2) / 52
  for (const row of seen) assert.ok(row.reduce((x, n) => x + (n - want) ** 2 / want, 0) < 98)
})

test('이어서 치기: 적어 둔 자리에서 다시 시작하면 같은 판·같은 돈·같은 버튼으로 이어진다', () => {
  const seats = [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 }))
  const drive = (night, seed, onHand) => { const rng = mulberry32(seed), it = night.run(), ev = []; let r = it.next(); while (!r.done) { ev.push(r.value); if (r.value.type === 'handStart') onHand?.(r.value, night); const L = r.value.legal; r = it.next(L ? (rng() < .12 && L.canCheck === false ? { kind: 'fold' } : rng() < .16 && L.canRaise ? { kind: 'raise', to: L.minRaiseTo } : { kind: L.canCheck ? 'check' : 'call' }) : undefined) } return ev }
  let tried = 0
  for (let seed = 1; seed <= 40; seed++) {
    const marks = []; const full = drive(new Night({ seats, rng: mulberry32(seed), samples: 60 }), seed + 900, (e, n) => marks.push([e, JSON.parse(JSON.stringify(n.at))]))
    for (const [e, at] of marks) {
      assert.equal(at.handNo, e.handNo - 1); assert.deepEqual(at.stacks, e.stacks); assert.equal(at.button, e.button)
      if (at.handNo === 0 || at.handNo % 4 !== seed % 4) continue
      const again = drive(new Night({ seats, rng: mulberry32(seed + 7), samples: 60, from: at }), seed), h = again.find((x) => x.type === 'handStart'), s = again[0], lv = again.find((x) => x.type === 'level'), end = again.at(-1)
      assert.deepEqual(s.seats.map((x) => x.stack), at.stacks); assert.equal(lv.index, Math.floor(at.handNo / 3))
      for (const k of ['handNo', 'handInLevel', 'button', 'sb', 'bb', 'sbSeat', 'bbSeat', 'active', 'stacks']) assert.deepEqual(h[k], e[k], k)
      assert.equal(end.type, 'nightEnd'); assert.equal(end.stacks.reduce((a, b) => a + b), 8000); assert.deepEqual(end.ranking.slice().sort(), [0, 1, 2, 3])
      assert.ok(again.filter((x) => x.type === 'handStart').length <= 15 - at.handNo); tried++
    }
    assert.equal(full.at(-1).type, 'nightEnd')
  }
  assert.ok(tried > 40, `이어 친 밤 ${tried}`)
})

test('승부가 나면 첫 award 앞에서 이미 다음 판의 자리가 적혀 있고, 밤이 끝나는 판이면 비어 있다', () => {
  const seats = [0, 1, 2, 3].map((i) => ({ id: `s${i}`, name: `${i}`, human: !i, stack: 2000 }))
  let kept = 0, ended = 0, busts = 0, split = 0
  for (let seed = 1; seed <= 160; seed++) {
    const night = new Night({ seats, rng: mulberry32(seed), samples: 60 }), rng = mulberry32(seed + 5), it = night.run()
    let r = it.next(), mark
    while (!r.done) {
      const e = r.value
      if (e.type === 'award') { const at = JSON.stringify(night.at); if (mark === undefined) mark = at; assert.equal(at, mark); if (e.pots.length > 1) split++ }
      if (e.type === 'bust') busts++
      if (e.type === 'handStart' && mark !== undefined) { assert.equal(JSON.stringify(night.at), mark); assert.notEqual(mark, 'null'); mark = undefined; kept++ }
      if (e.type === 'nightEnd') { assert.equal(mark, 'null'); ended++ }
      const L = e.legal
      r = it.next(L ? (rng() < .10 && !L.canCheck ? { kind: 'fold' } : rng() < .05 && L.canRaise ? { kind: 'allin', to: L.maxRaiseTo } : rng() < .16 && L.canRaise ? { kind: 'raise', to: L.minRaiseTo } : { kind: L.canCheck ? 'check' : 'call' }) : undefined)
    }
  }
  assert.ok(kept > 400 && ended === 160 && busts > 60 && split > 20, `${kept} ${ended} ${busts} ${split}`)
})
