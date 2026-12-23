// 껍데기 점검: 고르기 → 바로 시작 → 끝 → 한 판 더 → 횟수 기록 → 전환·음소거·크기 변경·멈춤·저장 막힘.
//   node tests/shell.mjs [--ids owl,tray]
import { args, boot, begin } from "./lib.mjs";
const a = args(); let bad = 0; const ok = (c, m) => { console.log(`${c ? "통과" : "실패"}  ${m}`); if (!c) bad++; };
const GAMES = (await import("../games.js").catch(() => null))?.GAMES ?? []; const ids = a.ids ? a.ids.split(",") : GAMES.map((g) => g.id);

for (const size of ["390x844", "360x640", "1280x800", "844x390", "700x700"]) {
  const b = await boot({ size, query: "t=1&dpr=1" }), r = await b.page.evaluate(() => { const box = (e) => e.getBoundingClientRect(), W = innerWidth, H = innerHeight, cards = [...document.querySelectorAll(".card")]; return { n: cards.length, small: cards.filter((c) => box(c).height < 60 || box(c).width < 60).length, over: document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H, clip: cards.filter((c) => { const t = box(c.querySelector("b")), k = box(c); return t.right > k.right + 1 || t.top < k.top - 1 || t.bottom > k.bottom + 1; }).map((c) => c.dataset.id) }; });
  ok(r.n === 5 && !r.small && !r.over && !r.clip.length, `고르기 화면 ${size} (칸 ${r.n}, 작은 칸 ${r.small}, 넘침 ${r.over}, 잘린 제목 ${r.clip})`); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
for (const id of ids) {
  const b = await boot({ size: "390x844", query: "t=1&dpr=1" }), { page } = b; await begin(page, id, { bot: "greedy", seed: 4 });
  const r = await page.evaluate((id) => {
    const o = {}, $ = (x) => document.getElementById(x); o.hash = location.hash; o.hint0 = !$("hint").hidden; o.end = H.until("over", 1, 60 * 200); o.hint1 = $("hint").hidden; o.shown = !$("over").hidden; o.score = $("o-score").textContent; o.line = $("o-line").textContent; o.best = $("o-best").textContent;
    T.kit.input.fake({ down: false }); T.step(0.05); T.kit.input.fake({ x: 100, y: 400, down: true }); o.early = T.st; T.kit.input.fake({ down: false }); for (let i = 0; i < 20; i++) T.step(1 / 60); T.kit.input.fake({ x: 120, y: 420, down: true }); o.after = T.st; o.hidden = $("over").hidden; T.step(1 / 60); o.t = T.inst.sim().t; o.over = T.inst.sim().over; T.kit.input.fake({ down: false });
    o.saved = JSON.parse(localStorage.getItem("hpd." + id)); o.tab = document.querySelector(`#tabs [data-id=${id}] small`).textContent; return o;
  }, id);
  ok(r.hash === "#" + id && r.hint0, `${id}: 열리고 손짓이 보인다`); ok(!!r.end && r.shown, `${id}: 봇이 끝까지 가면 결과가 뜬다 (${r.score} / ${r.line} / ${r.best})`); ok(r.early === "over", `${id}: 결과가 뜨자마자 누른 것은 무시한다`); ok(r.after === "play" && r.hidden && !r.over && r.t < 0.1, `${id}: 0.2초 뒤 누르면 즉시 새 판 (sim t=${r.t?.toFixed(3)})`); ok(r.saved?.again === 1 && r.tab === "×1", `${id}: 한 판 더 횟수가 남는다`);
  await page.setViewportSize({ width: 1000, height: 600 }); await page.waitForTimeout(80); const z = await page.evaluate(() => { for (let i = 0; i < 10; i++) T.step(1 / 60); const c = T.kit.canvas; return [T.kit.W, T.kit.H, c.width, c.height]; }); ok(z[0] === 1000 && z[1] === 552 && z[2] >= 500, `${id}: 판 중에 창 크기를 바꿔도 이어진다 (${z})`);
  await page.keyboard.press("Escape"); ok(await page.evaluate(() => T.st === "home" && !document.getElementById("pick").hidden), `${id}: Esc 로 고르기 화면`); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
{ // 빠르게 넘기기, 음소거 기억, 저장 막힘
  const b = await boot({ size: "390x844", query: "t=1&dpr=1" }), { page } = b; for (const k of "12345321") await page.keyboard.press(k); await page.waitForTimeout(500); ok(await page.evaluate(() => T.kit.stage.querySelectorAll("canvas[aria-label]").length === 1 && location.hash.length > 1), "숫자 키로 마구 넘겨도 게임은 하나만 열린다");
  await page.keyboard.press("m"); await page.reload(); ok(await page.evaluate(() => document.getElementById("mute").getAttribute("aria-pressed") === "true"), "음소거를 기억한다"); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
{
  const b = await boot({ size: "390x844", query: "t=1&dpr=1" }), { page } = b; await page.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new DOMException("막힘", "SecurityError"); } }); }); await page.reload(); ok(await page.evaluate(() => T.st === "home" && document.querySelectorAll(".card").length === 5), "저장이 막힌 곳에서도 열린다"); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
{ // 진짜 시간: 다른 탭으로 가면 멈추고 돌아오면 이어서
  const b = await boot({ size: "390x844", query: "x=1" }), { page } = b; await page.click(`.card[data-id=${ids[0]}]`); await page.waitForTimeout(500); await page.mouse.move(200, 500); await page.mouse.down(); await page.waitForTimeout(150); await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); ok(await page.evaluate(() => !document.getElementById("resume").hidden), "화면을 떠나면 멈춘다");
  await page.mouse.up(); await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: false, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }); await page.click("#resume"); ok(await page.evaluate(() => document.getElementById("resume").hidden), "누르면 이어진다"); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
console.log(bad ? `\n실패 ${bad}건` : "\n모두 통과"); process.exitCode = bad ? 1 : 0;
