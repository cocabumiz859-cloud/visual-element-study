// 상 위의 자리 배치와 카메라 자리. 가로 화면과 세로 화면에서 도깨비의 앉은 각도와 시점이 다르다.
import { Vector3, Quaternion, Euler } from '../../vendor/three.js';
import { SEAT_ANGLE, SEAT_R, TABLE_Y, CARD_H } from '../config.js';
const V = (x, y, z) => new Vector3(x, y, z), Q = (x, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ')), D = Math.PI / 180;

export function makeLayout(aspect) {
  const port = aspect < 1.02, ang = port ? SEAT_ANGLE.portrait : SEAT_ANGLE.landscape;
  const dir = (i, off = 0) => { const a = (ang[i] + off) * D; return V(Math.cos(a), 0, -Math.sin(a)); };
  // 가로로 좁아지면 시야각을 넓혀 양옆 도깨비가 잘리지 않게 한다
  const wantH = 70 * D; let fov = port ? 56 : 45; if (!port) { const h = 2 * Math.atan(Math.tan(fov * D / 2) * aspect); if (h < wantH) fov = Math.min(59, 2 * Math.atan(Math.tan(wantH / 2) / aspect) / D); } else fov = Math.min(66, Math.max(56, 2 * Math.atan(Math.tan(15.2 * D) / aspect) / D));
  const cam = port ? { pos: V(0, 1.94, 2.86), at: V(0, .715, -.34), fov } : { pos: V(0, 1.26, 1.87), at: V(0, .636, -.55), fov: fov + 3 };
  const L = {
    port, aspect, ang, dir, cam,
    camAllin: port ? { pos: V(.05, 1.80, 2.92), at: V(0, .74, -.38), fov: fov + 2 } : { pos: V(.17, .99, 1.80), at: V(-.01, .765, -.60), fov: fov },
    camBoard: port ? { pos: V(0, 1.86, 2.72), at: V(0, .665, -.32), fov: fov - 2 } : { pos: V(0, 1.27, 1.78), at: V(0, .590, -.40), fov: fov - 2 },
    // 가로 화면: 바닥 패를 크게 펴려고 도깨비들의 엽전은 상 가장자리로, 판돈은 패의 왼쪽 앞으로 물린다
    bet: i => port ? (i === 0 ? V(.335, TABLE_Y, .455) : dir(i).multiplyScalar(.452).setY(TABLE_Y)) : [V(.275, TABLE_Y, .345), V(-.500, TABLE_Y, -.262), V(.055, TABLE_Y, -.500), V(.500, TABLE_Y, -.262)][i],
    bank: i => port ? (i === 0 ? V(-.485, TABLE_Y, .405) : dir(i, i === 3 ? -15.5 : 15.5).multiplyScalar(.572).setY(TABLE_Y)) : [V(-.405, TABLE_Y, .395), V(-.566, TABLE_Y, -.045), V(-.115, TABLE_Y, -.560), V(.566, TABLE_Y, -.045)][i],
    button: i => (i === 0 ? (port ? V(-.500, TABLE_Y, .340) : V(.425, TABLE_Y, .350)) : dir(i, i === 3 ? 13 : -13).multiplyScalar(port ? .578 : .590).setY(TABLE_Y)),
    pot: port ? V(-.240, TABLE_Y, .478) : V(-.330, TABLE_Y, .175), deck: { pos: V(-.262, TABLE_Y, -.452), q: Q(0, .52).multiply(Q(Math.PI / 2)) },
    /** 바닥 카드: 별자리 위에 살짝 떠서 나그네 쪽으로 기운다 */
    board: k => { const s = port ? 1.62 : 1.30, g = port ? .2205 : .1790; return { pos: V((k - 2) * g, TABLE_Y + (port ? .135 : .094), port ? .300 : .006), q: Q(-(90 - (port ? 42 : 40)) * D), s }; },
    /** 나그네의 손패: 상 앞에 들려 있다 */
    hand: k => { const x = (k ? 1 : -1) * (port ? .068 : .066); return port ? { pos: V(x * 1.32, .852, 1.545 - k * .004), q: Q(-34 * D, 0, -(k ? 1 : -1) * 4.2 * D), s: 1.46 } : { pos: V(x * .95, .650, .940 - k * .004), q: Q(-33 * D, 0, -(k ? 1 : -1) * 4.6 * D), s: .93 }; },
    /** 도깨비의 패: 소매 앞에 떠 있고 뒷면이 보인다 */
    hole: (i, k) => { const d = dir(i), p = d.clone().multiplyScalar(port ? .80 : .845), yaw = Math.atan2(d.x, d.z), side = (k ? 1 : -1); p.y = .532; p.add(V(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(side * .046)); p.addScaledVector(d, -k * .006); return { pos: p, q: Q(-14 * D, yaw, -side * 7 * D), s: .94 }; },
    /** 패를 펼쳤을 때: 앞면이 카메라를 향한다 */
    show: (i, k) => { if (i === 0) return port ? { pos: V((k ? 1 : -1) * .104, .612, 1.290), q: Q(-34 * D, 0, -(k ? 1 : -1) * 2.4 * D), s: 1.46 } : { pos: V((k ? 1 : -1) * .0755, .458, .585), q: Q(-38 * D, 0, -(k ? 1 : -1) * 2.4 * D), s: 1.02 }; const c = L.cam.pos, d = dir(i), p = d.clone().multiplyScalar(port ? .72 : .765); p.y = port ? (i === 2 ? .70 : .545) : .600; if (port) { p.x *= .82; if (i !== 2) p.z += .09; } else if (i === 1) { const u = (a, w) => Math.min(1, Math.max(0, (aspect - a) / w)); p.x -= .092 * u(1.02, .15) + .016 * u(1.35, .2) + .105 * u(1.80, .25); }   // 가로 화면: 세로로 내려오는 족보 글씨를 비켜 놓는다. 옆으로 길수록 멀리
      const yaw = Math.atan2(c.x - p.x, c.z - p.z) * .8, side = (k ? 1 : -1); p.add(V(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(side * (port ? .101 : .0745))); return { pos: p, q: Q(-16 * D, yaw, -side * 2.5 * D), s: port ? 1.56 : 1.14 }; },
    /** 이름표를 머리의 어느 쪽에 둘까: -1 왼쪽, 1 오른쪽 */
    labelSide: port ? [0, -1, 1, 1] : [0, -1, 1, 1], labelY: port ? [0, -.40, .50, -.40] : [0, -.115, .06, -.115],
    seatR: SEAT_R, cardH: CARD_H,
  }; return L;
}
export { V, Q, D };
