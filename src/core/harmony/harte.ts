// Harte 표기(C:maj7, A:min/b3, C:(1,3,5,b7), N, X)와 내부 Chord 사이의 변환.
// 원본 표기는 코퍼스에 그대로 보존하고, 이 함수는 통일 표기를 만드는 데만 쓴다.
import { parseNotePrefix, type Note } from '../theory/pitch';
import { iv, transpose, type Interval } from '../theory/interval';
import { type Chord, QUALITIES, chordIntervals } from './chord';

const SHORTHAND: Record<string, string> = {
  maj: 'maj', min: 'min', dim: 'dim', aug: 'aug', maj7: 'maj7', min7: 'm7', '7': '7', dim7: 'dim7', hdim7: 'm7b5', minmaj7: 'mMaj7',
  maj6: '6', min6: 'm6', '9': '9', maj9: 'maj9', min9: 'm9', sus2: 'sus2', sus4: 'sus4', '11': '11', min11: 'm11', '13': '13', maj13: 'maj13', min13: 'm13', '5': '5', '1': '5',
};

const DEG_IV: Record<string, string> = {
  '1': 'P1', b2: 'm2', '2': 'M2', '#2': 'A2', b3: 'm3', '3': 'M3', '4': 'P4', '#4': 'A4', b5: 'd5', '5': 'P5', '#5': 'A5', b6: 'm6', '6': 'M6', bb7: 'd7', b7: 'm7', '7': 'M7',
  b9: 'm9', '9': 'M9', '#9': 'A9', '11': 'P11', '#11': 'A11', b13: 'm13', '13': 'M13',
};

function degreeToInterval(d: string): Interval {
  const name = DEG_IV[d];
  if (!name) throw new Error(`Harte 도수 오류: ${d}`);
  return iv(name);
}

export interface HarteResult { chord: Chord | null; noChord: boolean; unknown: boolean; exact: boolean; note?: string }

/** Harte 표기를 읽는다. 품질 표에 정확히 맞지 않으면 가장 가까운 품질 + exact=false */
export function parseHarte(s: string): HarteResult {
  const v = s.trim();
  if (v === 'N' || v === 'N.C.') return { chord: null, noChord: true, unknown: false, exact: true };
  if (v === 'X' || v === '') return { chord: null, noChord: false, unknown: true, exact: true };
  const m = /^([^:/(]+)(?::([^/(]*))?(?:\(([^)]*)\))?(?:\/(.+))?$/.exec(v);
  if (!m) throw new Error(`Harte 표기를 읽을 수 없습니다: ${s}`);
  const rp = parseNotePrefix(m[1]);
  if (!rp || rp.length !== m[1].length) throw new Error(`Harte 근음 오류: ${s}`);
  const root = rp.note;
  const sh = m[2] ?? (m[3] ? '' : 'maj');
  let ivs: Interval[];
  if (sh) {
    const qid = SHORTHAND[sh];
    if (!qid) throw new Error(`Harte 약어를 모릅니다: ${sh}`);
    ivs = QUALITIES.find((q) => q.id === qid)!.intervals.map(iv);
  } else ivs = [];
  if (m[3]) {
    for (const tok of m[3].split(',').map((x) => x.trim()).filter(Boolean)) {
      if (tok.startsWith('*')) {
        const rm = degreeToInterval(tok.slice(1));
        ivs = ivs.filter((i) => !(i.num === rm.num && i.semis === rm.semis));
      } else {
        const add = degreeToInterval(tok);
        if (!ivs.some((i) => i.num === add.num && i.semis === add.semis)) ivs.push(add);
      }
    }
  }
  if (!ivs.some((i) => i.num === 1)) ivs.unshift(iv('P1'));
  let bass: Note | undefined;
  if (m[4]) bass = transpose(root, degreeToInterval(m[4]));
  const { quality, exact } = matchQuality(ivs);
  const chord: Chord = { root, quality, alts: [] };
  if (bass && !(bass.letter === root.letter && bass.acc === root.acc)) chord.bass = bass;
  return { chord, noChord: false, unknown: false, exact, note: exact ? undefined : '구성음이 정의된 품질과 정확히 일치하지 않아 가장 가까운 품질로 근사함' };
}

function key(i: Interval) { return `${((i.num - 1) % 7) + 1}:${((i.semis % 12) + 12) % 12}`; }

function matchQuality(ivs: Interval[]): { quality: string; exact: boolean } {
  const want = new Set(ivs.map(key));
  let best = 'maj', bs = -Infinity, exact = false;
  for (const q of QUALITIES) {
    const have = new Set(q.intervals.map((n) => key(iv(n))));
    const inter = [...want].filter((x) => have.has(x)).length;
    const score = inter * 2 - (have.size - inter) * 1.5 - (want.size - inter) * 1.2;
    if (score > bs) { bs = score; best = q.id; exact = inter === want.size && inter === have.size; }
  }
  return { quality: best, exact };
}

/** 내부 화음을 Harte 표기로 */
export function toHarte(c: Chord): string {
  const q = QUALITIES.find((x) => x.id === c.quality)!;
  const rootName = noteNameAscii(c.root);
  let s: string;
  if (q.harte && !c.alts.length) s = `${rootName}:${q.harte}`;
  else {
    const degs = chordIntervals(c).filter((i) => i.num !== 1).map(harteDegree);
    s = `${rootName}:(${degs.join(',')})`;
  }
  if (c.bass) {
    const ivl = chordIntervals(c).find((i) => { const n = transpose(c.root, i); return n.letter === c.bass!.letter && n.acc === c.bass!.acc; });
    if (ivl) s += '/' + harteDegree(ivl);
  }
  return s;
}

function harteDegree(i: Interval): string {
  const entry = Object.entries(DEG_IV).find(([, n]) => { const x = iv(n); return x.num === i.num && x.semis === i.semis; });
  return entry ? entry[0] : String(i.num);
}

function noteNameAscii(n: Note) { return 'CDEFGAB'[n.letter] + (n.acc > 0 ? '#'.repeat(n.acc) : 'b'.repeat(-n.acc)); }
