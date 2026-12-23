// 해녀. 각도 사슬로 된 뼈대가 물처럼 이어 움직이고, 몸은 굵기가 변하는 선으로 그린다. 1 = 1m.
import { TAU, clamp, lerp, damp, angDiff, Spring, R } from "../../core/kit.js";
import { pen, put } from "./paint.js";
import { TOP, water, mixc, rgb } from "./sea.js";
import { len as length } from "./sim.js";

const S = 1.3; // 실제 몸집보다 조금 크게. 작은 화면에서도 몸짓이 읽힌다
const NECK = 0.19 * S,
  HEAD = 0.36 * S,
  HIP = 0.42 * S,
  THIGH = 0.38 * S,
  SHIN = 0.36 * S,
  FIN = 0.6 * S,
  ARM = 0.27 * S,
  FORE = 0.27 * S;
const PULL = 0.68; // 팔을 한 바퀴 젓는 동안 물을 긁어내리는 몫. 나머지는 재빨리 되돌린다
const FLY = 0.2; // 담은 것이 손에서 그물까지 날아가는 시간(초)
const RIBBON = [0.045, 0.062, 0.07, 0.072, 0.07, 0.066, 0.062]; // 머릿수건 자락의 폭
const FOLDS = [
  [-0.15, -0.05, -0.06, 0.1, 0.12, 0.112],
  [-0.165, 0.045, -0.09, 0.16, 0.05, 0.158],
]; // 머릿수건의 주름 [시작, 휨, 끝]
const cos = Math.cos,
  sin = Math.sin;

export class Diver {
  constructor() {
    this.reset(0, 0);
  }
  reset(x, y, a = -Math.PI / 2) {
    this.x = x;
    this.y = y;
    this.chest = this.head = this.hip = a;
    this.roll = 1;
    this.side = 1;
    this.ph = 0;
    this.t = 0;
    this.amp = 0.1;
    this.leg = [0, 1].map(() => ({ thigh: a, shin: a, fin: a, base: a, low: a }));
    this.hand = [
      { x: x + 0.3, y },
      { x: x - 0.2, y },
    ];
    this.scarf = Array.from({ length: 7 }, () => ({ x, y, px: x, py: y }));
    this.net = {
      x: x - cos(a) * 1.1,
      y: y - sin(a) * 1.1,
      vx: 0,
      vy: 0,
      a: 0,
      r: 0.2,
      sq: new Spring(0, 260, 13),
      items: [],
      tug: 0, // 끈을 당기는 힘(0..1)
    };
    this.blink = 2;
    this.eye = 1;
    this.focus = 0;
    this.gasp = 0; // 입을 크게 벌린 정도: 수면을 뚫는 순간 참았던 숨이 터진다
    this.fold = -1; // fold: 팔꿈치가 접히는 쪽(-1 등, 1 배)
    this.turn = 0;
    this.vx = this.vy = 0;
    this.#joints(); // 첫 프레임은 시간이 흐르지 않은 채(dt=0) 그려지기도 한다
  }
  /** 하나 담았다: 있던 자리(from)에서 손을 거쳐 그물로 날아들고, 닿는 순간 그물이 출렁이며 불룩해진다. */
  stuff(k, big, from) {
    this.net.items.push({ k, big, s: 0, a: this.net.items.length * 2.4, r: 0, fly: 0, x: from.x, y: from.y });
  }

  /**
   * o: x, y, vx, vy, dir(가고 싶은 각도), thrust, pose("swim"|"hold"|"leap"|"limp"), reach({x,y}|null), look(바라볼 각도), hurry(0..1), grip({x,y})
   */
  step(dt, o) {
    if (dt <= 0) return;
    this.t += dt;
    const th = o.thrust,
      swim = o.pose === "swim",
      n = this.net.items.length,
      load = 1 - Math.exp(-n / 22); // 그물의 무게(0..1). 숫자가 아니라 몸이 말한다: 엉덩이가 그물 쪽으로 처지고, 발차기가 느리고 커지고, 찰 때마다 끈이 늘어난다
    this.x = o.x;
    this.y = o.y;
    this.vx = o.vx;
    this.vy = o.vy;
    // ---- 몸통: 가슴이 먼저 돌고 엉덩이, 허벅지, 종아리, 오리발이 차례로 따라온다
    const was = this.chest,
      d = angDiff(this.chest, o.dir);
    this.chest += d * (1 - Math.exp(-dt * (swim ? 10 + th * 4 : o.pose === "limp" ? 1.1 : 6)));
    this.turn = damp(this.turn, (this.chest - was) / dt, 14, dt);
    if (Math.abs(cos(this.chest)) > 0.25) this.side = cos(this.chest) > 0 ? 1 : -1;
    this.roll = damp(this.roll, o.side ?? this.side, 11, dt);
    const face = o.look ?? o.dir;
    this.head += angDiff(this.head, this.chest + clamp(angDiff(this.chest, face), -0.6, 0.6)) * (1 - Math.exp(-dt * 18));
    const follow = (a, to, rate, max) => {
      a += angDiff(a, to) * (1 - Math.exp(-dt * rate));
      const q = angDiff(to, a);
      return Math.abs(q) > max ? to + Math.sign(q) * max : a;
    };
    this.hip = follow(this.hip, this.chest + (swim ? clamp(angDiff(this.chest, this.net.a), -0.8, 0.8) * load * 0.6 : 0), 9, 0.85);
    // ---- 발차기
    const hur = o.hurry ?? 0,
      hz = swim ? 0.55 + th * (1.75 - 0.6 * load) + hur * 0.7 : o.pose === "limp" ? 0.12 : 0.6 + hur * 1.4;
    this.ph += dt * hz * TAU;
    this.amp = damp(this.amp, swim ? 0.1 + th * (0.3 + 0.12 * load) : o.pose === "limp" ? 0.1 : 0.22 + hur * 0.16, 9, dt);
    this.leg.forEach((L, i) => {
      const p = this.ph + i * Math.PI,
        A = this.amp,
        r = this.roll;
      L.base = follow(L.base, this.hip, 7.5, 0.75);
      L.low = follow(L.low, L.base, 7, 0.8);
      L.thigh = L.base + A * sin(p) * r;
      L.shin = L.low + r * (A * 1.05 * sin(p - 1.05) + (0.16 + A * 0.5));
      L.fin = follow(L.fin, L.shin + r * A * 0.9 * sin(p - 1.9), 15, 1.0);
    });
    this.#joints();
    // ---- 손: 앞손은 물건 쪽으로 뻗고, 뒷손은 그물 끈을 쥔다
    const J = this.J,
      f = [cos(this.head), sin(this.head)],
      b = this.#back(this.chest),
      st = sin(this.ph * 0.5),
      to = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ],
      arm = ARM + FORE;
    if (o.pose === "hold") {
      to[0].x = o.grip.x + 0.02 * this.side;
      to[0].y = o.grip.y - 0.06;
      to[1].x = o.grip.x + 0.16 * this.side;
      to[1].y = o.grip.y + 0.02;
    } else if (o.pose === "leap") {
      to[0].x = J.sx + 0.42 * S;
      to[0].y = J.sy - 0.36 * S;
      to[1].x = J.sx - 0.42 * S;
      to[1].y = J.sy - 0.32 * S;
    } else if (o.pose === "limp") {
      // 힘이 빠진 두 팔이 벌어진다. 하나는 아직 수면 쪽을 향하고, 하나는 등 뒤로 떨어진다
      const sway = sin(this.t * 0.7) * 0.06,
        sink = cos(this.t * 0.6) * 0.05;
      to[0].x = J.sx + 0.24 * S + sway;
      to[0].y = Math.max(TOP + 0.08, J.sy - 0.46 * S + sink); // 수면 바로 밑까지만
      to[1].x = J.sx - 0.44 * S - sway;
      to[1].y = J.sy + 0.2 * S - sink;
    } else {
      // 앞손은 늘 가는 쪽으로 뻗는다. 급하면(hurry) 가까운 손이 크게 원을 그리며 물을 긁어내린다
      const bob = 0.9 + 0.08 * sin(this.ph * 0.5) * hur,
        off = 0.12 * (1 - th * 0.6),
        h = [cos(this.hip), sin(this.hip)];
      to[0].x = J.sx + f[0] * arm * bob - b[0] * off;
      to[0].y = J.sy + f[1] * arm * bob - b[1] * off;
      const c = ((this.ph * 0.5) / TAU) % 1,
        pull = c < PULL,
        k = pull ? c / PULL : (c - PULL) / (1 - PULL),
        up = cos(Math.PI * (pull ? 0.12 + 0.8 * k : 0.92 - 0.8 * k)); // up: 1 머리 위 … -1 허리
      const far = pull ? 0.96 : 0.5,
        out = Math.sqrt(1 - up * up) * (pull ? 1 : 0.35); // 긁을 때는 팔을 뻗어 넓게, 되돌릴 때는 접어 몸에 붙여
      const rest = [-h[0] * arm - b[0] * (0.02 + 0.05 * st), -h[1] * arm - b[1] * (0.02 + 0.05 * st)],
        row = [(f[0] * up - b[0] * out) * arm * far, (f[1] * up - b[1] * out) * arm * far];
      to[1].x = J.sx + lerp(rest[0], row[0], hur);
      to[1].y = J.sy + lerp(rest[1], row[1], hur);
      if (o.reach) {
        const dx = o.reach.x - J.sx,
          dy = o.reach.y - J.sy,
          m = length(dx, dy) || 1,
          k = Math.min(1, arm / m);
        to[0].x = J.sx + dx * k;
        to[0].y = J.sy + dy * k;
      }
    }
    this.hand.forEach((h, i) => {
      const k = 1 - Math.exp(-dt * (o.pose === "limp" ? 2 : o.reach && i === 0 ? 30 : 16));
      h.x += o.vx * dt;
      h.y += o.vy * dt;
      h.x += (to[i].x - h.x) * k;
      h.y += (to[i].y - h.y) * k;
      const dx = h.x - J.sx,
        dy = h.y - J.sy,
        m = length(dx, dy);
      if (m > arm) {
        h.x = J.sx + (dx / m) * arm;
        h.y = J.sy + (dy / m) * arm;
      }
    });
    // ---- 머릿수건 끝자락
    const P = this.scarf,
      hb = this.#back(this.head),
      ax = J.hx - f[0] * 0.1 * S + hb[0] * 0.13 * S,
      ay = J.hy - f[1] * 0.1 * S + hb[1] * 0.13 * S,
      air = o.pose === "leap" ? 9 : 0;
    P[0].x = ax;
    P[0].y = ay;
    for (let i = 1; i < P.length; i++) {
      const p = P[i],
        k = Math.exp(-dt * (air ? 1.5 : 5));
      const vx = (p.x - p.px) * k,
        vy = (p.y - p.py) * k;
      p.px = p.x;
      p.py = p.y;
      const fl = 0.55 * dt * dt * 60 * (1 - i * 0.08);
      p.x += vx + (hb[0] * 0.5 - f[0]) * fl * 0.35;
      p.y += vy + (air ? air * dt * dt : 0) + (hb[1] * 0.5 - f[1]) * fl * 0.35;
    }
    for (let q = 0; q < 3; q++)
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1],
          p = P[i],
          dx = p.x - a.x,
          dy = p.y - a.y,
          m = length(dx, dy) || 1e-6,
          L = 0.098 * S;
        if (m > L) {
          const e = (m - L) / m;
          if (i === 1) {
            p.x -= dx * e;
            p.y -= dy * e;
          } else {
            p.x -= dx * e * 0.6;
            p.y -= dy * e * 0.6;
            a.x += dx * e * 0.4;
            a.y += dy * e * 0.4;
          }
        }
      }
    // ---- 그물: 끈에 매달려 끌려온다. 무거울수록 처진다
    const N = this.net,
      want = 0.17 + 0.098 * Math.sqrt(n);
    N.tug = swim ? load * th * Math.max(0, sin(this.ph * 2)) : 0;
    N.r = damp(N.r, want, 9, dt);
    N.sq.step(dt);
    const A = this.anchor(),
      len = 0.22 + N.r * 1.05 + 0.16 * N.tug,
      g = air ? 9 : 0.9 + 4.4 * load;
    N.vy += g * dt;
    const dk = Math.exp(-dt * (air ? 0.6 : 2.4));
    N.vx *= dk;
    N.vy *= dk;
    N.x += N.vx * dt;
    N.y += N.vy * dt;
    const dx = N.x - A.x,
      dy = N.y - A.y,
      m = length(dx, dy) || 1e-6;
    if (m > len) {
      const ux = dx / m,
        uy = dy / m;
      N.x = A.x + ux * len;
      N.y = A.y + uy * len;
      const rv = (N.vx - o.vx) * ux + (N.vy - o.vy) * uy;
      if (rv > 0) {
        N.vx -= ux * rv;
        N.vy -= uy * rv;
      }
    }
    N.a = Math.atan2(A.y - N.y, A.x - N.x);
    for (let i = 0; i < n; i++) {
      const q = N.items[i];
      if (q.fly < 1 && (q.fly += dt / FLY) >= 1) N.sq.kick(4 + q.big * 7);
      q.s = damp(q.s, 1, 12, dt);
      q.r = damp(q.r, Math.sqrt((i + 0.6) / (n + 0.4)), 6, dt);
    }
    // ---- 눈과 고개, 팔꿈치
    this.fold = damp(this.fold, o.pose === "hold" ? 1 : -1, 10, dt); // 테왁에 기댈 때는 팔꿈치를 내려 얼굴을 가리지 않는다
    this.focus = damp(this.focus, o.reach || o.pose === "leap" ? 1 : hur * 0.8, 9, dt);
    this.gasp = damp(this.gasp, o.pose === "leap" ? 1 : 0, 12, dt);
    this.blink -= dt;
    if (this.blink < 0) this.blink = R(1.8, 4.2);
    this.eye = damp(this.eye, o.pose === "limp" || o.shut ? 0 : this.blink < 0.11 ? 0 : 1, 40, dt);
  }
  /** 등 쪽을 가리키는 방향. 몸을 굴리는 동안에는 짧아진다. */
  #back(a) {
    return [sin(a) * this.roll, -cos(a) * this.roll];
  }
  /** 그물 끈을 맨 자리(허리춤) */
  anchor() {
    const J = this.J;
    return { x: lerp(J.px, this.hand[1].x, 0.35), y: lerp(J.py, this.hand[1].y, 0.35) };
  }
  /** 입: 물방울이 나오는 자리 */
  mouth() {
    const J = this.J,
      b = this.#back(this.head);
    return { x: J.hx - b[0] * 0.15 * S, y: J.hy - b[1] * 0.15 * S };
  }
  fin(i) {
    return this.J.leg[i];
  }
  #joints() {
    const x = this.x,
      y = this.y,
      c = this.chest,
      J = (this.J ??= { leg: [{}, {}] });
    J.sx = x + cos(c) * 0.13 * S;
    J.sy = y + sin(c) * 0.13 * S;
    J.nx = x + cos(c) * NECK;
    J.ny = y + sin(c) * NECK;
    J.hx = J.nx + cos(this.head) * (HEAD - NECK);
    J.hy = J.ny + sin(this.head) * (HEAD - NECK);
    const m = this.hip;
    J.wx = x - cos(lerp(c, c + angDiff(c, m), 0.5)) * HIP * 0.52;
    J.wy = y - sin(lerp(c, c + angDiff(c, m), 0.5)) * HIP * 0.52;
    J.px = J.wx - cos(m) * HIP * 0.48;
    J.py = J.wy - sin(m) * HIP * 0.48;
    this.leg.forEach((L, i) => {
      const q = J.leg[i],
        o = this.#back(m),
        k = i ? -0.03 : 0.03;
      q.hx = J.px + o[0] * k;
      q.hy = J.py + o[1] * k;
      q.kx = q.hx - cos(L.thigh) * THIGH;
      q.ky = q.hy - sin(L.thigh) * THIGH;
      q.ax = q.kx - cos(L.shin) * SHIN;
      q.ay = q.ky - sin(L.shin) * SHIN;
      const mid = lerp(L.shin, L.shin + angDiff(L.shin, L.fin), 0.45);
      q.mx = q.ax - cos(mid) * FIN * 0.5;
      q.my = q.ay - sin(mid) * FIN * 0.5;
      q.tx = q.mx - cos(L.fin) * FIN * 0.5;
      q.ty = q.my - sin(L.fin) * FIN * 0.5;
    });
  }

  // ---------------- 그리기
  /** d=깊이(m), art=구운 그림들, glow=그물의 빛(0..1), sun=물 밖이면 1 */
  draw(g, art, d, glow, sun = 0) {
    const J = this.J,
      C = this.#colors(d, glow, sun),
      h = this.hip;
    g.lineJoin = g.lineCap = "round";
    // 뒤에서 앞으로: 그물, 머릿수건 자락, 먼 팔다리, 몸통, 가까운 다리, 머리, 가까운 팔
    this.#net(g, art, C, glow);
    this.#tail(g, C);
    this.#arm(g, 0, C.suit, C);
    this.#leg(g, 1, C, false);
    tube(
      [
        J.nx,
        J.ny,
        J.sx,
        J.sy,
        this.x + (this.x - J.sx) * 0.3,
        this.y + (this.y - J.sy) * 0.3,
        J.wx,
        J.wy,
        J.px,
        J.py,
        lerp(J.px, J.leg[0].kx, 0.3),
        lerp(J.py, J.leg[0].ky, 0.3),
      ],
      [0.07, 0.148, 0.16, 0.122, 0.155, 0.11],
    );
    skin(g, C.suit);
    shine(g, C.rim, 0.05);
    this.#leg(g, 0, C, true);
    // 허리의 납 띠
    const b = this.#back(h),
      bx = J.wx - cos(h) * 0.06,
      by = J.wy - sin(h) * 0.06,
      half = 0.128 * S;
    g.strokeStyle = C.shade;
    g.lineWidth = 0.052;
    g.beginPath();
    g.moveTo(bx + b[0] * half, by + b[1] * half);
    g.lineTo(bx - b[0] * half, by - b[1] * half);
    g.stroke();
    g.fillStyle = C.ink;
    for (const k of [-0.06, 0.03]) {
      g.beginPath();
      g.arc(bx + b[0] * k * S, by + b[1] * k * S, 0.036, 0, TAU);
      g.fill();
    }
    this.#headOn(g, C);
    this.#arm(g, 1, C.near, C);
    // 손에서 그물로 날아가는 중인 것들
    for (const q of this.net.items)
      if (q.fly < 1) {
        const N = this.net,
          k = q.fly * q.fly * (3 - 2 * q.fly),
          up = 0.5 * sin(k * Math.PI);
        put(g, art.caught[q.k], lerp(q.x, N.x, k) + b[0] * up, lerp(q.y, N.y, k) + b[1] * up, lerp(0.3, 0.17, k), 1, q.fly * 5);
      }
  }
  /** 깊이와 그물 빛에 따라 달라지는 색. 깊은 곳에서는 진주의 살빛이 흰 것들을 물들인다. 눈에 띄게 달라졌을 때만 다시 섞는다. */
  #colors(d, glow, sun) {
    const was = this.colors;
    if (was && Math.abs(d - was.d) < 0.1 && Math.abs(glow - was.glow) < 0.01 && sun === was.sun) return was;
    const deep = Math.max(0, d),
      day = Math.max(sun, Math.exp(-deep / 16)),
      fog = water(deep),
      night = 1 - day;
    const lit = (c, haze) =>
        mixc(
          c.map((v) => v * (0.38 + 0.62 * day)),
          fog,
          sun ? 0 : haze,
        ),
      warm = (c, to, k) => rgb(mixc(c, to, night * k));
    return (this.colors = {
      d,
      glow,
      sun,
      day,
      suit: rgb(lit([19, 38, 44], 0.05)),
      far: rgb(lit([11, 26, 31], 0.16)),
      near: rgb(lit([28, 53, 60], 0.05)),
      ink: rgb(lit([7, 18, 22], 0)),
      rim: rgb(mixc([176, 226, 212], [255, 206, 178], glow * night), 0.16 + 0.5 * Math.max(day, glow * 0.8)),
      fin: rgb(lit([124, 178, 168], 0.1)),
      fin2: rgb(lit([62, 104, 104], 0.2)),
      white: warm(lit([250, 252, 246], 0.03), [255, 240, 228], 0.45 + glow * 0.35),
      shade: warm(lit([170, 200, 194], 0.1), [196, 176, 164], 0.2 + glow * 0.3),
      skin: rgb(lit([238, 188, 154], 0.03)),
      blush: rgb(lit([214, 146, 118], 0.03)),
      glove: warm(lit([226, 236, 226], 0.05), [240, 214, 196], 0.3 + glow * 0.3),
      glass: rgb(mixc([44, 96, 104], [168, 224, 214], 0.35 + day * 0.6)),
    });
  }
  #leg(g, i, C, near) {
    const q = this.J.leg[i],
      mid = (a, b, k) => lerp(a, b, k);
    // 오리발: 끝으로 갈수록 넓어지며 휜다
    tube([q.ax, q.ay, mid(q.ax, q.mx, 0.5), mid(q.ay, q.my, 0.5), q.mx, q.my, q.tx, q.ty], [0.05, 0.066, 0.078, 0.118]);
    skin(g, near ? C.fin : C.fin2, true);
    if (near) {
      g.strokeStyle = C.suit;
      g.lineWidth = 0.018;
      g.beginPath();
      g.moveTo(q.ax, q.ay);
      g.quadraticCurveTo(q.mx, q.my, q.tx, q.ty);
      g.stroke();
      shine(g, C.rim, 0.03);
    }
    tube(
      [
        q.hx,
        q.hy,
        mid(q.hx, q.kx, 0.5),
        mid(q.hy, q.ky, 0.5),
        q.kx,
        q.ky,
        mid(q.kx, q.ax, 0.45),
        mid(q.ky, q.ay, 0.45),
        q.ax,
        q.ay,
      ],
      [0.112, 0.104, 0.07, 0.069, 0.044],
    );
    skin(g, near ? C.near : C.far);
    if (near) shine(g, C.rim, 0.036);
  }
  /** 어깨에서 손까지. 팔꿈치는 두 뼈 길이로 풀어 등 쪽으로 접힌다. */
  #arm(g, i, color, C) {
    const J = this.J,
      h = this.hand[i],
      dx = h.x - J.sx,
      dy = h.y - J.sy,
      m = length(dx, dy) || 1,
      d = clamp(m, 0.05, ARM + FORE - 0.001),
      ux = dx / m,
      uy = dy / m;
    const a = (d * d + ARM * ARM - FORE * FORE) / (2 * d),
      e = Math.sqrt(Math.max(0, ARM * ARM - a * a)) * this.roll * this.fold,
      ex = J.sx + ux * a - uy * e,
      ey = J.sy + uy * a + ux * e;
    tube([J.sx, J.sy, ex, ey, h.x, h.y], [0.075, 0.058, 0.042]);
    skin(g, color);
    shine(g, C.rim, 0.024, 0.005); // 가는 소매라 윤기를 가장자리에 붙인다. 가운데로 들어오면 멀리서 두 갈래로 보인다
    const p = Math.atan2(h.y - ey, h.x - ex);
    g.fillStyle = C.glove;
    g.beginPath();
    g.ellipse(h.x + ux * 0.025, h.y + uy * 0.025, 0.092, 0.06, p, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(h.x + ux * 0.02 + cos(p + 1.1) * 0.055, h.y + uy * 0.02 + sin(p + 1.1) * 0.055, 0.045, 0.024, p + 0.6, 0, TAU);
    g.fill(); // 엄지
  }
  /** 머릿수건 끝자락. 몸 뒤로 끌리며 물결친다. 끝은 제비꼬리. */
  #tail(g, C) {
    const P = this.scarf,
      n = P.length,
      end = n - 1;
    for (let i = 0; i < n; i++) {
      // 끝으로 갈수록 크게 일렁인다
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(end, i + 1)],
        dx = b.x - a.x,
        dy = b.y - a.y,
        m = length(dx, dy) || 1,
        nx = -dy / m,
        ny = dx / m,
        k = i / end,
        w = sin(this.t * 8.5 - i * 1.15) * 0.062 * k * S,
        half = RIBBON[i] * S;
      const x = (MID.x[i] = P[i].x + nx * w),
        y = (MID.y[i] = P[i].y + ny * w);
      LEFT.x[i] = x + nx * half;
      LEFT.y[i] = y + ny * half;
      RIGHT.x[i] = x - nx * half;
      RIGHT.y[i] = y - ny * half;
      // 접힌 그늘은 가장자리를 따라 끝으로 갈수록 넓어진다
      INNER.x[i] = lerp(RIGHT.x[i], LEFT.x[i], 0.06 + 0.05 * i);
      INNER.y[i] = lerp(RIGHT.y[i], LEFT.y[i], 0.06 + 0.05 * i);
    }
    g.fillStyle = C.white;
    g.beginPath();
    g.moveTo(LEFT.x[0], LEFT.y[0]);
    trace(g, LEFT, 0, end);
    g.lineTo((MID.x[end] + MID.x[end - 1]) / 2, (MID.y[end] + MID.y[end - 1]) / 2); // 제비꼬리
    trace(g, RIGHT, end, 0);
    g.closePath();
    g.fill();
    g.fillStyle = C.shade;
    g.beginPath();
    g.moveTo(RIGHT.x[0], RIGHT.y[0]);
    trace(g, RIGHT, 0, end);
    trace(g, INNER, end, 0);
    g.closePath();
    g.fill();
  }
  /** 머리: 고무 모자, 볼록한 볼, 하얀 머릿수건, 둥근 물안경 */
  #headOn(g, C) {
    const J = this.J,
      a = this.head,
      f = [cos(a), sin(a)],
      b = this.#back(a),
      x = J.hx,
      y = J.hy,
      r = 0.165 * S,
      tilt = 1.02 - 0.5 * this.focus; // 무언가에 손을 뻗을 때는 고개를 들어 앞을 본다
    const e1 = [cos(tilt) * f[0] - sin(tilt) * b[0], cos(tilt) * f[1] - sin(tilt) * b[1]],
      e2 = [sin(tilt) * f[0] + cos(tilt) * b[0], sin(tilt) * f[1] + cos(tilt) * b[1]]; // e1 = 얼굴이 향한 쪽, e2 = 정수리
    const A1 = Math.atan2(e1[1], e1[0]);
    pen.at(g, x, y, e1[0] * S, e1[1] * S, e2[0] * S, e2[1] * S);
    const oval = (u, v, ru, rv, color) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(pen.X(u, v), pen.Y(u, v), ru * S, rv * S, A1, 0, TAU);
      g.fill();
    };
    g.fillStyle = C.suit;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    // 얼굴과, 숨을 머금어 볼록한 볼
    oval(0.05, -0.035, 0.108, 0.118, C.skin);
    oval(0.098, -0.092, 0.052, 0.046, C.skin);
    if (this.gasp > 0.1) {
      const k = this.gasp;
      oval(0.055, -0.1 - 0.035 * k, 0.092, 0.084, C.skin); // 턱이 내려가고
      oval(0.07, -0.16 * k, 0.045 * k, 0.034 * k, "#4a1512");
    } else {
      g.strokeStyle = C.blush;
      g.lineWidth = 0.02;
      g.beginPath();
      pen.move(0.146, -0.082);
      pen.bend(0.128, -0.098, 0.136, -0.112);
      g.stroke();
    }
    // 머릿수건: 이마에서 뒤통수까지 감싼다
    g.fillStyle = C.white;
    g.beginPath();
    pen.move(0.148, 0.088);
    pen.curl(0.1, 0.215, -0.13, 0.225, -0.178, 0.06);
    pen.curl(-0.2, -0.03, -0.17, -0.09, -0.12, -0.125);
    pen.curl(-0.1, -0.03, -0.04, 0.05, 0.148, 0.088);
    g.fill();
    g.strokeStyle = C.shade;
    g.lineWidth = 0.02;
    for (const [u0, v0, u1, v1, u2, v2] of FOLDS) {
      g.beginPath();
      pen.move(u0, v0);
      pen.bend(u1, v1, u2, v2);
      g.stroke();
    }
    // 물안경: 검은 고무 테, 유리, 그 안의 두 눈
    g.strokeStyle = C.ink;
    g.lineWidth = 0.034;
    g.beginPath();
    pen.move(0.02, 0.03);
    pen.line(-0.145, 0.0);
    g.stroke();
    oval(0.082, 0.0, 0.112, 0.108, C.ink);
    oval(0.084, 0.0, 0.09, 0.086, C.glass);
    const open = Math.max(0.09, this.eye);
    for (let i = 0; i < 2; i++) {
      const u = i ? 0.112 : 0.052,
        k = i ? 0.86 : 1; // 먼 눈은 조금 작게
      oval(u, -0.012, 0.0165 * k, 0.034 * k * open, "#06151a");
      if (this.eye > 0.5) oval(u + 0.006, 0.004, 0.0065, 0.008, "#ffffff");
    }
    g.strokeStyle = "rgba(255,255,255,.8)";
    g.lineWidth = 0.02;
    g.beginPath();
    pen.move(0.03, 0.05);
    pen.bend(0.05, 0.072, 0.085, 0.07);
    g.stroke(); // 유리의 반짝임
  }
  #net(g, art, C, glow) {
    const N = this.net,
      A = this.anchor(),
      n = N.items.length,
      sq = clamp(N.sq.x, -0.35, 0.5),
      r = N.r,
      mouth = r * 1.02;
    g.strokeStyle = C.shade;
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(A.x, A.y);
    g.lineTo(N.x + cos(N.a) * mouth, N.y + sin(N.a) * mouth);
    g.stroke();
    g.save();
    g.translate(N.x, N.y);
    g.rotate(N.a + Math.PI / 2);
    g.scale(1 + sq * 0.45 - N.tug * 0.1, 1 - sq * 0.35 + N.tug * 0.12); // 안에서는 위(-y)가 그물 아귀
    const bag = () => {
      g.beginPath();
      g.moveTo(-r * 0.42, -r * 0.98);
      g.bezierCurveTo(-r * 1.25, -r * 0.55, -r * 1.2, r * 0.98, 0, r * 1.02);
      g.bezierCurveTo(r * 1.2, r * 0.98, r * 1.25, -r * 0.55, r * 0.42, -r * 0.98);
    };
    g.fillStyle = rgb(water(6), 0.12);
    bag();
    g.fill();
    const size = Math.min(0.2, (r * 0.98) / Math.sqrt(n + 0.6)),
      scale = [1.05, 1.05, 1, 1.12];
    for (const q of N.items)
      if (q.fly >= 1)
        put(g, art.caught[q.k], cos(q.a) * q.r * r * 0.72, sin(q.a) * q.r * r * 0.72 + r * 0.08, size * scale[q.k] * q.s, 1, q.a);
    // 그물코
    g.globalAlpha = 0.35 + 0.4 * C.day + 0.2 * glow;
    g.strokeStyle = C.white;
    g.lineWidth = 0.017;
    g.beginPath();
    for (const k of [-0.66, -0.22, 0.22, 0.66]) {
      g.moveTo(k * r * 0.5, -r * 0.98);
      g.bezierCurveTo(k * r * 1.7, -r * 0.4, k * r * 1.6, r * 0.6, k * r * 0.25, r);
    }
    for (const v of [-0.55, -0.12, 0.32, 0.7]) {
      const w = Math.sqrt(1 - v * v) * r * 0.97;
      g.moveTo(-w, v * r);
      g.quadraticCurveTo(0, v * r + r * 0.26, w, v * r);
    }
    g.stroke();
    g.globalAlpha = 1;
    g.lineWidth = 0.024;
    bag();
    g.stroke();
    g.strokeStyle = C.glove;
    g.lineWidth = 0.045;
    g.beginPath();
    g.ellipse(0, -r * 0.98, r * 0.44, r * 0.13, 0, 0, TAU);
    g.stroke();
    g.restore();
  }
}

// ---------------- 부드러운 관 모양
// 팔, 다리, 몸통은 모두 굵기가 변하는 관이다. 매 프레임 여럿을 그리므로 점들을 새 배열에 담지 않고 아래 그릇을 다시 쓴다.
const points = () => ({ x: new Float64Array(40), y: new Float64Array(40) });
const LEFT = points(),
  RIGHT = points(), // 관의 두 가장자리
  OUTER = points(),
  INNER = points(), // 윤기 한 줄의 바깥쪽과 안쪽
  MID = points();
let count = 0; // tube() 가 LEFT, RIGHT 에 채운 점의 수
const SUB = 4; // 마디 하나를 나누는 수

/** 네 점을 지나는 부드러운 곡선의 t 자리와, 그 자리의 기울기 */
const spline = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const slope = (a, b, c, d, t) => 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t);

/** 뼈대의 점들 P=[x, y, …] 을 부드럽게 잇고 W 만큼 양옆으로 부풀린다. 바로 이어서 skin, shine 을 부른다. */
function tube(P, W) {
  const n = P.length / 2;
  count = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2,
      b = i * 2,
      j = Math.min(n - 1, i + 1),
      c = j * 2,
      d = Math.min(n - 1, i + 2) * 2;
    for (let k = 0; k < (i === n - 1 ? 1 : SUB); k++) {
      const t = k / SUB,
        x = spline(P[a], P[b], P[c], P[d], t),
        y = spline(P[a + 1], P[b + 1], P[c + 1], P[d + 1], t),
        dx = slope(P[a], P[b], P[c], P[d], t),
        dy = slope(P[a + 1], P[b + 1], P[c + 1], P[d + 1], t),
        w = (lerp(W[i], W[j], t * t * (3 - 2 * t)) * S) / (length(dx, dy) || 1);
      LEFT.x[count] = x + dy * w;
      LEFT.y[count] = y - dx * w;
      RIGHT.x[count] = x - dy * w;
      RIGHT.y[count] = y + dx * w;
      count++;
    }
  }
}
/** 점들을 from 에서 to 까지(거꾸로도) 이차 곡선으로 부드럽게 잇는다. */
function trace(g, P, from, to) {
  const by = to > from ? 1 : -1,
    { x, y } = P;
  g.lineTo(x[from], y[from]);
  for (let i = from + by; i !== to; i += by) g.quadraticCurveTo(x[i], y[i], (x[i] + x[i + by]) / 2, (y[i] + y[i + by]) / 2);
  g.lineTo(x[to], y[to]);
}
/** 방금 만든 관을 칠한다. flat 이면 끝이 살짝 오목하고(오리발), 아니면 둥글다. */
function skin(g, color, flat) {
  const end = count - 1,
    lx = LEFT.x[end],
    ly = LEFT.y[end],
    cx = (lx + RIGHT.x[end]) / 2,
    cy = (ly + RIGHT.y[end]) / 2;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(LEFT.x[0], LEFT.y[0]);
  trace(g, LEFT, 0, end);
  if (flat) {
    const k = 0.22;
    g.quadraticCurveTo(cx - (lx - LEFT.x[end - 1]) * k, cy - (ly - LEFT.y[end - 1]) * k, RIGHT.x[end], RIGHT.y[end]);
  } else {
    const a = Math.atan2(ly - cy, lx - cx);
    g.arc(cx, cy, length(lx - cx, ly - cy), a, a + Math.PI);
  }
  trace(g, RIGHT, end, 0);
  g.closePath();
  g.fill();
}
/** 방금 만든 관에서 위(수면)를 향한 쪽 가장자리의 초승달 모양 윤기. 양 끝으로 갈수록 얇아진다. w = 굵기, inset = 가장자리에서 들어온 만큼 */
function shine(g, color, w, inset = 0.022) {
  g.fillStyle = color;
  rim(g, LEFT, RIGHT, w, inset);
  rim(g, RIGHT, LEFT, w, inset);
}
function rim(g, A, B, w, inset) {
  let lit = false;
  for (let i = 0; i < count; i++) {
    const nx = A.x[i] - B.x[i],
      ny = A.y[i] - B.y[i],
      m = length(nx, ny) || 1,
      up = clamp(((-nx * 0.3 - ny) / m - 0.12) / 0.6),
      k = up * Math.sqrt(sin((Math.PI * (i + 0.4)) / (count - 0.2))) * w * S;
    if (k > 0.004) lit = true;
    OUTER.x[i] = A.x[i] - (nx / m) * inset * S;
    OUTER.y[i] = A.y[i] - (ny / m) * inset * S;
    INNER.x[i] = OUTER.x[i] - (nx / m) * k;
    INNER.y[i] = OUTER.y[i] - (ny / m) * k;
  }
  if (!lit) return;
  g.beginPath();
  g.moveTo(OUTER.x[0], OUTER.y[0]);
  trace(g, OUTER, 0, count - 1);
  trace(g, INNER, count - 1, 0);
  g.closePath();
  g.fill();
}
