// 3차원 무대. 매 프레임 "무엇이 어디에 얼마나 크게 있는지"만 받아 그린다. 규칙도 소리도 모른다.
// 좌표: x 오른쪽, y 위, 앞으로 굴러가는 쪽이 -z. 물체 자리는 sim 의 z 를 그대로 뒤집어 쓴다(world z = -sim z).
import * as THREE from "../../vendor/three.module.min.js";
import { clamp, R } from "../../core/kit.js";
import * as MT from "./materials.js";
import { part } from "./bake.js";
import { KINDS } from "./kinds.js";

const PER_KIND = 72,
  BANKS = 90,
  CHUNKS = 260,
  PUFFS = 640,
  FLAKES = 150; // 한 번에 그리는 최대 개수
const TRAIL = 64,
  TRAIL_STEP = 0.22; // 자국의 마디 수와 마디 사이
const GRAIN = 15; // 눈결 한 장이 덮는 크기(공 지름의 배수)
const GRAVITY = 26;
const SPIKES = 13; // 충격 별의 뿔 수
const SWEEP = 0.5, // 새 단계의 땅이 안개 속까지 번지는 초
  SWEEP_R = 84;
// 그리는 순서: 하늘 → 산 → 땅 → 자국 → 그림자 → 고리 → 공 → 물체 → 별 → 눈가루
const ORDER = { sky: 0, ridge: 1, ground: 3, trail: 5, shade: 6, ring: 7, ball: 9, prop: 10, star: 11, puff: 20, flake: 21 };
const RIDGES = [{ part: "farRidge", haze: 0.46, far: 170 }, { part: "nearRidge", haze: 0.18, far: 128 }];

const m4 = new THREE.Matrix4(),
  q4 = new THREE.Quaternion(),
  v3 = new THREE.Vector3(),
  s3 = new THREE.Vector3(),
  e3 = new THREE.Euler(0, 0, 0, "YXZ"); // 제 몸을 먼저 기울이고 나서 돌아선다
const dynamic = (n, size) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
/** 앞에서부터 n 개만 다시 올린다 */
const upload = (attr, n) => {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, n * attr.itemSize);
  attr.needsUpdate = true;
};

/** 들쭉날쭉한 별 한 장 */
function starGeometry() {
  const at = [],
    r = [];
  for (let i = 0; i < SPIKES; i++) {
    const a = (k) => ((i + k) / SPIKES) * Math.PI * 2,
      tip = 0.72 + ((i * 7) % 5) * 0.12,
      low = 0.4 + ((i * 3) % 4) * 0.03,
      next = 0.4 + ((((i + 1) % SPIKES) * 3) % 4) * 0.03;
    at.push(
      0, 0, 0, Math.cos(a(0)) * low, Math.sin(a(0)) * low, 0, Math.cos(a(0.5)) * tip, Math.sin(a(0.5)) * tip, 0, 0, 0, 0,
      Math.cos(a(0.5)) * tip, Math.sin(a(0.5)) * tip, 0, Math.cos(a(1)) * next, Math.sin(a(1)) * next, 0,
    );
    r.push(0, 0.42, 1, 0, 1, 0.42);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("aR", new THREE.Float32BufferAttribute(r, 1));
  return g;
}

/** 같은 도형 여러 개를 한 번에 그리는 묶음(그림자도 함께). 매 프레임 비우고 다시 채운다. */
class Crowd {
  constructor(scene, geo, mat, shadeMat, cap) {
    this.cap = cap;
    this.n = 0;
    const M = (this.mesh = new THREE.InstancedMesh(geo, mat, cap));
    M.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    M.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    M.renderOrder = ORDER.prop;
    const S = (this.shade = new THREE.InstancedMesh(geo, shadeMat, 1));
    S.instanceMatrix = M.instanceMatrix;
    S.renderOrder = ORDER.shade;
    for (const m of [M, S]) {
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      scene.add(m);
    }
  }
  add(matrix, color) {
    if (this.n >= this.cap) return;
    matrix.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.mesh.instanceColor.array.set(color, this.n * 3);
    this.n++;
  }
  flush() {
    const { mesh: M, shade: S, n } = this;
    M.count = S.count = n;
    M.visible = S.visible = n > 0;
    this.n = 0;
    if (n) {
      upload(M.instanceMatrix, n);
      upload(M.instanceColor, n);
    }
  }
}

export class World {
  constructor(canvas) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
    this.gl.autoClear = false;
    this.U = MT.sharedUniforms();
    this.scene = new THREE.Scene();
    this.scene.matrixAutoUpdate = false;
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.3, 400);
    this.#land(part("noise"));
    this.#actors();
    this.#powder();
    this.gl.compile(this.scene, this.cam); // 고리·별·파편을 처음 쓰는 순간(첫 대박)에 멈칫하지 않게
    this.px = this.pz = 0;
  }
  #put(geo, mat, order) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = order;
    this.scene.add(m);
    return m;
  }

  /** 하늘, 먼 산, 눈밭, 자국 */
  #land(noise) {
    const U = this.U,
      quad = new THREE.BufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    this.sky = this.#put(quad, MT.skyMaterial(U, noise), ORDER.sky);
    this.ridges = RIDGES.map((r, i) => {
      const m = this.#put(part(r.part), MT.ridgeMaterial(U, r.haze), ORDER.ridge + i);
      m.userData.far = r.far;
      return m;
    });
    const plane = new THREE.PlaneGeometry(260, 200);
    plane.rotateX(-Math.PI / 2);
    plane.translate(0, 0, -74);
    this.ground = this.#put(plane, MT.groundMaterial(U, noise), ORDER.ground);

    const g = new THREE.BufferGeometry(),
      idx = [];
    for (let i = 0; i < TRAIL - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setAttribute("position", dynamic(TRAIL * 2, 3));
    g.setAttribute("aAcross", dynamic(TRAIL * 2, 2));
    g.setIndex(idx);
    this.trail = this.#put(g, MT.trailMaterial(U), ORDER.trail);
    this.path = [];
  }
  /** 물체 묶음, 공, 충격 고리 */
  #actors() {
    const U = this.U,
      prop = MT.propMaterial(U),
      shade = MT.shadowMaterial(U),
      crowd = (geo, cap) => new Crowd(this.scene, geo, prop, shade, cap);
    this.kinds = KINDS.map((k) => crowd(part(k.id), PER_KIND));
    this.chunks = crowd(part("chunk"), CHUNKS);
    this.lumps = crowd(part("lump"), CHUNKS);
    this.banks = crowd(part("mound"), BANKS);
    this.crowds = [...this.kinds, this.chunks, this.lumps, this.banks];
    const g = part("ball");
    this.ball = this.#put(g, MT.ballMaterial(U), ORDER.ball);
    this.ballShade = this.#put(g, shade, ORDER.shade);
    this.ball.matrixAutoUpdate = this.ballShade.matrixAutoUpdate = false;
    const flat = new THREE.PlaneGeometry(2, 2);
    flat.rotateX(-Math.PI / 2);
    this.rings = [0, 1, 2, 3, 4].map(() => {
      const m = this.#put(flat, MT.ringMaterial(U), ORDER.ring);
      m.visible = false;
      m.userData = { age: 9, life: 1, r: 1, a: 1 };
      return m;
    });
    const star = starGeometry();
    this.stars = [0, 1, 2].map(() => {
      const m = this.#put(star, MT.starMaterial(U), ORDER.star);
      m.visible = false;
      m.userData = { age: 9, life: 1, r: 1, turn: 0 };
      return m;
    });
  }
  /** 눈가루와 흩날리는 눈 */
  #powder() {
    const U = this.U,
      add = (g, mat, order) => {
        const p = new THREE.Points(g, mat);
        p.frustumCulled = false;
        p.renderOrder = order;
        this.scene.add(p);
        return p;
      };
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", dynamic(PUFFS, 3));
    pg.setAttribute("aSize", dynamic(PUFFS, 1));
    pg.setAttribute("aLook", dynamic(PUFFS, 3));
    this.powder = add(pg, MT.puffMaterial(U), ORDER.puff);
    this.puffs = [];
    this.bits = [];
    const fg = new THREE.BufferGeometry(),
      at = new Float32Array(FLAKES * 3).map(() => Math.random()),
      size = new Float32Array(FLAKES).map(() => 0.035 + Math.random() * 0.075);
    fg.setAttribute("position", new THREE.BufferAttribute(at, 3));
    fg.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    this.flakes = add(fg, MT.flakeMaterial(U), ORDER.flake);
  }

  resize(W, H, dpr) {
    this.W = W;
    this.H = H;
    this.pxH = Math.round(H * dpr);
    this.gl.setPixelRatio(1);
    this.gl.setSize(Math.round(W * dpr), this.pxH, false);
    this.cam.aspect = W / H;
  }
  /** 단계(소수 가능)에 맞춰 하늘과 눈빛을 섞는다. 높이 올라갈수록 먼 산은 낮아진다. */
  setMood(t) {
    this.ridges[0].scale.y = clamp(1.12 - t * 0.17, 0.12, 1);
    this.ridges[1].scale.y = clamp(1.05 - t * 0.2, 0.06, 1);
    return MT.setMood(this.U, t);
  }

  // ================================================================ 이번 프레임에 그릴 것 채우기
  /** k 번째 물체. size 는 화면에서의 키(u), tall 은 위아래로 늘어난 정도(부피는 그대로) */
  prop(k, x, y, z, size, turn, tilt, color, tall = 1) {
    const wide = size / Math.sqrt(tall);
    m4.compose(v3.set(x, y, z), q4.setFromEuler(e3.set(tilt, turn, 0)), s3.set(wide, size * tall, wide));
    this.kinds[k].add(m4, color);
  }
  propM(k, matrix, color) {
    this.kinds[k].add(matrix, color);
  }
  /** 길가 눈 더미. sink 0~1 만큼 가라앉는다 */
  mound(x, z, size, turn, color, sink = 0) {
    m4.compose(v3.set(x, -(0.04 + sink) * size, z), q4.setFromEuler(e3.set(0, turn, 0)), s3.set(size, size, size));
    this.banks.add(m4, color);
  }

  // ================================================================ 흩어지는 것들
  /** 눈가루: life 초 동안 size → end 로 */
  puff(x, y, z, vx, vy, vz, { size = 0.2, end = size, life = 0.5, alpha = 0.96, drag = 2.2, grav = 5 } = {}) {
    if (this.puffs.length >= PUFFS) this.puffs.shift();
    this.puffs.push({ x, y, z, vx, vy, vz, size, end, life, alpha, drag, grav, age: 0, seed: R() });
  }
  /** 파편: 튀고 구르다 사라진다. form = [가로, 세로, 깊이] 비율, lump = 둥근 덩어리(아니면 부러진 토막) */
  bit(x, y, z, vx, vy, vz, size, life, color, { form, lump = false }) {
    if (this.bits.length >= CHUNKS) this.bits.shift();
    const spin = { rx: R(6.28), ry: R(6.28), wx: R(-14, 14), wy: R(-14, 14) };
    this.bits.push({ x, y, z, vx, vy, vz, size, life, color, form, lump, age: 0, ...spin });
  }
  /** 땅에 번지는 고리. 셋 중 가장 오래된 것을 다시 쓴다 */
  ring(x, z, r, life, a = 0.8, color = MT.WHITE) {
    const old = (m) => m.userData.age / m.userData.life,
      m = this.rings.reduce((p, q) => (old(p) > old(q) ? p : q));
    m.userData = { age: 0, life, r, a };
    m.position.set(x, 0.03, z);
    m.material.uniforms.uC.value.set(...color);
    m.visible = true;
  }

  /** 부딪힌 자리에 번쩍 솟는 별. (dx, y, dz) 는 공에서 떨어진 자리: 공 뒤에 붙어 함께 가며, 공보다 크게 삐져나온다 */
  star(dx, y, dz, r, color, life) {
    const m = this.stars.reduce((p, q) => (p.userData.age > q.userData.age ? p : q));
    m.userData = { age: 0, life, r, turn: R(6.28), dx, y, dz };
    m.material.uniforms.uC.value.set(...color);
    m.visible = true;
  }

  /** n 단계의 땅이 (x, z)에서부터 번져 나간다. 앞머리는 금빛 고리다(glow 그 세기) */
  sweep(n, x, z, glow) {
    MT.setLand(this.ground.material, n);
    this.wave = 0;
    this.crest = glow;
    this.ground.material.uniforms.uWave.value.set(x, z, 0, glow);
  }
  /** 땅을 통째로 바꾼다(판을 새로 열 때) */
  land(n) {
    MT.setLand(this.ground.material, n);
    MT.setLand(this.ground.material, n);
    this.wave = 1;
  }

  stepFx(dt) {
    if (this.wave < 1) {
      const k = (this.wave = Math.min(1, this.wave + dt / SWEEP)),
        w = this.ground.material.uniforms.uWave.value;
      w.z = SWEEP_R * k ** 1.6;
      w.w = this.crest * (1 - k ** 3);
      if (k >= 1) this.land(this.ground.material.uniforms.uKind.value.x);
    }
    let n = 0;
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.puffs[n++] = p;
      const k = Math.exp(-p.drag * dt),
        low = Math.max(p.size, p.end) * 0.4;
      p.vx *= k;
      p.vy = (p.vy - p.grav * dt) * k;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < low) {
        p.y = low;
        p.vy *= -0.2;
      }
    }
    this.puffs.length = n;
    n = 0;
    for (const b of this.bits) {
      b.age += dt;
      if (b.age >= b.life) continue;
      this.bits[n++] = b;
      b.vy -= GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.rx += b.wx * dt;
      b.ry += b.wy * dt;
      const low = b.size * 0.36;
      if (b.y < low && b.vy < 0) {
        b.y = low;
        b.vy = b.vy < -3 ? -b.vy * 0.42 : 0;
        b.vx *= 0.66;
        b.vz *= 0.66;
        b.wx *= 0.5;
        b.wy *= 0.5;
      }
    }
    this.bits.length = n;
    for (const m of this.rings)
      if (m.visible) {
        const d = m.userData,
          k = (d.age += dt) / d.life;
        if (k >= 1) {
          m.visible = false;
          continue;
        }
        const r = d.r * (1 - (1 - k) ** 3);
        m.scale.set(r, 1, r);
        m.material.uniforms.uA.value = d.a * (1 - k) ** 1.4;
      }
    for (const m of this.stars)
      if (m.visible) {
        const d = m.userData,
          k = (d.age += dt) / d.life;
        if (k >= 1) {
          m.visible = false;
          continue;
        }
        m.scale.setScalar(d.r * (1 - 0.5 * (1 - k) ** 6));
        m.material.uniforms.uHole.value = clamp((k - 0.12) / 0.88) ** 0.7;
      }
  }
  clearFx() {
    this.puffs.length = this.bits.length = this.path.length = 0;
    for (const m of [...this.rings, ...this.stars]) m.visible = false;
  }

  // ================================================================ 자국과 눈결
  mark(x, z, D) {
    const l = this.path.at(-1);
    if (l && Math.abs(l.z - z) < TRAIL_STEP) return;
    this.path.push({ x, z, D });
    if (this.path.length > TRAIL - 1) this.path.shift();
  }
  /** 실제로 굴러간 거리를 cm 로 쌓는다(땅의 결이 미끄러지지 않게). */
  roll(dx, dz, D) {
    const wrap = GRAIN * 2 ** (Math.floor(Math.log2(D)) + 12);
    this.px = (this.px + (dx * D) / 2) % wrap;
    this.pz = (this.pz + (dz * D) / 2) % wrap;
  }

  #drawTrail(ball, D) {
    const p = [...this.path, { x: ball.x, z: ball.z, D }],
      last = p.length - 1,
      { position, aAcross } = this.trail.geometry.attributes;
    for (let i = 0; i < TRAIL; i++) {
      const c = p[Math.min(i, last)],
        a = p[clamp(i - 1, 0, last)],
        b = p[Math.min(i + 1, last)],
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        nx = -(b.z - a.z) / l,
        nz = (b.x - a.x) / l;
      const w = 1.02 * Math.pow(c.D / D, 0.8),
        fade = last < 2 ? 0 : clamp(i / 14);
      position.array.set([c.x + nx * w, 0.012, c.z + nz * w, c.x - nx * w, 0.012, c.z - nz * w], i * 6);
      aAcross.array.set([1, fade, -1, fade], i * 4);
    }
    position.needsUpdate = aAcross.needsUpdate = true;
  }
  #drawPowder() {
    const { position, aSize, aLook } = this.powder.geometry.attributes,
      P = this.puffs,
      n = P.length;
    this.powder.visible = n > 0;
    if (!n) return;
    for (let i = 0; i < n; i++) {
      const p = P[i],
        k = p.age / p.life;
      position.array.set([p.x, p.y, p.z], i * 3);
      aSize.array[i] = p.size + (p.end - p.size) * (1 - (1 - k) ** 2.5);
      aLook.array.set([p.alpha, k, p.seed], i * 3);
    }
    this.powder.geometry.setDrawRange(0, n);
    upload(position, n);
    upload(aSize, n);
    upload(aLook, n);
  }

  // ================================================================ 그리기
  /** f = { ball:{x,y,z}, ballM 행렬(없으면 null), ballR, crack, hot, D, eye, look, fov, roll, shiftX, shiftY, vel, dim, glow, focus:{x,z,r} } */
  draw(f, dt) {
    const U = this.U,
      cam = this.cam;
    U.uTime.value += dt;
    U.uDim.value = f.dim;
    U.uFocus.value.set(f.focus.x, f.focus.z, f.focus.r);
    U.uGlow.value.set(f.ball.x, f.ball.z, 6 + 26 * f.glow, f.glow);
    this.powder.material.uniforms.uHero.value.set(f.ball.x, f.ball.y, f.ball.z, f.ballM ? f.ballR : 0);
    cam.fov = f.fov;
    cam.position.set(...f.eye);
    cam.up.set(Math.sin(f.roll), Math.cos(f.roll), 0);
    cam.lookAt(...f.look);
    cam.updateProjectionMatrix();
    const P = cam.projectionMatrix.elements;
    P[8] -= (f.shiftX * 2) / this.W;
    P[9] += (f.shiftY * 2) / this.H;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    U.uEye.value.copy(cam.position);

    const px = this.pxH * P[5],
      F = this.flakes.material.uniforms;
    this.powder.material.uniforms.uPx.value = F.uPx.value = px;
    F.uVel.value.set(0.6, -1.4, f.vel);
    F.uMove.value.x += 0.6 * dt;
    F.uMove.value.y -= 1.5 * dt;
    F.uStretch.value = clamp(f.vel / 22) * 0.034;

    // 땅의 결은 실제 거리(cm)에 묶는다: 지름의 2배수 사이를 두 겹으로 섞는다
    const lg = Math.log2(f.D),
      k = Math.floor(lg),
      fr = lg - k,
      unit = GRAIN * 2 ** k,
      g = this.ground.material.uniforms,
      off = (v, u) => (v / u) % 1;
    g.uScale.value.set(2 ** fr / 30, 2 ** fr / 60);
    g.uOff.value.set(off(this.px, unit), off(this.pz, unit), off(this.px, unit * 2), off(this.pz, unit * 2));
    g.uBlend.value = fr;
    g.uBall.value.set(f.ball.x, f.ball.z, f.ballM ? 1 : 0, 1);
    this.ground.position.set(0, 0, f.ball.z);

    // 지평선, 해, 먼 산
    v3.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const hor = Math.tan(-Math.asin(clamp(v3.y, -1, 1))) / Math.tan((cam.fov * Math.PI) / 360),
      sky = this.sky.material.uniforms;
    sky.uHor.value = hor;
    sky.uAsp.value = cam.aspect;
    sky.uSunAt.value.set(-0.62 - cam.position.x * 0.012, Math.min(0.86, hor + 0.34));
    sky.uPan.value = cam.position.x * 0.004;
    for (const m of this.ridges) m.position.set(cam.position.x * 0.82, cam.position.y * 0.55, cam.position.z - m.userData.far);

    for (const m of this.stars)
      if (m.visible) {
        const d = m.userData;
        m.position.set(f.ball.x + d.dx, d.y, f.ball.z + d.dz);
        m.quaternion.copy(cam.quaternion);
        m.rotateZ(d.turn);
      }

    this.ball.visible = this.ballShade.visible = !!f.ballM;
    if (f.ballM) {
      for (const m of [this.ball, this.ballShade]) {
        m.matrix.copy(f.ballM);
        m.matrixWorldNeedsUpdate = true;
      }
      const b = this.ball.material.uniforms;
      b.uHot.value = f.hot;
      b.uCrack.value = f.crack;
    }
    this.#drawTrail(f.ball, f.D);
    this.#drawPowder();
    // 파편: 사라질 때와 카메라 코앞에서는 작아진다(화면을 덮지 않게)
    for (const b of this.bits) {
      const s =
          b.size * clamp((b.life - b.age) / 0.25) * clamp((Math.hypot(b.x - f.eye[0], b.y - f.eye[1], b.z - f.eye[2]) - 0.8) / 4),
        [a, c, d] = b.form;
      m4.compose(v3.set(b.x, b.y, b.z), q4.setFromEuler(e3.set(b.rx, b.ry, 0)), s3.set(s * a, s * c, s * d));
      (b.lump ? this.lumps : this.chunks).add(m4, b.color);
    }
    for (const c of this.crowds) c.flush();
    this.gl.clear(true, true, true);
    this.gl.render(this.scene, cam);
  }

  /** 화면 좌표(CSS px)로. */
  project(x, y, z) {
    v3.set(x, y, z).project(this.cam);
    return [(v3.x * 0.5 + 0.5) * this.W, (0.5 - v3.y * 0.5) * this.H];
  }
  destroy() {
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
