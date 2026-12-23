// 구경꾼: 좌판 뒤에서 하나둘 고개를 돌리는 상인들(Crowd)과, 화면 맨 앞에 솟는 뒤통수(Fans).
// 탑이 높아질수록 늘어나므로, 화면이 붐비는 정도만 봐도 지금 얼마나 대단한지 안다.
import { TAU, clamp, inv, Spring, R } from "../../core/kit.js";
import { oval } from "./draw.js";
import { person, FOLK } from "./people.js";
import { COUNTER } from "./stage.js";

const GAP = 0.74; // 상인 사이 간격(m)
const LINE_UP = [3, 7, 4, 6, 8, 2, 5]; // 늘어선 순서(FOLK 번호)
const TENSE = 0.55; // 위태로움이 이만큼이면 다들 숨을 멈추고 얼굴을 감싼다

/** 좌판 뒤 사람들. 탑이 자기 문턱을 넘으면 호박색 실루엣에서 총천연색으로 "퐁" 하고 돌아본다. */
export class Crowd {
  constructor() {
    this.a = [];
    this.cheer = 0; // 환호 남은 시간
    this.woke = 0; // 이번 프레임에 돌아본 사람 수
  }
  /** X: 무대 반폭, half: 경기장 반폭 */
  place(X, half) {
    this.a = [];
    const m = Math.floor((X - 0.3) / GAP);
    for (let i = -m; i <= m; i++) {
      const x = i * GAP + (i % 2 ? 0.05 : -0.04),
        order = ((i + m) * 5) % 9; // 가까운 데부터가 아니라 여기저기서
      this.a.push({
        x,
        spec: FOLK[LINE_UP[((i % 7) + 7) % 7]],
        at: 3 + order + (Math.abs(x) > half ? 3 : 0), // 이 장수가 되면 돌아본다
        on: false,
        pop: new Spring(1, 300, 13),
        seed: i * 1.7,
        face: i % 2 ? 0.9 : -0.9,
        calm: 0, // 다시 제 일로 돌아가기까지
      });
    }
  }
  reset() {
    this.cheer = this.woke = 0;
    for (const q of this.a) {
      q.on = false;
      q.calm = 0;
      q.pop.set(1);
    }
  }
  update(dt, s) {
    this.cheer = Math.max(0, this.cheer - dt);
    this.woke = 0;
    for (const q of this.a) {
      q.pop.step(dt);
      if (!q.on && s.n >= q.at) {
        q.on = true;
        q.pop.kick(9);
        this.woke++;
      }
      const bored = q.on && s.n < q.at - 2 && !s.over && this.cheer <= 0;
      if (!bored) q.calm = R(0.6, 1.8);
      else if ((q.calm -= dt) < 0) {
        q.on = false;
        q.pop.kick(-3);
      }
    }
  }
  /** 모두 일어나 환호(끝 장면). */
  wake() {
    for (const q of this.a)
      if (!q.on) {
        q.on = true;
        q.pop.kick(R(5, 10));
      }
  }
  get awake() {
    let n = 0;
    for (const q of this.a) if (q.on) n++;
    return n;
  }
  /** top: 탑 꼭대기 [x, 높이], beat: 뽕짝 박자, 화면에 보이는 가로 범위 camX ± vis 만 그린다 */
  draw(g, s, top, t, beat, camX, vis) {
    const lost = s.over && s.why === "topple",
      gasp = lost || (!s.over && s.n >= 5 && s.danger > TENSE),
      cheer = this.cheer > 0,
      hype = inv(7, 12, s.n);
    let mouth = 0,
      up = 0;
    if (gasp) [mouth, up] = [1.2, 0.42];
    else if (cheer) [mouth, up] = [3, 0.9];
    else if (s.n >= 11) [mouth, up] = [2, 0.9];
    else if (s.n >= 6) mouth = 1;
    for (const q of this.a) {
      if (Math.abs(q.x - camX) > vis) continue;
      const pop = q.pop.x,
        dx = clamp((top[0] - q.x) * 0.6, -1, 1);
      g.save();
      g.translate(q.x, 0.02 - COUNTER);
      g.scale(0.86 * (2 - pop), 0.86 * pop);
      if (!q.on) person(g, q.spec, { mono: true, face: q.face * (0.6 + Math.sin(t * 0.7 + q.seed) * 0.35), bob: Math.sin(t * 1.3 + q.seed) * 0.012 });
      else {
        let hop = 0;
        if (cheer) hop = Math.abs(Math.sin(t * 12 + q.seed)) * 0.17;
        else if (!gasp) hop = hype * Math.abs(Math.sin(beat * Math.PI + q.seed)) * 0.1;
        const lookY = lost ? 0.6 : -clamp((top[1] - 1.4) * 0.6, 0.1, 1);
        person(g, q.spec, { face: dx * 0.8, look: [dx, lookY], mouth, up, bob: -hop });
      }
      g.restore();
    }
  }
}

/** 맨 앞줄 구경꾼의 뒤통수: [가로 자리(비율), 크기, 몇 장부터, 머리 모양(0 뽀글 1 쪽머리 2 모자)] */
const BACKS = {
  tall: [[0.07, 1.05, 8, 0], [0.93, 1, 9, 1], [0.27, 0.86, 10, 2], [0.75, 0.92, 11, 0], [0.51, 0.8, 12, 1]],
  wide: [
    [0.03, 1.1, 8, 0], [0.97, 1, 8, 1], [0.13, 0.95, 9, 2], [0.88, 1.05, 9, 0], [0.24, 1, 10, 1],
    [0.77, 0.9, 10, 2], [0.35, 1.05, 11, 0], [0.66, 1, 11, 1], [0.45, 0.9, 12, 2], [0.56, 1, 12, 0],
  ],
};
const SHADE = "#9c4a00";
/** 탑이 높아지면 화면 아래에서 하나둘 솟는다(전경). 화면 px. */
export class Fans {
  constructor() {
    this.a = [];
  }
  place(wide) {
    this.a = BACKS[wide ? "wide" : "tall"].map(([x, r, at, hair], i) => ({ x, r, at, hair, i, stay: 0, up: new Spring(0, 120, 13) }));
  }
  reset() {
    for (const q of this.a) {
      q.stay = 0;
      q.up.set(0);
    }
  }
  /** 백만 원이 터졌다: 다 같이 펄쩍 */
  leap() {
    for (const q of this.a) {
      q.stay = 1.3;
      q.up.kick(R(9, 14));
    }
  }
  update(dt, s, cheer) {
    for (const q of this.a) {
      const watching = (!s.over && s.n >= q.at) || (cheer > 0 && s.why === "bell");
      q.stay = watching ? Math.max(0.9, q.stay) : q.stay - dt; // 볼 것이 없어져도 잠깐은 서 있다
      q.up.t = q.stay > 0 ? 1 : 0;
      q.up.step(dt);
    }
  }
  /** floor: 주인공 발밑의 화면 높이. 발과 그림자를 가리지 않을 크기로만 솟는다. */
  draw(g, W, H, floor, t, beat, cheer) {
    const size = Math.min(W * 0.1, (H - floor) * 0.42);
    g.save();
    g.fillStyle = g.strokeStyle = SHADE;
    g.lineCap = "round";
    for (const q of this.a) {
      if (q.up.x < 0.02) continue;
      const r = size * q.r,
        hop = Math.abs(Math.sin(beat * Math.PI + q.i * 1.9)) * 0.16;
      g.save();
      g.translate(W * q.x, H + r * (1.1 - q.up.x * 1.55 - hop));
      g.scale(r, r);
      if (cheer > 0 || q.i % 2 === 0) raisedArms(g, t * 9 + q.i * 2);
      oval(g, 0, 1.75, 1.45, 0.95); // 어깨
      g.fill();
      oval(g, 0, 0, 0.82, 0.86); // 머리
      g.fill();
      backHair(g, q.hair);
      g.restore();
    }
    g.restore();
  }
}
function raisedArms(g, phase) {
  g.lineWidth = 0.42;
  for (const d of [-1, 1]) {
    const wave = Math.sin(phase + d) * 0.12;
    g.beginPath();
    g.moveTo(d * 1.05, 1.4);
    g.quadraticCurveTo(d * 1.5, 0.2, d * 1.25 + wave, -0.75);
    g.stroke();
    oval(g, d * 1.25 + wave, -0.85, 0.27);
    g.fill();
  }
}
function backHair(g, kind) {
  if (kind === 0) {
    for (let i = 0; i < 9; i++) {
      const a = (0.475 + (i / 8) * 0.55) * TAU;
      oval(g, Math.cos(a) * 0.78, Math.sin(a) * 0.78 - 0.05, 0.3);
      g.fill();
    }
  } else if (kind === 1) {
    oval(g, 0, -0.98, 0.34, 0.28);
    g.fill();
  } else {
    g.beginPath();
    g.ellipse(0, -0.22, 0.95, 0.7, 0, Math.PI, 0);
    g.fill();
    g.fillRect(-1.12, -0.32, 2.24, 0.16);
  }
}
