// 무궁화 봇. 사람처럼: 고개를 돌린 걸 보고 0.2초쯤 뒤에 다시 누르고, 놓는 때는 어림(정규분포 오차)한다.
import { rng } from "../../core/kit.js";
import { stopTime } from "../../games/owl/sim.js";

const gauss = (m) => Math.sqrt(-2 * Math.log(1 - rng(m))) * Math.cos(2 * Math.PI * rng(m));
const react = (m) => 0.18 + rng(m) * 0.07;

/** 라운드가 바뀔 때마다 이번엔 언제 누르고 얼마나 남기고 놓을지 새로 정한다. */
function plan(s, m, spare) {
  if (m.round === s.round) return;
  m.round = s.round;
  m.go = s.round > 1 ? s.t + react(m) : 0;
  m.spare = spare();
  m.off = false;
}
/** "눈 뜨기 spare 초 전에 멈추자"고 어림하며 달린다. */
const runner = (mean, sd) => (s, m) => {
  plan(s, m, () => mean + sd * gauss(m));
  if (s.phase === "look" || s.t < m.go) return { down: false };
  if (!m.off && s.t + stopTime(s) >= s.song.open - m.spare) m.off = true;
  return { down: !m.off };
};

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
};

// 되감은 뒤에 살 수 있는 길: 곧바로 떼기, 조금 더 달리다 떼기
export const escapes = () => [0, 0.15, 0.3].map((sec) => (s, m) => ({ down: s.down && m.t < sec && s.phase !== "look" }));
// 최고 속도에서 멈추는 데 0.94초가 걸린다. 그만큼 되감아야 살 길이 있었는지 알 수 있다.
export const lead = 1.0;
export const isDeath = (s) => s.bust;
