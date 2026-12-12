# Chord Atelier 아키텍처

## 1. 계층 구조

```
UI (React pages, components)
   │  읽기/쓰기
   ▼
상태 (Zustand stores)  ──►  저장소 (IndexedDB: idb)
   │  호출
   ▼
음악 이론 엔진 (src/core)  ── 순수 함수, DOM/오디오 의존 없음, 단위 테스트 대상
   │
   ├─ 오디오 엔진 (src/audio)  ── Tone.js, 샘플 피아노 + 합성 음색, 오프라인 WAV 렌더링
   ├─ MIDI (src/midi)          ── 표준 MIDI 파일(SMF) 직접 파서/라이터, Web MIDI 입력
   └─ 코퍼스 (src/corpus)       ── 외부 데이터셋에서 변환한 정적 JSON을 지연 로드해 검색·통계
```

규칙: 화성 계산(구성음, 음정, 로마 숫자, 기능, 보이스 리딩, 전조 후보, 멜로디 음 분류, MIDI 화음 인식)은 전부 `src/core`의 결정론적 코드가 한다. AI 보조(선택 기능)는 엔진이 계산한 결과를 근거로 받아 설명만 하며, 엔진 결과를 대체하지 않는다.

## 2. 핵심 데이터 구조

```ts
Note      { letter: 0..6 (C..B), acc: -2..2 }          // 철자를 가진 음이름 (이명동음 구분)
Pitch     Note + octave                                  // C4 = MIDI 60
Interval  { num: 도수(1,2,3..13), semis: 반음 수 }      // 품질(P/M/m/A/d)은 계산
Key       { tonic: Note, mode: 'major' | 'minor' }
Chord     { root: Note, quality: QualityId, alts: Alteration[], bass?: Note }
ChordEvent{ id, chord, start(박), dur(박), voicing: { style, inversion, octave, locked?: midi[] } }
NoteEvent { id, midi, start(박), dur(박), vel }
Project   { id, name, key, bpm, timeSig, bars, instrument, range, chords[], melody[], bass[],
            genre, mood, tags[], techniques[], memo, favorite, folder, createdAt, updatedAt }
Interpretation { roman, functions[], category, source?, confidence: high|medium|low, reasons[] }
```

## 3. 음악 이론 엔진 (src/core)

| 모듈 | 책임 |
|---|---|
| theory/pitch | 음이름 철자, pitch class, MIDI 변환, 파싱/표기 |
| theory/interval | 철자 기반 음정(장·단·완전·증·감), 전위, 이조 |
| theory/scale | 장음계, 세 가지 단음계, 7개 선법 등 음계 생성 |
| theory/key | 조표, 5도권, 관계조·병행조, 다이아토닉 화음 |
| harmony/chord | 화음 품질 정의(40여 종), 코드 기호 파서/포매터, 구성음, 전위 |
| harmony/identify | pitch class 집합에서 코드 후보 순위 매기기 |
| harmony/roman | 로마 숫자 표기와 해석(다이아토닉, 부속, 차용, 나폴리, 증6, 트라이톤 대리, 백도어, 경과 감화음, 크로매틱 미디언트), 문맥 기반 신뢰도 |
| harmony/tension | 코드별 사용 가능한 텐션과 어보이드 노트 |
| analysis/progression | 조성 추정, 종지, 기법 집계, 전체 요약 |
| progression/suggest | 목적별(기능, 매끄러움, 긴장, 해소, 크로매틱, 차용, 부속, 의외, 서정, 극적) 다음 화음 추천과 근거 |
| progression/transform | 7화음화, 텐션, 부속 도미넌트, 차용, 경과 감화음, 베이스 라인, 보이스 리딩, 대리, 크로매틱 접근 |
| voicing | 클로즈, 오픈, 드롭2, 드롭3, 루트리스, 스프레드, 피아노, 확장 보이싱과 전위, 최소 이동 연결 |
| voiceLeading | 성부 매칭, 공통음, 순차·도약, 병행 5·8도, 은복 5·8도, 교차, 대안 |
| melody | 멜로디 음을 코드톤, 텐션, 어보이드, 비화성음(경과, 보조, 계류, 전타, 도피, 선행)으로 분류 |
| modulation | 공통화음, 피벗 후보, 전조 경로 생성(피벗, 도미넌트, 반음, 온음, 관계조, 병행조, 직접, 순차) |
| midiAnalysis | 박/마디 단위 화음 인식, Krumhansl-Schmuckler 조성 추정, 베이스 라인 |

불확실성 원칙: 하나의 화음에 여러 해석을 돌려주고, 앞뒤 화음으로 확인된 해석만 `high`로 둔다. 근거가 없으면 `low`와 함께 "확실하지 않음"을 표시한다.

## 4. 저장소 (IndexedDB, DB 이름 `chord-atelier`)

| store | key | 내용 |
|---|---|---|
| projects | id | 진행/프로젝트 (Library와 Lab이 공유) |
| settings | 'app' | 악기, 음량, 표기, 건반 범위, AI 키 |
| progress | lessonId | 강의 완료, 최근 학습 |
| results | auto | 연습/청음/훈련 채점 기록 |
| favorites | id | 즐겨찾기한 코드 기호와 진행 |
| recent | 'lastProject' 등 | 최근 작업 포인터 |
| corpusCache | file | 코퍼스 조각 캐시 |

## 5. 코퍼스 데이터 (scripts/corpus, public/corpus)

`docs/DATA_SOURCES.md` 참고. `scripts/corpus/build.ts`가 ChoCo JAMS를 읽어 A~F 데이터베이스를 데이터셋별 JSON으로 나눠 쓴다. 화면은 필요한 파일만 받아 오고(`src/corpus/data.ts`), IndexedDB `corpusCache`와 서비스 워커 런타임 캐시에 보관한다. 원본 표기(`original`), Harte, 통일 기호, 전문가 로마 숫자(`rnExpert`), 엔진 로마 숫자(`rnAuto`)를 모두 따로 저장한다.

## 6. 화면

사이드바(데스크톱) / 서랍(모바일) 내비게이션, 하단 고정 트랜스포트. Lab은 DAW형(타임라인 + 인스펙터 + 분석 패널 + 건반 + 오선보), Academy는 읽기 중심.

## 7. 설정이 반영되는 곳

| 설정 | 반영 위치 |
|---|---|
| 악기·음량·연주 방식·메트로놈 | `audio/engine.ts`, Transport |
| 임시표 표기(♯♭ / # b) | `setAccidentalStyle` → `noteName`, `chordSymbol`의 기본값. 바꾸면 화면 전체를 다시 그린다 |
| 건반 음 이름 표시 | `PianoKeyboard`의 기본값 |
| 하단 건반 범위 | Transport 건반 |
| MIDI 입력 장치 | `midi/webmidi.ts`. 앱 시작 시 저장된 장치에 다시 연결 |
| AI 키·모델 | `ai/assistant.ts` |

## 8. PWA

`vite.config.ts`의 플러그인이 빌드 결과 목록으로 `sw.js`를 만든다. 앱 셸(HTML, JS, CSS, 아이콘)은 설치할 때 미리 캐시한다. 피아노 샘플과 코퍼스 JSON은 처음 받을 때 캐시하고, 이후에는 오프라인에서도 동작한다.

## 9. 테스트 (`npm test`)

- 이론 엔진: 음정, 화음 해석, 로마 숫자, 보이스 리딩, 전조, 진행 분석, MIDI 입출력
- 연습 문제 24종 × 4단계 생성 검증, 작곡 채점(다중 정답), 베이스 생성
- 커리큘럼·장르 예제의 로마 숫자가 모두 실현되는지, "직접 작성" 라벨이 붙어 있는지
- 코퍼스: 조 표기 해석, 진행 검색, 생성된 DB의 라이선스·출처 규칙
- IndexedDB 저장소(fake-indexeddb), 백업에서 API 키 제외
- 모든 페이지 렌더링 + 모든 버튼 1회 클릭(jsdom, 오디오만 대체)
