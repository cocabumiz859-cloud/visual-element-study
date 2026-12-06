# 이미지 요소 도감 (Visual Element Study)

화풍·조명·구도·색감·그림체 다섯 요소를 서로 다르게 섞은 100장으로, 각 요소가 이미지에 무엇을 하는지 눈으로 익히는 시각 사전이에요.

- **사이트:** https://cocabumiz859-cloud.github.io/visual-element-study/
- **실험 페이지:** `https://cocabumiz859-cloud.github.io/visual-element-study/experiments/<이름>/` (예: [example](https://cocabumiz859-cloud.github.io/visual-element-study/experiments/example/))
- **다른 AI에게 맡길 때:** [`AI_BRIEF.md`](AI_BRIEF.md)를 그대로 붙여 넣으세요.

## ⚠️ 규칙: 기존 파일은 수정하지 마세요

**새 기능은 모두 `experiments/` 아래에 독립된 페이지로 추가하세요.** 기존 앱(`src/`, `index.html`, `data/`, `public/`, `vite.config.ts`, `.github/`)은 그대로 둡니다. 방법은 [`experiments/README.md`](experiments/README.md)에 있어요. 변경은 새 브랜치에서 하고 Pull Request로 올려 주세요.

## 기능 (메인 페이지)

- 다섯 요소 소개와, 생성 사이트에서 각 요소를 어떻게 조절하는지
- 100장 카드 격자: 요소 태그 5개, 볼 점 메모, 1~64번 「4× 비교」 배지
- 요소별 필터(5개), 전체 격자 / 요소별 묶음 보기, 필터 초기화, 장수 표시
- 몰입형 뷰어: 스와이프, ← →, 마우스 휠, Esc, 카운터, 정보 서랍(탭 / `I`), 자동으로 숨는 컨트롤, 슬라이드쇼(`Space`, 4.5초), 전체화면(`F`), 정보 서랍의 「이 옵션만 보기」와 키워드·프롬프트 복사
- 1~64번 원본 / 4배 비교: 슬라이더 → 나란히 → 끄기(`C`), 3배 확대(`Z`)
- 즐겨찾기: 카드와 뷰어의 ♥, `L` / `H` 키, ♥ 필터와 개수, localStorage에 저장, 목록 복사와 불러오기
- 프롬프트 조합기(요소별 선택, 주제 입력, 복사, 무작위 조합)와 참고 자료

## 구조

```
data/
  images.json      # 100장 전체: id, 파일 경로, 크기, 요소 태그(이름·키워드·인덱스), 영어 프롬프트, 메모
  elements.json    # 다섯 요소 × 20개 옵션 (이름, 영어 키워드, 효과 설명)
  upscales.json    # 1~64번 원본 ↔ 4배 업스케일 짝 (경로, 크기, 모델)
public/images/
  original/NNN.jpg     # 원본 100장 (JPEG q90, 긴 변 1152px)
  upscale4x/NNN.jpg    # 1~64번 4배 업스케일 (Real-ESRGAN, 4608×3456 JPEG)
  side-by-side/NNN.jpg # 1~64번 원본/4배 나란히 미리보기 이미지
src/
  App.tsx   # 메인 앱 (뷰어, 필터, 즐겨찾기, 조합기)
  ui.tsx    # 작은 UI 컴포넌트와 테마
  data.ts   # data/*.json → 앱용 데이터, asset() 경로 도우미
experiments/
  README.md # 실험 추가 방법
  example/  # 최소 템플릿
docs/research.md  # 외부 참고 자료 조사
.github/workflows/
  deploy.yml  # main에 push하면 빌드해서 GitHub Pages에 배포
  ci.yml      # PR마다 빌드 확인
```

경로 규칙: JSON 안의 이미지 경로(`images/original/001.jpg`)는 사이트 기준 상대 경로예요. 코드에서는 항상 `import.meta.env.BASE_URL + 경로`로 써야 `/visual-element-study/` 아래에서도 깨지지 않아요.

## 로컬 실행

```bash
npm install
npm run dev        # http://localhost:5173/  ,  /experiments/<이름>/
npm run build      # dist/ 생성 (tsc 타입 검사 포함)
BASE_PATH=/visual-element-study/ npm run build && npm run preview   # Pages와 같은 경로로 확인
```

## 배포

`main` 브랜치에 push하면 GitHub Actions(`deploy.yml`)가 `BASE_PATH=/<repo>/`로 빌드해서 GitHub Pages에 올려요. `experiments/*/index.html`은 자동으로 같이 빌드돼요. 저장소 설정에서 Pages 소스는 「GitHub Actions」로 되어 있어요.

---

## English

A visual dictionary of 100 generated images, each mixing a different **style/medium, lighting, composition/camera, color palette and rendering**, built to learn what each element does to an image. All UI text is Korean.

**Rule: do not modify existing files. Add new features under `experiments/`.** Each experiment is its own page: `experiments/<name>/index.html` (plus its own scripts). It is auto-discovered by `vite.config.ts` and built as a separate entry, then served at `https://cocabumiz859-cloud.github.io/visual-element-study/experiments/<name>/`. Work on a branch and open a pull request. CI builds every PR.

- Data: `data/images.json` (all 100 images with tags, prompts and notes), `data/elements.json` (5 elements × 20 options), `data/upscales.json` (original ↔ 4x pairs for images 1–10).
- Images: `public/images/original/NNN.jpg` (1152px), `public/images/upscale4x/NNN.jpg` (4608px, Real-ESRGAN x4plus / x4plus_anime_6B).
- Always prefix asset paths with `import.meta.env.BASE_URL` so they resolve under the `/visual-element-study/` base path.
- Local run: `npm install && npm run dev`. Build: `npm run build`. Deploy: push to `main` and the GitHub Actions Pages workflow does the rest.
- Main app: `src/App.tsx` (viewer, filters, favorites, prompt combiner), `src/ui.tsx` (UI primitives), `src/data.ts` (data adapters).
