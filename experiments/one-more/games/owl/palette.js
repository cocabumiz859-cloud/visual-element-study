// 하루의 색. 노을(0) → 어스름(2) → 밤(4~7) → 새벽녘(9) → 아침(10). 라운드 숫자가 곧 시각이다.
import { mix } from "./paint.js";
import { clamp } from "../../core/kit.js";

const DAY = {
  //            노을        어스름      초저녁      밤          깊은밤      새벽녘      아침
  at: [0, 2, 3, 4.5, 7.5, 9, 10],
  skyT: ["#d8512c", "#b03a2c", "#4a2f2e", "#10221e", "#0e2321", "#4c6f73", "#f4a3a6"],
  skyM: ["#ee7a38", "#d9572f", "#a2493a", "#1c423b", "#1a453f", "#b98f8c", "#ffc4b4"],
  skyB: ["#ffbe6a", "#f58a45", "#d9785a", "#3f8274", "#3b8175", "#f3ab95", "#ffe9d2"],
  far: ["#cf5c34", "#9a3f34", "#5d3b39", "#1f4a43", "#1c4741", "#7d7a7c", "#eba5a0"],
  mid: ["#8f3f2e", "#5c2c2c", "#342b2b", "#15332e", "#12302c", "#4d5f61", "#b98a8c"],
  knoll: ["#17403c", "#123431", "#0e2927", "#0b1e1b", "#0a1c19", "#17393a", "#2f6b5c"],
  fieldFar: ["#3c7a5f", "#2b5a4b", "#214540", "#1b423a", "#183d36", "#3c6660", "#86c199"],
  fieldNear: ["#0f3735", "#0c2d2c", "#0a2423", "#081816", "#071513", "#12302f", "#2b6e58"],
  grassA: ["#1d5a50", "#174840", "#123833", "#112e28", "#0f2a25", "#1e4a48", "#479474"],
  grassB: ["#12433f", "#0f3633", "#0c2a28", "#0b201d", "#0a1d1a", "#153938", "#357b62"],
  tip: ["#ffa24a", "#f27f45", "#c47a5c", "#a9d8c9", "#a4d6c8", "#ffc0a4", "#fff3d2"],
  soilFar: ["#b8683f", "#8a4b36", "#5b4039", "#3a5a52", "#365650", "#8d7d78", "#f0c9a4"],
  soilNear: ["#4a3028", "#3a2724", "#2a2322", "#17231f", "#14201d", "#2e3634", "#a9795a"],
  disc: ["#fff2c6", "#ffd9a0", "#ffd2a8", "#eff7ee", "#eaf5ee", "#fbeadb", "#fffdf0"],
  glow: ["#ffdf96", "#ff9c55", "#e0785a", "#7fc0b0", "#79bcae", "#ffc3a6", "#fff4d6"],
  cloud: ["#f39a55", "#d9663c", "#7c4540", "#2a5a51", "#275750", "#e3a79a", "#ffffff"],
  owl: ["#12302e", "#102827", "#0e2221", "#0e211d", "#0c1f1b", "#142f30", "#2c5650"],
  owlHi: ["#2a5550", "#264a47", "#24423f", "#2c4a41", "#2a4a42", "#36595a", "#5d8d80"],
  owlLo: ["#081a19", "#071515", "#061211", "#050f0d", "#050e0c", "#0a1c1d", "#173733"],
  rim: ["#ffbe6e", "#ff9a55", "#f0a07c", "#d3efe6", "#cfeee6", "#ffd2bb", "#fff6de"],
  face: ["#8fb0a4", "#86a79c", "#83a69c", "#94b8ad", "#94b8ad", "#a5bfb8", "#c5ddcf"],
  fur: ["#c98f56", "#bd8350", "#a87a56", "#8f8571", "#8a8270", "#b08a6c", "#d9a36c"],
  furHi: ["#e6b276", "#dba368", "#c59a74", "#b3ab94", "#aea792", "#d1ab8a", "#f3c590"],
  furLo: ["#8d5a38", "#7f4f34", "#6b4c3a", "#525145", "#4e4e43", "#6d5648", "#a87148"],
  stripe: ["#3b2419", "#342018", "#2a1d18", "#1c1c18", "#1a1b17", "#2f2420", "#4a2c1d"],
  belly: ["#f5e0c0", "#ecd0ae", "#dcc4a8", "#cfd2c0", "#cacebd", "#e8d2bf", "#fff0d9"],
  skin: ["#f0a78e", "#e59882", "#cf917f", "#b59a90", "#b0978e", "#dba293", "#f7b6a0"],
  skinLo: ["#b96a58", "#ab6050", "#935d52", "#7a665f", "#76645d", "#9b6a60", "#c97a66"],
  ear: ["#df7a5c", "#d66d52", "#b9685a", "#8f8079", "#8a7d76", "#c77d6e", "#ef9279"],
  earHi: ["#ffa778", "#ff935f", "#e08a72", "#c4b8ac", "#bfb5aa", "#f0a690", "#ffc2a4"],
};
const KEYS = Object.keys(DAY).filter((k) => k !== "at");

/** r: 0~10 → { 이름: [r,g,b] } */
export function daylight(r, out = {}) {
  const T = DAY.at;
  r = clamp(r, 0, 10);
  let i = 0;
  while (i < T.length - 2 && r > T[i + 1]) i++;
  const k = clamp((r - T[i]) / (T[i + 1] - T[i]));
  for (const q of KEYS) out[q] = mix(DAY[q][i], DAY[q][i + 1], k);
  return out;
}

/** 아슬아슬하지 못한 것의 바랜 색: 놓친 여유, 꺼진 불의 연기 */
export const FADED = "#c3cdbd";
/** 부엉이 눈빛이 들판을 훑을 때: 땅은 하얗게 바래고, 그림자만 까맣게 남는다. */
export const FLARE = {
  fieldFar: "#f7f8dc",
  fieldNear: "#c6d9c6",
  soilFar: "#fffde6",
  soilNear: "#e9ecd2",
  grassA: "#6f9484",
  grassB: "#527a6c",
  tip: "#ffffff",
  mid: "#8fb0a0",
  rim: "#fffce8",
  shade: "#16302b",
};
/** 그때의 쥐: 눈빛을 등져 까맣다. */
export const BACKLIT = {
  fur: "#26332e",
  furHi: "#33443d",
  furLo: "#16201c",
  stripe: "#0b110f",
  belly: "#5b6d64",
  skin: "#5a5a52",
  skinLo: "#262d2a",
  ear: "#3c423c",
  earHi: "#75614f",
  rim: "#fffce8",
};
