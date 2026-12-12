// Voicing & Voice Leading Lab
import { useMemo, useState, useEffect } from 'react';
import { type Chord, chordSymbol, tryParseChord } from '../core/harmony/chord';
import { voice, voiceProgression, VOICING_STYLES, type VoicingStyle, midis } from '../core/voicing/voicing';
import { analyzeVoiceLeading, voiceName, matchVoices } from '../core/voicing/voiceLeading';
import { type Pitch, midiOf, pitchName } from '../core/theory/pitch';
import { StaffNotation } from '../components/StaffNotation';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { PageHeader, Section } from '../components/ui';
import { audio } from '../audio/engine';
import { useLab, useHighlight } from '../state/stores';
import { sortedChords, toChord, projectKey } from '../model/project';

const VOICE_COLORS = ['#ff6b81', '#ffc65c', '#4fd1a5', '#6aa8ff', '#c38bff', '#ff9d5c', '#9bf'];

export default function VoicingLab() {
  const lab = useLab();
  const [text, setText] = useState(() => sortedChords(lab.project).map((c) => chordSymbol(toChord(c.chord), { ascii: true })).join(' ') || 'Cmaj7 Am7 Dm7 G7');
  const [style, setStyle] = useState<VoicingStyle>('close');
  const [smooth, setSmooth] = useState(true);
  const [center, setCenter] = useState(62);
  const [step, setStep] = useState(0);
  const [anim, setAnim] = useState(0);
  const hl = useHighlight();
  const chords = useMemo(() => text.split(/\s+/).map((s) => tryParseChord(s)).filter(Boolean) as Chord[], [text]);
  const bad = text.split(/\s+/).filter((s) => s && !tryParseChord(s));
  const vs = useMemo(() => voiceProgression(chords, { style, smooth, center }), [chords, style, smooth, center]);
  const alt = useMemo(() => voiceProgression(chords, { style, smooth: !smooth, center }), [chords, style, smooth, center]);
  const reports = vs.slice(1).map((v, i) => analyzeVoiceLeading(vs[i], v));
  const altCost = alt.slice(1).reduce((a, v, i) => a + analyzeVoiceLeading(alt[i], v).totalMotion, 0);
  const cost = reports.reduce((a, r) => a + r.totalMotion, 0);
  const cur = Math.min(step, Math.max(0, vs.length - 1));
  // 성부별 색: 같은 성부 번호
  const colorize = (v: Pitch[]) => Object.fromEntries(v.slice().sort((a, b) => midiOf(a) - midiOf(b)).map((p, i) => [midiOf(p), VOICE_COLORS[i % VOICE_COLORS.length]]));
  const columns = vs.map((v, i) => ({ pitches: v, top: chordSymbol(chords[i]), colors: colorize(v) }));
  const play = (i: number) => { const m = midis(vs[i]); audio.playNotes(m, { dur: 1.6 }); hl.set(m, chordSymbol(chords[i])); setStep(i); };
  // 애니메이션: 두 보이싱 사이를 보간해 건반 위로 이동을 보여 준다
  useEffect(() => {
    if (!anim) return;
    const t = setTimeout(() => setAnim((a) => (a >= 10 ? 0 : a + 1)), 60);
    return () => clearTimeout(t);
  }, [anim]);
  const pairs = cur > 0 ? matchVoices(vs[cur - 1], vs[cur]) : [];
  const animNotes = anim && pairs.length ? pairs.map(([a, b]) => Math.round(midiOf(a) + ((midiOf(b) - midiOf(a)) * anim) / 10)) : null;
  const report = cur > 0 ? reports[cur - 1] : null;
  return (
    <div className="space-y-4">
      <PageHeader title="보이싱 & 보이스 리딩 랩" sub="같은 화음이라도 음 배치에 따라 소리와 연결이 달라집니다. 최소 이동이 언제나 최선은 아닙니다." />
      <div className="card flex flex-wrap items-end gap-2 p-3">
        <label className="label grow">코드 진행 (공백으로 구분)<input className="field mt-1 w-full font-mono" value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button className="btn" onClick={() => setText(sortedChords(lab.project).map((c) => chordSymbol(toChord(c.chord), { ascii: true })).join(' '))}>진행 랩에서 가져오기</button>
        <label className="label">중심 음높이<input type="range" min={52} max={74} value={center} onChange={(e) => setCenter(Number(e.target.value))} className="ml-1 align-middle" /></label>
        <label className="label flex items-center gap-1"><input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} /> 최소 이동 연결</label>
        <button className="btn-accent" onClick={() => audio.play(vs.map((v, i) => ({ beat: i * 2, dur: 2, midis: midis(v), part: 'chord' as const, index: i })), { bpm: 80, beatsPerBar: 4, instrument: lab.project.instrument, onStep: (e) => { setStep(e.index ?? 0); hl.set(e.midis); } })}>▶ 진행 재생</button>
      </div>
      {bad.length > 0 && <p className="text-sm text-bad">읽을 수 없는 기호: {bad.join(', ')}</p>}
      <div className="flex flex-wrap gap-1">{VOICING_STYLES.map((s) => <button key={s.id} onClick={() => setStyle(s.id)} title={s.desc} className={`rounded-md border px-2.5 py-1 text-sm ${style === s.id ? 'border-glow bg-accent' : 'border-line bg-surface'}`}>{s.ko}</button>)}</div>
      <p className="text-sm text-sub">{VOICING_STYLES.find((s) => s.id === style)!.desc}</p>
      <div className="card overflow-x-auto p-3 scroll-thin"><StaffNotation columns={columns} active={cur} onColumn={play} colWidth={84} keySig={projectKey(lab.project)} /></div>
      <p className="text-[12px] text-sub">색은 성부(아래부터 {VOICE_COLORS.slice(0, 4).map((c, i) => <span key={c} style={{ color: c }}>{i === 0 ? '베이스' : i === 1 ? '테너' : i === 2 ? '알토' : '소프라노'} </span>)})를 뜻합니다. 성부 수가 화음마다 다르면 가장 가까운 음끼리 이어 봅니다.</p>
      <div className="card p-3">
        <PianoKeyboard highlight={animNotes ?? hl.notes} label={animNotes ? '이동 중…' : hl.label} roles={Object.fromEntries((animNotes ?? []).map((m, i) => [m, ['R', '3', '5', '7'][i % 4]]))} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn" disabled={cur === 0} onClick={() => play(cur - 1)}>◀ 이전 화음</button>
          <button className="btn" disabled={cur >= vs.length - 1} onClick={() => play(cur + 1)}>다음 화음 ▶</button>
          <button className="btn" disabled={cur === 0} onClick={() => setAnim(1)}>이동 애니메이션</button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={cur > 0 ? `${chordSymbol(chords[cur - 1])} → ${chordSymbol(chords[cur])} 성부 진행` : '두 화음 사이를 보려면 두 번째 화음 이후를 선택하세요'}>
          {report && (
            <div className="space-y-2 text-sm">
              <p>공통음 유지 {report.commonTones}개 · 총 이동 {report.totalMotion}반음 · 반진행 {report.contrary} · 병진행 {report.similar} · 사진행 {report.oblique}</p>
              <table className="w-full"><tbody>{report.moves.map((m) => (
                <tr key={m.voice} className="border-t border-line"><td className="p-1" style={{ color: VOICE_COLORS[m.voice] }}>{voiceName(m.voice, report.moves.length)}</td><td className="p-1 font-mono">{pitchName(m.from)} → {pitchName(m.to)}</td><td className="p-1">{m.semis > 0 ? '+' : ''}{m.semis}</td><td className="p-1 text-sub">{{ static: '유지(공통음)', step: '순차', leap: '도약', 'large-leap': '큰 도약' }[m.motion]}</td></tr>))}</tbody></table>
              {report.issues.length ? <ul className="space-y-1">{report.issues.map((x, i) => <li key={i} className={x.severity === 'warn' ? 'text-warn' : 'text-sub'}>• {x.detail}</li>)}</ul> : <p className="text-ok">병행 5도·8도, 교차, 큰 도약이 없습니다.</p>}
            </div>
          )}
        </Section>
        <Section title="전체 비교와 대안">
          <div className="space-y-2 text-sm">
            <p>현재({smooth ? '최소 이동' : '고정 위치'}): 총 이동 <b>{cost}</b>반음 · 대안({smooth ? '고정 위치' : '최소 이동'}): <b>{altCost}</b>반음</p>
            <button className="btn" onClick={() => audio.play(alt.map((v, i) => ({ beat: i * 2, dur: 2, midis: midis(v), part: 'chord' as const })), { bpm: 80, beatsPerBar: 4 })}>▶ 대안 듣기</button>
            <p className="text-sub leading-6">최소 이동은 안쪽 성부를 매끄럽게 만들지만, 멜로디처럼 들려야 할 최상성은 일부러 도약하게 둘 수도 있습니다. 후렴에서 음역을 올려 고조감을 만들 때는 이동량이 커지는 것이 의도입니다.</p>
            <div className="text-[12px] text-sub">각 화음 보이싱: {vs.map((v, i) => `${chordSymbol(chords[i])}[${v.map((p) => pitchName(p)).join(' ')}]`).join('  ')}</div>
            <button className="btn" onClick={() => { const v0 = voice(chords[cur], { style, center }); audio.playNotes(midis(v0)); }}>선택 화음 단독 보이싱 듣기</button>
          </div>
        </Section>
      </div>
    </div>
  );
}
