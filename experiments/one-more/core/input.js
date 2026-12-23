// 마우스·손가락·키보드를 하나로. 눌림은 이벤트가 온 그 순간 처리한다(다음 프레임까지 기다리지 않음).
export class Input {
  constructor(el) {
    this.el = el; this.x = 0; this.y = 0; this.down = false; this.kind = "mouse"; this.seen = false; this.keys = new Set(); this.on = null; this.box = { left: 0, top: 0 };
    // 손가락이 여럿이어도 조종하는 것은 하나(lead)다. 스친 엄지나 손바닥이 방향을 빼앗지 못한다.
    this.ptrs = new Map(); this.lead = null; this.raw = null; this.bias = [0, 0]; this.measure();
    const pos = (e, fresh) => {
      const x = e.clientX - this.box.left, y = e.clientY - this.box.top, d = this.raw && !fresh ? Math.hypot(x - this.raw[0], y - this.raw[1]) : 0, k = fresh ? 0 : Math.exp(-d / 80);
      this.bias[0] *= k; this.bias[1] *= k; this.raw = [x, y]; this.x = x + this.bias[0]; this.y = y + this.bias[1]; this.seen = true;
    };
    const take = (e) => { this.lead = e.pointerId; pos(e, true); this.#press(); };
    el.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); this.measure(); this.kind = e.pointerType || "mouse"; this.ptrs.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { /* 사라진 포인터 */ } if (this.lead === null) take(e); });
    el.addEventListener("pointermove", (e) => {
      if (this.ptrs.size) { const p = this.ptrs.get(e.pointerId); if (!p) return; if (e.pointerId !== this.lead) { if (this.lead !== null) { p[0] = e.clientX; p[1] = e.clientY; } else if (Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 12) take(e); return; } }
      this.kind = e.pointerType || "mouse"; const c = e.getCoalescedEvents?.(); pos(c?.length ? c[c.length - 1] : e); this.on?.move?.(this);
    });
    const up = (e) => { if (!this.ptrs.delete(e.pointerId) || e.pointerId !== this.lead) return; this.lead = null; if (e.type !== "pointerup") return this.#cancel(); pos(e); this.#release(); };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    for (const t of ["touchstart", "touchmove"]) el.addEventListener(t, (e) => e.preventDefault(), { passive: false });
    addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (this.on?.key?.(k, e)) { e.preventDefault(); return; }
      if (!this.on?.live?.()) return; if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys.add(k); if (k === " " || k === "Enter") { this.kind = "key"; this.#press(); } else if (this.axis().some(Boolean)) { this.kind = "key"; this.on?.move?.(this); }
    });
    addEventListener("keyup", (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!this.keys.delete(k)) return; if ((k === " " || k === "Enter") && !this.keys.has(" ") && !this.keys.has("Enter")) this.#release(); });
    addEventListener("blur", () => this.reset());
  }
  measure() { const b = this.el.getBoundingClientRect(); this.box = { left: b.left, top: b.top }; }
  #press() { this.down = true; this.on?.press?.(this); }
  #release() { if (!this.down) return; this.down = false; this.on?.release?.(this); }
  /** 창을 벗어났거나 기기가 손가락을 가로챘을 때. 뗀 것이 아니라 "없던 일"이므로 release 가 아니라 cancel 을 부른다. */
  #cancel() { if (!this.down) return; this.down = false; this.on?.cancel ? this.on.cancel(this) : this.on?.release?.(this); }
  reset() { this.keys.clear(); this.ptrs.clear(); this.lead = null; this.#cancel(); }
  /** 멈췄다 돌아왔을 때: 조종 자리는 멈추기 전 그대로 두고, 손이 움직이는 만큼씩 손끝으로 따라붙는다. */
  hold(x, y) { this.bias = this.raw ? [x - this.raw[0], y - this.raw[1]] : [0, 0]; this.x = x; this.y = y; }
  /** 방향키/WASD → [-1..1, -1..1] */
  axis() { const k = this.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0); return [h("ArrowRight", "d") - h("ArrowLeft", "a"), h("ArrowDown", "s") - h("ArrowUp", "w")]; }
  /** 시험용 */
  fake(o) { if (o.x !== undefined) { this.x = o.x; this.y = o.y ?? this.y; this.seen = true; } this.kind = o.kind ?? "mouse"; if (o.down === true && !this.down) this.#press(); else if (o.down === false && this.down) this.#release(); else this.on?.move?.(this); }
}
