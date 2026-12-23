// 껍데기: 게임 고르기 → 바로 시작 → 끝나면 아무 데나 눌러 한 판 더.
// "한 판 더"를 몇 번, 얼마나 빨리 눌렀는지 센다. 이 페이지의 단 하나뿐인 기준이라서.
import { Input } from "./core/input.js";
import { Sound } from "./core/audio.js";
import { drain } from "./core/kit.js";
import { GAMES } from "./games.js";

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), TEST = Q.has("t");
const stage = $("stage"), over = $("over"), hint = $("hint"), homeView = $("pick"), root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("hpd." + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("hpd." + k, JSON.stringify(v)); } catch { /* 저장이 막혀도 게임은 된다 */ } },
};

const snd = new Sound(), input = new Input(stage), wait = (ms) => new Promise((r) => setTimeout(r, ms));
// st: home | loading | ready(첫 입력 기다림) | play | end(끝난 장면) | over(결과) | paused
let cur = null, inst = null, st = "home", now = 0, last = 0, token = 0, endAt = 0, overAt = 0, overIn = 0, was = "play";
snd.muted = store.get("mute", false);

// ---- 기록
const rec = (id) => ({ best: null, again: 0, quick: [], ...store.get(id, {}) });
const save = (id, r) => { store.set(id, r); paintCounts(); };
const setVars = (el, map) => { for (const [k, v] of Object.entries(map)) el.style.setProperty("--" + k, v); };

// ---- 게임에게 건네는 도구 상자
const kit = {
  stage, input, snd, calm, test: TEST, W: 1, H: 1, dpr: 1, canvas: null, g: null, cap: 1,
  /** 시험할 때 화면을 건너뛰고 빨리 감기 위한 표시. true 면 그리기만 생략한다. */
  blind: false,
  get touch() { return input.kind === "touch" || (!input.seen && matchMedia("(pointer: coarse)").matches); },
  get best() { return cur ? rec(cur.id).best : null; },
  /** 첫 입력이 들어와 판이 시작됐을 때. 손짓 표시를 지운다. */
  started() { if (st === "ready") st = "play"; hint.hidden = true; },
  /**
   * 판이 끝난 바로 그 순간 한 번 부른다(죽었든 성공했든). 기록은 즉시 저장되고,
   * delay 초 동안 마지막 장면을 보여 준 뒤 결과가 뜬다. 신기록이면 true.
   *   value  비교용 숫자(클수록 좋음)      score 보여 줄 글자   unit 단위
   *   line   실제로 계산한 "아깝다" 한 줄   sub   덧붙임(선택)
   *   place  "bottom" | "top"              delay 기본 0.55(최대 0.9)
   *   ink, shade  글자색·그늘색(선택)
   */
  end(o) {
    if (st === "end" || st === "over") return false;
    st = "end"; endAt = now; overIn = Math.min(o.delay ?? 0.55, 0.9); hint.hidden = true;
    const r = rec(cur.id), prev = r.best, best = o.value > 0 && (prev === null || o.value > prev);
    if (best) { r.best = o.value; r.bestText = o.score + (o.unit ?? ""); save(cur.id, r); }
    $("o-line").textContent = o.line ?? ""; $("o-score").firstChild.textContent = o.score; $("o-unit").textContent = o.unit ?? "";
    $("o-best").textContent = best ? (prev === null ? "첫 기록" : "신기록") : r.bestText ? `최고 ${r.bestText}` : ""; $("o-sub").textContent = o.sub ?? "";
    over.dataset.place = o.place ?? "bottom"; over.dataset.best = best ? "1" : "";
    over.style.cssText = ""; if (o.ink) over.style.setProperty("--over-ink", o.ink); if (o.shade) over.style.setProperty("--over-shade", o.shade);
    return best;
  },
  /** 위쪽 막대 색을 장면에 맞춰 바꾼다. {bar, "bar-ink", accent} */
  tone(map) { setVars(root, map); },
  buzz(p) { if (!TEST) try { navigator.vibrate?.(p); } catch { /* 진동 없는 기기 */ } },
};

/** 큰 숫자가 화면 밖으로 나가면 들어올 때까지 줄인다. */
function fitScore() { const s = $("o-score"); s.style.fontSize = ""; for (let i = 0; i < 8 && over.scrollWidth > over.clientWidth; i++) s.style.fontSize = parseFloat(getComputedStyle(s).fontSize) * 0.9 + "px"; }

// ---- 크기
function fit() {
  const b = stage.getBoundingClientRect(); kit.W = Math.max(1, Math.round(b.width)); kit.H = Math.max(1, Math.round(b.height)); input.measure();
  kit.dpr = TEST && Q.get("dpr") ? +Q.get("dpr") : Math.max(1, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (kit.W * kit.H)))) * kit.cap;
  const c = kit.canvas; if (!c) return;
  c.width = Math.round(kit.W * kit.dpr); c.height = Math.round(kit.H * kit.dpr); kit.g?.setTransform(kit.dpr, 0, 0, kit.dpr, 0, 0); inst?.resize?.();
}
new ResizeObserver(() => { if (cur) fit(); else drawPosters(true); }).observe(stage);

// ---- 게임 열기·다시 하기
const newSeed = () => (Q.get("seed") ? +Q.get("seed") : (Math.random() * 2 ** 31) | 0);
async function open(id, seed) {
  const def = GAMES.find((g) => g.id === id); if (!def) return home();
  close(); document.activeElement?.blur?.(); const my = ++token; cur = def; st = "loading"; homeView.hidden = true; stage.hidden = false; root.dataset.game = id;
  setVars(root, def.tone); paintTabs(); if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  let mod; try { mod = (await def.load()).default; } catch (e) { console.error(e); if (my === token) home(); return; } if (my !== token) return;
  const c = document.createElement("canvas"); c.setAttribute("aria-label", def.name + " 게임 화면"); stage.prepend(c);
  kit.canvas = c; kit.g = mod.gl ? null : c.getContext("2d", { alpha: false }); kit.cap = ad.found.get(id)?.cap ?? 1; Object.assign(ad, { n: 0, avg: 0, was: 0, want: 0, off: !!ad.found.get(id)?.off });
  if (mod.sounds) { snd.define(mod.sounds, id); if (!TEST) bakeFor(id, Object.keys(mod.sounds), my); }
  fit(); inst = mod.mount(kit); inst.reset({ first: true, seed: seed ?? newSeed() }); st = "ready"; hint.dataset.kind = def.hint; hint.style.bottom = def.hintAt ?? ""; hint.hidden = false; last = 0;
}
function close() {
  try { inst?.destroy?.(); } catch (e) { console.error(e); }
  snd.stopAll(); kit.canvas?.remove(); inst = cur = kit.canvas = kit.g = null; over.hidden = hint.hidden = $("resume").hidden = true; stage.style.cursor = ""; root.removeAttribute("style");
}
function again() {
  if (st !== "over") return; const r = rec(cur.id); r.again++; r.quick = [...r.quick, +(now - overAt).toFixed(2)].slice(-20); save(cur.id, r);
  over.hidden = true; snd.stopAll(); setVars(root, cur.tone); inst.reset({ first: false, seed: newSeed() }); st = "play";
}
function home() {
  close(); token++; st = "home"; delete root.dataset.game; homeView.hidden = false; stage.hidden = true;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search); paintTabs(); paintCounts(); drawPosters(true);
}

// ---- 입력
/** 결과가 뜨고 0.2초 뒤부터. 죽는 순간 연타하던 손가락이 결과를 지워 버리지 않을 만큼만. */
const canAgain = () => st === "over" && now - overAt > 0.2;
input.on = {
  live: () => !!inst,
  press(i) { snd.unlock(); if (st === "paused") return resume(); if (st === "over") { if (!canAgain()) return; again(); } if (st === "ready" || st === "play") inst?.press?.(i); },
  release(i) { snd.unlock(); if (st === "ready" || st === "play") inst?.release?.(i); },
  move(i) { if (st === "ready" || st === "play") inst?.move?.(i); },
  /** 누른 채로 창을 벗어났다. 게임이 cancel 을 모르면 그냥 뗀 것으로 친다. */
  cancel(i) { if (st === "ready" || st === "play") inst?.cancel ? inst.cancel(i) : inst?.release?.(i); },
  key(k) {
    if (k === "Escape") { if (inst) home(); return true; }
    if (k === "m" || k === "ㅡ") { toggleMute(); return true; }
    if (/^[1-5]$/.test(k) && GAMES[k - 1]) { snd.unlock(); open(GAMES[k - 1].id); return true; }
    return false;
  },
};
for (const t of ["pointerup", "touchend", "click", "keydown"]) addEventListener(t, () => snd.unlock(), { capture: true, passive: true });
// "한 판 더" 단추를 눌러도 화면 아무 데나 누른 것과 똑같다. 그 손가락이 그대로 새 판의 첫 조작이 된다.
$("again").addEventListener("click", (e) => { if (e.detail === 0 && canAgain()) again(); });

// ---- 멈춤
function pause() { if (st !== "play") return; was = st; st = "paused"; snd.pause(); $("resume").hidden = false; }
function resume() { if (st !== "paused") return; st = was; snd.resume(); $("resume").hidden = true; last = 0; }
document.addEventListener("visibilitychange", () => { if (document.hidden) { input.reset(); pause(); snd.pause(); } else if (st !== "paused") snd.resume(); });
$("resume").addEventListener("click", resume);

// ---- 매 프레임
function step(dt) {
  if (!inst || st === "paused" || st === "loading") return;
  now += dt; if (st === "end" && now - endAt >= overIn) { st = "over"; overAt = now; over.hidden = false; fitScore(); settle(); }
  snd.frame(dt); inst.frame(dt);
}
function loop(ts) {
  requestAnimationFrame(loop); const raw = last ? (ts - last) / 1000 : 0; last = ts; if (st === "home") return drawPosters();
  step(Math.min(raw, 0.05)); if (inst) adapt(raw);
}
/**
 * 기기가 버거워하면 해상도부터 낮춘다(움직임이 먼저다). 낮춰도 그대로면 화면 주사율이 원래 낮은 것이니 되돌린다.
 * 캔버스를 새로 까는 순간은 뚝 끊기므로, 정말 못 봐 줄 정도가 아니면 판이 끝날 때까지 미룬다. 한 번 찾은 값은 기억한다.
 */
const ad = { n: 0, avg: 0, was: 0, want: 0, off: false, found: new Map() };
function adapt(raw) {
  if (ad.off || ad.want || raw <= 0 || raw > 0.2) return; ad.avg = ad.avg ? ad.avg * 0.96 + raw * 0.04 : raw; if (++ad.n < 100) return;
  if (ad.was) { if (ad.avg > ad.was * 0.9) { ad.want = kit.cap / 0.75; ad.off = true; return settle(); } ad.was = 0; }
  if (ad.avg > 1 / 46 && kit.cap > 0.5) { ad.was = ad.avg; ad.want = kit.cap * 0.75; settle(); }
}
function settle() {
  if (!ad.want || (st === "play" && ad.avg < 1 / 28) || st === "end") return;
  kit.cap = ad.want; ad.want = ad.n = ad.avg = 0; ad.found.set(cur.id, { cap: kit.cap, off: ad.off }); fit();
}

// ---- 미리 준비: 고르는 동안 뒤에서 게임을 불러오고 소리를 구워 둔다. 누르는 순간 바로 시작되게.
let oven = null;
if (!TEST) try {
  oven = new Worker(new URL("./core/oven.js", import.meta.url), { type: "module" });
  oven.onmessage = ({ data: [id, name, x] }) => snd.stock(id, name, x); oven.onerror = () => { oven = null; };
  oven.postMessage("base"); for (const g of GAMES) oven.postMessage(g.id);
} catch { oven = null; }
async function bakeFor(id, names, my) {
  for (oven?.postMessage(id); oven && !snd.ready(names) && my === token; ) { await wait(60); if (++bakeFor.n > 60) break; } bakeFor.n = 0;
  if (my === token) snd.prebake(names); // 일꾼이 없거나 늦으면 여기서 조금씩 굽는다
}
bakeFor.n = 0;
async function warm() { await wait(900); for (const g of GAMES) { while (st !== "home") await wait(700); await g.load().catch(() => {}); await wait(120); } }

// ---- 고르기 화면과 위쪽 막대
const icon = {
  on: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z"/><path d="M15.2 9a4.2 4.2 0 0 1 0 6M17.8 6.4a7.9 7.9 0 0 1 0 11.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  off: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z"/><path d="m15.5 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
};
function toggleMute() { snd.mute(!snd.muted); store.set("mute", snd.muted); paintMute(); }
function paintMute() { const b = $("mute"); b.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${snd.muted ? icon.off : icon.on}</svg>`; b.setAttribute("aria-label", snd.muted ? "소리 켜기" : "소리 끄기"); b.setAttribute("aria-pressed", snd.muted); }
$("mute").addEventListener("click", toggleMute); $("home").addEventListener("click", home);
$("tabs").innerHTML = GAMES.map((g) => `<button data-id="${g.id}"><span>${g.name}</span><small></small></button>`).join("");
$("cards").innerHTML = GAMES.map((g, i) => `<button class="card" data-id="${g.id}" style='--card:${g.tone.bar};--card-ink:${g.tone["bar-ink"]};--card-font:${g.tone.font};--fs:${g.tone.fs ?? 1}'><canvas aria-hidden="true"></canvas><span class="t"><kbd>${i + 1}</kbd><b>${g.name}</b><small></small></span></button>`).join("");
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-id]"); if (b) { snd.unlock(); open(b.dataset.id); } });
function paintTabs() { for (const b of $("tabs").children) b.setAttribute("aria-current", cur?.id === b.dataset.id ? "true" : "false"); }
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
function paintCounts() {
  for (const g of GAMES) {
    const r = rec(g.id), t = document.querySelector(`#tabs [data-id=${g.id}] small`), c = document.querySelector(`#cards [data-id=${g.id}] small`);
    t.textContent = r.again ? "×" + r.again : ""; c.textContent = r.again ? `한 판 더 ${r.again}번 · 평균 ${avg(r.quick).toFixed(1)}초 만에` : r.bestText ? `최고 ${r.bestText}` : "";
  }
}
let pn = -1;
function drawPosters(force) {
  if (homeView.hidden) return; const t = performance.now() / 1000; if (!force && (calm || t - pn < 1 / 31)) return; pn = t;
  for (const [i, el] of [...$("cards").children].entries()) {
    const c = el.firstChild, w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio || 1, 1.6); if (!w) continue;
    const W = Math.round(w * d), H = Math.round(h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.save();
    try { GAMES[i].poster(g, w, h, TEST ? +(Q.get("pt") ?? 1.3) : t); } catch (err) { if (TEST) throw err; } g.restore();
  }
}
new ResizeObserver(() => drawPosters(true)).observe(homeView);

// ---- 시작
paintMute(); paintCounts(); paintTabs();
addEventListener("hashchange", () => { const id = location.hash.slice(1); if (id !== (cur?.id ?? "")) id ? open(id) : home(); });
if (TEST) {
  // 시험 모드: 시간이 저절로 흐르지 않고, 시험 코드가 한 칸씩 넘긴다. 화면용 난수도 고정한다.
  let r = 12345; Math.random = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x7fffffff; }; snd.log = []; drain.log = []; root.dataset.test = "1";
  globalThis.T = { open, home, again, step, kit, input, snd, ev: drain.log, get inst() { return inst; }, get st() { return st; }, get now() { return now; }, posters: () => drawPosters(true) };
}
const first = location.hash.slice(1); if (GAMES.some((g) => g.id === first)) open(first); else { home(); if (!TEST) warm(); }
if (!TEST) requestAnimationFrame(loop);
