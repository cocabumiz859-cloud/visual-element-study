// 굽기 큐: 제너레이터로 쪼갠 소리 계산을 메인 스레드의 빈틈에 조금씩 돌린다.
// 한 번에 붙잡는 시간은 예산(기본 4ms) 안쪽이고, 급한 일은 앞줄에 선다.

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class Baker {
  /** sync=true 면 부르는 즉시 끝까지 계산한다(오프라인 렌더용) */
  constructor({ sync = false, slice = 4 } = {}) {
    this.sync = sync; this.slice = slice; this.jobs = []; this.running = false; this.paused = false; this.seq = 0;
    this.stat = { slices: 0, worst: 0, total: 0, over8: 0, jobs: 0 };
    this._tick = this._tick.bind(this);
  }

  /**
   * gen: 제너레이터를 만드는 함수. pri: 0 지금 당장 / 1 곧 필요 / 2 한가할 때. done(결과)
   * 돌려주는 객체의 pri 를 바꾸면 순서가 바뀌고, cancel() 하면 버린다.
   */
  add(gen, pri, done) {
    const job = { gen, it: null, pri, done, id: ++this.seq, dead: false, cancel() { this.dead = true; } };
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

  _next() {
    let best = null;
    for (const j of this.jobs) if (!j.dead && (!best || j.pri < best.pri || (j.pri === best.pri && j.id < best.id))) best = j;
    return best;
  }

  _wake() {
    if (this.running || this.paused || this.sync) return;
    const j = this._next(); if (!j) { this.jobs.length = 0; return; }
    this.running = true;
    // 급하면 다음 태스크에, 아니면 프레임 사이 빈 시간에
    if (j.pri <= 0) setTimeout(this._tick, 0);
    else if (typeof requestIdleCallback === 'function') requestIdleCallback(this._tick, { timeout: j.pri === 1 ? 90 : 400 });
    else setTimeout(this._tick, j.pri === 1 ? 12 : 28);
  }

  _tick(idle) {
    this.running = false; if (this.paused) return;
    const t0 = now(), room = idle && typeof idle.timeRemaining === 'function' && !idle.didTimeout ? idle.timeRemaining() : this.slice;
    const budget = Math.min(this.slice, Math.max(1.2, room - 0.8));
    let job = this._next(), last = t0;
    while (job) {
      try {
        if (!job.it) job.it = job.gen();
        const r = job.it.next();
        if (r.done) { job.dead = true; this.stat.jobs++; job.done(r.value); }
      } catch (e) { job.dead = true; this._err(e); }
      const t = now(), step = t - last; last = t;
      if (t - t0 + step * 0.6 > budget) break; // 다음 걸음이 예산을 넘길 것 같으면 멈춘다
      if (job.dead) job = this._next();
    }
    const d = now() - t0, s = this.stat; s.slices++; s.total += d; if (d > s.worst) s.worst = d; if (d > 8) s.over8++;
    if (this.jobs.length > 24 || !job) this.jobs = this.jobs.filter((q) => !q.dead);
    this._wake();
  }

  pause() { this.paused = true; }
  resume() { this.paused = false; this._wake(); }
}
