// 카메라. 헤엄칠 때는 가는 쪽을 더 보여 주고, 끝나는 순간에는 이야기가 가장 잘 보이는 자리로 간다. 길이는 m.
import { clamp, lerp, damp, inv, ease } from "../../core/kit.js";
import { RULE, len } from "./sim.js";
import { TOP } from "./sea.js";

const TALL = 12.2,
  WIDE = 10.6; // 화면 높이에 담기는 길이(m): 세로 화면, 가로 화면
const LEAD = [0.2, 0.46]; // 속도 1m/s 마다 앞을 더 보여 주는 거리(m): 좌우, 위아래
const LEAD_MAX = [0.9, 2.2],
  LEAD_WIDE = 1.7; // 가로 화면은 낮아서 위아래로 덜 앞선다(고리 위에 숫자 자리가 남게)
const LOW = 480; // 가로 화면의 높이가 이보다 낮으면(px) 누운 전화기로 본다: 숫자를 고리의 위아래가 아니라 옆에 쓴다
const HANG = 3.1; // 솟구쳤다 떨어진 몸의 오리발 끝이 수면 아래로 내려가는 깊이(m)
const FEET = 2; // 가라앉는 몸의 한가운데에서 오리발과 그물 끝까지, 그리고 글자와의 틈(m)
const SHORE_LINE = [0.425, 0.33]; // 솟구치는 동안 수면이 놓일 자리(위에서부터 화면 높이의 몫): 세로 화면, 가로 화면
const SKY = 0.16; // 잠긴 뒤 수면이 놓일 자리(빈자리 높이의 몫)
const NEAR = 1.3; // 잠긴 뒤의 배율: 한 뼘 앞에서 멈췄으면 이만큼 다가가고,
const FAR = 0.4; // 깊은 데서 멈췄으면 이만큼까지 물러난다
const SETTLE = 0.75; // 뛰어든 뒤 카메라가 해녀를 따라잡기까지(초)
const SAND = 3; // 맨 밑에서는 모래를 이만큼(m)만 보여 주고, 남는 화면으로 올라갈 길을 보여 준다

export class Camera {
  constructor() {
    this.W = this.H = 1;
    this.x = this.y = 0; // 화면 한가운데가 보는 곳
    this.ppm = this.base = 61; // 1m 의 픽셀 수: 지금, 확대하지 않았을 때
    this.hw = 3;
    this.hh = 6; // 화면 절반의 너비와 높이
    this.wide = 0; // 0 세로 화면 … 1 가로 화면
    this.low = false; // 누운 전화기인가
    this.reset();
  }
  reset() {
    this.z = 1;
    this.follow = 0;
    this.lx = this.ly = 0;
    this.x0 = this.y0 = 0; // 뛰어드는 순간 보고 있던 곳
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.wide = inv(0.62, 1.15, W / H);
    this.base = H / lerp(TALL, WIDE, this.wide);
    this.low = H < LOW && this.wide > 0.5;
  }

  // ---- m ↔ 화면 px
  X(x) {
    return this.W / 2 + (x - this.x) * this.ppm;
  }
  Y(y) {
    return this.H / 2 + (y - this.y) * this.ppm;
  }
  /** 붓을 1 = 1m 좌표로 맞춘다. 부른 쪽이 g.restore() 한다. */
  world(g) {
    g.save();
    g.translate(this.W / 2, this.H / 2);
    g.scale(this.ppm, this.ppm);
    g.translate(-this.x, -this.y);
  }

  // ---- 장면마다의 자리. punch = 순간적인 확대(흔들림에서 온다)
  /** 물 위에서 논다. port = 테왁을 띄운 자리. 빈손으로 올라왔을 때는 보던 곳에서 스르르 옮겨 간다. */
  ready(dt, punch, s, port) {
    const x = lerp(port, s.x, 0.15),
      y = this.#home();
    this.#set(dt, punch, dt ? damp(this.x, x, 5, dt) : x, dt ? damp(this.y, y, 5, dt) : y, 1, 6);
    this.x0 = this.x;
    this.y0 = this.y;
    this.follow = this.lx = this.ly = 0;
  }
  /** danger, dark = 숨이 모자란 정도, 물숨에 든 정도. 위험할수록 다가간다. */
  dive(dt, punch, s, danger, dark) {
    this.follow = Math.min(1, this.follow + dt / SETTLE);
    this.lx = damp(this.lx, clamp(s.vx * LEAD[0], -LEAD_MAX[0], LEAD_MAX[0]), 2.4, dt);
    const deep = lerp(LEAD_MAX[1], LEAD_WIDE, this.wide);
    this.ly = damp(this.ly, clamp(s.vy * LEAD[1], -deep, deep), 2.2, dt);
    const k = ease.io2(this.follow),
      z = 1 - 0.03 * clamp(len(s.vx, s.vy) / 5) + danger * 0.03 + dark * 0.14;
    const y = Math.min(s.y + this.ly, RULE.floor + SAND - this.#half() / z);
    this.#set(dt, punch, lerp(this.x0, s.x + this.lx, k), lerp(this.y0, y, k), z, 4);
  }
  // 끝장면은 늘 한가운데, 결과 글자가 덮지 않는 빈자리(free, 껍데기의 kit.free) 안에 담는다
  /** 살아 나왔다: 솟구치면 조금 따라 올라간다. 물에 떨어진 오리발이 글자에 닿지 않을 만큼은 처음부터 수면을 올려 둔다. */
  out(dt, punch, last, free) {
    const line = Math.min(lerp(...SHORE_LINE, this.wide) * this.H, free.h - HANG * this.base),
      rise = Math.min(0, last.y - TOP - 0.15) * lerp(0.3, 0.5, this.wide),
      y = TOP + (this.H / 2 - line) / this.base + rise;
    this.#set(dt, punch, damp(this.x, last.x + 0.3, 5, dt), damp(this.y, y, 6, dt), 1, 6);
  }
  /**
   * 잠겼다: 어둠 속에서는 얼굴에 머물다가, 징이 울리면(last.lit 0) 수면과 뻗은 손이 함께 보이는 자리로 단번에 건너뛴다.
   * 너무 깊어 다 담기지 않으면 몸을 빈자리의 아래 끝에 두고, 그 위로 까마득한 물을 보인다.
   */
  gone(dt, punch, last, free) {
    if (last.lit < 0) return this.#set(dt, punch, damp(this.x, last.x, 6, dt), damp(this.y, last.y, 5, dt), 1.06, 6);
    const z = clamp((free.h * (1 - SKY)) / ((last.y - TOP + FEET) * this.base), FAR, NEAR), // 수면부터 발끝까지가 담기는 배율
      at = (part) => (part * free.h - this.H / 2) / (this.base * z), // 빈자리 높이의 몫 → 화면 한가운데에서의 거리(m)
      y = Math.max(TOP - at(SKY), last.y + FEET - at(1));
    if (last.lit === 0) {
      this.x = last.x;
      this.y = y;
      this.z = z;
    }
    this.#set(dt, punch, damp(this.x, last.x, 6, dt), damp(this.y, y, 6, dt), z, 6);
  }
  #half() {
    return this.H / 2 / this.base;
  }
  #home() {
    return TOP + this.#half() * 0.17;
  }
  #set(dt, punch, x, y, z, rate) {
    this.z = damp(this.z, z, rate, dt);
    this.ppm = this.base * this.z * (1 + punch);
    this.hw = this.W / 2 / this.ppm;
    this.hh = this.H / 2 / this.ppm;
    this.x = x;
    this.y = y;
  }
}
