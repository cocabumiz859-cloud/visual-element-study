// 입자를 뿌리는 순간들. 크기와 개수는 속도·불의 칸 수에 비례한다.
import { css, mix } from "./paint.js";
import { fireColors } from "./fx.js";
import { PINK } from "./flower.js";
import { FADED } from "./palette.js";
import { R, TAU } from "../../core/kit.js";

const { sin, cos, floor } = Math;
const side = () => (R() < 0.5 ? -1 : 1);

export class Bursts {
  constructor(fx) {
    this.fx = fx;
    this.owed = 0; // 아직 뿌리지 않은 불길의 거리
  }
  /** 매 프레임: z 쥐의 세계 위치, tip 꼬리 끝, pal 시각의 색, H 화면 높이 */
  at(z, tip, pal, H) {
    Object.assign(this, { z, tip, pal, H });
  }
  /** 흙먼지. fwd 앞(+)뒤(-)로 뿜는 속도, up 위로, wide 옆으로 퍼짐 */
  dust(n, dz, size, fwd, up, wide = 0) {
    const cap = this.H * 0.055;
    this.fx.emit("puff", n, (p) => {
      const m = side();
      p.x = m * R(0.08, 0.24);
      p.y = R(0.02, 0.1);
      p.z = this.z + dz + R(-0.1, 0.1);
      p.vx = m * (R(0.2, 0.7) + wide * R(0.5, 1.7));
      p.vy = R(0.4, 1.5) * up;
      p.vz = fwd * R(0.4, 1.1);
      p.drag = 3;
      p.grav = 0.5;
      p.life = R(0.26, 0.6);
      p.size = size * R(0.6, 1.3);
      p.rot = R(-0.5, 0.5);
      p.vr = R(-2, 2);
      p.cap = cap;
    });
  }
  /** 땅을 박차는 순간. k 0..1 */
  kick(k) {
    this.#clods(5 + 9 * k, -0.1, -4.5);
    this.dust(3 + 7 * k, -0.1, 0.12, -2.5, 1);
  }
  /** 튀는 흙덩이 */
  #clods(n, dz, fwd) {
    const { soilNear, soilFar } = this.pal;
    this.fx.emit("clod", n, (p) => {
      p.x = R(-0.2, 0.2);
      p.y = 0.05;
      p.z = this.z + dz;
      p.vx = R(-1.6, 1.6);
      p.vy = R(1.5, 4.5);
      p.vz = fwd * R(0.45, 1.5);
      p.grav = 14;
      p.life = R(0.3, 0.6);
      p.size = R(0.02, 0.055);
      p.vr = R(-14, 14);
      p.cap = 13;
      p.color = css(mix(soilNear, soilFar, R(0.1, 0.7)));
    });
  }
  foot(m, q) {
    this.fx.emit("puff", q > 0.4 ? 2 : 1, (p) => {
      p.x = m * 0.15;
      p.y = 0.03;
      p.z = this.z - 0.1;
      p.vx = m * R(0.1, 0.6);
      p.vy = R(0.4, 1.4);
      p.vz = -R(0.5, 2.5);
      p.drag = 3;
      p.life = R(0.2, 0.4);
      p.size = R(0.05, 0.1) * (0.7 + q);
      p.cap = this.H * 0.045;
    });
  }
  /** 미끄러지는 동안 계속: 두 뒤꿈치에서 앞으로·바깥으로 뿜는 물보라 같은 흙. pace = 1초에 지나가는 세계 거리 */
  skid(k, pace, dt) {
    const n = Math.min(6, pace * dt * 4.5),
      cap = this.H * 0.04;
    this.fx.emit("puff", floor(n + R()), (p, i) => {
      const m = i % 2 ? 1 : -1,
        wide = R();
      p.x = m * R(0.12, 0.2);
      p.y = 0.03;
      p.z = this.z + R(0.3, 0.5);
      p.vx = m * (0.5 + wide * 2.4) * (0.5 + k);
      p.vy = R(0.3, 1.5) * (0.5 + k);
      p.vz = pace * R(0.65, 1.05) - wide * 2;
      p.drag = 2.2;
      p.grav = 2.4;
      p.life = R(0.2, 0.46);
      p.size = R(0.05, 0.13) * (0.6 + 0.7 * k);
      p.rot = R(-0.5, 0.5);
      p.cap = cap;
    });
    if (R() < k * dt * 40) this.#clods(1, 0.4, pace * 0.8);
  }
  stop(k) {
    this.dust(5 + 8 * k, 0.15, 0.15, 1.6, 0.7, 1);
  }
  sweat([x, y, z]) {
    const m = side();
    this.fx.emit("drop", 1, (p) => {
      p.x = x + m * 0.2;
      p.y = y + 0.12;
      p.z = this.z + z - 0.25;
      p.vx = m * R(0.5, 1.3);
      p.vy = R(0.8, 1.7);
      p.grav = 6;
      p.life = 0.42;
      p.size = R(0.03, 0.048);
      p.rot = m * -0.6;
      p.color = "#ffffff";
    });
  }

  // ---- 꼬리불. n = 칸
  ignite(n) {
    const C = fireColors(n),
      big = 1 + n * 0.12;
    this.fx.emit("flame", 12 + n * 6, (p) => {
      const a = R(TAU),
        v = R(0.6, 2.6) * big;
      Object.assign(p, this.tip);
      p.vx = cos(a) * v;
      p.vy = R(0.4, 3.6);
      p.vz = sin(a) * v;
      p.drag = 2.4;
      p.grav = -1.5;
      p.life = R(0.22, 0.6);
      p.size = R(0.05, 0.12) * big;
      p.bend = R(-1, 1);
      p.rot = R(-0.4, 0.4);
      p.cap = this.H * 0.03;
      p.color = C[R() < 0.5 ? 0 : 1];
      p.color2 = C[2];
    });
    // 땅을 훑는 고리: 뒤쪽 반은 쥐 너머로, 앞쪽 반은 앞풀 위로 지나가야 풀잎에 토막 나지 않는다
    this.fx.emit("ring", 2, (p, front) => {
      p.y = 0.03;
      p.z = this.z - front * 0.02;
      p.half = front;
      p.life = 0.34;
      p.size = 1.5 + n * 0.28;
      p.color = C[1];
      p.color2 = C[2];
    });
  }
  /** 달리는 동안 흘리는 불똥. n≥3 이면 발자국을 따라 두 줄 불길이 남는다. */
  burn(n, v, pace, running, dt) {
    const C = fireColors(n);
    if (R() < dt * (6 + v * 0.35 + n * 4)) {
      this.fx.emit("flame", 1, (p) => {
        Object.assign(p, this.tip);
        p.vx = R(-0.3, 0.3);
        p.vy = R(0.4, 1.3);
        p.vz = R(-0.5, 0.5);
        p.life = R(0.2, 0.42);
        p.size = R(0.03, 0.07) * (1 + n * 0.1);
        p.bend = R(-1, 1);
        p.cap = this.H * 0.022;
        p.color = C[1];
        p.color2 = C[2];
      });
    }
    if (n < 3 || !running) return;
    // 두 줄 불길: 쥐를 가리지 않게 조금 뒤에서부터, 크기는 제각각. 카메라 뒤로 넘어간 불은 남겨 두지 않는다.
    const GAP = 0.15,
      seen = 3.6 / pace + 0.05;
    this.owed += pace * dt;
    for (; this.owed > GAP; this.owed -= GAP) {
      const z = this.z - 0.45 - this.owed;
      this.fx.emit("lick", 2, (p, i) => {
        p.x = (i ? 1 : -1) * R(0.13, 0.19);
        p.y = 0.02;
        p.z = z + R(-0.06, 0.06);
        p.life = Math.min(R(0.16, 0.5), seen);
        p.size = 0.09 * R(0.5, 1.6) * (0.6 + n * 0.08);
        p.cap = this.H * 0.05;
        [p.color, p.color1, p.color2] = C;
      });
    }
  }
  /** 불 n 칸이 한꺼번에 꺼진다: 잃은 만큼 큰 연기 */
  fizzle(n) {
    const big = 1 + 0.15 * n;
    this.fx.emit("smoke", 6 + 4 * n, (p) => {
      Object.assign(p, this.tip);
      p.x += R(-0.06, 0.06) * big;
      p.vx = R(-0.4, 0.4) * big;
      p.vy = R(0.3, 2.6) * big;
      p.drag = 2;
      p.life = R(0.4, 0.9) * (1 + 0.05 * n);
      p.size = R(0.07, 0.13) * big;
      p.cap = this.H * 0.05;
      p.color = FADED;
      p.color2 = "#87988d";
    });
  }

  // ---- 꽃과 깃털
  petal(p, life) {
    p.life = life;
    p.size = R(0.05, 0.095);
    p.vr = R(-5, 5);
    p.color = R() < 0.55 ? PINK : "#f58fb4";
    p.cap = 16;
  }
  /** 최고 기록 깃발을 지나칠 때 */
  flag(z, pace) {
    this.fx.emit("petal", 30, (p) => {
      this.petal(p, R(0.6, 1.3));
      p.x = R(-1.3, 1.3);
      p.y = R(0.3, 2.2);
      p.z = z + R(0, 4);
      p.vx = R(-1, 1);
      p.vy = R(0, 2);
      p.vz = pace * R(0.3, 0.9);
      p.grav = 1.2;
      p.drag = 1;
    });
  }
  /** 쥐 둘레에서 꽃잎 n 장이 펑 터져 오른다 */
  confetti(n) {
    this.fx.emit("petal", n, (p) => {
      const a = R(TAU),
        v = R(1.2, 5.5);
      this.petal(p, R(0.9, 2));
      p.x = cos(a) * 0.2;
      p.y = R(0.2, 0.9);
      p.z = this.z + R(-0.2, 0.6);
      p.vx = cos(a) * v;
      p.vy = R(2.5, 8);
      p.vz = sin(a) * v * 0.4;
      p.grav = 5;
      p.drag = 1.6;
    });
  }
  /** 새벽: 하늘에서 꽃잎이 내린다 */
  shower(dt) {
    if (R() > dt * 34) return;
    this.fx.emit("petal", 1, (p) => {
      this.petal(p, 2.8);
      p.x = R(-3, 3);
      p.y = R(2, 3.4);
      p.z = this.z + R(-1, 7);
      p.vx = R(-0.6, 0.6);
      p.vy = -R(0.3, 0.8);
      p.vr = R(-3, 3);
    });
  }
  feathers() {
    const { owlHi, owlLo, face } = this.pal;
    this.fx.emit("feather", 10, (p) => {
      p.x = R(-1.1, 1.1);
      p.y = R(0.8, 2.8);
      p.z = this.z + R(-0.8, 1.2);
      p.vx = R(-0.7, 0.7);
      p.vy = -R(0.25, 0.7);
      p.life = R(1.4, 3.2);
      p.size = R(0.07, 0.12);
      p.rot = R(6);
      p.vr = R(-1, 1);
      p.color = css(mix(owlHi, face, R(0.1, 0.6)));
      p.color2 = css(owlLo);
    });
  }
}
