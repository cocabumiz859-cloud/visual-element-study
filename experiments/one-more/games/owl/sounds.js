// 소리 재료. 하나하나가 "딱(순간) + 몸통 + 바닥 + 꼬리" 를 겹친 것이다.
// 언제 얼마나 크게 트는지는 audio.js, 부엉이의 노래는 voice.js.
import {
  SR,
  len,
  seeded,
  gen,
  noise,
  tone,
  fm,
  modal,
  material,
  filt,
  env,
  mul,
  drive,
  norm,
  mix,
  fade,
  seamless,
  pluck,
  whoosh,
} from "../../core/dsp.js";
import { voice as sing } from "../../core/dsp.js";
import song from "./voice.js";

const TAU = Math.PI * 2;
const { sin, exp, min, max, abs, floor, PI } = Math;
const clamp = (v) => min(1, max(0, v));

// ---- 겹치는 도구
/**
 * [[파형, 크기, 시작초], …] 을 한 소리로. hard 눌러 담는 세기, head·tail 양끝을 여미는 시간(초), peak 가장 큰 값,
 * low 이보다 낮은 소리(Hz)는 걷어 낸다. 줄 튕기는 소리(pluck)에는 들리지 않는 치우침이 섞여 있어서 꼭 필요하다
 */
function blend(parts, { hard = 0, head = 0.0005, tail = 0.03, peak = 0.9, low = 0 } = {}) {
  let x = mix(...parts);
  if (low) x = filt(x, "hp", low);
  return norm(fade(hard ? drive(x, hard) : x, head, tail), peak);
}
/** 이음매 없는 반복음. 맨 끝 32표본은 0 으로 여민다(1000분의 1초도 안 되는 틈이라 들리지 않는다). */
function round(x, over, peak) {
  const y = fade(norm(seamless(x, over), peak), 0.003, 0.003);
  const n = y.length;
  const k = len(0.003);
  for (let i = 0; i < k; i++) y[n - 32 - i] *= i / k;
  return y.fill(0, n - 32);
}
/** 짧은 음. f 는 Hz 또는 t→Hz, a 커지는·h 머무는·d 사라지는 시간 */
const blip = (sec, f, { type = "sine", a = 0.001, h = 0.01, d = sec * 0.7 } = {}) => env(tone(sec, f, type), a, h, d);
/** 떨어지는 북통 소리: from → to Hz */
const thud = (sec, from, to, k = 22) => blip(sec, (t) => to + (from - to) * exp(-t * k), { h: 0.006, d: sec * 0.8 });
/** 흙·모래: lo~hi Hz 사이의 잡음이 d 초 동안 사라진다 */
const grit = (sec, lo, hi, d, seed) => env(filt(filt(noise(sec, "white", seed), "lp", hi), "hp", lo), 0.0006, 0.004, d);
/** 낱알 n 개가 튀는 소리. early 가 크면 앞쪽에 몰린다 */
function grains(sec, n, { seed, lo, hi, short, long, early = 0 }) {
  const r = seeded(seed);
  const y = new Float32Array(len(sec));
  for (let k = 0; k < n; k++) {
    const size = floor(short + r() * (long - short));
    const at = floor(r() ** (1 + early) * (y.length - size));
    const f = lo + r() * (hi - lo);
    const g = 0.2 + 0.8 * r() ** 3;
    for (let i = 0; i < size; i++) y[at + i] += g * sin((TAU * f * i) / SR) * exp((-6 * i) / size);
  }
  return y;
}
const at = (x, t) => x[min(x.length - 1, floor(t * SR))];

const mouse = {
  /** 땅을 박차고 튀어 나감: 퍽 + 흙 + 휙 */
  kick() {
    const crumbs = grains(0.24, 12, { seed: 4, lo: 500, hi: 2400, short: 200, long: 700 }); // 후드득 떨어지는 흙
    const parts = [
      [thud(0.17, 230, 78, 30), 1],
      [grit(0.24, 300, 3400, 0.16, 8), 0.8],
      [crumbs, 0.3, 0.03],
      [whoosh(0.2, 400, 1900, true, 12), 0.35, 0.015],
    ];
    return blend(parts, { hard: 2 });
  },
  step: () =>
    blend(
      [
        [thud(0.075, 260, 120, 50), 0.9],
        [grit(0.05, 700, 3600, 0.032, 6), 0.7],
      ],
      { tail: 0.015 },
    ),
  /** 뒤꿈치를 박는 순간 */
  dig() {
    const bite = fm(0.2, (t) => 760 - 900 * t, 1.51, 2.2);
    const parts = [
      [thud(0.12, 190, 90, 26), 0.8],
      [grit(0.26, 420, 3000, 0.22, 14), 1],
      [mul(bite, (t) => exp(-t * 14)), 0.15, 0.01],
    ];
    return blend(parts, { hard: 1.8, tail: 0.04 });
  },
  stop: () =>
    blend([
      [thud(0.2, 170, 66, 20), 1],
      [grit(0.22, 300, 2200, 0.15, 17), 0.6],
      [grit(0.1, 900, 3800, 0.05, 18), 0.3, 0.07],
    ]),
  /** 미끄러지며 갈리는 흙(반복) */
  gravel() {
    const parts = [
      [filt(noise(1.3, "pink", 23), "bp", 900, 0.6), 1.5],
      [grains(1.3, 210, { seed: 5, lo: 700, hi: 3000, short: 120, long: 420 }), 0.45],
    ];
    return round(mix(...parts), 0.1, 0.8);
  },
  /** 끼이이익(반복): 걸렸다 풀렸다 하는 마찰 */
  squeal() {
    const wobble = filt(noise(1.1, "white", 31), "lp", 14);
    const x = tone(1.1, (t) => 560 + 900 * at(wobble, t), "saw");
    mul(x, (t) => 0.55 + 0.45 * sin(TAU * 71 * t + 40 * at(wobble, t)));
    return round(filt(filt(x, "bp", 1250, 1.6), "lp", 2600), 0.12, 0.7);
  },
};

const owl = {
  /** 가죽 북. 작은 스피커에서도 들리게 300Hz 언저리를 같이 울린다 */
  drum: () =>
    blend(
      [
        [thud(0.3, 150, 68, 24), 1],
        [blip(0.12, (t) => 330 - 500 * t, { type: "tri", h: 0.004, d: 0.09 }), 0.42],
        [grit(0.03, 500, 2600, 0.018, 3), 0.35],
      ],
      { hard: 1.7 },
    ),
  /** 목탁. 글자마다 반음씩 올라간다 */
  tok() {
    const body = [
      { f: 610, g: 1, d: 0.11 },
      { f: 1010, g: 0.5, d: 0.07 },
      { f: 1690, g: 0.22, d: 0.04 },
    ];
    const parts = [[modal(0.16, body), 1], [grit(0.008, 1200, 5000, 0.005, 4), 0.4]]; // prettier-ignore
    return blend(parts, { tail: 0.02, peak: 0.8 });
  },
  /** 목이 삐걱: 마른 이음매가 걸렸다 풀렸다 하며 갈리다가 뚝 멈춘다 */
  creak() {
    const rub = tone(0.16, (t) => 58 + 900 * t * t + 260 * t, "saw"); // 걸렸다 풀리는 빠르기
    mul(rub, (t) => clamp(t / 0.02) * (0.55 + 3 * t) * clamp((0.13 - t) / 0.02));
    const parts = [
      [filt(rub, "bp", (t) => 560 + 3600 * t, 4), 1.5],
      [filt(rub, "bp", (t) => 1250 + 5200 * t, 5), 0.8],
      [modal(0.1, material("wood", 300, { decay: 0.8 })), 0.5],
      [modal(0.13, material("wood", 470, { decay: 1 })), 0.9, 0.118],
      [grit(0.012, 700, 4500, 0.008, 33), 0.4, 0.118],
    ];
    return blend(parts, { hard: 1.8, tail: 0.03 });
  },
  /** 목뼈 우드드득: 점점 높아지는 일곱 마디 */
  crack() {
    const r = seeded(9);
    const parts = [[whoosh(0.22, 260, 1300, true, 13), 0.35]];
    [0, 0.032, 0.058, 0.081, 0.1, 0.128, 0.16].forEach((t, k) => {
      const bone = material("stone", 520 + k * 95 + r() * 160, { seed: 40 + k, decay: 0.55 });
      parts.push([modal(0.07, bone), 0.5 + 0.09 * k, t], [grit(0.012, 900, 6000, 0.007, 60 + k), 0.55, t]);
    });
    return blend(parts, { hard: 2.4 });
  },
  /** 눈을 번쩍: 얼음장 같은 땡 */
  ting() {
    const ice = [
      { f: 1046, g: 1, d: 1.0 },
      { f: 1108, g: 0.5, d: 0.8 }, // 반음 어긋난 울림이 섬뜩하다
      { f: 1975, g: 0.4, d: 0.5 },
      { f: 3130, g: 0.14, d: 0.25 },
    ];
    const parts = [[modal(1.1, ice), 1], [blip(0.25, 523, { d: 0.2 }), 0.5], [grit(0.006, 1500, 7000, 0.004, 2), 0.5]]; // prettier-ignore
    return blend(parts, { tail: 0.08, peak: 0.8 });
  },
  heart: () =>
    blend(
      [
        [thud(0.26, 118, 52, 18), 0.7],
        [blip(0.13, (t) => 290 - 900 * t, { a: 0.003, h: 0.012, d: 0.09 }), 0.75], // 휴대폰 스피커로도 들리는 몸통
        [filt(grit(0.05, 60, 700, 0.03, 12), "lp", 600), 0.6],
      ],
      { hard: 2.2, head: 0.002, tail: 0.04 },
    ),
  /** 꺄아아악: 갈라진 목청 + 거친 숨 + 짐승의 으르렁 */
  scream() {
    const sec = 0.86;
    const bend = (t) => 0.72 + 0.5 * clamp(t / 0.07) - 0.34 * clamp((t - 0.2) / 0.62); // 확 치솟았다가 처진다
    const rough = filt(noise(sec, "white", 3), "lp", 90);
    const cry = (f, depth, ratio) => fm(sec, (t) => f * bend(t) * (1 + 0.9 * at(rough, t)), ratio, (t) => depth * (1.3 - 0.6 * t)); // prettier-ignore
    const growl = tone(sec, (t) => 92 * bend(t) * (1 + 0.8 * at(rough, t)), "saw");
    const x = mix(
      [cry(930, 2.6, 0.503), 0.75],
      [cry(1240, 1.8, 1.49), 0.4],
      [filt(noise(sec, "white", 37), "bp", (t) => 1700 * bend(t), 1.1), 1.25],
      [filt(growl, "lp", 900), 0.75],
    );
    mul(x, (t) => clamp(t / 0.012) * exp(-max(0, t - 0.34) * 5));
    return blend([[filt(x, "lp", 3600)]], { hard: 1.7, head: 0.001, tail: 0.08 }); // 첫 판에 몇 번이고 듣는 소리라 귀를 찌르지 않게
  },
  /** 덮쳐 오는 날개: 점점 가까워지는 퍼덕임 */
  wings() {
    const x = mix([filt(noise(0.62, "pink", 45), "lp", (t) => 380 + 2600 * clamp(t / 0.4) ** 2), 2.2], [tone(0.62, (t) => 52 + 60 * t), 0.5]); // prettier-ignore
    mul(x, (t) => {
      const flap = 0.25 + 0.75 * abs(sin(PI * (t / 0.105) ** 1.06)) ** 1.6;
      const closer = 0.25 + 0.75 * clamp(t / 0.36);
      return flap * closer * exp(-max(0, t - 0.4) * 16);
    });
    return blend([[x]], { hard: 2, head: 0.004, tail: 0.04 });
  },
  /** 부리가 딱! 그리고 꿀꺽 */
  gulp: () =>
    blend(
      [
        [modal(0.12, material("wood", 560, { decay: 1.1 })), 1.1],
        [grit(0.02, 700, 6000, 0.012, 21), 0.9],
        [thud(0.5, 160, 40, 13), 1.25],
        [grit(0.3, 60, 1600, 0.2, 22), 0.5],
        [blip(0.16, (t) => 330 * exp(-t * 9) + 80, { a: 0.004, h: 0.03, d: 0.12 }), 0.75, 0.13],
        [blip(0.15, (t) => 130 + 1300 * t, { a: 0.004, h: 0.02, d: 0.1 }), 0.6, 0.22],
      ],
      { hard: 2.1, tail: 0.05 },
    ),
};

const flame = {
  /** 휴우: 내쉬는 숨 */
  phew() {
    const x = mix(
      [filt(noise(0.42, "pink", 15), "bp", (t) => 1500 - 1900 * t, 1.6), 1.6],
      [tone(0.42, (t) => 980 - 850 * t), 0.13],
    );
    mul(x, (t) => sin(PI * clamp(t / 0.42)) ** 0.8 * exp(-t * 2.5));
    return blend([[x]], { head: 0.01, peak: 0.8 });
  },
  /** 화악! */
  ignite() {
    const roar = filt(noise(0.95, "pink", 19), "lp", (t) => 260 + 4300 * exp(-abs(t - 0.07) * 13), 0.9);
    mul(roar, (t) => clamp(t / 0.045) ** 1.4 * exp(-max(0, t - 0.07) * 5.2) * (1 + 0.3 * sin(TAU * 17 * t + 3 * sin(29 * t))));
    const parts = [
      [roar, 2.6],
      [thud(0.34, 190, 58, 15), 0.9, 0.02],
      [blip(0.3, (t) => 220 + 520 * t, { type: "tri", a: 0.02, h: 0.02, d: 0.2 }), 0.22],
      [grains(0.8, 34, { seed: 3, lo: 900, hi: 4100, short: 40, long: 280, early: 0.6 }), 0.35, 0.08],
    ];
    return blend(parts, { hard: 2.2, head: 0.001, tail: 0.08 });
  },
  /** 칸이 쌓일 때마다 올라가는 음: 가야금 한 줄 + 유리 */
  chime: () =>
    blend(
      [
        [pluck(0.9, 392, 0.75, 0.9965), 1],
        [pluck(0.8, 784, 0.6, 0.994, 8), 0.35],
        [modal(0.8, material("glass", 784, { decay: 0.9 })), 0.3],
        [grit(0.006, 1200, 5000, 0.004, 7), 0.3],
      ],
      { tail: 0.08, peak: 0.85, low: 90 },
    ),
  /** 피시식: 쌓은 불이 꺼진다 */
  fizzle() {
    const steam = filt(noise(0.6, "white", 27), "bp", (t) => 3400 * exp(-t * 3.4) + 500, 1.1);
    mul(steam, (t) => exp(-t * 5.5) * (0.75 + 0.25 * sin(TAU * 31 * t)));
    const sigh = blip(0.4, (t) => 420 * exp(-t * 4.2) + 70, { type: "tri", a: 0.004, h: 0.02, d: 0.3 });
    return blend([[steam, 1.6], [sigh, 0.5]], { head: 0.002, tail: 0.05, peak: 0.75 }); // prettier-ignore
  },
  /** 타오르는 꼬리(반복) */
  fire() {
    const x = filt(noise(1.7, "brown", 33), "bp", 380, 0.5);
    mul(x, (t) => 1 + 0.35 * sin(TAU * 6.5 * t) + 0.25 * sin(TAU * 13.5 * t));
    return round(mix([x, 2.4], [grains(1.7, 60, { seed: 8, lo: 900, hi: 4100, short: 40, long: 280 }), 0.3]), 0.12, 0.75);
  },
  /** 무사히 멈췄다: 탁 */
  lock: () =>
    blend(
      [
        [modal(0.2, material("wood", 420, { decay: 1.3 })), 1],
        [thud(0.12, 210, 110, 30), 0.7],
        [grit(0.012, 900, 5000, 0.008, 5), 0.5],
      ],
      { peak: 0.8 },
    ),
};

/** 풀벌레 세 마리 [높이 Hz, 시작 어긋남, 우는 간격(초), 떨림 Hz] */
const BUGS = [
  [2750, 0, 0.6, 21],
  [3150, 0.31, 0.8, 25],
  [2380, 0.12, 1.2, 17],
];
/** 새벽 가락 [높이 Hz, 몇 번째 박]. 부엉이의 노래(라라라솔미)를 가야금이 밝게 되받아 올라간다. */
const MORNING = [
  [440, 0],
  [440, 1],
  [440, 2],
  [392, 3],
  [329.6, 4],
  [440, 6],
  [523.3, 7],
  [587.3, 8],
  [659.3, 9],
  [880, 11],
];
const world = {
  /** 바람(반복). 세기와 높이는 달리는 속도가 정한다 */
  wind: () =>
    round(
      mul(noise(2.3, "pink", 47), (t) => 1 + 0.22 * sin(TAU * 2.2 * t) + 0.16 * sin(TAU * 5.7 * t + 1)),
      0.15,
      0.8,
    ),
  /** 스쳐 가는 말뚝 */
  pass: () => whoosh(0.26, 280, 1700, false, 49),
  /** 풀벌레(반복) */
  crickets() {
    const chirp = 0.3;
    const x = gen(2.4, (t) => {
      let v = 0;
      for (const [f, shift, every, trill] of BUGS) {
        const k = (t + shift) % every;
        if (k < chirp) v += sin(TAU * f * t) * (0.5 + 0.5 * sin(TAU * trill * k)) ** 2 * sin((PI * k) / chirp);
      }
      return v;
    });
    return norm(fade(x, 0.01, 0.01), 0.5);
  },
  /** 깃발을 지날 때 꼬마들의 "와아" */
  cheer() {
    const kid = (f, seed, up) => {
      const pitch = (t) => f * (0.86 + up * clamp(t / 0.16) - 0.12 * clamp((t - 0.35) / 0.25));
      return mul(
        sing(0.62, pitch, "o", { to: "a", size: 1.45, breath: 0.12, seed }),
        (t) => clamp(t / 0.03) * exp(-max(0, t - 0.3) * 8),
      );
    };
    const parts = [
      [kid(392, 3, 0.16), 0.8],
      [kid(494, 4, 0.2), 0.7, 0.03],
      [kid(587, 5, 0.18), 0.6, 0.055],
      [pluck(0.5, 784, 0.7, 0.994), 0.5, 0.02],
      [pluck(0.6, 1174.7, 0.6, 0.994, 9), 0.4, 0.1],
    ];
    return blend(parts, { head: 0.002, tail: 0.06, peak: 0.8, low: 90 });
  },
  /** 뽁- 하고 피어나는 꽃 */
  bloom: () =>
    blend(
      [
        [blip(0.1, (t) => 300 + 3600 * t, { a: 0.004, d: 0.07 }), 0.6],
        [pluck(1.1, 587.3, 0.35, 0.9965), 0.8, 0.07],
        [pluck(1.0, 880, 0.3, 0.996, 6), 0.6, 0.15],
        [modal(0.9, material("glass", 1174.7, { decay: 1.1 })), 0.22, 0.23],
      ],
      { head: 0.002, tail: 0.12, peak: 0.75, low: 90 },
    ),
  dawn() {
    const beat = 0.15;
    const melody = MORNING.map(([f, k]) => [pluck(k === 11 ? 1.5 : 0.8, f, 0.6, 0.9968, 5 + k), k > 8 ? 0.9 : 0.7, k * beat]);
    const bass = [[220, 0], [164.8, 6], [220, 11]].map(([f, k]) => [pluck(1.6, f, 0.4, 0.998), 0.68, k * beat]); // prettier-ignore
    const glint = [modal(1.4, material("glass", 880, { decay: 1.6 })), 0.2, 11 * beat];
    return blend([...melody, ...bass, glint], { head: 0.001, tail: 0.2, peak: 0.85, low: 70 });
  },
  birds() {
    const x = new Float32Array(len(1.7));
    const r = seeded(12);
    const n = len(0.09);
    for (const when of [0, 0.13, 0.26, 0.62, 0.72, 0.82, 0.92, 1.3, 1.44]) {
      const f = 1900 + r() * 700;
      const up = r() < 0.5 ? 1 : -1;
      let p = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        p += (f * (1 + up * 0.32 * (k - 0.5) + 0.06 * sin(TAU * 3 * k))) / SR;
        x[len(when) + i] += sin(TAU * p) * sin(PI * k) ** 1.4;
      }
    }
    return norm(fade(x, 0.002, 0.05), 0.6);
  },
};

export default { ...mouse, ...owl, ...song, ...flame, ...world };
