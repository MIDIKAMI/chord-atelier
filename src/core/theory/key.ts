// 조성: 조표, 5도권, 관계조·병행조, 다이아토닉 음과 pitch class의 문맥 철자.
import { type Note, type Letter, LETTER_PC, mod, pc, noteName, parseNote, sameNote } from './pitch';
import { iv, transpose } from './interval';
import { scaleNotes } from './scale';

export type Mode = 'major' | 'minor';
export interface Key { tonic: Note; mode: Mode }

export const key = (tonic: string | Note, mode: Mode = 'major'): Key => ({ tonic: typeof tonic === 'string' ? parseNote(tonic) : tonic, mode });

export function keyName(k: Key, lang: 'ko' | 'en' = 'ko'): string {
  const t = noteName(k.tonic);
  if (lang === 'en') return `${t} ${k.mode}`;
  return `${t} ${k.mode === 'major' ? '장조' : '단조'}`;
}
export const keyShort = (k: Key) => (k.mode === 'major' ? noteName(k.tonic) : noteName(k.tonic) + 'm');

export const sameKey = (a: Key, b: Key) => a.mode === b.mode && sameNote(a.tonic, b.tonic);

/** 조표의 올림(+)/내림(−) 개수. 장조 C=0, G=1, F=−1. 단조는 관계 장조와 같다. */
export function signature(k: Key): number {
  const major = k.mode === 'major' ? k.tonic : transpose(k.tonic, iv('m3'));
  // 5도권 위치: letter와 acc로 계산. F=-1, C=0, G=1, D=2, A=3, E=4, B=5
  const base = [0, 2, 4, -1, 1, 3, 5][major.letter];
  return base + 7 * major.acc;
}

/** 조표에 붙는 임시표 목록 (예: D장조 → F♯, C♯) */
export function signatureNotes(k: Key): Note[] {
  const n = signature(k);
  const sharps: Letter[] = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
  const flats: Letter[] = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
  if (n >= 0) return Array.from({ length: n }, (_, i) => ({ letter: sharps[i % 7], acc: 1 + Math.floor(i / 7) }));
  return Array.from({ length: -n }, (_, i) => ({ letter: flats[i % 7], acc: -1 - Math.floor(i / 7) }));
}

export function relative(k: Key): Key {
  return k.mode === 'major' ? { tonic: transpose(k.tonic, iv('m3'), -1), mode: 'minor' } : { tonic: transpose(k.tonic, iv('m3')), mode: 'major' };
}
export const parallel = (k: Key): Key => ({ tonic: k.tonic, mode: k.mode === 'major' ? 'minor' : 'major' });
export const dominantKey = (k: Key): Key => ({ tonic: transpose(k.tonic, iv('P5')), mode: k.mode });
export const subdominantKey = (k: Key): Key => ({ tonic: transpose(k.tonic, iv('P4')), mode: k.mode });

/** 조의 기본 음계(단조는 자연단음계) */
export function keyScale(k: Key): Note[] {
  return scaleNotes(k.tonic, k.mode === 'major' ? 'major' : 'naturalMinor');
}

/** 화성 분석에서 '다이아토닉'으로 볼 pitch class. 단조는 화성·가락단음계의 올린 6, 7음을 포함한다. */
export function diatonicPcs(k: Key): Set<number> {
  const s = new Set(keyScale(k).map(pc));
  if (k.mode === 'minor') {
    s.add(mod(pc(k.tonic) + 9, 12));
    s.add(mod(pc(k.tonic) + 11, 12));
  }
  return s;
}

/** 이 조에서 pitch class를 어떻게 쓸지. 다이아토닉 음이면 그 철자, 아니면 반음계 관습을 따른다. */
export function spellPc(k: Key, p: number, hint?: 'sharp' | 'flat'): Note {
  p = mod(p, 12);
  const scale = keyScale(k);
  const hit = scale.find((n) => pc(n) === p);
  if (hit) return { ...hit };
  if (k.mode === 'minor') {
    // 올린 6음, 7음
    const r6 = transpose(scale[5], iv('A1'));
    const r7 = transpose(scale[6], iv('A1'));
    if (pc(r7) === p) return r7;
    if (pc(r6) === p) return r6;
  }
  const rel = mod(p - pc(k.tonic), 12);
  // 장조 기준 반음계 철자 관습: ♭2, ♭3, ♯4, ♭6, ♭7 (♯4는 V/V의 3음, 리디안)
  const majorPref: Record<number, [number, number]> = { 1: [2, -1], 3: [3, -1], 6: [4, 1], 8: [6, -1], 10: [7, -1] };
  // 단조: ♭2(나폴리), ♮3(피카르디), ♯4, ♮6, ♮7은 위에서 처리
  const minorPref: Record<number, [number, number]> = { 1: [2, -1], 4: [3, 1], 6: [4, 1] };
  let rule = (k.mode === 'major' ? majorPref : minorPref)[rel];
  if (hint) {
    // 힌트가 있으면 아래/위 글자를 선택
    const up = scale.find((n) => mod(pc(n) + 1, 12) === p);
    const down = scale.find((n) => mod(pc(n) - 1, 12) === p);
    if (hint === 'sharp' && up) return { letter: up.letter, acc: up.acc + 1 };
    if (hint === 'flat' && down) return { letter: down.letter, acc: down.acc - 1 };
  }
  if (rule) {
    const deg = scale[rule[0] - 1];
    // 해당 도수의 음에서 반음 올리거나 내림
    const n = { letter: deg.letter, acc: deg.acc + (mod(p - pc(deg), 12) === 1 ? 1 : mod(p - pc(deg), 12) === 11 ? -1 : 0) };
    if (pc(n) === p) return n;
  }
  // 마지막 수단: 조표 방향
  const flatSide = signature(k) < 0;
  const cand = scale.find((n) => mod(pc(n) + (flatSide ? -1 : 1), 12) === p);
  if (cand) return { letter: cand.letter, acc: cand.acc + (flatSide ? -1 : 1) };
  const other = scale.find((n) => mod(pc(n) + (flatSide ? 1 : -1), 12) === p)!;
  return { letter: other.letter, acc: other.acc + (flatSide ? 1 : -1) };
}

/** 5도권 순서의 장조 으뜸음 (C부터 시계 방향, 이명동음은 흔한 쪽) */
export const CIRCLE_MAJOR = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'].map(parseNote);
export const CIRCLE_MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D'].map(parseNote);

/** 실제 쓰이는 조 목록 (조표 7개 이내) */
export const ALL_MAJOR_TONICS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb'].map(parseNote);
export const ALL_MINOR_TONICS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#', 'D', 'G', 'C', 'F', 'Bb', 'Eb', 'Ab'].map(parseNote);
/** 선택 메뉴에 보여 줄 12개 */
export const PICK_MAJOR = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const PICK_MINOR = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

export function keyFromPc(p: number, mode: Mode): Key {
  const list = mode === 'major' ? PICK_MAJOR : PICK_MINOR;
  const t = list.map(parseNote).find((n) => pc(n) === mod(p, 12))!;
  return { tonic: t, mode };
}

export const tonicPc = (k: Key) => pc(k.tonic);
export const letterPc = (l: Letter) => LETTER_PC[l];
