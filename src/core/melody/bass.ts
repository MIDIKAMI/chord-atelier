// 베이스 라인 생성기. 화음 이벤트(시작·길이)로부터 유형별 베이스 음표를 만든다.
import { type Chord, chordTones, bassOf } from '../harmony/chord';
import { pc, mod, midiOf } from '../theory/pitch';
import { place } from '../voicing/voicing';
import { type Key, keyScale } from '../theory/key';

export type BassType = 'root' | 'rootFifth' | 'octave' | 'eighth' | 'walking' | 'pedal' | 'approach' | 'arpeggio' | 'descending';
export const BASS_TYPES: { id: BassType; ko: string; desc: string }[] = [
  { id: 'root', ko: '루트(온음표)', desc: '화음마다 베이스음(슬래시 포함)을 길게 친다. 가장 기본.' },
  { id: 'eighth', ko: '8분 루트', desc: '루트를 8분음표로 반복. 록·J-POP·애니송의 드라이브감.' },
  { id: 'octave', ko: '옥타브', desc: '루트와 옥타브 위를 번갈아. 디스코·시티팝·J-Core.' },
  { id: 'rootFifth', ko: '루트–5도', desc: '박마다 루트와 5음을 번갈아. 컨트리·행진곡·발라드 2박 느낌.' },
  { id: 'arpeggio', ko: '아르페지오', desc: '근음–3음–5음–3음. 피아노 왼손 패턴.' },
  { id: 'approach', ko: '어프로치', desc: '루트를 치고 마지막 박에 다음 루트의 반음 아래/위에서 접근.' },
  { id: 'walking', ko: '워킹', desc: '4분음표로 화음톤·음계음·반음 어프로치를 섞어 다음 근음으로 걸어간다.' },
  { id: 'descending', ko: '하행 라인', desc: '가능하면 화음 구성음 중 이전 베이스에서 가장 가까운 아래 음을 골라 순차 하행에 가깝게.' },
  { id: 'pedal', ko: '페달', desc: '첫 화음의 베이스음(대개 으뜸음)을 계속 유지. 화음이 위에서 바뀐다.' },
];

export interface BassNote { midi: number; start: number; dur: number; vel: number }
export interface ChordSpanIn { chord: Chord; start: number; dur: number }

const LOW = 33; // A1
const near = (pcv: number, target: number) => { let m = target + mod(pcv - target, 12); if (m - target > 6) m -= 12; return Math.max(28, Math.min(52, m)); };

export function generateBass(spans: ChordSpanIn[], type: BassType, k?: Key): BassNote[] {
  const out: BassNote[] = [];
  let prev = midiOf(place(spans[0] ? bassOf(spans[0].chord) : { letter: 0, acc: 0 }, LOW));
  const pedal = prev;
  spans.forEach((s, i) => {
    const c = s.chord;
    const tones = chordTones(c).map(pc);
    const root = near(pc(bassOf(c)), prev);
    const next = spans[i + 1];
    const nextRoot = next ? near(pc(bassOf(next.chord)), root) : root;
    const fifth = tones[2] !== undefined ? root + mod(tones[2] - pc(c.root), 12) : root + 7;
    const third = tones[1] !== undefined ? root + mod(tones[1] - pc(c.root), 12) : root + 4;
    const beats = Math.max(1, Math.round(s.dur));
    const push = (midi: number, start: number, dur: number, vel = 92) => out.push({ midi, start, dur, vel });
    switch (type) {
      case 'root': push(root, s.start, s.dur); break;
      case 'pedal': push(pedal, s.start, s.dur, 85); break;
      case 'eighth': for (let t = 0; t < s.dur - 1e-9; t += 0.5) push(root, s.start + t, 0.45, t % 1 === 0 ? 96 : 78); break;
      case 'octave': for (let t = 0; t < s.dur - 1e-9; t += 0.5) push(t % 1 === 0 ? root : root + 12, s.start + t, 0.45, t % 1 === 0 ? 96 : 84); break;
      case 'rootFifth': for (let b = 0; b < beats; b++) push(b % 2 === 0 ? root : fifth > root + 7 ? fifth - 12 : fifth, s.start + b, Math.min(1, s.dur - b) * 0.95); break;
      case 'arpeggio': { const pat = [root, third, fifth, third]; for (let b = 0; b < beats; b++) push(pat[b % 4], s.start + b, Math.min(1, s.dur - b) * 0.95); break; }
      case 'approach': {
        if (beats >= 2) { push(root, s.start, s.dur - 1); push(nextRoot + (nextRoot > root ? -1 : 1), s.start + s.dur - 1, 0.95, 80); }
        else push(root, s.start, s.dur);
        break;
      }
      case 'walking': {
        // 1박: 근음, 중간: 화음톤/음계음, 마지막 박: 다음 근음으로의 반음 접근
        const scalePcs = k ? keyScale(k).map(pc) : tones;
        const line: number[] = [root];
        const dir = nextRoot >= root ? 1 : -1;
        for (let b = 1; b < beats - 1; b++) {
          const target = root + dir * b * 2;
          const cands = [...new Set([...tones, ...scalePcs])].map((p) => near(p, target));
          line.push(cands.sort((a, c2) => Math.abs(a - target) - Math.abs(c2 - target))[0]);
        }
        if (beats >= 2) line.push(nextRoot - dir);
        line.forEach((m, b) => push(m, s.start + b, 0.95, b === 0 ? 96 : 84));
        break;
      }
      case 'descending': {
        const cands = tones.map((p) => near(p, prev - 2)).filter((m) => m <= prev);
        const m = i === 0 ? root : (cands.sort((a, b) => b - a)[0] ?? root);
        push(m, s.start, s.dur);
        prev = m;
        return;
      }
    }
    prev = root;
  });
  return out;
}
