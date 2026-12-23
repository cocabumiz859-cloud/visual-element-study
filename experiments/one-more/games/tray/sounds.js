// 쟁반의 소리 재료. 모두 딱(순간음) + 몸통(재질) + 바닥(묵직함) + 꼬리를 겹쳐 만든다.
// 크기는 여기서 0.6~0.98 로 맞춰 두고, 실제로 얼마나 크게 틀지는 view.js 와 music.js 가 정한다.
import { noise, tone, fm, modal, material, filt, env, mul, drive, norm, mix, fade } from "../../core/dsp.js";
import { gen, seamless, voice, impact, whoosh, shatter, tap, seeded } from "../../core/dsp.js";
import { SPIN, spinTurns } from "./mess.js";

const TAU = Math.PI * 2;
const semi = (k) => 2 ** (k / 12);

// ---- 자주 쓰는 겹
/** 겹 쌓기: [파형, 크기, 시작초]들을 섞고, 끝을 out 초 동안 지우고, 최대를 peak 로 맞춘다. */
const layers = (peak, out, ...parts) => norm(fade(mix(...parts), 0.0004, out), peak);
/** 지수로 미끄러지는 음높이 */
const slide = (a, b, sec) => (t) => a * (b / a) ** Math.min(1, t / sec);
/** 걸러 낸 잡음: 딱, 찹, 쉭 */
const hiss = (sec, type, f, q, seed, a, h, d) => env(filt(noise(sec, "white", seed), type, f, q), a, h, d);
/** 바닥의 묵직함: 음이 뚝 떨어지는 사인 */
const thud = (sec, from, to, glide, hold, decay) => env(tone(sec, slide(from, to, glide)), 0.0008, hold, decay);
/** 짧은 쇠·사기 부딪힘 하나(값싸게) */
const clink = (kind, f, seed, decay = 0.2, sec = 0.09) => modal(sec, material(kind, f, { seed, decay }).slice(0, 6), seed);
/** 종소리에 얹는 맑은 FM */
const chime = (sec, f, ratio, bright, dull, decay) => env(fm(sec, f, ratio, (t) => bright * Math.exp(-t * dull)), 0.001, 0.01, decay);
/** 여러 목소리를 조금씩 어긋나게 겹친 무리 */
function people(n, sec, make, seed) {
  const r = seeded(seed);
  return mix(...Array.from({ length: n }, () => [make(r), 0.5 + r() * 0.5, r() * sec * 0.12]));
}
/** 자르르: n 번의 작은 부딪힘. make(i, r) → [파형, 크기, 시작초] */
function spill(n, seed, make) {
  const r = seeded(seed);
  return Array.from({ length: n }, (_, i) => make(i, r));
}

// ---- 발과 몸
const step = () =>
  layers(
    0.8,
    0.01,
    [hiss(0.08, "bp", (t) => 1500 - t * 9000, 1.1, 2, 0.0005, 0.003, 0.05), 1],
    [hiss(0.03, "bp", 2700, 1.6, 3, 0.0003, 0.001, 0.016), 0.5],
    [thud(0.07, 210, 95, 0.05, 0.004, 0.05), 0.9],
  );
/** 고무신이 끼익 */
function skid() {
  const sec = 0.2,
    squeak = tone(sec, (t) => 760 + 620 * (t / sec) + 45 * Math.sin(TAU * 41 * t), "saw");
  return layers(
    0.7,
    0.03,
    [mul(filt(squeak, "bp", 1350, 2.2), (t) => Math.sin(Math.PI * Math.min(1, t / sec)) ** 0.7), 1],
    [hiss(sec, "bp", 900, 0.8, 5, 0.004, 0.06, 0.12), 0.5],
  );
}
/** 드럼통 테이블에 쿵 */
function tung() {
  const drum = [[168, 1, 0.42], [251, 0.6, 0.3], [402, 0.5, 0.26], [655, 0.35, 0.2], [1010, 0.2, 0.12]];
  return layers(
    0.85,
    0.05,
    [modal(0.5, drum.map(([f, g, d]) => ({ f, g, d })), 4), 1],
    [impact(0.12), 0.6],
    [clink("steel", 760, 9, 0.3, 0.2), 0.3],
  );
}

// ---- 쟁반
const toss = () => whoosh(0.22, 320, 1700, false, 33);
/** 머리에 턱 */
const tray = () =>
  norm(
    fade(
      drive(
        mix(
          [tap("steel", 430, { sec: 0.42, hard: 0.55, decay: 0.3 }), 0.75],
          [tap("plate", 860, { sec: 0.22, hard: 0.5, decay: 0.5, seed: 8 }), 0.55, 0.004],
          [thud(0.16, 190, 72, 0.09, 0.01, 0.12), 0.95],
          [hiss(0.09, "lp", 900, 0.7, 6, 0.001, 0.008, 0.06), 0.5],
        ),
        1.5,
      ),
      0.0003,
      0.05,
    ),
    0.88,
  );
/** 테이블에 한 장 */
const putt = () =>
  layers(
    0.85,
    0.03,
    [tap("steel", 560, { sec: 0.26, hard: 0.7, decay: 0.24, seed: 5 }), 0.8],
    [tap("wood", 620, { sec: 0.12, hard: 0.5 }), 0.7],
    [thud(0.08, 230, 110, 0.05, 0.006, 0.055), 0.7],
  );
/** 착! 손뼉 세 번이 겹친 것 같은 */
function chak() {
  const clap = (t, g) => [hiss(0.06, "bp", 1750, 0.9, 11 + t * 999, 0.0003, 0.002, 0.03), g, t];
  const body = mix(
    clap(0, 1.1),
    clap(0.009, 1.0),
    clap(0.018, 1.7),
    [tap("wood", 980, { sec: 0.1, hard: 0.9 }), 0.7, 0.018],
    [thud(0.13, 290, 110, 0.06, 0.008, 0.08), 0.6, 0.016],
  );
  return norm(fade(drive(body, 2.1), 0.0003, 0.03), 0.92);
}
/** 착! 의 종. 낮은 것(라4)과 높은 것(도6) */
const bell1 = () => layers(0.8, 0.1, [modal(1.1, material("bell", 440, { decay: 0.55 }), 3), 1], [chime(0.8, 440, 2, 1.4, 9, 0.7), 0.7]);
const bell2 = () =>
  layers(0.75, 0.1, [modal(1, material("bell", 1046.5, { decay: 0.42 }), 3), 0.8], [chime(0.7, 1046.5, 2, 0.9, 12, 0.6), 0.8]);
/** 달그락(반복음): 위태로움에 비례해 커진다 */
function rattle() {
  const sec = 1.18,
    bank = [
      clink("steel", 720, 1, 0.12, 0.07),
      clink("steel", 980, 2, 0.1, 0.06),
      clink("plate", 1150, 3, 0.25, 0.06),
      clink("plate", 1520, 4, 0.22, 0.05),
      clink("steel", 540, 6, 0.14, 0.08),
    ];
  const hits = spill(46, 77, (i, r) => [bank[(r() * 5) | 0], 0.25 + r() ** 2 * 0.9, (i / 46) * (sec - 0.1) + r() * 0.02]);
  return norm(fade(seamless(drive(mix(...hits, [gen(sec, () => 0), 0]), 2.4), 0.06), 0.004, 0.03), 0.8); // 눌러 담아 작게 틀어도 음악을 뚫고 들린다
}

// ---- 와장창
/** 와르르: 미끄러지기 시작해 점점 커지는 소리. 바로 뒤에 crash 가 온다 */
function tumble() {
  const slip = filt(noise(0.42, "white", 30), "bp", (t) => 500 + 1500 * t, 0.7);
  const hits = spill(22, 29, (i, r) => {
    const q = (i / 22) ** 0.75;
    return [clink(i % 3 ? "steel" : "plate", 430 + r() * 700, 90 + (i % 6), 0.22, 0.11), 0.18 + q * 0.95, q * 0.34];
  });
  return layers(0.9, 0.03, ...hits, [mul(slip, (t) => (t / 0.42) ** 2), 0.5]);
}
function crash() {
  const body = mix(
    [shatter("plate", 26, 1.15, 820, 43), 1],
    [shatter("steel", 7, 0.9, 380, 47), 0.75, 0.01],
    [impact(0.75), 1.1],
    [hiss(0.5, "lp", (t) => 4200 * Math.exp(-t * 9) + 300, 0.7, 9, 0.0006, 0.03, 0.4), 0.6],
  );
  return norm(fade(drive(body, 1.7), 0.0003, 0.08), 0.98);
}
const smash = () =>
  layers(
    0.88,
    0.05,
    [shatter("plate", 11, 0.5, 1050, 51), 1],
    [tap("steel", 470, { sec: 0.4, hard: 0.8, decay: 0.35 }), 0.5, 0.012],
    [impact(0.2), 0.6],
  );
const steel = () =>
  layers(
    0.85,
    0.08,
    [tap("steel", 520, { sec: 0.6, hard: 0.9, decay: 0.55, seed: 21 }), 1],
    [clink("steel", 690, 22, 0.3, 0.3), 0.55, 0.06],
    [clink("steel", 810, 23, 0.25, 0.25), 0.35, 0.105],
  );
/** 마지막 쟁반이 돈다: 그림(mess.js)과 같은 식으로 점점 빨라지는 부딪힘, 마지막에 "챙" */
function spin() {
  const hits = [];
  for (let t = 0, k = 1; t < SPIN; t += 0.001) {
    if (spinTurns(t) * 2 < k) continue; // 반 바퀴에 한 번 바닥을 친다
    const q = t / SPIN;
    hits.push([clink("steel", 560 + 160 * q, 5 + (k % 3), 0.32 - q * 0.2, 0.16), (0.75 - q * 0.45) * (k % 2 ? 1 : 0.72), t]);
    k++;
  }
  const hum = filt(tone(SPIN, (t) => 310 + 260 * (t / SPIN) ** 2, "saw"), "bp", 1100, 2);
  return layers(
    0.85,
    0.05,
    ...hits,
    [env(hum, 0.05, SPIN - 0.1, 0.05), 0.05],
    [tap("steel", 640, { sec: 0.5, hard: 0.7, decay: 0.3 }), 0.95, SPIN],
  );
}
const splat = () =>
  layers(
    0.8,
    0.03,
    [hiss(0.2, "lp", (t) => 2400 * Math.exp(-t * 20) + 260, 1.2, 14, 0.001, 0.012, 0.14), 1],
    [env(tone(0.14, slide(340, 110, 0.1), "tri"), 0.002, 0.01, 0.1), 0.5],
  );
/** 국수 그릇이 머리에 폭 */
function bonk() {
  const bowl = [{ f: 392, g: 1, d: 0.32 }, { f: 1033, g: 0.5, d: 0.2 }, { f: 1890, g: 0.25, d: 0.12 }];
  return layers(
    0.9,
    0.05,
    [modal(0.5, bowl, 6), 1],
    [tap("plate", 760, { sec: 0.4, hard: 0.7, decay: 0.9 }), 0.5],
    [thud(0.2, 480, 170, 0.12, 0.012, 0.14), 0.9],
  );
}

// ---- 돈
const coin = () =>
  layers(
    0.7,
    0.04,
    [clink("steel", 1240, 31, 0.3, 0.26), 0.8],
    [chime(0.24, 1318.5, 1.5, 0.8, 30, 0.16), 0.5],
    [chime(0.24, 1760, 1.5, 0.8, 26, 0.18), 0.55, 0.045],
  );
/** 돈통: 자르르 + 덜컥 + 딩 */
function cash() {
  const coins = spill(16, 19, (i, r) => [
    clink(i % 2 ? "steel" : "plate", 900 + r() * 900, 60 + (i % 5), 0.12, 0.07),
    0.3 + r() * 0.4,
    i * 0.014 + r() * 0.008,
  ]);
  return layers(
    0.82,
    0.08,
    ...coins,
    [tap("wood", 340, { sec: 0.12, hard: 0.6 }), 0.9, 0.23],
    [modal(0.8, material("bell", 1175, { decay: 0.34 }), 3), 0.9, 0.25],
  );
}
/** 큰돈의 징: 북 한 방 위에 넓게 퍼지는 놋쇠. 잔잔한 울림이 살짝 벌어졌다 닫힌다 */
function gong() {
  const brass = [[196, 1, 1.1], [293, 0.75, 0.95], [391, 0.8, 0.9], [556, 0.6, 0.7], [742, 0.5, 0.55], [1015, 0.36, 0.42], [1390, 0.24, 0.3]];
  const bloom = env(fm(1.3, 196, 1.504, (t) => 4.2 * Math.min(1, t / 0.05) * Math.exp(-t * 3.4)), 0.002, 0.05, 1.15);
  const body = mix(
    [modal(1.3, brass.map(([f, g, d]) => ({ f, g, d })), 13), 0.9],
    [bloom, 0.8],
    [impact(0.3), 1],
    [thud(0.26, 230, 82, 0.1, 0.03, 0.2), 1],
    [hiss(0.4, "bp", 2600, 0.5, 18, 0.0006, 0.02, 0.3), 0.4],
  );
  return norm(fade(drive(body, 1.8), 0.0004, 0.2), 0.95);
}

// ---- 사람들
/** 휴~ */
function hyu() {
  const breath = voice(0.62, (t) => 330 - 190 * Math.min(1, t / 0.5), "i", { to: "u", size: 1.1, breath: 0.55 });
  return norm(fade(mul(breath, (t) => Math.min(1, t / 0.05) * Math.min(1, (0.62 - t) / 0.3)), 0.01, 0.06), 0.72);
}
/** 아이고—: 아(이) + 닫힘 + 고— */
function aigo() {
  const fallO = (t) => 345 * (1 - 0.42 * Math.min(1, t / 0.7)) * (1 + 0.035 * Math.sin(TAU * 6.2 * t) * Math.min(1, t * 3));
  const riseA = (t) => 300 + 150 * Math.min(1, t / 0.16) - 60 * Math.max(0, t - 0.2) * 5;
  const a = voice(0.3, riseA, "a", { to: "i", size: 1.12, breath: 0.09 }),
    g = hiss(0.03, "bp", 1500, 1.4, 8, 0.0005, 0.004, 0.02), // ㄱ 터짐
    o = voice(0.78, fallO, "o", { size: 1.1, breath: 0.1, seed: 12 });
  const word = mix(
    [fade(a, 0.012, 0.03), 1],
    [g, 1.3, 0.335],
    [mul(fade(o, 0.012, 0.12), (t) => Math.min(1, 1.5 - t * 1.45)), 1.1, 0.345],
  );
  return norm(fade(drive(word, 1.5), 0.002, 0.04), 0.88);
}
/** 어? */
const huh = () => norm(fade(voice(0.17, (t) => 190 + 520 * t, "eo", { size: 1.05 }), 0.015, 0.05), 0.6);
/** 헉: 다 같이 숨을 들이켠다 */
function gasp() {
  const air = mul(filt(noise(0.24, "white", 15), "bp", (t) => 700 + 3200 * t, 1.1), (t) => Math.min(1, t / 0.02) * Math.max(0, 1 - t / 0.23));
  const one = (r) => mul(voice(0.17, (t) => 210 + 380 * t, "eo", { size: 0.95 + r() * 0.3, breath: 0.6 }), (t) => Math.max(0, 1 - t / 0.17));
  return norm(fade(mix([air, 1.1], [people(3, 0.18, one, 3), 0.5]), 0.004, 0.03), 0.8);
}
/** 오오~ */
function wow() {
  const one = (r) => {
    const f = 150 + r() * 170,
      v = 0.8 + r() * 0.7,
      rise = (t) => f * (1 + 0.32 * Math.sin(Math.min(1, (t * v) / 0.6) * Math.PI * 0.62));
    return voice(0.72, rise, "o", { to: "a", size: 0.92 + r() * 0.25, breath: 0.16, seed: 1 + ((r() * 90) | 0) });
  };
  const swell = (t) => Math.min(1, t / 0.09) * Math.min(1, Math.max(0, 0.85 - t) / 0.4);
  return norm(fade(mul(people(5, 0.7, one, 21), swell), 0.01, 0.05), 0.8);
}
/** 와아! */
function cheer() {
  const one = (r) => {
    const f = 210 + r() * 240,
      w = 4 + r() * 5,
      shout = (t) => f * (1 + 0.13 * Math.sin(TAU * w * 0.35 * t) + 0.12 * t);
    return voice(1.15, shout, r() < 0.5 ? "a" : "e", { to: "a", size: 0.95 + r() * 0.3, breath: 0.22, seed: 2 + ((r() * 90) | 0) });
  };
  const all = mix([people(5, 1.1, one, 9), 1], [filt(noise(1.2, "white", 17), "bp", 1500, 0.6), 0.35]);
  return norm(fade(mul(all, (t) => Math.min(1, t / 0.07) * Math.min(1, Math.max(0, 1.25 - t) / 0.75)), 0.01, 0.06), 0.85);
}
/** 웅성웅성(반복음): 높이가 다른 목청 다섯을 저마다의 박자로 여닫고, 입 모양(필터)을 말하듯 흔든다. 끝을 비워 이음매를 숨긴다 */
function murmur() {
  const r = seeded(33),
    sec = 1.5,
    parts = [];
  for (let i = 0; i < 5; i++) {
    const f = 108 + i * 31 + r() * 14,
      a = 2.6 + r() * 2.4,
      p = r() * TAU,
      q = r() * TAU,
      throat = tone(sec, (t) => f * (1 + 0.09 * Math.sin(a * 2.1 * t + q)), "saw");
    parts.push([mul(throat, (t) => 0.12 + Math.max(0, Math.sin(TAU * a * t + p)) ** 0.8 * (0.7 + 0.3 * Math.sin(3 * t + q))), 0.4]);
  }
  const src = mix(...parts),
    talk = (lo, hi, w, p) => (t) => lo + (hi - lo) * (0.5 + 0.5 * Math.sin(TAU * w * t + p)),
    low = filt(src, "bp", talk(380, 780, 3.1, 0), 5),
    high = filt(src, "bp", talk(900, 1750, 2.3, 2), 6);
  return norm(fade(mix([low, 1], [high, 0.6], [filt(src, "lp", 300), 0.12]), 0.05, 0.06), 0.75);
}

// ---- 시계와 주방
const tick = () => tap("wood", 1450, { sec: 0.09, hard: 0.9, peak: 0.8 });
const tock = () => tap("wood", 1080, { sec: 0.1, hard: 0.7, peak: 0.8 });
/** 1시 종 땡— */
const bong = () =>
  layers(
    0.95,
    0.15,
    [modal(1.5, material("bell", 622, { decay: 0.72 }), 7), 1],
    [env(fm(0.9, 622, 1.4, (t) => 2.4 * Math.exp(-t * 7)), 0.0008, 0.02, 0.7), 0.6],
    [tap("steel", 900, { sec: 0.2, hard: 1, decay: 0.2 }), 0.4],
    [thud(0.2, 210, 120, 0.1, 0.02, 0.15), 0.5],
  );
/** 위층 셔터가 드르륵 */
function shutter() {
  const slats = spill(15, 4, (i, r) => [clink("steel", 260 + i * 16, 80 + (i % 4), 0.1, 0.06), 0.5 + r() * 0.4, i * 0.017]),
    roll = filt(noise(0.3, "white", 6), "bp", (t) => 700 + 1800 * t, 0.8);
  return layers(0.75, 0.04, ...slats, [mul(roll, (t) => 1 - t / 0.3), 0.4]);
}

// ---- 뽕짝 악기(기준음: 베이스 라2, 나머지 라4)
const kick = () => layers(0.9, 0.02, [thud(0.17, 165, 58, 0.06, 0.012, 0.13), 1], [hiss(0.012, "bp", 1800, 1, 3, 0.0003, 0.001, 0.008), 0.35]);
const snare = () => layers(0.8, 0.02, [hiss(0.13, "bp", 1900, 0.6, 12, 0.0005, 0.005, 0.085), 1], [thud(0.08, 260, 170, 0.04, 0.004, 0.05), 0.7]);
const hat = () => norm(fade(hiss(0.05, "hp", 6500, 0.8, 13, 0.0004, 0.002, 0.03), 0.0002, 0.01), 0.6);
function bass() {
  const string = mix([tone(0.32, 110, "saw"), 0.7], [tone(0.32, 110, "tri"), 0.8], [tone(0.32, 220, "square"), 0.16]);
  return norm(fade(env(filt(string, "lp", (t) => 1100 * Math.exp(-t * 11) + 330, 1.1), 0.004, 0.06, 0.26), 0.001, 0.03), 0.85);
}
/** 짝! 하고 짧게 끊는 오르간 화음 */
function stab(notes) {
  const organ = mix(
    ...notes.map((k) => [tone(0.15, 440 * semi(k), "square"), 0.5]),
    ...notes.map((k) => [tone(0.15, 880 * semi(k), "sine"), 0.25]),
  );
  return norm(fade(env(filt(organ, "lp", 2300, 0.7), 0.003, 0.045, 0.07), 0.001, 0.015), 0.75);
}
/** 가락: 살짝 꺾어 올라가고 뒤로 갈수록 떠는 목청 */
function lead() {
  const scoop = (t) => -1.1 * Math.max(0, 1 - t / 0.045),
    vibrato = (t) => 0.22 * Math.min(1, Math.max(0, t - 0.14) * 6) * Math.sin(TAU * 6.4 * t),
    reed = (detune) => tone(0.62, (t) => 440 * semi(scoop(t) + detune + vibrato(t)), "saw");
  const both = mix([reed(0.07), 0.6], [reed(-0.07), 0.6], [tone(0.62, 880, "sine"), 0.16]);
  return norm(fade(env(filt(both, "lp", (t) => 2600 * Math.exp(-t * 5) + 900, 0.9), 0.008, 0.16, 0.5), 0.002, 0.05), 0.8);
}
/** 팡파르의 나팔 화음 */
function brass() {
  const horn = (k, i) => [tone(0.75, (t) => 440 * semi(k - 0.7 * Math.max(0, 1 - t / 0.05)) * (i % 2 ? 1.004 : 0.997), "saw"), 0.5];
  const open = (t) => 900 + 3000 * Math.min(1, t / 0.05) * Math.exp(-t * 4);
  return norm(fade(env(filt(mix(...[0, 4, 7, 12].map(horn)), "lp", open, 0.9), 0.012, 0.18, 0.6), 0.002, 0.06), 0.85);
}

export default {
  ...{ step, skid, tung },
  ...{ toss, tray, putt, chak, bell1, bell2, rattle },
  ...{ tumble, crash, smash, steel, spin, splat, bonk },
  ...{ coin, cash, gong },
  ...{ hyu, aigo, huh, gasp, wow, cheer, murmur },
  ...{ tick, tock, bong, shutter },
  ...{ kick, snare, hat, bass, stab: () => stab([0, 3, 7]), stabM: () => stab([0, 4, 7]), lead, brass },
};
