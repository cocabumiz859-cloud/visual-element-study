// 왼손과 오른손: 악보의 주법 글자를 줄의 움직임으로 옮긴다.
//  v 농현 · V 떠는 음 · k 꺾는 음 · t 퇴성 · c 추성 · j 전성 · s 밀어 올려 시작 / o 싸랭 · p 슬기둥 · r 연튀김
import { TAU, clamp, smooth, lerp, makeRng } from './dsp.js';
import { hz, midi, OPEN } from './score.js';
import { pluck, gayageumSpec, geomungoSpec } from './strings.js';

/** 주법 글자 → 시간에 따른 음높이(센트) */
export function bendOf(orn, dur, seed, slow = 1) {
  const r = makeRng(seed * 13 + 1), F = [];
  const w0 = r() * TAU, w1 = .6 + .5 * r();
  for (const ch of orn) {
    if (ch === 'v' || ch === 'V') {
      const deep = ch === 'V', d = deep ? 62 + 40 * r() : 20 + 13 * r(), on = deep ? .13 + .10 * r() : .30 + .18 * r(), ra = (deep ? 3.9 : 4.5) * slow * (.94 + .12 * r()), rb = (deep ? 5.3 : 5.2) * slow * (.94 + .12 * r());
      const bias = deep ? .30 : .45, up = deep ? .30 : .55, hold = Math.max(1.0, dur * .8);
      F.push((t) => { // 줄을 누르는 만큼만 올라가므로 흔들림의 중심은 본음보다 조금 높다
        const u = t - on; if (u <= 0) return 0;
        const ph = TAU * (ra * u + (rb - ra) * u * u / (2 * Math.max(1.2, dur))), e = smooth(0, up, u) * (1 - .62 * smooth(hold * .45, hold * 1.15, u)) * (1 + .16 * Math.sin(w0 + u * TAU * w1));
        return d * e * (bias + Math.sin(ph) + .10 * Math.sin(2 * ph + .8));
      });
    } else if (ch === 'k') {
      const top = 97 + 14 * r(), h = Math.min(.12 + .12 * r(), dur * .34) / slow, f = (.085 + .05 * r()) / slow, un = 10 + 12 * r();
      F.push((t) => top * (1 - smooth(h, h + f, t)) + 9 * smooth(0, .05, t) * (1 - smooth(h * .6, h, t)) - un * Math.exp(-Math.pow((t - h - f - .03) / .05, 2)));
    } else if (ch === 't') {
      const a = clamp(dur * (.34 + .1 * r()), .22, 1.5), b = clamp(dur * .34, .26, .75), g = 186 + 18 * r();
      F.push((t) => -g * smooth(a, a + b, t));
    } else if (ch === 'c') {
      const a = clamp(dur * (.5 + .1 * r()), .25, 1.8), b = clamp(dur * .26, .16, .45), g = 178 + 26 * r();
      F.push((t) => g * smooth(a, a + b, t));
    } else if (ch === 'j') {
      const a = .075 + .04 * r(), w = (.17 + .04 * r()) / slow, g = 118 + 60 * r();
      F.push((t) => { const u = (t - a) / w; return u > 0 && u < 1 ? g * Math.pow(Math.sin(Math.PI * u), 2) : 0; });
    } else if (ch === 's') {
      const g = 165 + 40 * r(), b = (.12 + .05 * r()) / slow; F.push((t) => -g * (1 - smooth(.012, b, t)));
    }
  }
  // 살아 있는 줄: 아주 작은 흐름
  const a0 = (r() - .5) * 5, a1 = 1.5 + 2 * r(), a2 = r() * TAU;
  return (t) => { let c = a0 + a1 * Math.sin(a2 + t * 1.7); for (let i = 0; i < F.length; i++) c += F[i](t); return c; };
}

const PENTA = ['C', 'D', 'E', 'G', 'A'];
const at = (m) => { // midi → 이름(조율표에 있는 음)
  const o = Math.floor(m / 12) - 1, s = m % 12, n = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][s]; return n + o;
};
/** 어느 줄에서 울리는가: 그 음이거나 바로 아래 열린 줄 */
export function stringOf(name, inst) {
  if (inst === 'geo') { const m = midi(name); return m < 44 ? 'g0' : m < 51 ? 'g1' : 'g2'; } // 대현·유현 세 줄로 나눈다
  const m = midi(name); let s = OPEN[0]; for (const o of OPEN) if (midi(o) <= m) s = o; return s;
}

/**
 * 악보의 음 하나를 실제 뜯는 동작들로 편다.
 * q={n,orn,v}, sec=음 길이(초), vel=기본 세기 → [{ dt, n, vel, orn, ring }]
 */
export function gestures(q, sec, vel, inst, r) {
  const orn = q.orn || '', L = orn.replace(/[opr]/g, ''), out = [], m = midi(q.n);
  const main = { dt: 0, n: q.n, vel, orn: L, ring: sec };
  if (orn.includes('o')) { // 싸랭: 한 옥타브 아래를 스치고
    if (m - 12 >= 43) out.push({ dt: -(.085 + .035 * r()), n: at(m - 12), vel: vel * .62, orn: '', ring: Math.max(1.6, sec) });
  }
  if (orn.includes('p')) { // 슬기둥
    const g = .062 + .02 * r();
    if (inst === 'geo') { out.push({ dt: -g * 2, n: at(m + 7), vel: vel * .50, orn: '', ring: .5 }, { dt: -g, n: at(m + 12), vel: vel * .56, orn: '', ring: .7 }); }
    else {
      const low = []; for (let k = m - 1; k > m - 14 && low.length < 2; k--) if (PENTA.includes(at(k)) && k >= 43) low.push(at(k));
      if (low[1]) out.push({ dt: -g * 2, n: low[1], vel: vel * .55, orn: '', ring: Math.max(1.2, sec) });
      if (low[0]) out.push({ dt: -g, n: low[0], vel: vel * .62, orn: '', ring: Math.max(1.0, sec) });
    }
  }
  if (orn.includes('r')) { // 연튀김: 잘게 거듭 튕기며 잦아들거나 치켜든다
    const g0 = .078 + .014 * r(), n = Math.max(2, Math.min(6, Math.floor(sec * .72 / g0))), up = r() < .45;
    for (let k = 0; k < n; k++) out.push({ dt: k * g0 * (1 + (up ? -.02 : .025) * k), n: q.n, vel: vel * (up ? .62 + .38 * k / (n - 1 || 1) : 1 - .42 * k / (n - 1 || 1)), orn: k === n - 1 ? L || 'v' : '', ring: k === n - 1 ? sec : .3 });
    return out;
  }
  out.push(main);
  return out;
}

/** 줄 하나를 뜯는 제너레이터와, 같은 소리를 다시 쓰기 위한 열쇠 */
export function pluckJob(inst, g, take) {
  const vq = clamp(Math.round(g.vel * 9) / 9, .14, 1.12), f = hz(g.n), geo = inst === 'geo';
  // 울림 길이: 다음 음과 조금 겹치되 줄의 자연 감쇠를 넘지 않게
  const nat = geo ? lerp(3.4, 2.4, clamp((f - 60) / 140)) : lerp(4.6, 1.9, clamp(Math.log2(f / 98) / 3.2));
  const ring = clamp(g.ring * 1.35 + .7, geo ? .5 : .55, nat), dq = Math.ceil(ring * 2.5) / 2.5;
  const oq = g.orn ? g.orn + '~' + Math.ceil(g.ring * 3) : '', key = inst + '|' + g.n + '|' + oq + '|' + vq.toFixed(2) + '|' + dq.toFixed(1) + '|' + take;
  let h = 7; for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0; const seed = (h >>> 0) % 100003 + 1;
  return {
    key, dur: dq,
    gen: (sr) => pluck(sr, { ...(geo ? geomungoSpec(f, vq, seed) : gayageumSpec(f, vq, seed)), dur: dq, bend: bendOf(g.orn, g.ring, seed, geo ? .86 : 1) }),
  };
}

/** 악보 한 줄 → 대금 한 호흡들. 쉼표에서 숨을 끊는다. [{ at(박), opt }] */
export function breaths(notes, spb, vel, seed) {
  const r = makeRng(seed * 7 + 3), out = []; let cur = null, end = -1;
  notes.forEach((q, i) => {
    if (!cur || q.b > end + .02) { cur = { at: q.b, L: [] }; out.push(cur); }
    const k = cur.L.length, prev = k ? cur.L[k - 1] : null, d = q.d * spb, orn = q.orn || '', nx = notes[i + 1], last = !nx || nx.b > q.b + q.d + .02;
    const same = prev && prev.n === q.n, step = prev ? Math.abs(midi(prev.n) - midi(q.n)) : 0;
    const o = { t: (q.b - cur.at) * spb + (k ? (r() - .5) * .02 : 0), d, f: hz(q.n), n: q.n, v: clamp(vel + (q.v || 0) + (d > 1.2 ? .05 : -.02) + (r() - .5) * .05, .15, 1), leg: !!prev && !same };
    o.vib = orn.includes('V') ? 2.4 : d < .5 ? 0 : orn.includes('v') ? 1.15 : .9;
    if (orn.includes('k')) { o.gr = [100]; o.grd = Math.min(.16, d * .35); }
    else if (k === 0 && r() < .45 && d > .7) { o.gr = r() < .6 ? [205, 0] : [-190]; o.grd = .06; }       // 들머리 앞꾸밈
    else if (same) { o.gr = [180]; o.grd = .05; }                                                          // 같은 음은 혀 대신 손가락으로 끊는다
    else if (d > 1.1 && step && r() < .3) { o.gr = [step > 2 ? 200 : 150, 0]; o.grd = .05; }
    if (o.leg && step >= 4) o.slide = .055;
    if (orn.includes('t') || (last && d > 1.4 && r() < .55)) { o.end = 'fall'; o.fall = orn.includes('t') ? 200 : 90 + 90 * r(); }
    if (orn.includes('c')) o.end = 'rise';
    o.swell = d > 1.5 ? .42 : .25;
    cur.L.push(o); end = q.b + q.d;
  });
  return out.map((c) => {
    const l = c.L[c.L.length - 1]; l.rel = .22; if (l.d > 1) l.d *= .94;
    // 한 호흡의 큰 흐름: 가운데가 가장 차오른다
    c.L.forEach((q, i) => { q.v *= .86 + .22 * Math.sin(Math.PI * (i + .8) / (c.L.length + .6)); });
    return { at: c.at, opt: { dur: l.t + l.d + .32, seed: Math.floor(r() * 1e6) + 1, notes: c.L, air: 1 } };
  });
}
