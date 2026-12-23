/**
 * 카드와 난수.
 *
 * 카드 한 장은 0..51 정수다.
 *   숫자 rank = c >> 2   (0 = '2' … 8 = '10', 9 = J, 10 = Q, 11 = K, 12 = A)
 *   무늬 suit = c & 3    (0 = 스페이드, 1 = 하트, 2 = 다이아몬드, 3 = 클럽)
 *
 * 이 폴더의 모듈은 모두 DOM·three.js·Node 전용 API 를 쓰지 않는 순수 ES 모듈이다.
 */

export const RANK_CODES = '23456789TJQKA'
export const SUIT_CODES = 'shdc'
export const SUIT_MARKS = ['♠', '♥', '♦', '♣']

export const rankOf = (c) => c >> 2
export const suitOf = (c) => c & 3
export const cardOf = (rank, suit) => (rank << 2) | suit

/** 디버그·저장용 두 글자 표기: 51 → 'Ac', 32 → 'Ts' */
export const code = (c) => RANK_CODES[c >> 2] + SUIT_CODES[c & 3]

/** 화면용 표기: 48 → 'A♠', 33 → '10♥' */
export const label = (c) => (c >> 2 === 8 ? '10' : RANK_CODES[c >> 2]) + SUIT_MARKS[c & 3]

/** 'As', 'Td', '10d', 'A♠' → 정수. 읽을 수 없으면 -1 */
export function parse(text) {
  const s = String(text).trim()
  const suitChar = s.slice(-1)
  let suit = SUIT_CODES.indexOf(suitChar.toLowerCase())
  if (suit < 0) suit = SUIT_MARKS.indexOf(suitChar)
  const head = s.slice(0, -1).toUpperCase()
  const rank = head === '10' ? 8 : head.length === 1 ? RANK_CODES.indexOf(head) : -1
  return suit < 0 || rank < 0 ? -1 : cardOf(rank, suit)
}

/** 'As Kd 10h' → [48, 46, 33] */
export const parseAll = (text) => String(text).trim().split(/[\s,]+/).filter(Boolean).map(parse)

/** 씨앗이 같으면 언제나 같은 밤이 펼쳐지는 32비트 난수 [0,1) */
export function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 새 덱: 2♠ 2♥ 2♦ 2♣ 3♠ … A♣ */
export const freshDeck = () => Array.from({ length: 52 }, (_, i) => i)

/** 피셔–예이츠. 받은 배열을 제자리에서 섞고 그대로 돌려준다. */
export function shuffle(deck, rng = Math.random) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = deck[i]
    deck[i] = deck[j]
    deck[j] = t
  }
  return deck
}
