// Melody & Bass Lab: 피아노 롤 멜로디 입력, 비화성음 분석, 베이스 유형 생성
import { useMemo, useRef, useState } from 'react';
import { useLab, useHighlight } from '../state/stores';
import { sortedChords, toChord, projectKey, beatsPerBar, uid, type NoteEvent } from '../model/project';
import { analyzeMelody, ROLE_KO, type NoteRole } from '../core/melody/melody';
import { generateBass, BASS_TYPES, type BassType } from '../core/melody/bass';
import { chordSymbol } from '../core/harmony/chord';
import { midiName } from '../core/theory/pitch';
import { PageHeader, Section, useToast } from '../components/ui';
import { audio } from '../audio/engine';
import { playProject } from '../components/Transport';

const ROLE_COLOR: Record<NoteRole, string> = { 'chord-tone': '#4fd1a5', tension: '#6aa8ff', avoid: '#ff6b81', passing: '#ffc65c', neighbor: '#ffb070', appoggiatura: '#ff8fc8', escape: '#d9a3ff', suspension: '#c38bff', anticipation: '#9be7ff', approach: '#f0e68c', 'non-chord': '#a69cbf' };

export default function MelodyBass() {
  const { project: p, update } = useLab();
  const k = projectKey(p);
  const bpb = beatsPerBar(p);
  const chords = sortedChords(p);
  const [snap, setSnap] = useState(0.5);
  const [len, setLen] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  const [range, setRange] = useState<[number, number]>([55, 86]);
  const [bassType, setBassType] = useState<BassType>('root');
  const toast = useToast();
  const hl = useHighlight();
  const total = Math.max(p.bars * bpb, chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0));
  const PX = 34, ROW = 14;
  const rows = range[1] - range[0] + 1;
  const analysis = useMemo(() => analyzeMelody(p.melody.map((n) => ({ midi: n.midi, start: n.start, dur: n.dur })), chords.map((c) => ({ chord: toChord(c.chord), start: c.start, dur: c.dur })), k, bpb), [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const sortedMel = p.melody.slice().sort((a, b) => a.start - b.start);
  const roleOf = (n: NoteEvent) => analysis[sortedMel.indexOf(n)];
  const drag = useRef<{ id: string; x0: number; y0: number; s0: number; m0: number; resize: boolean } | null>(null);
  const setMel = (fn: (m: NoteEvent[]) => NoteEvent[], rec = true) => update((q) => ({ ...q, melody: fn(q.melody) }), rec);
  const grid = useRef<HTMLDivElement>(null);
  const posOf = (e: React.PointerEvent) => { const r = grid.current!.getBoundingClientRect(); return { beat: Math.max(0, Math.floor(((e.clientX - r.left) / PX) / snap) * snap), midi: range[1] - Math.floor((e.clientY - r.top) / ROW) }; };
  const genBass = () => {
    const notes = generateBass(chords.map((c) => ({ chord: toChord(c.chord), start: c.start, dur: c.dur })), bassType, k);
    update((q) => ({ ...q, bassMode: 'manual', bass: notes.map((n) => ({ id: uid(), ...n })) }));
    toast.show(`${BASS_TYPES.find((b) => b.id === bassType)!.ko} 베이스 ${notes.length}음 생성`);
  };
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="멜로디 & 베이스 랩" sub={`진행 랩의 프로젝트(${p.name}) 위에 멜로디와 베이스를 씁니다. 각 음이 화음에서 어떤 역할인지 자동 분석합니다.`} />
      <div className="card flex flex-wrap items-center gap-2 p-3 text-sm">
        <span className="label">스냅</span><select className="field" value={snap} onChange={(e) => setSnap(Number(e.target.value))}><option value={1}>1박</option><option value={0.5}>1/2박</option><option value={0.25}>1/4박</option></select>
        <span className="label">새 음 길이</span><select className="field" value={len} onChange={(e) => setLen(Number(e.target.value))}>{[0.25, 0.5, 1, 1.5, 2, 4].map((x) => <option key={x} value={x}>{x}박</option>)}</select>
        <span className="label">음역</span><select className="field" value={range.join('-')} onChange={(e) => setRange(e.target.value.split('-').map(Number) as [number, number])}><option value="55-86">G3–D6</option><option value="48-79">C3–G5</option><option value="60-91">C4–G6</option></select>
        <button className="btn" disabled={!sel} onClick={() => { setMel((m) => m.filter((n) => n.id !== sel)); setSel(null); }}>선택 음 삭제</button>
        <button className="btn" disabled={!sel} onClick={() => setMel((m) => m.map((n) => (n.id === sel ? { ...n, midi: n.midi + 1 } : n)))}>반음 ↑</button>
        <button className="btn" disabled={!sel} onClick={() => setMel((m) => m.map((n) => (n.id === sel ? { ...n, midi: n.midi - 1 } : n)))}>반음 ↓</button>
        <button className="btn" onClick={() => setMel(() => [])} disabled={!p.melody.length}>멜로디 모두 지우기</button>
        <button className="btn-accent ml-auto" onClick={() => playProject({})}>▶ 전체 재생</button>
        <button className="btn" onClick={() => playProject({ parts: { melody: true, chords: false, bass: false } })}>▶ 멜로디만</button>
      </div>
      <div className="card overflow-auto p-2 scroll-thin" style={{ maxHeight: 460 }}>
        <div className="relative flex">
          <div className="sticky left-0 z-10 shrink-0 bg-surface" style={{ width: 44 }}>
            <div style={{ height: 22 }} />
            {Array.from({ length: rows }, (_, i) => { const m = range[1] - i; const black = [1, 3, 6, 8, 10].includes(m % 12); return <div key={m} onClick={() => audio.playNotes([m], { dur: 0.6 })} className={`cursor-pointer border-b border-line/40 pr-1 text-right text-[9px] leading-[14px] ${black ? 'bg-bg text-sub' : 'bg-panel/40'}`} style={{ height: ROW }}>{m % 12 === 0 ? midiName(m) : ''}</div>; })}
          </div>
          <div>
            <div className="relative" style={{ height: 22, width: total * PX }}>
              {chords.map((c) => <div key={c.id} className="absolute top-0 truncate rounded border border-line bg-panel px-1 text-[11px] leading-5" style={{ left: c.start * PX, width: c.dur * PX - 2 }}>{chordSymbol(toChord(c.chord))}</div>)}
            </div>
            <div ref={grid} className="relative select-none" style={{ height: rows * ROW, width: total * PX, touchAction: 'none' }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).dataset.note) return;
                const { beat, midi } = posOf(e);
                if (midi < range[0] || midi > range[1]) return;
                const n: NoteEvent = { id: uid(), midi, start: beat, dur: len, vel: 96 };
                setMel((m) => [...m, n]); setSel(n.id); audio.playNotes([midi], { dur: 0.5 });
              }}
              onPointerMove={(e) => {
                const d = drag.current; if (!d) return;
                const dx = Math.round(((e.clientX - d.x0) / PX) / snap) * snap, dy = Math.round((d.y0 - e.clientY) / ROW);
                setMel((m) => m.map((n) => (n.id !== d.id ? n : d.resize ? { ...n, dur: Math.max(snap, d.s0 + dx) } : { ...n, start: Math.max(0, d.s0 + dx), midi: Math.max(range[0], Math.min(range[1], d.m0 + dy)) })), false);
              }}
              onPointerUp={() => { if (drag.current) { const n = p.melody.find((x) => x.id === drag.current!.id); if (n && !drag.current.resize) audio.playNotes([n.midi], { dur: 0.4 }); } drag.current = null; }}>
              {Array.from({ length: rows }, (_, i) => { const m = range[1] - i; return <div key={m} className={`absolute left-0 right-0 border-b border-line/25 ${[1, 3, 6, 8, 10].includes(m % 12) ? 'bg-bg/50' : ''}`} style={{ top: i * ROW, height: ROW }} />; })}
              {Array.from({ length: Math.ceil(total) }, (_, b) => <div key={b} className={`absolute top-0 bottom-0 ${b % bpb === 0 ? 'border-l border-line' : 'border-l border-line/30'}`} style={{ left: b * PX }} />)}
              {chords.map((c) => { const ch = toChord(c.chord); return (ch && <div key={c.id} className="pointer-events-none absolute" style={{ left: c.start * PX, width: c.dur * PX, top: 0, bottom: 0 }} />); })}
              {p.melody.map((n) => {
                const a = roleOf(n);
                const color = a ? ROLE_COLOR[a.role] : '#b9a3ff';
                return (
                  <div key={n.id} data-note="1" title={a ? `${midiName(n.midi)} · ${ROLE_KO[a.role]} (${a.degree}) ${a.detail}` : midiName(n.midi)}
                    className={`absolute rounded-sm border text-[9px] leading-[12px] text-bg ${sel === n.id ? 'border-white' : 'border-black/30'}`}
                    style={{ left: n.start * PX, width: Math.max(6, n.dur * PX - 1), top: (range[1] - n.midi) * ROW + 1, height: ROW - 2, background: color, cursor: 'grab' }}
                    onPointerDown={(e) => { e.stopPropagation(); (e.currentTarget.parentElement as HTMLElement).setPointerCapture(e.pointerId); setSel(n.id); const rect = e.currentTarget.getBoundingClientRect(); const resize = e.clientX > rect.right - 6; drag.current = { id: n.id, x0: e.clientX, y0: e.clientY, s0: resize ? n.dur : n.start, m0: n.midi, resize }; update((q) => q, true); }}
                    onDoubleClick={(e) => { e.stopPropagation(); setMel((m) => m.filter((x) => x.id !== n.id)); }}>
                    <span data-note="1" className="pl-0.5">{a?.degree}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className="text-[12px] text-sub">빈 칸 클릭: 음 추가 · 음 드래그: 이동(시간·음높이) · 음 오른쪽 끝 드래그: 길이 · 더블클릭: 삭제 · 왼쪽 건반 클릭: 소리 확인</p>
      <div className="flex flex-wrap gap-2 text-[11px]">{(Object.keys(ROLE_COLOR) as NoteRole[]).map((r) => <span key={r} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm" style={{ background: ROLE_COLOR[r] }} />{ROLE_KO[r]}</span>)}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`음별 역할 분석 (${analysis.length}음)`}>
          <div className="scroll-thin max-h-80 overflow-y-auto">
            <table className="w-full text-sm"><thead><tr className="text-left text-[11px] text-sub"><th>박</th><th>음</th><th>화음</th><th>도수</th><th>역할</th><th>설명</th></tr></thead><tbody>
              {analysis.map((a, i) => <tr key={i} className={`border-t border-line ${sel === sortedMel[i]?.id ? 'bg-accent/20' : ''}`} onClick={() => { setSel(sortedMel[i].id); audio.playNotes([a.note.midi]); hl.set([a.note.midi]); }}>
                <td className="p-1 font-mono text-[12px]">{a.note.start}</td><td className="p-1">{midiName(a.note.midi)}</td><td className="p-1">{a.chordIndex >= 0 ? chordSymbol(toChord(chords[a.chordIndex].chord)) : '-'}</td><td className="p-1">{a.degree}</td>
                <td className="p-1" style={{ color: ROLE_COLOR[a.role] }}>{ROLE_KO[a.role]}{a.needsResolution ? ' *' : ''}</td><td className="p-1 text-[12px] text-sub">{a.detail}</td></tr>)}
            </tbody></table>
          </div>
          {!analysis.length && <p className="text-sm text-sub">피아노 롤에 음을 넣으면 분석이 나타납니다.</p>}
          <p className="mt-1 text-[11px] text-sub">* 해결이 필요한 음. 분류는 앞뒤 음의 방향·박 위치·화음 구성음으로 판정한 것이며, 같은 음을 다르게 해석할 수도 있습니다.</p>
        </Section>
        <Section title="베이스 라인">
          <div className="mb-2 flex flex-wrap gap-1">{BASS_TYPES.map((b) => <button key={b.id} title={b.desc} onClick={() => setBassType(b.id)} className={`rounded-md border px-2 py-1 text-sm ${bassType === b.id ? 'border-glow bg-accent' : 'border-line'}`}>{b.ko}</button>)}</div>
          <p className="text-sm text-sub">{BASS_TYPES.find((b) => b.id === bassType)!.desc}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-accent" onClick={genBass} disabled={!chords.length}>이 유형으로 생성</button>
            <button className="btn" onClick={() => update((q) => ({ ...q, bassMode: 'auto', bass: [] }))}>자동(루트)으로 되돌리기</button>
            <button className="btn" onClick={() => playProject({ parts: { bass: true, chords: true, melody: false } })}>▶ 화음+베이스</button>
          </div>
          <p className="mt-2 text-[12px] text-sub">현재: {p.bassMode === 'auto' ? '자동 루트 베이스' : `직접 생성한 베이스 ${p.bass.length}음`} · {p.bass.slice(0, 24).map((n) => midiName(n.midi)).join(' ')}{p.bass.length > 24 ? ' …' : ''}</p>
        </Section>
      </div>
    </div>
  );
}
