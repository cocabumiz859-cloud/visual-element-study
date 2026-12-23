// 시각이 바뀔 때마다 들판·부엉이·쥐를 그 시각의 색으로 다시 굽는다.
// 한꺼번에 구우면 화면이 멈추므로, 부엉이가 눈을 뜬 동안(온 화면이 하얄 때) 한 프레임에 한 조각씩 미리 굽고
// 고개를 되돌리는 순간 통째로 갈아입는다.
export class Wardrobe {
  /** tailor(시각) → [{ jobs: [굽는 일…], commit() }, …] */
  constructor(tailor) {
    this.tailor = tailor;
    this.clear();
  }
  /** 화면 크기가 바뀌면 전부 새로 */
  clear() {
    this.now = null; //  지금 입은 시각
    this.due = 0; //     입어야 할 시각
    this.next = null; // 굽는 중인 옷
    this.first = null; // 첫 시각의 옷은 버리지 않는다(한 판 더를 누르면 바로 입게)
  }
  #cut(r) {
    if (r === 0 && this.first) return this.first;
    const sets = this.tailor(r),
      next = { r, jobs: sets.flatMap((s) => s.jobs), commit: () => sets.forEach((s) => s.commit()) };
    if (r === 0) this.first = next;
    return next;
  }
  /** 곧 입을 옷을 미리 짓기 시작한다. */
  prepare(r) {
    if (r !== this.now && this.next?.r !== r) this.next = this.#cut(r);
  }
  wear(r) {
    this.due = r;
  }
  /** 그리기 직전에 한 번. */
  work() {
    if (this.due === this.now) return void this.next?.jobs.shift()?.();
    this.prepare(this.due);
    for (const job of this.next.jobs.splice(0)) job();
    this.next.commit();
    this.next = null;
    this.now = this.due;
  }
}
