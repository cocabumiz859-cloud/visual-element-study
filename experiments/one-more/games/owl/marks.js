// 들판에 남는 것: 잡힌 자리마다 핀 무궁화, 내 최고 기록의 깃발, 50m 말뚝.
import { css, mix } from "./paint.js";
import { drawFlower, PINK } from "./flower.js";
import { ease, clamp } from "../../core/kit.js";
import { FLARE } from "./palette.js";

const { sin, max, floor } = Math;
const SIGN_NEAR = 2.9; // 카메라에 이보다 가까운 말뚝은 그리지 않는다(화면 구석을 다 가린다)
const FONT = '"Black Han Sans", sans-serif';

/** 이 접속 동안 잡힌 자리들(m). 새로 고치기 전까지 남는다. */
export const graves = [];

/** 꽃대 색: 시각에 맞춰 살짝 물든다 */
export const stems = (p, lit) => ({
  stem: lit > 0.5 ? "#35564a" : css(mix(p.grassA, "#2f6b4a", 0.5)),
  stemHi: css(mix(p.tip, "#7fb87a", 0.5)),
});

/**
 * field.things() 에 끼울 목록. M = 1m 의 세계 크기, x = 지금 달린 거리(m), fresh = 방금 핀 꽃은 따로 그리므로 뺀다,
 * planted = 신기록의 깃발을 꽂은 뒤 흐른 시간(음수면 없음)
 */
export function marks({ M, x, t, best, p, lit, fresh, dawn, cz, planted }) {
  const out = [],
    hue = stems(p, lit);
  graves.forEach((m, i) => {
    if (fresh && i === graves.length - 1) return;
    const side = i % 2 ? 1 : -1;
    out.push({
      z: m * M,
      x: side * (0.55 + ((i * 0.37) % 0.4)),
      draw: (g, sx, sy, k) => drawFlower(g, sx, sy, k * 0.95, { ...hue, sway: sin(t * 1.8 + i) * 0.12 }),
    });
  });
  const n0 = max(1, floor(x / 50));
  for (let n = n0; n < n0 + 3; n++)
    out.push({
      z: n * 50 * M,
      x: 1.08,
      draw: (g, sx, sy, k, d) => d > SIGN_NEAR && milestone(g, sx, sy, k, d < 26 ? n * 50 : "", p, lit),
    });
  if (planted > 0) out.push({ z: cz + 0.5, x: -1.25, draw: (g, sx, sy, k) => flag(g, sx, sy, k * ease.outBack(clamp(planted / 0.25)), t, p) });
  else if (best) out.push({ z: best * M, x: -1.05, draw: (g, sx, sy, k) => flag(g, sx, sy, k, t, p) });
  if (dawn >= 0) {
    // 새벽: 길을 따라 무궁화가 줄줄이 핀다(결과 글자를 가리지 않게 쥐 바로 뒤에서부터)
    for (let i = 0; i < 46; i++) {
      const open = clamp((dawn - 0.12 - i * 0.016) / 0.35),
        side = i % 2 ? 1 : -1;
      if (open > 0)
        out.push({
          z: cz - 0.6 + i * 0.55,
          x: side * (0.8 + ((i * 0.618) % 1) * 1.7),
          draw: (g, sx, sy, k) =>
            drawFlower(g, sx, sy, k * (0.7 + ((i * 0.37) % 0.4)), {
              ...hue,
              open: ease.outBack(open, 1.4),
              sway: sin(t * 2 + i) * 0.14,
            }),
        });
    }
  }
  return out;
}

/** 50m 마다 선 나무 말뚝 */
function milestone(g, x, y, k, label, p, lit) {
  g.save();
  g.translate(x, y);
  g.scale(k / 100, k / 100);
  g.fillStyle = css(mix(p.soilNear, p.grassB, 0.3));
  g.fillRect(-5, -78, 10, 80);
  g.fillStyle = lit > 0.5 ? css(FLARE.shade) : css(mix(p.belly, p.grassA, 0.18));
  g.beginPath();
  g.moveTo(-30, -106);
  g.lineTo(28, -108);
  g.lineTo(30, -72);
  g.lineTo(-29, -70);
  g.fill();
  if (label) {
    g.fillStyle = lit > 0.5 ? css(FLARE.fieldFar) : css(p.stripe);
    g.font = `27px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, 0, -88, 54);
  }
  g.restore();
}

/** 내 최고 기록 자리의 분홍 깃발 */
function flag(g, x, y, k, t, p) {
  const wave = (u) => sin(t * 9 - u * 5) * 0.07 * u,
    N = 6;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.strokeStyle = css(p.belly);
  g.lineWidth = 0.05;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -1.95);
  g.stroke();
  g.fillStyle = PINK;
  g.beginPath();
  for (let i = 0; i <= N; i++) g.lineTo(i * 0.15, -1.95 + i * 0.045 + wave(i / N));
  for (let i = N; i >= 0; i--) g.lineTo(i * 0.15, -1.32 - i * 0.045 + wave(i / N));
  g.fill();
  g.restore();
}
