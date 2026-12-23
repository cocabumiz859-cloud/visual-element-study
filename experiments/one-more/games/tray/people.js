// 요리사, 테이블 손님, 뒤에서 구경하는 상인들. 원점은 모두 몸이 가려지는 윗면(창턱·식탁·좌판)이고 위가 -y.
import { TAU, clamp, lerp } from "../../core/kit.js";
import { INK, PAL, ink, oval, box, poly, limb, line, cloud } from "./draw.js";

const L = 0.046, // 바깥 먹선(m)
  l = 0.03; // 안쪽 먹선
const DARK = "#2b1d18", // 검은 눈썹
  INSIDE = "#8c1c16"; // 벌린 입 속
/** 좌우 한 쌍을 그린다. */
const both = (draw) => {
  draw(-1);
  draw(1);
};

// ================================================================ 요리사
/** p: look(-1..1 고개), up(두 팔 0 창턱 … 1 번쩍), out(밀어 던진 팔 0..1), bob(+ 아래로), tilt, mood calm|wow */
export function drawChef(g, { look = 0, up = 0, out = 0, bob = 0, tilt = 0, mood = "calm" }) {
  const wow = mood === "wow";
  g.save();
  g.translate(0, bob);
  g.rotate(tilt);
  coat(g, look);
  g.save();
  g.translate(look * 0.05, -0.62);
  both((s) => {
    oval(g, s * 0.2, 0.02, 0.045, 0.06); // 귀
    ink(g, PAL.skin, l * 1.2);
  });
  oval(g, 0, 0, 0.215, 0.2);
  ink(g, PAL.skin, L);
  chefFace(g, look * 0.07, look, wow);
  g.translate(0, -0.15);
  g.rotate(-tilt * 1.6 - look * 0.05);
  chefHat(g);
  g.restore();
  // 두 팔: 창턱을 짚었다가 → 쟁반을 번쩍
  const k = clamp(up),
    handX = lerp(0.4, 0.3, k) + out * 0.12,
    handY = lerp(-0.02, -1.02, k);
  both((s) => {
    const x = s * handX + look * 0.04;
    limb(g, [s * 0.27, -0.36, s * (0.47 - up * 0.03) * 1.12, lerp(-0.12, -0.62, up), x, handY], 0.13, "#fff", L);
    oval(g, x, handY, 0.072);
    ink(g, PAL.skin, L * 0.9);
  });
  g.restore();
}
/** 요리사가 든 쟁반의 바닥 가운데(요리사 원점 기준) */
export const chefHold = (p) => [(p.look ?? 0) * 0.04, lerp(-0.03, -1.08, clamp(p.up ?? 0))];

/** 두 줄 단추 흰 웃옷과 빨간 목수건 */
function coat(g, look) {
  g.beginPath();
  g.moveTo(-0.34, 0.12);
  g.quadraticCurveTo(-0.4, -0.38, -0.17, -0.47);
  g.lineTo(0.17, -0.47);
  g.quadraticCurveTo(0.4, -0.38, 0.34, 0.12);
  g.closePath();
  ink(g, "#fff", L);
  g.save();
  g.clip();
  g.fillStyle = "#dfe3e0"; // 등 쪽 그늘
  g.fillRect(look > 0 ? -0.45 : 0.2, -0.5, 0.25, 0.7);
  g.restore();
  both((s) => {
    for (const y of [-0.3, -0.17, -0.04]) {
      oval(g, s * 0.075 + look * 0.06, y, 0.022);
      ink(g, INK);
    }
  });
  const f = look * 0.05;
  poly(g, [-0.13 + f, -0.46, 0.13 + f, -0.46, look * 0.08, -0.33]);
  ink(g, PAL.red, l);
}
function chefFace(g, x, look, wow) {
  both((s) => {
    const r = wow ? 0.052 : 0.036;
    oval(g, x + s * 0.085, -0.03, r, r * 1.25);
    ink(g, "#fff", l * 0.7);
    oval(g, x + s * 0.085 + look * 0.012, -0.01, 0.022, 0.026);
    ink(g, INK);
    g.save(); // 눈썹
    g.translate(x + s * 0.085, wow ? -0.13 : -0.1);
    g.rotate(s * (wow ? -0.3 : 0.28));
    line(g, [-0.045, 0, 0.045, 0], l * 1.3, PAL.hair);
    g.restore();
  });
  if (wow) {
    oval(g, x, 0.13, 0.05, 0.06);
    ink(g, INSIDE, l);
  }
  both((s) => {
    g.beginPath(); // 콧수염
    g.moveTo(x, 0.055);
    g.bezierCurveTo(x + s * 0.05, 0.03, x + s * 0.13, 0.05, x + s * 0.19, 0);
    g.bezierCurveTo(x + s * 0.19, 0.09, x + s * 0.08, 0.13, x, 0.085);
    g.closePath();
    ink(g, PAL.hair, l * 0.6);
  });
  oval(g, x, 0.035, 0.045, 0.036); // 코
  ink(g, "#ff9d86", l);
}
function chefHat(g) {
  cloud(g, [-0.13, -0.2, 0.11, 0, -0.26, 0.13, 0.13, -0.2, 0.11, 0, -0.14, 0.13], "#fff", L);
  box(g, -0.16, -0.13, 0.32, 0.16, 0.03);
  ink(g, "#fff", L);
  g.fillStyle = "#fff";
  g.fillRect(-0.13, -0.18, 0.26, 0.08);
  for (const q of [-0.06, 0.03]) line(g, [q, -0.1, q, -0.2], l * 0.7, "#c9cfcb");
}

// ================================================================ 시장 사람들
/** hair 머리 모양, hc 머리·모자 색, skin 살색, top 웃옷, face 얼굴 특징 */
export const FOLK = [
  { hair: "cap", hc: "#1f8a48", skin: "#f5b98a", top: "#6b7a8f", face: "grandpa" }, // 새마을 모자 할아버지
  { hair: "helmet", hc: "#ffffff", skin: "#e8a878", top: "#ff7a1c", face: "tough" }, // 안전모 아저씨
  { hair: "bowl", hc: "#241a18", skin: "#ffd2a8", top: "#2b3f73", face: "kid" }, // 바가지머리 학생
  { hair: "bun", hc: "#8b8f96", skin: "#f3bd94", top: "#b04ac0", face: "granny" }, // 쪽머리 할머니
  { hair: "short", hc: "#2b1d18", skin: "#f7c39a", top: "#ffffff", face: "tie" }, // 넥타이 회사원
  { hair: "perm", hc: "#5a2d1c", skin: "#ffcb9a", top: "#ff6f61", face: "lady" }, // 뽀글머리 이웃 상인
  { hair: "bald", hc: "#ccaaaa", skin: "#eda878", top: "#3b9ed8", face: "tough" }, // 대머리 생선 장수
  { hair: "long", hc: "#1e1b22", skin: "#ffd7b5", top: "#ffd84a", face: "lady" }, // 양갈래 손님
  { hair: "towel", hc: "#ffffff", skin: "#e2a070", top: "#4aa564", face: "grandpa" }, // 수건 두른 채소 장수
];
const SHADOW = "#eda500", // mono: 아직 돌아보지 않은 사람은 호박색 한 톤의 실루엣
  SHADOW_LINE = "#a86a00";

/**
 * 가슴 위만 보이는 사람. p: face(-1..1 고개), look [x,y] 눈길, mouth 0 다묾 · 1 오 · 2 활짝 · 3 활짝 웃는 눈,
 * up 0..1 만세, bob(+ 아래로), tilt, mono 실루엣, item 1 이면 젓가락
 */
export function person(g, spec, { face = 0, look = [0, 0], mouth = 0, up = 0, bob = 0, tilt = 0, mono = false, item = 0 } = {}) {
  // 색과 선 굵기를 정해 둔 붓
  const pen = {
    g,
    mono,
    color: (c) => (mono ? SHADOW : c),
    edge: mono ? SHADOW_LINE : INK,
    out: mono ? L * 0.7 : L,
    inner: mono ? l * 0.8 : l,
  };
  const arms = () => both((s) => arm(pen, spec, s, up, item && s > 0));
  g.save();
  g.translate(0, bob);
  g.rotate(tilt);
  if (up < 0.35) arms(); // 내린 팔은 몸 뒤, 든 팔은 몸 앞
  shirt(pen, spec);
  g.save();
  g.translate(face * 0.02, -0.46);
  head(pen, spec, face);
  if (mono) sleepyEyes(pen, face);
  else folkFace(pen, spec, face * 0.075, look, mouth);
  g.restore();
  if (up >= 0.35) arms();
  g.restore();
}

function shirt({ g, mono, color, edge, out, inner }, spec) {
  g.beginPath();
  g.moveTo(-0.27, 0.15);
  g.quadraticCurveTo(-0.3, -0.22, -0.12, -0.27);
  g.lineTo(0.12, -0.27);
  g.quadraticCurveTo(0.3, -0.22, 0.27, 0.15);
  g.closePath();
  ink(g, color(spec.top), out, edge);
  if (mono) return;
  if (spec.face === "tie") {
    poly(g, [-0.08, -0.27, 0.08, -0.27, 0, -0.17]);
    ink(g, "#dfe6ea", inner * 0.7);
    poly(g, [-0.035, -0.2, 0.035, -0.2, 0.045, 0, 0, 0.05, -0.045, 0]);
    ink(g, PAL.red, inner * 0.8);
  }
  if (spec.hair === "helmet") both((s) => line(g, [s * 0.12, -0.24, s * 0.13, 0.1], 0.045, "#ffe14d")); // 안전띠
}
function arm({ g, mono, color, out, inner }, spec, s, up, chopsticks) {
  const hand = [s * lerp(0.2, 0.36, up), lerp(-0.02, -0.72, up)],
    path = [s * 0.22, -0.18, s * lerp(0.38, 0.46, up), lerp(0.02, -0.34, up), ...hand];
  if (chopsticks) {
    g.save();
    g.translate(...hand);
    g.rotate(s * lerp(0.5, 0.15, up));
    for (const q of [-0.022, 0.026]) limb(g, [q, 0.05, q * 1.5, -0.3], 0.022, color("#e0572e"), inner * 0.8);
    g.restore();
  }
  limb(g, path, 0.1, color(spec.top), mono ? 0 : out);
  if (mono) return;
  oval(g, ...hand, 0.062);
  ink(g, spec.skin, out * 0.9);
}

function head(pen, spec, face) {
  const { g, color, edge, out, inner } = pen,
    hair = HAIR[spec.hair];
  hair.back?.(pen, spec, face);
  if (!hair.coversEars)
    both((s) => {
      oval(g, s * 0.185, 0.01, 0.038, 0.05);
      ink(g, color(spec.skin), inner * 1.2, edge);
    });
  oval(g, 0, 0, 0.19, 0.185);
  ink(g, color(spec.skin), out, edge);
  hair.front?.(pen, spec, face);
}
/** 가르마 탄 앞머리(쪽머리·양갈래) */
function parted({ g, color, edge, out }, spec, face) {
  g.beginPath();
  g.moveTo(-0.2, -0.03);
  g.bezierCurveTo(-0.23, -0.27, 0.23, -0.27, 0.2, -0.03);
  g.quadraticCurveTo(0.12, -0.12, face * 0.045, -0.14);
  g.quadraticCurveTo(-0.12, -0.12, -0.2, -0.03);
  g.closePath();
  ink(g, color(spec.hc), out * 0.9, edge);
}
/** 머리 모양마다: back 얼굴 뒤, front 얼굴 위 */
const HAIR = {
  bald: {
    front({ g, mono, inner }) {
      line(g, [-0.06, -0.14, -0.02, -0.155], inner, mono ? "#ffcf5a" : "#fff"); // 반짝
    },
  },
  bowl: {
    front({ g, color, edge, out }, spec) {
      g.beginPath();
      g.moveTo(-0.215, -0.02);
      g.bezierCurveTo(-0.24, -0.29, 0.24, -0.29, 0.215, -0.02);
      g.lineTo(0.16, -0.075);
      g.quadraticCurveTo(0, -0.055, -0.16, -0.075);
      g.closePath();
      ink(g, color(spec.hc), out * 0.9, edge);
    },
  },
  short: {
    front({ g, color, edge, out }, spec) {
      g.beginPath();
      g.moveTo(-0.195, -0.02);
      g.bezierCurveTo(-0.24, -0.26, 0.2, -0.3, 0.2, -0.03);
      g.quadraticCurveTo(0.13, -0.11, 0.05, -0.1);
      g.quadraticCurveTo(-0.08, -0.07, -0.195, -0.02);
      g.closePath();
      ink(g, color(spec.hc), out * 0.9, edge);
    },
  },
  bun: {
    back({ g, color, edge, out }, spec, face) {
      oval(g, -face * 0.12, -0.26, 0.09, 0.075);
      ink(g, color(spec.hc), out, edge);
    },
    front: parted,
  },
  long: {
    coversEars: true,
    back({ g, mono, color, edge, out, inner }, spec) {
      both((s) => {
        g.beginPath();
        g.moveTo(s * 0.1, -0.12);
        g.quadraticCurveTo(s * 0.34, -0.06, s * 0.29, 0.13);
        g.quadraticCurveTo(s * 0.24, 0.25, s * 0.13, 0.17);
        g.closePath();
        ink(g, color(spec.hc), out, edge);
        if (mono) return;
        oval(g, s * 0.2, -0.05, 0.04); // 머리 방울
        ink(g, PAL.red, inner * 0.7);
      });
    },
    front: parted,
  },
  perm: {
    coversEars: true,
    back({ g, color, edge, out }, spec) {
      const curls = [
        [-0.17, -0.03, 0.09], [-0.19, -0.13, 0.09], [-0.1, -0.2, 0.1], [0.02, -0.22, 0.1],
        [0.13, -0.18, 0.09], [0.19, -0.09, 0.09], [0.18, 0.01, 0.08],
      ];
      cloud(g, curls.flat(), color(spec.hc), out, edge);
    },
    front({ g, color, edge, inner }, spec) {
      const fringe = [[-0.13, -0.12, 0.06], [-0.04, -0.15, 0.065], [0.06, -0.15, 0.065], [0.14, -0.11, 0.055]];
      cloud(g, fringe.flat(), color(spec.hc), inner, edge);
    },
  },
  cap: {
    front({ g, mono, color, edge, out, inner }, spec, face) {
      g.beginPath();
      g.moveTo(-0.2, -0.05);
      g.bezierCurveTo(-0.21, -0.25, 0.21, -0.25, 0.2, -0.05);
      g.closePath();
      ink(g, color(spec.hc), out, edge);
      const d = face < -0.1 ? -1 : 1; // 챙
      g.beginPath();
      g.moveTo(-0.02 * d, -0.06);
      g.quadraticCurveTo(0.2 * d, -0.1, 0.32 * d, -0.035);
      g.quadraticCurveTo(0.2 * d, -0.01, -0.04 * d, -0.04);
      g.closePath();
      ink(g, color(spec.hc), out * 0.9, edge);
      if (mono) return;
      oval(g, face * 0.075, -0.14, 0.035);
      ink(g, "#ffe14d", inner * 0.7);
    },
  },
  helmet: {
    front({ g, mono, color, edge, out }, spec, face) {
      g.beginPath();
      g.moveTo(-0.215, -0.06);
      g.bezierCurveTo(-0.22, -0.31, 0.22, -0.31, 0.215, -0.06);
      g.closePath();
      ink(g, color(spec.hc), out, edge);
      box(g, -0.25, -0.085, 0.5, 0.05, 0.02);
      ink(g, color(spec.hc), out * 0.9, edge);
      if (!mono) line(g, [face * 0.075, -0.24, face * 0.075, -0.12], 0.04, "#3fa34d");
    },
  },
  towel: {
    front({ g, mono, color, edge, out }, spec) {
      g.beginPath();
      g.moveTo(-0.2, -0.05);
      g.bezierCurveTo(-0.22, -0.27, 0.22, -0.27, 0.2, -0.05);
      g.quadraticCurveTo(0, -0.13, -0.2, -0.05);
      g.closePath();
      ink(g, color(spec.hc), out, edge);
      if (!mono) for (const q of [-0.09, 0.02, 0.12]) line(g, [q, -0.2, q - 0.02, -0.1], 0.022, PAL.red);
    },
  },
};

/** 아직 제 일에 바쁜 사람: 눈만 두 줄 */
function sleepyEyes({ g, edge, inner }, face) {
  if (Math.abs(face) >= 0.95) return;
  const x = face * 0.075;
  both((s) => line(g, [x + s * 0.07 - 0.02, 0.01, x + s * 0.07 + 0.02, 0.01], inner * 0.9, edge));
}
/** x: 고개를 돌린 만큼 옮겨 간 얼굴 가운데 */
function folkFace({ g, inner }, { face }, x, look, mouth) {
  const old = face === "grandpa" || face === "granny";
  // 눈썹
  if (old) both((s) => line(g, [x + s * 0.045, -0.055, x + s * 0.115, -0.06], inner * 1.2, face === "granny" ? "#777" : "#fff"));
  else both((s) => line(g, [x + s * 0.045, -0.065 - mouth * 0.008, x + s * 0.115, -0.07 - mouth * 0.012], inner, DARK));
  // 눈
  const r = 0.042 + mouth * 0.007;
  both((s) => {
    const ex = x + s * 0.075;
    if (mouth >= 3) {
      g.beginPath();
      g.arc(ex, 0.015, 0.034, Math.PI * 1.1, Math.PI * 1.9);
      ink(g, null, inner * 1.2);
      return;
    }
    oval(g, ex, 0, r, r * 1.15);
    ink(g, "#fff", inner * 0.75);
    oval(g, ex + look[0] * r * 0.5, look[1] * r * 0.6, 0.02, 0.022);
    ink(g, INK);
  });
  if (face === "granny" || face === "kid")
    both((s) => {
      oval(g, x + s * 0.075, 0, 0.062, 0.06); // 안경
      ink(g, null, inner * 0.8, face === "kid" ? INK : "#b0483a");
    });
  if (face === "granny" || face === "lady")
    both((s) => {
      oval(g, x + s * 0.12, 0.065, 0.032, 0.024); // 볼
      ink(g, PAL.cheek);
    });
  if (face === "grandpa")
    both((s) => {
      g.beginPath(); // 흰 콧수염
      g.moveTo(x, 0.06);
      g.quadraticCurveTo(x + s * 0.07, 0.045, x + s * 0.12, 0.09);
      g.quadraticCurveTo(x + s * 0.05, 0.1, x, 0.085);
      ink(g, "#fff", inner * 0.6);
    });
  // 입
  const y = 0.1;
  g.beginPath();
  if (mouth < 0.5) {
    g.arc(x, y - 0.02, 0.035, 0.15 * Math.PI, 0.85 * Math.PI);
    ink(g, null, inner);
  } else if (mouth < 1.5) {
    g.ellipse(x, y, 0.028, 0.032, 0, 0, TAU);
    ink(g, INSIDE, inner * 0.8);
  } else {
    g.moveTo(x - 0.075, y - 0.03);
    g.quadraticCurveTo(x, y - 0.01, x + 0.075, y - 0.03);
    g.quadraticCurveTo(x + 0.055, y + 0.065, x, y + 0.065);
    g.quadraticCurveTo(x - 0.055, y + 0.065, x - 0.075, y - 0.03);
    ink(g, INSIDE, inner * 0.8);
  }
}
