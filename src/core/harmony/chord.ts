// 화음 품질 정의, 코드 기호 읽기/쓰기, 구성음 계산.
import { type Note, noteName, parseNotePrefix, pc, sameNote, mod, accidentalStyle } from '../theory/pitch';
import { iv, transpose, between, type Interval, ivName, simpleNum } from '../theory/interval';

export type Family = 'triad' | 'seventh' | 'sixth' | 'sus' | 'add' | 'extended' | 'altered' | 'power';

export interface QualityDef {
  id: string;
  symbol: string; // 표기에 쓰는 기본 기호
  aliases: string[]; // 파서가 받아들이는 다른 표기
  intervals: string[];
  ko: string;
  family: Family;
  /** 실제 연주에서 흔히 빼는 음 (도수 번호) */
  omittable?: number[];
  romanCase: 'upper' | 'lower';
  romanSuffix: string; // 로마 숫자 뒤에 붙일 기호
  character: string; // 음향적 특징
  usage: string; // 주요 쓰임
  harte?: string; // Harte 표기의 shorthand
}

export const QUALITIES: QualityDef[] = [
  { id: 'maj', symbol: '', aliases: ['M', 'maj', 'major', 'Δ3'], intervals: ['P1', 'M3', 'P5'], ko: '장3화음', family: 'triad', romanCase: 'upper', romanSuffix: '', harte: 'maj', character: '밝고 안정적. 근음 위 장3도와 완전5도.', usage: '조성의 I, IV, V. 거의 모든 장르의 기본 화음.' },
  { id: 'min', symbol: 'm', aliases: ['min', '-', 'mi'], intervals: ['P1', 'm3', 'P5'], ko: '단3화음', family: 'triad', romanCase: 'lower', romanSuffix: '', harte: 'min', character: '어둡거나 차분한 색. 장3화음과 3음만 반음 다르다.', usage: '장조의 ii, iii, vi와 단조의 i, iv.' },
  { id: 'dim', symbol: 'dim', aliases: ['°', 'o', 'dim'], intervals: ['P1', 'm3', 'd5'], ko: '감3화음', family: 'triad', romanCase: 'lower', romanSuffix: '°', harte: 'dim', character: '근음과 5음이 감5도(트라이톤)라 불안정하다.', usage: '장조 vii°, 단조 ii°. 이끎음 화음으로 도미넌트 기능.' },
  { id: 'aug', symbol: 'aug', aliases: ['+', 'aug', '#5'], intervals: ['P1', 'M3', 'A5'], ko: '증3화음', family: 'triad', romanCase: 'upper', romanSuffix: '+', harte: 'aug', character: '장3도 두 개를 쌓아 옥타브를 셋으로 나눈 대칭 화음. 떠 있는 느낌.', usage: 'V+로 I에 끌어당기거나, 크로매틱 상행 라인(I–I+–I6–I7).' },
  { id: 'sus2', symbol: 'sus2', aliases: ['sus2'], intervals: ['P1', 'M2', 'P5'], ko: '서스2', family: 'sus', romanCase: 'upper', romanSuffix: 'sus2', harte: 'sus2', character: '3음 대신 2음. 장단이 정해지지 않은 맑고 열린 소리.', usage: '팝, 록 반주, 신스 패드. 3음으로 해결하지 않고 그대로 쓰는 일이 많다.' },
  { id: 'sus4', symbol: 'sus4', aliases: ['sus4', 'sus'], intervals: ['P1', 'P4', 'P5'], ko: '서스4', family: 'sus', romanCase: 'upper', romanSuffix: 'sus4', harte: 'sus4', character: '3음 자리에 4음이 걸려 해결을 기다리는 느낌.', usage: 'Vsus4–V, 종지 직전. 해결하지 않는 색채용으로도 쓴다.' },
  { id: '5', symbol: '5', aliases: ['5', 'power'], intervals: ['P1', 'P5'], ko: '파워 코드', family: 'power', romanCase: 'upper', romanSuffix: '5', character: '3음이 없어 장단이 없다. 디스토션 기타에서 탁해지지 않는다.', usage: '록, 메탈, 하드코어의 기타·신스 리프.' },
  { id: '6', symbol: '6', aliases: ['6', 'M6', 'maj6'], intervals: ['P1', 'M3', 'P5', 'M6'], ko: '장6화음(부가6)', family: 'sixth', romanCase: 'upper', romanSuffix: 'add6', harte: 'maj6', character: '장3화음에 장6도를 더한 부드럽고 복고적인 색.', usage: '스윙, 올드 팝의 I6, 재즈 피아노의 토닉.' },
  { id: 'm6', symbol: 'm6', aliases: ['m6', 'min6', '-6'], intervals: ['P1', 'm3', 'P5', 'M6'], ko: '단6화음', family: 'sixth', romanCase: 'lower', romanSuffix: 'add6', harte: 'min6', character: '단3화음 + 장6도. 도리안 느낌의 어두우면서 세련된 색.', usage: '단조 토닉(im6), 서브도미넌트 마이너 ivm6.' },
  { id: '69', symbol: '6/9', aliases: ['69', '6/9', '6add9'], intervals: ['P1', 'M3', 'P5', 'M6', 'M9'], ko: '6/9', family: 'sixth', romanCase: 'upper', romanSuffix: '6/9', character: '5음음계 같은 열린 울림. 종지 화음으로 많이 쓴다.', usage: '재즈, 시티팝의 마지막 토닉.' },
  { id: 'm69', symbol: 'm6/9', aliases: ['m69', 'm6/9', '-69'], intervals: ['P1', 'm3', 'P5', 'M6', 'M9'], ko: '단6/9', family: 'sixth', romanCase: 'lower', romanSuffix: '6/9', character: '단조 토닉에 6도와 9도를 더한 신비로운 색.', usage: '단조 재즈 토닉.' },
  { id: 'maj7', symbol: 'maj7', aliases: ['maj7', 'M7', 'Δ', 'Δ7', 'ma7', 'j7'], intervals: ['P1', 'M3', 'P5', 'M7'], ko: '장7화음(메이저 세븐스)', family: 'seventh', romanCase: 'upper', romanSuffix: 'maj7', harte: 'maj7', character: '근음과 장7도가 반음 차이로 부딪혀 부드럽고 세련된 긴장을 만든다.', usage: 'Imaj7, IVmaj7. J-POP의 IVmaj7–V7–iii7–vi 진행.' },
  { id: 'm7', symbol: 'm7', aliases: ['m7', 'min7', '-7', 'mi7'], intervals: ['P1', 'm3', 'P5', 'm7'], ko: '단7화음(마이너 세븐스)', family: 'seventh', romanCase: 'lower', romanSuffix: '7', harte: 'min7', character: '단3화음보다 부드럽고 흐르는 느낌.', usage: 'ii7, iii7, vi7. 투-파이브의 ii7.' },
  { id: '7', symbol: '7', aliases: ['7', 'dom7', 'dom'], intervals: ['P1', 'M3', 'P5', 'm7'], ko: '속7화음(도미넌트 세븐스)', family: 'seventh', romanCase: 'upper', romanSuffix: '7', harte: '7', character: '3음과 7음이 트라이톤을 이루어 강하게 해결을 원한다.', usage: 'V7–I. 부속 도미넌트, 블루스의 I7, IV7.' },
  { id: 'mMaj7', symbol: 'm(maj7)', aliases: ['mMaj7', 'mM7', 'm(maj7)', 'm(M7)', 'minmaj7', '-Δ7', 'm(Δ7)', 'mmaj7'], intervals: ['P1', 'm3', 'P5', 'M7'], ko: '단장7화음(마이너 메이저 세븐스)', family: 'seventh', romanCase: 'lower', romanSuffix: '(maj7)', harte: 'minmaj7', character: '단3화음 위 장7도. 서스펜스 영화음악 같은 어두운 긴장.', usage: '단조 토닉의 클리셰(i–i(maj7)–i7–i6), 화성단음계 i.' },
  { id: 'm7b5', symbol: 'm7♭5', aliases: ['m7b5', 'm7♭5', 'ø', 'ø7', '-7b5', 'hdim7', 'hdim'], intervals: ['P1', 'm3', 'd5', 'm7'], ko: '반감7화음(하프 디미니시드)', family: 'seventh', romanCase: 'lower', romanSuffix: 'ø7', harte: 'hdim7', character: '감3화음 위 단7도. 어둡지만 감7화음보다 덜 날카롭다.', usage: '단조 iiø7–V7–i, 장조 viiø7, 부속 ii(IIø7/vi).' },
  { id: 'dim7', symbol: 'dim7', aliases: ['dim7', '°7', 'o7'], intervals: ['P1', 'm3', 'd5', 'd7'], ko: '감7화음(디미니시드 세븐스)', family: 'seventh', romanCase: 'lower', romanSuffix: '°7', harte: 'dim7', character: '단3도 네 개로 옥타브를 나눈 대칭 화음. 어느 음이 근음이든 같은 소리.', usage: 'vii°7, 부속 이끎음 화음, 경과 감화음, 전조의 다리.' },
  { id: 'augMaj7', symbol: 'maj7♯5', aliases: ['maj7#5', 'maj7♯5', '+M7', '+maj7', 'augmaj7', 'M7#5', 'M7+5'], intervals: ['P1', 'M3', 'A5', 'M7'], ko: '증장7화음', family: 'seventh', romanCase: 'upper', romanSuffix: '+maj7', character: '증3화음 위 장7도. 몽환적이고 떠 있는 색.', usage: '가락단음계 III+maj7, 몽환적인 토닉 대리.' },
  { id: 'aug7', symbol: '7♯5', aliases: ['7#5', '7♯5', '+7', 'aug7', '7+5', '7aug'], intervals: ['P1', 'M3', 'A5', 'm7'], ko: '증7화음', family: 'altered', romanCase: 'upper', romanSuffix: '+7', character: '도미넌트 7화음의 5음을 올려 해결 방향을 더 강하게.', usage: 'V+7–I, 5음이 3음으로 반음 상행.' },
  { id: '7b5', symbol: '7♭5', aliases: ['7b5', '7♭5', '7-5'], intervals: ['P1', 'M3', 'd5', 'm7'], ko: '7♭5', family: 'altered', romanCase: 'upper', romanSuffix: '7♭5', character: '트라이톤이 두 개 겹친 화음. 트라이톤 대리와 구성음 일부가 같다.', usage: '재즈 도미넌트, 프렌치 증6과 같은 음.' },
  { id: '7sus4', symbol: '7sus4', aliases: ['7sus4', '7sus'], intervals: ['P1', 'P4', 'P5', 'm7'], ko: '7sus4', family: 'sus', romanCase: 'upper', romanSuffix: '7sus4', harte: '7(4)', character: '도미넌트의 3음을 4음으로 바꿔 긴장을 미뤄 둔 소리.', usage: 'V7sus4–V7–I, 퓨전 재즈, 애니송의 프리코러스 끝.' },
  { id: '9sus4', symbol: '9sus4', aliases: ['9sus4', '9sus'], intervals: ['P1', 'P4', 'P5', 'm7', 'M9'], ko: '9sus4', family: 'sus', romanCase: 'upper', romanSuffix: '9sus4', character: 'ii7/V와 같은 울림(F/G). 부드러운 도미넌트.', usage: '시티팝, 퓨전에서 V 대신.' },
  { id: 'add9', symbol: 'add9', aliases: ['add9', 'add2', '(9)', 'add(9)'], intervals: ['P1', 'M3', 'P5', 'M9'], ko: '애드9', family: 'add', romanCase: 'upper', romanSuffix: 'add9', character: '7음 없이 9음만 더해 맑고 반짝이는 소리.', usage: 'J-POP, 애니송 피아노 반주의 기본 컬러.' },
  { id: 'madd9', symbol: 'madd9', aliases: ['madd9', 'm(add9)', 'madd2'], intervals: ['P1', 'm3', 'P5', 'M9'], ko: '마이너 애드9', family: 'add', romanCase: 'lower', romanSuffix: 'add9', character: '단3음과 9음의 장2도 충돌이 애틋한 색을 만든다.', usage: '서정적인 단조 발라드, 아트코어 피아노.' },
  { id: 'add11', symbol: 'add11', aliases: ['add11', 'add4'], intervals: ['P1', 'M3', 'P5', 'P11'], ko: '애드11', family: 'add', romanCase: 'upper', romanSuffix: 'add11', character: '3음과 11음이 단9도로 부딪히지 않게 높게 배치해야 한다.', usage: '기타 개방현 보이싱, 앰비언트.' },
  { id: 'maj9', symbol: 'maj9', aliases: ['maj9', 'M9', 'Δ9'], intervals: ['P1', 'M3', 'P5', 'M7', 'M9'], ko: '장9화음', family: 'extended', omittable: [5], romanCase: 'upper', romanSuffix: 'maj9', harte: 'maj9', character: 'maj7에 9음. 넓고 부드러운 토닉/서브도미넌트.', usage: 'Imaj9, IVmaj9. 시티팝, 네오소울.' },
  { id: 'm9', symbol: 'm9', aliases: ['m9', 'min9', '-9'], intervals: ['P1', 'm3', 'P5', 'm7', 'M9'], ko: '단9화음', family: 'extended', omittable: [5], romanCase: 'lower', romanSuffix: '9', harte: 'min9', character: '부드럽고 깊은 마이너 컬러.', usage: 'ii9, vi9, 단조 토닉.' },
  { id: '9', symbol: '9', aliases: ['9', 'dom9'], intervals: ['P1', 'M3', 'P5', 'm7', 'M9'], ko: '속9화음(도미넌트 9)', family: 'extended', omittable: [5], romanCase: 'upper', romanSuffix: '9', harte: '9', character: '도미넌트에 장9도. 펑키하고 밝은 긴장.', usage: 'V9, 블루스, 펑크.' },
  { id: '7b9', symbol: '7(♭9)', aliases: ['7b9', '7(b9)', '7♭9', '7-9'], intervals: ['P1', 'M3', 'P5', 'm7', 'm9'], ko: '7(♭9)', family: 'altered', omittable: [5], romanCase: 'upper', romanSuffix: '7(♭9)', character: '근음과 ♭9의 단9도 충돌. 단조로 해결하는 V에서 특히 자연스럽다.', usage: '단조의 V7(♭9)–i, 부속 V7(♭9)/ii, V7(♭9)/vi.' },
  { id: '7s9', symbol: '7(♯9)', aliases: ['7#9', '7(#9)', '7♯9', '7+9'], intervals: ['P1', 'M3', 'P5', 'm7', 'A9'], ko: '7(♯9)', family: 'altered', omittable: [5], romanCase: 'upper', romanSuffix: '7(♯9)', character: '장3도와 ♯9(=단3도 소리)가 동시에. 블루지하고 거친 소리.', usage: '펑크, 록, 재즈 alt 도미넌트.' },
  { id: '7s11', symbol: '7(♯11)', aliases: ['7#11', '7(#11)', '7♯11', '9#11', '9(#11)'], intervals: ['P1', 'M3', 'P5', 'm7', 'M9', 'A11'], ko: '7(♯11) 리디안 도미넌트', family: 'altered', omittable: [5, 9], romanCase: 'upper', romanSuffix: '7(♯11)', character: '리디안 도미넌트 색. 해결 의지가 약하고 떠 있는 도미넌트.', usage: '트라이톤 대리(subV7), ♭VII7, IV7.' },
  { id: '7b13', symbol: '7(♭13)', aliases: ['7b13', '7(b13)', '7♭13'], intervals: ['P1', 'M3', 'P5', 'm7', 'm13'], ko: '7(♭13)', family: 'altered', omittable: [5], romanCase: 'upper', romanSuffix: '7(♭13)', character: '♭13이 해결 화음의 3음(단조)으로 내려가는 어두운 도미넌트.', usage: '단조로 가는 V7(♭13).' },
  { id: 'maj7s11', symbol: 'maj7(♯11)', aliases: ['maj7#11', 'maj7(#11)', 'M7#11', 'maj9#11', 'Δ#11'], intervals: ['P1', 'M3', 'P5', 'M7', 'M9', 'A11'], ko: '리디안 장7(♯11)', family: 'extended', omittable: [5, 9], romanCase: 'upper', romanSuffix: 'maj7(♯11)', character: '리디안 선법의 밝고 공중에 뜬 색. 4음 대신 ♯11.', usage: 'IVmaj7(♯11), 영화·게임 음악의 경이로운 장면.' },
  { id: '11', symbol: '11', aliases: ['11', 'dom11'], intervals: ['P1', 'M3', 'P5', 'm7', 'M9', 'P11'], ko: '속11화음', family: 'extended', omittable: [3, 5], romanCase: 'upper', romanSuffix: '11', harte: '11', character: '3음과 11음이 단9도로 부딪히므로 실제로는 3음을 빼서 9sus4처럼 쓴다.', usage: 'V11(=IV/V), 가스펠, 퓨전.' },
  { id: 'maj11', symbol: 'maj11', aliases: ['maj11', 'M11'], intervals: ['P1', 'M3', 'P5', 'M7', 'M9', 'P11'], ko: '장11화음', family: 'extended', omittable: [3, 5], romanCase: 'upper', romanSuffix: 'maj11', harte: 'maj11', character: '11음이 3음과 충돌하는 어보이드 노트. 3음을 빼거나 ♯11로 바꾸는 것이 보통.', usage: '드물다. 대개 maj7(♯11)이나 sus 계열로 쓴다.' },
  { id: 'm11', symbol: 'm11', aliases: ['m11', 'min11', '-11'], intervals: ['P1', 'm3', 'P5', 'm7', 'M9', 'P11'], ko: '단11화음', family: 'extended', omittable: [5], romanCase: 'lower', romanSuffix: '11', harte: 'min11', character: '4도를 쌓은 듯한 현대적인 마이너 색. 11음이 어보이드가 아니다.', usage: 'ii11, vi11, 쿼털 보이싱, 퓨전.' },
  { id: '13', symbol: '13', aliases: ['13', 'dom13'], intervals: ['P1', 'M3', 'P5', 'm7', 'M9', 'M13'], ko: '속13화음', family: 'extended', omittable: [5, 9], romanCase: 'upper', romanSuffix: '13', harte: '13', character: '도미넌트에 13음. 11음은 3음과 부딪혀 보통 뺀다.', usage: 'V13, 재즈 빅밴드, 시티팝.' },
  { id: 'maj13', symbol: 'maj13', aliases: ['maj13', 'M13', 'Δ13'], intervals: ['P1', 'M3', 'P5', 'M7', 'M9', 'M13'], ko: '장13화음', family: 'extended', omittable: [5, 9], romanCase: 'upper', romanSuffix: 'maj13', harte: 'maj13', character: '가장 풍성한 장조 토닉 컬러.', usage: 'Imaj13, IVmaj13.' },
  { id: 'm13', symbol: 'm13', aliases: ['m13', 'min13', '-13'], intervals: ['P1', 'm3', 'P5', 'm7', 'M9', 'P11', 'M13'], ko: '단13화음', family: 'extended', omittable: [5, 11], romanCase: 'lower', romanSuffix: '13', harte: 'min13', character: '도리안 선법의 색(장6도가 13음).', usage: 'ii13, 도리안 토닉.' },
  { id: '7alt', symbol: '7alt', aliases: ['7alt', 'alt', 'alt7'], intervals: ['P1', 'M3', 'm7', 'm9', 'A9', 'm13'], ko: '얼터드 도미넌트', family: 'altered', omittable: [1], romanCase: 'upper', romanSuffix: '7alt', character: '♭9, ♯9, ♭13(때로 ♭5)을 모두 쓸 수 있는 가장 긴장된 도미넌트. 얼터드 스케일에서 나온다.', usage: '재즈의 V7alt–i, 강한 해결 직전.' },
  { id: '7b9b13', symbol: '7(♭9,♭13)', aliases: ['7b9b13', '7(b9,b13)', '7(♭9,♭13)'], intervals: ['P1', 'M3', 'P5', 'm7', 'm9', 'm13'], ko: '7(♭9,♭13)', family: 'altered', omittable: [5], romanCase: 'upper', romanSuffix: '7(♭9,♭13)', character: '프리지안 도미넌트 음계의 도미넌트. 단조 해결에 어울린다.', usage: '단조의 V7, 부속 V7/vi.' },
];

export const qualityById = (id: string): QualityDef => {
  const q = QUALITIES.find((x) => x.id === id);
  if (!q) throw new Error(`알 수 없는 화음 품질: ${id}`);
  return q;
};

export type Alteration = 'b5' | '#5' | 'b9' | '9' | '#9' | '11' | '#11' | 'b13' | '13' | 'no3' | 'no5' | 'add2' | 'add4' | 'add6';
const ALT_INTERVAL: Record<string, string> = { b9: 'm9', '9': 'M9', '#9': 'A9', '11': 'P11', '#11': 'A11', b13: 'm13', '13': 'M13', add2: 'M2', add4: 'P4', add6: 'M6' };

export interface Chord { root: Note; quality: string; alts: Alteration[]; bass?: Note }

export function chordIntervals(c: Chord): Interval[] {
  let list = qualityById(c.quality).intervals.slice();
  for (const a of c.alts) {
    if (a === 'b5') list = list.map((x) => (x === 'P5' || x === 'A5' ? 'd5' : x));
    else if (a === '#5') list = list.map((x) => (x === 'P5' || x === 'd5' ? 'A5' : x));
    else if (a === 'no3') list = list.filter((x) => simpleNum(iv(x).num) !== 3);
    else if (a === 'no5') list = list.filter((x) => simpleNum(iv(x).num) !== 5);
    else {
      const add = ALT_INTERVAL[a];
      // 같은 도수의 기존 음(예: 9 대신 ♭9)은 바꾼다
      const num = iv(add).num;
      list = list.filter((x) => iv(x).num !== num);
      list.push(add);
    }
  }
  return list.map(iv).sort((a, b) => a.semis - b.semis || a.num - b.num);
}

/** 근음부터 쌓은 구성음 (철자 포함). */
export function chordTones(c: Chord): Note[] {
  return chordIntervals(c).map((i) => transpose(c.root, i));
}

export interface ToneInfo { note: Note; interval: Interval; degree: string }
export function chordToneInfo(c: Chord): ToneInfo[] {
  return chordIntervals(c).map((i) => ({ note: transpose(c.root, i), interval: i, degree: degreeLabel(i) }));
}

export function degreeLabel(i: Interval): string {
  const name = ivName(i);
  const map: Record<string, string> = {
    P1: 'R', m2: '♭9', M2: '9', A2: '♯9', m3: '♭3', M3: '3', P4: '11', A4: '♯11', d5: '♭5', P5: '5', A5: '♯5', m6: '♭13', M6: '6', d7: '°7', m7: '♭7', M7: '7',
    m9: '♭9', M9: '9', A9: '♯9', P11: '11', A11: '♯11', m13: '♭13', M13: '13',
  };
  return map[name] ?? name;
}

export const chordPcs = (c: Chord): number[] => {
  const s = chordTones(c).map(pc);
  if (c.bass) s.push(pc(c.bass));
  return [...new Set(s)];
};

/** 베이스 음 (슬래시가 없으면 근음) */
export const bassOf = (c: Chord): Note => c.bass ?? c.root;

/** 전위 번호: 0=기본, 1=3음 베이스, 2=5음, 3=7음. 구성음이 아닌 베이스면 -1 */
export function inversionOf(c: Chord): number {
  if (!c.bass || sameNote(c.bass, c.root)) return 0;
  const tones = chordIntervals(c);
  const idx = tones.findIndex((i) => sameNote(transpose(c.root, i), c.bass!));
  if (idx < 0) return -1;
  const n = simpleNum(tones[idx].num);
  return n === 3 ? 1 : n === 5 ? 2 : n === 7 ? 3 : n === 2 ? 4 : -1;
}

/** 전위를 지정해 베이스를 바꾼다. 0=기본. */
export function withInversion(c: Chord, inv: number): Chord {
  if (inv === 0) return { ...c, bass: undefined };
  const tones = chordIntervals(c);
  const want = inv === 1 ? 3 : inv === 2 ? 5 : inv === 3 ? 7 : 9;
  const t = tones.find((i) => simpleNum(i.num) === simpleNum(want));
  if (!t) return c;
  return { ...c, bass: transpose(c.root, t) };
}

// ---------- 기호 ----------

export function chordSymbol(c: Chord, opts: { ascii?: boolean } = {}): string {
  if (opts.ascii === undefined && accidentalStyle() === 'ascii') opts = { ascii: true };
  const q = qualityById(c.quality);
  let s = noteName(c.root, opts.ascii ? 'ascii' : 'unicode') + q.symbol;
  const alts = c.alts.filter((a) => !a.startsWith('no')).map((a) => a.replace('b', '♭').replace('#', '♯'));
  const nos = c.alts.filter((a) => a.startsWith('no'));
  if (alts.length) s += `(${alts.join(',')})`;
  if (nos.length) s += `(${nos.join(',')})`;
  if (c.bass && !sameNote(c.bass, c.root)) s += '/' + noteName(c.bass, opts.ascii ? 'ascii' : 'unicode');
  if (opts.ascii) s = s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/Δ/g, 'maj');
  return s;
}

// 가장 긴 별칭부터 맞춰 본다
const ALIAS_TABLE: [string, string][] = QUALITIES.flatMap((q) => [[q.symbol, q.id] as [string, string], ...q.aliases.map((a) => [a, q.id] as [string, string])])
  .filter(([a]) => a !== '' || true)
  .sort((a, b) => b[0].length - a[0].length);

const ALT_TOKEN = /^(?:\(|,|\s)*(b5|#5|♭5|♯5|-5|\+5|b9|#9|♭9|♯9|9|11|#11|♯11|b13|♭13|13|no3|no5|omit3|omit5|add2|add4|add6|add9|add11|add13)(?:\)|,|\s)*/;

/** 코드 기호를 읽는다. 예: "C", "F#m7b5", "Bbmaj7(#11)", "G7(b9,b13)/F", "Dsus4", "Ebadd9", "N.C."은 null */
export function parseChord(input: string): Chord {
  const s0 = input.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, '');
  if (!s0) throw new Error('빈 코드 기호');
  // 슬래시 베이스 분리 (6/9는 예외)
  let main = s0;
  let bassStr: string | undefined;
  const slash = s0.lastIndexOf('/');
  if (slash > 0) {
    const after = s0.slice(slash + 1);
    if (/^[A-Ga-g](#|b|x)*$/.test(after)) {
      main = s0.slice(0, slash);
      bassStr = after;
    }
  }
  const rootP = parseNotePrefix(main);
  if (!rootP) throw new Error(`근음을 읽을 수 없습니다: ${input}`);
  let rest = main.slice(rootP.length);
  let quality = 'maj';
  // 품질 맞추기
  let matched = false;
  for (const [alias, id] of ALIAS_TABLE) {
    if (alias === '') continue;
    if (rest.startsWith(alias)) {
      // 'm'이 'maj'의 일부로 잘못 잡히지 않도록 가장 긴 것부터 비교 중
      quality = id;
      rest = rest.slice(alias.length);
      matched = true;
      break;
    }
  }
  if (!matched) quality = 'maj';
  const alts: Alteration[] = [];
  while (rest.length) {
    const m = ALT_TOKEN.exec(rest);
    if (!m || m[0].length === 0) throw new Error(`코드 기호의 일부를 해석할 수 없습니다: "${rest}" (${input})`);
    let tok = m[1].replace('♭', 'b').replace('♯', '#').replace('-5', 'b5').replace('+5', '#5').replace('omit', 'no');
    if (tok === 'add9') tok = '9';
    if (tok === 'add11') tok = '11';
    if (tok === 'add13') tok = '13';
    alts.push(tok as Alteration);
    rest = rest.slice(m[0].length);
  }
  // triad + 9 → add9 품질로 정리
  let q = quality;
  let a = alts;
  if (q === 'maj' && a.length === 1 && a[0] === '9') { q = 'add9'; a = []; }
  if (q === 'min' && a.length === 1 && a[0] === '9') { q = 'madd9'; a = []; }
  const chord: Chord = { root: rootP.note, quality: q, alts: a };
  if (bassStr) {
    const b = parseNotePrefix(bassStr)!.note;
    if (!sameNote(b, rootP.note)) chord.bass = b;
  }
  return chord;
}

export const tryParseChord = (s: string): Chord | null => {
  try { return parseChord(s); } catch { return null; }
};

export const chordEq = (a: Chord, b: Chord) =>
  sameNote(a.root, b.root) && a.quality === b.quality && a.alts.join() === b.alts.join() && !!a.bass === !!b.bass && (!a.bass || sameNote(a.bass, b.bass!));

/** 화음 전체를 음정만큼 이조 */
export function transposeChord(c: Chord, i: Interval, dir: 1 | -1 = 1): Chord {
  return { ...c, root: transpose(c.root, i, dir), bass: c.bass ? transpose(c.bass, i, dir) : undefined };
}

export const isDominantQuality = (q: string) => ['7', '9', '13', '7b9', '7s9', '7s11', '7b13', '7alt', '7b9b13', 'aug7', '7b5', '7sus4', '9sus4', '11'].includes(q);
export const hasMajorThird = (c: Chord) => chordIntervals(c).some((i) => i.num === 3 && i.semis === 4);
export const hasMinorThird = (c: Chord) => chordIntervals(c).some((i) => i.num === 3 && i.semis === 3);
export const hasMinorSeventh = (c: Chord) => chordIntervals(c).some((i) => i.num === 7 && i.semis === 10);

/** 화음의 기본 3화음 뼈대 (기능 분석용) */
export function triadKind(c: Chord): 'maj' | 'min' | 'dim' | 'aug' | 'sus' | 'power' {
  const ivs = chordIntervals(c);
  const has = (n: number, s: number) => ivs.some((i) => i.num === n && i.semis === s);
  const third = has(3, 4) ? 4 : has(3, 3) ? 3 : 0;
  const fifth = has(5, 7) ? 7 : has(5, 6) ? 6 : has(5, 8) ? 8 : 7;
  if (!third) return ivs.length <= 2 ? 'power' : 'sus';
  if (third === 4) return fifth === 8 ? 'aug' : 'maj';
  return fifth === 6 ? 'dim' : 'min';
}

export function rootInterval(a: Chord, b: Chord): Interval {
  return between(a.root, b.root);
}

/** pitch class 기준 근음 이동 (반음, 0..11) */
export const rootMotion = (a: Chord, b: Chord) => mod(pc(b.root) - pc(a.root), 12);

/** 이전 버전 호환: 품질 별칭으로 코드를 만든다 */
export const mkChord = (root: Note, quality = 'maj', alts: Alteration[] = [], bass?: Note): Chord => ({ root, quality, alts, bass });
