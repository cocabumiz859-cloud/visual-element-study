// 튀고 날고 사라지는 것들: 먼지, 동전, 지폐, 별, 만화 글자. 파티클 좌표는 m(아래가 +y), 글자와 날아가는 동전은 화면 px.
import { TAU, clamp, lerp, ease, Particles, R } from "../../core/kit.js";
import { INK, ink, oval, box, burst, word, money, price } from "./draw.js";

// core Particles 는 크기 0.05 이하를 그리지 않는다(px 를 생각하고 만든 것이라).
// 그래서 파티클 크기는 cm 로 주고, 그릴 때 m 로 바꾼다.
const CM = 0.01;
const FOOD_COLOR = ["#e8432a", "#fffdf6", "#ffdf4f", "#5cc04a", "#e58f22", "#fff0c4"]; // 튀는 음식 부스러기 색(음식 번호 순)

// ---- 파티클 모양들 (core Particles 의 kind 함수: g, p, k=나이 0..1, s=지금 크기 cm)
const puff = (g, p, k, s) => {
  oval(g, p.x, p.y, s * CM);
  ink(g, p.color, 0.022, "#b56b00");
};
const star = (g, p, k, s) => {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  burst(g, s * CM * 0.45, s * CM, 4);
  ink(g, p.color, 0.022);
  g.restore();
};
const coin = (g, p, k, s) => {
  const r = s * CM;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot * 0.3);
  g.scale(Math.max(0.18, Math.abs(Math.cos(p.rot))), 1);
  oval(g, 0, 0, r);
  ink(g, "#ffd83a", 0.03);
  oval(g, 0, 0, r * 0.6);
  ink(g, null, 0.018, "#b87a00");
  g.restore();
};
const bill = (g, p, k, s) => {
  const r = s * CM;
  g.save();
  g.translate(p.x + Math.sin(p.age * 4 + p.data) * 0.12, p.y);
  g.rotate(p.rot);
  g.scale(1, Math.cos(p.age * 5 + p.data) * 0.75 + 0.05);
  box(g, -r, -r * 0.52, r * 2, r * 1.04, 0.02);
  ink(g, "#8fd08a", 0.028);
  oval(g, r * 0.3, 0, r * 0.27);
  ink(g, "#d9f2cf", 0.016, "#3f8a45");
  g.restore();
};
const crumb = (g, p, k, s) => {
  const r = s * CM;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  box(g, -r, -r * 0.7, r * 2, r * 1.4, r * 0.4);
  ink(g, p.color, 0.022);
  g.restore();
};
const shard = (g, p, k, s) => {
  const r = s * CM;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  g.beginPath();
  g.moveTo(-r, r * 0.5);
  g.quadraticCurveTo(0, -r * 0.9, r, r * 0.35);
  g.lineTo(r * 0.3, r * 0.75);
  g.closePath();
  ink(g, "#fff", 0.024);
  g.restore();
};
const ring = (g, p, k) => {
  g.beginPath();
  g.arc(p.x, p.y, lerp(p.size, p.end, ease.out3(k)) * CM, 0, TAU);
  g.lineWidth = p.w * (1 - k);
  g.strokeStyle = p.color;
  g.stroke();
};
/** 돈 숫자가 산산이 떨어질 때의 글자 한 자. p.data = 글자 */
const glyph = (g, p) => {
  g.save();
  g.translate(p.x, p.y);
  g.rotate(p.rot);
  (p.data === "₩" ? money : word)(g, p.data, 0, 0, p.size * CM, p.color, "#fff", 0.22);
  g.restore();
};

/** 이 게임의 파티클 조리법. 자리와 속도는 m, 크기는 cm. */
export class Bits extends Particles {
  /** 발밑 흙먼지. dir 쪽으로 n 개, size 는 cm */
  dust(x, n, dir, size) {
    this.emit(n, (p) => {
      p.kind = puff;
      p.x = x + R(-0.08, 0.08);
      p.y = 0.02 - size * CM * 0.5;
      p.vx = dir * R(0.5, 2.6);
      p.vy = R(-1.3, -0.2);
      p.drag = 4.5;
      p.life = R(0.28, 0.5);
      p.size = size * R(0.7, 1.2);
      p.end = size * 0.3;
      p.color = "#ffe0a0";
    });
  }
  /** 쟁반이 얹히며 양옆으로 새어 나가는 바람. y 는 아래가 + */
  gust(x, y) {
    for (const d of [-1, 1])
      this.emit(3, (p) => {
        p.kind = puff;
        p.x = x + d * 0.42;
        p.y = y;
        p.vx = d * R(1.2, 3);
        p.vy = R(-0.9, 0.2);
        p.drag = 6;
        p.life = R(0.22, 0.36);
        p.size = R(5, 9);
        p.end = 1;
        p.color = "#fff3c9";
      });
  }
  /** "착!": 퍼지는 고리와 별. k = 높이 쌓은 정도 0..1 */
  sparkle(x, y, n, k) {
    this.emit(1, (p) => {
      p.kind = ring;
      p.x = x;
      p.y = y;
      p.size = 40;
      p.end = 95 + k * 70;
      p.w = 0.11;
      p.life = 0.3;
    });
    this.emit(n, (p) => {
      const a = R(TAU);
      p.kind = star;
      p.x = x + Math.cos(a) * 0.45;
      p.y = y + Math.sin(a) * 0.12;
      p.vx = Math.cos(a) * R(2, 5.5);
      p.vy = Math.sin(a) * R(1.5, 4) - 1.5;
      p.grav = 7;
      p.drag = 2;
      p.rot = R(3);
      p.vr = R(-9, 9);
      p.life = R(0.35, 0.65);
      p.size = R(8, 15);
      p.end = 2;
      p.color = R() < 0.5 ? "#fff" : "#fff27a";
    });
  }
  /** "휴~": 입에서 나오는 한숨 */
  sigh(x, y, dir) {
    this.emit(4, (p, i) => {
      p.kind = puff;
      p.x = x;
      p.y = y;
      p.vx = dir * (1.1 + i * 0.5);
      p.vy = R(-0.5, 0.1);
      p.drag = 3;
      p.delay = i * 0.05;
      p.life = 0.55;
      p.size = 3 + i;
      p.end = 9 + i * 1.5;
      p.color = "#fff";
    });
  }
  /** 테이블에 한 장 놓일 때마다 튀는 동전 */
  clink(x, y) {
    this.emit(2, (p) => {
      p.kind = coin;
      p.x = x + R(-0.2, 0.2);
      p.y = y;
      p.vx = R(-2, 2);
      p.vy = R(-5.5, -3);
      p.grav = 14;
      p.vr = R(10, 20);
      p.life = 0.6;
      p.size = p.end = 9;
    });
  }
  /** 손님이 먹어 치운 자리의 작은 김 */
  steam(x, y) {
    this.emit(2, (p) => {
      p.kind = puff;
      p.x = x + R(-0.3, 0.3);
      p.y = y;
      p.vy = -0.8;
      p.life = 0.3;
      p.size = 10;
      p.end = 3;
      p.color = "#fff3c9";
    });
  }
  /** 음식이 바닥에 철퍼덕 */
  splat(x, y, food) {
    this.emit(6, (p) => {
      p.kind = crumb;
      p.x = x;
      p.y = y;
      p.vx = R(-3, 3);
      p.vy = R(-4.5, -1.5);
      p.grav = 16;
      p.life = R(0.45, 0.75);
      p.size = R(3.5, 7);
      p.end = p.size;
      p.vr = R(-12, 12);
      p.floor = R(0, 0.4);
      p.color = FOOD_COLOR[food];
    });
  }
  /** 쟁반이 바닥에 부딪힘: 사기 조각과 먼지. first = 그 쟁반이 처음 닿은 순간 */
  smash(x, y, first) {
    this.emit(first ? 6 : 2, (p) => {
      p.kind = shard;
      p.x = x + R(-0.3, 0.3);
      p.y = y;
      p.vx = R(-4, 4);
      p.vy = R(-6, -2);
      p.grav = 18;
      p.life = R(0.45, 0.85);
      p.size = R(6, 12);
      p.end = p.size * 0.8;
      p.vr = R(-15, 15);
      p.floor = R(0, 0.45);
    });
    this.emit(3, (p) => {
      p.kind = puff;
      p.x = x;
      p.y = y + 0.02;
      p.vx = R(-2.5, 2.5);
      p.vy = R(-1, 0);
      p.drag = 5;
      p.life = R(0.3, 0.5);
      p.size = R(8, 15);
      p.end = 3;
      p.color = "#ffe9a8";
    });
  }
  /** 하늘에서 내리는 만 원짜리 한 장 */
  bill(x, y) {
    this.emit(1, (p) => {
      p.kind = bill;
      p.x = x;
      p.y = y;
      p.vx = R(-0.4, 0.4);
      p.vy = R(1.6, 2.8);
      p.life = 4;
      p.size = p.end = R(17, 23);
      p.fade = 4;
      p.data = R(9);
      p.vr = R(-2, 2);
      p.floor = R(-0.05, 0.6);
      p.bounce = 0;
    });
  }
  /** 무너질 때 가격의 글자 하나가 툭 떨어진다. size 는 m */
  letter(c, x, y, size) {
    this.emit(1, (p) => {
      p.kind = glyph;
      p.data = c;
      p.x = x;
      p.y = y;
      p.vx = R(-1.6, 1.6);
      p.vy = R(-2.5, 0.4);
      p.grav = 15;
      p.vr = R(-7, 7);
      p.size = p.end = size / CM;
      p.life = R(0.75, 1.05);
      p.floor = R(-0.05, 0.5);
      p.bounce = 0.42;
      p.color = "#7c7064";
    });
  }
}

/** 만화 글자: 쾅 커졌다가 제자리로, 잠시 뒤 훅 사라진다. 화면 px 좌표. */
export class Words {
  constructor() {
    this.a = [];
  }
  clear() {
    this.a.length = 0;
  }
  /** o: size, fill, stroke, rim(가격이면 먹선 한 겹 더), rot, life, vy, star(뒤에 까는 폭발 무늬 색), to(마지막에 날아가 꽂힐 곳 {x,y}. 이미 떠 있던 글자이므로 부풀기만 한다), room(옆으로 부풀 여유) */
  add(text, x, y, o = {}) {
    this.a.push({
      text,
      x,
      y,
      age: 0,
      size: 40,
      fill: "#fff",
      stroke: INK,
      rot: 0,
      life: 0.7,
      vy: -20,
      rim: false,
      star: null,
      to: null,
      room: 0.3,
      ...o,
    });
    if (this.a.length > 8) this.a.shift();
  }
  step(dt) {
    for (const w of this.a) {
      w.age += dt;
      w.y += w.vy * dt;
    }
    this.a = this.a.filter((w) => w.age < w.life);
  }
  draw(g) {
    for (const w of this.a) {
      g.save();
      if (w.to) {
        // 부풀었다가 → 간판으로 빨려 들어간다
        const fly = ease.in3(clamp((w.age / w.life - 0.52) / 0.48)),
          swell = Math.sin(Math.PI * clamp(w.age / 0.26)),
          far = 1 - fly * 0.6;
        g.translate(lerp(w.x, w.to.x, fly), lerp(w.y, w.to.y, fly));
        g.rotate(w.rot * (1 - fly));
        g.scale((1 + swell * w.room) * far, (1 + swell * 0.38) * far);
      } else {
        const pop = w.age < 0.13 ? ease.outBack(w.age / 0.13, 3.2) : 1,
          k = Math.max(0.01, pop * clamp((w.life - w.age) / 0.12));
        g.translate(w.x, w.y);
        g.rotate(w.rot + (1 - pop) * 0.4);
        g.scale(k, k);
      }
      if (w.star) {
        const r = w.size * (0.36 * w.text.length + 0.44);
        g.save();
        g.scale(1, 0.78);
        burst(g, r * 0.78, r * 1.12, 11, w.rot * 3);
        ink(g, w.star, w.size * 0.09);
        g.restore();
      }
      if (w.text[0] === "₩") price(g, w.text, 0, 0, w.size, w);
      else word(g, w.text, 0, w.size * 0.04, w.size, w.fill, w.stroke, 0.24);
      g.restore();
    }
  }
}

/** 테이블에서 돈 간판으로 날아가는 동전들. 도착할 때마다 land(몫) 을 부른다. 화면 px. */
export class CoinFlight {
  constructor(land) {
    this.a = [];
    this.land = land;
  }
  clear() {
    this.a.length = 0;
  }
  add(x, y, delay, part) {
    this.a.push({ x, y, t: -delay, T: R(0.42, 0.56), bx: R(-90, 90), by: R(-150, -40), rot: R(6), part });
  }
  step(dt, tx, ty) {
    for (const c of this.a) {
      c.t += dt;
      if (c.t >= c.T) {
        c.dead = true;
        this.land(c.part);
      }
    }
    this.a = this.a.filter((c) => !c.dead);
    this.tx = tx;
    this.ty = ty;
  }
  draw(g, r) {
    for (const c of this.a) {
      if (c.t < 0) continue;
      const k = ease.in2(c.t / c.T) * 0.75 + (c.t / c.T) * 0.25,
        q = 1 - k,
        mx = (c.x + this.tx) / 2 + c.bx,
        my = (c.y + this.ty) / 2 + c.by,
        x = q * q * c.x + 2 * q * k * mx + k * k * this.tx,
        y = q * q * c.y + 2 * q * k * my + k * k * this.ty;
      g.save();
      g.translate(x, y);
      g.scale(Math.max(0.2, Math.abs(Math.cos(c.rot + c.t * 16))), 1);
      oval(g, 0, 0, r);
      ink(g, "#ffd83a", r * 0.3);
      oval(g, 0, 0, r * 0.58);
      ink(g, null, r * 0.18, "#b87a00");
      g.restore();
    }
  }
}
