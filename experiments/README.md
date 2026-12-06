# experiments/ — 새 기능은 여기에

기존 앱(`src/`, `index.html`, `data/`, `public/`)은 **수정하지 않고**, 새 기능은 이 폴더 안에 **독립된 페이지**로 추가합니다.

## 새 실험 추가하기

1. 폴더를 하나 만듭니다: `experiments/<이름>/` (영문 소문자·숫자·하이픈 권장, 예: `compare-v2`)
2. 그 안에 `index.html` 을 만듭니다. 빌드는 `experiments/*/index.html` 을 **자동으로 찾아** 별도 페이지로 만듭니다 (`vite.config.ts` 수정 불필요).
3. 스크립트는 같은 폴더에 둡니다 (`main.ts`, `main.tsx`, CSS 등). React 를 써도 되고(`react`, `react-dom` 설치됨) 순수 TS/JS 도 됩니다.
4. 데이터는 JSON 을 import 해서 씁니다:
   ```ts
   import upscales from "../../data/upscales.json"; // 1~10번 원본/4배 짝
   import images from "../../data/images.json";     // 100장 전체 (태그·프롬프트·메모)
   const asset = (p: string) => import.meta.env.BASE_URL + p; // 이미지 경로는 꼭 이렇게
   // <img src={asset(pair.upscale4x.src)}>
   ```
   이미지 경로를 `/images/...` 처럼 슬래시로 시작하면 GitHub Pages(`/<repo>/` 하위)에서 깨집니다. 반드시 `import.meta.env.BASE_URL` 을 앞에 붙이세요.
5. 기존 UI 조각을 재사용하고 싶으면 `import { Button, Segmented } from "../../src/ui";` 처럼 **import 만** 하세요 (원본 파일 편집 금지).
6. 확인: `npm run dev` → `http://localhost:5173/experiments/<이름>/`, 그리고 `npm run build` 가 통과해야 합니다.

배포 후 주소: `https://cocabumiz859-cloud.github.io/visual-element-study/experiments/<이름>/`

`example/` 은 최소 템플릿입니다. 복사해서 시작하세요.
