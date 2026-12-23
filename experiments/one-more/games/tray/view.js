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
import { PriceTag, Prize, MoneySign, HangingClock } from "./hud.js";
import { Band } from "./music.js";
import sounds from "./sounds.js";

// ---- 연출 숫자(초, m, 배율)
const START_MOVE = 0.8; // 시작 전 이만큼 움직이면 본판이 흐른다
const FLY = 0.22; // 쟁반 한 장이 테이블로 날아가는 시간
const HIT = { good: 0.05, peak: 0.085 }; // 순간 멈춤: 착!, 큰 착!
// 큰돈: hush 초 동안 그림도 소리도 숨을 멈췄다가 한 프레임에 모두 터진다. near: 그 순간 다가가는 배율, stay: 다가가 있는 시간. 모두 [6장, 13장]
const BOOM = { hush: [0.09, 0.2], near: [1, 1.32], stay: [0.2, 0.5] };
const WILD = 11; // 백만 원부터는 온 시장이 뒤집어진다
const DODGE = 0.3; // 쟁반이 닿기 이만큼(초) 전부터 가격표가 움츠려 비켜 준다
const BREATH = { from: 6, sec: 0.17 }; // from 장부터, 쟁반이 닿기 sec 초 전에 음악이 숨을 멈춘다
// 넘어가기 직전(danger ≥ at): 잠깐 세상이 느려지고 먹먹해진다. 살릴 틈이다. rest 초에 한 번만
const BRINK = { at: 0.86, from: 4, slow: 0.42, hold: 0.32, rest: 2.6, muffle: 620 };
const HEAVY = 0.5; // 느려진 동안 몸이 손을 따라가는 빠르기(m/초). 느려짐이 풀릴수록 풀려난다
const DOOM = { slow: 0.09, hold: 0.24 }; // 무너지는 순간: 거의 멈춘 채 정적, 그 사이 카메라는 마지막 구도로 다가간다 → 와장창
// 마지막 구도: 결과 글자가 덮지 않는 빈자리를 주인공으로 꽉 채운다. head·foot: 땅 위와 아래로 담을 높이(m), most: 평소보다 가장 크게 다가가는 배율, follow: 주인공을 따라 옆으로 가는 비율
const FINALE = { head: 2.3, foot: 0.62, most: 1.9, follow: 0.75 };
const RATTLE = 0.52; // 위태로울 때 달그락 소리의 최대 크기
const CLOSE = 0.5; // 테이블까지 이만큼(m)도 안 남기고 무너졌으면 돈보다 거리가 더 아깝다

/** 욕심의 크기 0..1. 가파르다: 6장 0.04, 8장 0.23, 10장 0.49, 11장(백만 원) 0.65, 13장 1 */
const greed = (n) => inv(5, 13, n) ** 1.5;

/** 화면 모양별 구도. fitW·fitH: 화면에 담는 폭·높이(m), ground: 땅의 높이(비율), head: 위쪽 간판 자리(px), signs: 벽 간판 [x, 높이, 크기, 그림] */
const LOOK = {
  tall: { fitW: 5.8, fitH: 10.4, ground: 0.845, head: 70, signs: [[-2.05, 5.08, 0.7, 1], [2.05, 5.08, 0.7, 0]] },
  wide: { fitW: 8.2, fitH: 7.4, ground: 0.86, head: 0, signs: [[-3.5, 3.95, 0.7, 0], [3.5, 3.95, 0.7, 1]] },
};
const TEXTS = "0123456789₩,착휴와장창땡!~"; // 캔버스에 쓰는 글자(글꼴을 미리 부른다)

// 구운 그림은 게임을 나갔다 와도 다시 쓴다
const spr = new Sprites(),
  bg = new Backdrop();

/** 화면 크기에 맞춘 구도. 가장 멀리 물러났을 때도 빈 곳이 없을 만큼이 무대다. */
function framing(W, H, { wide, floors }) {
  const look = wide ? LOOK.wide : LOOK.tall,
    ppm = Math.min(W / look.fitW, H / look.fitH), // 확대하지 않았을 때 1m 의 px
    floorY = H * look.ground, // 평소 땅의 화면 높이
    fit = (floor) => Math.min(1, (floorY - look.head) / ((floors[floor] + OPEN + 0.12) * ppm)), // 그 층의 요리사까지 화면에 들어오는 확대율
    far = 1 / (ppm * fit(floors.length - 1)),
    X = (W / 2) * far + 0.4;
  return { look, ppm, floorY, fit, X, top: floorY * far + 0.3, bottom: (H - floorY) * far + 0.4, floors };
}
/** 고르기 화면이 한가할 때 무대를 한 겹씩 미리 구워 둔다. */
function* warm({ W, H, dpr }) {
  const f = framing(W, H, create(1, arena(W, H)));
  yield* bg.layers({ ...f, res: f.ppm * dpr });
  spr.bake(f.ppm * dpr * 1.12);
}

export default { sounds, mount, warm };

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
  const rig = new Rig(),
    tower = new TowerView(),
    mess = new Mess(), // 무너진 탑
    litter = new Mess(), // 못 받아 바닥에 떨어진 쟁반
    chef = new Chef(),
    tables = [new Table(-1), new Table(1)],
    crowd = new Crowd(),
    fans = new Fans();
  const tag = new PriceTag(),
    prize = new Prize(),
    sign = new MoneySign(),
    watch = new HangingClock(),
    band = new Band(snd),
    coins = new CoinFlight(coinLanded);
  if (kit.calm) shake.calm = flash.calm = 0.35;
  rig.calm = kit.calm;
  document.fonts?.load('40px "Jua"', TEXTS);

  // 상태
  let s = create(1, arena(kit.W, kit.H));
  let mode = "ready"; // ready → play → end
  let view = framing(kit.W, kit.H, s);
  let S = view.ppm, // 지금 1m 의 px
    groundY = view.floorY, // 지금 땅의 화면 높이
    zoom = 1,
    camX = 0,
    focus = 0, // 0 평소 … 1 마지막 구도
    focusTo = 0;
  const end = { S: 60, y: 600 }; // 마지막 구도의 1m px 와 땅 높이
  const boom = { fuse: 0, bank: null, t: 0, near: 1, x: 0, wild: false }; // 큰돈: 터지기까지 남은 시간, 그 사건, 다가가 있을 남은 시간, 그때의 배율과 가로 자리, 백만 원이 넘는가
  let aim = 0, // 가고 싶은 자리(m)
    hand = null, // 지난 프레임에 손이 있던 자리(px). null 이면 손끝으로 곧장 간다
    keyLead = 0, // 방향키로 갈 때 몸보다 앞서 있는 거리
    stir = 0, // 시작 전에 움직인 시간
    still = 9; // 마지막으로 움직인 뒤 지난 시간
  const u = { x: 0 };
  let t = 0,
    endT = 0, // 판이 끝난 뒤 흐른 실제 시간
    slide = 9, // 끝난 뒤 몸이 미끄러져 갈 수 있는 끝(m)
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
  const sx = (x) => kit.W / 2 + (x - camX) * S; // m → px
  const sy = (y) => groundY + y * S;
  const pan = (x) => clamp((x - camX) / (kit.W / 2 / S)) * 0.7;
  const wideScreen = () => kit.W > kit.H;
  /** 만화 글자의 크기 배수: 390px 폭의 세로 화면이 1 */
  const wordScale = () => (wideScreen() ? clamp(kit.H / 670, 0.62, 1.7) : clamp(kit.W / 390, 0.78, 1.35));

  function layout() {
    const { W, H } = kit;
    view = framing(W, H, s);
    groundY = view.floorY;
    S = view.ppm * zoom;
    for (const _ of bg.layers({ ...view, res: view.ppm * kit.dpr })); // 미리 구워 둔 겹은 건너뛴다
    spr.bake(view.ppm * kit.dpr * 1.12);
    crowd.place(view.X, s.half);
    fans.place(s.wide);
    for (const q of tables) q.place(s);
    watch.layout(W, H);
    sign.layout(W, H, watch.right);
  }
  /** 마지막 구도 잡기. kit.end() 뒤와 화면 크기가 바뀐 뒤에. */
  function frameEnd() {
    const { y, h } = kit.free,
      need = (s.bust ? FINALE.head : Math.max(FINALE.head, topY(s) + 0.3)) + FINALE.foot; // 무너지지 않은 탑은 꼭대기까지 보인다
    end.S = Math.min(h / need, view.ppm * FINALE.most);
    end.y = y + h - FINALE.foot * end.S - (h - need * end.S) * 0.4; // 남는 자리는 위아래로 나눈다
  }

  // ================================================================ 입력: 포인터의 가로 자리가 곧 가고 싶은 자리
  function steer(real, dt) {
    const ax = input.axis()[0];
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
      const at = (px) => (px - kit.W / 2) / S + camX,
        to = at(input.x);
      if (hand === null) aim = to;
      else {
        // 손이 가만히 있으면 카메라가 물러나도 가던 자리 그대로다. 그 사이 손끝과 벌어진 틈은 손이 움직이는 만큼의 절반씩 메운다
        const gap = aim - at(hand),
          half = Math.abs(to - at(hand)) / 2;
        aim = to + gap - clamp(gap, -half, half);
        if (half > 0.006) still = 0;
      }
      hand = input.x;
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
      rig.bump(lerp(3, 5.4, k) * (e.perfect ? 1.2 : 1));
      tag.bump(n, e.won, e.perfect ? 1.7 : 1);
      placeTag(0); // "착!" 이 비켜 앉도록 커진 자리부터 잡는다
      snd.play("tray", { g: lerp(0.26, 0.86, k), rate: 1.06 - k * 0.14, pan: pan(x) });
      snd.play("kick", { g: k * k * 0.5, rate: 1.25 - k * 0.4, gap: 0 }); // 높이 쌓을수록 묵직하게 쿵
      bits.gust(x, -base - 0.02);
      if (e.perfect) perfect(e, x, base, k);
      else chain = 0;
    },

    /** 모서리에 스쳐 튕겨 나간다: 챙 하고 탑이 움찔. "조금만 더 가운데였으면" */
    graze(e) {
      tower.wave(0.3);
      rig.bump(1.2);
      snd.play("steel", { g: 0.3, rate: R(1.05, 1.2), pan: pan(e.x) });
      bits.smash(e.x - e.side * 0.2, -e.y, false);
      shake.kick(-e.side * 2, 0);
      chain = 0;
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

    /** 휴~: 아슬아슬했던 만큼 크게 */
    save(e) {
      const k = inv(C.SAVE[0], 1.15, e.hot),
        size = lerp(42, 62, k) * wordScale(),
        [x, y, side] = nook(s.x, sy(-2.5), size * 1.3, size);
      rig.joy = rig.gasp = 0;
      rig.relief = 0.95;
      rig.side = side;
      tag.stay = 0.9;
      clock.hit(0.03 + k * 0.05);
      shake.punch(0.02 + k * 0.04);
      flash.hit("#fff", 0.08 + k * 0.2, 10);
      snd.play("hyu", { g: 0.5 + k * 0.4 });
      snd.play("wow", { g: 0.2, rate: 0.86 });
      snd.play("cheer", { g: 0.08 + k * 0.3 });
      crowd.cheer = Math.max(crowd.cheer, 0.5 + k * 0.6);
      bits.sigh(s.x + side * 0.2, -1.12, side);
      words.add("휴~", x, y, { size, star: PAL.blue, rot: side * -0.08, life: 0.75 + k * 0.2, vy: -24 });
    },

    bank(e) {
      kit.buzz(e.peak ? 40 : 15);
      if (!e.peak) return payday(e);
      boom.bank = e; // 큰돈은 욕심만큼 길게 숨을 멈췄다가 터진다(frame 이 센다)
      boom.fuse = lerp(...BOOM.hush, greed(e.n));
      snd.hush(boom.fuse, 0.03, 0);
    },

    put(e) {
      tower.pop();
      flying.push({ food: e.food, x0: e.x, y0: e.y, r: R(-0.2, 0.2), side: e.side, k: e.k, t: 0, T: FLY });
    },

    topple(e) {
      stopMusic();
      words.clear();
      snd.hush(DOOM.hold + 0.03, 0.02, 0);
      snd.play("tumble", { g: 0.62, t: DOOM.hold - 0.02, bus: "top", det: 0 });
      kit.buzz([30, 60, 120]);
      slide = s.touch - Math.max(C.LUNGE, e.gap / 2); // 못 닿고 무너졌는데 닿은 그림으로 끝나면 안 된다
      const line = e.gap < CLOSE ? `테이블까지 ${Math.max(1, Math.round(e.gap * 100))}cm였다` : `내려놨으면 ${comma(s.value + e.lost)}원`;
      finish(line, `₩${comma(e.lost)} 와장창`, 0.9);
      collapse(e.at, e.side);
    },

    bell(e) {
      stopMusic();
      snd.hush(0.16, 0.03, 0);
      for (let i = 0; i < 3; i++) snd.play("bong", { g: 0.85 - i * 0.12, t: 0.17 + i * 0.52, bus: "top", det: 0, send: 0.25 }); // 땡 땡 땡
      shake.add(0.3);
      watch.tick(26);
      const [dx, y] = wideScreen() ? [2.6, 1.7] : [0.6, 3.5]; // 시계 옆. 세로 화면은 간판이 거기까지 넓으므로 시계 아래(시계 반지름의 배수)
      words.add("땡!", watch.x + watch.r * dx, watch.r * y, { size: watch.r * 1.75, stroke: PAL.red, rot: -0.12, life: 0.9, vy: 8 });
      if (s.bust) {
        // 이고 있던 것이 와르르
        finish(`${Math.max(0.1, e.need).toFixed(1)}초만 더 있었으면`, `₩${comma(e.lost)} 날아감`, 0.9);
        collapse(1, Math.sign(topX(s) - s.x) || 1);
      } else if (s.value) {
        rig.play("win");
        party = 2.2;
        crowd.wake();
        crowd.cheer = 9;
        for (const q of tables) q.cheer = 9;
        snd.play("cheer", { g: 0.5, t: 0.3 });
        finish(`한 장씩만 더 쌓았으면 ${comma(s.value * 2)}원`, `가장 높이 ${s.bestN}장`, 0.7); // 한 장마다 두 배이므로 정확히 두 배
      } else {
        rig.play("aigo");
        finish(e.n ? `내려놨으면 ${comma(e.lost)}원` : `한 장만 날랐어도 ${comma(price(1))}원`, "", 0.7);
      }
    },
  };

  /** 내려놓은 것이 돈이 된다. 큰돈이면 징이 울리는 이 한 프레임에 모든 것이 한꺼번에 터진다. */
  function payday(e) {
    const q = tables[e.side > 0 ? 1 : 0],
      k = greed(e.n),
      wild = e.n >= WILD,
      run = e.n * C.PUT, // 쟁반이 다 옮겨지는 시간
      tall = topY(s) + 0.3;
    if (kit.best && s.value > kit.best && !sign.record) {
      sign.record = true; // 신기록: 간판이 빨갛게 달아오른다
      band.bell(10, 0.5);
    }
    rig.joy = 1 + k;
    q.cheer = 1.1 + e.n * 0.12;
    shake.kick(e.side * (4 + k * 12), 0);
    // 동전이 테이블에서 간판으로 줄지어 날아가고, 머리 옆에 떠 있던 가격이 쾅 부풀었다가 뒤따라 꽂힌다
    const many = Math.min(5 + e.n * 2, 28),
      from = tag.hand();
    for (let i = 0; i < many; i++) coins.add(sx(q.x) + R(-26, 26), sy(-TABLE_H - 0.3) - R(30), (i / many) * run, e.won / many);
    prize.bang(from, e.peak ? stand(e.side, k) : { ...from, w: kit.W - 24, size: from.size * 1.3, tall: 1 }, 0.34 + k * 0.3, e.peak + wild, -e.side * 0.05);
    // 하늘에 있던 쟁반은 바닥에서 깨지지 않고 날아와 더미 맨 위에 마저 착착 얹힌다
    e.air.forEach((f, i) => flying.push({ food: f.food, x0: f.x, y0: f.y, r: 0, side: e.side, k: e.n + i, t: 0, T: run + FLY + i * 0.06 }));
    band.fanfare(e.n);
    snd.play("cash", { g: 0.22 + k * 0.4, t: FLY });
    if (e.n >= 4) {
      crowd.cheer = 0.8 + k * 1.2;
      snd.play("cheer", { g: 0.06 + k * 0.7 });
    }
    if (!e.peak) return clock.hit(0.02);
    rig.hurray = 0.35 + k * 0.9;
    // 확 다가간다. 물러나 있던 만큼(= 높이 쌓은 만큼) 더 크게
    boom.wild = wild;
    boom.t = lerp(...BOOM.stay, k);
    boom.near = kit.calm ? 1 : Math.min(lerp(...BOOM.near, k), (view.floorY - 10) / (tall * view.ppm)); // 탑이 다 보일 만큼만
    boom.x = q.x * 0.42 * k;
    zoom = lerp(zoom, boom.near, 0.45);
    flash.hit("#fff", 0.16 + k * 0.42 + wild * 0.24, 12);
    shake.punch(0.012 + k * 0.1);
    shake.add(0.2 + k * 0.8);
    rain.fountain(q.x, -TABLE_H - 0.3, Math.round(7 + k * 30), k);
    party = 0.15 + k * 0.55;
    if (!wild) return;
    // 백만 원: 온 시장이 뒤집어진다
    crowd.wake();
    crowd.cheer = 2.4;
    snd.play("cheer", { g: 0.9 + k * 0.3, rate: 0.84, t: 0.12, bus: "top" });
    for (const o of tables) {
      o.cheer = 2.4;
      o.jump.kick(5);
      o.bump.kick(3);
    }
    fans.leap();
    watch.tick(30);
  }
  /** 큰돈의 가격이 부풀 자리: 탑과 테이블을 비켜 화면 안쪽 위에 */
  function stand(side, k) {
    const { W, H } = kit;
    return wideScreen()
      ? { x: W / 2 - side * W * 0.2, y: H * 0.36, w: W * 0.4, size: H * lerp(0.07, 0.125, k), tall: 1 + k * 0.4 }
      : { x: W * (0.5 - side * lerp(0.12, 0.02, k)), y: H * lerp(0.42, 0.3, k), w: (W - 44) / 1.14, size: W * lerp(0.1, 0.2, k), tall: 1 + k * 0.4 };
  }

  /**
   * 만화 글자가 앉을 자리: 탑(가로 x m) 옆, 가격표 반대쪽. 그쪽에 자리가 없거나 가격표가 탑 위에 넓게 떠 있으면 가격표 아래로(위에 두면 곧 던질 요리사를 가린다).
   * y: 놓고 싶은 높이, r·h: 글자 폭과 키의 절반. 모두 px. [x, y, 쪽, 가격표 아래인가] 를 돌려준다.
   */
  function nook(x, y, r, h) {
    const side = -tag.side,
      off = S * 0.5 + r,
      far = sx(x) + side * (off + r),
      fits = far > 0 && far < kit.W,
      under = !fits || tag.up > 0.3;
    return [clamp(sx(x) + (fits ? side : -side) * off, r, kit.W - r), under ? Math.max(y, tag.y + tag.full * 0.66 + h) : y, side, under];
  }
  /** 착! 한가운데에 얹혔다. */
  function perfect(e, x, base, k) {
    const n = e.n;
    tag.stay = 0.45;
    chain++;
    clock.hit(e.peak ? HIT.peak : HIT.good);
    shake.punch(0.014 + k * 0.03);
    shake.kick(0, 3 + n * 0.5);
    rig.joy = 0.35;
    kit.buzz(12);
    snd.play("chak", { g: 0.15 + k, rate: 1, pan: pan(x) });
    band.bell(n, 0.14 + k * 0.76);
    bits.sparkle(x, -base - 0.1, 6 + n, k);
    // 이어지면 착착!, 착착착!
    const text = "착".repeat(Math.min(chain, 3)) + "!",
      star = e.peak && s.danger < 0.55, // 무너지려는 탑을 축하로 가리지 않는다
      wide = star ? 0.55 + text.length * 0.36 : 0.3 + text.length * 0.33, // 글자 폭의 절반(크기의 배수)
      room = (kit.W / 2 - S * 0.5) / 2, // 탑 옆에 들어갈 수 있는 폭의 절반
      size = Math.min(Math.min(32 + n * 2.6, star || !e.peak ? 62 : 40) * wordScale(), room / wide),
      r = size * wide,
      h = size * (star ? 0.42 + text.length * 0.32 : 0.6),
      [wx, wy, side, under] = nook(x, sy(-base - 0.12) - 4, r, h); // 탑 꼭대기 옆
    words.add(text, wx, wy, {
      size,
      rot: side * 0.16,
      star: star ? PAL.red : null,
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
    kit.end({ value: s.value, score: comma(s.value), unit: "원", line, sub, place: "top", delay });
    frameEnd();
    focusTo = 1;
  }
  /** 이고 있던 것이 모두 무너진다. 마지막 구도가 정해진 뒤에 부른다. */
  function collapse(at, side) {
    rig.play("shock");
    clock.slow(DOOM.slow, DOOM.hold, 16);
    // 마지막에 빙글빙글 도는 쟁반은 카메라가 자리 잡은 뒤에도 화면 안에 있어야 한다
    const half = kit.W / 2 / end.S - 0.75,
      mid = s.x * FINALE.follow;
    mess.start(s, tower, at, side, s.half + 1.2, [mid - half, mid + half]);
    tower.reset();
    scatterPrice(mid);
  }
  /** 가격이 글자로 부서진다. 화면이 확 커지므로 다가간 뒤에도(가운데 mid) 다 보일 만큼 모으고 줄이고 내린다. */
  function scatterPrice(mid) {
    const letters = tag.letters();
    if (!letters.length) return;
    const span = kit.W / end.S - 0.5,
      wide = (letters.at(-1).x - letters[0].x + tag.size) / S,
      k = Math.min(0.44, span / wide),
      size = (tag.size * k) / S,
      spare = Math.max(0, span - wide * k) / 2,
      x0 = clamp(tower.top[0] + tag.side * ((wide * k) / 2 + 0.75), mid - spare, mid + spare), // 자리가 있으면 탑 옆으로 비켜서
      y0 = Math.max((tag.y - groundY) / S, size + 0.15 - end.y / end.S);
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
      snd.play("aigo", { g: 0.58, t: 0.12, bus: "top", det: 0.01 });
      return;
    }
    if (h.spin) return snd.play("spin", { g: 0.4, bus: "top", det: 0 });
    if (h.splat) {
      snd.play("splat", { g: 0.2 * v, rate: R(0.85, 1.2), pan: p });
      return bits.splat(h.x, -h.y, h.food);
    }
    if (big && !mess.crashed) {
      mess.crashed = true;
      const k = greed(s.lostN); // 높이 쌓은 만큼 크게 부서진다. 그래도 백만 원짜리 대박보다는 작게
      snd.play("crash", { g: 0.58 + k * 0.12, bus: "top" });
      shake.add(0.8 + k * 0.2);
      shake.punch(0.07 + k * 0.03);
      flash.hit("#fff", 0.68 + k * 0.17, 12);
      const side = s.x > camX ? -1 : 1, // 주인공 얼굴을 가리지 않게 화면 안쪽으로
        size = (wideScreen() ? 62 : 48) * wordScale(),
        edge = size * 1.9,
        x = clamp(sx(s.x) + side * (S * 0.45 + size * 2.1), edge, kit.W - edge);
      words.add("와장창!", x, sy(-1.7), { size, star: PAL.red, rot: side * 0.12, life: 0.5, vy: -40 });
    }
    if (h.first && big) {
      snd.play("steel", { g: 0.38 * v, rate: R(0.8, 1.25), pan: p, gap: 0.03 });
      snd.play("smash", { g: 0.32 * v, rate: R(0.85, 1.25), pan: p, gap: 0.05 });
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
    hud(real);
    listen(real, play, danger);
  }

  /** 끝난 뒤: 달리던 몸이 스르르 멈춘다. */
  function coast(dt, real) {
    endT += real;
    s.a = 0;
    s.v *= Math.exp(-7 * dt);
    const was = s.x;
    s.x = clamp(s.x + s.v * dt, -slide, slide);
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
    const call = !s.value || s.n >= 8; // 이번 판에 아직 한 번도 안 내려놓았거나 높이 쌓았으면 손님이 부른다
    for (const q of tables) {
      const ate = q.update(dt, s, call);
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
      if (f.t < f.T) continue;
      const q = tables[f.side > 0 ? 1 : 0];
      q.add(f.food);
      snd.play("putt", { g: 0.34 + 0.02 * f.k, rate: 0.84 * 2 ** (f.k / 12), det: 0.004, pan: pan(q.x), gap: 0.02 }); // 한 장마다 반음씩 올라간다
      bits.clink(q.x, -q.topAt(q.pile.length));
    }
    flying = flying.filter((f) => f.t < f.T);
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
      const pour = s.over ? 26 : boom.wild ? 130 : 40; // 1초에 몇 장
      for (let q = pour * dt; R() < q; q--) rain.bill(camX + (R(-1, 1) * kit.W) / 2 / S, -groundY / S - 0.2, R(-0.4, 0.4), s.over ? R(1.6, 2.8) : R(6, 9));
    }
    bits.step(dt);
    rain.step(dt);
  }

  /** 카메라: 탑이 자라면 물러나고, 큰돈이 터지면 확 다가갔다 돌아오고, 끝나면 마지막 구도로 다가간다. */
  function camera(dt, real, play) {
    const near = (boom.t -= real) > 0;
    if (!s.over) zoom = near ? damp(zoom, boom.near, 24, real) : damp(zoom, view.fit(play ? s.chef.floor : 0), 4.5, real);
    focus = damp(focus, focusTo, 11, real);
    const k = ease.smooth(focus);
    S = lerp(view.ppm * zoom, end.S, k);
    groundY = lerp(view.floorY, end.y, k);
    let to = 0;
    if (s.over) to = s.x * FINALE.follow;
    else if (near) to = boom.x;
    camX = damp(camX, to, near ? 24 : 9, real);
    shake.step(real);
    flash.step(real);
    rays += dt * (0.05 + clamp(s.n / 12) * 0.5 + clamp(party) * 2);
  }

  function placeTag(real) {
    const top = topY(s),
      near = s.drops.some((q) => q.vy < 0 && q.y > top - 0.1 && (q.y - top) / -q.vy < DODGE && Math.abs(q.x - topX(s)) < 1.2);
    tag.update(real, s, sx(tower.top[0]), sy(-tower.top[1]), S, kit.W, kit.H, s.over ? 0 : s.danger, near);
  }

  function hud(real) {
    words.step(real);
    coins.step(real, sign.x, sign.y);
    placeTag(real);
    if (prize.update(real)) sign.slam(prize.stars ? greed(s.unloadN) : 0);
    sign.update(real, coins.a.length || boom.fuse > 0 ? sign.shown : s.value, s.over);
    watch.update(real, s.over && (s.why !== "bell" || endT > 0.7));
  }

  /** 계속 흐르는 소리: 뽕짝, 달그락, 웅성거림, 막판의 똑딱. */
  function listen(real, play, danger) {
    band.update(real, s, danger, mode);
    const r = inv(0.2, 0.9, danger);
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
    if (left < C.LAST && s.t - tickAt >= 0.5) {
      tickAt = Math.floor(s.t * 2) / 2;
      snd.play(tickAt % 1 ? "tock" : "tick", { g: lerp(0.2, 0.5, inv(C.LAST, 0, left)), det: 0, bus: "top" });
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
    const hot = s.over ? (s.why === "bell" ? 1 : 0) : inv(C.LAST + 0.5, C.LAST - 1.5, C.DAY - s.t);
    watch.draw(g, clamp(s.t / C.DAY), hot, s.t);
    sign.draw(g);
    words.draw(g);
    flash.draw(g, W, H);
    prize.draw(g, sign); // 번쩍임을 뚫고 나온다
    coins.draw(g, clamp(Math.min(W, H) / 46, 8, 13));
  }

  /** 노란 벽, 탑 뒤로 퍼지는 햇살, 그림 간판 */
  function wall(g, halfW) {
    bg.put(g, "back");
    const glow = Math.max(inv(2, 9, s.n) * 0.75, rig.act === "win" ? 1 : clamp(party * 2)),
      top = s.floors[0];
    if (glow > 0) {
      g.save();
      g.beginPath();
      g.rect(camX - halfW - 0.2, -top + 0.12, halfW * 2 + 0.4, top - 2.54);
      g.clip();
      drawRays(g, tower.top[0], -Math.min(tower.top[1], top - 1), halfW * 2.4 + 3, rays, glow, party > 0 ? "#ffef9e" : undefined);
      g.restore();
    }
    for (const [x, y, size, kind] of view.look.signs) {
      g.save();
      g.translate(x, -y);
      drawSign(g, kind, size, Math.sin(t * 15 + x) * clamp(party * 2) * 0.24); // 돈벼락이 치면 간판도 들썩인다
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
    g.rotate(q.side ? q.side * q.t * 7 : Math.sin(q.t * 9 + q.id * 2) * 0.2 * Math.exp(-q.t * 2.2)); // 튕겨 나간 것은 팽그르르
    spr.draw(g, q.food, 1 + fast * 0.08, fast * 0.03);
    g.restore();
  }
  /** 머리에서 테이블로 포물선 */
  function carried(g, f) {
    const q = tables[f.side > 0 ? 1 : 0],
      k = clamp(f.t / f.T),
      hump = Math.sin(k * Math.PI),
      y1 = q.topAt(q.pile.length);
    g.save();
    g.translate(lerp(f.x0, q.x, k), -(lerp(f.y0, y1, k * k * 0.6 + k * 0.4) + hump * Math.max(0.42, (C.GRAV * f.T ** 2) / 8)));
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
      for (const q of [rig, tower, mess, litter, tag, prize, sign, watch, crowd, fans, ...tables]) q.reset();
      chef.reset(0);
      aim = keyLead = stir = u.x = 0;
      hand = null;
      slide = s.reach;
      still = 9;
      flying = [];
      chain = party = coinK = endT = muffled = wallV = boom.fuse = boom.t = 0;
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
      if (boom.fuse > 0) {
        if ((boom.fuse -= real) > 1e-6) return kit.blind || draw(); // 터지기 직전: 멈춘 그림 그대로
        boom.fuse = 0;
        payday(boom.bank);
      }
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
      if (input.kind !== "mouse") hand = null; // 새로 댄 손가락이면 그 자리로
      // 누른 그 프레임에 발을 쿵 구른다. 탑을 이고 있을 때는 출렁이지 않게 살짝만
      const free = !s.n;
      rig.bump(free ? 4.6 : 1.1);
      snd.play("step", { g: free ? 0.36 : 0.2, rate: free ? 0.9 : 1.2 });
      if (free) for (const d of [-1, 1]) bits.dust(s.x + d * 0.22, 4, d, 11);
      begin();
    },
    release() {},
    move() {},
    resize() {
      layout();
      if (s.over) frameEnd();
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
      hand = null;
      input.fake({ x: kit.W / 2 + (q.x - camX) * S, y: kit.H * 0.8, down: true });
    },
  };
}
