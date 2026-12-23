// 귀: 계속 나는 소리와 심장. 물 밖은 활짝, 물속은 깊을수록 먹먹하게, 수면이 가까워지면 파도와 갈매기가 다시 들린다.
import { clamp, lerp } from "../../core/kit.js";
import { hz } from "../../core/dsp.js";
import { RULE, left, margin, ventX } from "./sim.js";

// 계속 나는 소리들: [소리 이름, 튼 방법]. 파도부터, 구워지는 대로 하나씩 끼어든다.
const LOOPS = {
  waves: ["waves", { f: 9000 }],
  deep: ["deep"],
  swim: ["pink", { type: "bandpass", f: 400, q: 0.7 }],
  vent: ["vent"],
  hum: ["hum", { bus: "top" }],
  bow: ["bow", { send: 0.3, f: 600 }],
};
const SILENT = { g() {}, f() {}, rate() {}, pan() {} }; // 아직 구워지지 않은 소리의 자리
const PATIENCE = 2.5; // 이만큼(초) 지나도 구워지지 않았으면 직접 굽는다

export class Ear {
  constructor(snd) {
    this.snd = snd;
    this.k = 0;
    this.beatIn = 0;
    this.wet = 0;
    this.muf = -1;
  }
  start(under) {
    this.L = {};
    for (const k in LOOPS) this.L[k] = SILENT;
    this.todo = Object.keys(LOOPS);
    this.waited = 0;
    this.beatIn = 0.1;
    this.muf = -1;
    this.wet = under ? 1 : 0;
    this.tick = 0;
    this.gull = 1.4;
  }
  #join(k) {
    this.todo.splice(this.todo.indexOf(k), 1);
    this.L[k] = this.snd.loop(...LOOPS[k]);
  }
  /** 여섯을 한꺼번에 구우면 문을 열 때 0.2초를 멈춘다. 한 프레임에 하나씩, 이미 구워진 것부터 */
  #arrive(dt) {
    this.waited += dt;
    const { raw, offline } = this.snd,
      late = offline || this.waited > PATIENCE;
    const k = this.todo.find((k) => raw.has(LOOPS[k][0])) ?? (late ? this.todo[0] : null);
    if (k) this.#join(k);
  }
  /** o: under(물속), depth, speed, rush(치솟는 정도), s, out(물숨), exit(화면 밖 물기둥의 쪽), alarm(심장이 뛴다), hold(정적), beat(심장이 뛰면 불린다) */
  frame(dt, o) {
    const L = this.L;
    if (!L) return;
    if (this.todo.length) this.#arrive(dt);
    this.tick++;
    this.wet = o.under ? 1 : 0;
    const w = this.wet,
      d = Math.max(0, o.depth),
      sp = clamp(o.speed / RULE.speed, 0, 1.6),
      black = o.out ? 1 : 0,
      quiet = o.hold ? 0 : 1;
    if (this.tick % 4 === 0) {
      L.waves.g(quiet * (w ? 0.13 * Math.exp(-d / 3.2) * (1 - black * 0.7) : 0.15), 0.15);
      L.waves.f(w ? 700 : 9000, 0.15);
      L.deep.g(quiet * w * (0.035 + 0.075 * clamp(d / 34)) * (1 - black * 0.75), 0.3);
      L.swim.g(quiet * w * (0.012 + 0.13 * sp * sp) * (1 - black * 0.8), 0.08);
      L.swim.f(260 + 420 * sp, 0.1);
      L.hum.g(black * quiet * 0.045, 0.25);
      // 돌아갈 숨이 모자랄수록, 수면이 가까울수록 활이 높고 밝게 조여 온다
      const pull = w && o.alarm && !black ? clamp(1 - o.s.breath * 2.2) * clamp(1.15 - d / 34) : 0;
      L.bow.g(quiet * 0.15 * pull, 0.4);
      L.bow.rate(1 + 0.122 * clamp(1 - d / 20), 0.5);
      L.bow.f(500 + 1900 * pull, 0.4);
      let near = 9,
        pan = 0;
      for (const v of o.s.vents)
        if (d > v.top - 2 && d < v.bot + 1) {
          const dx = ventX(v, d) - o.s.x;
          if (Math.abs(dx) < Math.abs(near)) {
            near = dx;
            pan = clamp(dx / 5, -0.8, 0.8);
          }
        }
      // 물기둥에 가까울수록, 그리고 치솟아 오를수록 보글거림이 커지고 밝아진다. 숨이 모자라면 화면 밖 물기둥도 그쪽 귀에 들린다
      const call = Math.abs(o.exit);
      L.vent.g(quiet * w * (0.3 * Math.exp(-(near * near) / 7) + 0.2 * o.rush * (1 - black * 0.6) + 0.16 * call), 0.12);
      L.vent.rate(1 + 0.25 * o.rush, 0.3);
      L.vent.pan(lerp(pan * (1 - o.rush), o.exit * 0.85, call));
      const f = w ? (black ? 240 : lerp(5200, 1250, clamp(d / 38))) : 0;
      if (this.muf < 0 || Math.abs(f - this.muf) > this.muf * 0.05 || !f !== !this.muf) {
        this.muf = f;
        this.snd.muffle(f, black ? 0.25 : w ? 0.3 : 0.03);
      }
    }
    if (!w && !o.hold) {
      this.gull -= dt;
      if (this.gull < 0) {
        this.gull = 2.6 + Math.random() * 4;
        this.snd.play("gull", {
          g: 0.07 + Math.random() * 0.06,
          rate: 0.85 + Math.random() * 0.3,
          pan: Math.random() * 1.4 - 0.7,
          send: 0.35,
          bus: "amb",
        });
      }
    }
    // 심장: 눈금에 닿기 1초쯤 전부터 뛰기 시작한다. 모자란 만큼 빨라지고, 숨이 바닥날수록 커진다. 물숨에서는 느리고 크게
    if (o.alarm && !o.hold && (d > 1.9 || o.s.vy > -2)) {
      this.beatIn -= dt; // 수면을 뚫기 직전에는 심장마저 멎은 듯 조용하다
      if (this.beatIn <= 0) {
        const hot = black ? 1 : clamp(Math.max(1 - left(o.s) / 13, (RULE.alarm - margin(o.s)) / 4));
        this.beatIn = black ? 0.78 : lerp(0.95, 0.44, hot);
        this.snd.play("heart", {
          g: black ? 0.95 : lerp(0.45, 0.9, (1 - o.s.breath) ** 2),
          rate: black ? 0.9 : lerp(0.96, 1.1, hot),
          bus: "top",
          det: 0.01,
        });
        this.snd.duck(0.75 - 0.35 * hot, 0.12, 0.3); // 뛸 때마다 바다가 한 번씩 눌린다
        o.beat?.(black ? 1.4 : 0.6 + hot * 0.6);
      }
    } else this.beatIn = Math.min(this.beatIn, 0.02);
  }
  /**
   * 큰 것 직전: 바다도, 울리던 줄도, 심장도 sec 초 동안 숨을 죽인다. rel = 바다가 돌아오는 데 걸리는 시간(초).
   * 0 이면 바로 돌아온다. 껍데기의 hush 는 top 버스를 그대로 두므로 여기서 함께 줄인다.
   */
  still(sec, rel = 0.04) {
    const { snd } = this;
    snd.hush(sec, rel, 0);
    if (!snd.ctx) return;
    const g = snd.top.gain,
      t = snd.t;
    g.cancelScheduledValues(t);
    if (sec) g.setTargetAtTime(0.1, t, 0.02);
    g.setTargetAtTime(1, t + sec, 0.004);
  }
  /** 화음: n 번째 음 위로 한 칸씩 건너 세 줄을 훑는다 */
  chord(n, g, t = 0) {
    [2, 4, 7].forEach((d, i) => this.note(n + d, g * (1 - i * 0.12), t + i * 0.035));
  }
  /** n 번째로 담은 소리. 평조 음계를 한 칸씩 오르고, 아주 높아지면 아래 옥타브를 겹쳐 끝없이 오르는 듯 들린다. */
  note(n, g = 0.6, t = 0, bus = "top") {
    const deg = n - 1,
      put = (d, k) => {
        const f = hz(d, 50, "pyeong"),
          [name, base] = f < 230 ? ["str1", 146.83] : f < 470 ? ["str2", 293.66] : ["str3", 587.33];
        this.snd.play(name, { g: g * k, rate: f / base, det: 0.002, send: 0.35, bus, t, gap: 0 });
      };
    const top = 13,
      over = Math.max(0, deg - top);
    if (!over) {
      put(deg, 1);
      if (deg < 6) put(deg + 5, 0.28);
      return;
    }
    const m = ((over - 1) % 5) + 1,
      k = m / 5;
    put(top - 5 + m, 0.35 + 0.65 * k);
    put(top + m, 1 - 0.6 * k);
  }
}
