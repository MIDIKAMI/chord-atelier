import { describe, it, expect } from 'vitest';
import { generate, mulberry, type ExerciseType } from '../generators';
import { LESSONS } from '../../content/curriculum';
import { GENRES } from '../../content/genres';
import { chordFromRoman } from '../../core/harmony/roman';
import { key as mkKey } from '../../core/theory/key';
import { chordSymbol, parseChord } from '../../core/harmony/chord';
import {
  gradeContinuation, makeContinuation, gradeMood, gradeAnalysis, makeAnalysis, gradeSubstitution, makeSubstitution, gradeSection, makeSection, gradeGenre, gradeTransform, makeTransform, normRoman, parseList, MOODS, GENRE_CHALLENGES,
} from '../composition';
import { generateBass, BASS_TYPES } from '../../core/melody/bass';
import { romanNumeral } from '../../core/harmony/roman';

const TYPES: ExerciseType[] = ['interval-name', 'interval-ear', 'scale-degree', 'key-signature', 'relative-key', 'chord-build', 'chord-identify', 'chord-quality-ear', 'roman', 'roman-to-chord', 'function', 'secondary', 'borrowed', 'tension', 'cadence', 'inversion', 'pivot', 'parallel-fifths', 'progression-ear', 'bass-ear', 'tritone-sub', 'neapolitan-aug6', 'mode-identify', 'degree-name'];

describe('연습 문제 생성기', () => {
  it('모든 유형 × 난이도에서 보기가 유효하고 정답이 하나 포함된다', () => {
    for (const type of TYPES) for (const level of [1, 2, 3, 4] as const) for (let seed = 1; seed <= 25; seed++) {
      const q = generate({ type, level }, mulberry(seed * 97 + level));
      expect(q.options.length, `${type} L${level}`).toBeGreaterThanOrEqual(2);
      expect(new Set(q.options).size, `${type} 중복 보기: ${q.options}`).toBe(q.options.length);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(q.options.length);
      expect(q.explanation.length).toBeGreaterThan(0);
      if (q.play) for (const m of q.play.midis) for (const n of m) { expect(n).toBeGreaterThanOrEqual(21); expect(n).toBeLessThanOrEqual(108); }
    }
  });
  it('정답은 엔진 계산과 일치한다 (예: 부속 도미넌트)', () => {
    for (let seed = 1; seed < 40; seed++) {
      const q = generate({ type: 'secondary' }, mulberry(seed));
      const m = /^(.+)에서 V7\/(\w+)/.exec(q.prompt)!;
      const k = mkKey(m[1].replace(' 장조', '').replace('♭', 'b').replace('♯', '#'));
      expect(q.options[q.answer]).toBe(chordSymbol(chordFromRoman(k, `V7/${m[2]}`)));
    }
  });
});

describe('커리큘럼·장르 콘텐츠', () => {
  it('모든 레슨 예제의 로마 숫자를 엔진이 화음으로 실현한다', () => {
    for (const l of LESSONS) for (const ex of l.examples) {
      const k = mkKey(ex.key ?? 'C', ex.mode ?? 'major');
      for (const r of ex.romans.split(' ')) expect(() => chordFromRoman(k, r), `${l.id}: ${r}`).not.toThrow();
    }
    expect(LESSONS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(LESSONS.map((l) => l.level)).size).toBe(9);
  });
  it('장르 예제도 모두 실현되며 직접 작성 표시가 있다', () => {
    for (const g of GENRES) for (const ex of g.examples) {
      const k = mkKey(ex.key, ex.mode);
      for (const r of ex.romans.split(' ')) expect(() => chordFromRoman(k, r), `${g.id}: ${r}`).not.toThrow();
      expect(ex.label).toContain('직접 작성');
    }
  });
  it('예제 실현 결과가 의도한 화음이다', () => {
    const C = mkKey('C');
    expect(chordSymbol(chordFromRoman(C, 'V7/vi'))).toBe('E7');
    expect(chordSymbol(chordFromRoman(C, '♭VI'))).toBe('A♭');
    expect(chordSymbol(chordFromRoman(mkKey('A', 'minor'), 'N6'))).toBe('B♭/D');
  });
});

describe('작곡 훈련 채점(다중 정답)', () => {
  it('화음 이어 쓰기: 서로 다른 여러 답을 인정한다', () => {
    const t = makeContinuation(mulberry(3));
    const k = t.key;
    const accepted = ['V', 'IV', 'vi', 'ii'].map((r) => gradeContinuation(t, chordFromRoman(k, r))).filter((g) => g.score >= 70);
    expect(accepted.length).toBeGreaterThanOrEqual(2);
    expect(gradeContinuation(t, chordFromRoman(k, 'V')).alternatives.length).toBeGreaterThan(3);
  });
  it('분위기 작곡: 기준 충족 여부가 근거와 함께 나온다', () => {
    const C = mkKey('C');
    const g = gradeMood('애절한', C, parseList('Fmaj7 G7 Em7 Am7').chords);
    expect(g.score).toBeGreaterThanOrEqual(60);
    expect(g.checks.every((c) => c.detail !== undefined)).toBe(true);
    for (const m of MOODS) expect(() => gradeMood(m, C, parseList('C G Am F').chords)).not.toThrow();
  });
  it('화성 분석: 같은 화음의 다른 표기를 모두 정답으로', () => {
    const t = { ...makeAnalysis(mulberry(1)), key: mkKey('C'), chords: ['C', 'E7', 'Am', 'F'].map(parseChord) };
    const g = gradeAnalysis(t, ['I', 'V7/vi', 'vi', 'IV']);
    expect(g.score).toBe(100);
    expect(gradeAnalysis(t, ['I', 'III7', 'vi', 'IV']).score).toBe(100);
    expect(normRoman('bVI')).toBe(normRoman('♭VI'));
  });
  it('대리 화음: 같은 기능이거나 트라이톤 대리면 인정', () => {
    const base = makeSubstitution(mulberry(2));
    const t = { ...base, key: mkKey('C'), chords: ['C', 'Am', 'Dm7', 'G7', 'C'].map(parseChord), target: 3 };
    expect(gradeSubstitution(t, parseChord('Db7')).score).toBeGreaterThanOrEqual(66);
    expect(gradeSubstitution(t, parseChord('Bdim')).score).toBeGreaterThanOrEqual(66);
  });
  it('섹션·장르·변형 과제 채점이 동작한다', () => {
    const s = makeSection(mulberry(5));
    expect(gradeSection(s, parseList('C Am F G C Am F G').chords).checks.length).toBeGreaterThan(2);
    for (const g of GENRE_CHALLENGES) expect(gradeGenre(g.id, mkKey(g.key === 'minor' ? 'A' : 'C', g.key), parseList('F G Em Am Ab Bb C').chords).checks.length).toBeGreaterThan(1);
    const jp = gradeGenre('jpop-sabi', mkKey('C'), parseList('Fmaj7 G7 Em7 Am7 Dm7 E7 Am7 G7').chords);
    expect(jp.score).toBe(100);
    const tr = makeTransform(mulberry(9));
    expect(gradeTransform(tr, tr.original).score).toBeLessThan(100);
  });
});

describe('베이스 생성기', () => {
  it('모든 유형이 화음 구간 안에서 음을 만든다', () => {
    const spans = ['C', 'Am', 'F', 'G7'].map((s, i) => ({ chord: parseChord(s), start: i * 4, dur: 4 }));
    for (const b of BASS_TYPES) {
      const notes = generateBass(spans, b.id, mkKey('C'));
      expect(notes.length, b.id).toBeGreaterThanOrEqual(4);
      for (const n of notes) { expect(n.midi).toBeGreaterThanOrEqual(24); expect(n.midi).toBeLessThanOrEqual(64); expect(n.start).toBeLessThan(16); }
    }
    const root = generateBass(spans, 'root');
    expect(root.map((n) => n.midi % 12)).toEqual([0, 9, 5, 7]);
  });
});

describe('이명동음 도수', () => {
  it('철자가 어긋난 화음도 겹변화 없이 읽는다', () => {
    expect(romanNumeral(mkKey('G#', 'minor'), parseChord('Abm'))).toBe('i');
    expect(romanNumeral(mkKey('C#'), parseChord('Db'))).toBe('I');
  });
});
