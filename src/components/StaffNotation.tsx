// 큰보표(높은음자리 + 낮은음자리) SVG 렌더러. 철자 그대로(이명동음 구분) 그린다.
import { type Pitch, midiOf, accString } from '../core/theory/pitch';
import { type Key, signatureNotes } from '../core/theory/key';

export interface StaffColumn { pitches: Pitch[]; top?: string; bottom?: string; colors?: Record<number, string>; id?: string }
interface Props { columns: StaffColumn[]; keySig?: Key; active?: number | null; selected?: string[]; onColumn?: (i: number) => void; colWidth?: number; showBar?: number[] }

const STEP = 5; // 반 칸(한 도수) 높이
const stepIndex = (p: Pitch) => p.octave * 7 + p.letter;
const TREBLE_TOP = 38; // F5
const BASS_TOP = 26; // A3
const TREBLE_Y0 = 40, BASS_Y0 = TREBLE_Y0 + 8 * STEP + 70;
const yTreble = (s: number) => TREBLE_Y0 + (TREBLE_TOP - s) * STEP;
const yBass = (s: number) => BASS_Y0 + (BASS_TOP - s) * STEP;
const SHARP_T = [38, 35, 39, 36, 33, 37, 34];
const FLAT_T = [34, 37, 33, 36, 32, 35, 31];

export function StaffNotation({ columns, keySig, active = null, selected = [], onColumn, colWidth = 64, showBar = [] }: Props) {
  const sig = keySig ? signatureNotes(keySig) : [];
  const sharp = sig.length && sig[0].acc > 0;
  const sigAcc = new Map(sig.map((n) => [n.letter, n.acc]));
  const left = 70 + sig.length * 9;
  const width = left + columns.length * colWidth + 20;
  const height = BASS_Y0 + 8 * STEP + 50;
  const lines = (y0: number) => Array.from({ length: 5 }, (_, i) => y0 + i * 2 * STEP);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="block" role="img" aria-label="악보">
      <rect width={width} height={height} fill="#f7f4fb" rx={8} />
      {[TREBLE_Y0, BASS_Y0].map((y0) => lines(y0).map((y) => <line key={`${y0}-${y}`} x1={10} x2={width - 10} y1={y} y2={y} stroke="#555" strokeWidth={1} />))}
      <line x1={10} x2={10} y1={TREBLE_Y0} y2={BASS_Y0 + 8 * STEP} stroke="#555" strokeWidth={2} />
      <line x1={width - 10} x2={width - 10} y1={TREBLE_Y0} y2={BASS_Y0 + 8 * STEP} stroke="#555" strokeWidth={2} />
      <text x={16} y={TREBLE_Y0 + 6 * STEP + 9} fontSize={58} fill="#222" fontFamily="serif">𝄞</text>
      <text x={18} y={BASS_Y0 + 2 * STEP + 18} fontSize={40} fill="#222" fontFamily="serif">𝄢</text>
      {sig.map((_n, i) => {
        const ts = sharp ? SHARP_T[i] : FLAT_T[i];
        return [<text key={'t' + i} x={56 + i * 9} y={yTreble(ts) + 5} fontSize={17} fill="#222">{sharp ? '♯' : '♭'}</text>,
          <text key={'b' + i} x={56 + i * 9} y={yBass(ts - 14) + 5} fontSize={17} fill="#222">{sharp ? '♯' : '♭'}</text>];
      })}
      {showBar.map((ci) => <line key={'bar' + ci} x1={left + ci * colWidth - 6} x2={left + ci * colWidth - 6} y1={TREBLE_Y0} y2={BASS_Y0 + 8 * STEP} stroke="#888" />)}
      {columns.map((col, ci) => {
        const x = left + ci * colWidth + colWidth / 2;
        const isActive = active === ci;
        const isSel = col.id && selected.includes(col.id);
        const sorted = col.pitches.slice().sort((a, b) => midiOf(a) - midiOf(b));
        const notes = sorted.map((p) => {
          const s = stepIndex(p);
          const inTreble = midiOf(p) >= 60;
          return { p, s, inTreble, y: inTreble ? yTreble(s) : yBass(s) };
        });
        // 2도 간격 음머리는 옆으로 비킨다
        const offsets = notes.map(() => 0);
        for (let i = 1; i < notes.length; i++) if (notes[i].inTreble === notes[i - 1].inTreble && notes[i].s - notes[i - 1].s === 1 && offsets[i - 1] === 0) offsets[i] = 11;
        let accCount = 0;
        return (
          <g key={ci} onClick={() => onColumn?.(ci)} style={{ cursor: onColumn ? 'pointer' : 'default' }}>
            <rect x={x - colWidth / 2 + 2} y={8} width={colWidth - 4} height={height - 16} rx={6} fill={isActive ? '#b9a3ff55' : isSel ? '#7352b533' : 'transparent'} />
            {col.top && <text x={x} y={22} textAnchor="middle" fontSize={13} fontWeight={700} fill="#30264c">{col.top}</text>}
            {col.bottom && <text x={x} y={height - 14} textAnchor="middle" fontSize={12} fill="#5a4a85">{col.bottom}</text>}
            {notes.map((n, i) => {
              const x0 = x - 6 + offsets[i];
              const ledger: number[] = [];
              if (n.inTreble) { for (let s = 28; s >= n.s; s -= 2) ledger.push(s); for (let s = 40; s <= n.s; s += 2) ledger.push(s); }
              else { for (let s = 16; s >= n.s; s -= 2) ledger.push(s); for (let s = 28; s <= n.s; s += 2) ledger.push(s); }
              const keyAcc = sigAcc.get(n.p.letter) ?? 0;
              const showAcc = n.p.acc !== keyAcc;
              const accTxt = showAcc ? (n.p.acc === 0 ? '♮' : accString(n.p.acc)) : '';
              const ax = x0 - 13 - (showAcc ? (accCount++ % 3) * 9 : 0);
              const color = col.colors?.[midiOf(n.p)] ?? '#1a1530';
              return (
                <g key={i}>
                  {ledger.map((s) => <line key={s} x1={x0 - 4} x2={x0 + 16} y1={n.inTreble ? yTreble(s) : yBass(s)} y2={n.inTreble ? yTreble(s) : yBass(s)} stroke="#555" />)}
                  <ellipse cx={x0 + 6} cy={n.y} rx={6.2} ry={4.4} transform={`rotate(-20 ${x0 + 6} ${n.y})`} fill={color} />
                  {accTxt && <text x={ax} y={n.y + 5} fontSize={15} fill={color}>{accTxt}</text>}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
