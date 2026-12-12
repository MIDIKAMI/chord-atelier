# 출처와 라이선스

## 소리
- **Salamander Grand Piano V3** (Alexander Holm), CC BY 3.0: `public/samples/piano/*.mp3`. Tone.js 예제 저장소(tonejs.github.io/audio/salamander)에서 받은 MP3 축약본이다.
- 그 밖의 음색(일렉트릭 피아노, 현악, 패드, 플럭, 베이스, 메트로놈)은 Tone.js 신스로 실시간 합성한다. 샘플 파일은 없다.

## 코퍼스 데이터 (`public/corpus`)
- **ChoCo v1.0.0**: de Berardinis et al. (2023), *Scientific Data* 10:641, Zenodo 7706751. 포함된 하위 데이터셋은 모두 CC BY 4.0이다. 하위 데이터셋별 원저작자 인용은 `public/corpus/sources.json`과 앱의 코퍼스 → 출처 탭에 있다.
- McGill Billboard 섹션 라벨: Burgoyne, Wild, Fujinaga (2011), ISMIR. ChoCo에 포함된 원 텍스트에서 추출했다.
- 자세한 내용은 `docs/DATA_SOURCES.md`를 본다.

## 소프트웨어
| 패키지 | 라이선스 |
|---|---|
| React, React DOM, React Router | MIT |
| Tone.js | MIT |
| Zustand | MIT |
| idb | ISC |
| Tailwind CSS | MIT |
| @anthropic-ai/sdk | Apache-2.0 |
| Vite, Vitest, TypeScript | MIT / Apache-2.0 |

## 앱 콘텐츠
커리큘럼 설명, 레슨과 장르 예제 진행, 연습 문제는 이 프로젝트에서 직접 작성했다. 곡 이름이 붙은 진행은 코퍼스 데이터에서만 나온다.
