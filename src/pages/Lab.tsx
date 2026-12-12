// Chord Progression Lab: DAW형 작업 공간
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLab, useHighlight } from '../state/stores';
import { ProgressionTimeline } from '../components/ProgressionTimeline';
import { ChordPicker } from '../components/ChordPicker';
import { StaffNotation } from '../components/StaffNotation';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { KeySelect, InterpretationList, Section, Tabs, FnBadge, Conf, useToast, playChord } from '../components/ui';
import { type Project, projectKey, toChord, fromChord, sortedChords, computeVoicings, beatsPerBar, uid, newProject, type ChordEvent } from '../model/project';
import { chordSymbol, chordToneInfo, transposeChord } from '../core/harmony/chord';
import { analyzeProgression } from '../core/analysis/progression';
import { suggestNext, PURPOSE_KO, type Purpose } from '../core/progression/suggest';
import { applyTransform, TRANSFORMS, type TResult } from '../core/progression/transform';
import { VOICING_STYLES, type VoicingStyle } from '../core/voicing/voicing';
import { keyName, keyFromPc } from '../core/theory/key';
import { midiOf, pc } from '../core/theory/pitch';
import { between } from '../core/theory/interval';
import { romanNumeral } from '../core/harmony/roman';
import { audio } from '../audio/engine';
import { playProject } from '../components/Transport';
import { projectsDb } from '../storage/db';

type Panel = 'analysis' | 'suggest' | 'transform' | 'compare';

export default function Lab() {
  const lab = useLab();
  const { project: p, update, selected, select, undo, redo } = lab;
  const k = projectKey(p);
  const hl = useHighlight();
  const nav = useNavigate();
  const [zoom, setZoom] = useState(28);
  const [snap, setSnap] = useState(1);
  const [panel, setPanel] = useState<Panel>('analysis');
  const [variants, setVariants] = useState<TResult[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const toast = useToast();
  const chords = sortedChords(p);
  const sel = chords.find((c) => c.id === selected[0]);
  const voicings = useMemo(() => computeVoicings(p), [p]);
  const analysis = useMemo(() => (chords.length ? analyzeProgression(chords.map((c) => toChord(c.chord)), { key: k, durations: chords.map((c) => c.dur) }) : null), [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const autoKey = useMemo(() => (chords.length ? analyzeProgression(chords.map((c) => toChord(c.chord)), { durations: chords.map((c) => c.dur) }) : null), [p]); // eslint-disable-line react-hooks/exhaustive-deps

  // 단축키
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input,textarea,select')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (mod && e.key.toLowerCase() === 'c') { lab.copy(); toast.show(`${selected.length}개 복사`); }
      else if (mod && e.key.toLowerCase() === 'v') { lab.paste(); }
      else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { lab.removeSelected(); }
      else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && selected.length) {
        e.preventDefault();
        const d = (e.key === 'ArrowLeft' ? -1 : 1) * snap;
        update((q) => ({ ...q, chords: q.chords.map((c) => (selected.includes(c.id) ? { ...c, start: Math.max(0, c.start + d) } : c)) }));
      } else if (e.key === 'Tab' && chords.length) {
        e.preventDefault();
        const i = chords.findIndex((c) => c.id === selected[0]);
        const n = chords[(i + (e.shiftKey ? -1 : 1) + chords.length) % chords.length];
        select([n.id]);
        playChord(toChord(n.chord));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const setChord = (id: string, fn: (c: ChordEvent) => ChordEvent) => update((q) => ({ ...q, chords: q.chords.map((c) => (c.id === id ? fn(c) : c)) }));
  const appendChord = (sym: ChordEvent['chord'], after?: string) => {
    const bpb = beatsPerBar(p);
    const ref = after ? chords.find((c) => c.id === after) : chords[chords.length - 1];
    const start = ref ? ref.start + ref.dur : 0;
    const n: ChordEvent = { id: uid(), chord: sym, start, dur: ref?.dur ?? bpb, voicing: { style: 'auto', octaveShift: 0 } };
    update((q) => {
      const moved = q.chords.map((c) => (c.start >= start - 1e-9 ? { ...c, start: c.start + n.dur } : c));
      return { ...q, chords: [...moved, n] };
    });
    select([n.id]);
  };
  const duplicate = () => {
    const cs = chords.filter((c) => selected.includes(c.id));
    if (!cs.length) return;
    lab.copy();
    const end = Math.max(...cs.map((c) => c.start + c.dur));
    lab.paste(end);
  };
  const split = () => {
    if (!sel || sel.dur < 2 * snap) return;
    const half = Math.round(sel.dur / 2 / snap) * snap;
    update((q) => ({ ...q, chords: [...q.chords.map((c) => (c.id === sel.id ? { ...c, dur: half } : c)), { ...structuredClone(sel), id: uid(), start: sel.start + half, dur: sel.dur - half }] }));
  };
  const transposeAll = (semis: 1 | -1) => {
    // 새 으뜸음은 표준 조 철자(조표 7개 이하)로 고르고, 모든 화음을 같은 음정만큼 옮긴다
    update((q) => {
      const old = projectKey(q).tonic;
      const simple = keyFromPc(((pc(old) + semis) % 12 + 12) % 12, q.key.mode).tonic;
      const i = between(old, simple);
      return { ...q, key: { tonic: { letter: simple.letter, acc: simple.acc }, mode: q.key.mode }, chords: q.chords.map((c) => ({ ...c, chord: fromChord(transposeChord(toChord(c.chord), i, 1)) })) };
    });
  };

  const columns = chords.map((c, i) => {
    const ch = toChord(c.chord);
    const ip = analysis?.chords[i]?.interpretations[0];
    return { id: c.id, pitches: voicings[i] ?? [], top: chordSymbol(ch), bottom: ip ? (ip.category === 'diatonic' ? romanNumeral(k, ch) : ip.roman) : '' };
  });
  const activeIdx = lab.playhead !== null ? chords.findIndex((c) => lab.playhead! >= c.start && lab.playhead! < c.start + c.dur) : null;
  const selIdx = sel ? chords.indexOf(sel) : -1;

  const suggestions = useMemo(() => {
    const from = sel ?? chords[chords.length - 1];
    if (!from) return [];
    const idx = chords.indexOf(from);
    return suggestNext(k, toChord(from.chord), idx > 0 ? toChord(chords[idx - 1].chord) : undefined);
  }, [p, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const makeVariant = (id: (typeof TRANSFORMS)[number]['id']) => {
    const r = applyTransform(id, k, chords.map((c) => ({ chord: toChord(c.chord), dur: c.dur })));
    setVariants((v) => [...v.filter((x) => x.id !== id), r]);
  };
  const variantProject = (r: TResult): Project => {
    let t = chords[0]?.start ?? 0;
    const cs = r.events.map((e) => { const ev: ChordEvent = { id: uid(), chord: fromChord(e.chord), start: t, dur: e.dur, voicing: { style: 'auto', octaveShift: 0 } }; t += e.dur; return ev; });
    return { ...structuredClone(p), id: uid(), name: `${p.name} (${r.ko})`, chords: cs, smooth: r.id === 'voiceLeading' ? true : p.smooth, voicingStyle: r.id === 'voiceLeading' ? 'close' : p.voicingStyle, createdAt: Date.now() };
  };
  const playVariant = (proj: Project) => {
    const cur = useLab.getState().project;
    useLab.setState({ project: proj });
    playProject({}).finally(() => useLab.setState({ project: cur }));
  };
  const playSequence = async (projs: Project[]) => {
    // 같은 악기·BPM으로 이어서 재생: 하나의 이벤트 목록으로 합친다
    const { toPlayEvents } = await import('../model/project');
    let offset = 0;
    const events = projs.flatMap((q) => {
      const ev = toPlayEvents({ ...q, bpm: p.bpm, instrument: p.instrument }).map((e) => ({ ...e, beat: e.beat + offset }));
      offset += Math.ceil(Math.max(...q.chords.map((c) => c.start + c.dur)) / beatsPerBar(p)) * beatsPerBar(p) + beatsPerBar(p);
      return ev;
    });
    audio.play(events, { bpm: p.bpm, beatsPerBar: beatsPerBar(p), instrument: p.instrument, style: p.playStyle, onStep: (e) => e.part === 'chord' && useHighlight.getState().set(e.midis) });
  };

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="프로젝트 이름" className="field w-56 text-base font-semibold" value={p.name} onChange={(e) => update((q) => ({ ...q, name: e.target.value }), false)} />
        <KeySelect value={k} onChange={(nk) => update((q) => ({ ...q, key: { tonic: { ...nk.tonic }, mode: nk.mode } }))} />
        {autoKey && !autoKey.keyCandidates.some((c, i) => i === 0 && keyName(c.key) === keyName(k)) && autoKey.keyCandidates[0] && (
          <button className="chip hover:border-glow" title={autoKey.keyCandidates[0].reasons.join(', ')} onClick={() => update((q) => ({ ...q, key: { tonic: { ...autoKey.keyCandidates[0].key.tonic }, mode: autoKey.keyCandidates[0].key.mode } }))}>추정 조성: {keyName(autoKey.keyCandidates[0].key)} 적용</button>
        )}
        <label className="label flex items-center gap-1">박자
          <select className="field" value={p.timeSig.join('/')} onChange={(e) => { const [a, b] = e.target.value.split('/').map(Number); update((q) => ({ ...q, timeSig: [a, b] })); }}>
            {['4/4', '3/4', '2/4', '6/8', '5/4', '7/8', '12/8'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="label flex items-center gap-1">마디
          <input type="number" min={1} max={256} className="field w-16" value={p.bars} onChange={(e) => update((q) => ({ ...q, bars: Math.max(1, Math.min(256, Number(e.target.value) || 1)) }))} />
        </label>
        <label className="label flex items-center gap-1">보이싱
          <select className="field" value={p.voicingStyle} onChange={(e) => update((q) => ({ ...q, voicingStyle: e.target.value as VoicingStyle }))}>
            {VOICING_STYLES.map((v) => <option key={v.id} value={v.id}>{v.ko}</option>)}
          </select>
        </label>
        <label className="label flex items-center gap-1"><input type="checkbox" checked={p.smooth} onChange={(e) => update((q) => ({ ...q, smooth: e.target.checked }))} /> 최소 이동 연결</label>
        <label className="label flex items-center gap-1">음역
          <select className="field" value={p.range.join('-')} onChange={(e) => { const [a, b] = e.target.value.split('-').map(Number); update((q) => ({ ...q, range: [a, b] })); }}>
            <option value="43-72">낮게 (G2–C5)</option><option value="48-79">보통 (C3–G5)</option><option value="55-84">높게 (G3–C6)</option>
          </select>
        </label>
        <div className="ml-auto flex flex-wrap gap-1.5">
          <button className="btn" onClick={undo} disabled={!lab.past.length} title="Ctrl+Z">↶ 실행 취소</button>
          <button className="btn" onClick={redo} disabled={!lab.future.length} title="Ctrl+Shift+Z">↷ 다시 실행</button>
          <button className="btn" onClick={() => { lab.load(newProject({ name: '새 진행', key: p.key })); toast.show('새 프로젝트'); }}>새로 만들기</button>
          <button className="btn" onClick={async () => { const c = { ...structuredClone(p), id: uid(), name: p.name + ' 사본', createdAt: Date.now() }; await projectsDb.put(c); lab.load(c); toast.show('복제했습니다'); }}>복제</button>
          <button className="btn" onClick={() => nav('/midi')}>MIDI 내보내기</button>
        </div>
      </div>

      <div className="card p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button className="btn-accent" onClick={() => appendChord(sel ? structuredClone(sel.chord) : fromChord({ root: k.tonic, quality: k.mode === 'major' ? 'maj' : 'min', alts: [] }), sel?.id)}>+ 화음 추가</button>
          <button className="btn" onClick={lab.removeSelected} disabled={!selected.length} title="Delete">삭제</button>
          <button className="btn" onClick={() => { lab.copy(); toast.show('복사했습니다'); }} disabled={!selected.length} title="Ctrl+C">복사</button>
          <button className="btn" onClick={() => lab.paste()} disabled={!lab.clipboard.length} title="Ctrl+V">붙여넣기</button>
          <button className="btn" onClick={duplicate} disabled={!selected.length} title="Ctrl+D">복제</button>
          <button className="btn" onClick={split} disabled={!sel}>나누기</button>
          <button className="btn" onClick={() => select(chords.map((c) => c.id))}>모두 선택</button>
          <button className="btn" onClick={() => transposeAll(-1)} title="모든 화음과 조를 반음 내림">♭ 반음</button>
          <button className="btn" onClick={() => transposeAll(1)} title="모든 화음과 조를 반음 올림">♯ 반음</button>
          <span className="ml-auto flex items-center gap-2 text-xs text-sub">
            스냅 <select className="field" value={snap} onChange={(e) => setSnap(Number(e.target.value))}><option value={4}>1마디(4박)</option><option value={2}>2박</option><option value={1}>1박</option><option value={0.5}>1/2박</option><option value={0.25}>1/4박</option></select>
            확대 <input type="range" min={12} max={80} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="확대" />
          </span>
        </div>
        <ProgressionTimeline zoom={zoom} snap={snap} onOpen={(id) => { select([id]); const c = chords.find((x) => x.id === id); if (c) playChord(toChord(c.chord)); }} />
        <p className="mt-1.5 text-[11px] text-sub">빈 곳 더블클릭: 화음 추가 · 블록 드래그: 이동 · 오른쪽 끝 드래그: 길이 · Shift+클릭: 다중 선택 · ←/→: 이동 · Tab: 다음 화음 · Space: 재생 · Ctrl+Z/C/V/D</p>
        <SectionsEditor />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4 min-w-0">
          <div className="card overflow-x-auto p-3 scroll-thin">
            <StaffNotation columns={columns} keySig={k} active={activeIdx !== null && activeIdx >= 0 ? activeIdx : selIdx >= 0 ? selIdx : null} selected={selected}
              onColumn={(i) => { select([chords[i].id]); const m = voicings[i].map(midiOf); audio.playNotes(m, { style: p.playStyle, instrument: p.instrument }); useHighlight.getState().set(m, columns[i].top); }} />
          </div>
          <div className="card p-3">
            <PianoKeyboard highlight={hl.notes} bass={hl.bass} label={hl.label} roles={sel && selIdx >= 0 ? rolesFor(sel, voicings[selIdx].map(midiOf)) : {}} />
          </div>
          <div className="card p-3">
            <Tabs<Panel> value={panel} onChange={setPanel} tabs={[{ id: 'analysis', label: '자동 분석' }, { id: 'suggest', label: '다음 화음 추천' }, { id: 'transform', label: '진행 변형' }, { id: 'compare', label: '진행 비교' }]} />
            <div className="pt-3">
              {panel === 'analysis' && analysis && <AnalysisView a={analysis} onPick={(i) => select([chords[i].id])} selIdx={selIdx} />}
              {panel === 'analysis' && !analysis && <p className="text-sub">화음을 추가하면 분석이 나타납니다.</p>}
              {panel === 'suggest' && (
                <div className="space-y-3">
                  <p className="text-sm text-sub">{sel ? `선택한 ${chordSymbol(toChord(sel.chord))}` : '마지막 화음'} 다음에 올 수 있는 화음. 누르면 들어 보고, “넣기”로 뒤에 추가합니다.</p>
                  {(Object.keys(PURPOSE_KO) as Purpose[]).map((pu) => {
                    const list = suggestions.filter((s) => s.purpose === pu).slice(0, 6);
                    if (!list.length) return null;
                    return (
                      <div key={pu}>
                        <div className="label mb-1">{PURPOSE_KO[pu]}</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {list.map((s) => (
                            <div key={s.symbol} className="rounded-lg border border-line bg-bg/60 p-2">
                              <div className="flex items-center gap-2">
                                <button className="font-semibold text-glow hover:underline" onClick={() => playChord(s.chord)}>{s.symbol}</button>
                                <span className="font-mono text-xs">{s.roman}</span>
                                {s.functions.length > 0 && <span className="text-[11px] text-sub">{s.functions.join('/')}</span>}
                                <span className="text-[11px] text-sub">· {s.character}</span>
                                <button className="btn-ghost ml-auto" onClick={() => appendChord(fromChord(s.chord), sel?.id)}>넣기</button>
                              </div>
                              <ul className="mt-1 list-disc pl-4 text-[12px] leading-5 text-sub">{s.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                              {s.alternatives.length > 0 && <div className="mt-1 text-[11px] text-sub">대안: {s.alternatives.join(', ')}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  {!suggestions.length && <p className="text-sub">화음이 없습니다.</p>}
                </div>
              )}
              {panel === 'transform' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {TRANSFORMS.map((t) => <button key={t.id} className="btn" title={t.desc} onClick={() => makeVariant(t.id)}>{t.ko}</button>)}
                    {variants.length > 0 && <button className="btn-ghost" onClick={() => setVariants([])}>모두 지우기</button>}
                  </div>
                  {variants.map((v) => {
                    const vp = variantProject(v);
                    return (
                      <div key={v.id} className="rounded-lg border border-line bg-bg/60 p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <b>{v.ko}</b>
                          <span className="font-mono text-sm text-glow">{v.events.map((e) => chordSymbol(e.chord)).join(' – ')}</span>
                          <div className="ml-auto flex gap-1">
                            <button className="btn" onClick={() => playVariant(vp)}>▶ 변형</button>
                            <button className="btn" onClick={() => playSequence([p, vp])}>원본→변형</button>
                            <button className="btn" onClick={() => setCompareIds((c) => [...new Set([...c, v.id])])}>비교에 추가</button>
                            <button className="btn-accent" onClick={() => { update((q) => ({ ...q, chords: vp.chords, smooth: vp.smooth, voicingStyle: vp.voicingStyle })); toast.show('적용했습니다 (Ctrl+Z로 되돌리기)'); }}>적용</button>
                            <button className="btn" onClick={async () => { await projectsDb.put(vp); toast.show('라이브러리에 새 진행으로 저장'); }}>따로 저장</button>
                          </div>
                        </div>
                        <ul className="mt-1.5 list-disc pl-5 text-[12px] leading-5 text-sub">{v.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </div>
                    );
                  })}
                  {!variants.length && <p className="text-sm text-sub">위 기법을 눌러 변형을 만들고, 원본과 비교해 들어 보세요.</p>}
                </div>
              )}
              {panel === 'compare' && (
                <div className="space-y-2">
                  <p className="text-sm text-sub">원본과 변형 A·B·C…를 같은 악기({p.instrument})와 BPM({p.bpm})으로 이어서 재생합니다. 진행 사이에는 한 마디를 쉽니다.</p>
                  {[{ id: 'orig', ko: '원본', proj: p }, ...variants.filter((v) => compareIds.includes(v.id)).map((v, i) => ({ id: v.id, ko: `변형 ${String.fromCharCode(65 + i)} · ${v.ko}`, proj: variantProject(v) }))].map((row) => (
                    <div key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line p-2">
                      <b className="w-40 truncate">{row.ko}</b>
                      <span className="font-mono text-sm">{sortedChords(row.proj).map((c) => chordSymbol(toChord(c.chord))).join(' – ')}</span>
                      <button className="btn ml-auto" onClick={() => playVariant(row.proj)}>▶</button>
                      {row.id !== 'orig' && <button className="btn-ghost" onClick={() => setCompareIds((c) => c.filter((x) => x !== row.id))}>빼기</button>}
                    </div>
                  ))}
                  <button className="btn-accent" onClick={() => playSequence([p, ...variants.filter((v) => compareIds.includes(v.id)).map(variantProject)])}>▶ 모두 연속 재생</button>
                  {!compareIds.length && <p className="text-sm text-sub">“진행 변형” 탭에서 “비교에 추가”를 누르세요.</p>}
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <Section title={sel ? `화음 편집: ${chordSymbol(toChord(sel.chord))}` : '화음 편집'}>
            {sel ? (
              <div className="space-y-3">
                <ChordPicker k={k} value={toChord(sel.chord)} onChange={(c) => setChord(sel.id, (e) => ({ ...e, chord: fromChord(c) }))} compact />
                <div className="grid grid-cols-2 gap-2">
                  <label className="label">길이(박)<input type="number" min={0.25} step={0.25} className="field mt-1 w-full" value={sel.dur} onChange={(e) => setChord(sel.id, (c) => ({ ...c, dur: Math.max(0.25, Number(e.target.value) || 1) }))} /></label>
                  <label className="label">시작(박)<input type="number" min={0} step={0.25} className="field mt-1 w-full" value={sel.start} onChange={(e) => setChord(sel.id, (c) => ({ ...c, start: Math.max(0, Number(e.target.value) || 0) }))} /></label>
                  <label className="label">이 화음 보이싱<select className="field mt-1 w-full" value={sel.voicing.style} onChange={(e) => setChord(sel.id, (c) => ({ ...c, voicing: { ...c.voicing, style: e.target.value as VoicingStyle | 'auto', locked: undefined } }))}>
                    <option value="auto">프로젝트 설정 따름</option>{VOICING_STYLES.map((v) => <option key={v.id} value={v.id}>{v.ko}</option>)}</select></label>
                  <label className="label">옥타브<select className="field mt-1 w-full" value={sel.voicing.octaveShift} onChange={(e) => setChord(sel.id, (c) => ({ ...c, voicing: { ...c.voicing, octaveShift: Number(e.target.value), locked: undefined } }))}>
                    {[-1, 0, 1].map((o) => <option key={o} value={o}>{o > 0 ? '+1' : o}</option>)}</select></label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn" onClick={() => setChord(sel.id, (c) => ({ ...c, voicing: { ...c.voicing, locked: c.voicing.locked ? undefined : voicings[selIdx].map(midiOf) } }))}>{sel.voicing.locked ? '보이싱 잠금 해제' : '현재 보이싱 잠금'}</button>
                  <button className="btn" onClick={() => nav('/voicing')}>보이싱 랩에서 연구</button>
                </div>
                {sel.voicing.locked && <p className="text-[12px] text-sub">잠긴 음: {sel.voicing.locked.join(', ')} (건반에서 음을 눌러 더하거나 빼기)</p>}
                {sel.voicing.locked && <PianoKeyboard compact height={70} highlight={sel.voicing.locked} onNote={(m) => setChord(sel.id, (c) => ({ ...c, voicing: { ...c.voicing, locked: c.voicing.locked!.includes(m) ? c.voicing.locked!.filter((x) => x !== m) : [...c.voicing.locked!, m].sort((a, b) => a - b) } }))} />}
              </div>
            ) : <p className="text-sm text-sub">타임라인에서 화음을 누르면 여기서 근음, 품질, 텐션, 베이스, 전위, 보이싱을 바꿀 수 있습니다.</p>}
          </Section>
          <Section title="프로젝트 정보">
            <div className="grid gap-2 text-sm">
              <label className="label">장르<input className="field mt-1 w-full" value={p.genre} onChange={(e) => update((q) => ({ ...q, genre: e.target.value }), false)} placeholder="예: J-POP" /></label>
              <label className="label">분위기<input className="field mt-1 w-full" value={p.mood} onChange={(e) => update((q) => ({ ...q, mood: e.target.value }), false)} placeholder="예: 아련하고 서정적인" /></label>
              <label className="label">태그(쉼표로 구분)<input className="field mt-1 w-full" value={p.tags.join(', ')} onChange={(e) => update((q) => ({ ...q, tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) }), false)} /></label>
              <label className="label">메모<textarea className="field mt-1 w-full" rows={3} value={p.memo} onChange={(e) => update((q) => ({ ...q, memo: e.target.value }), false)} /></label>
              <p className="text-[12px] text-sub">자동 저장됨 · 사용된 기법은 분석 결과로 자동 기록됩니다.</p>
            </div>
          </Section>
        </aside>
      </div>
      <TechniqueSync techniques={analysis?.techniques.map((t) => t.ko) ?? []} />
    </div>
  );
}

function rolesFor(e: ChordEvent, midis: number[]): Record<number, string> {
  const info = chordToneInfo(toChord(e.chord));
  const out: Record<number, string> = {};
  for (const m of midis) {
    const t = info.find((x) => ((midiOf({ ...x.note, octave: 4 }) - m) % 12 + 12) % 12 === 0);
    out[m] = t ? (t.interval.num > 7 ? 'T' : t.degree) : '?';
  }
  return out;
}

/** 분석에서 찾은 기법을 프로젝트의 techniques 필드에 기록 (라이브러리 검색용) */
function TechniqueSync({ techniques }: { techniques: string[] }) {
  const { project, update } = useLab();
  useEffect(() => {
    const a = [...techniques].sort().join('|'), b = [...project.techniques].sort().join('|');
    if (a !== b) update((q) => ({ ...q, techniques: [...new Set(techniques)] }), false);
  }, [techniques.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function AnalysisView({ a, onPick, selIdx }: { a: ReturnType<typeof analyzeProgression>; onPick: (i: number) => void; selIdx: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const idx = open ?? (selIdx >= 0 ? selIdx : null);
  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-line bg-bg/60 p-3 text-sm">
        <div className="mb-1 font-semibold">조성: {keyName(a.key)} {a.keyAmbiguous && <span className="text-warn">(모호함)</span>}</div>
        <div className="text-[12px] text-sub">조성 후보(자동 추정): {a.keyCandidates.slice(0, 3).map((c) => `${keyName(c.key)} ${c.score.toFixed(2)}`).join(' · ')}</div>
        <ul className="mt-2 list-disc pl-5 leading-6">{a.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-[11px] text-sub"><th className="p-1">#</th><th className="p-1">코드</th><th className="p-1">로마 숫자</th><th className="p-1">기능</th><th className="p-1">범주</th><th className="p-1">확실성</th><th className="p-1">구성음</th></tr></thead>
          <tbody>
            {a.chords.map((c, i) => {
              const top = c.interpretations[0];
              return (
                <tr key={i} onClick={() => { setOpen(i); onPick(i); playChord(c.chord); }} className={`cursor-pointer border-t border-line ${idx === i ? 'bg-accent/20' : 'hover:bg-panel'}`}>
                  <td className="p-1 text-sub">{i + 1}</td><td className="p-1 font-semibold">{c.symbol}</td><td className="p-1 font-mono text-glow">{top.roman}</td>
                  <td className="p-1"><FnBadge i={top} /></td><td className="p-1 text-[12px]">{top.category === 'diatonic' ? '다이아토닉' : top.category}{c.interpretations.length > 1 ? ` 외 ${c.interpretations.length - 1}` : ''}</td>
                  <td className="p-1"><Conf c={top.confidence} /></td><td className="p-1 text-[12px] text-sub">{c.tones.join(' ')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {idx !== null && a.chords[idx] && (
        <div><div className="mb-1 font-semibold">{idx + 1}번째 {a.chords[idx].symbol}의 해석 ({a.chords[idx].interpretations.length}가지)</div><InterpretationList list={a.chords[idx].interpretations} /></div>
      )}
      {a.cadences.length > 0 && <div><div className="mb-1 font-semibold">종지</div><ul className="space-y-1 text-sm">{a.cadences.map((c, i) => <li key={i}><b>{c.at}→{c.at + 1}번째</b> {c.ko} <Conf c={c.confidence} /><div className="text-[12px] text-sub">{c.detail}</div></li>)}</ul></div>}
      <div><div className="mb-1 font-semibold">베이스 움직임</div><div className="flex flex-wrap gap-1.5">{a.bassMotion.map((b) => <span key={b.at} className="chip">{b.at}→{b.at + 1}: {b.kind}</span>)}</div></div>
    </div>
  );
}

function SectionsEditor() {
  const { project: p, update } = useLab();
  const [name, setName] = useState('Intro');
  const [start, setStart] = useState(1);
  const [bars, setBars] = useState(4);
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm text-sub">섹션 표시 (인트로, A, B, 후렴, 브리지…) {p.sections.length ? `· ${p.sections.length}개` : ''}</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <select className="field" value={name} onChange={(e) => setName(e.target.value)}>{['Intro', 'A (Verse)', 'B (Pre-Chorus)', 'Chorus (サビ)', 'Bridge', 'Interlude', 'Outro', 'Drop', 'Build-up'].map((n) => <option key={n}>{n}</option>)}</select>
        <label className="label">시작 마디<input type="number" min={1} className="field ml-1 w-16" value={start} onChange={(e) => setStart(Number(e.target.value) || 1)} /></label>
        <label className="label">길이(마디)<input type="number" min={1} className="field ml-1 w-16" value={bars} onChange={(e) => setBars(Number(e.target.value) || 1)} /></label>
        <button className="btn" onClick={() => update((q) => ({ ...q, sections: [...q.sections, { id: uid(), name, startBar: start, bars }] }))}>추가</button>
        {p.sections.map((s) => <span key={s.id} className="chip">{s.name} {s.startBar}–{s.startBar + s.bars - 1}마디<button className="ml-1 text-bad" aria-label="섹션 삭제" onClick={() => update((q) => ({ ...q, sections: q.sections.filter((x) => x.id !== s.id) }))}>✕</button></span>)}
      </div>
    </details>
  );
}
