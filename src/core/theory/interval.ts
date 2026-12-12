// 철자 기반 음정. C–E와 C–F♭은 반음 수는 같아도 장3도와 감4도로 다르다.
import { type Note, type Pitch, LETTER_PC, mod, pc, midiOf, type Letter } from './pitch';

export interface Interval { num: number; semis: number } // num: 1=완전1도(동음), 3=3도, 9=9도...

const PERFECT_CLASS = new Set([1, 4, 5]);
/** 장음계에서의 반음 수(장/완전 기준) */
const MAJOR_SEMIS = [0, 2, 4, 5, 7, 9, 11];

export const simpleNum = (num: number) => ((num - 1) % 7) + 1;
const baseSemis = (num: number) => MAJOR_SEMIS[simpleNum(num) - 1] + 12 * Math.floor((num - 1) / 7);

export type Quality = 'P' | 'M' | 'm' | 'A' | 'd' | 'AA' | 'dd';

export function quality(iv: Interval): Quality {
  const diff = iv.semis - baseSemis(iv.num);
  if (PERFECT_CLASS.has(simpleNum(iv.num))) {
    return ({ [-2]: 'dd', [-1]: 'd', 0: 'P', 1: 'A', 2: 'AA' } as Record<number, Quality>)[diff] ?? (diff > 0 ? 'AA' : 'dd');
  }
  return ({ [-3]: 'dd', [-2]: 'd', [-1]: 'm', 0: 'M', 1: 'A', 2: 'AA' } as Record<number, Quality>)[diff] ?? (diff > 0 ? 'AA' : 'dd');
}

/** "M3", "P5", "m7", "A4", "d5", "M9", "A11", "m13" */
export function iv(name: string): Interval {
  const m = /^(AA|dd|P|M|m|A|d)(\d+)$/.exec(name);
  if (!m) throw new Error(`음정 이름 오류: ${name}`);
  const num = Number(m[2]);
  const q = m[1];
  const perfect = PERFECT_CLASS.has(simpleNum(num));
  if (perfect && (q === 'M' || q === 'm')) throw new Error(`완전음정 계열에는 장/단이 없습니다: ${name}`);
  if (!perfect && q === 'P') throw new Error(`장/단음정 계열에는 완전이 없습니다: ${name}`);
  const b = baseSemis(num);
  const off = perfect
    ? { P: 0, A: 1, AA: 2, d: -1, dd: -2 }[q]!
    : { M: 0, m: -1, A: 1, AA: 2, d: -2, dd: -3 }[q]!;
  return { num, semis: b + off };
}

export function ivName(i: Interval): string {
  return quality(i) + i.num;
}

const Q_KO: Record<Quality, string> = { P: '완전', M: '장', m: '단', A: '증', d: '감', AA: '겹증', dd: '겹감' };
export function ivNameKo(i: Interval): string {
  if (i.num === 1 && i.semis === 0) return '완전1도';
  if (i.num === 8 && i.semis === 12) return '완전8도(옥타브)';
  return `${Q_KO[quality(i)]}${i.num}도`;
}

/** 음 a에서 위로 음 b까지의 단순 음정(옥타브 이내). */
export function between(a: Note, b: Note): Interval {
  const steps = mod(b.letter - a.letter, 7);
  const semis = mod(pc(b) - pc(a), 12);
  // 철자 차이 기준으로 반음 수를 정규화 (예: B→C♭은 감2도, 반음 0개가 아니라... 실제 0이 맞음)
  const base = MAJOR_SEMIS[steps];
  let s = semis;
  // 기준값에서 너무 멀면 옥타브 보정 (예: C→B#: steps 6, semis 0 → 12)
  while (s - base > 6) s -= 12;
  while (base - s > 6) s += 12;
  return { num: steps + 1, semis: s };
}

/** 두 음높이 사이의 복합 음정 (아래 → 위). */
export function betweenPitches(lo: Pitch, hi: Pitch): Interval {
  const loIdx = lo.octave * 7 + lo.letter;
  const hiIdx = hi.octave * 7 + hi.letter;
  return { num: hiIdx - loIdx + 1, semis: midiOf(hi) - midiOf(lo) };
}

export function transpose(n: Note, i: Interval, dir: 1 | -1 = 1): Note {
  const letter = mod(n.letter + dir * (i.num - 1), 7) as Letter;
  const target = mod(LETTER_PC[n.letter] + n.acc + dir * i.semis, 12);
  let acc = mod(target - LETTER_PC[letter], 12);
  if (acc > 6) acc -= 12;
  return { letter, acc };
}

export function transposePitch(p: Pitch, i: Interval, dir: 1 | -1 = 1): Pitch {
  const idx = p.octave * 7 + p.letter + dir * (i.num - 1);
  const letter = mod(idx, 7) as Letter;
  const octave = Math.floor(idx / 7);
  const midi = midiOf(p) + dir * i.semis;
  const acc = midi - ((octave + 1) * 12 + LETTER_PC[letter]);
  return { letter, acc, octave };
}

export function invert(i: Interval): Interval {
  if (i.num === 8) return { num: 1, semis: 12 - i.semis };
  const s = simpleNum(i.num);
  const simpleSemis = i.semis - 12 * Math.floor((i.num - 1) / 7);
  return { num: 9 - s, semis: 12 - simpleSemis };
}

export const isConsonant = (i: Interval) => {
  const q = quality(i);
  const s = simpleNum(i.num);
  if (s === 1 || s === 5) return q === 'P';
  if (s === 3 || s === 6) return q === 'M' || q === 'm';
  return false; // 4도는 베이스와의 관계에 따라 다르므로 여기서는 불협으로 본다
};
