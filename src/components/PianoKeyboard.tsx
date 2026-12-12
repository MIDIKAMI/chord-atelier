// 공통 피아노 건반: 음 이름/옥타브 표시, 강조, 구성음 역할별 색, 클릭 재생, 범위 이동, 가로 스크롤.
import { useSettings } from '../state/stores';
import { useMemo, useRef, useEffect, useState } from 'react';
import { midiName } from '../core/theory/pitch';
import { audio } from '../audio/engine';

const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const ROLE_COLOR: Record<string, string> = { R: '#ff6b81', '3': '#ffc65c', '♭3': '#ffc65c', '5': '#6aa8ff', '♭5': '#6aa8ff', '♯5': '#6aa8ff', '7': '#4fd1a5', '♭7': '#4fd1a5', '°7': '#4fd1a5', '6': '#4fd1a5', T: '#c38bff' };

export interface KeyboardProps {
  highlight?: number[]; bass?: number | null; roles?: Record<number, string>; marked?: number[]; low?: number; high?: number;
  onNote?: (m: number) => void; playOnClick?: boolean; height?: number; showNames?: boolean; compact?: boolean; label?: string;
}

export function PianoKeyboard({ highlight = [], bass = null, roles = {}, marked = [], low: lowP = 36, high: highP = 84, onNote, playOnClick = true, height = 110, showNames: showNamesP, compact = false, label }: KeyboardProps) {
  const showNamesSetting = useSettings((st) => st.s.showNoteNames);
  const showNames = showNamesP ?? showNamesSetting;
  const [shift, setShift] = useState(0);
  const low = lowP + shift, high = highP + shift;
  const whites = useMemo(() => { const w: number[] = []; for (let m = low; m <= high; m++) if (!isBlack(m)) w.push(m); return w; }, [low, high]);
  const ref = useRef<HTMLDivElement>(null);
  const hl = new Set(highlight);
  const mk = new Set(marked);
  const ww = compact ? 18 : 26;
  // 강조된 음이 보이도록 스크롤
  useEffect(() => {
    if (!ref.current || !highlight.length) return;
    const min = Math.min(...highlight);
    const idx = whites.findIndex((w) => w >= min);
    const x = idx * ww;
    const el = ref.current;
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 80) el.scrollTo?.({ left: Math.max(0, x - 60), behavior: 'smooth' });
  }, [highlight, whites, ww]);
  const press = (m: number) => { if (playOnClick) audio.playNotes([m], { dur: 1 }); onNote?.(m); };
  const color = (m: number) => {
    if (!hl.has(m)) return null;
    const r = roles[m];
    return r ? ROLE_COLOR[r] ?? '#b9a3ff' : m === bass ? '#ff9d5c' : '#b9a3ff';
  };
  return (
    <div className="select-none">
      <div className="mb-1 flex items-center gap-2 text-xs text-sub">
        <button className="btn-ghost" aria-label="옥타브 아래로" onClick={() => setShift((s) => Math.max(-24, s - 12))}>◀ 옥타브</button>
        <span className="font-mono">{midiName(low)}–{midiName(high)}</span>
        <button className="btn-ghost" aria-label="옥타브 위로" onClick={() => setShift((s) => Math.min(24, s + 12))}>옥타브 ▶</button>
        {label && <span className="ml-auto truncate font-semibold text-text">{label}</span>}
      </div>
      <div ref={ref} className="scroll-thin overflow-x-auto rounded-lg border border-line bg-black/40">
        <div className="relative" style={{ width: whites.length * ww, height }}>
          {whites.map((m, i) => {
            const c = color(m);
            return (
              <button key={m} aria-label={midiName(m)} onPointerDown={(e) => { e.preventDefault(); press(m); }}
                className="absolute top-0 flex flex-col items-center justify-end rounded-b-md border border-black/40 pb-1 text-[10px] text-zinc-500 transition-colors"
                style={{ left: i * ww, width: ww, height, background: c ?? (mk.has(m) ? '#e6dcff' : '#f7f4fb') }}>
                {showNames && (m % 12 === 0 ? <span className="font-semibold text-zinc-700">{midiName(m)}</span> : hl.has(m) ? <span className="font-semibold text-zinc-900">{midiName(m).replace(/-?\d+$/, '')}</span> : null)}
              </button>
            );
          })}
          {Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(isBlack).map((m) => {
            const wi = whites.findIndex((w) => w > m);
            const c = color(m);
            const bw = ww * 0.62;
            return (
              <button key={m} aria-label={midiName(m)} onPointerDown={(e) => { e.preventDefault(); press(m); }}
                className="absolute top-0 z-10 flex items-end justify-center rounded-b-md pb-1 text-[9px]"
                style={{ left: wi * ww - bw / 2, width: bw, height: height * 0.6, background: c ?? (mk.has(m) ? '#7352b5' : '#1d1828'), color: c ? '#111' : '#aaa' }}>
                {showNames && hl.has(m) ? midiName(m).replace(/-?\d+$/, '') : ''}
              </button>
            );
          })}
        </div>
      </div>
      {Object.keys(roles).length > 0 && (
        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-sub">
          {[...new Set(Object.values(roles))].map((r) => (<span key={r} className="inline-flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: ROLE_COLOR[r] ?? '#b9a3ff' }} />{r}</span>))}
        </div>
      )}
    </div>
  );
}
