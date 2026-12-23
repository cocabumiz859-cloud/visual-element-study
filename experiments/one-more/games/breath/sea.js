// 물빛. 깊이에 따른 색, 빛기둥, 멀리 있는 바위기둥, 진주 빛의 번짐을 낮은 해상도의 WebGL 로 그린다.
// 다른 그림(2D 캔버스) 밑에 따로 깔린 캔버스라, 자바스크립트가 GPU 를 기다리지 않는다. 늘려 붙이는 일은 브라우저가 한다.
// 물은 원래 흐릿하니 낮은 해상도가 오히려 자연스럽다. WebGL 이 없으면 2D 캔버스에 깊이 색만 칠한다.
import { clamp, lerp } from "../../core/kit.js";
import { seeded } from "../../core/dsp.js";

/**
 * 그림에서 수면이 놓이는 높이. 곧게 솟는 해녀의 정수리가 수면에 닿는 순간이 규칙의 y = 0 이다.
 * 그래서 결과의 "수면까지 0.1m" 는 눈에 보이는 그대로다: 머리가 정말 그만큼 물에 잠겨 있다.
 */
export const TOP = -0.7;
export const PEARL = [255, 214, 190]; // 진주의 살빛
const PIXELS = 60000; // 물빛 캔버스의 픽셀 수
const SHARP = 0.42; // 화면 1px 에 물빛 캔버스 몇 px 까지 쓸지
const LAMPS = 7; // 한 번에 번질 수 있는 진주 빛의 수
const DEEP = 66; // 색 띠가 담는 깊이(m)
const GRAIN = 128; // 잡음 그림의 한 변

const RAMP = [
  // [깊이 m, 색]
  [0, "#63c9bf"],
  [1.6, "#35aead"],
  [5, "#1597a0"],
  [10, "#107f8b"],
  [17, "#0d6877"],
  [26, "#0a4c5e"],
  [35, "#073548"],
  [45, "#042331"],
  [56, "#021722"],
  [66, "#010f17"],
].map(([d, c]) => [d, [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))]);

/** 깊이 d(m) 의 물빛 [r,g,b] 0..255 */
export function water(d) {
  let i = 0;
  while (i < RAMP.length - 2 && d > RAMP[i + 1][0]) i++;
  const [a, A] = RAMP[i],
    [b, B] = RAMP[i + 1],
    k = clamp((d - a) / (b - a));
  return A.map((v, j) => lerp(v, B[j], k));
}
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mixc = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

const VERT = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }";
const FRAG = `precision highp float;
uniform vec2 uRes, uCam, uHalf;
uniform float uT, uTop, uShine, uLand;
uniform int uCount;
uniform sampler2D uRamp, uNoise;
uniform vec4 uLamp[${LAMPS}];
uniform vec3 uHer;

// 무작위 값이 깔린 작은 그림에서 읽는 부드러운 잡음. 픽셀마다 사인으로 만드는 것보다 훨씬 싸다
float dot1(float n, float row){ return texture2D(uNoise, vec2(n + .5, row + .5) / ${GRAIN}.).r; }
vec2 soft(vec2 p){ vec2 i = floor(p), f = p - i; return (i + f * f * (3. - 2. * f) + .5) / ${GRAIN}.; }
float n2(vec2 p){ return texture2D(uNoise, soft(p)).r; }
float n1(float x, float row){ return texture2D(uNoise, vec2(soft(vec2(x, 0.)).x, (row + .5) / ${GRAIN}.)).r; }
vec3 ramp(float d){ return texture2D(uRamp, vec2(clamp(d / ${DEEP}., .004, .996), .5)).rgb; }

// 멀리 선 주상절리: 큰 덩어리마다 높이가 다르고 그 안의 기둥도 조금씩 다르다. 돌려주는 값 = (덮는 정도, 밝기)
vec2 stack(vec2 q, float w, float par, float row){
  float B = w * 11., bi = floor(q.x / B), ci = floor(q.x / w), fx = q.x / w - ci;
  float mid = .5 + .3 * (dot1(bi, row + 1.) - .5), off = abs((ci + .5) * w / B - bi - mid) * 2.;
  float top = par * mix(4., 66., dot1(bi, row)) + off * sqrt(off) * w * 7. + (dot1(ci, row + 2.) - .5) * w * 2.2;
  float face = mix(1., .8, smoothstep(.3, .36, fx)) * mix(1., .8, smoothstep(.68, .74, fx)), in_ = max(q.y - top, 0.);
  return vec2(smoothstep(0., .12, q.y - top) * exp(-in_ * .05), face * (1. + .55 * exp(-in_ * 2.4)));
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes, p = uCam + vec2(uv.x * 2. - 1., 1. - uv.y * 2.) * uHalf;
  float d = p.y - uTop, D = max(d, 0.);
  vec3 c = ramp(d) * (.93 + .14 * n2(p * .16 + vec2(uT * .03, 0.)));

  // 멀고 가까운 바위기둥 세 겹
  for (int i = 0; i < 3; i++) {
    float k = float(i), par = .22 + .17 * k;
    vec2 q = uCam * par + (p - uCam); q.x += k * 37. + uLand;
    vec2 s = stack(q, .4 + .16 * k, par, k * 5. + 3.);
    c = mix(c, ramp(d + 2. + k * 2.5) * (.9 - .13 * k) * s.y, s.x * (.42 + .15 * k) * smoothstep(-.5, 7., d));
  }

  // 빛기둥: 비스듬히 내려오며 흔들린다
  float sl = p.x + d * .3 - uCam.x * .35;
  float b = n1(sl * .42 + uT * .11, 40.) * .6 + n1(sl * 1.27 - uT * .17, 41.) * .32 + n1(sl * 3.1 + uT * .3, 42.) * .12;
  c += vec3(.40, .70, .58) * smoothstep(.5, .86, b) * exp(-D / 12.) * (1. - exp(-D * .8)) * (.36 + .5 * uShine);

  // 물속에서 올려다본 수면: 가까울수록 크게, 멀수록 잘게 일렁인다
  if (d < 4.3 && d > -.6) {
    float z = 1. / (4.5 - D), f = 1. - D / 4.3;
    vec2 q = vec2((p.x - uCam.x * .6) * z * 5.5, z * 15.);
    float w = n2(q * vec2(1., 1.4) + vec2(uT * .4, uT * .9)) * .58 + n2(q * vec2(2.1, 2.6) - vec2(uT * .7, uT * .6)) * .5;
    c += vec3(.50, .80, .73) * smoothstep(.52, .86, w) * f * f * (.6 + .6 * uShine);
  }
  c += vec3(.55, .80, .70) * exp(-D * .55) * (.08 + .5 * uShine);

  // 해녀 둘레의 여린 빛
  vec2 e = p - uHer.xy;
  c += vec3(.10, .40, .42) * uHer.z * exp(-dot(e, e) * .12);
  // 진주 빛의 번짐. 물은 붉은빛부터 삼킨다: 가까이는 살빛, 멀리는 옥빛
  for (int i = 0; i < ${LAMPS}; i++) {
    if (i >= uCount) break;
    vec4 L = uLamp[i]; e = (p - L.xy) / L.z;
    float far = exp(-dot(e, e) * 2.2), near = far * far * far;
    c += L.w * (vec3(1., .60, .40) * (near * near * near * far * .55 + near * .3) + vec3(.10, .44, .43) * far * .5);
  }
  c += (texture2D(uNoise, gl_FragCoord.xy / ${GRAIN}. + fract(uT * 7.)).r - .5) / 160.; // 색 띠가 층지지 않게
  gl_FragColor = vec4(c, 1.);
}`;

export class Sea {
  /** canvas = 물만 그릴 캔버스(맨 아래에 깔린다) */
  constructor(canvas) {
    this.c = canvas;
    this.land = 0;
    this.lamps = new Float32Array(LAMPS * 4);
    try {
      this.#start();
    } catch (e) {
      console.info("WebGL 없이 그립니다:", e.message);
      this.gl = null;
    }
  }
  #start() {
    const gl = this.c.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) throw new Error("쓸 수 없음");
    const shader = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const P = gl.createProgram();
    gl.attachShader(P, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(P, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
    gl.useProgram(P);
    // 화면을 덮는 삼각형 하나
    const at = gl.getAttribLocation(P, "a");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    // 그림 둘: 깊이 색 띠, 잡음
    const picture = (unit, w, h, wrap, color) => {
      const px = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) px.set([...color(i), 255], i * 4);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, wrap);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    };
    const r = seeded(20261);
    picture(0, 256, 1, gl.CLAMP_TO_EDGE, (i) => water((i / 255) * DEEP));
    picture(1, GRAIN, GRAIN, gl.REPEAT, () => {
      const v = r() * 255;
      return [v, v, v];
    });
    this.u = {};
    for (const k of ["uRes", "uCam", "uHalf", "uT", "uTop", "uShine", "uLand", "uCount", "uLamp", "uHer", "uRamp", "uNoise"])
      this.u[k] = gl.getUniformLocation(P, k);
    gl.uniform1i(this.u.uRamp, 0);
    gl.uniform1i(this.u.uNoise, 1);
    gl.uniform1f(this.u.uTop, TOP);
    this.gl = gl;
  }
  resize(W, H) {
    const k = Math.min(SHARP, Math.sqrt(PIXELS / (W * H)));
    this.c.width = Math.max(2, Math.round(W * k));
    this.c.height = Math.max(2, Math.round(H * k));
    this.gl?.viewport(0, 0, this.c.width, this.c.height);
  }
  /** 물을 칠한다. g 는 WebGL 이 없을 때만 쓴다. cam={x,y,hw,hh}(m), her={x,y,k}, lamps=Lamps, shine=수면이 환해지는 정도 */
  draw(g, W, H, cam, t, her, lamps, shine) {
    const gl = this.gl,
      u = this.u;
    if (!gl || gl.isContextLost()) {
      const q = g.createLinearGradient(0, 0, 0, H);
      for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, rgb(water(cam.y - cam.hh + (i / 4) * cam.hh - TOP)));
      g.fillStyle = q;
      g.fillRect(0, 0, W, H);
      return;
    }
    lamps.strongest(LAMPS);
    const n = Math.min(LAMPS, lamps.n),
      L = this.lamps;
    for (let i = 0; i < n; i++) {
      const l = lamps.list[i];
      L[i * 4] = l.x;
      L[i * 4 + 1] = l.y;
      L[i * 4 + 2] = l.r;
      L[i * 4 + 3] = l.k;
    }
    gl.uniform2f(u.uRes, this.c.width, this.c.height);
    gl.uniform2f(u.uCam, cam.x, cam.y);
    gl.uniform2f(u.uHalf, cam.hw, cam.hh);
    gl.uniform1f(u.uT, t % 600);
    gl.uniform1f(u.uShine, shine);
    gl.uniform1f(u.uLand, this.land);
    gl.uniform1i(u.uCount, n);
    gl.uniform4fv(u.uLamp, L);
    gl.uniform3f(u.uHer, her.x, her.y, her.k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  destroy() {
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
