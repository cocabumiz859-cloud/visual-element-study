// 그림 공용 도구: 색 섞기, 오프스크린에 미리 그리기, 좌우 대칭 경로, 늘 같은 난수.
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgb = (c) => (typeof c === "string" ? hex(c) : c);

/** 색 섞기. "#rrggbb" 나 [r,g,b] 를 받아 [r,g,b] 를 돌려준다. */
export function mix(a, b, t) {
  a = rgb(a);
  b = rgb(b);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** 색 → 캔버스에 쓸 문자열. a = 불투명도 */
export function css(c, a = 1) {
  c = rgb(c);
  return a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a < 0 ? 0 : a})`;
}

/** 단위 좌표 (x0,y0)~(x0+w,y0+h) 를 배율 k 로 구운 그림. put() 이 원점을 맞춰 찍는다. */
export function bake(x0, y0, w, h, k, fn) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = Math.max(1, Math.ceil(w * k));
  c.height = Math.max(1, Math.ceil(h * k));
  g.scale(k, k);
  g.translate(-x0, -y0);
  fn(g);
  return { c, x0, y0, w: c.width / k, h: c.height / k };
}
/** 구운 그림을 단위 좌표 그대로 찍는다(바깥에서 translate/scale 해 둔 상태). */
export const put = (g, s) => g.drawImage(s.c, s.x0, s.y0, s.w, s.h);

/**
 * 오른쪽 반만 적은 경로를 좌우 대칭으로 닫는다.
 * pts: 시작점 [x,y], 이어서 [x,y] | [cx,cy, x,y] | [cx1,cy1, cx2,cy2, x,y]
 */
export function sym(g, pts) {
  g.beginPath();
  g.moveTo(...pts[0]);
  for (const p of pts.slice(1)) {
    if (p.length === 6) g.bezierCurveTo(...p);
    else if (p.length === 4) g.quadraticCurveTo(...p);
    else g.lineTo(...p);
  }
  for (let i = pts.length - 1; i > 0; i--) {
    // 거꾸로 되짚으며 x 를 뒤집는다
    const p = pts[i],
      [x, y] = pts[i - 1].slice(-2);
    if (p.length === 6) g.bezierCurveTo(-p[2], p[3], -p[0], p[1], -x, y);
    else if (p.length === 4) g.quadraticCurveTo(-p[0], p[1], -x, y);
    else g.lineTo(-x, y);
  }
  g.closePath();
}

/** 늘 같은 순서로 나오는 난수. 그림이 매번 똑같게. */
export function dice(seed) {
  let r = seed | 0;
  return (a = 0, b = 1) => {
    r = (Math.imul(r, 1664525) + 1013904223) | 0;
    return a + ((r >>> 8) / 16777216) * (b - a);
  };
}
/** 숫자 하나 → 늘 같은 0..1. 세계의 같은 자리에 늘 같은 것이 놓이게 한다. */
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
