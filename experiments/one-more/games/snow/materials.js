// 색과 빛. 모든 재질이 같은 해(uSun)·안개(uFog)·눈 그늘(uCool)을 나눠 쓰므로 한 장의 그림처럼 묶인다.
// 색은 sRGB 값을 그대로 셰이더에 넣고 그대로 내보낸다(적어 둔 색 = 화면에 보이는 색).
import * as THREE from "../../vendor/three.module.min.js";

export const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
export const hex = (c) =>
  "#" +
  c
    .map((v) =>
      Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---- 상태색: 색이 진실을 말한다
export const RED = rgb("#e5402a"),
  ORANGE = rgb("#ff8a1f"),
  GOLD = rgb("#ffc02e"),
  SLATE = rgb("#7fa3b5"),
  WHITE = [1, 1, 1];

// ---- 공에 박힌 뒤의 진짜 색. 빨강·금색은 위험과 먹이의 색이므로 쓰지 않는다.
export const HARE = rgb("#a9805f"); // 처음부터 타고 있는 산토끼
export const TRUE_COLOR = Object.fromEntries(
  Object.entries({
    cone: "#8c6652", twig: "#806152", rabbit: "#e9ddd2", snowman: "#f7fcff", jar: "#855445", cart: "#5c8ca8",
    pine: "#4d856b", hut: "#c7a875", bus: "#529ea8", giwa: "#5c6b80", chapel: "#dbd6cc", flat: "#ccd1cc", tower: "#80a8bd",
    spire: "#ccd6db", wheel: "#6badb8", peak: "#738f99", crag: "#8c8c8f", volcano: "#706b75", rock: "#80808a",
    comet: "#b3e6fa", moon: "#dbded6", ring: "#9ec7bd", planet: "#80b3c7", sun: "#f2e6c7",
  }).map(([k, v]) => [k, rgb(v)]),
);

// ---- 단계마다 바뀌는 하늘과 눈빛
// top 하늘 위 / low 지평선 / fog 안개 / lit 눈 밝은 쪽 / cool 눈 그늘 / cast 그림자 / hill 먼 산 / ink 숫자 / sun 해
export const MOODS = [
  { // 들판의 아침
    top: "#8cc4de", low: "#e9f3f3", fog: "#dcebf0", lit: "#f8fcfd", cool: "#bcd7e6",
    cast: "#7fadca", hill: "#a9cbdb", ink: "#16323f", sun: "#fff6dc",
  },
  { // 마당의 한낮
    top: "#5fb2da", low: "#dcf0f5", fog: "#cfe7f0", lit: "#f9fdff", cool: "#b3d4e6",
    cast: "#73a7c9", hill: "#8fbfd6", ink: "#14303e", sun: "#fffbe8",
  },
  { // 시골의 오후
    top: "#4fb0c2", low: "#eef3e4", fog: "#dbeae8", lit: "#fffdf5", cool: "#b7d8de",
    cast: "#79acbf", hill: "#8cc3c9", ink: "#13343d", sun: "#fff1b0",
  },
  { // 마을의 해 질 녘
    top: "#5fa9c0", low: "#ffdcc6", fog: "#f2ddd2", lit: "#fff5ee", cool: "#c0d0de",
    cast: "#86a3c0", hill: "#a5b8ca", ink: "#1b3342", sun: "#ffe2bd",
  },
  { // 도시의 눈구름
    top: "#3d8496", low: "#cfe4df", fog: "#bcd8d8", lit: "#eff8f6", cool: "#a5c9cf",
    cast: "#5f94a4", hill: "#7eb0b8", ink: "#0f2f38", sun: "#f3fff4",
  },
  { // 산꼭대기의 찬 하늘
    top: "#2b94bd", low: "#c4ebf0", fog: "#b8e2ea", lit: "#f5fdff", cool: "#a2d1e2",
    cast: "#5a9fc1", hill: "#74b7d0", ink: "#0e2f40", sun: "#ffffff",
  },
  { // 하늘 밖
    top: "#123c44", low: "#7fc0bd", fog: "#8cc6c2", lit: "#e8f8f3", cool: "#8fc4c4",
    cast: "#4d919b", hill: "#5ba3a6", ink: "#f2fffb", sun: "#fffbe0",
  },
].map((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, rgb(v)])));
const DARK_TEXT = rgb("#0f2f38");
const LIVE = { uFog: "fog", uLow: "low", uTop: "top", uLit: "lit", uCool: "cool", uCast: "cast", uHill: "hill", uSunCol: "sun" }; // 단계 따라 섞이는 유니폼

// ================================================================ 나눠 쓰는 것
/** 땅에 붙은 반투명 그림(자국·그림자·고리)은 물체보다 먼저 그려야 하므로, 불투명 목록에 둔 채 섞어 칠한다. */
const UNDER = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  depthWrite: false,
  depthTest: false,
};

export function sharedUniforms() {
  const U = {
    uSun: { value: new THREE.Vector3(-0.6, 0.62, 0.5).normalize() }, // 빛이 오는 쪽(왼쪽 위, 살짝 앞에서)
    uCastDir: { value: new THREE.Vector2(1.05, 0.42) }, // 키 1 마다 그림자가 뻗는 거리(오른쪽, 카메라 쪽)
    uFogR: { value: new THREE.Vector2(38, 78) },
    uEye: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uStars: { value: 0 },
    uDim: { value: 0 },
    uFocus: { value: new THREE.Vector3(0, 0, 5) }, // 될까 안 될까: 어두운 정도, 밝게 남는 동그라미(x, z, 반지름)
  };
  for (const [u, n] of Object.entries(LIVE)) U[u] = { value: new THREE.Vector3(...MOODS[0][n]) };
  return U;
}
/** 단계(소수 가능) 사이의 색을 섞는다. 화면 글자에 쓸 색들을 돌려준다. */
export function setMood(U, t) {
  const i = Math.min(MOODS.length - 1, Math.floor(t)),
    a = MOODS[i],
    b = MOODS[Math.min(MOODS.length - 1, i + 1)],
    at = (n) => mix3(a[n], b[n], t - i);
  for (const [u, n] of Object.entries(LIVE)) U[u].value.set(...at(n));
  U.uStars.value = Math.max(0, t - (MOODS.length - 2));
  const ink = at("ink");
  return { ink, top: at("top"), fog: at("fog"), text: ink[1] > 0.5 ? DARK_TEXT : ink };
}

// ---- 셰이더 조각
/** 공기: 멀면 안개에 묻히고, 될까 안 될까의 순간에는 공과 상대 둘레만 남기고 어둑해진다 */
const AIR = `
uniform vec3 uFog, uEye, uFocus; uniform vec2 uFogR; uniform float uDim;
float fogAt(vec3 w) { return smoothstep(uFogR.x, uFogR.y, length(w.xz - uEye.xz)) * .94; }
float awayAt(vec3 w) { return uDim * smoothstep(uFocus.z, uFocus.z * 1.8, length(w.xz - uFocus.xy)); }
vec3 dusk(vec3 c) { return c * vec3(.42, .53, .63); }
vec3 air(vec3 c, float fog, float away) { return mix(mix(c, dusk(c), away), mix(uFog, dusk(uFog), uDim), fog); }
`;
const WHERE = `
#ifdef USE_INSTANCING
  mat4 M = modelMatrix * instanceMatrix;
#else
  mat4 M = modelMatrix;
#endif
`;
/** 대관람차 바퀴는 셰이더가 돌린다 */
const SPIN = `
  vec3 p = position, n = normal;
  if (aSpin > .5) {
    float a = uTime * .7, c = cos(a), s = sin(a);
    mat2 r = mat2(c, s, -s, c);
    p.xy = r * (p.xy - vec2(0., HUB)) + vec2(0., HUB);
    n.xy = r * n.xy;
  }
`;
const HUB = { HUB: "0.523" };

// ================================================================ 물체
/** 물체·파편: 면마다 한 색(빛 계산은 꼭짓점에서). 몸통만 상태색을 받는다. */
export function propMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    vertexColors: true,
    defines: HUB,
    vertexShader: `
attribute float aMix, aSpin;
uniform vec3 uSun, uLit, uCool, uCast;
uniform float uTime;
varying vec3 vC;
varying vec2 vA;
${AIR}
void main() {
  ${SPIN}
  ${WHERE}
  vec4 w = M * vec4(p, 1.);
  vec3 N = normalize(mat3(M) * n), st = vec3(1.);
#ifdef USE_INSTANCING_COLOR
  st = instanceColor;
#endif
  float d = dot(N, uSun), t = smoothstep(-.45, .72, d);
  // 흰 눈 조각은 몸통색이 아니라 눈처럼 그늘진다
  float pale = smoothstep(.7, .9, min(st.r, min(st.g, st.b)));
  vec3 shade = mix(vec3(.68, .58, .66), mix(uCool, uCast, .18), pale);
  vec3 body = color * st,
    dark = mix(color * uCool * .96, body * shade, aMix),
    lit = mix(color * uLit, body * 1.05 + .035, aMix);
  vC = mix(dark, lit, t) + max(0., d - .72) * .35 * lit;
  vC *= mix(.84, 1., smoothstep(-.7, .1, N.y));
  vA = vec2(fogAt(w.xyz), awayAt(w.xyz));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
varying vec3 vC;
varying vec2 vA;
${AIR}
void main() { gl_FragColor = vec4(air(vC, vA.x, vA.y), 1.); }`,
  });
}

/** 납작한 그림자: 같은 도형을 해 반대쪽 땅바닥으로 눌러 그린다. 스텐실로 겹쳐도 두 번 어두워지지 않는다. */
export function shadowMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    ...UNDER,
    side: THREE.DoubleSide,
    defines: HUB,
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilZPass: THREE.ReplaceStencilOp,
    vertexShader: `
attribute float aSpin;
uniform vec2 uCastDir;
uniform float uTime;
varying vec2 vA;
${AIR}
void main() {
  ${SPIN}
  ${WHERE}
  vec4 w = M * vec4(p, 1.);
  float h = max(0., w.y);
  w.xz += uCastDir * h;
  w.y = .01;
  vA = vec2(fogAt(w.xyz), awayAt(w.xyz));
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
varying vec2 vA;
uniform vec3 uCast;
${AIR}
void main() { gl_FragColor = vec4(mix(uCast, dusk(uCast), vA.y), .62 * (1. - vA.x)); }`,
  });
}

/** 눈덩이: 굵은 두 단 명암 + 해 쪽 테두리. uHot 부순 순간 달아오름, uCrack 쩍 갈라진 금 */
export function ballMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uHot: { value: 0 }, uCrack: { value: 0 } },
    vertexColors: true,
    vertexShader: `
uniform vec3 uEye;
varying vec3 vC, vN, vE, vP;
varying float vY;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vP = position;
  vN = mat3(modelMatrix) * normal;
  vE = uEye - w.xyz;
  vY = w.y;
  vC = color;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
uniform vec3 uSun, uLit, uCool, uCast, uSunCol;
uniform float uHot, uCrack;
varying vec3 vC, vN, vE, vP;
varying float vY;
// 비뚤비뚤한 평면 네 장이 공을 가른다
float crackAt(vec3 p) {
  vec3 q = p + .11 * sin(p.yzx * 9.) + .05 * sin(p.zxy * 23.);
  float a = min(abs(dot(q, vec3(.62, .2, .76)) - .12), abs(dot(q, vec3(-.55, .68, .48)) + .05)),
    b = min(abs(dot(q, vec3(.3, -.74, .6)) - .2), abs(dot(q, vec3(.86, .5, -.1)) + .22));
  return smoothstep(.06, .025, min(a, b));
}
void main() {
  vec3 N = normalize(vN), E = normalize(vE);
  // 볕 → 그늘 → 깊은 그늘. 화면에서 가장 둥글고 묵직한 것이 주인공이어야 하므로 빛을 조금 더 옆에서 받는다
  float d = dot(N, normalize(uSun * vec3(1.15, 1., .3))), t = smoothstep(-.1, .62, d), rim = 1. - max(0., dot(N, E));
  vec3 c = mix(mix(uCool, uCast, .75), vec3(1.), t) * vC;
  c = mix(c, uCast * .93, smoothstep(.12, -.55, d) * .7);
  c = mix(c, uCast * .86, smoothstep(.7, -.05, vY) * .65);
  // 하얀 눈밭 위에서도 윤곽이 또렷하게
  c = mix(c, mix(uCool, uCast, .6), smoothstep(.62, .95, rim) * .75);
  c = mix(c, vec3(1., .86, .5), uHot * (.25 + .5 * rim * rim));
  if (uCrack > 0.) c = mix(c, uCast * .5, uCrack * crackAt(vP));
  gl_FragColor = vec4(c, 1.);
}`,
  });
}

// ================================================================ 땅과 하늘
/** 눈밭. 무늬가 실제 크기에 묶여 있어서 내가 커지면 땅의 결도 함께 촘촘해진다(두 겹을 섞어 이음매 없이). */
export function groundMaterial(U, noise) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uNoise: { value: noise },
      uScale: { value: new THREE.Vector2(1 / 30, 1 / 60) },
      uOff: { value: new THREE.Vector4() },
      uBlend: { value: 0 },
      uBall: { value: new THREE.Vector4(0, 0, 1, 1) },
    },
    vertexShader: `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
uniform sampler2D uNoise;
uniform vec3 uLit, uCool, uCast, uSunCol;
uniform vec2 uScale;
uniform vec4 uOff, uBall;
uniform float uBlend;
varying vec3 vW;
${AIR}
void main() {
  vec2 q = vW.xz - uBall.xy;
  vec4 a = texture2D(uNoise, q * uScale.x + uOff.xy), b = texture2D(uNoise, q * uScale.y + uOff.zw), m = mix(a, b, uBlend);
  float d = length(vW.xz - uEye.xz), near = 1. - smoothstep(10., 46., d), bank = smoothstep(7.6, 10.5, abs(vW.x));
  // 눈결의 기울기: 해 쪽은 밝고 등진 쪽은 푸르다
  float relief = (m.r - .5) * 1.5 + (m.g - .5) * mix(.25, .95, near);
  vec3 c = mix(uLit, uCool, clamp(.2 - relief + bank * .12, 0., 1.));
  c += (uSunCol - c) * max(0., relief - .32) * .5;
  // 공이 눌러앉은 자리
  float r = length((vW.xz - uBall.xy) * vec2(1., 1.12)) / uBall.w;
  c = mix(c, uCast * .86, uBall.z * smoothstep(1.18, .3, r) * .8);
  gl_FragColor = vec4(air(c, fogAt(vW), awayAt(vW)), 1.);
}`,
  });
}

/** 하늘: 지평선 위만 덮는 한 장(아래는 땅이 가리므로 칠하지 않는다). 지평선 높이만 카메라에서 받아 온다. */
export function skyMaterial(U, noise) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uNoise: { value: noise },
      uHor: { value: 0.3 },
      uSunAt: { value: new THREE.Vector2(-0.6, 0.6) },
      uAsp: { value: 1 },
      uPan: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
uniform float uHor;
varying vec2 vP;
void main() {
  vP = vec2(position.x, mix(uHor - .22, 1., position.y));
  gl_Position = vec4(vP, 1., 1.);
}`,
    fragmentShader: `
uniform sampler2D uNoise;
uniform vec3 uTop, uLow, uSunCol;
uniform vec2 uSunAt;
uniform float uHor, uAsp, uTime, uStars, uPan;
varying vec2 vP;
${AIR}
void main() {
  float h = vP.y - uHor;
  vec3 c = mix(uFog, mix(uLow, uTop, smoothstep(.02, .95, h)), smoothstep(-.02, .16, h));
  // 해와 햇무리. 지평선에서는 안개색 그대로여야 땅과 이어진다
  float r = length((vP - uSunAt) * vec2(uAsp, 1.));
  c += (uSunCol - c) * (exp(-r * 3.2) * .55 * smoothstep(-.01, .14, h) + smoothstep(.105, .095, r) * .9);
  float cloud = texture2D(uNoise, vec2(vP.x * uAsp * .16 + uPan + uTime * .003, h * .62)).r;
  c = mix(c, mix(uSunCol, vec3(1.), .5), smoothstep(.56, .78, cloud) * smoothstep(.05, .3, h) * .5 * (1. - uStars));
  float star = texture2D(uNoise, vP * vec2(uAsp, 1.) * 1.3 + .3).b;
  c += smoothstep(.955, 1., star) * uStars * smoothstep(.1, .5, h) * .8;
  gl_FragColor = vec4(mix(c, dusk(c), uDim), 1.);
}`,
  });
}

/** 먼 산줄기. aTone: ~1 산 몸통, 1.3 그늘진 눈, 2 볕 든 눈 */
export function ridgeMaterial(U, haze) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uHaze: { value: haze } },
    depthWrite: false,
    depthTest: false,
    vertexShader: `
attribute float aTone;
varying float vT, vY;
void main() {
  vT = aTone;
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform vec3 uHill, uLit, uCool;
uniform float uHaze;
varying float vT, vY;
${AIR}
void main() {
  vec3 c = vT > 1.5 ? uLit : vT > 1.2 ? mix(uCool, uHill, .25) : uHill * vT;
  gl_FragColor = vec4(air(c, clamp(uHaze + 1.1 * exp(-max(0., vY) * .16), 0., 1.), uDim), 1.);
}`,
  });
}

/** 지나온 자국: 왼쪽 벽은 그늘, 오른쪽 벽은 햇빛. 가장자리에 밀려난 눈 둔덕. */
export function trailMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: U,
    ...UNDER,
    side: THREE.DoubleSide,
    vertexShader: `
attribute vec2 aAcross;
varying vec2 vA;
varying float vD;
${AIR}
void main() {
  vA = aAcross;
  vD = awayAt(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform vec3 uLit, uCool, uCast;
varying vec2 vA;
varying float vD;
${AIR}
void main() {
  float x = vA.x, w = abs(x),
    inside = smoothstep(.74, .66, w),
    wall = smoothstep(.36, .62, w) * inside,
    rim = smoothstep(.7, .8, w) * smoothstep(1., .86, w);
  vec3 c = mix(uCool, uCast, .35);
  c = mix(c, x < 0. ? uCast * .9 : uLit, wall * .9);
  c = mix(c, x < 0. ? vec3(1.) : uCool, rim);
  gl_FragColor = vec4(mix(c, dusk(c), vD), max(inside * .92, rim * .85) * vA.y);
}`,
  });
}

/** 땅에 번지는 고리 */
export function ringMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uA: { value: 0 }, uC: { value: new THREE.Vector3(1, 1, 1) } },
    ...UNDER,
    vertexShader: `
varying vec2 vP;
void main() {
  vP = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uA;
uniform vec3 uC;
varying vec2 vP;
void main() {
  float r = length(vP), a = smoothstep(.74, .93, r) * smoothstep(1., .96, r);
  gl_FragColor = vec4(uC, a * uA);
}`,
  });
}

/** 부딪힌 순간의 별: 뾰족한 빛살이 안쪽부터 비면서 끝만 남아 사라진다. aR 가운데 0 → 뾰족한 끝 1 */
export function starMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uHole: { value: 0 }, uC: { value: new THREE.Vector3(1, 1, 1) } },
    side: THREE.DoubleSide,
    vertexShader: `
attribute float aR;
varying float vR;
void main() {
  vR = aR;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uHole;
uniform vec3 uC;
varying float vR;
void main() {
  if (vR < uHole) discard;
  gl_FragColor = vec4(mix(mix(uC, vec3(1.), .8), uC, smoothstep(.5, .54, vR - uHole * .5)), 1.);
}`,
  });
}

// ================================================================ 눈가루
/** 눈가루 뭉치: 동그라미 다섯이 엉긴 구름. 나이가 들면(0~1) 덩이가 하나씩 쪼그라들며 흩어진다. */
export function puffMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute float aSize;
attribute vec3 aLook; // 투명도, 나이, 씨앗
uniform float uPx;
varying vec4 vL;
varying vec2 vA;
${AIR}
void main() {
  vec4 v = viewMatrix * vec4(position, 1.);
  float z = max(.1, -v.z);
  vL = vec4(aLook, smoothstep(1.6, 5., z)); // 마지막 칸: 카메라 코앞이면 옅게
  vA = vec2(fogAt(position), awayAt(position));
  gl_Position = projectionMatrix * v;
  // 깊이만 반지름만큼 앞으로: 땅에 반쯤 잘려 보이지 않게
  vec4 near = projectionMatrix * vec4(v.xy, min(-.35, v.z + aSize * .6), 1.);
  gl_Position.z = near.z / near.w * gl_Position.w;
  gl_PointSize = min(420., aSize * uPx / z);
}`,
    fragmentShader: `
uniform vec3 uCool, uCast;
varying vec4 vL;
varying vec2 vA;
${AIR}
void main() {
  vec2 p = vec2(gl_PointCoord.x * 2. - 1., 1. - gl_PointCoord.y * 2.), n = vec2(0.);
  float d = 9.;
  for (int i = 0; i < 5; i++) {
    float f = float(i), a = vL.z * 6.283 + f * 2.4, r = (.7 - .08 * f) * (1. - smoothstep(.35 + .1 * f, 1.15, vL.y));
    vec2 o = (p - vec2(cos(a), sin(a)) * (.06 + .1 * f));
    float e = length(o) - r;
    if (e < d) { d = e; n = o / max(r, .01); }
  }
  if (d > 0.) discard;
  vec3 c = mix(mix(uCool, vec3(1.), .12), vec3(1.), smoothstep(-.95, .1, dot(n, vec2(-.62, .78))));
  gl_FragColor = vec4(air(c, vA.x, vA.y), vL.x * vL.w * smoothstep(0., -.07, d));
}`,
  });
}

/** 흩날리는 눈. 상자 안을 끝없이 돌고, 빠를수록 길게 늘어난다. */
export function flakeMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uPx: { value: 800 },
      uMove: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3(0, -1, 9) },
      uStretch: { value: 0.03 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
attribute float aSize;
uniform vec3 uMove, uVel, uEye;
uniform float uPx, uStretch, uTime;
varying vec2 vD;
varying float vA, vL;
void main() {
  vec3 box = vec3(34., 17., 46.), mid = box * vec3(.5, .4, .88), b = position * box + uMove;
  b.x += sin(uTime * 1.3 + position.y * 40.) * .4;
  vec3 w = mod(b - uEye + mid, box) + uEye - mid;
  // a 지금 자리, c 조금 전 자리(화면에서). 그 사이만큼 길어진다
  vec4 v = viewMatrix * vec4(w, 1.), a = projectionMatrix * v, c = projectionMatrix * viewMatrix * vec4(w - uVel * uStretch, 1.);
  gl_Position = a;
  float z = -v.z, s = aSize * uPx / max(.3, z);
  vec2 d = (a.xy / a.w - c.xy / max(.2, c.w)) * uPx * .5;
  float len = min(length(d), 150.);
  vD = len > .001 ? normalize(d) : vec2(0., 1.);
  gl_PointSize = clamp(max(s, len), 1.5, 160.);
  vL = clamp(s / gl_PointSize, .015, 1.);
  vA = smoothstep(.8, 2.5, z) * smoothstep(40., 22., z);
}`,
    fragmentShader: `
varying vec2 vD;
varying float vA, vL;
void main() {
  vec2 p = (gl_PointCoord - .5) * vec2(2., -2.);
  float al = dot(p, vD), ac = dot(p, vec2(-vD.y, vD.x)), k = length(vec2(max(0., abs(al) - (1. - vL)), ac)) / vL;
  if (k > 1.) discard;
  gl_FragColor = vec4(1., 1., 1., vA * .85 * smoothstep(1., .4, k));
}`,
  });
}

// ================================================================ 잡음 그림
/** 이어 붙는 잡음 한 장(256²). r 큰 눈결, g 잔물결, b 별 알갱이. 해 쪽 기울기를 미리 구워 둬서 셰이더는 읽기만 한다. */
export function noiseTexture() {
  const N = 256,
    d = new Uint8Array(N * N * 4),
    wrap = (v) => (v + N) % N;
  const lattice = (n, seed) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) {
      const s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      a[i] = s - Math.floor(s);
    }
    return a;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  /** 격자 잡음을 겹친다. layers = [[가로 칸, 세로 칸, 세기, 씨앗], …] */
  const field = (layers) => {
    const f = new Float32Array(N * N);
    for (const [nx, ny, amp, seed] of layers) {
      const W = Math.max(nx, ny),
        L = lattice(W, seed),
        at = (i, j) => L[(j % ny) * W + (i % nx)];
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const u = (x / N) * nx,
            v = (y / N) * ny,
            i = Math.floor(u),
            j = Math.floor(v),
            s = smooth(u - i),
            t = smooth(v - j);
          f[y * N + x] +=
            amp * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
        }
    }
    return f;
  };
  const big = field([
      [4, 5, 1, 1],
      [9, 11, 0.45, 2],
      [19, 23, 0.2, 3],
    ]),
    ripple = field([[9, 34, 1, 4], [21, 60, 0.5, 5], [44, 90, 0.22, 6]]),
    grain = lattice(N, 9);
  const slope = (f, x, y, k) => Math.max(0, Math.min(1, 0.5 + (f[y * N + x] - f[wrap(y + 2) * N + wrap(x - 2)]) * k)); // 왼쪽 앞에서 오는 빛
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      d.set([255 * slope(big, x, y, 3.2), 255 * slope(ripple, x, y, 0.9), 255 * grain[i], 255], i * 4);
    }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 1;
  t.needsUpdate = true;
  return t;
}
