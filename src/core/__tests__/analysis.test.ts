import { describe, it, expect } from 'vitest';
import { parseChord, chordSymbol } from '../harmony/chord';
import { key, keyName } from '../theory/key';
import { analyzeProgression, estimateKey } from '../analysis/progression';
import { suggestNext } from '../progression/suggest';
import { applyTransform, TRANSFORMS } from '../progression/transform';
import { commonChords, modulationRoute, MOD_TYPES } from '../modulation/modulation';
import { identify } from '../harmony/identify';
import { tensionsFor } from '../harmony/tension';
import { voice, voiceProgression, midis, VOICING_STYLES } from '../voicing/voicing';
import { analyzeVoiceLeading } from '../voicing/voiceLeading';
import { parsePitch, pitchName } from '../theory/pitch';
import { analyzeMelody } from '../melody/melody';
import { parseHarte, toHarte } from '../harmony/harte';
import { parseMidi, writeMidi } from '../../midi/smf';
import { analyzeMidi } from '../../midi/analyze';

const P = (s: string) => s.split(/\s+/).map(parseChord);

describe('조성 추정', () => {
  it('장조 진행', () => {
    expect(keyName(estimateKey(P('C Am F G C'))[0].key)).toBe('C 장조');
    expect(keyName(estimateKey(P('Dm7 G7 Cmaj7'))[0].key)).toBe('C 장조');
    expect(keyName(estimateKey(P('Eb Cm Ab Bb7 Eb'))[0].key)).toBe('E♭ 장조');
  });
  it('단조 진행', () => {
    expect(keyName(estimateKey(P('Am Dm E7 Am'))[0].key)).toBe('A 단조');
  });
});

describe('진행 분석', () => {
  it('종지와 기법', () => {
    const a = analyzeProgression(P('C A7 Dm G7 C'), { key: key('C') });
    expect(a.cadences.some((c) => c.type === 'authentic')).toBe(true);
    expect(a.techniques.some((t) => t.category === 'secondary-dominant')).toBe(true);
    expect(a.chords[1].interpretations[0].roman).toBe('V7/ii');
  });
  it('위종지, 반종지', () => {
    const a = analyzeProgression(P('C F G Am'), { key: key('C') });
    expect(a.cadences.some((c) => c.type === 'deceptive')).toBe(true);
    const b = analyzeProgression(P('C Am F G'), { key: key('C') });
    expect(b.cadences.some((c) => c.type === 'half')).toBe(true);
  });
  it('왕도 진행(IVmaj7–V7–iii7–vi)', () => {
    const a = analyzeProgression(P('Fmaj7 G7 Em7 Am'), { key: key('C') });
    expect(a.chords.map((c) => c.roman)).toEqual(['IVmaj7', 'V7', 'iii7', 'vi']);
  });
});

describe('추천과 변형', () => {
  it('추천에는 이유가 있다', () => {
    const s = suggestNext(key('C'), parseChord('G7'));
    expect(s.length).toBeGreaterThan(5);
    expect(s.every((x) => x.reasons.length >= 2)).toBe(true);
    expect(s.some((x) => x.purpose === 'release' && x.symbol === 'C')).toBe(true);
    expect(s.some((x) => x.purpose === 'surprise' && x.symbol === 'Am')).toBe(true);
  });
  it('모든 변형이 실행된다', () => {
    const ev = P('C Am F G').map((chord) => ({ chord, dur: 4 }));
    for (const t of TRANSFORMS) {
      const r = applyTransform(t.id, key('C'), ev);
      expect(r.events.length, t.id).toBeGreaterThan(0);
      expect(r.changes.length, t.id).toBeGreaterThan(0);
      const total = r.events.reduce((a, e) => a + e.dur, 0);
      expect(total, t.id).toBe(16);
    }
    expect(applyTransform('sevenths', key('C'), ev).events.map((e) => chordSymbol(e.chord, { ascii: true }))).toEqual(['Cmaj7', 'Am7', 'Fmaj7', 'G7']);
    const sec = applyTransform('secondary', key('C'), ev).events.map((e) => chordSymbol(e.chord, { ascii: true }));
    expect(sec).toContain('E7(b9)'); expect(sec).toContain('D7');
  });
});

describe('전조', () => {
  it('공통화음', () => {
    const cc = commonChords(key('C'), key('G')).map((c) => c.symbol);
    expect(cc).toEqual(expect.arrayContaining(['C', 'Em', 'G', 'Am']));
    expect(cc).not.toContain('F');
  });
  it('모든 유형이 경로를 만든다', () => {
    for (const t of MOD_TYPES) {
      const r = modulationRoute(key('C'), key('Eb'), t.id);
      expect(r.chords.length, t.id).toBeGreaterThan(2);
      expect(r.evidence.length, t.id).toBeGreaterThan(0);
    }
  });
});

describe('코드 인식과 텐션', () => {
  it('pitch class에서 코드', () => {
    expect(identify([7, 11, 2, 5], { bass: 7 })[0].symbol).toBe('G7');
    expect(identify([0, 4, 7], { bass: 4 })[0].symbol).toBe('C/E');
    expect(identify([9, 0, 4, 7], { bass: 9 })[0].symbol).toBe('Am7');
  });
  it('어보이드 노트', () => {
    const t = tensionsFor(parseChord('Cmaj7'), key('C'));
    expect(t.find((x) => x.label === '11')!.status).toBe('avoid');
    expect(t.find((x) => x.label === '9')!.status).toBe('available');
    expect(t.find((x) => x.label === '♯11')!.status).toBe('chromatic');
    const d = tensionsFor(parseChord('G7'), key('C'));
    expect(d.find((x) => x.label === '♭9')!.status).toBe('available');
    expect(d.find((x) => x.label === '11')!.status).toBe('avoid');
  });
});

describe('보이싱과 보이스 리딩', () => {
  it('모든 스타일이 구성음만 쓴다', () => {
    const c = parseChord('Dm7');
    for (const s of VOICING_STYLES) {
      const v = voice(c, { style: s.id, center: 62 });
      expect(v.length, s.id).toBeGreaterThanOrEqual(3);
      const ok = new Set([2, 5, 9, 0, 4]); // D F A C (+E=9th 허용)
      expect(midis(v).every((m) => ok.has(m % 12)), s.id + ' ' + v.map((p) => pitchName(p)).join(' ')).toBe(true);
    }
  });
  it('드롭2', () => {
    const v = voice(parseChord('Cmaj7'), { style: 'drop2', center: 64, includeBass: false });
    const m = midis(v);
    expect(m[m.length - 1] - m[0]).toBeGreaterThan(12);
  });
  it('매끄러운 연결은 이동이 적다', () => {
    const cs = P('C Am F G');
    const smooth = voiceProgression(cs, { style: 'close', smooth: true });
    const rough = voiceProgression(cs, { style: 'close', smooth: false });
    const cost = (vs: ReturnType<typeof voiceProgression>) => vs.slice(1).reduce((a, v, i) => a + analyzeVoiceLeading(vs[i], v).totalMotion, 0);
    expect(cost(smooth)).toBeLessThanOrEqual(cost(rough));
  });
  it('병행 5도 검출', () => {
    const a = ['C3', 'G3', 'E4', 'C5'].map(parsePitch);
    const b = ['D3', 'A3', 'F4', 'D5'].map(parsePitch);
    const r = analyzeVoiceLeading(a, b);
    expect(r.issues.some((i) => i.kind === 'parallel-fifth')).toBe(true);
    expect(r.issues.some((i) => i.kind === 'parallel-octave')).toBe(true);
  });
});

describe('멜로디', () => {
  it('코드톤, 경과음, 계류', () => {
    const spans = [{ chord: parseChord('C'), start: 0, dur: 4 }, { chord: parseChord('G'), start: 4, dur: 4 }];
    const notes = [{ midi: 64, start: 0, dur: 1 }, { midi: 65, start: 1, dur: 1 }, { midi: 67, start: 2, dur: 2 }, { midi: 67, start: 4, dur: 1 }];
    const r = analyzeMelody(notes, spans, key('C'));
    expect(r[0].role).toBe('chord-tone');
    expect(r[1].role).toBe('passing');
  });
});

describe('Harte', () => {
  it('읽기', () => {
    expect(chordSymbol(parseHarte('A:min7').chord!, { ascii: true })).toBe('Am7');
    expect(chordSymbol(parseHarte('C:maj/3').chord!, { ascii: true })).toBe('C/E');
    expect(chordSymbol(parseHarte('Bb:7(b9)').chord!, { ascii: true })).toBe('Bb7(b9)');
    expect(chordSymbol(parseHarte('D:hdim7').chord!, { ascii: true })).toBe('Dm7b5');
    expect(chordSymbol(parseHarte('C:(1,3,5,b7)').chord!, { ascii: true })).toBe('C7');
    expect(chordSymbol(parseHarte('E').chord!, { ascii: true })).toBe('E');
    expect(parseHarte('N').noChord).toBe(true);
    expect(chordSymbol(parseHarte('C:9(4)').chord!, { ascii: true })).toBe('C11');
  });
  it('왕복', () => {
    for (const s of ['C', 'Am7', 'F#m7b5', 'Bbmaj7', 'G7/B', 'Ddim7', 'Esus4']) {
      expect(chordSymbol(parseHarte(toHarte(parseChord(s))).chord!, { ascii: true })).toBe(s);
    }
  });
});

describe('MIDI', () => {
  it('쓰고 다시 읽기', () => {
    const notes = [60, 64, 67].map((m) => ({ midi: m, startBeat: 0, durBeat: 4, velocity: 90 }))
      .concat([55, 59, 62, 65].map((m) => ({ midi: m, startBeat: 4, durBeat: 4, velocity: 90 })))
      .concat([48, 52, 55].map((m) => ({ midi: m, startBeat: 8, durBeat: 4, velocity: 90 })));
    const bytes = writeMidi([{ name: 'Chords', channel: 0, program: 0, notes }], { bpm: 96, timeSig: [3, 4], keySig: { sf: 0, minor: false } });
    const parsed = parseMidi(bytes.buffer as ArrayBuffer);
    expect(parsed.notes.length).toBe(10);
    expect(Math.round(60_000_000 / parsed.tempos[0].usPerQuarter)).toBe(96);
    expect(parsed.timeSigs[0]).toMatchObject({ numerator: 3, denominator: 4 });
    expect(parsed.trackNames[1]).toBe('Chords');
    const a = analyzeMidi(parsed, { segBeats: 4 });
    expect(a.segments.map((s) => s.chord && chordSymbol(s.chord, { ascii: true }))).toEqual(['C', 'G7', 'C']);
    expect(keyName(a.key)).toBe('C 장조');
  });
  it('잘못된 파일은 오류', () => {
    expect(() => parseMidi(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer)).toThrow();
  });
});
