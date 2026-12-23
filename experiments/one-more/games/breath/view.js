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
import { RULE, create, len, margin, refuge, step } from "./sim.js";
import { almost, linger } from "./almost.js";
import { Camera } from "./camera.js";
import { Sea, TOP } from "./sea.js";
import { Reef, Lamps } from "./reef.js";
import { Shore } from "./shore.js";
import { Diver } from "./diver.js";
import { Juice, Drift } from "./juice.js";
import { PAY, Ring, Tally, bakeDigits, iris, payout } from "./hud.js";
import { CHARS, FONT } from "./digits.js";
import { Ear } from "./ear.js";
import { put } from "./paint.js";
import sounds from "./sounds.js";

const FULL_PUSH = 120,
  DEAD = 8; // 포인터가 이만큼(px) 떨어지면 힘껏, 이보다 가까우면 쉰다
const STROKE = 0.36; // 톡 두드리기만 해도 발차기 한 번(초)은 끝까지 찬다. 이보다 오래 누르다 떼면 바로 미끄러진다
const HEADLONG = 0.9; // 뛰어든 뒤 이만큼(초)은 어디를 짚었든, 손을 뗐든 힘차게 내려간다. 첫 재미가 이 안에 있다
const STILL = 24; // 뛰어들 때의 손끝이 이만큼(px) 움직이기 전까지는 "여기로 와"가 아니라 "들어가"다. 해녀를 짚고 있어도 내려간다
const LOOSE = { turn: 0.35, up: 0.6 }; // 손을 떼면 이만큼(초)에 걸쳐 위로 돌아서, 이만한 힘으로 천천히 떠오른다
const FLOAT = -TOP - 0.21; // 물에 떠 쉴 때 몸 한가운데의 높이(m): 가슴이 수면 아래로 0.21m 잠긴다
const UNDER = 0.06; // 잠긴 뒤 떠오를 수 있는 가장 얕은 자리(m). 정수리가 수면 바로 밑이다
const ROAM = 1.6; // 물 위에서 놀 수 있는 폭: 테왁을 띄운 자리에서 양옆으로(m). 어디서 뛰어들든 첫 소라가 손 닿는 데 있을 만큼
const FLICK = 1.5; // 가려는 쪽이 가슴과 이만큼(rad) 어긋나면 크게 꺾는 것이다
const PADDLE = { speed: 2.8, near: 60, snap: 9, gap: 0.25 }; // 물 위에서 손끝을 쫓는 빠르기(m/s), 손끝이 이만큼(px) 떨어지면 힘껏, 따라잡는 세기(1/초), 물을 박차는 사이(초)
const BELOW = 0.5; // 포인터가 가슴보다 이만큼(m) 아래에 있으면 물속을 가리키는 것이다. 물 위를 가리키는 동안에는 물 위에서 논다
const WARM = 0.8, // 누르지 않아도 물속을 가리키며 이만큼(초) 움직이면 뛰어든다
  AGAIN = 0.12; // 빈손으로 나왔다가 다시 들어갈 때는 가리키기만 하면 된다
const HUSH = { out: 0.12, blackout: 0.34, drown: 0.42 }; // 큰 순간 직전에 세상이 숨을 멈추는 시간(초)
const RESULT = 0.9, // 끝나고 결과가 뜨기까지(초)
  FADE = 0.35; // 징이 울리면 걸려 있던 돈이 떨어지며 이만큼(초) 만에 스러진다. 결과 글자와 겹치지 않는다
const CATCH = 0.55; // 솟구쳤다 떨어질 때 물이 몸을 받아 내고 남는 빠르기. 크면 깊이 빠져 오리발이 결과 글자를 스친다
const GLANCE = 0.7; // 눈금을 넘는 순간 수면을 돌아보는 시간(초)
const RISE = { from: 32, full: 6, rate: 60 }; // 오르막에서 함께 치솟는 물방울: 나타나는 깊이, 가장 많은 깊이(m), 그때 1초에 몇 개
const LEAK = { rate: 70, wide: 1.9, tall: 7, light: 1 }; // 화면 밖 물기둥에서 새어 드는 것: 1초에 물방울 몇 개, 빛의 너비와 높이(m), 세기
const CLOSE = 0.12, // 숨이 이보다 적게 남았으면 "하나 더"보다 "조금만 더 버텼으면"이 아깝다
  BOLD = 1.5; // 배수가 이만큼 걸렸으면 제대로 건 것이다. 아쉬움 대신 무엇에 몇 배를 받았는지 보여 준다
/** 크게 번지는 차례인가: 다섯째마다 1, 열째마다 2 */
const mark = (n) => (n % 10 === 0 ? 2 : n % 5 === 0 ? 1 : 0);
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
  const font = `700 40px ${FONT}`;
  if (!document.fonts?.check(font, CHARS))
    document.fonts
      ?.load(font, CHARS)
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
    paddle = 0,
    way = 0; // 물 위 놀이: 물속을 가리킨 시간, 마지막으로 움직인 때, 물장구 속도, 가고 있는 쪽(-1, 0, 1)
  let port = 0,
    dives = 0,
    entry = { t: 0, up: 0 }; // 테왁을 띄운 자리(x), 뛰어든 횟수, 마지막으로 뛰어든 때와 그때 몸이 떠 있던 높이
  let u = { x: 0, y: 0, thrust: 0 }, // 이번 프레임의 조종
    poke = null, // 뛰어들 때의 손끝 {x, y}(px). 떼거나 움직이면 사라진다
    lax = 0, // 손을 뗀 지(초)
    wary = false; // 숨이 모자라 간다: 심장이 뛴다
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
  /** 입력 → 가고 싶은 방향과 힘. 방향키가 먼저, 그다음 포인터(터치는 누르는 동안만). 스페이스는 가던 쪽으로 힘껏. */
  function steer(dt = 0) {
    const { kind, down } = input,
      diving = mode === "dive",
      tapped = kind === "touch" && !down && t < tap.till,
      p = tapped ? tap : (kind === "touch" ? down : kind === "mouse" && input.seen) ? input : null;
    let [x, y] = input.axis(),
      thrust = x || y ? 1 : 0;
    const keys = thrust;
    if (!keys && p) {
      x = p.x - cam.X(s.x);
      y = p.y - cam.Y(s.y);
      thrust = clamp((len(x, y) - DEAD) / (FULL_PUSH - DEAD));
    } else if (!keys && down) {
      [x, y] = len(s.vx, s.vy) > 0.3 ? [s.vx, s.vy] : [s.dx, s.dy];
      thrust = 1;
    }
    if (diving && !keys && (poke || s.t - entry.t < HEADLONG)) {
      y = Math.max(y, FULL_PUSH, Math.abs(x) * 1.5);
      thrust = 1;
    }
    lax = thrust || kind === "mouse" ? 0 : lax + dt;
    if (lax && diving) {
      // 손을 뗐다: 천천히 떠오른다. 심장이 뛰기 시작하면 제힘껏 헤엄친다
      y = -1;
      thrust = (wary ? 1 : LOOSE.up) * ease.io2(clamp(lax / LOOSE.turn));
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
    warm = paddle = way = port = dives = kick = froth = glance = swirl = trail = sigh = lax = 0;
    poke = null;
    wary = false;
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
    if (!first) plunge();
  }
  /** 자맥질: 여기서 숨이 흐르기 시작한다. */
  function plunge() {
    if (mode !== "ready") return;
    kit.started();
    mode = "dive";
    dives++;
    entry = { t: s.t, up: her.y - s.y };
    if (input.kind === "mouse" || (input.kind === "touch" && input.down)) poke = { x: input.x, y: input.y };
    s.vx = steer().x > 0 ? 0.8 : -0.8;
    swirl = 0.5; // 뛰어드는 것은 꺾는 것이 아니다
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
    /** 손에 빨려 오기 시작했다. 다섯째·열째가 될 것이라면 손에 닿기까지의 틈(0.15초)에 바다가 숨을 죽인다. */
    reach() {
      snd.play("bub", { g: 0.08, rate: 1.2, gap: 0.05 });
      if (s.items.filter((o) => o.st === 1).some((_, i) => mark(s.n + 1 + i))) ear.still(0.18);
    },
    take(e) {
      const z = clamp((Math.log10(Math.max(10, e.gain)) - 1) / 3.3), // 늘어난 돈의 크기(0..1)
        big = z * z, // 세기는 그 제곱을 따른다: 첫 소라는 톡, 깊은 데의 큰 진주는 쿵
        h = her.hand[0];
      her.stuff(e.k, z, e);
      tally.add(e, z);
      mood.flare = Math.max(mood.flare, 0.25 + z);
      fx.pick(h.x, h.y, z, s.vx, s.vy);
      fx.bubbles(h.x, h.y, 3 + Math.round(z * 9), { v: 1.4, vx: s.vx * 0.4, vy: s.vy * 0.4 });
      snd.play("tok" + e.k, { g: 0.25 + big * 0.42, bus: "top", send: 0.2, rate: 1 + z * 0.12 });
      ear.note(e.n, 0.3 + big * 0.38);
      clock.hit(0.012 + big * 0.05);
      shake.punch(0.008 + big * 0.05);
      shake.add(big * 0.22);
      kit.buzz(Math.round(5 + big * 18));
      if (mark(e.n)) bloom(e.n, mark(e.n), big);
      if (!tally.rich && kit.best && e.sum * e.n * s.mult > kit.best) record(e);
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
      snd.play("drum", { g: 0.38, bus: "top", send: 0.5, det: 0 });
      ear.beatIn = 0.55;
      kit.buzz([30, 40, 30]);
      ring.pop.kick(9);
      ring.thump(1.6);
      shake.punch(0.06);
    },
    /** 다시 여유가 생겼다. */
    relief: () => saved(8, 0.8),
    /** 이대로는 모자라다: 더 낮은 북. 물방울 기둥이 환해지며 살 길을 비춘다. */
    doom() {
      snd.play("drum", { g: 0.36, bus: "top", send: 0.6, rate: 0.72, det: 0 });
      ring.pop.kick(5);
      ring.thump(1.2);
      kit.buzz([20, 60, 20]);
    },
    /** 틀렸다고 생각했는데, 다시 닿을 수 있게 되었다. */
    hope: () => saved(6, 1),
    /** 빈손으로 나왔다. 셈할 것이 없으니 숨만 고르고 테왁에 매달린다. 판은 이어진다. */
    breathe(e) {
      mode = "ready";
      port = s.x;
      warm = paddle = way = 0;
      buoy.x = FLOAT; // 정수리가 수면에 닿은 자리에서
      buoy.v = clamp(e.vy, -4.4, -2.6); // 올라오던 힘으로 솟는다
      snd.muffle(0, 0.02);
      ear.muf = 0;
      snd.play("breach", { g: 0.3, bus: "top", send: 0.3, rate: 1.12 });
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
    blackout(e) {
      const m = her.mouth();
      ear.still(HUSH.blackout, 0.5);
      hold = true;
      later(HUSH.blackout, () => {
        hold = false;
        ear.beatIn = 0;
        if (!s.n || mode !== "dive") return;
        tally.dare(e.mult);
        if (kit.best && s.sum * s.n * e.mult > kit.best) tally.crown();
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
      const risk = (e.mult - 1) ** 0.75; // 목숨을 건 정도(0..1). 클수록 높이 솟고 크게 터진다
      mode = "out";
      if (tally.mult < e.mult) tally.dare(e.mult); // 숨이 끊기자마자 나왔다: 배수가 뜰 틈이 없었다
      last = { ...e, risk, bet: tally.bet, t: 0, pay: 0, wet: false, x: s.x, y: s.y, vx: s.vx * 0.35, vy: -lerp(6.2, 12, risk), g: lerp(9.8, 15, risk) };
      hold = true;
      clock.hit(HUSH.out);
      ear.still(HUSH.out, 0.02);
      later(HUSH.out, () => burst(risk));
      kit.end({
        value: e.value,
        score: comma(e.value),
        unit: "원",
        ink: "#ffffff",
        shade: "rgba(2,28,38,.62)",
        delay: RESULT,
        ...regret(e),
      });
    },
    /** 잠겼다. 손끝만 남기고 캄캄해진 채 아무 소리도 없다가, 징이 울린다. */
    drown(e) {
      mode = "gone";
      last = { ...e, t: 0, lit: -1, open: 0, vx: s.vx * 0.5, vy: s.vy * 0.35 }; // lit = 징이 울린 뒤(초)
      hold = true;
      ear.still(HUSH.drown, 0.6);
      clock.hit(0.1);
      later(HUSH.drown, strike);
      snd.play("jing", { g: 0.66, bus: "top", t: HUSH.drown, send: 0.9, det: 0 });
      snd.play("bubs", { g: 0.4, bus: "top", t: HUSH.drown, send: 0.6, rate: 0.8 });
      const n = Math.min(12, e.n);
      for (let i = 0; i < n; i++) ear.note(n - i, 0.34 * (1 - i / (n + 3)), 0.75 + i * 0.16 + i * i * 0.006); // 올라갔던 음이 하나씩 내려온다
      kit.end({
        value: 0,
        score: "0",
        unit: "원",
        ink: "#ffffff",
        shade: "rgba(1,14,20,.72)",
        delay: RESULT,
        line: `수면까지 ${e.y < 0.995 ? `${Math.max(1, Math.round(e.y * 100))}cm` : `${e.y.toFixed(1)}m`}`, // 한 뼘이 모자랐다면 한 뼘으로 보인다
        sub: e.total ? `${comma(e.total * e.mult)}원이 가라앉았다` : "", // 그때 물 위로 나왔다면 받았을 돈
      });
    },
  };
  /** 살아 나온 판의 아까움. 모두 실제로 셈한 것이다: 얼마나 아슬했는가, 조금만 더 버텼다면, 하나만 더 담았다면 */
  function regret(e) {
    const miss = e.breath > CLOSE && almost(s),
      more = !miss && e.mult < BOLD && linger(s);
    return {
      line: s.out ? `${Math.max(0.1, RULE.dark - e.dark).toFixed(1)}초만 늦었으면 0원` : `숨이 ${Math.round(e.breath * 100)}% 남았다`,
      sub: miss
        ? `${NAMES[miss.k]} ${COUNT[miss.n]} 더면 ${comma(miss.total)}원`
        : more
          ? `${more.sec.toFixed(1)}초만 더 버텼으면 ${comma(more.total)}원`
          : e.mult > 1
            ? `${comma(e.total)} × ${e.mult}`
            : "",
    };
  }
  /** 다섯째(1)·열째(2)마다: 고리에서 테가 번져 나가고, 물빛이 환해지고, 화음이 터진다. */
  function bloom(n, m, big) {
    ear.still(0);
    ear.chord(n, 0.24 + 0.24 * m + 0.2 * big);
    snd.play("tok3", { g: 0.2 + 0.35 * m, bus: "top", send: 0.8, rate: m > 1 ? 1 : 1.5, gap: 0 });
    snd.play("drum", { g: 0.18 * m, bus: "top", rate: 1.7 });
    ring.wave(0.25 + 0.4 * m, "#ffe2cf");
    fx.bloom(her.x, her.y, m);
    ring.pop.kick(4 + 4 * m);
    tally.pop.kick(7 * m);
    mood.flare = 0.9 + 0.45 * m;
    flash.hit("#a8f5e4", 0.1 * m, 9);
    clock.hit(0.03 + 0.03 * m);
    shake.add(0.2 * m);
    fx.bubbles(her.x, her.y, 14 * m, { r: 0.5, v: 3.2, z: 1.1 });
  }
  /** 살았다: 아주 잠깐 아무 소리도 없다가 고리가 하얗게 번지고, 조였던 물빛이 풀린다. n = 화음의 첫 음, k = 세기 */
  function saved(n, k) {
    ear.still(0.05);
    clock.hit(0.07);
    ear.note(1, 0.7 * k, 0.05);
    [0, 2, 5].forEach((d, i) => ear.note(n + d, k * (0.75 + i * 0.12), 0.05 + i * 0.06));
    snd.play("tok3", { g: 0.9 * k, bus: "top", t: 0.05, send: 0.9 });
    snd.play("drum", { g: 0.5 * k, bus: "top", t: 0.05, send: 0.4, rate: 1.5 });
    snd.play("bubs", { g: 0.6 * k, t: 0.05, send: 0.3 });
    snd.muffle(0, 0.02); // 먹먹하던 귀가 한순간 트였다가(ear 가 다시 덮는다)
    ear.muf = 0;
    flash.hit("#f3fffb", 0.28 * k, 7);
    ring.pop.kick(12);
    ring.wave(1.2 * k, "#ffffff");
    fx.bloom(her.x, her.y, 2 * k);
    shake.punch(0.05);
    mood.flare = Math.max(mood.flare, 1);
    fx.bubbles(s.x, s.y, 24, { r: 0.6, vy: -3, v: 2.2 });
    kit.buzz(35);
  }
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
  /**
   * 수면을 뚫는 순간. risk = 목숨을 건 정도: 숨을 남기고 나왔으면 0, 두 배가 걸렸으면 1. 클수록 모든 것이 크다.
   * 물이 터지고(0초) → 돈이 솟고 → 배수가 박히고(slam) → 가장 높은 데 걸린 채 결과가 뜬다.
   */
  function burst(risk) {
    const { x, n } = last,
      big = (a, b) => lerp(a, b, risk),
      hit = PAY.from + PAY.hit;
    hold = false;
    mood.dark = mood.danger = 0;
    snd.muffle(0, 0.01);
    ear.muf = 0;
    kit.buzz(risk ? [40, 30, Math.round(90 * risk)] : 35);
    flash.hit("#f3fffb", big(0.55, 0.95), big(10, 11));
    shake.add(big(0.5, 1));
    shake.kick(0, -big(9, 24));
    shake.punch(-big(0.04, 0.12));
    fx.splash(x, big(0.5, 1), true);
    fx.gush(x, big(5.6, 9.6), big(0.85, 1.3), 0.24);
    fx.crown(x, Math.round(big(13, 32)), big(7, 13.6), big(1, 1.8));
    shore.push(x, -big(6, 12), 0.55);
    later(0.16, () => shore.push(x, big(4, 10), 0.8));
    later(big(0.42, 0.56), () => clock.slow(big(0.6, 0.34), big(0.2, 0.55), 4));
    snd.play("breach", { g: 0.3 + 1.3 * risk ** 3, bus: "top", send: 0.4, det: 0.01 });
    snd.play("drops", { g: big(0.25, 0.8), bus: "top", t: big(0.2, 0.05), send: 0.2 });
    snd.play("gasp", { g: 0.6, bus: "top", t: 0.3, send: 0.3 });
    // 숨비소리: 참았던 숨이 휘파람으로 터진다
    snd.play("sumbi", { g: big(0.32, 0.5), bus: "top", t: big(0.74, 0.86), send: 1.1, det: 0.01 });
    snd.play("sumbi", { g: 0.2, bus: "top", t: 2.5, send: 1.4, rate: 0.94 });
    // 망사리를 쏟아 놓는 소리와 돈이 오르는 가락. 배수가 박힐 때 화음으로 맺는다
    snd.play("pour", { g: 0.36, bus: "top", t: 0.12, send: 0.25 });
    const base = Math.max(1, Math.min(8, n) - 3);
    [0, 2, 4, 5, 7].forEach((d, i) => ear.note(base + d, 0.36 + i * 0.05, 0.16 + i * ((hit - 0.16) / 5)));
    ear.note(base + 9, 0.6, hit);
    if (!risk) return;
    snd.play("breach", { g: risk * risk, bus: "top", t: 0.03, rate: 0.68, send: 0.3 });
    fx.gush(x, 6.4, 2.2 * risk, 0.75);
    shore.flock(1, x);
    later(hit, () => slam(base + 9, risk));
    for (const [at, v] of [
      [0.5, 0.2],
      [1.2, 0.26],
      [1.9, 0.16],
    ])
      snd.play("gull", { g: v, t: at, bus: "top", send: 0.5, rate: 0.9 + R(0.25), pan: R(-0.7, 0.7) });
  }
  /** 배수가 돈에 박힌다. */
  function slam(n, risk) {
    ear.chord(n, 0.4 + 0.5 * risk);
    snd.play("tok3", { g: 0.4 + 0.6 * risk, bus: "top", send: 0.8 });
    snd.play("drum", { g: 0.7 * risk, bus: "top", rate: 1.4 });
    flash.hit("#ffe2cf", 0.3 * risk, 9);
    shake.punch(0.09 * risk);
    shake.add(0.3 * risk);
    kit.buzz(Math.round(60 * risk));
  }

  /** 징이 울리는 순간: 어둠이 단번에 걷히며 얼마나 가까웠는지가 한눈에 보인다. 그물이 터져 진주가 쏟아지고, 마지막 숨이 빠져나간다. */
  function strike() {
    const m = her.mouth(),
      N = her.net;
    hold = false;
    last.lit = 0;
    mood.dark = mood.danger = 0;
    bell = { x: m.x, y: m.y, v: 1.2, r: 0.14, done: false };
    fx.bubbles(m.x, m.y, 26, { v: 2.2, spread: 0.3 });
    fx.bloom(N.x, N.y, 1.4);
    for (let i = Math.ceil(N.items.length / 3); i > 0; i--) spill(6);
    N.sq.kick(-9);
    shake.kick(0, 18);
    shake.add(0.6);
    shake.punch(0.07);
    kit.buzz([120, 60, 40]);
  }
  /** 그물에서 하나가 빠르기 v(m/s) 까지로 튀어나온다. */
  function spill(v) {
    const N = her.net,
      a = R(TAU),
      out = R(0.4, 1) * v;
    loose.push({
      k: N.items.pop().k,
      x: N.x + Math.cos(a) * 0.2,
      y: N.y + Math.sin(a) * 0.2,
      vx: Math.cos(a) * out,
      vy: Math.sin(a) * out * 0.7 - 0.5,
      r: R(TAU),
      w: R(-2, 2),
      age: 0,
    });
  }

  // ---------------- 매 프레임
  function frame(real) {
    for (let i = cues.length - 1; i >= 0; i--) if ((cues[i].sec -= real) <= 0) cues.splice(i, 1)[0].fn();
    const dt = clock.step(real);
    t += dt;
    u = steer(dt);
    if (mode === "ready") idle(dt);
    else if (mode === "dive") {
      advance(step, s, u, dt);
      drain(s, (e) => on[e.t]?.(e));
    }
    if (mode === "out") rise(dt);
    else if (mode === "gone") sink(dt);

    const diving = mode === "dive",
      short = diving && margin(s) < RULE.alarm + (wary ? 0.5 : 0); // 심장은 고리보다 먼저 안다. 여유가 조금 돌아왔다고 바로 멎지는 않는다
    if (short && !wary) glance = GLANCE; // 해녀도 안다: 심장이 뛰면 수면을 돌아본다
    wary = short;
    pose(dt);
    wake(dt);
    fx.step(dt, (x) => shore.y(x));
    reef.step(dt, t, diving ? s : { x: her.x, y: her.y, vx: 0, vy: 0 });
    shore.step(dt, (mode === "out" ? last.x : s.x) + 0.72, { ready: 9, out: 4 }[mode] ?? 1.2);
    if (cam.y - cam.hh > 2.5) shore.frame(mode === "gone" ? last.x : s.x, cam.hw);
    if (diving) tally.place(her.net.x - s.x, her.net.y - s.y, cam.low);
    ring.step(real, s, diving);
    tally.step(real);
    flash.step(real);
    shake.step(real);
    if (mode === "out" && !hold) last.pay += real;
    mood.flare = damp(mood.flare, 0, 3.2, real);
    mood.danger = damp(mood.danger, diving && s.edged ? 1 : 0, 3, real);
    mood.beg = damp(mood.beg, diving && s.doomed ? 1 : 0, 2.5, real);
    const way = diving && s.doomed ? refuge(s) : null,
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
      alarm: wary,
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
    else if (mode === "out") cam.out(dt, shake.z, last, kit.free);
    else {
      cam.gone(dt, shake.z, last, kit.free);
      if (!hold) last.lit += dt;
    }
  }
  /** 물 위: 테왁을 붙들고 포인터를 따라 물장구치며 논다. 포인터가 물속으로 내려가면 뒤따라 뛰어든다. */
  function idle(dt) {
    const side = input.axis()[0] || Math.sign(u.x) * clamp((Math.abs(u.x) - DEAD) / PADDLE.near),
      to = Math.abs(side) > 0.35 ? Math.sign(side) : 0;
    buoy.step(dt);
    swirl -= dt;
    if (to !== way) {
      way = to;
      if (to && swirl < 0) lunge();
    }
    paddle = damp(paddle, side * PADDLE.speed, PADDLE.snap, dt);
    const x = clamp(s.x + paddle * dt, Math.max(-RULE.wide, port - ROAM), Math.min(RULE.wide, port + ROAM));
    if (dt) paddle = (x - s.x) / dt; // 끝까지 갔으면 멈춘다
    s.x = x;
    const v = Math.abs(paddle);
    if (v > 0.25) shore.push(s.x - Math.sign(paddle) * 0.7, v * 9 * dt * (1 + Math.sin(her.ph * 2)), 0.35);
    paddled(v / PADDLE.speed);
    if (u.thrust > 0.1 && u.y > BELOW * cam.ppm && (dives || t - moved < 0.18)) warm += dt;
    if (warm > (dives ? AGAIN : WARM) || input.axis()[1] > 0) plunge();
  }
  /** 물 위에서 손이 방향을 튼 그 순간: 몸이 따라가기 전에 먼저 물을 박찬다. */
  function lunge() {
    const f = her.fin(0);
    swirl = PADDLE.gap;
    paddle += way * 1.4;
    her.amp = 0.5;
    snd.play("bubs", { g: 0.2, rate: 1.25 });
    snd.play("kick", { g: 0.3, rate: 1.1 });
    shore.push(s.x + way * 0.35, 3, 0.4);
    shore.tewak.dip.kick(2.5);
    fx.splash(s.x - way * 0.4, 0.14, true);
    fx.crown(s.x - way * 0.4, 5, 3.2, 0.6);
    fx.bubbles(f.tx, f.ty, 8, { v: 1.2, vx: -way * 1.4 });
  }
  /** 살아 나온 뒤: 솟구쳤다가 떨어져 테왁을 붙든다. */
  function rise(dt) {
    const L = last,
      surf = shore.y(L.x) - TOP - FLOAT;
    L.t += dt;
    if (L.y < surf - 0.1) {
      L.vy += L.g * dt;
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
    if (!hold)
      for (L.open -= dt; L.open <= 0 && N.items.length; L.open += 0.55 / (N.items.length + 8)) {
        N.sq.kick(-3);
        spill(2.3);
      }
    for (const q of loose) {
      const k = Math.exp(-1.1 * dt);
      q.age += dt;
      q.vx *= k;
      q.vy = q.vy * k + 0.5 * dt;
      q.r += q.w * dt;
      q.x += (q.vx + Math.sin(q.age * 1.8 + q.r) * 0.16) * dt;
      q.y = Math.max(TOP + 0.25, q.y + q.vy * dt); // 물 밖으로는 튀어 나가지 않는다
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
      const bob = shore.y(s.x) - TOP;
      her.step(dt, {
        pose: "hold",
        x: s.x,
        y: -FLOAT + buoy.x + bob * 0.8 + Math.sin(t * 1.7) * 0.02,
        vx: paddle,
        vy: buoy.v,
        dir: UP + paddle * 0.2 + 0.12,
        thrust: 0,
        hurry: Math.abs(paddle) / PADDLE.speed,
        side: 1,
        look: input.seen ? Math.atan2(u.y, u.x) : 0.9,
        grip,
      });
    } else if (mode === "dive") {
      const th = s.thrust,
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
        hurry: wary && s.dy < -0.4 ? 0.9 : 0,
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
  /** 발이 물을 한 번 찰 때마다 물방울과 소리. k = 힘(0..1) */
  function paddled(k) {
    const beat = Math.floor(her.ph / Math.PI),
      v = len(s.vx, s.vy);
    if (beat === kick) return;
    kick = beat;
    if (k < 0.25) return;
    const f = her.fin(beat & 1);
    fx.bubbles(f.tx, f.ty, k > 0.8 ? 3 : 2, { v: 0.5, z: 0.7, r: 0.1 });
    snd.play("kick", { g: (0.035 + 0.06 * k) * (beat & 1 ? 1 : 0.6) * (mode === "ready" ? 2 : 1), rate: 0.85 + v * 0.05 + R(0.2), det: 0.1 });
  }
  /** 물속에서 크게 꺾은 그 순간: 몸이 다 돌기 전에 먼저 물을 박찬다. v = 꺾기 전의 빠르기 */
  function flick(v) {
    const m = len(u.x, u.y) || 1;
    swirl = 0.4;
    thrash(-u.x / m, -u.y / m);
    snd.play("turn", { g: 0.16 + Math.min(0.2, v * 0.045), rate: 0.9 + R(0.25) });
  }
  /** 힘찬 발차기 한 번: 오리발에서 물방울이 (dx, dy) 쪽으로 뿜긴다 */
  function thrash(dx = 0, dy = 0) {
    const f = her.fin(0);
    fx.bubbles(f.tx, f.ty, 9, { v: 1.3, vx: dx * 2.6, vy: dy * 2.6, z: 1.05 });
    her.amp = Math.min(0.62, her.amp + 0.25);
    her.ph += 0.9;
  }
  /** 헤엄이 남기는 것들: 오리발 물결, 꺾을 때 흩어지는 물방울, 새어 나오는 숨 */
  function wake(dt) {
    if (mode !== "dive" || dt <= 0) return;
    const v = len(s.vx, s.vy);
    paddled(s.thrust);
    if ((swirl -= dt) < 0 && s.thrust > 0.3 && Math.abs(angDiff(her.chest, Math.atan2(u.y, u.x))) > FLICK) flick(v);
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
      glow(A.glow, q.x, q.y, 0.5 + q.k * 0.16, 0.65 * Math.exp(-q.age * 0.2) * clamp(q.age * 1.6)); // 뭉쳐 있을 때는 어둡게: 겹치면 하얗게 날아간다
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
      beat = 1 + ring.beat * 0.08,
      spent = D * (1 - s.breath); // 얕아져 물은 밝아지는데 숨은 바닥난다. 그래서 바닥날수록 시야가 조여들고, 심장이 뛸 때마다 한 번 더 조인다. 머리 위 수면의 빛은 남긴다
    iris(
      g,
      W,
      H,
      W / 2,
      H * (0.48 - 0.06 * spent),
      len(W, H) * lerp(0.62, 0.25, spent) * (1 - 0.06 * ring.beat * D),
      Math.min(0.95, 0.16 + 0.3 * night + 0.34 * D + 0.42 * spent * spent),
    );
    if (mode === "gone") {
      // 얼굴만 남기고 닫혔다가, 징과 함께 단번에 열린다. 한 번 번쩍 밝았다가 다시 가라앉아, 끝내 다 밝아지지는 않는다
      if (hold) iris(g, W, H, cam.X(her.J.hx), cam.Y(her.J.hy), 0.5 * px, 1);
      else {
        const k = ease.out2(clamp(last.lit / 0.7));
        g.fillStyle = `rgba(1,14,22,${0.42 * k})`;
        g.fillRect(0, 0, W, H);
        iris(g, W, H, x, y, 11 * px, 0.45 * k);
      }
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
    if (mode === "dive" || hold) tally.draw(g, x, y, r, W, H, ring.beat);
    else if (mode === "gone" && last.lit < FADE) tally.draw(g, x, y + 700 * last.lit ** 2, r, W, H, 0, 1 - last.lit / FADE);
    // 세로 화면에서는 솟구친 머리 위에, 하늘이 낮은 가로 화면에서는 물보라 옆에
    if (mode === "out" && !hold) payout(g, W, H, last, cam.Y(TOP) - cam.ppm * (W > H ? 2.4 : 3.2 + 1.6 * last.risk), W > H ? cam.ppm * 2.8 : 0);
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
      thrash();
      snd.play("kick", { g: 0.26, rate: 1.15 });
    },
    release(i) {
      if (i.kind !== "touch") return;
      Object.assign(tap, { x: i.x, y: i.y, till: tap.at + STROKE });
      poke = null;
    },
    move(i) {
      moved = t;
      if (poke && len(i.x - poke.x, i.y - poke.y) > STILL) poke = null;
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
