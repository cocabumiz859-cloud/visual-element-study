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
const HANG = 2.8; // 테왁을 붙들고 출렁일 때 오리발 끝이 수면 아래로 내려가는 깊이(m)
const FEET = 1.35; // 가라앉는 몸의 한가운데에서 오리발 끝까지(m)
const SHORE_LINE = [0.425, 0.33]; // 솟구치는 동안 수면이 놓일 자리(위에서부터 화면 높이의 몫): 세로 화면, 가로 화면
const NARROW = [0.5, 0.42]; // 잠긴 뒤 가장 멀리 물러난 배율: 세로 화면, 가로 화면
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
    this.free = this.rest = 0; // 결과 글자 위에 남는 높이, 쉴 때 수면이 놓일 자리(위에서부터 px)
    this.aside = 0; // 위에 자리가 모자란 가로 창에서 글자 왼쪽으로 비켜서는 정도(화면 절반 너비의 몫)
    this.early = 0; // 자리가 모자랄수록 일찍 물러난다(0..1)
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
    this.#frame(W, H);
  }
  /** 끝장면의 구도: 글자는 창이 작아져도 그대로이므로, 이야기는 글자 위에 남은 자리에 담는다. 글자의 크기는 껍데기(style.css)와 같은 셈이다. */
  #frame(W, H) {
    const flat = H < 412,
      em = flat ? 58 : clamp(W * 0.19, 68, 132), // 점수 글자의 크기
      words = flat ? 217 : 158 + em + 1.15 * clamp(W * 0.064, 24, 38),
      side = W / 2 - em * 2; // 점수 글자 왼쪽에 남는 너비
    const free = H - words - 8,
      rest = free - HANG * this.base;
    const beside = this.wide > 0.5 && rest < H * 0.27 && side > 90;
    this.aside = beside ? 1 - side / W : 0;
    this.free = beside ? H * 0.5 : free; // 옆에 설 때도 어두운 아래쪽까지 내려가지는 않게
    this.rest = beside ? H : Math.max(rest, H * 0.16);
    this.early = inv(0.64, 0.56, free / H);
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
    const x = lerp(port, s.x, 0.55),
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
  /** 살아 나왔다: 솟구치면 조금 따라 올라가고, 결과 글자가 뜨면 오리발이 글자에 닿지 않을 만큼 수면을 올린다. */
  out(dt, punch, last) {
    const calm = ease.io2(clamp((last.t - 0.9) / 0.8)),
      leap = lerp(...SHORE_LINE, this.wide) * this.H,
      line = TOP + (this.H / 2 - lerp(leap, Math.min(leap, this.rest), calm)) / this.base,
      rise = Math.min(0, last.y - TOP - 0.15) * lerp(0.3, 0.5, this.wide);
    this.#set(dt, punch, damp(this.x, last.x + 0.3 + this.aside * this.hw, 5, dt), damp(this.y, line + rise, 6, dt), 1, 6);
  }
  /** 잠겼다: 얼굴에 머물렀다가, 수면과 해녀가 글자 위에 함께 보이도록 물러난다. 너무 깊으면 마지막 물방울(bell)을 따라 올라간다. */
  gone(dt, punch, last, bell) {
    const k = ease.io2(clamp((last.t - lerp(0.8, 0.3, this.early)) / lerp(0.9, 0.75, this.early))),
      least = lerp(...NARROW, this.wide),
      fit = (this.free - this.H * 0.11) / ((last.y - TOP + FEET) * this.base), // 수면부터 발끝까지가 담기는 배율
      z = lerp(1.06, clamp(fit, least, 1), k),
      half = this.H / 2 / (this.base * z);
    const body = last.y + half * 0.12,
      surface = TOP + half * 0.78, // 수면은 위에서 11% 자리
      chase = Math.max(surface, (bell ? bell.y : last.y) + half * 0.1);
    this.#set(
      dt,
      punch,
      damp(this.x, last.x + this.aside * this.hw * k, this.aside ? 11 : 4, dt),
      damp(this.y, lerp(body, fit < least ? chase : surface, k), lerp(5, lerp(9, 14, this.early), k), dt),
      z,
      lerp(6, 11, this.early),
    );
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
