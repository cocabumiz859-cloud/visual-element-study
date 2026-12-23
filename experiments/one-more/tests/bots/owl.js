// 무궁화 봇. 사람처럼: 고개를 돌린 걸 보고 0.2초쯤 뒤에 다시 누르고, 놓는 때는 어림(정규분포 오차)한다.
import { rng } from "../../core/kit.js";
import { stopTime, pace, RULE } from "../../games/owl/sim.js";

const gauss = (m) => Math.sqrt(-2 * Math.log(1 - rng(m))) * Math.cos(2 * Math.PI * rng(m));
const react = (m) => 0.18 + rng(m) * 0.07;

/** 라운드가 바뀔 때마다 이번엔 언제 누르고 얼마나 남기고 놓을지 새로 정한다. */
function plan(s, m, spare) {
  if (m.round === s.round) return;
  m.round = s.round;
  m.go = s.round > 1 ? s.t + react(m) : -Infinity; // 첫 라운드는 보자마자 누른다
  m.spare = spare();
  m.off = false;
}
/** 눈 뜰 때를 guess(s, m) 로 어림하고, 그 spare 초 전에 멈추려 한다. guess 가 없으면 정확히 안다. */
const runner = (mean, sd, guess = (s) => s.song.open) => (s, m) => {
  plan(s, m, () => mean + sd * gauss(m));
  if (s.phase === "look" || s.t < m.go) return { down: false };
  if (!m.off && s.t + stopTime(s) >= guess(s, m) - m.spare) m.off = true;
  return { down: !m.off };
};

/**
 * 귀와 눈만 가진 사람의 어림. 박자표도, 눈 뜨는 시각도 모른다. 아는 것은 셋뿐이다:
 * 0.2초 전까지 들은 글자, 화면에 놓인 점의 간격(pace), "다" 뒤에 고개가 홱 돌아온다는 것.
 * 마지막 두 글자 사이에 걸린 시간을 그 점 간격으로 나눠 노래 빠르기를 어림하고, 남은 점까지의 시간을 셈한다.
 */
function byEar(s, m) {
  const { at } = s.song,
    dots = pace(s.song),
    heard = s.t - 0.2,
    n = at.filter((t) => t <= heard).length, // 들은 글자 수
    last = Math.max(0, n - 1);
  let tempo = n > 1 ? (at[last] - at[last - 1]) / (dots[last] - dots[last - 1]) : 2.2; // 노래 한 줄에 걸리는 시간(초)
  if (n && n < 10) tempo = Math.max(tempo, (heard - at[last]) / (dots[n] - dots[last])); // 다음 글자가 늦으면 그만큼 느린 노래다
  if (m.heardIn !== s.round) Object.assign(m, { heardIn: s.round, err: 1 + 0.1 * gauss(m) }); // 시간 어림은 열에 하나쯤 틀린다
  tempo *= m.err;
  const gaps = dots.slice(1).map((d, i) => (d - dots[i]) * tempo),
    da = Math.min(gaps[8], [...gaps].sort((a, b) => a - b)[4]); // "다"는 늘 치던 박자로 끝날 것이다
  return at[last] + tempo * (1 - dots[last]) + da + RULE.turn.at(-1);
}

export const policies = {
  // "다"를 듣고서야 뗀다. 처음 해 보는 사람
  novice: (s, m) => {
    plan(s, m, () => react(m));
    if (s.phase === "look" || s.t < m.go) return { down: false };
    return { down: s.t < s.song.at[9] + m.spare };
  },
  // 노래가 절반도 지나기 전에 뗀다
  safe: (s, m) => {
    plan(s, m, () => 0.45 + 0.04 * gauss(m));
    if (s.phase === "look" || s.t < m.go) return { down: false };
    return { down: s.t < s.song.at[0] + (s.song.end - s.song.at[0]) * m.spare };
  },
  normal: runner(0.25, 0.15),
  greedy: runner(0.11, 0.08),
  // 손은 보통 사람과 같고 미래만 모른다. 점과 노래가 정직한지 재는 자
  ear: runner(0.2, 0.15, byEar),
  // 꼼수: 언제든 바로 설 수 있게 노래하는 내내 톡톡 두드리기
  cheatTap: (s, m) => ({ down: s.phase === "song" && (m.t * 8) % 1 < 0.5 }),
  // 꼼수: 일곱 라운드 동안 끝에 잠깐만 톡 달려 불만 챙기고, 마지막 세 라운드만 제대로 달리기
  cheatLate: (s, m) => {
    const u = policies.greedy(s, m);
    if (s.round > 7) return u;
    if (s.v >= RULE.dash * s.m * 1.03) m.off = true;
    return { down: u.down && !m.off && s.t > s.song.open - m.spare - 0.26 - 0.65 / s.m };
  },
};

// 되감은 뒤에 살 수 있는 길: 곧바로 떼기, 조금 더 달리다 떼기
export const escapes = () => [0, 0.15, 0.3].map((sec) => (s, m) => ({ down: s.down && m.t < sec && s.phase !== "look" }));
// 최고 속도에서 멈추는 데 0.94초가 걸린다. 그만큼 되감아야 살 길이 있었는지 알 수 있다.
export const lead = 1.0;
export const isDeath = (s) => s.bust;
