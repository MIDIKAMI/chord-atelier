// 음이름(철자), pitch class, MIDI 사이의 변환. 모든 화성 계산의 바탕.

export type Letter = 0 | 1 | 2 | 3 | 4 | 5 | 6; // C D E F G A B
export interface Note { letter: Letter; acc: number }
export interface Pitch extends Note { octave: number }

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
export const LETTER_PC = [0, 2, 4, 5, 7, 9, 11] as const;

export const mod = (n: number, m: number) => ((n % m) + m) % m;

export function pc(n: Note): number {
  return mod(LETTER_PC[n.letter] + n.acc, 12);
}

/** 옥타브 번호는 과학적 표기(C4 = 가온 다 = MIDI 60). B#3은 C4와 같은 MIDI 60. */
export function midiOf(p: Pitch): number {
  return (p.octave + 1) * 12 + LETTER_PC[p.letter] + p.acc;
}

export function note(letter: number, acc = 0): Note {
  return { letter: mod(letter, 7) as Letter, acc };
}

export function sameNote(a: Note, b: Note) {
  return a.letter === b.letter && a.acc === b.acc;
}

/** 화면 표시용 기본 임시표 표기(설정 → 표기). 엔진 계산에는 영향이 없다. */
let defaultStyle: 'unicode' | 'ascii' = 'unicode';
export function setAccidentalStyle(s: 'unicode' | 'ascii') { defaultStyle = s; }
export const accidentalStyle = () => defaultStyle;

export function accString(acc: number, style: 'unicode' | 'ascii' = defaultStyle): string {
  if (style === 'ascii') return acc > 0 ? '#'.repeat(acc) : 'b'.repeat(-acc);
  if (acc === 2) return '𝄪';
  if (acc === -2) return '𝄫';
  return acc > 0 ? '♯'.repeat(acc) : '♭'.repeat(-acc);
}

export function noteName(n: Note, style: 'unicode' | 'ascii' = defaultStyle): string {
  return LETTERS[n.letter] + accString(n.acc, style);
}

export function pitchName(p: Pitch, style: 'unicode' | 'ascii' = defaultStyle): string {
  return noteName(p, style) + p.octave;
}

const NOTE_RE = /^([A-Ga-g])((?:𝄪|𝄫|##|bb|x|#|b|♯|♭|is|es|s)*)/;

/** "C", "F#", "Bb", "E♭", "Fx", "Gbb" 등을 읽는다. 읽은 길이도 함께 돌려준다. */
export function parseNotePrefix(s: string): { note: Note; length: number } | null {
  const m = NOTE_RE.exec(s.trim());
  if (!m) return null;
  const letter = LETTERS.indexOf(m[1].toUpperCase() as (typeof LETTERS)[number]) as Letter;
  let acc = 0;
  let rest = m[2];
  let consumed = m[1].length;
  while (rest.length) {
    if (rest.startsWith('𝄪')) { acc += 2; rest = rest.slice(2); consumed += 2; continue; }
    if (rest.startsWith('𝄫')) { acc -= 2; rest = rest.slice(2); consumed += 2; continue; }
    const c = rest[0];
    if (c === '#' || c === '♯') acc += 1;
    else if (c === 'x') acc += 2;
    else if (c === 'b' || c === '♭') acc -= 1;
    else break; // 'is', 'es' 등은 지원하지 않음(모호성 방지)
    rest = rest.slice(1);
    consumed += 1;
  }
  return { note: { letter, acc }, length: consumed };
}

export function parseNote(s: string): Note {
  const r = parseNotePrefix(s);
  if (!r || r.length !== s.trim().length) throw new Error(`음이름을 읽을 수 없습니다: ${s}`);
  return r.note;
}

export function parsePitch(s: string): Pitch {
  const m = /^(.+?)(-?\d+)$/.exec(s.trim());
  if (!m) throw new Error(`음높이를 읽을 수 없습니다: ${s}`);
  return { ...parseNote(m[1]), octave: Number(m[2]) };
}

/** 같은 철자에서 MIDI 번호가 주어졌을 때 옥타브를 맞춘다. */
export function pitchFromMidi(midi: number, spelled: Note): Pitch {
  // midi = (oct+1)*12 + LETTER_PC + acc
  const octave = Math.round((midi - LETTER_PC[spelled.letter] - spelled.acc) / 12) - 1;
  return { ...spelled, octave };
}

// 철자 정보가 없는 pitch class를 기본 철자로 바꾼다. 문맥이 있으면 key.spellPc를 쓴다.
const SHARP_NAMES: Note[] = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6].map((l, i) => ({ letter: l as Letter, acc: i - LETTER_PC[l] }));
const FLAT_NAMES: Note[] = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6].map((l, i) => ({ letter: l as Letter, acc: i - LETTER_PC[l] }));

export function defaultSpelling(p: number, prefer: 'sharp' | 'flat' = 'flat'): Note {
  return { ...(prefer === 'sharp' ? SHARP_NAMES : FLAT_NAMES)[mod(p, 12)] };
}

export function midiName(midi: number, prefer: 'sharp' | 'flat' = 'flat'): string {
  const n = defaultSpelling(midi, prefer);
  return pitchName(pitchFromMidi(midi, n));
}

export function freqOf(midi: number, a4 = 440) {
  return a4 * 2 ** ((midi - 69) / 12);
}
