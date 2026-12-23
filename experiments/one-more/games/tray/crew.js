// 주인공과 주고받는 사람들: 창가의 요리사, 양쪽 테이블의 손님. (구경꾼은 crowd.js)
import { clamp, lerp, damp, ease, inv, Spring, R } from "../../core/kit.js";
import { C } from "./sim.js";
import { drawChef, chefHold, person, FOLK } from "./people.js";
import { ink, oval, cloud } from "./draw.js";
import { drawTable } from "./stage.js";
import { pressed } from "./food.js";

export const TABLE_H = 0.7; // 테이블 높이(m)
const RUN = { wait: 0.12, share: 0.55, max: 14 }; // 요리사: 던진 뒤 숨 고르는 시간, 다음 자리까지 달리는 데 쓰는 시간(간격 대비), 최고 속도(m/초)
const PUSH = { up: 0.08, down: 0.32, height: 0.62 }; // 쟁반을 밀어 올렸다 내리는 시간과 높이
const NEXT_DISH = 0.36; // 던진 뒤 새 쟁반을 창턱에 턱 올릴 때까지
const DUCK = 1.3; // 층을 옮길 때 창턱 아래로 숨는 깊이(m)
const WISH = 3, // 이 장수부터 생각 풍선이 뜬다
  BEG = 10; // 이 장수면 가장 다급하게 부른다
const WISH_DOTS = [[0.02, 0, 0.045], [0.09, -0.13, 0.075]]; // 머리에서 풍선까지 방울: [안쪽으로, y, 반지름]
const WISH_CLOUD = [-0.24, 0.02, 0.2, -0.1, -0.12, 0.22, 0.12, -0.12, 0.22, 0.25, 0.03, 0.19, 0.08, 0.13, 0.21, -0.1, 0.13, 0.2];
const EAT = { first: 0.85, slow: 0.09, fast: 0.045 }; // 손님이 먹기 시작할 때까지, 한 장 비우는 시간

export class Chef {
  constructor() {
    this.rise = new Spring(0, 210, 16); // 창턱 아래로 숨은 깊이
    this.reset(0);
  }
  reset(x) {
    this.t = 0;
    this.x = x;
    this.vx = 0;
    this.floor = 0;
    this.throwT = 9; // 던진 뒤 지난 시간
    this.hold = true; // 다음 쟁반이 창턱에 있는가
    this.open = [1, 0, 0]; // 층마다 셔터가 열린 정도. 요리사가 있는 층만 열린다
    this.rise.set(0);
    this.p = { look: 0, up: 0, out: 0, bob: 0, tilt: 0, mood: "calm" };
  }
  threw() {
    this.throwT = 0;
  }
  /** aim: 시작 전에는 숫자(손이 가리키는 자리)를 따라다닌다. 판이 흐르면 null */
  update(dt, s, aim, danger) {
    this.t += dt;
    this.throwT += dt;
    this.travel(dt, s, aim);
    this.climb(dt, s.chef.floor);
    this.act(dt, s, aim !== null, danger);
  }
  /** 던진 자리에서 다음 자리로. 떨어질 자리를 미리 보여 주는 것이 이 사람의 일이다. */
  travel(dt, s, aim) {
    const c = s.chef,
      was = this.x;
    if (aim !== null) this.x = damp(this.x, clamp(aim, -s.zone, s.zone), 9, dt);
    else if (s.id === 0) this.x = damp(this.x, c.to, 26, dt);
    else {
      const gap = Math.max(0.01, s.throwAt - c.at),
        x = lerp(c.from, c.to, ease.io2(clamp((s.t - c.at - RUN.wait) / (gap * RUN.share))));
      this.x += clamp(x - this.x, -RUN.max * dt, RUN.max * dt); // 달리던 중에 내려놓으면 갈 곳이 홱 바뀐다. 순간이동으로 보이지 않게
    }
    this.vx = damp(this.vx, dt > 0 ? (this.x - was) / dt : 0, 14, dt);
  }
  /** 층 옮기기: 쏙 숨었다가 위층 셔터를 열고 쑥 */
  climb(dt, floor) {
    if (this.floor !== floor) {
      this.rise.t = DUCK;
      if (this.rise.x > DUCK * 0.8) {
        this.floor = floor;
        this.rise.set(DUCK);
        this.rise.t = 0;
      }
    }
    this.rise.step(dt);
    for (let i = 0; i < 3; i++) this.open[i] = damp(this.open[i], i === floor ? 1 : 0, i === floor ? 13 : 7, dt);
  }
  act(dt, s, waiting, danger) {
    const p = this.p,
      T = this.throwT,
      run = clamp(Math.abs(this.vx) / 2),
      windup = waiting || s.over ? 0 : clamp(1 - (s.throwAt - s.t) / 0.14); // 던지기 직전 살짝 웅크린다
    if (T < PUSH.up) p.up = (T / PUSH.up) * PUSH.height;
    else p.up = PUSH.height * clamp(1 - (T - PUSH.up) / (PUSH.down - PUSH.up));
    p.out = T < 0.3 ? 1 : 0;
    this.hold = T > NEXT_DISH;
    p.bob = this.rise.x + windup * 0.09 - (T < 0.12 ? 0.07 : 0); // + 는 아래로
    p.bob += Math.sin(this.t * 2.4) * 0.008 - Math.abs(Math.sin(this.t * 15)) * 0.05 * run;
    p.tilt = clamp(this.vx * 0.05, -0.2, 0.2);
    const look = (s.x - this.x) * 0.6 + (s.over ? 0 : this.vx * 0.2); // 늘 주인공을 내려다본다
    p.look = damp(p.look, clamp(look, -1, 1), 9, dt);
    p.mood = danger > 0.75 || s.over || s.n >= 10 || (s.unload && s.unloadN >= 6) ? "wow" : "calm";
  }
  draw(g) {
    g.save();
    g.translate(this.x, 0);
    drawChef(g, this.p);
    g.restore();
  }
  /** 창턱에 얹어 둔 다음 쟁반(창턱보다 앞에 그린다). */
  drawDish(g, spr, dish) {
    if (!this.hold || this.rise.x > 0.4) return;
    const [x, y] = chefHold(this.p),
      k = ease.outBack(clamp((this.throwT - NEXT_DISH) / 0.16));
    g.save();
    g.translate(this.x + x, y);
    g.rotate(this.p.tilt * 0.5);
    g.scale(k, k);
    spr.draw(g, dish, 1);
    g.restore();
  }
}

/** 테이블 하나와 손님들, 그 위에 쌓였다 먹혀 사라지는 쟁반들. side = -1 왼쪽, 1 오른쪽 */
export class Table {
  constructor(side) {
    this.side = side;
    this.x = side * 2.6;
    this.guests = [];
    this.bump = new Spring(0, 420, 14); // 상이 덜컹
    this.jump = new Spring(0, 260, 12); // 손님이 들썩
    this.wish = new Spring(0, 200, 13); // 생각 풍선이 부푼 정도
    this.reset();
  }
  reset() {
    this.t = R(9);
    this.pile = [];
    this.eat = 0;
    this.cheer = 0; // 만세 남은 시간
    this.want = 0; // 몸이 단 정도 0..1
    this.beg = 0; // 다급하게 부르는 정도 0..1. 쌓은 장수를 따라간다
    this.sway = 0; // 풍선과 몸이 흔들리는 박자. 다급할수록 빨리 흐른다
    this.bump.set(0);
    this.jump.set(0);
    this.wish.set(0);
  }
  /** 자리 잡기: 내려놓는 줄(s.touch)에 선 몸이 윗판에 막 닿는 곳. guests: [가로 자리, FOLK 번호]. 세로 화면은 한 명, 가로 화면은 두 명 */
  place(s) {
    const d = this.side,
      left = d < 0;
    this.x = d * (s.reach + 0.5);
    this.guests = [[d * (s.reach + 0.45), left ? 0 : 1]];
    if (s.wide) this.guests.push([d * (s.reach + 1.2), left ? 5 : 2]);
  }
  /** i 번째로 쌓일 쟁반의 높이(m) */
  topAt(i) {
    return TABLE_H + 0.05 + i * C.H;
  }
  add(food) {
    const q = { food, ox: R(-0.07, 0.07), sq: new Spring(0, 700, 18), press: new Spring(1, 620, 20) };
    q.sq.kick(5);
    this.pile.push(q);
    this.bump.kick(1.1);
    this.jump.kick(1.6);
    this.eat = EAT.first;
  }
  /** call: "여기 줘요" 하고 부를 때면 참. 먹은 쟁반이 있으면 그 자리를 돌려준다(김 뿜기용). */
  update(dt, s, call) {
    this.t += dt;
    this.cheer = Math.max(0, this.cheer - dt);
    this.bump.step(dt);
    this.jump.step(dt);
    let ate = null;
    if (this.pile.length && (this.eat -= dt) < 0) {
      const q = this.pile.pop();
      ate = [this.x + q.ox, this.topAt(this.pile.length)];
      this.eat = Math.max(EAT.fast, EAT.slow - this.pile.length * 0.004);
    }
    this.pile.forEach((q, i) => {
      q.press.t = i === this.pile.length - 1 ? 1 : pressed(q.food);
      q.press.step(dt);
      q.sq.step(dt);
    });
    // 쟁반이 쌓일수록, 가까이 올수록 손님이 몸이 단다
    const near = inv(s.half * 1.4, 0.3, Math.abs(this.x - s.x));
    this.want = damp(this.want, s.over ? 0 : clamp(s.n / 5) * (0.45 + near * 0.55), 6, dt);
    this.beg = damp(this.beg, s.over || s.unload ? 0 : inv(WISH, BEG, s.n), 6, dt);
    this.sway += dt * lerp(3, 15, this.beg);
    this.wish.t = call && s.n >= WISH && !s.over && !s.unload ? lerp(0.95, 1.3, this.beg) : 0;
    this.wish.step(dt);
    return ate;
  }
  drawGuests(g, s, beat) {
    const cheering = this.cheer > 0,
      hands = cheering ? 1 : this.want > 0.72 ? 0.9 : 0;
    let mouth = 0;
    if (cheering) mouth = 3;
    else if (this.want > 0.45) mouth = 2;
    else if (s.n) mouth = 1;
    this.guests.forEach(([x, who], i) => {
      const hop = cheering
        ? Math.abs(Math.sin(this.t * 13 + i)) * 0.16
        : Math.abs(Math.sin(beat * Math.PI + i * 0.7)) * 0.05 * (0.4 + this.want * 1.6) + Math.abs(Math.sin(this.sway + i)) * 0.12 * this.beg;
      g.save();
      g.translate(x, 0.02 - TABLE_H - this.jump.x * 0.1);
      person(g, FOLK[who], {
        face: -this.side * 0.75,
        look: [-this.side, -0.5 - clamp(s.n / 10)],
        mouth,
        up: hands * (0.75 + Math.sin(this.t * 11 + i) * 0.25),
        bob: -hop,
        tilt: Math.sin(this.t * 2 + i) * 0.03,
        item: 1, // 젓가락
      });
      g.restore();
    });
  }
  /** 생각 풍선: "그거 여기 줘요." 말 대신 탑 꼭대기에 있는 그 음식을 그려 보여 준다. */
  drawWish(g, spr, food) {
    const k = this.wish.x;
    if (k < 0.03) return;
    const [x] = this.guests[0],
      inward = -this.side, // 풍선은 화면 안쪽으로 기운다
      sway = Math.sin(this.sway + this.side) * (1 + this.beg);
    g.save();
    g.translate(x, -1.5);
    for (const [dx, dy, r] of WISH_DOTS) {
      oval(g, inward * dx, dy, r * k);
      ink(g, "#fff", 0.04);
    }
    g.translate(inward * 0.24, -0.6 + sway * 0.025);
    g.scale(k, k);
    g.rotate(sway * 0.05);
    cloud(g, WISH_CLOUD, "#fff", 0.045);
    g.translate(0, 0.13);
    g.scale(0.66, 0.66);
    spr.draw(g, food, 1);
    g.restore();
  }
  drawTable(g, spr) {
    const dip = this.bump.x * 0.05;
    let y = dip - 0.05;
    g.save();
    g.translate(this.x, -TABLE_H);
    drawTable(g, TABLE_H, dip);
    for (const q of this.pile) {
      g.save();
      g.translate(q.ox, y);
      spr.draw(g, q.food, clamp(q.press.x, 0.3, 1.2));
      g.restore();
      y -= C.H * (1 - clamp(q.sq.x, -0.2, 0.4));
    }
    g.restore();
  }
}
