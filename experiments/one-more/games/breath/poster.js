// 고르기 화면 그림: 숨이 얼마 남지 않았는데 큰 진주로 손을 뻗는 해녀. "저기 하나만 더…"
// 세로로 긴 기둥에서는 위에서 아래로, 가로로 긴 칸에서는 왼쪽에서 오른쪽으로 뻗는다. 제목 자리(왼쪽 아래)는 어둡게 비워 둔다.
import { TAU, clamp } from "../../core/kit.js";
import { Diver } from "./diver.js";
import { paintLedge, paintItem, paintCatch, paintGlow, paintBubble, paintSpark, put } from "./paint.js";
import { ORANGE, tewak } from "./shore.js";

const DEEP = 30; // 바위를 이 깊이(m)의 빛깔로 그린다
const SWIM = 1.25; // 제자리에 떠 있지만 머릿수건과 그물은 이 속도(m/s)로 흘러가듯 끌린다
const RING = 1.5; // 숨 고리의 반지름(m). 게임에서와 같다. 칸이 좁으면 칸에 맞춰 줄인다
const BREATH = 0.12; // 고리에 남은 숨
const CATCH = [3, 2, 3, 1, 3, 2, 0, 3, 2]; // 그물 속: 0 소라, 1 전복, 2·3 진주
const WATER = [
  [0, "#1fa9ad"],
  [0.12, "#1597a0"],
  [0.36, "#0f7683"],
  [0.62, "#083f51"],
  [0.85, "#031f2b"],
  [1, "#02151e"],
];
const RAYS = [
  [0.02, 0.2, 0.9],
  [0.3, 0.13, 1.5],
  [0.56, 0.16, 0.7],
  [0.86, 0.1, 1.2],
]; // 빛기둥 [자리, 밝기, 폭·빠르기]

const her = new Diver();
let art = null;
let last = -1; // 앞서 그린 때와 모양. 모양이 바뀌면 자세를 처음부터 맞춘다
let shape = null;

function prepare() {
  art = {
    pearl: paintItem(3, 120),
    caught: [0, 1, 2, 3].map((k) => paintCatch(k, 34)),
    rock: paintLedge(0, DEEP, 100),
    glow: paintGlow(64),
    jade: paintGlow(64, [120, 226, 214], 0.15),
    bubble: paintBubble(20),
    spark: paintSpark(40),
  };
}

/** 화면 모양에 따른 자리. m = 1미터의 픽셀 수, (cx, cy) = 해녀, dir = 뻗는 방향, gap = 진주까지(m), n = 그물 속 개수, ring = 숨 고리의 [y, 반지름] */
function layout(w, h) {
  if (w > h * 1.2) {
    const m = Math.min(h * 0.4, w * 0.165);
    return { wide: true, m, dir: 0.3, gap: 1.5, n: 6, cx: w - m * 2.0, cy: h * 0.4, ring: [h * 0.5, h * 0.44] };
  }
  const m = Math.min(w * 0.38, h * 0.14);
  return { wide: false, m, dir: 1.16, gap: 1.62, n: 9, cx: w * 0.49, cy: h * 0.4, ring: [h * 0.4, RING * m] };
}

/** 자세를 t 까지 흘려보낸다. 처음에는 한참 헤엄친 뒤의 모습으로 맞춘다. */
function pose(t, { wide, dir, gap, n }) {
  const fresh = last < 0 || wide !== shape || t < last || t - last > 1;
  const steps = fresh ? 150 : 1;
  const dt = fresh ? 1 / 60 : Math.min(0.05, t - last);
  last = t;
  shape = wide;
  if (dt <= 0) return;
  if (fresh) {
    her.reset(0, 0, dir);
    for (const k of CATCH.slice(0, n)) her.stuff(k, 0.2, her);
    for (const q of her.net.items) q.fly = q.s = 1;
  }
  const ux = Math.cos(dir);
  const uy = Math.sin(dir);
  for (let i = 0; i < steps; i++) {
    const x = her.x + ux * SWIM * dt;
    const y = her.y + uy * SWIM * dt;
    const sway = Math.sin(her.t * 0.9) * 0.05;
    const reach = { x: x + ux * gap, y: y + uy * gap };
    her.step(dt, { pose: "swim", x, y, vx: ux * SWIM, vy: uy * SWIM, dir: dir + sway, thrust: 0.5, side: 1, reach, look: dir });
  }
}

export default function poster(g, w, h, t) {
  if (!art) prepare();
  const L = layout(w, h);
  const { wide, m, cx, cy } = L;
  const px = cx + Math.cos(L.dir) * L.gap * m;
  const py = cy + Math.sin(L.dir) * L.gap * m;
  const beat = 0.5 + 0.5 * Math.sin(t * 1.7); // 진주가 숨 쉬듯 밝아졌다 어두워진다
  pose(t, L);
  sea(g, w, h, t, m, wide);
  if (!wide) surface(g, w, h, t, m);
  pearl(g, px, py, m, beat);
  breathRing(g, L, t);
  diver(g, L);
  bubbles(g, h, t, L);
  twinkle(g, px, py, m, t);
  shade(g, w, h, wide);
}

/** 옥빛에서 어둠으로 가라앉는 물과 비스듬한 빛기둥 */
function sea(g, w, h, t, m, wide) {
  let f = wide ? g.createLinearGradient(0, 0, w * 0.75, h * 1.5) : g.createLinearGradient(0, 0, 0, h);
  for (const [k, color] of WATER) f.addColorStop(k, color);
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "lighter";
  const long = wide ? h * 1.25 : h * 0.6;
  const drift = -long * 0.24;
  for (const [at, bright, k] of RAYS) {
    const x = (at + 0.02 * Math.sin(t * 0.35 * k + at * 9)) * w;
    const r = m * (0.34 + 0.2 * k);
    f = g.createLinearGradient(0, 0, drift * 0.3, long);
    f.addColorStop(0, `rgba(150,240,222,${bright * (0.8 + 0.2 * Math.sin(t * 0.6 * k + at * 20))})`);
    f.addColorStop(1, "rgba(60,190,190,0)");
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + r, 0);
    g.lineTo(x + r * 2.1 + drift, long);
    g.lineTo(x + drift, long);
    g.fill();
  }
  g.globalCompositeOperation = "source-over";
}

/** 까마득히 위의 수면과 테왁 */
function surface(g, w, h, t, m) {
  const wave = (x) => h * 0.03 + Math.sin(x * 0.035 + t * 1.1) * 3 + Math.sin(x * 0.083 - t * 1.7) * 1.6;
  const line = () => {
    for (let x = -4; x <= w + 8; x += 6) g.lineTo(x, wave(x));
  };
  g.fillStyle = "#d7f3ea";
  g.beginPath();
  g.moveTo(-4, -4);
  line();
  g.lineTo(w + 8, -4);
  g.fill();
  const x = w * 0.74;
  g.save();
  g.translate(x, wave(x) + 1);
  g.rotate(Math.sin(t * 1.1) * 0.08);
  g.scale(m * 0.3, m * 0.3);
  tewak(g);
  g.restore();
  g.strokeStyle = "#ffffff";
  g.lineWidth = 2;
  g.beginPath();
  line();
  g.stroke();
}

function glow(g, sprite, x, y, r, a) {
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = a;
  put(g, sprite, x, y, r);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
}
/** 바위 턱 위의 큰 진주 */
function pearl(g, x, y, m, beat) {
  const r = m * 0.56;
  glow(g, art.jade, x, y, m * 2.7, 0.42 + 0.06 * beat);
  g.save();
  g.translate(x + m * 0.05, y + r * 0.78);
  g.scale(m, m);
  put(g, art.rock, 0, 0, 1);
  g.restore();
  glow(g, art.glow, x, y, m * (1.45 + 0.08 * beat), 0.62);
  put(g, art.pearl, x, y, r);
  glow(g, art.glow, x, y - r * 0.1, m * 0.62, 0.26 + 0.16 * beat);
}

function diver(g, { cx, cy, m }) {
  g.save();
  g.translate(cx, cy);
  g.scale(m, m);
  g.translate(-her.x, -her.y);
  g.globalAlpha = 0.34;
  put(g, art.jade, her.x, her.y, 2.1);
  g.globalAlpha = 1;
  glow(g, art.glow, her.net.x, her.net.y, 1.15, 0.5);
  her.draw(g, art, 5, 0.7);
  g.restore();
}

/** 거의 다 비어 가는 숨 고리 */
function breathRing(g, { cx, m, ring: [y, radius] }, t) {
  const pulse = Math.max(0, Math.sin(t * 5.2)) ** 6; // 심장이 뛸 때마다 굵어진다
  const from = -Math.PI / 2;
  const to = from + BREATH * TAU;
  const r = radius * (1 + pulse * 0.015);
  g.lineCap = "butt";
  g.lineWidth = m * 0.03;
  g.strokeStyle = "rgba(255,255,255,.2)";
  g.beginPath();
  g.arc(cx, y, r, to, from + TAU);
  g.stroke();
  g.lineWidth = m * (0.075 + pulse * 0.03);
  g.strokeStyle = ORANGE;
  g.beginPath();
  g.arc(cx, y, r, from, to);
  g.stroke();
  g.fillStyle = ORANGE;
  g.beginPath();
  g.arc(cx + Math.cos(to) * r, y + Math.sin(to) * r, m * 0.075, 0, TAU);
  g.fill();
}

/** 새어 나온 숨 */
function bubbles(g, h, t, { wide, cx, cy, m }) {
  const mouth = her.mouth();
  const x = cx + (mouth.x - her.x) * m;
  const y = cy + (mouth.y - her.y) * m;
  for (let i = 0; i < 9; i++) {
    const k = (t * 0.23 + i / 9) % 1;
    const r = m * (0.03 + 0.05 * ((i * 0.37) % 1)) * (0.6 + k);
    g.globalAlpha = clamp(k * 8) * (1 - k) ** 0.6;
    put(g, art.bubble, x + Math.sin(k * 11 + i * 2) * m * 0.12 + ((i % 3) - 1) * m * 0.1, y - k * h * (wide ? 0.7 : 0.3), r);
  }
  g.globalAlpha = 1;
}

/** 진주의 반짝임 */
function twinkle(g, x, y, m, t) {
  const k = (t * 0.45) % 1;
  const size = Math.sin(clamp(k / 0.22) * Math.PI);
  if (size > 0) put(g, art.spark, x - m * 0.17, y - m * 0.24, m * 0.42 * size, 1, k * 3);
}

/** 제목 자리는 어둡게 가라앉힌다. */
function shade(g, w, h, wide) {
  const f = wide ? g.createLinearGradient(0, h, w * 0.32, h * 0.35) : g.createLinearGradient(0, h, 0, h * 0.7);
  f.addColorStop(0, `rgba(2,24,33,${wide ? 0.62 : 0.8})`);
  f.addColorStop(1, "rgba(2,24,33,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
}
