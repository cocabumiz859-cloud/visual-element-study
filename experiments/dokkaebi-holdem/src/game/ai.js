/**
 * 도깨비의 머리.
 *
 *   const { action, think, tell } = decide(night.view(seat), 'gaksi', rng)
 *
 * 한 번의 판단은 이렇게 흐른다.
 *  1. 읽기 — 상대가 이번 판에 한 행동을 보고 '무엇을 들고 있을 법한지'(레인지)에 무게를 매긴다.
 *  2. 상상 — 그 레인지에서 패를 뽑고 남은 바닥을 깔아 보기를 수백 번 되풀이한다. (몬테카를로)
 *  3. 셈   — 같은 표본으로 접기·받기·여러 크기의 베팅이 남길 돈을 견준다. (팟 오즈, 접어 줄 확률, 뒤에 남은 돈)
 *  4. 성깔 — 도깨비마다 다른 버릇이 셈을 비튼다. 여기가 사람이 파고들 틈이다.
 *  5. 낌새 — 탈의 기울기와 도깨비불이 속내를 흘린다. 열에 여덟쯤은 참말이다.
 *
 * view 에는 그 자리에서 정당하게 알 수 있는 것만 들어 있다. (holdem.js 의 Night#view)
 */
import { LO, HI, COUNT, RUN, scoreMask } from './evaluator.js'
import { RANK_CODES } from './cards.js'

// ── 두 장 조합 1326 가지 ─────────────────────────────────────────────────
const COMBOS = 1326
const CA = new Uint8Array(COMBOS), CB = new Uint8Array(COMBOS)
const comboOf = (a, b) => (a > b ? (a * (a - 1)) / 2 + b : (b * (b - 1)) / 2 + a)
for (let a = 1; a < 52; a++) for (let b = 0; b < a; b++) { const i = comboOf(a, b); CA[i] = a; CB[i] = b }

/** 시작 패의 서열(좋은 것부터). 여럿이 겨룰 때의 승률에 '이어짐·같은 무늬·셋을 노리는 맛' 을 얹은 순서. */
const PLAY_ORDER = `
AA KK QQ JJ TT 99 88 AKs AQs KQs AJs 77 AKo ATs KJs QJs AQo 66 KTs A9s AJo QTs KQo JTs
A8s ATo KJo 55 A7s K9s A5s A6s KTo Q9s QJo A4s J9s K8s A9o T9s 44 A3s QTo K7s A8o A2s JTo Q8s
K6s K9o A7o J8s K5s T8s 33 98s A5o A6o Q9o K4s Q7s A4o K3s K8o Q6s J9o J7s K2s T9o 87s A3o T7s
Q5s 22 K7o 97s A2o Q4s Q8o K6o J6s Q3s J8o 76s J5s K5o 86s T6s T8o Q2s 96s 98o J4s K4o Q7o K3o
J3s Q6o 65s J7o T5s J2s 75s T4s T7o K2o 85s 95s Q5o 97o 54s T3s 87o Q4o 64s T2s J6o Q3o 74s 94s
84s J5o 93s T6o Q2o 53s 76o 96o J4o 86o 43s 92s 63s 83s J3o 73s T5o 82s 65o J2o 95o 52s 85o T4o
75o 42s 32s T3o 72s 62s 54o T2o 64o 94o 74o 84o 93o 53o 92o 43o 63o 73o 83o 82o 52o 42o 62o 72o
32o`
/** 올인 맞대결에서의 서열: 아무 패나 든 한 사람을 상대로 끝까지 갔을 때의 승률 순서. */
const DUEL_ORDER = `
AA KK QQ JJ TT 99 88 AKs 77 AQs AKo AJs ATs AQo KQs AJo 66 A9s ATo KJs KTs A8s KQo A7s
A9o KJo QJs 55 K9s KTo A6s A8o A5s QTs A4s A7o K8s A3s QJo K9o A5o A6o A2s JTs Q9s K7s QTo 44
K6s A4o A3o K8o Q8s J9s K5s Q9o JTo K7o K4s A2o Q7s J8s T9s K6o K3s 33 Q8o Q6s J9o K5o K2s Q5s
T8s J7s K4o Q7o K3o Q4s T9o J8o Q3s Q6o J6s 98s T7s K2o 22 Q2s J5s Q5o T8o J7o T6s Q4o 97s J4s
Q3o J3s 87s 98o T7o J6o J2s 96s T5s J5o Q2o 86s 97o J4o T4s T6o 95s T3s 76s 87o J3o T2s 96o T5o
J2o 85s 94s 75s T4o 93s 86o 65s 84s 95o T3o 92s 76o T2o 74s 54s 85o 64s 83s 94o 75o 82s 73s 93o
65o 84o 53s 63s 92o 43s 74o 54o 72s 52s 64o 62s 83o 82o 73o 42s 53o 63o 32s 43o 72o 52o 62o 42o
32o`

/** 서열표 → 조합마다의 백분위 (0 = 가장 좋은 패, 1 = 가장 나쁜 패) */
function percentiles(text) {
  const kindOf = (i) => {
    const a = CA[i], b = CB[i], ra = a >> 2, rb = b >> 2
    return RANK_CODES[Math.max(ra, rb)] + RANK_CODES[Math.min(ra, rb)] + (ra === rb ? '' : (a & 3) === (b & 3) ? 's' : 'o')
  }
  const at = new Map()
  let seen = 0
  for (const kind of text.trim().split(/\s+/)) {
    const n = kind.length === 2 ? 6 : kind[2] === 's' ? 4 : 12
    at.set(kind, (seen + n / 2) / COMBOS)
    seen += n
  }
  return Float32Array.from({ length: COMBOS }, (_, i) => at.get(kindOf(i)))
}
const PLAY = percentiles(PLAY_ORDER)
const DUEL = percentiles(DUEL_ORDER)

// 숫자 마스크 → 한 장이면 스트레이트가 되는 숫자의 가짓수
const GAPS = new Uint8Array(8192)
for (let m = 0; m < 8192; m++) if (!RUN[m]) for (let r = 0; r < 13; r++) if (RUN[m | (1 << r)]) GAPS[m]++

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x)
const lerp = (a, b, t) => a + (b - a) * t
const SIG = Float32Array.from({ length: 1025 }, (_, i) => 1 / (1 + Math.exp((i - 512) / 64)))
/** x 가 0 보다 충분히 작으면 1, 크면 0 으로 떨어지는 부드러운 문턱 */
const below = (x) => SIG[clamp((x * 64 + 512) | 0, 0, 1024)]

// ── 1. 바닥 읽기 ─────────────────────────────────────────────────────────
const boards = new Map()

/**
 * 이 바닥에서 1326 가지 조합이 각각 상위 몇 % 인지.
 *   made — 지금 완성된 족보만 본 백분위,  hope — 드로의 가능성까지 쳐준 백분위,  wet — 바닥이 얼마나 위험한가 0..1
 */
function readBoard(board) {
  const key = board.join()
  const known = boards.get(key)
  if (known) return known
  if (boards.size > 24) boards.clear()

  let bl = 0, bh = 0
  for (const c of board) { bl |= LO[c]; bh |= HI[c] }
  const order = new Float64Array(COMBOS)
  let n = 0
  for (let i = 0; i < COMBOS; i++) {
    const l = LO[CA[i]] | LO[CB[i]], h = HI[CA[i]] | HI[CB[i]]
    if ((l & bl) | (h & bh)) continue
    order[n++] = scoreMask(bl | l, bh | h) * 2048 + i
  }
  const sorted = order.subarray(0, n).sort()
  const made = new Float32Array(COMBOS).fill(2), hope = new Float32Array(COMBOS).fill(2)
  for (let i = n - 1; i >= 0;) {                       // 점수가 같으면 같은 백분위
    const score = Math.floor(sorted[i] / 2048)
    let j = i
    while (j >= 0 && Math.floor(sorted[j] / 2048) === score) j--
    const p = (n - 1 - (i + j + 1) / 2) / (n - 1)
    for (let k = i; k > j; k--) made[sorted[k] % 2048] = p
    i = j
  }

  const suits = [bl & 8191, bl >>> 13, bh & 8191, bh >>> 13]
  const ranks = suits[0] | suits[1] | suits[2] | suits[3]
  const early = board.length === 3
  if (board.length < 5) {
    const flushDraw = early ? 0.5 : 0.3, openEnded = early ? 0.42 : 0.25, gutshot = early ? 0.16 : 0.08
    for (let k = 0; k < n; k++) {
      const i = sorted[k] % 2048
      const l = bl | LO[CA[i]] | LO[CB[i]], h = bh | HI[CA[i]] | HI[CB[i]]
      const s = [l & 8191, l >>> 13, h & 8191, h >>> 13]
      let keep = 1
      for (let q = 0; q < 4; q++) if (COUNT[s[q]] === 4 && COUNT[suits[q]] < 4) keep *= 1 - flushDraw
      const outs = GAPS[s[0] | s[1] | s[2] | s[3]] - GAPS[ranks]
      if (outs > 0) keep *= 1 - (outs > 1 ? openEnded : gutshot)
      hope[i] = made[i] * keep
    }
  } else hope.set(made)

  const most = Math.max(...suits.map((m) => COUNT[m]))
  let near = 0
  for (let r = 0; r < 9; r++) near = Math.max(near, COUNT[ranks & (31 << r)])
  const wet = clamp((most >= 4 ? 0.8 : most === 3 ? 0.55 : most === 2 && early ? 0.3 : 0.05) + (near >= 4 ? 0.45 : near === 3 ? 0.25 : 0), 0, 1)
  const read = { made, hope, wet }
  boards.set(key, read)
  return read
}

// ── 1. 상대 읽기 ─────────────────────────────────────────────────────────
const weightBuf = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Float64Array(COMBOS))

/** 스택이 짧을수록 넓게 밀어 넣는다. 스택(BB) → 올인 레인지의 폭 */
const shoveWidth = (bbs) => clamp(3.1 / (bbs + 0.6), 0.07, 0.75)

/** 짐작(prior)에서 시작해 오늘 밤 실제로 본 비율 쪽으로 차츰 옮겨 간다. weight = 짐작을 몇 판어치로 칠 것인가 */
const learned = (prior, weight, count, trials) => (prior * weight + count) / (weight + trials)

/**
 * 상대 한 사람의 이번 판 행동으로 조합마다 무게를 매기고 누적합으로 바꾼다.
 * hunch 는 시험용 갈고리: (자리, 패의 백분위, 카드 두 장) → 배수. 탈을 읽는 사람을 흉내 낼 때만 쓴다.
 */
function rangeOf(v, seat, slot, deadLo, deadHi, heed, hunch) {
  const w = weightBuf[slot].fill(1)
  const seen = v.habits?.[seat] ?? { hands: 0, raised: 0, shoved: 0, acts: 0, bets: 0 }
  const openWidth = clamp(learned(0.38, 6, seen.raised, seen.hands), 0.15, 0.85)     // 툭하면 올리는 사람은 덜 믿는다
  const pushiness = learned(0.05, 5, seen.shoved, seen.hands)                        // 다짜고짜 올인하는 버릇
  const bravado = clamp(learned(0.35, 8, seen.bets, seen.acts) - 0.35, -0.15, 0.45)  // 플랍 뒤에 얼마나 자주 거는가
  let raises = 0
  for (const a of v.history) {
    if (a.street !== 'preflop') break
    const raised = a.kind === 'raise' || a.kind === 'bet'
    if (a.seat === seat) {
      const bbs = v.startStacks[seat] / v.bb
      const heavy = a.allIn || a.to > v.startStacks[seat] * 0.45
      const rank = heavy ? DUEL : PLAY
      let width = 1, soft = 0.09, topKeep = 1, top = 0, floor = 0.02
      if (raised) {
        if (heavy) { width = clamp(Math.max(shoveWidth(bbs), pushiness) * (raises ? 0.7 : 1), 0.05, 0.95); soft = 0.05 }
        else if (raises === 0) { width = openWidth; soft = 0.09; floor = 0.06 }
        else if (raises === 1) { width = 0.12; soft = 0.04; floor = 0.04 }
        else { width = 0.05; soft = 0.02 }
      } else if (a.kind === 'call') {
        if (raises === 0) { width = 0.66; soft = 0.12; top = 0.08; topKeep = 0.35 }
        else if (heavy) { width = shoveWidth(bbs) * 0.75; soft = 0.05 }
        else if (raises === 1) { width = clamp(0.42 - 0.5 * (a.toCall / v.startStacks[seat]), 0.16, 0.42); soft = 0.09; top = 0.045; topKeep = 0.45 }
        else { width = 0.13; soft = 0.05; top = 0.02; topKeep = 0.6 }
      } else { top = 0.1; topKeep = 0.3 }              // 빅 블라인드의 체크: 아주 좋은 패는 아니다
      for (let i = 0; i < COMBOS; i++) {
        const p = rank[i]
        w[i] *= (floor + (1 - floor) * below((p - width) / soft)) * (p < top ? topKeep : 1)
      }
    }
    if (raised) raises++
  }

  for (const [street, n] of [['flop', 3], ['turn', 4], ['river', 5]]) {
    if (v.board.length < n) break
    let read = null
    for (const a of v.history) {
      if (a.street !== street || a.seat !== seat) continue
      const q = (read ??= readBoard(v.board.slice(0, n))).hope
      if (a.kind === 'bet' || a.kind === 'raise') {
        const size = clamp(a.amount / a.potBefore, 0, 1.6)
        const again = a.kind === 'raise'
        const cut = again ? 0.22 : lerp(0.56, 0.3, clamp((size - 0.3) / 1.1, 0, 1))
        const soft = again ? 0.07 : 0.1, floor = clamp((again ? 0.1 : 0.2) + bravado, 0.05, 0.7)
        for (let i = 0; i < COMBOS; i++) w[i] *= floor + (1 - floor) * below((q[i] - cut) / soft)
      } else if (a.kind === 'call') {
        const size = clamp(a.toCall / Math.max(1, a.potBefore - a.toCall), 0, 1.5)
        const cut = 0.68 - 0.3 * size
        for (let i = 0; i < COMBOS; i++) w[i] *= (0.05 + 0.95 * below((q[i] - cut) / 0.09)) * (q[i] < 0.05 ? 0.55 : 1)
      } else if (a.kind === 'check') {
        for (let i = 0; i < COMBOS; i++) if (q[i] < 0.15) w[i] *= 0.6
      }
    }
  }

  // 남의 베팅을 얼마나 귀담아듣는가. 0 이면 무엇을 하든 아무 패나 들었다고 여기고, 1 보다 크면 지레 겁을 먹는다.
  if (heed !== 1) for (let i = 0; i < COMBOS; i++) w[i] = w[i] ** heed
  if (hunch) {
    const q = v.board.length ? readBoard(v.board).hope : PLAY
    for (let i = 0; i < COMBOS; i++) w[i] *= hunch(seat, q[i], CA[i], CB[i])
  }
  let sum = 0
  for (let i = 0; i < COMBOS; i++) {
    const blocked = ((LO[CA[i]] | LO[CB[i]]) & deadLo) | ((HI[CA[i]] | HI[CB[i]]) & deadHi)
    w[i] = sum += blocked ? 0 : w[i]
  }
  return w
}

/**
 * x 냥을 따거나 잃는 일의 무게. 밑천을 통째로 잃는 아픔은 곱절로 불리는 기쁨보다 크다.
 * dare(배짱)가 1 이면 셈 그대로, 작을수록 큰돈 앞에서 몸을 사린다. 밑돈이 올라 밑천이 얕아지면 사릴 것도 없어진다.
 */
function weighing(v, dare) {
  const S = v.legal.stack, a = lerp(1, dare, clamp((S / v.bb - 8) / 32, 0, 1))
  return a > 0.999 ? (x) => x : (x) => (S / a) * (Math.max(0, 1 + x / S) ** a - 1)
}

// ── 2. 상상: 표본을 한 벌 만들어 두고 모든 선택지를 같은 표본으로 견준다 ──
const MAX_SAMPLES = 4000, MAX_FOES = 8
const mineAt = new Int32Array(MAX_SAMPLES)
const foeAt = new Int32Array(MAX_SAMPLES * MAX_FOES)
const foeQ = new Float32Array(MAX_SAMPLES * MAX_FOES)      // 상대 패의 백분위(맞대결 서열)
const foeSlack = new Float32Array(MAX_SAMPLES * MAX_FOES)  // 사람마다 순간마다 다른 '한번 가 보자' 는 마음
const pack = new Uint8Array(52)

function imagine(v, me, samples, rng, hunch) {
  const foes = v.live.filter((s) => s !== v.seat)
  const K = Math.min(foes.length, MAX_FOES), N = Math.min(samples, MAX_SAMPLES)
  let bl = 0, bh = 0
  for (const c of v.board) { bl |= LO[c]; bh |= HI[c] }
  const [h0, h1] = v.hole
  const ml = LO[h0] | LO[h1], mh = HI[h0] | HI[h1]
  // 밑천의 큰 몫이 걸리면 흘려듣던 사람도 정신이 번쩍 든다. (밤이 깊어 어차피 다 걸 판이면 그럴 것도 없다)
  const mine = v.startStacks[v.seat]
  const heat = clamp(((v.put[v.seat] + v.legal.toCall) / mine - 0.15) / 0.35, 0, 1) * clamp((mine / v.bb - 8) / 32, 0, 1) * me.sober
  const cum = foes.map((s, k) => rangeOf(v, s, k, bl | ml, bh | mh, me.heed < 1 ? lerp(me.heed, 1, heat) : me.heed, hunch))
  const rank = v.board.length ? readBoard(v.board).hope : DUEL
  const toCome = 5 - v.board.length
  const weigh = weighing(v, me.dare)
  let n = 0
  for (let c = 0; c < 52; c++) if (!((LO[c] & (bl | ml)) | (HI[c] & (bh | mh)))) pack[n++] = c

  for (let t = 0; t < N; t++) {
    let ul = 0, uh = 0
    for (let k = 0; k < K; k++) {
      const w = cum[k], total = w[COMBOS - 1]
      let i = 0
      for (let tries = 0; tries < 12; tries++) {
        const x = rng() * total
        let lo = 0, hi = COMBOS - 1
        while (lo < hi) { const mid = (lo + hi) >> 1; if (w[mid] > x) hi = mid; else lo = mid + 1 }
        i = lo
        if (!(((LO[CA[i]] | LO[CB[i]]) & ul) | ((HI[CA[i]] | HI[CB[i]]) & uh))) break
      }
      ul |= LO[CA[i]] | LO[CB[i]]; uh |= HI[CA[i]] | HI[CB[i]]
      foeAt[t * K + k] = i
      foeQ[t * K + k] = rank[i]
      const u = clamp(rng(), 0.02, 0.98)
      foeSlack[t * K + k] = 0.06 * Math.log((1 - u) / u)
    }
    let lo = bl, hi = bh
    for (let need = toCome, left = n; need > 0;) {       // 뽑은 카드는 뒤로 빼 두니, 어떤 난수가 와도 몇 번 안에 끝난다
      const j = (rng() * left--) | 0, c = pack[j]
      pack[j] = pack[left]; pack[left] = c
      if ((LO[c] & ul) | (HI[c] & uh)) continue          // 상대가 쥔 카드
      lo |= LO[c]; hi |= HI[c]; need--
    }
    mineAt[t] = scoreMask(lo | ml, hi | mh)
    for (let k = 0; k < K; k++) {
      const i = foeAt[t * K + k]
      foeAt[t * K + k] = scoreMask(lo | LO[CA[i]] | LO[CB[i]], hi | HI[CA[i]] | HI[CB[i]])
    }
  }

  /** 주어진 상대들과 끝까지 갔을 때의 내 몫 0..1 */
  const share = (use = () => true) => {
    const on = foes.map(use)
    let sum = 0
    for (let t = 0; t < N; t++) {
      let ties = 1
      for (let k = 0; k < K; k++) {
        if (!on[k]) continue
        const s = foeAt[t * K + k]
        if (s > mineAt[t]) { ties = 0; break }
        if (s === mineAt[t]) ties++
      }
      if (ties) sum += 1 / ties
    }
    return sum / N
  }

  /**
   * 끝까지 갔을 때 남는 돈의 표(지금 접는 것을 0 으로 본다). add = 지금 새로 내는 돈, pay[k] = 상대마다 더 내는 돈.
   * 나를 이긴 사람이 낸 금액까지는 그 사람의 팟이고, 그 위에 쌓인 돈(곁 팟과 아무도 받지 못해 돌아오는 돈)은 내 것이다.
   *   table[who * (K + 1) + j]  who = 남은 상대(비트 묶음), j = 나를 이긴 사람 중 가장 많이 낸 상대의 번호 + 1 (없으면 0)
   */
  const settle = (add, pay) => {
    const top = v.put[v.seat] + add, table = new Float64Array((1 << K) * (K + 1))
    for (let who = 1; who < 1 << K; who++) {
      const paid = v.put.slice()
      paid[v.seat] = top
      for (let k = 0; k < K; k++) if ((who >> k) & 1) paid[foes[k]] += pay[k]
      const upTo = (x) => paid.reduce((sum, p) => sum + Math.min(p, x), 0)
      for (let j = 0; j <= K; j++) table[who * (K + 1) + j] = weigh(upTo(top) - (j ? upTo(Math.min(top, paid[foes[j - 1]])) : 0) - add)
    }
    return table
  }
  /** 표본 t 에서 who 와 겨룬 결과. 비기면 그만큼의 확률로 이겼다고 친다. */
  const outcome = (t, who, table, paid) => {
    let beat = 0, even = 0, ties = 0
    for (let k = 0; k < K; k++) {
      if (!((who >> k) & 1)) continue
      const s = foeAt[t * K + k]
      if (s > mineAt[t]) { if (!beat || paid[k] > paid[beat - 1]) beat = k + 1 }
      else if (s === mineAt[t]) { ties++; if (!even || paid[k] > paid[even - 1]) even = k + 1 }
    }
    const at = who * (K + 1), won = table[at + beat]
    if (!ties || (beat && paid[even - 1] <= paid[beat - 1])) return won
    return (won + ties * table[at + even]) / (ties + 1)
  }

  /**
   * to 까지 올렸을 때 남는 돈.
   * 상대마다 자기가 받는 값(팟 오즈)에 맞는 패만 따라온다고 보고, 다 접으면 팟을, 아니면 끝까지 간 결과를 센다.
   */
  const loose = foes.map((s) => {
    const h = v.habits?.[s]
    if (!h || !me.learns) return me.faith
    const stays = learned(0.55, 6, h.faced - h.folded, h.faced)     // 베팅을 마주하고도 남아 있던 비율
    return me.faith * lerp(1, clamp(stays / 0.55, 0.55, 1.6), me.learns)
  })
  const raise = (to) => {
    const P = v.winnable
    let reach = 0
    for (const s of foes) reach = Math.max(reach, v.bets[s] + v.stacks[s])
    const add = Math.min(to, reach) - v.bets[v.seat]
    const pay = foes.map((s) => clamp(to - v.bets[s], 0, v.stacks[s]))
    // 더 낼 것이 없는 상대(올인했거나 이미 그만큼 낸 사람)는 접을 일도 없다
    const cut = foes.map((s, k) => (pay[k] === 0 ? 9 : loose[k] * calling(v, pay[k] / (P + add + pay[k]), pay[k], pay[k] >= v.stacks[s])))
    const table = settle(add, pay), paid = foes.map((s, k) => v.put[s] + pay[k]), taken = weigh(P)
    let ev = 0, folds = 0, called = 0
    for (let t = 0; t < N; t++) {
      let who = 0, ties = 1
      for (let k = 0; k < K; k++) {
        if (foeQ[t * K + k] > cut[k] + foeSlack[t * K + k] * (cut[k] < 9 ? 1 : 0)) continue
        who |= 1 << k
        const s = foeAt[t * K + k]
        if (s > mineAt[t]) ties = 0
        else if (s === mineAt[t] && ties) ties++
      }
      if (!who) { ev += taken; folds++; continue }
      if (ties) called += 1 / ties
      ev += outcome(t, who, table, paid)
    }
    return { ev: ev / N, folds: folds / N, called: folds < N ? called / (N - folds) : 1 }
  }

  /** call 냥을 받고 use 인 상대들과 끝까지 갔을 때 남는 돈. keep = 끝까지 가지 못하는 만큼 승률을 깎는 비율 */
  const stay = (keep, call, use = () => true) => {
    const who = foes.reduce((bits, s, k) => bits | (use(s) ? 1 << k : 0), 0)
    if (!who) return weigh(v.winnable)
    const table = settle(call, foes.map(() => 0)), paid = foes.map((s) => v.put[s])
    let sum = 0
    for (let t = 0; t < N; t++) sum += outcome(t, who, table, paid)
    return Math.min(weigh(v.winnable), keep * (sum / N) + (1 - keep) * weigh(-call))
  }

  return { foes, share, raise, stay, heat }
}

/** 값(price = 낼 돈 / 내고 난 뒤의 팟)을 본 상대가 따라올 패의 폭. 크게 걸수록 좁아진다. */
function calling(v, price, pay, allIn) {
  if (v.street !== 'preflop') return clamp(0.86 - 1.1 * price - (v.street === 'river' ? 0.04 : 0), 0.06, 0.95)
  const bbs = pay / v.bb
  if (allIn) return clamp(1.73 - 3.15 * price - 0.045 * Math.max(0, Math.log2(bbs / 5)), 0.03, 0.95)
  const raises = v.history.reduce((n, a) => n + (a.kind === 'raise' ? 1 : 0), 0)
  return clamp((1.33 - 2.7 * price) * [1, 0.45, 0.25, 0.18][Math.min(raises, 3)], 0.03, 0.9)
}

// ── 4. 성깔 ──────────────────────────────────────────────────────────────
/**
 * 셋 다 같은 셈을 한다. 다른 것은 '무엇을 믿고, 무엇에 웃돈을 얹는가' 뿐이다.
 *
 * 들어오는 패
 *   open, limp    [빅 블라인드, 스몰 블라인드, 버튼, 그 앞자리] 에서 올리며 / 받기만 하며 들어오는 패의 폭 0..1
 *   openSize      첫 레이즈의 크기 (빅 블라인드의 배수)
 *   reraise       남의 레이즈를 되올리는 패의 폭,  reraiseBluff  어중간한 패로 되올리는 빈도
 *   coldCall      남의 레이즈를 받을 때의 망설임 (음수면 덥석 받는다)
 *   shove         프리플랍 올인의 망설임 (BB, 음수면 즐긴다)
 *   short         밑천이 이만큼(BB) 아래로 내려가야 '밀거나 접거나' 로 바꾼다. 낮을수록 늦게 깨닫는 것
 * 플랍 뒤의 웃돈 (팟을 1 로 보고)
 *   push 거는 맛 · bluff 빈손으로 거는 맛 · sticky 못 접는 고집 · smallBet 푼돈 베팅이면 그냥 받아 줄 확률
 * 수법
 *   trap 큰 패를 숨길 확률 · checkRaise 체크했다가 되받아칠 확률 · wild 난데없이 지를 확률
 *   sizes 평소 베팅 크기 · over 과한 베팅의 크기 (팟의 배수)
 * 착각과 간 크기 — 사람이 파고들 틈
 *   rooster 첫닭 울음이 무서운 정도. 사경부터 차츰, 올인 앞에서 셈보다 더 망설인다 (flinch)
 *   dare   배짱. 1 이면 잃는 것을 겁내지 않고, 작을수록 큰돈 앞에서 사린다
 *   sober  큰돈이 걸렸을 때 정신을 차리는 정도 0..1
 *   faith  남들이 얼마나 끈질기게 따라온다고 여기는가. 작으면 '다들 접겠지' 하고 지른다
 *   heed   남의 베팅을 얼마나 믿는가. 0 이면 허풍이라 여기고, 1 보다 크면 지레 겁먹는다
 *   learns 오늘 밤 본 상대의 버릇에 얼마나 맞춰 가는가
 *   nerve  새벽이 가까운데 뒤처졌을 때의 조급함 · guard 앞설 때 몸 사리기 · mood 변덕
 * 겉모습
 *   pace 뜸 들이는 시간(ms) · honesty 참일 때 낌새가 드러날 확률 · falseTell 거짓일 때도 같은 낌새를 보일 확률
 */
export const PERSONAS = {
  // 허생원 — 허세의 달인. 넓게 치고 들어오고, 약한 냄새가 나면 팟보다 크게 지른다. 작은 베팅에는 죽어도 안 접는다.
  yangban: {
    id: 'yangban', name: '허생원',
    open: [0.16, 0.6, 0.54, 0.4], limp: [0, 0.12, 0.06, 0.05], openSize: [2.9, 4.7],
    reraise: 0.1, reraiseBluff: 0.1, coldCall: -0.02, shove: -1, short: 6,
    push: 0.1, bluff: 0.42, sticky: 0.02, smallBet: 0.75, trap: 0.05, checkRaise: 0.15, wild: 0.004,
    sizes: [0.5, 0.7, 0.9, 1.2], over: [1.4, 2.1], rooster: 1.4, dare: 0.6, sober: 0.9, faith: 0.45, heed: 0.4, learns: 0.3, nerve: 1, guard: 0, mood: 0.09,
    pace: [750, 1600], honesty: 0.79, falseTell: 0.13,
  },
  // 연화 각시 — 조용히 고르고 고른 패만. 큰 패일수록 가만히 엎드렸다가 되받아친다. 속임수는 드물지만 그럴듯하다.
  gaksi: {
    id: 'gaksi', name: '연화 각시',
    open: [0.11, 0.44, 0.36, 0.24], limp: [0, 0.06, 0, 0], openSize: [2.3, 3],
    reraise: 0.06, reraiseBluff: 0.03, coldCall: 0.035, shove: 0.35, short: 9,
    push: 0.02, bluff: -0.1, sticky: -0.06, smallBet: 0.1, trap: 0.5, checkRaise: 0.6, wild: 0,
    sizes: [0.4, 0.55, 0.7], over: null, rooster: 0.6, dare: 0.55, sober: 0, faith: 1.1, heed: 1.5, learns: 1, nerve: 0.7, guard: 0.4, mood: 0.045,
    pace: [1300, 1900], honesty: 0.79, falseTell: 0.08,
  },
  // 범 영감 — 궁금해서 못 접는다. 그러다 난데없이 전부 밀어 넣는다. 무서운 게 없다.
  beom: {
    id: 'beom', name: '범 영감',
    open: [0.06, 0.16, 0.14, 0.1], limp: [0, 0.84, 0.8, 0.72], openSize: [2.5, 5],
    reraise: 0.035, reraiseBluff: 0.015, coldCall: -0.35, shove: -0.1, short: 4,
    push: -0.09, bluff: -0.05, sticky: 0.17, smallBet: 0.85, trap: 0.25, checkRaise: 0.1, wild: 0.05,
    sizes: [0.3, 0.5, 0.8], over: null, rooster: 0.25, dare: 0.65, sober: 1, faith: 1.1, heed: 0.1, learns: 0, nerve: 1, guard: 0, mood: 0.1,
    pace: [600, 1350], honesty: 0.8, falseTell: 0.12,
  },
}

/** 사람 손에서 나온 것처럼 보이는 액수 */
const neat = (x) => { const u = x < 200 ? 10 : x < 1000 ? 50 : 100; return Math.round(x / u) * u }
const between = (rng, [a, b]) => a + (b - a) * rng()
/** 가운데가 두툼한 잡음, 표준편차 약 0.4 */
const wobble = (rng) => rng() + rng() + rng() - 1.5

/**
 * 도깨비는 첫닭 울음을 무서워한다. 동이 틀 무렵이면 기세가 꺾여, 올인 앞에서 셈보다 조금씩 더 망설인다.
 * 큰소리치던 허생원이 가장 먼저 움찔하고, 범 영감은 거의 끄떡없다. 밤새 버틴 나그네가 판을 훔칠 때가 이때다.
 * 다만 막판에 뒤처져 있으면 겁보다 조급함(hurry)이 앞선다. 어차피 이대로는 지는 밤이니 무서울 것이 없다.
 */
const flinch = (v, me, hurry) => me.rooster * clamp((7 - v.handsLeft) / 6, 0, 1) * (1 - clamp(hurry, 0, 1))

/** 새벽이 가까운데 뒤처져 있으면 초조해져 판을 키우고(+), 앞서 있으면 몸을 사린다(-) */
function urgency(v, me) {
  const near = v.handsLeft === 0 ? 1 : v.handsLeft === 1 ? 0.5 : v.handsLeft === 2 ? 0.2 : 0
  if (!near) return 0
  const lead = Math.max(...v.active.filter((s) => s !== v.seat).map((s) => v.startStacks[s]))
  return v.startStacks[v.seat] >= lead ? -me.guard * near : me.nerve * near
}

const raiseTo = (v, to) => {
  const { minRaiseTo, maxRaiseTo } = v.legal
  const x = clamp(neat(to), minRaiseTo, maxRaiseTo)
  // 어차피 다 들어갈 돈이면 깨끗하게 전부 민다.
  return x - v.legal.myBet > v.legal.stack * 0.6 ? { kind: 'allin', to: maxRaiseTo } : { kind: 'raise', to: x }
}
const FOLD = { kind: 'fold' }, CHECK = { kind: 'check' }, CALL = { kind: 'call' }

/** 후보 중 가장 끌리는 것. 아슬아슬할수록 손이 흔들린다. close = 1 이면 아주 고민되는 결정 */
function choose(options, mood, rng) {
  for (const o of options) o.pull = o.ev + (o.bias || 0) + mood * wobble(rng)
  options.sort((a, b) => b.pull - a.pull)
  const gap = options.length > 1 ? options[0].pull - options[1].pull : 1
  return { ...options[0], close: clamp(1 - gap / 0.35, 0, 1) }
}

// ── 3. 셈: 프리플랍 ──────────────────────────────────────────────────────
function preflop(v, me, mind, rng) {
  const L = v.legal, bb = v.bb, P = v.winnable, call = L.toCall
  const i = comboOf(v.hole[0], v.hole[1])
  const hurry = urgency(v, me)
  const wide = Math.max(0.35, 1 + hurry * 0.6)
  const p = clamp(PLAY[i] + 0.035 * wobble(rng), 0, 1) / wide
  const raises = v.history.filter((a) => a.kind === 'raise').length
  const limpers = v.history.filter((a) => a.kind === 'call').length
  const mineTotal = L.myBet + L.stack
  const reach = Math.max(...mind.foes.map((s) => v.bets[s] + v.stacks[s]))
  const deep = Math.min(mineTotal, reach) / bb              // 실제로 걸린 깊이(BB)
  const seatKind = Math.min(3, v.yetToAct.length)           // 뒤에 남은 사람 수
  const allin = { kind: 'allin', to: L.maxRaiseTo }
  const cower = flinch(v, me, hurry)
  // 다 미는 맛과 겁. 겁은 새로 걸리는 돈만큼만 난다: 상대가 거의 빈손이면 말만 올인이지 무서울 것이 없다.
  const risk = clamp((Math.min(mineTotal, reach) - L.myBet) / (3 * bb), 0, 1)
  const daring = Math.max(0, -me.shove) + hurry * 0.5 - (Math.max(0, me.shove) + 1.6 * cower) * risk

  // 난데없는 올인
  if (L.canRaise && rng() < me.wild * clamp(26 / deep, 0.25, 1.5) * (raises > 1 ? 0.5 : 1)) return { act: allin, close: 0, wild: true }

  if (raises === 0) {
    const cut = me.open[seatKind] * 0.8 ** limpers
    if (deep > me.short) {
      if (L.canRaise && p < cut) {
        // 각시는 아주 좋은 패를 가끔 슬쩍 받기만 한다.
        if (p < 0.02 && limpers === 0 && call > 0 && rng() < me.trap * 0.35) return { act: CALL, close: 0.2 }
        return { act: raiseTo(v, bb * (between(rng, me.openSize) * clamp(deep / 16, 0.8, 1) + limpers)), close: clamp(1 - (cut - p) * 8, 0, 1) }
      }
      if (L.canCheck) return { act: CHECK, close: 0.1 }
      const limp = me.limp[seatKind] + (limpers ? 0.12 * (me.sticky + 0.5) : 0)
      if (p < cut + limp || (call <= bb / 2 && p < 0.55 + me.sticky * 2)) return { act: CALL, close: 0.3 }
      return { act: FOLD, close: clamp(1 - (p - cut) * 6, 0, 1) }
    }
    // 짧은 스택: 밀거나 접거나
    const options = []
    const share = mind.share()
    if (L.canCheck) options.push({ act: CHECK, ev: (share * 0.9 * P) / bb })
    else {
      options.push({ act: FOLD, ev: 0 })
      const limp = (share * 0.72 * (P + call) - call) / bb
      // 올릴 수 없는 자리(내 밑천이 콜에도 모자라거나 남은 상대가 모두 올인)에서는 받는 것이 곧 마지막 승부다.
      if (!L.canRaise) options.push({ act: CALL, ev: mind.raise(L.myBet + call).ev / bb, bias: me.sticky * (call / bb) })
      else if (deep > 4) options.push({ act: CALL, ev: limp, bias: me.sticky * 3 - 0.35 })
    }
    if (L.canRaise) {
      options.push({ act: allin, ev: mind.raise(L.maxRaiseTo).ev / bb, bias: daring })
      if (deep > 6 && p < cut) options.push({ act: raiseTo(v, bb * 2.2), ev: mind.raise(bb * 2.2).ev / bb, bias: -0.1 })
    }
    return choose(options, L.canRaise ? 0.25 : 0.25 * clamp(call / bb, 0.1, 1), rng)
  }

  // 누군가 이미 올렸다. 겨룰 상대는 제 발로 들어온 사람과, 블라인드를 내다 밑천이 바닥나 어쩔 수 없이 끝까지 가는 사람
  const came = new Set(v.history.filter((a) => a.kind !== 'fold' && a.kind !== 'check').map((a) => a.seat))
  const inPot = (s) => came.has(s) || v.stacks[s] === 0
  const final = call >= L.stack || mind.foes.every((s) => !inPot(s) || v.stacks[s] === 0)       // 받고 나면 더 걸 일이 없다
  const suitedOrPair = CA[i] >> 2 === CB[i] >> 2 || (CA[i] & 3) === (CB[i] & 3)
  const room = clamp((deep - 12) / 40, 0, 1)
  // 끝까지 가지 못하는 만큼 승률을 깎는다. 짝이나 같은 무늬는 깊을수록 덤이 있다.
  const keep = final ? 1 : clamp(0.86 + (v.behind === 0 ? 0.07 : -0.03) + (suitedOrPair ? 0.1 * room : -0.05 * room) - 0.03 * (v.nOpponents - 1), 0.6, 1.08)
  const callEv = mind.stay(keep, call, inPot) / bb
  const price = call / bb, scale = Math.max(1, price)
  const options = [{ act: FOLD, ev: 0 }]
  // 낼 돈이 클수록 고집도 비싸진다. (너무 커지면 고집이 꺾인다) 겁은 반대로 푼돈 앞에서는 나지 않는다.
  const will = -me.coldCall - 0.16 * cower + hurry * 0.08
  options.push({ act: CALL, ev: callEv, bias: will * Math.min((will < 0 ? price : scale) * 3, 9) })
  if (L.canRaise) {
    const again = raises === 1 ? me.reraise : me.reraise * 0.45
    if (deep <= 24) {
      options.push({ act: allin, ev: mind.raise(L.maxRaiseTo).ev / bb, bias: daring * 2 - 0.4 * risk })
    }
    if (p < again || (raises === 1 && p > 0.14 && p < 0.55 && rng() < me.reraiseBluff)) {
      if (!(p < 0.02 && rng() < me.trap * 0.5)) {
        const to = L.currentBet * between(rng, v.behind === 0 ? [2.7, 3.3] : [3.2, 4]) + (came.size - 1) * bb
        return { act: raiseTo(v, to), close: 0.4 }
      }
    }
  }
  return choose(options, (0.3 + 0.05 * scale) * clamp(price, 0.1, 1), rng)      // 푼돈에는 손도 떨리지 않는다
}

// ── 3. 셈: 플랍부터 ──────────────────────────────────────────────────────
function postflop(v, me, mind, rng) {
  const L = v.legal, P = v.winnable, call = L.toCall
  const read = readBoard(v.board)
  const i = comboOf(v.hole[0], v.hole[1])
  const made = read.made[i], hope = read.hope[i]
  const left = 5 - v.board.length
  const share = mind.share()
  const hurry = urgency(v, me)
  const now = v.history.filter((a) => a.street === v.street)
  const before = { turn: 'flop', river: 'turn' }[v.street]
  const last = v.behind === 0
  const drawing = left > 0 && made - hope > 0.12
  const reach = Math.max(...mind.foes.map((s) => v.bets[s] + v.stacks[s]))
  const depth = Math.min(L.stack, Math.max(0, reach - L.myBet))   // 앞으로 더 오갈 수 있는 돈
  const allin = { kind: 'allin', to: L.maxRaiseTo }
  const cool = 1 - 0.7 * mind.heat                    // 큰돈 앞에서는 성깔도 한풀 꺾인다

  // 약한 냄새: 이번 거리에 아무도 걸지 않았고, 지난 거리도 조용했다
  const quiet = call === 0 && now.every((a) => a.kind === 'check')
  const wasQuiet = !!before && !v.history.some((a) => a.street === before && (a.kind === 'bet' || a.kind === 'raise'))
  // 지난 거리에 내가 걸었고 아직 아무도 토를 달지 않았다: 하던 이야기를 마저 한다
  const story = quiet && v.history.filter((a) => a.street !== v.street && (a.kind === 'bet' || a.kind === 'raise')).at(-1)?.seat === v.seat
  const smell = quiet ? (last ? 0.6 : 0.1) + (wasQuiet ? 0.4 : 0) : 0

  if (L.canRaise && rng() < me.wild * (share < 0.08 ? 0.3 : 1) * clamp((30 * v.bb) / depth, 0.3, 1)) {
    if (depth < P * 5) return { act: allin, close: 0, wild: true }
    return { act: raiseTo(v, L.currentBet + (P + call) * between(rng, [1.6, 2.6])), close: 0, wild: true }   // 판이 작아도 화통하게
  }

  // 엎드리기: 바닥이 순하고 뒤에 거리가 남았으면 큰 패를 숨긴다.
  const monster = share > 0.84 && made < 0.05
  if (monster && left > 0 && depth > P * 0.6 && read.wet < 0.7) {
    if (call === 0 && rng() < me.trap * (last ? 0.7 : 1)) return { act: CHECK, close: 0.15, trap: true }
    if (call > 0 && left === 2 && rng() < me.trap * 0.6) return { act: CALL, close: 0.25, trap: true }
  }
  // 체크–레이즈: 뒤에 걸 만한 사람이 있으면 먼저 체크해 두고, 걸려들면 되받아친다.
  const ambushed = call > 0 && now.some((a) => a.seat === v.seat && a.kind === 'check')
  const strong = share > 0.62 && made < 0.14
  if (call === 0 && !last && depth > P && (strong || (drawing && hope < 0.2 && left === 2))) {
    if (rng() < me.checkRaise * (strong ? 0.6 : 0.35)) return { act: CHECK, close: 0.2, trap: true }
  }
  if (ambushed && L.canRaise && depth > call * 1.5 && (strong || (drawing && hope < 0.2 && left === 2 && rng() < 0.5)) && rng() < me.checkRaise * 1.15) {
    const act = raiseTo(v, L.currentBet + (P + call) * between(rng, [0.5, 0.8]))
    return { act, close: 0.35, bluff: !strong, called: share }
  }

  // 끝까지 가지 못하는 만큼 깎는다: 자리가 나쁘거나 어중간한 패는 뒤의 베팅에 밀려난다.
  const final = call >= L.stack || depth <= call
  const middling = made > 0.18 && made < 0.62 && !drawing
  const keep = final ? 1 : 1 - left * ((last ? 0.02 : 0.065) + (middling ? 0.035 : 0)) + (drawing ? 0.05 * left : 0)
  // 걸려들었을 때 뒤에서 더 받아 낼 돈
  const implied = drawing && !final ? Math.min(depth - call, P * 1.2) * (left === 2 ? 0.1 : 0.07) : 0

  const options = []
  const stay = (mind.stay(keep, call) + implied) / P
  if (call === 0) options.push({ act: CHECK, ev: stay })
  else {
    options.push({ act: FOLD, ev: 0 })
    const faced = call / Math.max(1, P - call)              // 상대 베팅이 팟의 몇 배였나
    let bias = me.sticky * (left ? 1 : 0.8) * cool + hurry * 0.08
    if (faced <= 0.42 && share > 0.07 && rng() < me.smallBet) bias += 0.16      // 그까짓 푼돈에 접으랴
    if (share < 0.05) bias = Math.min(bias, 0)
    options.push({ act: CALL, ev: stay, bias: Math.max(bias, -0.4 * call / P) })  // 망설임도 낼 돈에 견주어서
  }

  if (L.canRaise) {
    const base = L.currentBet, pot = P + call
    const sizes = me.sizes.map((f) => f * (0.92 + 0.16 * rng()))
    if (call > 0) sizes.splice(0, sizes.length, 0.42 + 0.2 * rng(), 0.75 + 0.25 * rng())
    if (me.over && (smell > 0.5 || made < 0.06) && rng() < 0.55) sizes.push(between(rng, me.over))
    if (depth < P * 1.6) sizes.push(depth / pot + 0.01)
    for (const f of sizes) {
      const act = raiseTo(v, base + f * pot)
      const { ev, folds, called } = mind.raise(act.to)
      const bluff = called < 0.4 && made > 0.3
      let bias = me.push + hurry * 0.06
      if (bluff) bias += me.bluff * cool * (0.25 + smell + (story ? 0.45 : 0)) - (drawing ? 0 : 0.05) - (call > 0 ? 0.12 : 0)
      else if (call > 0 && share > 0.72) bias += me.checkRaise * 0.3
      // 뒤에 거리가 남은 채로 약한 패로 큰돈을 넣으면 셈보다 더 잃기 쉽다.
      if (called < 0.5) bias -= 0.06 * left * Math.min(2, act.to / P)
      // 많이 거는 것 자체의 무서움
      if (act.kind === 'allin') bias -= 0.05 + (called < 0.45 ? 0.12 : 0)
      options.push({ act, ev: ev / P, bias, bluff, folds, called })
    }
  }
  return choose(options, me.mood * (call ? clamp((6 * call) / P, 0.1, 1) : 1), rng)
}

// ── 5. 낌새 ──────────────────────────────────────────────────────────────
/**
 * pose  +1 = 탈이 젖혀져 웃는 얼굴, -1 = 숙여져 찡그린 얼굴
 * flame +1 = 도깨비불이 확 피어남,  -1 = 움츠러들어 가만함
 *   허생원  허풍을 칠 때 고개를 젖히고 불이 피어오른다. 진짜일 때는 오히려 점잖아진다.
 *   각시    패가 좋으면 불꽃이 부자연스럽게 멎는다. 속일 때는 살짝 웃는다.
 *   범 영감 패가 나쁘면 불이 꺼질 듯 까물거리고, 좋으면 활활 타며 껄껄 웃는다.
 */
function tellOf(me, strength, bluff, bold, rng) {
  const r = (a, b) => a + (b - a) * rng()
  const strong = strength > 0.78, weak = strength < 0.42
  const truth = me.id === 'yangban' ? bluff : me.id === 'gaksi' ? strong : weak
  // 참일 때는 honesty 의 확률로 드러나고, 거짓일 때도 falseTell 만큼은 같은 낌새를 보인다.
  const shows = rng() < (truth ? me.honesty : me.falseTell * (me.id === 'yangban' && !bold ? 0.35 : 1))
  let pose, flame
  if (me.id === 'yangban') {
    if (shows) { pose = r(0.55, 1); flame = r(0.5, 1) }
    else if (bold) { pose = r(-0.6, -0.1); flame = r(-0.15, 0.2) }
    else { pose = r(-0.3, 0.3); flame = r(-0.25, 0.25) }
  } else if (me.id === 'gaksi') {
    if (shows) { pose = r(-0.15, 0.1); flame = r(-1, -0.65) }
    else if (bluff) { pose = r(0.2, 0.5); flame = r(0.05, 0.4) }
    else { pose = r(-0.2, 0.25); flame = r(-0.25, 0.3) }
  } else if (shows) { pose = r(-0.7, -0.2); flame = r(-1, -0.5) }
  else if (strong) { pose = r(0.35, 0.9); flame = r(0.45, 1) }
  else { pose = r(-0.15, 0.4); flame = r(-0.1, 0.45) }
  return { strength, bluff, pose, flame }
}

function pondering(v, me, plan, rng) {
  const { act } = plan
  const paid = act.kind === 'call' ? v.legal.toCall : act.to ? act.to - v.legal.myBet : 0
  const weight = clamp(paid / Math.max(1, v.legal.stack), 0, 1)
  let ms = between(rng, me.pace) + plan.close * 900 + weight * 900
  if (act.kind === 'fold' && plan.close < 0.3) ms *= 0.65
  if (act.kind === 'check') ms *= 0.8
  if (plan.wild) ms = 450 + 250 * rng()                      // 생각이고 뭐고
  if (me.id === 'yangban' && plan.bluffing) ms *= 0.8        // 허풍은 거침이 없다
  return Math.round(Math.min(ms, 3400 + 200 * rng()))
}

/** 나그네에게 보여 줄 승산: 도깨비들이 이번 판에 한 행동으로 짐작한 패와 끝까지 갔을 때의 내 몫 0..1 */
const READER = { heed: 1, sober: 0, dare: 1, learns: 0, faith: 1 }
export const outlook = (view, samples = 2000, rng = Math.random) => imagine(view, READER, samples, rng).share()

/**
 * @param {ReturnType<import('./holdem.js').Night['view']>} view
 * @param {string|object} persona 'yangban' | 'gaksi' | 'beom' 또는 PERSONAS 와 같은 모양의 객체
 * @param {() => number} rng
 * @param {{samples?:number}} [opts] 표본 수 (기본 520)
 * @returns {{action:{kind:string,to?:number}, think:number, tell:{strength:number,bluff:boolean,pose:number,flame:number}}}
 */
export function decide(view, persona, rng = Math.random, { samples = 520, hunch } = {}) {
  const me = typeof persona === 'string' ? PERSONAS[persona] ?? PERSONAS.gaksi : persona
  const mind = imagine(view, me, samples, rng, hunch)
  const pre = view.street === 'preflop'
  const plan = (pre ? preflop : postflop)(view, me, mind, rng)

  const i = comboOf(view.hole[0], view.hole[1])
  const share = mind.share()
  const calm = share ** (1 / Math.sqrt(Math.max(1, view.nOpponents)))
  const strength = clamp(pre ? 0.8 * (1 - PLAY[i]) + 0.2 * calm : 0.55 * (1 - readBoard(view.board).hope[i]) + 0.45 * calm, 0, 1)
  const bold = plan.act.kind === 'raise' || plan.act.kind === 'allin'
  const bluff = bold && (pre ? PLAY[i] > 0.42 : !!plan.bluff || strength < 0.45)
  plan.bluffing = bluff

  return {
    action: { ...plan.act },
    think: pondering(view, me, plan, rng),
    tell: tellOf(me, strength, bluff, bold, rng),
  }
}
