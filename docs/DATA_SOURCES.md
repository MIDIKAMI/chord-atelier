# 화성 코퍼스 데이터 출처 보고서

작성 기준: ChoCo v1.0.0 (Zenodo 7706751) 다운로드본, 2026-12 빌드.
수치는 `npm run corpus`가 실제로 만든 `public/corpus/sources.json`에서 가져왔다.

## 0. 결론 먼저

- **실제로 사용한 데이터는 ChoCo 하나뿐이다.** ChoCo 안에 McGill Billboard, Isophonics, RWC-Pop 등 13개 하위 데이터셋이 들어 있고, 모두 CC BY 4.0이라 앱에 포함할 수 있다.
- **Hooktheory는 사용하지 않았다.** 이용약관이 스크래핑, 대량 다운로드, 데이터 마이닝, 재배포를 금지한다.
- **2016년 일본 대중음악 코드 진행 논문(Uehara 외)은 데이터가 공개되어 있지 않다.** 그래서 논문의 수치를 앱에 옮기지 않았다.
- **애니송, 동인, 리듬게임, J-Core, 게임 OST의 곡별 코드 주석을 담은 공개 데이터셋은 찾지 못했다.** 따라서 이 장르들의 통계는 만들지 않았다. 앱의 장르 학습 화면에 나오는 예제는 모두 "직접 작성한 연습 예제"로 표시되어 있다.

## 1. 조사한 자료별 답변

### 1-1. ChoCo (Chord Corpus) v1.0.0

| 항목 | 내용 |
|---|---|
| 다운로드 | https://zenodo.org/records/7706751 (공개, 로그인 불필요). 소스 저장소 https://github.com/smashub/choco. 받은 파일의 md5를 Zenodo 표기값 `c26f23805e0f6beef7a0624df6be1ed0`과 대조했다. |
| 형식 | JAMS(JSON). 하위 데이터셋마다 `jams/`(원본 네임스페이스)가 있다. 일부에는 `jams-converted/`도 있는데, 원본 표기와 Harte 통일 표기(`chord_harte`)가 함께 들어 있다. |
| 곡 수 | 이 앱이 처리한 13개 하위 데이터셋 합계 **17,591곡, 화음 이벤트 약 112만 개**(연속 중복 병합 후). 하위 데이터셋별 수치는 아래 표에 있다. |
| 코드 표기 | 원본 표기(데이터셋마다 다름) + ChoCo가 변환한 Harte 표기(`C:maj7`, `A:min/b3` 등). |
| 조 정보 | `key_mode` 네임스페이스. 데이터셋마다 표기가 다르고 아예 없는 곳도 있다(2장). |
| 시간 정보 | 오디오 기반 데이터셋은 초 단위, 악보 기반 데이터셋은 마디·박 단위. |
| 라이선스 | 하위 데이터셋별로 CC BY 4.0 또는 CC BY-NC-SA 4.0(ChoCo README의 표 기준). |
| 상업적 이용 | CC BY 4.0 부분은 출처 표시 조건으로 가능하다. NC 부분(Chordify, JAAH, Mozart Piano Sonatas)은 불가하므로 기본 빌드에서 뺐다. 이 셋은 `--include-nc` 옵션을 줄 때만 들어간다. |
| 품질 | 전문가 주석 데이터셋(Billboard, Isophonics, RWC-Pop, Rock Corpus, When in Rome, Weimar 등)과 크라우드소싱 데이터셋(Real Book, Band-in-a-Box, Wikifonia)이 섞여 있다. 앱에는 이 구분이 그대로 표시된다. |
| 논문 | de Berardinis, J., Meroño-Peñuela, A., Poltronieri, A., Presutti, V. (2023). ChoCo: a Chord Corpus and a Data Transformation Workflow for Musical Harmony Knowledge Graphs. *Scientific Data* 10, 641. https://www.nature.com/articles/s41597-023-02410-w |

### 1-2. McGill Billboard

| 항목 | 내용 |
|---|---|
| 다운로드 | 원 배포처: https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset)/ . 이번에는 ChoCo에 포함된 사본(890곡)과 그 안의 원 텍스트(`salami_chords.txt`)를 썼다. |
| 형식 | 텍스트. 한 줄에 시각, 구간 라벨(verse, chorus 등), 마디 단위 Harte 코드가 있다. |
| 곡 수 | ChoCo 사본 기준 890곡, 화음 89,312개 |
| 조 정보 | 으뜸음만 있다(`# tonic: C`). 장조·단조 표기가 없으므로 앱은 장·단을 엔진으로 추정하고, 그 사실을 `keySource: estimated`로 표시한다. |
| 시간 정보 | 초 단위 |
| 섹션 정보 | 있음. 원 텍스트에서 섹션 라벨을 추출해 섹션 DB(B)를 만들었다. |
| 라이선스 | 원 배포처 페이지를 이번에 열지 못해 직접 확인하지 못했다. mirdata 문서에는 CC0로 적혀 있다. ChoCo 안의 사본은 ChoCo 표에 따라 CC BY 4.0으로 다뤘다. |
| 품질 | 전문가 주석. 미국 Billboard 차트(1958–1991)에서 무작위로 고른 곡들이다. |

### 1-3. Hooktheory (TheoryTab / API)

| 항목 | 내용 |
|---|---|
| 접근 | API 문서: https://www.hooktheory.com/api/trends/docs . OAuth 토큰이 필요하다. Trends API는 "다음 코드 확률" 수준의 집계만 준다. |
| 약관 | https://www.hooktheory.com/terms . 스크래핑, 대량 다운로드, 데이터 마이닝, 재배포를 서면 허가 없이 금지한다. 포럼 공지(https://forum.hooktheory.com/t/hooktheory-api-and-vst-plug-in/237)에 따르면 API는 개인 용도다. |
| 결정 | **사용하지 않음.** 애니송과 게임 곡이 상당수 있을 가능성이 높지만, 약관상 앱 DB에 넣을 수 없다. |
| 대안 | Hooktheory에 정식으로 데이터 이용 허가를 요청하는 방법이 있다. 허가가 나면 `scripts/corpus/sources.ts`에 새 소스로 추가하면 된다. |

### 1-4. 2016년 일본 대중음악 코드 진행 논문

| 항목 | 내용 |
|---|---|
| 서지 | Uehara, Itoh, Takatsuka (2016). Japanese Pop Music Visualization Focused on Chord Progression Patterns. 芸術科学会論文誌 15(4), 177–184. https://www.art-science.org/journal/v15n4/v15n4pp177/artsci-v15n4pp177.pdf |
| 데이터 | 초록에 따르면 J-POP 아티스트 20명과 대표 진행 9종을 다룬다. **데이터셋 공개는 확인하지 못했다.** |
| 결정 | 수치를 앱에 옮기지 않았다. 본문을 끝까지 검증하지 못한 상태에서 곡 수나 진행 목록을 옮기면 검증되지 않은 값을 검증된 값처럼 보이게 만들기 때문이다. 장르 학습 화면에는 참고 문헌으로만 걸었다. |
| 관련 | 같은 연구실 계열 발표: IPSJ 研究報告 MUS-107-20 (2015). 이것도 데이터는 공개되어 있지 않다. |

## 2. 하위 데이터셋별 처리 결과

| 데이터셋 | 곡 | 화음 | 주석 | 조 주석 곡 | 곡별 화음 제공 | 라이선스 |
|---|---:|---:|---|---:|---|---|
| McGill Billboard | 890 | 89,312 | 전문가 | 0 (으뜸음만) | 예 | CC BY 4.0 |
| Isophonics | 225 | 18,455 | 전문가 | 224 | 예 | CC BY 4.0 |
| RWC-Pop | 100 | 13,140 | 전문가 | 0 (조 없음) | 예 | CC BY 4.0 |
| USPop2002 | 195 | 24,495 | 전문가 | 0 (조 없음) | 예 | CC BY 4.0 |
| Robbie Williams | 62 | 6,424 | 전문가 | 62 | 예 | CC BY 4.0 |
| Rock Corpus | 200 | 18,465 | 전문가 + 전문가 로마 숫자 | 0 (으뜸음만) | 예 | CC BY 4.0 |
| When in Rome | 449 | 87,315 | 전문가 + 전문가 로마 숫자 | 449 | 예 | CC BY 4.0 |
| Weimar Jazz DB | 444 | 26,660 | 전문가 | 419 | 예 | CC BY 4.0 |
| Jazz Corpus | 76 | 3,018 | 전문가 | 76 | 예 | CC BY 4.0 |
| Nottingham | 1,002 | 50,252 | 전문가 | 1,002 | 예 | CC BY 4.0 |
| Real Book | 2,846 | 160,791 | 크라우드소싱 | 2,846 | **아니오(집계만)** | CC BY 4.0 |
| Band-in-a-Box | 4,990 | 289,059 | 크라우드소싱 | 4,990 | **아니오(집계만)** | CC BY 4.0 |
| Wikifonia | 6,112 | 336,076 | 크라우드소싱 | 6,074 | **아니오(집계만)** | CC BY 4.0 |
| Chordify / JAAH / Mozart | - | - | - | - | 제외 | CC BY-NC-SA 4.0 |
| iReal Pro, Schubert Winterreise | - | - | - | - | 미처리 | 디렉터리 구조가 달라 이번 파이프라인에서 처리하지 않음 |

크라우드소싱 3종의 곡별 화음을 싣지 않은 이유가 있다. ChoCo 자체는 CC BY 4.0이지만, 원래 곡 악보(리드시트)를 누가 어떤 권리로 입력했는지 확인할 수 없다. 그래서 곡 목록, 앞 16화음, 집계 통계만 쓴다.

## 3. 데이터베이스 구조 (public/corpus)

| DB | 파일 | 내용 |
|---|---|---|
| A. Song | `songs/<데이터셋>.json` | 곡 id, 제목, 아티스트, 연도, 조(통일 표기), 조 원본 표기, **조 출처(annotated/implied/estimated)**, 조 변화 수, 엔진 기법 태그, 이름 있는 진행 태그, 앞 16화음, 전체 로마 숫자 핵심열(검색용), 라이선스 |
| B. Section | `sections/<데이터셋>.json` | Billboard와 Isophonics만 해당. 원본 라벨, 정규화 라벨, 시작·끝, 구간의 화음과 로마 숫자. `labelSource: expert` |
| C. Chord Annotation | `chords/<데이터셋>.json` | 행마다 시각, 길이, **원본 표기**, Harte, 통일 기호, **전문가 로마 숫자**(있을 때), **엔진 로마 숫자**, 국소 조. 문자열 테이블로 압축 |
| D. Progression Pattern | `patterns.json` | 데이터셋별, 장·단별 2–4화음 n-gram(곡 수·출현 수) 상위 120개. 이름 있는 진행 11종의 포함 곡 수와 분모 |
| E. Harmonic Technique | `techniques.json` | 데이터셋별 기법 범주(엔진 판정)의 화음 수와 곡 수. 전문가 부속 화음 표기와 엔진 판정의 일치 수 |
| F. Source & Provenance | `sources.json` | 위 1–2장의 내용, 빌드 시각, 일본 서브컬처 데이터 현황 문구 |

### 원칙을 지킨 방법

| 원칙 | 구현 |
|---|---|
| 전문가 주석과 자동 분석 구분 | 로마 숫자를 `rnExpert`와 `rnAuto` 두 열로 분리했다. 기법과 진행 태그는 모두 "엔진 자동 분석"으로 표시한다. 섹션 라벨은 `labelSource: expert`로 표시한다. |
| 실제 데이터와 연습 예제 구분 | 커리큘럼과 장르 예제에는 모두 "직접 작성한 연습 예제" 라벨을 달았다(테스트로 강제). 코퍼스 곡에서 Lab으로 가져온 프로젝트에는 `source` 필드에 출처와 라이선스를 기록한다. |
| 검증되지 않은 데이터 표시 금지 | 조가 추정이면 `estimated`로 표시한다. Harte 근사나 해석 실패 수를 곡과 데이터셋 단위로 공개한다. 크라우드소싱 여부도 표시한다. |
| 라이선스 미확인 데이터 복제 금지 | NC 데이터셋은 기본에서 제외했다. 크라우드소싱 3종은 곡별 화음을 싣지 않았다. Hooktheory는 사용하지 않았다. |
| 출처 없는 진행을 실제 곡 분석이라 주장하지 않음 | 곡 이름이 붙은 진행은 모두 코퍼스 행에서 나온다. 예제는 곡 이름을 쓰지 않는다. |
| 표기 통일 시 원본 보존 | `original` 열(원본 네임스페이스), `harte` 열(ChoCo 변환), `symbol` 열(앱 통일 기호)을 모두 저장한다. 조도 `keyOrig`에 원본 문자열을 둔다. |
| 일본 서브컬처 자료 부족 명시 | `sources.json`의 `japaneseSubcultureCoverage`가 코퍼스 화면 맨 위에 항상 표시된다. 진행 통계 화면에는 "이 수치를 애니송·게임 음악 빈도로 해석하면 안 된다"는 경고가 있다. 장르별 통계는 만들지 않았다. |

## 4. 변환 중 발견한 데이터 문제

- **Weimar 조 표기 손상:** ChoCo `jams-converted`에서 원본 `Bb-maj`가 `Bb:majoror`로 깨져 있다. 변환본 조를 읽지 못하면 원본 `jams/`의 조를 쓰도록 했다(444곡 중 419곡 복구). 나머지 25곡은 원본에도 조가 없거나 `chrom`, `blues` 같은 비조성 표기라 엔진이 추정한다.
- **music21 표기와 구분자 충돌:** `E- major`의 `-`는 플랫이지만 `Eb-maj`의 `-`는 구분자다. 처음에는 `Eb-maj`를 E♭♭ 장조로 읽는 버그가 있었고, 테스트로 잡아 고쳤다.
- **Isophonics JSON의 NaN:** 2개 파일에 JSON 표준이 아닌 `NaN`이 들어 있어 null로 바꿔 읽는다.
- **부속 화음 표기와 숫자 저음 혼동:** When in Rome의 `V6/5`, `V4/3`은 부속 화음이 아니라 전위 표기다. 부속 화음 판정은 슬래시 뒤가 로마 숫자일 때만 하도록 고쳤다.
- **Billboard, Rock Corpus의 조:** 으뜸음만 있다. ChoCo 변환본에는 `:major`가 붙어 있지만 원 분석에 장·단 표기가 없으므로, 앱에서는 장·단을 추정값으로 다룬다.

## 5. 엔진과 전문가 비교 (참고)

전문가가 부속 화음(V/x, vii/x)으로 표기한 화음 가운데 엔진도 부속 도미넌트나 리딩톤으로 판정한 비율이다.

- Rock Corpus: 235개 중 198개 (84%)
- When in Rome: 8,489개 중 7,524개 (89%)

이 값은 재현율만 보여 준다. 엔진이 부속 화음이라고 했는데 전문가는 아니라고 본 경우(정밀도)는 세지 않았다.

## 6. 다시 만들기

```bash
# 1) ChoCo 다운로드 (약 200MB) 후 압축 해제
#    https://zenodo.org/records/7706751  →  ~/chord-atelier-data/choco/
# 2) 변환
npm run corpus                       # 기본: CC BY 4.0만
npm run corpus -- --include-nc       # NC 데이터셋 포함(비상업 용도에서만)
npm run corpus -- --data /다른/경로/partitions --limit 20
```
