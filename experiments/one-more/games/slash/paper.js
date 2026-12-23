// 종이와 그 위에 남는 것: 화선지 결, 먼 산, 먹 자국이 쌓이는 층, 낙관.
import { TAU, lerp } from "../../core/kit.js";
import { PAPER, canvas, dice, inkify, load, noise } from "./ink.js";

/** 화선지: 바탕색 + 얼룩덜룩한 농담 + 섬유. */
export function paperArt(W, H, dpr) {
  const c = canvas(W * dpr, H * dpr), g = c.getContext("2d", { alpha: false }), r = dice(5);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, c.width, c.height);

  // 얼룩: 작은 그림을 크게 늘려 부드럽게 번진 농담을 얻는다
  const m = canvas(96, Math.round((96 * H) / W)), mg = m.getContext("2d");
  const I = mg.createImageData(m.width, m.height);
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      const v = noise(x * 0.09, y * 0.09) * 0.6 + noise(x * 0.31 + 9, y * 0.31) * 0.4;
      I.data.set([120, 108, 84, Math.max(0, v - 0.4) * 34], (y * m.width + x) * 4);
    }
  }
  mg.putImageData(I, 0, 0);
  g.imageSmoothingQuality = "high";
  g.drawImage(m, 0, 0, c.width, c.height);

  // 섬유: 짧게 휜 실이 어둡거나 희게 박혀 있다
  g.scale(dpr, dpr);
  g.lineCap = "round";
  const n = Math.round((W * H) / 520);
  for (let i = 0; i < n; i++) {
    const x = r(W), y = r(H), a = r(TAU), L = r(6, 34), b = r(-0.9, 0.9), dark = r() < 0.55;
    const alpha = (dark ? r(0.03, 0.11) : r(0.2, 0.6)).toFixed(3);
    g.strokeStyle = dark ? `rgba(112,98,70,${alpha})` : `rgba(255,255,255,${alpha})`;
    g.lineWidth = r(0.4, 1.1);
    g.beginPath();
    g.moveTo(x, y);
    const mx = x + Math.cos(a) * L * 0.5, my = y + Math.sin(a) * L * 0.5;
    g.quadraticCurveTo(mx, my, x + Math.cos(a + b) * L, y + Math.sin(a + b) * L);
    g.stroke();
  }
  return c;
}

/** 달: 둘레만 옅게 물들여 흰 종이를 달로 남긴다(홍운탁월). */
function moon(g, x, y, R) {
  const l = g.createRadialGradient(x, y, R * 0.98, x, y, R * 2.5);
  l.addColorStop(0, load(0, 0.78));
  l.addColorStop(0.3, load(0, 0.88));
  l.addColorStop(1, load(0, 1));
  g.fillStyle = l;
  g.beginPath();
  g.arc(x, y, R * 2.5, 0, TAU);
  g.arc(x, y, R, 0, TAU, true);
  g.fill();
}
/** 먼 산: 위는 진하고 아래는 안개에 묻히는 옅은 먹 봉우리 세 겹. 반 크기 아래로 그려 번진 맛을 낸다. */
export function hillsArt(W, H, seed = 3) {
  const half = Math.min(0.5, 430 / Math.sqrt(W * H)), c = canvas(W * half, H * half), g = c.getContext("2d", { willReadFrequently: true });
  const w = c.width, h = c.height, wide = W > H, top = wide ? 0.1 : 0.075, r = dice(seed);
  moon(g, w * (wide ? 0.22 : 0.25), h * (wide ? 0.17 : 0.115), Math.min(w, h) * (wide ? 0.125 : 0.155));
  for (let k = 0; k < 3; k++) {
    const base = h * (top + 0.055 * k + 0.05); // 능선의 높이
    const amp = h * (wide ? 0.17 : 0.085) * (1 - k * 0.16); // 봉우리의 높낮이
    const f = (wide ? 3.4 : 2.1) + k * 0.9, o = r(90); // 봉우리 수와 어긋남
    const ridge = (x) => {
      const t = (x / w) * f + o;
      const p = Math.abs(noise(t, k * 7 + 1) - 0.5) * 2;
      const q = noise(t * 2.7, k * 7 + 4);
      const z = noise(t * 9, k * 7 + 2);
      return base + amp * (0.9 - 1.15 * (1 - p) ** 1.6 * (0.55 + q * 0.7) + z * 0.16);
    };
    // 아래로 갈수록 안개에 묻힌다. 앞산일수록 진하다
    const deep = h * (wide ? 0.32 : 0.2), p0 = 0.72 - k * 0.2;
    const l = g.createLinearGradient(0, base - amp * 0.4, 0, base + deep);
    l.addColorStop(0, load(0, p0, 1.1));
    l.addColorStop(0.35, load(0, lerp(p0, 1, 0.5), 1.1));
    l.addColorStop(0.7, load(0, lerp(p0, 1, 0.86), 1.1));
    l.addColorStop(1, load(0, 1, 1.1));
    g.fillStyle = l;
    g.beginPath();
    g.moveTo(0, base + deep);
    for (let x = 0; x <= w; x += 2) g.lineTo(x, ridge(x));
    g.lineTo(w, base + deep);
    g.fill();
  }
  return inkify(c, { px: 1.6, rough: 1.4, seed, wash: 0.35, streak: 0.16 });
}

/** 쌓이는 먹: 마른 자국을 한 장에 새겨 두어, 아무리 많아져도 그리는 값이 같다. */
export class InkLayer {
  size(W, H, k) {
    this.k = k;
    this.c = canvas(W * k, H * k);
    this.g = this.c.getContext("2d");
  }
  clear() {
    this.g?.clearRect(0, 0, this.c.width, this.c.height);
  }
  /** draw(g) 는 단위 좌표로 그린다. U = 단위당 CSS px */
  add(draw, U) {
    const g = this.g;
    g.save();
    g.scale(this.k * U, this.k * U);
    draw(g);
    g.restore();
  }
}

/** 낙관: 고르지 않게 찍힌 주홍 네모에 흰 글씨. */
export function sealArt(px, text, font) {
  const c = canvas(px, px), g = c.getContext("2d", { willReadFrequently: true }), m = px * 0.07;
  g.fillStyle = load(0.16, 0, 0.6);
  g.beginPath();
  g.roundRect(m, m, px - m * 2, px - m * 2, px * 0.09);
  g.fill();
  g.globalCompositeOperation = "destination-out";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = px * 0.035;
  g.lineJoin = "round";
  g.strokeRect(px * 0.145, px * 0.145, px * 0.71, px * 0.71);
  const n = text.length;
  [...text].forEach((ch, i) => {
    g.font = `${px * 0.6}px ${font}`;
    const y = px * (n === 1 ? 0.52 : 0.335 + i * 0.345);
    g.save();
    g.translate(px * 0.5, y);
    g.scale(1.25, 0.82);
    g.fillText(ch, 0, 0);
    g.lineWidth = px * 0.018;
    g.strokeText(ch, 0, 0);
    g.restore();
  });
  return inkify(c, { px: Math.max(1, px / 90), rough: 1.1, seed: 4, color: [224, 48, 30], wash: 0.12, streak: 0.05 });
}
