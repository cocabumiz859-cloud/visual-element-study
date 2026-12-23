// 숫자 도장. 테두리 있는 글자를 글꼴로 그리면 크기가 바뀔 때마다 몇 ms 씩 걸리는데, 하필 담는 순간마다 숫자가 튄다.
// 그래서 숫자들을 미리 구워 두고 도장처럼 찍는다.
export const FONT = '"Gowun Batang"';
export const CHARS = "0123456789,.×+";

export class Digits {
  /** sizes = 구워 둘 글자 크기들(px, 작은 것부터), edge = 테두리 굵기(글자 크기의 몇 배), line = 테두리 색, fills = 속 색들 */
  constructor(sizes, edge, line, fills) {
    this.sizes = sizes;
    this.edge = edge;
    this.line = line;
    this.fills = fills;
    this.levels = [];
  }
  bake(dpr) {
    this.levels = this.sizes.map((size) => this.#level(size, dpr));
  }
  /** 글자들을 가로로 늘어놓은 그림 한 장. 첫 줄은 테두리만, 그 아래로 색마다 한 줄 */
  #level(size, q) {
    const c = document.createElement("canvas"),
      g = c.getContext("2d"),
      pad = (size * this.edge) / 2 + 2,
      tall = size * 1.2 + pad * 2,
      base = size * 0.92 + pad;
    const pen = () => {
      g.scale(q, q);
      g.font = `700 ${size}px ${FONT}`;
      g.lineJoin = "round";
      g.lineWidth = size * this.edge;
      g.strokeStyle = this.line;
    };
    pen();
    const at = {};
    let x = 0;
    for (const ch of CHARS) {
      const w = g.measureText(ch).width;
      at[ch] = { x, w };
      x += Math.ceil(w + pad * 2) + 1;
    }
    // 글자 한가운데의 높이: 밑줄에서 얼마나 위인가
    const high = () => g.measureText("0").actualBoundingBoxAscent,
      foot = high();
    g.textBaseline = "middle";
    const mid = (foot - high()) / size;
    c.width = Math.ceil(x * q);
    c.height = Math.ceil(tall * q) * (1 + this.fills.length);
    pen(); // 캔버스 크기를 바꾸면 붓이 처음으로 돌아간다
    const row = Math.ceil(tall * q) / q;
    for (const ch of CHARS) {
      g.strokeText(ch, at[ch].x + pad, base);
      this.fills.forEach((fill, i) => {
        g.fillStyle = fill;
        g.fillText(ch, at[ch].x + pad, base + row * (1 + i));
      });
    }
    return { c, q, size, pad, row, base, mid, at };
  }
  width(text, size) {
    const L = this.levels[0];
    let w = 0;
    for (let i = 0; i < text.length; i++) w += L.at[text[i]].w;
    return (w * size) / L.size;
  }
  /** 가운데가 x, 밑줄이 y 인 자리에 size(px) 크기로. fill = 몇째 색. 이웃한 글자의 테두리가 숫자를 덮지 않게 테두리부터 모두 찍는다. */
  draw(g, text, x, y, size, fill = 0) {
    const L = this.levels.find((l) => l.size >= size * 0.95) ?? this.levels[this.levels.length - 1],
      k = size / L.size,
      { q, pad, row } = L;
    const left = x - this.width(text, size) / 2 - pad * k,
      top = y - L.base * k;
    for (let layer = 0; layer < 2; layer++) {
      const sy = layer ? (1 + fill) * row : 0;
      let px = left;
      for (let i = 0; i < text.length; i++) {
        const a = L.at[text[i]],
          w = a.w + pad * 2;
        g.drawImage(L.c, a.x * q, sy * q, w * q, row * q, px, top, w * k, row * k);
        px += a.w * k;
      }
    }
  }
  /** y 가 글자 한가운데의 높이일 때 */
  drawMid(g, text, x, y, size, fill = 0) {
    this.draw(g, text, x, y + this.levels[0].mid * size, size, fill);
  }
}
