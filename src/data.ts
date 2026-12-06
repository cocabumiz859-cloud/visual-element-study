// data/*.json 을 앱에서 쓰기 좋은 형태로 바꿉니다. 기존 파일 — 수정하지 마세요.
import images from "../data/images.json";
import elements from "../data/elements.json";
import upscales from "../data/upscales.json";

export type Opt = [string, string, string];
export type Item = { i: number; w: number; h: number; subj: string; t: number[]; p: string; n: string; src: string; up: string | null };

export const ELS: string[] = elements.map((e) => e.label_ko);
export const OPTS: Opt[][] = elements.map((e) => e.options.map((o) => [o.name_ko, o.keyword_en, o.effect_ko] as Opt));
export const ITEMS: Item[] = images.map((m, i) => ({
  i, w: m.width, h: m.height, subj: m.subject_ko, t: m.tag_indices, p: m.prompt_en, n: m.note_ko, src: m.original, up: m.upscale4x,
}));
/** 1번부터 UPN번까지 4배 업스케일 짝이 있습니다 (data/upscales.json). */
export const UPN: number = upscales.pairs.length;
export const HEART = "#ff5d7d";

/** public/ 아래 파일 경로를 GitHub Pages base(/<repo>/) 에 맞춰 바꿉니다. */
export const asset = (p: string) => import.meta.env.BASE_URL + p;
export const origSrc = (it: Item) => asset(it.src);
export const upSrc = (it: Item) => (it.up ? asset(it.up) : "");
