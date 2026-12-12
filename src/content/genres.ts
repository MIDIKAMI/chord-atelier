// Genre Study 콘텐츠.
// 원칙: (1) 예제 진행은 모두 이 앱에서 직접 작성한 연습용 예제이며 특정 곡의 채보가 아니다.
// (2) 장르별 빈도·비율 같은 통계는 쓰지 않는다. 일본 서브컬처 음악의 공개 화성 코퍼스가 없기 때문이다(코퍼스 DB 화면 참고).
// (3) 서술은 화성학 일반 원리와, 아래 참고 자료에서 확인 가능한 범위의 정성적 설명이다. 경향은 "자주 쓰인다"로만 표현한다.
export interface GenreExample { label: string; romans: string; key: string; mode: 'major' | 'minor'; bpm: number; note: string }
export interface GenreRef { title: string; url?: string; note: string }
export interface Genre {
  id: string; ko: string; en: string;
  overview: string; harmony: string[]; techniques: { name: string; desc: string }[]; context: string; listening: string[];
  examples: GenreExample[]; practice: string; refs: GenreRef[]; corpusStatus: string; challengeId?: string;
}

const NO_CORPUS = '이 장르의 곡별 코드 주석을 담은 공개·검증된 데이터셋을 찾지 못했다. 그래서 이 페이지는 빈도 통계를 제시하지 않는다.';
const REF_UEHARA: GenreRef = { title: 'Uehara, Itoh, Takatsuka (2016) "Japanese Pop Music Visualization Focused on Chord Progression Patterns", 芸術科学会論文誌 15(4) 177–184', url: 'https://www.art-science.org/journal/v15n4/v15n4pp177/artsci-v15n4pp177.pdf', note: 'J-POP 아티스트 20명의 곡에서 대표 코드 진행 패턴을 시각화한 연구. 데이터셋은 공개되지 않았다.' };
const REF_OUDOU: GenreRef = { title: '王道進行 (Wikipedia 日本語)', url: 'https://ja.wikipedia.org/wiki/%E7%8E%8B%E9%81%93%E9%80%B2%E8%A1%8C', note: '진행 이름과 구성에 대한 일반 설명' };
const REF_KOMURO: GenreRef = { title: '小室進行 (Wikipedia 日本語)', url: 'https://ja.wikipedia.org/wiki/%E5%B0%8F%E5%AE%A4%E9%80%B2%E8%A1%8C', note: '진행 이름과 구성에 대한 일반 설명' };
const REF_CANON: GenreRef = { title: 'カノン進行 (Wikipedia 日本語)', url: 'https://ja.wikipedia.org/wiki/%E3%82%AB%E3%83%8E%E3%83%B3%E9%80%B2%E8%A1%8C', note: '파헬벨 캐논에서 유래한 진행 이름' };
const REF_RWC: GenreRef = { title: 'Goto et al. (2002) "RWC Music Database: Popular, Classical, and Jazz Music Databases", ISMIR 2002', note: '연구용으로 새로 제작한 일본 대중음악 스타일 100곡. ChoCo를 통해 코드 주석이 공개되어 있다. 실제 상업 J-POP이나 애니송은 아니다.' };
const REF_JCORE: GenreRef = { title: 'J-core (Wikipedia English)', url: 'https://en.wikipedia.org/wiki/J-core', note: '장르 정의와 역사' };
const REF_HARDCORE: GenreRef = { title: 'Hardcore (electronic dance music genre) (Wikipedia English)', url: 'https://en.wikipedia.org/wiki/Hardcore_(electronic_dance_music_genre)', note: '하드코어 테크노의 계보' };

export const GENRES: Genre[] = [
  {
    id: 'jpop', ko: 'J-POP', en: 'J-POP',
    overview: '일본 대중가요 전반을 가리키는 말이다. Aメロ(버스)–Bメロ(프리코러스)–サビ(후렴)로 이어지는 구성이 흔하고, 후렴에서 감정을 크게 끌어올리기 위해 화성적 장치를 많이 쓴다.',
    harmony: ['IV에서 시작하는 후렴(서브도미넌트 출발)이 자주 쓰인다. 토닉으로 바로 가지 않아 앞으로 나아가는 느낌을 준다.', 'iii–vi 하행, V7/vi(=III7) 같은 단조 쪽 끌림으로 애절함을 만든다.', '7화음과 add9이 기본 색으로 자주 쓰이고, 베이스가 순차로 움직이는 전위 화음을 즐겨 쓴다.', '마지막 후렴에서 반음·온음 위로 전조하는 연출이 있다.'],
    techniques: [{ name: '王道進行', desc: 'IVmaj7–V7–iii7–vi. 이름이 붙을 만큼 널리 알려진 후렴 진행.' }, { name: '小室進行', desc: 'vi–IV–V–I. 단조 느낌으로 시작해 장조로 끝난다.' }, { name: 'カノン進行', desc: 'I–V–vi–iii–IV–I–IV–V. 하행 베이스가 특징.' }, { name: '丸サ進行', desc: 'IVmaj7–III7–vi7–I7(Just the Two of Us 진행과 같은 골격). 세련된 도시적 느낌.' }],
    context: '피아노·기타·스트링 중심의 밴드 편곡이 많고, 템포는 발라드부터 업템포까지 폭넓다.',
    listening: ['후렴 첫 화음이 I인지 IV인지 들어 보자.', '베이스가 한 음씩 내려가는 구간(하행 베이스)을 찾아보자.', '마지막 후렴에서 키가 올라가는지 확인하자.'],
    examples: [
      { label: '王道進行 후렴 (직접 작성)', romans: 'IVmaj7 V7 iii7 vi7 IVmaj7 V7 I I', key: 'D', mode: 'major', bpm: 140, note: 'iii7–vi7로 내려가며 애절함, 두 번째에는 I로 해결' },
      { label: '하행 베이스 Aメロ (직접 작성)', romans: 'I V6 vi I6/4 IV I6 ii V', key: 'C', mode: 'major', bpm: 84, note: '베이스 C–B–A–G–F–E–D–G' },
      { label: '丸サ 골격 (직접 작성)', romans: 'IVmaj7 V7/vi vi7 I7', key: 'F', mode: 'major', bpm: 96, note: 'I7은 IV로 가는 부속 도미넌트' },
    ],
    practice: '작곡 훈련 → 장르 챌린지 → “J-POP 후렴”', challengeId: 'jpop-sabi',
    refs: [REF_OUDOU, REF_KOMURO, REF_CANON, REF_UEHARA, REF_RWC],
    corpusStatus: '상업 J-POP의 공개 코드 코퍼스는 찾지 못했다. RWC-Pop(일본 대중음악 스타일로 연구용 제작, 100곡)이 가장 가까운 공개 자료이며, 코퍼스 DB에서 “RWC-Pop”으로 따로 볼 수 있다. 이를 J-POP 전체의 통계로 일반화하지 않는다.',
  },
  {
    id: 'anisong', ko: '애니송', en: 'Anime Song (Anisong)',
    overview: '애니메이션 주제가와 삽입곡. 짧은 TV 사이즈(약 1분 30초) 안에 극적인 기승전결을 넣어야 해서 전개가 빠르고 화성 변화가 많은 편이다.',
    harmony: ['♭VI–♭VII–I처럼 병행 단조에서 빌려 온 장3화음으로 영웅적인 종지를 만드는 경우가 자주 있다.', '부속 도미넌트와 차용 화음을 촘촘히 써서 짧은 시간에 감정의 폭을 넓힌다.', '단조 곡에서도 후렴 끝을 장조로 여는 등 극적 대비를 쓴다.', '구간마다 전조하거나 마지막 후렴에서 전조한다.'],
    techniques: [{ name: '♭VI–♭VII–I', desc: '병행 단조의 VI·VII을 빌려 와 장조 으뜸화음으로 솟아오르는 종지.' }, { name: 'IV–V–iii–vi + V7/vi', desc: '王道進行에 부속 도미넌트를 더해 끌림을 강하게.' }, { name: '단조 i–VI–VII–i', desc: '에올리안 진행. 질주하는 록 편곡과 함께 쓰인다.' }],
    context: '밴드 록, 오케스트라, EDM을 섞은 편곡이 많고 템포가 빠른 곡(BPM 160 이상)도 흔하다.',
    listening: ['후렴 직전 Bメロ 마지막 화음이 무엇인지(도미넌트? ♭VII?) 들어 보자.', '마지막 화음 직전에 ♭VI–♭VII이 있는지 찾아보자.'],
    examples: [
      { label: '클라이맥스 종지 (직접 작성)', romans: 'IV V iii vi ii V7/V ♭VI ♭VII I', key: 'E', mode: 'major', bpm: 172, note: 'V7/V로 긴장을 올린 뒤 ♭VI–♭VII–I로 해결' },
      { label: '단조 질주 (직접 작성)', romans: 'i VI VII i i VI VII V7', key: 'B', mode: 'minor', bpm: 180, note: '끝의 V7(화성단음계)이 다음 루프로 강하게 끌어당긴다' },
    ],
    practice: '작곡 훈련 → 장르 챌린지 → “애니송 클라이맥스”', challengeId: 'anisong-climax',
    refs: [REF_OUDOU, REF_UEHARA],
    corpusStatus: NO_CORPUS,
  },
  {
    id: 'doujin', ko: '동인 음악', en: 'Doujin Music',
    overview: '코믹마켓 등 동인 이벤트를 중심으로 개인·서클이 제작해 배포하는 음악. 게임 음악 어레인지, 보컬 곡, 전자음악 등 스타일이 매우 다양해 하나의 화성 양식으로 묶기 어렵다.',
    harmony: ['원곡(게임 음악 등)의 멜로디를 유지하면서 화성을 재해석(리하모니제이션)하는 어레인지가 자주 보인다.', '편곡 장르(록, 트랜스, 재즈, 하드코어)에 따라 화성 어휘가 달라진다.'],
    techniques: [{ name: '리하모니제이션', desc: '같은 멜로디에 다른 화음을 붙인다. 진행 랩의 “진행 변형”으로 연습할 수 있다.' }, { name: '트라이톤 대리·투파이브 삽입', desc: '재즈 어레인지에서 원곡의 V7을 ii–V나 ♭II7로 바꾼다.' }],
    context: '제작자 개인의 취향이 크게 드러나며 장르 경계가 유동적이다.',
    listening: ['같은 원곡의 서로 다른 어레인지를 비교해 화음이 어떻게 바뀌는지 들어 보자.'],
    examples: [
      { label: '원래 진행 (직접 작성)', romans: 'i VI VII i', key: 'D', mode: 'minor', bpm: 150, note: '단순한 에올리안 루프' },
      { label: '재즈 리하모니 (직접 작성)', romans: 'i7 VImaj7 iiø7 V7', key: 'D', mode: 'minor', bpm: 150, note: '같은 멜로디 위에 7화음과 단조 투파이브' },
    ],
    practice: '진행 랩 → 진행 변형 → 트라이톤 대리·세컨더리 적용 후 원본과 비교 재생',
    refs: [],
    corpusStatus: NO_CORPUS + ' 동인 음악은 저작권 관계가 복잡해(원곡 권리자와 어레인지 제작자) 곡별 데이터를 수집하기도 어렵다.',
  },
  {
    id: 'rhythmgame', ko: '리듬게임 음악', en: 'Rhythm Game Music',
    overview: '리듬게임 수록곡. 플레이 난이도와 연출을 위해 빠른 템포, 뚜렷한 리듬, 짧은 길이(약 2분)를 가진 곡이 많다. 수록곡의 장르 폭은 매우 넓다.',
    harmony: ['단조 루프(i–VI–VII–i 등)에 고속 비트를 얹는 곡이 자주 보인다.', '드롭·후렴에서 장조 쪽으로 밝게 전환하거나, 전조로 연출하는 경우가 있다.', '피아노·바이올린 등 리드 악기의 빠른 아르페지오가 화성을 드러낸다.'],
    techniques: [{ name: '에올리안 루프', desc: 'i–VI–VII–i, VI–VII–i. 반복해도 지루하지 않고 추진력이 있다.' }, { name: '하모닉 마이너 V', desc: '루프 끝의 V(장3화음)가 i로 강하게 끌어당긴다.' }],
    context: '게임 플레이를 위한 리듬 밀도와 섹션 길이가 편곡을 지배한다.',
    listening: ['드롭 전후로 화음 루프가 바뀌는지 들어 보자.'],
    examples: [{ label: '고속 단조 루프 (직접 작성)', romans: 'VI VII i i VI VII V V', key: 'F#', mode: 'minor', bpm: 190, note: '4마디째 V로 다음 루프를 준비' }],
    practice: '작곡 훈련 → 장르 챌린지 → “J-Core/리듬게임 단조 루프”', challengeId: 'jcore',
    refs: [],
    corpusStatus: NO_CORPUS,
  },
  {
    id: 'jcore', ko: 'J-Core', en: 'J-Core',
    overview: '일본에서 발전한 하드코어 테크노 계열 전자음악. 빠른 템포(대략 170–200 BPM 이상)와 애니메이션·게임 문화에서 온 샘플, 멜로디컬한 신스 리드가 특징으로 알려져 있다.',
    harmony: ['짧은 단조·장조 루프를 반복하며, 루프 끝에서 도미넌트나 ♭VII로 다음 루프를 준비한다.', '피아노 리프나 슈퍼소 리드가 화음을 아르페지오로 드러낸다.', '해피 하드코어 계열은 장조 I–V–vi–IV류의 밝은 루프를 쓰기도 한다.'],
    techniques: [{ name: '오프비트 베이스와 옥타브 베이스', desc: '베이스가 옥타브로 뛰며 화음 근음을 강조한다(멜로디·베이스 랩의 “옥타브”).' }, { name: '4마디 루프', desc: '루프 단위로 화음을 고정하고 리드·드럼 변화로 전개한다.' }],
    context: '킥·베이스가 저음역을 차지하므로 화음 보이싱은 중고음역에 두는 경우가 많다.',
    listening: ['루프가 몇 마디 단위로 반복되는지 세어 보자.'],
    examples: [{ label: '해피 하드코어식 장조 루프 (직접 작성)', romans: 'vi IV I V', key: 'A', mode: 'major', bpm: 180, note: '단조 화음에서 시작하는 장조 루프' }, { label: '단조 루프 (직접 작성)', romans: 'i VII VI VII', key: 'C#', mode: 'minor', bpm: 185, note: '하행 후 다시 올라오는 VII' }],
    practice: '멜로디·베이스 랩 → 베이스 유형 “옥타브”로 루프 만들기', challengeId: 'jcore',
    refs: [REF_JCORE, REF_HARDCORE],
    corpusStatus: NO_CORPUS,
  },
  {
    id: 'artcore', ko: 'Artcore', en: 'Artcore',
    overview: '피아노·스트링·오케스트라 같은 어쿠스틱 음색과 하드코어/브레이크코어 계열 비트를 결합한 스타일을 가리키는 커뮤니티 용어로 쓰인다. 공식적으로 정립된 장르 정의는 확인하지 못했다.',
    harmony: ['클래식·재즈 피아노에서 온 확장 화음(maj9, m11)과 부속 도미넌트, 감7 경과가 자주 쓰인다.', '서정적인 피아노 도입부 뒤에 빠른 비트로 전환하는 대비를 쓴다.'],
    techniques: [{ name: '확장 화음 피아노', desc: 'maj9·m9·13을 드롭2/스프레드 보이싱으로.' }, { name: '감7 경과', desc: 'I–♯I°7–ii처럼 반음 상행 베이스.' }],
    context: '피아노 솔로 섹션과 드럼 섹션이 번갈아 나오는 구성이 많다.',
    listening: ['피아노 보이싱이 몇 음으로 이루어졌는지, 텐션이 들리는지 들어 보자.'],
    examples: [{ label: '서정 피아노 도입 (직접 작성)', romans: 'Imaj9 ♯i°7 ii9 V13 iii7 V7/ii ii9 V7sus4', key: 'Eb', mode: 'major', bpm: 174, note: '경과 감7과 부속 도미넌트' }],
    practice: '보이싱 랩 → 스타일 “확장/스프레드”로 같은 진행 비교',
    refs: [],
    corpusStatus: NO_CORPUS + ' 장르 이름 자체도 학술적으로 정의된 자료를 찾지 못해 “커뮤니티 용어”로 표시한다.',
  },
  {
    id: 'hardcore', ko: 'Hardcore / Techcore', en: 'Hardcore / Techcore',
    overview: '하드코어 테크노는 1990년대 유럽에서 발전한 고속·고강도 전자음악 계열이다. “Techcore”는 리듬게임·동인 씬에서 테크니컬한 하드코어를 가리키는 말로 쓰이는 것으로 보이나, 정립된 정의는 확인하지 못했다.',
    harmony: ['화성보다 리듬·음색이 중심인 경우가 많고, 단조 루프나 단일 화음 위 리프가 흔하다.', '프리지안(♭II)이나 감화음으로 어둡고 공격적인 색을 낸다.', '파워코드(5)로 병행 5도를 의도적으로 쓴다.'],
    techniques: [{ name: '프리지안 ♭II', desc: 'i–♭II 반복으로 긴장감.' }, { name: '파워코드 병행', desc: '3음 없는 5화음을 평행 이동. 고전 성부 규칙과 다른 미학.' }],
    context: '디스토션 킥이 저음역을 채우므로 화음은 리드·패드로 얇게 쓰는 경우가 많다.',
    listening: ['베이스가 근음에 고정되고 위에서만 화음이 바뀌는지(페달) 들어 보자.'],
    examples: [{ label: '프리지안 리프 (직접 작성)', romans: 'i ♭II i ♭VII', key: 'E', mode: 'minor', bpm: 200, note: 'F가 E로 반음 하행하며 어두운 긴장' }],
    practice: '진행 랩 → 보이싱 “파워/오픈” 대신 단순 3화음과 비교',
    refs: [REF_HARDCORE],
    corpusStatus: NO_CORPUS,
  },
  {
    id: 'gameost', ko: '게임 OST', en: 'Game OST',
    overview: '게임의 장면(필드, 마을, 전투, 보스, 엔딩)을 위한 음악. 루프 재생을 전제로 하므로 끝이 처음으로 자연스럽게 돌아가도록 쓰는 경우가 많다.',
    harmony: ['필드 음악에서 리디안(II 장화음)이나 믹솔리디안(♭VII)으로 모험적인 밝음을 낸다.', '보스·전투 음악에서 나폴리(♭II), 증6, 크로매틱 미디언트로 극적 긴장을 만든다.', '엔딩에서 차용 화음(iv, ♭VI)으로 회상적인 정서를 낸다.', '루프 끝은 정격종지보다 반종지나 ♭VII로 열어 두기도 한다.'],
    techniques: [{ name: '리디안 I–II', desc: '♯4가 들어간 II 장화음으로 떠오르는 느낌.' }, { name: '크로매틱 미디언트', desc: 'I–♭VI, I–III 같은 3도 관계 전환으로 장면 전환.' }, { name: '루프 설계', desc: '마지막 마디가 첫 화음으로 자연스럽게 연결되도록 V나 ♭VII로 끝낸다.' }],
    context: '칩튠부터 오케스트라까지 음원 제약과 게임 시대에 따라 편곡이 크게 다르다.',
    listening: ['루프가 다시 시작하는 지점에서 어떤 화음이 연결을 만드는지 들어 보자.'],
    examples: [
      { label: '필드 (리디안, 직접 작성)', romans: 'I II I II IV V ♭VII I', key: 'D', mode: 'major', bpm: 120, note: 'II 장화음의 ♯4(G♯)' },
      { label: '보스 (직접 작성)', romans: 'i N6 V7 i ♭VI Ger+6 V', key: 'C', mode: 'minor', bpm: 160, note: '나폴리와 독일 6화음' },
    ],
    practice: '작곡 훈련 → 장르 챌린지 → “게임 필드 BGM”', challengeId: 'game-field',
    refs: [],
    corpusStatus: NO_CORPUS + ' 게임 음악 미디 파일 모음은 존재하지만 코드 주석이 검증된 공개 데이터셋은 찾지 못했다.',
  },
];
export const genreById = (id: string) => GENRES.find((g) => g.id === id);
