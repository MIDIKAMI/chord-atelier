// MIDI 음표에서 조성·화음·베이스라인을 추정한다. 결과는 후보와 점수로 돌려주며 단정하지 않는다.
import { mod, pc } from '../core/theory/pitch';
import { type Key, keyFromPc, keyName } from '../core/theory/key';
import { identify, type Candidate } from '../core/harmony/identify';
import { type Chord, chordSymbol } from '../core/harmony/chord';
import { analyzeProgression, type ProgressionAnalysis } from '../core/analysis/progression';
import { type ParsedMidi, firstBpm } from './smf';

// Krumhansl–Kessler 조성 프로파일
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]) {
  const ma = a.reduce((x, y) => x + y, 0) / 12, mb = b.reduce((x, y) => x + y, 0) / 12;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

export interface KeyEstimate { key: Key; r: number }
/** 음 길이로 가중한 pitch class 분포와 24개 조 프로파일의 상관계수 */
export function krumhanslKey(durByPc: number[]): KeyEstimate[] {
  const out: KeyEstimate[] = [];
  for (let t = 0; t < 12; t++) {
    const rot = (p: number[]) => p.map((_, i) => p[mod(i - t, 12)]);
    out.push({ key: keyFromPc(t, 'major'), r: corr(durByPc, rot(KK_MAJOR)) });
    out.push({ key: keyFromPc(t, 'minor'), r: corr(durByPc, rot(KK_MINOR)) });
  }
  return out.sort((a, b) => b.r - a.r);
}

export interface Segment { startBeat: number; endBeat: number; bar: number; candidates: Candidate[]; bass: number | null; notes: number[]; chord: Chord | null; ambiguous: boolean }
export interface MidiAnalysis {
  bpm: number; timeSig: [number, number]; ppq: number; keyEstimates: KeyEstimate[]; key: Key; keyFromFile: Key | null;
  segments: Segment[]; bassLine: { beat: number; midi: number }[]; progression: ProgressionAnalysis | null; notesCount: number; tracks: { index: number; name: string; notes: number; range: [number, number] }[];
  warnings: string[];
}

/**
 * segBeats: 화음을 판정할 단위(박). 0이면 화음 길이 자동(마디의 절반 단위, 변화가 없으면 병합).
 * excludeTracks: 멜로디나 드럼 트랙을 화음 판정에서 뺄 때.
 */
export function analyzeMidi(m: ParsedMidi, opts: { segBeats?: number; excludeTracks?: number[]; excludeDrums?: boolean } = {}): MidiAnalysis {
  const ppq = m.ppq;
  const ts: [number, number] = m.timeSigs.length ? [m.timeSigs[0].numerator, m.timeSigs[0].denominator] : [4, 4];
  const beatsPerBar = ts[0] * (4 / ts[1]);
  const excl = new Set(opts.excludeTracks ?? []);
  const notes = m.notes.filter((n) => !excl.has(n.track) && !(opts.excludeDrums !== false && n.channel === 9));
  const warnings = [...m.warnings];
  if (m.tempos.length > 1) warnings.push('템포 변화가 있습니다. 박 위치는 틱 기준이라 분석에는 영향이 없지만 재생 BPM은 첫 템포를 씁니다.');
  if (m.timeSigs.length > 1) warnings.push('박자 변화가 있습니다. 마디 번호는 첫 박자표 기준의 근사값입니다.');
  const durByPc = Array(12).fill(0);
  for (const n of notes) durByPc[mod(n.midi, 12)] += (n.endTick - n.startTick) / ppq;
  const keyEstimates = krumhanslKey(durByPc).slice(0, 5);
  let keyFromFile: Key | null = null;
  if (m.keySigs.length) {
    const ks = m.keySigs[0];
    const majorPc = mod(ks.sf * 7, 12);
    keyFromFile = ks.minor ? keyFromPc(majorPc + 9, 'minor') : keyFromPc(majorPc, 'major');
  }
  const key = keyEstimates[0]?.key ?? keyFromPc(0, 'major');
  const endBeat = notes.reduce((a, n) => Math.max(a, n.endTick / ppq), 0);
  const seg = opts.segBeats && opts.segBeats > 0 ? opts.segBeats : beatsPerBar / 2;
  const segments: Segment[] = [];
  for (let s = 0; s < endBeat - 1e-6; s += seg) {
    const e = s + seg;
    const w = new Map<number, number>();
    let bass: number | null = null;
    const sounding: number[] = [];
    for (const n of notes) {
      const ns = n.startTick / ppq, ne = n.endTick / ppq;
      const overlap = Math.min(ne, e) - Math.max(ns, s);
      if (overlap <= 0) continue;
      // 박 위 시작은 가중치를 더 준다(동시 발음, 리듬 위치 반영)
      const onBeat = Math.abs(ns - s) < 1e-6 ? 1.5 : 1;
      const weight = overlap * onBeat * (0.5 + n.velocity / 254);
      w.set(mod(n.midi, 12), (w.get(mod(n.midi, 12)) ?? 0) + weight);
      sounding.push(n.midi);
      if (bass === null || n.midi < bass) bass = n.midi;
    }
    // 아주 짧은 장식음은 뺀다
    const total = [...w.values()].reduce((a, b) => a + b, 0);
    const pcs = [...w.entries()].filter(([, v]) => v / (total || 1) > 0.06).map(([p]) => p);
    const candidates = pcs.length ? identify(pcs, { bass: bass === null ? undefined : mod(bass, 12), weights: w, key, limit: 4 }) : [];
    const ambiguous = candidates.length > 1 && candidates[0].score - candidates[1].score < 0.05;
    segments.push({ startBeat: s, endBeat: e, bar: Math.floor(s / beatsPerBar) + 1, candidates, bass, notes: [...new Set(sounding)].sort((a, b) => a - b), chord: candidates[0]?.chord ?? null, ambiguous });
  }
  // 같은 화음이 이어지면 병합
  const merged: Segment[] = [];
  for (const sg of segments) {
    const last = merged[merged.length - 1];
    if (last && sg.chord && last.chord && chordSymbol(last.chord) === chordSymbol(sg.chord)) { last.endBeat = sg.endBeat; last.notes = [...new Set([...last.notes, ...sg.notes])].sort((a, b) => a - b); continue; }
    if (!sg.chord && last && !last.chord) { last.endBeat = sg.endBeat; continue; }
    merged.push({ ...sg });
  }
  const bassLine = merged.filter((s) => s.bass !== null).map((s) => ({ beat: s.startBeat, midi: s.bass! }));
  const chords = merged.filter((s) => s.chord).map((s) => s.chord!);
  const durs = merged.filter((s) => s.chord).map((s) => s.endBeat - s.startBeat);
  const progression = chords.length ? analyzeProgression(chords, { key, durations: durs }) : null;
  const tracks = [...new Set(m.notes.map((n) => n.track))].map((t) => {
    const ns = m.notes.filter((n) => n.track === t);
    return { index: t, name: m.trackNames[t] || `트랙 ${t + 1}`, notes: ns.length, range: [Math.min(...ns.map((n) => n.midi)), Math.max(...ns.map((n) => n.midi))] as [number, number] };
  });
  return { bpm: firstBpm(m), timeSig: ts, ppq, keyEstimates, key, keyFromFile, segments: merged, bassLine, progression, notesCount: notes.length, tracks, warnings };
}

export const describeKeyEstimate = (e: KeyEstimate) => `${keyName(e.key)} (r=${e.r.toFixed(2)})`;
export const pcOfNote = pc;
