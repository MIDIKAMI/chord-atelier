// 진행 전체 분석: 조성 추정, 화음별 해석(문맥 포함), 종지, 사용된 기법 요약.
import { pc, mod, noteName } from '../theory/pitch';
import { type Key, keyName, diatonicPcs, keyScale, PICK_MAJOR, PICK_MINOR, key as mkKey } from '../theory/key';
import { type Chord, chordPcs, chordSymbol, chordTones, isDominantQuality, triadKind } from '../harmony/chord';
import { interpret, type Interpretation, type Category, CATEGORY_KO, degreeOf, romanNumeral } from '../harmony/roman';

export interface KeyCandidate { key: Key; score: number; reasons: string[] }

/** 화음 진행에서 조성을 추정한다. 길이 가중 다이아토닉 적합도 + 시작/끝 으뜸화음 + V→I 해결. */
export function estimateKey(chords: Chord[], durations?: number[]): KeyCandidate[] {
  if (!chords.length) return [];
  const keys: Key[] = [...PICK_MAJOR.map((t) => mkKey(t, 'major')), ...PICK_MINOR.map((t) => mkKey(t, 'minor'))];
  const out: KeyCandidate[] = keys.map((k) => {
    const set = diatonicPcs(k);
    const natural = new Set(keyScale(k).map(pc));
    let fit = 0, total = 0;
    const reasons: string[] = [];
    chords.forEach((c, i) => {
      const w = durations?.[i] ?? 1;
      const pcs = chordPcs(c);
      const inScale = pcs.filter((p) => (k.mode === 'major' ? natural : set).has(p)).length / pcs.length;
      fit += inScale * w;
      total += w;
    });
    let score = fit / total;
    const tonicTriad = (c: Chord) => pc(c.root) === pc(k.tonic) && (k.mode === 'major' ? triadKind(c) === 'maj' : triadKind(c) === 'min');
    if (tonicTriad(chords[0])) { score += 0.08; reasons.push('첫 화음이 으뜸화음'); }
    if (tonicTriad(chords[chords.length - 1])) { score += 0.12; reasons.push('마지막 화음이 으뜸화음'); }
    let cadences = 0;
    for (let i = 0; i + 1 < chords.length; i++) {
      const a = chords[i], b = chords[i + 1];
      if (mod(pc(a.root) - pc(k.tonic), 12) === 7 && triadKind(a) === 'maj' && tonicTriad(b)) cadences++;
    }
    if (cadences) { score += 0.06 * Math.min(cadences, 3); reasons.push(`V→I 해결 ${cadences}회`); }
    // 단조는 V(장3화음)가 있으면 근거가 강해진다. 없고 관계 장조와 점수가 같으면 장조를 우선
    if (k.mode === 'minor') {
      const hasV = chords.some((c) => mod(pc(c.root) - pc(k.tonic), 12) === 7 && (triadKind(c) === 'maj' || isDominantQuality(c.quality)));
      if (hasV) { score += 0.03; reasons.push('이끎음을 가진 V가 있다'); } else score -= 0.02;
    }
    const tonicCount = chords.filter(tonicTriad).length;
    score += 0.02 * Math.min(tonicCount, 4);
    return { key: k, score, reasons };
  });
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 5);
}

export interface ChordAnalysis { index: number; chord: Chord; symbol: string; roman: string; tones: string[]; interpretations: Interpretation[]; diatonic: boolean }
export interface Cadence { at: number; type: 'authentic' | 'plagal' | 'half' | 'deceptive' | 'backdoor' | 'aeolian' | 'phrygian-half'; ko: string; detail: string; confidence: 'high' | 'medium' }
export interface ProgressionAnalysis {
  key: Key; keyCandidates: KeyCandidate[]; keyAmbiguous: boolean; chords: ChordAnalysis[]; cadences: Cadence[];
  techniques: { category: Category; ko: string; count: number; at: number[] }[]; summary: string[];
  bassMotion: { at: number; semis: number; kind: string }[];
}

export function analyzeProgression(chords: Chord[], opts: { key?: Key; durations?: number[] } = {}): ProgressionAnalysis {
  const cands = estimateKey(chords, opts.durations);
  const k = opts.key ?? cands[0]?.key ?? mkKey('C');
  const keyAmbiguous = !opts.key && cands.length > 1 && cands[0].score - cands[1].score < 0.03;
  const analyses: ChordAnalysis[] = chords.map((c, i) => {
    const interpretations = interpret(k, c, { prev: chords[i - 1], next: chords[i + 1] });
    return { index: i, chord: c, symbol: chordSymbol(c), roman: romanNumeral(k, c), tones: chordTones(c).map((n) => noteName(n)), interpretations, diatonic: interpretations.some((x) => x.category === 'diatonic') };
  });
  const cadences = detectCadences(k, chords);
  const tech = new Map<Category, number[]>();
  analyses.forEach((a) => {
    const top = a.interpretations.filter((x) => x.confidence !== 'low' && x.category !== 'diatonic');
    for (const t of top) tech.set(t.category, [...(tech.get(t.category) ?? []), a.index]);
  });
  const techniques = [...tech.entries()].map(([category, at]) => ({ category, ko: CATEGORY_KO[category], count: at.length, at }));
  const bassMotion = chords.slice(1).map((c, i) => {
    const a = pc(chords[i].bass ?? chords[i].root), b = pc(c.bass ?? c.root);
    let s = mod(b - a, 12); if (s > 6) s -= 12;
    const kind = s === 0 ? '유지(페달 가능)' : Math.abs(s) <= 2 ? (Math.abs(s) === 1 ? '반음 순차' : '온음 순차') : Math.abs(s) === 5 ? (s === 5 ? '4도 상행(=5도 하행, 강진행)' : '5도 상행(4도 하행)') : Math.abs(s) <= 4 ? '3도 이동' : '트라이톤';
    return { at: i + 1, semis: s, kind };
  });
  const summary: string[] = [];
  const nonDia = analyses.filter((a) => !a.diatonic).length;
  summary.push(`${keyName(k)}로 볼 때 ${chords.length}개 화음 중 ${chords.length - nonDia}개가 다이아토닉이다.`);
  if (keyAmbiguous) summary.push(`조성이 모호하다: ${cands.slice(0, 2).map((c) => keyName(c.key)).join(' 또는 ')}로 볼 수 있다.`);
  techniques.forEach((t) => summary.push(`${t.ko}: ${t.at.map((i) => `${i + 1}번째(${analyses[i].symbol})`).join(', ')}`));
  cadences.forEach((c) => summary.push(`${c.at}→${c.at + 1}번째: ${c.ko}`));
  const stepwise = bassMotion.filter((b) => Math.abs(b.semis) <= 2 && b.semis !== 0).length;
  if (bassMotion.length >= 3 && stepwise / bassMotion.length >= 0.6) summary.push('베이스가 대부분 순차로 움직인다(라인 클리셰나 순차 베이스 진행).');
  const fifths = bassMotion.filter((b) => b.semis === 5).length;
  if (bassMotion.length >= 3 && fifths / bassMotion.length >= 0.5) summary.push('근음이 주로 5도 하행한다(순환 진행, 강진행 중심).');
  return { key: k, keyCandidates: cands, keyAmbiguous, chords: analyses, cadences, techniques, summary, bassMotion };
}

export function detectCadences(k: Key, chords: Chord[]): Cadence[] {
  const out: Cadence[] = [];
  const deg = (c: Chord) => degreeOf(k, c.root);
  const isTonic = (c: Chord) => deg(c).deg === 1 && deg(c).alt === 0 && triadKind(c) !== 'dim';
  const isV = (c: Chord) => deg(c).deg === 5 && deg(c).alt === 0 && (triadKind(c) === 'maj' || isDominantQuality(c.quality));
  for (let i = 0; i + 1 < chords.length; i++) {
    const a = chords[i], b = chords[i + 1];
    const da = deg(a), db = deg(b);
    const last = i + 1 === chords.length - 1;
    if (isV(a) && isTonic(b)) out.push({ at: i + 1, type: 'authentic', ko: '정격종지(V→I)', detail: '딸림화음이 으뜸화음으로 해결한다. 최상성이 으뜸음이고 둘 다 기본위치면 완전정격종지(PAC)다.', confidence: 'high' });
    else if (da.deg === 4 && da.alt === 0 && isTonic(b)) out.push({ at: i + 1, type: 'plagal', ko: '변격종지(IV→I)', detail: '버금딸림화음에서 으뜸화음으로. iv→I(서브도미넌트 마이너)라면 더 애틋하다.', confidence: last ? 'high' : 'medium' });
    else if (isV(a) && db.deg === 6) out.push({ at: i + 1, type: 'deceptive', ko: '위종지(V→vi/♭VI)', detail: 'I을 기대하게 한 뒤 vi(또는 ♭VI)로 비켜 간다.', confidence: 'high' });
    else if (k.mode === 'major' && da.deg === 7 && da.alt === -1 && isTonic(b)) out.push({ at: i + 1, type: 'backdoor', ko: '♭VII→I 종지', detail: '믹솔리디안/백도어 종지. 이끎음 없이 온음 위로 올라가며 끝난다.', confidence: 'medium' });
    else if (k.mode === 'major' && da.deg === 6 && da.alt === -1 && i + 2 < chords.length && deg(chords[i + 1]).deg === 7 && deg(chords[i + 1]).alt === -1 && isTonic(chords[i + 2])) out.push({ at: i + 1, type: 'aeolian', ko: '♭VI→♭VII→I', detail: '차용화음 두 개로 으뜸화음에 오르는 진행(에올리안 종지). 게임·영화 음악에서 승리감 있는 마무리.', confidence: 'medium' });
    if (last && isV(b)) out.push({ at: i + 2, type: 'half', ko: '반종지(…→V)', detail: '딸림화음에서 멈춰 다음 프레이즈를 기다리게 한다.', confidence: 'high' });
    if (k.mode === 'minor' && da.deg === 4 && a.bass && degreeOf(k, a.bass).deg === 6 && isV(b)) out.push({ at: i + 1, type: 'phrygian-half', ko: '프리지안 반종지(iv⁶→V)', detail: '베이스가 ♭6→5로 반음 하행하는 단조 반종지.', confidence: 'high' });
  }
  return out;
}
