// 눈덩이. 규칙(sim)을 한 칸씩 돌리고, 일어난 일을 그림·소리·손맛으로 옮기는 곳.
//   sim.js 규칙   ball.js 공의 몸   cast.js 물체의 표정과 길가   fx.js 눈가루·파편   ending.js 박살 장면
//   camera.js 카메라   world.js 3차원 그리기   hud.js 숫자와 비교선   ear.js 소리 연출   kinds.js 물체 이름표
import * as THREE from "../../vendor/three.module.min.js";
import { advance, drain, clamp, damp, lerp, Shake, Clock } from "../../core/kit.js";
import { create, start, idle, step, FIELD, SWEET, RICH } from "./sim.js";
import { KINDS } from "./kinds.js";
import { World } from "./world.js";
import { Camera, pxPerU } from "./camera.js";
import { Ball } from "./ball.js";
import { Cast } from "./cast.js";
import { Fx } from "./fx.js";
import { Ending, FREEZE } from "./ending.js";
import { Hud } from "./hud.js";
import { Ear } from "./ear.js";
import { hex, GOLD } from "./materials.js";
import sounds from "./sounds.js";

// ---- 부수는 손맛
const STOP = [0.035, 0.105]; // 멈칫하는 시간: 작은 것 → 나만 한 것
const STOP_CLOSE = 0.15; // 간신히 부순 것
const HEAVY = 0.7; // 이 위로는 "닿는다 → 멈춘다 → 터진다"
const SHRINK = 9; // 커진 뒤 세상이 쪼그라드는 빠르기(0.25초쯤)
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
  mount(kit) {
    const { input, calm } = kit;
    const world = new World(kit.canvas),
      hud = new Hud(kit.stage),
      ear = new Ear(kit.snd),
      cam = new Camera(calm);
    const ball = new Ball(),
      cast = new Cast(world),
      fx = new Fx(world, calm),
      clock = new Clock(),
      shake = new Shake(calm ? SHAKE_CALM : SHAKE);
    if (calm) shake.calm = 0.4;

    let s = null,
      end = null,
      live = false,
      time = 0;
    let D = 10,
      mood = 0,
      tint = null,
      bar = ""; // D 화면이 따라가는 지름, mood 하늘 색의 단계(소수)
    let booms = [],
      known = new Set(); // booms 닿아서 멈춘 채 터지기를 기다리는 것들, known 이번 판에 크게 부숴 본 물체들
    let best = null; // 넘어서야 할 내 기록(cm). 넘어선 뒤에는 null
    let aimX = 0,
      moved = 0,
      lastX = null,
      idleT = 0; // aimX 가고 싶은 자리(u)
    let near = 0,
      focus = { x: 0, z: 0, r: 5 },
      prevVx = 0; // near 될까 안 될까(0~1)

    // ================================================================ 판의 시작
    function reset({ first, seed }) {
      s = create(seed);
      if (first) idle(s);
      live = !first;
      end = null;
      best = kit.best;
      D = s.D;
      mood = near = prevVx = moved = idleT = 0;
      lastX = null;
      booms = [];
      known.clear();
      clock.reset();
      shake.t = 0;
      world.clearFx();
      ball.reset();
      cast.reset();
      fx.reset();
      cam.reset(first);
      hud.reset();
      tint = world.setMood(0);
      paintBar();
      aimX = first ? 0 : pointed();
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
    function onCrush(e) {
      const q = e.ratio,
        big = clamp((q - 0.25) / 0.75),
        first = q >= RICH && !known.has(e.kind);
      if (first) known.add(e.kind);
      cast.forget(e.id);
      const stop =
          q < 0.5 ? 0 : (e.close ? STOP_CLOSE : lerp(STOP[0], STOP[1], big * big) * (first ? 1.25 : 1)) * (calm ? 0.7 : 1),
        wait = q >= HEAVY ? stop : 0;
      if (stop) clock.hit(stop);
      ear.crush(e, KINDS[e.kind], wait, first);
      if (wait) {
        booms.push({ e, big, first, wait, D: s.D / e.grow });
        shake.add(0.12);
        cam.punch(-60 * big);
        ball.hot = q > SWEET ? 1 : 0.4;
      } else boom({ e, big, first });
    }
    /** 터진다. 가벼운 것은 닿는 즉시, 묵직한 것은 멈춤이 풀리는 순간. */
    function boom({ e, big, first }) {
      const q = e.ratio,
        sweet = q > SWEET,
        side = Math.sign(e.x - s.x) || 1;
      fx.crush(e, s, first);
      shake.add(0.06 + big ** 2 * (sweet ? 0.6 : 0.38));
      shake.kick(-side * big * 5, big * 9);
      cam.punch(8 + big ** 2 * (sweet ? 120 : 60));
      ball.pop.kick(1 + big * 5 + (sweet ? 2.5 : 0));
      if (q > 0.45) ball.jump(2.4 + big * 4.4);
      if (e.grow > 1.012) hud.bump(clamp((e.grow - 1) * 4), sweet);
      if (sweet) kit.buzz(e.close ? [18, 20, 40] : 22);
      else if (q > 0.7) kit.buzz(10);
      if (s.wait ? big < 0.2 : q > 0.42)
        ball.hit(e.kind, e.S, new THREE.Vector3(e.x - s.x, Math.random() - 0.25, -(e.z - s.z) - 0.15));
    }
    function onShatter() {
      clock.hit(FREEZE);
      booms = [];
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
      tier(e) {
        ear.tier(e.n);
        cam.punch(130);
        world.ring(s.x, -s.z, 26, 1, 0.9);
      },
      brink(e) {
        ear.brink(e.q);
      },
      slip() {
        ear.slip();
      },
      graze(e) {
        ear.graze(e.side, e.q, e.gap);
        shake.add(0.12);
        shake.kick(-e.side * 5, 0);
      },
      cool(e) {
        ear.cool(e.n);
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
      drain(s, (e) => (e.t === "turn" ? turned.push(e) : on[e.t]?.(e)));
      if (turned.length) ear.turn(cast.turn(turned, booms[0]?.wait ?? 0));
      for (const b of booms) if ((b.wait -= dt) <= 0) boom(b);
      booms = booms.filter((b) => b.wait > 0);
      if (best && Math.min(D, s.D) >= best + 0.1 && !s.over && !booms.length) onRecord();

      roll(dt, g, s.x - x0, s.z - z0);
      if (end) end.step(dt, fx, ear);
      cast.step(dt, s);
      world.stepFx(g || dt * 0.03);
      shake.step(dt);
      hud.step(dt, live && !end ? 1 : 0);
      breathe(dt);
      if (end) cam.settle(dt, kit.W, kit.H, end);
      else cam.follow(dt, kit.W, kit.H, s, { live, near, focusX: focus.x, lean: ball.lean });
      ear.frame(dt, s, { live, near, side: s.vx / 14, stop: g === 0 });
      if (!kit.blind) draw(dt);
    }

    /** 공이 구르고, 눈이 튀고, 자국이 남는다 */
    function roll(dt, g, dx, dz) {
      const real = booms.length ? booms[0].D : s.D;
      D = damp(D, real, SHRINK, g);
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

    /** 하늘·안개 색과, 될까 안 될까의 어둠 */
    function breathe(dt) {
      mood = damp(mood, s.tier, 1.6, dt);
      if (Math.abs(mood - s.tier) < 0.004) mood = s.tier;
      tint = world.setMood(mood);
      paintBar();
      near = damp(near, s.brink ? 1 : 0, s.brink ? 26 : 10, dt);
      if (near < 0.004) near = 0;
      const o = s.brink && s.obj.find((o) => o.id === s.brink);
      if (o)
        focus = { x: (o.x + s.x) / 2, z: -(o.z + s.z) / 2, r: 2.6 + (Math.hypot(o.x - s.x, o.z - s.z) + 2 * (o.S / s.D)) / 2 };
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
      const matrix = ball.shape(s, clamp(real / D, 1, 1.35), crack * Math.sin(time * 300) * 0.02);
      if (whole) ball.paint(world);
      cast.paint(s, D, tint, time, end);
      for (const b of booms) cast.struck(b.e, D, time);
      end?.paint(world);
      world.draw(
        {
          ball: { x: s.x, y: ball.y, z: -s.z },
          ballM: whole ? matrix : null,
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
          dim: near * (calm ? 0.5 : 1),
          focus,
        },
        dt,
      );
      hud.clear();
      hud.number(D, tint.ink);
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
