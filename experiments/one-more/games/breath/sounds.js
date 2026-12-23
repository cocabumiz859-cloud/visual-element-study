// 소리 재료. 물 밖은 밝고 넓게, 물속은 어둡고 좁게.
// 담는 소리는 조개껍데기가 손에 닿는 "톡"과 가야금 한 줄, 끝은 숨비소리(살아남)와 징(잠김).
import {
  SR,
  noise,
  tone,
  fm,
  gen,
  filt,
  env,
  mix,
  mul,
  norm,
  fade,
  drive,
  pluck,
  modal,
  material,
  seamless,
  seeded,
} from "../../core/dsp.js";

const TAU = Math.PI * 2,
  { exp, sin, cos, min, max } = Math;
const swell = (t, sec) => sin(Math.PI * min(1, t / sec)); // 0 → 1 → 0

/** 물방울 하나: 아래에서 위로 휙 올라가는 짧은 음 */
function blip(f, d = 0.09, up = 1.7) {
  return fade(
    env(
      tone(d * 1.5, (t) => f * (1 + (up - 1) * min(1, t / d))),
      0.003,
      0.004,
      d,
    ),
    0.001,
    0.005,
  );
}
/** 물방울 n 개가 sec 초 동안 lo~hi Hz 로 보글거린다. 앞쪽에 몰려 있다. */
function bubbles(n, sec, lo, hi, seed) {
  const r = seeded(seed),
    parts = [];
  for (let i = 0; i < n; i++)
    parts.push([
      blip(lo + (hi - lo) * r() ** 1.5, 0.03 + r() * 0.08, 1.3 + r() * 0.9),
      0.3 + r() * 0.7,
      r() ** 1.3 * (sec - 0.15),
    ]);
  return mix(...parts);
}
/** 가야금 한 줄: 손톱 소리 + 줄 + 부드러운 바탕음 + 오동나무 몸통 */
function string(f, sec) {
  return norm(
    fade(
      mix(
        [env(filt(noise(0.012, "white", 8), "bp", 2600, 0.8), 0.0004, 0.001, 0.009), 0.35],
        [env(pluck(sec, f, 0.62, 0.9975, 5), 0.001, 0.02, sec * 0.9), 1],
        [
          env(
            tone(0.35, (t) => f * (1 + 0.012 * exp(-t * 40))),
            0.002,
            0.02,
            0.3,
          ),
          0.35,
        ],
        [
          modal(0.12, [
            { f: 210, g: 0.5, d: 0.1 },
            { f: 390, g: 0.3, d: 0.07 },
          ]),
          0.35,
        ],
      ),
      0.0005,
      0.06,
    ),
    0.85,
  );
}
/** 반복 재생할 소리의 이음매를 가장 조용한 자리로 옮긴다(내용은 그대로, 시작점만 돌린다). */
function loopAt(x) {
  const chans = Array.isArray(x) ? x : [x],
    a = chans[0],
    n = a.length,
    W = 40;
  let best = 0,
    low = 9;
  for (let i = W; i < n - 1; i += 16) {
    let m = 0;
    for (let k = 0; k < W && m < low; k++) m = max(m, Math.abs(a[i - k]));
    if (m < low) {
      low = m;
      best = i + 1;
    }
  }
  const turned = chans.map((c) => {
    const y = new Float32Array(n);
    y.set(c.subarray(best));
    y.set(c.subarray(0, best), n - best);
    return y;
  });
  return Array.isArray(x) ? turned : turned[0];
}

const SOUNDS = {
  // ---------------- 물 밖
  /** 밀려왔다 쓸려 가는 파도(좌우가 조금 어긋난다) */
  waves: () => {
    const roll = (t, off) => 0.5 + 0.5 * sin((TAU * t) / 2.6 + off);
    const x = filt(noise(5.4, "pink", 60), "lp", (t) => 700 + 1500 * roll(t, 0) ** 2);
    const left = seamless(
      norm(
        mul(x, (t) => 0.35 + 0.65 * roll(t, -0.4) ** 2),
        0.8,
      ),
      0.2,
    );
    // 오른쪽은 같은 파도를 한 물결쯤 돌려 쓴다: 값은 반인데 두 귀에는 서로 다른 바다로 들린다
    const right = new Float32Array(left.length),
      k = Math.round(2.35 * SR);
    right.set(left.subarray(k));
    right.set(left.subarray(0, k), left.length - k);
    return loopAt([left, right]);
  },
  /** 갈매기: 끼룩, 끼룩, 끽 */
  gull: () => {
    const cry = (sec, a, b) => {
      const f = (t) => a + (b - a) * swell(t, sec * 1.1) - (260 * t) / sec;
      return env(
        mix([fm(sec, f, 1, (t) => 1.6 - t), 0.7], [fm(sec, (t) => f(t) * 2.01, 0.5, 0.8), 0.25]),
        0.03,
        sec * 0.35,
        sec * 0.8,
      );
    };
    return norm(
      fade(
        filt(mix([cry(0.42, 820, 1380), 1], [cry(0.3, 900, 1290), 0.8, 0.44], [cry(0.26, 860, 1210), 0.6, 0.76]), "lp", 3600),
        0.004,
        0.04,
      ),
      0.7,
    );
  },
  /** 풍덩: 갈라지는 물과 묵직한 덩어리, 몸을 감싸는 물, 뒤따르는 물방울 */
  dive: () =>
    norm(
      fade(
        mix(
          [
            drive(
              mix(
                [
                  env(
                    filt(noise(0.7, "white", 11), "lp", (t) => 8200 * exp(-t * 8) + 380),
                    0.002,
                    0.07,
                    0.5,
                  ),
                  1,
                ],
                [
                  env(
                    tone(0.5, (t) => 58 + 150 * exp(-t * 15)),
                    0.002,
                    0.05,
                    0.4,
                  ),
                  1,
                ],
                [
                  env(
                    tone(0.25, (t) => 190 + 330 * exp(-t * 20), "tri"),
                    0.001,
                    0.02,
                    0.18,
                  ),
                  0.5,
                ],
              ),
              1.9,
            ),
            1,
          ],
          [
            env(
              filt(noise(0.55, "white", 12), "bp", (t) => 820 * exp(-t * 3) + 220, 1.3),
              0.04,
              0.12,
              0.4,
            ),
            1.1,
            0.06,
          ],
          [bubbles(26, 1.1, 240, 900, 13), 0.42, 0.14],
        ),
        0.0005,
        0.06,
      ),
      0.9,
    ),
  /**
   * 솟구침: 물덩이가 터지고 물보라가 쏴 하고 흩어진다. 이 판에서 가장 큰 소리다.
   * 살은 500~1500Hz 에 두고, 두 귀에는 물보라만 다르게 들린다: 스피커가 하나뿐인 작은 전화기에서도 여전히 가장 커야 한다.
   */
  breach: () => {
    const body = mix(
      [
        env(
          filt(noise(1.0, "white", 23), "lp", (t) => 3600 * exp(-t * 5) + 420),
          0.001,
          0.08,
          0.8,
        ),
        1.25,
      ],
      [
        env(
          filt(noise(1.2, "white", 27), "bp", (t) => 1500 * exp(-t * 3) + 500, 0.7),
          0.001,
          0.12,
          0.9,
        ),
        2.2,
      ],
      [
        env(
          tone(0.6, (t) => 46 + 120 * exp(-t * 13)),
          0.001,
          0.05,
          0.5,
        ),
        0.7,
      ],
      [
        env(
          tone(0.3, (t) => 180 + 260 * exp(-t * 22), "tri"),
          0.001,
          0.01,
          0.2,
        ),
        0.9,
      ],
    );
    return [21, 22].map((seed) => {
      const spray = env(
        filt(noise(1.4, "white", seed), "bp", (t) => 5200 - 2600 * min(1, t), 0.5),
        0.0008,
        0.06,
        1.1,
      );
      return norm(fade(drive(mix([body, 1], [spray, 0.8]), 2.8), 0.0004, 0.12), 0.97);
    });
  },
  /** 솟구친 뒤 후두둑 떨어지는 물방울 */
  drops: () =>
    [0, 1].map((c) => {
      const r = seeded(31 + c),
        parts = [];
      for (let i = 0; i < 60; i++) {
        const t = r() ** 1.6 * 1.7,
          far = 1 - t / 2.2;
        parts.push([
          env(filt(noise(0.03, "white", 40 + i), "bp", 1200 + r() * 3000, 2.5), 0.0006, 0.002, 0.016 + r() * 0.012),
          (0.3 + r() * 0.7) * far,
          t,
        ]);
        if (i % 3 === 0) parts.push([blip(500 + r() * 1100, 0.035, 1.5), 0.35 * far, t + 0.01]);
      }
      return norm(fade(mix(...parts), 0.001, 0.05), 0.7);
    }),
  /** 참았던 숨을 들이켠다 */
  gasp: () => {
    const sec = 0.6,
      breath = (seed, lo, up, q) => filt(noise(sec, "white", seed), "bp", (t) => lo + up * min(1, t / 0.4), q);
    return norm(
      fade(
        mul(mix([breath(85, 700, 1500, 1.2), 1], [breath(86, 1700, 1600, 2.2), 0.5]), (t) => swell((t / sec) ** 0.7, 1) ** 1.4),
        0.004,
        0.05,
      ),
      0.8,
    );
  },
  /** 숨비소리: 호오이— 하고 미끄러지며 터져 나오는 해녀의 휘파람 */
  sumbi: () => {
    const sec = 0.95,
      clip = (v) => max(0, min(1, v));
    const f = (t) => {
      const k = t / sec;
      return 1210 + 960 * clip((k - 0.12) / 0.4) ** 0.8 - 420 * clip((k - 0.62) / 0.38) ** 1.4 + 9 * sin(TAU * 6 * t) * k;
    };
    const a = (t) => {
      const k = t / sec;
      return min(1, k / 0.09) * (1 - clip((k - 0.72) / 0.28)) ** 1.2 * (0.75 + 0.25 * k);
    };
    return norm(
      fade(
        mul(
          mix([tone(sec, f), 0.7], [tone(sec, (t) => f(t) * 2.003), 0.09], [filt(noise(sec, "white", 87), "bp", f, 9), 0.9]),
          a,
        ),
        0.004,
        0.05,
      ),
      0.75,
    );
  },
  /** 셈: 진주가 나무함에 쏟아진다 */
  pour: () => {
    const r = seeded(91),
      parts = [],
      n = 26;
    for (let i = 0; i < n; i++) {
      const t = (i / n) ** 0.85 * 0.62;
      parts.push([
        modal(0.14, material("glass", 1000 + (900 * i) / n + r() * 500, { decay: 0.3, seed: i + 2 }), i + 1),
        0.5 + r() * 0.4,
        t,
      ]);
      parts.push([modal(0.08, material("wood", 480 + r() * 260, { seed: i + 5 }), i + 3), 0.5, t]);
    }
    return norm(fade(mix(...parts), 0.0005, 0.04), 0.75);
  },

  // ---------------- 물속
  /** 깊은 곳의 낮은 울림 */
  deep: () => {
    const sec = 5.2,
      still = 1e5; // still: 거의 줄지 않는 울림
    const drone = mul(
      modal(
        sec,
        [
          { f: 55, g: 0.5, d: still },
          { f: 82.5, g: 0.24, d: still },
          { f: 220.4, g: 0.08, d: still },
          { f: 330.6, g: 0.04, d: still },
        ],
        4,
      ),
      (t) => 0.8 + 0.2 * sin((TAU * t) / 2.6),
    );
    return loopAt(
      seamless(
        norm(
          mix([filt(noise(sec, "brown", 51), "lp", 210), 0.9], [drone, 0.34], [filt(noise(sec, "pink", 52), "bp", 420, 3), 0.18]),
          0.8,
        ),
        0.3,
      ),
    );
  },
  /** 오리발이 물을 미는 소리 */
  kick: () =>
    norm(
      fade(
        mul(
          filt(noise(0.26, "white", 61), "bp", (t) => 240 + 560 * swell(t, 0.2), 1.2),
          (t) => swell(t, 0.26) ** 1.7,
        ),
        0.003,
        0.02,
      ),
      0.7,
    ),
  /** 몸을 꺾을 때 휘감기는 물 */
  turn: () =>
    norm(
      fade(
        mix(
          [
            mul(
              filt(noise(0.5, "white", 63), "bp", (t) => 1100 * exp(-t * 3) + 260),
              (t) => min(1, t / 0.03) * exp(-t * 8),
            ),
            1,
          ],
          [bubbles(12, 0.5, 420, 1300, 64), 0.4, 0.04],
        ),
        0.002,
        0.04,
      ),
      0.8,
    ),
  bub: () => norm(fade(bubbles(9, 0.42, 380, 1150, 65), 0.002, 0.04), 0.7),
  bubs: () => norm(fade(bubbles(34, 1.1, 260, 1300, 66), 0.002, 0.05), 0.75),
  /** 물방울 기둥 */
  vent: () =>
    loopAt(
      seamless(
        norm(mix([filt(noise(2.4, "white", 67), "bp", 620, 0.8), 0.22], [bubbles(110, 2.4, 240, 980, 68), 0.8]), 0.8),
        0.15,
      ),
    ),

  // ---------------- 담기: 소라(나무) · 전복(돌) · 진주조개(유리) · 큰 진주(종)
  tok0: () =>
    norm(
      fade(
        mix(
          [modal(0.2, material("wood", 620, { decay: 1.1 }), 3), 1],
          [blip(520, 0.05, 1.9), 0.5, 0.012],
          [env(filt(noise(0.01, "white", 71), "bp", 3000, 0.8), 0.0004, 0.001, 0.007), 0.5],
        ),
        0.0004,
        0.02,
      ),
      0.8,
    ),
  tok1: () =>
    norm(
      fade(
        mix(
          [modal(0.25, material("stone", 480, { decay: 2 }), 4), 0.9],
          [modal(0.2, material("wood", 420), 5), 0.7],
          [blip(430, 0.06, 2), 0.5, 0.012],
        ),
        0.0004,
        0.03,
      ),
      0.8,
    ),
  tok2: () =>
    norm(
      fade(
        mix(
          [modal(0.5, material("glass", 880, { decay: 0.6 }), 6), 0.7],
          [modal(0.22, material("wood", 520), 5), 0.7],
          [blip(640, 0.06, 2), 0.4, 0.01],
        ),
        0.0004,
        0.05,
      ),
      0.8,
    ),
  tok3: () =>
    norm(
      fade(
        mix(
          [modal(1.5, material("bell", 440, { decay: 0.75 }), 7), 0.8],
          [modal(0.3, material("wood", 300), 5), 0.8],
          [
            env(
              tone(0.3, (t) => 70 + 90 * exp(-t * 18)),
              0.002,
              0.02,
              0.24,
            ),
            0.8,
          ],
          [blip(700, 0.07, 2), 0.35, 0.01],
        ),
        0.0004,
        0.1,
      ),
      0.85,
    ),
  /** 가야금 세 줄(라 아래·가운데·위). 사이 음은 빠르기로 만든다 */
  str1: () => string(146.83, 1.5),
  str2: () => string(293.66, 1.3),
  str3: () => string(587.33, 1.1),

  // ---------------- 숨과 심장
  /** 돌아갈 숨을 넘어섰다: 북 한 번. 가죽의 330~690Hz 가 있어야 휴대폰에서도 북으로 들린다 */
  drum: () =>
    norm(
      fade(
        drive(
          mix(
            [
              env(
                tone(1.2, (t) => 62 + 46 * exp(-t * 20)),
                0.002,
                0.04,
                1,
              ),
              0.7,
            ],
            [
              modal(0.7, [
                { f: 128, g: 0.6, d: 0.6 },
                { f: 197, g: 0.5, d: 0.42 },
                { f: 330, g: 0.8, d: 0.34 },
                { f: 470, g: 0.65, d: 0.26 },
                { f: 690, g: 0.4, d: 0.16 },
              ]),
              1,
            ],
            [env(filt(noise(0.09, "white", 81), "lp", 2600), 0.001, 0.004, 0.07), 0.9],
          ),
          2,
        ),
        0.0006,
        0.12,
      ),
      0.92,
    ),
  /** 두근. 58Hz 를 세게 몰아 배음을 내고 가슴 울림을 얹는다: 작은 스피커는 낮은 음을 못 내지만, 배음이 있으면 귀가 낮은 음으로 알아듣는다 */
  heart: () => {
    const beat = (f, d, k) =>
      mix(
        [
          drive(
            env(
              tone(d * 1.4, (t) => f * (1 + 0.9 * exp(-t * 30))),
              0.004,
              0.02,
              d,
            ),
            4,
          ),
          0.5,
        ],
        [env(filt(noise(0.06, "brown", 83), "bp", 340, 1.2), 0.002, 0.008, 0.055), 1.6 * k],
        [
          env(
            tone(0.2, (t) => 250 * (1 + exp(-t * 40)), "tri"),
            0.002,
            0.02,
            0.13,
          ),
          1.2 * k,
        ],
        [
          modal(0.2, [
            { f: 330, g: 0.6, d: 0.12 },
            { f: 520, g: 0.4, d: 0.08 },
            { f: 810, g: 0.25, d: 0.05 },
          ]),
          0.6 * k,
        ],
      );
    return norm(fade(mix([beat(58, 0.17, 1), 1], [beat(50, 0.2, 0.75), 0.75, 0.2]), 0.001, 0.05), 0.92);
  },
  /** 활로 그은 두 줄. 숨이 모자란 채 올라가는 동안 아래에 깔리며 조여 온다 */
  bow: () => {
    const sec = 3.6;
    const line = (f, hz, off, depth) =>
      mul(
        tone(sec, (t) => f * (1 + 0.004 * sin(TAU * 5.1 * t + off)), "saw"),
        (t) => 1 - depth + depth * sin(TAU * hz * t + off),
      );
    // 레와 라, 두 줄. 느리게 부풀고 꺼지는 떨림이 서로 어긋나 조여 온다
    const x = seamless(
      norm(filt(mix([line(146.8, 0.92, 0.3, 0.38), 1], [line(220.2, 1.36, 1.7, 0.3), 0.6]), "bp", 620, 0.5), 0.7),
      0.35,
    );
    const half = x.length / SR / 2; // 한 바퀴에 두 번 활을 바꾼다
    return mul(x, (t) => {
      const near = Math.abs(((t + half / 2) % half) - half / 2);
      return 1 - exp(-((near / 0.03) ** 2));
    });
  },
  /** 물숨의 이명: 아주 가까운 두 음이 맥놀이한다 */
  hum: () =>
    loopAt(
      seamless(
        norm(
          gen(4.2, (t) => (sin(TAU * 1177.5 * t) + 0.12 * sin(TAU * 2355 * t)) * cos(TAU * 3.5 * t)),
          0.6,
        ),
        0.2,
      ),
    ),
  /** 잠김: 징. 채가 닿는 둔한 소리, 낮은 몸통, 그 위로 번지는 쇳소리. 조금 몰아야 쇠가 우그러지듯 무겁고, 작은 스피커에도 들린다 */
  jing: () => {
    const plate = (sec, seed, ...parts) =>
      modal(
        sec,
        parts.map(([f, g, d]) => ({ f, g, d })),
        seed,
      );
    const body = plate(3.2, 9, [98, 1, 3], [99.3, 0.7, 3], [147, 0.35, 2.4], [196.5, 0.5, 2.6], [247, 0.3, 2]),
      metal = plate(2.6, 10, [294, 0.5, 2.2], [371, 0.4, 1.8], [441, 0.45, 1.7], [560, 0.34, 1.3], [702, 0.2, 1], [884, 0.14, 0.8]),
      mallet = env(filt(noise(0.3, "pink", 92), "bp", 700, 0.8), 0.004, 0.02, 0.2);
    return norm(fade(drive(mix([body, 0.6], [env(metal, 0.03, 1, 1.6), 2.4], [mallet, 1.1]), 1), 0.004, 0.3), 0.85);
  },
};

// 껍데기는 문을 연 뒤 이 차례로 조금씩 굽는다. 먼저 들릴 것이 먼저: 첫 자맥질과 첫 소라에서 소리를 굽느라 멈칫하면 안 된다
const FIRST = ["waves", "dive", "turn", "kick", "bubs", "bub", "tok0", "str1", "str2"];
export default Object.fromEntries([...FIRST, ...Object.keys(SOUNDS)].map((k) => [k, SOUNDS[k]]));
