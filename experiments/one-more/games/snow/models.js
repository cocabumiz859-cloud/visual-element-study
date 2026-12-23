// 낮은 다각형 모형들. 모두 키 1, 바닥 y=0, 앞(카메라 쪽)이 +z 다. 그래서 화면에서는 2·S/D 배만 하면 진짜 비율이 된다.
//
// 칠하는 법: 꼭짓점마다 색(color)과 "상태색을 얼마나 받는가"(aMix)가 있다.
//   aMix=1 → 색 × 상태색(빨강·금색·회청) = 몸통,   aMix=0 → 자기 색 그대로 = 눈 모자, 창문, 바퀴
import * as THREE from "../../vendor/three.module.min.js";

const M4 = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3();
const milli = (v) => Math.round(v * 1000) / 1000; // 겹친 꼭짓점이 같은 자리로 읽히게 1/1000 로 맞춘다
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

// ---- 재료 색
const SNOW = [1, 1, 1],
  INK = [0.13, 0.2, 0.25],
  WOOD = [0.42, 0.31, 0.25],
  GLASS = [0.72, 0.9, 0.97],
  PALE = [0.96, 0.93, 0.86],
  GREY = [0.5, 0.58, 0.63];
const BODY = [1, 1, 1],
  DARK = [0.72, 0.68, 0.72],
  LIGHT = [1.12, 1.12, 1.1],
  DEEP = [0.5, 0.46, 0.5]; // 상태색에 곱해지는 밝기

/** 조각을 모아 하나의 도형으로 굽는다. */
class Kit {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.mix = [];
    this.spin = [];
  }
  /** geo 를 옮겨 붙인다. at=[x,y,z], rot=[x,y,z], size=[x,y,z] 또는 숫자, rough=울퉁불퉁함, tint=(면 가운데)→[색, aMix] */
  put(geo, col, mix, { at = [0, 0, 0], rot = [0, 0, 0], size = 1, rough = 0, spin = 0, seed = 1, tint = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      a = g.attributes.position,
      z = typeof size === "number" ? [size, size, size] : size,
      v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      e1 = new THREE.Vector3(),
      e2 = new THREE.Vector3();
    M4.compose(P.set(...at), Q.setFromEuler(E.set(...rot)), S.set(...z));
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        v[k].fromBufferAttribute(a, i + k);
        if (rough) {
          const x = milli(v[k].x),
            y = milli(v[k].y),
            w = milli(v[k].z);
          v[k].x += (hash(x + seed, y, w) - 0.5) * rough;
          v[k].y += (hash(y, w + seed, x) - 0.5) * rough;
          v[k].z += (hash(w, x, y + seed) - 0.5) * rough;
        }
        v[k].applyMatrix4(M4);
      }
      e1.subVectors(v[1], v[0]);
      e2.subVectors(v[2], v[0]);
      e1.cross(e2);
      if (e1.lengthSq() < 1e-14) continue;
      e1.normalize();
      const [c, m] = tint
        ? tint((v[0].x + v[1].x + v[2].x) / 3, (v[0].y + v[1].y + v[2].y) / 3, (v[0].z + v[1].z + v[2].z) / 3)
        : [col, mix];
      for (let k = 0; k < 3; k++) {
        this.pos.push(v[k].x, v[k].y, v[k].z);
        this.nor.push(e1.x, e1.y, e1.z);
        this.col.push(c[0], c[1], c[2]);
        this.mix.push(m);
        this.spin.push(spin);
      }
    }
    return this;
  }
  box(w, h, d, x, y, z, col, mix, o = {}) {
    return this.put(new THREE.BoxGeometry(w, h, d), col, mix, { at: [x, y, z], ...o });
  }
  cyl(r1, r2, h, n, x, y, z, col, mix, o = {}) {
    return this.put(new THREE.CylinderGeometry(r1, r2, h, n), col, mix, { at: [x, y, z], ...o });
  }
  ball(r, det, x, y, z, col, mix, o = {}) {
    return this.put(new THREE.IcosahedronGeometry(r, det), col, mix, { at: [x, y, z], ...o });
  }
  /** 회전체. pts=[[반지름, 높이], …] */
  lathe(pts, n, col, mix, o = {}) {
    return this.put(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n), col, mix, o);
  }
  /** 맞배지붕(삼각기둥). 용마루가 z 방향 */
  gable(w, h, d, x, y, z, col, mix, o = {}) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(0, h);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    return this.put(g, col, mix, { at: [x, y, z], ...o });
  }
  /** 네모난 단을 층층이 쌓아 잇는다(지붕·빌딩). rings=[[반폭x, 반폭z, 높이, 모서리들림?], …] 아래에서 위로 */
  loft(rings, col, mix, o = {}) {
    const v = [],
      idx = [],
      N = 8,
      ring = ([a, b, y, up = 0]) => {
        for (const [i, j] of [[-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0]])
          v.push(a * i, y + (i && j ? up : 0), b * j);
      };
    rings.forEach(ring);
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < N; i++) {
        const a = r * N + i,
          b = r * N + ((i + 1) % N),
          c = a + N,
          d = b + N;
        idx.push(a, b, d, a, d, c);
      }
    const cap = (o0, flip) => {
      for (let i = 1; i < N - 1; i++) flip ? idx.push(o0, o0 + i + 1, o0 + i) : idx.push(o0, o0 + i, o0 + i + 1);
    };
    cap(0, true);
    cap((rings.length - 1) * N, false);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(idx);
    return this.put(g, col, mix, o);
  }
  /** 눈 모자: 둥근 것 위에 얹는 두툼한 덮개. cover 0..1 = 얼마나 내려오나 */
  cap(r, x, y, z, cover = 0.36, size = [1, 1, 1], o = {}) {
    const g = new THREE.SphereGeometry(r * 1.07, 9, 4, 0, Math.PI * 2, 0, Math.PI * cover),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++)
      if (a.getY(i) < r * 1.07 * Math.cos(Math.PI * cover) + 1e-3) {
        const t = Math.atan2(a.getZ(i), a.getX(i));
        a.setY(i, a.getY(i) - r * (0.05 + 0.1 * Math.sin(t * 3 + (o.turn ?? 0))));
      }
    return this.put(g, SNOW, 0, { at: [x, y, z], size, ...o });
  }
  done(shade = 0.3) {
    const g = new THREE.BufferGeometry(),
      F = THREE.Float32BufferAttribute,
      n = this.mix.length;
    let top = 0;
    for (let i = 0; i < n; i++) top = Math.max(top, this.pos[i * 3 + 1]); // 키를 정확히 1 로
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] /= top;
      const y = this.pos[i * 3 + 1],
        dim = 1 - shade * Math.exp(-Math.max(0, y) * 7); // 바닥 가까이는 그늘
      for (let k = 0; k < 3; k++) this.col[i * 3 + k] *= dim;
    }
    g.setAttribute("position", new F(this.pos, 3));
    g.setAttribute("normal", new F(this.nor, 3));
    g.setAttribute("color", new F(this.col, 3));
    g.setAttribute("aMix", new F(this.mix, 1));
    g.setAttribute("aSpin", new F(this.spin, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.2);
    return g;
  }
}

const PI = Math.PI,
  BUILD = {
    cone(k) {
      // 솔방울: 벌어진 비늘을 층층이
      k.lathe([[0.001, 0], [0.2, 0.04], [0.31, 0.26], [0.29, 0.5], [0.18, 0.74], [0.001, 0.9]], 9, DEEP, 1);
      for (let i = 0; i < 6; i++) {
        const t = i / 5,
          y = 0.12 + t * 0.66,
          r = 0.31 * Math.sin(PI * (0.22 + t * 0.66)) + 0.02,
          n = 8 - Math.floor(t * 3);
        for (let j = 0; j < n; j++) {
          const a = ((j + (i % 2) * 0.5) / n) * PI * 2,
            w = 0.15 - t * 0.045;
          k.cyl(0.012, w, 0.25, 4, Math.sin(a) * r, y, Math.cos(a) * r, i % 2 ? BODY : LIGHT, 1, {
            rot: [0, a, 0],
            size: [1.05, 1, 0.42],
          });
          if (i > 3 || (i > 1 && (i * 5 + j * 3) % 4 === 0))
            k.cyl(0.0, w * 0.8, 0.1, 4, Math.sin(a) * r * 1.06, y - 0.055, Math.cos(a) * r * 1.06, SNOW, 0, {
              rot: [0, a, 0],
              size: [1, 1, 0.55],
            });
        }
      }
      k.cyl(0.02, 0.2, 0.2, 7, 0, 0.9, 0, SNOW, 0, { rough: 0.04 });
    },
    twig(k) {
      // 눈밭에 꽂힌 갈래 나뭇가지. 갈라진 데마다 눈이 얹혀 있다
      k.cyl(0.075, 0.125, 0.6, 6, 0, 0.3, 0, BODY, 1, { rot: [0, 0, 0.05] });
      const arm = (x, y, l, a, z, r) => {
        const c = Math.cos(a),
          n = Math.sin(a);
        k.cyl(r * 0.55, r, l, 6, x + n * l * 0.5, y + c * l * 0.5, z, BODY, 1, { rot: [0, 0, -a] });
        k.cyl(
          r * 0.5, r * 0.8, l * 0.74, 5, x + n * l * 0.5 - c * r * 0.55 * Math.sign(n),
          y + c * l * 0.5 + Math.abs(n) * r * 0.9 + 0.015, z, SNOW, 0, { rot: [0, 0, -a] },
        );
      };
      arm(-0.01, 0.5, 0.52, 0.45, 0, 0.082);
      arm(-0.02, 0.48, 0.46, -0.62, 0.02, 0.076);
      arm(0.12, 0.74, 0.26, 1.1, -0.02, 0.05);
      arm(-0.17, 0.7, 0.28, 0.2, 0.03, 0.05);
      arm(0.02, 0.3, 0.3, 1.1, 0.05, 0.055);
      k.ball(0.1, 1, 0.0, 0.56, 0.03, SNOW, 0, { size: [1.3, 0.75, 1.1] });
      for (const [x, y] of [[0.22, 0.99], [-0.28, 0.87], [0.36, 0.88], [-0.12, 0.98], [0.3, 0.46]])
        k.ball(0.062, 0, x, y - 0.02, 0.02, LIGHT, 1);
      k.ball(0.24, 1, 0, 0.02, 0.02, SNOW, 0, { size: [1.25, 0.5, 1], rough: 0.05 });
    },
    rabbit(k) {
      // 토끼: 귀가 반
      k.ball(0.25, 1, 0, 0.23, -0.05, BODY, 1, { size: [1.05, 0.95, 1.15] });
      k.ball(0.2, 1, 0, 0.5, 0.08, BODY, 1, { size: [1.1, 0.95, 1] });
      k.ball(0.15, 1, 0, 0.2, 0.13, SNOW, 0, { size: [1, 1.05, 0.8] });
      k.ball(0.1, 1, 0, 0.46, 0.22, SNOW, 0, { size: [1.2, 0.8, 0.8] });
      for (const s of [-1, 1]) {
        k.cyl(0.035, 0.07, 0.36, 6, s * 0.105, 0.8, 0.02, BODY, 1, { rot: [-0.06, 0, -s * 0.2], size: [1.25, 1, 0.75] });
        k.ball(0.052, 0, s * 0.14, 0.965, 0.01, BODY, 1);
        k.box(0.055, 0.25, 0.02, s * 0.108, 0.8, 0.072, [1, 0.78, 0.76], 0, { rot: [-0.06, 0, -s * 0.2] });
        k.ball(0.034, 1, s * 0.115, 0.53, 0.252, INK, 0);
        k.ball(0.09, 1, s * 0.16, 0.055, 0.12, LIGHT, 1, { size: [0.9, 0.65, 1.5] });
      }
      k.ball(0.022, 0, 0, 0.49, 0.302, [0.95, 0.45, 0.45], 0);
      k.ball(0.1, 1, 0, 0.26, -0.33, SNOW, 0);
    },
    snowman(k) {
      // 눈사람: 두 덩이, 양동이 모자, 목도리
      k.ball(0.37, 2, 0, 0.33, 0, BODY, 1, { rough: 0.02 });
      k.ball(0.255, 2, 0, 0.75, 0.01, BODY, 1, { rough: 0.015 });
      k.cap(0.37, 0, 0.33, 0, 0.3);
      k.cyl(0.24, 0.26, 0.09, 10, 0, 0.575, 0.01, INK, 0);
      k.box(0.09, 0.22, 0.04, 0.13, 0.46, 0.27, INK, 0, { rot: [-0.35, 0, 0.18] });
      k.cyl(0.13, 0.17, 0.2, 9, 0.03, 1.02, -0.01, INK, 0, { rot: [0, 0, -0.12] });
      k.cyl(0.235, 0.235, 0.035, 11, 0.02, 0.93, -0.01, INK, 0, { rot: [0, 0, -0.12] });
      k.cap(0.125, 0.045, 1.09, -0.01, 0.42, [1, 0.6, 1]);
      k.cyl(0, 0.045, 0.2, 6, 0, 0.74, 0.34, [1, 0.55, 0.15], 0, { rot: [PI / 2, 0, 0] });
      for (const s of [-1, 1]) {
        k.ball(0.033, 0, s * 0.095, 0.82, 0.225, INK, 0);
        k.cyl(0.014, 0.022, 0.36, 5, s * 0.46, 0.56, 0.02, WOOD, 0, { rot: [0, 0, -s * 1.05] });
      }
      for (const y of [0.27, 0.41]) k.ball(0.032, 0, 0, y, 0.365, INK, 0);
    },
    jar(k) {
      // 장독: 배가 부르고, 넓은 전에 뚜껑, 그 위에 눈이 소복
      k.lathe(
        [[0.001, 0], [0.25, 0], [0.38, 0.16], [0.475, 0.4], [0.455, 0.58], [0.35, 0.7], [0.29, 0.735]], 12, BODY, 1,
        { tint: (x, y) => [y > 0.43 && y < 0.53 ? DARK : BODY, 1] },
      );
      k.lathe([[0.29, 0.73], [0.42, 0.75], [0.43, 0.79], [0.35, 0.83], [0.001, 0.86]], 12, DARK, 1);
      k.ball(0.33, 1, 0, 0.845, 0, SNOW, 0, { size: [1, 0.44, 1], rough: 0.05 });
      k.box(0.05, 0.2, 0.02, -0.235, 0.36, 0.385, [1.6, 1.6, 1.6], 1, { rot: [0.35, -0.55, 0] });
    },
    cart(k) {
      // 리어카: 큰 바퀴 둘, 짐 더미
      k.box(0.86, 0.26, 0.62, 0, 0.46, 0, BODY, 1);
      k.box(0.9, 0.05, 0.66, 0, 0.58, 0, DARK, 1);
      k.box(0.74, 0.02, 0.5, 0, 0.62, 0, DEEP, 1);
      for (const s of [-1, 1]) {
        k.cyl(0.3, 0.3, 0.09, 12, s * 0.52, 0.3, 0.02, INK, 0, { rot: [0, 0, PI / 2] });
        k.cyl(0.2, 0.2, 0.1, 10, s * 0.52, 0.3, 0.02, LIGHT, 1, { rot: [0, 0, PI / 2] });
        k.cyl(0.06, 0.06, 0.13, 6, s * 0.52, 0.3, 0.02, INK, 0, { rot: [0, 0, PI / 2] });
        k.cyl(0.025, 0.025, 0.6, 5, s * 0.3, 0.5, 0.5, GREY, 0, { rot: [1.28, 0, 0] });
      }
      k.cyl(0.025, 0.025, 0.62, 5, 0, 0.585, 0.78, GREY, 0, { rot: [0, 0, PI / 2] });
      k.box(0.36, 0.28, 0.36, -0.2, 0.75, -0.04, PALE, 0, { rot: [0, 0.2, 0] });
      k.box(0.3, 0.2, 0.34, 0.2, 0.71, 0.02, [0.8, 0.68, 0.52], 0, { rot: [0, -0.15, 0] });
      k.box(0.39, 0.09, 0.39, -0.2, 0.93, -0.04, SNOW, 0, { rot: [0, 0.2, 0], rough: 0.04 });
      k.box(0.33, 0.08, 0.37, 0.2, 0.84, 0.02, SNOW, 0, { rot: [0, -0.15, 0], rough: 0.04 });
    },
    pine(k) {
      // 소나무: 층마다 눈
      k.cyl(0.06, 0.085, 0.22, 6, 0, 0.1, 0, WOOD, 0);
      for (const [r, y, h] of [[0.42, 0.29, 0.36], [0.34, 0.5, 0.34], [0.255, 0.69, 0.3], [0.165, 0.86, 0.26]]) {
        k.cyl(0.03, r, h, 8, 0, y, 0, BODY, 1, { rot: [0, y * 5, 0], rough: 0.03 });
        k.cyl(0.0, r * 0.7, h * 0.62, 8, 0, y + h * 0.235, 0, SNOW, 0, { rot: [0, y * 5 + 0.35, 0], rough: 0.045 });
      }
    },
    hut(k) {
      // 초가집: 버섯처럼 둥글고 두툼한 이엉, 새끼줄로 묶은 자국
      k.loft([[0.5, 0.42, 0], [0.5, 0.42, 0.46]], PALE, 0);
      k.loft([[0.53, 0.45, 0], [0.53, 0.45, 0.09]], GREY, 0);
      const thatch = [
        [0.44, 0.35], [0.56, 0.33], [0.6, 0.38], [0.595, 0.46], [0.565, 0.55], [0.51, 0.64], [0.43, 0.73], [0.33, 0.8],
        [0.2, 0.855], [0.001, 0.88],
      ];
      k.lathe(thatch, 14, BODY, 1, {
        size: [1.14, 1, 0.98],
        rough: 0.012,
        tint: (x, y) => [y < 0.375 ? DEEP : y < 0.446 ? DARK : y > 0.56 && y < 0.625 ? DARK : BODY, 1],
      });
      k.lathe(
        [[0.4, 0.735], [0.35, 0.83], [0.23, 0.92], [0.11, 0.985], [0.001, 1]], 11, SNOW, 0,
        { size: [1.12, 1, 0.98], rough: 0.05 },
      );
      for (const [x, y, z, r] of [[-0.5, 0.56, 0.24, 0.09], [0.26, 0.61, 0.43, 0.1], [0.58, 0.52, 0.02, 0.08]])
        k.ball(r, 1, x, y, z, SNOW, 0, { size: [1.35, 0.6, 1], rough: 0.03 }); // 지붕에서 미끄러지다 만 눈
      k.box(0.2, 0.3, 0.03, -0.08, 0.2, 0.425, BODY, 1);
      k.box(0.02, 0.3, 0.035, -0.08, 0.2, 0.428, INK, 0);
      k.box(0.16, 0.13, 0.03, 0.27, 0.25, 0.425, BODY, 1);
      for (const x of [-0.5, -0.22, 0.14, 0.5]) k.box(0.045, 0.4, 0.045, x, 0.2, 0.42, WOOD, 0);
      k.cyl(0.05, 0.06, 0.34, 6, 0.44, 0.74, -0.22, GREY, 0);
      k.cyl(0.03, 0.065, 0.05, 6, 0.44, 0.92, -0.22, SNOW, 0);
    },
    bus(k) {
      // 버스: 짧고 통통하게
      const w = 0.36,
        L = 0.62;
      k.loft(
        [[w * 0.96, L, 0.13], [w, L * 1.02, 0.2], [w, L * 1.02, 0.55], [w * 0.95, L * 0.98, 0.86], [w * 0.8, L * 0.9, 0.92]],
        BODY, 1,
      );
      k.box(w * 1.72, 0.27, 0.02, 0, 0.67, L * 1.0, GLASS, 0, { rot: [-0.1, 0, 0] });
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++)
          k.box(0.02, 0.22, 0.225, s * w * 0.985, 0.68, -0.42 + i * 0.27, GLASS, 0, { rot: [0, 0, s * 0.05] });
      k.box(w * 2.03, 0.05, L * 2.06, 0, 0.47, 0, LIGHT, 1);
      k.box(w * 2.02, 0.08, L * 2.07, 0, 0.17, 0, INK, 0);
      k.box(0.34, 0.07, 0.03, 0, 0.87, L * 0.96, INK, 0);
      for (const s of [-1, 1]) {
        k.cyl(0.055, 0.055, 0.04, 8, s * 0.24, 0.33, L * 1.03, [1, 0.97, 0.8], 0, { rot: [PI / 2, 0, 0] });
        for (const z of [-0.38, 0.38]) {
          k.cyl(0.135, 0.135, 0.09, 10, s * w * 0.93, 0.135, z, INK, 0, { rot: [0, 0, PI / 2] });
          k.cyl(0.065, 0.065, 0.1, 7, s * w * 0.94, 0.135, z, GREY, 0, { rot: [0, 0, PI / 2] });
        }
      }
      k.loft([[w * 0.88, L * 0.93, 0.885], [w * 0.92, L * 0.96, 0.93], [w * 0.8, L * 0.86, 1]], SNOW, 0, { rough: 0.04 });
    },
    giwa(k) {
      // 기와집: 처마 끝이 들린 팔작지붕
      k.loft([[0.74, 0.54, 0], [0.72, 0.52, 0.09]], GREY, 0);
      k.loft([[0.56, 0.38, 0.09], [0.56, 0.38, 0.5]], PALE, 0);
      for (const x of [-0.56, -0.19, 0.19, 0.56]) k.cyl(0.035, 0.035, 0.42, 6, x, 0.29, 0.38, WOOD, 0);
      k.box(1.18, 0.05, 0.05, 0, 0.47, 0.385, WOOD, 0);
      for (const x of [-0.375, 0, 0.375]) {
        k.box(0.27, 0.3, 0.02, x, 0.26, 0.385, BODY, 1);
        k.box(0.27, 0.02, 0.03, x, 0.27, 0.388, INK, 0);
        k.box(0.02, 0.3, 0.03, x, 0.26, 0.388, INK, 0);
      }
      k.loft(
        [
          [0.68, 0.52, 0.45, 0.06], [0.82, 0.66, 0.48, 0.12], [0.8, 0.64, 0.54, 0.12], [0.58, 0.38, 0.72, 0.01],
          [0.48, 0.15, 0.86], [0.46, 0.05, 0.9],
        ],
        BODY,
        1,
        { tint: (x, y) => [y < 0.52 ? DEEP : BODY, 1] },
      );
      for (let i = -4; i <= 4; i++)
        k.box(0.022, 0.03, 0.36, i * 0.135, 0.66 - Math.abs(i) * 0.002, 0.5, DARK, 1, { rot: [0.58, 0, 0] }); // 기왓골
      k.box(1.0, 0.07, 0.09, 0, 0.9, 0, DEEP, 1);
      for (const s of [-1, 1]) k.box(0.09, 0.11, 0.11, s * 0.5, 0.94, 0, DEEP, 1);
      k.box(0.84, 0.05, 0.13, 0, 0.955, 0, SNOW, 0, { rough: 0.03 });
      k.loft([[0.54, 0.31, 0.775, 0], [0.5, 0.22, 0.85], [0.44, 0.08, 0.93]], SNOW, 0, { rough: 0.05 });
      for (const [x, z, r] of [[-0.6, 0.48, 0.1], [0.42, 0.52, 0.12], [0.68, 0.3, 0.08]])
        k.ball(r, 1, x, 0.6, z, SNOW, 0, { size: [1.4, 0.45, 1], rough: 0.03 });
    },
    chapel(k) {
      // 예배당: 뾰족탑 하나
      k.box(0.52, 0.34, 0.66, 0, 0.17, -0.12, BODY, 1);
      k.gable(0.62, 0.26, 0.72, 0, 0.33, -0.12, DARK, 1);
      k.gable(0.56, 0.24, 0.7, 0, 0.395, -0.12, SNOW, 0);
      k.box(0.25, 0.58, 0.25, 0, 0.29, 0.26, BODY, 1);
      k.box(0.29, 0.035, 0.29, 0, 0.58, 0.26, LIGHT, 1);
      k.cyl(0.0, 0.2, 0.32, 4, 0, 0.75, 0.26, DARK, 1, { rot: [0, PI / 4, 0] });
      k.cyl(0.0, 0.135, 0.24, 4, 0, 0.8, 0.26, SNOW, 0, { rot: [0, PI / 4, 0] });
      k.box(0.022, 0.13, 0.022, 0, 0.95, 0.26, INK, 0);
      k.box(0.085, 0.022, 0.022, 0, 0.965, 0.26, INK, 0);
      k.box(0.12, 0.2, 0.02, 0, 0.1, 0.388, WOOD, 0);
      k.cyl(0.045, 0.045, 0.02, 9, 0, 0.45, 0.39, GLASS, 0, { rot: [PI / 2, 0, 0] });
      for (const s of [-1, 1]) {
        for (const z of [-0.34, -0.1]) k.box(0.02, 0.17, 0.09, s * 0.262, 0.2, z, GLASS, 0);
        k.ball(0.1, 1, s * 0.28, 0.0, 0.24, SNOW, 0, { size: [1.3, 0.6, 1] });
      }
    },
    flat(k) {
      // 아파트: 층층이 베란다
      const w = 0.44,
        d = 0.25,
        n = 7;
      k.box(w * 2, 0.9, d * 2, 0, 0.45, 0, BODY, 1);
      k.box(0.16, 0.95, 0.06, 0, 0.475, d + 0.02, LIGHT, 1);
      for (let i = 0; i < n; i++) {
        const y = 0.09 + i * 0.12;
        for (const x of [-0.31, -0.155, 0.155, 0.31])
          k.box(0.115, 0.066, 0.02, x, y + 0.012, d + 0.004, (i * 3 + Math.round(x * 7)) % 4 === 0 ? [1, 0.95, 0.74] : GLASS, 0);
        k.box(w * 0.78, 0.022, 0.06, -0.235, y - 0.035, d + 0.02, DARK, 1);
        k.box(w * 0.78, 0.022, 0.06, 0.235, y - 0.035, d + 0.02, DARK, 1);
        k.box(0.08, 0.05, 0.015, 0, y + 0.02, d + 0.055, GLASS, 0);
        for (const s of [-1, 1]) k.box(0.015, 0.05, 0.12, s * (w + 0.003), y + 0.015, 0.05, GLASS, 0);
      }
      k.box(w * 2 + 0.05, 0.06, d * 2 + 0.05, 0, 0.91, 0, SNOW, 0, { rough: 0.03 });
      k.box(0.2, 0.09, 0.16, -0.18, 0.955, -0.04, DARK, 1);
      k.box(0.22, 0.03, 0.18, -0.18, 1.0, -0.04, SNOW, 0);
      k.cyl(0.055, 0.055, 0.07, 8, 0.2, 0.96, -0.04, GREY, 0);
    },
    tower(k) {
      // 고층 빌딩: 단이 지며 좁아진다
      const part = (w, d, y0, h) => {
        k.box(w * 2, h, d * 2, 0, y0 + h / 2, 0, BODY, 1);
        const n = Math.round(h / 0.052);
        for (let i = 0; i < n; i++) {
          const y = y0 + (i + 0.55) * (h / n);
          k.box(w * 1.66, 0.02, 0.014, 0, y, d + 0.004, GLASS, 0);
          k.box(0.014, 0.02, d * 1.6, w + 0.004, y, 0, GLASS, 0);
          k.box(0.014, 0.02, d * 1.6, -w - 0.004, y, 0, GLASS, 0);
        }
        for (const x of [-w, w, 0]) k.box(0.03, h, 0.03, x, y0 + h / 2, d + 0.004, LIGHT, 1);
        k.box(w * 2 + 0.03, 0.022, d * 2 + 0.03, 0, y0 + h + 0.008, 0, SNOW, 0, { rough: 0.015 });
      };
      part(0.3, 0.27, 0, 0.36);
      part(0.24, 0.21, 0.36, 0.27);
      part(0.17, 0.15, 0.63, 0.18);
      k.cyl(0.05, 0.1, 0.07, 6, 0, 0.855, 0, DARK, 1);
      k.cyl(0.008, 0.018, 0.13, 5, 0, 0.94, 0, INK, 0);
      k.ball(0.016, 0, 0, 1.0, 0, LIGHT, 1);
    },
    spire(k) {
      // 전망탑: 가는 기둥, 도톰한 전망대
      k.lathe([[0.3, 0], [0.31, 0.05], [0.2, 0.1], [0.1, 0.15], [0.068, 0.3], [0.058, 0.54]], 9, BODY, 1);
      k.cyl(0.3, 0.3, 0.035, 10, 0, 0.065, 0, SNOW, 0, { rough: 0.02 });
      k.lathe([[0.058, 0.52], [0.2, 0.575], [0.235, 0.61], [0.235, 0.66], [0.19, 0.7], [0.1, 0.73], [0.05, 0.76]], 11, BODY, 1);
      k.cyl(0.242, 0.238, 0.034, 11, 0, 0.634, 0, GLASS, 0);
      k.cyl(0.09, 0.2, 0.045, 11, 0, 0.715, 0, SNOW, 0, { rough: 0.015 });
      k.cyl(0.03, 0.045, 0.1, 7, 0, 0.8, 0, SNOW, 0);
      k.cyl(0.018, 0.03, 0.08, 6, 0, 0.87, 0, BODY, 1);
      k.cyl(0.006, 0.014, 0.1, 5, 0, 0.95, 0, INK, 0);
      for (let i = 0; i < 4; i++)
        k.box(0.02, 0.36, 0.02, Math.cos((i * PI) / 2 + 0.6) * 0.085, 0.32, Math.sin((i * PI) / 2 + 0.6) * 0.085, LIGHT, 1);
    },
    wheel(k) {
      // 대관람차: 바퀴는 셰이더가 돌린다(aSpin)
      const cy = 0.54,
        R = 0.42;
      for (const z of [-0.075, 0.075]) k.put(new THREE.TorusGeometry(R, 0.026, 5, 22), BODY, 1, { at: [0, cy, z], spin: 1 });
      k.put(new THREE.TorusGeometry(R * 0.55, 0.012, 4, 16), LIGHT, 1, { at: [0, cy, 0], spin: 1 });
      for (let i = 0; i < 6; i++) k.box(0.018, R * 2, 0.03, 0, cy, 0, LIGHT, 1, { rot: [0, 0, (i * PI) / 6], spin: 1 });
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        k.box(0.085, 0.085, 0.13, Math.cos(a) * R, cy + Math.sin(a) * R, 0, i % 2 ? BODY : PALE, i % 2, { spin: 1 });
        k.box(0.09, 0.03, 0.135, Math.cos(a) * R, cy + Math.sin(a) * R + 0.05, 0, SNOW, 0, { spin: 1 });
      }
      k.cyl(0.06, 0.06, 0.24, 8, 0, cy, 0, DARK, 1, { rot: [PI / 2, 0, 0] });
      for (const s of [-1, 1])
        for (const z of [-0.13, 0.13]) k.cyl(0.02, 0.03, 0.6, 5, s * 0.14, 0.27, z, GREY, 0, { rot: [0, 0, s * 0.48] });
      k.box(0.66, 0.05, 0.4, 0, 0.025, 0, BODY, 1);
      k.box(0.6, 0.03, 0.36, 0, 0.06, 0, SNOW, 0);
    },
    peak(k) {
      // 산봉우리: 큰 봉 하나, 어깨 둘. 위쪽 면은 눈
      const m = (r, h, x, z, n, sd) =>
        k.lathe(
          [[r, 0], [r * 0.78, h * 0.24], [r * 0.52, h * 0.5], [r * 0.3, h * 0.74], [r * 0.12, h * 0.92], [0.001, h]],
          n,
          BODY,
          1,
          {
            at: [x, 0, z],
            rough: 0.1,
            seed: sd,
            tint: (px, y) => {
              const t = y / h + (hash(px, y, sd) - 0.5) * 0.22;
              return t > 0.66 ? [SNOW, 0] : [t < 0.26 ? DARK : BODY, 1];
            },
          },
        );
      m(0.58, 1, 0, -0.05, 9, 1);
      m(0.38, 0.6, -0.36, 0.14, 8, 5);
      m(0.34, 0.48, 0.38, 0.16, 7, 9);
    },
    crag(k) {
      // 바위산: 깎아지른 기둥들
      for (const [x, z, r, h, sd] of [
        [0, 0, 0.24, 0.96, 1], [-0.27, 0.06, 0.18, 0.7, 2], [0.27, 0.02, 0.19, 0.8, 3], [0.1, 0.24, 0.17, 0.5, 4],
        [-0.13, 0.26, 0.15, 0.4, 5], [0.4, 0.2, 0.13, 0.36, 6], [-0.42, 0.18, 0.12, 0.33, 7],
      ]) {
        k.cyl(r * 0.62, r * 1.12, h, 6, x, h / 2, z, sd % 2 ? BODY : DARK, 1, { rough: 0.08, seed: sd, rot: [0, sd, 0] });
        k.cyl(r * 0.3, r * 0.74, 0.08, 6, x, h + 0.02, z, SNOW, 0, { rough: 0.04, seed: sd, rot: [0, sd, 0] });
      }
      k.ball(0.5, 1, 0, 0.0, 0.08, SNOW, 0, { size: [1.05, 0.2, 0.85], rough: 0.08 });
    },
    volcano(k) {
      // 화산: 뚫린 꼭대기와 연기
      k.lathe(
        [[0.72, 0], [0.5, 0.2], [0.34, 0.42], [0.23, 0.6], [0.17, 0.62], [0.1, 0.5], [0.001, 0.48]], 10, BODY, 1,
        { rough: 0.05 },
      );
      k.lathe([[0.4, 0.4], [0.27, 0.585], [0.2, 0.645], [0.15, 0.6]], 10, SNOW, 0, { rough: 0.05 });
      k.cyl(0.14, 0.12, 0.02, 8, 0, 0.545, 0, [1, 0.5, 0.2], 0);
      for (const [x, y, r] of [[0.02, 0.7, 0.1], [0.1, 0.8, 0.13], [0, 0.89, 0.11], [0.15, 0.94, 0.08]])
        k.ball(r, 1, x, y, 0, [0.84, 0.9, 0.93], 0, { rough: 0.02 });
    },
    rock(k) {
      // 소행성: 얽고 울퉁불퉁
      const pit = [
        [-0.45, 0.2, 0.3], [0.5, -0.15, 0.24], [0.1, 0.75, 0.2], [-0.95, -0.1, 0.2], [1.0, 0.45, 0.24], [0.05, -0.35, 0.2],
      ].map(([a, b, r]) => [
        Math.sin(a) * Math.cos(b) * 0.48, 0.5 + Math.sin(b) * 0.48, Math.cos(a) * Math.cos(b) * 0.48, r * 0.5,
      ]);
      k.ball(0.47, 3, 0, 0.48, 0, BODY, 1, {
        size: [1.06, 0.94, 1],
        rough: 0.07,
        seed: 4,
        tint: (x, y, z) => {
          let c = BODY,
            m = 1;
          for (const [a, b, d, r] of pit) {
            const q = Math.hypot(x - a, y - b, z - d) / r;
            if (q < 0.75) c = DEEP;
            else if (q < 1.15) c = LIGHT;
          }
          if (y > 0.8 + hash(x, y, z) * 0.1) {
            c = SNOW;
            m = 0;
          }
          return [c, m];
        },
      });
    },
    comet(k) {
      // 혜성: 얼음 머리와 뒤로 솟는 꼬리
      k.ball(0.3, 2, 0, 0.3, 0.16, BODY, 1, { rough: 0.06 });
      k.cap(0.3, 0, 0.31, 0.16, 0.3);
      for (const [x, y, z, r, l, a] of [
        [0, 0.58, -0.12, 0.24, 0.84, 0.62],
        [-0.2, 0.5, -0.06, 0.13, 0.62, 0.68],
        [0.2, 0.52, -0.08, 0.14, 0.68, 0.66],
      ])
        k.cyl(0.0, r, l, 7, x, y, z, x ? GLASS : LIGHT, x ? 0 : 1, { rot: [-a, 0, 0] });
    },
    moon(k) {
      // 달: 둥근 얼룩
      const sea = [
        [-0.5, 0.35, 0.34], [0.35, 0.05, 0.25], [0.05, 0.72, 0.2], [-0.15, -0.3, 0.26], [0.75, 0.5, 0.2], [-0.95, -0.1, 0.2],
        [0.5, -0.5, 0.16],
      ].map(([a, b, r]) => [Math.sin(a) * Math.cos(b) * 0.5, 0.5 + Math.sin(b) * 0.5, Math.cos(a) * Math.cos(b) * 0.5, r * 0.5]);
      k.ball(0.5, 5, 0, 0.5, 0, BODY, 1, {
        tint: (x, y, z) => {
          for (const [a, b, d, r] of sea) if (Math.hypot(x - a, y - b, z - d) < r) return [DARK, 1];
          return y > 0.86 + Math.sin(Math.atan2(z, x) * 4) * 0.035 ? [SNOW, 0] : [BODY, 1];
        },
      });
    },
    ring(k) {
      // 고리 두른 행성
      k.ball(0.42, 4, 0, 0.46, 0, BODY, 1, {
        tint: (x, y, z) =>
          y > 0.77 + Math.sin(Math.atan2(z, x) * 3) * 0.03
            ? [SNOW, 0]
            : [y > 0.48 && y < 0.58 ? DARK : y > 0.22 && y < 0.3 ? DARK : BODY, 1],
      });
      for (const [r, w, c, m] of [[0.6, 0.075, LIGHT, 1], [0.73, 0.035, [0.82, 0.93, 0.98], 0]]) {
        const g = new THREE.RingGeometry(r - w, r + w, 28);
        k.put(g, c, m, { at: [0, 0.46, 0], rot: [-PI / 2 + 0.32, 0.22, 0] });
        k.put(g, c, m, { at: [0, 0.455, 0], rot: [PI / 2 + 0.32, -0.22, 0] });
      }
    },
    planet(k) {
      // 줄무늬 행성
      k.ball(0.5, 5, 0, 0.5, 0, BODY, 1, {
        tint: (x, y, z) => {
          const a = Math.atan2(z, x),
            w = y + Math.sin(a * 5) * 0.012;
          if (w > 0.87) return [SNOW, 0];
          if (Math.hypot((x - 0.17) * 0.75, (y - 0.36) * 1.25, z - 0.45) < 0.09) return [SNOW, 0];
          return [
            w > 0.66 && w < 0.74 ? DARK : w > 0.5 && w < 0.57 ? LIGHT : w > 0.29 && w < 0.42 ? DARK : w < 0.16 ? DEEP : BODY,
            1,
          ];
        },
      });
    },
    sun(k) {
      // 별: 햇살이 삐죽삐죽
      k.ball(0.33, 2, 0, 0.5, 0, BODY, 1);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * PI * 2,
          l = i % 2 ? 0.2 : 0.13;
        k.cyl(0, 0.085, l, 4, Math.sin(a) * (0.3 + l / 2), 0.5 + Math.cos(a) * (0.3 + l / 2), 0, LIGHT, 1, { rot: [0, 0, -a] });
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * PI * 2 + 0.5;
        k.cyl(0, 0.08, 0.17, 4, Math.sin(a) * 0.24, 0.5 + Math.cos(a) * 0.24, 0.28, LIGHT, 1, {
          rot: [0.9 * Math.cos(a), 0, -0.9 * Math.sin(a)].map((v, j) => (j === 0 ? PI / 2 - 0.7 * Math.cos(a) : v)),
        });
      }
      k.cap(0.33, 0, 0.52, 0, 0.25);
    },
  };

/** 이름표(kinds.js 의 id)에 맞는 모형 하나 */
export function model(id) {
  const k = new Kit();
  BUILD[id](k);
  return k.done();
}

/** 눈덩이: 꾹꾹 눌러 뭉친 눈. 구르는 것이 보이도록 울퉁불퉁하고 손바닥 자국이 몇 군데 움푹하다. 오래 걸려서 쉬엄쉬엄 만든다. */
export function* ballGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 9),
    a = g.attributes.position,
    n = a.count,
    col = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    v = new THREE.Vector3(),
    c = new THREE.Vector3();
  const palms = [
    [0.6, 0.45, 0.66, 0.42], [-0.72, 0.15, 0.68, 0.36], [0.2, -0.9, 0.4, 0.4], [-0.45, 0.8, -0.35, 0.4],
    [0.8, -0.2, -0.56, 0.42], [-0.25, -0.35, -0.9, 0.4], [-0.85, -0.5, 0.15, 0.32], [0.3, 0.6, -0.74, 0.34],
  ].map(([x, y, z, r]) => [new THREE.Vector3(x, y, z).normalize(), r]);
  /** 표면의 높낮이: 큰 굴곡 + 잔 굴곡 - 손바닥 자국 */
  const relief = (p) => {
    let h = 0;
    for (const [f, w, s] of [[2.1, 0.034, 1], [4.6, 0.02, 5], [10.5, 0.008, 9]])
      h +=
        (Math.sin(p.x * f + s) * Math.sin(p.y * f * 1.1 + s * 2) +
          Math.sin(p.z * f * 0.9 + s * 3) * Math.cos(p.x * f * 1.2 - s)) *
        w;
    for (const [d, r] of palms) {
      const k = 1 - p.distanceTo(d) / r;
      if (k > 0) h -= 0.075 * k * k * (3 - 2 * k);
    }
    return h;
  };
  for (let i = 0; i < n; i++) {
    if (i % 1500 === 0) yield;
    v.fromBufferAttribute(a, i).normalize();
    v.multiplyScalar(1 + relief(v));
    a.setXYZ(i, v.x, v.y, v.z);
  }
  const e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3(),
    p0 = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    if (i % 1500 === 0) yield;
    p0.fromBufferAttribute(a, i);
    e1.fromBufferAttribute(a, i + 1).sub(p0);
    e2.fromBufferAttribute(a, i + 2).sub(p0);
    e1.cross(e2).normalize();
    c.copy(p0);
    for (let k = 1; k < 3; k++) c.add(v.fromBufferAttribute(a, i + k));
    c.normalize();
    const deep = Math.min(0, relief(c)),
      shade = [1 + deep * 2.6, 1 + deep * 1.5, 1 + deep * 0.9]; // 움푹한 데는 푸르스름하게
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(a, i + k)
        .normalize()
        .lerp(e1, 0.62)
        .normalize();
      nor.set([v.x, v.y, v.z], (i + k) * 3);
      col.set(shade, (i + k) * 3);
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("aSpin", new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

/** 파편 하나. 토막(모서리가 삐뚤게 부러져, 길게 늘이면 널빤지가 되고 누르면 판때기가 된다) 또는 lump = 눈사람이 깨진 둥근 덩어리 */
export function chunkGeometry(lump) {
  const k = new Kit();
  if (lump) k.put(new THREE.IcosahedronGeometry(0.5, 1), BODY, 1, { rough: 0.16, size: [1, 0.86, 0.94], seed: 3 });
  else k.put(new THREE.BoxGeometry(0.84, 0.84, 0.84), BODY, 1, { rough: 0.3, seed: 3 });
  const g = k.done(0);
  g.translate(0, -0.5, 0);
  return g;
}

/** 길가의 눈 더미: 큰 덩이에 작은 덩이 셋이 기댔다 */
export function moundGeometry() {
  const k = new Kit(),
    lump = (r, x, z, h, seed) =>
      k.put(new THREE.IcosahedronGeometry(r, 2), SNOW, 0, { at: [x, 0, z], size: [1, h, 0.9], rough: 0.13 * r, seed });
  lump(0.8, 0, 0, 0.62, 1);
  lump(0.5, 0.72, 0.22, 0.6, 2);
  lump(0.42, -0.72, 0.3, 0.5, 3);
  lump(0.3, 0.25, 0.68, 0.55, 4);
  const g = k.done(0.12),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * 0.62, Math.max(-0.05, a.getY(i)) * 0.62, a.getZ(i) * 0.62);
  return g;
}

/** 먼 산줄기. 해 쪽 면과 그늘 면으로 접힌 봉우리를 멀리 있는 것부터 겹쳐 세운다. aTone: ~1 산 몸통, 1.3 그늘진 눈, 2 볕 든 눈 */
export function ridgeGeometry(seed, w, h, n) {
  const v = [],
    c = [],
    tri = (a, b, d, t) => {
      v.push(...a, 0, ...b, 0, ...d, 0);
      c.push(t, t, t);
    };
  let r = seed * 17.3;
  const rnd = () => {
      r += 1.7;
      return hash(r, seed, 3.1);
    },
    list = [];
  for (let i = 0; i < n; i++)
    list.push([
      -w / 2 + ((i + 0.5) / n) * w + (rnd() - 0.5) * (w / n) * 0.9,
      h * (0.42 + 0.58 * rnd() ** 1.4),
      0.75 + rnd() * 0.5,
    ]);
  list.sort((a, b) => b[1] - a[1]);
  for (const [x, y, f] of list) {
    const half = y * 1.05 * f,
      fold = x + (rnd() - 0.25) * half * 0.5,
      s = 0.3 + rnd() * 0.12,
      at = (k, X) => [x + (X - x) * k, y - (y + 2) * k]; // fold = 앞 능선이 땅에 닿는 자리
    tri([x, y], [x - half, -2], [fold, -2], 0.99 + rnd() * 0.05);
    tri([x, y], [fold, -2], [x + half, -2], 0.86 + rnd() * 0.05);
    const L = at(s, x - half),
      M = at(s * 1.35, fold),
      Q = at(s * 0.8, x + half),
      l2 = at(s * 0.62, x - half * 0.45),
      q2 = at(s * 0.55, x + half * 0.5);
    tri([x, y], L, l2, 2);
    tri([x, y], l2, M, 2);
    tri([x, y], M, q2, 1.3);
    tri([x, y], q2, Q, 1.3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute("aTone", new THREE.Float32BufferAttribute(c, 1));
  return g;
}
