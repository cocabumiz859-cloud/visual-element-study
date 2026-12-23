// 부엉이. 깃털이 많은 몸과 머리는 미리 굽고, 눈과 고개만 매번 그린다.
// 좌표: 그루터기를 쥔 발이 (0,0), 위가 음수, 정수리가 -104, 귀깃 끝이 -122. 몸 너비 약 86.
import { bake, put, sym, css, mix, dice } from "./paint.js";
import { clamp, lerp, ease } from "../../core/kit.js";

const TAU = Math.PI * 2;
const { sin, cos, PI, min, max } = Math;

/** 정수리까지의 키(단위)와 귀깃 끝까지의 키 */
export const TALL = 104,
  TOP = 123;
export const NECK = -64, //     고개가 도는 축의 높이
  EYE = { x: 14, y: -84, r: 11.4 };
const BLACK = "#0b0f0d";
const UPRIGHT = { big: 1, low: 0 };

const BODY = [
  [0, -84],
  [20, -86, 36, -76, 40, -56],
  [45, -36, 43, -15, 32, 0],
  [27, 8, 19, 14, 13, 19],
  [12, 15],
  [12, 25, 9, 32, 0, 34],
];
const HEAD = [
  [0, -103],
  [9, -103.5, 15, -104, 20, -106],
  [27, -110, 32, -116, 35, -122],
  [35.6, -116, 35.2, -112, 34.4, -109.5],
  [36.6, -107, 37.4, -104.6, 36.6, -102],
  [40, -95, 41, -86, 36.5, -76],
  [31, -65, 18, -60, 0, -59.5],
];

// ---- 깃털
/** 끝이 둥근 깃털 하나의 경로. (x,y) 가 끝점, 위로 h 만큼. */
function feather(g, x, y, w, h, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.moveTo(-w * 0.42, -h);
  g.bezierCurveTo(-w * 0.62, -h * 0.45, -w * 0.5, -h * 0.06, 0, 0);
  g.bezierCurveTo(w * 0.5, -h * 0.06, w * 0.62, -h * 0.45, w * 0.42, -h);
  g.closePath();
  g.restore();
}
/** 비늘처럼 겹친 깃털 줄. y0 에서 y1 로 올라가며 쌓는다. half(y) = 그 높이의 반폭 */
function scales(g, p, { y0, y1, dy, half, w, h, seed = 1, fan = 0, light = 0 }) {
  const r = dice(seed);
  let row = 0;
  for (let y = y0; y > y1; y -= dy, row++) {
    const H = half(y),
      n = max(1, Math.round((H * 2) / w)),
      W = (H * 2) / n;
    for (let i = -1; i <= n; i++) {
      const x = -H + W * (i + 0.5 + (row % 2) * 0.5) + r(-0.6, 0.6),
        yy = y + r(-0.8, 0.8),
        a = (-x / 40) * fan;
      feather(g, x, yy, W * 1.12, h, a);
      g.fillStyle = css(mix(mix(p.owl, p.owlHi, r(0.25, 0.85)), p.face, light));
      g.fill();
      g.lineWidth = 0.7;
      g.strokeStyle = css(p.owlLo);
      g.stroke();
      g.save(); // 가운데 검은 무늬와 밝은 끝
      g.translate(x, yy);
      g.rotate(a);
      g.lineCap = "round";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, -h * 0.8);
      g.lineTo(0, -h * 0.2);
      g.stroke();
      g.strokeStyle = css(p.owlHi);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(-W * 0.34, -h * 0.2);
      g.quadraticCurveTo(0, h * 0.02 - 1, W * 0.34, -h * 0.2);
      g.stroke();
      g.restore();
    }
  }
}
/** 가장자리 역광. 모양 안쪽에만 남는 밝은 테두리로, y0(밝음)에서 y1(사라짐)로 갈수록 옅어진다. */
function rimlight(g, path, color, w, y0, y1, dy) {
  const q = g.createLinearGradient(0, y0, 0, y1);
  q.addColorStop(0, css(color));
  q.addColorStop(0.55, css(color, 0.8));
  q.addColorStop(1, css(color, 0));
  g.save();
  path();
  g.clip();
  path();
  g.lineWidth = w;
  g.strokeStyle = q;
  g.translate(0, dy);
  g.stroke();
  g.restore();
}

// ---- 몸
function paintTail(g, p) {
  for (const [x, a] of [
    [-7, 0.1],
    [7, -0.1],
    [-3.4, 0.04],
    [3.4, -0.04],
    [0, 0],
  ]) {
    feather(g, x, 33, 9, 40, a);
    g.fillStyle = css(mix(p.owl, p.owlHi, 0.35));
    g.fill();
    g.strokeStyle = css(p.owlLo);
    g.lineWidth = 0.8;
    g.stroke();
    g.lineWidth = 1.5;
    for (let y = 27; y > 6; y -= 5) {
      g.beginPath();
      g.moveTo(x - 4, y + 1);
      g.quadraticCurveTo(x, y - 1.4, x + 4, y + 1);
      g.stroke();
    }
  }
}
/** 접은 오른 날개(왼쪽은 뒤집어 쓴다) */
function paintWing(g, p, r) {
  g.beginPath();
  g.moveTo(23, -79);
  g.bezierCurveTo(40, -75, 47, -40, 38, -14);
  g.bezierCurveTo(34, 0, 23, 12, 8, 20);
  g.bezierCurveTo(4, 8, 5, -16, 12, -34);
  g.bezierCurveTo(16, -48, 14, -64, 23, -79);
  g.closePath();
  g.fillStyle = css(p.owlLo);
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = css(p.owlLo);
  for (let i = 0; i < 7; i++) {
    // 길게 접힌 첫째 날개깃
    const k = i / 6,
      x = 9 + k * 27,
      y = 19 - k * k * 30,
      a = 0.36 - k * 0.12;
    feather(g, x, y, 10.8, 54 - k * 8, a);
    g.fillStyle = css(mix(p.owl, p.owlHi, 0.2 + 0.5 * k));
    g.fill();
    g.lineWidth = 0.9;
    g.stroke();
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.lineWidth = 1.7;
    for (let v = -6; v > -34; v -= 6.4) {
      g.beginPath();
      g.moveTo(-4.6, v);
      g.quadraticCurveTo(0, v - 2.4, 4.6, v);
      g.stroke();
    }
    g.restore();
  }
  for (let row = 0; row < 4; row++) {
    for (let i = 5; i >= 0; i--) {
      // 어깨를 덮는 덮깃
      const x = 14 + i * 5.6 - row * 0.4,
        y = -20 - row * 12 - i * 1.2 + r(-1, 1);
      feather(g, x, y, 8.8, 15, 0.16);
      g.fillStyle = css(mix(p.owl, p.owlHi, r(0.35, 1)));
      g.fill();
      g.lineWidth = 0.7;
      g.stroke();
      g.fillStyle = css(p.owlLo);
      g.beginPath();
      g.ellipse(x + 0.6, y - 6, 1.2, 3.2, 0.16, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}
function paintBack(g, p) {
  const body = () => sym(g, BODY),
    r = dice(5);
  body();
  g.fillStyle = css(p.owl);
  g.fill();
  g.save();
  body();
  g.clip();
  paintTail(g, p);
  scales(g, p, {
    y0: -4,
    y1: -80,
    dy: 7.4,
    half: (y) => 14 + 15 * sin(PI * min(1, (-y + 4) / 90)),
    w: 9,
    h: 14,
    seed: 3,
    fan: 0.35,
  });
  for (const m of [-1, 1]) {
    g.save();
    g.scale(m, 1);
    paintWing(g, p, r);
    g.restore();
  }
  g.restore();
  rimlight(g, body, p.rim, 3.8, -86, 8, 1.4);
}
/** 덮쳐 올 때 보이는 앞가슴: 밝은 바탕에 세로 줄무늬 */
function paintChest(g, p) {
  const body = () => sym(g, BODY);
  body();
  g.fillStyle = css(mix(p.owl, p.face, 0.2));
  g.fill();
  g.save();
  body();
  g.clip();
  scales(g, p, { y0: 14, y1: -84, dy: 8, half: () => 44, w: 10, h: 15, seed: 21, fan: 0.3, light: 0.34 });
  g.restore();
}

// ---- 머리
function paintTufts(g, p) {
  // 귀깃 속의 어두운 결
  for (const m of [-1, 1]) {
    g.save();
    g.scale(m, 1);
    g.beginPath();
    g.moveTo(15, -101);
    g.quadraticCurveTo(27, -109, 34.6, -121);
    g.quadraticCurveTo(34, -106, 27, -96);
    g.closePath();
    g.fillStyle = css(p.owlLo);
    g.fill();
    g.strokeStyle = css(p.owlHi);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(20, -101);
    g.quadraticCurveTo(28, -109, 32.4, -116);
    g.moveTo(24, -98.5);
    g.quadraticCurveTo(30.4, -105, 33, -111);
    g.stroke();
    g.restore();
  }
}
function paintNape(g, p) {
  const head = () => sym(g, HEAD);
  head();
  g.fillStyle = css(p.owl);
  g.fill();
  g.save();
  head();
  g.clip();
  scales(g, p, {
    y0: -59,
    y1: -106,
    dy: 5.6,
    half: (y) => 36 * Math.sqrt(max(0.1, 1 - ((y + 82) / 31) ** 2)),
    w: 7.4,
    h: 10,
    seed: 9,
    fan: 0.5,
  });
  paintTufts(g, p);
  g.restore();
  rimlight(g, head, p.rim, 3.6, -122, -64, 1.6);
}
/** 앞머리 바탕(얼굴 원반은 따로: 고개를 돌리는 동안 옆으로 미끄러져야 해서) */
function paintFront(g, p) {
  const head = () => sym(g, HEAD);
  head();
  g.fillStyle = css(p.owl);
  g.fill();
  g.save();
  head();
  g.clip();
  scales(g, p, { y0: -59, y1: -106, dy: 5.6, half: () => 37, w: 7.4, h: 10, seed: 12, fan: 0.5 });
  paintTufts(g, p);
  g.restore();
  rimlight(g, head, p.rim, 3.6, -122, -64, 1.6);
}
function paintMask(g, p) {
  const r = dice(4);
  for (const m of [-1, 1]) {
    // 접시처럼 넓은 얼굴 원반 두 개
    g.save();
    g.scale(m, 1);
    g.beginPath();
    g.ellipse(14.6, -82.5, 17.6, 19, 0.12, 0, TAU);
    g.fillStyle = css(p.owlLo);
    g.fill();
    g.beginPath();
    g.ellipse(14, -82.5, 15.8, 17.4, 0.12, 0, TAU);
    g.fillStyle = css(p.face);
    g.fill();
    g.strokeStyle = css(mix(p.face, p.owlLo, 0.45));
    g.lineWidth = 0.8;
    g.lineCap = "round";
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * TAU + r(-0.06, 0.06);
      g.beginPath();
      g.moveTo(EYE.x + cos(a) * 11.4, EYE.y + sin(a) * 12.2);
      g.lineTo(14 + cos(a) * r(13.4, 15.2), -82.5 + sin(a) * r(14.8, 16.8));
      g.stroke();
    }
    g.restore();
  }
  g.beginPath(); // 부리 둘레의 흰 수염
  g.moveTo(0, -93);
  g.bezierCurveTo(5, -84, 8, -74, 5, -65);
  g.quadraticCurveTo(0, -60, -5, -65);
  g.bezierCurveTo(-8, -74, -5, -84, 0, -93);
  g.fillStyle = css(mix(p.face, "#ffffff", 0.35));
  g.fill();
}
/** 눈썹과 부리. 눈 위에 덮어서 노려보는 눈매를 만든다. */
function paintBrow(g, p) {
  for (const m of [-1, 1]) {
    g.save();
    g.scale(m, 1);
    g.beginPath();
    g.moveTo(0, -87);
    g.bezierCurveTo(4, -97, 16, -102, 33.6, -118);
    g.bezierCurveTo(33, -106, 28, -97, 14, -92.5);
    g.bezierCurveTo(8, -90.6, 3, -87, 0, -81);
    g.closePath();
    g.fillStyle = css(mix(p.face, "#ffffff", 0.55));
    g.fill();
    g.strokeStyle = css(p.owlLo);
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(1.6, -84.6);
    g.bezierCurveTo(7, -91.4, 16, -92.2, 27, -98.4);
    g.stroke();
    g.restore();
  }
  g.beginPath();
  g.moveTo(-4.4, -80);
  g.bezierCurveTo(-3.8, -84.6, 3.8, -84.6, 4.4, -80);
  g.bezierCurveTo(4.8, -74, 2.6, -69, 0, -65);
  g.bezierCurveTo(-2.6, -69, -4.8, -74, -4.4, -80);
  g.fillStyle = "#15120f";
  g.fill();
  g.fillStyle = "rgba(255,255,255,.35)";
  g.beginPath();
  g.ellipse(-1.3, -77.6, 1, 3.3, 0.2, 0, TAU);
  g.fill();
}

const HEAD_BOX = [-44, -126, 88, 72],
  BODY_BOX = [-50, -92, 100, 130]; // 조각들을 굽는 네모 [x, y, 너비, 높이]

export class Owl {
  /** p: 시각의 색(palette.js), px: 화면에서 부엉이 키의 최대 픽셀. jobs 를 다 하고 commit() 하면 그 모습으로 바뀐다. */
  prep(p, px) {
    const k = px / TALL,
      next = { p },
      head = (fn) => bake(...HEAD_BOX, k, (g) => fn(g, p)),
      body = (fn) => bake(...BODY_BOX, k, (g) => fn(g, p));
    const jobs = [
      () => (next.back = body(paintBack)),
      () => (next.nape = head(paintNape)),
      () => (next.front = head(paintFront)),
      () => ((next.mask = head(paintMask)), (next.brow = head(paintBrow))),
      () => (next.chest = body(paintChest)),
    ];
    return { jobs, commit: () => (this.s = next) };
  }

  /**
   * (x,y) 에 발, 키 h.
   * st: yaw 1=뒤통수 ~ 0=우리를 봄, open 눈 뜬 정도, pupil 눈동자 0.1(점)~1, gx·gy 눈길(-1..1), puff 부풀기, tilt 갸웃,
   *     perk 귀 세우기, whirl 고개가 도는 빠르기(목에 감기는 바람 줄), lean 들이민 얼굴 { big 배율, low 내려온 높이 }
   */
  draw(g, x, y, h, st = {}) {
    const { yaw = 1, open = 0, pupil = 0.6, gx = 0, gy = 0.4, puff = 0, tilt = 0, perk = 0, whirl = 1, lean = UPRIGHT } = st,
      k = h / TALL;
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.save();
    g.scale(1 + puff * 0.05, 1 + puff * 0.035);
    put(g, this.s.back);
    g.restore();
    g.translate(0, NECK - puff * 3 + lean.low);
    g.rotate(tilt);
    g.scale((1 - perk * 0.05) * lean.big, (1 + perk * 0.1) * lean.big);
    g.translate(0, -NECK);
    this.head(g, yaw, open, pupil, gx, gy);
    const wind = whirl * sin(yaw * PI);
    if (wind > 0.1) this.whirl(g, wind);
    g.restore();
  }
  /** 몸은 그대로 두고 머리만 돌린다. 얼굴 원반이 옆에서 미끄러져 들어온다. */
  head(g, yaw, open, pupil, gx, gy) {
    const a = yaw * PI,
      side = sin(a),
      toward = cos(a);
    if (toward <= 0) {
      // 아직 뒤통수. 도는 쪽으로 살짝 쏠린다
      g.save();
      g.translate(side * 4, side * 2);
      g.scale(1 - side * 0.1, 1);
      put(g, this.s.nape);
      g.restore();
    } else {
      g.save();
      g.translate(side * 4, side * 2);
      g.scale(1 - side * 0.1, 1);
      put(g, this.s.front);
      if (side > 0.02) {
        sym(g, HEAD);
        g.clip();
      }
      g.translate(side * 31, 0);
      g.scale(max(0.1, toward), 1);
      this.face(g, open, pupil, gx, gy);
      g.restore();
    }
  }
  face(g, open, pupil, gx, gy) {
    put(g, this.s.mask);
    this.eyes(g, open, pupil, gx, gy);
    put(g, this.s.brow);
  }
  /** 고개가 도는 동안 목둘레에 감기는 바람 줄 */
  whirl(g, k) {
    g.strokeStyle = css(this.s.p.rim, 0.85 * k);
    g.lineCap = "round";
    for (const [r, y, w, from] of [
      [45, -72, 2.2, 0.15],
      [42, -88, 1.6, 0.5],
      [47, -98, 1.3, 0.3],
    ]) {
      g.lineWidth = w;
      g.beginPath();
      g.ellipse(0, y, r, r * 0.24, 0, from, from + 1.5 * k + 0.4);
      g.stroke();
    }
  }
  eyes(g, open, pupil, gx, gy) {
    const p = this.s.p,
      { x: ex, y, r } = EYE;
    for (const m of [-1, 1]) {
      const x = m * ex;
      g.fillStyle = BLACK;
      g.beginPath();
      g.arc(x, y, r + 1.7, 0, TAU);
      g.fill();
      if (open <= 0.02) {
        // 감은 눈: 눈꺼풀을 덮고 아래로 처진 굵은 선 하나. 멀리서도 "아직 안 봤다"가 읽혀야 한다
        g.fillStyle = css(mix(p.owl, p.face, 0.42));
        g.beginPath();
        g.arc(x, y, r + 0.6, 0, TAU);
        g.fill();
        g.strokeStyle = BLACK;
        g.lineWidth = 3;
        g.lineCap = "round";
        g.beginPath();
        g.arc(x, y - 6, 11, 0.2 * PI, 0.8 * PI);
        g.stroke();
        continue;
      }
      g.save();
      g.beginPath();
      g.ellipse(x, y, r, r * min(1, open), 0, 0, TAU);
      g.clip();
      g.fillStyle = "#fff3b0";
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.fillStyle = "#edcf86"; // 홍채 테
      g.beginPath();
      g.arc(x + gx * 2, y + gy * 2, r * 0.8, 0, TAU);
      g.arc(x + gx * 2, y + gy * 2, r * 0.66, 0, TAU, true);
      g.fill();
      g.fillStyle = BLACK;
      g.beginPath();
      g.arc(x + gx * 3.8, y + gy * 3.8, r * 0.62 * pupil, 0, TAU);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(x + gx * 3.8 - 2.6 * pupil, y + gy * 3.8 - 2.8 * pupil, 1.9 * min(1, pupil + 0.2), 0, TAU);
      g.fill();
      g.restore();
    }
  }

  /**
   * 덮쳐 오는 앞모습. (x,y) = 두 눈 사이가 놓일 화면 자리, k = 배율, u 0..1 진행.
   * 날개가 확 펴지고, 발톱이 앞으로 나오고, 마지막에는 벌어진 부리 속이 화면을 삼킨다.
   */
  attack(g, x, y, k, u) {
    const spread = ease.outBack(clamp(u * 3), 1.2),
      gape = ease.in2(clamp((u - 0.25) / 0.6));
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.translate(0, -EYE.y);
    for (const m of [-1, 1]) {
      g.save();
      g.scale(m, 1);
      this.openWing(g, spread, u);
      g.restore();
    }
    put(g, this.s.chest);
    put(g, this.s.front);
    paintMask(g, this.s.p); // 화면을 가득 채우는 얼굴은 구운 그림을 늘리면 가장자리가 뭉개진다. 그 자리에서 그린다
    this.eyes(g, 1, 0.13, 0, 0.3);
    this.mouth(g, gape);
    paintBrow(g, this.s.p);
    for (const m of [-1, 1]) this.talon(g, m, clamp((u - 0.12) * 2.2));
    g.restore();
  }
  openWing(g, spread, u) {
    const p = this.s.p;
    g.translate(24, -66);
    g.rotate(-0.1 - 0.42 * spread + sin(u * 11) * 0.12);
    g.scale(0.3 + 0.7 * spread, 0.3 + 0.7 * spread);
    for (let i = 8; i >= 0; i--) {
      // 부챗살로 펼친 날개깃
      const t = i / 8,
        a = lerp(1.25, -0.3, t),
        L = lerp(58, 108, t ** 0.7);
      g.save();
      g.translate(lerp(6, 58, t), lerp(8, -20, t));
      g.rotate(a - PI / 2);
      feather(g, 0, L, 21, L * 1.05);
      g.fillStyle = css(mix(p.owlLo, p.owl, i % 2 ? 0.9 : 0.4));
      g.fill();
      g.strokeStyle = css(p.owlLo);
      g.lineWidth = 1.2;
      g.stroke();
      g.strokeStyle = css(p.owlHi, 0.8);
      g.lineWidth = 3;
      for (let v = L * 0.35; v < L * 0.92; v += 13) {
        g.beginPath();
        g.moveTo(-7.5, v);
        g.quadraticCurveTo(0, v + 5, 7.5, v);
        g.stroke();
      }
      g.restore();
    }
    g.beginPath(); // 날개 앞부분
    g.moveTo(-14, 26);
    g.bezierCurveTo(-6, -8, 30, -34, 78, -38);
    g.bezierCurveTo(70, -14, 40, 6, 14, 30);
    g.closePath();
    g.fillStyle = css(mix(p.owl, p.owlHi, 0.5));
    g.fill();
  }
  /** 벌어진 부리 속(k 0..1): 입천장에서 목구멍으로 갈수록 어두워지고, 혀가 파르르 떤다 */
  mouth(g, k) {
    if (k <= 0.01) return;
    for (const [color, y, rx, ry] of [
      ["#8a1a38", -66 + k * 6, 5 + k * 17, 3 + k * 23],
      ["#560d24", -66 + k * 5.4, 4 + k * 14.6, 2 + k * 20],
      ["#2a0713", -66.4 + k * 4.6, 3 + k * 12, 1.4 + k * 16.6],
      ["#050a09", -67 + k * 3.6, 2 + k * 9.4, 1 + k * 13],
    ]) {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(0, y, rx, ry, 0, 0, TAU);
      g.fill();
    }
    const tip = -62 + k * 9 + sin(k * 40) * 0.8; // 혀끝의 높이
    g.fillStyle = "#d0506c";
    g.beginPath();
    g.moveTo(-2 - k * 7.6, -62 + k * 23);
    g.bezierCurveTo(-2 - k * 7, tip + k * 4, -1 - k * 3.4, tip, 0, tip + k * 2.6);
    g.bezierCurveTo(1 + k * 3.4, tip, 2 + k * 7, tip + k * 4, 2 + k * 7.6, -62 + k * 23);
    g.fill();
    g.strokeStyle = "#8a1a38";
    g.lineWidth = 0.4 + k * 0.9;
    g.beginPath();
    g.moveTo(0, tip + k * 5);
    g.lineTo(0, -62 + k * 22);
    g.stroke();
    g.fillStyle = "#15120f"; // 아랫부리
    g.beginPath();
    g.moveTo(-5 - k * 6, -62 + k * 26);
    g.quadraticCurveTo(0, -54 + k * 34, 5 + k * 6, -62 + k * 26);
    g.quadraticCurveTo(0, -60 + k * 20, -5 - k * 6, -62 + k * 26);
    g.fill();
  }
  talon(g, m, k) {
    const p = this.s.p;
    g.save();
    g.translate(m * lerp(16, 30, k), lerp(-2, -26, k));
    g.scale(0.8 + k * 0.7, 0.8 + k * 0.7);
    g.rotate(m * -0.18 * k);
    for (let i = -1; i <= 1; i++) {
      g.save();
      g.translate(i * 8, 4);
      g.rotate(i * -0.34);
      g.fillStyle = css(mix(p.face, p.owlLo, 0.3));
      g.beginPath();
      g.ellipse(0, 0, 4.6, 12, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#0a0d0c";
      g.beginPath();
      g.moveTo(-4, 7);
      g.quadraticCurveTo(-1.4, 23, 3.4, 30);
      g.quadraticCurveTo(4.4, 16, 4, 7);
      g.fill();
      g.restore();
    }
    g.restore();
  }
}
