// 고르기 화면 그림: 숨이 얼마 남지 않았는데 큰 진주로 손을 뻗는 해녀. "저기 하나만 더…"
// 손이 닿고, 진주가 그물로 날아들고, 숨 고리가 한 칸 줄고, 벌써 다음 진주로 헤엄친다. 이것을 되풀이한다.
// 세로로 긴 기둥에서는 위에서 아래로, 가로로 긴 칸에서는 왼쪽에서 오른쪽으로 뻗는다. 제목 자리(왼쪽 아래)는 어둡게 비워 둔다.
import { TAU, clamp, lerp, ease } from "../../core/kit.js";
import { Diver } from "./diver.js";
import { Drift } from "./juice.js";
import { paintLedge, paintItem, paintCatch, paintGlow, paintHalo, paintBubble, paintSpark, put } from "./paint.js";
import { ORANGE, tewak } from "./shore.js";

const DEEP = 30; // 바위를 이 깊이(m)의 빛깔로 그린다
const SWIM = 1.25; // 멈칫할 때도 머릿수건과 그물은 이 속도(m/s)로 흘러가듯 끌린다
const LOOP = 2.4, // 진주 하나를 잡고 다음 진주에 손이 닿기까지(초)
  APART = 2.6, // 진주와 진주 사이(m)
  TOUCH = 1.1; // 손이 진주에 닿을 때 몸 한가운데에서 진주까지(m)
const STILL = 2.05; // 움직임을 줄인 화면에 걸어 둘 순간(초): 손끝이 닿기 직전
const RING = 1.5; // 숨 고리의 반지름(m). 게임에서와 같다. 칸이 좁으면 칸에 맞춰 줄인다
const BREATH = [0.15, 0.11, 0.07, 0.03]; // 고리에 남은 숨: 하나 잡을 때마다 한 칸씩 준다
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

const her = new Diver(),
  drift = new Drift();
let art = null,
  calm = null; // 그림 재료, 움직임 줄이기. 처음 그릴 때 준비한다: 글꼴 도구는 이 파일을 브라우저 밖에서도 읽는다
let last = -1; // 앞서 그린 때와 모양. 모양이 바뀌면 자세를 처음부터 맞춘다
let shape = null;

function prepare() {
  calm = matchMedia("(prefers-reduced-motion: reduce)");
  art = {
    pearl: paintItem(3, 120),
    caught: [0, 1, 2, 3].map((k) => paintCatch(k, 34)),
    rock: paintLedge(0, DEEP, 100),
    glow: paintGlow(64),
    halo: paintHalo(96),
    jade: paintGlow(64, [120, 226, 214], 0.15),
    bubble: paintBubble(20),
    spark: paintSpark(40),
  };
}

/** 되풀이의 k(0..1) 까지 다음 진주로 나아간 몫(0..1): 잡고 잠깐 멈칫, 성큼 다가가고, 마지막 한 뼘은 손을 뻗으며 천천히 */
const along = (k) => 0.82 * ease.io2(clamp((k - 0.06) / 0.38)) + 0.18 * ease.io2(clamp((k - 0.4) / 0.6));
/** t 초까지 헤엄친 거리(m) */
const swum = (t) => (Math.floor(t / LOOP) + along((t / LOOP) % 1)) * APART;

/** 화면 모양에 따른 자리. m = 1미터의 픽셀 수, (cx, cy) = 해녀, dir = 뻗는 방향, n = 그물 속 개수, ring = 숨 고리의 [y, 반지름] */
function layout(w, h) {
  if (w > h * 1.2) {
    const m = Math.min(h * 0.4, w * 0.165);
    return { wide: true, m, dir: 0.3, n: 6, cx: w - m * 2.3, cy: h * 0.4, ring: [h * 0.5, h * 0.44] };
  }
  const m = Math.min(w * 0.38, h * 0.14);
  return { wide: false, m, dir: 1.16, n: 9, cx: w * 0.49, cy: h * 0.4, ring: [h * 0.4, RING * m] };
}

/** 자세를 t 까지 흘려보낸다. 처음에는 한 번 잡고 난 뒤의 모습으로 맞춘다. */
function pose(t, { wide, dir, n }) {
  const fresh = last < 0 || wide !== shape || t < last || t - last > 1,
    steps = fresh ? 180 : 1,
    dt = fresh ? 1 / 60 : Math.min(0.05, t - last),
    ux = Math.cos(dir),
    uy = Math.sin(dir);
  if (fresh) {
    her.reset(0, 0, dir);
    for (const k of CATCH.slice(0, n)) her.stuff(k, 0.2, her);
    for (const q of her.net.items) q.fly = q.s = 1;
  }
  shape = wide;
  for (let i = steps - 1; i >= 0 && dt > 0; i--) {
    const now = t - i * dt,
      k = (now / LOOP) % 1,
      rush = (swum(now) - swum(now - dt)) / dt,
      v = SWIM + rush * 0.5,
      x = her.x + ux * v * dt,
      y = her.y + uy * v * dt,
      ahead = (d) => ({ x: x + ux * d, y: y + uy * d });
    if (Math.floor(now / LOOP) !== Math.floor((now - dt) / LOOP)) {
      her.stuff(3, 1, ahead(TOUCH));
      her.net.items.shift(); // 개수는 늘 같다
    }
    her.step(dt, {
      pose: "swim",
      x,
      y,
      vx: ux * v,
      vy: uy * v,
      dir: dir + Math.sin(now * 0.9) * 0.05,
      thrust: clamp(0.35 + rush * 0.3),
      side: 1,
      reach: k < 0.12 ? ahead(0.45) : ahead(TOUCH + APART * (1 - along(k))), // 잡은 손은 몸 쪽으로 당긴다
      look: dir,
    });
  }
  last = t;
}

export default function poster(g, w, h, t) {
  if (!art) prepare();
  if (calm.matches) t = STILL;
  const L = layout(w, h),
    { wide, m, cx, cy } = L,
    k = (t / LOOP) % 1,
    ux = Math.cos(L.dir) * m,
    uy = Math.sin(L.dir) * m,
    near = TOUCH + APART * (1 - along(k)), // 다음 진주까지(m)
    since = k * LOOP; // 진주를 잡은 뒤(초)
  pose(t, L);
  sea(g, w, h, t, m, wide);
  if (!wide) surface(g, w, h, t, m);
  const cam = { x: (swum(t) * ux) / m, y: (swum(t) * uy) / m, ppm: m },
    v = (swum(t) - swum(t - 0.03)) / 0.03;
  drift.draw(g, cam, w, h, t, (v * ux) / m, (v * uy) / m, 0.8);
  rock(g, cx + ux * (near - APART), cy + uy * (near - APART), m, 1 - clamp((k - 0.25) / 0.2)); // 방금 빈 바위는 뒤로 멀어진다
  pearl(g, cx + ux * near, cy + uy * near, m, t);
  breathRing(g, L, t);
  diver(g, L, since);
  bubbles(g, h, t, L);
  catchLight(g, cx + ux * TOUCH, cy + uy * TOUCH, m, since, w, h);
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
function rock(g, x, y, m, a = 1) {
  if (a <= 0) return;
  g.save();
  g.globalAlpha = a;
  g.translate(x + m * 0.05, y + m * 0.44);
  g.scale(m, m);
  put(g, art.rock, 0, 0, 1);
  g.restore();
}
/** 바위 턱 위의 큰 진주. 숨 쉬듯 밝아졌다 어두워지고, 이따금 반짝인다 */
function pearl(g, x, y, m, t) {
  const r = m * 0.56,
    beat = 0.5 + 0.5 * Math.sin(t * 5.2),
    star = Math.sin(clamp((((t / LOOP) % 1) - 0.42) / 0.16) * Math.PI);
  glow(g, art.jade, x, y, m * 2.7, 0.42 + 0.06 * beat);
  rock(g, x, y, m);
  glow(g, art.glow, x, y, m * (1.45 + 0.1 * beat), 0.62);
  put(g, art.pearl, x, y, r);
  glow(g, art.glow, x, y - r * 0.1, m * 0.62, 0.26 + 0.16 * beat);
  if (star > 0) put(g, art.spark, x - m * 0.17, y - m * 0.24, m * 0.5 * star, 1, star);
}
/** 손이 닿은 순간의 빛. since = 닿은 뒤(초) */
function catchLight(g, x, y, m, since, w, h) {
  const k = since / 0.6;
  if (k >= 1) return;
  const out = ease.out3(k);
  glow(g, art.glow, x, y, m * lerp(0.7, 2.6, out), (1 - k) ** 1.5);
  glow(g, art.halo, x, y, m * lerp(0.6, 4.2, out), (1 - k) * 0.9);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4,
      d = m * (0.5 + 1.5 * ((i * 0.37) % 1)) * out;
    put(g, art.spark, x + Math.cos(a) * d, y + Math.sin(a) * d, m * 0.24 * (1 - k), 1, a + k * 3);
  }
  g.fillStyle = `rgba(255,226,207,${0.12 * (1 - clamp(since / 0.22))})`;
  g.fillRect(0, 0, w, h);
}

function diver(g, { cx, cy, m }, since) {
  const lit = Math.exp(-Math.max(0, since - 0.18) * 4); // 진주가 그물에 들어오며 환해진다
  g.save();
  g.translate(cx, cy);
  g.scale(m, m);
  g.translate(-her.x, -her.y);
  g.globalAlpha = 0.34;
  put(g, art.jade, her.x, her.y, 2.1);
  g.globalAlpha = 1;
  glow(g, art.glow, her.net.x, her.net.y, 1.15 + 0.5 * lit, 0.5 + 0.4 * lit);
  her.draw(g, art, 5, 0.7);
  g.restore();
}

/** 거의 다 비어 가는 숨 고리. 하나 잡을 때마다 한 칸이 뚝 준다. 다 쓰면 새 숨으로 다시 든다 */
function breathRing(g, { cx, m, ring: [y, radius] }, t) {
  const turn = Math.floor(t / LOOP) % 3,
    since = t % LOOP,
    pulse = Math.max(0, Math.sin(t * 5.2)) ** 6, // 심장이 뛸 때마다 굵어진다
    drop = Math.exp(-since * 7),
    full = turn ? lerp(BREATH[turn], BREATH[turn - 1], drop) : lerp(BREATH[3], BREATH[0], ease.io2(clamp((since - 0.3) / 0.6)));
  const from = -Math.PI / 2,
    to = from + full * TAU,
    r = radius * (1 + pulse * 0.015 + drop * 0.05);
  g.lineCap = "butt";
  g.lineWidth = m * 0.03;
  g.strokeStyle = "rgba(255,255,255,.2)";
  g.beginPath();
  g.arc(cx, y, r, to, from + TAU);
  g.stroke();
  g.lineWidth = m * (0.075 + pulse * 0.03 + drop * 0.06);
  g.strokeStyle = ORANGE;
  g.beginPath();
  g.arc(cx, y, r, from, to);
  g.stroke();
  g.fillStyle = ORANGE;
  g.beginPath();
  g.arc(cx + Math.cos(to) * r, y + Math.sin(to) * r, m * (0.075 + drop * 0.05), 0, TAU);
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

/** 제목 자리는 어둡게 가라앉힌다. */
function shade(g, w, h, wide) {
  const f = wide ? g.createLinearGradient(0, h, w * 0.32, h * 0.35) : g.createLinearGradient(0, h, 0, h * 0.7);
  f.addColorStop(0, `rgba(2,24,33,${wide ? 0.62 : 0.8})`);
  f.addColorStop(1, "rgba(2,24,33,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
}
