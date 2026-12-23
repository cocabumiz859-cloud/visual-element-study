// 고르기 화면의 그림. 부엉이가 등을 돌린 동안 달리던 쥐가, 고개가 홱 돌아온 순간 얼어붙는다 — 이 게임의 전부.
// 게임의 배우(actor·watcher)와 배경(sky·field)을 그대로 쓰되, 배경은 한 장으로 구워 두고 배우만 움직인다.
import { Camera } from "./camera.js";
import { Sky } from "./sky.js";
import { Field } from "./field.js";
import { Watcher } from "./watcher.js";
import { Actor } from "./actor.js";
import { drawFire } from "./fx.js";
import { daylight, BACKLIT } from "./palette.js";
import { TALL } from "./owl.js";
import { css, mix } from "./paint.js";
import { clamp, lerp } from "../../core/kit.js";

const { max, min } = Math;
/** 한 바퀴의 시간표(초): 고개를 돌리고, 눈을 뜨고, 고개를 되돌리고, 처음으로 */
const LOOP = { turn: 0.55, open: 0.78, close: 3.7, end: 6 };
const FIRE = 3; //      꼬리불 칸
const EYES = 84; //     부엉이 눈의 높이(owl.js 의 단위)
const DPR = 1.6; //     배경을 굽는 배율
const LIGHT = "255,244,200";
/**
 * 두 모양의 구도. axis 가운데 선(너비 비율), hor 지평선·foot 부엉이 발·stand 쥐 발(높이 비율),
 * sun 해 반지름·owl 부엉이 키·mouse 쥐 키(짧은 변의 비율), off 쥐가 옆으로 비킨 정도(쥐 키 단위), flip 쥐를 좌우로 뒤집을까
 */
const SHOT = {
  tall: { axis: 0.5, hor: 0.6, sun: 0.61, owl: 0.98, foot: 0.535, mouse: 0.44, stand: 0.8, off: -0.2, flip: 1 },
  wide: { axis: 0.68, hor: 0.7, sun: 0.58, owl: 0.93, foot: 1.16, mouse: 0.46, stand: 0.975, off: 1.2, flip: -1 },
};
const quiet = { foot() {}, skid() {}, sweat() {} };
let set = null; // 지금 크기의 무대

function build(w, h) {
  const tall = h > w,
    S = tall ? SHOT.tall : SHOT.wide,
    p = daylight(0),
    unit = tall ? w : h; // 부엉이·쥐·해는 좁은 쪽에 맞춘다
  const wide = Math.ceil(2 * max(S.axis, 1 - S.axis) * w * (tall ? 1.5 : 1.02)); //               마우스를 올리면 칸이 넓어지므로 넉넉히
  const cam = new Camera(),
    sky = new Sky(),
    field = new Field(),
    actor = new Actor(quiet),
    watcher = new Watcher();
  const kM = S.mouse * unit,
    hor = S.hor * h; // 쥐 키 1 의 픽셀
  cam.resize(wide, h);
  Object.assign(cam, { hor, D: 4, hC: (S.stand * h - hor) / kM, F: 4 * kM });
  sky.resize(wide, h);
  sky.R = S.sun * unit;
  field.resize(wide, h, tall ? 1.2 : 2.4);
  const owlK = S.owl * unit;
  for (const s of [field.prep(p), watcher.owl.prep(p, owlK * DPR), actor.mouse.prep(p, BACKLIT, kM * DPR * 1.1)]) {
    for (const job of s.jobs) job();
    s.commit();
  }
  const spot = [wide / 2, S.foot * h, owlK],
    reeds = field.things(cam, []).filter((o) => o.kind === "reed");
  /** 구워 두는 배경. bare 면 하늘 없이 들판만(부엉이의 아랫몸을 가리는 앞 풀밭) */
  const scenery = (bare) => {
    const c = document.createElement("canvas"),
      g = c.getContext("2d");
    c.width = Math.ceil(wide * DPR);
    c.height = Math.ceil(h * DPR);
    g.scale(DPR, DPR);
    if (!bare) sky.draw(g, p, { hor, zoom: 1, r: 0, lit: 0 });
    field.ground(g, p, cam, 0, 0);
    if (tall) sky.knoll(g, p, ...spot, hor, 0);
    let n = 0;
    field.rows(g, cam, false, 0, 0, (a, b) => {
      for (; n < reeds.length && reeds[n].z - cam.z >= b; n++) field.thing(g, p, cam, reeds[n], 0, 0);
    });
    field.rows(g, cam, true, 0, 0, () => {});
    return c;
  };
  return {
    ...{ w, h, tall, S, p, wide, cam, actor, watcher, spot, kM },
    back: scenery(false),
    front: tall ? null : scenery(true),
    at: -1, //  마지막으로 그린 때
    now: 0, //  한 바퀴 안의 시각
  };
}

/** 이야기를 dt 만큼 진행한다. s.now = 한 바퀴 안의 시각 */
function play(s, dt) {
  const was = s.now,
    { actor, watcher } = s;
  s.now += dt;
  const hit = (at) => was < at && s.now >= at;
  if (s.now >= LOOP.end) s.now -= LOOP.end;
  if (hit(LOOP.turn)) watcher.turn();
  if (hit(LOOP.open)) {
    watcher.look(true);
    actor.freeze(true);
  }
  if (hit(LOOP.close)) {
    watcher.turnBack();
    actor.set("run");
  }
  const looking = s.now >= LOOP.open && s.now < LOOP.close;
  watcher.step(dt, dt, { looking, since: s.now - LOOP.open, near: 0, bust: false, dawn: -1 });
  if (!looking && s.now % 0.3 < dt) watcher.beat(0, 0.3); // 노래하며 들썩
  actor.step(dt, { v: looking ? 0 : 38, q: looking ? 0 : 0.62, fire: FIRE });
}
function restart(s) {
  s.now = 0;
  s.watcher.reset();
  s.actor.reset();
  s.actor.gag = true;
  s.actor.lastPose = "splits";
  s.actor.set("run");
}

export default function poster(g, w, h, t) {
  if (!set || set.h !== h || (set.tall ? w > set.wide || h <= w : set.w !== w)) set = build(w, h);
  const s = set,
    gap = t - s.at;
  if (gap < 0 || gap > 0.5) {
    // 처음이거나 한참 만에: 한 바퀴의 처음부터 지금까지 빠르게 돌려 본다
    restart(s);
    for (let k = t % LOOP.end; k > 0; k -= 1 / 60) play(s, 1 / 60);
  } else for (let k = gap; k > 1e-4; k -= 1 / 60) play(s, min(k, 1 / 60));
  s.at = t;

  const cx = s.S.axis * w,
    lit = s.watcher.open * clamp((s.now - LOOP.open) * 12),
    { cam, p } = s;
  g.save();
  g.translate(cx - s.wide / 2, 0);
  g.drawImage(s.back, 0, 0, s.wide, h);
  const [x, y, k] = s.spot,
    u = k / TALL,
    eye = y - EYES * u;
  if (lit > 0.02) beam(g, s, x, eye, u, lit);
  s.watcher.draw(g, [x, y, k * (1 + 0.05 * s.watcher.loom.x)]);
  if (s.front) g.drawImage(s.front, 0, 0, s.wide, h);
  if (lit > 0.02) glow(g, x, eye, 62 * u, lit);
  hero(g, s, lit, t);
  g.restore();
  if (!s.tall) shade(g, w, h);
}
/** 가로로 긴 칸: 왼쪽 아래의 제목이 또렷하게 읽히도록 그쪽 들판에만 납작한 그늘을 드리운다. */
function shade(g, w, h) {
  const r = w * 0.46,
    q = g.createRadialGradient(0, 0, 0, 0, 0, r);
  q.addColorStop(0, "rgba(9,34,33,.8)");
  q.addColorStop(0.6, "rgba(9,34,33,.55)");
  q.addColorStop(1, "rgba(9,34,33,0)");
  g.save();
  g.translate(w * 0.24, h);
  g.scale(1, (h * 0.52) / r);
  g.fillStyle = q;
  g.fillRect(-r, -r, r * 2, r);
  g.restore();
}
/** 두 눈에서 쥐에게 쏟아지는 빛과, 땅에 고인 빛 웅덩이 */
function beam(g, s, x, y, u, lit) {
  const { cam, kM, S } = s,
    [fx, fy] = cam.project(S.off, 0, 0),
    low = fy + kM * 0.1;
  g.save();
  g.translate(fx, low);
  g.scale(1, 0.2);
  const pool = g.createRadialGradient(0, 0, kM * 0.5, 0, 0, kM * 1.5);
  pool.addColorStop(0, `rgba(${LIGHT},${0.95 * lit})`);
  pool.addColorStop(0.75, `rgba(${LIGHT},${0.7 * lit})`);
  pool.addColorStop(1, `rgba(${LIGHT},0)`);
  g.fillStyle = pool;
  g.fillRect(-kM * 1.5, -kM * 1.5, kM * 3, kM * 3);
  g.restore();
  const q = g.createLinearGradient(0, y, 0, low);
  q.addColorStop(0, `rgba(${LIGHT},${0.8 * lit})`);
  q.addColorStop(1, `rgba(${LIGHT},${0.22 * lit})`);
  g.fillStyle = q;
  for (const m of [-1, 1]) {
    const ex = x + m * 14 * u,
      inner = fx - m * kM * 0.3,
      outer = fx + m * kM * 1.2;
    g.beginPath();
    g.moveTo(ex - 4 * u, y);
    g.lineTo(ex + 4 * u, y);
    g.lineTo(max(inner, outer), low);
    g.lineTo(min(inner, outer), low);
    g.fill();
  }
}
function glow(g, x, y, r, lit) {
  const q = g.createRadialGradient(x, y, r * 0.1, x, y, r);
  q.addColorStop(0, `rgba(${LIGHT},${0.5 * lit})`);
  q.addColorStop(1, `rgba(${LIGHT},0)`);
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function hero(g, s, lit, t) {
  const { cam, actor, p, S } = s,
    m = actor.mouse,
    long = lerp(1.1, 1.7, lit),
    seen = (x, y, z) => cam.project(x * S.flip + S.off, y, z);
  m.draw(g, (x, y, z) => cam.project(x * S.flip + S.off, 0, z - max(0, y) * long), css(mix(p.soilNear, "#120c0a", 0.5)));
  m.draw(g, seen, lit > 0.5 ? "dark" : "skin", actor.tremble);
  drawFire(
    g,
    m.tail.map((q) => seen(q.x, q.y, q.z)),
    FIRE,
    0,
    t,
  );
}
