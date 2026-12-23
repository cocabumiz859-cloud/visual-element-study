// 들판: 흙길, 줄지어 선 풀, 길가의 억새·돌·울타리.
// 세계의 같은 자리에는 늘 같은 것이 있다(hash). 그래서 저장할 것 없이 끝없이 이어진다.
import { bake, put, css, mix, dice, hash } from "./paint.js";
import { clamp, lerp } from "../../core/kit.js";
import { FLARE } from "./palette.js";

const TAU = Math.PI * 2;
const { sin, cos, max, min, floor, ceil, PI } = Math;

const PATH = 0.52; //  흙길 반폭
const NEAR = { w: 5, h: 0.62, dense: 15 },
  FAR = { w: 30, h: 0.75, dense: 9 }; // 구워 둔 풀 줄 한 장의 크기
const SPLIT = 12; //          이보다 멀면 먼 풀 줄을 쓴다
const DEEP = 60; //           여기까지 그린다
const BACK = -3.2; //         카메라 쪽으로는 여기까지
const gap = (z) => (z > 34 ? 5 : z > SPLIT ? 2 : 0.95); // 풀 줄 사이의 거리

// ---- 굽는 그림
function blade(g, x, h, lean, w) {
  g.beginPath();
  g.moveTo(x - w, 0);
  g.quadraticCurveTo(x - w * 0.5 + lean * 0.3, -h * 0.6, x + lean, -h);
  g.quadraticCurveTo(x + w * 0.9 + lean * 0.3, -h * 0.55, x + w, 0);
  g.closePath();
  g.fill();
}
/** 뿌리 쪽도 뾰족한 풀잎. 한 점에서 부채처럼 퍼지는 포기에 쓴다. */
function leaf(g, x0, x1, h, w) {
  g.beginPath();
  g.moveTo(x0, 0.03);
  g.quadraticCurveTo(lerp(x0, x1, 0.2) - w, -h * 0.55, x1, -h);
  g.quadraticCurveTo(lerp(x0, x1, 0.5) + w, -h * 0.5, x0, 0.03);
  g.fill();
}
/** 풀 한 줄. 왼쪽 끝이 길가라서 낮고, 길에서 멀어질수록 높다. 밑동은 땅과 같은 색이라 경계가 보이지 않는다. */
function grassStrip(size, k, { base, tip, soil, seed, daisy }) {
  const { w, h, dense } = size,
    tall = h * 1.5,
    near = size === NEAR;
  return bake(0, -tall, w, tall + 0.04, k, (g) => {
    const r = dice(seed),
      n = Math.round(w * dense),
      edge = (x) => (near ? clamp(0.16 + x * 0.95, 0.16, 1) : 1);
    for (const front of [false, true]) {
      const c = front ? base : mix(base, tip, 0.12),
        q = g.createLinearGradient(0, 0, 0, -h * 1.25);
      q.addColorStop(0, css(soil));
      q.addColorStop(0.34, css(c));
      q.addColorStop(0.75, css(mix(c, tip, near ? 0.5 : 0.35)));
      q.addColorStop(1, css(tip));
      g.fillStyle = q;
      for (let i = 0; i < n; i++) {
        const x = (i + r()) * (w / n);
        g.save();
        g.translate(0, r(-0.05, 0.03));
        const tallness = h * r(0.35, 1.2) * edge(x) * (front ? 0.8 : 1),
          lean = r(-0.16, 0.16) * h,
          wide = (w / n) * r(0.5, 1.1);
        if (near && x < 0.45) leaf(g, x + 0.1, x + lean - 0.08, tallness * 1.15, wide);
        else blade(g, x, tallness, lean, wide);
        g.restore();
      }
    }
    if (daisy) for (let i = 0; i < 6; i++) flowerlet(g, r(0.5, w - 0.2), h * r(0.75, 1.15), r(0.022, 0.034), daisy, soil);
  });
}
/** 풀 사이의 개망초 */
function flowerlet(g, x, h, s, [petal, heart], stem) {
  g.strokeStyle = css(stem);
  g.lineWidth = s * 0.5;
  g.beginPath();
  g.moveTo(x, 0);
  g.quadraticCurveTo(x + s, -h * 0.6, x, -h);
  g.stroke();
  g.fillStyle = css(petal);
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    g.moveTo(x, -h);
    g.ellipse(x + cos(a) * s, -h + sin(a) * s * 0.75, s * 0.62, s * 0.3, a, 0, TAU);
  }
  g.fill();
  g.fillStyle = css(heart);
  g.beginPath();
  g.ellipse(x, -h, s * 0.55, s * 0.45, 0, 0, TAU);
  g.fill();
}
/** 길섶으로 비어져 나온 짧은 풀 한 포기 */
function tuftSprite(k, p, seed) {
  return bake(-0.5, -0.45, 1, 0.5, k, (g) => {
    const r = dice(seed),
      n = 13;
    for (let i = 0; i < n; i++) {
      const u = ((i * 5) % n) / (n - 1) - 0.5,
        c = i % 2 ? p.grassA : p.grassB,
        q = g.createLinearGradient(0, 0, 0, -0.36);
      q.addColorStop(0, css(mix(c, p.soilNear, 0.3)));
      q.addColorStop(0.5, css(c));
      q.addColorStop(1, css(mix(c, p.tip, 0.55)));
      g.fillStyle = q;
      leaf(g, u * 0.16, u * 0.8 + r(-0.04, 0.04), r(0.22, 0.4) * (1 - u * u * 1.8), 0.035);
    }
  });
}
/** 억새: 가는 대와 빛을 머금은 이삭 */
function reedSprite(k, p, seed) {
  return bake(-1, -2.3, 2, 2.4, k, (g) => {
    const r = dice(seed);
    g.lineCap = "round";
    for (let i = 0; i < 10; i++) {
      g.fillStyle = css(i % 2 ? p.grassA : p.grassB);
      blade(g, r(-0.3, 0.3), r(0.5, 1.1), r(-0.5, 0.5), 0.045);
    }
    for (let i = 0; i < 5; i++) {
      const x0 = r(-0.18, 0.18),
        h = r(1.35, 2),
        lean = r(-0.32, 0.5);
      g.strokeStyle = css(mix(p.grassA, p.tip, 0.3));
      g.lineWidth = 0.022;
      g.beginPath();
      g.moveTo(x0, 0);
      g.quadraticCurveTo(x0 + lean * 0.2, -h * 0.6, x0 + lean, -h);
      g.stroke();
      for (let j = 0; j < 64; j++) {
        // 이삭 털
        const t = j / 64,
          y = -h + 0.66 * t - 0.05,
          x = x0 + lean * (1 - t * 0.44),
          w = 0.1 * sin(PI * min(1, t * 0.86 + 0.14)),
          m = j % 2 ? 1 : -1,
          v = r(0.3, 1);
        g.strokeStyle = css(v > 0.75 ? mix(p.tip, "#ffffff", 0.45) : mix(p.tip, p.grassA, 0.25 * (1 - v)), 0.9);
        g.lineWidth = r(0.012, 0.022);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + m * w * v * 0.8, y + 0.02, x + m * w * v + 0.05, y + r(0.07, 0.13));
        g.stroke();
      }
    }
  });
}
/** 풀에 반쯤 묻힌 둥근 바위. 해를 등져 윗등만 빛난다. */
function stoneSprite(k, p, seed) {
  return bake(-0.75, -0.75, 1.5, 0.8, k, (g) => {
    const r = dice(seed),
      body = mix(mix(p.soilFar, p.grassB, 0.55), p.mid, 0.2);
    /** 가운데 x, 반폭 w, 높이 h, 꼭대기가 쏠린 정도 lean */
    const dome = (x, w, h, lean) => {
      g.beginPath();
      g.moveTo(x - w, 0.02);
      g.bezierCurveTo(x - w * 1.08, -h * 0.72, x - w * 0.5 + lean, -h, x + lean, -h);
      g.bezierCurveTo(x + w * 0.62 + lean, -h, x + w * 1.05, -h * 0.55, x + w, 0.02);
      g.fill();
    };
    const rock = (x, k, lean) => {
      // 볕은 윗등에만 초승달처럼 걸린다(옆까지 두르면 유리구슬처럼 보인다)
      const tones = [mix(body, p.rim, 0.75), mix(body, p.rim, 0.2), body, mix(body, "#04100e", 0.35)];
      [
        [0, 0.5, 0.54],
        [0, 0.53, 0.485],
        [0.05, 0.48, 0.37],
        [0.13, 0.36, 0.22],
      ].forEach(([dx, w, h], i) => {
        g.fillStyle = css(tones[i]);
        dome(x + dx * k, w * k, h * k, lean * k);
      });
    };
    if (seed % 2) rock(0, 1, -0.14);
    else {
      rock(0.24, 0.62, 0.1);
      rock(-0.2, 0.86, -0.05);
    }
    // 밑동은 풀밭 색으로 스며든다
    const sink = g.createLinearGradient(0, -0.26, 0, 0.02);
    sink.addColorStop(0, css(p.fieldNear, 0));
    sink.addColorStop(1, css(mix(p.fieldNear, p.fieldFar, 0.12)));
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = sink;
    g.fillRect(-0.75, -0.26, 1.5, 0.4);
    g.globalCompositeOperation = "source-over";
    for (let i = 0; i < 18; i++) {
      // 앞을 가린 풀
      const c = i % 2 ? p.grassA : p.grassB,
        x = -0.6 + (i / 17) * 1.2,
        q = g.createLinearGradient(0, 0, 0, -0.34);
      q.addColorStop(0, css(mix(p.fieldNear, c, 0.4)));
      q.addColorStop(1, css(mix(c, p.tip, 0.4)));
      g.fillStyle = q;
      leaf(g, x, x + r(-0.14, 0.14), r(0.12, 0.34), 0.04);
    }
  });
}
function postSprite(k, p) {
  return bake(-0.2, -1.3, 0.4, 1.35, k, (g) => {
    g.fillStyle = css(mix(p.soilNear, p.grassB, 0.4));
    g.beginPath();
    g.moveTo(-0.09, 0);
    for (const q of [
      [-0.08, -1.12],
      [-0.02, -1.22],
      [0.07, -1.14],
      [0.09, 0],
    ])
      g.lineTo(...q);
    g.fill();
    g.strokeStyle = css(p.rim);
    g.lineWidth = 0.03;
    g.beginPath();
    g.moveTo(-0.075, -0.5);
    for (const q of [
      [-0.07, -1.11],
      [-0.02, -1.2],
      [0.06, -1.13],
    ])
      g.lineTo(...q);
    g.stroke();
  });
}

export class Field {
  constructor() {
    this.t = 0;
  }
  resize(W, H, dpr) {
    this.W = W;
    this.H = H;
    this.kNear = min(190, H * 0.17) * dpr * 0.8; //  가까운 그림의 배율(px / 세계 단위)
    this.kFar = (H * 0.66 * dpr) / SPLIT;
    this.flare = this.#white();
  }
  /** 부엉이 눈빛에 하얗게 바랜 들판(시각과 상관없이 하나) */
  #white() {
    const next = {},
      p = { ...FLARE, soilNear: FLARE.fieldNear };
    for (const job of this.#jobs(p, next)) job();
    return next;
  }
  /** 시각 p 의 들판을 굽는 일들. 다 하고 commit() 하면 바뀐다. */
  prep(p) {
    const next = {};
    return { jobs: this.#jobs(p, next), commit: () => (this.day = next) };
  }
  #jobs(p, out) {
    const { kNear, kFar } = this,
      soil = mix(p.fieldFar, p.fieldNear, 0.8),
      daisy = [mix(p.belly ?? "#ffffff", "#ffffff", 0.3), mix(p.tip, "#e59a1c", p.belly ? 0.5 : 0.1)];
    const near = (i) => () =>
      (out.near[i] = grassStrip(NEAR, kNear, {
        base: i % 2 ? p.grassB : p.grassA,
        tip: p.tip,
        soil,
        seed: 11 + i * 7,
        daisy: i % 2 ? daisy : null,
      }));
    const far = (i) => () =>
      (out.far[i] = grassStrip(FAR, kFar, {
        base: mix(i ? p.grassB : p.grassA, p.fieldFar, 0.45),
        tip: mix(p.tip, p.fieldFar, 0.25),
        soil: mix(p.fieldFar, p.fieldNear, 0.4),
        seed: 31 + i * 5,
      }));
    Object.assign(out, { near: [], far: [], tufts: [], reeds: [], stones: [] });
    return [
      ...[0, 1, 2, 3].map(near),
      ...[0, 1].map(far),
      () => (out.tufts = [5, 6].map((s) => tuftSprite(kNear, p, s))),
      ...[0, 1, 2].map((i) => () => (out.reeds[i] = reedSprite(kNear, p, 13 + i * 13))),
      () => ((out.stones = [17, 34].map((s) => stoneSprite(kNear, p, s))), (out.post = postSprite(kNear, p))),
    ];
  }

  // ---- 땅
  /** 바탕: 들판색과 흙길. lit 0..1 눈빛 */
  ground(g, p, cam, lit, smear) {
    const { W, H } = this,
      y0 = cam.hor,
      low = H + 60;
    const shade = (far, near, mid) => {
      const q = g.createLinearGradient(0, y0, 0, H);
      q.addColorStop(0, css(far));
      q.addColorStop(mid, css(mix(far, near, 0.6)));
      q.addColorStop(1, css(near));
      return q;
    };
    g.fillStyle = shade(mix(p.fieldFar, FLARE.fieldFar, lit), mix(p.fieldNear, FLARE.fieldNear, lit), 0.3);
    g.fillRect(-40, y0, W + 80, low - y0);
    this.#path(g, cam, smear, 1, 0.24, shade(mix(p.soilFar, FLARE.soilFar, lit), mix(p.soilNear, FLARE.soilNear, lit), 0.25));
    this.#path(g, cam, smear, 0.58, 0.3, css(mix(p.soilFar, FLARE.tip, lit), 0.14)); // 밟혀서 반들반들한 가운데
    this.#patches(g, p, cam, lit, smear);
  }
  /** 가장자리가 들쭉날쭉한 띠. 빠르면 반듯하게 번진다. wide: PATH 에 대한 폭, rough: 들쭉날쭉한 정도 */
  #path(g, cam, smear, wide, rough, color) {
    const { W } = this,
      from = 0.35 - cam.D,
      i0 = floor((cam.z + from) / 0.5),
      flat = clamp(smear * 1.6),
      L = [],
      R = [];
    for (let i = i0; i < i0 + 40; i++) {
      const z = max(from, i * 0.5 - cam.z),
        w = (m) => PATH * wide * (1 - rough * lerp(hash(i * 1.3 + m * 40 + wide), 0.5, flat));
      L.push(cam.project(-w(1), 0, z));
      R.push(cam.project(w(2), 0, z));
    }
    g.fillStyle = color;
    g.beginPath();
    for (const q of L) g.lineTo(q[0], q[1]);
    g.lineTo(W / 2 - wide, cam.hor);
    g.lineTo(W / 2 + wide, cam.hor);
    for (const q of R.reverse()) g.lineTo(q[0], q[1]);
    g.fill();
  }
  /** 흙길의 얼룩. 서 있으면 마른 흙, 달리면 줄무늬로 늘어난다. */
  #patches(g, p, cam, lit, smear) {
    const from = cam.z - 3.4,
      i0 = floor(from / 0.7);
    for (const pale of [true, false]) {
      g.fillStyle = pale
        ? css(mix(p.soilFar, FLARE.tip, lit), 0.2)
        : css(mix(mix(p.soilNear, "#0c0806", 0.4), FLARE.shade, lit), lit > 0.5 ? 0.07 : 0.26);
      g.beginPath();
      for (let i = i0; i < i0 + 40; i++) {
        const h = hash(i * 1.7 + 0.3),
          z = i * 0.7 + h * 0.5 - cam.z;
        if (h > 0.5 !== pale || z < -cam.D + 0.5) continue;
        const x = (hash(i + 0.7) - 0.5) * 0.72,
          w = 0.07 + hash(i + 3.1) * 0.15,
          len = 0.12 + hash(i + 8.3) * 0.26 + smear * 0.9;
        for (let j = 0; j < 7; j++) {
          const a = (j / 7) * TAU,
            v = 0.7 + 0.5 * hash(i * 9 + j),
            q = cam.project(x + cos(a) * w * v, 0, max(-cam.D + 0.3, z + sin(a) * len * v));
          if (j) g.lineTo(q[0], q[1]);
          else g.moveTo(q[0], q[1]);
        }
        g.closePath();
      }
      g.fill();
    }
  }
  /**
   * 풀 줄을 멀리서부터. front=false 는 쥐 너머, true 는 쥐 앞(카메라 쪽).
   * smear = 셔터가 열린 동안 지나간 거리: 가까운 줄일수록 아래로 길게 번진다. between(z0,z1): 줄 사이에 끼울 것을 그린다.
   */
  rows(g, cam, front, lit, smear, between) {
    const S = lit > 0.5 ? this.flare : this.day,
      from = front ? 0 : DEEP,
      to = front ? BACK : 0;
    let last = from;
    for (let z = from; z > to; ) {
      const st = gap(z),
        i = ceil((cam.z + z) / st - 1e-6) - 1;
      z = i * st - cam.z;
      if (z <= to || cam.D + z < 0.7) break;
      between(last, z);
      last = z;
      this.#row(g, cam, S, i, z, smear);
    }
    between(last, to);
  }
  #row(g, cam, S, i, z, smear) {
    const d = cam.D + z,
      s = cam.F / d,
      y = cam.hor + cam.hC * s,
      far = z > SPLIT,
      set = far ? S.far : S.near,
      size = far ? FAR : NEAR;
    const img = set[((i % set.length) + set.length) % set.length],
      sway = sin(this.t * 1.6 + i * 0.9) * 0.05;
    const s2 = far ? s : cam.F / max(0.62, d - smear),
      y2 = cam.hor + cam.hC * s2; // 번진 끝(카메라 쪽으로 smear 만큼)
    const w = size.w * s2,
      h = img.h * s + (y2 - y),
      cx = this.W / 2 - cam.x * s2,
      edge = (PATH * 0.96 + hash(i + (far ? 500 : 0)) * 0.1) * s2,
      lim = this.W / 2 + 40;
    g.globalAlpha = far ? 1 : clamp(1.25 - (s2 / s - 1) * 0.9, 0.3, 1);
    for (const m of [-1, 1]) {
      for (let x = edge, n = 0; n < 6 && x < lim; n++, x += w * 0.96) {
        g.save();
        g.translate(cx + m * x, y2);
        g.transform(m, 0, sway * m, 1, 0, 0);
        g.drawImage(img.c, 0, 1 - h, w, h);
        g.restore();
      }
      if (far || smear > 0.6) continue;
      const q = cam.project(m * (PATH * 0.86 + hash(i * 3 + m) * 0.16), 0, z - 0.45); // 길섶 풀
      if (q[2] < 0) continue;
      g.save();
      g.translate(q[0], q[1]);
      g.scale(q[2] * m, q[2] * (0.75 + hash(i + m * 7) * 0.5));
      g.transform(1, 0, sway, 1, 0, 0);
      put(g, S.tufts[i & 1]);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // ---- 길가의 것들
  /** 보이는 것들을 먼 것부터. extra: 꽃·깃발처럼 바깥에서 끼우는 것 [{ z, x, draw(g,x,y,배율,거리) }] */
  things(cam, extra) {
    const A = [],
      z0 = cam.z + BACK,
      z1 = cam.z + DEEP;
    const every = (step, fn) => {
      for (let i = max(1, ceil(z0 / step)); i * step < z1; i++) fn(i, i * step);
    };
    every(2.3, (i, z) => {
      const h = hash(i * 3.1);
      if (h > 0.42)
        A.push({
          z: z + h,
          kind: "reed",
          x: (h > 0.71 ? 1 : -1) * (1.3 + hash(i + 40) * 2.6),
          k: 0.75 + hash(i + 7) * 0.45,
          n: i % 3,
          m: i & 1 ? 1 : -1,
        });
    });
    every(5.5, (i, z) => {
      const h = hash(i * 7.7 + 3);
      if (h > 0.5)
        A.push({ z, kind: "stone", x: (h > 0.75 ? 1 : -1) * (0.9 + hash(i + 4) * 1.3), k: 0.3 + hash(i + 9) * 0.5, n: i & 1 });
    });
    every(5, (i, z) => {
      // 울타리는 열네 칸씩 이어졌다 끊겼다
      const h = hash(floor(i / 14) + 0.5);
      if (h < 0.36 || h > 0.64)
        A.push({ z, kind: "post", x: h < 0.5 ? -1.95 : 1.95, wire: floor((i + 1) / 14) === floor(i / 14) });
    });
    for (const e of extra) if (e.z > z0 && e.z < z1) A.push(e);
    return A.sort((a, b) => b.z - a.z);
  }
  thing(g, p, cam, o, lit, smear) {
    const z = o.z - cam.z,
      [x, y, s] = cam.project(o.x, 0, z);
    if (s < 0 || cam.D + z < 0.6 || x < -s * 2.5 || x > this.W + s * 2.5) return;
    if (o.draw) return o.draw(g, x, y, s, cam.D + z);
    if (smear > 0.25 && z < 14) {
      // 빠르면 잔상 한 겹 더. 억새만 비치고, 바위와 말뚝은 단단해 보이게 둔다
      const airy = o.kind === "reed";
      g.globalAlpha = airy ? 0.45 : 0.3;
      this.#one(g, p, cam, o, z - smear * 0.55, lit, smear);
      g.globalAlpha = airy ? 0.75 : 1;
    }
    this.#one(g, p, cam, o, z, lit, smear);
    g.globalAlpha = 1;
  }
  #one(g, p, cam, o, z, lit, smear) {
    const [x, y, s] = cam.project(o.x, 0, z),
      S = lit > 0.5 ? this.flare : this.day;
    if (s < 0 || cam.D + z < 0.5) return;
    g.save();
    g.translate(x, y);
    if (o.kind === "reed") {
      g.transform(o.m, 0, (sin(this.t * 1.3 + o.z) * 0.06 + min(1, smear) * 0.3) * o.m, 1, 0, 0);
      g.scale(s * o.k, s * o.k);
      put(g, S.reeds[o.n]);
    } else if (o.kind === "stone") {
      g.scale(s * o.k, s * o.k);
      put(g, S.stones[o.n]);
    } else {
      g.scale(s, s);
      put(g, S.post);
      if (o.wire) this.#wire(g, p, cam, o, z, x, y, s, lit);
    }
    g.restore();
  }
  /** 다음 말뚝까지 늘어진 철사 두 줄 */
  #wire(g, p, cam, o, z, x, y, s, lit) {
    const [x2, y2, s2] = cam.project(o.x, 0, z + 5);
    g.strokeStyle = css(lit > 0.5 ? FLARE.grassB : p.tip, 0.8);
    g.lineWidth = 0.022;
    g.beginPath();
    for (const h of [0.95, 0.55]) {
      const X = (x2 - x) / s,
        Y = (y2 - h * s2 - y) / s;
      g.moveTo(0, -h);
      g.quadraticCurveTo(X * 0.62, -h + (Y + h) * 0.62 + 0.03, X, Y);
    }
    g.stroke();
  }
}
