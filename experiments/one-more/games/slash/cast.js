// 등장인물. 흰 도포에 먹 삿갓, 주홍 목도리의 검객과 먹물 도깨비들.
// 자세마다 가장자리가 조금씩 다른 그림을 여러 장 만들어 돌려 쓴다(손으로 그린 듯 살아 있게).
import { TAU, clamp, ease, lerp, noise1 } from "../../core/kit.js";
import { INK, PAPER, RED, blob, canvas, inkify, line, load, tint } from "./ink.js";

/**
 * 단위 좌표로 그린 뒤 먹을 먹인 스프라이트. box = [왼, 위, 오른, 아래] (발밑 가운데가 0,0)
 * ink 는 inkify 의 옵션(px 는 단위 길이). null 이면 먹이지 않고 그린 그대로 둔다.
 */
function art(U, box, draw, ink = {}) {
  const [l, t, r, b] = box;
  let c = canvas((r - l) * U, (b - t) * U);
  const g = c.getContext("2d", { willReadFrequently: true });
  g.scale(U, U);
  g.translate(-l, -t);
  g.lineCap = g.lineJoin = "round";
  draw(g);
  if (ink) c = inkify(c, { seed: 1, wash: 0.1, streak: 0.14, ...ink, px: Math.max(0.8, U * (ink.px ?? 0.17)) });
  return Object.assign(c, { l, t, U });
}
/** 스프라이트를 발밑 기준으로 찍는다. 부르는 쪽이 단위 좌표계로 확대해 두었다고 본다. */
export const put = (g, s) => g.drawImage(s, s.l, s.t, s.width / s.U, s.height / s.U);

// ---- 도깨비: 두루뭉술한 먹 덩어리 세 가지 --------------------------------------
const FOE_BOX = [-7, -13.5, 7, 1.6];
/** horns 뿔(뿌리 굵기 w, 지나는 점 p) · tip 뿔 끝 굵기 · body 몸 윤곽 · hem 아랫자락의 왼·오른 끝 · eyes 눈이 벌어진 거리와 높이 */
const FOES = [
  {
    // 뿔 둘 달린 둥근 놈
    horns: [
      { w: 1.7, p: [[-2.2, -8.4], [-3.6, -10.4], [-3.1, -12.4]] },
      { w: 1.5, p: [[1.9, -8.7], [3.2, -10.2], [3.3, -11.7]] },
    ],
    tip: 0.12,
    body: [
      [-3.6, -8], [0, -9.6], [3.7, -7.9], [4.9, -4.2], [4.5, -0.9], [2, 0.1], [-2.2, 0.1], [-4.7, -0.9], [-4.9, -4.4],
    ],
    hem: [-4.6, 4.4],
    eyes: [1.62, -5.5],
  },
  {
    // 외뿔 길쭉한 놈
    horns: [{ w: 2, p: [[-0.4, -9.8], [0.5, -11.6], [2.1, -12.9]] }],
    tip: 0.12,
    body: [
      [-2.7, -9], [0, -10.8], [2.9, -8.9], [3.9, -5], [4.3, -1], [1.8, 0.1], [-1.9, 0.1], [-4.2, -1], [-3.8, -5.2],
    ],
    hem: [-4, 4],
    eyes: [1.45, -6.3],
  },
  {
    // 납작하고 넓은 놈, 머리털 셋
    horns: [
      { w: 1.5, p: [[-2.6, -6.9], [-4.4, -8.4], [-4.5, -9.9]] },
      { w: 1.4, p: [[-0.2, -7.6], [-0.5, -9.6], [0.5, -11]] },
      { w: 1.5, p: [[2.3, -7], [4, -8.2], [4.9, -9.8]] },
    ],
    tip: 0.1,
    body: [
      [-4.2, -6.4], [0, -8], [4.3, -6.3], [5.6, -3.3], [5, -0.7], [2.2, 0.1], [-2.4, 0.1], [-5.1, -0.8], [-5.6, -3.5],
    ],
    hem: [-5, 5],
    eyes: [1.8, -4.7],
  },
];
function foeShape(g, { horns, tip, body, hem: [x0, x1] }, seed) {
  for (const { w, p } of horns) line(g, p, (t) => w * (1 - t) + tip);
  blob(g, body, load(0.05, 0, 1.5));
  // 아랫자락: 도롱이처럼 마른 붓으로 쓸어내린다
  for (let i = 0; i < 9; i++) {
    const x = x0 + ((i + 0.5) / 9) * (x1 - x0), s = Math.sin(i * 12.9 + seed * 4.1);
    const straw = [[x * 0.86, -4], [x, -1.6], [x * 1.07 + s * 0.35, 0.5 + s * 0.45]];
    line(g, straw, (t) => 1.5 - 0.7 * t, (t) => 0.05 + 0.62 * t * t, 0, 7);
  }
}

// ---- 검객 --------------------------------------------------------------------
// 흰 도포(종이색 속 + 굵은 붓 테두리), 넓은 먹 삿갓. 도깨비가 검은 덩어리라서 흰 몸이 한눈에 띈다.
const ROBE = "#fdfcf8", HERO_BOX = [-12, -14, 12, 2.4];
/** 굵기가 살아 있는 테두리: 아래·뒤쪽은 굵고 위·앞쪽은 가늘다. */
function loop(g, p, k = 1) {
  const q = [...p, p[0]], n = p.length;
  const width = (t) => {
    const i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i;
    const x = q[i][0] + (q[i + 1][0] - q[i][0]) * f, y = q[i][1] + (q[i + 1][1] - q[i][1]) * f;
    return k * (0.62 + 0.05 * (y + 3) - 0.035 * x + 0.12 * Math.sin(t * 23));
  };
  line(g, q, width, 0.1, 0, n * 5);
}
const shade = (g, p, w) => line(g, p, w, 0.5, 0.66); // 옅은 먹 그늘
const fold = (g, p, w = 0.5) => line(g, p, (t) => w * (1 - 0.45 * t), (t) => 0.1 + 0.35 * t); // 옷 주름
const belt = (g, p, w = 1.15) => line(g, p, w, 0.05); // 허리띠
const foot = (g, x) => line(g, [[x - 0.8, 0.5], [x + 0.8, 0.7]], 1.1);
const sheath = (g, p) => line(g, p, (t) => 1.02 - 0.34 * t); // 칼집
/** 칼자루와 코등이. */
const hilt = (g, grip, guard) => {
  line(g, grip, 0.72);
  line(g, guard, 0.6);
};
/**
 * 자세마다: hat 삿갓 자리(x, y, 기울기) · neck 목도리 매듭 · hand 칼 쥔 손
 * layers 는 뒤에서 앞으로 겹치는 옷: robe 도포 윤곽(종이색으로 칠하고 붓 테두리를 두른다), ink 그 위의 붓 선
 */
const POSES = {
  // 서 있기
  stand: {
    hat: [0, -8.7, 0], neck: [-0.2, -7.4], hand: [3.6, -4.8],
    layers: [
      {
        robe: [
          [-1.6, -8], [-3.2, -6.6], [-4.3, -3.4], [-5.1, -0.5], [-2, 0.3],
          [1.4, 0.3], [4.8, -0.4], [4.2, -3.4], [3.2, -6.6], [1.6, -8],
        ],
        ink: (g) => {
          foot(g, -1.7);
          foot(g, 2.1);
          shade(g, [[-2.9, -3.2], [-3.2, -1.6], [-3.8, 0]], 1.6);
          shade(g, [[-1.4, -2.8], [-1.5, -1.4], [-1.9, 0]], 0.9);
          fold(g, [[0.6, -7.4], [-0.5, -5.6], [0.1, -4.2]]);
          fold(g, [[0.3, -3.2], [0.8, -1.6], [0.6, 0]], 0.62);
          fold(g, [[2.5, -3], [3, -1.5], [3.1, 0]], 0.45);
          belt(g, [[-4, -3.9], [-0.4, -3.2], [4, -3.9]], 1.2);
        },
      },
      {
        robe: [[1, -6.8], [3, -6], [4.2, -4.6], [3.2, -3.9], [1.6, -4.6]],
        ink: (g) => {
          sheath(g, [[3.2, -4.4], [-2.4, -2.9], [-8.6, -1]]);
          hilt(g, [[3.2, -4.4], [5.4, -5.1]], [[2.7, -5.4], [3.6, -3.5]]);
        },
      },
    ],
  },
  // 겨눔: 몸을 낮추고 칼자루를 쥔다
  crouch: {
    hat: [1.8, -6, 0.1], neck: [0.5, -4.9], hand: [4.6, -3],
    layers: [
      {
        robe: [
          [-0.6, -5.4], [-3.4, -4.7], [-5.8, -2.4], [-6.8, -0.3], [-3.6, 0.3], [-0.4, -0.3],
          [2.4, 0.4], [5.8, -0.1], [5.6, -2.4], [4.2, -4.6], [2.2, -5.4],
        ],
        ink: (g) => {
          foot(g, -3.8);
          foot(g, 4.3);
          shade(g, [[-4, -3], [-4.8, -1.4], [-5.2, 0]], 1.7);
          fold(g, [[-1.8, -2], [-1.6, -1], [-2, 0]], 0.6);
          fold(g, [[1.8, -1.8], [2.7, -1], [2.7, 0.2]], 0.5);
          belt(g, [[-4.8, -2.7], [-0.6, -1.9], [4.4, -2.3]]);
        },
      },
      {
        robe: [[-0.6, -4.9], [2, -4.8], [4.7, -3.9], [5, -2.7], [3.6, -2.2], [1.2, -2.8]],
        ink: (g) => {
          sheath(g, [[4.2, -3], [-2, -4.3], [-9.4, -6.4]]);
          hilt(g, [[4.2, -3], [6.9, -2.4]], [[4.1, -4.1], [4.5, -1.8]]);
        },
      },
    ],
  },
  // 획 끝: 뒷다리를 길게 뻗고 낮게 앉는다. 칼은 sword 로 따로 그린다
  land: {
    hat: [3.2, -5.8, 0.18], neck: [1.8, -4.9], hand: [7, -3.3],
    layers: [
      {
        robe: [
          [0.4, -5.3], [-2.8, -3.9], [-6.6, -1.7], [-10, -0.6], [-9.8, 0.4], [-5, 0.3], [-1, -0.6],
          [2, -0.4], [3.4, 0.4], [6.2, 0.2], [6, -2.2], [5, -4.4], [3, -5.4],
        ],
        ink: (g) => {
          line(g, [[-10.6, 0.2], [-9, 0.6]], 1.1);
          foot(g, 5);
          shade(g, [[-2.4, -3], [-5.4, -1.3], [-8.8, 0]], 1.5);
          fold(g, [[-0.6, -2.4], [-3.4, -1.1], [-6.6, 0]], 0.55);
          fold(g, [[2.4, -2.2], [3.6, -1.2], [3.8, 0.2]], 0.5);
          belt(g, [[-1.8, -2.9], [1.6, -1.9], [5.6, -2.2]]);
          sheath(g, [[-1.4, -3], [-4.4, -4.4], [-9, -6.8]]);
        },
      },
      { robe: [[2, -4.8], [4.8, -4.6], [7, -3.9], [7.2, -2.8], [5.2, -2.5], [2.8, -3.2]], ink: () => {} },
    ],
  },
  // 착: 칼을 넣는다
  sheathe: {
    hat: [0.8, -7, 0.13], neck: [0, -5.8], hand: [3.2, -3.4],
    layers: [
      {
        robe: [
          [-1, -6.4], [-3.2, -5.3], [-5.2, -2.6], [-6.2, -0.3], [-2.6, 0.3],
          [1.6, 0.3], [5.6, 0], [5, -2.8], [3.6, -5.4], [1.8, -6.4],
        ],
        ink: (g) => {
          foot(g, -2.4);
          foot(g, 3.2);
          shade(g, [[-3.5, -2.6], [-4.1, -1.3], [-4.7, 0]], 1.7);
          fold(g, [[0.2, -2], [0.9, -0.9], [0.7, 0.2]], 0.6);
          fold(g, [[-1.7, -2], [-2, -0.9], [-2.3, 0.1]], 0.45);
          fold(g, [[2.9, -1.8], [3.6, -0.9], [3.7, 0]], 0.45);
          belt(g, [[-4.6, -2.9], [-0.4, -2.2], [4.6, -2.9]]);
        },
      },
      {
        robe: [[-2.2, -5.4], [0.6, -4.9], [3.8, -4.6], [3.9, -3], [1.6, -2.6], [-1, -3.4]],
        ink: (g) => {
          sheath(g, [[2.8, -3.5], [-2.8, -3.6], [-9.4, -3.2]]);
          hilt(g, [[2.8, -3.5], [5.4, -3.6]], [[2.7, -4.6], [2.9, -2.4]]);
        },
      },
    ],
  },
  // 헛침: 두 팔을 벌리고 휘청
  trip: {
    hat: [-2.6, -7.5, -0.42], neck: [-1.8, -6.4], hand: [5.2, -6.6],
    layers: [
      {
        robe: [
          [-3.4, -6.4], [-5.6, -6.6], [-8.4, -6.8], [-8.4, -5.4], [-5.2, -4.4], [-4.4, -2.2], [-4.2, 0.2], [-1.6, 0.3],
          [0.8, -1], [3.4, -0.5], [5.6, 0], [5.2, -2], [2.4, -3.8], [2.4, -4.8], [5.2, -5.8], [5.2, -7.2], [2, -6.6],
          [-1.2, -7],
        ],
        ink: (g) => {
          foot(g, -3);
          line(g, [[4.8, 0.4], [6.4, -0.6]], 1.1);
          shade(g, [[-3.3, -3.4], [-3.4, -1.6], [-3.4, 0]], 1.4);
          fold(g, [[-1, -2.6], [-0.2, -1.6], [0.8, -1]], 0.55);
          belt(g, [[-4.6, -3.7], [-1.6, -3], [2.2, -3.7]]);
        },
      },
    ],
  },
  // 끝: 엎드려 쓰러지고, 땅에 꽂힌 칼에 목도리만 나부낀다
  dead: {
    hat: null, neck: [4.2, -9.2], hand: [6, -0.4],
    layers: [
      {
        robe: [
          [-9.6, -0.6], [-7.6, -1.7], [-4.6, -2.4], [-1.4, -3.5], [1.2, -3.1],
          [2.6, -1.5], [2.7, 0.2], [-1, 0.6], [-5.4, 0.5], [-9.4, 0.4],
        ],
        ink: (g) => {
          line(g, [[-10.4, 0.1], [-8.6, 0.5]], 1.1);
          shade(g, [[-3.6, -1.5], [-5.6, -0.7], [-8, 0]], 1.5);
          fold(g, [[-1.4, -2.7], [-2.6, -1.2], [-4.4, 0.2]], 0.6);
          fold(g, [[1, -2], [0.8, -0.9], [-0.2, 0.3]], 0.5);
          belt(g, [[-2.6, -2.8], [-3.2, -1], [-3, 0.3]], 1.05);
          // 머리와 상투
          g.fillStyle = load(0);
          g.beginPath();
          g.ellipse(2.4, -1.5, 2, 1.7, 0.35, 0, TAU);
          g.fill();
          g.beginPath();
          g.ellipse(0.9, -3.5, 1.25, 0.85, -0.7, 0, TAU);
          g.fill();
        },
      },
      {
        robe: [[5.7, 0.5], [5.2, -5.6], [6.3, -5.7], [6.5, 0.2]], // 꽂힌 칼날
        ink: (g) => {
          line(g, [[4.1, -5.4], [7.3, -5.9]], 0.95);
          line(g, [[5.7, -5.8], [5.3, -10.4]], 1.15);
          line(g, [[4.4, 0.7], [7.9, 0.6]], 0.6, 0.3, 0.3);
        },
      },
    ],
  },
};
/** 검객의 몸 한 장: 옷을 뒤에서 앞으로 겹친다. */
function bodyArt(U, pose, seed) {
  const c = art(U, HERO_BOX, () => {}, null), g = c.getContext("2d");
  POSES[pose].layers.forEach(({ robe, ink }, i) => {
    const draw = (q) => {
      loop(q, robe, i ? 0.72 : 1);
      ink(q);
    };
    blob(g, robe, ROBE);
    put(g, art(U, HERO_BOX, draw, { seed: seed + i * 5, rough: 0.6, px: 0.14, wash: 0.05, streak: 0.08 }));
  });
  return c;
}
/** 삿갓: 넓고 매끈한 원뿔을 살짝 위에서 본 모양. 꼭대기에서 퍼지는 마른 결과 챙 끝의 흰 선. */
function hatArt(U, seed) {
  const box = [-8, -6, 8, 3.4];
  const cone = (g, m = 0) => {
    g.beginPath();
    g.moveTo(-7 + m, 0.3);
    g.quadraticCurveTo(-2.8, -1.7 + m, -0.4, -4.7 + m);
    g.quadraticCurveTo(0, -5.1 + m, 0.4, -4.7 + m);
    g.quadraticCurveTo(2.8, -1.7 + m, 7 - m, 0.3);
    g.bezierCurveTo(5 - m, 2.7 - m, -5 + m, 2.7 - m, -7 + m, 0.3);
    g.fill();
  };
  const straw = [[-0.78, 0.6], [-0.5, 0.42], [-0.2, 0.7], [0.16, 0.5], [0.42, 0.66], [0.74, 0.46]]; // [어느 쪽으로, 마름]
  const drawInk = (g) => {
    g.fillStyle = load(0.03, 0, 1.57);
    cone(g);
    for (const [x, dry] of straw) {
      const p = [[x * 0.6, -3.2], [x * 3.2, -1.2], [x * 6.2, 1.75 - Math.abs(x) * 1.5]];
      line(g, p, (t) => 0.25 + 0.55 * t, dry, 0, 8);
    }
  };
  const drawPaper = (g) => {
    g.fillStyle = ROBE;
    cone(g, 0.45);
  };
  const c = art(U, box, drawPaper, null), g = c.getContext("2d");
  put(g, art(U, box, drawInk, { seed, rough: 0.6, px: 0.13, streak: 0.05, wash: 0.05 })); // 결 사이로는 종이색이 비친다
  g.strokeStyle = ROBE;
  g.lineWidth = 0.3;
  g.beginPath();
  g.moveTo(-5.9, 0.55);
  g.bezierCurveTo(-4, 1.95, 4, 1.95, 5.9, 0.55);
  g.stroke();
  return c;
}
/** 겹쳐도 하나하나 보이도록 테두리를 두른다(보통 종이색). */
function halo(s, U, w = 0.42, color = PAPER) {
  const c = canvas(s.width, s.height), g = c.getContext("2d"), p = tint(s, color), d = w * U;
  for (let i = 0; i < 8; i++) g.drawImage(p, Math.cos((i / 8) * TAU) * d, Math.sin((i / 8) * TAU) * d);
  g.drawImage(p, 0, 0);
  g.drawImage(p, 0, 0);
  g.drawImage(s, 0, 0);
  return Object.assign(c, { l: s.l, t: s.t, U: s.U });
}
function foeArt(U, look, seed) {
  const ink = { seed: seed * 1.7 + look * 5, rough: 1.15, streak: 0.08, wash: 0.06 };
  return halo(art(U, FOE_BOX, (g) => foeShape(g, FOES[look], seed), ink), U);
}
/** 도깨비 칼: 투박하게 휜 넓은 날. 손잡이가 (0,0), 날은 위로. edge = 테의 [굵기, 색] */
function bladeArt(U, color, edge = [0.32]) {
  const draw = (g) => {
    line(g, [[0, 1.1], [0, -1.6]], 0.85);
    line(g, [[-1, -1.7], [1.1, -1.5]], 0.7);
    g.fillStyle = load(0.12, 0, 1.4);
    g.beginPath();
    g.moveTo(-0.5, -1.9);
    g.quadraticCurveTo(-0.9, -5.4, -1.3, -9.4);
    g.quadraticCurveTo(1.7, -7.8, 2, -5.2);
    g.quadraticCurveTo(1.7, -3.2, 0.8, -1.8);
    g.fill();
  };
  const ink = { seed: 3, rough: 0.7, px: 0.14, streak: 0.12, wash: 0.05, color };
  return halo(art(U, [-2.4, -10.4, 3.4, 1.8], draw, ink), U, ...edge);
}

/**
 * 등장인물 그림 한 벌. U = 단위당 실제 픽셀.
 * 그리는 일은 조각조각 돌려준다: first 는 첫 장면에 꼭 있어야 하는 것, rest 는 나중(두 번째·세 번째 결, 다른 자세). 하나씩 불러 A 를 채운다.
 */
export function castArt(U) {
  const A = { U, foe: [[], [], []], body: {} }; // 생김새마다, 자세마다 결이 다른 그림 여러 장
  A.pose = (name) => (A.body[name] ??= [bodyArt(U, name, 1)]);
  const foe = (seed) => [0, 1, 2].map((look) => () => A.foe[look].push(foeArt(U, look, seed)));
  const first = [
    ...foe(1), () => A.pose("stand"), () => A.pose("crouch"),
    () => (A.hat = hatArt(U, 1)),
    () => (A.blade = bladeArt(U)),
    () => (A.bladeRed = bladeArt(U, [224, 48, 30], [0.6])), // 사람을 죽이는 것. 목도리와 겹쳐도 테가 갈라 준다
    () => (A.bladeHot = bladeArt(U, [255, 254, 249], [0.6, RED])), // 떨어지기 직전 번갈아 번쩍이는 달아오른 날
  ];
  const rest = [
    ...["land", "sheathe", "trip", "dead"].map((name) => () => A.pose(name)), ...foe(2), ...foe(3),
    () => A.pose("stand").push(bodyArt(U, "stand", 2)), () => A.pose("crouch").push(bodyArt(U, "crouch", 2)),
  ];
  return { A, first, rest };
}

// ---- 그리기 --------------------------------------------------------------------
export const HANG = 2.35; // 내려친 칼을 늘어뜨린 각도
export const FEET = 4.6; // 판정 중심에서 발밑까지. 몸 한가운데가 곧 판정이다
/** 눈 둘. wide 놀람 0..1, lid 눈꺼풀 기울기(화남), shut 감음, blank 눈동자 없음, (dx,dy) 보는 쪽 */
function eyes(g, look, { wide = 0, lid = 0, shut = false, blank = false, dx = 0, dy = 0 }) {
  const [ex, ey] = FOES[look].eyes, rx = 1.12 + wide * 0.42, ry = 1.3 + wide * 0.62;
  for (const k of [-1, 1]) {
    const x = ex * k * (1 + wide * 0.12);
    if (shut) {
      g.strokeStyle = "#fff";
      g.lineWidth = 0.36;
      g.lineCap = "round";
      g.beginPath();
      g.arc(x, ey - 0.3, 0.95, 0.35, Math.PI - 0.35);
      g.stroke();
      continue;
    }
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(x, ey, rx, ry, 0, 0, TAU);
    g.fill();
    if (blank) continue;
    g.fillStyle = INK;
    const r = lerp(0.56, 0.24, wide);
    g.beginPath();
    g.arc(x + dx * (rx - r - 0.1), ey + dy * (ry - r - 0.1), r, 0, TAU);
    g.fill();
    if (lid > 0.02) {
      // 눈꺼풀: 눈 위쪽을 비스듬한 활꼴로 덮는다. 안쪽이 낮을수록 사나워 보인다
      const inner = 0.95 - lid * 0.9, outer = 1.35 - lid * 0.45;
      g.beginPath();
      if (k > 0) g.ellipse(x, ey, rx + 0.08, ry + 0.08, 0, Math.PI + inner, TAU - outer);
      else g.ellipse(x, ey, rx + 0.08, ry + 0.08, 0, Math.PI + outer, TAU - inner);
      g.closePath();
      g.fill();
    }
  }
}
const LID = { nap: 0.95, walk: 0.35, raise: 1, rest: 0.2 }; // 하는 짓마다 눈을 부라리는 정도
const LUNGE = 0.2; // 달려들 때 몸을 앞으로 숙이는 각도
/**
 * 도깨비 하나(칼은 drawBlade 로 따로 그린다. 무리에 가려 못 보고 죽는 일이 없게). f 는 sim 의 적, m 은 화면용 상태:
 *   ph 걸음, hop 걸음의 높이, face 보는 쪽, mark 겨눠짐 0..1, fear 옆 놈들이 터지는 걸 본 놀람 0..1,
 *   glee 비틀거리는 검객을 보고 달려드는 신남 0..1, hit 내려친 뒤 흐른 초, total 칼 드는 시간,
 *   side 칼을 젖혀 든 쪽(-1 왼, 1 오른), (ex,ey) 눈길, peek 실눈,
 *   lead 가장 먼저 떨어질 칼인가 0..1, p 그 칼의 시계 0..1(1 이면 떨어진다), now 지금 당장!, stab 검객에게 박힌 칼의 자리와 뽑아서 늘어뜨릴 손·각도
 */
export function drawFoe(g, A, f, m, time) {
  const st = f.st, set = A.foe[f.look], stride = Math.sin(m.ph);
  const boil = Math.floor(time * 6 + f.id * 1.7) % set.length; // 가장자리가 살아 움직이게 그림을 번갈아 쓴다
  // 걷기: 뒤뚱뒤뚱 (기울기, 뛴 높이, 세로로 늘어남, 옆으로 밀림)
  let rot = stride * 0.12, up = Math.abs(stride) * m.hop, sy = 1 + 0.05 * Math.cos(m.ph * 2) * m.hop, dx = 0;
  if (st === "nap") {
    const b = Math.sin(time * 2.2 + f.id);
    sy = 0.86 + b * 0.025;
    rot = b * 0.02;
    up = 0;
  } else if (st === "raise") {
    const a = ease.outBack(clamp((m.total - f.k) / 0.13), 2.4);
    sy = 1 + 0.16 * a + 0.12 * m.p; // 시계가 찰수록 몸이 뒤로 젖고 솟는다
    up = 0.5 * a;
    rot = noise1(time * 22, f.id) * 0.1 * m.p - (0.05 + 0.2 * m.p) * m.face;
  } else if (st === "rest") {
    const k = clamp(m.hit / 0.16);
    sy = lerp(0.72, 0.9 + 0.03 * Math.sin(time * 9), ease.outBack(k));
    rot = lerp(0.3, 0.08, k) * m.face;
    dx = lerp(2.2, 0.6, k) * m.face;
    up = 0;
  }
  if (st === "walk") rot += LUNGE * m.glee * m.face;
  // 겨눠지면 움찔 떨고, 놀라면 펄쩍 뛴다
  const fierce = st === "raise" || m.glee > 0.5;
  const jolt = m.fear > 0.6 ? Math.sin(((1 - m.fear) / 0.4) * Math.PI) : 0;
  dx += noise1(time * 24, f.id) * 0.45 * m.mark;
  up += jolt * 1.7;
  sy *= (1 + m.mark * 0.08) * (1 + jolt * 0.12);
  g.save();
  g.translate(f.x + dx, f.y + FEET - up);
  g.rotate(rot);
  g.scale((2 - sy) * m.face, sy);
  put(g, set[boil]);
  eyes(g, f.look, {
    wide: Math.max(m.mark, m.fear * 0.8, st === "raise" ? 0.15 : 0),
    lid: m.mark > 0.3 || m.fear > 0.3 ? 0 : fierce ? 1 : LID[st],
    shut: st === "nap" && m.peek < 0.5 && m.mark < 0.3,
    dx: m.ex * m.face, dy: m.ey,
  });
  if (fierce) grin(g, f.look);
  g.restore();
}
/** 터진 도깨비가 남기는 눈알. rot 은 눈동자가 향한 쪽. */
export function eyeball(g, x, y, r, rot) {
  const dot = (X, Y, q, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(X, Y, q, 0, TAU);
    g.fill();
  };
  dot(x, y, r + 0.32, INK);
  dot(x, y, r, "#fff");
  dot(x + Math.cos(rot) * r * 0.5, y + Math.sin(rot) * r * 0.5, r * 0.42, INK);
}
/** 칼을 들었을 때와 달려들 때의 이 드러낸 웃음. */
function grin(g, look) {
  const y = FOES[look].eyes[1] + 2.6;
  g.fillStyle = "#fff";
  g.beginPath();
  g.moveTo(-1.9, y - 0.3);
  for (let i = 0; i <= 6; i++) g.lineTo(-1.9 + (i / 6) * 3.8, y + 0.15 + (i % 2 ? 0.75 : 0.1));
  g.lineTo(1.9, y - 0.3);
  g.quadraticCurveTo(0, y + 0.35, -1.9, y - 0.3);
  g.fill();
}
/**
 * 칼을 들 때 젖히는 각도와 칼날 한가운데의 자리. m.side 쪽(보통 검객 반대쪽)으로 젖히고, 검객과 위아래로 겹치거나 화면 위쪽 끝이면 더 뉜다.
 * 사람을 죽이는 것은 이 칼뿐이라, 검객의 몸이나 화면 끝에 가려 못 보고 죽는 일이 없어야 한다.
 */
export function cock(f, m) {
  const a = Math.max(lerp(0.95, 0.3, Math.abs(m.ex)), 0.95 * clamp((15 - f.y) / 4));
  return { a, dx: 2.6 + 6 * Math.sin(a), dy: -2.6 - 6 * Math.cos(a) };
}
/**
 * 도깨비 칼. 평소엔 짧게 늘어뜨리고, 들면 주홍으로 번쩍이며 머리 위로 솟는다.
 * 가장 먼저 떨어질 칼은 시계다: 떨어지는 순간까지 점점 더 젖혀지고 커지고 떨리다가, 마지막에 달아올라 번쩍인다.
 * ink 면 무엇을 하고 있든 먹빛(끝 그림에서 나를 벤 칼만 주홍으로 남긴다).
 */
export function drawBlade(g, A, f, m, time, ink) {
  const st = f.st;
  if (st === "nap") return;
  let a = 1.15 + Math.sin(m.ph + 0.6) * 0.16, x = 3.7, y = -3.6, s = 0.62, art = A.blade; // 늘어뜨린 칼: 각도, 자리, 크기
  if (st === "raise") {
    const q = ease.outBack(clamp((m.total - f.k) / 0.12), 2.2), way = m.side * m.face;
    a = lerp(1.3, (cock(f, m).a + 0.35 * m.p) * way, q) + noise1(time * 30, f.id) * (0.04 + 0.2 * m.p * m.p);
    y = lerp(-3.6, -7.2, q);
    x = lerp(3.7, 2.6 * way, q);
    s = lerp(0.62, 1 + 0.18 * m.lead + 0.5 * m.p ** 1.4, q);
    art = m.now && Math.floor(time * 30) % 2 ? A.bladeHot : A.bladeRed;
  } else if (st === "rest") {
    const q = ease.outExpo(clamp(m.hit / 0.07)), out = m.stab ? ease.io2(clamp((m.hit - 0.07) / 0.25)) : 1; // out: 박힌 칼이 뽑힌 정도
    const { x: X, y: Y, a: B, k, lay } = m.stab ?? { x: 0, y: 0, a: 0, k: 1, lay: HANG };
    a = lerp(B, lerp(0.4 * m.side * m.face, lay * k, q), out);
    x = lerp(X, 4.6 * k, out);
    y = lerp(Y, -3.2, out);
    s = lerp(1.3, 1, out);
    if (m.stab || m.hit < 0.14) art = A.bladeRed;
  }
  g.save();
  g.translate(f.x + (st === "rest" ? 1.4 * m.face : 0), f.y + FEET);
  g.scale(m.face, 1);
  g.translate(x, y);
  g.rotate(a);
  g.scale(s, s);
  put(g, ink ? A.blade : art);
  g.restore();
}
/** 베인 채 굳어 있는 도깨비: 획 방향으로 갈라져 어긋난다. k = 벌어진 정도 0..1 */
export function drawCut(g, A, c, ang, k) {
  const s = A.foe[c.look][c.id % A.foe[c.look].length], ux = Math.cos(ang), uy = Math.sin(ang);
  for (const d of [-1, 1]) {
    g.save();
    g.translate(c.x + ux * d * 0.95 * k, c.y + uy * d * 0.95 * k);
    g.rotate(ang + c.tilt);
    g.beginPath();
    g.rect(-12, d < 0 ? -14 : 0.16 + 0.2 * k, 24, 13.84);
    g.clip();
    g.rotate(-ang - c.tilt);
    g.translate(0, FEET);
    g.scale(c.face, 1);
    put(g, s);
    eyes(g, c.look, { wide: 1, blank: k > 0.5 });
    g.restore();
  }
}

/** 검객의 몸(목도리 아래). h = { x, y, face, pose, sq 눌림, lean, blade 칼 각도(없으면 null) }. red 목도리 매듭을 그릴까, cold 그 매듭이 먹빛으로 식은 정도 0..1 */
export function drawBody(g, A, h, time, red = true, cold = 0) {
  const set = A.pose(h.pose), s = set[Math.floor(time * 4) % set.length], P = POSES[h.pose];
  g.save();
  g.translate(h.x, h.y + FEET);
  g.scale(h.face, 1);
  g.rotate(h.lean);
  g.scale(1 - h.sq * 0.7, 1 + h.sq);
  put(g, s);
  if (red) {
    g.beginPath();
    g.ellipse(P.neck[0] + 0.3, P.neck[1] + 0.3, 3, 1.35, P.hat ? P.hat[2] : 0.1, 0, TAU);
    g.fillStyle = RED;
    g.fill();
    g.globalAlpha = cold;
    g.fillStyle = INK;
    g.fill();
  }
  g.restore();
  if (h.blade !== null) {
    const [hx, hy] = local(h, P.hand[0], P.hand[1]);
    sword(g, hx, hy, h.blade, 13);
  }
}
/** 삿갓(목도리 위). hatY 들썩임, hatR 기울기 */
export function drawHat(g, A, h) {
  const P = POSES[h.pose];
  if (!P.hat || h.bare) return;
  const [x, y, r] = P.hat;
  g.save();
  g.translate(h.x, h.y + FEET);
  g.scale(h.face, 1);
  g.rotate(h.lean);
  g.scale(1 - h.sq * 0.4, 1 + h.sq);
  g.translate(x, y + h.hatY);
  g.rotate(r + h.hatR);
  put(g, A.hat);
  g.restore();
}
/** 자세 좌표 → 경기장 좌표 */
export function local(h, x, y) {
  const c = Math.cos(h.lean), n = Math.sin(h.lean), X = x * (1 - h.sq * 0.7), Y = y * (1 + h.sq);
  return [h.x + (X * c - Y * n) * h.face, h.y + FEET + X * n + Y * c];
}
export const neckOf = (h) => local(h, ...POSES[h.pose].neck);
/** 검: 종이색 날에 먹 테. */
export function sword(g, x, y, a, len) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const shape = (m) => {
    g.beginPath();
    g.moveTo(-0.4, -0.42 - m);
    g.quadraticCurveTo(len * 0.6, -0.9 - m, len + m * 1.6, -0.1);
    g.quadraticCurveTo(len * 0.6, 0.25 + m, -0.4, 0.42 + m);
    g.closePath();
  };
  g.fillStyle = INK;
  shape(0.3);
  g.fill();
  g.fillStyle = "#fff";
  shape(0);
  g.fill();
  g.restore();
}
