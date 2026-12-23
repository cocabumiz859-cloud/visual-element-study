// 바닷속 살림: 바위 턱, 그 위의 것들, 해초, 물고기 떼, 물방울 기둥. 규칙(sim)의 자리를 그대로 그린다.
import { TAU, clamp, Spring } from "../../core/kit.js";
import { seeded } from "../../core/dsp.js";
import { LEDGES, RULE, len, ventX } from "./sim.js";
import { water, rgb, mixc } from "./sea.js";
import {
  paintLedge,
  paintItem,
  paintCatch,
  paintGlow,
  paintHalo,
  paintMist,
  paintSpark,
  paintBubble,
  fits,
  pen,
  put,
  rock,
  SIZE,
} from "./paint.js";

const BANDS = [4, 8, 13, 19, 26, 34, 43, 53, 63]; // 바위는 이 깊이들의 색으로만 구워 둔다
const band = (d) => BANDS.reduce((b, v) => (Math.abs(v - d) < Math.abs(b - d) ? v : b));
const AHEAD = 14; // 시작할 때 미리 구워 두는 바위의 깊이(m). 더 깊은 바위는 한 프레임에 하나씩 굽는다
const GLOW = [
  [0.62, 0.38],
  [0.95, 0.4],
  [1.25, 0.5],
  [1.75, 0.62],
]; // 종류별 빛의 [반지름 m, 세기]

/** 바닥의 두 겹: [높이(m), 굴곡, 물결 간격, 윗볕, 속] 뒤의 것은 물빛에 묻히고 앞의 것은 검다 */
const BED = [
  [RULE.floor + 0.35, 0.34, 0.31, "rgba(34,92,98,.55)", "#052a35"],
  [RULE.floor + 1.05, 0.26, 0.47, "rgba(58,128,128,.5)", "#021a23"],
];

export class Reef {
  constructor() {
    this.art = {};
    this.rocks = new Map();
    this.ledges = [];
    this.unpainted = []; // 아직 굽지 않은 바위들
    this.plants = [];
    this.schools = [];
    this.near = []; // 지금 화면에 보이는 담을 것들
  }
  /** q = 1m 가 차지하는 실제 픽셀 수 */
  bake(q) {
    if (fits(this.q, q)) return;
    this.q = q;
    this.rocks.clear();
    const k = [0, 1, 2, 3];
    this.art = {
      item: k.map((i) => paintItem(i, q * 1.1)),
      caught: k.map((i) => paintCatch(i, q * 0.24)),
      glow: paintGlow(64),
      halo: paintHalo(96),
      mist: paintMist(40),
      spark: paintSpark(48),
      bubble: paintBubble(24),
      jade: paintGlow(64, [150, 235, 220], 0.2),
    };
    for (const L of this.ledges) this.#rock(L.k, L.y);
  }
  #rock(k, d) {
    const b = band(d),
      key = k * 100 + b;
    let c = this.rocks.get(key);
    if (!c) this.rocks.set(key, (c = paintLedge(k, b, Math.min(this.q * 0.72, 84))));
    return c;
  }

  reset(s) {
    this.plants.length = this.schools.length = 0;
    this.ledges = s.ledges;
    this.unpainted = s.ledges.filter((L) => L.y > AHEAD);
    for (const L of s.ledges) {
      const r = seeded(L.seed),
        C = LEDGES[L.k],
        used = s.items.filter((o) => s.ledges[o.ledge] === L).map((o) => o.x),
        day = Math.exp(-L.y / 15);
      if (L.y <= AHEAD) this.#rock(L.k, L.y);
      for (const [cx, cy] of C) {
        const x = L.x + cx * L.flip,
          free = !used.some((u) => Math.abs(u - x) < 0.3);
        if (L.y > 40 || r() > (free ? (C.length < 3 ? 0.36 : 0.7) : 0.2) * (0.4 + day)) continue;
        const tall = free && L.y < 24 && r() < 0.36,
          px = x + (r() - 0.5) * 0.4,
          y = L.y + cy,
          tip = tall ? 1.8 + r() * 2.6 : 0.5 + r() * 0.6;
        this.plants.push({
          x: px,
          y,
          tall,
          len: tip,
          // [줄기, 그늘진 잎, 볕 든 잎]
          inks: tall
            ? [kelp(y, 0.15), kelp(y - tip * 0.5, 0.3), kelp(y - tip * 0.5, 0.8)]
            : [kelp(y, 0.1), kelp(y, 0.12), kelp(y, 0.9)],
          ph: r() * 6,
          k: r(),
          bend: new Spring(0, 22, 3.4),
        });
      }
    }
    const r = seeded(s.r ^ 0x55aa);
    for (const [y, n] of [
      [3.4, 16],
      [10, 22],
      [17, 18],
      [25, 20],
      [33, 14],
    ]) {
      const x = (r() - 0.5) * 11,
        big = r() < 0.3,
        depth = y + r() * 3,
        w = water(depth);
      this.schools.push({
        x,
        y: depth,
        back: rgb(mixc(w, [8, 40, 48], 0.55)), // 등은 어둡고 배는 은빛
        belly: rgb(mixc(w, [226, 250, 240], 0.25 + 0.4 * Math.exp(-depth / 20))),
        dir: r() < 0.5 ? -1 : 1,
        t: r() * 9,
        big,
        fish: Array.from({ length: big ? n >> 1 : n }, () => ({
          a: r() * TAU,
          r: 0.4 + r() * 1.5,
          h: (r() - 0.5) * 1.3,
          x: x + (r() - 0.5) * 3,
          y: y + (r() - 0.5) * 2,
          vx: 0.001, // 소수로 시작해야 엔진이 처음부터 소수 칸을 마련한다
          vy: 0.001,
          s: 0.8 + r() * 0.5,
        })),
      });
    }
  }
  /** 지나가면 해초가 눕고 물고기가 흩어진다. */
  step(dt, t, her) {
    const next = this.unpainted.shift();
    if (next) this.#rock(next.k, next.y);
    for (const p of this.plants) {
      if (Math.abs(p.y - her.y) > 11 || Math.abs(p.x - her.x) > 13) continue; // 화면 밖의 것은 쉰다
      const dx = her.x - p.x,
        dy = her.y - (p.y - p.len * 0.6),
        near = Math.exp(-(dx * dx + dy * dy) * 0.45);
      if (near > 0.02) p.bend.v += (her.vx * 0.5 - Math.sign(dx || 1) * 0.6) * near * dt * 16;
      p.bend.step(dt);
      p.bend.x = clamp(p.bend.x, -1.2, 1.2);
    }
    for (const c of this.schools) {
      c.t += dt;
      if (Math.abs(c.y - her.y) > 14) continue;
      c.x += c.dir * dt * 0.45;
      if (Math.abs(c.x) > 14) c.dir = -Math.sign(c.x);
      for (const f of c.fish) {
        const a = f.a + c.t * 0.7,
          hx = c.x + Math.cos(a) * f.r * 1.5,
          hy = c.y + f.h + Math.sin(a * 1.3) * 0.35;
        let ax = (hx - f.x) * 3.2,
          ay = (hy - f.y) * 3.2;
        const dx = f.x - her.x,
          dy = f.y - her.y,
          m = len(dx, dy);
        if (m < 2.3) {
          const k = ((2.3 - m) / 2.3) * (26 + 9 * len(her.vx, her.vy));
          ax += (dx / (m || 1)) * k;
          ay += (dy / (m || 1)) * k;
        }
        f.vx += ax * dt;
        f.vy += ay * dt;
        const k = Math.exp(-1.9 * dt);
        f.vx *= k;
        f.vy *= k;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }
    }
  }

  // ---- 그리기 (1 = 1m 좌표)
  back(g, cam, s, t) {
    const see = (x, y, mx, up, dn) => Math.abs(x - cam.x) < cam.hw + mx && y > cam.y - cam.hh - dn && y < cam.y + cam.hh + up;
    for (const p of this.plants) if (p.tall && see(p.x, p.y, 1.5, 4.6, 0)) strand(g, p, t);
    for (const L of s.ledges) {
      if (!see(L.x, L.y, 3, 1, 6.2)) continue;
      const c = this.#rock(L.k, L.y);
      if (see(L.x, L.y, Math.max(c.ox, c.w - c.ox), c.oy, c.h - c.oy)) put(g, c, L.x, L.y, 1, L.flip);
    }
    for (const p of this.plants) if (!p.tall && see(p.x, p.y, 1, 1.4, 0)) frond(g, p, t);
    for (const c of this.schools) this.#school(g, cam, c);
    if (cam.y + cam.hh > RULE.floor - 0.5) bed(g, cam);
  }
  /** 담을 것들과 그 빛 */
  items(g, cam, s, t) {
    const A = this.art,
      near = this.near;
    near.length = 0;
    for (const o of s.items)
      if (o.st !== 2 && Math.abs(o.x - cam.x) < cam.hw + 2.6 && Math.abs(o.y - cam.y) < cam.hh + 2.6) near.push(o);
    g.globalCompositeOperation = "lighter";
    for (const o of near) {
      const [r, k] = GLOW[o.k],
        day = Math.exp(-o.y / 22),
        b = 0.86 + 0.14 * Math.sin(t * 1.7 + o.x * 3);
      g.globalAlpha = k * b * (1 - day * 0.45);
      put(g, A.glow, o.x, o.y, r * (o.st ? 1.25 : 1));
    }
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    for (const o of near) {
      const z = SIZE[o.k],
        pull = o.st === 1 ? 0.82 : 1,
        bob = Math.sin(t * 1.3 + o.x * 5) * 0.015;
      put(g, A.item[o.k], o.x, o.y + bob, z * pull, 1, o.st === 1 ? Math.sin(t * 30) * 0.3 : Math.sin(o.x * 9) * 0.14);
    }
    for (const o of near) {
      const p = (t * 0.42 + o.x * 1.7 + o.y * 0.37) % 1;
      if (p < 0.16 && o.st === 0) {
        const k = Math.sin((p / 0.16) * Math.PI);
        g.globalAlpha = k;
        put(g, A.spark, o.x + Math.sin(o.x * 77) * 0.12, o.y - SIZE[o.k] * 0.42, k * (0.24 + o.k * 0.09), 1, p * 4);
      }
    }
    g.globalAlpha = 1;
  }
  /** 살 길: 여기서 올라가며 탈 수 있는 물방울 기둥 가운데 가장 가까운 것의 x. 없으면 null */
  way(s) {
    let best = null,
      near = 14;
    for (const v of s.vents) {
      if (s.y < v.top + 5 || s.y > v.bot + 9) continue;
      const x = ventX(v, Math.min(s.y, v.bot)),
        d = Math.abs(x - s.x);
      if (d < near) {
        near = d;
        best = x;
      }
    }
    return best;
  }
  /** 물방울 기둥. beg = 숨이 모자란 정도: 살 길이 될 기둥이 환해진다 */
  vents(g, cam, s, t, beg = 0) {
    const A = this.art;
    for (const v of s.vents) {
      if (Math.abs(v.x - cam.x) > cam.hw + 2.4) continue;
      const y0 = Math.max(v.top - 1.2, cam.y - cam.hh - 0.5),
        y1 = Math.min(v.bot, cam.y + cam.hh + 0.5);
      if (y1 < y0) continue;
      g.globalCompositeOperation = "lighter";
      for (let y = Math.ceil(y0 / 2.2) * 2.2; y < y1 + 1; y += 2.2) {
        g.globalAlpha = (0.17 + 0.3 * beg) * clamp((y - v.top + 1.5) / 3) * clamp((v.bot + 1.5 - y) / 3);
        g.save();
        g.translate(ventX(v, y), y);
        g.scale(v.w * 1.5, 2.6);
        put(g, A.jade, 0, 0, 1);
        g.restore();
      }
      g.globalCompositeOperation = "source-over";
      const H = v.bot - v.top,
        N = Math.round(H * 6.5),
        sp = 4.2;
      for (let i = 0; i < N; i++) {
        const h = Math.sin(i * 91.7) * 43758.5;
        const a = h - Math.floor(h),
          b = (i * 0.618) % 1;
        let y = v.bot - ((t * sp * (0.8 + a * 0.5) + b * H * 1.7) % H);
        if (y < y0 || y > y1) continue;
        const k = clamp((v.bot - y) / 5, 0.25, 1),
          x = ventX(v, y) + Math.sin(i * 12.9 + t * (2 + a * 3)) * v.w * 0.24 + (b * 2 - 1) * v.w * (0.35 + 0.4 * k),
          z = (0.03 + a * a * 0.15) * (0.6 + 0.5 * k) * (1 + 0.35 * beg);
        g.globalAlpha = 0.85 * clamp((y - v.top + 1) / 2);
        put(g, A.bubble, x, y, z);
      }
      g.globalAlpha = 1;
    }
  }
  #school(g, cam, c) {
    if (Math.abs(c.y - cam.y) > cam.hh + 4) return;
    const big = c.big ? 1.7 : 1;
    // 등부터 한꺼번에, 그 위에 배를 한꺼번에
    g.fillStyle = c.back;
    g.beginPath();
    for (const f of c.fish) {
      const wag = Math.sin(c.t * 16 + f.a * 5) * 0.35;
      heading(g, f, big);
      pen.move(1.1, 0);
      pen.bend(0.2, 0.62, -0.9, 0.08);
      pen.line(-1.55, 0.42 + wag);
      pen.line(-1.35, wag * 0.5);
      pen.line(-1.55, -0.42 + wag);
      pen.line(-0.9, -0.08);
      pen.bend(0.2, -0.62, 1.1, 0);
    }
    g.fill();
    g.fillStyle = c.belly;
    g.beginPath();
    for (const f of c.fish) {
      const down = f.vx < 0 ? 1 : -1; // 배가 있는 쪽
      heading(g, f, big);
      pen.move(0.95, 0);
      pen.bend(0.1, -0.5 * down, -0.85, 0);
      pen.bend(0.1, -0.12 * down, 0.95, 0);
    }
    g.fill();
  }
  /** 물빛에 번질 진주 빛을 보탠다. 가까이 모인 것들은 한 덩이 빛으로 */
  lamps(s, cam, lamps) {
    for (const o of s.items) {
      if (o.st === 2 || o.k < 2) continue;
      const dy = o.y - cam.y;
      if (Math.abs(o.x - cam.x) > cam.hw + 5 || dy > cam.hh + 6 || dy < -cam.hh - 5) continue;
      const k = o.k === 3 ? 0.27 : 0.13,
        close = lamps.near(o.x, o.y, 2.4);
      if (close) {
        close.k = Math.min(0.42, close.k + k * 0.22);
        close.r = Math.min(4.4, close.r + 0.25);
      } else lamps.add(o.x, o.y, o.k === 3 ? 3.3 : 2.3, k);
    }
  }
}
/** 바다의 맨 밑: 물결 자국이 난 모래와 그 위의 자갈들 */
function bed(g, cam) {
  const x0 = Math.floor(cam.x - cam.hw) - 1,
    x1 = cam.x + cam.hw + 1,
    low = cam.y + cam.hh + 1;
  BED.forEach(([y, high, gap, lit, dark], layer) => {
    const top = (x) => y + high * Math.sin(x * gap + layer * 2.1) + high * 0.4 * Math.sin(x * gap * 2.7 + 1);
    g.beginPath();
    g.moveTo(x0, top(x0));
    for (let x = x0; x <= x1; x += 0.4) g.lineTo(x, top(x));
    g.lineWidth = 0.05;
    g.strokeStyle = lit;
    g.stroke();
    g.lineTo(x1, low);
    g.lineTo(x0, low);
    g.fillStyle = dark;
    g.fill();
    // 모래의 물결 자국과 자갈
    g.lineWidth = 0.026;
    g.beginPath();
    for (let i = Math.floor(x0 / 0.9); i < x1 / 0.9; i++) {
      const r = Math.abs(Math.sin(i * 91.7 + layer * 13) * 437.5) % 1,
        x = i * 0.9 + r * 0.5,
        d = 0.28 + r * 1.5;
      g.moveTo(x, top(x) + d);
      g.quadraticCurveTo(x + 0.3, top(x) + d - 0.07, x + 0.35 + r * 0.5, top(x + 0.5) + d + 0.02);
    }
    g.globalAlpha = 0.4;
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = dark;
    g.strokeStyle = lit;
    for (let i = Math.floor(x0 / 2.3); i < x1 / 2.3; i++) {
      const r = Math.abs(Math.sin(i * 47.3 + layer * 5) * 921.3) % 1,
        x = i * 2.3 + r * 1.9,
        w = 0.1 + r * 0.24;
      g.beginPath();
      g.ellipse(x, top(x) - w * 0.2, w, w * 0.55, 0, Math.PI, TAU);
      g.fill();
      g.stroke();
    }
  });
}
/** 물고기 한 마리의 자리와 방향으로 붓끝을 옮긴다. u = 머리 쪽, v = 등 쪽 */
function heading(g, f, big) {
  const L = (0.13 * f.s * big) / (len(f.vx, f.vy) || 1),
    ux = f.vx * L,
    uy = f.vy * L * 0.6;
  pen.at(g, f.x, f.y, ux, uy, -uy, ux);
}

/** 물빛에 번질 빛들 {x, y, r=반지름(m), k=세기}. 매 프레임 같은 그릇을 다시 쓴다. */
export class Lamps {
  constructor() {
    this.list = [];
    this.n = 0;
  }
  clear() {
    this.n = 0;
  }
  add(x, y, r, k) {
    const l = (this.list[this.n++] ??= { x: 0.5, y: 0.5, r: 0.5, k: 0.5 });
    l.x = x;
    l.y = y;
    l.r = r;
    l.k = k;
  }
  near(x, y, d) {
    for (let i = 0; i < this.n; i++) if (len(this.list[i].x - x, this.list[i].y - y) < d) return this.list[i];
    return null;
  }
  /** 센 것 m 개를 앞으로 */
  strongest(m) {
    const A = this.list;
    for (let i = 0; i < Math.min(m, this.n); i++)
      for (let j = i + 1; j < this.n; j++)
        if (A[j].k > A[i].k) {
          const l = A[i];
          A[i] = A[j];
          A[j] = l;
        }
  }
}

// ---- 해초
const kelp = (d, lit) => rgb(mixc(mixc([18, 58, 44], [96, 140, 78], lit * Math.exp(-d / 14)), water(d), 0.25 + clamp(d / 70)));
/** 감태: 줄기 끝에서 넓은 띠들이 솟았다가 늘어져 물결을 탄다 */
function frond(g, p, t) {
  const sw = Math.sin(t * 0.9 + p.ph) * 0.13 + p.bend.x * 0.5,
    tx = p.x + sw * p.len,
    ty = p.y - p.len * 0.5;
  g.lineCap = "round";
  g.strokeStyle = p.inks[0];
  g.lineWidth = 0.075;
  g.beginPath();
  g.moveTo(p.x, p.y + 0.03);
  g.quadraticCurveTo(p.x, p.y - p.len * 0.3, tx, ty);
  g.stroke();
  const n = 11,
    r = (i) => {
      const s = Math.sin(i * 12.9 + p.ph * 7) * 43758.5;
      return s - Math.floor(s);
    };
  for (let lit = 0; lit < 2; lit++) {
    g.fillStyle = p.inks[1 + lit];
    g.beginPath();
    for (let i = 0; i < n; i++) {
      if ((lit === 1) !== (i % 3 === 1)) continue;
      const u = (i / (n - 1)) * 2 - 1 + (r(i) - 0.5) * 0.25,
        l = p.len * (0.75 + r(i + 40) * 0.6),
        wave = Math.sin(t * 1.5 + p.ph + i * 1.3) * 0.09 * l,
        w = 0.045 + p.len * 0.03;
      const cx = tx + (u * 0.42 + sw * 0.7) * l,
        cy = ty - l * (1.02 - Math.abs(u) * 0.35),
        ex = tx + (u * 1.0 + sw * 1.7) * l + wave,
        ey = ty - l * (0.62 - Math.abs(u) * 0.85) + wave * 0.5,
        d = len(ex - cx, ey - cy) || 1,
        nx = (-(ey - cy) / d) * w,
        ny = ((ex - cx) / d) * w;
      g.moveTo(tx - 0.02, ty);
      g.quadraticCurveTo(cx - w * 0.8, cy - w, ex + nx * 0.7, ey + ny * 0.7);
      g.quadraticCurveTo(ex + (ex - cx) * 0.12, ey + (ey - cy) * 0.12, ex - nx * 0.7, ey - ny * 0.7);
      g.quadraticCurveTo(cx + w * 0.8, cy + w, tx + 0.02, ty);
    }
    g.fill();
  }
}
/** 모자반: 위로 길게 일렁이는 줄기 */
function strand(g, p, t) {
  const n = 9,
    L = p.len,
    at = (k) => p.x + Math.sin(t * 0.8 + p.ph + k * 2.4) * 0.2 * k * L * 0.35 + p.bend.x * k * k * L * 0.4;
  g.strokeStyle = p.inks[0];
  g.lineWidth = 0.045;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(at(0), p.y);
  for (let i = 1; i <= n; i++) g.lineTo(at(i / n), p.y - (i / n) * L);
  g.stroke();
  for (let o = 0; o < 2; o++) {
    g.fillStyle = p.inks[1 + o];
    g.beginPath();
    for (let i = 1; i <= n * 2; i++) {
      const k = i / (n * 2),
        sd = (i + o) % 2 ? 1 : -1;
      if (o && i % 3) continue;
      const x = at(k),
        y = p.y - k * L,
        z = 0.17 * (1.1 - k * 0.5),
        a = sd * (0.5 + 0.25 * Math.sin(t * 1.7 + i + p.ph));
      const ex = x + Math.cos(a) * z * sd * (sd > 0 ? 1 : 1),
        ey = y - Math.abs(Math.sin(a)) * z - 0.05;
      g.moveTo(x, y);
      g.quadraticCurveTo((x + ex) / 2, y - z * 0.75, x + sd * z, ey);
      g.quadraticCurveTo((x + x + sd * z) / 2, y + 0.03, x, y);
    }
    g.fill();
  }
}
