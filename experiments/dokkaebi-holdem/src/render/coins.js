// 엽전: 다섯 가지 금속(무쇠·구리·백동·금·옥)을 한 번의 인스턴스 드로우로. 물리 대신 정해진 궤적으로 던지고 쌓는다.
import * as T from '../../vendor/three.js';
import { lit } from './material.js';
import { LAYER } from './engine.js';
import { EAVES } from './table.js';

export const COIN_H = .0066, COIN_R = .028;
// 무쇠·구리·백동·금·옥. base 바탕, patina 홈에 낀 녹, edge 닳아서 드러난 돋을새김(옥은 금 상감). 색은 sRGB
export const METALS = {
  10: { base: 0x5a5d63, patina: 0x3a1d10, edge: 0xa3a8b0, rough: .46, metal: 1, dirt: .56, lo: 0, hi: 1, amt: .75, mottle: .3 },
  50: { base: 0xb04a24, patina: 0x1c4238, edge: 0xf0a076, rough: .32, metal: 1, dirt: .56, lo: 0, hi: 1, amt: .75, mottle: .3 },
  100: { base: 0xc4ccd4, patina: 0x2c2f36, edge: 0xf2f6fa, rough: .25, metal: 1, dirt: .50, lo: 0, hi: 1, amt: .75, mottle: .3 },
  500: { base: 0xf2b436, patina: 0x5e270a, edge: 0xffe596, rough: .22, metal: 1, dirt: .46, lo: 0, hi: 1, amt: .75, mottle: .3 },
  1000: { base: 0x3c9c72, patina: 0x0b3a2c, edge: 0xf2bd4e, rough: .15, metal: 0, dirt: .50, lo: .2, hi: .5, amt: 1, mottle: 1.1 },
};
const KEYS = Object.keys(METALS).map(Number);
export class Coins {
  constructor(eng, geo, tex, max = 460) {
    this.max = max; const g = geo.clone(); this.iK = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('iK', this.iK);
    const pal = f => ({ value: KEYS.map(k => f(METALS[k])) }), lin = (h, w) => { const c = new T.Color().setHex(h, T.SRGBColorSpace); return new T.Vector4(c.r, c.g, c.b, w); };
    this.mat = lit({ name: 'coin', instanced: true, maps: { nrm: tex.nrm }, nrm: 1, rough: 1, metal: 1, uniforms: { tMask: { value: tex.mask }, uMA: pal(m => lin(m.base, m.rough)), uMB: pal(m => lin(m.patina, m.dirt)), uMC: pal(m => lin(m.edge, m.amt)), uMD: pal(m => new T.Vector4(m.lo, m.hi, m.mottle, m.metal)) }, vertPars: 'in vec4 iK; flat out vec4 vK;', vertMain: 'vK=iK;',
      fragPars: 'flat in vec4 vK; uniform sampler2D tMask; uniform vec4 uMA[5],uMB[5],uMC[5],uMD[5];',
      surf: /* glsl */`int k=int(vK.x+.5); vec3 mk=texture(tMask,uv).rgb; vec4 A=uMA[k],B=uMB[k],C=uMC[k],D=uMD[k];
        float dirt=sat(mk.r*B.a*(.75+.5*vK.y)), e=smoothstep(D.x,D.y,mk.b)*C.a*(1.-dirt);
        s.albedo=mix(mix(A.rgb*(1.+(mk.g-.5)*D.z)*(.90+.20*vK.y),B.rgb,dirt),C.rgb,e); s.rough=clamp(A.a+(mk.g-.5)*.36+dirt*.26-e*.10,.07,1.); s.metal=mix(D.w*(1.-.72*dirt),1.,e); s.ao=1.-.55*mk.r;
        if(k==4){s.coat=.55*(1.-e);s.coatRough=.09;s.trans=.6*(1.-e);} s.emis+=vec3(1.,.66,.26)*vK.z*(.35+.65*mk.b);`, post: EAVES });
    this.mesh = new T.InstancedMesh(g, this.mat, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.layers.enable(LAYER.CAST); this.mesh.layers.enable(LAYER.REFLECT); eng.scene.add(this.mesh); eng.casters.push(this.mesh); this.items = []; this._m = new T.Matrix4(); this._s = new T.Vector3();
  }
  /** v: 액면. 반환값은 위치/회전/크기를 직접 움직이는 동전 */
  spawn(v, pos) { if (this.items.length >= this.max) return null; const c = { v, k: KEYS.indexOf(v), pos: pos ? pos.clone() : new T.Vector3(), q: new T.Quaternion(), s: 1, glow: 0, rnd: Math.random(), pile: null }; this.items.push(c); return c; }
  free(c) { const i = this.items.indexOf(c); if (i >= 0) this.items.splice(i, 1); }
  update() { let n = 0; for (const c of this.items) { if (c.s <= .001) continue; this._m.compose(c.pos, c.q, this._s.setScalar(c.s)); this.mesh.setMatrixAt(n, this._m); this.iK.setXYZW(n, c.k, c.rnd, c.glow, 0); n++; } this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.iK.needsUpdate = true; this.mesh.visible = n > 0; }
}
/** 금액 → 쌓기 좋은 엽전 묶음 [[액면, 개수], …] 최대 개수를 넘으면 큰 액면부터 채운다 */
export function breakdown(amount, maxCoins = 24) {
  let a = Math.round(amount / 10) * 10; const out = []; const order = [1000, 500, 100, 50, 10]; let left = maxCoins; const cnt = {};
  for (const d of order) { const n = Math.floor(a / d); cnt[d] = n; a -= n * d; } // 큰 돈을 잘게 부숴 보기 좋은 더미로
  const total = () => order.reduce((s, d) => s + cnt[d], 0); const br = [[1000, 500, 2], [500, 100, 5], [100, 50, 2], [50, 10, 5]]; let guard = 0; while (total() < left * .62 && guard++ < 40) { let did = false; for (const [f, t, k] of br) { if (cnt[f] > (f >= 500 ? 1 : 2) && total() + k - 1 <= left) { cnt[f]--; cnt[t] += k; did = true; break; } } if (!did) break; }
  while (total() > left) { const d = order.slice().reverse().find(d => cnt[d] > 0 && d < 1000); if (!d) break; cnt[d]--; } for (const d of order) if (cnt[d]) out.push([d, Math.min(cnt[d], left)]); return out;
}
