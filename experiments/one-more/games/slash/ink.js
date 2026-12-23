// 붓과 먹. 납작한 도형을 그린 뒤 "먹이기"(inkify)를 거치면 가장자리가 살아 있는 붓 자국이 된다.
// 도형의 색 채널에 정보를 실어 보낸다:  R = 마름(비백)  G = 옅음  B = 결의 방향(0..π)
import { TAU, clamp, lerp } from "../../core/kit.js";

export const PAPER = "#f4f3ee", INK = "#141414", RED = "#e0301e";
export const canvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

// ---- 노이즈: 256×256 표를 부드럽게 이어 읽는다(0..1, 이음매 없음)
const N = 256, T = new Float32Array(N * N);
{
  let r = 20240607;
  for (let i = 0; i < T.length; i++) {
    r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff;
    T[i] = ((r >>> 8) & 0xffff) / 65535;
  }
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = T[y0 + x0], b = T[y1 + x0];
  return (a + (T[y0 + x1] - a) * fx) * (1 - fy) + (b + (T[y1 + x1] - b) * fx) * fy;
}
/** 재현되는 난수 하나. */
export function dice(seed) {
  let r = (seed * 7919 + 13) | 0;
  return (a = 1, b) => {
    r = (r + 0x6d2b79f5) | 0;
    let t = Math.imul(r ^ (r >>> 15), 1 | r);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const v = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return b === undefined ? v * a : a + v * (b - a);
  };
}
/** 도형에 칠할 색: 마름 dry, 옅음 pale, 결의 방향 ang(라디안) */
export const load = (dry = 0, pale = 0, ang = 0) => {
  let a = ang % Math.PI;
  if (a < 0) a += Math.PI;
  return `rgb(${Math.round(clamp(dry) * 255)},${Math.round(clamp(pale) * 255)},${Math.round((a / Math.PI) * 255)})`;
};

const COS = new Float32Array(256), SIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  COS[i] = Math.cos((i / 255) * Math.PI);
  SIN[i] = Math.sin((i / 255) * Math.PI);
}
const smooth = (a, b, v) => {
  const t = v <= a ? 0 : v >= b ? 1 : (v - a) / (b - a);
  return t * t * (3 - 2 * t);
};
/**
 * 도형을 붓 자국으로 바꾼 새 캔버스를 돌려준다.
 *   px  붓털 하나의 굵기(픽셀). 그림 크기에 맞춘다   rough 가장자리 흔들림(px 배수)
 *   wash 먹의 농담 차이   streak 결이 비치는 정도   color [r,g,b]
 */
export function inkify(src, { px = 2, rough = 1, seed = 0, color = [20, 20, 20], wash = 0.14, streak = 0.12 } = {}) {
  const w = src.width;
  const h = src.height;
  const D = src.getContext("2d").getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const og = out.getContext("2d");
  const I = og.createImageData(w, h);
  const O = I.data;
  const f1 = 1 / (px * 12), f2 = 1 / (px * 3); // 가장자리를 흔드는 큰 물결과 잔물결의 촘촘함
  const m1 = px * 3 * rough, m2 = px * 1.1 * rough; // 그 두 물결의 높이
  const far = Math.ceil((m1 + m2) * 0.5) + 1; // 흔들려도 여기까지만 번진다
  const ox = (seed * 17.3) % 251, oy = (seed * 9.7) % 241;
  const W4 = w * 4; // 한 줄의 길이
  const A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : D[y * W4 + x * 4 + 3]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * W4 + x * 4;
      if (!D[o + 3]) {
        // 둘레가 비었으면 건너뛴다
        const l = Math.max(0, x - far) * 4;
        const r = Math.min(w - 1, x + far) * 4;
        const u = Math.max(0, y - far) * W4;
        const d = Math.min(h - 1, y + far) * W4;
        const c = y * W4;
        const cross = D[c + l + 3] | D[c + r + 3] | D[u + x * 4 + 3] | D[d + x * 4 + 3];
        if (!(cross | D[u + l + 3] | D[u + r + 3] | D[d + l + 3] | D[d + r + 3])) continue;
      }
      // 가장자리: 읽는 자리를 물결치게 어긋나게 해서 윤곽을 붓 자국처럼 흔든다
      const gx =
        x + (noise(x * f1 + ox, y * f1 + oy) - 0.5) * m1 + (noise(x * f2 + ox + 11, y * f2 + oy + 5) - 0.5) * m2;
      const gy =
        y + (noise(x * f1 + oy + 71, y * f1 + ox + 33) - 0.5) * m1 + (noise(x * f2 + 47 + oy, y * f2 + 91 + ox) - 0.5) * m2;
      const xi = Math.floor(gx), yi = Math.floor(gy), fx = gx - xi, fy = gy - yi;
      const a0 = A(xi, yi), a1 = A(xi + 1, yi), a2 = A(xi, yi + 1), a3 = A(xi + 1, yi + 1);
      const al = (a0 + (a1 - a0) * fx) * (1 - fy) + (a2 + (a3 - a2) * fx) * fy;
      if (al < 1) continue;
      // 네 이웃 가운데 실제로 칠해진 칸에서 마름·옅음·결을 읽는다
      const i = (a0 || a1 ? yi : yi + 1) * W4 + (a0 || (!a1 && a2) ? xi : xi + 1) * 4;
      const dry = D[i] / 255, pale = D[i + 1] / 255;
      const c = COS[D[i + 2]], s = SIN[D[i + 2]];
      const u = (x * c + y * s) / px, v = (-x * s + y * c) / px; // 결을 따라 / 결을 가로질러
      // 결을 따라 길게 늘어난 노이즈. 마름보다 높은 곳만 먹이 묻는다(비백)
      const n =
        noise(u * 0.018 + ox, v * 0.36 + oy) * 0.56 +
        noise(u * 0.045 + oy, v * 0.95 + ox) * 0.34 +
        noise(u * 0.4, v * 0.9 + 7) * 0.1;
      const k = dry > 0.02 ? smooth(dry - 0.13, dry - 0.01, n * 1.16 - 0.08) : 1;
      const tone = (1 - pale) * (1 - streak * (1 - n) - wash * noise(x * f1 * 0.6 + 9 + ox, y * f1 * 0.6 + 3));
      O[o] = color[0];
      O[o + 1] = color[1];
      O[o + 2] = color[2];
      O[o + 3] = al * k * tone;
    }
  og.putImageData(I, 0, 0);
  return out;
}
/** 같은 모양을 다른 색으로. */
export function tint(src, color) {
  const c = canvas(src.width, src.height), g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---- 도형 그리기(단위 좌표). g 는 이미 단위 크기로 확대되어 있어야 한다
/** 점들을 부드럽게 지나는 닫힌 덩어리. */
export function blob(g, p, fill) {
  const n = p.length;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = p[(i + n - 1) % n], b = p[i % n];
    const c = p[(i + 1) % n], d = p[(i + n - 2) % n];
    if (!i) {
      g.moveTo(b[0], b[1]);
      continue;
    }
    g.bezierCurveTo(
      a[0] + (b[0] - d[0]) / 6, a[1] + (b[1] - d[1]) / 6, b[0] - (c[0] - a[0]) / 6, b[1] - (c[1] - a[1]) / 6,
      b[0], b[1],
    );
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
/** 점들을 지나는 붓 선. w(t) 굵기, dry(t)·pale(t) 마름과 옅음. 결은 선을 따라간다. */
export function line(g, p, w, dry = 0, pale = 0, steps = 26) {
  const W = typeof w === "function" ? w : () => w;
  const Y = typeof dry === "function" ? dry : () => dry;
  const L = typeof pale === "function" ? pale : () => pale;
  const n = p.length - 1;
  let q = null;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k, f2 = f * f, f3 = f2 * f;
    const a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(n, k + 2)];
    // 네 점을 지나는 매끈한 곡선(캣멀-롬)
    const at = (j) =>
      0.5 *
      (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f3);
    const x = at(0), y = at(1);
    if (q) {
      g.strokeStyle = load(Y(t), L(t), Math.atan2(y - q[1], x - q[0]));
      g.lineWidth = Math.max(0.05, W(t));
      g.beginPath();
      g.moveTo(q[0], q[1]);
      g.lineTo(x, y);
      g.stroke();
    }
    q = [x, y];
  }
}

// ---- 큰 획: 왼쪽에서 오른쪽으로 그은 붓 자국. 시작은 뭉툭하고 진하며, 끝은 마르고 갈라진다
/** len×wid 픽셀. 여백 pad 가 둘레에 붙어 있다(돌려준 캔버스의 .pad). */
export function strokeArt(len, wid, { seed = 1, dry = 0.5, px = 2 } = {}) {
  const pad = Math.ceil(wid * 0.3);
  const c = canvas(len + pad * 2, wid + pad * 2);
  const g = c.getContext("2d", { willReadFrequently: true });
  const r = dice(seed);
  const mid = c.height / 2;
  const bend = r(-0.07, 0.07) * wid;
  const flip = r() < 0.5 ? 1 : -1;
  const S = 110, V = 14; // 길이로 110칸, 폭으로 14가닥
  // 붓의 반폭: 처음 닿을 때 벌어지고, 가운데서 살짝 가늘어졌다가, 끝에서 다시 퍼진다
  const half = (t) =>
    (wid / 2) *
    (0.7 + 0.3 * smooth(0, 0.05, t)) *
    (1 - 0.26 * smooth(0.12, 0.6, t) + 0.1 * smooth(0.7, 1, t)) *
    (1 + 0.16 * (noise(t * 5 + seed * 5, 3) - 0.5));
  for (let i = 0; i < S; i++) {
    const t = (i / S) ** 1.35;
    const x = pad + t * len;
    const h = half(t);
    const y = mid + Math.sin(t * Math.PI) * bend;
    const wide = (((i + 1) / S) ** 1.35 - t) * len + 1;
    for (let j = 0; j < V; j++) {
      // 한쪽 가장자리는 젖어 매끈하고, 다른 쪽은 말라 거칠다
      const v = ((j + 0.5) / V) * 2 - 1;
      const edge = smooth(0.35, 1, v * flip) * 0.34 + smooth(0.8, 1, -v * flip) * 0.12;
      const tail = 0.5 * smooth(0.9, 1, t + 0.05 * (noise(j * 0.9 + seed, 9) - 0.5)); // 끝은 가닥마다 다르게 갈라진다
      const d = t < 0.035 ? 0.02 : 0.1 + edge * smooth(0.02, 0.3, t) + dry * smooth(0.05, 1, t) ** 1.1 + tail;
      g.fillStyle = load(d, 0.1 * t, 0);
      g.fillRect(x, y + (v - 1 / V) * h, wide, (h * 2) / V + 1);
    }
  }
  const dot = (x, y, a) => {
    g.fillStyle = load(0);
    g.beginPath();
    g.arc(x, y, a, 0, TAU);
    g.fill();
  };
  // 처음 꾹 누른 자리
  g.fillStyle = load(0.02);
  g.beginPath();
  g.ellipse(pad + wid * 0.12, mid, wid * 0.24, wid * 0.44, flip * 0.3, 0, TAU);
  g.fill();
  // 튄 방울
  for (let i = 0; i < 16; i++)
    dot(pad + r(-0.25, 0.9) * wid, mid + (r() < 0.5 ? -1 : 1) * wid * r(0.45, 0.72), wid * r(0.004, 0.024));
  for (let i = 0; i < 10; i++) dot(pad + len * r(0.75, 1.02), mid + wid * r(-0.5, 0.5), wid * r(0.004, 0.018));
  return Object.assign(inkify(c, { px, rough: 0.9, seed: seed * 3.1, wash: 0.03, streak: 0.13 }), { pad, len });
}

/** 칼자국: 양 끝은 바늘처럼 가늘고 가운데가 두툼하다. 화면을 가로지르는 한 줄에 쓴다. */
export function slitArt(len, wid, { seed = 1, px = 2, color } = {}) {
  const c = canvas(len, wid * 1.5);
  const g = c.getContext("2d", { willReadFrequently: true });
  const S = 160, V = 12, mid = c.height / 2;
  for (let i = 0; i < S; i++) {
    const t = (i + 0.5) / S;
    const h = (wid / 2) * Math.sin(Math.PI * t) ** 0.8 * (1 + 0.35 * (noise(t * 9 + seed, 5) - 0.5));
    const y = mid + (noise(t * 3 + seed, 1) - 0.5) * wid * 0.3;
    for (let j = 0; j < V; j++) {
      const v = ((j + 0.5) / V) * 2 - 1;
      const d = 0.04 + 0.36 * smooth(0.45, 1, Math.abs(v)) + 0.5 * smooth(0.55, 1, t) * smooth(-0.4, 1, v);
      g.fillStyle = load(d, 0, 0);
      g.fillRect((i / S) * len, y + (v - 1 / V) * h, len / S + 1, (h * 2) / V + 1);
    }
  }
  return inkify(c, { px, rough: 1.1, seed: seed * 5.3, wash: 0.05, streak: 0.08, color });
}

// ---- 먹 얼룩: 오른쪽으로 튄 모양
export function splatArt(size, seed = 1) {
  const c = canvas(size, size);
  const g = c.getContext("2d", { willReadFrequently: true });
  const r = dice(seed);
  const R0 = size * r(0.1, 0.135);
  const cx = size * 0.34;
  const cy = size / 2;
  const dot = (x, y, a, p = 0, a2 = a, rot = 0) => {
    g.fillStyle = load(0, p);
    g.beginPath();
    g.ellipse(x, y, a2, a, rot, 0, TAU);
    g.fill();
  };
  // 가운데 덩어리: 뒤는 둥글고 앞은 찢어진다
  g.fillStyle = load(0, 0);
  g.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * TAU;
    const f = Math.max(0, Math.cos(a));
    const lump = 0.5 * noise(Math.cos(a) * 1.5 + seed * 3.3, Math.sin(a) * 1.5 + seed);
    const q = R0 * (0.72 + lump + f * f * 1.1 * noise(a * 3.4 + 40, seed * 2.1));
    g[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.92);
  }
  g.fill();
  // 튀어 나간 줄기: 뿌리는 굵고 끝에 방울
  const rays = Math.round(r(13, 20));
  for (let i = 0; i < rays; i++) {
    const front = i < rays * 0.75;
    const a = front ? (r() + r() - 1) * 0.95 : r(-Math.PI, Math.PI);
    const L = R0 * (front ? r(1.5, 4.6) * (1 - Math.abs(a) * 0.42) : r(1.05, 1.8));
    const w0 = R0 * r(0.2, 0.5);
    const x1 = cx + Math.cos(a) * L, y1 = cy + Math.sin(a) * L; // 줄기 끝
    const nx = -Math.sin(a), ny = Math.cos(a);
    const mx = lerp(cx, x1, 0.5), my = lerp(cy, y1, 0.5), th = 0.16; // 가운데는 뿌리의 0.16배로 가늘게
    g.fillStyle = load(0, 0);
    g.beginPath();
    g.moveTo(cx + nx * w0, cy + ny * w0);
    g.quadraticCurveTo(mx + nx * w0 * th, my + ny * w0 * th, x1, y1);
    g.quadraticCurveTo(mx - nx * w0 * th, my - ny * w0 * th, cx - nx * w0, cy - ny * w0);
    g.fill();
    const b = R0 * r(0.06, 0.2);
    dot(x1, y1, b, 0, b * r(1, 1.9), a);
    if (r() < 0.7) {
      const x2 = cx + Math.cos(a) * L * r(1.12, 1.45), y2 = cy + Math.sin(a) * L * r(1.1, 1.4);
      dot(x2, y2, b * r(0.3, 0.6), 0, b * r(0.4, 1.1), a);
    }
  }
  // 잔방울
  for (let i = 0; i < 34; i++) {
    const a = (r() + r() + r() - 1.5) * 1.3, L = R0 * r(1.4, 4.9);
    dot(cx + Math.cos(a) * L, cy + Math.sin(a) * L, R0 * r(0.012, 0.06));
  }
  return inkify(c, { px: Math.max(1, size / 190), rough: 1, seed: seed * 2.7, wash: 0.22, streak: 0 });
}
