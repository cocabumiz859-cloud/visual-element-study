// 화면에 실제로 나오는 글자만 담은 웹폰트 링크를 만들어 index.html 에 넣는다.
// (한글 글꼴을 통째로 부르면 조각 수백 개를 받게 된다. 글을 고치거나 더했으면 이걸 다시 돌릴 것)
//   node tests/fonts.mjs            index.html 고치기
//   node tests/fonts.mjs --check    빠진 글자가 있는지만 확인
import fs from "node:fs"; import path from "node:path"; import { args, ROOT } from "./lib.mjs";
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); // 화면이 없는 곳에서 포스터 파일을 읽어 들이려고
const a = args(), read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8"), strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1"), chars = (s) => new Set(strip(s).match(/[가-힣ㄱ-ㅎㅏ-ㅣ₩×÷·…—–~!?%+\-.,:/()]/g) ?? []);
const dir = (id) => fs.readdirSync(path.join(ROOT, "games", id)).filter((f) => f.endsWith(".js")).map((f) => read(`games/${id}/${f}`)).join("\n"), { GAMES } = await import("../games.js");
const base = "0123456789 .,:%+-×₩!?~/()초mkc" + "한판더첫기록신최고번평균만에이어서하기무궁화눈덩베물숨쟁반", fonts = new Map(); for (const g of GAMES) { const f = g.tone.font.replace(/"/g, ""); if (!fonts.has(f)) fonts.set(f, new Set(base)); for (const c of [...chars(dir(g.id)), ...g.name]) fonts.get(f).add(c); } if (!fonts.has("Black Han Sans")) fonts.set("Black Han Sans", new Set(base));
const links = [...fonts].map(([f, set]) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f.replace(/ /g, "+")}${f === "Gowun Batang" ? ":wght@700" : ""}&display=swap&text=${encodeURIComponent([...set].sort().join(""))}">`), html = read("index.html"), S = "<!-- 글꼴 시작: tests/fonts.mjs 가 만든다 -->", E = "<!-- 글꼴 끝 -->", block = `${S}\n${links.join("\n")}\n${E}`;
for (const [f, s] of fonts) console.log(`${f}: ${s.size}자`);
if (a.check) { const now = html.slice(html.indexOf(S), html.indexOf(E) + E.length); const ok = now === block; console.log(ok ? "글꼴 링크가 최신이다" : "글꼴 링크가 낡았다: node tests/fonts.mjs 를 돌릴 것"); process.exitCode = ok ? 0 : 1; }
else { const out = html.includes(S) ? html.slice(0, html.indexOf(S)) + block + html.slice(html.indexOf(E) + E.length) : html.replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>/, block); fs.writeFileSync(path.join(ROOT, "index.html"), out); console.log("index.html 갱신"); }
