// 물숨의 장면. 입력이 온 그 순간 몸짓·물방울·소리로 답하고, 규칙(sim)의 사건을 그림과 소리로 키운다.
// 규칙 sim · 자리 camera · 해녀 diver · 바닷속 reef · 물 밖 shore · 물빛 sea · 입자 juice · 숫자 hud · 소리 ear
import {
  advance,
  drain,
  clamp,
  lerp,
  damp,
  inv,
  ease,
  comma,
  angDiff,
  R,
  TAU,
  Clock,
  Shake,
  Flash,
  Spring,
} from "../../core/kit.js";
import { RULE, create, len, step } from "./sim.js";
import { almost } from "./almost.js";
import { Camera } from "./camera.js";
import { Sea, TOP } from "./sea.js";
import { Reef, Lamps } from "./reef.js";
import { Shore } from "./shore.js";
import { Diver } from "./diver.js";
import { Juice, Drift } from "./juice.js";
import { Ring, Tally, bakeDigits, iris, payout } from "./hud.js";
import { FONT } from "./digits.js";
import { Ear } from "./ear.js";
import { put } from "./paint.js";
import sounds from "./sounds.js";

const FULL_PUSH = 120,
  DEAD = 8; // 포인터가 이만큼(px) 떨어지면 힘껏, 이보다 가까우면 쉰다
const STROKE = 0.36; // 톡 두드리기만 해도 발차기 한 번(초)은 끝까지 찬다. 이보다 오래 누르다 떼면 바로 미끄러진다
const HEADLONG = 0.9; // "한 판 더" 뒤에는 손을 다시 대지 않아도 이만큼(초)은 힘차게 내려간다
const FLOAT = -TOP - 0.21; // 물에 떠 쉴 때 몸 한가운데의 높이(m): 가슴이 수면 아래로 0.21m 잠긴다
const UNDER = 0.06; // 잠긴 뒤 떠오를 수 있는 가장 얕은 자리(m). 정수리가 수면 바로 밑이다
const ROAM = 2.4; // 물 위에서 놀 수 있는 폭: 테왁에서 양옆으로(m)
const BELOW = 0.5; // 포인터가 가슴보다 이만큼(m) 아래에 있으면 물속을 가리키는 것이다. 물 위를 가리키는 동안에는 물 위에서 논다
const WARM = 0.8, // 누르지 않아도 물속을 가리키며 이만큼(초) 움직이면 뛰어든다
  AGAIN = 0.12; // 빈손으로 나왔다가 다시 들어갈 때는 가리키기만 하면 된다
const HUSH = { out: 0.12, blackout: 0.34, drown: 0.5 }; // 큰 순간 직전에 세상이 숨을 멈추는 시간(초)
const RESULT = 0.9; // 끝나고 결과가 뜨기까지(초)
const CATCH = 0.55; // 솟구쳤다 떨어질 때 물이 몸을 받아 내고 남는 빠르기. 크면 깊이 빠져 오리발이 결과 글자를 스친다
const GLANCE = 0.7; // 눈금을 넘는 순간 수면을 돌아보는 시간(초)
const RISE = { from: 32, full: 6, rate: 60 }; // 오르막에서 함께 치솟는 물방울: 나타나는 깊이, 가장 많은 깊이(m), 그때 1초에 몇 개
const LEAK = { rate: 38, wide: 1.9, tall: 7, light: 0.75 }; // 화면 밖 물기둥에서 새어 드는 것: 1초에 물방울 몇 개, 빛의 너비와 높이(m), 세기
const NAMES = ["소라", "전복", "진주조개", "큰 진주"];
const COUNT = ["", "하나", "둘", "셋", "넷", "다섯"];

function mount(kit) {
  const { snd, input } = kit;
  // 두 겹의 캔버스: 껍데기가 준 것에는 모든 그림(투명한 2D), 그 뒤에 깐 작은 것에는 물(WebGL)
  const g = kit.canvas.getContext("2d"),
    back = document.createElement("canvas");
  back.setAttribute("aria-hidden", "true");
  kit.canvas.before(back);

  const cam = new Camera(),
    sea = new Sea(back),
    reef = new Reef(),
    shore = new Shore(),
    her = new Diver();
  const ring = new Ring(),
    tally = new Tally(),
    fx = new Juice(),
    drift = new Drift(),
    lamps = new Lamps(),
    ear = new Ear(snd);
  const clock = new Clock(),
    shake = new Shake(18),
    flash = new Flash();
  shake.calm = kit.calm ? 0.35 : 1;
  flash.calm = kit.calm ? 0.3 : 1;
  const font = `700 40px ${FONT}`,
    digits = "0123456789,×+";
  if (!document.fonts?.check(font, digits))
    document.fonts
      ?.load(font, digits)
      .then(() => bakeDigits(kit.dpr, true)) // 글꼴이 늦게 도착하면 숫자를 다시 굽는다
      .catch(() => {});

  let s; // 규칙의 상태
  let mode = "ready"; // ready(물 위에서 논다) → dive(본판) → out(살아 나옴) | gone(잠김)
  let t = 0; // 장면의 시간(느려지고 멈춘다)
  let hold = false; // 큰 순간 직전의 정적
  let cues = []; // 조금 뒤에 할 일들
  let last = null; // 끝난 뒤의 장면: 몸의 자리와 속도, 흐른 시간
  let loose = [],
    bell = null; // 흩어진 진주들, 마지막 숨방울
  let warm = 0,
    moved = -9,
    paddle = 0; // 물 위 놀이: 물속을 가리킨 시간, 마지막으로 움직인 때, 물장구 속도
  let port = 0,
    dives = 0,
    entry = { t: 0, up: 0 }; // 테왁을 띄운 자리(x), 뛰어든 횟수, 마지막으로 뛰어든 때와 그때 몸이 떠 있던 높이
  const tap = { at: -9, till: -9, x: 0, y: 0 }; // 손끝이 닿은 때, 그 발차기가 끝나는 때, 두드린 자리(px)
  const buoy = new Spring(0, 46, 6); // 솟구쳤다 가라앉으며 물에 뜨는 몸. 0 = 떠 쉬는 높이
  let kick = 0,
    froth = 0,
    glance = 0,
    swirl = 0,
    trail = 0,
    sigh = 0; // 발차기 횟수, 함께 치솟는 물방울의 몫, 수면을 돌아보는 남은 시간, 꺾는 소리·물방울·날숨 사이의 간격
  const mood = {}; // 서서히 변하는 분위기(0..1)
  // 담는 빛, 물숨의 어둠, 위험, 환해지는 수면, 구원의 물기둥, 그 물기둥이 화면 밖 어느 쪽인가(-1 왼쪽 … 1 오른쪽, 보이면 0)
  const calmMood = () => Object.assign(mood, { flare: 0, dark: 0, danger: 0, lit: 0, beg: 0, exit: 0 });
  const later = (sec, fn) => cues.push({ sec, fn });

  // ---------------- 크기, 입력, 새 판
  function resize() {
    const { W, H, dpr } = kit;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    cam.resize(W, H);
    sea.resize(W, H);
    shore.bake(W, H, cam.base, dpr);
    reef.bake(cam.base * dpr);
    fx.art = reef.art;
    bakeDigits(dpr);
    if (!s || kit.blind) return;
    look(0);
    draw(); // 껍데기는 한 프레임을 그린 뒤에 해상도를 바꾼다. 다시 그리지 않으면 지워진 화면이 한 번 번쩍인다
  }
  /** 입력 → 가고 싶은 방향과 힘. 방향키가 먼저, 그다음 포인터(터치는 누르는 동안만) */
  function steer() {
    let [x, y] = input.axis(),
      thrust = x || y ? 1 : 0;
    const tapped = input.kind === "touch" && !input.down && t < tap.till;
    if (!thrust && input.kind !== "key" && (input.kind === "touch" ? input.down || tapped : input.seen)) {
      const p = tapped ? tap : input;
      x = p.x - cam.X(s.x);
      y = p.y - cam.Y(s.y);
      thrust = clamp((len(x, y) - DEAD) / (FULL_PUSH - DEAD));
    }
    const lean = Math.abs(x) / (Math.abs(y) * 0.2 + 1e-6);
    if (lean < 1) x *= lean * lean; // 곧장 위아래로 가려는 손은 조금 도와준다
    return { x, y, thrust };
  }
  function reset({ first, seed }) {
    s = create(seed);
    mode = "ready";
    hold = false;
    cues = [];
    loose = [];
    last = bell = null;
    warm = paddle = port = dives = kick = froth = glance = swirl = trail = sigh = 0;
    moved = tap.at = tap.till = -9;
    buoy.set(0);
    if (first) t = 0;
    calmMood();
    clock.reset();
    shake.t = 0;
    for (const k of [shake.kx, shake.ky, shake.pz]) k.set(0);
    flash.a = 0;
    sea.land = s.r % 500;
    reef.reset(s);
    shore.calm();
    shore.flock(0);
    shore.tewak.x = 0.75;
    her.reset(s.x, -FLOAT);
    ring.reset();
    tally.reset();
    fx.clear();
    cam.reset();
    look(0);
    shore.frame(0, cam.hw);
    ear.start(false);
    if (first) return;
    Object.assign(tap, { x: kit.W / 2, y: kit.H * 2, till: t + HEADLONG });
    plunge();
  }
  /** 자맥질: 여기서 숨이 흐르기 시작한다. */
  function plunge() {
    if (mode !== "ready") return;
    kit.started();
    mode = "dive";
    dives++;
    entry = { t: s.t, up: her.y - s.y };
    s.vx = steer().x > 0 ? 0.8 : -0.8;
    snd.play("dive", { g: 0.85, bus: "top", send: 0.25 });
    kit.buzz(18);
    shore.push(s.x, 4.5, 0.5);
    shore.tewak.dip.kick(7);
    shore.tewak.tilt.kick(5);
    fx.splash(s.x, 0.42, false);
    fx.gush(s.x, 4.4, 0.75, 0.55);
    fx.crown(s.x, 10, 6.4, 1);
    fx.bubbles(s.x, 0.5, 34, { r: 0.4, vy: 3.4, v: 2.2, spread: 0.25, z: 1.25 });
    shake.kick(0, 9);
    shake.punch(0.05);
  }

  // ---------------- 사건. 크기에 비례해 자세·입자·카메라·소리·멈춤이 함께 커진다
  const on = {
    reach() {
      snd.play("bub", { g: 0.12, rate: 1.2, gap: 0.05 });
    },
    take(e) {
      const z = clamp((Math.log10(Math.max(10, e.gain)) - 1) / 3.3),
        h = her.hand[0]; // z = 늘어난 돈의 크기(0..1)
      her.stuff(e.k, z, e);
      tally.add(e, z);
      mood.flare = Math.max(mood.flare, 0.25 + z);
      fx.pick(h.x, h.y, z, s.vx, s.vy);
      fx.bubbles(h.x, h.y, 3 + Math.round(z * 9), { v: 1.4, vx: s.vx * 0.4, vy: s.vy * 0.4 });
      snd.play("tok" + e.k, { g: 0.42 + z * 0.3, bus: "top", send: 0.2, rate: 1 + z * 0.12 });
      ear.note(e.n, 0.5 + z * 0.32);
      if (e.peak) {
        ear.note(e.n + 2, 0.3, 0.07);
        snd.play("tok3", { g: 0.3, bus: "top", send: 0.6, rate: 1.5, t: 0.02, gap: 0.05 });
      }
      clock.hit(0.018 + z * 0.05 + (e.peak ? 0.022 : 0));
      shake.punch(0.012 + z * 0.05);
      shake.add(z * 0.22);
      kit.buzz(Math.round(6 + z * 18));
      if (!tally.rich && kit.best && e.sum * e.n * (s.out ? 2 : 1) > kit.best) record(e);
    },
    /** 물방울 기둥에 올라탔다. */
    ride() {
      snd.play("bubs", { g: 0.5, send: 0.2 });
      shake.add(0.25);
      kit.buzz(20);
      fx.bubbles(s.x, s.y, 30, { r: 0.7, vy: -4, v: 2 });
    },
    /** 돌아갈 숨만 남았다: 북 한 번에 고리가 주황으로 바뀌고, 수면을 돌아보고, 놀란 숨방울이 위로 달아난다. 말 없이 갈 곳을 가리킨다. */
    edge() {
      const m = her.mouth();
      glance = GLANCE;
      fx.bubbles(m.x, m.y, 18, { v: 0.5, vy: -3, z: 1.25, r: 0.1, spread: 0.25, lift: 7 });
      clock.hit(0.06);
      snd.play("bubs", { g: 0.22, rate: 1.1 });
      snd.play("drum", { g: 0.9, bus: "top", send: 0.5, det: 0 });
      ear.beatIn = 0.55;
      kit.buzz([30, 40, 30]);
      ring.pop.kick(9);
      ring.thump(1.6);
      shake.punch(0.06);
    },
    relief() {
      snd.play("bubs", { g: 0.3 });
      ring.pop.kick(-4);
    },
    /** 이대로는 모자라다: 더 낮은 북. 물방울 기둥이 환해지며 살 길을 비춘다. */
    doom() {
      snd.play("drum", { g: 0.62, bus: "top", send: 0.6, rate: 0.72, det: 0 });
      ring.pop.kick(5);
      ring.thump(1.2);
      kit.buzz([20, 60, 20]);
    },
    /** 다시 닿을 수 있게 되었다. */
    hope() {
      [
        [6, 0.5],
        [8, 0.55],
        [11, 0.6],
      ].forEach(([n, v], i) => ear.note(n, v, i * 0.09));
      snd.play("bubs", { g: 0.4, bus: "top", send: 0.3 });
      ring.pop.kick(11);
      shake.punch(0.04);
      fx.bubbles(s.x, s.y, 22, { r: 0.6, vy: -3, v: 2.2 });
      kit.buzz(35);
    },
    /** 빈손으로 나왔다. 셈할 것이 없으니 숨만 고르고 테왁에 매달린다. 판은 이어진다. */
    breathe(e) {
      mode = "ready";
      port = s.x;
      warm = paddle = 0;
      buoy.x = FLOAT; // 정수리가 수면에 닿은 자리에서
      buoy.v = clamp(e.vy, -4.4, -2.6); // 올라오던 힘으로 솟는다
      snd.muffle(0, 0.02);
      ear.muf = 0;
      snd.play("breach", { g: 0.42, bus: "top", send: 0.3, rate: 1.12 });
      snd.play("gasp", { g: 0.42, bus: "top", t: 0.16, send: 0.3 });
      snd.play("sumbi", { g: 0.26, bus: "top", t: 0.62, send: 1.2, rate: 1.06 });
      shore.push(s.x, -5, 0.5);
      later(0.16, () => shore.push(port, 3.5, 0.7));
      fx.splash(s.x, 0.34, true);
      fx.gush(s.x, 4, 0.75, 0.3);
      fx.crown(s.x, 7, 5.6, 0.8);
      shake.add(0.25);
      shake.kick(0, -6);
      kit.buzz(20);
    },
    /** 숨이 끊겼다: 소리가 끊기고 세상이 느려진다. */
    blackout() {
      const m = her.mouth();
      snd.hush(HUSH.blackout, 0.5, 0);
      hold = true;
      later(HUSH.blackout, () => {
        hold = false;
        ear.beatIn = 0;
        if (!s.n || mode !== "dive") return;
        tally.dare();
        if (kit.best && s.sum * s.n * 2 > kit.best) tally.crown();
        snd.play("str1", { g: 0.5, bus: "top", rate: 0.75, send: 1.2, det: 0 }); // 어둠 속의 낮은 한 줄
      });
      fx.bubbles(m.x, m.y, 26, { v: 1.6, vy: -1, z: 1.3 });
      ring.pop.kick(10);
      clock.hit(0.09);
      clock.slow(0.8, 3, 1);
      kit.buzz(60);
    },
    /** 살아 나왔다. 손끝이 수면에 닿은 채 세상이 숨을 멈추고, 그다음 터진다. */
    surface(e) {
      const two = e.mult === 2,
        miss = almost(s);
      mode = "out";
      last = { ...e, two, t: 0, pay: 0, wet: false, x: s.x, y: s.y, vx: s.vx * 0.35, vy: two ? -8.4 : e.n ? -6.2 : -4.6 };
      hold = true;
      clock.hit(HUSH.out);
      snd.hush(HUSH.out, 0.02, 0);
      later(HUSH.out, () => burst(two));
      kit.end({
        value: e.value,
        score: comma(e.value),
        unit: "원",
        ink: "#ffffff",
        shade: "rgba(2,28,38,.62)",
        delay: RESULT,
        line: two ? `물숨 ${e.dark.toFixed(1)}초` : `숨이 ${Math.round(e.breath * 100)}% 남았다`,
        sub: two ? (e.n ? "두 배" : "") : miss ? `${NAMES[miss.k]} ${COUNT[miss.n]} 더면 ${comma(miss.total)}원` : "",
      });
    },
    /** 잠겼다. */
    drown(e) {
      mode = "gone";
      last = { ...e, t: 0, open: 0, vx: s.vx * 0.5, vy: s.vy * 0.35 };
      hold = true;
      snd.hush(0.55, 0.6, 0);
      clock.hit(0.1);
      later(HUSH.drown, () => {
        hold = false;
      });
      kit.buzz(120);
      snd.play("jing", { g: 0.7, bus: "top", t: 0.42, send: 0.9, det: 0 });
      snd.play("bubs", { g: 0.4, bus: "top", t: 0.3, send: 0.6, rate: 0.8 });
      const n = Math.min(12, e.n);
      for (let i = 0; i < n; i++) ear.note(n - i, 0.34 * (1 - i / (n + 3)), 0.75 + i * 0.16 + i * i * 0.006); // 올라갔던 음이 하나씩 내려온다
      later(0.3, () => {
        const m = her.mouth();
        bell = { x: m.x, y: m.y, v: 1.2, r: 0.14, done: false };
        fx.bubbles(m.x, m.y, 16, { v: 0.9, spread: 0.5 });
      });
      kit.end({
        value: 0,
        score: "0",
        unit: "원",
        ink: "#ffffff",
        shade: "rgba(1,14,20,.72)",
        delay: RESULT,
        line: `수면까지 ${e.y < 0.995 ? `${Math.max(1, Math.round(e.y * 100))}cm` : `${e.y.toFixed(1)}m`}`, // 한 뼘이 모자랐다면 한 뼘으로 보인다
        sub: e.total ? `${comma(e.total * 2)}원이 가라앉았다` : "", // 그때 물 위로 나왔다면 받았을 돈. 물숨이었으니 두 배다
      });
    },
  };
  /** 그물이 최고 기록을 넘어섰다. 이제부터는 하나를 더 담을 때마다 신기록을 거는 것이다. */
  function record(e) {
    const N = her.net;
    tally.crown();
    mood.flare = 1.4;
    clock.hit(0.09);
    fx.pick(N.x, N.y, 1, s.vx, s.vy);
    snd.play("tok3", { g: 0.4, bus: "top", send: 0.8, rate: 2, t: 0.06 });
    [3, 5, 7, 10].forEach((d, i) => ear.note(Math.min(e.n, 6) + d, 0.4 + i * 0.05, 0.1 + i * 0.07));
    kit.buzz([20, 30, 40]);
  }
  /** 수면을 뚫는 순간. 물숨에서 살아 나왔으면(two) 모든 것이 두 배로 크다. */
  function burst(two) {
    const x = last.x,
      n = last.n;
    hold = false;
    mood.dark = 0;
    snd.muffle(0, 0.01);
    ear.muf = 0;
    kit.buzz(two ? [40, 30, 90] : 35);
    flash.hit("#f3fffb", two ? 0.95 : 0.6, two ? 5 : 8);
    shake.add(two ? 1 : 0.6);
    shake.kick(0, two ? -20 : -11);
    shake.punch(two ? -0.1 : -0.05);
    fx.splash(x, two ? 1 : 0.62, true);
    fx.gush(x, two ? 9 : 6.4, two ? 1.25 : 0.95, 0.24);
    fx.crown(x, two ? 19 : 11, two ? 12.4 : 8, two ? 1.7 : 1.15);
    shore.push(x, two ? -11 : -7, 0.55);
    later(0.16, () => shore.push(x, two ? 9 : 5, 0.8));
    snd.play("breach", { g: two ? 1.1 : 0.72, bus: "top", send: 0.4, det: 0.01 });
    snd.play("drops", { g: two ? 0.5 : 0.32, bus: "top", t: 0.22, send: 0.2 });
    // 숨비소리: 참았던 숨이 휘파람으로 터진다
    snd.play("gasp", { g: 0.5, bus: "top", t: 0.3, send: 0.3 });
    snd.play("sumbi", { g: two ? 0.62 : 0.42, bus: "top", t: two ? 0.86 : 0.74, send: 1.1, det: 0.01 });
    snd.play("sumbi", { g: 0.2, bus: "top", t: 2.5, send: 1.4, rate: 0.94 });
    if (two) {
      fx.gush(x, 6.4, 2.0, 0.75);
      shore.flock(1, x);
      later(0.2, () => clock.slow(0.42, 0.5, 4));
      for (const [at, v] of [
        [0.5, 0.2],
        [1.2, 0.26],
        [1.9, 0.16],
      ])
        snd.play("gull", { g: v, t: at, bus: "top", send: 0.5, rate: 0.9 + R(0.25), pan: R(-0.7, 0.7) });
    }
    if (!n) return;
    // 망사리를 쏟아 놓는 소리와 돈이 오르는 가락
    snd.play("pour", { g: 0.5, bus: "top", t: 0.2, send: 0.25 });
    const base = Math.min(8, n);
    [0, 2, 4, 5, 7, 9].forEach((d, i) =>
      ear.note(base + d > 3 ? base + d - 3 : d + 1, 0.42 + i * 0.05, (two ? 0.62 : 0.5) + i * 0.045),
    );
  }

  // ---------------- 매 프레임
  function frame(real) {
    for (let i = cues.length - 1; i >= 0; i--) if ((cues[i].sec -= real) <= 0) cues.splice(i, 1)[0].fn();
    const dt = clock.step(real);
    t += dt;
    if (mode === "ready") idle(dt);
    else if (mode === "dive") {
      advance(step, s, steer(), dt);
      drain(s, (e) => on[e.t]?.(e));
    }
    if (mode === "out") rise(dt);
    else if (mode === "gone") sink(dt);

    const diving = mode === "dive";
    pose(dt);
    wake(dt);
    fx.step(dt, (x) => shore.y(x));
    reef.step(dt, t, diving ? s : { x: her.x, y: her.y, vx: 0, vy: 0 });
    shore.step(dt, (mode === "out" ? last.x : s.x) + 0.72, mode === "ready" || mode === "out" ? 4 : 1.2);
    if (cam.y - cam.hh > 2.5) shore.frame(mode === "gone" ? last.x : s.x, cam.hw);
    if (diving) tally.place(her.net.x - s.x, her.net.y - s.y, cam.low);
    ring.step(real, s, diving);
    tally.step(real);
    flash.step(real);
    shake.step(real);
    if (mode === "out") last.pay += real;
    mood.flare = damp(mood.flare, 0, 3.2, real);
    mood.danger = damp(mood.danger, diving && s.edged ? 1 : 0, 3, real);
    mood.beg = damp(mood.beg, diving && s.doomed ? 1 : 0, 2.5, real);
    const way = diving && s.doomed ? reef.way(s) : null,
      hidden = way !== null && Math.abs(way - cam.x) > cam.hw + 0.2;
    mood.exit = damp(mood.exit, hidden ? Math.sign(way - cam.x) : 0, 4, real);
    mood.dark = damp(mood.dark, s.out && (diving || hold) ? 1 : 0, diving ? 7 : 5, real);
    mood.lit = damp(mood.lit, diving ? inv(11, 1, s.y) * clamp(-s.vy / 3) : mode === "gone" ? 0.25 : 0, 3, real);
    look(real);
    ear.frame(real, {
      s,
      hold,
      depth: her.y,
      under: diving || mode === "gone",
      speed: diving ? len(s.vx, s.vy) : 0,
      rush: diving ? rush() : 0,
      out: diving && s.out,
      exit: mood.exit,
      alarm: diving && (s.edged || s.out),
      beat: (k) => {
        ring.thump(k);
        kit.buzz(12);
      },
    });
    if (!kit.blind) draw();
  }
  function look(dt) {
    if (mode === "ready") cam.ready(dt, shake.z, s, port);
    else if (mode === "dive") cam.dive(dt, shake.z, s, mood.danger, mood.dark);
    else if (mode === "out") cam.out(dt, shake.z, last);
    else cam.gone(dt, shake.z, last, bell);
  }
  /** 물 위: 테왁을 붙들고 포인터를 따라 물장구치며 논다. 포인터가 물속으로 내려가면 뒤따라 뛰어든다. */
  function idle(dt) {
    const u = steer(),
      m = len(u.x, u.y) || 1;
    buoy.step(dt);
    paddle = damp(paddle, (u.x / m) * u.thrust * 1.7, 3.5, dt);
    s.x = clamp(s.x + paddle * dt, Math.max(-RULE.wide, port - ROAM), Math.min(RULE.wide, port + ROAM));
    if (Math.abs(s.x - port) >= ROAM) paddle = 0;
    if (Math.abs(paddle) > 0.25)
      shore.push(s.x - Math.sign(paddle) * 0.7, Math.abs(paddle) * 9 * dt * (1 + Math.sin(her.ph * 2)), 0.35);
    if (u.thrust > 0.1 && u.y > BELOW * cam.ppm && (dives || t - moved < 0.18)) warm += dt;
    if (warm > (dives ? AGAIN : WARM) || input.axis()[1] > 0) plunge();
  }
  /** 살아 나온 뒤: 솟구쳤다가 떨어져 테왁을 붙든다. */
  function rise(dt) {
    const L = last,
      surf = shore.y(L.x) - TOP - FLOAT;
    L.t += dt;
    if (L.y < surf - 0.1) {
      L.vy += 9.8 * dt;
      if (Math.random() < dt * 90 * Math.exp(-L.t)) fx.drip(her.x, her.y, L.vx, L.vy);
    } else {
      L.vy += (-(L.y - surf) * 26 - L.vy * 4.2) * dt; // 떠 있으려는 힘
      if (!L.wet && L.t > 0.25) {
        L.wet = true;
        L.vy *= CATCH;
        shore.push(L.x, 5, 0.5);
        fx.splash(L.x, 0.3, false);
        fx.gush(L.x, 3.4, 0.8, 0.6);
        fx.crown(L.x, 8, 4.8, 0.95);
        snd.play("dive", { g: 0.3, bus: "top", rate: 1.25 });
      }
    }
    L.x += L.vx * dt;
    L.y += L.vy * dt;
    L.vx = damp(L.vx, 0, 1.4, dt);
  }
  /** 잠김: 힘이 풀려 가라앉고, 그물이 열려 진주가 흩어지고, 마지막 숨방울이 수면으로 올라간다. */
  function sink(dt) {
    const L = last,
      N = her.net;
    L.t += dt;
    L.vx = damp(L.vx, 0.1, 1.3, dt);
    L.vy = Math.max(damp(L.vy, 0.3, 2.4, dt), (UNDER - L.y) * 4); // 오르던 힘이 풀려도 수면을 넘지는 못한다
    L.x += L.vx * dt;
    L.y += L.vy * dt;
    if (L.t > 0.32)
      for (L.open -= dt; L.open <= 0 && N.items.length; L.open += 0.55 / (N.items.length + 8)) {
        const q = N.items.pop(),
          a = R(TAU),
          v = R(0.5, 2.3);
        N.sq.kick(-3);
        loose.push({
          k: q.k,
          x: N.x + Math.cos(a) * 0.2,
          y: N.y + Math.sin(a) * 0.2,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.7 - 0.5,
          r: R(TAU),
          w: R(-2, 2),
          age: 0,
        });
      }
    for (const q of loose) {
      const k = Math.exp(-1.1 * dt);
      q.age += dt;
      q.vx *= k;
      q.vy = q.vy * k + 0.5 * dt;
      q.r += q.w * dt;
      q.x += (q.vx + Math.sin(q.age * 1.8 + q.r) * 0.16) * dt;
      q.y += q.vy * dt;
    }
    if (!bell || bell.done) return;
    bell.v = Math.min(11, bell.v + dt * (3 + bell.v * 0.9));
    bell.y -= bell.v * dt;
    bell.x += Math.sin(t * 6) * dt * 0.35;
    bell.r = damp(bell.r, 0.2, 0.6, dt);
    if (Math.random() < dt * 26) fx.bubbles(bell.x, bell.y + 0.2, 1, { v: 0.2, z: 0.7 });
    if (bell.y < shore.y(bell.x)) {
      bell.done = true;
      shore.push(bell.x, -2.6, 0.35);
      fx.splash(bell.x, 0.02, true);
      snd.play("bub", { g: 0.5, bus: "top", rate: 1.3, send: 0.5 });
    }
  }
  /** 해녀의 자세 */
  function pose(dt) {
    const grip = { x: shore.tewak.x - 0.3, y: shore.y(shore.tewak.x) + 0.02 },
      UP = -Math.PI / 2;
    if (mode === "ready") {
      const u = steer(),
        bob = shore.y(s.x) - TOP;
      her.step(dt, {
        pose: "hold",
        x: s.x,
        y: -FLOAT + buoy.x + bob * 0.8 + Math.sin(t * 1.7) * 0.02,
        vx: paddle,
        vy: buoy.v,
        dir: UP + clamp(paddle * 0.28, -0.5, 0.5) + 0.12,
        thrust: 0,
        side: 1,
        look: input.seen ? Math.atan2(u.y, u.x) : 0.9,
        grip,
      });
    } else if (mode === "dive") {
      const u = steer(),
        th = s.thrust,
        v = len(s.vx, s.vy),
        drifting = v < 0.5 && th < 0.1;
      const lie = her.chest + clamp(angDiff(her.chest, her.side > 0 ? -0.25 : Math.PI + 0.25), -1, 1) * 0.5; // 멈추면 편히 눕는다
      const go = Math.atan2(s.dy * th * 1.5 + (s.vy / RULE.speed) * 0.5, s.dx * th * 1.5 + (s.vx / RULE.speed) * 0.5);
      let reach = null,
        best = 2.5; // 가장 가까운 것에 손을 뻗는다
      for (const o of s.items)
        if (o.st !== 2) {
          const d = len(o.x - s.x, o.y - s.y) - (o.st ? 2 : 0);
          if (d < best) {
            best = d;
            reach = o;
          }
        }
      let gaze = reach ? Math.atan2(reach.y - s.y, reach.x - s.x) : th > 0.05 ? Math.atan2(u.y, u.x) : undefined;
      if ((glance -= dt) > 0) gaze = Math.abs(angDiff(her.chest, UP)) > 2.2 ? her.chest + her.roll : UP; // 거꾸로일 때는 턱을 당겨 발끝 너머를 본다
      her.step(dt, {
        pose: "swim",
        x: s.x,
        y: s.y + entry.up * Math.exp((entry.t - s.t) * 16), // 떠 있던 자리에서 이어진다
        vx: s.vx,
        vy: s.vy,
        dir: drifting ? lie : go,
        thrust: th,
        reach,
        hurry: s.edged && s.dy < -0.4 ? 0.9 : 0,
        shut: s.out && s.dark > 1.2,
        look: gaze,
      });
    } else if (mode === "out") {
      const air = last.y < -FLOAT - 0.1;
      her.step(dt, {
        pose: last.wet ? "hold" : "leap",
        x: last.x,
        y: last.y,
        vx: last.vx,
        vy: last.vy,
        dir: UP + (air ? last.vx * 0.05 : 0.12),
        thrust: 0,
        side: 1,
        look: last.t < 1.1 ? UP : Math.sin(t * 0.7) * 0.5,
        grip,
      });
    } else
      her.step(dt, {
        pose: "limp",
        x: last.x,
        y: last.y,
        vx: last.vx,
        vy: last.vy,
        dir: -2.5 + Math.sin(t * 0.5) * 0.1,
        thrust: 0,
        side: 1,
      });
  }
  /** 물방울과 함께 치솟는 정도(0..1): 빨리 오를수록, 수면이 가까울수록 크다 */
  const rush = () => clamp(-s.vy / 3) * inv(RISE.from, RISE.full, s.y);
  /** 헤엄이 남기는 것들: 오리발 물결, 꺾을 때 흩어지는 물방울, 새어 나오는 숨 */
  function wake(dt) {
    if (mode !== "dive" || dt <= 0) return;
    const v = len(s.vx, s.vy),
      beat = Math.floor(her.ph / Math.PI);
    if (beat !== kick) {
      kick = beat;
      if (s.thrust > 0.25) {
        const f = her.fin(beat & 1);
        fx.bubbles(f.tx, f.ty, s.thrust > 0.8 ? 3 : 2, { v: 0.5, z: 0.7, r: 0.1 });
        snd.play("kick", { g: (0.035 + 0.06 * s.thrust) * (beat & 1 ? 1 : 0.6), rate: 0.85 + v * 0.05 + R(0.2), det: 0.1 });
      }
    }
    swirl -= dt;
    if (Math.abs(her.turn) > 4.2 && v > 1.2) {
      if ((trail += dt) > 0.016) {
        const a = her.chest + ((her.turn > 0 ? -1 : 1) * Math.PI) / 2,
          f = her.fin(0);
        trail = 0; // 도는 바깥쪽으로
        fx.bubbles(lerp(her.x, f.ax, R(1)), lerp(her.y, f.ay, R(1)), 1, {
          vx: Math.cos(a) * 2.4,
          vy: Math.sin(a) * 2.4,
          v: 0.6,
          z: 1.05,
        });
      }
      if (swirl < 0) {
        swirl = 0.4;
        snd.play("turn", { g: 0.12 + Math.min(0.2, v * 0.045), rate: 0.9 + R(0.25) });
      }
    }
    if ((sigh -= dt) < 0 && !s.out) {
      sigh = s.edged ? R(0.12, 0.3) : R(0.5, 1.1);
      const m = her.mouth();
      fx.bubbles(m.x, m.y, s.edged ? 2 : 1, { v: 0.2, z: 0.85, vx: s.vx * 0.3, vy: s.vy * 0.3 });
    }
    const rise = rush();
    for (froth += dt * rise * RISE.rate; froth > 1; froth--) fx.escort(s.x, s.y, s.vx, s.vy, 0.9 + rise * 0.5);
    if (s.riding) fx.bubbles(s.x + R(-0.8, 0.8), s.y + 1, 1, { vy: -5, v: 1, z: 1.1 });
    // 살 길이 화면 밖에 있으면, 그쪽 가장자리에서 빛과 물방울이 새어 들어온다
    if (Math.random() < Math.abs(mood.exit) * dt * LEAK.rate) {
      const side = Math.sign(mood.exit);
      fx.bubbles(cam.x + side * (cam.hw + 0.2), s.y + R(-4.5, 3.5), 1, {
        vx: -side * R(0.8, 3.4),
        vy: -R(1.5, 4),
        v: 0.4,
        z: 1.35,
        life: 2.6,
      });
    }
  }

  // ---------------- 그리기: 물빛 → 하늘과 바위 → 담을 것들 → 해녀 → 수면 → 어둠 → 숫자
  function draw() {
    const { W, H } = kit,
      A = reef.art,
      sx = shake.x / cam.ppm,
      sy = shake.y / cam.ppm;
    cam.x -= sx;
    cam.y -= sy;
    const deep = her.y - TOP,
      night = clamp((deep - 14) / 26); // 어두운 정도
    const full = clamp((s.sum / 2600) ** 0.45) * (mode === "gone" ? her.net.items.length / Math.max(1, last.n) : 1); // 그물이 빛나는 정도
    g.clearRect(0, 0, W, H);
    sea.draw(g, W, H, cam, t, { x: her.x, y: her.y, k: 0.42 * night }, shine(night, full), mood.lit);
    const air = shore.above(g, cam, W, H),
      diving = mode === "dive";

    cam.world(g);
    if (air) {
      shore.rocksIn(g, cam);
      shore.drawGulls(g);
    }
    reef.back(g, cam, s, t);
    g.restore();
    drift.draw(g, cam, W, H, t, diving ? s.vx : 0, diving ? s.vy : 0, clamp((cam.y + cam.hh - 1) / 5) * 0.75);
    cam.world(g);
    reef.vents(g, cam, s, t, mood.beg);
    if (Math.abs(mood.exit) > 0.03) leak();
    reef.items(g, cam, s, t);
    if (air) shore.drawTewak(g);
    if (diving || mode === "gone") glow(A.jade, her.x, her.y, 2.7, 0.3 + 0.16 * night, false); // 깊을수록 등 뒤가 밝아야 검은 몸이 또렷하다
    if (full > 0.03)
      glow(
        A.glow,
        her.net.x,
        her.net.y,
        (0.9 + her.net.r * 2.2) * (1 + mood.flare * 0.5),
        clamp((0.25 + 0.5 * night) * full + mood.flare * 0.22),
      );
    for (const q of loose) {
      glow(A.glow, q.x, q.y, 0.5 + q.k * 0.16, 0.65 * Math.exp(-q.age * 0.2));
      g.globalAlpha = clamp(1.6 * Math.exp(-q.age * 0.22));
      put(g, A.caught[q.k], q.x, q.y, 0.15 + q.k * 0.012, 1, q.r);
      g.globalAlpha = 1;
    }
    g.restore();
    if (air) foam(false);
    cam.world(g);
    fx.mist.draw(g);
    her.draw(g, A, deep, full, mode === "ready" || mode === "out" ? 1 : 0);
    fx.under.draw(g);
    if (bell && !bell.done) {
      g.globalAlpha = 1;
      put(g, A.bubble, bell.x, bell.y, bell.r);
    }
    g.restore();
    shore.front(g, cam, W, H);
    if (air) {
      foam(true);
      cam.world(g);
      fx.air.draw(g);
      g.restore();
    }

    darkness(W, H, night);
    flash.draw(g, W, H);
    numbers(W, H); // 숫자는 번쩍임에도 가려지지 않는다
    cam.x += sx;
    cam.y += sy;
  }
  function glow(art, x, y, r, a, add = true) {
    if (add) g.globalCompositeOperation = "lighter";
    g.globalAlpha = a;
    put(g, art, x, y, r);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
  /** 화면 밖 물기둥의 빛이 가장자리로 번져 든다 */
  function leak() {
    const k = Math.abs(mood.exit) * mood.beg * (0.8 + 0.2 * Math.sin(t * 4.2));
    g.save();
    g.translate(cam.x + Math.sign(mood.exit) * cam.hw, her.y - 0.8);
    g.scale(LEAK.wide, LEAK.tall);
    glow(reef.art.jade, 0, 0, 1, LEAK.light * k);
    glow(reef.art.jade, 0, 0, 0.6, LEAK.light * k);
    g.restore();
  }
  /** 물기둥의 하얀 거품. 물 위쪽만 보인다. ahead = 몸 앞의 것 */
  function foam(ahead) {
    if (!fx.rough) return;
    g.save();
    shore.clipAir(g, cam, kit.W, kit.H, 0.07);
    cam.world(g);
    fx.drawFoam(g, ahead);
    g.restore();
    g.restore();
  }
  /** 물빛에 번질 빛들: 그물, 흩어진 진주, 바위 위의 진주 */
  function shine(night, full) {
    const N = her.net,
      f = mood.flare;
    lamps.clear();
    if (full > 0.05 && night > 0.02) lamps.add(N.x, N.y, 2.2 + full * 2 + f * 2.6, (full * 0.42 + f * 0.5) * night);
    else if (f > 0.05) lamps.add(her.x, her.y, 2 + f * 3, f * 0.4);
    for (const q of loose) if (lamps.n < 6 && q.k > 1) lamps.add(q.x, q.y, 1.8, 0.28 * Math.exp(-q.age * 0.25));
    reef.lamps(s, cam, lamps);
    return lamps;
  }
  /** 화면 가장자리의 어둠, 물숨의 좁아지는 시야, 잠긴 뒤의 어둠 */
  function darkness(W, H, night) {
    const px = cam.ppm,
      x = cam.X(her.x),
      y = cam.Y(her.y),
      D = mood.danger,
      beat = 1 + ring.beat * 0.08;
    iris(g, W, H, W / 2, H * 0.48, len(W, H) * lerp(0.62, 0.4, D * (1 - s.breath)), 0.16 + 0.3 * night + 0.34 * D);
    if (mode === "gone") {
      // 얼굴만 남기고 닫혔다가 서서히 열린다. 끝내 다 밝아지지는 않는다
      const k = clamp((last.t - 0.3) / 1.2),
        face = 1 - ease.io2(clamp(k * 1.4));
      g.fillStyle = `rgba(1,14,22,${0.4 * ease.out2(k)})`;
      g.fillRect(0, 0, W, H);
      iris(
        g,
        W,
        H,
        lerp(x, cam.X(her.J.hx), face),
        lerp(y, cam.Y(her.J.hy), face),
        lerp(0.5, 11, ease.in3(k)) * px,
        1 - 0.55 * k,
      );
    } else if (mood.dark > 0.01 && (mode !== "out" || hold))
      iris(
        g,
        W,
        H,
        x,
        y,
        lerp(3.2, hold ? 0.72 : 0.9, ease.out2(clamp(s.dark / RULE.dark))) * beat * px,
        clamp(mood.dark * 1.15),
      );
  }
  function numbers(W, H) {
    const r = RULE.reach * cam.ppm,
      x = cam.X(her.x),
      y = cam.Y(her.y);
    if (mode === "dive" || mode === "gone") ring.draw(g, x, y, r, s);
    if (mode === "dive") tally.draw(g, x, y, r, W, H, ring.beat);
    else if (mode === "gone" && last.t < 0.9) tally.draw(g, x, y + 60 * last.t ** 2, r, W, H, 0, 1 - last.t / 0.9);
    if (mode === "out") payout(g, W, last, (up) => cam.Y(TOP) - cam.ppm * (3.2 + 0.4 * up));
  }

  resize();
  return {
    reset,
    frame,
    resize,
    /** 누름: 시작 전에는 풍덩, 물속에서는 힘찬 발차기 한 번(몸짓과 소리만) */
    press() {
      tap.at = t;
      if (mode === "ready") return plunge();
      if (mode !== "dive") return;
      const f = her.fin(0);
      fx.bubbles(f.tx, f.ty, 7, { v: 1.3, z: 0.95 });
      her.amp = Math.min(0.62, her.amp + 0.25);
      her.ph += 0.9;
      snd.play("kick", { g: 0.26, rate: 1.15 });
    },
    release(i) {
      if (i.kind === "touch") Object.assign(tap, { x: i.x, y: i.y, till: tap.at + STROKE });
    },
    move(i) {
      moved = t;
      // "한 판 더" 단추를 누른 채 끄는 손가락: 껍데기는 눌림을 모르지만, 손가락이 움직인다는 것은 닿아 있다는 뜻이다
      if (i.kind === "touch" && !i.down) Object.assign(tap, { x: i.x, y: i.y, till: t + STROKE });
    },
    destroy() {
      sea.destroy();
      back.remove();
    },
    sim: () => s,
    /** 시험용: 규칙의 입력을 포인터 자리로 바꿔 진짜 입력 길로 넣는다. */
    drive(u) {
      if (mode === "ready" && input.down) input.fake({ down: false }); // 앞 판에서 누른 채였다면 떼고 시작한다
      const m = len(u.x, u.y) || 1,
        r = u.thrust > 0 ? DEAD + (FULL_PUSH - DEAD) * u.thrust + 20 : 0;
      input.fake({ x: cam.X(s.x) + (u.x / m) * r, y: cam.Y(s.y) + (u.y / m) * r, down: true });
    },
  };
}

export default { gl: true, sounds, mount };
