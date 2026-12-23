// 씬 치수와 품질 단계. 치수 원본은 pipeline/layout.py (Blender Z-up) → 여기서는 three.js Y-up: (x, y, z)b → (x, z, -y)
import { Vector3 } from '../vendor/three.js';

export const b2t = (x, y, z) => new Vector3(x, z, -y);

export const TABLE_Y = 0.360, RIM_Y = 0.372, CLOTH_R = 0.655, TABLE_R = 0.84, ICE_Y = -0.95, GROUND_Y = -0.75;
export const LANTERN = b2t(0, 0.10, 1.97);
export const EAVE_LANTERNS = [[-1.30, 2.36, 1.74], [1.30, 2.36, 1.74], [-2.38, 1.05, 1.76], [2.38, 1.05, 1.76], [-2.38, -1.05, 1.76], [2.38, -1.05, 1.76], [-1.30, -2.36, 1.80], [1.30, -2.36, 1.80]].map(p => b2t(...p));
export const CANDLES = [[-0.72, 2.02], [0.78, 2.04]];
export const CARD_W = 0.128, CARD_H = 0.179;
export const MASK_Y = 1.10, SEAT_R = 1.40;

// 방위(+Y_b 기준 시계방향)·고도(도) → three 방향벡터
export const azel = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
export const MOON_DIR = azel(-20, 33);

// 좌석: 0 플레이어(남) 1 허생원(서) 2 연화 각시(북) 3 범 영감(동). 각도는 +X 기준 반시계(위에서 봤을 때 북 = -Z)
export const SEAT_ANGLE = { landscape: [-90, 152, 90, 28], portrait: [-90, 128, 90, 52] };
export const FIRE_COLORS = [[1.0, 0.62, 0.26], [0.13, 0.44, 1.0], [0.42, 0.20, 1.0], [0.06, 0.86, 0.46]];
export const FIRE_HEX = ['#ffb45e', '#5ab4ff', '#b08aff', '#4fe8b0'];

export const TIERS = {
  high:   { name: '높음', pixels: 2560 * 1440, dpr: 2, msaa: 4, reflect: 0.75, shadow: 2048, shadowTaps: 16, dofTaps: 44, fireSteps: 26, snow: 5200, tex: 1, bloomLv: 6 },
  medium: { name: '중간', pixels: 1920 * 1080, dpr: 1.5, msaa: 4, reflect: 0.5, shadow: 1536, shadowTaps: 12, dofTaps: 30, fireSteps: 18, snow: 3200, tex: 1, bloomLv: 6 },
  low:    { name: '낮음', lite: true, pixels: 1280 * 760, dpr: 1.5, msaa: 2, reflect: 0.36, shadow: 1024, shadowTaps: 8, dofTaps: 18, fireSteps: 11, snow: 1500, tex: 0.5, bloomLv: 5 },
};
