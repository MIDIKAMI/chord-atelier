// 조 상대적 패턴 비교용 도구 (코퍼스 파이프라인과 앱이 함께 쓴다)
import type { Chord } from '../harmony/chord';
import { romanNumeral } from '../harmony/roman';
import type { Key } from '../theory/key';

/** 근음 도수 + 장단(대/소문자)만 남긴 로마 숫자. 7화음·전위·텐션은 무시한다. */
export const romanCore = (k: Key, c: Chord) => (romanNumeral(k, { ...c, bass: undefined }, { figures: false }).match(/^[♭♯]*[ivIV]+/)?.[0] ?? '?');

/** 이름 있는 진행 (장조 기준 / 단조 기준). 검색 시 조의 장단이 맞는 곡에서만 센다. */
export const NAMED_PATTERNS: { id: string; ko: string; mode: 'major' | 'minor'; seq: string[] }[] = [
  { id: 'oudou', ko: '王道進行 (IV–V–iii–vi)', mode: 'major', seq: ['IV', 'V', 'iii', 'vi'] },
  { id: 'komuro', ko: '小室進行 (vi–IV–V–I)', mode: 'major', seq: ['vi', 'IV', 'V', 'I'] },
  { id: 'canon', ko: 'カノン進行 앞부분 (I–V–vi–iii)', mode: 'major', seq: ['I', 'V', 'vi', 'iii'] },
  { id: 'axis', ko: 'I–V–vi–IV', mode: 'major', seq: ['I', 'V', 'vi', 'IV'] },
  { id: 'fifties', ko: 'I–vi–IV–V', mode: 'major', seq: ['I', 'vi', 'IV', 'V'] },
  { id: 'marusa', ko: '丸サ 골격 (IV–III–vi)', mode: 'major', seq: ['IV', 'III', 'vi'] },
  { id: 'twofive', ko: 'ii–V–I', mode: 'major', seq: ['ii', 'V', 'I'] },
  { id: 'aeolianCad', ko: '♭VI–♭VII–I', mode: 'major', seq: ['♭VI', '♭VII', 'I'] },
  { id: 'mixo', ko: 'I–♭VII–IV', mode: 'major', seq: ['I', '♭VII', 'IV'] },
  { id: 'minorLoop', ko: 'i–VI–VII (단조)', mode: 'minor', seq: ['i', 'VI', 'VII'] },
  { id: 'andalusian', ko: '안달루시아 종지 i–VII–VI–V (단조)', mode: 'minor', seq: ['i', 'VII', 'VI', 'V'] },
];

export function findSeq(cores: string[], seq: string[]): number {
  for (let i = 0; i + seq.length <= cores.length; i++) if (seq.every((p, j) => cores[i + j] === p)) return i;
  return -1;
}
