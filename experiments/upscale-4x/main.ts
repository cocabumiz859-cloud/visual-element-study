// experiments/upscale-4x — 1~10번 원본 vs 4배 업스케일 비교 실험
// 기존 앱(src/, data/, public/)은 건드리지 않고, data/*.json 은 읽기만 합니다.
import upscales from "../../data/upscales.json";
import images from "../../data/images.json";
import statsData from "./stats.json";
import "./style.css";

const asset = (p: string) => import.meta.env.BASE_URL + p;

type Hotspot = { x: number; y: number; w: number; h: number; score: number };
type Stat = {
  orig_bytes: number;
  up_bytes: number;
  orig_w: number;
  orig_h: number;
  up_w: number;
  up_h: number;
  mean_src_rgb: number[];
  mean_up_rgb: number[];
  hotspots: Hotspot[];
};
type Mode = "curtain" | "side" | "pixel";

const PAIRS = upscales.pairs;
const STATS = statsData.images as Record<string, Stat>;
const META = new Map(images.map((m) => [m.num, m]));
const THUMBS = import.meta.glob("./thumbs/*.webp", { eager: true, import: "default" }) as Record<string, string>;

function el<T extends Element>(sel: string): T {
  const node = document.querySelector(sel);
  if (!node) throw new Error(`element not found: ${sel}`);
  return node as unknown as T;
}

/* ── 상태 ─────────────────────────────────────────────── */
let idx = 0;
let mode: Mode = "curtain";
let zoom = 0.25; // 화면 CSS px / 4배 이미지 px
let fitZoom = 0.25;
let atFit = true;
let cx = 0.5;
let cy = 0.5;
let split = 0.5;
let blinkOn = false;
let blinkPhase = false;
let blinkTimer = 0;

const pair = () => PAIRS[idx];
const stat = () => STATS[pair().num];
const meta = () => META.get(pair().num)!;
const upW = () => stat().up_w;
const upH = () => stat().up_h;
const scale = () => (atFit ? fitZoom : zoom);

/* ── DOM ─────────────────────────────────────────────── */
const stage = el<HTMLDivElement>("#stage");
const paneA = el<HTMLDivElement>("#paneA");
const paneB = el<HTMLDivElement>("#paneB");
const planeA = el<HTMLDivElement>("#planeA");
const planeB = el<HTMLDivElement>("#planeB");
const markersA = el<HTMLDivElement>("#markersA");
const divider = el<HTMLDivElement>("#divider");
const grip = el<HTMLButtonElement>("#grip");
const loadingText = el<HTMLSpanElement>("#loading-text");
const tagA = el<HTMLSpanElement>("#tagA");
const tagB = el<HTMLSpanElement>("#tagB");
const tagCurtain = el<HTMLSpanElement>("#tagCurtain");
const zoomval = el<HTMLSpanElement>("#zoomval");
const hudZoom = el<HTMLElement>("#hud-zoom");
const hudRegion = el<HTMLElement>("#hud-region");
const hudCursor = el<HTMLElement>("#hud-cursor");
const picker = el<HTMLElement>("#picker");
const modesBox = el<HTMLDivElement>("#modes");
const btnFit = el<HTMLButtonElement>("#fit");
const btnOne = el<HTMLButtonElement>("#one");
const btnBlink = el<HTMLButtonElement>("#blink");
const btnInterp = el<HTMLButtonElement>("#interp");
const infoNum = el<HTMLElement>("#info-num");
const infoSubject = el<HTMLElement>("#info-subject");
const infoTags = el<HTMLElement>("#info-tags");
const infoNote = el<HTMLElement>("#info-note");
const infoStats = el<HTMLElement>("#info-stats");
const hotBtns = el<HTMLDivElement>("#hotbtns");

const imgO = document.createElement("img");
const imgAI = document.createElement("img");
for (const im of [imgO, imgAI]) {
  im.draggable = false;
  im.decoding = "async";
  im.alt = "";
}
imgO.dataset.role = "original";
imgAI.dataset.role = "upscale";

/* ── 숫자 표기 ───────────────────────────────────────── */
const mb = (b: number) => (b / 1e6).toFixed(2) + "MB";
const kb = (b: number) => Math.round(b / 1024) + "KB";
const mp = (pxls: number) => (pxls / 1e6).toFixed(2);

/* ── 크기 측정 ───────────────────────────────────────── */
function paneBox(pane: HTMLElement) {
  const r = pane.getBoundingClientRect();
  return { w: r.width, h: r.height };
}
function visiblePanes(): { pane: HTMLElement; plane: HTMLElement }[] {
  return mode === "curtain"
    ? [{ pane: paneA, plane: planeA }]
    : [
        { pane: paneA, plane: planeA },
        { pane: paneB, plane: planeB },
      ];
}
function fitFor(): number {
  let z = Number.POSITIVE_INFINITY;
  for (const v of visiblePanes()) {
    const b = paneBox(v.pane);
    if (b.w <= 0 || b.h <= 0) continue;
    z = Math.min(z, b.w / upW(), b.h / upH());
  }
  return Number.isFinite(z) ? z : 0.25;
}

function layout() {
  stage.dataset.mode = mode;
  const stacked = mode !== "curtain" && window.matchMedia("(max-width: 760px)").matches;
  const cols = mode === "curtain" || stacked ? 1 : 2;
  const stageW = stage.clientWidth || 800;
  const cellW = Math.floor((stageW - (cols - 1) * 1) / cols);
  const cap = window.innerHeight * (mode === "curtain" ? 0.78 : stacked ? 0.36 : 0.66);
  const h = Math.max(150, Math.round(Math.min(cellW * 0.75, cap)));
  const w = Math.round(h / 0.75);
  for (const pane of [paneA, paneB]) {
    pane.style.height = h + "px";
    pane.style.width = w + "px";
  }
  fitZoom = fitFor();
  if (atFit) zoom = fitZoom;
  clampPan();
  apply();
}

function clampPan() {
  const z = scale();
  const pw = upW() * z;
  const ph = upH() * z;
  const b = paneBox(paneA);
  const mx = b.w / 2 / pw;
  const my = b.h / 2 / ph;
  cx = pw <= b.w + 0.5 ? 0.5 : Math.min(Math.max(cx, mx), 1 - mx);
  cy = ph <= b.h + 0.5 ? 0.5 : Math.min(Math.max(cy, my), 1 - my);
}

/* ── 그리기 ──────────────────────────────────────────── */
function apply() {
  const z = scale();
  const pw = upW() * z;
  const ph = upH() * z;
  for (const v of visiblePanes()) {
    v.plane.style.width = pw.toFixed(2) + "px";
    v.plane.style.height = ph.toFixed(2) + "px";
    v.plane.style.transform = `translate(${(-cx * 100).toFixed(4)}%, ${(-cy * 100).toFixed(4)}%)`;
  }
  imgAI.style.clipPath = mode === "curtain" && !blinkOn ? `inset(0 0 0 ${(split * 100).toFixed(3)}%)` : "none";
  divider.style.left = (split * 100).toFixed(3) + "%";
  grip.setAttribute("aria-valuenow", String(Math.round(split * 100)));
  grip.setAttribute("aria-valuetext", `화면 ${Math.round(split * 100)}% 지점`);
  updateTags();
  updateMarkers();
  updateHud();
}

function updateTags() {
  const s = stat();
  const z = scale();
  tagA.textContent = mode === "pixel" ? `원본 · 화면 ${Math.round(z * 400)}%` : `원본 ${s.orig_w}×${s.orig_h}`;
  tagB.textContent = mode === "pixel" ? `4배 · 화면 ${Math.round(z * 100)}%` : `4배 ${s.up_w}×${s.up_h}`;
  tagCurtain.textContent = mode === "pixel" ? `4배 · 화면 ${Math.round(z * 100)}%` : `4배 ${s.up_w}×${s.up_h}`;
}

function updateMarkers() {
  const z = scale();
  const pw = upW() * z;
  const ph = upH() * z;
  const b = paneBox(paneA);
  const hs = stat().hotspots;
  const nodes = Array.from(markersA.querySelectorAll<HTMLButtonElement>(".mk"));
  nodes.forEach((node, i) => {
    const h = hs[i];
    if (!h) {
      node.style.display = "none";
      return;
    }
    const x = b.w / 2 + (h.x - cx) * pw;
    const y = b.h / 2 + (h.y - cy) * ph;
    const near = x > -24 && x < b.w + 24 && y > -24 && y < b.h + 24;
    node.style.display = near && !(mode !== "curtain" && node.dataset.pane === "b") ? "" : "none";
    node.style.left = x.toFixed(1) + "px";
    node.style.top = y.toFixed(1) + "px";
  });
}

function updateHud() {
  const z = scale();
  const b = paneBox(paneA);
  const vw = b.w / z;
  const vh = b.h / z;
  const pct = Math.round(z * 100);
  zoomval.textContent = atFit ? `맞춤 ${pct}%` : `${pct}%`;
  hudZoom.textContent = Math.abs(z - 1) < 0.004 ? "100% · 1:1" : `${pct}%`;
  hudRegion.textContent = `${Math.round(vw)}×${Math.round(vh)}px · 원본 ${Math.round(vw / 4)}×${Math.round(vh / 4)}px`;
}

function updateCursor(e: PointerEvent | MouseEvent) {
  const r = paneA.getBoundingClientRect();
  const b = paneBox(paneA);
  const px = e.clientX - r.left;
  const py = e.clientY - r.top;
  if (px < 0 || py < 0 || px > b.w || py > b.h) {
    hudCursor.textContent = "—";
    return;
  }
  const z = scale();
  const ix = cx * upW() + (px - b.w / 2) / z;
  const iy = cy * upH() + (py - b.h / 2) / z;
  hudCursor.textContent = `4배 ${Math.round(ix)}, ${Math.round(iy)} · 원본 ${Math.round(ix / 4)}, ${Math.round(iy / 4)}`;
}

/* ── 줌 / 이동 ───────────────────────────────────────── */
function zoomTo(target: number, px: number, py: number) {
  const b = paneBox(paneA);
  const z0 = scale();
  const fx = cx + (px - b.w / 2) / (upW() * z0);
  const fy = cy + (py - b.h / 2) / (upH() * z0);
  const lo = Math.max(0.02, fitZoom * 0.55);
  const z1 = Math.min(3, Math.max(lo, target));
  atFit = false;
  zoom = z1;
  cx = fx - (px - b.w / 2) / (upW() * z1);
  cy = fy - (py - b.h / 2) / (upH() * z1);
  clampPan();
  apply();
}

const STEPS = [0.05, 0.08, 0.1, 0.14, 0.18, 0.25, 0.33, 0.4, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3];
function stepZoom(dir: 1 | -1) {
  const z = scale();
  const target =
    dir > 0 ? STEPS.find((s) => s > z * 1.02) : [...STEPS].reverse().find((s) => s < z * 0.98);
  if (target === undefined) return;
  const b = paneBox(paneA);
  zoomTo(target, b.w / 2, b.h / 2);
}

function doFit() {
  atFit = true;
  fitZoom = fitFor();
  zoom = fitZoom;
  clampPan();
  apply();
}
function doOneToOne() {
  const b = paneBox(paneA);
  zoomTo(1, b.w / 2, b.h / 2);
}
function goHotspot(i: number) {
  const h = stat().hotspots[i];
  if (!h) return;
  cx = h.x;
  cy = h.y;
  const b = paneBox(paneA);
  // 픽셀 모드에서는 1:1, 그 밖에서는 그 구역이 들어오는 만큼(최대 1:1)
  const fitRegion = Math.min(1, Math.max(0.2, b.w / (h.w * 4)));
  atFit = false;
  zoom = mode === "pixel" ? 1 : fitRegion;
  clampPan();
  apply();
}

/* ── 보기 방식 ───────────────────────────────────────── */
function setMode(m: Mode) {
  mode = m;
  Array.from(modesBox.querySelectorAll<HTMLButtonElement>("button")).forEach((b) => {
    const on = b.dataset.mode === m;
    b.classList.toggle("on", on);
    b.setAttribute("aria-selected", String(on));
  });
  if (m === "curtain") {
    planeA.append(imgO, imgAI);
  } else {
    planeA.append(imgO);
    planeB.append(imgAI);
  }
  stopBlink();
  btnBlink.hidden = m !== "curtain";
  if (m === "side") {
    atFit = true;
  } else if (m === "pixel") {
    const h = stat().hotspots[0];
    atFit = false;
    zoom = 1;
    if (h) {
      cx = h.x;
      cy = h.y;
    }
  }
  layout();
  if (m !== "curtain" && window.matchMedia("(max-width: 760px)").matches) {
    stage.scrollIntoView({ block: "start", behavior: "smooth" });
  }
}

/* ── 커튼 ────────────────────────────────────────────── */
function setSplit(v: number) {
  split = Math.min(1, Math.max(0, v));
  apply();
}
function splitFromEvent(e: PointerEvent) {
  const r = paneA.getBoundingClientRect();
  setSplit((e.clientX - r.left) / r.width);
}

/* ── 깜빡 비교 ───────────────────────────────────────── */
function stopBlink() {
  if (blinkTimer) window.clearInterval(blinkTimer);
  blinkTimer = 0;
  blinkOn = false;
  blinkPhase = false;
  imgAI.style.opacity = "1";
  imgO.style.opacity = "1";
  btnBlink.classList.remove("on");
  btnBlink.textContent = "깜빡 비교";
  apply();
}
function toggleBlink() {
  if (mode !== "curtain") setMode("curtain");
  if (blinkOn) {
    stopBlink();
    return;
  }
  blinkOn = true;
  blinkPhase = false;
  btnBlink.classList.add("on");
  btnBlink.textContent = "깜빡 끄기";
  blinkTimer = window.setInterval(() => {
    blinkPhase = !blinkPhase;
    imgAI.style.opacity = blinkPhase ? "0" : "1";
    apply();
  }, 700);
}

/* ── 정보 ────────────────────────────────────────────── */
function buildPicker() {
  PAIRS.forEach((p, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pick";
    b.dataset.i = String(i);
    const thumb = THUMBS[`./thumbs/${p.num}.webp`] ?? "";
    b.innerHTML =
      `<img class="pick-thumb" alt="" src="${thumb}" loading="lazy" decoding="async">` +
      `<span class="pick-label"><span class="pick-num">${p.num}</span></span>` +
      `<span class="pick-subj">${p.subject_ko}</span>`;
    b.addEventListener("click", () => setItem(i));
    picker.append(b);
  });
}

function updatePicker() {
  Array.from(picker.querySelectorAll<HTMLButtonElement>(".pick")).forEach((b, i) => {
    b.classList.toggle("on", i === idx);
    if (i === idx) b.setAttribute("aria-current", "true");
    else b.removeAttribute("aria-current");
  });
}

function buildMarkers() {
  markersA.replaceChildren();
  for (let i = 0; i < 3; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "mk";
    b.textContent = String(i + 1);
    b.title = `디테일 지점 ${i + 1}로 이동`;
    b.setAttribute("aria-label", `디테일 지점 ${i + 1}로 이동`);
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      goHotspot(i);
    });
    markersA.append(b);
  }
}

function renderInfo() {
  const p = pair();
  const s = stat();
  const m = meta();
  infoNum.textContent = p.num;
  infoSubject.textContent = p.subject_ko;
  infoTags.innerHTML = Object.values(m.tags)
    .map((t) => `<span class="chip">${t.label_ko} <b>${t.name_ko}</b></span>`)
    .join("");
  infoNote.textContent = m.note_ko;

  const a4dpi = Math.round(Math.min(s.up_w / (21.0 / 2.54), s.up_h / (29.7 / 2.54)));
  const tone = s.mean_src_rgb
    .map((v, i) => {
      const d = ((s.mean_up_rgb[i] - v) / v) * 100;
      return `${["R", "G", "B"][i]} ${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}%`;
    })
    .join(" · ");
  const rows: [string, string][] = [
    ["원본", `${s.orig_w}×${s.orig_h} · ${mp(s.orig_w * s.orig_h)}MP · ${kb(s.orig_bytes)}`],
    ["4배", `${s.up_w}×${s.up_h} · ${mp(s.up_w * s.up_h)}MP · ${mb(s.up_bytes)}`],
    ["픽셀", `가로 ×4, 세로 ×4 (총 16배)`],
    ["용량", `${mb(s.up_bytes)} <span class="sub">(원본의 ${(s.up_bytes / s.orig_bytes).toFixed(1)}배)</span>`],
    ["톤", `${tone} <span class="sub">(채널별 평균, 원본 대비)</span>`],
    ["인쇄", `A4 가득 채우면 약 ${a4dpi}dpi`],
    ["모델", `${p.model}`],
  ];
  infoStats.innerHTML = rows
    .map(([k, v]) => `<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`)
    .join("");

  hotBtns.innerHTML = s.hotspots
    .map(
      (h, i) =>
        `<button type="button" class="hotbtn" data-h="${i}">지점 <span>${i + 1}</span> · ${Math.round(h.x * 100)}% · ${Math.round(h.y * 100)}%</button>`,
    )
    .join("");
  Array.from(hotBtns.querySelectorAll<HTMLButtonElement>(".hotbtn")).forEach((b) => {
    b.addEventListener("click", () => goHotspot(Number(b.dataset.h)));
  });
}

/* ── 사진 전환 ───────────────────────────────────────── */
function setItem(i: number) {
  idx = (i + PAIRS.length) % PAIRS.length;
  const p = pair();
  imgO.src = asset(p.original.src);
  imgO.alt = `${p.subject_ko} 원본`;
  imgAI.src = asset(p.upscale4x.src);
  imgAI.alt = `${p.subject_ko} 4배 업스케일`;
  stage.dataset.loading = "1";
  loadingText.textContent = `4배 이미지 불러오는 중 · ${mb(stat().up_bytes)}`;
  buildMarkers();
  updatePicker();
  renderInfo();
  apply();
  prefetchNext();
}

let prefetchTimer = 0;
function prefetchNext() {
  if (prefetchTimer) window.clearTimeout(prefetchTimer);
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  prefetchTimer = window.setTimeout(() => {
    const next = PAIRS[(idx + 1) % PAIRS.length];
    const im = new Image();
    im.src = asset(next.upscale4x.src);
  }, 2500);
}

/* ── 이벤트 ──────────────────────────────────────────── */
imgAI.addEventListener("load", () => {
  stage.dataset.loading = "0";
});
imgAI.addEventListener("error", () => {
  loadingText.textContent = "4배 이미지를 불러오지 못했습니다";
});

modesBox.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-mode]");
  if (b?.dataset.mode) setMode(b.dataset.mode as Mode);
});
btnFit.addEventListener("click", doFit);
btnOne.addEventListener("click", doOneToOne);
btnBlink.addEventListener("click", toggleBlink);
btnInterp.addEventListener("click", () => {
  const on = !imgO.classList.contains("px");
  imgO.classList.toggle("px", on);
  btnInterp.classList.toggle("on", on);
  btnInterp.textContent = on ? "원본 보간: 픽셀" : "원본 보간: 부드럽게";
});
el<HTMLButtonElement>("#zoomin").addEventListener("click", () => stepZoom(1));
el<HTMLButtonElement>("#zoomout").addEventListener("click", () => stepZoom(-1));

let drag: { id: number; x: number; y: number; cx: number; cy: number } | null = null;
stage.addEventListener("pointerdown", (e) => {
  if ((e.target as HTMLElement).closest("#grip, .mk")) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx, cy };
  stage.setPointerCapture(e.pointerId);
  stage.classList.add("dragging");
});
stage.addEventListener("pointermove", (e) => {
  updateCursor(e);
  if (!drag || drag.id !== e.pointerId) return;
  const z = scale();
  cx = drag.cx - (e.clientX - drag.x) / (upW() * z);
  cy = drag.cy - (e.clientY - drag.y) / (upH() * z);
  clampPan();
  apply();
});
function endDrag(e: PointerEvent) {
  if (drag && drag.id === e.pointerId) {
    drag = null;
    stage.classList.remove("dragging");
  }
}
stage.addEventListener("pointerup", endDrag);
stage.addEventListener("pointercancel", endDrag);
stage.addEventListener("pointerleave", () => {
  hudCursor.textContent = "—";
});
stage.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const r = paneA.getBoundingClientRect();
    const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
    zoomTo(scale() * factor, e.clientX - r.left, e.clientY - r.top);
  },
  { passive: false },
);
stage.addEventListener("dblclick", (e) => {
  if ((e.target as HTMLElement).closest("#grip, .mk")) return;
  if (atFit) {
    const r = paneA.getBoundingClientRect();
    zoomTo(1, e.clientX - r.left, e.clientY - r.top);
  } else {
    doFit();
  }
});

grip.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  grip.setPointerCapture(e.pointerId);
  const move = (ev: PointerEvent) => splitFromEvent(ev);
  const up = (ev: PointerEvent) => {
    grip.releasePointerCapture(ev.pointerId);
    grip.removeEventListener("pointermove", move);
    grip.removeEventListener("pointerup", up);
  };
  grip.addEventListener("pointermove", move);
  grip.addEventListener("pointerup", up);
});
grip.addEventListener("keydown", (e) => {
  const step = e.shiftKey ? 0.05 : 0.01;
  if (e.key === "ArrowLeft") {
    setSplit(split - step);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === "ArrowRight") {
    setSplit(split + step);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === "Home") {
    setSplit(0);
    e.preventDefault();
  } else if (e.key === "End") {
    setSplit(1);
    e.preventDefault();
  }
});

window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === "ArrowLeft" || k === "ArrowRight") {
    if (e.shiftKey) setSplit(split + (k === "ArrowLeft" ? -0.02 : 0.02));
    else setItem(idx + (k === "ArrowLeft" ? -1 : 1));
    e.preventDefault();
  } else if (k === "0") {
    doFit();
  } else if (k === "1") {
    doOneToOne();
  } else if (k.toLowerCase() === "b") {
    toggleBlink();
  } else if (k.toLowerCase() === "m") {
    setMode(mode === "curtain" ? "side" : mode === "side" ? "pixel" : "curtain");
  } else if (k === "+" || k === "=") {
    stepZoom(1);
  } else if (k === "-" || k === "_") {
    stepZoom(-1);
  }
});

let rafId = 0;
function onResize() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    layout();
  });
}
window.addEventListener("resize", onResize);
window.addEventListener("orientationchange", onResize);

/* ── 시작 ────────────────────────────────────────────── */
buildPicker();
buildMarkers();
setMode("curtain");
setItem(0);
layout();
