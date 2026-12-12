import { describe, it, expect } from 'vitest';
import { parseNote, noteName, pc, midiOf, parsePitch, pitchName } from '../theory/pitch';
import { iv, between, ivName, ivNameKo, transpose, invert, betweenPitches, transposePitch } from '../theory/interval';
import { scaleNotes } from '../theory/scale';
import { key, signature, signatureNotes, relative, spellPc, keyScale } from '../theory/key';

const names = (ns: { letter: number; acc: number }[]) => ns.map((n) => noteName(n as never, 'ascii')).join(' ');

describe('음이름', () => {
  it('읽고 쓴다', () => {
    expect(noteName(parseNote('F#'), 'ascii')).toBe('F#');
    expect(noteName(parseNote('Bb'))).toBe('B♭');
    expect(noteName(parseNote('E♭'), 'ascii')).toBe('Eb');
    expect(noteName(parseNote('Fx'), 'ascii')).toBe('F##');
    expect(pc(parseNote('Cb'))).toBe(11);
    expect(pc(parseNote('B#'))).toBe(0);
  });
  it('MIDI 번호', () => {
    expect(midiOf(parsePitch('C4'))).toBe(60);
    expect(midiOf(parsePitch('A4'))).toBe(69);
    expect(midiOf(parsePitch('B#3'))).toBe(60);
    expect(midiOf(parsePitch('Cb4'))).toBe(59);
  });
});

describe('음정', () => {
  it('철자에 따라 구별한다', () => {
    expect(ivName(between(parseNote('C'), parseNote('E')))).toBe('M3');
    expect(ivName(between(parseNote('C'), parseNote('Fb')))).toBe('d4');
    expect(ivName(between(parseNote('C'), parseNote('F#')))).toBe('A4');
    expect(ivName(between(parseNote('C'), parseNote('Gb')))).toBe('d5');
    expect(ivName(between(parseNote('E'), parseNote('C')))).toBe('m6');
    expect(ivName(between(parseNote('B'), parseNote('F')))).toBe('d5');
    expect(ivName(between(parseNote('F'), parseNote('B')))).toBe('A4');
    expect(ivName(between(parseNote('C'), parseNote('B#')))).toBe('A7');
    expect(ivNameKo(iv('m3'))).toBe('단3도');
  });
  it('이조', () => {
    expect(noteName(transpose(parseNote('E'), iv('M3')), 'ascii')).toBe('G#');
    expect(noteName(transpose(parseNote('Eb'), iv('M3')), 'ascii')).toBe('G');
    expect(noteName(transpose(parseNote('F#'), iv('M3')), 'ascii')).toBe('A#');
    expect(noteName(transpose(parseNote('C'), iv('P5'), -1), 'ascii')).toBe('F');
    expect(noteName(transpose(parseNote('A#'), iv('M3')), 'ascii')).toBe('C##');
    expect(pitchName(transposePitch(parsePitch('B3'), iv('m2')), 'ascii')).toBe('C4');
  });
  it('전위', () => {
    expect(ivName(invert(iv('M3')))).toBe('m6');
    expect(ivName(invert(iv('A4')))).toBe('d5');
    expect(ivName(invert(iv('P5')))).toBe('P4');
    expect(ivName(invert(iv('P1')))).toBe('P8');
  });
  it('복합 음정', () => {
    expect(ivName(betweenPitches(parsePitch('C4'), parsePitch('D5')))).toBe('M9');
    expect(ivName(betweenPitches(parsePitch('C4'), parsePitch('F#5')))).toBe('A11');
  });
});

describe('음계와 조', () => {
  it('장음계와 단음계', () => {
    expect(names(scaleNotes(parseNote('Eb'), 'major'))).toBe('Eb F G Ab Bb C D');
    expect(names(scaleNotes(parseNote('F#'), 'major'))).toBe('F# G# A# B C# D# E#');
    expect(names(scaleNotes(parseNote('A'), 'harmonicMinor'))).toBe('A B C D E F G#');
    expect(names(scaleNotes(parseNote('C'), 'melodicMinor'))).toBe('C D Eb F G A B');
    expect(names(scaleNotes(parseNote('D'), 'dorian'))).toBe('D E F G A B C');
    expect(names(scaleNotes(parseNote('G#'), 'harmonicMinor'))).toBe('G# A# B C# D# E F##');
  });
  it('조표', () => {
    expect(signature(key('C'))).toBe(0);
    expect(signature(key('E'))).toBe(4);
    expect(signature(key('Db'))).toBe(-5);
    expect(signature(key('F#'))).toBe(6);
    expect(signature(key('C', 'minor'))).toBe(-3);
    expect(signature(key('C#', 'minor'))).toBe(4);
    expect(names(signatureNotes(key('A')))).toBe('F# C# G#');
    expect(names(signatureNotes(key('Ab')))).toBe('Bb Eb Ab Db');
  });
  it('관계조', () => {
    expect(noteName(relative(key('Eb')).tonic, 'ascii')).toBe('C');
    expect(noteName(relative(key('F#', 'minor')).tonic, 'ascii')).toBe('A');
    expect(names(keyScale(key('E', 'minor')))).toBe('E F# G A B C D');
  });
  it('문맥에 따른 철자', () => {
    expect(noteName(spellPc(key('C'), 8), 'ascii')).toBe('Ab');
    expect(noteName(spellPc(key('C'), 6), 'ascii')).toBe('F#');
    expect(noteName(spellPc(key('C'), 10), 'ascii')).toBe('Bb');
    expect(noteName(spellPc(key('A', 'minor'), 8), 'ascii')).toBe('G#');
    expect(noteName(spellPc(key('E'), 0), 'ascii')).toBe('C');
    expect(noteName(spellPc(key('Eb'), 11), 'ascii')).toBe('Cb'); // ♭6
    expect(noteName(spellPc(key('C'), 1, 'sharp'), 'ascii')).toBe('C#');
  });
});
