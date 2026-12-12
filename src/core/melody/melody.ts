// 멜로디 음을 화음과의 관계로 분류한다. 비화성음 종류는 앞뒤 음과 박 위치로 판정한다.
import { mod, pc, midiName } from '../theory/pitch';
import { type Chord, chordIntervals } from '../harmony/chord';
import { tensionsFor } from '../harmony/tension';
import { type Key } from '../theory/key';

export interface MNote { midi: number; start: number; dur: number }
export type NoteRole = 'chord-tone' | 'tension' | 'avoid' | 'passing' | 'neighbor' | 'appoggiatura' | 'escape' | 'suspension' | 'anticipation' | 'approach' | 'non-chord';
export const ROLE_KO: Record<NoteRole, string> = {
  'chord-tone': '코드톤', tension: '텐션', avoid: '어보이드 노트', passing: '경과음', neighbor: '보조음(이웃음)', appoggiatura: '앞꾸밈음(앱자지아투라)',
  escape: '이탈음(이스케이프 톤)', suspension: '계류음(서스펜션)', anticipation: '선행음(앤티시페이션)', approach: '어프로치 노트', 'non-chord': '비화성음',
};
export interface NoteAnalysis { note: MNote; chordIndex: number; role: NoteRole; degree: string; needsResolution: boolean; detail: string }

export interface ChordSpan { chord: Chord; start: number; dur: number }

const chordAt = (spans: ChordSpan[], t: number) => spans.findIndex((s) => t >= s.start - 1e-6 && t < s.start + s.dur - 1e-6);

function relTo(c: Chord, midi: number) {
  const rel = mod(midi - pc(c.root), 12);
  const ct = chordIntervals(c).find((i) => mod(i.semis, 12) === rel);
  return { rel, ct };
}

const DEG: Record<number, string> = { 0: 'R', 1: '♭9', 2: '9', 3: '♭3/♯9', 4: '3', 5: '11', 6: '♯11/♭5', 7: '5', 8: '♭13/♯5', 9: '13/6', 10: '♭7', 11: '7' };

export function analyzeMelody(notes: MNote[], spans: ChordSpan[], k?: Key, beatsPerBar = 4): NoteAnalysis[] {
  const sorted = notes.slice().sort((a, b) => a.start - b.start);
  return sorted.map((n, i) => {
    const ci = chordAt(spans, n.start);
    if (ci < 0) return { note: n, chordIndex: -1, role: 'non-chord' as NoteRole, degree: '', needsResolution: false, detail: '화음이 없는 구간' };
    const c = spans[ci].chord;
    const { rel, ct } = relTo(c, n.midi);
    const degree = ct ? DEG[rel] : DEG[rel];
    if (ct && ct.num <= 7) return { note: n, chordIndex: ci, role: 'chord-tone' as NoteRole, degree, needsResolution: false, detail: `${midiName(n.midi)}은(는) ${degree}음` };
    const prev = sorted[i - 1], next = sorted[i + 1];
    const strong = Math.abs((n.start % beatsPerBar)) < 1e-6 || Math.abs((n.start % 1)) < 1e-6 && (n.start % beatsPerBar) % 2 === 0;
    const stepFrom = prev ? Math.abs(n.midi - prev.midi) : 99;
    const stepTo = next ? Math.abs(next.midi - n.midi) : 99;
    const isCT = (m: number, at: number) => { const j = chordAt(spans, at); return j >= 0 && !!relTo(spans[j].chord, m).ct; };
    const nextCT = next ? isCT(next.midi, next.start) : false;
    const prevCT = prev ? isCT(prev.midi, prev.start) : false;
    // 텐션/어보이드 판정 (지속되는 비화성음)
    const tens = tensionsFor(c, k).find((t) => mod(pc(t.note) - pc(c.root), 12) === rel);
    // 앞 화음의 구성음이 같은 음으로 이어져 강박에서 부딪히면 계류
    if (prev && prev.midi === n.midi && strong && next && stepTo <= 2 && next.midi < n.midi) {
      return { note: n, chordIndex: ci, role: 'suspension', degree, needsResolution: true, detail: '앞 화음의 음을 같은 음으로 이어 강박에서 부딪힌 뒤 아래로 순차 해결한다.' };
    }
    if (next && chordAt(spans, next.start) !== ci && isCT(n.midi, next.start) && n.midi === next.midi) {
      return { note: n, chordIndex: ci, role: 'anticipation', degree, needsResolution: false, detail: '다음 화음의 구성음을 미리 낸다.' };
    }
    if (prev && next && stepFrom <= 2 && stepTo <= 2 && prevCT && nextCT) {
      const sameDir = Math.sign(n.midi - prev.midi) === Math.sign(next.midi - n.midi);
      if (sameDir) return { note: n, chordIndex: ci, role: 'passing', degree, needsResolution: false, detail: '두 코드톤 사이를 순차로 같은 방향으로 잇는다.' };
      if (prev.midi === next.midi) return { note: n, chordIndex: ci, role: 'neighbor', degree, needsResolution: false, detail: '코드톤에서 순차로 벗어났다가 같은 음으로 돌아온다.' };
    }
    if (strong && stepFrom > 2 && stepTo <= 2 && nextCT) {
      return { note: n, chordIndex: ci, role: 'appoggiatura', degree, needsResolution: true, detail: '도약으로 강박에 들어와 순차로 해결하는 강한 표정의 음.' };
    }
    if (stepFrom <= 2 && stepTo > 2 && prevCT && nextCT) {
      return { note: n, chordIndex: ci, role: 'escape', degree, needsResolution: false, detail: '순차로 벗어난 뒤 반대 방향으로 도약해 코드톤에 도착한다.' };
    }
    if (next && Math.abs(next.midi - n.midi) === 1 && nextCT && !strong) {
      return { note: n, chordIndex: ci, role: 'approach', degree, needsResolution: true, detail: '다음 코드톤으로 반음 접근한다.' };
    }
    if (tens && tens.status === 'available') return { note: n, chordIndex: ci, role: 'tension', degree, needsResolution: false, detail: `텐션 ${tens.label}: ${tens.reason}` };
    if (tens && tens.status === 'avoid') return { note: n, chordIndex: ci, role: 'avoid', degree, needsResolution: true, detail: `어보이드 ${tens.label}: ${tens.reason} 길게 두면 탁하게 들린다.` };
    return { note: n, chordIndex: ci, role: 'non-chord', degree, needsResolution: true, detail: '설명되는 비화성음 유형에 들지 않는다. 다음 음에서 코드톤으로 해결하는지 확인하자.' };
  });
}
