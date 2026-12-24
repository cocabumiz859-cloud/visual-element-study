import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, parseAll, code, label, rankOf, suitOf, freshDeck, shuffle, mulberry32 } from '../src/game/cards.js'
import { evaluate, scoreOf, describe, equity, equityOf, tellApart, HAND_NAMES } from '../src/game/evaluator.js'
import { rankBest, rankFive, compare } from './support/bruteforce.js'

const E = (text) => evaluate(parseAll(text))
const beats = (a, b, why) => assert.ok(E(a).score > E(b).score, `${why}: ${a} > ${b}`)
const ties = (a, b, why) => assert.equal(E(a).score, E(b).score, `${why}: ${a} = ${b}`)

// ── 카드 ────────────────────────────────────────────────────────────────
test('카드 표기: 52장 모두 code/label ↔ parse 가 왕복한다', () => {
  for (let c = 0; c < 52; c++) {
    assert.equal(parse(code(c)), c)
    assert.equal(parse(label(c)), c)
    assert.equal(rankOf(c), c >> 2)
    assert.equal(suitOf(c), c & 3)
  }
  assert.equal(code(48), 'As')
  assert.equal(label(48), 'A♠')
  assert.equal(label(parse('Td')), '10♦')
  assert.equal(parse('10d'), parse('Td'))
  for (const bad of ['', 'A', 'Ax', '1s', 'ZZ', '11h']) assert.equal(parse(bad), -1, bad)
})

test('섞기: 씨앗이 같으면 같고, 언제나 52장이며, 자리가 고르게 나온다', () => {
  assert.deepEqual(shuffle(freshDeck(), mulberry32(5)), shuffle(freshDeck(), mulberry32(5)))
  assert.notDeepEqual(shuffle(freshDeck(), mulberry32(5)), shuffle(freshDeck(), mulberry32(6)))
  const rng = mulberry32(1), N = 26000, first = new Array(52).fill(0), last = new Array(52).fill(0)
  for (let i = 0; i < N; i++) {
    const d = shuffle(freshDeck(), rng)
    if (i < 200) assert.deepEqual([...d].sort((a, b) => a - b), freshDeck())
    first[d[0]]++
    last[d[51]]++
  }
  // 카이제곱(자유도 51): 99.99% 지점이 약 98
  for (const seen of [first, last]) assert.ok(seen.reduce((x, n) => x + (n - 500) ** 2 / 500, 0) < 98)
})

// ── 족보 ────────────────────────────────────────────────────────────────
test('무작위 21만 판을 독립 구현과 대조한다 (5·6·7장)', () => {
  const rng = mulberry32(20261224)
  let prev = null, checked = 0
  for (const [n, count] of [[7, 150000], [6, 30000], [5, 30000]]) {
    for (let i = 0; i < count; i++) {
      const cards = shuffle(freshDeck(), rng).slice(0, n)
      const mine = evaluate(cards), truth = rankBest(cards)
      if (mine.cat !== truth[0]) assert.fail(`${cards.map(code)}: ${mine.name} ≠ ${HAND_NAMES[truth[0]]}`)
      // 고른 다섯 장이 실제로 그만큼 센 패인지: 다섯 장만 다시 판정해도 같아야 한다
      if (mine.best.length !== 5 || new Set(mine.best).size !== 5 || !mine.best.every((c) => cards.includes(c))) assert.fail(`best 이상: ${cards.map(code)}`)
      if (compare(rankFive(mine.best), truth) !== 0) assert.fail(`best 가 최선이 아님: ${cards.map(code)}`)
      // 앞 판과의 우열이 같은 방향인지 (전순서 + 정확한 무승부)
      if (prev && Math.sign(mine.score - prev.score) !== Math.sign(compare(truth, prev.truth))) assert.fail(`우열 이상: ${cards.map(code)}`)
      if (mine.score !== scoreOf(cards)) assert.fail('scoreOf 불일치')
      prev = { score: mine.score, truth }
      checked++
    }
  }
  assert.equal(checked, 210000)
})

test('다섯 장 조합 2,598,960 가지의 족보 분포가 정확하다', () => {
  const seen = new Array(10).fill(0)
  for (let a = 4; a < 52; a++) for (let b = 3; b < a; b++) for (let c = 2; c < b; c++) for (let d = 1; d < c; d++) for (let e = 0; e < d; e++) {
    seen[scoreOf([a, b, c, d, e]) >> 20]++
  }
  assert.deepEqual(seen, [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 36, 4])
})

test('까다로운 경우들', () => {
  // 휠: 에이스가 1 로 쓰이고, 6 하이 스트레이트에 진다
  assert.equal(E('As 2d 3s 4s 5s 9d 9c').cat, 4)
  assert.deepEqual(E('As 2d 3s 4s 5s 9d Kc').best.map(code), ['5s', '4s', '3s', '2d', 'As'])
  beats('2c 3d 4h 5s 6s Kd Kc', 'As 2d 3s 4s 5h Kd Kc', '6 하이 > 휠')
  beats('As 2d 3s 4s 5h Kd Qc', 'As Ad Ah Kd Qc 9s 7s', '휠 > 트리플')
  // 스틸 휠은 스트레이트 플러시 중 가장 약하고, 포카드보다는 세다
  assert.equal(E('As 2s 3s 4s 5s Kd Kc').cat, 8)
  beats('2s 3s 4s 5s 6s Kd Kc', 'As 2s 3s 4s 5s Kd Kc', '6 하이 스플 > 스틸 휠')
  beats('As 2s 3s 4s 5s Kd Kc', 'Ah Ad Ac As Kd 2c 3c', '스틸 휠 > 포카드')
  // 이어지지 않는 K-A-2
  assert.equal(E('Qs Kd Ah 2c 3s 7d 8c').cat, 0)
  // 스트레이트와 플러시가 따로 있으면 플러시일 뿐이다
  assert.equal(E('5h 6h 7h 8h 9s Kh 2c').cat, 5)
  // 바닥 여섯 장 스트레이트: 가장 높은 것
  assert.equal(E('4s 5d 6h 7c 8s 9d Ah').detail, '9 하이 스트레이트')
  // 세 쌍: 위의 두 쌍 + 남은 것 중 가장 높은 키커
  assert.equal(E('As Ad Kc Kd Qh Qs 2c').detail, '에이스·킹 투페어, 퀸 키커')
  assert.equal(E('9s 9d 5c 5d 3h 3s Ac').detail, '9·5 투페어, 에이스 키커')
  ties('9s 9d 5c 5d 3h 3s Ac', '9h 9c 5h 5s 2h 2s Ad', '셋째 쌍은 무의미')
  // 트리플 둘: 높은 트리플 + 낮은 트리플에서 두 장
  assert.equal(E('8s 8d 8c 5d 5h 5s 2c').detail, '8 풀하우스, 5 페어')
  beats('8s 8d 8c 5d 5h 5s 2c', '7s 7d 7c Ad Ah 5s 2c', '트리플 숫자가 먼저')
  // 트리플 + 두 쌍: 높은 쌍을 쓴다
  assert.equal(E('4s 4d 4c Jd Jh 9s 9c').detail, '4 풀하우스, 잭 페어')
  // 포카드 키커는 일곱 장 중 가장 높은 한 장
  assert.equal(E('4s 4d 4c 4h Jh 9s 9c').detail, '4 포카드, 잭 키커')
  // 일곱 장 플러시: 위의 다섯 장만 센다
  ties('Ah Kh 9h 7h 6h 3h 2h', 'Ah Kh 9h 7h 6h 4s 2d', '여섯째·일곱째 장은 무의미')
  beats('Ah Kh 9h 7h 6h 3h 2h', 'Ah Kh 9h 7h 5h 3h 2h', '다섯째 장 차이')
  // 키커 하나하나
  beats('As Ad Kc Qd 9h 3s 2c', 'Ah Ac Ks Qh 8h 3d 2d', '원페어 셋째 키커')
  ties('As Ad Kc Qd 9h 3s 2c', 'Ah Ac Ks Qh 9d 4d 2d', '원페어 여섯째 장은 무의미')
  beats('Qs Qd 7c 7d Kh 3s 2c', 'Qh Qc 7h 7s Jh 3d 2d', '투페어 키커')
  beats('Ah Kc 9d 7h 5s 3h 2d', 'As Kd 9c 7d 4h 3s 2c', '하이카드 다섯째 장: 5 > 4')
})

test('바닥이 더 세면 모두 비긴다', () => {
  const board = 'Ts Jd Qh Kc As'
  ties(`2c 3d ${board}`, `9h 9d ${board}`, '바닥 스트레이트')
  const quads = '7s 7d 7h 7c Ah'
  ties(`Kc Kd ${quads}`, `2c 3d ${quads}`, '바닥 포카드 + 바닥 에이스')
  beats('Ac 2d 7s 7d 7h 7c Kh', 'Qc Qd 7s 7d 7h 7c Kh', '바닥 포카드에서는 키커 싸움')
})

test('보여 줄 다섯 장은 완성된 족보가 먼저, 키커가 나중이며 내 패를 먼저 쓴다', () => {
  assert.deepEqual(E('As Kd 7h 7c 7d Ks 2c').best.map(code), ['7h', '7c', '7d', 'Kd', 'Ks'])
  assert.deepEqual(E('4d 4s Ah 9c 7d 3s 2c').best.map(code), ['4d', '4s', 'Ah', '9c', '7d'])
  assert.deepEqual(E('Td 2c 9s 8h Tc 7c 6d').best.map(code), ['Td', '9s', '8h', '7c', '6d'])
  assert.deepEqual(E('Ts 9s 8s 7s 6s 5s 4s').best.map(code), ['Ts', '9s', '8s', '7s', '6s'])
})

test('이름과 설명', () => {
  const list = [
    ['Ah Kd 9c 7d 4h 3s 2c', '하이카드', '에이스 하이, 킹 키커'],
    ['Kh Kd Ac 7d 4h 3s 2c', '원페어', '킹 원페어, 에이스 키커'],
    ['Kh Kd 7c 7d Ah 3s 2c', '투페어', '킹·7 투페어, 에이스 키커'],
    ['Th Td Tc 7d Ah 3s 2c', '트리플', '10 트리플, 에이스 키커'],
    ['Ah Kd Qc Jd Th 3s 2c', '스트레이트', '에이스 하이 스트레이트'],
    ['Ah Jh 9h 7h 4h 3s 2c', '플러시', '에이스 하이 플러시'],
    ['Kh Kd Kc 7d 7h 3s 2c', '풀하우스', '킹 풀하우스, 7 페어'],
    ['Qh Qd Qc Qs 7h 3s 2c', '포카드', '퀸 포카드, 7 키커'],
    ['9h 8h 7h 6h 5h 3s 2c', '스트레이트 플러시', '9 하이 스트레이트 플러시'],
    ['Ad Kd Qd Jd Td 3s 2c', '로열 플러시', '다이아몬드 로열 플러시'],
  ]
  list.forEach(([cards, name, detail], cat) => {
    const r = E(cards)
    assert.deepEqual([r.cat, r.name, r.detail], [cat, name, detail])
    assert.equal(HAND_NAMES[cat], name)
    if (cat) assert.ok(r.score > E(list[cat - 1][0]).score)
  })
})

test('쇼다운 설명: 똑같아 보이는 두 패는 승부를 가른 키커까지 적는다', () => {
  const show = (board, ...holes) => tellApart(holes.map((h) => E(`${h} ${board}`))).map((e) => e.detail)
  assert.deepEqual(show('Tc Td 6h Ah Jh', '8d Ks', '5d 9d'), ['10 원페어, 에이스·킹 키커', '10 원페어, 에이스·잭 키커'])
  assert.deepEqual(show('Tc Td 6h Ah 4s', 'Kd Qs', 'Ks Jd', '7c 2d'), ['10 원페어, 에이스·킹·퀸 키커', '10 원페어, 에이스·킹·잭 키커', '10 원페어, 에이스·7 키커'])
  assert.deepEqual(show('Ah 9c 7d 4s 2h', 'Kd Qs', 'Ks Jd'), ['에이스 하이, 킹·퀸 키커', '에이스 하이, 킹·잭 키커'])
  assert.deepEqual(show('Ah 9h 7h 4s 2c', 'Kh 3h', 'Qh Th'), ['에이스·킹 하이 플러시', '에이스·퀸 하이 플러시'])
  assert.deepEqual(show('8h 8d Ac 5s 3h', '8c Kd', '8s Qd'), ['8 트리플, 에이스·킹 키커', '8 트리플, 에이스·퀸 키커'])
  // 비긴 패, 족보가 다른 패, 첫 키커에서 이미 갈린 패는 그대로 둔다
  assert.deepEqual(show('Tc Td 9h Ah Kh', '8d 2s', '5d 2c'), ['10 원페어, 에이스 키커', '10 원페어, 에이스 키커'])
  assert.deepEqual(show('Tc Td 6h 4h 2s', 'Ad 5c', 'Kd Qc', '6c 3d'), ['10 원페어, 에이스 키커', '10 원페어, 킹 키커', '10·6 투페어, 4 키커'])
  // 무작위로: 점수가 다르면 설명도 다르고, 같으면 설명도 같다
  const rng = mulberry32(31)
  for (let i = 0; i < 6000; i++) {
    const d = shuffle(freshDeck(), rng), board = d.slice(0, 5)
    const list = tellApart([0, 1, 2].map((k) => evaluate([d[5 + 2 * k], d[6 + 2 * k], ...board])))
    for (const a of list) for (const b of list) assert.equal(a.detail === b.detail, a.score === b.score, `${a.detail} / ${b.detail}`)
  }
})

test('describe: 두 장부터 일곱 장까지, 한 장 남은 큰 패를 귀띔한다', () => {
  const D = (h, b = '') => describe(parseAll(h), parseAll(b))
  assert.equal(D('As Ah').name, '포켓 에이스')
  assert.equal(D('7s 7h').name, '포켓 7')
  assert.equal(D('Kd Qd').name, 'K · Q')
  assert.equal(D('Qd Kd').name, 'K · Q')
  assert.equal(D('9s Th').name, '10 · 9')
  assert.equal(D('As Ah').cat, -1)
  assert.deepEqual([D('Kh 2d', 'Kd 7s 7c').name, D('Kh 2d', 'Kd 7s 7c').detail], ['투페어', '킹·7 투페어, 2 키커'])
  assert.equal(D('Ks Qs', 'Js 4s 2d').draw, '한 장이면 플러시')
  assert.equal(D('8d 9c', 'Tc Jh 2s').draw, '한 장이면 스트레이트')
  assert.equal(D('Ks Qs', 'Js Ts 2d').draw, '한 장이면 플러시나 스트레이트')
  assert.equal(D('7d 7c', '7h Kh 2s').draw, '한 장이면 풀하우스')
  assert.equal(D('Ad Kc', 'Kh 7s 2d 9c').draw, '')
  assert.equal(D('2d 3c', 'Qh Js Th 9c').draw, '', '바닥만으로 되는 드로는 내 것이 아니다')
  assert.equal(D('Ks Qs', 'Js 4s 2d 7h 8c').draw, '', '리버 뒤에는 드로가 없다')
  assert.equal(D('Ks Qs', 'Js 4s 2d').draws.find((d) => d.cat === 5).outs, 9)
  // 어떤 장수로 불러도 던지지 않는다
  for (let n = 0; n <= 5; n++) assert.ok(D('Ks Qs', 'Js 4s 2d 7h 8c'.split(' ').slice(0, n).join(' ')).name)
  assert.doesNotThrow(() => describe([]))
  assert.doesNotThrow(() => describe([3]))
})

// ── 승률 ────────────────────────────────────────────────────────────────
test('승률: 알려진 값과 맞는다', () => {
  const rng = mulberry32(9)
  const near = (got, want, slack, why) => assert.ok(Math.abs(got - want) < slack, `${why}: ${got} ≈ ${want}`)
  near(equity(parseAll('As Ad'), [], 1, 60000, rng), 0.852, 0.008, 'AA vs 아무 패')
  near(equity(parseAll('As Ks'), [], 1, 60000, rng), 0.670, 0.008, 'AKs vs 아무 패')
  near(equity(parseAll('7d 2c'), [], 1, 60000, rng), 0.346, 0.008, '72o vs 아무 패')
  near(equity(parseAll('As Ad'), [], 3, 60000, rng), 0.638, 0.01, 'AA vs 세 사람')
  const [aa, kk] = equityOf([parseAll('As Ad'), parseAll('Ks Kd')], [], 60000, rng)
  near(aa, 0.8236, 0.008, 'AA vs KK'); near(aa + kk, 1, 1e-9, '합은 1')
  const [ak, qq] = equityOf([parseAll('As Kd'), parseAll('Qh Qc')], [], 60000, rng)
  near(ak, 0.43, 0.01, 'AKo vs QQ'); near(ak + qq, 1, 1e-9, '합은 1')
})

test('승률: 남은 카드가 적으면 모든 경우를 정확히 센다', () => {
  // 턴에서 플러시 드로(아웃 9) 대 셋: 44장 중 바닥이 짝지지 않는 플러시 카드 7장만 이긴다
  const [draw, set] = equityOf([parseAll('Ah Kh'), parseAll('9s 9d')], parseAll('9h 5h 2c Js'))
  assert.equal(Math.round(draw * 44), 7)
  assert.ok(Math.abs(draw + set - 1) < 1e-9)
  assert.deepEqual(equityOf([parseAll('2c 3d'), parseAll('4c 5d')], parseAll('Ts Js Qs Ks As')), [0.5, 0.5])
  assert.deepEqual(equityOf([parseAll('Ac Ad'), parseAll('4c 5d')], parseAll('Ts Js 2s Kd Ah')), [1, 0])
  // 리버 1:1 은 990 가지 전부: 최고의 패는 비기거나 이기기만 한다
  assert.equal(equity(parseAll('As Ks'), parseAll('Qs Js Ts 2d 2c'), 1), 1)
  assert.equal(equity(parseAll('2c 3d'), parseAll('Qs Js Ts As Ks'), 1), 0.5)
})

test('승률: 플랍과 턴의 올인은 남은 모든 경우를 느린 구현으로 하나하나 센 값과 똑같다', () => {
  const scenes = [
    [['Ah Kh', '9s 9d'], '9h 5h 2c'], [['As Kd', 'Ac Ks', '7h 6h'], 'Ad Kh 5h'], [['Qs Js', '2c 2d', 'Ah Td'], 'Ts 9s 2h'], [['8c 7c', '8d 7d'], '6c 5d Qh Qc'],
  ]
  for (const [hands, text] of scenes) {
    const held = hands.map(parseAll), board = parseAll(text), known = new Set([...held.flat(), ...board])
    const deck = freshDeck().filter((c) => !known.has(c)), share = held.map(() => 0)
    let boards = 0
    const count = (full) => {
      const ranks = held.map((h) => rankBest([...h, ...full]))
      const best = ranks.reduce((a, b) => (compare(a, b) >= 0 ? a : b)), top = ranks.filter((r) => compare(r, best) === 0).length
      ranks.forEach((r, i) => { if (compare(r, best) === 0) share[i] += 1 / top })
      boards++
    }
    for (let i = 0; i < deck.length; i++) {
      if (board.length === 4) count([...board, deck[i]])
      else for (let j = 0; j < i; j++) count([...board, deck[i], deck[j]])
    }
    equityOf(held, board).forEach((x, i) => assert.ok(Math.abs(x - share[i] / boards) < 1e-9, `${hands[i]} (${text}): ${x} ↔ ${share[i] / boards}`))
  }
})

test('속도: 일곱 장 판정이 초당 30만 번을 넉넉히 넘는다', () => {
  const rng = mulberry32(3)
  const hands = Array.from({ length: 60000 }, () => shuffle(freshDeck(), rng).slice(0, 7))
  for (const h of hands) evaluate(h)
  const t = performance.now()
  let x = 0
  for (const h of hands) x ^= evaluate(h).score
  const perSec = (hands.length / (performance.now() - t)) * 1000
  assert.ok(perSec > 300000, `초당 ${Math.round(perSec)}번 (${x})`)
})
