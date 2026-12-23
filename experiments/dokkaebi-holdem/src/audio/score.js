// 악보: 음계와 조율, 가락 표기 해석기, 가락·장단 모음.
//
// 조율은 산조 가야금의 관습대로 실음이 기보보다 반음 낮고(C4 = 246.94Hz), 5도·4도는 순정에 가깝다.
// 열두 줄은 청(G2) 흥 둥 당 동 징 땅 지 찡 칭 쫑 쨍(D5). 높은 E5 G5 A5 C6 은 개량 가야금에서 빌려 왔다.
//
// 가락 표기: "음이름[주법][세기]/박" 을 빈칸으로 잇는다. '-' 는 쉼.
//   v 잔잔한 농현   V 깊은 농현(떠는 음)   k 꺾는 음(반음 위에서 꺾어 내림)   t 퇴성(온음 아래로 흘려 내림)
//   c 추성(끝을 밀어 올림)   j 전성(짧게 한 번 굴림)   s 아래에서 밀어 올려 시작
//   o 싸랭(아래 옥타브를 스치고)   p 슬기둥(두 줄을 훑고)   r 연튀김(잘게 거듭 튕김)
//   ' 세게   , 여리게   ! 더 세게

export const C4 = 246.94;
const RATIO = { C: 1, Db: 256 / 243, D: 9 / 8, Eb: 32 / 27, E: 1.2543, F: 4 / 3, Gb: 1.4047, G: 1.5, Ab: 128 / 81, A: 1.68, Bb: 16 / 9, B: 1.8815 };
export const SEMI = { C: 0, Db: 1, D: 2, Eb: 3, E: 4, F: 5, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const cache = new Map();
/** 'Eb5' → Hz */
export function hz(name) {
  let f = cache.get(name);
  if (!f) { const m = /^([A-G]b?)(-?\d)$/.exec(name); f = C4 * RATIO[m[1]] * Math.pow(2, +m[2] - 4); cache.set(name, f); }
  return f;
}
export const midi = (name) => { const m = /^([A-G]b?)(-?\d)$/.exec(name); return SEMI[m[1]] + 12 * (+m[2] + 1); };

/** 가야금의 열린 줄. 사이 음은 아랫줄을 눌러서 낸다 */
export const OPEN = ['G2', 'C3', 'D3', 'G3', 'A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6'];
export const TUNING = OPEN.slice(0, 12).map(hz);

/** 표기 한 줄 → [{ n:음, b:박 위치, d:박 길이, orn, v }] */
export function parse(line) {
  const out = []; let b = 0;
  for (const tok of line.split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const [head, len] = tok.split('/'), d = len === undefined ? 1 : +len;
    if (head !== '-') for (const part of head.split('+')) {
      const m = /^([A-G]b?\d)([a-zA-Z]*)([',!]*)$/.exec(part);
      if (!m) throw new Error('악보 표기 오류: ' + tok);
      out.push({ n: m[1], b, d, orn: m[2], v: m[3] === "'" ? 0.18 : m[3] === '!' ? 0.32 : m[3] === ',' ? -0.2 : 0 });
    }
    b += d;
  }
  out.beats = b;
  return out;
}

/** 계면조 본청 옮기기: C 계면(솔·라·시·도·레 자리) → G 계면. 위로 5도(up=1) 또는 아래로 4도(up=0) */
const TO_G = { G: 'D', C: 'G', D: 'A', Eb: 'Bb', F: 'C', Bb: 'F', A: 'E', E: 'B' };
export function toG(notes, up) {
  const r = notes.map((q) => {
    const m = /^([A-G]b?)(\d)$/.exec(q.n), L = TO_G[m[1]], want = midi(q.n) + (up ? 7 : -5);
    let o = +m[2]; while (midi(L + o) < want - 3) o++; while (midi(L + o) > want + 3) o--;
    return { ...q, n: L + o };
  });
  r.beats = notes.beats; return r;
}
/** 다른 악기가 받아 부르게 음역을 통째로 옮긴다: 가운데 음이 mid 에 가장 가까운 옥타브로 */
export function answer(notes, mid) {
  const m = notes.map((q) => midi(q.n)).sort((a, b) => a - b), c = m[m.length >> 1]; let k = Math.round((mid - c) / 12);
  while (m[m.length - 1] + 12 * k > 63) k--; while (m[0] + 12 * k < 36) k++; // 거문고 음역 C2~Eb4
  const r = octave(notes, k); for (const q of r) q.orn = q.orn.replace(/[or]/g, ''); return r;
}
export function octave(notes, k) { const r = notes.map((q) => ({ ...q, n: q.n.replace(/\d$/, (d) => +d + k) })); r.beats = notes.beats; return r; }

const P = (o) => { for (const k in o) o[k] = Array.isArray(o[k]) ? o[k].map(parse) : parse(o[k]); return o; };

// ─────────────────────────────────────────────────────────────
// 월하정 주제: 솔–도–레–도–라–솔. 평조로는 따뜻하게, 계면조로는 (미♭ 꺾어) 솔–도–레–도–솔.
// ─────────────────────────────────────────────────────────────

/** 첫 화면: 진양조 한 장단 = 여섯 박 네 도막(밀고·달고·맺고·풀고) */
export const TITLE = P({
  ki: ['G4vp/2 C5/1 D5v/2 C5/.67 A4/.33', 'D4/.67 G4vo/2 C5/.33 D5v/2 C5/1', 'G4v/2.67 A4/.33 C5/1 D5v/2'],
  gyeong: ['G4V/2 -/1 D5/.67 E5/.33 D5j/1 C5/1', 'A4t/2 -/.67 C5/.33 D5/.67 C5/.33 A4/1 G4v/1', 'G4v/3 -/1 D4/.67 E4/.33 G4/1'],
  gyeol: ['E5s\'/1.67 D5/.33 C5v/2 D5/.67 C5/.33 A4/1', 'D5!/1 D5,/.67 E5/.33 D5v/2 C5/.67 A4/.33 C5/1', 'G5\'/1.33 E5/.67 D5v/2 C5/1 A4/1'],
  hae: ['C5/.67 A4/.33 G4v/1 D4/.67 C4/.33 A3t/1 G3V/2', 'G4/1 E4/.67 D4/.33 C4v/1 A3/.67 C4/.33 G3V/2', 'A4t/1 G4v/2 D4/1 G3vo/2'],
  daeKi: ['-/1 G4/1 C5/1 D5/3', '-/.67 D5/2.33 E5/.5 D5/.5 C5/2', '-/1 A4/.5 C5/.5 D5/2 C5/2'],
  daeHae: ['C5/1 A4/1 G4/3 -/1', 'D5/.67 C5/.33 A4/1 C5/1 G4/2.4 -/.6', 'E5/1 D5/.67 C5/.33 A4t/2.4 -/1.6'],
  low: ['G2p\'/3 D3/3', 'G2\'/4 G3,/2', 'C3p\'/3 G2/3', 'G2\'/6'],
});

/** 상 앞: 중모리 열두 박. open 은 떠는 음(솔)에서 멈추고 close 는 본청(도)으로 맺는다 */
export const KYEMYEON = P({
  open: [
    'C4v/3 G3V/3 C4/1 D4k/1 C4/1 G3V/3',
    "G4V'/3 F4/.5 Eb4/.5 D4k/1 C4v/3 -/1 G3V/2 -/1",
    "C4'/1 C4,/.5 C4,/.5 C4/.33 C4,/.33 C4,/.34 D4k/1 C4/1 G3V/3 -/1 C4/.5 D4k/.5 C4/1 G3/1",
    'Eb5/.5 D5k/1 C5v/2.5 G4V/3 -/1 Bb4/.5 C5/.5 Bb4/.5 G4/.5 F4/1 G4v/1',
    'G3V/3 -/.5 C4/.5 D4k/1 C4v/3 -/1 G3V/3',
    '-/1 C5/1 D5k/1 C5/.67 Bb4/.33 G4V/4 -/1 C4/1 G3V/2',
    "G3V'/2 C4/.5 D4k/.5 C4v/3 F4/.67 Eb4/.33 D4k/1 C4/1 G3V/2 -/1",
    "C5r'/2 C5/1 D5k/1 C5/.5 Bb4/.5 G4V/3 -/1 F4/.33 G4/.33 F4/.34 Eb4/.5 D4/.5 C4v/1",
  ],
  close: [
    'C4/1 D4k/.5 C4/.5 G4V/3 -/1 F4/.5 G4/.5 F4/.5 Eb4/.5 D4k/1 C4v/3',
    "C5'/2 D5k/1 C5/.5 Bb4/.5 G4V/3 -/1 F4/.5 Eb4/.5 D4k/1 C4v/2",
    '-/.5 G4/.5 F4/.5 G4V/2.5 F4/.5 Eb4/.5 D4k/1 C4v/3 G3/.5 C4/.5 D4k/1 C4v/1',
    'G4/.67 F4/.33 G4V/2 Eb4/.67 D4k/1.33 C4v/3 -/1 G3/1 C3vo/2',
    'C4o/1 G3V/2 C4/.67 D4k/1.33 C4/1 G3/1 D3k/1 C3v/4',
    "Eb4/.33 D4/.33 C4/.34 D4k'/2 C4/.5 G3/.5 G3V/3 C4/.5 D4/.5 C4v/2 C3vo/2",
    'G4V/2 F4/.5 G4/.5 Bb4/1 G4V/2 -/1 F4/.67 Eb4/.33 D4k/1.5 C4/.5 G3/.5 Bb3/.5 C4v/1',
  ],
  sparse: ['C4vo/5 -/1 G3V/5 -/1', 'G4V,/4 -/2 C5v,/4 -/2', 'C4v/3 -/3 D4k/2 C4v/4', 'G3V/4 -/2 C3vo/6', '-/2 G4V,/3 -/1 D4k,/2 C4v/4',
    'C5v,/3 Bb4/.5 G4V,/3.5 -/2 C4v/3', 'G3Vo/5 -/2 D4k,/1.5 C4/.5 G3V,/3'],
  dae: ['-/2 C5/3 Eb5/.5 D5/.5 C5/2 -/1 G4/3', "G5'/3 F5/.5 Eb5/.5 D5/1 C5/3 -/1 G4/2 -/1", '-/3 G4/1 C5/1 Eb5/.5 D5/.5 C5/1 G4t/3 -/2', '-/1 C5/1 F5/.5 Eb5/.5 D5/1 C5/3 -/1 G4/1 C5/2.5 -/.5',
    "-/2 G5/2 F5/.5 G5/.5 Eb5/1 D5/.5 C5/2.5 -/.5 Bb4/.5 G4t/2", '-/1 G4/2 C5/.5 D5/.5 Eb5/1.5 D5/.5 C5/1 -/1 C5/.5 Bb4/.5 G4/3'],
  geo: ["C2p'/3 G2/3 C3/1 Eb3k/1 C3/1 G2V/3", "C2'/2 C2,/1 G2V/3 C3/2 G2/1 C2/3", "G2V'/3 C3/1 D3k/1 C3/1 G2V/3 -/1 C2'/2",
    "C3p'/2 C3,/1 Eb3k/1 C3/1 G2V/3 F2/.5 G2/.5 C2/3", "G2'/1 C3/1 D3k/1 C3v/3 -/1 G2/.5 F2/.5 Eb2/1 C2p/3"],
  bass: ["C2p'/6 G2V/6", "C2'/6 G2/3 C2,/3", "C2'/12", "C2p'/8 G2V/4", "G2'/6 C2/6"],
});

/** 상 앞(밝은 결): 평조 */
export const PYEONGJO = P({
  open: ['G4v/3 A4/1 C5/1 D5v/2 C5/.5 A4/.5 G4v/3 -/1', 'G3v/2 A3/.5 C4/.5 D4v/3 C4/.5 A3/.5 C4/1 A3t/1 G3v/3', 'C5/1.5 D5/.5 E5v/2 D5t/2 C5/.5 D5/.5 C5/.5 A4/.5 G4v/3 -/1',
    "D4/.5 G4/.5 A4/.5 C5/.5 D5v'/3 E5/.5 D5/.5 C5/1 A4t/2 G4v/3", 'G4/1 G4,/.5 A4,/.5 C5v/2 A4/.5 G4/.5 D4v/3 -/1 E4/.5 G4/.5 G4v/2'],
  close: ['D5/1 E5/.5 D5/.5 C5v/2 A4/1 C5/.5 A4/.5 G4v/3 D4/1 G3vo/2', 'D4/.5 G4/.5 A4/1 G4v/2 -/1 E4/.5 D4/.5 C4v/2 D4/.5 E4/.5 D4/1 G3v/2', "E5s'/1 D5/.5 C5/.5 D5j/1 C5/1 A4t/2 G4v/2 D4/.67 C4/.33 A3/1 G3v/2",
    'C5/.67 D5/.33 C5/.5 A4/.5 G4v/3 E4/.5 D4/.5 C4/1 D4v/2 A3/.5 C4/.5 G3vo/2', "G4r'/2 A4/.5 G4/.5 E4/.5 D4/.5 D4v/2 -/1 C4/.5 D4/.5 E4/.5 D4/.5 C4/1 G3v/2"],
  sparse: ['G4v/4 -/2 D5v/3 C5/1 A4t/2', 'D4v/3 G4v/3 -/2 A4t/2 G4v/2', 'G3vo/4 -/2 D4v/3 C4/1 A3t/2', 'D5v,/4 -/1 C5/1 A4t/3 G4v/3', '-/1 C5v,/3 A4/1 G4v/4 -/1 G3o/2'],
  dae: ['G4/1 C5/1 D5/3 E5/.5 D5/.5 C5/2 -/1 A4/1 G4/2', 'D5/3 E5/1 D5/1 C5/1 A4/.5 C5/.5 A4/1 G4/3 -/1', '-/2 G4/1 A4/1 C5/2.5 -/.5 D5/1 C5/.5 A4/.5 G4/3',
    '-/1 D5/2 C5/.5 D5/.5 E5/2 D5/1 -/1 C5/1 D5/3', "G5'/2 E5/1 D5/2.5 -/.5 E5/.5 D5/.5 C5/1 A4/1 G4/3"],
  geo: ["G2p'/3 D3/3 G2/1 A2/1 C3/1 D3V/3", "G2'/3 C3/2 A2/1 G2V/3 D2/3",
    "D3p'/2 C3/1 A2/1 G2/2 -/1 D2/1 G2V/4", "G2'/2 G2,/1 A2/1 C3/2 D3/1 C3/1 A2/1 G2/3"],
  bass: ["G2p'/6 D3/6", "G2'/12", "C2'/6 G2/6", "G2p'/8 D2/4"],
});

/** 고비: 엇모리 열 박(3+2+3+2). 범이 내려오고 도깨비가 나타나는 장단 */
export const EOTMORI = P({
  riff: [
    "C4'/3 G3/2 C4/1.5 D4k/1.5 C4/2 | G4'/3 F4/1 Eb4/1 D4k/2 C4/1 G3/2",
    "C4/1 D4k/1 C4/1 G3/2 C4/1 D4k/1 C4/1 G3/2 | C5'/3 Bb4/2 G4V/5",
    "G4r/3 G4/2 F4/1 G4/1 F4/1 Eb4/2 | D4k'/3 C4/2 G3V/5",
    "C5'/1 C5,/1 C5,/1 D5k/2 C5/2 Bb4/1 G4/2 | F4/1 G4/1 F4/1 D4k/2 C4V/5",
    "G3V'/3 C4/2 G3/1.5 F3/1.5 G3/2 | C4'/3 D4k/2 C4V/5",
    "C4'/1.5 C4,/1.5 G3/2 Eb4k'/3 D4/2 | C4/1 D4/1 Eb4/1 D4k/2 C4/3 G3/2",
    "G3'/1 C4/1 D4/1 Eb4k/2 C4'/3 G3/2 | C4r'/3 D4/1 C4/1 G3V/5",
    "C5'/1 G4/1 C5/1 Bb4/2 G4'/1 F4/1 G4/1 F4/2 | Eb4/1 F4/1 G4/1 F4/1 Eb4/1 D4k/2 C4/3",
    "C5r'/3 Bb4/1 G4/1 Bb4/1.5 C5/1.5 G4/2 | Eb5'/1 D5k/2 C5/2 G4V/5",
  ],
  high: ["C5r!/3 C5/2 D5k'/3 C5/2 | F5'/3 Eb5/1 D5/1 C5r/3 G4/2", "G4r'/3 Bb4/2 C5r/3 D5/2 | Eb5!/3 D5k/2 C5V/5", "G5!/3 F5/2 Eb5/1 D5/2 C5/2 | D5k'/3 C5/2 G4r/3 C5/2",
    "C5r'/3 D5/1 Eb5/1 F5'/3 Eb5/2 | D5k'/1.5 C5/1.5 Bb4/2 G4V/5", "Eb5'/1 D5/1 C5/1 D5k/2 G5!/3 F5/2 | Eb5r'/3 D5/2 C5V/5"],
  dae: ["G5'/8 F5/1 Eb5/1 | D5/3 C5/5 -/2", "-/5 C5/3 D5/2 | Eb5/1 D5/2 C5/6 -/1", "C6'/8 Bb5/2 | G5/8 -/2", "-/3 G5/3 Bb5/2 G5/2 | F5/2 Eb5/1 D5/2 C5/5", "C5/2 D5/1 Eb5/2 F5/3 Eb5/2 | D5k/3 C5/5 -/2"],
  geo: ["C2'/3 G2/2 C3/3 G2/2", "C2p'/3 C2,/2 G2/1 G2,/2 C2/2", "C2'/3 G2/1 C3/1 Eb3k/3 C3/2", "C2!/1.5 C2,/1.5 G2/2 C2'/3 G2/2", "C2p'/3 Eb2/1 F2/1 G2V/3 F2/1 Eb2/1", "C3'/1 C2/2 G2/2 C3/1 C2,/2 G2/2"],
});

/** 새벽: 세마치 느낌의 석 박 네 마디. 대금이 노래하고 가야금이 펼친다 */
export const DAWN = P({
  dae: [
    'G4/1.5 A4/.5 C5/1 D5/2 C5/1 E5/1.5 D5/.5 C5/1 D5/2.5 -/.5',
    'E5/1.5 G5/.5 E5/1 D5/1.5 C5/.5 A4/1 C5/1.5 D5/.5 C5/1 A4/.5 G4/2 -/.5',
    'C5/1.5 D5/.5 E5/1 G5/2 E5/1 D5/1 E5/.5 D5/.5 C5/1 A4/2.5 -/.5',
    'G4/1 C5/1 D5/1 E5/2 D5/.5 C5/.5 D5/1 A4/.5 C5/.5 A4/1 G4/2.5 -/.5',
    "A5'/2 G5/1 E5/1.5 D5/.5 C5/1 D5/1.5 E5/.5 D5/1 C5/2.5 -/.5",
  ],
  gay: [
    'C3+G3/.5 C4,/.5 E4,/.5 G4/1.5 C4,/.5 G4,/.5 A4/1 G4/1 G2/.5 D4,/.5 G4,/.5 A4/1.5 C3/.5 G3,/.5 E4/1 G4,/1',
    "C3p/1 G4/.5 E4/.5 C4/1 G2o/1 D4/.5 G4/.5 A4/1 C3/1 E4/.5 G4/.5 C5/1 A4/.5 G4v/2.5",
    'G2/.5 G3,/.5 D4/.5 G4/1.5 C3/.5 G3,/.5 E4/.5 G4/.5 C5/1 A3/.5 E4,/.5 G4/.5 A4/1.5 G2/.5 D4,/.5 G4v/2',
    'C3+E4/.5 G3,/.5 C4,/.5 G4/1.5 A3/.5 E4,/.5 A4/1 G4/1 G2/.5 D4,/.5 G4/.5 A4/1.5 C3/.5 G3,/.5 D4/.5 E4/.5 C4v/1',
    "G2'/.5 D4,/.5 G4/.5 A4/.5 C5/1 C3/.5 G4,/.5 E5/1 D5/1 A3/.5 E4,/.5 A4/.5 C5/.5 A4/1 G2/.5 D4,/.5 G4v/2",
  ],
  solo: ['G4v/1.5 A4/.5 C5/1 D5v/2 C5/1 E5s/1.5 D5/.5 C5/1 D5v/3', 'E5/1 D5/.5 C5/.5 A4/1 C5v/2 A4/.5 G4/.5 E4/1 G4/.5 A4/.5 G4v/1 C4vo/3',
    "G5v'/2 E5/1 D5/1.5 E5/.5 C5/1 A4/1 C5/.5 D5/.5 C5/1 G4v/3", 'C5/1 D5/.5 E5/.5 D5j/1 A4/1.5 C5/.5 A4/1 G4v/2 E4/.5 D4/.5 C4vo/3'],
  bass: ["C2p'/6 G2/3 C2/3", "C2'/3 A2/3 G2/6", "G2p'/6 C2/6"],
});

/** 모두 걸기: 여덟 박 토막. 낮은 줄 하나와 심장 소리만 남는다 */
export const ALLIN = P({
  geo: ["C2pV'/5 -/3", "G2V'/3 Eb3k/2 C3,/1 -/2", "C2V'/4 D2k'/4", "G2t'/4 C2V/4", "C2V'/3 -/1 F2/.5 Eb2/.5 D2k'/3", "-/2 C3V,/2 G2V/4"],
  gay: ["-/3 G4V,/3 -/2", "-/4 D5k,/1 C5V,/3", "-/8", "-/8"],
});

/** 이긴 뒤: 굿거리 열두 분박. 대금이 춤추고 가야금이 받친다 */
export const WIN = P({
  dae: ['G4/1 C5/1 D5/1 E5/2 D5/1 E5/1 G5/1 E5/1 D5/3', 'E5/2 D5/1 C5/2 A4/1 C5/1 D5/1 C5/1 A4/1 G4/2', "G4/1 A4/1 C5/1 D5/2 E5/1 G5'/3 A5/1 G5/1 E5/1", 'D5/1 E5/1 D5/1 C5/1 A4/1 D5/1 C5v/6'],
  gay: ["C3+G3'/2 C4/1 E4/1 G4/1 C5/1 G3/2 D4/1 G4/1 A4/1 G4/1", "A3'/2 E4/1 A4/1 C5/1 A4/1 G3/2 D4/1 G4v/3", "C3'/1 C4/1 E4/1 G4/2 A4/1 C5v'/3 D5/1 C5/1 A4/1", "G3'/1 D4/1 G4/1 A4/1 G4/1 D4/1 C4p'/1.5 E4/.5 G4/1 C5v/3"],
  bass: ["C2p'/6 G2/6", "A2'/6 G2/6", "C2'/6 C3/3 A2/3", "G2'/6 C2p!/6"],
});

/** 진 뒤: 계면조로 내려앉는 열두 박 두 장단 */
export const LOSE = P({
  gay: ['G4V/3 F4/.5 Eb4/.5 D4k/1.5 C4v/2.5 -/1 G3V/3', 'C4,/1 D4k,/1 C4,/1 G3V/3 F3,/.5 Eb3,/.5 D3k/1.5 C3v/3.5'],
  dae: ['-/4.5 G4/1.5 C5/2.5 -/.5 Eb5/.5 D5/.5 C5/2', '-/.5 D5/2 C5/.5 Bb4/.5 G4t/3.5 -/5'],
  bass: ["C2p'/6 G2V,/6", "C2'/6 G2V,/2.5 C2/3.5"],
});

/** 장단. 한 글자가 한 박(엇모리는 한 분박). O 덩 K 쿵 k 여린 쿵 T 덕 t 여린 덕 g 기덕 r 더러러러 R 북통 딱 . 쉼 */
export const JANGDAN = {
  jinyang: ['O...tt', 'K...tt', 'K...tT', 'K...kk'],
  jungmori0: ['k...........', 'k.......t...', '............'],
  jungmori1: ['O.tk..k.T.k.', 'O..k.tk.T...', 'K.tk..k.g.k.', 'O..k..k.T.kk'],
  eotmori1: ['K..t.k..k.', 'O..t.k....', 'K..t.k..t.'],
  eotmori2: ['O..T.K..k.', 'O.kT.K.tK.', 'O..g.K..K.', 'O.rT.K..kt'],
  semachi: ['O..k.t', 'K..k.t', 'O.tk..', 'K..k.g'],
  gutgeori: ['O.gK.rK.gK.r', 'O.gK..K.gK.r'],
};
