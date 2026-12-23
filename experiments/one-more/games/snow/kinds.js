// 굴러가며 만나는 것들의 이름표. 규칙(sim)·그림(view)·소리(sounds)가 함께 읽는다. 숫자와 글자뿐이라 node 에서도 그대로 쓴다.
//   lo~hi  나올 수 있는 키(cm). 키 = 공 지름과 견주는 바로 그 크기다.
//   w      반폭 ÷ 키. 부딪힘 판정과 자리 잡기에 쓴다.
//   mat    부서지는 소리와 파편의 재질
export const KINDS = [
  { id: "cone", name: "솔방울", lo: 2.5, hi: 19, w: 0.4, mat: "wood" },
  { id: "twig", name: "나뭇가지", lo: 5, hi: 46, w: 0.36, mat: "wood" },
  { id: "rabbit", name: "토끼", lo: 6, hi: 62, w: 0.36, mat: "soft" },

  { id: "snowman", name: "눈사람", lo: 24, hi: 270, w: 0.38, mat: "soft" },
  { id: "jar", name: "장독", lo: 18, hi: 200, w: 0.5, mat: "plate" },
  { id: "cart", name: "리어카", lo: 45, hi: 330, w: 0.62, mat: "wood" },

  { id: "pine", name: "소나무", lo: 130, hi: 2400, w: 0.4, mat: "wood" },
  { id: "hut", name: "초가집", lo: 170, hi: 1100, w: 0.66, mat: "wood" },
  { id: "bus", name: "버스", lo: 210, hi: 1000, w: 0.56, mat: "steel" },

  { id: "giwa", name: "기와집", lo: 600, hi: 3600, w: 0.74, mat: "stone" },
  { id: "chapel", name: "예배당", lo: 800, hi: 5600, w: 0.44, mat: "wood" },
  { id: "flat", name: "아파트", lo: 1100, hi: 11000, w: 0.5, mat: "glass" },

  { id: "tower", name: "고층 빌딩", lo: 4200, hi: 62000, w: 0.33, mat: "glass" },
  { id: "spire", name: "전망탑", lo: 5200, hi: 70000, w: 0.34, mat: "steel" },
  { id: "wheel", name: "대관람차", lo: 4500, hi: 46000, w: 0.5, mat: "steel" },

  { id: "peak", name: "산봉우리", lo: 26000, hi: 1.2e6, w: 0.66, mat: "stone" },
  { id: "crag", name: "바위산", lo: 26000, hi: 1.2e6, w: 0.52, mat: "stone" },
  { id: "volcano", name: "화산", lo: 60000, hi: 1.4e6, w: 0.72, mat: "stone" },

  { id: "rock", name: "소행성", lo: 7e5, hi: 9e7, w: 0.5, mat: "stone" },
  { id: "comet", name: "혜성", lo: 7e5, hi: 9e7, w: 0.46, mat: "ice" },
  { id: "moon", name: "달", lo: 5e7, hi: 9e8, w: 0.5, mat: "stone" },
  { id: "ring", name: "고리 행성", lo: 4e8, hi: 6e10, w: 0.62, mat: "glass" },
  { id: "planet", name: "행성", lo: 3e8, hi: 6e10, w: 0.5, mat: "stone" },
  { id: "sun", name: "별", lo: 4e10, hi: 1e30, w: 0.5, mat: "ice" },
];

/** 단계가 바뀌는 공 지름(cm). 하늘·안개·장단이 이때마다 한 겹 바뀐다. */
export const TIERS = [0, 26, 160, 800, 4500, 30000, 1e6];

export const tierOf = (D) => {
  let t = 0;
  while (t + 1 < TIERS.length && D >= TIERS[t + 1]) t++;
  return t;
};

const comma = (n) =>
  Math.floor(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const one = (n) => (Math.floor(n * 10 + 1e-6) / 10).toFixed(1);
const M = 100,
  KM = 1e5,
  MAN = 1e9,
  EOK = 1e13; // cm 로 적은 1m, 1km, 1만km, 1억km

/** 지름을 사람이 읽는 글자로. [숫자, 단위] */
export function sizeText(cm) {
  if (cm < M) return [String(Math.floor(cm + 1e-6)), "cm"];
  if (cm < 100 * M) return [one(cm / M), "m"];
  if (cm < KM) return [comma(cm / M), "m"];
  if (cm < 100 * KM) return [one(cm / KM), "km"];
  if (cm < MAN) return [comma(cm / KM), "km"];
  if (cm < 10 * MAN) return [one(cm / MAN), "만km"];
  if (cm < EOK) return [comma(cm / MAN), "만km"];
  return [comma(cm / EOK), "억km"];
}
