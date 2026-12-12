// 전조: 공통화음, 피벗 후보, 전조 유형별 경로와 근거.
import { pc, mod, noteName } from '../theory/pitch';
import { iv, transpose } from '../theory/interval';
import { type Key, keyName, relative, parallel, signature } from '../theory/key';
import { type Chord, chordPcs, chordSymbol } from '../harmony/chord';
import { chordFromRoman, romanNumeral, interpret, FN_KO, type Fn } from '../harmony/roman';

const DIATONIC_MAJOR = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'];
const DIATONIC_MINOR = ['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII', 'vii°', 'i7', 'iiø7', 'IIImaj7', 'iv7', 'V7', 'VImaj7', 'VII7', 'vii°7'];

export function diatonicChords(k: Key, sevenths = false): Chord[] {
  const list = (k.mode === 'major' ? DIATONIC_MAJOR : DIATONIC_MINOR).filter((r) => sevenths || !/7/.test(r));
  return list.map((r) => chordFromRoman(k, r));
}

export interface CommonChord { chord: Chord; symbol: string; romanFrom: string; romanTo: string; fnFrom: Fn[]; fnTo: Fn[]; pivotScore: number; reasons: string[] }

/** 두 조에 모두 다이아토닉인 화음 (철자가 아니라 pitch class 집합으로 비교) */
export function commonChords(from: Key, to: Key, sevenths = false): CommonChord[] {
  const a = diatonicChords(from, sevenths), b = diatonicChords(to, sevenths);
  const out: CommonChord[] = [];
  for (const c of a) {
    const set = chordPcs(c).sort().join();
    const match = b.find((x) => chordPcs(x).sort().join() === set && pc(x.root) === pc(c.root));
    if (!match) continue;
    const ia = interpret(from, c)[0], ib = interpret(to, match)[0];
    // 목표 조에서 서브도미넌트이면 피벗으로 가장 좋다(새 조의 SD→D→T로 바로 이어짐)
    let score = 1;
    const reasons: string[] = [];
    if (ib.functions.includes('SD')) { score += 2; reasons.push('새 조에서 서브도미넌트라 곧바로 V→I로 이어질 수 있다.'); }
    if (ib.functions.includes('D')) { score -= 0.5; reasons.push('새 조의 도미넌트라 피벗이 아니라 바로 전조 신호가 된다.'); }
    if (ia.functions.includes('T')) { score += 0.5; reasons.push('원래 조에서 토닉 계열이라 자연스럽게 등장시킬 수 있다.'); }
    out.push({ chord: c, symbol: chordSymbol(c), romanFrom: ia.roman, romanTo: romanNumeral(to, match), fnFrom: ia.functions, fnTo: ib.functions, pivotScore: score, reasons });
  }
  return out.sort((x, y) => y.pivotScore - x.pivotScore);
}

export type ModType = 'pivot' | 'dominant' | 'semitone' | 'wholetone' | 'relative' | 'parallel' | 'direct' | 'sequential' | 'commonTone';
export const MOD_TYPES: { id: ModType; ko: string; desc: string }[] = [
  { id: 'pivot', ko: '공통화음(피벗) 전조', desc: '두 조에 모두 있는 화음을 다리로 삼는다. 가장 매끄럽다.' },
  { id: 'dominant', ko: '도미넌트 전조', desc: '새 조의 V7(또는 ii–V)을 직접 들려준다.' },
  { id: 'semitone', ko: '반음 전조', desc: '마지막 후렴을 반음 올리는 팝의 단골 기법. 새 조의 V7로 준비하거나 직접 올린다.' },
  { id: 'wholetone', ko: '온음 전조', desc: '온음 위로. 반음보다 밝고 크게 들뜨는 느낌.' },
  { id: 'relative', ko: '관계조 전조', desc: '조표가 같은 장조↔단조. 공통음이 가장 많다.' },
  { id: 'parallel', ko: '병행조 전조', desc: '같은 으뜸음의 장조↔단조. 색만 바뀐다.' },
  { id: 'direct', ko: '갑작스러운(직접) 전조', desc: '준비 없이 새 조의 I로. 섹션 경계에서 효과적.' },
  { id: 'sequential', ko: '순차적(반복) 전조', desc: '같은 패턴을 다른 음높이에서 반복해 조를 옮긴다.' },
  { id: 'commonTone', ko: '공통음 전조', desc: '앞 화음과 새 조 화음이 한 음을 공유하도록 이어 크로매틱하게 이동.' },
];

export interface ModRoute { type: ModType; chords: Chord[]; labels: string[]; boundary: number; evidence: string[] }

export function relationOf(from: Key, to: Key): string {
  const d = mod(pc(to.tonic) - pc(from.tonic), 12);
  const sig = signature(to) - signature(from);
  if (d === 0) return from.mode === to.mode ? '같은 조' : '병행조';
  const rel = relative(from);
  if (pc(rel.tonic) === pc(to.tonic) && rel.mode === to.mode) return '관계조';
  if (Math.abs(sig) === 1) return '근친조(조표 1개 차이)';
  const names: Record<number, string> = { 1: '반음 위', 2: '온음 위', 3: '단3도 위', 4: '장3도 위', 5: '완전4도 위', 6: '트라이톤', 7: '완전5도 위', 8: '단6도 위', 9: '장6도 위', 10: '단7도 위', 11: '반음 아래' };
  return `${names[d]} (조표 ${sig > 0 ? '+' : ''}${sig})`;
}

/** 전조 경로를 만든다. 원래 조 프레이즈(T–SD–D–T 일부) + 연결부 + 새 조 확정(V–I) */
export function modulationRoute(from: Key, to: Key, type: ModType): ModRoute {
  const I = (k: Key) => chordFromRoman(k, k.mode === 'major' ? 'I' : 'i');
  const IV = (k: Key) => chordFromRoman(k, k.mode === 'major' ? 'IV' : 'iv');
  const V7 = (k: Key) => chordFromRoman(k, 'V7');
  const ii = (k: Key) => chordFromRoman(k, k.mode === 'major' ? 'ii7' : 'iiø7');
  const lab = (k: Key, c: Chord) => `${keyShortName(k)}: ${romanNumeral(k, c)}`;
  const intro = [I(from), IV(from)];
  const evidence: string[] = [`관계: ${relationOf(from, to)}`];
  let chords: Chord[] = [];
  let labels: string[] = [];
  let boundary = 2;
  switch (type) {
    case 'pivot': {
      const cc = commonChords(from, to);
      if (cc.length) {
        const p = cc[0];
        chords = [I(from), p.chord, ii(to), V7(to), I(to)];
        labels = [lab(from, I(from)), `피벗 ${p.romanFrom} = ${p.romanTo}`, lab(to, ii(to)), lab(to, V7(to)), lab(to, I(to))];
        boundary = 1;
        evidence.push(`공통화음 ${cc.length}개: ${cc.map((c) => c.symbol).join(', ')}`, `피벗 ${p.symbol}: 원래 조 ${p.romanFrom}(${p.fnFrom.map((f) => FN_KO[f]).join('/')}), 새 조 ${p.romanTo}(${p.fnTo.map((f) => FN_KO[f]).join('/')})`, ...p.reasons);
      } else {
        evidence.push('두 조 사이에 공통 다이아토닉 화음이 없다(먼 관계). 도미넌트 전조나 공통음 전조를 고려하자.');
        return modulationRoute(from, to, 'dominant');
      }
      break;
    }
    case 'dominant':
      chords = [...intro, ii(to), V7(to), I(to)];
      labels = [...intro.map((c) => lab(from, c)), lab(to, ii(to)), lab(to, V7(to)), lab(to, I(to))];
      evidence.push(`새 조의 ii–V7(${chordSymbol(ii(to))}–${chordSymbol(V7(to))})이 이끎음 ${noteName(transpose(to.tonic, iv('m2'), -1))}을(를) 들려주어 새 으뜸음을 확정한다.`);
      break;
    case 'semitone':
    case 'wholetone':
    case 'relative':
    case 'parallel':
      chords = [...intro, V7(from), V7(to), I(to)];
      labels = [...intro.map((c) => lab(from, c)), lab(from, V7(from)), lab(to, V7(to)), lab(to, I(to))];
      boundary = 3;
      if (type === 'parallel') evidence.push('으뜸음이 같아 3음, 6음, 7음만 바뀐다. 같은 V7이 양쪽 조에 쓰인다.');
      if (type === 'relative') evidence.push('조표가 같아 대부분의 화음을 공유한다. 새 조의 V7에 있는 이끎음 하나가 전조를 알린다.');
      if (type === 'semitone') evidence.push('원래 조 V7 뒤 새 조 V7로 바로 이동하는 “트럭 드라이버” 방식. 공통음이 적어 효과가 크다.');
      if (type === 'wholetone') evidence.push('온음 위 전조. V7에서 새 조 V7로의 근음 이동은 온음.');
      break;
    case 'direct':
      chords = [...intro, V7(from), I(from), I(to)];
      labels = [...intro.map((c) => lab(from, c)), lab(from, V7(from)), lab(from, I(from)), lab(to, I(to))];
      boundary = 4;
      evidence.push('준비 화음 없이 새 조 I로 들어간다. 섹션의 경계(후렴 시작 등)에 두면 자연스럽다.');
      break;
    case 'sequential': {
      const step = mod(pc(to.tonic) - pc(from.tonic), 12);
      const mid: Key = { tonic: transpose(from.tonic, { num: 2, semis: Math.round(step / 2) }), mode: from.mode };
      chords = [ii(from), V7(from), I(from), ii(mid), V7(mid), I(mid), ii(to), V7(to), I(to)];
      labels = [ii(from), V7(from), I(from)].map((c) => lab(from, c)).concat([ii(mid), V7(mid), I(mid)].map((c) => lab(mid, c)), [ii(to), V7(to), I(to)].map((c) => lab(to, c)));
      boundary = 3;
      evidence.push(`ii–V–I 패턴을 ${keyName(from)} → ${keyName(mid)} → ${keyName(to)}로 옮겨 반복한다.`);
      break;
    }
    case 'commonTone': {
      const a = I(from), b = I(to);
      const common = chordPcs(a).filter((p) => chordPcs(b).includes(p));
      chords = [...intro, a, b, V7(to), I(to)];
      labels = [...intro.map((c) => lab(from, c)), lab(from, a), lab(to, b), lab(to, V7(to)), lab(to, I(to))];
      boundary = 3;
      evidence.push(common.length ? `${chordSymbol(a)}와 ${chordSymbol(b)}가 공통음 ${common.length}개를 유지한다. 그 음을 위 성부에 두면 이동이 자연스럽다.` : '두 으뜸화음 사이에 공통음이 없다. 이 유형은 3도 관계 조(크로매틱 미디언트)에서 효과가 크다.');
      break;
    }
  }
  // 근거: 경계에서의 베이스 이동과 공통음
  if (chords[boundary - 1] && chords[boundary]) {
    const a = chords[boundary - 1], b = chords[boundary];
    const ct = chordPcs(a).filter((p) => chordPcs(b).includes(p)).length;
    let bm = mod(pc(b.bass ?? b.root) - pc(a.bass ?? a.root), 12); if (bm > 6) bm -= 12;
    evidence.push(`경계 ${chordSymbol(a)} → ${chordSymbol(b)}: 공통음 ${ct}개, 베이스 ${bm > 0 ? '+' : ''}${bm}반음`);
  }
  return { type, chords, labels, boundary, evidence };
}

const keyShortName = (k: Key) => noteName(k.tonic) + (k.mode === 'minor' ? 'm' : '');
export const parallelKey = parallel;
