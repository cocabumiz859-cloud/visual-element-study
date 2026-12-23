// 쟁반 탑의 보이는 부분: 받을 때 위에서 아래로 번지는 눌림, 음식의 폴짝, 달그락 떨림. 자리는 sim 이 정하고 여기서는 덧칠만 한다.
import { clamp, damp, Spring, noise1, R } from "../../core/kit.js";
import { C } from "./sim.js";
import { pressed } from "./food.js";

const WAVE = { delay: 0.015, fade: 0.93, squash: 8.4, hop: 2.2 }; // 눌림 물결: 한 장마다 늦어지는 시간, 약해지는 비율, 눌림·폴짝의 세기
const RATTLE = { x: 0.012, y: 0.03, r: 0.055, speed: 31 }; // 위태로울 때 한 장 한 장이 떠는 폭(m, m, rad)과 빠르기
const TURN = 0.2; // 탑이 휜 곳에서 쟁반이 함께 기우는 정도

export class TowerView {
  constructor() {
    this.a = []; // 아래에서 위로
    this.x = [];
    this.y = [];
    this.r = [];
    this.top = [0, C.HEAD]; // 맨 위 쟁반의 자리(m)
    this.t = 0;
  }
  reset() {
    this.a.length = 0;
  }
  /** 새 쟁반이 얹혔다. (ox, oy) = 받은 순간 실제 위치와 제자리의 차이. 몇 프레임 만에 사라진다. */
  add(food, ox, oy) {
    this.a.push({
      food,
      ox,
      oy,
      rot: clamp(ox * 0.5, -0.3, 0.3),
      press: new Spring(1, 620, 20), // 위에 쟁반이 얹혀 눌린 음식의 키
      sq: new Spring(0, 760, 19), // 출렁 눌림
      hop: new Spring(0, 420, 13), // 음식이 쟁반에서 뜬 높이
      wait: -1, // 물결이 도착하기까지 남은 시간
      power: 0,
      seed: R(99),
    });
  }
  pop() {
    this.a.pop();
  }
  /** 눌림 물결: 꼭대기에서 시작해 한 장마다 조금 늦게, 조금 약하게. */
  wave(power) {
    this.a.forEach((q, i) => {
      const depth = this.a.length - 1 - i;
      q.wait = depth * WAVE.delay;
      q.power = power * WAVE.fade ** depth;
    });
  }
  /** 머리 꼭대기 높이 head(m) 위에 차례로 쌓아 자리를 계산한다. rattle = 떨림 크기(0..1) */
  update(dt, s, head, rattle) {
    this.t += dt;
    const n = Math.min(this.a.length, s.tx.length),
      j = rattle * rattle;
    let y = head;
    for (let i = 0; i < n; i++) {
      const q = this.a[i];
      if (q.wait >= 0 && (q.wait -= dt) < 0) {
        q.sq.kick(q.power * WAVE.squash);
        q.hop.kick(q.power * WAVE.hop);
      }
      q.ox = damp(q.ox, 0, 26, dt);
      q.oy = damp(q.oy, 0, 30, dt);
      q.rot = damp(q.rot, 0, 9, dt);
      q.press.t = i === n - 1 ? 1 : pressed(q.food);
      for (const spring of [q.press, q.sq, q.hop]) spring.step(dt);
      const below = i ? s.tx[i - 1] : s.x,
        above = i < n - 1 ? s.tx[i + 1] : s.tx[i],
        w = this.t * RATTLE.speed + q.seed;
      this.x[i] = s.tx[i] + q.ox + noise1(w, 1) * RATTLE.x * j;
      this.y[i] = y + q.oy + Math.max(0, noise1(w * 1.3, 2)) * RATTLE.y * j;
      this.r[i] = clamp(Math.atan((above - below) / (2 * C.H)) * TURN, -TURN, TURN) + q.rot + noise1(w * 1.1, 3) * RATTLE.r * j;
      y += C.H * (1 - clamp(q.sq.x, -0.25, 0.42));
    }
    this.top[0] = n ? this.x[n - 1] : s.x;
    this.top[1] = y;
  }
  draw(g, spr) {
    this.a.forEach((q, i) => {
      g.save();
      g.translate(this.x[i], -this.y[i]);
      g.rotate(this.r[i]);
      spr.draw(g, q.food, clamp(q.press.x, 0.3, 1.25), Math.max(0, q.hop.x));
      g.restore();
    });
  }
}
