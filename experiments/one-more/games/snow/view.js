// 눈덩이. 규칙(sim)을 한 칸씩 돌리고, 일어난 일을 그림·소리·손맛으로 옮기는 곳.
//   sim.js 규칙   ball.js 공의 몸   cast.js 물체의 표정과 길가   fx.js 눈가루·파편   ending.js 박살 장면
//   camera.js 카메라   world.js 3차원 그리기   bake.js 무거운 재료 미리 만들기   hud.js 숫자와 비교선   ear.js 소리 연출   kinds.js 물체 이름표
import * as THREE from "../../vendor/three.module.min.js";
import { advance, drain, clamp, damp, inv, lerp, Shake, Clock } from "../../core/kit.js";
import { create, start, idle, step, hitR, FIELD, START, SWEET, RICH } from "./sim.js";
import { KINDS } from "./kinds.js";
import { World } from "./world.js";
import { bake } from "./bake.js";
import { Camera, pxPerU } from "./camera.js";
import { Ball } from "./ball.js";
import { Cast } from "./cast.js";
import { Fx } from "./fx.js";
import { Ending, FREEZE } from "./ending.js";
import { Hud } from "./hud.js";
import { Ear } from "./ear.js";
import { hex, GOLD } from "./materials.js";
import sounds from "./sounds.js";

// ---- 부수는 손맛: 닿는다 → 멈춘다 → 터진다 → 커진 몸을 잠깐 보여 준다 → 그제야 세상이 쪼그라든다
// 대박의 모든 것(멈춤·소리·빛·파편·흔들림)은 욕심의 크기 하나(m, 0~1)를 따라 함께 커진다
const STOP = [0.03, 0.05]; // 금색에서 멈칫하는 시간
const STOP_SWEET = [0.07, 0.2]; // 대박에서 멈추는 시간: 가장 작은 욕심 → 가장 큰 욕심
const SWELL = [0.1, 0.34]; // 터진 뒤 커진 몸을 그대로 보여 주는 초
const SHRINK = 9,
  SWELL_SHRINK = 0.8; // 세상이 쪼그라드는 빠르기: 평소, 몸을 보여 주는 동안
const EVE = 0.13; // 대박을 치기 이만큼 전부터 소리를 비운다(초)
const FLIPPED = 1; // 빨강이 금색으로 뒤집힌 지 이 안에 먹으면 욕심을 부린 것이다(초)
const SWOLLEN = 1.4; // 몸이 세상보다 이 배까지만 앞서 커진다
const TIER_STOP = 0.1; // 새 단계로 넘어서기 직전의 멈춤
const CRACK_DIM = 0.7; // "쩍" 하고 금이 간 순간의 어둠(될까 안 될까는 1). 박살과 함께 단번에 걷힌다
const FLIP = 9,
  FLIP_CALM = 2.5; // 새 단계의 하늘이 뒤집히는 빠르기
const GRAZE = 0.55; // 빨간 것과 이보다 가깝게(u) 스치면 서로 놀란다
const SHAKE = 22,
  SHAKE_CALM = 9;

// ---- 조작
const BEGIN_AFTER = 0.8; // 누르지 않아도 이만큼 움직이면 판이 시작된다
const KEY_REACH = 3.4,
  KEY_REST = 0.8; // 방향키: 누르는 동안 겨누는 거리, 놓았을 때 미끄러지는 거리
const PLAY_ALONE = 1.1; // 손을 떼고 이만큼 지나면 혼자 구불구불 논다(시작 전)

export default {
  gl: true,
  sounds,
  warm: bake,
  mount(kit) {
    const { input, calm } = kit;
    const world = new World(kit.canvas),
      hud = new Hud(kit.stage),
      ear = new Ear(kit.snd),
      cam = new Camera(calm);
    const ball = new Ball(),
      cast = new Cast(world, calm),
      fx = new Fx(world, calm),
      clock = new Clock(),
      shake = new Shake(calm ? SHAKE_CALM : SHAKE);
    if (calm) shake.calm = 0.4;

    let s = null,
      end = null,
      live = false,
      time = 0;
    let D = START,
      tally = START; // D 세상이 따라가는 지름, tally 숫자가 따라가는 지름(세상보다 먼저 오른다)
    let realm = 0,
      mood = 0,
      tint = null,
      bar = ""; // realm 지금 보이는 단계, mood 그리로 넘어가는 하늘 색(소수)
    const known = new Set(),
      gold = new Map(); // known 이번 판에 크게 부숴 본 물체들, gold 빨강이 금색으로 뒤집힌 때
    let booms = [],
      eve = 0; // booms 닿아서 멈춘 채 터지기를 기다리는 것들, eve 곧 칠 대박의 번호
    let best = null; // 넘어서야 할 내 기록(cm). 넘어선 뒤에는 null
    let aimX = 0,
      moved = 0,
      lastX = null,
      idleT = 0; // aimX 가고 싶은 자리(u)
    let near = 0,
      dark = 0,
      glow = 0; // 눈이 다가간 정도, 될까 안 될까의 어둠, 대박의 금빛(모두 0~1)
    let swell = 0,
      hold = 0; // 커진 몸을 보여 줄 남은 초, 그 대박의 세기
    let focus = { x: 0, z: 0, r: 5 },
      prevVx = 0;

    // ================================================================ 판의 시작
    function reset({ first, seed }) {
      aimX = first ? 0 : pointed();
      s = create(seed, aimX);
      if (first) idle(s);
      live = !first;
      end = null;
      best = kit.best;
      D = tally = s.D;
      realm = mood = near = dark = glow = swell = hold = eve = prevVx = moved = idleT = 0;
      lastX = null;
      booms = [];
      known.clear();
      gold.clear();
      clock.reset();
      shake.t = 0;
      world.clearFx();
      world.land(0);
      ball.reset();
      cast.reset();
      fx.reset();
      cam.reset(first);
      hud.reset();
      tint = world.setMood(0);
      paintBar();
      ear.reset(first);
      if (!first) launch();
    }
    /** 첫 입력: 놀던 공이 그대로 튀어 나간다 */
    function begin() {
      if (live) return;
      live = true;
      start(s);
      kit.started();
      launch();
    }
    function launch() {
      ball.jump(8.5);
      ball.pop.kick(5);
      cam.punch(60);
      fx.go(s);
      ear.go();
    }

    // ================================================================ 입력: 손가락이 있는 자리로 공이 간다
    const pointed = () => (input.seen ? clamp((input.x - kit.W / 2) / pxPerU(kit.W, kit.H), -FIELD, FIELD) : 0);
    function press() {
      idleT = 0;
      if (input.kind !== "key") aimX = pointed();
      if (live) {
        ear.tap();
        fx.dust(s.x, -s.z, 6, s.v);
      } else begin();
    }
    function move() {
      idleT = 0;
      if (input.kind === "key") return;
      const x = pointed();
      if (lastX !== null && Math.abs(x - lastX) > 0.02) moved += 1 / 60;
      lastX = aimX = x;
      if (!live && (moved > BEGIN_AFTER || input.down)) begin();
    }
    function steer(dt) {
      const ax = input.axis()[0];
      idleT += dt;
      if (ax) {
        aimX = clamp(s.x + ax * KEY_REACH, -FIELD, FIELD);
        idleT = 0;
        if (!live && (moved += dt) > BEGIN_AFTER) begin();
      } else if (input.kind === "key" && live) aimX = clamp(aimX, s.x - KEY_REST, s.x + KEY_REST);
      if (!live && idleT > PLAY_ALONE) aimX = Math.sin(time * 1.25) * 3.1 * Math.min(1, idleT - PLAY_ALONE);
      return { x: aimX / FIELD };
    }

    // ================================================================ 사건
    /** 이어 부순 열기(0~1): 하나는 덤덤하게, 셋째·넷째에서 확 달아오른다 */
    const heat = (n) => clamp((n - 1) / 3) ** 1.3;
    /** 욕심의 크기(0~1): 나와 꼭 같은 크기일수록, 박기 직전에 간신히 뒤집었을수록, 오래 이어 왔을수록. 열에 하나만 0.8 을 넘는다 */
    const greed = (e) =>
      e.peak
        ? clamp(
            0.42 * inv(SWEET, 1, e.ratio) +
              (e.close ? 0.45 : time - gold.get(e.id) < FLIPPED ? 0.13 : 0) +
              0.2 * (e.heat + inv(4, 12, e.chain)),
          )
        : 0;
    function onCrush(e) {
      e.heat = heat(e.chain);
      const big = clamp((e.ratio - 0.25) / 0.75),
        m = greed(e),
        first = e.ratio >= RICH && !known.has(e.kind),
        wait = e.ratio < RICH ? 0 : lerp(...(e.peak ? STOP_SWEET : STOP), e.peak ? m : big) * (calm ? 0.7 : 1);
      if (first) known.add(e.kind);
      cast.forget(e.id);
      ear.crush(e, KINDS[e.kind], wait, m, first);
      if (!wait) return boom({ e, big, m, first });
      clock.hit(wait);
      booms.push({ e, big, m, first, wait, D: s.D / e.grow });
      ball.pop.kick(-1 - 2.5 * m); // 터지기 직전에 움츠린다
      cam.punch(-60 * big);
      ball.hot = e.peak ? 1 : 0.4;
    }
    /** 터진다. 가벼운 것은 닿는 즉시, 묵직한 것은 멈춤이 풀리는 순간. */
    function boom({ e, big, m, first, tier }) {
      if (e) {
        const side = Math.sign(e.x - s.x) || 1;
        fx.crush(e, s, m, first);
        if (e.peak) {
          swell = lerp(...SWELL, m);
          hold = m;
          glow = 0.35 + 0.65 * m;
          shake.add(0.3 + 0.6 * m);
          shake.kick(-side * (4 + 9 * m), 8 + 14 * m);
          cam.punch(-20 - 50 * m);
          if (m > 0.4) cast.quake(s, m);
          ball.pop.kick(5.5 + 5.5 * m);
          kit.buzz(m > 0.6 ? [18, 20, 40] : 20);
        } else {
          const more = 1 + e.heat; // 이어 부술수록
          shake.add(0.05 + big ** 2 * 0.16 * more);
          shake.kick(-side * big * 4 * more, big * 6 * more);
          cam.punch(8 + big ** 2 * 36 * more);
          ball.pop.kick(1 + big * 4 * more);
          if (e.ratio >= RICH) kit.buzz(8);
        }
        if (e.ratio > 0.45) ball.jump(2.4 + big * 4.4);
        if (e.grow > 1.012) hud.bump(clamp((e.grow - 1) * 2 + m * 0.6), e.peak);
        if (s.wait ? big < 0.2 : e.ratio > 0.42)
          ball.hit(e.kind, e.S, new THREE.Vector3(e.x - s.x, Math.random() - 0.25, -(e.z - s.z) - 0.15));
      }
      if (tier) enter(tier);
    }
    /** 새 세상: 하늘과 땅빛이 단숨에 뒤집힌다. 새 땅은 공에서부터 금색 고리를 앞세워 번져 나간다. 뒤로 갈수록 크게 */
    function enter(n) {
      const k = lerp(0.45, 1, (n - 1) / 5);
      realm = n;
      ear.tier(n, k);
      world.sweep(n, s.x, -s.z, calm ? 0.35 : 1);
      fx.crown(s.x, 0.4, -s.z, 40 * k, 10 + 5 * k, s.v * 0.4);
      shake.add(0.3 + 0.35 * k);
      cam.punch(90 + 70 * k);
      ball.jump(5 + 3 * k);
      hud.bump(1, true);
      kit.buzz(30);
    }
    function onShatter() {
      clock.hit(FREEZE);
      booms = [];
      swell = 0;
      end = new Ending(s, ball);
      shake.add(1);
      shake.kick(end.side * 10, 22);
      cam.punch(-70);
      ear.die(KINDS[end.foe.k], end.foe.q);
      kit.buzz([30, 40, 90]);
      const pale = tint.fog.map((v) => Math.round((v * 0.5 + 0.5) * 255));
      kit.end({ ...end.words(), delay: 0.85, place: "bottom", ink: hex(tint.text), shade: `rgba(${pale},.86)` });
    }
    /** 달리는 도중에 내 기록을 넘는 순간: 숫자가 금빛으로 바뀌고 꽹과리가 자지러진다 */
    function onRecord() {
      best = null;
      hud.crown();
      ear.record();
      cam.punch(70);
      shake.add(0.2);
      world.ring(s.x, -s.z, 16, 0.7, 0.9, GOLD);
      kit.buzz([15, 25, 15]);
    }
    const on = {
      crush: onCrush,
      shatter: onShatter,
      /** 부순 것 덕에 넘어섰으면 그것이 터질 때 함께, 저절로 자라 넘어섰으면 한 박자 멈췄다가 */
      tier(e) {
        if (booms.length) booms.at(-1).tier = e.n;
        else {
          booms.push({ tier: e.n, wait: TIER_STOP, D: s.D });
          clock.hit(TIER_STOP);
          ear.hold(TIER_STOP);
        }
      },
      brink() {
        ear.brink();
      },
      slip() {
        ear.slip();
      },
      /** 빨간 것을 스쳤다: 가까울수록 상대가 화들짝 놀라 눈을 떨구고, 이쪽도 휘청인다 */
      graze(e) {
        const k = 1 - clamp(e.gap / GRAZE);
        ear.graze(e.side, k);
        shake.add(0.06 + 0.3 * k);
        shake.kick(-e.side * (3 + 13 * k), 0);
        if (!k) return;
        cast.startle(e.id, k);
        fx.shed(e.x, -e.z, 2 * e.q, k);
        cam.punch(-45 * k);
        if (k > 0.4) kit.buzz(8);
      },
      /** 이어지던 것이 끊겼다: 달아오른 몸이 푸시시 식는다 */
      cool(e) {
        ear.cool(e.n);
        if (e.n < 3) return;
        cam.punch(35);
        fx.steam(s, clamp(e.n / 8));
      },
    };

    // ================================================================ 매 프레임
    function frame(dt) {
      const g = clock.step(dt),
        x0 = s.x,
        z0 = s.z,
        u = steer(dt);
      time += dt;
      if (!s.over) advance(step, s, u, g);
      const turned = [];
      drain(s, (e) => (e.t === "turn" ? (gold.set(e.id, time), turned.push(e)) : on[e.t]?.(e)));
      if (turned.length) ear.turn(cast.turn(turned, booms[0]?.wait ?? 0));
      for (const b of booms) if ((b.wait -= dt) <= 0) boom(b);
      booms = booms.filter((b) => b.wait > 0);
      if (best && Math.min(tally, s.D) >= best + 0.1 && !s.over && !booms.length) onRecord();
      if (live && !end) hush();

      roll(dt, g, s.x - x0, s.z - z0);
      if (end) end.step(dt, fx, ear);
      cast.step(dt, s);
      world.stepFx(g || dt * 0.03);
      shake.step(dt);
      hud.step(dt, live && !end ? 1 : 0);
      breathe(dt);
      if (end) cam.settle(dt, kit.W, kit.H, kit.free, end);
      else cam.follow(dt, kit.W, kit.H, s, { live, near, focusX: focus.x, lean: ball.lean });
      ear.frame(dt, s, { live, dark, side: s.vx / 14, stop: g === 0 });
      if (!kit.blind) draw(dt);
    }
    /** 곧 대박을 칠 참이면 그 직전부터 소리를 비운다 */
    function hush() {
      const o = s.obj.find((o) => {
        const q = o.S / s.D,
          dz = o.z - s.z,
          dx = o.x - s.x - s.vx * 0.05,
          R = hitR(o.k, q);
        return q > SWEET && q <= 1 && dz > 0 && dz < 8 && Math.abs(dx) < R && dz - Math.sqrt(R * R - dx * dx) < s.v * s.pace * EVE;
      });
      if (o && o.id !== eve) ear.hold(EVE);
      eve = o?.id ?? 0;
    }

    /** 공이 구르고, 눈이 튀고, 자국이 남는다 */
    function roll(dt, g, dx, dz) {
      const real = booms.length ? booms[0].D : s.D;
      if (swell > 0 && !booms.length && (swell -= dt) <= 0) cam.punch(40 + 80 * hold); // 이제 세상이 물러난다
      D = damp(D, real, swell > 0 && real < D * SWOLLEN ? SWELL_SHRINK : SHRINK, g);
      tally = damp(tally, real, 7, dt);
      if (Math.abs(D / real - 1) < 5e-4) D = real;
      world.roll(dx, -dz, s.D);
      ball.step(dt, g, s, dx, dz, D);
      if (ball.landed) {
        fx.dust(s.x, -s.z, 8, s.v);
        ear.land();
      }
      for (const o of ball.thumps) {
        fx.step(s.x, -s.z, 0.45);
        ear.thump(o.size);
      }
      const cut = clamp(Math.abs(s.vx - prevVx) / Math.max(dt, 1e-3) / 260);
      prevVx = s.vx;
      if (!g || s.over) return;
      fx.spray(g, s, s.vx / 14, cut, ball.hop < 0.25);
      if (cut > 0.55 && Math.abs(s.vx) > 4) ear.skid(cut, s.x / FIELD);
      world.mark(s.x, -s.z, s.D);
    }

    /** 하늘·안개 색, 될까 안 될까의 어둠, 대박의 금빛 */
    function breathe(dt) {
      mood = damp(mood, realm, calm ? FLIP_CALM : FLIP, dt);
      if (Math.abs(mood - realm) < 0.004) mood = realm;
      tint = world.setMood(mood);
      paintBar();
      // 어둠은 터지는 순간까지 붙잡았다가 단번에 걷히고, 다가간 눈은 커진 몸을 다 보여 준 뒤에야 물러난다
      const tight = !end && (s.brink || booms.some((b) => b.e?.close)),
        crack = end && end.t < 0,
        close = tight ? 1 : end ? 0 : booms.length ? (booms[0].m ?? 0) * 0.7 : swell > 0 ? hold : 0;
      dark = damp(dark, tight ? 1 : crack ? CRACK_DIM : 0, tight || crack ? 26 : swell > 0 || end ? 45 : 10, dt);
      near = damp(near, close, close > near ? 26 : 6, dt);
      glow = damp(glow, 0, 7, dt);
      if (dark < 0.004) dark = 0;
      if (near < 0.004) near = 0;
      const o = (crack && end.foe.id) || (s.brink && !end) ? s.obj.find((o) => o.id === (end ? end.foe.id : s.brink)) : null;
      if (o)
        focus = { x: (o.x + s.x) / 2, z: -(o.z + s.z) / 2, r: 2.6 + (Math.hypot(o.x - s.x, o.z - s.z) + 2 * (o.S / s.D)) / 2 };
      else if (!dark) focus.x = s.x;
    }
    function paintBar() {
      const h = hex(tint.top);
      if (h !== bar) kit.tone({ bar: (bar = h), "bar-ink": hex(tint.ink) });
    }

    // ================================================================ 그리기
    function draw(dt) {
      const whole = !end || end.t < 0,
        real = booms.length ? booms[0].D : s.D,
        crack = end && whole ? 1 : 0;
      const matrix = ball.shape(s, clamp(real / D, 1, SWOLLEN), crack * Math.sin(time * 300) * 0.02);
      if (whole) ball.paint(world);
      cast.paint(s, D, tint, time, end);
      for (const b of booms) if (b.e) cast.struck(b.e, D, time, b.m);
      end?.paint(world);
      world.draw(
        {
          ball: { x: s.x, y: ball.y, z: -s.z },
          ballM: whole ? matrix : null,
          ballR: clamp(real / D, 1, SWOLLEN),
          crack,
          D,
          eye: cam.eye,
          look: cam.look,
          fov: cam.fov * (1 - shake.z * 0.6),
          roll: cam.roll + shake.r,
          shiftX: shake.x,
          shiftY: shake.y,
          vel: end ? 0.8 : s.v * s.pace,
          hot: ball.hot,
          dim: dark * (calm ? 0.5 : 1),
          glow: glow * (calm ? 0.3 : 1),
          focus,
        },
        dt,
      );
      hud.clear();
      hud.number(tally, tint.ink);
      if (end && end.t > 0.35) hud.compare(end.lines((x, y) => world.project(x, y, end.z)));
    }

    // ================================================================ 껍데기와의 약속
    function resize() {
      world.resize(kit.W, kit.H, kit.dpr);
      hud.resize(kit.W, kit.H, kit.dpr);
      if (s && tint && !kit.blind) draw(0);
    }
    world.resize(kit.W, kit.H, kit.dpr);
    hud.resize(kit.W, kit.H, kit.dpr);
    return {
      reset,
      frame,
      press,
      move,
      resize,
      release() {},
      sim: () => s,
      drive(u) {
        input.fake({ x: kit.W / 2 + u.x * FIELD * pxPerU(kit.W, kit.H), y: kit.H * 0.8, down: true });
      },
      destroy() {
        ear.stop();
        hud.destroy();
        world.destroy();
      },
    };
  },
};
