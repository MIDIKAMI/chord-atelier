# Chord Atelier

J-POP, 애니송, 동인, 리듬게임, J-Core, 게임 OST 작곡을 목표로 하는 화성학 학습·작곡 웹앱(PWA). 화성 분석은 모두 결정론적 이론 엔진(`src/core`)이 하고, 생성형 AI는 엔진 결과를 설명하는 보조 역할만 한다.

## 실행

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # 단위·통합·UI 테스트 (Vitest)
npm run build        # 타입 검사 + 배포용 빌드 → dist/
npm run preview      # dist/ 미리보기 (서비스 워커 포함, 오프라인 동작 확인용)
npm run corpus       # ChoCo에서 코퍼스 DB 다시 만들기 (docs/DATA_SOURCES.md 참고)
```

`dist/`는 정적 파일이라 GitHub Pages, Netlify 같은 아무 정적 호스팅에 올려도 된다(경로가 상대 경로이고 HashRouter를 쓴다). HTTPS에서 열면 안드로이드 크롬에서 "홈 화면에 추가"로 설치할 수 있다.

## 메뉴
대시보드 · 화성 아카데미(9단계 24강) · 화음 사전 · 진행 랩 · 장르 학습 · 작곡 훈련(7종) · 청음 훈련(4영역 × 4단계, 적응형) · 보이싱 랩 · 멜로디·베이스 랩 · 전조 랩 · MIDI 스튜디오 · 진행 라이브러리 · 화성 코퍼스 · AI 도우미 · 설정

## 문서
- `docs/ARCHITECTURE.md`: 구조, 데이터 모델, 저장소
- `docs/DATA_SOURCES.md`: 코퍼스 데이터 조사 결과와 처리 원칙
- `CREDITS.md`: 출처와 라이선스

## AI 도우미
설정에서 본인의 Anthropic API 키를 넣으면 켜진다. 키는 이 기기의 IndexedDB에만 저장되고, 백업 파일에는 들어가지 않는다. 요청은 브라우저에서 Anthropic API로 직접 간다. 키가 없어도 엔진 분석 결과와 제안은 모두 볼 수 있다.
