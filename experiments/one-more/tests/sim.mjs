// 봇을 수백 판 돌려 재미의 모양을 숫자로 본다: 욕심이 대박/쪽박으로 갈리는가, 판이 너무 길지 않은가.
//   node tests/sim.mjs <id> [--n 300] [--bots safe,greedy] [--max 180]
import { args } from "./lib.mjs"; import { pathToFileURL } from "node:url"; import path from "node:path"; import { ROOT } from "./lib.mjs";
const a = args(), id = a._[0], N = +(a.n ?? 300), MAX = +(a.max ?? 180), load = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const S = await load(`games/${id}/sim.js`), B = await load(`tests/bots/${id}.js`), names = a.bots ? a.bots.split(",") : Object.keys(B.policies);
const q = (x, p) => x[Math.min(x.length - 1, Math.floor(p * x.length))], f = (v) => (v >= 1000 ? Math.round(v).toLocaleString("en") : +v.toFixed(2)).toString().padStart(9);
export function run(name, seed, max = MAX) {
  const s = S.create(seed, B.view ?? null), mem = { r: (seed * 7919) | 0, t: 0 }, peaks = []; let T = 0;
  while (!s.over && T < max) { mem.t += 1 / 60; const u = B.policies[name](s, mem, 1 / 60) ?? {}; for (let i = 0; i < 2; i++) S.step(s, u, 1 / 120); T += 1 / 60; for (const e of s.ev) if (e.peak) peaks.push(T); s.ev = []; }
  let gap = 0, p = 0; for (const t of [...peaks, T]) { gap = Math.max(gap, t - p); p = t; } return { v: s.value, T, bust: !!s.bust, why: s.why ?? "-", peaks: peaks.length, first: peaks[0] ?? Infinity, gap, open: !s.over };
}
const all = {}; console.log(`${id}: 봇별 ${N}판\n봇         중앙값       하위10%     상위10%      상위1%      최고    판길이(10·50·90%)   쪽박%  대박/분  첫대박  최장공백  미종료`);
for (const n of names) {
  const r = Array.from({ length: N }, (_, i) => run(n, i + 1)), v = r.map((x) => x.v).sort((x, y) => x - y), T = r.map((x) => x.T).sort((x, y) => x - y), fst = r.map((x) => x.first).sort((x, y) => x - y), gp = r.map((x) => x.gap).sort((x, y) => x - y), bust = r.filter((x) => x.bust).length / N, tot = T.reduce((x, y) => x + y, 0);
  all[n] = { p50: q(v, 0.5), p90: q(v, 0.9), bust, T50: q(T, 0.5), first: q(fst, 0.5), gap: q(gp, 0.5), ppm: (r.reduce((x, y) => x + y.peaks, 0) / tot) * 60 }; const why = {}; for (const x of r) why[x.why] = (why[x.why] ?? 0) + 1;
  console.log(`${n.padEnd(9)}${f(q(v, 0.5))}  ${f(q(v, 0.1))}  ${f(q(v, 0.9))}  ${f(q(v, 0.99))} ${f(v.at(-1))}   ${q(T, 0.1).toFixed(0)}·${q(T, 0.5).toFixed(0)}·${q(T, 0.9).toFixed(0)}초`.padEnd(88) + `${(bust * 100).toFixed(0)}%   ${((r.reduce((x, y) => x + y.peaks, 0) / tot) * 60).toFixed(1)}   ${q(fst, 0.5).toFixed(1)}초  ${q(gp, 0.5).toFixed(1)}초   ${r.filter((x) => x.open).length}   ${JSON.stringify(why)}`);
}
const ok = (c) => (c ? "통과" : "미달"), say = (t, c) => console.log(`${ok(c)}  ${t}`); console.log("");
if (all.safe && all.greedy) { const k = all.greedy.p90 / Math.max(1e-9, all.safe.p50); say(`욕심 상위10% ÷ 안전 중앙값 = ${k.toFixed(1)}배 (5배 이상)`, k >= 5); }
if (all.greedy) { const g = all.greedy; say(`욕심 쪽박률 = ${(g.bust * 100).toFixed(0)}% (40~85%)`, g.bust >= 0.4 && g.bust <= 0.85); say(`욕심 대박 = 1분에 ${g.ppm.toFixed(1)}번 (6번 이상)`, g.ppm >= 6); say(`욕심 최장 공백 = ${g.gap.toFixed(1)}초 (12초 이하)`, g.gap <= 12); }
if (all.normal) { const g = all.normal; say(`보통 판 길이 = ${g.T50.toFixed(0)}초 (20~60초)`, g.T50 >= 20 && g.T50 <= 60); say(`보통 대박 = 1분에 ${g.ppm.toFixed(1)}번 (4번 이상)`, g.ppm >= 4); say(`보통 첫 대박 = ${g.first.toFixed(1)}초 (12초 이내)`, g.first <= 12); say(`보통 최장 공백 = ${g.gap.toFixed(1)}초 (15초 이하)`, g.gap <= 15); }
if (all.novice) { const g = all.novice; say(`초보 첫 대박 = ${g.first.toFixed(1)}초 (15초 이내)`, g.first <= 15); say(`초보 판 길이 = ${g.T50.toFixed(0)}초 (8초 이상)`, g.T50 >= 8); say(`초보 중앙값 = ${f(g.p50).trim()} (0보다 큼)`, g.p50 > 0); }
// 꼼수(가만히 있기, 기다리기, 마구 누르기…)가 제대로 하는 것보다 많이 벌면 재미가 무너진다. 봇 이름을 cheat 로 시작하게 지으면 여기서 견준다.
for (const n of names.filter((n) => n.startsWith("cheat"))) if (all.normal) { const k = all[n].p50 / Math.max(1e-9, all.normal.p50); say(`꼼수 ${n} 중앙값 = 보통의 ${k.toFixed(2)}배 (1배 미만)`, k < 1); }
