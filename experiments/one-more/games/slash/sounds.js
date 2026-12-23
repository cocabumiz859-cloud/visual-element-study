// 소리 재료. 음원 없이 전부 계산으로 만든다.
//   겨눔: 숨을 들이켬 + 짧게 뜯는 가야금(걸릴 때마다 한 음씩 오른다)
//   획:   쇳소리 섞인 바람 + 종이 가르는 소리 → 정적 → 칼집 "착" → 젖은 먹 "퍽" + 가야금 상행 → 큰북·징
import * as D from "../../core/dsp.js";
const { drive, env, fade, filt, material, mix, modal, mul, noise, norm, pluck, tone } = D;
const TAU = Math.PI * 2;
const { exp, sin, PI } = Math;

// ---- 재료 짓는 틀 --------------------------------------------------------------
/** 크기 곡선을 씌운다. shape = [커지는 초, 버티는 초, 사라지는 초] 또는 t→크기 함수 */
const shaped = (x, shape) => (typeof shape === "function" ? mul(x, shape) : env(x, ...shape));
/** 걸러 낸 잡음 한 덩이. band = [lp·bp·hp, 주파수(숫자나 t→Hz), 뾰족함] */
const hiss = (sec, color, seed, band, shape) => shaped(filt(noise(sec, color, seed), ...band), shape);
/** 음정이 있는 한 덩이. f 는 숫자나 t→Hz */
const hum = (sec, f, shape) => shaped(tone(sec, f), shape);
/** 마무리: 단단하게 찌그러뜨리고(grit), 앞뒤를 다듬고(open·close 초), 가장 큰 순간을 level 로 맞춘다. */
const finish = (x, { level, grit = 0, open = 0.0005, close = 0.02 }) =>
  norm(fade(grit ? drive(x, grit) : x, open, close), level);

// ---- 가야금: 계면조. 낮은·가운데·높은 세 줄을 구워 두고 가까운 것을 조금 빠르게/느리게 튼다
const STRINGS = [220, 440, 880];
/** i 번째 음을 뜯는다. dry=true 면 짧게 끊은 음(겨눌 때). */
export function gaya(snd, i, { dry, ...o } = {}) {
  const f = D.hz(Math.min(i, 15), 57, "gyemyeon");
  const k = f < 311 ? 0 : f < 640 ? 1 : 2;
  snd.play((dry ? "tick" : "gaya") + k, { det: 0.004, gap: 0, ...o, rate: f / STRINGS[k] });
}
/** 명주실 줄: 뜯는 손끝 + 줄 + 오동나무 울림통. */
function string(f, sec, bright, damped) {
  const low = pluck(sec, f, bright, damped ? 0.985 : 0.9965, 5);
  const high = pluck(sec * 0.6, f * 2.004, bright * 0.7, 0.99, 6);
  const nail = hiss(0.018, "white", 8, ["bp", 2300, 0.9], [0.0003, 0.001, 0.012]);
  const box = shaped(
    modal(0.16, [{ f: 188, g: 1, d: 0.12 }, { f: 402, g: 0.7, d: 0.08 }, { f: 655, g: 0.35, d: 0.05 }]),
    [0.001, 0.004, 0.1],
  );
  const x = env(mix([low, 1], [high, 0.2], [nail, 0.34], [box, 0.3]), 0.0008, 0.015, sec * (damped ? 0.8 : 0.95));
  return finish(x, { level: 0.85, open: 0.0004, close: 0.05 });
}

// ---- 재질 ---------------------------------------------------------------------
/** 물방울 하나: 짧게 올라가는 소리. */
const drip = (f, sec = 0.05) => hum(sec, (t) => f * (1 + 1.5 * (t / sec) ** 2), [0.002, 0.004, sec * 0.8]);
/** 젖은 먹이 터지는 "퍽". */
function splash(seed, low) {
  const r = D.seeded(seed);
  const hit = hiss(0.16, "white", seed, ["lp", (t) => 4200 * exp(-t * 42) + 260, 0.9], [0.0006, 0.004, 0.11]);
  const body = hum(0.2, (t) => low * 2.1 * exp(-t * 34) + low, [0.001, 0.008, 0.13]);
  const mid = hiss(0.09, "pink", seed + 1, ["bp", (t) => 900 * exp(-t * 14) + 320, 1.6], [0.001, 0.006, 0.06]);
  const parts = [[hit, 0.8], [body, 0.95], [mid, 1.5]];
  for (let i = 0; i < 4; i++) {
    parts.push([drip(480 + r() * 900, 0.03 + r() * 0.03), 0.1 + r() * 0.12, 0.03 + r() * 0.11]);
  }
  return finish(mix(...parts), { level: 0.9, grit: 2.1, open: 0.0004, close: 0.02 });
}
/** 가죽 북. f 바닥 높이, sec 여운, slap 채 소리 */
function hide(f, sec, slap, seed) {
  const mode = (k, d) => hum(sec, (t) => f * k * (1 + 0.55 * exp(-t * 38)), [0.0015, 0.01, sec * d]);
  const stick = hiss(0.05, "white", seed, ["lp", 1900, 0.8], [0.0005, 0.002, 0.03]);
  const skin = hiss(0.14, "pink", seed + 1, ["bp", f * 5.4, 1.2], [0.001, 0.006, 0.09]);
  const x = mix(
    [mode(1, 0.9), 1], [mode(1.59, 0.45), 0.5], [mode(2.14, 0.3), 0.34], [mode(3.6, 0.12), 0.24],
    [skin, 2], [stick, slap],
  );
  return finish(x, { level: 0.92, grit: 2.6, open: 0.0004, close: 0.05 });
}

export default {
  gaya0: () => string(220, 1.35, 0.6),
  gaya1: () => string(440, 1.15, 0.58),
  gaya2: () => string(880, 0.85, 0.55),
  tick0: () => string(220, 0.3, 0.8, true),
  tick1: () => string(440, 0.26, 0.72, true),
  tick2: () => string(880, 0.2, 0.62, true),

  // ---- 누름: 거꾸로 빨려 드는 숨. 끝에서 뚝 끊긴다
  breath: () => {
    const n = 0.36;
    const throat = filt(noise(n, "pink", 12), "bp", (t) => 300 + 1500 * (t / n) ** 2.2, 1.3);
    const teeth = filt(noise(n, "white", 13), "bp", (t) => 1100 + 2600 * (t / n) ** 2, 1.1);
    const x = mul(mix([throat, 1], [teeth, 0.16]), (t) => (t / n) ** 2.4);
    return finish(x, { level: 0.8, open: 0.004, close: 0.014 });
  },
  // 칼자루 쥐는 소리: 가죽 끈 바스락 + 나무
  grip: () => {
    const wood = modal(0.1, material("wood", 430, { decay: 0.7 }));
    const strap = hiss(0.05, "white", 4, ["bp", 1500, 0.9], [0.002, 0.006, 0.03]);
    const rub = hiss(0.03, "white", 14, ["bp", 2400, 0.9], [0.001, 0.002, 0.02]);
    return finish(mix([wood, 0.8], [strap, 0.5], [rub, 0.4, 0.028]), { level: 0.7, open: 0.0005, close: 0.01 });
  },

  // ---- 놓음: 바람을 가르는 획. 쇳소리는 잡음에 살짝만 섞는다
  whip: () => {
    const n = 0.18;
    const sweep = (t) => 700 + 4300 * exp(-((t - 0.035) ** 2) / 0.0008) + 500 * exp(-t * 12);
    const air = hiss(n, "white", 3, ["bp", sweep, 1.1], (t) => Math.min(1, t / 0.008) * exp(-t * 24));
    const low = hiss(n, "pink", 5, ["bp", (t) => 560 * exp(-t * 12) + 190, 1.2], [0.003, 0.012, 0.1]);
    const steel = modal(0.18, [2150, 2790, 3620, 4480].map((f, i) => ({ f, g: 0.5 - i * 0.09, d: 0.14 - i * 0.02 })), 9);
    env(steel, 0.003, 0.01, 0.11);
    const push = hum(0.1, (t) => 210 * exp(-t * 20) + 92, [0.0015, 0.008, 0.07]);
    const x = mix([air, 1.1], [low, 1.5], [steel, 0.13], [push, 0.75]);
    return finish(x, { level: 0.95, grit: 1.8, open: 0.0006, close: 0.03 });
  },
  // 종이가 갈라지는 "촤악": 불규칙한 알갱이가 빽빽하다가 성글어진다
  tear: () => {
    const n = 0.2;
    const r = D.seeded(77);
    const x = new Float32Array(D.len(n));
    for (let t = 0; t < n - 0.004; t += 0.0004 + r() * 0.0022 * (1 + t * 9)) {
      const at = Math.floor(t * D.SR);
      const loud = (0.4 + r() * 0.6) * (r() < 0.5 ? -1 : 1);
      const long = 14 + r() * 46;
      for (let i = 0; i < long * 3; i++) x[at + i] += loud * exp(-i / (long * 0.4)) * sin(i * (0.24 + r() * 0.05));
    }
    const paper = filt(filt(x, "hp", 900), "lp", 7600);
    mul(paper, (t) => Math.min(1, t / 0.006) * exp(-t * 19));
    return finish(paper, { level: 0.85, open: 0.0005, close: 0.02 });
  },

  // ---- 착: 칼이 미끄러져 들어가 코등이가 칼집에 닿는다. HIT 초 뒤에 닿는다(view.js 의 CLICK 과 같은 값)
  sheath: () => {
    const HIT = 0.055;
    const slide = hiss(HIT, "white", 21, ["bp", (t) => 1700 + 46000 * t, 2], (t) => (t / HIT) ** 1.6);
    const knock = modal(0.2, material("wood", 610, { decay: 1.1, seed: 5 }));
    const metal = modal(0.22, [{ f: 1760, g: 0.5, d: 0.09 }, { f: 2630, g: 0.36, d: 0.07 }, { f: 3910, g: 0.2, d: 0.05 }], 6);
    const base = hum(0.12, (t) => 130 + 160 * exp(-t * 60), [0.0008, 0.006, 0.08]);
    const snap = hiss(0.014, "white", 22, ["hp", 1500], [0.0002, 0.001, 0.01]);
    const x = mix([slide, 0.24], [knock, 1, HIT], [metal, 0.4, HIT], [base, 0.7, HIT], [snap, 0.8, HIT]);
    return finish(x, { level: 0.95, grit: 1.7, open: 0.001, close: 0.02 });
  },

  // ---- 터짐
  pop0: () => splash(31, 104),
  pop1: () => splash(47, 92),
  pop2: () => splash(63, 118),
  // 마지막 하나: 온 종이에 쫙 끼얹는 먹. 휴대폰에서도 크게 들리도록 가운데 소리(0.5~4kHz)를 두텁게
  burst: () => {
    const n = 0.62;
    const r = D.seeded(91);
    const crack = hiss(0.05, "white", 92, ["bp", 2100, 0.7], [0.0003, 0.003, 0.035]);
    const slosh = (t) => exp(-t * 11) * (0.7 + 0.3 * sin(t * 150) * exp(-t * 6));
    const wash = hiss(n, "white", 93, ["lp", (t) => 5200 * exp(-t * 9) + 420, 0.8], slosh);
    const body = hum(0.4, (t) => 230 * exp(-t * 22) + 74, [0.001, 0.02, 0.3]);
    const thick = hiss(0.2, "pink", 94, ["bp", (t) => 760 * exp(-t * 8) + 260, 1.3], [0.001, 0.02, 0.15]);
    const parts = [[crack, 1.3], [wash, 1.25], [body, 1.7], [thick, 2.2]];
    for (let i = 0; i < 13; i++) {
      parts.push([drip(420 + r() * 1300, 0.025 + r() * 0.035), 0.26 * r() + 0.1, 0.1 + r() ** 1.4 * 0.45]);
    }
    return finish(mix(...parts), { level: 0.97, grit: 3.2, open: 0.0003, close: 0.04 });
  },
  // 큰북과 징: 큰 획의 마침표
  drum: () => hide(68, 0.95, 1.2, 6),
  // 한 번 치면 우웅 하고 부풀었다가 물결치며 스러진다. 배음마다 조금 어긋난 짝이 있어 맥놀이가 생긴다
  jing: () => {
    const partials = [131, 196, 262.6, 349, 415, 523, 622, 784, 1046, 1310].flatMap((f, i) => {
      const g = 0.8 ** Math.abs(i - 2);
      return [{ f, g, d: 2.2 / (1 + i * 0.2) }, { f: f * 1.0058 + 0.8, g: 0.62 * g, d: 2 / (1 + i * 0.22) }];
    });
    const bronze = mul(modal(2.3, partials, 8), (t) => (0.3 + 0.7 * Math.min(1, t / 0.12)) * exp(-t * 1.5));
    const mallet = hiss(0.12, "pink", 17, ["lp", 1400], [0.002, 0.012, 0.08]);
    return finish(mix([bronze, 1], [mallet, 0.5]), { level: 0.85, open: 0.002, close: 0.3 });
  },
  // 점수가 자리에 앉는 소리
  tock: () => D.tap("wood", 760, { sec: 0.14, hard: 0.35, decay: 0.9 }),
  // 헛침: 바람만 훅
  whiff: () => {
    const sweep = (t) => 240 + 620 * exp(-((t - 0.09) ** 2) / 0.006);
    const air = hiss(0.42, "pink", 6, ["bp", sweep, 0.9], (t) => Math.min(1, t / 0.05) * exp(-t * 7));
    return finish(air, { level: 0.85, open: 0.002, close: 0.03 });
  },

  // ---- 도깨비
  // 쨍: 칼을 치켜든다. 멀리서도 들리되 귀를 찌르지 않게 여러 겹을 살짝 어긋나게
  raise: () => {
    const loud = [1, 0.8, 0.62, 0.34, 0.3, 0.14];
    const long = [0.42, 0.4, 0.3, 0.22, 0.2, 0.12];
    const ping = modal(0.5, [1240, 1253, 1870, 2412, 2436, 3310].map((f, i) => ({ f, g: loud[i], d: long[i] })), 11);
    const scrape = hiss(0.07, "white", 24, ["bp", (t) => 1500 + 30000 * t, 2.4], (t) => t / 0.07);
    const tip = hiss(0.02, "white", 25, ["bp", 2600, 0.8], [0.0004, 0.001, 0.012]);
    return finish(mix([scrape, 0.3], [ping, 1, 0.05], [tip, 0.5, 0.05]), { level: 0.85, open: 0.001, close: 0.04 });
  },
  // 내려친 칼이 빗나가 땅을 친다
  swing: () => {
    const swoop = (t) => sin(PI * Math.min(1, t / 0.13)) ** 1.4;
    const air = hiss(0.17, "white", 28, ["bp", (t) => 1700 * exp(-t * 9) + 300, 1], swoop);
    const thud = hum(0.12, (t) => 150 * exp(-t * 20) + 70, [0.002, 0.004, 0.08]);
    const dirt = hiss(0.09, "pink", 29, ["lp", 1300], [0.001, 0.004, 0.06]);
    return finish(mix([air, 1], [thud, 0.7, 0.09], [dirt, 0.7, 0.09]), { level: 0.85, open: 0.001, close: 0.02 });
  },

  // ---- 죽음
  // 직전: 칼끝이 닿는 짧은 "칵"
  bite: () => {
    const steel = modal(0.12, [1680, 2390, 3170].map((f, i) => ({ f, g: 0.6 - i * 0.15, d: 0.09 })), 13);
    env(steel, 0.0004, 0.002, 0.07);
    const crack = hiss(0.03, "white", 45, ["bp", 1300, 0.7], [0.0003, 0.002, 0.02]);
    return finish(mix([steel, 1], [crack, 1.4]), { level: 0.8, open: 0.0003, close: 0.01 });
  },
  // 온 화면을 가르는 한 줄
  death: () => {
    const n = 0.5;
    const sweep = (t) => 500 + 3600 * exp(-((t - 0.05) ** 2) / 0.0016);
    const air = hiss(n, "white", 41, ["bp", sweep, 0.9], (t) => Math.min(1, t / 0.01) * exp(-t * 9));
    const boom = hum(n, (t) => 190 * exp(-t * 15) + 48, [0.001, 0.03, 0.42]);
    const crunch = hiss(0.3, "white", 42, ["lp", (t) => 5200 * exp(-t * 20) + 240], [0.0006, 0.01, 0.22]);
    const ring = modal(n, [890, 1480, 2210, 3050].map((f, i) => ({ f, g: 0.4 - i * 0.07, d: 0.4 - i * 0.06 })), 12);
    env(ring, 0.002, 0.02, 0.36);
    const x = mix([air, 0.95], [boom, 1.1], [crunch, 0.9], [ring, 0.3]);
    return finish(x, { level: 0.97, grit: 2.4, open: 0.0004, close: 0.06 });
  },
  // 삿갓이 돌며 난다: 펄럭펄럭. 도는 빠르기가 점점 느려진다
  hatfly: () => {
    let turn = 0;
    const flap = (t) => {
      turn += (11 - t * 6) / D.SR;
      return (0.35 + 0.65 * Math.max(0, sin(turn * TAU)) ** 1.5) * Math.min(1, t / 0.05) * exp(-t * 2.2);
    };
    const air = hiss(0.8, "pink", 44, ["bp", (t) => 520 + 380 * sin(t * 40), 1.1], flap);
    return finish(air, { level: 0.8, open: 0.004, close: 0.08 });
  },
  // 낙관: 묵직한 돌도장이 종이와 책상을 함께 누른다
  stamp: () => {
    const press = hum(0.32, (t) => 170 * exp(-t * 26) + 62, [0.001, 0.014, 0.24]);
    const desk = modal(0.2, material("wood", 310, { decay: 1.3, seed: 9 }));
    const paper = hiss(0.12, "white", 51, ["lp", (t) => 3200 * exp(-t * 30) + 300], [0.0005, 0.006, 0.09]);
    const stone = modal(0.12, material("stone", 520, { seed: 4 }));
    const x = mix([press, 1], [desk, 0.8], [paper, 0.85], [stone, 0.4]);
    return finish(x, { level: 0.95, grit: 2.2, open: 0.0004, close: 0.03 });
  },
  // 다 그린 종이를 휙 걷는 소리
  flip: () => {
    const n = 0.3;
    const r = D.seeded(5);
    const crisp = filt(noise(n, "white", 71), "bp", (t) => 900 + 2600 * (t / n), 0.8);
    const wide = filt(noise(n, "pink", 72), "bp", 420, 1);
    const rustle = (t) => sin(PI * Math.min(1, t / 0.26)) ** 1.5 * (0.7 + 0.3 * sin(t * 190 + r()));
    return finish(mul(mix([crisp, 1], [wide, 0.8]), rustle), { level: 0.8, open: 0.003, close: 0.02 });
  },

  // ---- 배경 장단: 낮은 북과 테 치는 소리
  buk: () => hide(82, 0.42, 0.35, 61),
  duk: () => {
    const rim = modal(0.09, material("wood", 540, { decay: 0.8, seed: 7 }));
    const stick = hiss(0.03, "white", 62, ["bp", 1500, 0.8], [0.0005, 0.002, 0.02]);
    return finish(mix([rim, 1], [stick, 0.5]), { level: 0.8, open: 0.0004, close: 0.01 });
  },
};
