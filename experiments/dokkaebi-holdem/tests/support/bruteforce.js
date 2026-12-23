/**
 * 비교용 족보 판정기. 일부러 느리고 뻔하게, evaluator.js 와 전혀 다른 방법으로 짰다.
 * (비트 연산·표 없음. 일곱 장에서 다섯 장을 고르는 21 가지를 하나하나 세어 가장 센 것을 찾는다.)
 */

/** 다섯 장 → [족보, 숫자…] 사전식으로 비교할 수 있는 배열 */
export function rankFive(cards) {
  const ranks = cards.map((c) => Math.floor(c / 4)).sort((a, b) => b - a)
  const suits = cards.map((c) => c % 4)
  const count = new Map()
  for (const r of ranks) count.set(r, (count.get(r) ?? 0) + 1)
  // 많이 겹친 숫자 먼저, 같으면 큰 숫자 먼저
  const groups = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const shape = groups.map((g) => g[1]).join('')
  const order = groups.map((g) => g[0])
  const flush = suits.every((s) => s === suits[0])
  let straight = -1
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straight = ranks[0]
    else if (ranks.join() === '12,3,2,1,0') straight = 3
  }
  if (flush && straight === 12) return [9, 12]
  if (flush && straight >= 0) return [8, straight]
  if (shape === '41') return [7, ...order]
  if (shape === '32') return [6, ...order]
  if (flush) return [5, ...ranks]
  if (straight >= 0) return [4, straight]
  if (shape === '311') return [3, ...order]
  if (shape === '221') return [2, ...order]
  if (shape === '2111') return [1, ...order]
  return [0, ...ranks]
}

export function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? -1) - (b[i] ?? -1)
    if (d) return d
  }
  return 0
}

/** 5~7장 가운데 가장 센 다섯 장 */
export function rankBest(cards) {
  let best = null
  const pick = []
  const walk = (from) => {
    if (pick.length === 5) {
      const r = rankFive(pick)
      if (!best || compare(r, best) > 0) best = r
      return
    }
    for (let i = from; i <= cards.length - (5 - pick.length); i++) { pick.push(cards[i]); walk(i + 1); pick.pop() }
  }
  walk(0)
  return best
}
