// 프로젝트(코드 진행 + 멜로디 + 베이스) 데이터 모델과, 재생·MIDI·오선보가 공유하는 변환 함수.
import { type Key, keyScale, signature, key as mkKey } from '../core/theory/key';
import { type Chord, chordSymbol, parseChord, chordTones } from '../core/harmony/chord';
import { type Pitch, midiOf, noteName, parseNote, pc, defaultSpelling, pitchFromMidi } from '../core/theory/pitch';
import { voice, type VoicingStyle, place } from '../core/voicing/voicing';
import { movementCost } from '../core/voicing/voicing';
import { type InstrumentId, type PlayEvent, type PlayStyle } from '../audio/engine';
import { type WriteTrack } from '../midi/smf';
import { romanNumeral } from '../core/harmony/roman';

export interface StoredNote { letter: number; acc: number }
export interface StoredChord { root: StoredNote; quality: string; alts: string[]; bass?: StoredNote }
export interface ChordEvent {
  id: string; chord: StoredChord; start: number; dur: number;
  voicing: { style: VoicingStyle | 'auto'; octaveShift: number; locked?: number[] };
}
export interface NoteEvent { id: string; midi: number; start: number; dur: number; vel: number }
export interface Project {
  id: string; name: string; key: { tonic: StoredNote; mode: 'major' | 'minor' }; bpm: number; timeSig: [number, number]; bars: number;
  instrument: InstrumentId; playStyle: PlayStyle; range: [number, number]; voicingStyle: VoicingStyle; smooth: boolean;
  chords: ChordEvent[]; melody: NoteEvent[]; bass: NoteEvent[]; bassMode: 'auto' | 'manual';
  genre: string; mood: string; tags: string[]; techniques: string[]; memo: string; favorite: boolean; folder: string;
  sections: { id: string; name: string; startBar: number; bars: number }[];
  createdAt: number; updatedAt: number; source?: string;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const toChord = (c: StoredChord): Chord => ({ root: c.root as Chord['root'], quality: c.quality, alts: c.alts as Chord['alts'], bass: c.bass as Chord['bass'] });
export const fromChord = (c: Chord): StoredChord => ({ root: { ...c.root }, quality: c.quality, alts: [...c.alts], ...(c.bass ? { bass: { ...c.bass } } : {}) });
export const projectKey = (p: Project): Key => ({ tonic: p.key.tonic as Key['tonic'], mode: p.key.mode });
export const beatsPerBar = (p: Project) => p.timeSig[0] * (4 / p.timeSig[1]);
export const totalBeats = (p: Project) => p.bars * beatsPerBar(p);

export function newProject(init: Partial<Project> = {}): Project {
  const now = Date.now();
  return {
    id: uid(), name: '새 진행', key: { tonic: { letter: 0, acc: 0 }, mode: 'major' }, bpm: 96, timeSig: [4, 4], bars: 4,
    instrument: 'acousticPiano', playStyle: 'block', range: [48, 79], voicingStyle: 'piano', smooth: true,
    chords: [], melody: [], bass: [], bassMode: 'auto', genre: '', mood: '', tags: [], techniques: [], memo: '', favorite: false, folder: '',
    sections: [], createdAt: now, updatedAt: now, ...init,
  };
}

/** "C Am F G" 같은 문자열로 프로젝트를 만든다(한 화음 = durBeats 박) */
export function projectFromSymbols(symbols: string, opts: { name?: string; key?: Key; durBeats?: number; bpm?: number } = {}): Project {
  const list = symbols.trim().split(/\s+|\s*[|–-]\s*/).filter(Boolean);
  const dur = opts.durBeats ?? 4;
  const chords: ChordEvent[] = list.map((s, i) => ({ id: uid(), chord: fromChord(parseChord(s)), start: i * dur, dur, voicing: { style: 'auto', octaveShift: 0 } }));
  const k = opts.key ?? mkKey('C');
  return newProject({ name: opts.name ?? symbols, chords, key: { tonic: { ...k.tonic }, mode: k.mode }, bars: Math.max(1, Math.ceil((list.length * dur) / 4)), bpm: opts.bpm ?? 96 });
}

export const sortedChords = (p: Project) => p.chords.slice().sort((a, b) => a.start - b.start);

/** 보이싱(철자 있는 음높이)을 계산한다. 잠금 보이싱 > 개별 스타일 > 프로젝트 스타일, smooth면 최소 이동. */
export function computeVoicings(p: Project): Pitch[][] {
  const evs = sortedChords(p);
  const out: Pitch[][] = [];
  let prev: Pitch[] | null = null;
  const center = Math.round((p.range[0] + p.range[1]) / 2);
  for (const e of evs) {
    const c = toChord(e.chord);
    let v: Pitch[];
    if (e.voicing.locked?.length) {
      v = e.voicing.locked.map((m) => pitchForMidi(m, c));
    } else {
      const style = e.voicing.style === 'auto' ? p.voicingStyle : e.voicing.style;
      const shift = e.voicing.octaveShift * 12;
      const cands = (p.smooth && prev && e.voicing.style === 'auto' ? [-5, -3, -1, 0, 2, 4] : [0]).map((d) => voice(c, { style, center: center + d + shift }));
      v = cands[0];
      if (prev && cands.length > 1) {
        let best = Infinity;
        for (const cand of cands) {
          const inRange = cand.every((x) => midiOf(x) >= p.range[0] - 12 && midiOf(x) <= p.range[1]);
          const cost = movementCost(prev, cand) + (inRange ? 0 : 50);
          if (cost < best) { best = cost; v = cand; }
        }
      }
    }
    out.push(v);
    prev = v;
  }
  return out;
}

/** 잠긴 MIDI 번호의 철자: 구성음과 같은 pitch class면 그 철자 */
function pitchForMidi(m: number, c: Chord): Pitch {
  const tones = [...chordTones(c), ...(c.bass ? [c.bass] : [])];
  const hit = tones.find((n) => pc(n) === ((m % 12) + 12) % 12) ?? defaultSpelling(m);
  return pitchFromMidi(m, hit);
}

/** 자동 베이스: 각 화음의 베이스음(슬래시 포함)을 E1–D3 사이에서 가까운 쪽으로 */
export function autoBass(p: Project): NoteEvent[] {
  let prev = 40;
  return sortedChords(p).map((e) => {
    const c = toChord(e.chord);
    const b = c.bass ?? c.root;
    const cands = [28, 40].map((lo) => midiOf(place(b, lo))).filter((m) => m >= 28 && m <= 50);
    const m = cands.sort((x, y) => Math.abs(x - prev) - Math.abs(y - prev))[0] ?? midiOf(place(b, 36));
    prev = m;
    return { id: e.id + '-b', midi: m, start: e.start, dur: e.dur, vel: 90 };
  });
}

export interface PlayParts { chords?: boolean; melody?: boolean; bass?: boolean }

/** 재생 이벤트로 변환. 화음 보이싱의 가장 낮은 음은 베이스 파트가 따로 있으면 뺀다. */
export function toPlayEvents(p: Project, parts: PlayParts = { chords: true, melody: true, bass: true }): PlayEvent[] {
  const vs = computeVoicings(p);
  const evs = sortedChords(p);
  const out: PlayEvent[] = [];
  const bassNotes = p.bassMode === 'auto' ? autoBass(p) : p.bass;
  if (parts.chords !== false) evs.forEach((e, i) => {
    const m = vs[i].map(midiOf);
    const upper = parts.bass !== false && bassNotes.length && m.length > 3 ? m.slice(1) : m;
    out.push({ beat: e.start, dur: e.dur, midis: upper, part: 'chord', index: i, vel: 0.62 });
  });
  if (parts.bass !== false) bassNotes.forEach((n, i) => out.push({ beat: n.start, dur: n.dur, midis: [n.midi], part: 'bass', index: i, vel: n.vel / 127 }));
  if (parts.melody !== false) p.melody.forEach((n, i) => out.push({ beat: n.start, dur: n.dur, midis: [n.midi], part: 'melody', index: i, vel: n.vel / 127 }));
  return out.sort((a, b) => a.beat - b.beat);
}

/** MIDI 내보내기용 트랙 */
export function toMidiTracks(p: Project, o: { chords: boolean; melody: boolean; bass: boolean; velocity: number; separate: boolean; noteLength: number }): WriteTrack[] {
  const vs = computeVoicings(p);
  const evs = sortedChords(p);
  const chordNotes = evs.flatMap((e, i) => vs[i].map((pt) => ({ midi: midiOf(pt), startBeat: e.start, durBeat: e.dur * o.noteLength, velocity: o.velocity })));
  const bassNotes = (p.bassMode === 'auto' ? autoBass(p) : p.bass).map((n) => ({ midi: n.midi, startBeat: n.start, durBeat: n.dur * o.noteLength, velocity: Math.min(127, o.velocity + 5) }));
  const melNotes = p.melody.map((n) => ({ midi: n.midi, startBeat: n.start, durBeat: n.dur, velocity: n.vel }));
  const tracks: WriteTrack[] = [];
  if (o.separate) {
    if (o.chords) tracks.push({ name: 'Chords', channel: 0, program: 0, notes: chordNotes });
    if (o.bass) tracks.push({ name: 'Bass', channel: 1, program: 33, notes: bassNotes });
    if (o.melody && melNotes.length) tracks.push({ name: 'Melody', channel: 2, program: 0, notes: melNotes });
  } else {
    tracks.push({ name: 'All', channel: 0, program: 0, notes: [...(o.chords ? chordNotes : []), ...(o.bass ? bassNotes : []), ...(o.melody ? melNotes : [])] });
  }
  return tracks;
}

export const keySigFor = (p: Project) => ({ sf: Math.max(-7, Math.min(7, signature(projectKey(p)))), minor: p.key.mode === 'minor' });
export const progressionText = (p: Project) => sortedChords(p).map((e) => chordSymbol(toChord(e.chord))).join(' – ');
export const romanText = (p: Project) => sortedChords(p).map((e) => romanNumeral(projectKey(p), toChord(e.chord))).join(' – ');
export const scaleOf = (p: Project) => keyScale(projectKey(p)).map((n) => noteName(n));
export const parseStoredNote = (s: string): StoredNote => ({ ...parseNote(s) });
