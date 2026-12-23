// 고르기 화면의 그림. 이 게임의 전부인 한 장면을 몇 초마다 되풀이한다:
// 한 줄로 선 도깨비들 → 한 획 → 정적 → 하나씩 터짐 → 바람에 나부끼는 목도리.
import { TAU, clamp, ease, hypot, lerp } from "../../core/kit.js";
import { PAPER, splatArt, strokeArt } from "./ink.js";
import { FEET, castArt, drawBlade, drawBody, drawCut, drawFoe, drawHat, eyeball, neckOf } from "./cast.js";
import { hillsArt, paperArt } from "./paper.js";
import { Scarf } from "./scarf.js";

const LOOP = 4.2; // 한 바퀴(초)
const AIM = 0.55, CUT = 0.9, POP = 1.9, FADE = 3.2; // 겨눔 → 획 → 첫 터짐 → 사라지기 시작
const STILL = 1.3; // 움직임을 줄인 기기에는 획이 그어지고 모두 멎은 이 순간을 한 장으로 보여 준다
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GAP = 0.08; // 하나씩 터지는 간격
const PX = 10; // 그림 재료의 해상도(단위당 픽셀)
/** 칸 모양마다의 구도. a → b 가 획(칸 크기에 대한 비율), at 은 획 위에 선 도깨비들, U 는 단위당 CSS px */
const LAYOUT = {
  wide: { a: [0.3, 0.22], b: [0.86, 0.74], at: [0.2, 0.39, 0.57, 0.75], U: (w, h) => h / 26 },
  tall: { a: [0.92, 0.05], b: [0.4, 0.6], at: [0.17, 0.33, 0.48, 0.63, 0.78], U: (w) => w / 27 },
};

// ---- 재료 ------------------------------------------------------------------------
const { A, first } = castArt(PX), art = { A, stroke: null, splats: [] }; // 두 칸 모양이 함께 쓴다
/** 첫 화면이 끊기지 않게 조금씩 만든다. */
const todo = [
  ...first,
  () => A.pose("land"),
  () => (art.stroke = strokeArt(46 * PX, 13 * PX, { seed: 41, px: PX * 0.22, dry: 0.5 })),
  ...[2, 5, 8].map((seed) => () => art.splats.push(splatArt(24 * PX * 0.8, seed))),
  () => A.pose("sheathe"),
];
/** 재료가 다 되었는가. 아니면 8ms 만큼 더 만든다. 시험 사진과 움직임을 줄인 기기에서는 한 번만 그리므로 한꺼번에. */
function ready() {
  const all = calm || document.documentElement.dataset.test, t0 = performance.now();
  while (todo.length && (all || performance.now() - t0 < 8)) todo.shift()();
  return !todo.length;
}

// ---- 장면 ------------------------------------------------------------------------
const scenes = {}; // 칸 모양 → 장면
function makeScene(L, w, h) {
  const U = L.U(w, h);
  const ax = (L.a[0] * w) / U, ay = (L.a[1] * h) / U, bx = (L.b[0] * w) / U, by = (L.b[1] * h) / U;
  const face = bx > ax ? 1 : -1;
  const foes = L.at.map((k, i) => ({
    id: i,
    look: [0, 1, 2, 0, 1][i],
    st: "walk",
    x: lerp(ax, bx, k),
    y: lerp(ay, by, k),
    face,
    tilt: [0.2, -0.24, 0.12, -0.1, 0.22][i],
    m: { ph: i * 2, mark: 0, fear: 0, glee: 0, face, hop: 0, hit: 9, total: 1, ex: face * -0.5, ey: -0.2, peek: 0 },
  }));
  const q = {
    L, w, h, U, face, ax, ay, bx, by, foes,
    a: Math.atan2(by - ay, bx - ax), // 획의 각도
    len: hypot(bx - ax, by - ay) + 5,
    t: null, // 바로 앞 장을 그린 때
    scarf: new Scarf(15, 21, 2.8, 1, 8), // 작은 칸에서는 출렁이다 제목을 덮지 않게
    paper: paperArt(w, h, 1),
    hills: hillsArt(w, h),
  };
  // 목도리는 이미 바람을 타고 있어야 한다
  const [nx, ny] = neckOf(hero(q, "land", 0));
  q.scarf.place(nx, ny, -face);
  for (let i = 0; i < 40; i++) q.scarf.step(1 / 30, nx, ny, -face * 60, -16);
  return q;
}
/** 이 칸에 맞는 장면. 칸이 살짝 커지는 정도(고른 칸)는 새로 만들지 않고 늘여서 쓴다. */
function sceneFor(w, h) {
  const kind = w > h ? "wide" : "tall", q = scenes[kind];
  if (q && Math.abs(q.w / w - 1) + Math.abs(q.h / h - 1) <= 0.5) return q;
  return (scenes[kind] = makeScene(LAYOUT[kind], w, h));
}
/** 획 끝에 선 검객. 숨 쉬듯 조금씩 오르내린다. */
const hero = (q, pose, t) => ({
  x: q.bx, y: q.by, face: q.face, pose,
  sq: Math.sin(t * 2.6) * 0.016, lean: 0,
  blade: pose === "land" ? q.a : null,
  hatY: Math.sin(t * 2.6 - 0.5) * 0.1, hatR: 0, bare: false,
});

// ---- 그리기 ----------------------------------------------------------------------
export default function poster(g, w, h, t) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  if (!ready()) return;
  const q = sceneFor(w, h);
  if (calm) t = STILL;
  const k = t % LOOP; // 한 바퀴 안의 때
  const first = q.t === null, dt = first ? 0 : clamp(t - q.t, 0, 0.05);
  const left = 1 - ease.io2(clamp((k - FADE) / (LOOP - FADE))); // 끝에 가서 모두 스러진다
  q.t = t;

  g.drawImage(q.paper, 0, 0, w, h);
  g.globalAlpha = 0.6;
  g.drawImage(q.hills, 0, 0, w, h);
  g.globalAlpha = 1;
  g.translate((w - q.w) * q.L.b[0], (h - q.h) * q.L.b[1]);
  g.scale(q.U, q.U);

  const aim = k < CUT ? clamp((k - AIM) / 0.12) : 0;
  if (k < CUT) drawStroke(g, q, 0.14 * aim, 1);
  else drawStroke(g, q, left, ease.out2(clamp((k - CUT) / 0.1)));
  q.foes.forEach((f, i) => drawSplat(g, q, f, i, k - POP - i * GAP, left)); // 얼룩은 획 바로 위에
  q.foes.forEach((f, i) => k < POP + i * GAP && drawWalker(g, q, f, i, k, aim, t));
  q.foes.forEach((f, i) => drawEyes(g, q, f, i, k - POP - i * GAP));
  if (k < CUT) return; // 획이 그어지는 순간 검객은 이미 저쪽에 있다

  const still = k < POP - 0.05; // 정적
  const he = hero(q, still ? "land" : k < POP + 0.9 ? "sheathe" : "stand", t), [nx, ny] = neckOf(he);
  // 목도리는 획의 옆(바람이 가는 쪽)을 스친다. 휘둥그레진 눈들도, 제목도 가리지 않게
  const off = 7 * q.face;
  if (k - CUT < dt * 1.5 || (first && k < POP)) q.scarf.whip(q.ax - off * Math.sin(q.a), q.ay + off * Math.cos(q.a), nx, ny);
  q.scarf.step(still ? dt * 0.2 : dt, nx, ny, -q.face * (330 + 60 * Math.sin(t * 1.7)), -90);
  g.globalAlpha = left;
  g.fillStyle = "rgba(20,20,20,.13)";
  g.beginPath();
  g.ellipse(he.x, he.y + 4.7, 6.4, 1.6, 0, 0, TAU);
  g.fill();
  drawBody(g, art.A, he, t);
  q.scarf.draw(g);
  drawHat(g, art.A, he);
  g.globalAlpha = 1;
}
/** 획 하나. part 는 그어진 만큼 0..1 */
function drawStroke(g, q, alpha, part) {
  const S = art.stroke, W = S.width * part;
  g.save();
  g.globalAlpha = alpha;
  g.translate(q.ax, q.ay);
  g.rotate(q.a);
  g.scale(q.len / (S.len / PX), 1);
  g.drawImage(S, 0, 0, Math.max(1, W), S.height, -S.pad / PX, -S.height / 2 / PX, W / PX, S.height / PX);
  g.restore();
}
/** 터진 자리의 얼룩. p 는 터진 뒤 흐른 초 */
function drawSplat(g, q, f, i, p, alpha) {
  if (p < 0) return;
  const swell = p < 0.1 ? lerp(0.4, 1.12, ease.out3(p / 0.1)) : lerp(1.12, 1, clamp((p - 0.1) / 0.12));
  const z = 24 * (i === q.foes.length - 1 ? 1.9 : 1.3 + i * 0.07) * swell; // 뒤로 갈수록 크고, 마지막은 훨씬 크다
  g.save();
  g.globalAlpha = alpha;
  g.translate(f.x, f.y);
  g.rotate(q.a + f.tilt * 3.4);
  g.drawImage(art.splats[i % 3], -z * 0.34, -z / 2, z, z);
  g.restore();
}
/** 걸어 들어와 서 있다가, 겨눠지면 놀라고, 베이면 갈라진 채 굳는다. */
function drawWalker(g, q, f, i, k, aim, t) {
  if (k >= CUT) return drawCut(g, art.A, f, q.a, ease.out3(clamp((k - CUT) / 0.16)));
  const come = 1 - ease.out3(clamp((k - i * 0.04) / 0.42)), at = { ...f, x: f.x + q.face * come * 40 };
  f.m.mark = aim;
  f.m.hop = come > 0.02 ? 1.4 : 0;
  f.m.ph = k * 22 + i;
  g.globalAlpha = clamp(k * 6);
  drawFoe(g, art.A, at, f.m, t);
  drawBlade(g, art.A, at, f.m, t);
  g.globalAlpha = 1;
}
/** 튕겨 나간 눈알 둘. */
function drawEyes(g, q, f, i, p) {
  if (p < 0 || p > 0.95) return;
  g.globalAlpha = clamp((0.95 - p) / 0.2);
  for (const j of [-1, 1]) {
    const x = f.x + j * 1.6 + Math.cos(q.a + f.tilt * 2 + j * 0.5) * 34 * p;
    const y = f.y - 2 + (-30 - i * 3 + j * 5) * p + 62 * p * p, floor = f.y + FEET;
    eyeball(g, x, y > floor ? floor - Math.abs(Math.sin((y - floor) * 0.4)) * 2 : y, 1.1, p * 11 * j + i);
  }
  g.globalAlpha = 1;
}
