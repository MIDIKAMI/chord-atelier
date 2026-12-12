// MIDI Studio: 내보내기(트랙 분리, BPM·박자·조표, 길이·벨로시티), 가져오기 + 분석, WAV 렌더링
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLab, useHighlight } from '../state/stores';
import { toMidiTracks, keySigFor, toPlayEvents, beatsPerBar, newProject, uid, fromChord, type Project } from '../model/project';
import { writeMidi, parseMidi } from '../midi/smf';
import { analyzeMidi, type MidiAnalysis, describeKeyEstimate } from '../midi/analyze';
import { chordSymbol } from '../core/harmony/chord';
import { keyName } from '../core/theory/key';
import { midiName } from '../core/theory/pitch';
import { PageHeader, Section, download, useToast, Conf, InterpretationList } from '../components/ui';
import { audio, INSTRUMENTS, type InstrumentId } from '../audio/engine';
import { projectsDb } from '../storage/db';

export default function MidiStudio() {
  const { project: p, load } = useLab();
  const nav = useNavigate();
  const toast = useToast();
  const [opt, setOpt] = useState({ chords: true, melody: true, bass: true, separate: true, velocity: 90, noteLength: 1 });
  const [wavInst, setWavInst] = useState<InstrumentId>(p.instrument);
  const [rendering, setRendering] = useState(false);
  const [file, setFile] = useState<{ name: string; buf: ArrayBuffer } | null>(null);
  const [an, setAn] = useState<MidiAnalysis | null>(null);
  const [seg, setSeg] = useState(0);
  const [excl, setExcl] = useState<number[]>([]);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);

  const exportMidi = () => {
    const tracks = toMidiTracks(p, opt);
    if (!tracks.some((t) => t.notes.length)) { toast.show('내보낼 음표가 없습니다'); return; }
    const markers = p.sections.map((s) => ({ beat: (s.startBar - 1) * beatsPerBar(p), text: s.name }));
    const bytes = writeMidi(tracks, { bpm: p.bpm, timeSig: p.timeSig, keySig: keySigFor(p), markers });
    download(`${p.name || 'progression'}.mid`, bytes, 'audio/midi');
    toast.show(`MIDI 저장: ${tracks.length}트랙, ${tracks.reduce((a, t) => a + t.notes.length, 0)}음`);
  };
  const exportWav = async () => {
    setRendering(true);
    try {
      const blob = await audio.renderWav(toPlayEvents(p), { bpm: p.bpm, beatsPerBar: beatsPerBar(p), instrument: wavInst, style: p.playStyle });
      download(`${p.name || 'progression'}.wav`, blob, 'audio/wav');
      toast.show(`WAV 저장 (${(blob.size / 1024 / 1024).toFixed(1)}MB)`);
    } catch (e) { toast.show('렌더링 실패: ' + (e as Error).message); }
    setRendering(false);
  };
  const analyze = (buf: ArrayBuffer, segBeats = seg, ex = excl) => {
    try {
      const m = parseMidi(buf);
      setAn(analyzeMidi(m, { segBeats, excludeTracks: ex }));
      setErr('');
    } catch (e) { setErr((e as Error).message); setAn(null); }
  };
  const toProject = async () => {
    if (!an) return;
    const proj: Project = newProject({
      name: file?.name.replace(/\.midi?$/i, '') ?? '가져온 MIDI', bpm: Math.round(an.bpm), timeSig: an.timeSig, key: { tonic: { ...(an.keyFromFile ?? an.key).tonic }, mode: (an.keyFromFile ?? an.key).mode },
      chords: an.segments.filter((s) => s.chord).map((s) => ({ id: uid(), chord: fromChord(s.chord!), start: s.startBeat, dur: s.endBeat - s.startBeat, voicing: { style: 'auto', octaveShift: 0 } })),
      bars: Math.ceil((an.segments[an.segments.length - 1]?.endBeat ?? 4) / (an.timeSig[0] * 4 / an.timeSig[1])), source: `MIDI 가져오기: ${file?.name}`,
    });
    // 멜로디: 제외하지 않은 트랙 중 가장 높은 음역 트랙
    const m = parseMidi(file!.buf);
    const top = an.tracks.filter((t) => t.notes > 0).sort((a, b) => b.range[1] - a.range[1])[0];
    if (top) proj.melody = m.notes.filter((n) => n.track === top.index && n.channel !== 9).slice(0, 2000).map((n) => ({ id: uid(), midi: n.midi, start: n.startTick / m.ppq, dur: (n.endTick - n.startTick) / m.ppq, vel: n.velocity }));
    await projectsDb.put(proj);
    load(proj);
    nav('/lab');
  };
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="MIDI 스튜디오" sub="진행을 실제 .mid 파일로 내보내 DAW에서 쓰고, 외부 MIDI 파일을 가져와 화성을 분석합니다." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`내보내기: ${p.name}`}>
          <div className="space-y-2 text-sm">
            <div className="flex flex-wrap gap-3">
              {(['chords', 'bass', 'melody'] as const).map((k) => <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={opt[k]} onChange={(e) => setOpt({ ...opt, [k]: e.target.checked })} /> {{ chords: '코드', bass: '베이스', melody: '멜로디' }[k]}</label>)}
              <label className="flex items-center gap-1"><input type="checkbox" checked={opt.separate} onChange={(e) => setOpt({ ...opt, separate: e.target.checked })} /> 파트별 트랙 분리</label>
            </div>
            <label className="label block">벨로시티 {opt.velocity}<input type="range" min={30} max={127} value={opt.velocity} onChange={(e) => setOpt({ ...opt, velocity: Number(e.target.value) })} className="ml-2 align-middle" /></label>
            <label className="label block">음표 길이 {Math.round(opt.noteLength * 100)}% (스타카토 ↔ 레가토)<input type="range" min={0.25} max={1} step={0.05} value={opt.noteLength} onChange={(e) => setOpt({ ...opt, noteLength: Number(e.target.value) })} className="ml-2 align-middle" /></label>
            <p className="text-[12px] text-sub">포함: BPM {p.bpm}, 박자 {p.timeSig.join('/')}, 조표({keyName({ tonic: p.key.tonic as never, mode: p.key.mode })}), 섹션 마커 {p.sections.length}개. 보이싱은 진행 랩 설정 그대로입니다. 멜로디 {p.melody.length}음, 베이스 {p.bassMode === 'auto' ? '자동' : `${p.bass.length}음`}.</p>
            <button className="btn-accent" onClick={exportMidi}>⬇ MIDI 파일 다운로드</button>
          </div>
          <hr className="my-4 border-line" />
          <div className="space-y-2 text-sm">
            <div className="font-semibold">오디오(WAV) 렌더링</div>
            <select className="field" value={wavInst} onChange={(e) => setWavInst(e.target.value as InstrumentId)}>{INSTRUMENTS.map((i) => <option key={i.id} value={i.id}>{i.ko}</option>)}</select>
            <button className="btn" disabled={rendering} onClick={exportWav}>{rendering ? '렌더링 중…' : '⬇ WAV 다운로드 (44.1kHz 16bit)'}</button>
            <p className="text-[12px] text-sub">브라우저 안에서 오프라인으로 렌더링합니다. 베이스 파트는 베이스 신스로, 멜로디는 같은 악기로 들어갑니다.</p>
          </div>
        </Section>
        <Section title="가져오기와 분석">
          <input type="file" accept=".mid,.midi,audio/midi" className="field w-full" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const buf = await f.arrayBuffer(); setFile({ name: f.name, buf }); setExcl([]); analyze(buf, seg, []); }} />
          {err && <p className="mt-2 text-sm text-bad">{err}</p>}
          {an && file && (
            <div className="mt-3 space-y-3 text-sm">
              <p><b>{file.name}</b> · 음 {an.notesCount}개 · BPM {an.bpm} · {an.timeSig.join('/')} · PPQ {an.ppq}</p>
              {an.warnings.map((w, i) => <p key={i} className="text-warn text-[12px]">⚠ {w}</p>)}
              <div><div className="label">조성 추정 (Krumhansl–Kessler 프로파일 상관)</div>
                <p>{an.keyEstimates.slice(0, 3).map(describeKeyEstimate).join(' · ')}</p>
                {an.keyFromFile && <p className="text-[12px] text-sub">파일의 조표 메타데이터: {keyName(an.keyFromFile)} {keyName(an.keyFromFile) !== keyName(an.key) ? '(추정과 다름 — 둘 다 확인하세요)' : '(추정과 일치)'}</p>}
              </div>
              <div><div className="label mb-1">트랙 (체크 해제 = 화음 판정에서 제외, 예: 멜로디·드럼)</div>
                {an.tracks.map((t) => <label key={t.index} className="mr-3 inline-flex items-center gap-1"><input type="checkbox" checked={!excl.includes(t.index)} onChange={(e) => { const ex = e.target.checked ? excl.filter((x) => x !== t.index) : [...excl, t.index]; setExcl(ex); analyze(file.buf, seg, ex); }} /> {t.name} ({t.notes}음, {midiName(t.range[0])}–{midiName(t.range[1])})</label>)}
              </div>
              <label className="label">판정 단위<select className="field ml-2" value={seg} onChange={(e) => { const v = Number(e.target.value); setSeg(v); analyze(file.buf, v, excl); }}><option value={0}>반 마디(자동)</option><option value={1}>1박</option><option value={2}>2박</option><option value={4}>4박</option></select></label>
              <div className="scroll-thin max-h-80 overflow-y-auto">
                <table className="w-full"><thead><tr className="text-left text-[11px] text-sub"><th>마디</th><th>박</th><th>코드 후보 (점수)</th><th>베이스</th></tr></thead><tbody>
                  {an.segments.map((s, i) => (
                    <tr key={i} className="border-t border-line align-top"><td className="p-1">{s.bar}</td><td className="p-1 font-mono text-[12px]">{s.startBeat}–{s.endBeat}</td>
                      <td className="p-1">{s.candidates.length ? s.candidates.slice(0, 3).map((c, j) => <span key={j} className={j === 0 ? 'font-semibold' : 'ml-2 text-sub'}>{c.symbol} <span className="text-[11px]">({c.score.toFixed(2)})</span></span>) : <span className="text-sub">무음/판정 불가</span>}{s.ambiguous && <span className="ml-2 text-warn text-[11px]">모호</span>}</td>
                      <td className="p-1 text-[12px]">{s.bass !== null ? midiName(s.bass) : ''}</td></tr>))}
                </tbody></table>
              </div>
              {an.progression && (
                <div>
                  <div className="label mb-1">진행 분석 ({keyName(an.progression.key)} 기준)</div>
                  <ul className="list-disc pl-5 leading-6">{an.progression.summary.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  <div className="mt-2 flex flex-wrap gap-1">{an.progression.chords.map((c, i) => <button key={i} onClick={() => setOpen(open === i ? null : i)} className={`rounded-md border px-2 py-1 text-xs ${open === i ? 'border-glow bg-accent' : 'border-line'}`}>{c.symbol} <span className="font-mono text-glow">{c.interpretations[0].roman}</span> <Conf c={c.interpretations[0].confidence} /></button>)}</div>
                  {open !== null && an.progression.chords[open] && <div className="mt-2"><InterpretationList list={an.progression.chords[open].interpretations} /></div>}
                  <div className="mt-2 text-[12px] text-sub">베이스라인: {an.bassLine.slice(0, 32).map((b) => midiName(b.midi)).join(' ')}{an.bassLine.length > 32 ? ' …' : ''}</div>
                </div>
              )}
              <p className="text-[12px] text-sub">자동 화음 판정은 동시에 울리는 음의 길이·세기·박 위치로 점수를 매긴 후보입니다. 아르페지오나 비화성음이 많으면 틀릴 수 있으니 상위 후보를 함께 확인하세요.</p>
              <div className="flex gap-2">
                <button className="btn-accent" onClick={toProject}>진행 랩으로 가져오기</button>
                <button className="btn" onClick={() => { const m = parseMidi(file.buf); audio.play(m.notes.filter((n) => n.channel !== 9).slice(0, 3000).map((n) => ({ beat: n.startTick / m.ppq, dur: (n.endTick - n.startTick) / m.ppq, midis: [n.midi], part: 'melody' as const, vel: n.velocity / 127 })), { bpm: an.bpm, beatsPerBar: 4, onStep: (e) => useHighlight.getState().set(e.midis) }); }}>▶ 원본 미리듣기</button>
                <button className="btn" onClick={() => audio.stop()}>■</button>
              </div>
            </div>
          )}
        </Section>
      </div>
      <p className="text-[12px] text-sub">현재 프로젝트의 화음: {p.chords.length ? p.chords.slice().sort((a, b) => a.start - b.start).map((c) => chordSymbol({ root: c.chord.root as never, quality: c.chord.quality, alts: c.chord.alts as never, bass: c.chord.bass as never })).join(' – ') : '없음'}</p>
    </div>
  );
}
