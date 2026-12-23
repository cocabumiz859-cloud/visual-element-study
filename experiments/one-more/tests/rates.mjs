// 기기마다 소리 장치의 빠르기(표본율)가 다르다. 어떤 빠르기에서도 스피커까지 소리가 가는지 실제로 잰다.
//   node tests/rates.mjs                 게임 다섯 × 44100·48000 (태블릿·휴대폰은 대개 48000)
//   node tests/rates.mjs --rates 16000,96000 --ids owl
import { createRequire } from "node:module"; const require = createRequire(import.meta.url);
import { args, serve } from "./lib.mjs";
const { chromium } = require("playwright"), a = args(), list = (v, d) => (typeof v === "string" ? v.split(",") : d), ids = list(a.ids, ["owl", "snow", "slash", "breath", "tray"]), rates = list(a.rates, ["44100", "48000"]).map(Number);
const srv = await serve(), br = await chromium.launch({ args: ["--autoplay-policy=document-user-activation-required"] }); let bad = 0;
const probe = (rate) => {
  const A = globalThis.AudioContext, c0 = AudioNode.prototype.connect; globalThis.PEAK = 0;
  globalThis.AudioContext = class extends A { constructor(o) { super({ ...o, sampleRate: rate }); globalThis.CTX = this; } };
  AudioNode.prototype.connect = function (d, ...r) { if (d === this.context.destination) { const n = this.context.createAnalyser(); n.fftSize = 2048; c0.call(this, n); globalThis.EAR = n; } return c0.call(this, d, ...r); };
  setInterval(() => { if (!globalThis.EAR) return; const b = new Float32Array(2048); EAR.getFloatTimeDomainData(b); for (const v of b) PEAK = Math.max(PEAK, Math.abs(v)); }, 30);
};
const one = async (id, rate) => {
  const c = await br.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.addInitScript(probe, rate); await p.goto(srv.url + "/index.html"); await p.waitForTimeout(2500);
  await p.locator(`.card[data-id=${id}]`).tap(); await p.waitForTimeout(1200); const t = await c.newCDPSession(p), touch = (type, ...q) => t.send("Input.dispatchTouchEvent", { type, touchPoints: q });
  await touch("touchStart", { x: 410, y: 800 }); await p.waitForTimeout(500); await touch("touchMove", { x: 460, y: 500 }); await p.waitForTimeout(900); await touch("touchEnd"); await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({ state: globalThis.CTX?.state ?? "없음", rate: globalThis.CTX?.sampleRate, peak: PEAK })), ok = r.state === "running" && r.rate === rate && r.peak > 0.05; if (!ok) bad++;
  console.log(ok ? "통과" : "실패", id, r.rate + "Hz", r.state, "가장 큰 소리", r.peak.toFixed(3)); await c.close();
};
for (const r of rates) for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map((id) => one(id, r)));
await br.close(); srv.close(); console.log(bad ? `실패 ${bad}건` : "모두 통과"); process.exitCode = bad ? 1 : 0;
