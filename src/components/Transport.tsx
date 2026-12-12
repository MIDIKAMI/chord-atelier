// 하단 고정 오디오 컨트롤: Lab 프로젝트 재생/정지, 루프, 구간 반복, 메트로놈, BPM, 음량, 악기, 연주 방식.
import { useEffect, useState } from 'react';
import { audio, INSTRUMENTS, PLAY_STYLES, type InstrumentId, type PlayStyle } from '../audio/engine';
import { useLab, useSettings, useHighlight } from '../state/stores';
import { toPlayEvents, beatsPerBar, totalBeats, computeVoicings, sortedChords, toChord } from '../model/project';
import { chordSymbol } from '../core/harmony/chord';
import { midiOf } from '../core/theory/pitch';
import { PianoKeyboard } from './PianoKeyboard';

export function playProject(opts: { loop?: boolean; range?: [number, number] | null; metronome?: boolean; parts?: { chords?: boolean; melody?: boolean; bass?: boolean } } = {}) {
  const { project, setPlayhead } = useLab.getState();
  const vs = computeVoicings(project);
  const evs = sortedChords(project);
  const end = Math.max(evs.reduce((a, c) => Math.max(a, c.start + c.dur), 0), ...project.melody.map((n) => n.start + n.dur), 1);
  return audio.play(toPlayEvents(project, opts.parts), {
    bpm: project.bpm, beatsPerBar: beatsPerBar(project), loop: opts.loop, loopStart: opts.range ? opts.range[0] : 0, loopEnd: opts.range ? opts.range[1] : Math.ceil(end / beatsPerBar(project)) * beatsPerBar(project),
    metronome: opts.metronome, style: project.playStyle, instrument: project.instrument,
    onStep: (e) => { if (e.part === 'chord' && e.index !== undefined) { const m = vs[e.index].map(midiOf); useHighlight.getState().set(m, chordSymbol(toChord(evs[e.index].chord))); } },
    onBeat: (b) => setPlayhead(b),
    onEnd: () => { setPlayhead(null); useHighlight.getState().set([]); },
  });
}

export function Transport() {
  const { project, update, selected } = useLab();
  const { s, set } = useSettings();
  const hl = useHighlight();
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [loopSel, setLoopSel] = useState(false);
  const [showKb, setShowKb] = useState(false);
  useEffect(() => { const off = audio.onPlaying(setPlaying); return () => { off(); }; }, []);
  const selRange = (): [number, number] | null => {
    const cs = project.chords.filter((c) => selected.includes(c.id));
    if (!loopSel || !cs.length) return null;
    return [Math.min(...cs.map((c) => c.start)), Math.max(...cs.map((c) => c.start + c.dur))];
  };
  const toggle = () => { if (playing) { audio.stop(); useLab.getState().setPlayhead(null); } else playProject({ loop: loop || loopSel, range: selRange(), metronome: s.metronome }); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select,[contenteditable]')) return;
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="border-t border-line bg-surface/95 backdrop-blur">
      {showKb && <div className="border-b border-line px-3 py-2"><PianoKeyboard highlight={hl.notes} bass={hl.bass} roles={hl.roles} label={hl.label} low={s.keyboardRange[0]} high={s.keyboardRange[1]} height={86} /></div>}
      <div className="flex flex-wrap items-center gap-2 px-3 py-2">
        <button className="btn-accent min-w-20" onClick={toggle} aria-label={playing ? '정지' : '재생'}>{playing ? '■ 정지' : '▶ 재생'}</button>
        <label className="flex items-center gap-1 text-xs text-sub"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> 루프</label>
        <label className="flex items-center gap-1 text-xs text-sub" title="타임라인에서 선택한 화음 구간만 반복"><input type="checkbox" checked={loopSel} onChange={(e) => setLoopSel(e.target.checked)} /> 선택 구간 반복</label>
        <label className="flex items-center gap-1 text-xs text-sub"><input type="checkbox" checked={s.metronome} onChange={(e) => set({ metronome: e.target.checked })} /> 메트로놈</label>
        <label className="flex items-center gap-1 text-xs text-sub">BPM
          <input aria-label="BPM" type="number" min={30} max={300} className="field w-16" value={project.bpm} onChange={(e) => update((p) => ({ ...p, bpm: Math.max(30, Math.min(300, Number(e.target.value) || 96)) }))} />
        </label>
        <select aria-label="악기" className="field" value={project.instrument} onChange={(e) => { update((p) => ({ ...p, instrument: e.target.value as InstrumentId })); set({ instrument: e.target.value }); }}>
          {INSTRUMENTS.map((i) => <option key={i.id} value={i.id}>{i.ko}</option>)}
        </select>
        <select aria-label="연주 방식" className="field" value={project.playStyle} onChange={(e) => update((p) => ({ ...p, playStyle: e.target.value as PlayStyle }))}>
          {PLAY_STYLES.map((i) => <option key={i.id} value={i.id}>{i.ko}</option>)}
        </select>
        <label className="flex items-center gap-1 text-xs text-sub">음량
          <input aria-label="음량" type="range" min={-30} max={6} value={s.volumeDb} onChange={(e) => set({ volumeDb: Number(e.target.value) })} />
        </label>
        <span className="hidden truncate text-xs text-sub md:inline">{project.name} · {totalBeats(project) / beatsPerBar(project)}마디 · {project.timeSig.join('/')}</span>
        <button className="btn-ghost ml-auto" onClick={() => setShowKb((v) => !v)} aria-pressed={showKb}>건반 {showKb ? '숨기기' : '보기'}</button>
        {hl.label && <span className="font-semibold text-glow">{hl.label}</span>}
      </div>
    </div>
  );
}

export const styleList = PLAY_STYLES;
