// 마우스·손가락·키보드를 하나로. 눌림은 이벤트가 온 그 순간 처리한다(다음 프레임까지 기다리지 않음).
export class Input {
  constructor(el) {
    this.el = el; this.x = 0; this.y = 0; this.down = false; this.kind = "mouse"; this.seen = false; this.keys = new Set(); this.on = null; this.ptrs = new Map(); this.box = { left: 0, top: 0 };
    this.measure();
    const pos = (e) => { this.x = e.clientX - this.box.left; this.y = e.clientY - this.box.top; this.seen = true; };
    el.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); this.measure(); this.kind = e.pointerType || "mouse"; this.ptrs.set(e.pointerId, 1); try { el.setPointerCapture(e.pointerId); } catch { /* 사라진 포인터 */ } pos(e); this.#press(); });
    el.addEventListener("pointermove", (e) => { if (this.ptrs.size && !this.ptrs.has(e.pointerId)) return; this.kind = e.pointerType || "mouse"; const c = e.getCoalescedEvents?.(); pos(c?.length ? c[c.length - 1] : e); this.on?.move?.(this); });
    const up = (e) => { if (!this.ptrs.delete(e.pointerId)) return; if (e.type === "pointerup") pos(e); if (!this.ptrs.size) this.#release(); };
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
  /** 창을 벗어났을 때. 뗀 것이 아니라 "없던 일"이므로 release 가 아니라 cancel 을 부른다. */
  reset() { this.keys.clear(); this.ptrs.clear(); if (!this.down) return; this.down = false; this.on?.cancel ? this.on.cancel(this) : this.on?.release?.(this); }
  /** 방향키/WASD → [-1..1, -1..1] */
  axis() { const k = this.keys, h = (a, b) => (k.has(a) || k.has(b) ? 1 : 0); return [h("ArrowRight", "d") - h("ArrowLeft", "a"), h("ArrowDown", "s") - h("ArrowUp", "w")]; }
  /** 시험용 */
  fake(o) { if (o.x !== undefined) { this.x = o.x; this.y = o.y ?? this.y; this.seen = true; } this.kind = o.kind ?? "mouse"; if (o.down === true && !this.down) this.#press(); else if (o.down === false && this.down) this.#release(); else this.on?.move?.(this); }
}
