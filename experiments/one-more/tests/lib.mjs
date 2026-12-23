// 시험 도구 공통: 정적 서버, 브라우저, 한 칸씩 넘기는 시계, 연속 사진(필름) 만들기.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

export function args(argv = process.argv.slice(2)) { const o = { _: [] }; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith("--")) { const n = argv[i + 1]; if (n === undefined || (n.startsWith("--") && !/^--?\d/.test(n))) o[a.slice(2)] = true; else { o[a.slice(2)] = n; i++; } } else o._.push(a); } return o; }

export async function serve(root = ROOT) {
  const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, path.normalize(p)); if (!f.startsWith(root)) { r.writeHead(403).end(); return; } fs.readFile(f, (e, b) => { if (e) { r.writeHead(404).end("없음"); return; } r.writeHead(200, { "content-type": (MIME[path.extname(f)] ?? "application/octet-stream") + "; charset=utf-8", "cache-control": "no-store" }).end(b); }); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); return { url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() };
}

export async function boot({ size = "390x844", dpr = 1, query = "t=1", hash = "", touch = false, file = "index.html" } = {}) {
  const { chromium } = require("playwright"), srv = await serve(), [w, h] = size.split("x").map(Number);
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push("오류: " + (e.stack || e.message))); page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver Message|Automatic fallback to software/.test(m.text())) errors.push(m.type() + ": " + m.text()); });
  await page.goto(`${srv.url}/${file}?${query}${hash ? "#" + hash : ""}`); await page.evaluate(() => document.fonts.ready);
  return { page, errors, url: srv.url, size: [w, h], close: async () => { await browser.close(); srv.close(); } };
}

/** 봇을 붙여 게임을 연다. 이후 go(page, 프레임수) 로 넘긴다. */
export async function begin(page, id, { bot = "normal", seed = 1, script = null, keep = false } = {}) {
  await page.evaluate(async ({ id, bot, seed, script, keep }) => {
    const t0 = globalThis.T; Object.assign(t0.kit.input, { down: false, seen: false }); t0.kit.input.keys.clear(); if (!keep) try { localStorage.clear(); } catch { /* 막힌 곳 */ } await t0.open(id, seed); const B = script ? null : await import(`/tests/bots/${id}.js`), pol = B?.policies[bot]; if (!script && !pol) throw new Error(`봇 "${bot}" 없음. 있는 것: ${Object.keys(B.policies)}`);
    t0.ev.length = 0;
    const H = globalThis.H = { f: 0, mem: { r: (seed * 7919) | 0, t: 0 }, marks: [], n: 0, st: t0.st, script: script ? [...script] : null,
      one() {
        const T = globalThis.T, live = T.st === "ready" || T.st === "play";
        if (this.script) { while (this.script.length && this.script[0].at <= this.f / 60 + 1e-6) { const c = this.script.shift(); T.kit.input.fake({ ...c.o }); } }
        else if (live) { this.mem.t += 1 / 60; const u = pol(T.inst.sim(), this.mem, 1 / 60); if (u) T.inst.drive(u); }
        T.step(1 / 60); this.f++;
        for (; this.n < T.ev.length; this.n++) this.marks.push({ ...T.ev[this.n], f: this.f });
        if (T.st !== this.st) { if (T.st === "end") this.marks.push({ t: "end", f: this.f }); if (T.st === "over") this.marks.push({ t: "over", f: this.f }); this.st = T.st; }
      },
      go(n, blind) { T.kit.blind = !!blind; for (let i = 0; i < n; i++) this.one(); T.kit.blind = false; return { f: this.f, st: T.st, marks: this.marks }; },
      /** 조건이 될 때까지. */
      until(name, k, max) { T.kit.blind = true; let c = 0, m = 0; while (this.f < max) { this.one(); for (; m < this.marks.length; m++) if (this.marks[m].t === name && ++c === k) { T.kit.blind = false; return { f: this.marks[m].f, st: T.st }; } } T.kit.blind = false; return null; },
    };
  }, { id, bot, seed, script, keep });
}
export const go = (page, n, blind = false) => page.evaluate(([n, b]) => globalThis.H.go(n, b), [n, blind]);

/** 사진들을 한 장으로 붙인다. shots=[{png, label}] */
export async function sheet(page, shots, out, { cols, scale = 0.5, w, h, bg = "#222" } = {}) {
  const c = cols ?? Math.min(shots.length, w > h ? 4 : 8), p = await page.context().browser().newPage({ viewport: { width: Math.ceil(c * (w * scale + 6) + 6), height: 400 }, deviceScaleFactor: 1 });
  await p.setContent(`<style>*{margin:0}body{background:${bg};padding:3px;font:700 13px sans-serif;color:#fff;display:grid;grid-template-columns:repeat(${c},${w * scale}px);gap:6px}img{width:100%;display:block}p{padding:2px 4px}</style>` + shots.map((s) => `<div><img src="data:image/png;base64,${s.png.toString("base64")}"><p>${s.label}</p></div>`).join(""));
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); fs.mkdirSync(path.dirname(out), { recursive: true }); await p.screenshot({ path: out, fullPage: true }); await p.close(); return out;
}
/** "0:down 200,400; 0.8:up; 1.2:move 100,300" → 명령 목록 */
export function parseScript(t) { return t.split(";").map((x) => x.trim()).filter(Boolean).map((x) => { const [, at, cmd, a, b] = /^([\d.]+)\s*:\s*(down|up|move)\s*(?:(-?[\d.]+)\s*,\s*(-?[\d.]+))?$/.exec(x) ?? (() => { throw new Error("명령을 읽을 수 없음: " + x); })(); const o = {}; if (a !== undefined) { o.x = +a; o.y = +b; } if (cmd === "down") o.down = true; if (cmd === "up") o.down = false; return { at: +at, o }; }).sort((p, q) => p.at - q.at); }
