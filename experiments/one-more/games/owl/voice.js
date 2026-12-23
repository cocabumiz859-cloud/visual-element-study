// 부엉이의 노랫소리. 소리 나는 대로 부른다: 무·궁·화·꼬·치·피·어·씀·니·다. 음은 라라라솔미 라라라솔미.
// 톱니파(목청)를 울림통 셋(모음)에 통과시키고, 앞에 콧소리·터짐·마찰(자음)을 붙인다.
import { SR, len, noise, tone, filt, env, mul, gain, drive, norm, mix, fade } from "../../core/dsp.js";

const TAU = Math.PI * 2;
const { sin, exp, min, max } = Math;
const clamp = (v) => min(1, max(0, v));

const LA = 146.8; //      D3
const SOL = 130.8; //     C3
const MI = 110; //        A2
const SIZE = 0.86; //     몸집. 울림통이 클수록 낮은 소리가 난다
const SHORT = 0.52; //    글자의 길이(초). 실제로는 박자에 맞춰 audio.js 가 잘라 낸다
const LONG = 1.12; //     길게 끌 수 있는 글자("무"와 "니")의 길이
const LOUD = 0.2; //      글자마다 맞추는 평균 크기

/** 모음마다 울림 셋의 높이(Hz)와 크기 */
const VOWEL = {
  u: { hz: [330, 740, 2350], g: [1, 0.6, 0.15] }, //   우
  o: { hz: [460, 800, 2450], g: [1, 0.8, 0.18] }, //   오
  a: { hz: [810, 1260, 2650], g: [1.2, 1.1, 0.5] }, // 아
  i: { hz: [300, 2220, 2950], g: [1, 1.1, 0.8] }, //   이
  eo: { hz: [610, 1010, 2550], g: [1.1, 0.9, 0.3] }, // 어
  eu: { hz: [380, 1320, 2450], g: [1, 0.8, 0.3] }, //  으
};
const SHARP = [7, 9, 10]; //        울림 셋의 뾰족한 정도
const NASAL = [0.8, 0.1, 0.05]; //  입을 다물고 코로 울리는 동안의 크기(ㅁ, ㄴ)

/**
 * 글자 하나. note 음(Hz), vowel 모음.
 *  from  입이 열리기 시작할 때의 울림(자음의 자리), glide 거기서 모음까지 미끄러지는 시간(초)
 *  mute  콧소리로 시작하는 시간, late 목청이 울리기 시작하는 때, breath 숨소리
 *  puff  [파형, 크기] 자음의 터짐·마찰, fall 끝이 처지는 정도, sec 길이
 */
function syllable(note, vowel, { from, glide = 0.02, mute = 0, late = 0, breath = 0.05, puff, fall = 0, sec = SHORT }) {
  const { hz, g } = VOWEL[vowel];
  const pitch = (t) => {
    const scoop = 1 - 0.09 * exp(-t / 0.035); // 아래에서 떠올리며 시작
    const tremble = 1 + 0.007 * sin(TAU * 5.3 * t) * min(1, t * 4);
    return note * scoop * tremble * (1 - fall * max(0, t - 0.12) ** 1.5);
  };
  // 목청: 톱니를 둥글리고 숨을 섞는다
  const throat = tone(sec, pitch, "saw");
  const air = noise(sec, "white", 9 + note);
  let soft = 0;
  for (let i = 0; i < throat.length; i++) {
    const t = i / SR;
    soft += (throat[i] - soft) * 0.45;
    throat[i] = (soft * 1.2 + air[i] * breath) * clamp((t - late) / 0.01) * (1 - 0.3 * min(1, t));
  }
  // 입: 자음의 자리에서 모음의 자리로
  const parts = hz.map((f, k) => {
    const start = from[k];
    const y = filt(throat, "bp", (t) => (f + (start - f) * exp(-max(0, t - mute) / glide)) * SIZE, SHARP[k]);
    return [mute ? mul(y, (t) => lerp(NASAL[k], g[k], clamp((t - mute) / 0.018))) : gain(y, g[k])];
  });
  // 가슴 울림과, 부엉부엉하는 휘파람
  const hoot = env(tone(sec, (t) => 2 * pitch(t)), 0.03, 0.1, 1.4); // prettier-ignore
  mul(hoot, (t) => clamp((t - late - mute) / 0.05));
  const x = mix(...parts, [filt(throat, "lp", 260), 0.09], [hoot, 0.1]);
  gain(x, LOUD / rms(x, max(late, mute) + 0.02, 0.3));
  return fade(drive(puff ? mix([x], puff) : x, 1.5), 0.002, 0.03);
}
const lerp = (a, b, k) => a + (b - a) * k;
function rms(x, from, to) {
  const a = len(from);
  const b = len(to);
  let e = 0;
  for (let i = a; i < b; i++) e += x[i] * x[i];
  return Math.sqrt(e / (b - a));
}
/** 터지거나 갈리는 자음. f 가운데 높이, q 좁은 정도, d 사라지는 시간 */
const burst = (sec, f, q, d) => fade(env(filt(noise(sec, "white", 5), "bp", f, q), 0.0008, sec * 0.35, d), 0.0005, 0.004);

export default {
  v0: () => syllable(LA, "u", { from: [250, 900, 2200], mute: 0.045, sec: LONG }), // 무
  v1: () => syllable(LA, "u", { from: [260, 1150, 2200], late: 0.012, puff: [burst(0.022, 1050, 2, 0.014), 0.9] }), // 궁
  // 화: 오에서 아로 천천히
  v2: () =>
    syllable(LA, "a", {
      from: [430, 760, 2450],
      glide: 0.055,
      late: 0.022,
      breath: 0.09,
      puff: [burst(0.07, 820, 1.2, 0.05), 0.75],
    }),
  v3: () => syllable(SOL, "o", { from: [330, 1250, 2300], late: 0.02, puff: [burst(0.026, 1500, 1.6, 0.014), 1.3] }), // 꼬
  v4: () => syllable(MI, "i", { from: [260, 1900, 2800], late: 0.042, puff: [burst(0.06, 3300, 1.2, 0.04), 0.8] }), // 치
  v5: () => syllable(LA, "i", { from: [260, 1500, 2500], late: 0.04, puff: [burst(0.055, 1500, 0.7, 0.035), 1.1] }), // 피
  v6: () => syllable(LA, "eo", { from: [420, 1500, 2600], glide: 0.03, late: 0.004 }), // 어
  v7: () => syllable(LA, "eu", { from: [300, 1600, 2500], late: 0.056, puff: [burst(0.075, 5200, 0.9, 0.06), 0.7] }), // 씀
  v8: () => syllable(SOL, "i", { from: [250, 1550, 2500], mute: 0.04, sec: LONG }), // 니
  // 다: 길게 끌면 으스스하게 처진다
  v9: () =>
    syllable(MI, "a", {
      from: [330, 1750, 2700],
      glide: 0.028,
      late: 0.008,
      breath: 0.08,
      puff: [burst(0.016, 2900, 1.1, 0.01), 1.1],
      fall: 0.16,
    }),
  /** 글자 끝을 닫는 콧소리(궁, 씀) */
  hum: () => fade(norm(filt(tone(0.15, LA, "saw"), "lp", 300, 1.2), 0.6), 0.012, 0.03),
};
