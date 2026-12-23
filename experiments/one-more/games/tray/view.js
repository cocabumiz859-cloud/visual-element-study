// 쟁반 — 화면·입력·연출의 지휘소.
// 규칙은 sim.js, 몸놀림은 rig.js(그림 hero.js), 탑은 tower.js, 난장판은 mess.js, 요리사와 손님은 crew.js, 구경꾼은 crowd.js(그림 people.js),
// 무대는 stage.js, 숫자와 시계는 hud.js, 튀는 것들은 fx.js, 뽕짝은 music.js, 소리 재료는 sounds.js 가 맡는다.
import { clamp, lerp, damp, inv, ease, Shake, Clock, Flash, advance, drain, comma, R } from "../../core/kit.js";
import { C, arena, create, move, step, price, topX, topY } from "./sim.js";
import { PAL, oval } from "./draw.js";
import { Sprites } from "./food.js";
import { drawHero } from "./hero.js";
import { Rig } from "./rig.js";
import { TowerView } from "./tower.js";
import { Mess } from "./mess.js";
import { Chef, Table, TABLE_H } from "./crew.js";
import { Crowd, Fans } from "./crowd.js";
import { Backdrop, drawSign, drawRays, OPEN } from "./stage.js";
import { Bits, Words, CoinFlight } from "./fx.js";
import { PriceTag, MoneySign, HangingClock, moneyWidth } from "./hud.js";
import { Band } from "./music.js";
import sounds from "./sounds.js";

// ---- 연출 숫자(초, m, 배율)
const START_MOVE = 0.8; // 시작 전 이만큼 움직이면 본판이 흐른다
const FLY = 0.22; // 쟁반 한 장이 테이블로 날아가는 시간
const HIT = { good: 0.05, peak: 0.085, bank: 0.11 }; // 순간 멈춤: 착!, 큰 착!, 큰돈
const BREATH = { from: 6, sec: 0.17 }; // from 장부터, 쟁반이 닿기 sec 초 전에 음악이 숨을 멈춘다
// 넘어가기 직전(danger ≥ at): 잠깐 세상이 느려지고 먹먹해진다. 살릴 틈이다. rest 초에 한 번만
const BRINK = { at: 0.92, from: 4, slow: 0.42, hold: 0.32, rest: 2.6, muffle: 620 };
const HEAVY = 0.5; // 느려진 동안 몸이 손을 따라가는 빠르기(m/초). 느려짐이 풀릴수록 풀려난다
// 무너지는 순간: 거의 멈춘 채 정적 → 얼굴로 다가갔다가 → 와장창
const DOOM = { slow: 0.09, hold: 0.24, zoom: 1.42, rest: { wide: 0.52, tall: 0.36 } }; // rest: 다 무너진 뒤 얼굴에 얼마나 다가가 있는가(0..1)
const RATTLE = 0.62; // 위태로울 때 달그락 소리의 최대 크기
const LAST = 10; // 마지막 몇 초부터 시계가 붉어지고 똑딱이는가

/** 화면 모양별 구도. fitW·fitH: 화면에 담는 폭·높이(m), ground: 땅의 높이(비율), head: 위쪽 간판 자리(px), signs: 벽 간판 [x, 높이, 크기, 그림] */
const LOOK = {
  tall: { fitW: 5.8, fitH: 10.4, ground: 0.845, head: 70, signs: [[-2.05, 5.08, 0.7, 1], [2.05, 5.08, 0.7, 0]] },
  wide: { fitW: 10.2, fitH: 7.8, ground: 0.86, head: 0, signs: [[-4.15, 4.1, 0.78, 0], [4.15, 4.1, 0.78, 1]] },
};
const TEXTS = "0123456789₩,착휴와장창땡!~"; // 캔버스에 쓰는 글자(글꼴을 미리 부른다)

export default { sounds, mount };

function mount(kit) {
  const { snd, input } = kit;
  // 연출 도구
  const shake = new Shake(20),
    clock = new Clock(),
    flash = new Flash(),
    bits = new Bits(420),
    rain = new Bits(150), // 지폐 비. 판이 흐르는 동안은 쟁반을 가리지 않게 뒤에서, 끝난 뒤에는 앞에서 내린다
    words = new Words();
  // 등장인물과 무대
  const spr = new Sprites(),
    bg = new Backdrop(),
    rig = new Rig(),
    tower = new TowerView(),
    mess = new Mess(), // 무너진 탑
    litter = new Mess(), // 못 받아 바닥에 떨어진 쟁반
    chef = new Chef(),
    tables = [new Table(-1), new Table(1)],
    crowd = new Crowd(),
    fans = new Fans();
  const tag = new PriceTag(),
    sign = new MoneySign(),
    watch = new HangingClock(),
    band = new Band(snd),
    coins = new CoinFlight(coinLanded);
  if (kit.calm) shake.calm = flash.calm = 0.35;
  document.fonts?.load('40px "Jua"', TEXTS);

  // 상태
  let s = create(1, arena(kit.W, kit.H));
  let mode = "ready"; // ready → play → end
  let look = LOOK.tall;
  let ppm = 60, // 확대하지 않았을 때 1m 의 px
    S = 60, // 지금 1m 의 px
    groundY = 600,
    zoom = 1,
    camX = 0,
    focus = 0, // 0 평소 … 1 얼굴로 다가감
    focusTo = 0;
  let aim = 0, // 가고 싶은 자리(m)
    keyLead = 0, // 방향키로 갈 때 몸보다 앞서 있는 거리
    stir = 0, // 시작 전에 움직인 시간
    still = 9; // 마지막으로 움직인 뒤 지난 시간
  const u = { x: 0 };
  let t = 0,
    endT = 0, // 판이 끝난 뒤 흐른 실제 시간
    rays = 0,
    party = 0, // 지폐가 내리는 남은 시간
    chain = 0, // 이어진 "착!" 수
    coinK = 0,
    flying = []; // 테이블로 날아가는 쟁반들
  let tickAt = 0,
    breathId = -1,
    brinkAt = -9,
    muffled = 0,
    wasSkid = false,
    atWall = false,
    wallV = 0;
  let loops = null,
    pose = rig.pose(s, { danger: 0 });

  // ================================================================ 구도
  /** 그 층의 요리사까지 화면에 들어오는 확대율 */
  const fitZoom = (floor) => Math.min(1, (groundY - look.head) / ((s.floors[floor] + OPEN + 0.12) * ppm));
  const sx = (x) => kit.W / 2 + (x - camX) * S; // m → px
  const sy = (y) => groundY + y * S;
  const pan = (x) => clamp((x - camX) / (kit.W / 2 / S)) * 0.7;
  const wideScreen = () => kit.W > kit.H;
  /** 만화 글자의 크기 배수: 390px 폭의 세로 화면이 1 */
  const wordScale = () => (wideScreen() ? clamp(kit.H / 670, 0.62, 1.7) : clamp(kit.W / 390, 0.78, 1.35));

  function layout() {
    const { W, H } = kit;
    look = s.half < 4 ? LOOK.tall : LOOK.wide;
    ppm = Math.min(W / look.fitW, H / look.fitH);
    groundY = H * look.ground;
    S = ppm * zoom;
    // 가장 멀리 물러났을 때도 빈 곳이 없을 만큼 무대를 굽는다
    const far = 1 / (ppm * fitZoom(s.floors.length - 1) * 0.92);
    const X = (W / 2) * far + 0.4;
    bg.bake({ X, top: groundY * far + 0.3, bottom: (H - groundY) * far + 0.4, res: ppm * kit.dpr, floors: s.floors });
    spr.bake(ppm * kit.dpr * 1.12);
    crowd.place(X, s.half);
    fans.place(look === LOOK.wide);
    for (const q of tables) q.place(s, look === LOOK.wide);
    watch.layout(W, H);
    sign.layout(W, H, watch.right);
  }

  // ================================================================ 입력: 포인터의 가로 자리가 곧 가고 싶은 자리
  function steer(real, dt) {
    const ax = input.axis()[0],
      was = aim;
    still += real;
    if (input.kind === "key") {
      // 방향키: 누르고 있을수록 앞서가고, 떼면 바로 선다
      if (ax) {
        keyLead = damp(keyLead, lerp(1.1, 0.42, clamp(s.n / 10)), 8, real);
        aim = s.x + ax * keyLead;
        still = 0;
      } else if (keyLead) {
        keyLead = 0;
        aim = s.x + s.v * 0.05;
      }
    } else if (input.seen) {
      aim = (input.x - kit.W / 2) / S + camX;
      if (Math.abs(aim - was) > 0.012) still = 0;
    }
    // 세상이 느려진 동안에는 몸도 함께 무겁다: 놀라서 손을 확 움직여도 탑이 채찍질당하지 않는다
    const free = (HEAVY * dt) / Math.max(1e-3, 1 - clock.scale);
    u.x += clamp(aim - u.x, -free, free);
  }
  function begin() {
    if (mode !== "ready") return;
    mode = "play";
    kit.started();
    s.chef.to = clamp(s.x, -s.zone, s.zone);
  }

  // ================================================================ 사건 → 다섯 겹(자세·입자·카메라·소리·멈춤)
  const act = {
    throw(e) {
      chef.threw();
      snd.play("toss", { g: 0.16, rate: 0.95 + R(0.15), pan: pan(e.x) });
    },

    catch(e) {
      const n = e.n,
        k = clamp(n / 12),
        base = C.HEAD + (n - 1) * C.H,
        x = s.tx[n - 1] ?? e.x;
      const power = (0.62 + Math.min(12, -e.vy) * 0.045) * (e.perfect ? 1.25 : 1);
      tower.add(e.food, e.x - x, e.y - base);
      tower.wave(power);
      rig.bump(lerp(4.2, 2.6, k) * (e.perfect ? 1.2 : 1));
      tag.bump(n, e.won, e.perfect ? 1.7 : 1);
      snd.play("tray", { g: lerp(0.5, 0.72, k), rate: 1.06 - k * 0.14, pan: pan(x) });
      bits.gust(x, -base - 0.02);
      if (e.perfect) perfect(e, x, base, k);
      else chain = 0;
    },

    miss(e) {
      litter.on = true;
      litter.W = s.half + 0.6;
      litter.drop(e.food, e.x, -8);
      snd.play("smash", { g: 0.46, rate: R(0.94, 1.1), pan: pan(e.x) });
      shake.kick(0, 2.5);
      chain = 0;
      for (const q of tables) if (Math.abs(q.x - e.x) < 1.6) q.jump.kick(2); // 가까운 손님은 화들짝
    },

    floor() {
      snd.play("shutter", { g: 0.22 });
    },

    save() {
      const side = s.x > camX ? -1 : 1;
      rig.joy = rig.gasp = 0;
      rig.relief = 0.95;
      rig.side = side;
      shake.punch(0.02);
      snd.play("hyu", { g: 0.55 });
      snd.play("wow", { g: 0.2, rate: 0.86 });
      crowd.cheer = Math.max(crowd.cheer, 0.5);
      bits.sigh(s.x + side * 0.2, -1.12, side);
      words.add("휴~", sx(s.x + side * 1.2), sy(-1.45), { size: 44 * wordScale(), stroke: PAL.blue, rot: side * -0.08, life: 0.95, vy: -30 });
    },

    bank(e) {
      const q = tables[e.side > 0 ? 1 : 0],
        k = clamp(e.n / 12),
        wait = e.peak ? HIT.bank : 0; // 큰돈은 한 박자 숨을 멈췄다가 터진다
      if (kit.best && s.value > kit.best && !sign.record) {
        sign.record = true; // 신기록: 간판이 빨갛게 달아오른다
        band.bell(10, 0.5);
      }
      clock.hit(wait || 0.02);
      if (wait) snd.hush(wait, 0.04, 0);
      kit.buzz(e.peak ? 40 : 15);
      rig.joy = 1 + k;
      q.cheer = 1.1 + e.n * 0.12;
      shake.kick(e.side * (3 + e.n), 0);
      // 동전이 테이블에서 간판으로 줄지어 날아간다
      const many = Math.min(5 + e.n * 2, 28),
        x = sx(q.x),
        y = sy(-TABLE_H - 0.3);
      for (let i = 0; i < many; i++) coins.add(x + R(-26, 26), y - R(30), wait + 0.12 + (i / many) * (e.n * C.PUT + 0.25), e.won / many);
      // 탑 옆에 떠 있던 가격이 그대로 내 돈이 되어 간판으로 날아가 꽂힌다
      const { x: px, y: py, ...look } = tag.hand();
      words.add(look.text, px, py, { ...look, rot: -e.side * 0.05, life: wait + 0.62 + k * 0.3, vy: -14, to: sign });
      band.fanfare(e.n, wait);
      snd.play("cash", { g: 0.3 + k * 0.35, t: FLY + wait });
      if (e.n >= 4) {
        crowd.cheer = 0.8 + k * 1.2;
        snd.play("cheer", { g: 0.12 + k * 0.45, t: 0.02 + wait });
      }
      if (e.peak) {
        flash.hit("#fff3b0", 0.36, 8);
        shake.punch(0.05 + k * 0.05);
        shake.add(0.3 + k * 0.3);
        party = 0.5 + k * 1.5;
      }
    },

    put(e) {
      tower.pop();
      flying.push({ food: e.food, x0: e.x, y0: e.y, r: R(-0.2, 0.2), side: e.side, k: e.k, t: 0 });
    },

    topple(e) {
      stopMusic();
      words.clear();
      collapse(e.at, e.side);
      focusTo = 1;
      snd.hush(DOOM.hold + 0.03, 0.02, 0);
      snd.play("tumble", { g: 0.62, t: DOOM.hold - 0.02, bus: "top", det: 0 });
      kit.buzz([30, 60, 120]);
      const gap = e.gap < 0.095 ? `${Math.max(1, Math.round(e.gap * 100))}cm` : `${e.gap.toFixed(1)}m`;
      finish(`테이블까지 ${gap}였다`, `₩${comma(e.lost)} 와장창`, 0.9);
    },

    bell(e) {
      stopMusic();
      snd.hush(0.16, 0.03, 0);
      for (let i = 0; i < 3; i++) snd.play("bong", { g: 0.85 - i * 0.12, t: 0.17 + i * 0.52, bus: "top", det: 0, send: 0.25 }); // 땡 땡 땡
      shake.add(0.3);
      watch.tick(26);
      const [dx, y] = wideScreen() ? [2.6, 1.7] : [0.6, 3.5]; // 시계 옆. 세로 화면은 간판이 거기까지 넓으므로 시계 아래(시계 반지름의 배수)
      words.add("땡!", watch.x + watch.r * dx, watch.r * y, { size: watch.r * 1.75, stroke: PAL.red, rot: -0.12, life: 0.9, vy: 8 });
      if (e.n >= 3 && e.lost > s.value * 0.1) {
        // 이고 있던 것이 아까울 만큼이면 와르르
        collapse(Math.min(1, e.n - 1), Math.sign(topX(s) - s.x) || 1);
        focusTo = 0.8;
        finish(`${Math.max(0.1, e.need).toFixed(1)}초만 더 있었으면`, `₩${comma(e.lost)} 날아감`, 0.9);
      } else if (s.value) {
        rig.play("win");
        party = 2.2;
        focusTo = 0.45;
        crowd.wake();
        crowd.cheer = 9;
        for (const q of tables) q.cheer = 9;
        snd.play("cheer", { g: 0.5, t: 0.3 });
        finish(`한 장만 더 쌓았으면 ${comma(price(s.bestN + 1))}원`, `가장 높이 ${s.bestN}장`, 0.7);
      } else {
        rig.play("aigo");
        finish(`한 장만 날랐어도 ${comma(price(1))}원`, "", 0.7);
      }
    },
  };

  /** 착! 한가운데에 얹혔다. */
  function perfect(e, x, base, k) {
    const n = e.n,
      side = -tag.side; // 글자는 가격표 반대쪽에
    tag.stay = 0.45;
    chain++;
    clock.hit(e.peak ? HIT.peak : HIT.good);
    shake.punch(0.014 + k * 0.03);
    shake.kick(0, 3 + n * 0.5);
    rig.joy = 0.35;
    kit.buzz(12);
    snd.play("chak", { g: 0.62 + k * 0.25, rate: 1, pan: pan(x) });
    band.bell(n, 0.42 + k * 0.3);
    bits.sparkle(x, -base - 0.1, 6 + n, k);
    // 이어지면 착착!, 착착착!
    const text = "착".repeat(Math.min(chain, 3)) + "!",
      size = Math.min(32 + n * 2.6, 62) * wordScale() * (1.08 - text.length * 0.04),
      r = size * (e.peak ? 0.55 + text.length * 0.36 : 0.3 + text.length * 0.33), // 글자 폭의 절반
      off = S * 0.5 + r,
      X = sx(x),
      fits = X + side * (off + r) > 0 && X + side * (off + r) < kit.W,
      wx = clamp(X + (fits ? side : -side) * off, r, kit.W - r),
      wy = sy(-base - 0.12) - 4, // 탑 꼭대기 옆
      // 반대쪽에 자리가 없거나 가격표가 탑 위에 넓게 떠 있으면 가격표 아래로(위에 두면 곧 던질 요리사를 가린다)
      under = !fits || tag.up > 0.3,
      drop = tag.size * 0.66 + size * (e.peak ? 0.42 + text.length * 0.32 : 0.6);
    words.add(text, wx, under ? Math.max(wy, tag.y + drop) : wy, {
      size,
      rot: side * 0.16,
      star: e.peak ? PAL.red : null,
      life: 0.5,
      vy: under ? 0 : -34,
    });
    if (e.peak) {
      flash.hit("#fff6c8", 0.3, 11);
      shake.add(0.32);
      crowd.cheer = Math.max(crowd.cheer, 0.7);
      snd.play("wow", { g: 0.22 + k * 0.2, rate: 0.95 + n * 0.012 });
    }
  }
  function coinLanded(part) {
    sign.hit(part);
    snd.play("coin", { g: 0.3, rate: 0.94 + (coinK++ % 9) * 0.05, det: 0.01, gap: 0.03 });
  }

  // ================================================================ 끝
  function stopMusic() {
    mode = "end";
    endT = 0;
    band.stop();
    loops?.rattle.g(0, 0.02);
    snd.muffle(0, 0.02);
    muffled = 0;
  }
  function finish(line, sub, delay) {
    const score = comma(s.value);
    // 좁은 화면에서 큰돈이 두 줄로 꺾이지 않게 결과 숫자를 줄인다. 껍데기의 숫자 크기는 clamp(68px, 19vw, 132px) × --fs
    const px = clamp(kit.W * 0.19, 68, 132) * (moneyWidth(score) + 0.52);
    kit.tone({ fs: Math.min(1, (kit.W - 40) / px).toFixed(3) });
    kit.end({ value: s.value, score, unit: "원", line, sub, place: "top", delay });
  }
  /** 이고 있던 것이 모두 무너진다. */
  function collapse(at, side) {
    rig.play("shock");
    clock.slow(DOOM.slow, DOOM.hold, 16);
    // 마지막에 빙글빙글 도는 쟁반은 카메라가 자리 잡은 뒤에도 화면 안에 있어야 한다
    const half = kit.W / 2 / (ppm * lerp(zoom, DOOM.zoom, ease.smooth(restFocus()))) - 0.75,
      mid = s.x * drift();
    mess.start(s, tower, at, side, s.half + 1.2, [mid - half, mid + half]);
    tower.reset();
    scatterPrice(mid);
  }
  /** 가격이 글자로 부서진다. 화면이 확 커지므로 다가간 뒤에도(가운데 mid) 다 보일 만큼 모으고 줄이고 내린다. */
  function scatterPrice(mid) {
    const letters = tag.letters();
    if (!letters.length) return;
    const near = ppm * DOOM.zoom, // 가장 다가갔을 때의 배율
      view = kit.W / near - 0.5,
      wide = (letters.at(-1).x - letters[0].x + tag.size) / S,
      k = Math.min(0.44, view / wide),
      size = (tag.size * k) / S,
      spare = Math.max(0, view - wide * k) / 2,
      x0 = clamp(tower.top[0] + tag.side * ((wide * k) / 2 + 0.75), mid - spare, mid + spare), // 자리가 있으면 탑 옆으로 비켜서
      y0 = Math.max((tag.y - groundY) / S, size + 0.15 - groundY / near);
    for (const { c, x } of letters) bits.letter(c, x0 + ((x - tag.x) / S) * k, y0, size);
    tag.show = 0;
  }
  /** 떨어진 것이 땅(또는 머리)에 닿을 때마다. big = 무너진 탑 */
  function crash(h, big) {
    const p = pan(h.x),
      v = clamp(h.v / 9);
    if (h.bonk) {
      // 마지막 국수 그릇이 머리에 폭
      rig.play("aigo");
      rig.bump(3.4);
      snd.play("bonk", { g: 0.75, bus: "top" });
      snd.play("aigo", { g: 0.85, t: 0.12, bus: "top", det: 0.01 });
      return;
    }
    if (h.spin) return snd.play("spin", { g: 0.5, bus: "top", det: 0 });
    if (h.splat) {
      snd.play("splat", { g: 0.2 * v, rate: R(0.85, 1.2), pan: p });
      return bits.splat(h.x, -h.y, h.food);
    }
    if (big && !mess.crashed) {
      mess.crashed = true;
      snd.play("crash", { g: 1.1, bus: "top" });
      shake.add(0.95);
      shake.punch(0.06);
      flash.hit("#fff", 0.55, 12);
      const side = s.x > camX ? -1 : 1, // 주인공 얼굴을 가리지 않게 화면 안쪽으로
        size = (wideScreen() ? 62 : 48) * wordScale(),
        edge = size * 1.9,
        x = clamp(sx(s.x) + side * (S * 0.45 + size * 2.1), edge, kit.W - edge);
      words.add("와장창!", x, sy(-1.7), { size, star: PAL.red, rot: side * 0.12, life: 0.5, vy: -40 });
    }
    if (h.first && big) {
      snd.play("steel", { g: 0.5 * v, rate: R(0.8, 1.25), pan: p, gap: 0.03 });
      snd.play("smash", { g: 0.42 * v, rate: R(0.85, 1.25), pan: p, gap: 0.05 });
      shake.add(0.16);
    } else snd.play("steel", { g: (h.first ? 0.24 : 0.16) * v, rate: h.first ? R(0.8, 1.25) : R(1.1, 1.6), pan: p, gap: 0.04 });
    bits.smash(h.x, -h.y, h.first);
  }

  // ================================================================ 매 프레임
  function update(dt, real) {
    const play = mode === "play",
      danger = s.over ? 0 : s.danger;
    t += dt;
    if (s.over) coast(dt, real);
    hero(dt, play, danger);
    feet();
    walls();
    if (play) brink();
    if (muffled > 0 && (muffled -= real) <= 0) snd.muffle(0, 0.12);
    people(dt, real, play, danger);
    trays(dt);
    camera(dt, real, play);
    hud(real, danger);
    listen(real, play, danger);
  }

  /** 끝난 뒤: 달리던 몸이 스르르 멈춘다. */
  function coast(dt, real) {
    endT += real;
    s.a = 0;
    s.v *= Math.exp(-7 * dt);
    const was = s.x;
    s.x = clamp(s.x + s.v * dt, -s.reach, s.reach);
    for (let i = 0; i < s.n; i++) s.tx[i] = damp(s.tx[i] + s.x - was, s.x, 7, dt); // 남아 있는 쟁반은 머리 위로 가지런히
  }

  /** 주인공과 머리 위의 탑. 눈은 떨어지는 쟁반 → 위태로운 꼭대기 → 요리사 순으로 올려다본다. */
  function hero(dt, play, danger) {
    let eye = null;
    if (play) {
      for (const q of s.drops) if (q.y > topY(s) && (!eye || q.y < eye[1])) eye = [q.x, q.y];
      if (!eye || danger > 0.7) eye = s.n ? [topX(s), topY(s) + 0.4] : [chef.x, s.floors[0]];
    }
    const ctx = { target: eye, danger, lean: topX(s) - s.x, side: s.unloadSide, flick: s.unload > 0 };
    rig.update(dt, s, ctx);
    pose = rig.pose(s, ctx);
    tower.update(dt, s, C.HEAD * (1 - pose.sq) - pose.headY, inv(0.35, 1, danger));
  }

  /** 발: 찹찹 소리, 흙먼지, 끼익. */
  function feet() {
    const sp = Math.abs(s.v),
      dir = Math.sign(s.v),
      p = pan(s.x);
    for (const f of rig.steps) {
      snd.play("step", { g: 0.1 + 0.2 * clamp(sp / 7), rate: (f ? 1.12 : 0.94) * (0.92 + sp * 0.025), pan: p });
      if (sp > 2.4) bits.dust(s.x - dir * 0.1, sp > 5 ? 2 : 1, -dir, 7 + sp * 0.8);
    }
    const skid = rig.braking && sp > 3;
    if (skid && !wasSkid) {
      snd.play("skid", { g: 0.16 + 0.2 * clamp(sp / 8), rate: R(0.92, 1.12), pan: p, gap: 0.12 });
      bits.dust(s.x + dir * 0.35, 5, dir, 13);
    } else if (skid && R() < 0.5) bits.dust(s.x + dir * 0.38, 1, dir, 10);
    wasSkid = rig.braking;
  }

  /** 끝까지 달려 테이블에 쿵. 빈손이면 손님이 깜짝 놀란다. */
  function walls() {
    const at = Math.abs(s.x) > s.reach - 0.03,
      dir = Math.sign(s.x);
    if (at && !atWall && wallV > 2.2 && Math.abs(u.x) > s.reach && (s.n === 0 || mode === "ready")) {
      const q = tables[dir > 0 ? 1 : 0];
      q.bump.kick(2.4);
      q.jump.kick(2.6);
      rig.bump(2.4);
      rig.tilt.kick(-dir * 6);
      snd.play("tung", { g: 0.36, rate: R(0.94, 1.06), pan: pan(s.x) });
      bits.dust(s.x, 4, -dir, 12);
      shake.kick(dir * 4, 0);
    }
    atWall = at;
    if (!at) wallV = Math.abs(s.v);
  }

  /** 넘어가기 직전: 느려지고 먹먹해지고 다들 숨을 들이켠다. */
  function brink() {
    if (s.danger < BRINK.at || s.n < BRINK.from || s.t - brinkAt < BRINK.rest) return;
    brinkAt = s.t;
    clock.slow(BRINK.slow, BRINK.hold, 7);
    snd.muffle(BRINK.muffle, 0.06);
    muffled = BRINK.hold + 0.12;
    rig.gasp = 0.5;
    shake.punch(0.025);
    snd.play("gasp", { g: 0.3, bus: "top" });
  }

  /** 요리사·손님·구경꾼. */
  function people(dt, real, play, danger) {
    chef.update(dt, s, mode === "ready" ? aim : null, danger);
    const hint = !kit.best && !s.value;
    for (const q of tables) {
      const ate = q.update(dt, s, hint);
      if (ate) bits.steam(ate[0], -ate[1] - 0.1);
    }
    crowd.update(dt, s);
    fans.update(real, s, crowd.cheer);
    if (crowd.woke && play) snd.play("huh", { g: 0.12, rate: R(0.9, 1.25), pan: R(-0.5, 0.5), gap: 0.08 }); // 어?
  }

  /** 탑을 떠난 쟁반들: 테이블로 날아가는 것, 바닥에 떨어진 것, 무너진 것. 그리고 하늘에서 내리는 지폐. */
  function trays(dt) {
    for (const f of flying) {
      f.t += dt;
      if (f.t < FLY) continue;
      const q = tables[f.side > 0 ? 1 : 0];
      q.add(f.food);
      snd.play("putt", { g: 0.34 + 0.02 * f.k, rate: 0.84 * 2 ** (f.k / 12), det: 0.004, pan: pan(q.x), gap: 0.02 }); // 한 장마다 반음씩 올라간다
      bits.clink(q.x, -q.topAt(q.pile.length));
    }
    flying = flying.filter((f) => f.t < FLY);
    for (const [m, big] of [[litter, false], [mess, true]]) {
      if (!m.on) continue;
      m.update(dt, s.x);
      for (const h of m.hits) crash(h, big);
      m.hits.length = 0;
    }
    litter.fade(dt);
    if (rig.act === "win") party = Math.max(party, 0.1);
    if (party > 0) {
      party -= dt;
      if (R() < dt * 26) rain.bill(camX + (R(-1, 1) * kit.W) / 2 / S, -groundY / S - 0.2);
    }
    bits.step(dt);
    rain.step(dt);
  }

  const restFocus = () => (wideScreen() ? DOOM.rest.wide : DOOM.rest.tall);
  const drift = () => 0.75 * Math.min(1, kit.W / kit.H); // 끝난 뒤 카메라가 주인공을 따라 옆으로 가는 비율
  /** 카메라: 탑이 자라면 물러나고, 무너지면 얼굴로 다가간다. */
  function camera(dt, real, play) {
    const far = fitZoom(play ? s.chef.floor : 0) * lerp(1, 0.92, inv(5, 12, s.n));
    if (!s.over) zoom = damp(zoom, far, s.n ? 2.2 : 3.2, real);
    if (s.why === "topple" && endT > DOOM.hold + 0.16) focusTo = restFocus();
    focus = damp(focus, focusTo, focusTo ? 11 : 6, real);
    S = ppm * lerp(zoom, DOOM.zoom, ease.smooth(focus));
    camX = damp(camX, s.over ? s.x * drift() : 0, 9, real);
    shake.step(real);
    flash.step(real);
    rays += dt * (0.05 + clamp(s.n / 12) * 0.5);
  }

  function hud(real, danger) {
    words.step(real);
    coins.step(real, sign.x, sign.y);
    tag.update(real, s, sx(tower.top[0]), sy(-tower.top[1]), S, kit.W, kit.H, danger);
    sign.update(real, coins.a.length ? sign.shown : s.value, s.over);
    watch.update(real, s.over && (s.why !== "bell" || endT > 0.7));
  }

  /** 계속 흐르는 소리: 뽕짝, 달그락, 웅성거림, 막판의 똑딱. */
  function listen(real, play, danger) {
    band.update(real, s, danger, mode);
    const r = inv(0.3, 1, danger);
    loops?.rattle.g(play ? r * r * RATTLE : 0, 0.06);
    loops?.rattle.rate(lerp(0.8, 1.5, r), 0.06);
    const talk = play ? inv(6, 12, s.n) * 0.2 + crowd.awake * 0.002 : s.over && endT > 1.4 ? 0.07 : 0; // 끝난 뒤에는 수군수군
    loops?.murmur.g(talk, 0.4);
    if (!play) return;
    // 높이 쌓았을 때는 쟁반이 닿기 직전에 음악이 숨을 죽인다
    if (s.n >= BREATH.from)
      for (const q of s.drops) {
        const eta = (q.y - topY(s)) / -q.vy;
        if (q.id === breathId || q.vy >= 0 || eta < 0 || eta > BREATH.sec || Math.abs(q.x - topX(s)) > 0.5) continue;
        breathId = q.id;
        snd.duck(0.08, BREATH.sec, 0.12);
      }
    const left = C.DAY - s.t;
    if (left < LAST && s.t - tickAt >= 0.5) {
      tickAt = Math.floor(s.t * 2) / 2;
      snd.play(tickAt % 1 ? "tock" : "tick", { g: lerp(0.2, 0.5, inv(LAST, 0, left)), det: 0, bus: "top" });
      watch.tick(5);
    }
  }

  // ================================================================ 그리기(뒤 → 앞)
  function draw() {
    const g = kit.g,
      { W, H } = kit,
      halfW = W / 2 / S,
      beat = band.beat;
    g.save();
    shake.apply(g, W / 2, H * 0.6);
    g.translate(W / 2, groundY);
    g.scale(S, S);
    g.translate(-camX, 0);
    wall(g, halfW);
    kitchens(g, halfW);
    crowd.draw(g, s, tower.top, t, beat, camX, halfW + 0.4);
    bg.put(g, "counter");
    shadows(g);
    for (const q of tables) q.drawGuests(g, s, beat);
    for (const m of [litter, mess]) {
      m.drawStains(g);
      m.draw(g, spr, false);
    }
    for (const q of tables) {
      q.drawTable(g, spr);
      if (!s.over) q.drawWish(g, spr, s.food[s.n - 1] ?? 0);
    }
    if (!s.over) rain.draw(g);
    // 가격은 탑과 떨어지는 쟁반보다 뒤에(받을 쟁반을 가리면 안 된다)
    g.save();
    g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0);
    tag.draw(g);
    g.restore();
    if (!s.over) for (const q of s.drops) falling(g, q);
    g.save();
    g.translate(s.x, 0);
    drawHero(g, pose);
    if (mess.on) {
      g.translate(0, -C.HEAD * (1 - pose.sq) + pose.headY + 0.05);
      mess.drawBowl(g);
    }
    g.restore();
    tower.draw(g, spr);
    for (const f of flying) carried(g, f);
    litter.draw(g, spr, true);
    mess.draw(g, spr, true);
    if (s.over) rain.draw(g);
    bits.draw(g);
    g.restore();
    // 여기부터 화면 px
    fans.draw(g, W, H, groundY, t, beat, crowd.cheer);
    const hot = s.over ? (s.why === "bell" ? 1 : 0) : inv(LAST + 0.5, LAST - 1.5, C.DAY - s.t);
    watch.draw(g, clamp(s.t / C.DAY), hot, s.t);
    sign.draw(g);
    words.draw(g);
    coins.draw(g, clamp(Math.min(W, H) / 46, 8, 13));
    flash.draw(g, W, H);
  }

  /** 노란 벽, 탑 뒤로 퍼지는 햇살, 그림 간판 */
  function wall(g, halfW) {
    bg.put(g, "back");
    const glow = inv(2, 9, s.n),
      top = s.floors[0];
    if (glow > 0) {
      g.save();
      g.beginPath();
      g.rect(camX - halfW - 0.2, -top + 0.12, halfW * 2 + 0.4, top - 2.54);
      g.clip();
      drawRays(g, tower.top[0], -Math.min(tower.top[1], top - 1), halfW * 2.4 + 3, rays, glow * 0.75);
      g.restore();
    }
    for (const [x, y, size, kind] of look.signs) {
      g.save();
      g.translate(x, -y);
      drawSign(g, kind, size);
      g.restore();
    }
  }
  /** 층마다: (있는 층이면 요리사) → 셔터 → 차양 → 창턱 → 창턱에 얹은 쟁반 */
  function kitchens(g, halfW) {
    s.floors.forEach((f, i) => {
      if (i && f > groundY / S + 1.4) return; // 화면 밖
      const here = chef.floor === i;
      if (here) {
        g.save();
        g.beginPath();
        g.rect(camX - halfW - 0.3, -f - OPEN - 0.7, halfW * 2 + 0.6, OPEN + 0.72);
        g.clip();
        g.translate(0, -f);
        chef.draw(g);
        g.restore();
      }
      bg.putShutter(g, -f, chef.open[i]);
      bg.putAwning(g, -f, chef.open[i]);
      bg.put(g, "sill", -f);
      if (here) {
        g.save();
        g.translate(0, -f);
        chef.drawDish(g, spr, s.dish);
        g.restore();
      }
    });
  }
  /** 떨어질 자리: 요리사가 서는 순간 옅은 그림자, 쟁반이 가까워질수록 짙고 넓게. */
  function shadows(g) {
    const spot = (x, k) => {
      g.globalAlpha = 0.16 + k * 0.4;
      oval(g, x, 0.03, lerp(0.2, 0.5, k), lerp(0.03, 0.075, k));
      g.fill();
    };
    g.save();
    g.fillStyle = "#6b2e00";
    if (mode === "play") {
      if (s.t > s.chef.at + 0.2) spot(s.chef.to, 0);
      for (const q of s.drops) spot(q.x, clamp(1 - q.y / q.y0));
    }
    g.globalAlpha = 0.42;
    oval(g, s.x, 0.02, 0.42, 0.065);
    g.fill();
    g.restore();
  }
  /** 떨어지는 쟁반: 빨라질수록 위로 바람 자국 */
  function falling(g, q) {
    const fast = inv(3, 11, -q.vy);
    g.save();
    g.translate(q.x, -q.y);
    if (fast > 0) {
      g.globalAlpha = fast * 0.8;
      g.fillStyle = "#fff";
      for (const [dx, len] of [[-0.34, 0.7], [0, 1], [0.34, 0.6]]) {
        g.beginPath();
        g.moveTo(dx - 0.035, -0.42);
        g.lineTo(dx + 0.035, -0.42);
        g.lineTo(dx, -0.42 - len * fast);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.rotate(Math.sin(q.t * 9 + q.id * 2) * 0.2 * Math.exp(-q.t * 2.2));
    spr.draw(g, q.food, 1 + fast * 0.08, fast * 0.03);
    g.restore();
  }
  /** 머리에서 테이블로 포물선 */
  function carried(g, f) {
    const q = tables[f.side > 0 ? 1 : 0],
      k = clamp(f.t / FLY),
      hump = Math.sin(k * Math.PI),
      y1 = q.topAt(q.pile.length);
    g.save();
    g.translate(lerp(f.x0, q.x, k), -(lerp(f.y0, y1, k * k * 0.6 + k * 0.4) + hump * 0.42));
    g.rotate(f.r * (1 - k) + f.side * hump * 0.45);
    spr.draw(g, f.food, 1, hump * 0.1);
    g.restore();
  }

  // ================================================================ 껍데기와의 약속
  return {
    reset({ first, seed }) {
      s = create(seed, arena(kit.W, kit.H));
      mode = first ? "ready" : "play";
      zoom = 1;
      focus = focusTo = camX = 0;
      layout();
      clock.reset();
      bits.clear();
      rain.clear();
      words.clear();
      coins.clear();
      for (const q of [rig, tower, mess, litter, tag, sign, watch, crowd, fans, ...tables]) q.reset();
      chef.reset(0);
      aim = keyLead = stir = u.x = 0;
      still = 9;
      flying = [];
      chain = party = coinK = endT = muffled = wallV = 0;
      tickAt = 0;
      breathId = -1;
      brinkAt = -9;
      wasSkid = atWall = false;
      shake.t = flash.a = 0;
      snd.muffle(0, 0.02);
      for (const h of Object.values(loops ?? {})) h.stop(0.02);
      loops = { rattle: snd.loop("rattle", { bus: "amb" }), murmur: snd.loop("murmur", { bus: "amb" }) };
      band.start();
    },
    frame(real) {
      const dt = clock.step(real);
      steer(real, dt);
      if (mode === "ready") {
        advance(move, s, u, dt);
        if (still < 0.12) stir += real;
        if (stir > START_MOVE) begin();
      } else if (!s.over) advance(step, s, u, dt);
      drain(s, (e) => act[e.t]?.(e));
      update(dt, real);
      if (kit.blind) return;
      draw();
    },
    press() {
      rig.bump(1.1);
      snd.play("step", { g: 0.2, rate: 1.2 });
      begin();
    },
    release() {},
    move() {},
    resize() {
      layout();
    },
    destroy() {
      band.stop();
      for (const h of Object.values(loops ?? {})) h.stop(0.02);
      loops = null;
    },
    sim: () => s,
    /** 시험용: 봇의 입력을 진짜 포인터처럼 넣는다. */
    drive(q) {
      if (mode === "ready" && input.down) input.fake({ down: false }); // 시작하려면 새로 눌러야 한다
      input.fake({ x: kit.W / 2 + (q.x - camX) * S, y: kit.H * 0.8, down: true });
    },
  };
}
