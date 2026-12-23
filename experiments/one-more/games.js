// 다섯 게임 목록. 순서가 곧 번호(1~5)다. 색은 고르기 화면·위쪽 막대·결과 화면이 함께 쓴다.
import owl from "./games/owl/poster.js";
import snow from "./games/snow/poster.js";
import slash from "./games/slash/poster.js";
import breath from "./games/breath/poster.js";
import tray from "./games/tray/poster.js";

export const GAMES = [
  {
    id: "owl", name: "무궁화", hint: "hold", poster: owl, load: () => import("./games/owl/view.js"),
    tone: { bar: "#d8512c", "bar-ink": "#fff3e4", accent: "#d9306f", font: '"Black Han Sans"', "over-ink": "#fff7ee", "over-shade": "rgba(16,26,24,.62)" },
  },
  {
    id: "snow", name: "눈덩이", hint: "side", poster: snow, load: () => import("./games/snow/view.js"),
    tone: { bar: "#cfe4ee", "bar-ink": "#16323f", accent: "#e5402a", font: '"Black Han Sans"', "over-ink": "#16323f", "over-shade": "rgba(226,240,246,.78)" },
  },
  {
    id: "slash", name: "베기", hint: "aim", poster: slash, load: () => import("./games/slash/view.js"),
    tone: { bar: "#f4f3ee", "bar-ink": "#141414", accent: "#e0301e", font: '"East Sea Dokdo"', fs: 1.45, "over-ink": "#141414", "over-shade": "rgba(244,243,238,.82)" },
  },
  {
    id: "breath", name: "물숨", hint: "roam", poster: breath, load: () => import("./games/breath/view.js"),
    tone: { bar: "#1597a0", "bar-ink": "#ffffff", accent: "#ff6a2b", font: '"Gowun Batang"', "over-ink": "#ffffff", "over-shade": "rgba(2,28,38,.6)" },
  },
  {
    id: "tray", name: "쟁반", hint: "side", hintAt: "7%", poster: tray, load: () => import("./games/tray/view.js"),
    tone: { bar: "#ffc518", "bar-ink": "#1d1a16", accent: "#e8382c", font: '"Jua"', "over-ink": "#1d1a16", "over-shade": "rgba(255,243,214,.84)" },
  },
];
