// 음계와 선법. 음정 목록으로 정의해서 어떤 으뜸음에서도 철자가 정확하다.
import { type Note } from './pitch';
import { iv, transpose, type Interval } from './interval';

export interface ScaleDef { id: string; name: string; ko: string; intervals: string[]; note?: string }

export const SCALES: ScaleDef[] = [
  { id: 'major', name: 'Major (Ionian)', ko: '장음계(이오니안)', intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'] },
  { id: 'naturalMinor', name: 'Natural minor (Aeolian)', ko: '자연단음계(에올리안)', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'] },
  { id: 'harmonicMinor', name: 'Harmonic minor', ko: '화성단음계', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'M7'], note: '7음을 올려 이끎음을 만든다. 6음과 7음 사이가 증2도.' },
  { id: 'melodicMinor', name: 'Melodic minor (ascending)', ko: '가락단음계(상행)', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'M7'], note: '상행에서 6음과 7음을 올린다. 클래식 관습에서 하행은 자연단음계와 같다.' },
  { id: 'dorian', name: 'Dorian', ko: '도리안', intervals: ['P1', 'M2', 'm3', 'P4', 'P5', 'M6', 'm7'] },
  { id: 'phrygian', name: 'Phrygian', ko: '프리지안', intervals: ['P1', 'm2', 'm3', 'P4', 'P5', 'm6', 'm7'] },
  { id: 'lydian', name: 'Lydian', ko: '리디안', intervals: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'M7'] },
  { id: 'mixolydian', name: 'Mixolydian', ko: '믹솔리디안', intervals: ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'm7'] },
  { id: 'locrian', name: 'Locrian', ko: '로크리안', intervals: ['P1', 'm2', 'm3', 'P4', 'd5', 'm6', 'm7'] },
  { id: 'majorPentatonic', name: 'Major pentatonic', ko: '장조 5음음계', intervals: ['P1', 'M2', 'M3', 'P5', 'M6'] },
  { id: 'minorPentatonic', name: 'Minor pentatonic', ko: '단조 5음음계', intervals: ['P1', 'm3', 'P4', 'P5', 'm7'] },
  { id: 'yonaNuki', name: 'Yonanuki major', ko: '요나누키 장음계', intervals: ['P1', 'M2', 'M3', 'P5', 'M6'], note: '4음과 7음을 뺀 일본식 명칭의 장조 5음음계. 구성은 장조 5음음계와 같다.' },
  { id: 'wholeTone', name: 'Whole tone', ko: '온음음계', intervals: ['P1', 'M2', 'M3', 'A4', 'A5', 'A6'] },
  { id: 'dimHW', name: 'Diminished (half-whole)', ko: '디미니시드(반-온)', intervals: ['P1', 'm2', 'A2', 'M3', 'A4', 'P5', 'M6', 'm7'], note: '도미넌트 7화음 위에서 ♭9, ♯9, ♯11, 13을 제공한다.' },
  { id: 'altered', name: 'Altered (super locrian)', ko: '얼터드', intervals: ['P1', 'm2', 'A2', 'M3', 'd5', 'm6', 'm7'], note: '가락단음계 7번째 음에서 시작. alt 도미넌트용.' },
  { id: 'lydianDominant', name: 'Lydian dominant', ko: '리디안 도미넌트', intervals: ['P1', 'M2', 'M3', 'A4', 'P5', 'M6', 'm7'], note: '트라이톤 대리 화음, ♭VII7 위에서 자주 쓴다.' },
  { id: 'phrygianDominant', name: 'Phrygian dominant', ko: '프리지안 도미넌트', intervals: ['P1', 'm2', 'M3', 'P4', 'P5', 'm6', 'm7'], note: '화성단음계 5번째 음에서 시작. 단조의 V7 위.' },
];

export const scaleById = (id: string) => {
  const s = SCALES.find((x) => x.id === id);
  if (!s) throw new Error(`알 수 없는 음계: ${id}`);
  return s;
};

export function scaleIntervals(id: string): Interval[] {
  return scaleById(id).intervals.map(iv);
}

export function scaleNotes(tonic: Note, id: string): Note[] {
  return scaleIntervals(id).map((i) => transpose(tonic, i));
}

export const DEGREE_NAMES_KO = ['으뜸음', '윗으뜸음', '가온음', '버금딸림음', '딸림음', '버금가온음', '이끎음'];
export const DEGREE_NAMES_EN = ['Tonic', 'Supertonic', 'Mediant', 'Subdominant', 'Dominant', 'Submediant', 'Leading tone'];
