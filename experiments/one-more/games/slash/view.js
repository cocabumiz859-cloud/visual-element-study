// 베기 — 입력과 연출의 흐름. 규칙과 시간의 흐름(집중·정적)은 sim.js 가 정하고,
// 여기서는 그 사건을 자세·먹·흔들림·소리로 바꾼다.
// 그리기는 stage.js, 튀는 것들은 sparks.js, 글씨와 끝 그림의 자리는 place.js.
import {
  Particles, R, Shake, Spring, TAU, advance, clamp, comma, damp, drain, hypot, lerp, noise1,
} from "../../core/kit.js";
import { RULE, create, lineup, step, wayOut } from "./sim.js";
import { INK, PAPER } from "./ink.js";
import { FEET, cock, neckOf } from "./cast.js";
import { Scarf } from "./scarf.js";
import { FONT, Stage } from "./stage.js";
import { bleed, douse, flash, pop, spray } from "./sparks.js";
import { framing, mist, seat } from "./place.js";
import sounds, { gaya } from "./sounds.js";

// ---- 연출 숫자 ------------------------------------------------------------------
// 벤 뒤: 획 → 정적 → 착 → 하나씩 터짐 → 쾅
const HUSH_MIN = 0.12; // 정적이 이보다 짧으면 소리까지 끊지는 않는다
const HUSH_LATE = 0.1; // 앞 획의 남은 폭발을 방금 털어 냈다면 그 소리가 들릴 만큼 기다렸다 끊는다
const CLICK = 0.055; // 칼집 소리는 이만큼 미끄러지다 "착" 닿는다. 닿는 순간이 정적의 끝이 되게 먼저 튼다
const AFTER_CLICK = 0.03; // 착 하고 나서 첫 놈이 터지기까지
const INVERT_N = 5; // 이만큼 베면 정적 동안 흑백이 뒤집힌다
const LAST_BEAT = 2.4; // 마지막 하나는 이만큼(간격의 배수) 뜸을 들였다 터진다
const RUSH = 0.016; // 다음 획을 겨누기 시작하면 남은 것은 이 간격으로 후두둑 터진다
const DRY = { stroke: 0.55, splat: 0.8 }; // 먹이 마르는 시간
const FAR = { f: 520, g: 0.5, wait: 0.25 }; // 겨누는 동안 바깥 소리는 f(Hz) 위로는 들리지 않고, 앞 획의 "쾅"이 이만큼(초) 울린 뒤에는 g 배로 멀어진다
// 죽음의 박자(초): 칵 → 주홍 한 줄 → 삿갓이 날아감 → 낙관 → 결과
const END = { cut: 0.07, hat: 0.2, stamp: 0.68, result: 0.9 };
// 카메라: 첫 장면은 바짝 다가가 보여 주고, 첫 획이 터지면(아무것도 베지 않아도 CLOSE_MAX 초 뒤) PULL 의 빠르기로 물러난다
const CLOSE = 1.5, CLOSE_MAX = 1.5, PULL = 3.4;
// 손
const KEY_SPEED = 95; // 방향키로 겨눔점을 옮기는 빠르기(단위/초)
const WAKE = 0.8; // 누르지 않고 이만큼 움직여도 판이 시작된다
const TAP_GUARD = 0.25; // "한 판 더"를 누른 손가락을 떼는 것은 획으로 치지 않는다
// 흑백이 뒤집힐 때 위쪽 막대의 색
const DAY = { bar: PAPER, "bar-ink": INK }, NIGHT = { bar: "#0a0a0b", "bar-ink": PAPER };

const TOP = { bus: "top" }; // 정적(hush)과 먹먹함(muffle)을 타지 않고 언제나 또렷한 소리
const angleOf = (e) => Math.atan2(e.y1 - e.y0, e.x1 - e.x0);
const slamSize = (n) => (n < 2 ? 9 : 10.5 + Math.min(n, 14) * 1.35); // 쾅 찍히는 글씨의 크기

let shared = null; // 다른 게임에 다녀와도 그림 재료를 다시 굽지 않는다
function mount(kit) {
  const { snd, input } = kit;
  const stage = (shared = shared?.adopt(kit) ?? new Stage(kit));
  document.fonts?.load(`40px ${FONT}`, "0123456789,명베기");

  // ---- 화면이 읽는 상태(stage.draw 에 통째로 넘긴다)
  const marks = new Map(); // 도깨비마다 걸음·겨눠짐·눈길(뜻은 cast.js 의 drawFoe)
  const v = {
    s: null, // 규칙 상태
    time: 0,
    fin: null, // 죽은 뒤의 장면
    focus: 0, // 집중으로 어두워진 정도
    shown: 0, // 보이는 점수
    hero: { x: 0, y: 0, face: 1, pose: "stand", sq: 0, lean: 0, blade: null, hatY: 0, hatR: 0, bare: false },
    long: new Scarf(15, 19, 2.5, 1), // 목도리 두 자락
    short: new Scarf(9, 10, 2, 2),
    cuts: [], // 베었지만 아직 다 터지지 않은 획들
    wet: [], // 아직 마르지 않은 먹 자국
    slams: [], // 쾅 찍힌 글씨들
    trail: [], // 마우스가 지나간 자취
    tip: null, // 키보드로 겨누는 자리
    fx: new Particles(700),
    shake: new Shake(15),
    zoom: Object.assign(new Spring(0, 150, 20), { px: 0, py: 0 }), // (px,py)로 살짝 다가감
    hud: new Spring(1, 420, 17), // 점수의 튐
    aim: { n: 0, ids: new Set(), pop: new Spring(1, 520, 25), last: null }, // 지금 선에 걸린 수와 놈들
    cam: { x: 0, y: 0, z: 1, near: false }, // 지금 보는 가운데와 배율
    look(f) {
      if (!marks.has(f.id)) {
        marks.set(f.id, {
          ph: R(TAU), hop: 0.7, face: 1, mark: 0, fear: 0, glee: 0, hit: 9, total: 0.6, side: 1, ex: 0, ey: 0, peek: 0,
        });
      }
      return marks.get(f.id);
    },
  };
  const { hero, fx, shake, zoom, aim, cam } = v;
  shake.calm = kit.calm ? 0.25 : 1;

  // ---- 화면이 몰라도 되는 상태
  const u = { x: 0, y: 0, down: false, go: false, drop: false }; // 규칙에 넘기는 입력
  const sq = new Spring(0, 520, 21), hatY = new Spring(0, 300, 13), hatR = new Spring(0, 170, 10); // 몸 눌림, 삿갓 들썩임·기울기
  const key = { x: 0, y: 0, vx: 0, vy: 0 }; // 방향키로 움직이는 겨눔점
  const tap = { x: 0, y: 0, guard: 0 }; // 누른 자리와, 다시 시작한 직후의 보호 시간
  let s; // v.s 와 같은 것
  let loops = null; // 계속 울리는 소리: 바람, 집중이 차오르는 웅
  let ring = []; // 지난 0.7초의 규칙 상태(0.1초마다). 죽으면 "어떻게 그었으면 살았을까"를 되짚는다
  let poseT = 9; // 지금 자세가 된 뒤 흐른 초
  let moved = 0; // 방금 움직였으면 0 보다 크다
  let stir = 0; // 시작 전에 움직인 시간
  let gust = 0; // 손을 휘둘러 인 바람 0..1
  let far = false; // 겨누는 동안 바깥 소리를 작게 줄여 두었는가
  let bakeT = 0; // 그림 재료를 마지막으로 구운 뒤 흐른 초

  const pan = (x) => clamp((x / s.w) * 2 - 1, -1, 1) * 0.75;
  function pose(name) {
    hero.pose = name;
    hero.blade = null;
    poseT = 0;
  }

  // ---- 새 판 -------------------------------------------------------------------
  function reset({ first, seed }) {
    if (!first) stage.peel(); // 다 그린 종이를 휙 걷어 낸다
    s = v.s = create(seed, { w: stage.w, h: stage.h, wait: first });
    s.ready = first;
    stage.clear();
    fx.clear();
    marks.clear();
    aim.ids.clear();
    ring = [];
    stir = moved = 0;
    poseT = 9;
    tap.guard = first ? 0 : TAP_GUARD;
    Object.assign(u, { down: false, go: false, drop: false });
    Object.assign(v, { cuts: [], wet: [], slams: [], trail: [], fin: null, shown: 0, focus: 0 });
    Object.assign(aim, { n: 0, last: null });
    Object.assign(hero, { x: s.x, y: s.y, face: s.face, pose: "stand", lean: 0, blade: null, bare: false });
    for (const q of [sq, hatY, hatR, zoom]) q.set(0);
    for (const q of [v.hud, aim.pop]) q.set(1);
    const [nx, ny] = neckOf(hero);
    v.long.place(nx, ny, -s.face);
    v.short.place(nx, ny, -s.face);
    // 방향키의 겨눔점은 졸고 있는 한 줄의 끝에서 시작하고, 카메라는 검객과 그 한 줄을 한가운데에 둔다
    const row = s.foes.at(-1), W = s.w / 2 / CLOSE, H = s.h / 2 / CLOSE;
    Object.assign(key, { x: row.x, y: row.y, vx: 0, vy: 0 });
    cam.near = true;
    cam.z = CLOSE;
    cam.x = clamp((s.x + row.x) / 2, W, s.w - W);
    cam.y = clamp((s.y + row.y) / 2 + 4, H, s.h - H);
    loops = {
      wind: snd.loop("pink", { g: 0.03, f: 500, type: "bandpass", q: 0.6 }),
      hold: snd.loop("brown", { g: 0, f: 160 }),
    };
    snd.seq(tempo, drumbeat);
    if (!first) snd.play("flip", { g: 0.5, ...TOP });
  }

  // ---- 입력: 이벤트가 온 그 순간 규칙과 소리와 자세가 함께 움직인다 ----------------------
  const toField = (x, y) => [(x / stage.U - s.w / 2) / cam.z + cam.x, (y / stage.U - s.h / 2) / cam.z + cam.y];
  const toStage = (x, y) => [((x - cam.x) * cam.z + s.w / 2) * stage.U, ((y - cam.y) * cam.z + s.h / 2) * stage.U];
  const point = () => (input.kind === "key" ? [key.x, key.y] : toField(input.x, input.y));
  function act(down) {
    [u.x, u.y] = point();
    u.down = down;
    step(s, u, 0);
    drain(s, on);
    u.drop = false;
  }
  function press() {
    if (s.over) return;
    if (input.kind === "key" && hypot(key.x - s.x, key.y - s.y) < 8) {
      key.x = s.x + s.face * 24; // 겨눔점이 발밑이면 앞을 겨눈다
      key.y = s.y;
    }
    tap.x = input.x;
    tap.y = input.y;
    act(true);
  }
  function release() {
    if (s.over) return;
    if (tap.guard > 0 && hypot(input.x - tap.x, input.y - tap.y) < 12) {
      u.drop = true;
      dive(false);
    }
    act(false);
  }
  function move() {
    const [x, y] = toField(input.x, input.y), dx = x - (move.x ?? x), dy = y - (move.y ?? y), d = hypot(dx, dy);
    move.x = x;
    move.y = y;
    if (d < 0.15) return;
    moved = 0.12;
    gust = Math.min(1, gust + d * 0.012);
    for (const q of [v.long, v.short]) q.blow(x, y, dx * 9, dy * 9, 14); // 스치는 바람에 목도리가 날린다
    if (input.kind !== "mouse" || s.aim) return;
    v.trail.push({ x, y, t: v.time });
    if (v.trail.length > 40) v.trail.shift();
  }
  /** 방향키: 겨눔점이 미끄러지고, 놓아두면 검객 앞으로 돌아온다(판이 시작되기 전에는 첫 줄을 겨눈 채로). */
  function keys(dt) {
    v.tip = input.kind === "key" && !s.aim ? [key.x, key.y] : null;
    if (input.kind !== "key") return;
    const [ax, ay] = input.axis(), held = ax || ay;
    key.vx = damp(key.vx, ax * KEY_SPEED, 14, dt);
    key.vy = damp(key.vy, ay * KEY_SPEED, 14, dt);
    key.x = clamp(key.x + key.vx * dt, 3, s.w - 3);
    key.y = clamp(key.y + key.vy * dt, 3, s.h - 3);
    if (held) moved = 0.12;
    else if (!s.aim && s.on) {
      key.x = damp(key.x, s.x + s.face * 26, 1.5, dt);
      key.y = damp(key.y, s.y, 1.5, dt);
    }
  }

  // ---- 사건 --------------------------------------------------------------------
  const acts = {
    start: () => kit.started(),
    press: onPress,
    slash: onSlash,
    whiff: onWhiff,
    raise: onRaise,
    swing: onSwing,
    dead: onDead,
  };
  const on = (e) => acts[e.t]?.(e);

  /** 겨누면 바깥은 물속처럼 먹먹해지고 겨눔과 획의 소리(TOP)만 또렷하다. 거두면 돌아온다. */
  function dive(on) {
    far = false;
    snd.hush(0, 0.02, 1);
    snd.muffle(on ? FAR.f : 0, on ? 0.07 : 0.02);
  }
  /** 누름: 바깥이 먹먹해지고, 숨이 거꾸로 빨려 들고, 몸을 낮춰 칼자루를 쥔다. */
  function onPress() {
    // 연출은 플레이어를 기다리게 하지 않는다
    for (const c of v.cuts) c.rush = true;
    for (const q of v.slams) q.life = Math.min(q.life, q.t + 0.22);
    zoom.t = 0;
    aim.n = 0;
    aim.ids.clear();
    pose("crouch");
    sq.kick(-5.5);
    hatY.kick(16);
    hatR.kick(-1.2);
    dive(true);
    snd.play("breath", { g: 0.17, ...TOP });
    snd.play("grip", { g: 0.22, ...TOP });
  }
  /** 놓은 바로 그 순간: 검객은 이미 저쪽 끝에 낮게 앉아 있다. */
  function land(e, a) {
    const from = neckOf({ ...hero, x: e.x0, y: e.y0 });
    Object.assign(hero, { x: s.x, y: s.y, face: s.face });
    pose("land");
    hero.blade = a;
    sq.x = -0.34;
    sq.v = 0;
    hatY.kick(-22);
    hatR.kick(-5 * s.face);
    const to = neckOf(hero), force = (1.5 + hypot(e.x1 - e.x0, e.y1 - e.y0) * 0.034) * stage.U;
    v.long.whip(...from, ...to);
    v.short.whip(...from, ...to);
    shake.kick(Math.cos(a) * force, Math.sin(a) * force);
    spray(fx, 9, e.x0, e.y0 + 1, a + Math.PI, 12, 50); // 떠난 자리
    spray(fx, 14, e.x1, e.y1 + 3, a, 20, 95); // 내려선 자리
  }
  function onSlash(e) {
    const late = v.cuts.length ? HUSH_LATE : 0;
    for (const c of v.cuts) finish(c);
    douse(fx);
    const n = e.n, a = angleOf(e), big = clamp(n / 7);
    const foes = e.cut.map((c) => ({ ...c, face: marks.get(c.id)?.face ?? 1, tilt: R(-0.3, 0.3) }));
    for (const c of e.cut) marks.delete(c.id);
    land(e, a);
    v.wet.push(stage.stroke(e.x0, e.y0, e.x1, e.y1, s.cuts));
    const [tx, ty] = seat(s, cam, e, a, slamSize(n) / cam.z, v.slams);
    v.cuts.push({
      n, a, foes, no: s.cuts, gain: e.gain,
      tx, ty, // 글씨 자리
      t: 0, // 벤 뒤 흐른 초
      wait: s.stop, // 정적의 길이
      hushAt: s.stop > HUSH_MIN ? late : Infinity, // 획 소리만 남기고 온 세상의 소리가 끊기는 때
      i: 0, // 지금까지 터진 수
      next: 0, // 다음 놈이 터질 때까지
      pulse: 0, // 방금 터진 뒤 흐른 초
      flip: n >= INVERT_N && !kit.calm, // 흑백을 뒤집는가
      rush: false, // 다음 획을 겨누기 시작했다. 서둘러 터뜨린다
      hushed: false, clicked: false, sheathed: false, done: false, // 어디까지 왔나: 정적 → 칼집 소리 → 착 → 다 터짐
    });
    zoom.px = lerp(e.x0, e.x1, 0.6);
    zoom.py = lerp(e.y0, e.y1, 0.6);
    zoom.t = clamp((n - 2) / 9) * 0.12; // 정적 동안 숨죽이고 다가간다
    snd.muffle(0, 0.02); // 크기는 아직 되돌리지 않는다. 작아진 채로 정적에 들어가야 다음 폭발이 크다
    snd.play("whip", { g: 0.4 + big * 0.12, rate: 1.06 - big * 0.12, pan: pan((e.x0 + e.x1) / 2) * 0.5, ...TOP });
    snd.play("tear", { g: 0.26 + big * 0.1, ...TOP });
    if (n >= 2) kit.buzz(8);
    // 내려치려던 칼을 받아친 맑은 쇳소리
    if (e.cut.some((c) => c.st === "raise")) snd.play("raise", { g: 0.3, rate: 1.5, pan: pan(e.x0) * 0.5, ...TOP });
  }
  /** 헛침. free 는 벨 것이 없던 빈 종이에 그은 것(비틀거리지 않는다). */
  function onWhiff(e) {
    for (const c of v.cuts) finish(c);
    land(e, angleOf(e));
    v.wet.push(stage.stroke(e.x0, e.y0, e.x1, e.y1, s.cuts));
    dive(false);
    snd.play("whip", { g: e.free ? 0.5 : 0.3, rate: 1.1, ...TOP });
    snd.play("tear", { g: e.free ? 0.3 : 0.12, ...TOP });
    if (e.free) return;
    snd.play("whiff", { g: 0.6, t: 0.05 });
    // 빈틈을 본 놈들이 우르르 달려든다
    const near = s.foes.filter((f) => f.in && hypot(f.x - s.x, f.y - s.y) < RULE.POUNCE).length;
    for (let i = 0; near && i < 6; i++) {
      snd.play("duk", { g: (0.1 + i * 0.03) * (0.6 + clamp(near / 12)), t: 0.1 + i * 0.06, rate: 0.9 + i * 0.05, det: 0.05 });
    }
  }
  /** 칼을 들었다: 주홍 번쩍과 챙. */
  function onRaise(e) {
    const m = v.look(e), { dx, dy } = cock(e, m), off = e.x - m.face * dx * 1.6; // off: 검객 반대쪽으로 젖혔을 때 칼끝
    m.total = e.sec;
    m.side = off > 1 && off < s.w - 1 ? -m.face : m.face; // 화면 밖으로 나갈 것 같으면 이쪽으로
    snd.play("raise", { g: 0.42, pan: pan(e.x), det: 0.06, gap: 0.05, send: 0.15 });
    flash(fx, e.x + m.side * dx, Math.max(5, e.y + dy));
  }
  function onSwing(e) {
    v.look(e).hit = 0;
    snd.play("swing", { g: 0.3, pan: pan(e.x), det: 0.1 });
  }

  // ---- 벤 뒤: 정적 → 착 → 하나씩 터짐 → 쾅 ----------------------------------------------
  function cutsStep(dt) {
    for (const c of v.cuts) cutStep(c, dt);
    v.cuts = v.cuts.filter((c) => !c.done);
    for (const q of v.wet) {
      q.t += dt;
      if (!v.cuts.length && q.t > 0.2) q.dry += dt / DRY[q.kind]; // 다 터진 뒤에 함께 마른다
      if (q.dry >= 1) stage.keep(q);
    }
    v.wet = v.wet.filter((q) => !q.kept);
  }
  function cutStep(c, dt) {
    c.t += dt;
    c.pulse += dt;
    const left = c.wait - c.t; // 정적이 남은 시간
    if (!c.sheathed && !c.hushed && c.t > c.hushAt) {
      c.hushed = true;
      snd.hush(Math.max(0.02, left), 0.02, 0);
    }
    if (!c.clicked && !c.rush && left <= CLICK) {
      c.clicked = true;
      snd.play("sheath", { g: 0.7, ...TOP });
    }
    if (!c.sheathed && (s.stop <= 0 || c.rush)) sheathe(c);
    if (!c.sheathed) return;
    c.next -= dt;
    while (c.next <= 0 && !c.done) {
      burst(c);
      const last = c.n >= 4 && c.i === c.n - 1;
      c.next += c.rush ? RUSH : RULE.POP * (last ? LAST_BEAT : 1);
    }
  }
  /** 착: 칼이 칼집에 닿는 순간 정적이 끝난다. */
  function sheathe(c) {
    if (!c.clicked) snd.play("sheath", { g: 0.7, from: CLICK - 0.005, ...TOP });
    c.sheathed = true;
    c.next = c.rush ? 0 : AFTER_CLICK;
    zoom.t = 0;
    snd.hush(0.001, 0.02, 0.9);
    if (!s.aim && !s.over) {
      pose("sheathe");
      sq.kick(3.2);
      hatY.kick(9);
    }
    if (c.n >= 3) for (const f of s.foes) v.look(f).fear = clamp(0.5 + c.n * 0.07); // 살아남은 놈들이 움찔 놀라 눈이 커진다
  }
  /** 다음 놈 하나가 터진다. 뒤로 갈수록 음이 오르고 얼룩이 커진다. */
  function burst(c) {
    const i = c.i++, f = c.foes[i], last = c.i >= c.n, loud = last && c.n > 1;
    const size = loud ? 1.7 + Math.min(c.n, 12) * 0.09 : 1.05 + Math.min(i, 10) * 0.05;
    const push = (last ? 2 + c.n * 0.3 : 0.8) * stage.U;
    c.pulse = 0;
    v.wet.push(stage.splat(f.x, f.y, c.a + R(-0.4, 0.4), size, c.no, R() < 0.5 ? -1 : 1));
    shake.add(0.1 + (last ? 0.16 + c.n * 0.025 : 0));
    shake.kick(Math.cos(c.a) * push, Math.sin(c.a) * push);
    pop(fx, f, c.a, last, c.n, stage.cast.blade);
    gaya(snd, i, { g: 0.5 + Math.min(i, 8) * 0.03, pan: pan(f.x) * 0.7, send: 0.22 });
    snd.play("pop" + (i % 3), { g: 0.5, rate: 0.94 + i * 0.03, det: 0.06, pan: pan(f.x) * 0.7 });
    if (loud) {
      const g = 0.62 + clamp(c.n / 8) * 0.6, rate = 1.12 - clamp(c.n / 12) * 0.28;
      snd.play("burst", { g, rate, det: 0.04, pan: pan(f.x) * 0.4, send: 0.18 });
    }
    if (last) slam(c);
  }
  /** 마침표: 붓글씨가 쾅 찍힌다. 많이 벨수록 크고 무겁다. */
  function slam(c) {
    const { n } = c, k = clamp((n - 1) / 11);
    c.done = true;
    v.hud.kick(5 + n);
    for (const q of v.slams) q.life = Math.min(q.life, q.t + 0.22); // 앞 글씨는 자리를 비킨다
    v.slams.push({
      n, gain: c.gain, x: c.tx, y: c.ty, size: slamSize(n), rot: R(-0.07, 0.02), t: 0, life: 0.5 + k * 0.65,
    });
    if (n >= 3) {
      snd.play("drum", { g: 0.45 + k * 0.5, rate: 1.12 - k * 0.24, send: 0.16 });
      shake.punch(0.02 + k * 0.05);
    } else snd.play("tock", { g: 0.3 });
    if (n >= 6) snd.play("jing", { g: 0.16 + k * 0.26, send: 0.3 });
    if (n >= 4) kit.buzz(n >= 7 ? [20, 30, 45] : 25);
  }
  /** 다음 획이 벌써 그어졌거나 판이 끝났다: 남은 것을 한꺼번에 터뜨린다. */
  function finish(c) {
    if (!c.sheathed) sheathe(c);
    while (!c.done) burst(c);
  }

  // ---- 겨누기: 선에 걸릴 때마다 가야금이 한 음씩 올라간다 ------------------------------------
  function aimStep(dt) {
    const aiming = s.aim && !s.over;
    const spent = clamp((s.hold - s.focus) / RULE.FOCUS_OUT); // 집중이 바닥난 정도
    v.focus = damp(v.focus, aiming && s.trip <= 0 ? 1 - 0.65 * spent : 0, aiming ? 16 : 22, dt);
    aim.pop.step(dt);
    if (!aiming) {
      aim.n = 0;
      aim.ids.clear();
      loops.hold.g(0, 0.05);
      return;
    }
    // 앞 획의 "쾅"이 다 울린 뒤에야 바깥을 멀리 보낸다. 서둘러 겨눠도 대박의 소리를 빼앗기지 않게
    if (!far && !v.cuts.length && v.slams.every((q) => q.t > FAR.wait)) {
      far = true;
      snd.hush(99, 0.02, FAR.g);
    }
    aim.last = { x0: s.x, y0: s.y, x1: s.ax, y1: s.ay };
    const hit = lineup(s.foes, s.x, s.y, s.ax, s.ay), n = hit.length;
    const note = { ...TOP, dry: true, pan: pan(s.ax) * 0.4 };
    for (let i = aim.n; i < n; i++) {
      gaya(snd, i, { ...note, g: 0.26 + Math.min(i, 9) * 0.022, t: (i - aim.n) * 0.028 });
      aim.pop.kick(5 + i * 0.5);
    }
    if (n < aim.n) gaya(snd, n, { ...note, g: 0.1 });
    if (n > aim.n && n >= 4) kit.buzz(5);
    aim.n = n;
    aim.ids = new Set(hit.map((q) => q.f.id));
    // 집중이 바닥나면 웅 하고 차오른다
    loops.hold.g(0.05 + 0.13 * spent, 0.1);
    loops.hold.f(140 + 500 * spent, 0.1);
  }

  // ---- 검객 몸놀림. world = 세상의 빠르기로 흐른 시간 ---------------------------------------
  function heroStep(dt, world) {
    const h = hero, dead = v.fin?.hat, [px, py] = point();
    poseT += dt;
    h.x = dead ? clamp(s.x, 11, s.w - 11) : s.x; // 쓰러진 몸은 화면 밖으로 잘리지 않게
    h.y = s.y;
    if (!s.over) {
      posture();
      if (!s.aim && h.pose === "stand" && input.seen && Math.abs(px - s.x) > 3) s.face = px > s.x ? 1 : -1; // 손끝을 바라본다
      h.face = s.face;
    }
    const idle = h.pose === "stand", breath = Math.sin(v.time * 2.6);
    const glance = idle ? clamp((py - s.y) / 60, -1, 1) * 0.16 : 0; // 손끝을 따라 고개를 든다
    const tilt = s.aim ? Math.atan2(s.ay - s.y, Math.abs(s.ax - s.x) || 0.01) : 0; // 겨눈 쪽으로 몸을 기울인다
    hatR.t = glance;
    for (const q of [sq, hatY, hatR]) q.step(dt);
    h.lean = damp(h.lean, clamp(tilt, -1.1, 1.1) * 0.16, 18, dt);
    h.sq = sq.x + (idle ? breath * 0.014 : s.aim ? Math.sin(v.time * 21) * 0.006 : 0);
    h.hatY = hatY.x * 0.1 + (idle ? Math.sin(v.time * 2.6 - 0.5) * 0.09 : 0);
    h.hatR = hatR.x * 0.1 + glance;
    // 목도리: 평소엔 등 뒤로 흩날리고, 끝나면 땅에 꽂힌 칼에서 거세게 나부낀다
    const [nx, ny] = neckOf(h), wave = noise1(v.time * 0.5, 3);
    const wind = h.face * (dead ? 115 + 40 * wave : -38 - 22 * wave);
    v.long.step(world, nx, ny, wind, s.over ? -2 : -12);
    v.short.step(world, nx, ny + 0.3, wind * 0.8, 4);
  }
  /** 지금 하는 일에 맞는 자세로 잇는다. */
  function posture() {
    const p = hero.pose, busy = v.cuts.length > 0;
    if (s.aim) {
      if (p !== "crouch" && s.trip <= 0) pose("crouch");
    } else if (s.trip > 0 && !busy) {
      if (p === "trip" || poseT <= 0.07) return;
      pose("trip");
      hatR.kick(-7);
      sq.kick(4);
    } else {
      const rested = !busy && ((p === "land" && poseT > 0.32) || (p === "sheathe" && poseT > 0.42));
      if (!rested && p !== "trip" && p !== "crouch") return;
      pose("stand");
      sq.kick(2.2);
      hatY.kick(-5);
    }
  }

  // ---- 도깨비 화면 상태
  function foesStep(dt, world) {
    const [px, py] = point(), { fin } = v;
    for (const f of s.foes) {
      const m = v.look(f), nap = f.st === "nap", speed = hypot(f.vx, f.vy);
      const dx = (nap ? px : s.x) - f.x, dy = (nap ? py : s.y) - f.y, d = hypot(dx, dy) || 1; // 졸던 놈은 손끝을, 나머지는 검객을 본다
      const marked = fin ? fin.ids.has(f.id) && fin.t > 0.5 : aim.ids.has(f.id);
      if (Math.abs(s.x - f.x) > 1.5) m.face = s.x > f.x ? 1 : -1;
      m.ph += world * (3 + speed * 0.42);
      m.hop = damp(m.hop, f.st === "walk" ? 0.5 + clamp(speed / 45) * 1.7 : 0, 12, world);
      m.hit += world;
      m.mark = damp(m.mark, marked ? 1 : 0, 26, dt);
      m.ex = damp(m.ex, dx / d, 12, dt);
      m.ey = damp(m.ey, dy / d, 12, dt);
      m.fear = damp(m.fear, 0, 1.9, dt);
      m.glee = damp(m.glee, s.trip > 0 && f.in && d < RULE.POUNCE && !fin ? 1 : 0, 14, dt);
      m.peek = damp(m.peek, nap && input.seen && d < 10 ? 1 : 0, 9, dt); // 졸다가 손끝이 다가오면 실눈을 뜬다
    }
    if (marks.size > s.foes.length + 30) {
      const live = new Set(s.foes.map((f) => f.id));
      for (const id of marks.keys()) if (!live.has(id)) marks.delete(id);
    }
  }

  // ---- 배경 장단: 적이 많을수록 빠르고 세다
  const crowd = () => clamp(s.foes.filter((f) => f.in).length / 28);
  const tempo = () => lerp(0.34, 0.17, crowd());
  function drumbeat(i, t) {
    if (v.fin || s.ready) return;
    const k = crowd(), at = i % 8, o = { t, bus: "amb" };
    if (at === 0 || at === 3 || at === 6) snd.play("buk", { g: (at ? 0.12 : 0.2) + 0.16 * k, det: 0.04, ...o });
    else if (k > 0.2 && at !== 1 && at !== 4) snd.play("duk", { g: 0.05 + 0.09 * k, det: 0.08, ...o });
  }

  // ---- 죽음 --------------------------------------------------------------------
  function onDead(e) {
    for (const c of v.cuts) finish(c);
    stage.makeRed();
    // 많이 벨 수 있었다면 그 획을, 아니면 살 수 있었던 한 획을 보여 준다
    const many = s.miss.n >= 3;
    const show = many ? s.miss : wayOut([...ring].reverse().find((q) => q.t <= s.t - 0.38) ?? ring[0]);
    v.fin = {
      t: 0, x: e.x, y: e.y,
      a: Math.atan2(e.y - e.fy, e.x - e.fx) + 0.35, // 주홍 한 줄의 각도
      show, // 그었어야 할 획
      ids: new Set(many ? s.miss.ids : []), // 그 획에 걸렸을 놈들
      hat: null, cut: false, stamped: false, stampAt: END.stamp,
      ...framing(s, e, show),
    };
    stage.painting(v.wet, s.best?.i, v.fin);
    v.wet = [];
    cam.near = false;
    zoom.px = e.x;
    zoom.py = e.y;
    zoom.t = 0.2;
    zoom.kick(3.2);
    // 칵. 그리고 모든 것이 멎는다
    snd.muffle(0, 0.01);
    loops.hold.g(0, 0.02);
    snd.hush(0.4, 0.3, 0);
    snd.play("bite", { g: 0.4, ...TOP });
    kit.end({
      value: s.value,
      score: comma(s.value),
      unit: "",
      line: many ? `이렇게 그었으면 ${s.miss.n}명` : show ? "한 획이면 살았다" : "",
      sub: s.best ? `최고의 한 획 ${s.best.n}명` : "",
      place: v.fin.place,
      delay: END.result,
      shade: mist(v.fin.place),
    });
  }
  function finStep(dt) {
    const f = v.fin;
    if (!f) return;
    f.t += dt;
    if (f.t > END.cut && !f.cut) {
      // 온 화면을 가르는 한 줄
      f.cut = true;
      f.cutAt = f.t;
      snd.play("death", { g: 1.05, ...TOP });
      shake.kick(Math.cos(f.a) * stage.U * 9, Math.sin(f.a) * stage.U * 9);
      shake.add(0.4);
      kit.buzz([60, 40, 90]);
    }
    if (f.t > END.hat && !f.hat) fall(f);
    if (f.hat) {
      hatStep(f.hat, f.y + FEET - 0.5, dt);
      standBack(dt);
    }
    if (f.t > END.hat + 0.1) {
      zoom.t = 0;
      stage.makeSeal();
    }
    if (f.t > END.stamp && !f.stamped) {
      f.stamped = true;
      snd.play("stamp", { g: 0.95, ...TOP });
      shake.add(0.35);
    }
  }
  /** 쓰러진다: 삿갓이 날아가고 먹이 터져 나온다. */
  function fall(f) {
    const way = hero.x < s.w / 2 ? 1 : -1;
    f.hat = { x: hero.x, y: hero.y - 4, vx: way * 42, vy: -92, r: 0, vr: way * 17 };
    hero.bare = true;
    hero.face = way;
    pose("dead");
    sq.x = -0.4;
    loops.wind.g(0.16, 0.3);
    loops.wind.f(900, 0.4);
    snd.play("hatfly", { g: 0.4 });
    bleed(fx, f.x, f.y, f.a);
  }
  /** 둘러쌌던 놈들이 주춤 물러나 쓰러진 검객이 보인다(판이 끝났으니 자리를 옮겨도 규칙에는 영향이 없다). */
  function standBack(dt) {
    for (const q of s.foes) {
      const dx = q.x - hero.x, dy = q.y - hero.y || 0.1, d = hypot(dx, dy);
      if (d >= 11) continue;
      const k = damp(d, 11, 11, dt) / d;
      q.x = hero.x + dx * k;
      q.y = hero.y + dy * k;
    }
  }
  /** 삿갓: 빙글빙글 날아올랐다가 바닥에 튀고 눕는다. */
  function hatStep(h, floor, dt) {
    h.vy += 225 * dt;
    h.vx *= Math.exp(-0.9 * dt);
    h.x = clamp(h.x + h.vx * dt, 7, s.w - 7);
    h.y = Math.max(6, h.y + h.vy * dt);
    h.r += h.vr * dt;
    if (h.y < floor || h.vy < 0) return;
    h.y = floor;
    if (h.vy > 24) {
      h.vy *= -0.32;
      h.vr *= 0.5;
    } else {
      h.vy = h.vx = h.vr = 0;
      h.r = damp(h.r, Math.round(h.r / TAU) * TAU, 12, dt);
    }
  }

  // ---- 카메라: 바짝 다가간 첫 장면에서 물러나 경기장 전체를 보여 준다 ---------------------------
  function camStep(dt) {
    const opened = s.cuts > 0 && !v.cuts.length && s.stop <= 0; // 첫 획이 다 터졌다
    if (cam.near && s.on && (opened || s.age > CLOSE_MAX)) cam.near = false;
    if (cam.near || cam.z === 1) return;
    cam.z = damp(cam.z, 1, PULL, dt);
    if (cam.z < 1.002) cam.z = 1;
    const W = s.w / 2 / cam.z, H = s.h / 2 / cam.z; // 화면이 경기장 밖을 비추지 않게. 배율이 1이 되면 저절로 한가운데
    cam.x = clamp(damp(cam.x, s.w / 2, PULL * 1.2, dt), W, s.w - W);
    cam.y = clamp(damp(cam.y, s.h / 2, PULL * 1.2, dt), H, s.h - H);
  }

  // ---- 매 프레임 -----------------------------------------------------------------
  function frame(dt) {
    v.time += dt;
    keys(dt);
    bake(dt);
    gust = damp(gust, 0, 5, dt);
    tap.guard = Math.max(0, tap.guard - dt);
    moved = Math.max(0, moved - dt);
    if (!v.fin) {
      // 손을 휘두르면 바람이 인다
      loops.wind.g(0.03 + 0.1 * gust, 0.05);
      loops.wind.f(480 + 1100 * gust, 0.05);
      rules(dt);
    }
    const world = v.fin ? (v.fin.t < END.hat ? 0 : dt) : dt * s.flow; // 세상에 흐른 시간: 정적 동안 0
    cutsStep(dt);
    aimStep(dt);
    foesStep(dt, world);
    heroStep(dt, world);
    finStep(dt);
    camStep(dt);
    fx.step(v.cuts[0]?.sheathed || v.slams.length ? Math.max(world, dt * 0.6) : world); // 터지는 동안은 세상이 느려도 시원하게 튄다
    for (const q of [shake, zoom, v.hud, stage]) q.step(dt);
    for (const q of v.slams) q.t += dt;
    v.slams = v.slams.filter((q) => q.t < q.life);
    while (v.trail[0]?.t < v.time - 0.3) v.trail.shift();
    // 점수는 쾅 찍힌 뒤에 오른다
    const due = s.value - v.cuts.reduce((sum, c) => sum + c.gain, 0);
    v.shown = due - v.shown < 1 ? due : damp(v.shown, due, 16, dt);
    if (kit.blind) return;
    const was = stage.flip;
    stage.draw(v);
    if (stage.flip !== was) kit.tone(stage.flip ? NIGHT : DAY); // 위쪽 막대까지 온 화면이 함께 뒤집힌다
  }
  /** 규칙을 dt 만큼 흘리고 일어난 일을 받는다. */
  function rules(dt) {
    if (s.on) s.ready = false;
    else if (moved > 0 && (stir += dt) > WAKE) u.go = true;
    if (Math.floor(s.t * 10) !== Math.floor((s.t + dt) * 10)) {
      ring.push(structuredClone({ ...s, ev: [], past: [] }));
      if (ring.length > 7) ring.shift();
    }
    [u.x, u.y] = point();
    advance(step, s, u, dt);
    drain(s, on);
    u.go = false;
  }
  /** 남은 그림 재료는 멈춘 틈에 굽는다. 멈춤이 없으면 0.2초에 하나씩. */
  function bake(dt) {
    bakeT += dt;
    if (s.on && s.stop <= 0 && bakeT <= 0.2) return;
    bakeT = 0;
    stage.work();
  }
  /** 창 크기가 바뀌면 경기장 모양도 바뀐다. 모든 것의 자리를 비율대로 옮긴다. */
  function resize() {
    stage.fit();
    if (!s) return;
    const kx = stage.w / s.w, ky = stage.h / s.h, f = v.fin;
    if (kx === 1 && ky === 1) return;
    s.w = stage.w;
    s.h = stage.h;
    const cut = v.cuts.flatMap((c) => c.foes), end = f ? [f, f.hat, f.show] : [];
    for (const o of [s, s.best, cam, key, ...s.foes, ...v.cuts, ...cut, ...v.slams, ...v.wet, ...stage.kept, ...end]) {
      if (!o) continue;
      for (const n of ["x", "x0", "x1", "ax", "sx", "tx"]) if (n in o) o[n] *= kx;
      for (const n of ["y", "y0", "y1", "ay", "sy", "ty", "oy"]) if (n in o) o[n] *= ky;
    }
    s.x = clamp(s.x, RULE.EDGE, s.w - RULE.EDGE);
    s.y = clamp(s.y, RULE.TOP, s.h - RULE.EDGE);
    stage.reprint();
  }

  stage.fit();
  return {
    reset, frame, press, release, move, resize,
    destroy() {},
    sim: () => s,
    /** 시험용: 봇의 입력을 진짜 입력 경로로. */
    drive(q) {
      const [x, y] = toStage(q.x, q.y);
      input.fake({ x, y, down: q.down });
    },
  };
}

export default { sounds, mount };
