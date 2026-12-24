import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAll, mulberry32 } from '../src/game/cards.js'
import { Night, coerceAction, stackDeck } from '../src/game/holdem.js'
import { decide, outlook, PERSONAS } from '../src/game/ai.js'
import { equity, equityOf } from '../src/game/evaluator.js'
import { runArena, SEATS, SOLID } from './support/arena.js'

const WHO = ['yangban', 'gaksi', 'beom']
const pct = (a, b) => (100 * a) / Math.max(1, b)

/**
 * 짜인 판을 script 대로 진행하다가 그다음 차례에서 멈추고, 그 자리의 시야를 돌려준다.
 * 도깨비에게 '이 장면에서 어떻게 하겠나' 를 묻기 위한 것.
 */
function spot({ stacks = [2000, 2000, 2000, 2000], sb = 10, bb = 20, button = 0, hole, board = '', script = [] }) {
  const cards = Object.fromEntries(Object.entries(hole).map(([s, t]) => [s, parseAll(t)]))
  const night = new Night({
    seats: stacks.map((stack, i) => ({ ...SEATS[i], stack })), levels: [{ name: '시험', hour: '', branch: '', sb, bb }], handsPerLevel: 9,
    rng: mulberry32(1), firstButton: button, deckFor: (d) => stackDeck({ ...d, hole: cards, board: parseAll(board), rng: mulberry32(3) }),
  })
  const steps = [...script], it = night.run()
  let r = it.next()
  for (;;) {
    if (r.value.type !== 'turn') { r = it.next(); continue }
    if (!steps.length) return night.view(r.value.seat)
    const [seat, kind, to] = steps.shift()
    assert.equal(r.value.seat, seat, '장면의 차례')
    r = it.next({ kind, to })
  }
}
/** 같은 장면을 여러 번 물어 행동의 비율을 본다 */
function ask(view, who, times = 60, seed = 1) {
  const n = { fold: 0, check: 0, call: 0, raise: 0, allin: 0 }, to = []
  for (let i = 0; i < times; i++) {
    const { action } = decide(view, who, mulberry32(seed * 1000 + i))
    n[action.kind]++
    if (action.to) to.push(action.to)
  }
  for (const k in n) n[k] = pct(n[k], times)
  return { ...n, bold: n.raise + n.allin, to }
}

test('모든 판단이 합법이고 사람 같은 액수이며, 공짜로 볼 수 있을 때 접지 않는다. 빠르다', (t) => {
  const ms = []
  const bots = ['solid', 'bully', 'station']
  for (const guest of bots) {
    runArena({
      nights: 10, guest, seed: 5, samples: 520,
      onDecision: (v, d) => {
        const { action: a, think, tell } = d, L = v.legal
        const real = coerceAction(a, L)                         // 엔진이 손댈 것이 없어야 한다
        assert.equal(real.kind, a.kind === 'allin' ? 'raise' : a.kind, JSON.stringify([a, L]))
        if (a.kind === 'fold') assert.ok(!L.canCheck, '공짜인데 접었다')
        if (a.kind === 'allin') assert.equal(real.to, L.maxRaiseTo)
        if (a.kind === 'raise') {
          assert.equal(real.to, a.to)
          const unit = a.to < 200 ? 10 : a.to < 1000 ? 50 : 100
          assert.ok(a.to % unit === 0 || a.to === L.minRaiseTo || a.to === L.maxRaiseTo, `어색한 액수 ${a.to}`)
        }
        assert.ok(Number.isInteger(think) && think >= 300 && think <= 3700, `뜸 ${think}`)
        for (const [k, lo] of [['strength', 0], ['pose', -1], ['flame', -1]]) assert.ok(tell[k] >= lo && tell[k] <= 1, `${k} ${tell[k]}`)
        assert.equal(typeof tell.bluff, 'boolean')
        if (tell.bluff) assert.ok(a.kind === 'raise' || a.kind === 'allin')
      },
    }).stats.forEach((s) => s.n && ms.push([s.ms / s.n, s.slow]))
  }
  const mean = Math.max(...ms.map((x) => x[0])), worst = Math.max(...ms.map((x) => x[1]))
  t.diagnostic(`판단 한 번에 평균 ${mean.toFixed(2)}ms, 가장 오래 걸린 것 ${worst.toFixed(1)}ms`)
  assert.ok(mean < 6, `평균 ${mean}`)                            // 약속은 한 번에 25ms. 벽시계로 재므로
  assert.ok(worst < 150, `최악 ${worst}`)                        // 딴 일로 바쁜 기계에서도 흔들리지 않게 넉넉히 둔다
})

test('화면에 보이는 승산은 도깨비의 베팅을 셈에 넣는다: 걸어 온 상대 앞에서 길게 보아 실제와 맞는다', () => {
  let n = 0, shown = 0, naive = 0, truth = 0
  for (let g = 0; g < 160; g++) {
    const rng = mulberry32(900 + g), night = new Night({ seats: SEATS, rng: mulberry32(g * 13 + 5), samples: 40 }), it = night.run()
    for (let r = it.next(); !r.done;) {
      if (r.value.type !== 'turn') { r = it.next(); continue }
      const seat = r.value.seat, v = night.view(seat)
      if (!seat && v.legal.toCall && v.board.length && night.hand.aggressor > 0) {
        n++; shown += outlook(v, 600, rng); naive += equity(v.hole, v.board, v.nOpponents, 300, rng)
        truth += equityOf([v.hole, ...v.live.filter((s) => s).map((s) => night.hand.hole[s])], v.board, 200, rng)[0]
      }
      r = it.next(decide(v, seat ? SEATS[seat].id : SOLID, rng, { samples: 60 }).action)
    }
  }
  assert.ok(n > 200, `표본 ${n}`)
  assert.ok(Math.abs(shown - truth) / n < 0.05, `보인 승산 ${(shown / n).toFixed(3)} 실제 ${(truth / n).toFixed(3)}`)
  assert.ok((naive - truth) / n > 0.07, '아무 패나 들었다고 보면 부풀려진다')
})

test('같은 시야와 같은 씨앗이면 같은 판단. 시야는 건드리지 않는다', () => {
  const v = spot({ hole: { 3: 'Ah Kh', 0: '7c 2d', 1: '9s 9d', 2: 'Qc Jc' }, script: [] })
  const before = JSON.stringify(v)
  for (const who of WHO) assert.deepEqual(decide(v, who, mulberry32(4)), decide(v, who, mulberry32(4)))
  assert.equal(JSON.stringify(v), before)
  assert.deepEqual(decide(v, PERSONAS.beom, mulberry32(4)), decide(v, 'beom', mulberry32(4)), '이름 대신 성격 객체를 넘겨도 된다')
})

test('바보짓은 하지 않는다', () => {
  for (const who of WHO) {
    // 포켓 에이스는 누가 올려도 접지 않는다
    const aces = spot({ hole: { 0: 'As Ad' }, script: [[3, 'raise', 60]] })
    assert.equal(ask(aces, who).fold, 0, `${who} 에이스를 접었다`)
    const acesJam = spot({ hole: { 0: 'As Ad' }, script: [[3, 'allin']] })
    assert.equal(ask(acesJam, who).fold, 0, `${who} 올인 앞에서 에이스를 접었다`)
    // 리버에서 천하무적이면 접지 않고, 대체로 더 올린다
    const nuts = spot({
      stacks: [2000, 2000], hole: { 0: 'As Ks', 1: '9c 9d' }, board: 'Qs Js 9h 4d 2s',
      script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'raise', 40]],
    })
    const top = ask(nuts, who)
    assert.equal(top.fold, 0, `${who} 이긴 패를 접었다`)
    assert.ok(top.bold > 80, `${who} 넛 플러시로 올리기 ${top.bold}%`)
    // 아무것도 없는 패로 리버의 큰 올인을 받지 않는다
    const air = spot({
      stacks: [2000, 2000], hole: { 0: '7c 2d', 1: 'As Ad' }, board: 'Ks Qs Jh 9d 4c',
      script: [[0, 'call'], [1, 'check'], [1, 'raise', 40], [0, 'call'], [1, 'raise', 100], [0, 'call'], [1, 'allin']],
    })
    assert.ok(ask(air, who).fold > 95, `${who} 빈손으로 올인을 받았다 ${JSON.stringify(ask(air, who))}`)
    // 스택이 바닥났을 때 좋은 패면 다 민다
    const short = spot({ stacks: [2000, 2000, 2000, 700], sb: 100, bb: 200, hole: { 3: 'Ks Kd' } })
    const jam = ask(short, who)
    assert.ok(jam.bold > 85 && jam.fold === 0, `${who} 짧은 스택의 킹 ${JSON.stringify(jam)}`)
  }
})

test('큰 스택의 올인 앞에서 딸 수 없는 돈에 홀리지 않는다', () => {
  // 0 이 6170 을 다 밀었지만 2 는 1830 뿐이다. 실제로 걸린 것은 2030 이지 6370 이 아니다.
  const v = spot({ stacks: [6170, 1830], sb: 100, bb: 200, hole: { 0: '4d 3d', 1: '6h 4s' }, script: [[0, 'allin']] })
  assert.deepEqual([v.pot, v.winnable, v.legal.toCall], [6370, 2030, 1630])
  assert.ok(ask(v, 'gaksi').fold > 90, JSON.stringify(ask(v, 'gaksi')))
  const deep = spot({ stacks: [6170, 6170], sb: 100, bb: 200, hole: { 0: '4d 3d', 1: '6h 4s' }, script: [[0, 'raise', 500]] })
  assert.equal(deep.winnable, deep.pot)
})

test('더 올릴 수 없는 자리에서도 좋은 패를 버리지 않는다: 받는 것이 곧 마지막 승부다', () => {
  const late = { sb: 200, bb: 400 }
  const spots = {
    '밑천이 빅 블라인드에도 모자란 에이스': spot({ ...late, stacks: [2000, 2000, 2000, 350], hole: { 3: 'As Ad' } }),
    '밑천이 빅 블라인드와 똑같은 에이스': spot({ ...late, stacks: [2000, 2000, 2000, 400], hole: { 3: 'As Ad' } }),
    '스몰 블라인드를 내고 150 남은 킹': spot({ ...late, stacks: [2000, 350, 2000, 2000], hole: { 1: 'Ks Kd' }, script: [[3, 'fold'], [0, 'fold']] }),
    '300 으로 올인한 빅 블라인드에게 100 만 더 내면 되는 에이스': spot({ ...late, stacks: [2000, 2000, 300, 2000], hole: { 1: 'As Ad' }, script: [[3, 'fold'], [0, 'fold']] }),
    // 팟 500 에 100. 상대는 아무 패나 들었으니 7-2 라도 여섯에 한 번보다는 훨씬 자주 이긴다
    '같은 자리의 7-2': spot({ ...late, stacks: [2000, 2000, 300, 2000], hole: { 1: '7s 2d' }, script: [[3, 'fold'], [0, 'fold']] }),
    '둘이서, 250 으로 올인한 상대에게 50 만 더 내면 되는 7-2': spot({ ...late, stacks: [250, 5000], button: 1, hole: { 1: '7s 2d' } }),
  }
  for (const [what, v] of Object.entries(spots)) {
    assert.equal(v.legal.canRaise, false, what)
    for (const who of WHO) { const { fold } = ask(v, who); assert.ok(fold <= 3, `${who}, ${what}: 접기 ${fold}%`) }
  }
})

test('거저나 다름없는 값 앞에서는 겁도 고집도 나지 않는다', () => {
  // 빅 블라인드를 내고 40 남았다. 40 으로 840 을 노릴 수 있는데 새벽이 무섭다고 접으면 우습다
  const crumbs = spot({ sb: 200, bb: 400, stacks: [7600, 440], hole: { 1: '3s 4s' }, script: [[0, 'allin']] })
  // 플랍의 팟 1200 에 20 짜리 올인
  const penny = spot({
    sb: 200, bb: 400, stacks: [2000, 420, 2000], hole: { 2: '7s 2d' }, board: 'Kh Jd 9c', script: [[0, 'call'], [1, 'call'], [2, 'check'], [1, 'allin']],
  })
  // 마지막 판, 앞서 있어 겁이 가장 날 때. 440 으로 올인한 상대에게 40 만 더 내면 840 을 다툰다
  const ahead = { ...spot({ sb: 200, bb: 400, stacks: [440, 2000], hole: { 1: '7s 2d' }, script: [[0, 'allin']] }), handsLeft: 0 }
  for (const v of [crumbs, { ...crumbs, handsLeft: 0 }, penny, ahead]) for (const who of WHO) {
    const { fold } = ask(v, who, 100)
    assert.ok(fold <= 5, `${who}: ${v.legal.toCall} 으로 ${v.winnable} 을 따는 자리에서 접기 ${fold}%`)
  }
})

test('올인이 뒤섞인 판의 셈: 작은 올인에게 지더라도 곁 팟은 내 것이고, 아무도 받지 못한 돈은 돌아온다', () => {
  // 두 블라인드가 이미 150·300 으로 올인. 뒤에 남은 버튼이 접으면 2000 을 밀어도 실제로 걸리는 돈은 300 뿐이다
  const blinds = spot({ sb: 200, bb: 400, stacks: [2000, 150, 300, 2000], hole: { 3: 'As Kd' } })
  // 100 으로 올인한 3 을 두고 깊은 둘이 리버까지 왔다. 0 이 곁 팟에 600 을 건다. 3 에게 져도 0 만 이기면 남는 장사다
  const side = spot({
    stacks: [2400, 2400, 2400, 100], hole: { 1: 'Qs Qd' }, board: 'Kh 8d 3c 5s 2h',
    script: [[3, 'allin'], [0, 'call'], [1, 'call'], [2, 'fold'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'raise', 600]],
  })
  for (const who of WHO) {
    assert.ok(ask(blinds, who).fold < 25, `${who} 짧은 올인 둘 앞의 에이스-킹: 접기 ${ask(blinds, who).fold}%`)
    assert.ok(ask(side, who).fold < 25, `${who} 곁 팟의 퀸 두 장: 접기 ${ask(side, who).fold}%`)
  }
})

test('상상은 공정하다: 상대의 패를 못 박아 두면, 셈한 승률이 모든 경우를 센 승률과 같다', () => {
  // 패의 세기(strength) = 내 패의 서열로 정해지는 몫 + 0.45 × 승률^(1/√상대 수). 같은 장면에서 상대의 패만 바꾸면 승률만 달라진다
  const turn = spot({ stacks: [2000, 2000], hole: { 0: 'As Qs' }, board: 'Js Th 4d 2c', script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check']] })
  const flop = spot({ stacks: [2000, 2000, 2000], hole: { 0: 'Ah Kd' }, board: 'Kh 7s 2d', script: [[0, 'call'], [1, 'call'], [2, 'check'], [1, 'check'], [2, 'check']] })
  const scenes = [
    [turn, [['Kc Kd'], ['Ac Kd'], ['4s 4c'], ['9c 8c'], ['7h 6h'], ['Ad Qd']]],      // 킹 두 장을 상대가 쥐었으니 스트레이트는 두 장뿐, 마지막은 비기는 패
    [flop, [['Kc Qc', '7d 7c'], ['As Ks', '5s 4s'], ['Qh Qs', 'Jh Th'], ['Ac Kc', '3d 3c']]],
  ]
  for (const [v, pins] of scenes) {
    const foes = v.live.filter((s) => s !== v.seat)
    const seen = pins.map((hands) => {
      const held = hands.map(parseAll)
      const hunch = (seat, _, a, b) => (held[foes.indexOf(seat)].includes(a) && held[foes.indexOf(seat)].includes(b) ? 1 : 0)
      let sum = 0
      for (let i = 0; i < 10; i++) sum += decide(v, 'gaksi', mulberry32(i + 1), { samples: 4000, hunch }).tell.strength
      return [sum / 10, 0.45 * equityOf([v.hole, ...held], v.board)[0] ** (1 / Math.sqrt(foes.length))]
    })
    for (const [i, [felt, real]] of seen.entries()) assert.ok(Math.abs(felt - real - (seen[0][0] - seen[0][1])) < 0.006, `${pins[i]}: ${(felt - real).toFixed(4)} ↔ ${(seen[0][0] - seen[0][1]).toFixed(4)}`)
  }
  // 나를 이기는 패는 9♠ 10♠ 하나뿐인데 9♠ 를 내가 쥐었다. 상대가 무엇을 들었다고 상상하든 언제나 이긴다
  const blocked = spot({ stacks: [2000, 2000], hole: { 0: '9s 2d' }, board: '5s 6s 7s 8s Kd', script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'check']] })
  assert.equal(new Set(Array.from({ length: 20 }, (_, i) => decide(blocked, 'beom', mulberry32(i)).tell.strength)).size, 1, '내가 쥔 카드를 상대도 쥐었다고 상상한다')
})

test('비길 것이 뻔하면 판을 키우지 않고, 이미 올인한 사람을 접게 만들 수 있다고 여기지 않는다', () => {
  // 상대의 패를 못 박아 두고, 웃돈을 얹지 않는 범 영감에게 묻는다. (스무 번에 한 번쯤 난데없이 지르는 것은 성깔이다)
  const checks = (v, pins) => {
    const held = Object.fromEntries(Object.entries(pins).map(([s, t]) => [s, parseAll(t)]))
    const hunch = (seat, _, a, b) => (held[seat].includes(a) && held[seat].includes(b) ? 1 : 0)
    let n = 0
    for (let i = 0; i < 100; i++) n += decide(v, 'beom', mulberry32(i + 1), { samples: 60, hunch }).action.kind === 'check'
    return n
  }
  const same = spot({
    stacks: [2000, 2000], hole: { 0: 'As Kd' }, board: 'Ah Kh 7s 7c 2d',
    script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'check']],
  })
  assert.ok(checks(same, { 1: 'Ac Ks' }) > 50, `똑같은 투페어를 상대로 체크 ${checks(same, { 1: 'Ac Ks' })}%`)
  assert.ok(checks(same, { 1: 'Qc Qs' }) < 20, '이긴 패로는 건다')
  // 3 은 100 으로 이미 올인. 2 를 쫓아내 봐야 3 의 7 하이에게 진다
  const dry = spot({
    stacks: [2400, 2400, 2400, 100], hole: { 0: '6c 5s' }, board: 'Ah Kh Qs 9d 4c',
    script: [[3, 'allin'], [0, 'call'], [1, 'fold'], [2, 'call'], [2, 'check'], [0, 'check'], [2, 'check'], [0, 'check'], [2, 'check']],
  })
  assert.ok(checks(dry, { 2: 'Jc 8d', 3: '7c 5d' }) > 80, `마른 곁 팟에서 빈손으로 체크 ${checks(dry, { 2: 'Jc 8d', 3: '7c 5d' })}%`)
})

test('난수가 한 값에 멈춰 있어도 생각은 끝난다', () => {
  const v = spot({ hole: { 0: 'As Kd' }, script: [[3, 'raise', 60]] })
  for (const stuck of [0, 0.5, 1 - 2 ** -32]) for (const who of WHO) {
    let n = 0
    const rng = () => { if (++n > 1e5) throw new Error('뽑기가 끝나지 않는다'); return stuck }
    const { action } = decide(v, who, rng, { samples: 40 })
    assert.equal(coerceAction(action, v.legal).kind, action.kind === 'allin' ? 'raise' : action.kind)
  }
})

test('성깔 1: 맨 앞자리의 쓰레기 패 — 각시는 접고, 범은 궁금해서 들어온다', () => {
  const trash = spot({ hole: { 3: '9s 4d' } })
  assert.ok(ask(trash, 'gaksi').fold > 97)
  assert.ok(ask(trash, 'yangban').fold > 70)
  const loose = spot({ hole: { 3: 'Ts 7s' } })
  assert.ok(ask(loose, 'beom').fold < 20, JSON.stringify(ask(loose, 'beom')))
  assert.ok(ask(loose, 'gaksi').fold > 60, JSON.stringify(ask(loose, 'gaksi')))
})

test('성깔 2: 다들 체크로 돌린 판 — 빈손의 허생원은 지르고, 각시와 범은 대개 참는다', () => {
  // 0 이 버튼. 플랍도 턴도 모두 체크, 턴의 마지막 차례에 9-8 하이
  const quiet = spot({
    hole: { 0: '9d 8d', 1: 'Ah 6c', 2: 'Kc 5c' }, board: 'Qs 6h 2s 3h', stacks: [2000, 2000, 2000],
    script: [[0, 'call'], [1, 'call'], [2, 'check'], [1, 'check'], [2, 'check'], [0, 'check'], [1, 'check'], [2, 'check']],
  })
  const [y, g, b] = WHO.map((who) => ask(quiet, who, 120).bold)
  assert.ok(y > 55, `허생원 ${y}%`)
  assert.ok(y > g + 20 && y > b + 20, `허생원 ${y} 각시 ${g} 범 ${b}`)
})

test('성깔 3: 푼돈 베팅 앞의 어정쩡한 패 — 허생원과 범은 받고, 각시는 훨씬 자주 접는다', () => {
  const small = spot({
    stacks: [2000, 2000], hole: { 0: 'Jc 5d', 1: 'Ac Kd' }, board: 'Qs 9h 5s 2d Tc',
    script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'raise', 20], [0, 'call'], [1, 'raise', 30]],
  })
  const [y, g, b] = WHO.map((who) => ask(small, who, 120).fold)
  assert.ok(y < 25, `허생원 접기 ${y}%`)
  assert.ok(b < 15, `범 접기 ${b}%`)
  assert.ok(g > y, `각시 ${g} 허생원 ${y}`)
})

test('성깔 4: 큰 패를 쥔 각시는 엎드렸다가 되받아친다', () => {
  // 1 = 각시 역할(먼저 행동), 플랍에 셋을 맞췄다
  const set = { stacks: [2000, 2000], hole: { 1: '9s 9d', 0: 'Ac Kd' }, board: '9h 5s 2d' }
  const first = spot({ ...set, script: [[0, 'raise', 60], [1, 'call']] })
  const lie = ask(first, 'gaksi', 150)
  assert.ok(lie.check > 45, `먼저 체크 ${lie.check}%`)
  assert.ok(ask(first, 'yangban', 150).check < lie.check, '허생원은 숨기는 재주가 없다')
  const sprung = spot({ ...set, script: [[0, 'raise', 60], [1, 'call'], [1, 'check'], [0, 'raise', 80]] })
  const spring = ask(sprung, 'gaksi', 150)
  assert.equal(spring.fold, 0)
  assert.ok(spring.bold > 30, `되받아치기 ${spring.bold}%`)
})

test('각시는 나그네의 버릇을 배우고, 범 영감은 남의 버릇에 관심이 없다', () => {
  const usual = { hands: 14, entered: 7, raised: 4, shoved: 0, acts: 20, bets: 7, faced: 0, folded: 0 }
  const known = (v, seat, seen) => ({ ...v, habits: v.habits.map((_, s) => (s === seat ? { ...usual, ...seen } : { ...usual })) })
  // 모두 조용했던 리버, 마지막 차례에 9-8 하이. 상대가 늘 접어 온 사람이면 지르고, 한 번도 접은 적이 없으면 참는다
  const quiet = spot({
    stacks: [2000, 2000], hole: { 0: '9d 8d', 1: 'Ah 6c' }, board: 'Qs 6h 2s 3h Kc',
    script: [[0, 'call'], [1, 'check'], [1, 'check'], [0, 'check'], [1, 'check'], [0, 'check'], [1, 'check']],
  })
  const bold = (who, folded) => ask(known(quiet, 1, { faced: 24, folded }), who).bold
  assert.ok(bold('gaksi', 23) > 80 && bold('gaksi', 0) < 10, `각시: 늘 접는 사람 ${bold('gaksi', 23)}%, 안 접는 사람 ${bold('gaksi', 0)}%`)
  assert.ok(Math.abs(bold('beom', 23) - bold('beom', 0)) < 8, '범 영감')
  // 판마다 다짜고짜 올인하는 사람의 올인은 덜 무섭다
  const jam = spot({ stacks: [2000, 2000], hole: { 1: '8s 8d' }, script: [[0, 'allin']] })
  const fear = (who, shoved) => ask(known(jam, 0, { shoved, raised: Math.max(4, shoved) }), who).fold
  for (const who of ['yangban', 'beom']) assert.ok(fear(who, 0) > 90 && fear(who, 12) < 85, `${who}: 처음 본 올인 앞에서 접기 ${fear(who, 0)}%, 늘 하던 올인 ${fear(who, 12)}%`)
})

test('첫닭이 울 무렵이면 허생원은 올인 앞에서 더 움찔하고, 범 영감은 끄떡없다', () => {
  const v = spot({ stacks: [2000, 2000], sb: 100, bb: 200, hole: { 0: 'Ac Kd', 1: 'Jh 7h' }, script: [[0, 'allin']] })
  const at = (who, handsLeft) => ask({ ...v, handsLeft }, who, 300).fold
  const [early, late] = [at('yangban', 12), at('yangban', 0)]
  const calm = at('beom', 0) - at('beom', 12)
  // 마지막 판의 조급함(nerve)은 뒤처졌을 때만 생긴다. 여기서는 둘의 밑천이 같아 겁만 남는다.
  assert.ok(late > early + 12, `허생원 ${early.toFixed(0)}% → ${late.toFixed(0)}%`)
  assert.ok(late - early > calm + 8, `범 ${calm.toFixed(0)}%p`)
})

test('마지막 판에 뒤처진 도깨비는 닭 울음도 잊고 덤비고, 앞선 도깨비는 몸을 사린다', () => {
  const button = (stacks) => ({ ...spot({ sb: 200, bb: 400, stacks, button: 1, hole: { 1: 'Jd 8c' } }), handsLeft: 0 })
  for (const who of WHO) assert.ok(ask(button([5200, 1600]), who).bold > 85, `${who} ${JSON.stringify(ask(button([5200, 1600]), who))}`)
  const calm = ask(button([1600, 5200]), 'gaksi')
  assert.ok(calm.fold > 60, `앞선 각시 ${JSON.stringify(calm)}`)
})

test('성깔 5: 하룻밤들의 통계가 서로 뚜렷이 다르고, 낌새는 열에 여덟쯤 참말이다', (t) => {
  const { total, stats } = runArena({ nights: 300, guest: 'solid', seed: 3, samples: 120 })
  const row = stats.map((s) => ({
    vpip: pct(s.vpip, s.hands), pfr: pct(s.pfr, s.hands), af: s.bets / s.calls, bluff: pct(s.bluffs, s.bold),
    fold: pct(s.folds, s.folds + s.calls + s.bets + s.checks), over: pct(s.over, s.bets),
    precise: pct(s.both, s.sign), recall: pct(s.both, s.truth), first: pct(s.first, total.nights),
  }))
  const [, y, g, b] = row
  row.forEach((r, i) => t.diagnostic(`${SEATS[i].id.padEnd(8)} VPIP ${r.vpip.toFixed(0)} PFR ${r.pfr.toFixed(0)} AF ${r.af.toFixed(2)} 허풍 ${r.bluff.toFixed(0)}% 접기 ${r.fold.toFixed(0)}% 1등 ${r.first.toFixed(0)}% 낌새 ${r.precise.toFixed(0)}/${r.recall.toFixed(0)}`))

  assert.ok(b.vpip > y.vpip + 12 && y.vpip > g.vpip + 12, '들어오는 폭: 범 > 허생원 > 각시')
  assert.ok(y.pfr > g.pfr + 8 && y.pfr > b.pfr + 8, '올리기는 허생원')
  assert.ok(y.af > 1.8 && g.af > 1.6 && b.af < 0.8, '범은 받기만 한다')
  assert.ok(y.bluff > 35 && g.bluff < 13, `허풍 ${y.bluff} ${g.bluff}`)
  assert.ok(b.fold < 15 && g.fold > 38, '각시는 고르고 범은 못 접는다')
  for (const r of [y, g, b]) {
    assert.ok(r.precise > 72 && r.precise < 90, `낌새의 정확도 ${r.precise}`)
    assert.ok(r.recall > 72 && r.recall < 86, `낌새가 드러나는 비율 ${r.recall}`)
    assert.ok(r.first > 9, `누구도 들러리가 아니다: ${r.first}`)      // 4000 밤에서는 가장 약한 각시도 15%. 300 밤이면 표준오차 2%p
  }

  // 밤의 길이와 승률: 정석대로 치는 봇이 대략 셋에 하나를 이긴다
  const length = total.hands / total.nights, won = pct(total.won, total.nights)
  t.diagnostic(`평균 ${length.toFixed(1)}판, 정석 봇의 승률 ${won.toFixed(1)}% (${total.nights}밤)`)
  assert.ok(length > 9 && length < 14)
  assert.ok(won > 23 && won < 43, `승률 ${won}`)
})

test('잔꾀 하나로는 이길 수 없다: 무조건 올인, 무조건 베팅, 무조건 콜, 무조건 접기', (t) => {
  // 이길 뻔한 둘은 더 오래 붙여 본다. (실제 승률은 스물 남짓. 300 밤이면 표준오차 2.4%p)
  for (const [guest, nights] of [['shover', 300], ['bully', 300], ['station', 100], ['nit', 100], ['sleeper', 60]]) {
    const { total } = runArena({ nights, guest, seed: 8, samples: 100 })
    const won = pct(total.won, total.nights)
    t.diagnostic(`${guest.padEnd(8)} ${won.toFixed(1)}%`)
    assert.ok(won < 30, `${guest} 승률 ${won}`)
  }
})
