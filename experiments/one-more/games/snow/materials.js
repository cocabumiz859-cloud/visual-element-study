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

// ---- 단계마다 바뀌는 하늘과 땅. 한눈에 다른 세상이어야 하고, 어디서나 빨강과 금색이 가장 또렷해야 한다
// top 하늘 위 / low 지평선 / fog 안개 / lit 눈 밝은 쪽 / cool 눈 그늘 / cast 그림자 / hill 먼 산 / ink 숫자 / sun 해
// land 땅 볕 / dip 땅 그늘 / mark 땅 무늬(무늬의 모양은 groundMaterial 의 marks)
export const MOODS = [
  { // 들판의 아침
    top: "#8cc4de", low: "#e9f3f3", fog: "#dcebf0", lit: "#f8fcfd", cool: "#bcd7e6",
    cast: "#7fadca", hill: "#a9cbdb", ink: "#16323f", sun: "#fff6dc",
    land: "#f8fcfd", dip: "#bcd7e6", mark: "#d3e4ec",
  },
  { // 마당의 한낮
    top: "#45aae2", low: "#d3f0fb", fog: "#c4e6f5", lit: "#fbfeff", cool: "#aad2ea",
    cast: "#65a3cd", hill: "#7fbbdc", ink: "#14303e", sun: "#fffbe8",
    land: "#f3fbff", dip: "#9ccbe9", mark: "#c3e0f2",
  },
  { // 시골의 오후: 눈 사이로 보리밭 고랑
    top: "#57b8a8", low: "#fbf0c4", fog: "#eeeccb", lit: "#fffdf2", cool: "#bcd9d2",
    cast: "#7eae9f", hill: "#93c2a8", ink: "#13343d", sun: "#ffe58a",
    land: "#fbf9e8", dip: "#c9dcc0", mark: "#b2d3a2",
  },
  { // 마을의 해 질 녘: 다랑이논
    top: "#4f97ad", low: "#ffc7a1", fog: "#f7d3bc", lit: "#fff3ea", cool: "#bccbdc",
    cast: "#8a9dbd", hill: "#b3a9b5", ink: "#1b3342", sun: "#ffd9a8",
    land: "#ffe7d8", dip: "#c3c4d4", mark: "#f1c4ab",
  },
  { // 도시의 눈구름: 눈 녹은 찻길
    top: "#2f6f84", low: "#a8cbd1", fog: "#9ec3ca", lit: "#eff8f6", cool: "#9cc0c9",
    cast: "#507f92", hill: "#5e93a1", ink: "#0f2f38", sun: "#eafbf6",
    land: "#cfe2e4", dip: "#94b7c0", mark: "#6f98a6",
  },
  { // 산꼭대기의 찬 하늘: 빙하의 금
    top: "#1183c6", low: "#b4ebfa", fog: "#a3dcf0", lit: "#f7fdff", cool: "#93cbe4",
    cast: "#3f8fbd", hill: "#4fa3cf", ink: "#0b2c3f", sun: "#ffffff",
    land: "#bfe9f7", dip: "#6bb7dc", mark: "#2f8abb",
  },
  { // 하늘 밖: 구름바다
    top: "#0c2f37", low: "#5fb0aa", fog: "#79bdb6", lit: "#e8f8f3", cool: "#8fc4c4",
    cast: "#35767f", hill: "#3f8b8d", ink: "#f2fffb", sun: "#fffbe0",
    land: "#d9f3ea", dip: "#8ccac0", mark: "#3f9094",
  },
].map((m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, rgb(v)])));
const LAND = ["land", "dip", "mark", "land0", "dip0", "mark0"]; // 땅만 쓰는 색: 새 땅, 옛 땅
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
    uGlow: { value: new THREE.Vector4(0, 0, 1, 0) }, // 대박의 금빛: x, z, 닿는 거리, 세기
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
/** 공기: 멀면 안개에 묻히고, 될까 안 될까의 순간에는 공과 상대 둘레만 남기고 어둑해지고, 대박이 터지면 그 둘레가 금빛으로 물든다 */
const AIR = `
uniform vec3 uFog, uEye, uFocus; uniform vec4 uGlow; uniform vec2 uFogR; uniform float uDim;
float fogAt(vec3 w) { return smoothstep(uFogR.x, uFogR.y, length(w.xz - uEye.xz)) * .94; }
/** 양수면 어두운 정도, 음수면 금빛에 물든 정도 */
float awayAt(vec3 w) {
  return uDim * smoothstep(uFocus.z, uFocus.z * 1.8, length(w.xz - uFocus.xy)) - uGlow.w * smoothstep(uGlow.z, 0., length(w.xz - uGlow.xy));
}
vec3 dusk(vec3 c) { return c * vec3(.42, .53, .63); }
vec3 tinge(vec3 c, float away) { return away < 0. ? mix(c, c * vec3(.95, .74, .3) + vec3(.16, .13, .04), -away) : mix(c, dusk(c), away); }
vec3 air(vec3 c, float fog, float away) { return mix(tinge(c, away), mix(uFog, dusk(uFog), uDim), fog); }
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
void main() { gl_FragColor = vec4(tinge(uCast, vA.y), .62 * (1. - vA.x)); }`,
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
/** 눈밭. 무늬가 실제 크기에 묶여 있어서 내가 커지면 땅의 결도 함께 촘촘해진다(두 겹을 섞어 이음매 없이). 새 단계의 땅은 공에서부터 번져 나간다. */
export function groundMaterial(U, noise) {
  const own = {
    uNoise: { value: noise },
    uScale: { value: new THREE.Vector2(1 / 30, 1 / 60) },
    uOff: { value: new THREE.Vector4() },
    uBlend: { value: 0 },
    uBall: { value: new THREE.Vector4(0, 0, 1, 1) },
    uKind: { value: new THREE.Vector2() }, // 땅 무늬의 종류(단계): 새 땅, 옛 땅
    uWave: { value: new THREE.Vector4(0, 0, 0, 0) }, // 새 땅이 번지는 가운데(x, z), 반지름, 앞머리 금빛의 세기
    uGold: { value: new THREE.Vector3(...GOLD) },
  };
  for (const n of LAND) own["u" + n] = { value: new THREE.Vector3() };
  return new THREE.ShaderMaterial({
    uniforms: { ...U, ...own },
    vertexShader: `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `
uniform sampler2D uNoise;
uniform vec3 uland, udip, umark, uland0, udip0, umark0, uCast, uSunCol, uGold;
uniform vec2 uScale, uKind;
uniform vec4 uOff, uBall, uWave;
uniform float uBlend;
varying vec3 vW;
${AIR}
/** 단계마다 다른 땅 무늬(0~1). p 무늬 한 장이 1 인 좌표, h 그 자리의 높낮이 */
float marks(vec2 p, float h, float kind) {
  if (kind < 1.5) return 0.;
  if (kind < 2.5) { // 보리밭: 밭마다 고랑의 방향이 다르고 사이에 두렁이 있다
    vec2 c = p * 3., f = fract(c), e = min(f, 1. - f);
    float turn = step(.5, fract(dot(mod(floor(c), 3.), vec2(.37, .61))));
    return smoothstep(.1, .8, sin(mix(f.x, f.y, turn) * 88.)) * smoothstep(.03, .05, min(e.x, e.y));
  }
  if (kind < 3.5) { // 다랑이논: 높낮이를 따라 굽이치는 논두렁
    float l = fract(h * 4.);
    return smoothstep(.0, .03, l) * smoothstep(.14, .1, l) * .8 + (1. - l) * .3;
  }
  if (kind < 4.5) { // 도시: 큰길과 골목
    vec2 e = abs(fract(p * 3.) - .5), a = abs(fract(p * 9.) - .5);
    return max(smoothstep(.44, .455, max(e.x, e.y)), smoothstep(.45, .47, max(a.x, a.y)) * .4);
  }
  if (kind < 5.5) return smoothstep(.035, .01, abs(fract(h * 3. + .5) - .5)) + smoothstep(.55, .1, h) * .45; // 빙하: 푸른 금과 골
  return smoothstep(.56, .47, h); // 하늘 밖: 구름 사이로 보이는 바다
}
void main() {
  vec2 q = vW.xz - uBall.xy, p1 = q * uScale.x + uOff.xy, p2 = q * uScale.y + uOff.zw;
  vec4 a = texture2D(uNoise, p1), b = texture2D(uNoise, p2), m = mix(a, b, uBlend);
  float d = length(vW.xz - uEye.xz), near = 1. - smoothstep(10., 46., d), bank = smoothstep(7.6, 10.5, abs(vW.x));
  float edge = uWave.z - length(vW.xz - uWave.xy), fresh = step(0., edge), kind = mix(uKind.y, uKind.x, fresh);
  vec3 land = mix(uland0, uland, fresh), dip = mix(udip0, udip, fresh), mark = mix(umark0, umark, fresh);
  // 눈결의 기울기: 해 쪽은 밝고 등진 쪽은 푸르다
  float relief = (m.r - .5) * 1.5 + (m.g - .5) * mix(.25, .95, near);
  float line = mix(marks(p1, a.a, kind), marks(p2, b.a, kind), smoothstep(.35, .65, uBlend)) * (1. - smoothstep(18., 48., d));
  vec3 c = mix(mix(land, mark, line), dip, clamp(.2 - relief + bank * .12, 0., 1.));
  c += (uSunCol - c) * max(0., relief - .32) * .5;
  // 번져 나가는 앞머리
  c = mix(c, uGold, uWave.w * smoothstep(-.4, 0., edge) * smoothstep(1.2 + uWave.z * .09, .3, edge));
  // 공이 눌러앉은 자리
  float r = length((vW.xz - uBall.xy) * vec2(1., 1.12)) / uBall.w;
  c = mix(c, uCast * .86, uBall.z * smoothstep(1.18, .3, r) * .8);
  gl_FragColor = vec4(air(c, fogAt(vW), awayAt(vW)), 1.);
}`,
  });
}
/** n 단계의 땅으로 바꾼다. 여태의 땅은 옛 땅이 된다. */
export function setLand(material, n) {
  const u = material.uniforms;
  for (const k of ["land", "dip", "mark"]) {
    u["u" + k + "0"].value.copy(u["u" + k].value);
    u["u" + k].value.set(...MOODS[n][k]);
  }
  u.uKind.value.set(n, u.uKind.value.x);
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
  gl_FragColor = vec4(tinge(c, vD), max(inside * .92, rim * .85) * vA.y);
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
/** 눈가루 뭉치: 동그라미 다섯이 엉긴 구름. 나이가 들면(0~1) 덩이가 하나씩 쪼그라들며 흩어진다. 주인공(uHero: x, y, z, 반지름)을 가리는 큰 덩이는 잘게 줄어든다. */
export function puffMaterial(U) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uPx: { value: 800 }, uHero: { value: new THREE.Vector4(0, 1, 0, 1) } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute float aSize;
attribute vec3 aLook; // 투명도, 나이, 씨앗
uniform float uPx;
uniform vec4 uHero;
varying vec4 vL;
varying vec2 vA;
${AIR}
void main() {
  vec4 v = viewMatrix * vec4(position, 1.), hero = viewMatrix * vec4(uHero.xyz, 1.);
  float z = max(.1, -v.z), body = -uHero.w / hero.z,
    over = smoothstep(body + aSize * .5 / z, body * .5, distance(v.xy / z, -hero.xy / hero.z)) * step(hero.z, v.z),
    size = mix(aSize, min(aSize, .2), over);
  vL = vec4(aLook, smoothstep(1.6, 5., z)); // 마지막 칸: 카메라 코앞이면 옅게
  vA = vec2(fogAt(position), awayAt(position));
  gl_Position = projectionMatrix * v;
  // 깊이만 반지름만큼 앞으로: 땅에 반쯤 잘려 보이지 않게
  vec4 near = projectionMatrix * vec4(v.xy, min(-.35, v.z + size * .6), 1.);
  gl_Position.z = near.z / near.w * gl_Position.w;
  gl_PointSize = min(420., size * uPx / z);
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
/** 이어 붙는 잡음 한 장(256²). r 큰 눈결, g 잔물결, b 별 알갱이, a 높낮이. 해 쪽 기울기를 미리 구워 둬서 셰이더는 읽기만 한다. 오래 걸려서 쉬엄쉬엄 만든다. */
export function* noiseTexture() {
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
  const field = function* (layers) {
    const f = new Float32Array(N * N);
    for (const [nx, ny, amp, seed] of layers) {
      const W = Math.max(nx, ny),
        L = lattice(W, seed),
        at = (i, j) => L[(j % ny) * W + (i % nx)];
      for (let y = 0; y < N; y++) {
        if (y % 64 === 0) yield;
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
    }
    return f;
  };
  const big = yield* field([[4, 5, 1, 1], [9, 11, 0.45, 2], [19, 23, 0.2, 3]]),
    ripple = yield* field([[9, 34, 1, 4], [21, 60, 0.5, 5], [44, 90, 0.22, 6]]);
  yield;
  const grain = lattice(N, 9),
    low = big.reduce((p, q) => Math.min(p, q)),
    tall = big.reduce((p, q) => Math.max(p, q)) - low;
  const slope = (f, x, y, k) => Math.max(0, Math.min(1, 0.5 + (f[y * N + x] - f[wrap(y + 2) * N + wrap(x - 2)]) * k)); // 왼쪽 앞에서 오는 빛
  for (let y = 0; y < N; y++) {
    if (y % 64 === 0) yield;
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      d.set([255 * slope(big, x, y, 3.2), 255 * slope(ripple, x, y, 0.9), 255 * grain[i], (255 * (big[i] - low)) / tall], i * 4);
    }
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
