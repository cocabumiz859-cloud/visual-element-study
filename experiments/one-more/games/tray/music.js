// 뽕짝 악단: 쿵(베이스) 짝(화음). 쟁반이 쌓일수록 빨라지고, 조가 올라가고, 악기가 는다. 위태로우면 음이 비틀댄다.
// 음높이는 모두 "라에서 몇 반음"으로 적는다. 곡은 라단조, 팡파르는 나란한조인 다장조.
import { clamp, lerp, damp, inv } from "../../core/kit.js";
import { C } from "./sim.js";

const BPM = [126, 184], // 빈손 → 12장
  HURRY = 12; // 마지막 10초에 더 빨라지는 만큼
const LAYER = { lead: 2, hat: 5, high: 8, clap: 10 }; // 이 장수부터 끼어드는 소리
const KEYS = [0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9]; // 장수별 조옮김(반음). 막판엔 한 장마다 올라간다
const SCALE = [0, 2, 3, 7, 8]; // 라시도미파(단조 요나누키): 트로트의 음계
// 여덟 마디 화음 [으뜸음, 장조?]: 라단 라단 레단 미 | 라단 파 미 라단
const CHORDS = [[0, 0], [0, 0], [5, 0], [-5, 1], [0, 0], [-4, 1], [-5, 1], [0, 0]];
// 직접 지은 가락. 한 칸이 8분음표, 점은 쉼.
const TUNE = `
   7 . 7 8   7 . 3 .    2 3 2 0  -5 . . .
  -4 . 0 2   3 . 0 .    2 . . 2   3 2 0 -4
  -5 . 0 .   3 2 0 .    3 . 8 .   7 8 7 3
   2 . 7 .   3 2 -4 2   0 . . .   0 3 7 .`
  .trim()
  .split(/\s+/)
  .map((x) => (x === "." ? null : +x));

const up = (semi) => 2 ** (semi / 12);
const keyOf = (n) => KEYS[Math.min(n, KEYS.length - 1)];

export class Band {
  constructor(snd) {
    this.snd = snd;
    this.t = 0;
    this.beat = 0; // 지금까지 흐른 박(그림이 박자를 타는 데 쓴다)
    this.reset();
  }
  reset() {
    this.n = 0;
    this.danger = 0;
    this.rest = 0; // 팡파르가 울리는 동안 가락이 쉬는 칸 수
    this.key = 0;
    this.bpm = BPM[0];
    this.vol = 0.6;
  }
  start() {
    this.stop();
    this.reset();
    this.q = this.snd.seq(
      () => 30 / this.bpm,
      (i, t) => this.play(i, t),
    );
  }
  stop() {
    this.q?.stop();
    this.q = null;
  }
  update(dt, s, danger, mode) {
    this.t += dt;
    this.n = s.n;
    this.danger = danger;
    this.key = keyOf(s.n);
    const hurry = C.DAY - s.t < C.LAST ? HURRY : 0;
    this.bpm = damp(this.bpm, lerp(BPM[0], BPM[1], clamp(s.n / 12)) + hurry, 6, dt);
    this.vol = damp(this.vol, mode === "play" ? 1 - inv(0.5, 0.9, danger) * 0.45 : 0.62, 6, dt); // 위태로우면 달그락이 들리게 숨을 죽인다
    this.beat += (dt * this.bpm) / 60;
  }
  /** 위태로울수록 음이 술 취한 듯 흔들린다(반음). */
  get bend() {
    const over = this.danger - 0.4;
    return over > 0 ? Math.sin(this.t * 17) * over ** 1.5 * 1.5 : 0;
  }

  /** 8분음표 하나. i 번째 칸을 t 초 뒤에 울린다. */
  play(i, t) {
    const { snd, n, vol } = this,
      full = clamp(n / 10),
      [root, major] = CHORDS[(i >> 3) % 8],
      at = i % 8;
    const drum = (name, g, o) => snd.play(name, { g: g * vol, det: 0.02, t, bus: "amb", ...o });
    const note = (name, g, semi, o) => snd.play(name, { g: g * vol, rate: up(semi + this.key + this.bend), det: 0, t, bus: "amb", ...o });
    if (at % 2 === 0) {
      // 쿵: 으뜸음과 딸림음을 번갈아
      const fifth = root > 0 ? -5 : 7;
      drum("kick", 0.13 + full * 0.05);
      note("bass", 0.17 + full * 0.05, root + (at % 4 === 2 ? fifth : 0));
    } else {
      // 짝
      drum("snare", 0.075 + full * 0.045);
      note(major ? "stabM" : "stab", 0.07 + full * 0.02, root < 0 ? root + 12 : root, { pan: 0.2 });
      if (n >= LAYER.clap) drum("chak", 0.09);
    }
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    if (n >= LAYER.hat) for (const half of [0, 1]) drum("hat", half ? 0.03 : 0.045, { t: t + (half * 15) / this.bpm });
    const m = TUNE[i % 64];
    if (m === null || n < LAYER.lead) return;
    note("lead", 0.085 + full * 0.04, m, { pan: -0.15 });
    if (n >= LAYER.high) note("lead", 0.04, m + 12, { pan: 0.3 });
  }

  /** 착! 할 때의 종: 장수만큼 높아지되 늘 지금 조 안의 음으로. 높이 쌓을수록 겹쳐 울린다. */
  bell(n, g) {
    const key = keyOf(n),
      want = (n - 1) * 2.15;
    let best = 0,
      gap = 99;
    for (let octave = -1; octave < 4; octave++)
      for (const d of SCALE) {
        const p = key + d + octave * 12;
        if (Math.abs(p - want) >= gap) continue;
        gap = Math.abs(p - want);
        best = p;
      }
    const ring = (semi, v, t = 0) => {
      const high = semi >= 13; // 너무 높이 올려 틀면 얇아지므로 높은 종으로 바꾼다
      this.snd.play(high ? "bell2" : "bell1", { g: v, rate: up(high ? semi - 15 : semi), det: 0, t, send: 0.12, gap: 0 });
    };
    const fifth = (((best - key + 7) % 12) + 12) % 12;
    ring(best, g);
    if (n >= 7) ring(best + (SCALE.includes(fifth) ? 7 : 5), g * 0.6, 0.045);
    if (n >= 10) ring(best + 12, g * 0.45, 0.09);
  }

  /** 내려놓을 때의 팡파르: 장수가 많을수록 길고 높게. 여섯 장부터는 징이 먼저 */
  fanfare(n) {
    const k = inv(5, 13, n),
      u = 0.085, // 한 칸(초)
      tonic = keyOf(n) + 3 - 12; // 나란한장조의 으뜸음(도4)
    const horn = (semi, at, v) => {
      this.snd.play("brass", { g: (0.07 + k * 0.4) * v, rate: up(tonic + semi), det: 0, t: 0.02 + at * u, send: 0.1 });
    };
    this.rest = n >= 6 ? 14 : n >= 3 ? 7 : 3;
    if (n < 3) return horn(0, 0, 1); // 빰
    if (n < 6) {
      horn(0, 0, 0.8); // 빰빰
      horn(4, 1.6, 1);
      return;
    }
    // 징— 빰빰빰 빠밤 (빠밤 (빠바밤—)). 백만 원부터는 징이 세 번: 온 시장이 두들겨 댄다
    const gong = (at, v) => this.snd.play("gong", { g: (0.27 + k ** 2.2 * 0.78) * v, rate: up(tonic + 2), det: 0, t: at * u, bus: "top", send: 0.12 });
    gong(0, 1);
    if (n >= 11) {
      gong(3, 0.85);
      gong(7, 0.95);
    }
    for (const at of [0, 1, 2]) horn(0, at, 0.7);
    horn(4, 3, 0.85);
    horn(7, 5, 1);
    if (n >= 8) {
      horn(4, 7, 0.8);
      horn(12, 8.5, 1.1);
    }
    if (n >= 11) {
      horn(9, 11, 0.9);
      horn(16, 12.5, 1.15);
    }
  }
}
