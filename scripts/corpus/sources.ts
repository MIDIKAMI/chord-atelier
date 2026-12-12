// DB F: 출처·라이선스·처리 방식. 사실 확인 범위를 note에 명시한다.
export type AnnotKind = 'expert' | 'crowdsource' | 'mixed';
export interface PartDef {
  id: string; name: string; collection: string; timeUnit: 'sec' | 'beat'; annotation: AnnotKind;
  license: 'CC BY 4.0' | 'CC BY-NC-SA 4.0'; commercialUse: string;
  /** 접미어 없는 조 표기("C")의 해석 */
  bareKey: 'major' | 'unspecified';
  expertRoman: boolean; sections?: 'billboard-raw' | 'segment_open';
  /** 곡별 화음 데이터(DB C)를 앱에 싣는가 */
  shipChords: boolean; include: boolean; caveats: string[]; citation: string;
}

const NC = '비상업적 이용만 허용(CC BY-NC-SA 4.0). 기본 빌드에서 제외.';
const BY = '출처 표시 조건으로 상업적 이용 가능(CC BY 4.0, ChoCo 재배포 기준). 원곡 자체의 저작권은 별개.';

export const PARTS: PartDef[] = [
  { id: 'billboard', name: 'McGill Billboard', collection: '미국 Billboard Hot 100(1958–1991) 무작위 표본의 전문가 코드 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: false, sections: 'billboard-raw', shipChords: true, include: true,
    caveats: ['조 정보는 으뜸음(tonic)만 있고 장·단조 구분이 없다. 장·단은 이론 엔진이 추정했다(keyModeSource=estimated).', '원 배포처(DDMAL)의 라이선스 문서를 직접 확인하지 못했다. mirdata 문서는 CC0로, ChoCo는 CC BY 4.0으로 재배포한다.'],
    citation: 'Burgoyne, Wild, Fujinaga (2011) An expert ground truth set for audio chord recognition and music analysis. ISMIR, pp. 633–638.' },
  { id: 'isophonics', name: 'Isophonics', collection: 'Beatles, Queen, Carole King, Zweieck 등의 전문가 코드·구조 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, sections: 'segment_open', shipChords: true, include: true,
    caveats: ['접미어 없는 조는 장조로 읽었다(같은 데이터셋에서 단조는 ":minor"로 표기되므로).'], citation: 'Mauch, Cannam, Davies, Dixon, Harte, Kolozali, Tidhar, Sandler (2009) OMRAS2 metadata project 2009. ISMIR.' },
  { id: 'rwc-pop', name: 'RWC Popular Music', collection: '연구용으로 새로 제작한 일본 대중음악 스타일 100곡(실제 상업 J-POP·애니송 아님)', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: false, shipChords: true, include: true,
    caveats: ['조 주석이 없어 조는 전부 이론 엔진이 추정했다.', '일본어 가사·J-POP 스타일이지만 연구용 제작곡이므로 J-POP·애니송 통계로 일반화하면 안 된다.'], citation: 'Goto, Hashiguchi, Nishimura, Oka (2002) RWC Music Database: Popular, Classical and Jazz Music Databases. ISMIR, pp. 287–288.' },
  { id: 'uspop2002', name: 'USPop2002', collection: '미국 대중음악 일부 곡의 코드 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: false, shipChords: true, include: true, caveats: ['조 주석이 없어 엔진이 추정했다.'], citation: 'Berenzweig, Logan, Ellis, Whitman (2004) A large-scale evaluation of acoustic and subjective music-similarity measures. Computer Music Journal, pp. 63–76.' },
  { id: 'robbie-williams', name: 'Robbie Williams', collection: 'Robbie Williams 곡의 코드·조 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: false, shipChords: true, include: true, caveats: ['선법(mix, dor, lyd) 조 표기가 있다. 로마 숫자 분석은 mix·lyd는 장조, dor·phr는 단조를 기준으로 했다.'], citation: 'Di Giorgi, Zanoni, Sarti, Tubaro (2013) Automatic chord recognition based on the probabilistic modeling of diatonic modal harmony. nDS’13, pp. 1–6.' },
  { id: 'rock-corpus', name: 'Rolling Stone Rock Corpus', collection: 'Rolling Stone "500 Greatest Songs" 중 200곡의 전문가 로마 숫자 분석(de Clercq & Temperley)', timeUnit: 'beat', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: true, shipChords: true, include: true, caveats: ['전문가 로마 숫자가 원본이며 앱 표기와 함께 보존했다.', '원본 ChoCo jams의 조는 으뜸음만 있다(변환본 key_mode에는 :major가 붙어 있으나 원 분석에 장단 표기가 없으므로 장·단은 엔진이 추정했다).'], citation: 'de Clercq & Temperley (2011) A corpus analysis of rock harmony. Popular Music 30(1).' },
  { id: 'when-in-rome', name: 'When in Rome', collection: '클래식(주로 18–19세기) 전문가 로마 숫자 분석 모음', timeUnit: 'beat', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: true, shipChords: true, include: true, caveats: ['국소 조가 로마 숫자마다 붙어 있어 전조 정보가 가장 풍부하다.'], citation: 'Micchi, Gotham, Giraud (2020) Not all roads lead to Rome: pitch representation and model architecture for automatic harmonic analysis. TISMIR 3(1), 42–54.' },
  { id: 'weimar', name: 'Weimar Jazz Database', collection: '재즈 즉흥연주 녹음의 코드 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, shipChords: true, include: true, caveats: [], citation: 'Pfleiderer, Frieler, Abeßer, Zaddach, Burkhart (eds.) (2017) Inside the Jazzomat. Schott Campus.' },
  { id: 'jazz-corpus', name: 'Jazz Corpus (Granroth-Wilding)', collection: '재즈 스탠더드 코드 시퀀스', timeUnit: 'beat', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, shipChords: true, include: true, caveats: [], citation: 'Granroth-Wilding, Steedman (2014) A robust parser-interpreter for jazz chord sequences. JNMR 43(4), 355–374.' },
  { id: 'nottingham', name: 'Nottingham Folk', collection: '영국·아일랜드 민요 ABC 악보의 코드', timeUnit: 'beat', annotation: 'expert', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, shipChords: true, include: true, caveats: [], citation: 'Nottingham database, https://ifdo.ca/~seymour/nottingham/nottingham.html' },
  { id: 'real-book', name: 'Real Book (iReal 계열)', collection: '재즈 리얼북 곡의 코드(ChoCo 표기상 크라우드소싱 출처 포함)', timeUnit: 'beat', annotation: 'crowdsource', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, shipChords: false, include: true, caveats: ['크라우드소싱 자료라 곡별 데이터는 앱에 싣지 않고 집계 통계에만 쓴다.'], citation: 'Mauch, Dixon, Harte et al. (2007) Discovering chord idioms through Beatles and Real Book songs.' },
  { id: 'biab-internet-corpus', name: 'Band-in-a-Box Internet Corpus', collection: '인터넷에서 모은 Band-in-a-Box 파일의 코드', timeUnit: 'beat', annotation: 'crowdsource', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'unspecified', expertRoman: false, shipChords: false, include: true, caveats: ['인터넷 수집 크라우드소싱 자료. 곡별 데이터는 싣지 않고 집계에만 쓴다. 조는 으뜸음만 있다.'], citation: 'De Haas, Robine, Hanna, Veltkamp, Wiering (2010) Comparing approaches to the similarity of musical chord sequences. CMMR, pp. 242–258.' },
  { id: 'wikifonia', name: 'Wikifonia', collection: '사용자가 올린 리드시트(MusicXML) 모음', timeUnit: 'beat', annotation: 'crowdsource', license: 'CC BY 4.0', commercialUse: BY, bareKey: 'major', expertRoman: false, shipChords: false, include: true, caveats: ['Wikifonia는 운영이 종료된 프로젝트다(ChoCo README). 원곡 저작권 관계를 확인하지 못했으므로 곡별 데이터는 싣지 않고 집계 통계에만 쓴다.'], citation: 'https://en.wikipedia.org/wiki/Wikifonia (ChoCo README 표기)' },
  { id: 'chordify', name: 'Chordify Annotator Subjectivity', collection: '여러 주석자의 코드 주석 50곡', timeUnit: 'sec', annotation: 'expert', license: 'CC BY-NC-SA 4.0', commercialUse: NC, bareKey: 'unspecified', expertRoman: false, shipChords: false, include: false, caveats: ['비상업 라이선스라 기본 빌드에서 제외(--include-nc로 포함).'], citation: 'Koops, de Haas, Burgoyne, Bransen, Kent-Muller, Volk (2019) Annotator subjectivity in harmony annotations of popular music. JNMR 48(3), 232–252.' },
  { id: 'jaah', name: 'JAAH', collection: '재즈 녹음 코드·구조 주석', timeUnit: 'sec', annotation: 'expert', license: 'CC BY-NC-SA 4.0', commercialUse: NC, bareKey: 'major', expertRoman: false, shipChords: false, include: false, caveats: ['비상업 라이선스라 기본 빌드에서 제외.'], citation: 'Eremenko, Demirel, Bozkurt, Serra (2018) JAAH: Audio-aligned jazz harmony dataset. Zenodo.' },
  { id: 'mozart-piano-sonatas', name: 'Mozart Piano Sonatas', collection: '모차르트 피아노 소나타 로마 숫자 분석', timeUnit: 'beat', annotation: 'expert', license: 'CC BY-NC-SA 4.0', commercialUse: NC, bareKey: 'major', expertRoman: true, shipChords: false, include: false, caveats: ['비상업 라이선스라 기본 빌드에서 제외.'], citation: 'Hentschel, Neuwirth, Rohrmeier (2021) The annotated Mozart sonatas: score, harmony, and cadence. TISMIR 4(1).' },
];

export const NOT_PROCESSED = [
  { id: 'ireal-pro', name: 'iReal Pro (ChoCo)', reason: '다른 디렉터리 구조(forum/playlists)라 이번 파이프라인에서 처리하지 않았다.' },
  { id: 'schubert-winterreise', name: 'Schubert Winterreise', reason: '오디오/악보 이중 구조라 이번 파이프라인에서 처리하지 않았다.' },
];

/** 조사했지만 데이터베이스에 넣지 않은 자료 */
export const EXTERNAL_SOURCES = [
  { id: 'choco', name: 'ChoCo: Chord Corpus v1.0.0', url: 'https://zenodo.org/records/7706751', status: '사용함', format: 'JAMS(JSON). Harte 표기로 통일한 chord_harte와 원본 표기 네임스페이스를 함께 제공', license: 'CC BY 4.0(일부 하위 데이터셋 CC BY-NC-SA 4.0)', commercial: '하위 데이터셋별로 다름(위 표 참고)',
    note: '18개 하위 데이터셋 통합. 다운로드 파일 md5를 Zenodo 값과 대조했다. 논문: de Berardinis et al. (2023) Scientific Data 10:641.' },
  { id: 'billboard-orig', name: 'McGill Billboard (원 배포)', url: 'https://ddmal.music.mcgill.ca/research/The_McGill_Billboard_Project_(Chord_Analysis_Dataset)/', status: 'ChoCo 안의 사본과 원 텍스트(salami_chords.txt)를 사용', format: '텍스트(구간·마디·Harte 코드)', license: '원 배포처 페이지를 열지 못해 직접 확인 못함(mirdata 문서상 CC0)', commercial: '확인 필요', note: '섹션 라벨(verse, chorus 등)은 원 텍스트에서 추출했다.' },
  { id: 'hooktheory', name: 'Hooktheory TheoryTab / API', url: 'https://www.hooktheory.com/api/trends/docs', status: '사용하지 않음', format: 'JSON API(OAuth 토큰 필요)', license: '이용약관상 스크래핑·대량 다운로드·텍스트/데이터 마이닝·재배포 금지(서면 허가 필요)', commercial: '불가(개인 용도 API)',
    note: '일본 애니송·게임 곡이 많이 있을 가능성이 있으나, 약관상 앱 데이터베이스에 넣을 수 없다. 사용자가 자기 계정으로 개인적으로 조회하는 기능도 약관 검토 없이 만들지 않았다.' },
  { id: 'uehara2016', name: 'Uehara, Itoh, Takatsuka (2016) Japanese Pop Music Visualization Focused on Chord Progression Patterns', url: 'https://www.art-science.org/journal/v15n4/v15n4pp177/artsci-v15n4pp177.pdf', status: '사용하지 않음(데이터 비공개)', format: '논문(芸術科学会論文誌 15(4) 177–184)', license: '데이터셋 공개를 확인하지 못함', commercial: '-',
    note: 'J-POP 아티스트 20명, 대표 진행 9종을 다룬다고 초록에 나온다. 곡 수·코드 출처·9개 진행 목록은 본문 전체를 검증하지 못해 앱에 숫자로 옮기지 않았다.' },
];
