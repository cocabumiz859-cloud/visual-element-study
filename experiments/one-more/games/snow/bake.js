// 무거운 그림 재료(모형·공·눈결)를 한 번만 만들어 두는 창고.
// 고르기 화면이 한가할 때 bake() 가 한 조각씩 미리 만들고, 덜 만든 채 게임이 열리면 part() 가 그 자리에서 마저 만든다.
import { KINDS } from "./kinds.js";
import { noiseTexture } from "./materials.js";
import { model, ballGeometry, chunkGeometry, moundGeometry, ridgeGeometry } from "./models.js";

/** 재료마다 만드는 법. 오래 걸리는 것은 생성기라 도중에 쉴 수 있다. */
const JOBS = {
  noise: noiseTexture,
  ball: ballGeometry,
  chunk: () => chunkGeometry(false),
  lump: () => chunkGeometry(true),
  mound: moundGeometry,
  farRidge: () => ridgeGeometry(3, 330, 34, 26),
  nearRidge: () => ridgeGeometry(8, 300, 20, 34),
};
for (const { id } of KINDS) JOBS[id] = () => model(id);

const made = {},
  going = {};
/** 한 조각만 만든다. */
function work(name) {
  going[name] ??= JOBS[name]();
  const { next } = going[name],
    r = next ? next.call(going[name]) : { done: true, value: going[name] };
  if (r.done) made[name] = r.value;
}
export function part(name) {
  while (!made[name]) work(name);
  return made[name];
}
export function* bake() {
  for (const name in JOBS)
    while (!made[name]) {
      work(name);
      yield;
    }
}
