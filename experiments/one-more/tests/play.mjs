// 사람(또는 아무것도 모르는 첫 플레이어)이 한 수씩 두며 해 보는 서버. 시간은 step 만큼만 흐른다.
//   node tests/play.mjs <id> [--size 390x844] [--port 4801] [--seed 5]      띄워 두고
//   curl "localhost:4801/?down=200,500&step=0.6"       누르고 0.6초
//   curl "localhost:4801/?up=1&step=0.4"               떼고 0.4초
//   curl "localhost:4801/?move=100,500&step=0.5&n=6"   옮기고 0.5초(사진 6장)
//   curl "localhost:4801/?quit=1"
// 돌려주는 것: 그동안의 연속 사진 한 장 경로와 화면 상태.
import http from "node:http"; import os from "node:os"; import path from "node:path"; import { args, boot, begin, go, sheet } from "./lib.mjs";
const a = args(), id = a._[0], size = a.size ?? "390x844", [w, h] = size.split("x").map(Number), port = +(a.port ?? 4801), dir = a.dir ?? process.env.SHOTS ?? os.tmpdir(), b = await boot({ size, query: "t=1&dpr=1" }), { page } = b; let k = 0;
await begin(page, id, { seed: +(a.seed ?? 5), script: [] }); await go(page, 20);
http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://x"), P = u.searchParams, xy = (s) => { const [x, y] = s.split(",").map(Number); return { x, y: y - 48 }; };
  try {
    if (P.get("quit")) { r.end("끝\n"); await b.close(); process.exit(0); }
    const cmd = P.get("down") ? { ...xy(P.get("down")), down: true } : P.get("up") ? { ...(P.get("up").includes(",") ? xy(P.get("up")) : {}), down: false } : P.get("move") ? xy(P.get("move")) : null; if (cmd) await page.evaluate((c) => T.kit.input.fake(c), cmd);
    const step = +(P.get("step") ?? 0.5), n = Math.max(1, Math.min(12, +(P.get("n") ?? 5))), F = Math.max(n, Math.round(step * 60)), shots = []; let f = 0; for (let i = 1; i <= n; i++) { const t = Math.round((i / n) * F); await go(page, t - f - 1, true); await go(page, 1); f = t; shots.push({ png: await page.screenshot(), label: `+${(t / 60).toFixed(2)}초` }); }
    const out = path.join(dir, `play-${id}-${port}-${String(++k).padStart(3, "0")}.png`); await sheet(page, shots, out, { w, h, scale: w > h ? 0.4 : 0.55, cols: Math.min(n, w > h ? 3 : 6) }); const st = await page.evaluate(() => T.st); r.end(`${out}\n상태: ${{ ready: "시작 전", play: "하는 중", end: "방금 끝남", over: "결과 화면" }[st] ?? st}\n${b.errors.length ? "오류: " + b.errors[0] + "\n" : ""}`);
  } catch (e) { r.end("실패: " + e.message + "\n"); }
}).listen(port, "127.0.0.1", () => console.log(`${id} 준비됨: http://127.0.0.1:${port}  화면 ${w}x${h} (좌표는 화면 왼쪽 위 기준)`));
