// DAW형 코드 타임라인: 마디/박 격자, 드래그 이동, 오른쪽 끝 드래그로 길이 조절, 다중 선택, 스냅, 재생 위치.
import { useRef, useState, useEffect } from 'react';
import { useLab } from '../state/stores';
import { type ChordEvent, beatsPerBar, projectKey, toChord, totalBeats, uid, fromChord } from '../model/project';
import { chordSymbol } from '../core/harmony/chord';
import { interpret, romanNumeral } from '../core/harmony/roman';
import { FN_COLOR, fnOf } from './ui';

interface Drag { kind: 'move' | 'resize'; ids: string[]; x0: number; orig: Record<string, { start: number; dur: number }>; moved: boolean }

export function ProgressionTimeline({ zoom, snap, onOpen }: { zoom: number; snap: number; onOpen?: (id: string) => void }) {
  const { project, selected, select, update, playhead } = useLab();
  const k = projectKey(project);
  const bpb = beatsPerBar(project);
  const total = Math.max(totalBeats(project), bpb * 4);
  const px = zoom; // 1박당 픽셀
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ghost, setGhost] = useState<Record<string, { start: number; dur: number }> | null>(null);
  const chords = project.chords.slice().sort((a, b) => a.start - b.start);
  const snapTo = (b: number) => Math.round(b / snap) * snap;

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const db = (e.clientX - drag.x0) / px;
      if (Math.abs(e.clientX - drag.x0) > 3) drag.moved = true;
      const g: Record<string, { start: number; dur: number }> = {};
      for (const id of drag.ids) {
        const o = drag.orig[id];
        if (drag.kind === 'move') g[id] = { start: Math.max(0, snapTo(o.start + db)), dur: o.dur };
        else g[id] = { start: o.start, dur: Math.max(snap, snapTo(o.dur + db)) };
      }
      setGhost(g);
    };
    const up = () => {
      if (ghost && drag.moved) {
        update((p) => {
          const cs = p.chords.map((c) => (ghost[c.id] ? { ...c, ...ghost[c.id] } : c));
          return { ...p, chords: resolveOverlaps(cs, drag.ids) };
        });
      }
      setDrag(null); setGhost(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  });

  const begin = (e: React.PointerEvent, c: ChordEvent, kind: Drag['kind']) => {
    e.stopPropagation();
    let ids = selected.includes(c.id) ? selected : [c.id];
    if (e.shiftKey || e.metaKey || e.ctrlKey) { ids = selected.includes(c.id) ? selected.filter((x) => x !== c.id) : [...selected, c.id]; select(ids); return; }
    if (!selected.includes(c.id)) select([c.id]);
    const orig = Object.fromEntries(project.chords.filter((x) => ids.includes(x.id)).map((x) => [x.id, { start: x.start, dur: x.dur }]));
    setDrag({ kind, ids: kind === 'resize' ? [c.id] : ids, x0: e.clientX, orig, moved: false });
  };

  const addAt = (beat: number) => {
    const start = Math.floor(beat / snap) * snap;
    const next = chords.find((c) => c.start > start);
    const covering = chords.find((c) => c.start <= start && c.start + c.dur > start);
    if (covering) { select([covering.id]); return; }
    const dur = Math.min(bpb, (next ? next.start : Infinity) - start);
    const prev = chords.filter((c) => c.start < start).pop();
    const n: ChordEvent = { id: uid(), chord: prev ? structuredClone(prev.chord) : fromChord({ root: k.tonic, quality: k.mode === 'major' ? 'maj' : 'min', alts: [] }), start, dur: dur > 0 ? dur : bpb, voicing: { style: 'auto', octaveShift: 0 } };
    update((p) => ({ ...p, chords: [...p.chords, n] }));
    select([n.id]);
    onOpen?.(n.id);
  };

  return (
    <div className="scroll-thin overflow-x-auto rounded-lg border border-line bg-bg" ref={ref}>
      <div className="relative" style={{ width: total * px + 40, height: 132 }}
        onDoubleClick={(e) => { const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect(); addAt((e.clientX - r.left) / px); }}
        onPointerDown={() => select([])}>
        {/* 격자 */}
        {Array.from({ length: Math.ceil(total) + 1 }, (_, b) => (
          <div key={b} className="absolute top-0 bottom-0" style={{ left: b * px, borderLeft: `1px solid ${b % bpb === 0 ? '#5a4d86' : '#2a2342'}` }}>
            {b % bpb === 0 && <span className="absolute top-0.5 left-1 font-mono text-[10px] text-sub">{b / bpb + 1}</span>}
          </div>
        ))}
        {project.sections.map((s) => (
          <div key={s.id} className="absolute top-4 h-4 truncate rounded-sm bg-accent/30 px-1 text-[10px] text-glow" style={{ left: (s.startBar - 1) * bpb * px, width: s.bars * bpb * px - 2 }}>{s.name}</div>
        ))}
        {chords.map((c, i) => {
          const g = ghost?.[c.id];
          const start = g?.start ?? c.start, dur = g?.dur ?? c.dur;
          const ch = toChord(c.chord);
          const ip = interpret(k, ch, { prev: chords[i - 1] && toChord(chords[i - 1].chord), next: chords[i + 1] && toChord(chords[i + 1].chord) })[0];
          const sel = selected.includes(c.id);
          return (
            <div key={c.id} role="button" tabIndex={0} aria-label={`${chordSymbol(ch)} ${i + 1}번째 화음`}
              onPointerDown={(e) => begin(e, c, 'move')} onDoubleClick={(e) => { e.stopPropagation(); onOpen?.(c.id); }}
              className={`absolute top-10 flex h-[82px] cursor-grab flex-col justify-between overflow-hidden rounded-md border px-2 py-1 active:cursor-grabbing ${sel ? 'border-glow ring-2 ring-glow/40' : 'border-line'} ${playhead !== null && playhead >= c.start && playhead < c.start + c.dur ? 'bg-accent/60' : 'bg-panel'}`}
              style={{ left: start * px + 1, width: dur * px - 2, opacity: g ? 0.8 : 1 }}>
              <div className="h-1 w-full rounded-full" style={{ background: FN_COLOR[fnOf(ip)] }} />
              <div className="truncate text-[15px] font-semibold leading-tight">{chordSymbol(ch)}</div>
              <div className="truncate font-mono text-[12px] text-glow">{ip.category === 'diatonic' ? romanNumeral(k, ch) : ip.roman}</div>
              <div className="truncate text-[10px] text-sub">{dur}박</div>
              <div onPointerDown={(e) => begin(e, c, 'resize')} className="absolute top-0 right-0 h-full w-2.5 cursor-ew-resize bg-glow/0 hover:bg-glow/40" aria-label="길이 조절" />
            </div>
          );
        })}
        {playhead !== null && <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-glow" style={{ left: playhead * px }} />}
      </div>
    </div>
  );
}

/** 움직인 블록이 다른 블록과 겹치면 겹친 블록을 뒤로 민다 */
export function resolveOverlaps(list: ChordEvent[], movedIds: string[]): ChordEvent[] {
  const moved = list.filter((c) => movedIds.includes(c.id));
  const rest = list.filter((c) => !movedIds.includes(c.id));
  let out = rest.slice();
  for (const m of moved.sort((a, b) => a.start - b.start)) {
    const overlaps = out.filter((c) => c.start < m.start + m.dur && c.start + c.dur > m.start);
    if (overlaps.length) {
      // 겹치는 블록 중 m보다 앞에서 시작한 것은 자르고, 나머지는 민다
      out = out.map((c) => (c.start < m.start && c.start + c.dur > m.start ? { ...c, dur: m.start - c.start } : c)).filter((c) => c.dur > 0);
      const after = out.filter((c) => c.start >= m.start);
      if (after.length) {
        const push = m.start + m.dur - Math.min(...after.map((c) => c.start));
        if (push > 0) out = out.map((c) => (c.start >= m.start ? { ...c, start: c.start + push } : c));
      }
    }
    out.push(m);
  }
  return out.sort((a, b) => a.start - b.start);
}
