// 무궁화 — 모든 것을 잇는 곳.  입력 → 규칙(sim.js) → 사건 → 연기·소리·입자·카메라 → 그리기
//   actor 쥐의 연기 · watcher 부엉이의 연기 · camera · sky/field 배경 · bursts/fx 입자 · speed 속도 줄 · hud 글자 · audio 소리
import { advance, drain, Shake, Clock, Floaters, Flash, clamp, lerp, damp, ease, R, TAU, comma } from "../../core/kit.js";
import { create, step, LETTERS, RULE } from "./sim.js";
import { css, mix } from "./paint.js";
import { daylight, FLARE, BACKLIT } from "./palette.js";
import { Camera } from "./camera.js";
import { Sky } from "./sky.js";
import { Field } from "./field.js";
import { Watcher } from "./watcher.js";
import { Actor } from "./actor.js";
import { Wardrobe } from "./wardrobe.js";
import { Speed } from "./speed.js";
import { Fx, drawFire, fireColors } from "./fx.js";
import { Bursts } from "./bursts.js";
import { bakeFlower, drawFlower, PINK } from "./flower.js";
import { graves, marks, stems } from "./marks.js";
import { Hud, CREAM, INK } from "./hud.js";
import { Audio } from "./audio.js";
import { TALL, TOP } from "./owl.js";
import sounds from "./sounds.js";

const { sin, max, min } = Math;
const M = 0.6; //                    1m 가 그림 세계에서 몇 단위인가(쥐 키 = 1)
const CLUTCH = 0.7; //               고개가 돌아가는 동안 아직 미끄러지고 있으면 시간이 이만큼 느려진다("제발!")
const LOOK_WAIT = 0.09; //           눈빛이 들판 끝까지 하얗게 덮는 데 걸리는 시간
/** 잡힌 뒤의 시간표(초): 멈춤 → 덮침 → 삼킴(새까매짐) → 다시 밝아지며 꽃 */
const CATCH = { stop: 0.08, swallow: 0.43, wake: 0.56, bloom: 0.42 };
/** 끝난 뒤의 구도(화면 높이 비율). 아래쪽은 결과 글자가 덮으므로 주인공을 위로 올린다. */
const AFTER = {
  tall: { flower: { hor: 0.42, zoom: 0.9, F: 0.72, foot: 0.62 }, dawn: { hor: 0.44, zoom: 0.94, F: 0.86, foot: 0.655 } },
  wide: { flower: { hor: 0.4, zoom: 0.7, F: 0.6, foot: 0.55 }, dawn: { hor: 0.4, zoom: 0.72, F: 0.66, foot: 0.58 } },
};
const GLINT = "255,248,205"; //      눈빛 색
const EYES = 84; //                 부엉이 눈의 높이(owl.js 의 단위)

export default {
  sounds,
  mount(kit) {
    const { snd, input } = kit;
    const cam = new Camera(),
      sky = new Sky(),
      field = new Field(),
      watcher = new Watcher(),
      speed = new Speed(),
      fx = new Fx(),
      bursts = new Bursts(fx),
      hud = new Hud(),
      audio = new Audio(snd);
    const clock = new Clock(),
      shake = new Shake(20),
      flash = new Flash(),
      pops = new Floaters();
    const actor = new Actor({
      foot: (m, q) => {
        bursts.foot(m, q);
        audio.foot(q);
        shake.add(0.012 + 0.075 * q * q);
      },
      skid: (k, dt) => {
        bursts.skid(k, s.v * M, dt);
        skids.at(-1).to = cam.z;
      },
      sweat: () => bursts.sweat(actor.mouse.headAt()),
    });
    const mouse = actor.mouse,
      wardrobe = new Wardrobe(tailor);
    if (kit.calm) shake.calm = flash.calm = 0.35;

    let W = 0,
      H = 0,
      sharp = 0; //             지금 그림들을 구운 배율(dpr)
    let s, pal; //              규칙 상태, 지금 시각의 색
    let held, tapped; //        누르고 있나, 방금 눌렸나(한 프레임보다 짧은 톡도 놓치지 않게)
    let started, t; //          시작했나, 흐른 시간
    let lit, sweep, day; //     눈빛 0..1, 눈빛이 들판을 덮은 정도, 시각 0..10
    let jolt, hot, trot; //     글자 박자의 들썩임, 방금 붙은 불, 다음 50m 말뚝
    let mute; //                눈을 뜨면 노래 글자도 사라진다(1 = 안 보임)
    let skids; //               미끄러진 자국 [{ from, to, w }]
    let best, passed; //        이번 판을 시작할 때의 최고 기록, 깃발을 지났나
    let overT, dawnT, bloomed; // 끝난 뒤 흐른 시간(-1 이면 아직), 새벽, 꽃이 핀 정도
    let toneN, bar;

    // ---- 크기와 옷
    document.fonts.load('40px "Black Han Sans"', "무궁화꽃이피었습니다0123456789,m초.").then(() => W && hud.bake(sharp));
    function tailor(r) {
      const p = daylight(r);
      return [
        field.prep(p),
        watcher.owl.prep(p, watcher.big * 1.05 * sharp),
        mouse.prep(p, BACKLIT, H * 0.19 * sharp),
        { jobs: [], commit: () => (pal = p) },
      ];
    }
    function resize() {
      // 버거운 기기에서는 껍데기가 판 도중에 해상도만 낮춘다. 이미 구운 그림이 더 고우니 그대로 쓴다(다시 구우면 멈칫한다).
      if (W === kit.W && H === kit.H && kit.dpr <= sharp) return;
      W = kit.W;
      H = kit.H;
      sharp = kit.dpr;
      cam.resize(W, H);
      sky.resize(W, H);
      field.resize(W, H, sharp);
      watcher.resize(W, H, cam.stillHor, sky.R);
      hud.resize(W, H);
      bakeFlower(H * 0.2 * sharp);
      if (document.fonts.check('40px "Black Han Sans"', "무")) hud.bake(sharp);
      const { due } = wardrobe;
      wardrobe.clear();
      wardrobe.wear(due);
      pal = daylight(due);
      if (cam.end) cam.settle(AFTER[H > W ? "tall" : "wide"][dawnT >= 0 ? "dawn" : "flower"]);
    }

    function reset({ first, seed }) {
      s = create(seed);
      s.ev.length = 0; // 첫 round 사건은 필요 없다
      for (const q of [clock, cam, watcher, actor]) q.reset();
      for (const q of [fx, hud, pops]) q.clear();
      held = tapped = false;
      started = !first;
      t = lit = sweep = day = jolt = hot = mute = bloomed = toneN = 0;
      trot = 1;
      skids = [];
      best = kit.best;
      passed = !best;
      overT = dawnT = -1;
      bar = "";
      wardrobe.wear(0);
      if (W !== kit.W || H !== kit.H) resize();
      pal = daylight(0);
      bursts.at(0, tailTip(), pal, H);
      audio.begin();
    }

    // ---- 입력: 이벤트가 온 그 순간 자세·소리·흙이 함께 튄다
    function press() {
      if (held || s.over) return;
      if (!started) {
        started = true;
        kit.started();
      }
      held = tapped = true;
      const k = 1 - clamp(s.v / 60); // 이미 달리던 중이면 작게
      actor.set("run");
      mouse.v.lean += 15 * k;
      mouse.v.sq += 12 * k;
      cam.punch.kick(-20 * k);
      cam.lag.kick(9 * k);
      shake.kick(0, 0.12 * k);
      bursts.kick(k);
      audio.kick(k);
    }
    function release() {
      if (!held) return;
      held = false;
      if (s.over) return;
      if (s.v < 3 && !tapped) return actor.set("idle");
      const k = clamp(s.v / 70);
      actor.set("slide");
      mouse.v.lean -= 16 * (0.4 + k);
      mouse.v.sq -= 5 * k;
      cam.punch.kick(16 * k);
      cam.lag.kick(-9 * k);
      shake.add(0.16 + 0.3 * k);
      shake.kick(0, -0.3 * k);
      audio.brake(k);
      skids.push({ from: cam.z, to: cam.z, w: 0.05 + 0.03 * k });
      if (skids.length > 5) skids.shift();
    }
    function move() {
      actor.glance = clamp((input.x - W / 2) / (W / 2), -1, 1);
    }
    /** 방향키·WASD 도 누르기로 친다. */
    function keys() {
      const [x, y] = input.axis();
      if ((x || y) && !keys.on) {
        keys.on = true;
        press();
      } else if (keys.on && !x && !y) {
        keys.on = false;
        release();
      }
    }

    // ---- sim 사건
    const on = {
      round: () => hud.drop(),
      syl(e) {
        const p = (s.round - 1) / (RULE.rounds - 1),
          last = e.i === 9;
        hud.sing(e.i);
        watcher.beat(e.i, p);
        audio.sing(e.i, e.dur, s.round);
        jolt = 1;
        shake.add(0.05 + 0.1 * p + (last ? 0.1 : 0));
      },
      turn() {
        watcher.turn();
        audio.turn();
      },
      open(e) {
        lit = 1;
        sweep = 0;
        watcher.look(e.near);
        actor.freeze(e.near);
        audio.open(e.near, s.song.close - s.song.open);
        shake.kick(0, 0.25);
        cam.punch.kick(e.near ? 22 : 13);
        clock.hit(e.near ? 0.06 : 0.03);
        wardrobe.prepare(s.round); // 다음 라운드의 옷을 미리 짓는다
      },
      sweet(e) {
        close();
        hot = 1;
        const double = e.add > 1,
          [x, y] = [W / 2, cam.project(0, 1.75, 0)[1]];
        pops.add(max(0.01, e.spare).toFixed(2) + "초", x, y, {
          size: double ? 54 : 42,
          color: double ? "#fff0b0" : CREAM,
          stroke: double ? PINK : INK,
          font: '"Black Han Sans"',
          life: 1,
          vy: -70,
          rot: R(-0.06, 0.06),
        });
        shake.add(0.3 + 0.07 * e.n);
        cam.punch.kick(-16 - 3 * e.n);
        flash.hit(fireColors(e.n)[0], 0.3 + 0.05 * e.n, 13);
        bursts.ignite(e.n);
        audio.sweet(e.n, e.add);
        kit.buzz(double ? [12, 30, 24] : 16);
      },
      safe(e) {
        close();
        if (e.lost) bursts.fizzle();
        audio.safe(e.lost);
      },
      stop(e) {
        const k = clamp(e.from / 70);
        if (actor.act === "slide") actor.set("stop");
        mouse.v.lean += 13 * (0.3 + k);
        mouse.v.sq -= 4 * k;
        cam.lag.kick(6 * k);
        shake.kick(0, 0.2 * k);
        bursts.stop(k);
        audio.stop(k);
      },
      caught(e) {
        overT = 0;
        graves.push(s.x);
        lit = sweep = 1;
        watcher.catch();
        actor.set("caught");
        clock.hit(CATCH.stop);
        audio.caught(CATCH.stop);
        kit.buzz([20, 60, 120]);
        const sec = (v) => max(0.01, v).toFixed(2),
          line = {
            late: `${sec(e.late)}초 늦었다`,
            held: `${sec(e.held)}초 전에만 놓았어도`,
            moved: `${sec(e.wait)}초만 더 참았으면`,
          }[e.why];
        const lost = Math.floor(s.x) - Math.floor(s.value); // 달리는 동안 보던 숫자와 꼭 맞게
        finish(line, lost ? `+${comma(lost)}m가 날아갔다` : "");
      },
      dawn(e) {
        overT = dawnT = 0;
        pops.clear();
        actor.set("cheer");
        wardrobe.wear(RULE.rounds);
        audio.dawn();
        finish(`${e.spare.toFixed(1)}초는 더 달릴 수 있었다`);
      },
    };
    function finish(line, sub = "") {
      kit.end({ value: s.value, score: comma(Math.floor(s.value)), unit: "m", line, sub, delay: 0.9 });
    }
    /** 부엉이가 다시 돌아선다. 살아남은 거리가 쾅 찍힌다. */
    function close() {
      watcher.turnBack();
      hud.stamp();
      wardrobe.wear(s.round - 1);
      if (!held) actor.set("phew");
    }

    // ---- 매 프레임
    function frame(real) {
      keys();
      const dt = clock.step(real) * (s.phase === "turn" && s.v > 1 && !held && !s.over ? CLUTCH : 1);
      t += real;
      sky.t = field.t = t;
      if (started && !s.over) advance(step, s, { down: held || tapped }, dt);
      if (dt > 0) tapped = false;
      cam.z = s.x * M;
      drain(s, (e) => on[e.t]?.(e));
      animate(real, dt);
      if (overT >= 0) afterwards(real);
      if (!kit.blind) draw();
    }
    function animate(real, dt) {
      const look = s.phase === "look" && !s.over,
        bust = s.bust && overT < CATCH.wake,
        v = s.over ? 0 : s.v;
      cam.step(real, v, look, t);
      bursts.at(cam.z, tailTip(), pal, H);
      actor.step(dt, { v, q: cam.q, fire: s.fire });
      lit = damp(lit, look || bust ? 1 : 0, look ? 60 : 16, real);
      if (look || bust) sweep = min(1, sweep + real / LOOK_WAIT);
      hot = damp(hot, 0, 3.2, real);
      jolt = damp(jolt, 0, 9, real);
      mute = look || bust ? min(1, mute + real / 0.1) : 0;
      day = hour();
      const near = clamp((s.round - 1 + clamp((s.x - s.safeX) / 140) * 0.9) / (RULE.rounds - 1));
      watcher.step(real, dt, { looking: look, since: s.t - s.song.open, near, bust: s.bust && !cam.end, dawn: dawnT });
      if (s.fire && dt > 0 && !s.over) bursts.burn(s.fire, v, v * M, actor.act === "run", dt);
      milestones(v);
      audio.frame({
        v,
        q: cam.q,
        slide: actor.act === "slide",
        fire: s.fire,
        night: clamp(day - 2) * clamp(9.6 - day),
        song: s.sung / LETTERS.length,
        alive: started && !s.over,
        dt: real,
      });
      hud.step(real);
      fx.step(dt || real * 0.02);
      for (const q of [pops, shake, flash]) q.step(real);
      if (++toneN % 4 === 0) paintBar();
    }
    /** 시각: 라운드 숫자가 곧 하루의 시간. 노래하는 동안에도 조금씩 흐른다. */
    function hour() {
      if (dawnT >= 0) return lerp(9.2, 10, ease.out2(clamp(dawnT / 0.8)));
      if (!started) return 0;
      const o = s.song;
      return s.round - 1 + 0.5 * (s.phase === "song" ? clamp((s.t - o.at[0]) / (o.end - o.at[0])) : 1);
    }
    function milestones(v) {
      if (s.x > trot * 50) {
        trot++;
        audio.post(cam.q);
      }
      if (passed || s.x < best) return;
      passed = true;
      audio.flag();
      bursts.flag(best * M, v * M);
    }
    function tailTip() {
      const q = mouse.tail.at(-1);
      return { x: q.x, y: q.y, z: cam.z + q.z };
    }
    /** 위쪽 막대를 하늘색에 맞춘다. */
    function paintBar() {
      const c = css(mix(daylight(day).skyT, "#0b1f1d", lit * 0.84));
      if (c === bar) return;
      bar = c;
      kit.tone({ bar: c, "bar-ink": day > 9.6 ? "#5b1f33" : "#fff3e4" });
    }

    // ---- 끝난 뒤
    function afterwards(real) {
      const was = overT,
        shape = AFTER[H > W ? "tall" : "wide"],
        at = (sec) => was < sec && overT >= sec;
      overT += real;
      if (dawnT >= 0) {
        dawnT += real;
        cam.settle(shape.dawn, dawnT / 0.7);
        bursts.shower(real);
        return;
      }
      if (at(CATCH.stop)) shake.add(1);
      if (at(CATCH.swallow)) {
        audio.swallow();
        actor.set("gone");
        fx.clear();
        shake.add(0.8);
      }
      if (at(CATCH.wake)) {
        // 새까만 사이에 구도를 바꾼다
        cam.settle(shape.flower);
        lit = 0;
        watcher.reset();
        watcher.puff.kick(14); // 꿀꺽
        bursts.at(cam.z, tailTip(), pal, H);
        bursts.feathers();
        audio.bloom();
      }
      if (overT > CATCH.wake) bloomed = min(1, bloomed + real / CATCH.bloom);
    }

    // ---- 그리기
    const seen = (x, y, dz) => cam.project(x, y, dz),
      world = (x, y, z) => cam.project(x, y, z - cam.z); // 쥐 기준 / 세계 기준
    function draw() {
      wardrobe.work();
      const g = kit.g,
        white = lit * (sweep >= 1 ? 1 : 0.35),
        smear = s.over ? 0 : min(1.6, (s.v * M) / 60); // white: 들판이 바랜 정도, smear: 셔터가 열린 동안 지나간 거리
      const light = daylight(day),
        owl = watcher.spot(cam.hor, cam.zoom),
        rush =
          s.bust && overT > CATCH.stop && overT < CATCH.wake ? clamp((overT - CATCH.stop) / (CATCH.swallow - CATCH.stop)) : -1;
      g.save(); // 하늘과 땅이 화면보다 넉넉히 넓게 칠해지므로 따로 지우지 않는다
      shake.apply(g, W / 2, H * 0.6);

      sky.draw(g, light, { hor: cam.hor, zoom: cam.zoom, r: day, lit });
      if (lit > 0.05) beams(g, owl);
      field.ground(g, pal, cam, white, smear);
      sky.knoll(g, light, ...owl, cam.hor, lit);
      if (rush < 0) watcher.draw(g, owl);
      if (lit > 0.05 && rush < 0 && watcher.open > 0.1) glare(g, owl);

      const things = field.things(cam, marks({ M, x: s.x, t, best, p: pal, lit: white, fresh: s.bust, dawn: dawnT, cz: cam.z }));
      let n = 0;
      const between = (a, b) => {
        for (; n < things.length && things[n].z - cam.z >= b; n++) field.thing(g, pal, cam, things[n], white, smear);
      };
      fx.soil =
        white > 0.5
          ? [css(mix(FLARE.soilNear, FLARE.shade, 0.28)), "#ffffff"]
          : [css(mix(pal.soilNear, pal.soilFar, 0.8)), css(mix(pal.soilFar, pal.belly, 0.34))];
      field.rows(g, cam, false, white, smear, between);
      fx.draw(g, world, cam.z, false);
      if (actor.act !== "gone") hero(g, white);
      else if (cam.end) flower(g);
      field.rows(g, cam, true, white, smear, between);
      fx.draw(g, world, cam.z, true);
      const rush01 = clamp((s.v - 14) / 50);
      if (rush01 > 0 && !s.over) speed.sides(g, cam, pal, s.v * M, rush01, W > H ? 5 : 2.4);

      letters(g);
      pops.draw(g);
      g.restore();
      g.globalCompositeOperation = "screen"; // 불빛이 번쩍: 뿌옇게 덮지 않고 밝히기만 한다
      flash.draw(g, W, H);
      g.globalCompositeOperation = "source-over";
      if (rush >= 0) swoop(g, owl, rush);
    }
    function letters(g) {
      const z = cam.end ? cam.end.zoom : 1,
        hor = cam.stillHor,
        [, y, k] = watcher.spot(hor, z, true);
      hud.wrap(sky.R * z, W / 2, sky.discY(hor, z), y - k * (TOP / TALL) - (cam.end ? hud.size : 0)); // 끝난 뒤에는 시간 띠가 들어갈 틈까지
      if (!cam.end) hud.distance(g, s.x, s.over ? 0 : cam.q, clamp((s.x - s.safeX) / 90) * (s.over && !s.bust ? 0 : 1));
      if (dawnT >= 0) return;
      hud.song(g, s.phase === "song" && !s.over ? s.sung - 1 : -1, jolt, 1 - mute);
      if (cam.end) hud.verdict(g, s, overT - CATCH.wake);
    }
    /** 쥐와 그 자국·그림자·불 */
    function hero(g, white) {
      speed.ground(g, cam, pal, s.over ? 0 : s.v * M, white);
      tracks(g, white);
      const long = lerp(1.25, 2.3, white),
        ink = css(white > 0.5 ? FLARE.shade : mix(pal.soilNear, "#120c0a", 0.42)); // 빛을 앞에서 받아 카메라 쪽으로 늘어지는 그림자
      mouse.draw(g, (x, y, z) => cam.project(x, 0, z - max(0, y) * long), ink);
      mouse.draw(g, seen, white > 0.5 ? "dark" : "skin", actor.tremble);
      drawFire(
        g,
        mouse.tail.map((q) => seen(q.x, q.y, q.z)),
        s.fire,
        hot,
        t,
      );
    }
    /** 뒤꿈치로 버틴 두 줄 */
    function tracks(g, white) {
      g.fillStyle = css(white > 0.5 ? mix(FLARE.soilNear, FLARE.shade, 0.55) : mix(pal.soilNear, "#120c0a", 0.34));
      for (const k of skids) {
        const a = max(k.from - cam.z, 0.5 - cam.D),
          b = min(k.to - cam.z, 40) + 0.3;
        if (b <= a) continue;
        for (const m of [-0.16, 0.16]) {
          g.beginPath();
          for (const [x, z] of [
            [m - k.w, a],
            [m + k.w, a],
            [m + k.w, b],
            [m - k.w, b],
          ])
            g.lineTo(...cam.project(x, 0, z));
          g.fill();
        }
      }
    }
    /** 쥐가 있던 자리에 핀 무궁화 */
    function flower(g) {
      const [x, y, k] = seen(0, 0, 0);
      g.fillStyle = css(mix(pal.soilNear, "#050a08", 0.6), 0.5);
      g.beginPath();
      g.ellipse(x, y, k * 0.5 * bloomed, k * 0.09 * bloomed, 0, 0, TAU);
      g.fill();
      if (bloomed > 0)
        drawFlower(g, x, y, k * 1.75, {
          ...stems(pal, 0),
          open: ease.outBack(bloomed, 1.6),
          sway: sin(t * 2) * 0.07 + (1 - bloomed) * 0.5,
        });
    }
    /** 두 눈에서 쏟아지는 빛줄기. 부엉이 몸은 까맣게 남도록 부엉이보다 먼저 그린다. */
    function beams(g, [x, y, k]) {
      const u = k / TALL,
        top = y - EYES * u,
        foot = cam.hor + H * 0.02,
        h = foot - top;
      for (const m of [-1, 1]) {
        const ex = x + m * 14 * u,
          q = g.createLinearGradient(0, top, 0, foot);
        q.addColorStop(0, `rgba(${GLINT},${0.75 * lit})`);
        q.addColorStop(1, `rgba(${GLINT},${0.3 * lit})`);
        g.fillStyle = q;
        g.beginPath();
        g.moveTo(ex, top - 8 * u);
        g.lineTo(ex + m * h * 1.75, foot);
        g.lineTo(ex + m * h * 0.42, foot);
        g.closePath();
        g.fill();
      }
    }
    function glare(g, [x, y, k]) {
      const u = k / TALL,
        cy = y - EYES * u,
        r = 80 * u,
        q = g.createRadialGradient(x, cy, 8 * u, x, cy, r);
      q.addColorStop(0, `rgba(${GLINT},${0.5 * lit})`);
      q.addColorStop(0.4, `rgba(${GLINT},${0.16 * lit})`);
      q.addColorStop(1, `rgba(${GLINT},0)`);
      g.fillStyle = q;
      g.fillRect(x - r, cy - r, r * 2, r * 2);
    }
    /** 덮쳐 와서 화면을 삼킨다. u 0..1 */
    function swoop(g, [x, y, k], u) {
      const e = ease.in3(u),
        big = (H > W ? 12 : 17) * (min(W, H) / 390),
        jump = sin(min(1, u * 2.2) * Math.PI) * H * 0.05;
      g.fillStyle = `rgba(5,10,9,${clamp((u - 0.5) * 1.6)})`;
      g.fillRect(0, 0, W, H);
      watcher.owl.attack(g, lerp(x, W / 2, u), lerp(y - (EYES * k) / TALL, H * 0.36, e) - jump, lerp(k / TALL, big, e), u);
      g.fillStyle = `rgba(5,10,9,${u >= 1 ? 1 : clamp((u - 0.8) * 4)})`;
      g.fillRect(0, 0, W, H);
    }

    return {
      reset,
      frame,
      press,
      release,
      move,
      resize,
      sim: () => s,
      drive: (u) => input.fake({ x: W / 2, y: H * 0.8, down: !!u.down }),
      destroy() {},
    };
  },
};
