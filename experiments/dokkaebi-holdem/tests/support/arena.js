/**
 * 모의 대국장: 도깨비 셋과 '나그네 역할의 봇' 을 하룻밤씩 붙여 보고 버릇과 승률을 잰다.
 * 시험(ai.test.js)과 조율 도구(../selfplay.js)가 함께 쓴다.
 */
import { Night, LEVELS } from '../../src/game/holdem.js'
import { decide, PERSONAS } from '../../src/game/ai.js'
import { equity } from '../../src/game/evaluator.js'
import { mulberry32 } from '../../src/game/cards.js'

export const SEATS = [
  { id: 'me', name: '나그네', human: true, stack: 2000 },
  { id: 'yangban', name: '허생원', stack: 2000 },
  { id: 'gaksi', name: '연화 각시', stack: 2000 },
  { id: 'beom', name: '범 영감', stack: 2000 },
]

/** 버릇 없는 정석: 홀덤을 좀 아는 사람의 대역 */
export const SOLID = {
  id: 'solid', name: '정석',
  open: [0.12, 0.46, 0.42, 0.27], limp: [0, 0.05, 0, 0], openSize: [2.4, 3],
  reraise: 0.075, reraiseBluff: 0.03, coldCall: 0.01, shove: 0.05, short: 11,
  push: 0.02, bluff: 0, sticky: 0, smallBet: 0, trap: 0.15, checkRaise: 0.3, wild: 0,
  sizes: [0.45, 0.65, 0.9], over: null, rooster: 0, dare: 1, sober: 0, faith: 1, heed: 1, learns: 1, nerve: 1, guard: 1, mood: 0.05,
  pace: [1000, 1000], honesty: 0.5, falseTell: 0.5,
}

/** 소심한 초보: 좋은 패만 들고 들어가 대체로 받기만 한다. 아주 좋을 때만 올린다. */
function tightPassive(v, rng) {
  const L = v.legal
  const e = equity(v.hole, v.board, v.nOpponents, 160, rng)
  const even = 1 / (v.nOpponents + 1)
  const need = L.toCall / (v.winnable + L.toCall)
  if (v.street === 'preflop') {
    const short = L.stack < v.bb * 6
    if (e > even * (short ? 1.25 : 1.6) && L.canRaise && rng() < (short ? 0.9 : 0.6)) {
      return short ? { kind: 'allin' } : { kind: 'raise', to: L.currentBet + Math.round((L.pot * 0.8) / 10) * 10 }
    }
    if (L.canCheck) return { kind: 'check' }
    return e > Math.max(even * 1.1, need + (L.toCall > v.bb * 2 ? 0.1 : 0.03)) ? { kind: 'call' } : { kind: 'fold' }
  }
  if (e > 0.82 && L.canRaise && rng() < 0.7) return { kind: 'raise', to: L.currentBet + Math.round((L.pot * 0.6) / 10) * 10 }
  if (L.canCheck) return { kind: 'check' }
  return e > need + 0.12 ? { kind: 'call' } : { kind: 'fold' }
}

/**
 * 정석 + 탈 읽기. 이번 판에 본 낌새를 모두 모아 베이즈로 반영한다.
 * sign = 눈에 보이는 낌새, truth = 그 낌새가 뜻하는 패의 백분위, hit/miss = 참/거짓일 때 낌새가 보일 확률
 */
export const SIGNS = {
  yangban: { sign: (t) => t.pose > 0.5 && t.flame > 0.45, truth: (q) => q > 0.42, hit: 0.77, miss: 0.15 },  // 웃으며 피어오르면 허풍
  gaksi: { sign: (t) => t.flame < -0.6, truth: (q) => q < 0.16, hit: 0.77, miss: 0.1 },                     // 불꽃이 멎으면 진짜
  beom: { sign: (t) => t.flame < -0.45, truth: (q) => q > 0.6, hit: 0.77, miss: 0.14 },                     // 불이 까물거리면 빈손
}
function reader(v, rng, tells, samples) {
  const hunch = (seat, q) => {
    const id = SEATS[seat].id, s = SIGNS[id]
    let odds = 1
    for (const t of s ? tells[seat] ?? [] : []) {
      if (id === 'yangban' && !t.bold) continue                  // 허생원의 낌새는 걸었을 때만 뜻이 있다
      const like = s.truth(q) ? s.hit : s.miss
      const p = s.sign(t) ? like : 1 - like
      odds *= t.street === v.street ? p : Math.sqrt(p)           // 지난 거리의 낌새는 반쯤만 믿는다
    }
    return odds
  }
  return decide(v, SOLID, rng, { samples, hunch }).action
}

export const GUESTS = {
  tight: (v, rng) => tightPassive(v, rng),
  solid: (v, rng, _, samples) => decide(v, SOLID, rng, { samples }).action,
  reader,
  // 남의 패를 다 보는 사람: 판단 엔진이 정보를 제대로 돈으로 바꾸는지 보는 상한선
  oracle: (v, rng, _, samples, night) => decide(v, SOLID, rng, {
    samples, hunch: (seat, q, a, b) => (night.hand.hole[seat].includes(a) && night.hand.hole[seat].includes(b) ? 1 : 0),
  }).action,
  // 잔꾀 하나로 이길 수 있으면 안 된다
  shover: () => ({ kind: 'allin' }),
  bully: (v) => ({ kind: 'raise', to: v.legal.currentBet + v.legal.pot }),
  station: () => ({ kind: 'call' }),
  nit: (v, rng) => (equity(v.hole, v.board, 1, 120, rng) > (v.street === 'preflop' ? 0.64 : 0.8) ? { kind: 'allin' } : { kind: 'check' }),
  sleeper: () => ({ kind: 'check' }),
  yangban: (v, rng, _, samples) => decide(v, 'yangban', rng, { samples }).action,
  gaksi: (v, rng, _, samples) => decide(v, 'gaksi', rng, { samples }).action,
  beom: (v, rng, _, samples) => decide(v, 'beom', rng, { samples }).action,
}

const blank = () => ({
  hands: 0, vpip: 0, pfr: 0, bets: 0, calls: 0, folds: 0, checks: 0, flops: 0, showdowns: 0, wonSd: 0,
  allins: 0, bluffs: 0, bold: 0, over: 0, checkRaise: 0, won: 0, first: 0,
  truth: 0, sign: 0, both: 0, n: 0, ms: 0, slow: 0, think: 0,
})

/** 여러 밤을 치르고 자리별 통계를 모은다. onDecision 으로 판단 하나하나를 들여다볼 수 있다. */
export function runArena({ nights = 200, guest = 'solid', seed = 1, samples = 140, onDecision, onEvent } = {}) {
  const stats = SEATS.map(blank)
  const total = { nights: 0, won: 0, hands: 0, reasons: {}, lengths: {}, decisions: 0 }
  const play = GUESTS[guest]
  for (let g = 0; g < nights; g++) {
    const rng = mulberry32(seed * 100003 + g)
    const night = new Night({ seats: SEATS, levels: LEVELS, handsPerLevel: 3, rng: mulberry32(seed * 7 + g * 13 + 5), samples: 200 })
    const it = night.run()
    let tells = {}, sawFlop = false, vp = new Set(), pf = new Set(), checked = new Set(), live = new Set()
    let reply
    for (;;) {
      const { value: e, done } = it.next(reply)
      if (done) break
      reply = undefined
      onEvent?.(e, night)
      if (e.type === 'handStart') {
        tells = {}; sawFlop = false; vp = new Set(); pf = new Set(); live = new Set(e.active)
        for (const s of e.active) stats[s].hands++
        total.hands++
      } else if (e.type === 'turn') {
        const v = night.view(e.seat)
        const st = stats[e.seat]
        if (e.seat === 0) reply = play(v, rng, tells, samples, night)
        else {
          const id = SEATS[e.seat].id
          const t0 = performance.now()
          const d = decide(v, id, rng, { samples })
          const ms = performance.now() - t0
          st.ms += ms; st.slow = Math.max(st.slow, ms); st.think += d.think; st.n++
          ;(tells[e.seat] ??= []).push({ ...d.tell, street: v.street, bold: d.action.kind === 'raise' || d.action.kind === 'allin' })
          reply = d.action
          const truth = id === 'yangban' ? d.tell.bluff : id === 'gaksi' ? d.tell.strength > 0.78 : d.tell.strength < 0.42
          const sign = id === 'yangban' ? d.tell.pose > 0.5 && d.tell.flame > 0.45 : id === 'gaksi' ? d.tell.flame < -0.6 : d.tell.flame < -0.45
          if (d.action.kind !== 'fold') {               // 접는 순간의 낌새는 볼 일이 없다
            st.truth += truth; st.sign += sign; st.both += truth && sign
          }
          const bold = d.action.kind === 'raise' || d.action.kind === 'allin'
          st.bold += bold; st.bluffs += bold && d.tell.bluff
          onDecision?.(v, d, id)
        }
        total.decisions++
      } else if (e.type === 'street') {
        if (e.name === 'flop') for (const s of live) stats[s].flops++
        sawFlop = true; checked = new Set()
      } else if (e.type === 'action') {
        const st = stats[e.seat]
        if (e.kind === 'fold') { st.folds++; live.delete(e.seat) }
        if (e.kind === 'check') { st.checks++; checked.add(e.seat) }
        if (e.kind === 'call') st.calls++
        if (e.kind === 'bet' || e.kind === 'raise') {
          st.bets++
          if (sawFlop && e.amount > (e.pot - e.amount) * 1.15) st.over++
          if (sawFlop && checked.has(e.seat)) st.checkRaise++
        }
        if (e.allIn) st.allins++
        if (!sawFlop && (e.kind === 'call' || e.kind === 'raise')) vp.add(e.seat)
        if (!sawFlop && e.kind === 'raise') pf.add(e.seat)
      } else if (e.type === 'showdown') {
        for (const s of e.order) stats[s].showdowns++
      } else if (e.type === 'award') {
        if (!e.byFold && e.potIndex === 0) for (const w of e.winners) stats[w.seat].wonSd++
      } else if (e.type === 'handEnd') {
        for (const s of vp) stats[s].vpip++
        for (const s of pf) stats[s].pfr++
        e.deltas.forEach((d, s) => { if (d > 0) stats[s].won++ })
      } else if (e.type === 'nightEnd') {
        total.nights++
        total.won += e.won
        total.reasons[e.reason] = (total.reasons[e.reason] || 0) + 1
        stats[e.ranking[0]].first++
        total.lengths[night.hand.no] = (total.lengths[night.hand.no] || 0) + 1
      }
    }
  }
  return { total, stats }
}

const pct = (a, b) => (b ? (100 * a) / b : 0)
/** 보기 좋은 표 */
export function report({ total, stats }) {
  const lines = []
  const f = (x, d = 0) => x.toFixed(d).padStart(6)
  lines.push(`밤 ${total.nights} · 판 ${total.hands} (평균 ${(total.hands / total.nights).toFixed(1)}판) · 나그네 승 ${pct(total.won, total.nights).toFixed(1)}% · 끝 ${JSON.stringify(total.reasons)}`)
  lines.push('길이 ' + Object.entries(total.lengths).map(([k, n]) => `${k}:${pct(n, total.nights).toFixed(0)}%`).join(' '))
  lines.push('          VPIP   PFR    AF  WTSD  W$SD  접기%  올인%  허풍%  과벳%  체크레이즈 1등%  낌새(정확/재현) 생각ms')
  stats.forEach((s, i) => {
    const acts = s.bets + s.calls + s.folds + s.checks
    lines.push([
      SEATS[i].id.padEnd(8), f(pct(s.vpip, s.hands)), f(pct(s.pfr, s.hands)), f(s.bets / Math.max(1, s.calls), 2),
      f(pct(s.showdowns, s.flops)), f(pct(s.wonSd, s.showdowns)), f(pct(s.folds, acts)), f(pct(s.allins, acts), 1),
      f(pct(s.bluffs, s.bold)), f(pct(s.over, s.bets), 1), f(pct(s.checkRaise, s.bets), 1), '   ', f(pct(s.first, total.nights), 1),
      '   ', f(pct(s.both, s.sign)), '/', f(pct(s.both, s.truth)), f(s.n ? s.think / s.n : 0),
    ].join(' '))
  })
  return lines.join('\n')
}

export { PERSONAS }
