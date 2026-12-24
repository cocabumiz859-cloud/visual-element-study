// 메시 그림(assets/*.png) 읽기: 브라우저 내장 해제기와 옛 사파리용 해제기가 같은 바이트를 내는지, 묶음의 머리말과 자리가 맞는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pixels } from '../src/render/pak.js';

const dir = new URL('../assets/', import.meta.url), M = JSON.parse(readFileSync(new URL('manifest.json', dir))), names = readdirSync(dir).filter(n => n.endsWith('.png')), blob = n => new Blob([readFileSync(new URL(n, dir))]);

test('목록에 적힌 메시가 모두 있다', () => { for (const n of [...M.scene, 'coin.png', 'char_yangban.png', 'char_gaksi.png', 'char_beom.png']) assert.ok(names.includes(n), n); });
test('반 크기 그림이 목록과 맞다', () => assert.deepEqual(readdirSync(new URL('half/', dir)).map(n => n.slice(0, -5)).sort(), Object.keys(M.half).sort()));
for (const n of names) test(`${n} 을 푼다`, async () => {
  const a = await pixels(blob(n)); assert.equal(String.fromCharCode(...a.subarray(0, 4)), 'DKP1'); const jl = new DataView(a.buffer).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(a.subarray(8, 8 + jl))), end = Math.max(...H.meshes.flatMap(m => Object.values(m.at).map(([o, l]) => o + l)));
  assert.ok(H.meshes.length > 0); assert.ok(8 + jl + end <= a.length && a.length - (8 + jl + end) < 4096, '끝자리'); for (const m of H.meshes) { assert.equal(m.at.pos[1], m.nv * 9, m.name); assert.equal(m.at.idx[1], m.ni * 3, m.name); assert.equal(m.ni % 3, 0, m.name); }
  const D = globalThis.DecompressionStream; try { delete globalThis.DecompressionStream; assert.equal(typeof DecompressionStream, 'undefined'); assert.ok(Buffer.compare(await pixels(blob(n)), a) === 0, '옛 사파리용 해제기'); } finally { globalThis.DecompressionStream = D; }
});
