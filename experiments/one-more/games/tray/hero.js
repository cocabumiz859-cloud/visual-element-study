// 주인공: 쟁반 이고 달리는 시장 아주머니. 자세(p)를 받아 그리기만 한다. 땅이 y=0, 머리 위 똬리가 y=-1.72.
// 머리는 언제나 x=0 (탑 바로 밑)에 고정되고 몸이 그 아래에서 흔들린다. 닭처럼 머리만 가만히.
import { TAU, clamp, lerp } from "../../core/kit.js";
import { INK, PAL, ink, oval, box, poly, limb, line, cloud, elbow } from "./draw.js";

const L = 0.052, // 바깥 먹선(m)
  l = 0.034; // 안쪽 먹선
const HIP = -0.56, // 골반 높이
  SHO = -0.98, // 어깨
  HC = -1.3; // 머리 가운데

/** 기본 자세. 필요한 것만 덮어쓴다. */
export const pose = (o = {}) => ({
  mood: "calm", // calm proud focus joy phew scare shock aigo
  t: 0, // 흐르는 시간(머리카락, 땀)
  dir: 1, // 달리는 쪽
  face: 0, // 고개 -1..1
  look: [0, 0], // 눈길
  blink: 0,
  sweat: 0,
  tilt: 0, // 몸 기울기(rad)
  sq: 0, // 눌림(+)과 늘어남(-)
  bob: 0, // 골반의 오르내림
  feet: [[-0.14, 0, 0], [0.14, 0, 0]], // [x, y, 회전]
  hands: [[-0.3, -0.62], [0.3, -0.62]],
  bend: [1, -1], // 팔꿈치가 굽는 쪽
  fist: null, // [왼손, 오른손] 주먹인가
  headY: 0,
  headR: 0,
  coil: true, // 머리 위 똬리
  hair: [0, 0], // 한 박자 늦게 따라오는 머리카락의 쏠림
  apron: 0, // 앞치마 기울기
  ...o,
});

export function drawHero(g, p) {
  const hx = -Math.sin(p.tilt) * 0.62, // 머리를 제자리에 두려면 골반이 반대로 빠진다
    hy = HIP + p.bob,
    sin = Math.sin(p.tilt),
    cos = Math.cos(p.tilt);
  const at = (x, y) => [hx + cos * x - sin * (y - HIP), hy + sin * x + cos * (y - HIP)]; // 몸통에 붙은 점
  const raised = (i) => p.hands[i][1] < -1.12; // 머리께로 올린 손은 머리보다 앞에
  g.save();
  g.scale(1 + p.sq * 0.7, 1 - p.sq);
  legs(g, p, hx, hy);
  torso(g, p, hx, hy);
  arms(g, p, at, (i) => !raised(i));
  head(g, p);
  arms(g, p, at, raised);
  g.restore();
}

// ---- 다리: 풍선처럼 부푼 몸뻬와 흰 고무신
/** 꽃무늬 자리: [다리를 따라 내려간 비율, 옆으로 비킨 거리(m), 노랑?] */
const FLOWERS = [[0.2, 0.05, 0], [0.48, -0.075, 1], [0.6, 0.075, 0], [0.86, 0, 1]];
function legs(g, p, hx, hy) {
  const farSide = p.dir > 0 ? 0 : 1;
  const legs = p.feet.map(([x, y], i) => ({
    ax: hx + (i ? 0.1 : -0.1),
    ay: hy + 0.02,
    bx: x,
    by: y - 0.115,
    knee: (x - hx) * 0.18 + (i ? 0.03 : -0.03) + clamp(-y, 0, 0.3) * p.dir * 0.5, // 들어 올린 다리는 앞으로 굽는다
  }));
  p.feet.forEach(([x, y, r = 0], i) => {
    const outward = Math.abs(p.face) < 0.2 && i === farSide; // 정면을 볼 때는 팔자로
    g.save();
    g.translate(x, y);
    g.rotate(r);
    g.scale(p.dir * (outward ? -1 : 1), 1);
    shoe(g);
    g.restore();
  });
  const hips = () => oval(g, hx, hy - 0.01, 0.235, 0.15);
  // 먹선을 먼저 두르고 색은 한 덩어리로. 먼 다리는 한 톤 어둡게
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.lineWidth = L * 2;
  hips();
  g.stroke();
  for (const q of legs) {
    trouser(g, q);
    g.stroke();
  }
  const far = legs[farSide],
    near = legs[1 - farSide];
  trouser(g, far);
  ink(g, PAL.pinkLo);
  trouser(g, near);
  ink(g, PAL.pink);
  hips();
  ink(g, PAL.pink);
  const fold = [near.ax - p.dir * 0.12, near.ay + 0.07, near.bx - p.dir * 0.1 + near.knee * 0.6, (near.ay + near.by) / 2 + 0.05];
  line(g, fold, l * 0.8, PAL.pinkLo);
  legs.forEach((q, i) => {
    const d = Math.hypot(q.bx - q.ax, q.by - q.ay) || 1,
      nx = (q.by - q.ay) / -d,
      ny = (q.bx - q.ax) / d;
    for (const [u, v, yellow] of FLOWERS) {
      const off = v * (i ? 1 : -1),
        x = lerp(q.ax, q.bx, u) + nx * off + Math.sin(u * Math.PI) * q.knee,
        y = lerp(q.ay, q.by, u) + ny * off;
      flower(g, x, y, 0.036, yellow ? "#ffe14d" : PAL.white);
    }
  });
}
/** 발목과 코가 뾰족한 고무신. 오른쪽을 본다 */
function shoe(g) {
  box(g, -0.06, -0.17, 0.12, 0.12, 0.03);
  ink(g, PAL.skin, L * 0.9);
  g.beginPath();
  g.moveTo(-0.13, -0.115);
  g.quadraticCurveTo(-0.17, 0, -0.1, 0);
  g.lineTo(0.1, 0);
  g.quadraticCurveTo(0.215, -0.005, 0.23, -0.11);
  g.quadraticCurveTo(0.16, -0.075, 0.085, -0.115);
  g.quadraticCurveTo(0, -0.06, -0.13, -0.115);
  g.closePath();
  ink(g, PAL.white, L * 0.95);
}
/** 허벅지는 부풀고 발목은 조인 바지 한쪽(길만 만든다) */
function trouser(g, { ax, ay, bx, by, knee }) {
  const d = Math.hypot(bx - ax, by - ay) || 1,
    nx = (by - ay) / -d,
    ny = (bx - ax) / d,
    mx = (ax + bx) / 2 + knee,
    my = (ay + by) / 2;
  g.beginPath();
  g.moveTo(ax + nx * 0.13, ay + ny * 0.13);
  g.quadraticCurveTo(mx + nx * 0.23, my + ny * 0.2, bx + nx * 0.072, by + ny * 0.072);
  g.lineTo(bx - nx * 0.072, by - ny * 0.072);
  g.quadraticCurveTo(mx - nx * 0.23, my - ny * 0.2, ax - nx * 0.13, ay - ny * 0.13);
  g.closePath();
}
function flower(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3,
      cx = x + Math.cos(a) * r * 0.72,
      cy = y + Math.sin(a) * r * 0.72;
    g.moveTo(cx + r * 0.55, cy);
    g.arc(cx, cy, r * 0.55, 0, TAU);
  }
  g.fill();
  g.fillStyle = PAL.red;
  g.beginPath();
  g.arc(x, y, r * 0.42, 0, TAU);
  g.fill();
}

// ---- 몸통: 누빈 민트 조끼와 파란 앞치마
function torso(g, p, hx, hy) {
  g.save();
  g.translate(hx, hy);
  g.rotate(p.tilt);
  vest(g, p, p.face * 0.05);
  apron(g, p, p.face * 0.05);
  g.restore();
}
/** f: 고개를 돌린 쪽으로 옷섶이 옮겨 가는 거리(m) */
function vest(g, p, f) {
  g.beginPath();
  g.moveTo(-0.2, 0);
  g.quadraticCurveTo(-0.31, -0.22, -0.2, -0.45);
  g.quadraticCurveTo(-0.1, -0.53, 0, -0.52);
  g.quadraticCurveTo(0.1, -0.53, 0.2, -0.45);
  g.quadraticCurveTo(0.31, -0.22, 0.2, 0);
  g.quadraticCurveTo(0, 0.07, -0.2, 0);
  g.closePath();
  ink(g, PAL.mint, L);
  g.save(); // 등 쪽 그늘
  g.clip();
  g.fillStyle = PAL.mintLo;
  g.globalAlpha = 0.55;
  g.fillRect(p.dir > 0 ? -0.35 : 0.14, -0.6, 0.21, 0.7);
  g.restore();
  line(g, [-0.235, -0.15, f, -0.11, 0.235, -0.15], l * 0.75, PAL.mintLo); // 누빔
  line(g, [-0.24, -0.3, f, -0.26, 0.24, -0.3], l * 0.75, PAL.mintLo);
  poly(g, [-0.1 + f, -0.52, f * 1.3, -0.38, 0.1 + f, -0.52]); // 목깃
  ink(g, PAL.white, l);
  line(g, [f * 1.3, -0.37, f * 1.3, -0.1], l * 0.9); // 지퍼
}
/** 허리에서 한 박자 늦게 흔들린다. 주머니에는 만 원짜리가 삐져나와 있다. */
function apron(g, p, f) {
  const w = p.apron * 0.25, // 밑단이 더 많이 쏠린다
    pocket = -0.1 + f + w * 0.5;
  g.translate(0, -0.085);
  g.rotate(p.apron);
  g.beginPath();
  g.moveTo(-0.215, -0.01);
  g.quadraticCurveTo(0, 0.045, 0.215, -0.01);
  g.lineTo(0.235 + w, 0.22);
  g.quadraticCurveTo(0.12 + w, 0.33, w, 0.27);
  g.quadraticCurveTo(-0.12 + w, 0.33, -0.235 + w, 0.22);
  g.closePath();
  ink(g, PAL.blue, L * 0.9);
  box(g, pocket, 0.075, 0.2, 0.13, 0.03);
  ink(g, PAL.blueLo, l * 0.8);
  g.save();
  g.translate(f + w * 0.5, 0.08);
  g.rotate(-0.12);
  box(g, -0.065, -0.05, 0.13, 0.06, 0.008);
  ink(g, "#8fd08a", l * 0.7);
  g.restore();
  box(g, pocket, 0.095, 0.2, 0.11, 0.03);
  ink(g, PAL.blueLo);
  line(g, [-0.22, -0.012, 0, 0.022, 0.22, -0.012], l * 1.7, PAL.white); // 허리끈
}

// ---- 팔: 흰 소매와 빨간 고무장갑
const FINGERS = [[-0.62, 0.17], [-0.2, 0.195], [0.22, 0.19], [0.62, 0.16]]; // [벌어진 각도, 길이]
/** at: 몸통에 붙은 점을 구하는 함수, when: 이번에 그릴 팔인가 */
function arms(g, p, at, when) {
  for (const i of p.dir > 0 ? [0, 1] : [1, 0]) {
    if (!when(i)) continue;
    const [ax, ay] = at((i ? 1 : -1) * 0.19, SHO + 0.03),
      [bx, by] = p.hands[i],
      [ex, ey] = elbow(ax, ay, bx, by, 0.27, 0.27, p.bend[i]);
    const bow = [ex * 1.32 - (ax + bx) * 0.16, ey * 1.32 - (ay + by) * 0.16]; // 팔꿈치를 둥글게
    limb(g, [ax, ay, ...bow, bx, by], 0.12, PAL.white, L);
    const gx = lerp(ex, bx, 0.3), // 장갑 목
      gy = lerp(ey, by, 0.3),
      aim = Math.atan2(by - ey, bx - ex);
    limb(g, [gx, gy, bx, by], 0.13, PAL.red, L);
    g.save();
    g.translate(gx, gy);
    g.rotate(aim);
    box(g, -0.04, -0.1, 0.08, 0.2, 0.035);
    ink(g, PAL.red, L * 0.8);
    g.restore();
    g.save();
    g.translate(bx, by);
    g.rotate(aim);
    g.scale(1, p.bend[i]);
    if (p.fist?.[i]) fist(g);
    else openHand(g);
    g.restore();
  }
}
function fist(g) {
  oval(g, 0.045, 0, 0.115, 0.105);
  ink(g, PAL.red, L);
  for (const q of [-0.045, 0, 0.045]) line(g, [0.085, q, 0.13, q], l * 0.7, PAL.redLo);
}
/** 활짝 편 손: 먹선을 먼저 두르고 색은 한 덩어리로 */
function openHand(g) {
  for (const [color, edge] of [[INK, L * 1.7], [PAL.red, 0]]) {
    g.strokeStyle = g.fillStyle = color;
    g.lineCap = "round";
    g.lineWidth = 0.068 + edge;
    g.beginPath();
    for (const [q, r] of FINGERS) {
      g.moveTo(0.04, 0);
      g.lineTo(0.03 + Math.cos(q) * r, Math.sin(q) * r);
    }
    g.moveTo(0, 0); // 엄지
    g.lineTo(-0.005, -0.15);
    g.stroke();
    oval(g, 0.04, 0, 0.095 + edge / 2);
    g.fill();
  }
}

// ---- 머리: 짧고 촘촘한 뽀글머리, 파란 눈두덩, 볼터치, 립스틱. 원점은 머리 가운데
/** 머리카락 한 뭉치마다 [x, y, 반지름] */
const CURLS = [
  [-0.3, 0.17, 0.085], [-0.345, 0.06, 0.095], [-0.36, -0.06, 0.1], [-0.33, -0.18, 0.1], [-0.255, -0.275, 0.1],
  [-0.145, -0.325, 0.1], [-0.02, -0.345, 0.1], [0.105, -0.335, 0.1], [0.22, -0.29, 0.1],
  [0.31, -0.205, 0.1], [0.355, -0.09, 0.1], [0.35, 0.035, 0.095], [0.31, 0.15, 0.085],
];
const INNER = [[-0.24, -0.13, 0.085], [-0.12, -0.21, 0.09], [0.03, -0.23, 0.09], [0.17, -0.19, 0.09], [0.26, -0.1, 0.08]];
const FRINGE = [[-0.265, -0.1, 0.075], [-0.175, -0.175, 0.08], [-0.06, -0.215, 0.08], [0.06, -0.215, 0.08], [0.175, -0.175, 0.08], [0.265, -0.1, 0.075]];
function head(g, p) {
  const f = p.face,
    x = f * 0.035, // 얼굴이 돌아간 만큼
    eyesInFront = p.mood === "shock" || p.mood === "scare"; // 놀란 눈은 앞머리보다 앞에
  g.save();
  g.translate(0, HC + p.headY);
  g.rotate(p.headR);
  limb(g, [0, 0.22, 0, 0.32], 0.15, PAL.skinLo, L * 0.8); // 목
  backHair(g, p);
  ears(g, x, f);
  skull(g, x, p.dir);
  if (!eyesInFront) face(g, p, x + f * 0.07);
  frontHair(g, p, eyesInFront ? 0.03 : 0.015);
  if (eyesInFront) face(g, p, x + f * 0.07);
  if (p.coil) coil(g);
  if (p.sweat > 0) sweat(g, p.sweat, p.t);
  g.restore();
}
/** 곱슬곱슬한 결 한 줄 */
function strand(g, x, y, r, from) {
  g.beginPath();
  g.arc(x, y, r, from, from + 3);
  ink(g, null, l * 0.7, PAL.hairHi);
}
function backHair(g, p) {
  const [sx, sy] = p.hair; // 한 박자 늦게 따라오는 쏠림. 위쪽 뭉치일수록 크게
  const sway = ([x, y, r]) => {
    const w = clamp(0.32 - y) * 1.15;
    return [x + sx * w - p.face * 0.03, y + sy * w * 0.6 + Math.sin(p.t * 2.2 + x * 9) * 0.004, r];
  };
  const curls = CURLS.map(sway);
  cloud(g, [0, -0.06, 0.3, ...curls.flat()], PAL.hair, L);
  [...curls, ...INNER.map(sway)].forEach(([x, y, r], i) => strand(g, x, y, r * 0.52, 2.55 + (i % 3) * 1.1));
}
function frontHair(g, p, lift) {
  const [sx, sy] = p.hair,
    fringe = FRINGE.map(([x, y, r]) => [x + sx * 0.5 - p.face * 0.015, y + sy * 0.3 - lift, r]);
  g.save();
  g.beginPath();
  g.rect(-0.6, -0.6, 1.2, 0.56); // 이마 아래로는 내려오지 않는다
  g.clip();
  cloud(g, fringe.flat(), PAL.hair, l * 0.9);
  g.restore();
  fringe.forEach(([x, y, r], i) => strand(g, x, y, r * 0.5, 0.45 + i * 3));
}
/** 귀와 진주 귀걸이. 옆을 보면 한쪽만 */
function ears(g, x, f) {
  for (const s of [-1, 1]) {
    if (Math.abs(f) > 0.15 && s * f > 0) continue;
    oval(g, s * 0.285 + x, 0.04, 0.055, 0.07);
    ink(g, PAL.skin, L * 0.8);
    oval(g, s * 0.3 + x, 0.125, 0.03);
    ink(g, PAL.white, l * 0.7);
  }
}
function skull(g, x, dir) {
  g.beginPath();
  g.moveTo(x - 0.285, -0.02);
  g.bezierCurveTo(x - 0.29, -0.33, x + 0.29, -0.33, x + 0.285, -0.02);
  g.bezierCurveTo(x + 0.31, 0.19, x + 0.17, 0.285, x, 0.285);
  g.bezierCurveTo(x - 0.17, 0.285, x - 0.31, 0.19, x - 0.285, -0.02);
  g.closePath();
  ink(g, PAL.skin, L);
  g.save(); // 뒤통수 쪽 그늘
  g.clip();
  g.fillStyle = PAL.skinLo;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(x + dir * 0.05, -0.01, 0.31, 0.29, 0, 0, TAU);
  g.rect(-0.6, -0.5, 1.2, 1);
  g.fill("evenodd");
  g.restore();
}
/** 똬리: 쟁반을 받치는 고리 */
function coil(g) {
  const y = -0.375,
    ring = () => box(g, -0.19, y - 0.06, 0.38, 0.125, 0.0625);
  ring();
  ink(g, PAL.white, L * 0.95);
  g.save();
  ring();
  g.clip();
  for (let i = -2; i < 3; i++) line(g, [i * 0.095 - 0.035, y + 0.09, i * 0.095 + 0.055, y - 0.09], 0.045, PAL.red);
  g.restore();
  ring();
  ink(g, null, L * 0.9);
}
/** 양쪽으로 튀는 식은땀 */
function sweat(g, k, t) {
  [-1, 1, -1, 1].forEach((s, i) => {
    const q = (t * 1.7 + i * 0.29) % 1; // 한 방울의 일생 0..1
    g.save();
    g.translate(s * (0.36 + q * 0.3), -0.1 - Math.sin(q * 3) * 0.16 + q * 0.22);
    g.rotate(s * 0.7);
    g.scale(k, k);
    g.globalAlpha = Math.min(1, (1 - q) / 0.3);
    g.beginPath();
    g.moveTo(0, -0.085);
    g.quadraticCurveTo(0.065, 0.015, 0, 0.055);
    g.quadraticCurveTo(-0.065, 0.015, 0, -0.085);
    ink(g, "#9be8ff", l * 0.75);
    g.restore();
  });
}

// ---- 얼굴
/** 둥근 눈 한 쌍. r 눈 크기, pupil 눈동자, h 세로로 늘인 정도, gap 두 눈 사이, shade 파란 눈두덩과 속눈썹 */
function eyes(g, x, y, r, look, pupil, { h = 1.1, gap = 0.13, shade = false } = {}) {
  for (const s of [-1, 1]) {
    const ex = x + s * gap,
      room = r * 0.88 - pupil * 0.85, // 눈동자가 움직일 수 있는 거리
      px = ex + look[0] * room,
      py = y + look[1] * room * h;
    if (shade) {
      g.beginPath();
      g.ellipse(ex, y - r * 0.28, r * 1.12, r * h * 1.02, 0, Math.PI, TAU);
      g.closePath();
      ink(g, "#58b7e8");
    }
    oval(g, ex, y, r * 0.88, r * h);
    ink(g, "#fff", l * 0.85);
    oval(g, px, py, pupil, pupil * 1.1);
    ink(g, INK);
    oval(g, px - pupil * 0.32, py - pupil * 0.42, pupil * 0.36);
    ink(g, "#fff");
    if (shade) {
      g.beginPath();
      g.ellipse(ex, y, r * 0.88, r * h, 0, Math.PI * 1.08, Math.PI * 1.92);
      ink(g, null, l * 1.7);
      line(g, [ex + s * r * 0.86, y - r * 0.4, ex + s * r * 1.3, y - r * 0.72], l * 1.1);
    }
  }
}
/** 감은 눈. smile 이면 ^ ^, 아니면 ‿ ‿ */
function closedEyes(g, x, y, r, smile) {
  for (const s of [-1, 1]) {
    g.beginPath();
    if (smile) g.arc(x + s * 0.13, y + 0.035, r, Math.PI * 1.1, Math.PI * 1.9);
    else g.arc(x + s * 0.13, y - 0.03, r, Math.PI * 0.12, Math.PI * 0.88);
    ink(g, null, l * 1.4);
  }
}
function brows(g, x, y, tilt) {
  for (const s of [-1, 1]) {
    g.save();
    g.translate(x + s * 0.135, y);
    g.rotate(s * tilt);
    g.beginPath();
    g.moveTo(-0.07, 0.016);
    g.quadraticCurveTo(0.005, -0.045, 0.07, 0.014);
    ink(g, null, l * 1.4, PAL.hair);
    g.restore();
  }
}

// 표정마다 눈썹의 [기울기, 높낮이]
const BROW = {
  calm: [0.05, 0],
  proud: [0.12, 0],
  focus: [0.32, 0.03],
  joy: [-0.12, -0.01],
  phew: [-0.34, -0.015],
  scare: [-0.42, -0.065],
  shock: [-0.4, -0.15],
  aigo: [-0.5, 0.02],
};
function face(g, p, x) {
  const { mood, look } = p,
    glad = mood === "joy" || mood === "proud" || mood === "phew",
    cheek = glad ? 0.075 : 0.062;
  for (const s of [-1, 1]) {
    oval(g, x + s * 0.2, 0.11, cheek, cheek * 0.75);
    ink(g, PAL.cheek);
  }
  if (mood === "joy") closedEyes(g, x, -0.01, 0.055, true);
  else if (mood === "phew") closedEyes(g, x, 0, 0.05, false);
  else if (mood === "aigo") for (const s of [-1, 1]) line(g, [x + s * 0.185, -0.055, x + s * 0.085, 0, x + s * 0.185, 0.045], l * 1.25); // > <
  else if (mood === "shock") eyes(g, x, -0.05, 0.145, look, 0.028, { h: 1.25, gap: 0.15 });
  else if (p.blink > 0.5) closedEyes(g, x, 0, 0.05, false);
  else if (mood === "scare") eyes(g, x, -0.025, 0.115, look, 0.036, { h: 1.15, gap: 0.132 });
  else eyes(g, x, 0.005, 0.074, look, 0.04, { shade: true });
  const [tilt, lift] = BROW[mood] ?? BROW.calm;
  brows(g, x, lift - 0.112, tilt);
  const nose = x + p.face * 0.03;
  line(g, [nose - 0.022, 0.07, nose, 0.09, nose + 0.024, 0.07], l * 0.85, "#c9714a");
  (MOUTH[mood] ?? MOUTH.calm)(g, x, 0.155, p);
}
/** 지금 길을 빨간 입술로: 먹선을 먼저 두르고 색을 위에 덮어 얇은 입술도 빨갛게 보인다 */
function lipstick(g) {
  ink(g, null, l * 1.3);
  ink(g, PAL.red);
}
/** 벌린 입 속의 혀: 지금 길 안쪽에만 그린다. */
function tongue(g, x, y, rx, ry) {
  g.save();
  g.clip();
  oval(g, x, y, rx, ry);
  g.fillStyle = "#ff8f86";
  g.fill();
  g.restore();
}
const MOUTH = {
  /** 활짝 */
  joy(g, x, y) {
    const lips = () => {
      g.beginPath();
      g.moveTo(x - 0.105, y - 0.02);
      g.quadraticCurveTo(x, y + 0.012, x + 0.105, y - 0.02);
      g.quadraticCurveTo(x + 0.08, y + 0.105, x, y + 0.105);
      g.quadraticCurveTo(x - 0.08, y + 0.105, x - 0.105, y - 0.02);
    };
    lips();
    ink(g, "#a3201a");
    tongue(g, x, y + 0.095, 0.06, 0.04);
    g.save();
    lips();
    g.clip();
    g.fillStyle = "#fff"; // 윗니
    g.fillRect(x - 0.1, y - 0.03, 0.2, 0.035);
    g.restore();
    lips();
    ink(g, null, l);
  },
  /** 야무지게 앙다문 입술 */
  focus(g, x, y) {
    g.beginPath();
    g.moveTo(x - 0.06, y + 0.018);
    g.quadraticCurveTo(x - 0.025, y - 0.03, x + 0.01, y - 0.012);
    g.quadraticCurveTo(x + 0.045, y - 0.034, x + 0.085, y + 0.012);
    g.quadraticCurveTo(x + 0.02, y + 0.072, x - 0.06, y + 0.018);
    g.closePath();
    lipstick(g);
    line(g, [x - 0.036, y + 0.017, x + 0.064, y + 0.012], l * 0.5, PAL.redLo);
  },
  /** 딱딱 부딪히는 이 */
  scare(g, x, y) {
    box(g, x - 0.1, y - 0.015, 0.2, 0.075, 0.03);
    ink(g, "#fff", l);
    line(g, [x - 0.095, y + 0.022, x - 0.05, y + 0.012, x, y + 0.028, x + 0.05, y + 0.012, x + 0.095, y + 0.022], l * 0.7);
    for (const q of [-0.045, 0.002, 0.048]) line(g, [x + q, y - 0.012, x + q, y + 0.056], l * 0.45);
  },
  /** 떡 벌어진 입 */
  shock(g, x, y) {
    g.beginPath();
    g.ellipse(x, y + 0.045, 0.07, 0.1, 0, 0, TAU);
    ink(g, "#a3201a", l);
    tongue(g, x, y + 0.13, 0.05, 0.05);
  },
  /** 울상 */
  aigo(g, x, y) {
    g.beginPath();
    g.moveTo(x - 0.11, y + 0.07);
    g.quadraticCurveTo(x - 0.1, y - 0.045, x, y - 0.045);
    g.quadraticCurveTo(x + 0.1, y - 0.045, x + 0.11, y + 0.07);
    g.quadraticCurveTo(x, y + 0.035, x - 0.11, y + 0.07);
    ink(g, "#a3201a", l);
  },
  /** 한쪽으로 후— 내미는 입 */
  phew(g, x, y, p) {
    oval(g, x + (p.face >= 0 ? 0.035 : -0.035), y + 0.02, 0.036, 0.042);
    ink(g, "#a3201a", l * 1.1);
  },
  /** 한쪽 입꼬리만 씩 */
  proud(g, x, y) {
    g.beginPath();
    g.moveTo(x - 0.06, y + 0.005);
    g.quadraticCurveTo(x + 0.03, y + 0.055, x + 0.1, y - 0.025);
    ink(g, null, l * 1.5, PAL.redLo);
  },
  /** 살짝 웃는 입술 */
  calm(g, x, y) {
    g.beginPath();
    g.moveTo(x - 0.078, y - 0.008);
    g.quadraticCurveTo(x, y + 0.02, x + 0.078, y - 0.008);
    g.quadraticCurveTo(x, y + 0.088, x - 0.078, y - 0.008);
    g.closePath();
    lipstick(g);
  },
};
