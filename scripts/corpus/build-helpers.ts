import { parseNotePrefix, type Note } from '../../src/core/theory/pitch';
import type { PartDef } from './sources';

// ───────── 조 표기 해석
export type ModeSrc = 'annotated' | 'implied' | 'estimated' | 'none';
export interface KeyInfo { tonic: Note; mode: 'major' | 'minor'; modal?: string; modeSource: ModeSrc; orig: string }
const MODE_MAP: Record<string, { mode: 'major' | 'minor'; modal?: string }> = {
  major: { mode: 'major' }, maj: { mode: 'major' }, minor: { mode: 'minor' }, min: { mode: 'minor' }, m: { mode: 'minor' },
  mixolydian: { mode: 'major', modal: 'mixolydian' }, mix: { mode: 'major', modal: 'mixolydian' }, lydian: { mode: 'major', modal: 'lydian' }, lyd: { mode: 'major', modal: 'lydian' },
  ionian: { mode: 'major' }, dorian: { mode: 'minor', modal: 'dorian' }, dor: { mode: 'minor', modal: 'dorian' }, phrygian: { mode: 'minor', modal: 'phrygian' }, phr: { mode: 'minor', modal: 'phrygian' },
  aeolian: { mode: 'minor' }, aeo: { mode: 'minor' }, locrian: { mode: 'minor', modal: 'locrian' }, loc: { mode: 'minor', modal: 'locrian' },
};
/** "D minor", "E- major", "Eb-maj", "C:minor", "G:mix", "Cm", "C" → KeyInfo (모드 미상이면 mode=null) */
export function parseKeyLabel(v: string, bare: PartDef['bareKey']): (Omit<KeyInfo, 'mode'> & { mode: 'major' | 'minor' | null }) | null {
  const s = v.trim();
  if (!s || s === 'N' || s === 'X') return null;
  // music21 표기("E- major", "B-- minor")에서는 '-'가 플랫이다. 그 밖("Eb-maj")에서는 '-'가 구분자다.
  const m21 = /^([A-Ga-g])(-+)\s+([A-Za-z]+)$/.exec(s);
  const m = m21 ?? /^([A-Ga-g])([#b♯♭]*)(?:[\s:-]+|(?=m$))?([A-Za-z]*)$/.exec(s);
  if (!m) return null;
  const acc = m21 ? 'b'.repeat(m[2].length) : m[2];
  const rp = parseNotePrefix(m[1].toUpperCase() + acc);
  if (!rp) return null;
  const modeWord = m[3].toLowerCase();
  if (!modeWord) return { tonic: rp.note, mode: bare === 'major' ? 'major' : null, modeSource: bare === 'major' ? 'implied' : 'none', orig: v };
  const mm = MODE_MAP[modeWord];
  if (!mm) return null;
  return { tonic: rp.note, mode: mm.mode, modal: mm.modal, modeSource: 'annotated', orig: v };
}

