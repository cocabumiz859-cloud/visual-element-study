import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { LINES, CATEGORIES, NARRATION, pick } from '../src/game/lines.js'
import { mulberry32 } from '../src/game/cards.js'
import { glyphsIn } from './support/woff2.js'

const WHO = ['yangban', 'gaksi', 'beom']
const every = (fn) => { for (const who of WHO) for (const cat of CATEGORIES) for (const line of LINES[who][cat]) fn(line, who, cat) }

test('인물마다 스무 가지 상황, 상황마다 다섯 줄 이상', () => {
  assert.equal(CATEGORIES.length, 20)
  assert.deepEqual(Object.keys(LINES).sort(), [...WHO].sort())
  for (const who of WHO) {
    assert.deepEqual(Object.keys(LINES[who]).sort(), [...CATEGORIES].sort())
    for (const cat of CATEGORIES) assert.ok(LINES[who][cat].length >= 5, `${who}/${cat}`)
  }
})

test('한 줄은 28자 이하, 앞뒤 공백·이모지·로마자·겹말 없음', () => {
  const seen = new Map()
  every((line, who, cat) => {
    const at = `${who}/${cat}: ${line}`
    assert.ok([...line].length <= 28, `${[...line].length}자 ${at}`)
    assert.ok([...line].length >= 5, at)
    assert.equal(line, line.trim(), at)
    assert.match(line, /^[가-힣 ,.!?…]+$/, at)
    assert.ok(!/ {2}/.test(line), at)
    assert.ok(!seen.has(line), `겹치는 말 ${at} ↔ ${seen.get(line)}`)
    seen.set(line, at)
  })
})

test('말투가 섞이지 않는다', () => {
  // 각시는 언제나 높임말, 범 영감과 허생원은 해요체를 쓰지 않는다
  every((line, who, cat) => {
    const at = `${who}/${cat}: ${line}`
    if (who !== 'gaksi') assert.ok(!/(니다|[어아해예에네군서지까나데고든]요)[.!?…]/.test(line), at)     // '도리요' 처럼 '이오' 가 준 말은 괜찮다
    if (who === 'gaksi') assert.ok(!/(소|구려|리다|일세|구먼|하게|겠네|시오)[.!?]/.test(line), at)
    if (who === 'yangban') assert.ok(!/(일세|구먼|하세|겠네)[.!?]/.test(line), at)
    if (who === 'beom') assert.ok(!/(겠소|이오|구려|리다|시오)[.!?]/.test(line), at)
  })
  let roars = 0, total = 0
  for (const cat of CATEGORIES) for (const line of LINES.beom[cat]) { total++; if (line.includes('어흥')) roars++ }
  assert.ok(roars >= 2 && roars / total < 0.06, `어흥은 아껴서: ${roars}/${total}`)
})

test('띄어쓰기: 한 낱말로 굳은 말은 붙여 쓴다', () => {
  // 사전에 한 낱말로 올라 있는 말들. 처음 원고에서 틀렸던 것과 틀리기 쉬운 것.
  const split = /그것 참|한 술 더|한 입에|한 턱|한 번 더(?=[가-힣])|이 놈|제 법(?= )|첫 닭|손 님|거저 먹|노자 돈/
  every((line, who, cat) => assert.ok(!split.test(line), `${who}/${cat}: ${line}`))
})

test('pick: 바로 되풀이하지 않고, 한 바퀴를 다 돌아야 같은 말이 다시 나온다', () => {
  const rng = mulberry32(3)
  for (const who of WHO) for (const cat of CATEGORIES) {
    if (['bet', 'raise', 'bluff'].includes(cat)) continue          // 이 셋은 일부러 섞인다 (아래 시험)
    const pool = LINES[who][cat]
    let last = ''
    for (let round = 0; round < 12; round++) {
      const said = pool.map(() => { const line = pick(who, cat, rng); assert.ok(pool.includes(line)); assert.notEqual(line, last); last = line; return line })
      assert.equal(new Set(said).size, pool.length)
    }
  }
  assert.ok(LINES.beom.call.includes(pick({ id: 'beom' }, 'call', rng)))
  for (const bad of [['nobody', 'bet'], ['beom', 'nothing'], [undefined, 'bet'], ['beom', undefined], ['toString', 'bet'], ['beom', 'constructor']]) assert.equal(pick(...bad, rng), '')
  assert.ok(pick('gaksi', 'greet'))
})

test('말도 낌새: 허풍일 때 열에 일곱, 진짜일 때 열에 하나쯤 으스대는 말이 나온다', () => {
  const rng = mulberry32(9)
  for (const who of WHO) {
    const boasts = (cat) => {
      let n = 0, last = ''
      for (let i = 0; i < 4000; i++) {
        const line = pick(who, cat, rng)
        assert.ok(line && line !== last, `${who}/${cat}: ${line}`)
        last = line
        const boast = LINES[who].bluff.includes(line)
        assert.ok(boast || LINES[who][cat === 'bluff' ? 'bet' : cat].includes(line))
        n += boast
      }
      return n / 4000
    }
    const slip = boasts('bluff'), bet = boasts('bet'), raise = boasts('raise')
    assert.ok(slip > 0.65 && slip < 0.75, `${who} ${slip}`)
    for (const echo of [bet, raise]) assert.ok(echo > 0.09 && echo < 0.15, `${who} ${echo}`)
  }
})

test('이야기꾼의 말', () => {
  assert.equal(NARRATION.level.length, 5)
  for (const k of ['dawnWon', 'dawnLost', 'cleared', 'busted']) assert.ok(NARRATION[k].length > 10)
})

test('화면 글꼴에 대사의 글자가 빠짐없이 들어 있다 (빠지면 pipeline/ui_assets.py fonts 를 다시 돌릴 것)', (t) => {
  const font = (name) => new URL(`../assets/${name}.woff2`, import.meta.url)
  const spoken = { font_heo: Object.values(LINES.yangban), font_gaksi: Object.values(LINES.gaksi), font_beom: Object.values(LINES.beom), font_body: Object.values(NARRATION) }
  if (!Object.keys(spoken).every((name) => existsSync(font(name)))) return t.skip('글꼴이 아직 없다')
  for (const [name, lines] of Object.entries(spoken)) {
    const has = glyphsIn(readFileSync(font(name)))
    const missing = [...new Set(lines.flat().join(''))].filter((c) => !has.has(c.codePointAt(0)))
    assert.equal(missing.join(''), '', `${name}.woff2 에 없는 글자`)
  }
})
