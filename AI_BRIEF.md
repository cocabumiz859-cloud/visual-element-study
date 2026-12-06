# 작업 지시 (다른 AI용)

저장소: https://github.com/cocabumiz859-cloud/visual-element-study
라이브 사이트: https://cocabumiz859-cloud.github.io/visual-element-study/

이 저장소는 이미지 100장으로 화풍·조명·구도·색감·그림체를 공부하는 사이트(Vite + React + TypeScript)예요. 1~10번 이미지는 원본과 Real-ESRGAN 4배 업스케일 버전이 함께 있어요.

**할 일:** 1~10번의 원본과 4배 업스케일을 비교하는 **새 기능**을 별도 실험 페이지로 만들어 주세요. 비교 방식과 UI 디자인은 자유예요. 슬라이더, 확대 돋보기, 깜빡이기, 동기화 줌 같은 걸 써도 되고, 원본과 4배 결과의 디테일 차이가 몰입감 있게 잘 보이면 돼요. 화면에 나오는 글은 한국어로 써 주세요.

**규칙**
- 기존 파일은 하나도 수정하지 마세요(`src/`, `index.html`, `data/`, `public/`, `vite.config.ts`, 워크플로 포함). 새 파일만 추가하세요.
- 새 페이지는 `experiments/<이름>/index.html`에 만드세요. 빌드가 자동으로 찾아서 포함해요. 자세한 방법은 `experiments/README.md`에 있어요.
- 데이터는 `data/upscales.json`을 쓰세요. 원본 `images/original/NNN.jpg`(1152px)와 4배 결과 `images/upscale4x/NNN.jpg`(4608px) 짝이 들어 있어요. 이미지 경로 앞에는 반드시 `import.meta.env.BASE_URL`을 붙이세요.
- `npm install && npm run build`가 통과해야 해요.
- `main`에 바로 올리지 말고, 새 브랜치에 push한 다음 Pull Request를 열어 주세요.

완료되면 PR 링크와, 머지된 뒤 열릴 주소 `https://cocabumiz859-cloud.github.io/visual-element-study/experiments/<이름>/`을 알려 주세요.
