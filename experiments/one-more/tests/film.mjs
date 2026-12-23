// 게임 장면을 연속 사진으로 뽑는다. 시간은 시험 코드가 넘기므로 몇 번을 돌려도 똑같다.
//   node tests/film.mjs <id> [--bot greedy] [--seed 3] [--size 390x844] [--from 0 --to 6 --n 12]
//   node tests/film.mjs <id> --around end --from -0.5 --to 1.6 --n 12        끝나는 순간 앞뒤
//   node tests/film.mjs <id> --around burst:3 --from -0.2 --to 0.6           sim 사건 burst 의 3번째 앞뒤
//   node tests/film.mjs <id> --script "0:down 200,400; 0.8:up"               직접 조작
//   node tests/film.mjs home [--pt 1.3]                                      고르기 화면
//   공통: --scale 0.5 --cols 6 --dpr 1 --out 파일.png
import { args, boot, begin, go, sheet, parseScript } from "./lib.mjs"; import os from "node:os"; import path from "node:path";
const a = args(), id = a._[0], size = a.size ?? "390x844", [w, h] = size.split("x").map(Number), scale = +(a.scale ?? (w > h ? 0.36 : 0.5)), seed = +(a.seed ?? 1), bot = a.bot ?? "normal";
const out = path.resolve(a.out ?? path.join(process.env.SHOTS ?? os.tmpdir(), `${id}-${a.script ? "script" : bot}-${seed}-${a.around ?? "t"}-${size}.png`));
const b = await boot({ size, dpr: +(a.dpr ?? 1), query: `t=1&dpr=${a.dpr ?? 1}&pt=${a.pt ?? 1.3}` }), { page } = b;
try {
  if (id === "home") { await page.waitForTimeout(300); await page.evaluate(() => T.posters()); await page.screenshot({ path: out }); console.log(out); }
  else {
    const script = a.script ? parseScript(a.script) : null; let base = 0, from = +(a.from ?? 0), to = +(a.to ?? from + 3); const n = +(a.n ?? 12);
    if (a.around) { const [ev, k] = String(a.around).split(":"); await begin(page, id, { bot, seed, script }); const r = await page.evaluate(([e, k, m]) => H.until(e, k, m), [ev, +(k ?? 1), 60 * +(a.max ?? 180)]); if (!r) { const m = await page.evaluate(() => { const c = {}; for (const x of H.marks) c[x.t] = (c[x.t] ?? 0) + 1; return c; }); throw new Error(`사건 "${a.around}" 이(가) 일어나지 않음. 일어난 것: ${JSON.stringify(m)}`); } base = r.f / 60; }
    await begin(page, id, { bot, seed, script }); const shots = []; let f = 0;
    for (let i = 0; i < n; i++) { const t = base + from + (n > 1 ? (i / (n - 1)) * (to - from) : 0), F = Math.max(1, Math.round(t * 60)); if (F > f + 1) await go(page, F - f - 1, true); if (F > f) await go(page, 1); f = Math.max(F, f); shots.push({ png: await page.screenshot(), label: `${(F / 60).toFixed(2)}초${a.around ? ` (${t - base >= 0 ? "+" : ""}${(t - base).toFixed(2)})` : ""}` }); }
    await sheet(page, shots, out, { scale, w, h, cols: a.cols && +a.cols }); console.log(out, a.around ? `기준 ${base.toFixed(2)}초` : "");
  }
} catch (e) { console.error("실패:", e.message); process.exitCode = 1; }
if (b.errors.length) { console.error("화면 오류 " + b.errors.length + "건:\n" + [...new Set(b.errors)].slice(0, 8).join("\n")); process.exitCode = 1; }
await b.close();
