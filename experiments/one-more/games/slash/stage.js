// 베기 — 그리기. 무엇을 언제 보여 줄지는 view.js 가 정하고, 여기서는 그 상태(v)를 읽어 한 장을 그린다.
// 좌표는 모두 경기장 단위. U = 단위당 CSS px.
import { TAU, clamp, comma, ease, hypot, lerp } from "../../core/kit.js";
import { INK, PAPER, RED, canvas, slitArt, splatArt, strokeArt, tint } from "./ink.js";
import { FEET, castArt, drawBlade, drawBody, drawCut, drawFoe, drawHat } from "./cast.js";
import { InkLayer, hillsArt, paperArt, sealArt } from "./paper.js";

export const FONT = '"East Sea Dokdo"';
const AREA = 14500; // 경기장 넓이(단위²). 세로든 가로든 같아서 난이도와 그림 크기가 비슷하다

const STROKE_W = 11.5; // 붓 굵기. 실제로 베이는 폭(12)과 거의 같다
const STROKE_L = [20, 34, 50, 68]; // 미리 그려 두는 획의 길이. 가까운 것을 늘이거나 줄여 쓴다
const STROKE_T = 0.085; // 획이 화면을 가르는 시간
const SPLATS = 12, SPLAT = 26, BIG = 2.2; // 얼룩 가짓수와 기준 크기, 크게 끼얹는 얼룩은 이만큼 곱게 굽는다
const WHITE_T = 0.034; // 터지는 첫 순간은 흰 얼룩이다. 검은 획 위에서도 하나하나 터지는 것이 보인다

const LAYER = 0.25; // 하는 동안 종이에 남은 먹의 진하기(적과 헷갈리지 않게)
const PRINT = { stroke: 0.42, splat: 0.6 }; // 종이에 새길 때의 진하기. 겹칠수록 진해져 농담이 생긴다
const HILLS = 0.34; // 하는 동안 먼 산의 진하기
const KEEP = 420; // 기억해 두는 자국의 수
const MANY = 60; // 끝 그림에서 자국이 이보다 많으면 하나하나를 묽게 한다
const BLEED = 0.05; // 종이와 먼 산은 늘 이만큼 넓게 깐다

const HUD = 13.5, HUD_Y = 8.6; // 점수 크기와 자리
const SEAL = 15; // 낙관 크기
const SLIT = [46, 9]; // 죽음의 주홍 한 줄: 터지는 순간의 두께와 남는 두께
const GHOST = 0.06; // 그 순간 무리는 이만큼만 비친다. 빈 종이에 나와 나를 벤 놈만 남는다
const PEEL = 0.26; // 다 그린 종이를 걷어 내는 시간
const SHADOW = "rgba(20,20,20,.13)";
const TAIL = "#b92415"; // 짧은 목도리 자락(긴 것보다 한 톤 어둡다)

export class Stage {
  constructor(kit) {
    this.layer = new InkLayer(); // 마른 먹이 쌓이는 종이
    this.built = 0; // 그림 재료를 구운 크기
    this.strokes = [];
    this.splats = [];
    this.bigs = []; // 크게 끼얹는 얼룩
    this.must = []; // 아직 굽지 않은 재료: 첫 장면에 꼭 있어야 하는 것
    this.jobs = []; // 나중에 구워도 되는 것
    this.brush = null; // 그리는 중인 끝 그림
    this.hudA = 1;
    this.adopt(kit);
  }
  /** 다시 열린 게임이 이미 구워 둔 그림을 이어서 쓴다. */
  adopt(kit) {
    this.kit = kit;
    this.g = kit.g;
    this.kept = []; // 이번 판에 종이에 새긴 자국들
    this.peeling = null; // 종이를 걷어 내는 중이면 0..1
    this.end = 0; // 끝 그림으로 넘어간 정도 0..1
    return this;
  }

  // ---- 재료 ------------------------------------------------------------------
  /** 화면 크기에 맞춘다. 비싼 그림은 크기가 눈에 띄게 바뀐 때만 다시 만든다. later 면 일거리만 적어 두고 굽지는 않는다. */
  fit(later) {
    const { kit } = this, { W, H } = kit, U = Math.sqrt((W * H) / AREA);
    this.#build(U * kit.dpr);
    if (this.W !== W || this.H !== H) {
      Object.assign(this, { W, H, U, w: W / U, h: H / U });
      this.layer.size(W, H, Math.min(kit.dpr, 1.25));
      this.dark ??= vignette();
      this.must.push(
        () => (this.paper = paperArt(W, H, Math.min(kit.dpr, 1.5))),
        () => (this.hills = hillsArt(W, H)),
      );
    }
    while (!later && this.must.length) this.work();
  }
  /** 구울 것을 적는다. px = 단위당 실제 픽셀 */
  #build(px) {
    if (Math.abs(px / this.built - 1) < 0.12) return;
    const { A, first, rest } = castArt(Math.min(px * 1.35, 15));
    this.built = px;
    this.cast = A;
    const strokes = (this.strokes = []), splats = (this.splats = []), bigs = (this.bigs = []);
    this.red = this.seal = null;

    const S = Math.min(px, 9), P = Math.min(px, 8); // 획과 얼룩은 이보다 곱게 구워도 티가 나지 않는다
    const stroke = (L, k) => () => {
      const look = { seed: L + k * 7 + 1, px: S * 0.22, dry: 0.42 + L * 0.0016 };
      strokes.push(Object.assign(strokeArt(L * S, STROKE_W * S, look), { L, S }));
    };
    const splat = (i, to = splats, k = 1) => () => {
      const c = splatArt(SPLAT * P * k, i + 1);
      to.push(Object.assign(c, { white: tint(c, PAPER) }));
    };
    const red = () => this.makeRed(), seal = () => this.makeSeal();
    this.must.push(...first, stroke(50, 0), splat(0), splat(1));
    // 먼저 쓰일 것부터
    this.jobs = [
      rest[0], rest[1], stroke(34, 0), splat(20, bigs, BIG), splat(2), stroke(68, 0), splat(3), red, splat(4),
      rest[2], rest[3], stroke(20, 0), splat(5), seal, ...rest.slice(4),
    ];
    for (let i = 6; i < SPLATS; i++) this.jobs.push(splat(i));
    this.jobs.push(splat(21, bigs, BIG), splat(24, bigs, BIG));
    for (const L of STROKE_L) this.jobs.push(stroke(L, 1));
  }
  /** 미뤄 둔 그림을 하나 만든다. 끊겨도 티 나지 않는 때(고르는 화면, 시작 전, 정적)에 부른다. */
  work() {
    const job = this.must.shift() ?? this.jobs.shift();
    if (job?.() === false) this.jobs.push(job);
  }
  /** 죽음의 주홍 한 줄. */
  makeRed() {
    this.red ??= slitArt(1000, 44, { seed: 2, px: 1.4, color: [224, 48, 30] });
  }
  /** 낙관. 글꼴이 와야 새길 수 있다(아직이면 false). */
  makeSeal() {
    if (this.seal) return true;
    if (!document.fonts.check(`40px ${FONT}`, "베기")) return false;
    this.seal = sealArt(Math.round(SEAL * Math.min(this.built, 12)), "베기", FONT);
    return true;
  }
  /** 다 그린 종이를 걷어 내는 동안 쓸 마지막 장면. 새 판은 그 밑에서 이미 흐르고 있다. */
  peel() {
    const c = (this.sheet ??= canvas(1, 1)), k = this.kit.canvas;
    if (c.width !== k.width || c.height !== k.height) {
      c.width = k.width;
      c.height = k.height;
    }
    c.getContext("2d").drawImage(k, 0, 0);
    this.peeling = 0;
  }
  step(dt) {
    if (this.peeling === null) return;
    this.peeling += dt / PEEL;
    if (this.peeling >= 1) this.peeling = null;
  }

  // ---- 먹 자국 ----------------------------------------------------------------
  // 자국 하나 = { kind, art, x, y, a 각도, flip 뒤집기, no 몇 번째 획의 것, t 찍힌 뒤 흐른 초, dry 마른 정도 0..1 }
  // no 는 그림을 번갈아 쓰고, 끝 그림에서 최고의 한 획을 찾는 데 쓴다.
  /** (x0,y0)→(x1,y1) 획 자국. */
  stroke(x0, y0, x1, y1, no = 0) {
    const a = Math.atan2(y1 - y0, x1 - x0), len = (hypot(x1 - x0, y1 - y0) || 1) + 6;
    const near = Math.min(...this.strokes.map((q) => Math.abs(q.L - len)));
    const fit = this.strokes.filter((q) => Math.abs(q.L - len) === near);
    return {
      kind: "stroke", art: fit[no % fit.length], x: x0 - Math.cos(a) * 3, y: y0 - Math.sin(a) * 3, a, len,
      flip: no % 3 === 0 ? -1 : 1, no, t: 0, dry: 0,
    };
  }
  /** 도깨비 하나가 터진 얼룩. */
  splat(x, y, a, size, no, flip) {
    const set = size > 1.7 && this.bigs.length ? this.bigs : this.splats, art = set[Math.floor(Math.random() * set.length)];
    return { kind: "splat", art, x, y, a, size, flip, no, t: 0, dry: 0 };
  }
  /** 자국을 그린다. k 는 획이면 그어진 만큼, 얼룩이면 배율. art 는 얼룩을 다른 그림(흰 얼룩)으로 그릴 때 */
  #mark(g, q, k = 1, art = q.art) {
    g.save();
    g.translate(q.x, q.y);
    g.rotate(q.a);
    if (q.kind === "stroke") {
      const c = q.art, S = c.S, w = Math.max(1, c.width * k);
      g.scale(q.len / (c.len / S), q.flip);
      g.drawImage(c, 0, 0, w, c.height, -c.pad / S, -c.height / 2 / S, w / S, c.height / S);
    } else {
      const z = SPLAT * q.size * k;
      g.scale(1, q.flip);
      g.drawImage(art, -z * 0.34, -z / 2, z, z);
    }
    g.restore();
  }
  /** 마른 먹을 종이에 새긴다. 나중에 다시 그릴 수 있게 원본도 기억한다. */
  keep(q) {
    q.kept = true;
    this.kept.push(q);
    if (this.kept.length > KEEP) this.kept.shift();
    this.#print(q, PRINT[q.kind]);
  }
  #print(q, alpha) {
    this.layer.add((g) => {
      g.globalAlpha = alpha;
      this.#mark(g, q);
      g.globalAlpha = 1;
    }, this.U);
  }
  clear() {
    this.kept = [];
    this.brush = null;
    this.layer.clear();
  }
  /** 크기가 바뀐 종이에 지금까지의 자국을 다시 찍는다. */
  reprint() {
    this.layer.clear();
    for (const q of this.kept) this.#print(q, PRINT[q.kind]);
  }

  // ---- 끝 그림 -----------------------------------------------------------------
  /**
   * 판 전체를 한 폭으로: 오래된 자국은 옅은 물기로 가라앉고, 이번 판 최고의 한 획(best)만 짙게 남는다.
   * 자국이 수백이라 한꺼번에 그리면 칼이 박히는 그 순간이 늦게 보인다. 여기서는 할 일로 적어만 두고, 모든 것이 멎어 있는 동안 draw 가 조금씩 그린다.
   */
  painting(wet, best, frame) {
    this.brush = this.#paint([...this.kept, ...wet], best, frame);
  }
  /** 끝 그림을 한 몫 더 그린다. all 이면 마저 다. */
  #dab(all) {
    for (let more = true; this.brush && more; more = all) {
      const { value, done } = this.brush.next();
      if (done) this.brush = null;
      else this.g.drawImage(value, 0, 0, 1, 1, 0, 0, 1, 1); // 적어만 둔 붓질을 지금 칠하게 한다. 안 그러면 처음 쓸 때 몰아 칠하느라 끊긴다
    }
  }
  *#paint(marks, best, { z, oy }) {
    const c = canvas(this.layer.c.width, this.layer.c.height), g = c.getContext("2d"), { width: w, height: h } = c;
    const n = marks.length, lot = Math.ceil(n / 11); // 한 몫
    const thin = Math.min(1, Math.sqrt(MANY / n)); // 많이 벤 판일수록 하나하나는 묽게. 겹쳐도 뭉개지지 않는다
    g.drawImage(this.hills, 0, 0, w, h);
    g.save();
    g.scale(w / this.w, h / this.h);
    for (const [i, q] of marks.entries()) {
      if (q.no === best) continue;
      const age = i / Math.max(1, n - 1); // 0 = 가장 오래된 것
      g.globalAlpha = thin * lerp(0.125, 0.33, age * age) * (q.kind === "stroke" ? 0.85 : 1);
      this.#mark(g, q);
      if (i % lot === 0) yield c;
    }
    g.globalAlpha = 0.92;
    for (const q of marks) if (q.no === best) this.#mark(g, q);
    g.restore();

    // 물러나거나 밀려서 화면 안으로 드러날 가장자리는 안개처럼 종이로 스며들게 지운다
    const d = Math.min(w, h) * 0.17;
    const fade = (x, y, fw, fh, x0, y0, x1, y1) => {
      const l = g.createLinearGradient(x0, y0, x1, y1);
      for (let i = 0; i <= 6; i++) l.addColorStop(i / 6, `rgba(0,0,0,${ease.io2(i / 6)})`);
      g.fillStyle = l;
      g.fillRect(x, y, fw, fh);
    };
    g.globalCompositeOperation = "destination-out";
    if (oy > 0.01) fade(0, 0, w, d, 0, d, 0, 0);
    if (oy + this.h * z < this.h - 0.01) fade(0, h - d, w, d, 0, h - d, 0, h);
    if (z < 1) {
      fade(0, 0, d, h, d, 0, 0, 0);
      fade(w - d, 0, d, h, w - d, 0, w, 0);
    }
    this.scroll = c;
    yield c;
  }
  /** 끝 그림의 배율과 세로 자리. fin.z, fin.oy 로 다가간다. */
  #frame(fin) {
    return { z: lerp(1, fin.z, this.end), oy: fin.oy * this.end };
  }

  // ---- 한 장 그리기 -------------------------------------------------------------
  draw(v) {
    const { g, W, H, U } = this, { s, fin } = v;
    const end = (this.end = fin ? ease.io2(clamp((fin.t - 0.26) / 0.46)) : 0);
    // 흑백이 뒤집힌 순간의 단: 2 는 온 세상이 뒤집히고, 3 은 칠흑 속에 획과 베인 놈들과 붉은 목도리만 남는다. 아니면 0
    const dark = v.cuts.find((c) => c.top >= 2 && !c.sheathed && c.t > 0.012), night = (this.night = dark?.top ?? 0);
    if (fin?.t > 0.02) this.#dab(end > 0);
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);

    g.save();
    this.#camera(v);
    if (night < 3) this.#ground(v, end);
    g.save();
    g.scale(U, U);
    const wet = fin?.cut ? [] : night < 3 ? v.wet : v.wet.filter((q) => q.no === dark.no);
    for (const q of wet) if (q.kind === "stroke") this.#wet(q);
    for (const q of wet) if (q.kind === "splat" && q.t >= WHITE_T) this.#wet(q);
    if (s.aim && !fin) this.#aimLine(v);
    else if (!fin) this.#wisp(v);
    if (night < 3) this.#shadows(v);
    this.#foes(v, end, night);
    if (!night && !fin) for (const q of wet) if (q.kind === "splat" && q.t < WHITE_T) this.#mark(g, q, 1.15, q.art.white);
    if (v.focus > 0.01 && !night) this.#gloom(v.focus);
    if (end) this.#clearing(v.hero, end);
    if (fin) this.#slit(v);
    this.#hero(v, night);
    v.fx.draw(g);
    if (!night) this.#score(v, end);
    if (!night && !fin) this.#blades(v);
    g.restore();
    if (night) this.#invert(v);
    if (fin) {
      g.scale(U, U);
      this.#finale(v);
    }
    g.restore();

    if (!night) {
      g.save();
      v.shake.apply(g, W / 2, H / 2);
      this.#words(v);
      g.restore();
    }
    if (this.peeling !== null) this.#sheet();
  }
  /** 흔들림 → 카메라 → 순간 확대. */
  #camera({ shake, cam, zoom }) {
    const { g, W, H, U } = this;
    shake.apply(g, W / 2, H / 2);
    if (cam.z !== 1) {
      g.translate(W / 2, H / 2);
      g.scale(cam.z, cam.z);
      g.translate(-cam.x * U, -cam.y * U);
    }
    if (Math.abs(zoom.x) > 0.0005) {
      const z = 1 + zoom.x, x = zoom.px * U, y = zoom.py * U;
      g.translate(x, y);
      g.scale(z, z);
      g.translate(-x, -y);
    }
  }
  /** 종이, 먼 산, 마른 먹. 주홍 한 줄이 그어지면 빈 종이가 되고, 거기서 판 전체가 한 폭의 그림으로 떠오른다. */
  #ground({ fin, shake }, end) {
    const { g, W, H, U } = this, lean = Math.abs(shake.r) / 2;
    const off = Math.max((Math.abs(shake.x) + lean * H) / W, (Math.abs(shake.y) + lean * W) / H);
    const slip = off < 0.01 ? 0 : Math.max(0, (1 + 2 * off) / (1 + shake.z) - 1) / 2; // 크게 밀리거나 기울면 그만큼 넓게 깐다. 마른 먹의 가장자리가 드러나지 않게
    const span = (m) => [-W * m, -H * m, W * (1 + m * 2), H * (1 + m * 2)], all = span(Math.max(BLEED, slip));
    g.drawImage(this.paper, ...all);
    if (end) {
      const { z, oy } = this.#frame(fin);
      g.translate(W / 2, oy * U);
      g.scale(z, z);
      g.translate(-W / 2, 0);
    }
    if (!fin?.cut) {
      g.globalAlpha = HILLS;
      g.drawImage(this.hills, ...all);
      g.globalAlpha = LAYER;
      g.drawImage(this.layer.c, ...span(slip));
    }
    if (end) {
      g.globalAlpha = end;
      g.drawImage(this.scroll, 0, 0, W, H);
    }
    g.globalAlpha = 1;
  }
  /** 휙 걷혀 날아가는 지난 판의 종이. */
  #sheet() {
    const { g, W, H } = this, k = this.peeling ** 2;
    g.save();
    g.translate(W * 0.1 * k, -H * 1.12 * k);
    g.rotate(-0.16 * k);
    g.drawImage(this.sheet, 0, 0, W, H);
    g.restore();
  }
  /** 갓 찍힌 먹: 획은 촤악 뻗고, 얼룩은 튀어나왔다 자리 잡는다. 마르면서 옅어진다. */
  #wet(q) {
    const { g } = this, { t } = q;
    const pop = t < 0.09 ? lerp(0.4, 1.14, ease.out3(t / 0.09)) : lerp(1.14, 1, clamp((t - 0.09) / 0.12));
    g.globalAlpha = lerp(1, LAYER * PRINT[q.kind], ease.io2(clamp(q.dry)));
    this.#mark(g, q, q.kind === "stroke" ? ease.out2(clamp(t / STROKE_T)) : pop);
    g.globalAlpha = 1;
  }
  #shadows({ s, hero, fin }) {
    const { g } = this;
    g.fillStyle = SHADOW;
    g.globalAlpha = fin?.cut ? 0.3 : 1;
    g.beginPath();
    for (const f of s.foes) {
      g.moveTo(f.x + 4.6, f.y + FEET);
      g.ellipse(f.x, f.y + FEET, 4.6, 1.3, 0, 0, TAU);
    }
    g.moveTo(hero.x + 6, hero.y + FEET);
    g.ellipse(hero.x, hero.y + FEET + 0.1, 6, 1.6, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
  }
  /** 도깨비들: 몸 → 겨눠진 실금 → 베여 굳은 놈들. 치켜든 칼은 #blades 가 맨 위에 그린다. */
  #foes(v, end, night) {
    const { g, cast } = this, { s, fin } = v, all = night < 3 ? [...s.foes].sort((a, b) => a.y - b.y) : []; // 먼 것부터
    for (const f of all) {
      if (f.id === fin?.killer) continue; // 나를 벤 놈은 주홍 줄 위에 그린다
      if (fin?.cut) g.globalAlpha = lerp(this.kit.calm ? 0.4 : GHOST, fin.ids.has(f.id) ? 1 : 0.2, end); // 무리가 싹 사라졌다가, 끝 그림에는 놓친 놈들만 돌아온다
      else if (night) g.globalAlpha = 0.3; // 뒤집힌 동안은 베인 것만 또렷하다
      drawFoe(g, cast, f, v.look(f), v.time);
      if (!night && (fin || f.st !== "raise")) drawBlade(g, cast, f, v.look(f), v.time, fin);
    }
    g.globalAlpha = 1;
    if (!night && !fin) {
      const line = s.aim ? { x0: s.x, y0: s.y, x1: s.ax, y1: s.ay } : v.aim.last;
      for (const f of all) this.#crack(f, v.look(f).mark, line);
    }
    for (const c of v.cuts) {
      const open = ease.out3(clamp(c.t / 0.16));
      for (const f of c.foes.slice(c.i)) drawCut(g, cast, f, c.a, open);
    }
  }
  /** 집중의 어둠. 바닥날수록 가운데로 조여든다. 무리까지만 덮어서 검객과 그를 노리는 칼은 언제나 선명하다. */
  #gloom(k) {
    const { g, W, H, kit } = this, q = 64 + 24 * clamp(k * 2 - 2), o = (96 - q) / 2;
    g.save();
    g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0);
    g.globalAlpha = k * 0.5;
    g.drawImage(this.dark, o, o, q, q, 0, 0, W, H);
    g.restore();
  }
  /** 사람을 죽이는 칼은 무리도 검객도 덮는다. 가려서 못 보고 죽는 일이 없게. 가장 먼저 떨어질 칼 하나만 짙게, 맨 위에. 끝나면 나를 벤 칼만. */
  #blades({ s, fin, look, time }) {
    const { g, cast } = this, up = s.foes.filter((f) => (fin ? f.id === fin.killer : f.st === "raise"));
    for (const f of up.sort((a, b) => b.k - a.k)) {
      g.globalAlpha = fin ? 1 : 0.5 + 0.5 * look(f).lead;
      drawBlade(g, cast, f, look(f), time);
    }
    g.globalAlpha = 1;
  }
  /** 겨눈 적의 몸에 그어지는 주홍 실금. k 는 겨눠진 정도 */
  #crack(f, k, line) {
    if (!line || k <= 0.05) return;
    const { g } = this, L = 7 * k;
    g.save();
    g.translate(f.x, f.y);
    g.rotate(Math.atan2(line.y1 - line.y0, line.x1 - line.x0));
    g.fillStyle = RED;
    g.beginPath();
    g.moveTo(-L, 0.2);
    for (const [x, y] of [[-0.35, -0.72], [0.08, -0.05], [1, -0.3], [0.15, 0.82], [-0.28, 0.12]]) g.lineTo(L * x, y);
    g.fill();
    g.restore();
  }
  /** 쓰러진 검객 둘레의 빈 종이. 어지러운 먹 속에서도 마지막 모습이 또렷하다. */
  #clearing(hero, end) {
    const { g } = this, r = 13, l = g.createRadialGradient(0, 0, r * 0.4, 0, 0, r);
    l.addColorStop(0, "rgba(238,237,232,.94)"); // 화선지(paperArt)의 평균색
    l.addColorStop(1, "rgba(238,237,232,0)");
    g.save();
    g.globalAlpha = end;
    g.translate(hero.x, hero.y - 1);
    g.scale(1, 0.72);
    g.fillStyle = l;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  }
  /** 검객은 언제나 무리 위에 그린다. 자기를 놓치면 억울하니까. */
  #hero(v, night) {
    const { g, cast } = this, cold = this.end * 0.86; // 판이 끝나면 목도리가 먹빛으로 식는다. 끝 그림의 주홍은 나를 벤 칼과 "이렇게" 점선 둘뿐이다
    drawBody(g, cast, v.hero, v.time, !night, cold);
    if (!night) this.#scarves(v, cold);
    drawHat(g, cast, v.hero);
  }
  /** 목도리 두 자락. */
  #scarves({ short, long }, cold = 0) {
    const { g } = this;
    short.draw(g, TAIL);
    long.draw(g);
    if (!cold) return;
    g.globalAlpha = cold;
    short.draw(g, INK);
    long.draw(g, INK);
    g.globalAlpha = 1;
  }
  /** 흑백을 뒤집고 목도리만 다시 붉게. */
  #invert(v) {
    const { g, W, H, U } = this;
    g.globalCompositeOperation = "difference";
    g.fillStyle = "#fffef9"; // 종이색이 푸르지 않은 검정으로 뒤집히게
    g.fillRect(-W, -H, W * 3, H * 3);
    g.globalCompositeOperation = "source-over";
    g.save();
    g.scale(U, U);
    this.#scarves(v);
    g.restore();
  }

  // ---- 겨누기 -----------------------------------------------------------------
  /** 앞으로 그어질 획을 물기만으로 미리 보이고, 가운데에 가는 먹선 하나. */
  #aimLine({ s, time }) {
    const { g } = this, q = this.stroke(s.x, s.y, s.ax, s.ay, s.cuts + 1), L = hypot(s.ax - s.x, s.ay - s.y);
    const dim = s.trip > 0 ? 0.4 : 1; // 비틀거리는 동안은 아직 벨 수 없다
    g.globalAlpha = 0.15 * dim;
    this.#mark(g, q);
    g.save();
    g.translate(s.x, s.y);
    g.rotate(q.a);
    g.globalAlpha = 0.75 * dim;
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(3, -0.62);
    g.quadraticCurveTo(L * 0.5, -0.36, L, -0.12);
    g.lineTo(L, 0.12);
    g.quadraticCurveTo(L * 0.5, 0.2, 3, 0.5);
    g.fill();
    g.beginPath();
    g.arc(L, 0, 1.15 + 0.25 * Math.sin(time * 9), 0, TAU);
    g.fill();
    g.restore();
    g.globalAlpha = 1;
  }
  /** 마우스가 지나간 자리: 마른 붓끝이 스친 듯한 자취. 키보드면 겨눔점에 붓끝 하나. */
  #wisp({ trail, tip, time }) {
    const { g } = this;
    if (tip) {
      g.fillStyle = INK;
      g.globalAlpha = 0.7;
      g.beginPath();
      g.arc(...tip, 1.25 + 0.25 * Math.sin(time * 7), 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
    if (trail.length < 3) return; // 창 밖에서 막 들어온 한 번의 건너뜀은 자취가 아니다
    // 토막토막 긋지 않고 양쪽 가장자리를 이어 한 번에 칠한다. 빠를수록 굵고, 붓끝과 꼬리는 가늘다
    let wide = 0;
    const line = trail.slice(1).map((q, i, all) => {
      const p = trail[i], dx = q.x - p.x, dy = q.y - p.y, d = hypot(dx, dy) || 1;
      const k = clamp(1 - (time - q.t) / 0.3) ** 1.5 * Math.min(1, (all.length - i) / 4);
      wide = lerp(wide, Math.min(1.9, d / Math.max(0.004, q.t - p.t) / 70), 0.35);
      return { x: q.x, y: q.y, nx: (-dy / d) * wide * k, ny: (dx / d) * wide * k };
    });
    const back = [...line].reverse();
    g.globalAlpha = 0.72;
    g.fillStyle = INK;
    g.beginPath();
    for (const [off, k] of [[0, 1], [1.5, 0.2], [-1.35, 0.12]]) {
      // 가운데 한 가닥과 옆으로 갈라진 붓털 둘
      g.moveTo(line[0].x, line[0].y);
      for (const q of line) g.lineTo(q.x + q.nx * (off + k), q.y + q.ny * (off + k));
      for (const q of back) g.lineTo(q.x + q.nx * (off - k), q.y + q.ny * (off - k));
    }
    g.fill();
    g.globalAlpha = 1;
  }

  // ---- 글씨 -------------------------------------------------------------------
  /** 붓글씨 한 줄. 종이색 테(edge)를 둘러 무엇 위에서든 읽힌다. */
  #type(text, x, y, size, { rot = 0, z = 1, edge = 0.15 } = {}) {
    const { g, U } = this, px = size * U;
    g.save();
    g.translate(x * U, y * U);
    g.rotate(rot);
    g.scale(z, z);
    g.font = `${px}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = px * edge;
    g.strokeStyle = PAPER;
    g.strokeText(text, 0, 0);
    g.fillStyle = g.strokeStyle = INK;
    g.fillText(text, 0, 0);
    g.lineWidth = px * 0.018;
    g.strokeText(text, 0, 0);
    g.restore();
  }
  /** 경기장 좌표 → 화면 좌표(단위). 글씨는 카메라가 다가가도 커지지 않는다. */
  #at({ cam, fin }, x, y) {
    if (fin) {
      const { z, oy } = this.#frame(fin);
      x = this.w / 2 + (x - this.w / 2) * z;
      y = y * z + oy;
    }
    return [(x - cam.x) * cam.z + this.w / 2, (y - cam.y) * cam.z + this.h / 2];
  }
  #words(v) {
    const { g } = this, { s, aim } = v, words = []; // words: 지금 떠 있거나 곧 찍힐 글씨 [x, y, 크기, 누구의]
    // 터질 때마다 올라가는 수
    for (const c of v.cuts) {
      const [x, y] = this.#at(v, c.tx, c.ty), z = lerp(1.35, 1, ease.out3(clamp(c.pulse / 0.1)));
      words.push([x, y, c.size, c]);
      if (c.i && c.n >= 3) this.#type(String(c.i), x, y, numSize(c.i), { rot: -0.04, z });
    }
    // 마침표로 쾅 찍히는 글씨
    for (const q of v.slams) {
      const k = q.t / q.life, [x0, y0] = this.#at(v, q.x, q.y);
      const from = 1 + 0.6 * Math.min(1, 20 / q.size); // 큰 글씨는 이미 화면에 꽉 차니 덜 키워서 시작한다
      const z = q.t < 0.1 ? lerp(from, 0.93, ease.out3(q.t / 0.1)) : lerp(0.93, 1, clamp((q.t - 0.1) / 0.08));
      const o = { rot: q.rot, z }, [x, y] = this.#inside(v, x0, y0 - ease.in3(k) * 4, q.size * 0.83 * z, q.size * 0.7 * z);
      words.push([x, y, q.size * Math.max(1, z), q]);
      g.globalAlpha = clamp((1 - k) / 0.3);
      if (q.n < 2) this.#type(comma(q.gain), x, y, q.size, o);
      else {
        this.#type(`${q.n}명`, x, y - q.size * 0.3, q.size, o);
        this.#type(comma(q.gain), x, y + q.size * 0.36, q.size * 0.72, o);
      }
      g.globalAlpha = 1;
    }
    // 겨눈 수. 앞 획의 글씨가 아직 남아 있어도 그 위에
    if (!s.aim || !aim.n || v.fin) return;
    const [x, y] = this.#beside(words, this.#at(v, s.x, s.y), this.#at(v, s.ax, s.ay), aim.n);
    this.#type(String(aim.n), x, y, numSize(aim.n), { rot: -0.05, z: aim.pop.x });
  }
  /** 겨눈 수를 적을 자리: 손가락이면 손끝 위, 마우스면 획 끝 너머. 화면 밖이거나 앞 획의 글씨에 붙어 한 수로 읽히겠으면 옆으로, 그래도 안 되면 검객의 위나 아래로. 빈 데가 없으면 가장 떨어진 자리에 쓰고, 볼 만큼 본 앞 글씨는 비켜난다. */
  #beside(words, [hx, hy], [ax, ay], n) {
    const L = hypot(ax - hx, ay - hy) || 1, ux = (ax - hx) / L, uy = (ay - hy) / L;
    const r = numSize(n) * 0.55, hw = n > 9 ? r * 1.25 : r; // 튀어 오를 때까지 넉넉히 잡은 글씨의 반높이와 반폭
    const x0 = 2 + hw, x1 = this.w - 2 - hw, y0 = HUD_Y + 7 + r, y1 = this.h - 2 - r; // 글씨가 들어갈 수 있는 테두리
    const past = 3 + r, side = 6 + r;
    const spots = this.kit.touch
      ? [[0, -13 - r], [-15 - hw, -4], [15 + hw, -4]]
      : [[ux * (past + hw - r), uy * past], [-uy * side, ux * side], [uy * side, -ux * side]];
    const seats = [...spots.map(([dx, dy]) => [ax + dx, ay + dy]), [hx, hy - 15 - r], [hx, hy + 12 + r]].filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1);
    const gap = ([x, y], [wx, wy, z]) => Math.max(Math.abs(x - wx) / (hw + z * 0.95), Math.abs(y - wy) / (r + z * 0.75)); // 앞 획의 글씨와 떨어진 정도. 1 이 넘으면 따로 읽힌다
    const room = (p) => Math.min(9, ...words.map((w) => gap(p, w)));
    const seat = seats.find((p) => room(p) > 1) ?? seats.sort((p, q) => room(q) - room(p))[0] ?? [clamp(ax + spots[0][0], x0, x1), clamp(ay + spots[0][1], y0, y1)];
    for (const w of words) if (w[3].life && w[3].t > 0.35 && gap(seat, w) < 0.9) w[3].life = Math.min(w[3].life, w[3].t + 0.12);
    return seat;
  }
  /** 화면이 밀리고 튀고 기울어도 반폭 hw, 반높이 hh 의 글씨가 잘리지 않을 자리: 흔들린 뒤의 자리를 화면 안으로 붙잡아 되돌린다. */
  #inside({ shake }, x, y, hw, hh) {
    const { U } = this, cx = this.w / 2, cy = this.h / 2, k = 1 + shake.z, tilt = Math.abs(shake.r);
    const c = Math.cos(shake.r) * k, n = Math.sin(shake.r) * k, ox = shake.x / U, oy = shake.y / U, dx = x - cx, dy = y - cy;
    const hold = (d, half, mid, m = Math.max(0, mid - 1 - half * k)) => clamp(d, -m, m);
    const X = hold(ox + dx * c - dy * n, hw + hh * tilt, cx) - ox, Y = hold(oy + dx * n + dy * c, hh + hw * tilt, cy) - oy;
    return [cx + (X * c + Y * n) / (k * k), cy + (Y * c - X * n) / (k * k)];
  }
  /** 점수 하나. 언제나 모두의 위에(사람을 죽이는 칼만 그보다 위). 가로 화면에서는 붐비는 가운데를 비켜 오른쪽 구석에 쓴다. 검객이나 겨눔이 그 밑에 들면 비쳐 보이고, 오르는 동안은 언제나 또렷하다. */
  #score(v, end) {
    if (!v.shown || end >= 1) return;
    const { g, w, W, H, U, kit } = this, { s, hero, hud, shake } = v, text = comma(Math.round(v.shown / 100) * 100);
    g.save();
    g.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0); // 카메라가 다가가 있어도 언제나 제자리에
    g.font = `${HUD * U}px ${FONT}`;
    const half = g.measureText(text).width / 2 / U, z = Math.min(hud.x, (w / 2 - 1.5) / half), x = w > this.h ? w - 4 - half * z : w / 2;
    const under = (px, py) => {
      const [X, Y] = this.#at(v, px, py);
      return Math.abs(X - x) < half + 5 && Y < HUD_Y + 13;
    };
    const see = !v.rising && hud.x < 1.03 && (under(hero.x, hero.y) || (s.aim && under(s.ax, s.ay)));
    this.hudA = lerp(this.hudA, see ? 0.42 : 1, 0.2);
    shake.apply(g, W / 2, H / 2);
    g.globalAlpha = (1 - end) * this.hudA;
    this.#type(text, ...this.#inside(v, x, HUD_Y, half * z, HUD * 0.3 * z), HUD, { z, edge: 0.12 });
    g.restore();
  }

  // ---- 끝 장면: 주홍 한 줄, 날아간 삿갓, 그었어야 할 획, 나를 벤 칼, 낙관 -------------------
  #finale(v) {
    const { g } = this, f = v.fin;
    if (f.hat) this.#flyingHat(f.hat);
    if (f.show && f.t > 0.46) this.#missed(f.show, ease.io2(clamp((f.t - 0.46) / 0.24)));
    this.#blades(v);
    if (f.stamped && this.seal) this.#stamp(f, f.t - f.stampAt);
    g.globalAlpha = 1;
  }
  /** 화면 밖에서 화면 밖까지 한 번에 그어지는 주홍 한 줄. 무리는 가르되, 베인 이와 벤 놈 두 사람은 가리지 않는다. */
  #slit({ s, fin: f, look, time }) {
    const { g, red } = this, fade = 1 - ease.io2(clamp((f.t - 0.4) / 0.28));
    if (f.cut && fade > 0) {
      const back = this.#edge(f, f.a + Math.PI), on = this.#edge(f, f.a);
      const t = f.t - f.cutAt, k = ease.out2(clamp((t + 0.016) / 0.034));
      const thin = this.kit.calm ? 1 : ease.out3(clamp((t - 0.016) / 0.13)), thick = lerp(...SLIT, thin) * (0.6 + 0.4 * fade);
      g.save();
      g.globalAlpha = fade;
      g.translate(f.x, f.y);
      g.rotate(f.a);
      g.drawImage(red, 0, 0, Math.max(1, red.width * k), red.height, -back, -thick / 2, (back + on) * k, thick);
      g.restore();
    }
    const killer = s.foes.find((q) => q.id === f.killer);
    drawFoe(g, this.cast, killer, look(killer), time);
  }
  /** (x,y)에서 a 방향으로 화면 가장자리까지의 거리(조금 넘치게). */
  #edge({ x, y }, a) {
    const c = Math.cos(a), n = Math.sin(a);
    const tx = c > 0 ? (this.w - x) / c : c < 0 ? -x / c : 1e9;
    const ty = n > 0 ? (this.h - y) / n : n < 0 ? -y / n : 1e9;
    return Math.min(tx, ty) + 9;
  }
  /** 공중제비를 도는 삿갓. */
  #flyingHat(q) {
    const { g } = this, c = this.cast.hat;
    g.save();
    g.translate(q.x, q.y);
    g.rotate(q.r * 0.3);
    g.scale(1, Math.cos(q.r));
    g.drawImage(c, c.l, c.t + 1.5, c.width / c.U, c.height / c.U);
    g.restore();
  }
  /** "이렇게 그었으면": 붓끝으로 콕콕 찍은 주홍 점선과 화살촉. p = 그려진 정도 */
  #missed(q, p) {
    const { g } = this, L = hypot(q.x1 - q.x0, q.y1 - q.y0);
    g.save();
    g.translate(q.x0, q.y0);
    g.rotate(Math.atan2(q.y1 - q.y0, q.x1 - q.x0));
    g.beginPath();
    for (let d = 0; d < (L - 5) * p; d += 5.4) {
      g.moveTo(d + 3.5, 0);
      g.ellipse(d + 1.2, 0.2 * Math.sin(d), 2.3, 1.1 - 0.25 * (d / L), 0, 0, TAU);
    }
    if (p >= 1) {
      g.moveTo(L + 5, 0);
      g.lineTo(L - 2, -3.6);
      g.lineTo(L - 0.5, 0);
      g.lineTo(L - 2, 3.6);
      g.closePath();
    }
    // 종이색 테를 먼저. 먹 위에서도 적 위에서도 또렷하다
    g.strokeStyle = PAPER;
    g.lineWidth = 1.5;
    g.lineJoin = "round";
    g.stroke();
    g.fillStyle = RED;
    g.fill();
    g.restore();
  }
  /** 낙관을 쾅. t 는 찍기 시작한 뒤 흐른 초 */
  #stamp(f, t) {
    const { g } = this, z = lerp(1.9, 1, ease.out3(clamp(t / 0.09)));
    g.save();
    g.globalAlpha = clamp(t / 0.04) * 0.94;
    g.translate(f.sx, f.sy);
    g.rotate(-0.06);
    g.scale(z, z);
    g.drawImage(this.seal, -SEAL / 2, -SEAL / 2, SEAL, SEAL);
    g.restore();
  }
}

const numSize = (n) => 8 + Math.min(n, 14) * 1.6; // 겨눈 수의 글씨 크기. 점수는 제곱이니 하나 더 걸릴 때마다 눈에 띄게 커진다
/** 가장자리만 어두워지는 작은 그림(늘려 쓴다). 보통은 가운데 64칸만 쓰고, 조여들 때 바깥까지 쓴다. */
function vignette() {
  const c = canvas(96, 96), g = c.getContext("2d"), l = g.createRadialGradient(48, 48, 14, 48, 48, 62);
  for (let i = 0; i <= 8; i++) l.addColorStop(i / 8, `rgba(20,20,20,${0.95 * ease.io2(i / 8)})`);
  g.fillStyle = l;
  g.fillRect(0, 0, 96, 96);
  return c;
}
