// 굽기 큐: 제너레이터로 쪼갠 소리 계산을 메인 스레드의 빈틈에 조금씩 돌린다.
// 한 번에 붙잡는 시간은 예산(기본 4ms) 안쪽이고, 급한 일은 앞줄에 선다.
// 화면이 느린 기기에서 메인 스레드가 꽉 막혀 차례가 늦게 오면, 늦은 시간의 8~13% 만큼(많아야 32ms) 더 써서 소리가 굶지 않게 한다.

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

const dueAt = (wait) => (wait === undefined ? Infinity : now() + wait * 1000 - 1100), endAt = (wait) => (wait === undefined ? Infinity : now() + wait * 1000 + 120);

export class Baker {
  /** sync=true 면 부르는 즉시 끝까지 계산한다(오프라인 렌더용) */
  constructor({ sync = false, slice = 4 } = {}) {
    this.sync = sync; this.slice = slice; this.jobs = []; this.running = false; this.slow = false; this.pend = 0; this.level = 0; this.asked = 0; this.paused = false; this.seq = 0;
    this.stat = { slices: 0, worst: 0, total: 0, over8: 0, jobs: 0, jam: 0 };
    this._tick = this._tick.bind(this);
  }

  /**
   * gen: 제너레이터를 만드는 함수. pri: 0 지금 당장 / 1 곧 필요 / 2 한가할 때. done(결과)
   * wait: 몇 초 뒤에 소리가 나야 하는지. 때가 다가오면 저절로 맨 앞줄로 오고, 때를 놓치면 맨 뒤로 물러난다.
   * 돌려주는 객체의 pri 를 바꾸면 순서가 바뀌고, cancel() 하면 버린다.
   */
  add(gen, pri, done, wait) {
    const job = { gen, it: null, pri, done, id: ++this.seq, dead: false, big: 0, due: dueAt(wait), end: endAt(wait), cancel() { this.dead = true; } };
    if (this.sync) { this._finish(job); return job; }
    this.jobs.push(job); this._wake(); return job;
  }

  _finish(job) {
    try {
      job.it = job.it || job.gen(); let r; do r = job.it.next(); while (!r.done);
      this.stat.jobs++; job.done(r.value);
    } catch (e) { this._err(e); }
  }

  _err(e) { if (!this.warned) { this.warned = true; try { console.warn('[소리] 합성 건너뜀:', e && e.message); } catch (_) { /* 무시 */ } } }

  /** 이미 줄 선 일을 더 급하게 */
  hurry(job, pri, wait) { if (pri < job.pri) job.pri = pri; job.due = Math.min(job.due, dueAt(wait)); if (wait !== undefined) job.end = Math.max(job.end === Infinity ? 0 : job.end, endAt(wait)); if (pri <= 0) this._wake(); }

  _next() {
    let best = null, bp = 0; const t = now();
    for (const j of this.jobs) { if (j.dead) continue; if (t > j.end) { j.pri = 5; j.due = j.end = Infinity; } const p = t > j.due ? Math.min(0, j.pri) : j.pri; if (!best || p < bp || (p === bp && j.id < best.id)) { best = j; bp = p; } }
    this.level = bp; return best;
  }

  _wake() {
    if (this.paused || this.sync || (this.running && !this.slow)) return;
    const j = this._next(); if (!j) { if (!this.running) this.jobs.length = 0; return; }
    const p = this.level, ric = typeof requestIdleCallback === 'function';
    if (this.running) { if (p > 0) return; if (ric) cancelIdleCallback(this.pend); else clearTimeout(this.pend); } // 느긋이 기다리던 참이면 물리고 바로 시작한다
    const lag = p <= 0 ? 0 : ric ? (p === 1 ? 70 : 130) : p === 1 ? 12 : 28; this.running = true; this.slow = p > 0; this.asked = now() + lag;
    // 급하면 다음 태스크에, 아니면 프레임 사이 빈 시간에
    if (p <= 0) setTimeout(this._tick, 0); else this.pend = ric ? requestIdleCallback(this._tick, { timeout: lag }) : setTimeout(this._tick, lag);
  }

  _tick(idle) {
    this.running = false; if (this.paused) return;
    const t0 = now(), room = idle && typeof idle.timeRemaining === 'function' && !idle.didTimeout ? idle.timeRemaining() : this.slice;
    const jam = t0 - this.asked, budget = jam > 40 ? Math.min(32, Math.max(this.slice, jam * (jam > 150 ? .13 : .08))) : Math.min(this.slice, Math.max(1.2, room - 0.8)); if (jam > 40) this.stat.jam++;
    let job = this._next(), last = t0;
    while (job) {
      try {
        if (!job.it) job.it = job.gen();
        const r = job.it.next();
        if (r.done) { job.dead = true; this.stat.jobs++; job.done(r.value); }
      } catch (e) { job.dead = true; this._err(e); }
      const t = now(); job.big = Math.max(job.big * .85, t - last); last = t;
      if (t - t0 + job.big > budget + 1) break; // 다음 걸음이 예산을 넘길 것 같으면 멈춘다
      if (job.dead) job = this._next();
    }
    const d = now() - t0, s = this.stat; s.slices++; s.total += d; if (d > s.worst) s.worst = d; if (d > 8) s.over8++;
    if (this.jobs.length > 24 || !job) this.jobs = this.jobs.filter((q) => !q.dead);
    this._wake();
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this._wake(); }
}
