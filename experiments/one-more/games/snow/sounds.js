// 소리 재료. 파일은 하나도 없고 모두 계산으로 굽는다.
// 가락: 자진모리(셋잇단 넷)에 북 → 거문고 → 꽹과리 → 가야금 → 징을 한 겹씩 얹는다. 음은 모두 레(D) 평조라 무엇이 겹쳐도 어울린다.
import {
  noise, tone, fm, modal, material, filt, env, mul, drive, norm, mix, fade, pluck, impact, whoosh, seeded,
} from "../../core/dsp.js";

const TAU = Math.PI * 2;
export const ROOT = 62; // 가야금·종의 기준음 D4 (미디 번호)
const D2 = 73.42,
  D4 = 293.66,
  D5 = 587.33;
const burst = (sec, f, q, a, d, seed, type = "bp") => env(filt(noise(sec, "white", seed), type, f, q), 0.0005, a, d);
const done = (x, peak = 0.9, tail = 0.02) => norm(fade(x, 0.0004, tail), peak);
/** 와작: 처음 0.1초에 몰려 터지고(빽빽하게) 뒤는 드문드문. n 조각 */
function smash(kind, n, sec, f, seed, k = 1.6) {
  const r = seeded(seed),
    parts = [[burst(0.08, 2000, 0.7, 0.003, 0.05, seed, "hp"), 0.7]];
  for (let i = 0; i < n; i++) {
    const t = i < n * 0.55 ? r() ** 1.5 * 0.11 : 0.06 + r() ** 1.5 * sec * 0.62,
      late = 1 - (t / sec) * 0.7;
    parts.push([
      modal(Math.min(0.42, sec - t), material(kind, f * (0.6 + r() * 2.1), { seed: seed + i, decay: 0.3 + r() * 0.6 }), seed + i),
      (0.3 + r() * 0.35) * late, t,
    ]);
  }
  return drive(norm(mix(...parts), 1), k);
}

/** 여기저기서 떨어지는 조각들. sec 동안 n 번, 갈수록 뜸하고 작게 */
function rain(kind, n, sec, f, seed) {
  const r = seeded(seed),
    parts = [];
  for (let i = 0; i < n; i++) {
    const t = 0.03 + r() ** 1.4 * (sec - 0.2),
      size = 0.6 + r() * 1.6;
    parts.push([
      modal(0.16, material(kind, f * size, { seed: seed + i, decay: 0.7 }), seed + i), (0.25 + r() * 0.5) * (1 - t / sec), t,
    ]);
  }
  return mix(...parts);
}

export default {
  // ================================================================ 구르기
  /** 눈 밟는 뽀드득 알갱이가 이어지는 반복음. 빨리 틀수록 빨리 구른다 */
  crunch() {
    const r = seeded(61),
      parts = [];
    for (let i = 0; i < 96; i++) {
      const f = 520 + r() ** 1.6 * 1900,
        d = 0.006 + r() * 0.02;
      parts.push([burst(d * 3, f, 1.6, d * 0.3, d, 100 + i), 0.18 + r() ** 2.5 * 0.9, (i + r() * 0.9) * 0.0185]);
    }
    return norm(fade(mix(...parts), 0.003, 0.004), 0.8);
  },
  /** 뽀드득: 눈이 눌리며 걸렸다 미끄러졌다 하는 마찰음 */
  squeak() {
    const sec = 0.24,
      src = tone(sec, (t) => 118 + 70 * (t / sec) + 14 * Math.sin(t * 90), "saw"),
      hiss = noise(sec, "white", 8);
    for (let i = 0; i < src.length; i++) src[i] = src[i] * 0.6 + hiss[i] * 0.5;
    const x = mix([filt(src, "bp", 940, 3), 1], [filt(src, "bp", 1650, 3.4), 0.7], [filt(src, "lp", 420), 0.16]);
    return done(mul(x, (t) => Math.sin((Math.PI * t) / sec) ** 0.7 * (0.55 + 0.45 * Math.sin(TAU * 17 * t) ** 2)), 0.85);
  },
  /** 퍽: 눈덩이가 부서지는 소리 */
  puff() {
    return done(
      mix(
        [burst(0.26, 780, 0.7, 0.006, 0.13, 3, "lp"), 1.3],
        [env(tone(0.2, (t) => 150 * Math.exp(-t * 9) + 60), 0.002, 0.01, 0.13), 0.8],
        [burst(0.12, 1900, 0.9, 0.002, 0.06, 4), 0.4],
      ),
    );
  },

  // ================================================================ 부수기: 재질마다
  wood() {
    return done(
      mix(
        [smash("wood", 34, 0.55, 300, 71, 2.4), 1],
        [burst(0.14, 1300, 0.8, 0.004, 0.07, 5), 0.5],
        [rain("wood", 9, 0.6, 420, 72), 0.5],
        [burst(0.1, 420, 1.1, 0.004, 0.07, 6), 0.8],
      ),
    );
  },
  soft() {
    return done(
      mix(
        [burst(0.34, 620, 0.7, 0.012, 0.19, 7, "lp"), 1.4],
        [env(tone(0.24, (t) => 210 * Math.exp(-t * 12) + 78), 0.001, 0.01, 0.15), 0.7],
        [burst(0.18, 1500, 1.2, 0.003, 0.09, 9), 0.55],
      ),
    );
  },
  plate() {
    return done(mix([smash("plate", 34, 0.75, 700, 73), 1], [burst(0.09, 640, 1, 0.003, 0.06, 10), 0.6]));
  },
  steel() {
    const x = mix(
      [modal(0.7, material("steel", 168, { seed: 4, decay: 0.55 })), 0.9],
      [modal(0.5, material("steel", 291, { seed: 6, decay: 0.4 }), 9), 0.6, 0.018],
      [rain("steel", 6, 0.6, 700, 74), 0.35],
      [burst(0.12, 1500, 0.8, 0.004, 0.07, 11), 0.7],
    );
    return done(drive(x, 2.2));
  },
  stone() {
    return done(
      mix(
        [smash("stone", 40, 0.7, 200, 75, 2.6), 1],
        [burst(0.22, 380, 0.8, 0.008, 0.14, 12), 1],
        [rain("stone", 12, 0.75, 330, 76), 0.6],
      ),
    );
  },
  glass() {
    return done(mix([smash("glass", 32, 0.85, 780, 77), 1], [burst(0.07, 900, 0.9, 0.003, 0.05, 13), 0.55]));
  },
  ice() {
    return done(mix([smash("ice", 34, 0.7, 600, 78), 1], [burst(0.1, 700, 0.9, 0.003, 0.06, 14), 0.5]));
  },

  /** 쿵, 그리고 집채만 한 것을 부술 때의 콰앙 */
  thud() {
    return impact(0.45, 22);
  },
  boom() {
    return done(
      mix(
        [impact(1, 23), 1],
        [burst(0.4, 520, 0.7, 0.012, 0.24, 24, "lp"), 0.7],
        [env(tone(0.5, (t) => 230 * Math.exp(-t * 14) + 88), 0.001, 0.02, 0.3), 0.55],
      ),
    );
  },
  /** 닿는 순간의 딱 */
  knock() {
    return done(
      mix([modal(0.09, material("wood", 520, { seed: 2 })), 0.8], [burst(0.012, 2400, 0.8, 0.0008, 0.008, 15), 0.7]), 0.85,
      0.005,
    );
  },
  /** 우수수: 파편이 눈밭에 떨어진다 */
  patter() {
    return done(filt(mix([rain("stone", 16, 0.8, 300, 79), 1], [rain("wood", 9, 0.8, 380, 80), 0.6]), "lp", 2600), 0.7);
  },

  // ================================================================ 금색, 될까 안 될까
  /** 띵: 빨강이 금색이 되는 종소리 */
  ding() {
    return done(
      mix(
        [modal(1, material("bell", D5, { seed: 5, decay: 0.55 })), 1],
        [modal(0.05, material("glass", 1760, { decay: 0.1 })), 0.25],
      ),
      0.8,
      0.05,
    );
  },
  /** 숨 막히는 떨림(반복). 틀 때 점점 높여 간다. 떨림의 골에서 이어 붙어 매듭이 없다 */
  tense() {
    return norm(
      mul(
        mix([tone(0.8, 440, "tri"), 0.8], [tone(0.8, 466.2, "tri"), 0.6], [tone(0.8, 880, "sine"), 0.25]),
        (t) => Math.sin(Math.PI * 12.5 * t) ** 2,
      ),
      0.7,
    );
  },
  /** 두근 */
  heart() {
    return done(
      mix(
        [env(tone(0.2, (t) => 92 * Math.exp(-t * 7) + 42), 0.004, 0.01, 0.13), 1],
        [env(tone(0.12, (t) => 190 * Math.exp(-t * 9) + 80), 0.003, 0.005, 0.07), 0.5],
      ),
    );
  },
  whoosh() {
    return whoosh(0.34, 260, 1500, false, 32);
  },
  /** 출발: 땅을 박차는 소리 */
  launch() {
    return done(
      mix([whoosh(0.36, 240, 1700, true, 33), 0.7], [impact(0.35, 34), 0.8], [burst(0.2, 900, 0.8, 0.004, 0.12, 35), 0.5]),
    );
  },

  // ================================================================ 박살
  /** 쩍 */
  crack() {
    return done(
      mix(
        [burst(0.02, 2600, 0.7, 0.001, 0.012, 16, "hp"), 0.8],
        [modal(0.12, material("ice", 520, { seed: 3, decay: 0.6 })), 0.9],
        [env(tone(0.08, (t) => 330 * Math.exp(-t * 26) + 90), 0.0006, 0.004, 0.05), 0.8],
      ),
      0.95,
      0.01,
    );
  },
  /** 와르르 */
  collapse() {
    return done(
      mix(
        [smash("ice", 62, 1.3, 520, 81, 1.8), 1],
        [impact(0.9, 36), 0.75],
        [rain("ice", 14, 1.3, 760, 82), 0.5, 0.12],
        [burst(0.5, 480, 0.7, 0.02, 0.3, 17, "lp"), 0.8],
      ),
      0.95,
      0.06,
    );
  },
  /** 토끼 뿅, 그리고 깡충 */
  boing() {
    const x = fm(0.26, (t) => 300 + 760 * (1 - Math.exp(-t * 15)), 1, (t) => 1.1 * Math.exp(-t * 12));
    return done(env(x, 0.004, 0.03, 0.2), 0.8);
  },
  hop() {
    return done(
      mix([env(tone(0.09, (t) => 430 + 3800 * t), 0.003, 0.012, 0.06), 1], [burst(0.07, 900, 0.8, 0.003, 0.04, 18), 0.45]), 0.7,
      0.01,
    );
  },

  // ================================================================ 장단과 가락
  /** 북: 가죽이 출렁 */
  buk() {
    return done(
      mix(
        [env(tone(0.5, (t) => 84 + 80 * Math.exp(-t * 34)), 0.001, 0.012, 0.36), 1],
        [env(tone(0.26, (t) => 176 + 120 * Math.exp(-t * 46)), 0.001, 0.004, 0.15), 0.5],
        [burst(0.05, 850, 0.8, 0.002, 0.03, 19), 0.4],
      ),
    );
  },
  /** 장구 채편: 덕 */
  deok() {
    return done(
      mix(
        [
          modal(0.16, [
            { f: 415, g: 1, d: 0.11 }, { f: 668, g: 0.7, d: 0.085 }, { f: 1010, g: 0.5, d: 0.06 },
            { f: 1530, g: 0.35, d: 0.045 },
          ]),
          1,
        ],
        [burst(0.02, 2300, 0.7, 0.001, 0.012, 20), 0.55],
      ),
      0.85,
      0.01,
    );
  },
  /** 꽹과리 */
  kkwaeng() {
    return done(
      drive(
        modal(
          0.36,
          [
            [548, 1, 0.34], [861, 0.8, 0.3], [1232, 0.7, 0.24], [1694, 0.5, 0.18], [2210, 0.35, 0.13], [3015, 0.18, 0.08],
          ].map(([f, g, d]) => ({ f, g, d })),
        ),
        1.8,
      ),
      0.8,
      0.03,
    );
  },
  /** 징: 부풀었다 길게 가라앉는다 */
  jing() {
    return done(
      mul(
        mix(
          [fm(1.7, 146.8, 1.414, (t) => 2.6 * Math.exp(-t * 2)), 1],
          [fm(1.7, 220.6, 1.99, (t) => 1.4 * Math.exp(-t * 3)), 0.4],
        ),
        (t) => Math.min(1, t / 0.012) * (0.75 + 0.25 * Math.min(1, t / 0.12)) * Math.exp(-t * 2.4),
      ),
      0.85,
      0.08,
    );
  },
  /** 거문고 낮은 줄과 가야금 */
  geomungo() {
    return done(
      env(
        drive(
          mix(
            [pluck(0.62, D2, 0.22, 0.992, 41), 1],
            [pluck(0.4, D2 * 2, 0.3, 0.985, 42), 0.6],
            [burst(0.03, 420, 1, 0.001, 0.02, 43), 0.4],
          ),
          1.5,
        ),
        0.001,
        0.03,
        0.8,
      ),
      0.85,
      0.06,
    );
  },
  gayageum() {
    return done(
      env(mix([pluck(0.8, D4, 0.5, 0.9955, 44), 1], [pluck(0.35, D4 * 2, 0.4, 0.985, 45), 0.35]), 0.001, 0.02, 1.1), 0.85, 0.06,
    );
  },
};
