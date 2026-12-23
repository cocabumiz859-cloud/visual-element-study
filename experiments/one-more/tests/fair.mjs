// 억울한 죽음이 있는지: 죽기 L 초 전으로 되감아 다르게 움직였을 때 살 수 있었는가.
//   node tests/fair.mjs <id> [--n 120] [--lead 0.5] [--bots normal,greedy,novice]
import { args, ROOT } from "./lib.mjs"; import { pathToFileURL } from "node:url"; import path from "node:path";
const a = args(), id = a._[0], load = (p) => import(pathToFileURL(path.join(ROOT, p)).href), S = await load(`games/${id}/sim.js`), B = await load(`tests/bots/${id}.js`), N = +(a.n ?? 120), L = +(a.lead ?? B.lead ?? 0.5), names = a.bots ? a.bots.split(",") : (B.fairBots ?? ["novice", "normal", "greedy"].filter((n) => B.policies[n]));
if (B.judge) { const r = await B.judge({ S, B, N }); console.log(r.text); process.exitCode = r.ok ? 0 : 1; }
else {
  let dead = 0, ok = 0; const bad = [];
  for (const n of names) for (let seed = 1; seed <= N; seed++) {
    const s = S.create(seed, B.view ?? null), mem = { r: (seed * 7919) | 0, t: 0 }, ring = []; let T = 0, k = 0;
    while (!s.over && T < 180) { if (k++ % 3 === 0) { ring.push([T, structuredClone(s)]); if (ring.length > 80) ring.shift(); } mem.t += 1 / 60; const u = B.policies[n](s, mem, 1 / 60) ?? {}; for (let i = 0; i < 2; i++) S.step(s, u, 1 / 120); s.ev = []; T += 1 / 60; }
    if (!s.over || (B.isDeath ? !B.isDeath(s) : false)) continue; dead++;
    const snap = [...ring].reverse().find(([t]) => t <= T - L) ?? ring[0]; let saved = false;
    for (const esc of B.escapes(snap[1])) { const c = structuredClone(snap[1]), m = { r: seed, t: 0 }; let t = snap[0]; const end = T + 1; while (!c.over && t < end) { m.t += 1 / 60; const u = esc(c, m, 1 / 60) ?? {}; for (let i = 0; i < 2; i++) S.step(c, u, 1 / 120); c.ev = []; t += 1 / 60; } if (!c.over || (B.isDeath && !B.isDeath(c))) { saved = true; break; } }
    if (saved) ok++; else bad.push(`${n}#${seed}@${T.toFixed(2)}초`);
  }
  console.log(`${id}: 죽음 ${dead}건 중 ${ok}건은 ${L}초 전에 다르게 움직이면 살 수 있었다 (${dead ? ((ok / dead) * 100).toFixed(1) : "-"}%)`); if (bad.length) console.log("피할 수 없던 죽음:", bad.slice(0, 12).join(", ")); process.exitCode = ok === dead ? 0 : 1;
}
