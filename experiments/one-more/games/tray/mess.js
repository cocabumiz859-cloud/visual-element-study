// 난장판: 무너진 탑, 그리고 못 받아 바닥에 떨어진 쟁반.
// 쟁반이 튀고, 음식이 쏟아져 얼룩을 남기고, 마지막 한 장은 빙글빙글 돌다 챙 하고 멈추고, 국수 그릇은 머리에 폭 씌워진다.
import { TAU, clamp, damp, Spring, R } from "../../core/kit.js";
import { C } from "./sim.js";
import { INK, PAL, ink, oval, box, line } from "./draw.js";

const G = 34; // 난장판의 중력(m/s²). 빨리 떨어져야 통쾌하다
const STAIN = ["#e8432a", "#fffdf6", "#ffdf4f", "#8fc23e", "#7a3d16", "#ffedbc"]; // 음식 얼룩 색(음식 번호 순). 주황 바닥에서 보이는 색만
export const SPIN = 1.75; // 마지막 쟁반이 도는 시간
export const spinTurns = (t) => 2.2 * t + (7 * t ** 3) / 3; // t 초까지 돈 바퀴 수. 점점 빨라진다. 소리(sounds.js 의 spin)도 이 식을 따른다
const LITTER = { tray: 1.6, stain: 2.2 }; // 못 받은 쟁반과 얼룩이 사라지는 시간
const BOWL = { y: 7.2, vy: -3, wait: 0.24 }; // 국수 그릇이 떨어지기 시작하는 높이, 속도, 기다림

export class Mess {
  constructor() {
    this.reset();
  }
  reset() {
    this.on = false;
    this.t = 0;
    this.a = []; // 날아다니는 쟁반(kind tray)과 음식(kind food)
    this.stains = [];
    this.hits = []; // 이번 프레임에 땅에 닿은 것들. view 가 소리와 입자를 붙인다
    this.bowl = null;
    this.spin = null;
    this.crashed = false;
    this.W = 4; // 좌우 벽
    this.spinView = [-3, 3]; // 마지막 쟁반이 돌 수 있는 가로 범위
  }
  piece(o) {
    // gy: 바닥 어디쯤에 떨어지는가(+ 는 주인공보다 앞), wait: 떨어지기 시작할 때까지, n: 튄 횟수
    this.a.push({ kind: "tray", r: 0, vr: 0, vx: 0, vy: 0, wait: 0, n: 0, old: 0, rest: false, full: true, last: false, ...o });
  }
  /** 탑의 지금 모습 그대로 허물어뜨린다. at 번째 칸 위부터 먼저, 나머지는 조금 늦게. */
  start(s, tower, at, side, W, spinView) {
    this.reset();
    this.on = true;
    this.W = W;
    this.spinView = spinView;
    const n = tower.a.length;
    for (let i = 0; i < n; i++) {
      const upper = i >= at,
        last = i === n - 1;
      let vx = (s.tv[i] ?? 0) * 0.5 + side * (upper ? 0.5 + (i - at) * 0.22 : -0.3) + R(-0.5, 0.5);
      if (last) {
        const fall = Math.sqrt((2 * tower.y[i]) / G); // 마지막 한 장은 화면 안에 떨어지게 겨눈다
        vx = clamp(vx, (spinView[0] - tower.x[i]) / fall, (spinView[1] - tower.x[i]) / fall);
      }
      this.piece({
        food: tower.a[i].food,
        x: tower.x[i],
        y: tower.y[i],
        r: tower.r[i],
        vx,
        vy: upper ? R(-0.6, 0.9) : R(-0.5, 0.3),
        vr: side * R(0.8, 3.4) * (upper ? 1 : -0.7),
        wait: upper ? 0 : 0.05 + (at - i) * 0.025,
        gy: last ? 0.42 : R(-0.16, 0.5),
        last,
      });
    }
    this.bowl = { ...BOWL, on: false, wob: new Spring(0, 260, 9) };
  }
  /** 못 받은 한 장이 바닥에 떨어진다(판은 계속된다). */
  drop(food, x, vy) {
    this.on = true;
    this.piece({ food, x, y: 0.02, vx: R(-0.8, 0.8), vy, vr: R(-3, 3), gy: R(0.05, 0.3) });
  }
  /** 못 받은 것들은 잠시 뒤 사라진다. */
  fade(dt) {
    for (const p of [...this.a, ...this.stains]) p.old += dt;
    this.a = this.a.filter((p) => p.old < LITTER.tray);
    this.stains = this.stains.filter((q) => q.old < LITTER.stain);
  }

  update(dt, headX) {
    this.t += dt;
    for (const p of [...this.a]) this.fly(p, dt);
    this.a = this.a.filter((p) => !p.gone);
    for (const q of this.stains) q.k = Math.min(1, q.k + dt * 9);
    if (this.bowl) this.dropBowl(dt, headX);
    if (this.spin) this.spin.t = Math.min(SPIN, this.spin.t + dt);
  }
  fly(p, dt) {
    if (p.wait > 0) {
      p.wait -= dt;
      return;
    }
    if (p.rest) {
      p.r = damp(p.r, p.flat, 16, dt);
      return;
    }
    p.vy -= G * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += p.vr * dt;
    if (Math.abs(p.x) > this.W && p.vx * p.x > 0) {
      p.vx *= -0.5;
      p.x = Math.sign(p.x) * this.W;
    }
    const floor = 0.03 - p.gy;
    if (p.y > floor || p.vy > 0) return;
    p.y = floor;
    p.n++;
    if (p.kind === "tray") this.bounceTray(p, -p.vy, floor);
    else this.bounceFood(p, -p.vy, floor);
  }
  bounceTray(p, v, floor) {
    this.hits.push({ x: p.x, y: floor, v, first: p.full, food: p.food });
    if (p.full) {
      p.full = false; // 음식이 쟁반을 떠나 튀어 오른다
      const from = { kind: "food", food: p.food, gy: p.gy, x: p.x, y: floor + 0.1, r: p.r };
      this.piece({ ...from, vx: p.vx * 0.7 + R(-1.8, 1.8), vy: v * R(0.28, 0.5), vr: R(-9, 9) });
      if (p.last) {
        this.spin = { x: clamp(p.x, ...this.spinView), gy: 0.55, t: 0 };
        this.hits.push({ x: p.x, y: 0, v: 5, spin: true });
        p.gone = true;
      }
    }
    p.vy = v * 0.34;
    p.vx *= 0.62;
    p.vr = R(-7, 7) * clamp(v / 8, 0.2, 1);
    if (v < 2.6 || p.n > 4) {
      p.rest = true;
      p.flat = Math.round(p.r / Math.PI) * Math.PI + R(-0.12, 0.12);
    }
  }
  bounceFood(p, v, floor) {
    if (p.n === 1) {
      this.stains.push({ x: p.x, y: p.gy + 0.02, r: R(0.22, 0.42), color: STAIN[p.food], k: 0, old: 0 });
      this.hits.push({ x: p.x, y: floor, v: v * 0.6, splat: true, food: p.food });
    }
    p.vy = v * 0.25;
    p.vx *= 0.5;
    p.vr *= 0.4;
    if (p.n > 2) {
      p.rest = true;
      p.flat = p.r;
    }
  }
  dropBowl(dt, headX) {
    const b = this.bowl;
    if (b.on) {
      b.wob.step(dt);
      return;
    }
    if ((b.wait -= dt) > 0) return;
    b.vy -= G * dt;
    b.y += b.vy * dt;
    if (b.y > C.HEAD + 0.02) return;
    b.on = true;
    b.wob.kick(9);
    this.hits.push({ x: headX, y: C.HEAD, v: 9, bonk: true });
  }

  // ---- 그리기
  drawStains(g) {
    for (const q of this.stains) {
      const k = q.k * clamp((LITTER.stain - q.old) / 0.3);
      oval(g, q.x, q.y, q.r * k, q.r * 0.26 * k);
      ink(g, q.color, 0.022);
      oval(g, q.x + q.r * 0.9, q.y + 0.03, q.r * 0.16 * k, q.r * 0.06 * k);
      ink(g, q.color, 0.018);
    }
  }
  /** front=false 는 주인공 뒤쪽, true 는 앞쪽에 떨어진 것들 */
  draw(g, spr, front) {
    for (const p of this.a) {
      if (p.gy > 0.06 !== front) continue;
      const k = clamp((LITTER.tray - p.old) / 0.25, 0.01, 1),
        lift = p.kind === "tray" ? 0.05 : 0.16; // 회전의 중심
      g.save();
      g.translate(p.x, -p.y - lift);
      g.scale(k, k);
      g.rotate(p.r);
      g.translate(0, lift);
      if (p.kind === "food") spr.drawFood(g, p.food);
      else if (p.full) spr.draw(g, p.food, 1);
      else spr.drawPlate(g);
      g.restore();
    }
    if (front && this.spin) this.drawSpin(g);
  }
  /** 동전처럼 도는 마지막 쟁반: 점점 눕고 점점 빨라지다 뚝. */
  drawSpin(g) {
    const { x, gy, t } = this.spin,
      left = 1 - t / SPIN,
      tilt = 1.15 * left ** 0.75, // 서 있는 정도(rad)
      turn = TAU * spinTurns(t),
      rx = 0.46,
      ry = Math.abs(Math.sin(turn)) * Math.sin(tilt) * rx * 0.9 + 0.055;
    g.save();
    g.translate(x, gy);
    g.fillStyle = "rgba(90,45,0,.35)";
    oval(g, 0, 0.03, rx, 0.08);
    g.fill();
    g.translate(0, -Math.sin(tilt) * rx * 0.8 - 0.03);
    g.rotate(Math.cos(turn) * tilt * 0.75);
    oval(g, 0, 0.03, rx, ry);
    ink(g, PAL.steelLo, 0.04);
    oval(g, 0, 0, rx, ry);
    ink(g, "#eef4f6", 0.035);
    oval(g, 0, 0, rx * 0.78, ry * 0.72);
    ink(g, "#d3dde1", 0.02, "#8d9ba3");
    if (left > 0) line(g, [-rx * 0.5, -ry * 0.25, -rx * 0.1, -ry * 0.42], 0.03, "#fff");
    g.restore();
  }
  /** 머리에 뒤집어쓴 국수 그릇. 원점은 머리 꼭대기. */
  drawBowl(g) {
    const b = this.bowl;
    if (!b || (!b.on && b.wait > 0)) return;
    g.save();
    if (b.on) {
      g.rotate(b.wob.x * 0.12 + 0.1);
      this.drawNoodles(g);
    } else {
      g.translate(0, C.HEAD - b.y);
      g.rotate(b.y * 0.7);
    }
    const shell = () => {
      g.beginPath();
      g.moveTo(-0.4, 0.04);
      g.quadraticCurveTo(-0.36, -0.24, -0.16, -0.26);
      g.lineTo(0.16, -0.26);
      g.quadraticCurveTo(0.36, -0.24, 0.4, 0.04);
      g.closePath();
    };
    shell();
    ink(g, "#fff", 0.046);
    box(g, -0.17, -0.32, 0.34, 0.07, 0.02); // 굽
    ink(g, "#fff", 0.04);
    shell();
    g.clip();
    line(g, [-0.42, -0.02, 0.42, -0.02], 0.035, PAL.blue);
    for (let i = -2; i < 3; i++) {
      oval(g, i * 0.14, -0.13, 0.04);
      ink(g, null, 0.02, PAL.blue);
    }
    g.restore();
  }
  /** 얼굴로 흘러내린 국수 가락 */
  drawNoodles(g) {
    const strands = [[-0.3, 0.34], [-0.2, 0.22], [-0.08, 0.3], [0.1, 0.2], [0.22, 0.36], [0.31, 0.24]]; // [가로 자리, 길이]
    g.lineCap = "round";
    for (const [x, len] of strands) {
      const w = Math.sin(this.t * 6 + x * 9) * 0.02;
      g.beginPath();
      g.moveTo(x, 0.02);
      g.bezierCurveTo(x + 0.04 + w, len * 0.4, x - 0.04 + w, len * 0.7, x + 0.02 + w * 2, len);
      g.lineWidth = 0.075;
      g.strokeStyle = INK;
      g.stroke();
      g.lineWidth = 0.042;
      g.strokeStyle = "#fff0c4";
      g.stroke();
    }
  }
}
