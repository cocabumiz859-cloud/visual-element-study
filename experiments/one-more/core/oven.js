// 소리 굽는 일꾼(Web Worker). 파형 계산을 딴 데서 끝내 두어, 처음 여는 순간에도 화면이 끊기지 않는다.
// 게임 번호(id)를 받으면 그 게임 것부터 굽는다. 돌려주는 것: [id, 소리 이름, [파형...]]
import { NOISES } from "./audio.js";
import owl from "../games/owl/sounds.js";
import snow from "../games/snow/sounds.js";
import slash from "../games/slash/sounds.js";
import breath from "../games/breath/sounds.js";
import tray from "../games/tray/sounds.js";

const ALL = { base: NOISES, owl, snow, slash, breath, tray };
const made = new Set();
let todo = [], on = false;

onmessage = (e) => {
  const id = e.data, mine = todo.filter((x) => x[0] === id), fresh = Object.keys(ALL[id] ?? {}).filter((n) => !mine.some((x) => x[1] === n) && !made.has(id + "/" + n));
  todo = [...mine, ...fresh.map((n) => [id, n]), ...todo.filter((x) => x[0] !== id)]; if (!on) { on = true; next(); }
};
function next() {
  const x = todo.shift(); if (!x) { on = false; return; } const [id, name] = x; made.add(id + "/" + name);
  // 같은 파형을 다른 소리가 함께 쓸 수 있으므로, 넘길 때는 베껴서 넘긴다
  try { let w = ALL[id][name](); if (w instanceof Float32Array) w = [w]; w = w.map((c) => c.slice()); postMessage([id, name, w], w.map((c) => c.buffer)); } catch { /* 못 구운 것은 게임이 필요할 때 직접 굽는다 */ }
  setTimeout(next, 0); // 사이사이 새 부탁(지금 연 게임 먼저)을 받는다
}
