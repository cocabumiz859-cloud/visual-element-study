/**
 * 족보 판정기.
 *
 * 무늬마다 13비트 마스크(그 무늬로 가진 숫자들)를 만들어 비트 연산과 작은 표만으로 판정한다.
 * 점수는 정수 하나로 묶는다:  족보(4비트) | 숫자 다섯 개(4비트씩, 중요한 것부터)
 * 그래서 점수가 크면 이기고, 같으면 정확히 비긴 것이다.
 *
 *   evaluate(cards)            점수 + 보여 줄 다섯 장 + 한국어 이름
 *   scoreOf(cards)             점수만 (빠름)
 *   tellApart(evals)           쇼다운에서 설명이 똑같아 보이는 패들에 승부를 가른 키커까지 적어 준다
 *   describe(hole, board)      HUD 용. 두 장부터 동작
 *   equity(hole, board, n, …)  모르는 상대 n 명과 겨룰 때의 승률 0..1
 *   equityOf(hands, board, …)  패를 모두 아는 사람끼리의 승률 (올인 공개용)
 */
import { rankOf, suitOf, RANK_CODES } from './cards.js'

export const HAND_NAMES = [
  '하이 카드', '원 페어', '투 페어', '트리플', '스트레이트',
  '플러시', '풀 하우스', '포카드', '스트레이트 플러시', '로열 플러시',
]
export const RANK_WORDS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', '잭', '퀸', '킹', '에이스']
export const SUIT_WORDS = ['스페이드', '하트', '다이아몬드', '클럽']

const ROYAL = 9, STRAIGHT_FLUSH = 8, QUADS = 7, FULL_HOUSE = 6, FLUSH = 5
const STRAIGHT = 4, TRIPS = 3, TWO_PAIR = 2, PAIR = 1

// ── 미리 만들어 두는 표 (13비트 마스크 → 값) ─────────────────────────────
export const COUNT = new Uint8Array(8192)   // 켜진 비트 수
export const RUN = new Uint8Array(8192)     // 스트레이트의 가장 높은 숫자 (없으면 0, 휠은 3 = '5')
const HIGH = new Uint8Array(8192)    // 가장 높은 숫자 (빈 마스크는 0)
const TOP5 = new Int32Array(8192)    // 높은 숫자 다섯 개를 4비트씩 묶은 값
for (let m = 1; m < 8192; m++) {
  COUNT[m] = COUNT[m >> 1] + (m & 1)
  HIGH[m] = 31 - Math.clz32(m)
  for (let hi = 12; hi >= 4; hi--) {
    if (((m >> (hi - 4)) & 31) === 31) { RUN[m] = hi; break }
  }
  if (!RUN[m] && (m & 0x100f) === 0x100f) RUN[m] = 3 // A-2-3-4-5
  let packed = 0
  for (let r = 12, n = 0; r >= 0 && n < 5; r--) if (m & (1 << r)) packed |= r << (16 - 4 * n++)
  TOP5[m] = packed
}

// 카드 → 두 정수로 나눠 담은 마스크. LO = 스페이드|하트<<13, HI = 다이아|클럽<<13
export const LO = new Int32Array(52)
export const HI = new Int32Array(52)
for (let c = 0; c < 52; c++) {
  const bit = 1 << (c >> 2)
  const s = c & 3
  if (s === 0) LO[c] = bit
  else if (s === 1) LO[c] = bit << 13
  else if (s === 2) HI[c] = bit
  else HI[c] = bit << 13
}

/** 마스크로 바로 점수를 낸다. 몬테카를로 안쪽 고리용. */
export function scoreMask(lo, hi) {
  const s = lo & 8191, h = lo >>> 13, d = hi & 8191, c = hi >>> 13
  const suited = COUNT[s] > 4 ? s : COUNT[h] > 4 ? h : COUNT[d] > 4 ? d : COUNT[c] > 4 ? c : 0
  if (suited) {
    const run = RUN[suited]
    if (run) return ((run === 12 ? ROYAL : STRAIGHT_FLUSH) << 20) | (run << 16)
  }
  const both1 = s & h, any1 = s | h, both2 = d & c, any2 = d | c
  const any = any1 | any2
  const four = both1 & both2
  if (four) {
    const q = HIGH[four]
    return (QUADS << 20) | (q << 16) | (HIGH[any & ~(1 << q)] << 12)
  }
  const three = (both1 & any2) | (both2 & any1)          // 세 장 이상
  const two = both1 | both2 | (any1 & any2)              // 두 장 이상
  if (three) {
    const t = HIGH[three]
    const rest = two & ~(1 << t)
    if (rest) return (FULL_HOUSE << 20) | (t << 16) | (HIGH[rest] << 12)
  }
  if (suited) return (FLUSH << 20) | TOP5[suited]
  const run = RUN[any]
  if (run) return (STRAIGHT << 20) | (run << 16)
  if (three) {
    const t = HIGH[three]
    return (TRIPS << 20) | (t << 16) | ((TOP5[any & ~(1 << t)] >> 12) << 8)
  }
  if (two) {
    const p = HIGH[two]
    const rest = two & ~(1 << p)
    if (rest) {
      const q = HIGH[rest]
      return (TWO_PAIR << 20) | (p << 16) | (q << 12) | (HIGH[any & ~(1 << p) & ~(1 << q)] << 8)
    }
    return (PAIR << 20) | (p << 16) | ((TOP5[any & ~(1 << p)] >> 8) << 4)
  }
  return TOP5[any]
}

/** 카드 5~7장의 점수. 클수록 강하고, 같으면 비긴다. */
export function scoreOf(cards) {
  let lo = 0, hi = 0
  for (let i = 0; i < cards.length; i++) { lo |= LO[cards[i]]; hi |= HI[cards[i]] }
  return scoreMask(lo, hi)
}

// ── 보여 줄 다섯 장과 설명 ────────────────────────────────────────────────
const nib = (score, i) => (score >> (16 - 4 * i)) & 15   // 점수에 담긴 i 번째 숫자

/** rank 인 카드를 받은 순서대로 최대 n 장 옮겨 담는다. */
function take(out, cards, rank, n, suit = -1) {
  for (let i = 0; i < cards.length && n > 0; i++) {
    const c = cards[i]
    if (c >> 2 === rank && (suit < 0 || (c & 3) === suit)) { out.push(c); n-- }
  }
}

function flushSuit(cards) {
  const n = [0, 0, 0, 0]
  for (const c of cards) if (++n[c & 3] === 5) return c & 3
  return -1
}

/** 화면에 늘어놓을 순서: 완성된 족보가 먼저, 키커가 나중. 같은 값이면 먼저 받은 카드(내 패)를 쓴다. */
function bestCards(cards, score, cat, suit) {
  const out = []
  if (cat === STRAIGHT || cat >= STRAIGHT_FLUSH) {
    const top = nib(score, 0)
    for (let i = 0; i < 5; i++) take(out, cards, top - i < 0 ? 12 : top - i, 1, cat === STRAIGHT ? -1 : suit)
  } else if (cat === QUADS) {
    take(out, cards, nib(score, 0), 4)
    if (cards.length > 4) take(out, cards, nib(score, 1), 1)
  } else if (cat === FULL_HOUSE) {
    take(out, cards, nib(score, 0), 3)
    take(out, cards, nib(score, 1), 2)
  } else if (cat === FLUSH) {
    for (let i = 0; i < 5; i++) take(out, cards, nib(score, i), 1, suit)
  } else {
    const groups = cat === TRIPS ? [3, 1, 1] : cat === TWO_PAIR ? [2, 2, 1] : cat === PAIR ? [2, 1, 1, 1] : [1, 1, 1, 1, 1]
    let left = cards.length
    for (let i = 0; i < groups.length && left > 0; i++) {   // 다섯 장이 안 되면 있는 만큼만
      take(out, cards, nib(score, i), groups[i])
      left -= groups[i]
    }
  }
  return out
}

/** more = 승부를 가른 키커가 뒤쪽에 있을 때 몇 장이나 더 적을 것인가 */
function detailOf(score, cat, suit, n, more = 0) {
  const w = (i) => RANK_WORDS[nib(score, i)]
  const run = (i) => Array.from({ length: more + 1 }, (_, k) => w(i + k)).join('·')
  const kicker = (i, used) => (n > used ? `, ${run(i)} 키커` : '')
  switch (cat) {
    case ROYAL: return `${SUIT_WORDS[suit]} 로열 플러시`
    case STRAIGHT_FLUSH: return `${w(0)} 하이 스트레이트 플러시`
    case QUADS: return `${w(0)} 포카드${kicker(1, 4)}`
    case FULL_HOUSE: return `${w(0)} 풀 하우스, ${w(1)} 페어`
    case FLUSH: return `${run(0)} 하이 플러시`
    case STRAIGHT: return `${w(0)} 하이 스트레이트`
    case TRIPS: return `${w(0)} 트리플${kicker(1, 3)}`
    case TWO_PAIR: return `${w(0)}·${w(1)} 투 페어${kicker(2, 4)}`
    case PAIR: return `${w(0)} 원 페어${kicker(1, 2)}`
    default: return `${w(0)} 하이${kicker(1, 1)}`
  }
}

/**
 * 카드 5~7장을 판정한다. (5장이 안 되어도 던지지 않고 있는 만큼 판정한다.)
 * @returns {{score:number, cat:number, best:number[], name:string, detail:string}}
 */
export function evaluate(cards) {
  const score = scoreOf(cards)
  const cat = score >> 20
  const suit = cat === FLUSH || cat >= STRAIGHT_FLUSH ? flushSuit(cards) : -1
  return {
    score,
    cat,
    best: bestCards(cards, score, cat, suit),
    name: HAND_NAMES[cat],
    detail: detailOf(score, cat, suit, cards.length),
  }
}

// 설명에 처음부터 적히는 숫자의 개수 (하이 카드·원 페어·트리플은 첫 키커까지)
const SHOWN = { 0: 2, [PAIR]: 2, [TRIPS]: 2, [FLUSH]: 1 }

/**
 * '10 원 페어, 에이스 키커' 끼리 겨뤘는데 한쪽이 이기면 보는 사람은 어리둥절하다.
 * 그런 패들끼리는 갈린 자리까지 적는다:  '10 원 페어, 에이스·킹 키커'  대  '10 원 페어, 에이스·잭 키커'
 * @template {{score:number, cat:number, detail:string}} E
 * @param {E[]} evals 쇼다운에 나온 패들 (일곱 장짜리)
 * @returns {E[]} 같은 순서. detail 만 필요한 만큼 길어진 사본
 */
export function tellApart(evals) {
  return evals.map((e) => {
    const shown = SHOWN[e.cat]
    if (!shown) return e
    let more = 0
    for (const o of evals) {
      if (o.cat !== e.cat || o.score === e.score) continue
      let i = 0
      while (nib(o.score, i) === nib(e.score, i)) i++         // 처음으로 갈리는 자리
      more = Math.max(more, i + 1 - shown)
    }
    return more ? { ...e, detail: detailOf(e.score, e.cat, -1, 7, more) } : e
  })
}

/** 한 장만 더 오면 되는 큰 족보. 바닥만으로 되는 것은 세지 않는다. */
function drawsOf(hole, board, cat) {
  const found = new Map()
  if (board.length < 3 || board.length > 4) return []
  let bl = 0, bh = 0, used = 0
  for (const c of board) { bl |= LO[c]; bh |= HI[c] }
  let ml = bl, mh = bh
  for (const c of hole) { ml |= LO[c]; mh |= HI[c] }
  for (let c = 0; c < 52; c++) {
    if ((ml & LO[c]) | (mh & HI[c])) continue
    const mine = scoreMask(ml | LO[c], mh | HI[c])
    const next = mine >> 20
    if (next < STRAIGHT || next <= cat || mine === scoreMask(bl | LO[c], bh | HI[c])) continue
    const key = Math.min(next, STRAIGHT_FLUSH)
    found.set(key, (found.get(key) || 0) + 1)
    used++
  }
  return used ? [...found].sort((a, b) => b[0] - a[0]).map(([k, outs]) => ({ cat: k, name: HAND_NAMES[k], outs })) : []
}

const short = (r) => (r === 8 ? '10' : RANK_CODES[r])

/**
 * HUD 에 띄울 '지금 내 패'. 두 장(프리플랍)부터 일곱 장까지.
 * @returns {{cat:number, name:string, detail:string, best:number[], draws:{cat,name,outs}[], draw:string}}
 *   cat 은 프리플랍이면 -1. draw 는 '한 장이면 플러시' 같은 문구이고 없으면 ''.
 */
export function describe(hole, board = []) {
  const cards = [...hole, ...board]
  if (cards.length < 2) return { cat: -1, name: '', detail: '', best: cards, draws: [], draw: '' }
  if (cards.length === 2) {
    const [a, b] = rankOf(cards[0]) >= rankOf(cards[1]) ? cards : [cards[1], cards[0]]
    const pair = rankOf(a) === rankOf(b), suited = suitOf(a) === suitOf(b)
    return {
      cat: -1,
      name: pair ? `포켓 ${RANK_WORDS[rankOf(a)]}` : `${short(rankOf(a))}-${short(rankOf(b))} ${suited ? '수딧' : '오프수트'}`,
      detail: pair ? '같은 숫자 두 장' : suited ? '같은 무늬 두 장' : '무늬가 다른 두 장',
      best: [a, b],
      draws: [],
      draw: '',
    }
  }
  const { cat, name, detail, best } = evaluate(cards)
  const draws = drawsOf(hole, board, cat)
  // 플러시·스트레이트를 먼저 알려 주고, 그게 없을 때만 풀 하우스 이상을 귀띔한다.
  const pick = [STRAIGHT_FLUSH, FLUSH, STRAIGHT].filter((k) => draws.some((d) => d.cat === k))
  const names = pick.length > 1 && pick[0] === STRAIGHT_FLUSH ? pick.slice(1) : pick
  const words = names.length ? names : draws.filter((d) => d.cat === FULL_HOUSE).map((d) => d.cat)
  const draw = words.length ? `한 장이면 ${words.slice(0, 2).map((k) => HAND_NAMES[k]).join('나 ')}` : ''
  return { cat, name, detail, best, draws, draw }
}

// ── 승률 ─────────────────────────────────────────────────────────────────
const deckBuf = new Uint8Array(52)

function remaining(known) {
  let lo = 0, hi = 0, n = 0
  for (const c of known) { lo |= LO[c]; hi |= HI[c] }
  for (let c = 0; c < 52; c++) if (!((lo & LO[c]) | (hi & HI[c]))) deckBuf[n++] = c
  return n
}

/**
 * 아무 패나 들고 있을 수 있는 상대 nOpponents 명과 끝까지 갔을 때 내 몫(0..1). 비기면 나눈 몫으로 센다.
 */
export function equity(hole, board = [], nOpponents = 1, iterations = 1000, rng = Math.random) {
  let bl = 0, bh = 0
  for (const c of board) { bl |= LO[c]; bh |= HI[c] }
  const n = remaining([...hole, ...board])
  const toCome = 5 - board.length
  const hl = LO[hole[0]] | LO[hole[1]], hh = HI[hole[0]] | HI[hole[1]]
  if (nOpponents < 1) return 1

  if (toCome === 0 && nOpponents === 1) {               // 리버 1:1 은 990 가지를 다 센다
    const mine = scoreMask(bl | hl, bh | hh)
    let won = 0, all = 0
    for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
      const a = deckBuf[i], b = deckBuf[j]
      const s = scoreMask(bl | LO[a] | LO[b], bh | HI[a] | HI[b])
      won += mine > s ? 1 : mine === s ? 0.5 : 0
      all++
    }
    return won / all
  }

  let total = 0
  for (let it = 0; it < iterations; it++) {
    let left = n, lo = bl, hi = bh
    for (let k = 0; k < toCome; k++) {
      const j = (rng() * left--) | 0
      const c = deckBuf[j]
      deckBuf[j] = deckBuf[left]; deckBuf[left] = c
      lo |= LO[c]; hi |= HI[c]
    }
    const mine = scoreMask(lo | hl, hi | hh)
    let ties = 1
    for (let o = 0; o < nOpponents; o++) {
      let j = (rng() * left--) | 0
      const a = deckBuf[j]
      deckBuf[j] = deckBuf[left]; deckBuf[left] = a
      j = (rng() * left--) | 0
      const b = deckBuf[j]
      deckBuf[j] = deckBuf[left]; deckBuf[left] = b
      const s = scoreMask(lo | LO[a] | LO[b], hi | HI[a] | HI[b])
      if (s > mine) { ties = 0; break }
      if (s === mine) ties++
    }
    if (ties) total += 1 / ties
  }
  return total / iterations
}

/**
 * 서로의 패를 다 아는 사람끼리의 승률. 남은 카드가 두 장 이하면 모든 경우를 세고, 더 많으면 뽑아 본다.
 * @param {number[][]} hands
 * @returns {number[]} hands 와 같은 순서, 합은 1
 */
export function equityOf(hands, board = [], iterations = 12000, rng = Math.random) {
  let bl = 0, bh = 0
  for (const c of board) { bl |= LO[c]; bh |= HI[c] }
  const n = remaining([...board, ...hands.flat()])
  const k = hands.length
  const hl = hands.map((h) => LO[h[0]] | LO[h[1]]), hh = hands.map((h) => HI[h[0]] | HI[h[1]])
  const share = new Array(k).fill(0)
  const s = new Int32Array(k)
  let total = 0
  const run = (lo, hi) => {
    let best = -1, ties = 0
    for (let i = 0; i < k; i++) {
      s[i] = scoreMask(lo | hl[i], hi | hh[i])
      if (s[i] > best) { best = s[i]; ties = 1 } else if (s[i] === best) ties++
    }
    for (let i = 0; i < k; i++) if (s[i] === best) share[i] += 1 / ties
    total++
  }
  const toCome = 5 - board.length
  if (toCome <= 0) run(bl, bh)
  else if (toCome === 1) for (let i = 0; i < n; i++) run(bl | LO[deckBuf[i]], bh | HI[deckBuf[i]])
  else if (toCome === 2) {
    for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
      run(bl | LO[deckBuf[i]] | LO[deckBuf[j]], bh | HI[deckBuf[i]] | HI[deckBuf[j]])
    }
  } else {
    for (let it = 0; it < iterations; it++) {
      let left = n, lo = bl, hi = bh
      for (let q = 0; q < toCome; q++) {
        const j = (rng() * left--) | 0
        const c = deckBuf[j]
        deckBuf[j] = deckBuf[left]; deckBuf[left] = c
        lo |= LO[c]; hi |= HI[c]
      }
      run(lo, hi)
    }
  }
  return share.map((v) => v / total)
}
