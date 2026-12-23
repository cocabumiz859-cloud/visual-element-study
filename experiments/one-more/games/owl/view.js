// 무궁화 — 모든 것을 잇는 곳.  입력 → 규칙(sim.js) → 사건 → 연기·소리·입자·카메라 → 그리기
//   actor 쥐의 연기 · watcher 부엉이의 연기 · camera · sky/field 배경 · light 눈빛과 꽃불 · bursts/fx 입자 · speed 속도 줄 · hud 글자 · audio 소리
import { advance, drain, Shake, Clock, Floaters, clamp, lerp, damp, ease, R, TAU, comma } from "../../core/kit.js";
import { create, step, pace, LETTERS, RULE } from "./sim.js";
import { css, mix } from "./paint.js";
import { daylight, FLARE, BACKLIT, FADED } from "./palette.js";
import { Camera } from "./camera.js";
import { Sky } from "./sky.js";
import { Field } from "./field.js";
import { Watcher } from "./watcher.js";
import { Actor } from "./actor.js";
import { Wardrobe } from "./wardrobe.js";
import { Speed } from "./speed.js";
import { Light, aimed } from "./light.js";
import { Fx, drawFire, fireColors } from "./fx.js";
import { Bursts } from "./bursts.js";
import { bakeFlower, drawFlower, PINK } from "./flower.js";
import { graves, marks, stems } from "./marks.js";
import { Hud, CREAM, INK, BAND, STAMP } from "./hud.js";
import { Audio } from "./audio.js";
import { TALL, TOP } from "./owl.js";
import sounds from "./sounds.js";

const { sin, max, min } = Math;
const M = 0.6; //                    1m 가 그림 세계에서 몇 단위인가(쥐 키 = 1)
const CLUTCH = { sec: 0.25, slow: 0.7 }; // 눈 뜨기 직전 이만큼의 시간은, 아직 미끄러지고 있으면 느리게 흐른다("제발!")
const LOOK_WAIT = 0.09; //           눈빛이 들판 끝까지 하얗게 덮는 데 걸리는 시간
const HAIR = 0.05; //                머리카락 한 올 차이. 이 안이면 다른 사건이다: 눈동자가 코앞까지 온다
const HUM = { rest: 0.7, gaze: 0.6 }; // 혼자 흥얼거릴 때: 소절 사이의 쉼, 두리번거리느라 눈을 더 뜨고 있는 시간(초)
/**
 * 잡힌 뒤의 시간표(초): 멈춤 → 덮침 → 삼킴(새까매짐) → 다시 밝아지며 꽃이 뽁 → 결과.
 * 간발로 늦었으면(NARROW) 간발로 살아남은 때와 똑같이 시작한다: 얼굴이 코앞까지 와서 뜸을 들이다가, 부리가 벌어진다.
 */
const CATCH = { stop: 0.08, swallow: 0.4, wake: 0.5, bloom: 0.36, show: 0.72 },
  NARROW = { ...CATCH, stop: 0.3, swallow: 0.62, wake: 0.74, show: 0.9 };
const SLIM = 0.12; //                이보다 조금 늦었으면 간발이다(초)
/** 끝난 뒤의 구도. 결과 글자가 비워 준 높이에 대한 비율: hor 지평선, sun 해(달)의 반지름. D 는 카메라 거리 */
const AFTER = { flower: { hor: 0.68, sun: 0.33, D: 3.4 }, dawn: { hor: 0.64, sun: 0.33, D: 3.4 } };
/**
 * 끝까지 살아남은 새벽(초). hush: 부엉이가 눈을 감고 온 세상이 깜깜하고 조용한 동안. 그 뒤로는 해가 터진 때부터 잰다:
 * sun 해가 솟는 데 걸리는 시간, score 거리 숫자가 머무는 시간, move·sec 결과의 구도로 옮겨 가기 시작하는 때와 걸리는 시간
 */
const DAWN = { hush: 0.17, sun: 0.35, score: 0.55, move: 0.3, sec: 0.42 };
const SUNRISE = ["#ff8a5c", "#ffd27a", "#fffdf0"]; // 솟는 해의 꽃불
/** 욕심의 크기 0..1 남짓: 늦게 멈췄을수록(dare 0..1), 불이 높이 쌓였을수록(n 칸), 그리고 밤의 끝이 가까울수록 */
const zeal = (n, dare, round) => 0.08 + 0.42 * dare ** 2 + 0.05 * n + 0.03 * max(0, round - 6);

export default {
  sounds,
  mount(kit) {
    const { snd, input } = kit;
    const cam = new Camera(),
      sky = new Sky(),
      field = new Field(),
      audio = new Audio(snd),
      watcher = new Watcher((k, n) => audio.creak(k, n)),
      speed = new Speed(),
      light = new Light(),
      fx = new Fx(),
      bursts = new Bursts(fx),
      hud = new Hud();
    const clock = new Clock(),
      shake = new Shake(20),
      pops = new Floaters();
    const actor = new Actor({
      foot: (m, q) => {
        bursts.foot(m, q);
        audio.foot(q, cam.over);
        shake.add(0.012 + 0.075 * q * q + 0.09 * cam.over);
      },
      skid: (k, dt) => {
        bursts.skid(k, s.v * M, dt);
        skids.at(-1).to = cam.z;
      },
      sweat: () => bursts.sweat(actor.mouse.headAt()),
    });
    const mouse = actor.mouse,
      wardrobe = new Wardrobe(tailor);
    const calm = kit.calm ? 0.35 : 1; // 움직임 줄이기: 흔들림·튕김·번쩍임을 이만큼만
    shake.calm = cam.give = light.give = calm;

    let W = 0,
      H = 0,
      sharp = 0; //             지금 그림들을 구운 배율(dpr)
    let s, pal, seed0; //       규칙 상태, 지금 시각의 색, 이번 판의 씨앗
    let held, tapped; //        누르고 있나, 방금 눌렸나(한 프레임보다 짧은 톡도 놓치지 않게)
    let started, t; //          시작했나, 흐른 시간
    let lit, sweep, day; //     눈빛 0..1, 눈빛이 들판을 덮은 정도, 시각 0..10
    let since; //               부엉이가 눈을 뜬 뒤 흐른 시간
    let dare; //                이번에 얼마나 늦게 멈췄나: 불이 붙는 범위의 끝에서 0, 눈 뜨는 순간에 1. 모든 것이 이만큼 이어서 커진다
    let jolt, hot, trot; //     글자 박자의 들썩임, 방금 붙은 불, 다음 50m 말뚝
    let mute; //                눈을 뜨면 노래 글자도 사라진다(1 = 안 보임)
    let skids; //               미끄러진 자국 [{ from, to, w }]
    let best, passed; //        이번 판을 시작할 때의 최고 기록, 깃발을 지났나
    let proud, record; //       살아남은 거리가 최고 기록을 넘었나, 끝나고 보니 신기록인가
    let fate; //                잡힌 뒤의 시간표
    let overT, dawnT, bloomed; // 끝난 뒤 흐른 시간(-1 이면 아직), 해가 터진 뒤 흐른 시간(-1 이면 아직), 꽃이 핀 정도
    let last; //                마지막 라운드의 아슬아슬(sweet 사건). 새벽과 하나로 묶어 터뜨린다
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
      light.resize(W, H);
      field.resize(W, H, sharp);
      hud.resize(W, H);
      watcher.resize(W, H, cam.rest * H, sky.R, H > W ? hud.numAt[1] : H * 0.03); // 마지막 라운드에는 귀깃이 거리 숫자 뒤까지 솟는다
      bakeFlower(H * 0.2 * sharp);
      if (document.fonts.check('40px "Black Han Sans"', "무")) hud.bake(sharp);
      const { due } = wardrobe;
      wardrobe.clear();
      wardrobe.wear(due);
      pal = daylight(due);
      if (cam.end) compose(1);
    }
    /** 끝난 뒤의 구도로 옮겨 간다(k 0..1). 결과 글자가 비워 준 자리를 꽉 채운다: 발끝은 글자 바로 위, 귀깃은 시간 띠(새벽에는 화면 끝) 바로 아래. */
    function compose(k) {
      const dawn = !s.bust,
        { hor, sun, D } = AFTER[dawn ? "dawn" : "flower"],
        foot = kit.free.h - 10,
        side = dawn ? W * 0.17 : hud.size * 1.45, // 해 옆으로 비워 둘 자리: 글자 줄이 화면을 넘지 않게
        zoom = min(W / 2 - side, sun * foot) / sky.R;
      cam.settle({ hor: hor * foot, foot, zoom, D }, k);
      watcher.duck(hor * foot, zoom, dawn ? 16 : hud.roof(false) + hud.size * BAND, k);
    }

    function reset({ first, seed }) {
      seed0 = seed;
      started = !first;
      for (const q of [clock, cam, watcher, actor]) q.reset();
      for (const q of [fx, hud, pops, light]) q.clear();
      audio.begin();
      tune();
      held = tapped = false;
      t = lit = sweep = day = jolt = hot = mute = bloomed = toneN = dare = 0;
      trot = 1;
      skids = [];
      best = kit.best;
      passed = !best;
      proud = record = false;
      fate = CATCH;
      overT = dawnT = -1;
      last = null;
      bar = "";
      wardrobe.wear(0);
      if (W !== kit.W || H !== kit.H) resize();
      pal = daylight(0);
      bursts.at(0, tailTip(), pal, H);
    }
    /** 노래를 첫 글자부터. 혼자 흥얼거릴 때는 작은 소리로, 한숨 쉬었다가 시작하고, 눈을 뜨면 한참 두리번거린다. */
    function tune() {
      s = create(seed0);
      s.ev.length = 0; // 첫 round 사건은 필요 없다
      hud.drop(pace(s.song));
      audio.soft(!started);
      if (started) return;
      s.t = -HUM.rest;
      s.song.close += HUM.gaze;
    }

    // ---- 첫 누름을 기다리는 동안: 부엉이는 혼자 흥얼거리다 두리번거리고, 쥐는 그때마다 시치미를 뗀다. 규칙은 이것으로 다 보인다
    function hum(dt) {
      advance(step, s, {}, dt);
      for (const e of s.ev.splice(0)) on[e.t]?.(e);
      if (actor.act === "wait") actor.set("idle");
      if (s.round > 1) tune();
    }
    /** 첫 누름: 흥얼거리던 것을 뚝 그치고 진짜 노래를 부른다. */
    function begin() {
      started = true;
      tune();
      if (watcher.yaw < 1) watcher.turnBack();
      kit.started();
    }

    // ---- 입력: 이벤트가 온 그 순간 자세·소리·흙이 함께 튄다
    function press() {
      if (held || s.over) return;
      if (!started) begin();
      held = tapped = true;
      const k = 1 - clamp(s.v / 60), // 이미 달리던 중이면 작게
        boost = Math.sqrt(s.fire / RULE.fireMax); // 불이 쌓였을수록 로켓처럼. 첫 불부터 몸에 와닿게
      actor.set("run");
      mouse.v.lean += 15 * k;
      mouse.v.sq += 12 * k;
      cam.jolt(-(20 + 20 * boost) * k, (9 + 5 * boost) * k);
      shake.kick(0, 0.12 * k);
      shake.add(0.35 * boost * k);
      hot = max(hot, 0.7 * boost * k);
      bursts.kick(k * (1 + boost));
      audio.kick(k, boost);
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
      cam.jolt(16 * k, -9 * k);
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
      round: () => hud.drop(pace(s.song)),
      syl(e) {
        const p = (s.round - 1) / (RULE.rounds - 1);
        hud.sing(e.i);
        watcher.beat(e.i, p, e.dur);
        audio.sing(e.i, e.dur, s.round);
        jolt = 1;
        if (started) shake.add(0.05 + 0.1 * p + (e.i === 9 ? 0.1 : 0));
      },
      turn: () => watcher.turn(s.song.turn),
      open(e) {
        dare = clamp(1 - e.spare / s.song.near);
        glower(e.near, e.spare <= HAIR ? 1 : 0.45 * dare, s.song.close - s.song.open);
        wardrobe.prepare(s.round); // 다음 라운드의 옷을 미리 짓는다
      },
      sweet(e) {
        if (s.over) return void (last = e);
        close();
        lit = sweep = 0; // 눈빛이 걷히는 그 프레임에 제 색이 돌아와야 불빛이 탁해지지 않는다
        const big = zeal(e.n, dare, s.round);
        blaze(e, 0.9 + 0.3 * big);
        clock.hit(0.04 + 0.09 * big);
        light.burst(big, fireColors(e.n));
        shake.add(0.2 + 0.7 * big);
        cam.jolt(-12 - 34 * big);
        audio.sweet(e.n, big, e.spare <= HAIR, s.round);
        kit.buzz(e.spare <= HAIR ? [12, 30, 24] : 16);
      },
      safe(e) {
        if (s.over) return;
        close();
        // 놓친 여유: 대박보다 작고 바랜 숫자가 힘없이 떨어진다
        if (started)
          pops.add(e.spare.toFixed(2) + "초", W / 2, cam.project(0, 1.75, 0)[1], {
            size: hud.size * 0.76,
            color: FADED,
            stroke: INK,
            font: '"Black Han Sans"',
            life: 0.8,
            vy: 60,
            rot: R(-0.1, 0.1),
          });
        audio.safe(e.lost);
        if (!e.lost) return;
        bursts.fizzle(e.lost);
        shake.add(0.08 * e.lost);
        if (e.lost < 2) return;
        clock.hit(0.08); // 허무함이 서 있을 틈
        if (!held) actor.set("sulk");
      },
      stop(e) {
        const k = clamp(e.from / 70);
        if (actor.act === "slide") actor.set("stop");
        mouse.v.lean += 13 * (0.3 + k);
        mouse.v.sq -= 4 * k;
        cam.jolt(0, 6 * k);
        shake.kick(0, 0.2 * k);
        bursts.stop(k);
        audio.stop(k);
      },
      caught(e) {
        overT = 0;
        graves.push(s.x);
        fate = e.why === "late" && e.late < SLIM ? NARROW : CATCH;
        if (fate === NARROW) glower(true, 1, fate.stop);
        else {
          lit = sweep = 1;
          clock.hit(fate.stop);
          grab();
        }
        audio.caught(fate.stop);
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
        overT = lit = sweep = 0;
        watcher.doze();
        clock.hit(DAWN.hush);
        audio.dusk(DAWN.hush);
        finish(`${comma(e.left)}m는 더 달릴 수 있었다`);
      },
    };
    /** 눈을 번쩍 떴다. near: 쥐가 아슬아슬하게 멈췄다, thrill 0..1: 얼마나, hold: 눈 뜨고 있을 시간 */
    function glower(near, thrill, hold) {
      lit = 1;
      sweep = 0;
      watcher.look(near, thrill * calm);
      actor.freeze(near);
      audio.open(near, hold, near && thrill === 1);
      shake.kick(0, 0.25);
      cam.jolt(near ? 22 : 13);
      clock.hit(near ? 0.06 : 0.03);
    }
    function grab() {
      watcher.catch();
      actor.set("caught");
    }
    /** 꼬리불이 치솟고 남긴 여유가 찍힌다. life: 숫자가 머무는 시간 */
    function blaze(e, life) {
      const hair = e.spare <= HAIR;
      hot = 1;
      bursts.ignite(e.n);
      if (hair) bursts.ignite(e.n);
      pops.add(max(0.01, e.spare).toFixed(2) + "초", W / 2, cam.project(0, 1.75, 0)[1], {
        size: hud.size * (hair ? 2 : 0.85 + 0.75 * dare ** 2),
        color: hair ? PINK : CREAM,
        stroke: hair ? CREAM : INK,
        font: '"Black Han Sans"',
        life,
        vy: -70,
        rot: R(-0.06, 0.06),
      });
    }
    /** 깜깜하던 세상에 해가 터진다. 판에서 가장 큰 사건 */
    function sunrise() {
      dawnT = 0;
      actor.set("cheer");
      wardrobe.wear(RULE.rounds);
      if (last) blaze(last, DAWN.score);
      light.burst(1.4, SUNRISE, 1.8);
      hud.stamp(1.8);
      shake.add(1);
      cam.jolt(-60);
      bursts.confetti(90);
      audio.dawn(s.fire);
      kit.buzz([40, 40, 80]);
    }
    function finish(line, sub = "") {
      record = kit.end({ value: s.value, score: comma(Math.floor(s.value)), unit: "m", line, sub, delay: s.bust ? fate.show : 0.9 });
    }
    /** 부엉이가 다시 돌아선다. 살아남은 거리가 쾅 찍힌다. */
    function close() {
      watcher.turnBack();
      if (!held) actor.set("phew");
      if (!started) return;
      hud.stamp();
      wardrobe.wear(s.round - 1);
      if (proud || !best || s.value <= best) return;
      proud = hud.proud = true; // 여기서부터는 한 걸음 한 걸음이 신기록이다
      audio.flag(0.9);
      bursts.confetti(40);
    }

    // ---- 매 프레임
    function frame(real) {
      keys();
      const please = s.phase === "turn" && s.song.open - s.t < CLUTCH.sec && s.v > 1 && !held && !s.over,
        dt = clock.step(real) * (please ? CLUTCH.slow : 1);
      t += real;
      sky.t = field.t = t;
      if (!started) hum(dt);
      else if (!s.over) advance(step, s, { down: held || tapped }, dt);
      if (dt > 0) tapped = false;
      cam.z = s.x * M;
      drain(s, (e) => on[e.t]?.(e));
      animate(real, dt);
      if (overT >= 0) afterwards(real);
      if (!kit.blind) draw();
    }
    function animate(real, dt) {
      const stall = fate === NARROW && overT >= 0 && overT < fate.stop, // 덮치기 전의 뜸
        look = (s.phase === "look" && !s.over) || stall,
        bust = s.bust && overT < fate.wake && !stall,
        v = s.over ? 0 : s.v;
      since = s.over ? overT : s.t - s.song.open;
      cam.step(real, v, look, t);
      bursts.at(cam.z, tailTip(), pal, H);
      actor.step(dt, { v, q: cam.q, fire: s.fire });
      lit = damp(lit, look || bust ? 1 : 0, look ? (kit.calm ? 9 : 60) : 16, real);
      if (look || bust) sweep = min(1, sweep + real / LOOK_WAIT);
      hot = damp(hot, 0, 3.2, real);
      jolt = damp(jolt, 0, 9, real);
      mute = look || bust ? min(1, mute + real / 0.1) : 0;
      day = hour();
      const near = clamp((s.round - 1 + clamp((s.x - s.safeX) / 140) * 0.9) / (RULE.rounds - 1));
      watcher.step(real, dt, { looking: look, since, near, bust: s.bust && !cam.end && !stall, dawn: dawnT });
      if (s.fire && dt > 0 && !s.over) bursts.burn(s.fire, v, v * M, actor.act === "run", dt);
      milestones(v);
      audio.frame({
        v,
        q: cam.q,
        over: cam.over,
        slide: actor.act === "slide",
        fire: s.fire,
        night: clamp(day - 2) * clamp(9.6 - day),
        song: s.sung / LETTERS.length,
        alive: started && !s.over,
        dt: real,
      });
      hud.step(real);
      fx.step(dt || real * 0.02);
      for (const q of [pops, shake]) q.step(real);
      light.step(real, dt === 0);
      if (++toneN % 4 === 0) paintBar();
    }
    /** 시각: 라운드 숫자가 곧 하루의 시간. 노래하는 동안에도 조금씩 흐른다. */
    function hour() {
      if (dawnT >= 0) return lerp(9.5, 10, ease.out2(clamp(dawnT / DAWN.sun)));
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
      const c = css(mix(daylight(day).skyT, "#0b1f1d", s.over && !s.bust && dawnT < 0 ? 1 : lit * 0.84));
      if (c === bar) return;
      bar = c;
      kit.tone({ bar: c, "bar-ink": day > 9.6 ? "#5b1f33" : "#fff3e4" });
    }

    // ---- 끝난 뒤
    function afterwards(real) {
      const was = overT,
        at = (sec) => was < sec && overT >= sec;
      overT += real;
      if (!s.bust) {
        if (at(DAWN.hush)) sunrise();
        else if (dawnT >= 0) dawnT += real;
        if (dawnT > DAWN.move) compose((dawnT - DAWN.move) / DAWN.sec);
        if (dawnT > 0) bursts.shower(real);
        return;
      }
      if (at(fate.stop)) {
        if (fate === NARROW) grab();
        shake.add(1);
      }
      if (at(fate.swallow)) {
        audio.swallow();
        actor.set("gone");
        fx.clear();
        shake.add(0.8);
      }
      if (at(fate.wake)) {
        // 새까만 사이에 구도를 바꾼다
        lit = 0;
        watcher.reset(watcher.near);
        compose(1);
        watcher.puff.kick(14); // 꿀꺽
        bursts.at(cam.z, tailTip(), pal, H);
        bursts.feathers();
        audio.bloom();
        if (record) {
          audio.flag(0.9, 0.12);
          bursts.confetti(50);
        }
      }
      if (overT > fate.wake) bloomed = min(1, bloomed + real / fate.bloom);
      if (overT > fate.wake && record) bursts.shower(real);
      if (at(fate.wake + STAMP)) audio.stamp();
    }

    // ---- 그리기
    const seen = (x, y, dz) => cam.project(x, y, dz),
      world = (x, y, z) => cam.project(x, y, z - cam.z); // 쥐 기준 / 세계 기준
    function draw() {
      wardrobe.work();
      const g = kit.g,
        white = lit * (kit.calm ? 0.6 * sweep : sweep >= 1 ? 1 : 0.35),
        smear = s.over ? 0 : min(1.6 + cam.over, (s.v * M) / 60); // white: 들판이 바랜 정도, smear: 셔터가 열린 동안 지나간 거리
      const now = daylight(day),
        owl = watcher.spot(cam.hor, cam.zoom),
        eyes = watcher.eyes(owl),
        aim = watcher.stare ? aimed(since) : 0, // 눈빛이 쥐에게 모인 정도
        core = dawnT < 0 ? cam.project(0.12, 0.62, 0) : [W / 2, sky.discY(cam.hor, cam.zoom)], // 꽃불의 한가운데: 쥐의 등과 꼬리 사이, 새벽에는 솟는 해
        rush = s.bust && overT > fate.stop && overT < fate.wake ? clamp((overT - fate.stop) / (fate.swallow - fate.stop)) : -1;
      g.save(); // 하늘과 땅이 화면보다 넉넉히 넓게 칠해지므로 따로 지우지 않는다
      shake.apply(g, W / 2, H * 0.6);

      sky.draw(g, now, { hor: cam.hor, zoom: cam.zoom, r: day, lit: lit * (kit.calm ? 0.54 : 1) });
      light.bloom(g, core, cam.hor, false);
      if (lit > 0.05) light.beams(g, cam, eyes, lit, aim, false);
      field.ground(g, pal, cam, white, smear);
      sky.knoll(g, now, ...owl, cam.hor, lit);
      if (rush < 0) watcher.draw(g, owl);
      if (lit > 0.05 && rush < 0 && watcher.open > 0.1) light.glare(g, eyes, lit);

      const things = field.things(cam, marks({ M, x: s.x, t, best, p: pal, lit: white, fresh: s.bust, dawn: dawnT, cz: cam.z, planted: record && cam.end ? (s.bust ? overT - fate.wake : dawnT - 0.4) : -1 }));
      let n = 0;
      const between = (a, b) => {
        for (; n < things.length && things[n].z - cam.z >= b; n++) field.thing(g, pal, cam, things[n], white, smear);
      };
      fx.soil =
        white > 0.5
          ? [css(mix(FLARE.soilNear, FLARE.shade, 0.28)), "#ffffff"]
          : [css(mix(pal.soilNear, pal.soilFar, 0.8)), css(mix(pal.soilFar, pal.belly, 0.34))];
      field.rows(g, cam, false, white, smear, between);
      if (actor.act !== "gone") speed.ground(g, cam, pal, s.over ? 0 : s.v * M, white);
      if (aim > 0 && rush < 0) {
        light.beams(g, cam, eyes, lit, aim, true);
        light.pool(g, cam, lit * aim);
      }
      light.bloom(g, core, cam.hor, true);
      fx.draw(g, world, cam.z, false);
      if (actor.act !== "gone") hero(g, white);
      else if (cam.end) flower(g);
      field.rows(g, cam, true, white, smear, between);
      fx.draw(g, world, cam.z, true);
      if (aim > 0 && rush < 0) light.shade(g, cam, eyes, lit * aim);
      const rush01 = clamp((s.v - 14) / 50);
      if (rush01 > 0 && !s.over) speed.sides(g, cam, pal, s.v * M, rush01 * (kit.calm ? 0.5 : 1), W > H ? 5 : 2.4);
      if (s.over && !s.bust && dawnT < 0) blackout(g);

      letters(g);
      pops.draw(g);
      g.restore();
      if (rush >= 0) swoop(g, eyes, rush);
    }
    function letters(g) {
      const z = cam.end ? cam.end.zoom : 1,
        hor = cam.stillHor,
        [, y, k] = watcher.spot(hor, z, true);
      hud.wrap(sky.R * z, W / 2, sky.discY(hor, z), y - k * (TOP / TALL), !cam.end);
      if (s.over && !s.bust) return hud.distance(g, s.x, 0, 0, clamp((DAWN.score - dawnT) / 0.15));
      if (!cam.end) hud.distance(g, s.x, s.over ? 0 : cam.q, clamp((s.x - s.safeX) / 90));
      hud.song(g, s.phase === "song" && !s.over ? s.sung - 1 : -1, jolt, 1 - mute, +!started);
      if (cam.end) hud.verdict(g, s, overT - fate.wake);
    }
    /** 쥐와 그 자국·그림자·불 */
    function hero(g, white) {
      tracks(g, white);
      const long = lerp(1.25, 2.3, white),
        ink = css(white > 0.5 ? FLARE.shade : mix(pal.soilNear, "#120c0a", 0.42)); // 빛을 앞에서 받아 카메라 쪽으로 늘어지는 그림자
      mouse.draw(g, (x, y, z) => cam.project(x, 0, z - max(0, y) * long), ink);
      body(g, white > 0.5);
    }
    function body(g, dark) {
      mouse.draw(g, seen, dark ? "dark" : "skin", actor.tremble);
      drawFire(
        g,
        mouse.tail.map((q) => seen(q.x, q.y, q.z)),
        s.fire,
        hot,
        t,
      );
    }
    /** 부엉이가 눈을 감았다: 깜깜한 가운데 쥐의 흰자와 꼬리불만 보인다 */
    function blackout(g) {
      g.fillStyle = `rgba(4,9,8,${kit.calm ? 0.5 : 0.93})`;
      g.fillRect(-80, -80, W + 160, H + 160);
      body(g, true);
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
        drawFlower(g, x, y, k * (record ? 2.2 : 1.75), {
          ...stems(pal, 0),
          open: ease.outBack(bloomed, 1.6),
          sway: sin(t * 2) * 0.07 + (1 - bloomed) * 0.5,
        });
    }
    /** 덮쳐 와서 화면을 삼킨다. u 0..1 */
    function swoop(g, { x, y, u: k }, u) {
      const e = ease.in3(u),
        big = (H > W ? 12 : 17) * (min(W, H) / 390),
        jump = sin(min(1, u * 2.2) * Math.PI) * H * 0.05;
      g.fillStyle = `rgba(5,10,9,${clamp((u - 0.5) * 1.6)})`;
      g.fillRect(0, 0, W, H);
      watcher.owl.attack(g, lerp(x, W / 2, u), lerp(y, H * 0.36, e) - jump, lerp(k, big, e), u);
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
      destroy: () => audio.soft(false),
    };
  },
};
