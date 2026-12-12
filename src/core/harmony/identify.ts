// pitch class 집합(+베이스)에서 코드 이름 후보를 순위대로 찾는다. MIDI 분석과 건반 입력에 쓴다.
import { mod, pc, type Note, defaultSpelling } from '../theory/pitch';
import { type Key, spellPc } from '../theory/key';
import { type Chord, QUALITIES, chordIntervals, chordSymbol } from './chord';
import { iv } from '../theory/interval';

export interface Candidate { chord: Chord; symbol: string; score: number; missing: number[]; extra: number[]; reasons: string[] }

// 인식 대상에서 제외할 복잡한 품질 (후보가 너무 많아지는 것을 막는다)
const RECOG = QUALITIES.filter((q) => !['7b9b13', 'maj11', '11', '7alt'].includes(q.id));

/**
 * pcs: 울리는 pitch class들. weights: 각 pc의 비중(길이·세기). bass: 가장 낮은 음의 pc.
 * 점수 = 맞은 음 비중 − 빠진 필수음 벌점 − 남는 음 벌점 + 베이스 보너스 + 단순함 보너스
 */
export function identify(pcs: number[], opts: { bass?: number; weights?: Map<number, number>; key?: Key; limit?: number } = {}): Candidate[] {
  const set = new Set(pcs.map((p) => mod(p, 12)));
  if (set.size === 0) return [];
  const w = (p: number) => opts.weights?.get(p) ?? 1;
  const total = [...set].reduce((a, p) => a + w(p), 0);
  const out: Candidate[] = [];
  for (let root = 0; root < 12; root++) {
    if (!set.has(root)) continue; // 근음 생략 코드는 다루지 않는다(루트리스는 별도)
    for (const q of RECOG) {
      const ivs = q.intervals.map(iv);
      const qpcs = ivs.map((i) => mod(root + i.semis, 12));
      const required = ivs.filter((i) => !(q.omittable ?? []).includes(((i.num - 1) % 7) + 1)).map((i) => mod(root + i.semis, 12));
      const missing = required.filter((p) => !set.has(p));
      if (missing.length > 1 || (missing.length === 1 && qpcs.length <= 3)) continue;
      const extra = [...set].filter((p) => !qpcs.includes(p));
      const hit = [...set].filter((p) => qpcs.includes(p)).reduce((a, p) => a + w(p), 0);
      let score = hit / total - missing.length * 0.35 - extra.reduce((a, p) => a + w(p), 0) / total * 0.9;
      const reasons: string[] = [];
      if (opts.bass !== undefined) {
        if (opts.bass === root) { score += 0.12; reasons.push('베이스가 근음'); }
        else if (qpcs.includes(opts.bass)) { score += 0.02; reasons.push('베이스가 구성음(전위)'); }
        else score -= 0.05;
      }
      score -= (qpcs.length - 3) * 0.015; // 같은 설명력이면 단순한 쪽
      if (q.family === 'power') score -= 0.1;
      const rootNote: Note = opts.key ? spellPc(opts.key, root) : defaultSpelling(root);
      const chord: Chord = { root: rootNote, quality: q.id, alts: [] };
      // 철자를 구성음 기준으로 맞춘 베이스
      if (opts.bass !== undefined && opts.bass !== root) {
        const t = chordIntervals(chord).find((i) => mod(root + i.semis, 12) === opts.bass);
        chord.bass = t ? { ...transposeNote(rootNote, t.num, t.semis) } : opts.key ? spellPc(opts.key, opts.bass) : defaultSpelling(opts.bass);
      }
      if (missing.length) reasons.push(`필수 구성음 ${missing.length}개 없음`);
      if (extra.length) reasons.push(`구성음 밖의 음 ${extra.length}개`);
      out.push({ chord, symbol: chordSymbol(chord), score, missing, extra, reasons });
    }
  }
  out.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.symbol) ? false : (seen.add(c.symbol), true))).slice(0, opts.limit ?? 6);
}

function transposeNote(n: Note, num: number, semis: number): Note {
  const letter = mod(n.letter + num - 1, 7);
  const target = mod(pc(n) + semis, 12);
  const LP = [0, 2, 4, 5, 7, 9, 11];
  let acc = mod(target - LP[letter], 12);
  if (acc > 6) acc -= 12;
  return { letter: letter as Note['letter'], acc };
}

export const identifyMidi = (midis: number[], key?: Key) => {
  if (!midis.length) return [];
  const bass = Math.min(...midis);
  return identify(midis.map((m) => mod(m, 12)), { bass: mod(bass, 12), key });
};
