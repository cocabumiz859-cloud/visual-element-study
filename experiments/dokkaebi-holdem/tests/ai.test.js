import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAll, mulberry32 } from '../src/game/cards.js'
import { Night, coerceAction, stackDeck } from '../src/game/holdem.js'
import { decide, PERSONAS } from '../src/game/ai.js'
import { runArena, SEATS } from './support/arena.js'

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

test('첫닭이 울 무렵이면 허생원은 올인 앞에서 더 움찔하고, 범 영감은 끄떡없다', () => {
  const v = spot({ stacks: [2000, 2000], sb: 100, bb: 200, hole: { 0: 'Ac Kd', 1: 'Jh 7h' }, script: [[0, 'allin']] })
  const at = (who, handsLeft) => ask({ ...v, handsLeft }, who, 300).fold
  const [early, late] = [at('yangban', 12), at('yangban', 0)]
  const calm = at('beom', 0) - at('beom', 12)
  // 마지막 판의 조급함(nerve)은 뒤처졌을 때만 생긴다. 여기서는 둘의 밑천이 같아 겁만 남는다.
  assert.ok(late > early + 12, `허생원 ${early.toFixed(0)}% → ${late.toFixed(0)}%`)
  assert.ok(late - early > calm + 8, `범 ${calm.toFixed(0)}%p`)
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
    assert.ok(r.first > 12, '누구도 들러리가 아니다')
  }

  // 밤의 길이와 승률: 정석대로 치는 봇이 대략 셋에 하나를 이긴다
  const length = total.hands / total.nights, won = pct(total.won, total.nights)
  t.diagnostic(`평균 ${length.toFixed(1)}판, 정석 봇의 승률 ${won.toFixed(1)}% (${total.nights}밤)`)
  assert.ok(length > 9 && length < 14)
  assert.ok(won > 23 && won < 43, `승률 ${won}`)
})

test('잔꾀 하나로는 이길 수 없다: 무조건 올인, 무조건 베팅, 무조건 콜, 무조건 접기', (t) => {
  for (const guest of ['shover', 'bully', 'station', 'nit', 'sleeper']) {
    const { total } = runArena({ nights: 120, guest, seed: 8, samples: 100 })
    const won = pct(total.won, total.nights)
    t.diagnostic(`${guest.padEnd(8)} ${won.toFixed(1)}%`)
    assert.ok(won < 30, `${guest} 승률 ${won}`)
  }
})
