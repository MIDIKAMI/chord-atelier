import { describe, it, expect } from 'vitest';
import { parseChord, chordSymbol, chordTones, inversionOf, withInversion, QUALITIES } from '../harmony/chord';
import { noteName } from '../theory/pitch';
import { key } from '../theory/key';
import { romanNumeral, interpret, chordFromRoman } from '../harmony/roman';

const tones = (s: string) => chordTones(parseChord(s)).map((n) => noteName(n, 'ascii')).join(' ');

describe('코드 기호', () => {
  it('구성음', () => {
    expect(tones('C')).toBe('C E G');
    expect(tones('F#m7b5')).toBe('F# A C E');
    expect(tones('Bbmaj7')).toBe('Bb D F A');
    expect(tones('Ebm')).toBe('Eb Gb Bb');
    expect(tones('G7')).toBe('G B D F');
    expect(tones('C#dim7')).toBe('C# E G Bb');
    expect(tones('Caug')).toBe('C E G#');
    expect(tones('Dsus4')).toBe('D G A');
    expect(tones('Am(maj7)')).toBe('A C E G#');
    expect(tones('G7b9')).toBe('G B D F Ab');
    expect(tones('C7#9')).toBe('C E G Bb D#');
    expect(tones('Fmaj7#11')).toBe('F A C E G B');
    expect(tones('C6/9')).toBe('C E G A D');
    expect(tones('Cadd9')).toBe('C E G D');
    expect(tones('E13')).toBe('E G# B D F# C#');
    expect(tones('Db7')).toBe('Db F Ab Cb');
  });
  it('변화음과 슬래시', () => {
    const c = parseChord('G7(b9,b13)/F');
    expect(c.quality).toBe('7b9b13');
    expect(chordSymbol(c, { ascii: true })).toBe('G7(b9,b13)/F');
    expect(tones('G7(b9,b13)')).toBe('G B D F Ab Eb');
    expect(inversionOf(parseChord('C/E'))).toBe(1);
    expect(inversionOf(parseChord('C/G'))).toBe(2);
    expect(inversionOf(parseChord('G7/F'))).toBe(3);
    expect(inversionOf(parseChord('C/D'))).toBe(-1);
    expect(chordSymbol(withInversion(parseChord('Am7'), 1), { ascii: true })).toBe('Am7/C');
  });
  it('별칭', () => {
    expect(parseChord('CM7').quality).toBe('maj7');
    expect(parseChord('C-7').quality).toBe('m7');
    expect(parseChord('Cø7').quality).toBe('m7b5');
    expect(parseChord('C°7').quality).toBe('dim7');
    expect(parseChord('C+').quality).toBe('aug');
    expect(parseChord('Csus').quality).toBe('sus4');
    expect(parseChord('Cmaj').quality).toBe('maj');
    expect(parseChord('Cm').quality).toBe('min');
    expect(parseChord('C7alt').quality).toBe('7alt');
  });
  it('모든 품질 기호가 다시 읽힌다', () => {
    for (const q of QUALITIES) {
      const sym = chordSymbol({ root: { letter: 2, acc: -1 }, quality: q.id, alts: [] }, { ascii: true });
      expect(parseChord(sym).quality, sym).toBe(q.id);
    }
  });
  it('잘못된 기호는 오류', () => {
    expect(() => parseChord('H7')).toThrow();
    expect(() => parseChord('Cxyz')).toThrow();
  });
});

describe('로마 숫자', () => {
  const C = key('C');
  const am = key('A', 'minor');
  it('표기', () => {
    expect(romanNumeral(C, parseChord('Dm7'))).toBe('ii7');
    expect(romanNumeral(C, parseChord('G7'))).toBe('V7');
    expect(romanNumeral(C, parseChord('Bm7b5'))).toBe('viiø7');
    expect(romanNumeral(C, parseChord('Ab'))).toBe('♭VI');
    expect(romanNumeral(C, parseChord('Fm'))).toBe('iv');
    expect(romanNumeral(C, parseChord('C/E'))).toBe('I⁶');
    expect(romanNumeral(C, parseChord('G7/B'))).toBe('V⁶₅');
    expect(romanNumeral(C, parseChord('C/G'))).toBe('I⁶₄');
    expect(romanNumeral(am, parseChord('G#dim7'))).toBe('vii°7');
    expect(romanNumeral(am, parseChord('G'))).toBe('VII');
    expect(romanNumeral(am, parseChord('C'))).toBe('III');
    expect(romanNumeral(am, parseChord('E7'))).toBe('V7');
    expect(romanNumeral(key('Eb'), parseChord('Cm7'))).toBe('vi7');
  });
  it('로마 숫자 → 화음', () => {
    const sym = (k: ReturnType<typeof key>, r: string) => chordSymbol(chordFromRoman(k, r), { ascii: true });
    expect(sym(C, 'V7/V')).toBe('D7');
    expect(sym(C, 'viiø7')).toBe('Bm7b5');
    expect(sym(C, 'bVI')).toBe('Ab');
    expect(sym(C, 'iv')).toBe('Fm');
    expect(sym(C, 'IVmaj7')).toBe('Fmaj7');
    expect(sym(C, 'vii°7/ii')).toBe('C#dim7');
    expect(sym(C, 'V7/vi')).toBe('E7');
    expect(sym(key('Eb'), 'V7/ii')).toBe('C7');
    expect(sym(am, 'vii°7')).toBe('G#dim7');
    expect(sym(am, 'V7')).toBe('E7');
    expect(sym(am, 'VI')).toBe('F');
    expect(sym(C, 'N6')).toBe('Db/F');
    expect(sym(C, 'I6')).toBe('C/E');
    expect(sym(C, 'V65')).toBe('G7/B');
    expect(sym(C, 'subV7/V')).toBe('Ab7');
    expect(sym(C, 'Ger+6')).toBe('Ab7');
  });
  it('해석: 다이아토닉', () => {
    const r = interpret(C, parseChord('Dm7'), { next: parseChord('G7') });
    expect(r[0].category).toBe('diatonic');
    expect(r[0].functions).toEqual(['SD']);
  });
  it('해석: 세컨더리 도미넌트는 해결될 때 확실', () => {
    const r = interpret(C, parseChord('D7'), { next: parseChord('G') });
    expect(r[0].roman).toBe('V7/V');
    expect(r[0].confidence).toBe('high');
    const r2 = interpret(C, parseChord('A7'), { next: parseChord('F') });
    const sd = r2.find((x) => x.category === 'secondary-dominant')!;
    expect(sd.roman).toBe('V7/ii');
    expect(sd.confidence).not.toBe('high');
  });
  it('해석: 연속 도미넌트', () => {
    const r = interpret(C, parseChord('E7'), { next: parseChord('A7') });
    expect(r.some((x) => x.category === 'extended-dominant')).toBe(true);
  });
  it('해석: 차용화음', () => {
    const r = interpret(C, parseChord('Fm'), { next: parseChord('C') });
    expect(r[0].category).toBe('subdominant-minor');
    const r2 = interpret(C, parseChord('Bb'), { next: parseChord('C') });
    expect(r2.some((x) => x.category === 'modal-interchange' && x.roman === '♭VII')).toBe(true);
  });
  it('해석: 트라이톤 대리와 백도어', () => {
    expect(interpret(C, parseChord('Db7'), { next: parseChord('C') })[0].category).toBe('tritone-sub');
    expect(interpret(C, parseChord('Bb7'), { next: parseChord('C') }).some((x) => x.category === 'backdoor' && x.confidence === 'high')).toBe(true);
  });
  it('해석: 나폴리와 증6', () => {
    expect(interpret(am, parseChord('Bb/D'), { next: parseChord('E7') })[0].category).toBe('neapolitan');
    const ger = interpret(C, { root: { letter: 5, acc: -1 }, quality: '7', alts: [] }, { next: parseChord('G') });
    expect(ger.some((x) => x.category === 'augmented-sixth')).toBe(true);
  });
  it('해석: 세컨더리 리딩톤', () => {
    const r = interpret(C, parseChord('C#dim7'), { next: parseChord('Dm') });
    expect(r[0].roman).toBe('vii°7/ii');
    expect(r[0].confidence).toBe('high');
  });
  it('해석: 경과 감화음', () => {
    const r = interpret(C, parseChord('C#dim7'), { prev: parseChord('C'), next: parseChord('Dm7') });
    expect(r.some((x) => x.category === 'passing-diminished')).toBe(true);
  });
  it('설명할 수 없으면 확실하지 않다고 표시', () => {
    const r = interpret(C, parseChord('F#'), {});
    expect(r.every((x) => x.confidence !== 'high')).toBe(true);
  });
});
