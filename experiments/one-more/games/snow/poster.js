// 고르기 화면 그림. 온갖 것이 박힌 눈덩이가 비탈을 굴러 내려오고, 바로 앞에서 빨간 눈사람이 모자를 날리며 달아난다.
// 게임과 같은 낮은 다각형 그림체를 내려고, 2D 캔버스 위에 아주 작은 3차원 그리개를 얹었다(three.js 는 부르지 않는다).
//   좌표: 공 반지름 = 1, 공 가운데 = (0, 1, 0). x 오른쪽, y 위, z 보는 사람 쪽.

const DIST = 8; // 카메라와 공 사이
const ROLL = 2.6; // 굴러오는 빠르기(1초에 반지름 몇 개)
const TEASE = 1.6; // 이만큼마다 한 번씩 빨강이 금색으로 깜빡인다(초)
const SEAM = 0.55; // 면을 이만큼(px) 부풀려 이음매를 없앤다
const LIGHT = unit([-0.55, 0.75, 0.42]);
const SHADE = [0.62, 0.77, 0.88],
  DEEP = [0.44, 0.66, 0.82],
  DUSKY = [0.7, 0.56, 0.58]; // 그늘에 곱하는 빛: 눈은 푸르게, 공은 더 짙게, 물체는 붉게

const WHITE = rgb("#ffffff"),
  INK = rgb("#1f3440"),
  RED = rgb("#e5402a"),
  GOLD = rgb("#ffc02e"),
  HARE = rgb("#b5835c"),
  CREAM = rgb("#f6e6d6"),
  PINK = rgb("#e79a92"),
  WOOD = rgb("#6d4c3c");
const GREEN = rgb("#3f7d66"),
  TEAL = rgb("#3f97a6"),
  CLAY = rgb("#8a5140"),
  SLATE = rgb("#4f6d86"),
  CARROT = rgb("#ff8a1f"),
  GLASS = rgb("#d6eef5"),
  WALL = rgb("#efc994"),
  STRAW = rgb("#c79a5b"),
  PALE = rgb("#dcebf2");

function rgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function unit(v) {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
}
const mix = (a, b, k) => a + (b - a) * k,
  blend = (a, b, k) => a.map((v, i) => mix(v, b[i], k)),
  clamp = (v) => Math.max(0, Math.min(1, v)),
  smooth = (a, b, v) => {
    const k = clamp((v - a) / (b - a));
    return k * k * (3 - 2 * k);
  };
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v) * 255))},${a})`,
  hash = (i) => {
    const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
    return s - Math.floor(s);
  };

// ================================================================ 도형: 면 = { p: [꼭짓점…], c: 색 }
/** 돌려 깎기. prof = [[반지름, 높이], …] 아래에서 위로 */
function lathe(prof, n, c) {
  const at = ([r, y], i) => [Math.cos((i / n) * 6.2832) * r, y, Math.sin((i / n) * 6.2832) * r],
    out = [];
  for (let j = 0; j < prof.length - 1; j++)
    for (let i = 0; i < n; i++)
      out.push({ p: [at(prof[j], i), at(prof[j + 1], i), at(prof[j + 1], i + 1), at(prof[j], i + 1)], c });
  return out;
}
function box(w, h, d, c) {
  const x = w / 2,
    y = h / 2,
    z = d / 2,
    q = (...p) => ({ p, c });
  return [
    q([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]),
    q([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]),
    q([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]),
    q([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]),
    q([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]),
    q([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]),
  ];
}
/** 스무 면체를 쪼갠 공. rough 만큼 울퉁불퉁 */
function ball(r, level, c, rough = 0) {
  const t = 1.618,
    V = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1],
      [-t, 0, -1], [-t, 0, 1],
    ].map(unit);
  let F = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ].map((f) => f.map((i) => V[i]));
  for (; level > 0; level--)
    F = F.flatMap(([a, b, d]) => {
      const m = (p, q) => unit(p.map((v, i) => v + q[i])),
        ab = m(a, b),
        bd = m(b, d),
        da = m(d, a);
      return [[a, ab, da], [ab, b, bd], [da, bd, d], [ab, bd, da]];
    });
  const push = (v) => {
    const k = r * (1 + rough * (Math.sin(v[0] * 5 + 1) * Math.sin(v[1] * 6 + 2) + Math.sin(v[2] * 7 + v[0] * 3)));
    return v.map((x) => x * k);
  };
  return F.map((f) => ({ p: f.map(push), c }));
}
/** 앞(z+)을 보는 납작한 동그라미: 눈, 단추 */
const disc = (r, n, c) => [
  { p: Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.2832) * r, Math.sin((i / n) * 6.2832) * r, 0]), c },
];
/** 옮기고 돌리고 늘인다: 크기 → 기울이기(z) → 돌리기(y) → 옮기기 */
function put(faces, [x, y, z], { size = 1, tilt = 0, turn = 0, nod = 0 } = {}) {
  const [sx, sy, sz] = Array.isArray(size) ? size : [size, size, size],
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    cu = Math.cos(turn),
    su = Math.sin(turn),
    cn = Math.cos(nod),
    sn = Math.sin(nod);
  const move = ([a, b, c]) => {
    a *= sx;
    b *= sy;
    c *= sz;
    [b, c] = [b * cn - c * sn, b * sn + c * cn];
    [a, b] = [a * ct - b * st, a * st + b * ct];
    [a, c] = [a * cu + c * su, -a * su + c * cu];
    return [a + x, b + y, c + z];
  };
  return faces.map((f) => ({ ...f, p: f.p.map(move) }));
}

// ---- 물체들. 바닥이 y = 0, 키가 1 안팎
const pine = (c, n = 7) => [
  ...lathe([[0.07, 0], [0.07, 0.24]], 4, WOOD),
  ...lathe([[0.36, 0.2], [0.1, 0.54]], n, c),
  ...lathe([[0.29, 0.44], [0.08, 0.74]], n, c),
  ...lathe([[0.2, 0.66], [0, 1]], n, c),
  ...lathe([[0.1, 0.83], [0, 1.02]], n, WHITE),
];
const jar = () => [
  ...lathe([[0.2, 0], [0.4, 0.36], [0.38, 0.62], [0.27, 0.8], [0.34, 0.86], [0.3, 0.9]], 9, CLAY),
  ...lathe([[0.29, 0.88], [0.18, 1], [0, 1.04]], 9, WHITE),
];
/** 흰 눈을 얹은 초가집 */
const hut = () => [
  ...lathe([[0.42, 0], [0.42, 0.42]], 8, WALL),
  ...put(box(0.22, 0.32, 0.04, WOOD), [0, 0.16, 0.41]),
  ...lathe([[0.62, 0.36], [0.55, 0.56], [0.36, 0.76]], 9, STRAW),
  ...lathe([[0.47, 0.66], [0.3, 0.86], [0, 0.96]], 9, WHITE),
];
const bus = () => [
  ...put(box(0.62, 0.5, 1.3, TEAL), [0, 0.38, 0]),
  ...put(box(0.64, 0.2, 1.1, GLASS), [0, 0.5, 0.02]),
  ...put(box(0.5, 0.2, 0.03, GLASS), [0, 0.5, 0.65]),
  ...put(box(0.63, 0.07, 1.31, CREAM), [0, 0.61, 0]),
  ...[[-0.3, 0.4], [0.3, 0.4], [-0.3, -0.4], [0.3, -0.4]].flatMap(([x, z]) => put(box(0.1, 0.22, 0.24, INK), [x, 0.12, z])),
];
const hat = () => [...lathe([[0.27, 0], [0.27, 0.05], [0.17, 0.06], [0.18, 0.3], [0, 0.31]], 8, INK)];
/** 눈사람. body 몸 색, scared 면 눈썹이 처지고 입이 벌어지며 더 곱게 깎는다(모자는 따로 날아간다) */
function snowman(body, scared) {
  const face = (faces, x, y, o) => put(put(faces, [0, 0, 0.27], o), [x, y, 0], { turn: x * 2 - 0.22 }); // 굴러오는 쪽을 힐끔
  return [
    ...put(ball(0.36, scared, body, 0.03), [0, 0.31, 0]),
    ...put(ball(0.25, scared, body, 0.03), [0, 0.76, 0]),
    ...lathe([[0.2, 0.52], [0.27, 0.55], [0.25, 0.61], [0.17, 0.62]], 8, WHITE),
    ...put(box(0.1, 0.22, 0.05, WHITE), [0.13, 0.46, 0.29], { tilt: 0.2 }),
    ...(scared ? [] : put(hat(), [0, 0.94, -0.02])),
    ...[-1, 1].flatMap((d) => [
      ...face(disc(0.042, 8, INK), d * 0.09, 0.81),
      ...(scared ? face(box(0.12, 0.032, 0.02, INK), d * 0.1, 0.915, { tilt: -d * 0.75 }) : []),
    ]),
    ...(scared ? face(disc(0.055, 10, INK), 0, 0.655, { size: [1, 1.2, 1] }) : []),
    ...put(lathe([[0.05, 0], [0, 0.36]], 6, CARROT), [-0.03, 0.75, 0.24], { tilt: -1.45, turn: -0.5 }), // 옆으로 긴 당근 코
    ...[0.24, 0.38].flatMap((y) => put(disc(0.036, 7, INK), [0, y, 0.372])),
  ];
}
const arm = () => [
  ...put(box(0.045, 0.42, 0.045, WOOD), [0, 0.21, 0]),
  ...put(box(0.03, 0.15, 0.03, WOOD), [0.05, 0.42, 0], { tilt: -0.7 }),
  ...put(box(0.03, 0.13, 0.03, WOOD), [-0.04, 0.43, 0], { tilt: 0.6 }),
];
const hare = () => [
  ...put(ball(0.25, 1, HARE), [0, 0.24, 0], { size: [1, 1.05, 0.95] }),
  ...put(ball(0.17, 0, CREAM), [0, 0.22, 0.12], { size: [0.9, 1.1, 0.8] }),
  ...put(ball(0.19, 1, HARE), [0, 0.6, 0.05]),
  ...put(ball(0.1, 0, CREAM), [0, 0.54, 0.17], { size: [1.1, 0.75, 0.8] }),
  ...put(disc(0.032, 6, PINK), [0, 0.585, 0.27]),
  ...[-1, 1].flatMap((d) => [
    ...put(
      lathe([[0.03, 0], [0.07, 0.2], [0.055, 0.34], [0, 0.44]], 5, HARE), [d * 0.075, 0.7, 0],
      { tilt: -d * 0.16, size: [1, 1, 0.6] },
    ),
    ...put(box(0.05, 0.24, 0.012, PINK), [d * 0.115, 0.92, 0.045], { tilt: -d * 0.16 }),
    ...put(disc(0.038, 9, INK), [d * 0.088, 0.65, 0.232], { turn: d * 0.35 }),
    ...put(disc(0.013, 6, WHITE), [d * 0.088 - 0.012, 0.664, 0.238], { turn: d * 0.35 }),
    ...put(ball(0.09, 0, HARE), [d * 0.14, 0.05, 0.14], { size: [0.9, 0.6, 1.5] }),
  ]),
];

let set = null;
/** 처음 그릴 때 한 번만 만든다 */
function build() {
  /** 공에 박힌 것. x 옆으로 치우친 정도(-1~1, 굴러도 그대로), a 구르는 방향의 각도. lay 만큼 눕혀야 옆모습이 보인다 */
  const stuck = (faces, x, a, size, { lay = 0, turn = 0, sink = 0.9 } = {}) => {
    const c = Math.sqrt(1 - x * x);
    const up = put(put(put(faces, [0, -0.4, 0]), [0, 0.4 * size, 0], { size, nod: -lay }), [0, sink, 0], { turn });
    return {
      dir: [x, c * Math.sin(a), c * Math.cos(a)],
      faces: put(put(up, [0, 0, 0], { tilt: -Math.asin(x) }), [0, 0, 0], { nod: Math.PI / 2 - a }),
    };
  };
  const red = snowman(RED, 1),
    gold = red.map((f) => (f.c === RED ? { ...f, c: GOLD } : f));
  return {
    snow: ball(1, 2, WHITE, 0.03),
    red,
    gold,
    arm: arm(),
    hat: hat(),
    hare: hare(),
    pine: pine(PALE, 5),
    stuck: [
      // 큰 것은 양옆 테두리에 삐죽삐죽
      stuck(pine(GREEN), -0.74, 0.5, 0.95, { lay: 0.35 }),
      stuck(hut(), -0.7, 1.9, 0.82, { lay: 0.4, turn: 0.5 }),
      stuck(bus(), -0.72, 3.4, 0.72, { lay: 0.4, turn: 1 }),
      stuck(snowman(PALE, 0), -0.7, 4.9, 0.85, { lay: 0.5 }),
      stuck(bus(), 0.72, 0.1, 0.72, { lay: 0.4, turn: -0.9 }),
      stuck(pine(GREEN), 0.72, 1.5, 0.95, { lay: 0.35 }),
      stuck(hut(), 0.7, 2.9, 0.82, { lay: 0.4, turn: -0.5 }),
      stuck(pine(GREEN), 0.74, 4.4, 0.9, { lay: 0.35 }),
      // 작은 것만 가운데로 지나간다
      stuck(jar(), -0.12, 1.2, 0.5, { lay: 0.8 }),
      stuck(snowman(PALE, 0), 0.15, 2.8, 0.55, { lay: 0.9 }),
      stuck(pine(GREEN), -0.1, 4.2, 0.5, { lay: 0.6 }),
      stuck(jar(), 0.12, 5.6, 0.5, { lay: 0.8 }),
    ],
  };
}

// ================================================================ 그리기
export default function poster(g, w, h, t) {
  set ??= build();
  // 가로로 긴 칸은 공이 오른쪽, 세로로 긴 기둥은 위쪽 가운데. 왼쪽 아래는 제목 자리로 비운다
  const wide = w / h > 1.1,
    loom = t % TEASE / TEASE, // 덮칠 듯이 다가왔다 물러난다
    R = (wide ? Math.min(h * 0.3, w * 0.17) : Math.min(w * 0.43, h * 0.18)) * (1 + 0.06 * loom ** 2),
    cx = w * (wide ? 0.7 : 0.46),
    cy = h * (wide ? 0.66 : 0.41),
    pitch = wide ? 0.08 : 0.16,
    slope = wide ? 0.09 : 0.13; // 비탈: 오른쪽 아래로
  const foe = wide ? { x: 1.42, z: 0.4, size: 1.25 } : { x: 0.36, z: 2.4, size: 1.02 };
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    go = t * ROLL,
    horizon = cy - Math.tan(pitch) * DIST * R;
  // 비탈: 세상을 통째로 기울인다
  g.translate(cx, cy);
  g.rotate(slope);
  g.translate(-cx, -cy);
  /** 세상 → 화면. [x, y, 카메라까지의 거리] */
  const P = ([x, y, z]) => {
    y -= 1;
    const v = y * cp - z * sp,
      d = Math.max(0.6, DIST - (y * sp + z * cp)),
      k = (DIST / d) * R;
    return [cx + x * k, cy - v * k, d];
  };
  const poly = (pts, fill) => {
    g.beginPath();
    for (const p of pts) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };

  /** 한 물체: 등진 면을 버리고 먼 면부터 칠한다. round = 하얀 눈밭에서도 도드라지는 공의 명암 */
  const body = (faces, turn, at, scale = 1, haze = 0, round = false) => {
    const list = [];
    for (const f of faces) {
      const p = f.p.map((v) => {
          const q = turn(v);
          return [q[0] * scale + at[0], q[1] * scale + at[1], q[2] * scale + at[2]];
        }),
        s = p.map(P),
        m = s.length;
      let area = 0,
        d = 0,
        mx = 0,
        my = 0;
      for (let i = 0; i < m; i++) {
        const a = s[i],
          b = s[(i + 1) % m];
        area += a[0] * b[1] - b[0] * a[1];
        d += a[2] / m;
        mx += a[0] / m;
        my += a[1] / m;
      }
      if (area > -0.2) continue;
      for (const q of s) {
        const l = Math.hypot(q[0] - mx, q[1] - my) || 1;
        q[0] += ((q[0] - mx) / l) * SEAM;
        q[1] += ((q[1] - my) / l) * SEAM;
      }
      const u = p[1].map((v, i) => v - p[0][i]),
        v = p[2].map((x, i) => x - p[0][i]),
        n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      const sun = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2],
        face = n[2] * cp + n[1] * sp;
      const lit = round
        ? smooth(-0.15, 0.75, sun) * (0.35 + 0.65 * smooth(0.05, 0.6, face))
        : smooth(-0.35, 0.62, sun) *
          (0.5 + 0.5 * smooth(-0.1, 1.2, p[0][1])) *
          (f.c === WHITE ? smooth(-0.1, 0.55, face) * 0.6 + 0.4 : 1);
      list.push({
        s,
        d,
        c: css(
          blend(
            blend(f.c.map((x, i) => x * (round ? DEEP : f.c === WHITE || f.c === PALE ? SHADE : DUSKY)[i]), f.c, lit), FOG, haze,
          ),
        ),
      });
    }
    for (const f of list.sort((a, b) => b.d - a.d)) poly(f.s, f.c);
  };
  const still = (v) => v,
    spin = (a) => {
      const c = Math.cos(a),
        s = Math.sin(a);
      return ([x, y, z]) => [x, y * c - z * s, y * s + z * c];
    },
    swing = (a) => {
      const c = Math.cos(a),
        s = Math.sin(a);
      return ([x, y, z]) => [x * c - y * s, x * s + y * c, z];
    };
  const oval = (x, z, r, deep) => {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.2832;
      pts.push(P([x + Math.cos(a) * r * 1.35, 0, z + Math.sin(a) * r * deep]));
    }
    return pts;
  };

  // ---- 뒤쪽: 하늘, 눈밭, 구불구불 멀어지는 자국, 길가의 하얀 소나무
  sky(g, w, h, horizon, R);
  ground(g, w, h, horizon, P, go);
  trail(P, poly, (z) => z * (wide ? 0.32 : 0.15) + 0.9 * (Math.sin((go + z) * 0.3) - Math.sin(go * 0.3)));
  const trees = [];
  for (let i = 0; i < 8; i++) {
    const z = 1 - ((go + i * 4.5) % 36),
      side = i % 2 ? 1 : -1;
    if (wide && side < 0) continue;
    trees.push([side * (3.2 + hash(i) * 4) + (wide ? side * 2.4 : 0), 0, z, 1.7 + hash(i + 9) * 1.3]);
  }
  for (const [x, y, z, size] of trees.sort((a, b) => a[2] - b[2]))
    body(set.pine, still, [x, y, z], size, smooth(-4, -34, z) * 0.9);

  // ---- 눈덩이. 등 쪽에 박힌 것 → 공 → 이쪽에 박힌 것
  poly(oval(1.05, -0.1, 1.02, 0.72), "rgba(84,142,180,.42)");
  const turn = spin(go),
    seen = (o) => {
      const d = turn(o.dir);
      return d[2] * cp + d[1] * sp;
    },
    items = set.stuck.map((o) => ({ o, near: seen(o) })).sort((a, b) => a.near - b.near);
  for (const { o, near } of items) if (near <= 0.3 && near > -0.75) body(o.faces, turn, [0, 1, 0]);
  body(set.snow, turn, [0, 1, 0], 1, 0, true);
  for (const { o, near } of items) if (near > 0.3) body(o.faces, turn, [0, 1, 0]);
  // 맨 위의 토끼는 떨어지지 않으려고 몸을 젖히고 제자리에서 깡충깡충
  const beat = t * 2.6,
    up = Math.abs(Math.sin(beat * Math.PI)) * (wide ? 0.08 : 0.2), // 납작한 칸에서는 귀가 잘리지 않게 낮게
    squash = 0.9 + Math.min(0.14, up * 0.9),
    back = swing(0.22);
  body(set.hare, (v) => back([v[0] / Math.sqrt(squash), v[1] * squash, v[2]]), [0.05, 1.96 + up, 0], 0.92);
  spray(g, P, t, R);
  shards(P, poly, t);

  // ---- 바로 앞에서 달아나는 빨간 눈사람. 될까 안 될까: 이따금 금색으로 깜빡인다
  const { size, z } = foe,
    run = Math.abs(Math.sin(t * 8)) * 0.1,
    x = foe.x + 0.05 * Math.sin(t * 8),
    y = run * size,
    tilt = swing(-0.2 + 0.09 * Math.sin(t * 8));
  poly(oval(foe.x + 0.3 * size, z, 0.42 * size * (1 - run), 0.62), "rgba(64,120,160,.5)");
  const on = (v) => {
    const q = tilt(v);
    return [x + q[0] * size, y + q[1] * size, z];
  };
  for (const d of [-1, 1]) body(set.arm, swing(-d * (0.5 + 0.45 * Math.sin(t * 13 + d)) - 0.15), on([d * 0.3, 0.46, 0]), size);
  body(loom > 0.62 && Math.floor(t * 14) % 2 ? set.gold : set.red, tilt, [x, y, z], size);
  body(set.hat, swing(-0.5 - 0.12 * Math.sin(t * 8)), on([-0.1, 1.08 + run * 1.6, 0]), size); // 모자는 벌써 날아간다
  flakes(g, w, h, t);
}

const FOG = rgb("#cfe9f5"),
  OVER = 0.16; // 기울인 화면의 모서리가 비지 않게 이만큼 더 칠한다
function sky(g, w, h, horizon, R) {
  const a = g.createLinearGradient(0, 0, 0, Math.max(20, horizon)),
    more = (w + h) * OVER;
  a.addColorStop(0, "#6fbfe8");
  a.addColorStop(1, "#cdeefa");
  g.fillStyle = a;
  g.fillRect(-more, -more, w + 2 * more, h + 2 * more);
  g.fillStyle = "#fff6d6";
  g.beginPath();
  g.arc(w * 0.2, Math.max(R * 0.42, horizon - R * 0.92), R * 0.3, 0, 7);
  g.fill();
  // 먼 산 두 겹: 볕 든 눈과 그늘
  for (const [far, high, hill, dark, seed] of [[1.3, 0.95, "#9cc8dc", "#88b8d0", 3], [0.92, 0.6, "#84b7d0", "#6fa6c3", 20]]) {
    const step = R * far;
    for (let i = -2; i * step < w + step * 2; i++) {
      const x = i * step + hash(seed + i) * step * 0.5,
        top = horizon - R * high * (0.55 + hash(seed + i * 3 + 1) * 0.6),
        l = x - step * 0.9,
        r = x + step * 1.05,
        y = horizon + 2,
        at = (k, x1) => [mix(x, x1, k), mix(top, y, k)];
      const tri = (p, c) => {
          g.fillStyle = c;
          g.beginPath();
          for (const q of p) g.lineTo(q[0], q[1]);
          g.fill();
        },
        mid = [x + step * 0.12, y];
      tri([[x, top], [l, y], mid], hill);
      tri([[x, top], mid, [r, y]], dark);
      tri([[x, top], at(0.42, l), at(0.3, mid[0] - step * 0.3), at(0.5, mid[0])], "#ffffff");
      tri([[x, top], at(0.5, mid[0]), at(0.34, mid[0] + step * 0.35), at(0.4, r)], "#c9e2ee");
    }
  }
}
function ground(g, w, h, horizon, P, go) {
  const a = g.createLinearGradient(0, horizon, 0, h),
    more = (w + h) * OVER;
  a.addColorStop(0, "#c2e2f1");
  a.addColorStop(0.35, "#e2f2f9");
  a.addColorStop(0.7, "#f6fbfd");
  a.addColorStop(1, "#d3e9f3");
  g.fillStyle = a;
  g.fillRect(-more, horizon, w + 2 * more, h - horizon + more);
  g.fillStyle = "rgba(150,197,220,.36)"; // 눈결
  for (let i = 0; i < 40; i++) {
    const z = 4.2 - ((go + i * 0.97) % 38),
      x = (hash(i) - 0.5) * 17,
      l = 0.8 + hash(i + 50) * 1.8,
      p = P([x - l, 0, z]),
      q = P([x + l, 0, z]),
      k = Math.min(5, (q[0] - p[0]) * 0.03);
    if (p[1] < horizon) continue;
    g.beginPath();
    g.ellipse((p[0] + q[0]) / 2, p[1], (q[0] - p[0]) / 2, Math.max(0.5, k), 0, 0, 7);
    g.fill();
  }
}
/** 공이 눌러 온 길 */
function trail(P, poly, lane) {
  const L = [],
    M = [],
    N = [],
    O = [];
  for (let i = 0; i <= 44; i++) {
    const z = -0.2 - (i / 44) ** 1.6 * 34,
      x = lane(z);
    L.push(P([x - 1.02, 0, z]));
    M.push(P([x - 0.78, 0, z]));
    N.push(P([x + 0.78, 0, z]));
    O.push(P([x + 1.02, 0, z]));
  }
  poly([...L, ...O.reverse()], "#ffffff");
  poly([...M, ...N.reverse()], "#a9cfe1");
  const mid = M.map((p, i) => [mix(p[0], N[N.length - 1 - i][0], 0.24), p[1]]);
  poly([...M, ...mid.reverse()], "#86b6cf");
}
/** 공 밑동에서 앞으로 밀려 나오는 눈더미와, 양옆으로 뿜어지는 눈 */
function spray(g, P, t, R) {
  const puff = (v, r) => {
    const [x, y, d] = P(v);
    r *= (R * DIST) / d;
    if (r < 0.6) return;
    for (const [c, dx, dy, k] of [["#a3cde3", 0, 0, 1], ["#ffffff", -0.16, -0.2, 0.84]]) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x + r * dx, y + r * dy, r * k, 0, 7);
      g.fill();
    }
  };
  for (let i = 0; i < 48; i++) {
    const k = (t * 1.5 + hash(i)) % 1,
      s = hash(i * 7 + Math.floor(t * 1.5 + hash(i))),
      d = i % 2 ? 1 : -1;
    puff(
      [d * (0.2 + hash(i + 3) * 0.6 + k * (0.8 + s * 1.2)), 0.05 + Math.max(0, (1.9 + s * 1.6) * k - 2.9 * k * k), 0.75 + hash(i + 5) * 0.4 + k * 0.5],
      (0.08 + s * 0.14) * Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.15)),
    );
  }
  for (let i = 0; i < 13; i++) {
    const a = (i / 12 - 0.5) * 2.7;
    puff([Math.sin(a) * 1.02, 0.08, Math.cos(a) * 0.95], 0.17 + 0.07 * Math.sin(t * 17 + i * 2.4));
  }
}
/** 방금 부순 것의 조각들이 함께 튄다 */
function shards(P, poly, t) {
  for (let i = 0; i < 14; i++) {
    const k = (t * 0.9 + hash(i + 20)) % 1,
      n = Math.floor(t * 0.9 + hash(i + 20)),
      s = hash(i * 5 + n),
      a = t * (5 + s * 6) + i,
      [x, y] = P([(i % 2 ? 1 : -1) * (0.8 + k * (0.9 + s)), 0.3 + (3 + s * 1.6) * k - 3.8 * k * k, 0.9 + k * 0.6]),
      r = 9 * (0.5 + s * 0.7) * Math.min(1, (1 - k) * 4);
    poly([[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a + 2) * r * 0.7, y + Math.sin(a + 2) * r * 0.7], [x + Math.cos(a + 3.6) * r, y + Math.sin(a + 3.6) * r]], css([GOLD, CLAY, SLATE][i % 3]));
  }
}
/** 맞바람에 옆으로 날리는 눈발 */
function flakes(g, w, h, t) {
  g.fillStyle = "#ffffff";
  const n = Math.round(Math.min(34, (w * h) / 5200)),
    turn = (v, m) => ((v % m) + m) % m;
  for (let i = 0; i < n; i++) {
    const s = 0.9 + hash(i) * 1.6,
      v = 60 + s * 60;
    g.beginPath();
    g.ellipse(turn(hash(i + 80) * w - t * v, w + 40) - 20, turn(hash(i + 40) * h - t * v * 0.35, h + 10) - 5, s * 3.2, s * 0.8, 0.33, 0, 7);
    g.fill();
  }
}
