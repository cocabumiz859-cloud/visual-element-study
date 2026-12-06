// 예시 실험: data/upscales.json 을 읽어 1~10번 원본/4배 짝을 나열하는 최소 템플릿.
// 새 실험을 만들 때 이 폴더를 통째로 복사해서 시작하세요 (이 폴더 자체는 수정하지 마세요).
import upscales from "../../data/upscales.json";

const asset = (p: string) => import.meta.env.BASE_URL + p;
const app = document.getElementById("app")!;
document.body.style.cssText = "margin:0;background:#0d0e11;color:#ececf1;font-family:system-ui,sans-serif;padding:24px";
app.innerHTML = `
  <h1 style="margin:0 0 6px">예시 실험 · 업스케일 짝 목록</h1>
  <p style="color:#a6a9b3;margin:0 0 20px">data/upscales.json 의 ${upscales.pairs.length}쌍. <a style="color:#7aa2ff" href="${asset("")}">← 도감으로</a></p>
  ${upscales.pairs.map((p) => `
    <div style="margin-bottom:24px">
      <div style="margin-bottom:6px">${p.num} · ${p.subject_ko} <span style="color:#7c7f8a">(${p.model})</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <figure style="margin:0"><img loading="lazy" style="width:100%" src="${asset(p.original.src)}" alt="원본"><figcaption>원본 ${p.original.width}×${p.original.height}</figcaption></figure>
        <figure style="margin:0"><img loading="lazy" style="width:100%" src="${asset(p.upscale4x.src)}" alt="4배"><figcaption>4배 ${p.upscale4x.width}×${p.upscale4x.height}</figcaption></figure>
      </div>
    </div>`).join("")}
`;
