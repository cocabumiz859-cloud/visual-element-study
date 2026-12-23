// 손 점검: 두 손가락, 결과 직후 누르고 있기, 방향키로 한 판 더, 멈춤에서 돌아오기, 손가락을 빼앗겼을 때, 결과 글자가 안 덮는 빈자리.
//   node tests/hands.mjs
import { boot, begin } from "./lib.mjs";
let bad = 0; const ok = (c, m) => { console.log(`${c ? "통과" : "실패"}  ${m}`); if (!c) bad++; };
const near = (a, b, d = 1.5) => Math.abs(a - b) <= d, pos = (page) => page.evaluate(() => ({ x: T.kit.input.x, y: T.kit.input.y, down: T.kit.input.down, st: T.st }));
const frames = (page, n) => page.evaluate((n) => { for (let i = 0; i < n; i++) T.step(1 / 60); return T.st; }, n);
const toOver = (page) => page.evaluate(() => { const r = H.until("over", 1, 60 * 200); T.kit.input.fake({ down: false }); return r?.st; });

{ // 진짜 터치 두 손가락
  const b = await boot({ size: "390x844", query: "t=1&dpr=1", touch: true }), { page } = b, cdp = await page.context().newCDPSession(page); await begin(page, "snow", { bot: "normal", seed: 2 });
  const t = (type, ...pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  await t("touchStart", [0, 100, 500]); await t("touchStart", [0, 100, 500], [1, 320, 300]); let p = await pos(page); ok(near(p.x, 100) && p.down, `둘째 손가락이 스쳐도 방향은 그대로 (x ${p.x})`);
  await t("touchMove", [0, 100, 500], [1, 350, 260]); p = await pos(page); ok(near(p.x, 100), `둘째 손가락이 움직여도 그대로 (x ${p.x})`); await t("touchMove", [0, 130, 500], [1, 350, 260]); p = await pos(page); ok(near(p.x, 130), `첫 손가락은 계속 듣는다 (x ${p.x})`);
  await t("touchEnd", [0, 130, 500]); p = await pos(page); ok(!p.down && near(p.x, 130), `첫 손가락을 떼면 뗀 것이고, 자리는 튀지 않는다 (x ${p.x}, 눌림 ${p.down})`);
  await t("touchMove", [1, 352, 262]); p = await pos(page); ok(!p.down && near(p.x, 130), "남은 손가락이 가만히 있으면 끼어들지 않는다"); await t("touchMove", [1, 320, 262]); p = await pos(page); ok(p.down && near(p.x, 320), `남은 손가락을 움직이면 그때 넘겨받는다 (x ${p.x})`); await t("touchEnd");
  await page.evaluate(() => { globalThis.C = []; const o = T.kit.input.on; for (const k of ["release", "cancel"]) { const f = o[k]; o[k] = (i) => { C.push(k); f(i); }; } }); await t("touchStart", [0, 100, 500]); await t("touchCancel"); ok((await page.evaluate(() => C.join())) === "cancel", "기기가 손가락을 가로채면 '없던 일'로 친다");
  ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
{ // 결과 직후의 누름
  const b = await boot({ size: "390x844", query: "t=1&dpr=1" }), { page } = b;
  for (const [id, seed] of [["owl", 3], ["tray", 4]]) {
    await begin(page, id, { bot: "greedy", seed }); await toOver(page); await frames(page, 3); await page.mouse.move(200, 600); await page.mouse.down(); let s = await frames(page, 2); ok(s === "over", `${id}: 결과 0.05초 뒤에 눌러도 바로 넘어가지는 않는다`); s = await frames(page, 12); let p = await pos(page); ok(s === "play" && p.down, `${id}: 누른 채 있으면 0.2초에 그 손가락으로 새 판이 시작된다 (${s})`); await page.mouse.up();
    await begin(page, id, { bot: "greedy", seed }); await toOver(page); await frames(page, 3); await page.mouse.down(); await page.mouse.up(); s = await frames(page, 30); ok(s === "over", `${id}: 연타하던 짧은 톡은 결과를 지우지 않는다`);
    await page.keyboard.press("ArrowLeft"); s = await frames(page, 2); ok(s === "play", `${id}: 방향키로도 한 판 더`);
    await begin(page, id, { bot: "greedy", seed }); await page.evaluate(() => { H.until("end", 1, 60 * 200); T.kit.input.fake({ down: false }); }); await page.mouse.down(); s = await page.evaluate(() => { let n = 0; while (T.st !== "over" && n++ < 90) T.step(1 / 60); for (let i = 0; i < 30; i++) T.step(1 / 60); return T.st; }); ok(s === "over", `${id}: 끝 장면에서 누른 손은 결과를 0.5초는 보여 준다`); s = await frames(page, 12); ok(s === "play", `${id}: 그대로 누르고 있으면 이어서 시작된다`); await page.mouse.up();
  }
  ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
}
{ // 멈춤에서 돌아오기
  const b = await boot({ size: "390x844", query: "t=1&dpr=1" }), { page } = b; await begin(page, "tray", { bot: "normal", seed: 4 }); await page.mouse.move(80, 700); await page.mouse.down(); await frames(page, 90); const a = await pos(page), hide = (v) => page.evaluate((v) => { Object.defineProperty(document, "hidden", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); }, v);
  await hide(true); await hide(false); await page.mouse.up(); await page.mouse.move(195, 440); let p = await pos(page); ok(p.st === "paused", "탭을 떠나면 멈춘다"); await page.mouse.down(); p = await pos(page); ok(p.st === "play" && near(p.x, a.x) && near(p.y, a.y), `이어서 하기를 눌러도 조종 자리는 그대로 (${a.x} → ${p.x.toFixed(0)})`);
  await page.mouse.move(215, 440); p = await pos(page); ok(p.x > a.x && p.x < 160, `손이 조금 움직이면 조금 따라온다 (${p.x.toFixed(0)})`); await page.mouse.move(330, 440, { steps: 12 }); p = await pos(page); ok(near(p.x, 330, 30), `많이 움직이면 손끝과 만난다 (${p.x.toFixed(0)} / 330)`); await b.close();
}
{ // 결과 글자와 빈자리: 진짜 화면(움직임 켜짐)에서 큰 숫자가 넘치지 않고, kit.free 가 글자를 피한다
  for (const size of ["360x640", "390x844", "844x390", "1280x800"]) {
    const b = await boot({ size, query: "t=1&dpr=1" }), { page } = b; await begin(page, "tray", { bot: "normal", seed: 1 }); const r = await page.evaluate(() => {
      delete document.documentElement.dataset.test; const out = []; for (const place of ["bottom", "top"]) { T.again(); while (T.st !== "ready" && T.st !== "play") T.step(1 / 60);
        T.kit.started(); T.kit.end({ value: 123456789, score: "1,048,576,000", unit: "원", line: "한 장씩만 더 쌓았으면 2,097,152,000원", sub: "가장 높이 24장", place, delay: 0.1 }); const f = { ...T.kit.free }; for (let i = 0; i < 20 && T.st !== "over"; i++) T.step(1 / 60);
        const o = document.getElementById("over"), s = T.kit.stage.getBoundingClientRect(); for (const a of document.getAnimations()) a.finish?.(); const bx = [...o.children].map((e) => e.getBoundingClientRect()).filter((q) => q.height), top = Math.min(...bx.map((q) => q.top)) - s.top, end = Math.max(...bx.map((q) => q.bottom)) - s.top;
        out.push({ place, over: Math.max(...bx.map((q) => q.right)) > innerWidth + 1 || Math.min(...bx.map((q) => q.left)) < -1, free: Math.round(f.h / T.kit.H * 100), clear: place === "top" ? f.y >= end : f.y + f.h <= top }); for (let i = 0; i < 30; i++) T.step(1 / 60); }
      return out; });
    for (const q of r) ok(!q.over && q.clear, `${size} ${q.place}: 숫자가 안 넘치고 빈자리가 글자를 피한다 (빈자리 ${q.free}%)`); ok(!b.errors.length, `  오류 없음 ${b.errors[0] ?? ""}`); await b.close();
  }
}
console.log(bad ? `\n실패 ${bad}건` : "\n모두 통과"); process.exitCode = bad ? 1 : 0;
