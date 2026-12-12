import { useEffect, useState } from 'react';
import { useSettings } from '../state/stores';
import { INSTRUMENTS, PLAY_STYLES, audio } from '../audio/engine';
import { useMidiInput } from '../midi/webmidi';
import { PageHeader, Section, download, useToast } from '../components/ui';
import { exportAll, importAll, resultsDb, db } from '../storage/db';
import { midiName } from '../core/theory/pitch';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { useHighlight } from '../state/stores';

export default function Settings() {
  const { s, set } = useSettings();
  const midi = useMidiInput();
  const toast = useToast();
  const hl = useHighlight();
  const [confirm, setConfirm] = useState('');
  useEffect(() => { midi.refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="설정" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="오디오">
          <div className="grid gap-3 text-sm">
            <label className="label">기본 악기<select className="field mt-1 w-full" value={s.instrument} onChange={(e) => set({ instrument: e.target.value })}>{INSTRUMENTS.map((i) => <option key={i.id} value={i.id}>{i.ko}{i.kind === 'sample' ? ' (샘플)' : ' (합성)'}</option>)}</select></label>
            <label className="label">기본 연주 방식<select className="field mt-1 w-full" value={s.playStyle} onChange={(e) => set({ playStyle: e.target.value })}>{PLAY_STYLES.map((i) => <option key={i.id} value={i.id}>{i.ko}</option>)}</select></label>
            <label className="label">마스터 음량 {s.volumeDb} dB<input type="range" min={-30} max={6} value={s.volumeDb} onChange={(e) => set({ volumeDb: Number(e.target.value) })} className="mt-1 w-full" /></label>
            <button className="btn w-fit" onClick={() => audio.playNotes([60, 64, 67, 71], { style: 'arpUp', rate: 0.15 })}>소리 확인</button>
            <p className="text-[12px] text-sub">피아노 샘플: Salamander Grand Piano (Alexander Holm, CC BY 3.0). 나머지 음색은 Web Audio 합성입니다.</p>
          </div>
        </Section>
        <Section title="표기와 건반">
          <div className="grid gap-3 text-sm">
            <label className="label">임시표 표기<select className="field mt-1 w-full" value={s.notation} onChange={(e) => set({ notation: e.target.value as 'unicode' | 'ascii' })}><option value="unicode">♯ ♭ (유니코드)</option><option value="ascii"># b (ASCII)</option></select><span className="mt-1 block text-[11px] text-sub">음 이름·코드 기호에 적용됩니다. 로마 숫자는 항상 ♭/♯로 씁니다.</span></label>
            <label className="label">하단 건반 범위: {midiName(s.keyboardRange[0])}–{midiName(s.keyboardRange[1])}
              <select className="field mt-1 w-full" value={s.keyboardRange.join('-')} onChange={(e) => set({ keyboardRange: e.target.value.split('-').map(Number) as [number, number] })}>
                <option value="36-84">C2–C6 (4옥타브)</option><option value="48-84">C3–C6</option><option value="24-96">C1–C7 (6옥타브)</option><option value="21-108">A0–C8 (88건반)</option>
              </select></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={s.showNoteNames} onChange={(e) => set({ showNoteNames: e.target.checked })} /> 건반에 음 이름 표시</label>
          </div>
        </Section>
        <Section title="MIDI 키보드 입력 (Web MIDI)">
          {!midi.supported ? <p className="text-sm text-sub">이 브라우저는 Web MIDI API를 지원하지 않습니다(크롬·엣지·안드로이드 크롬에서 동작). 파일 가져오기는 MIDI 스튜디오에서 할 수 있습니다.</p> : (
            <div className="space-y-2 text-sm">
              <div className="flex gap-2"><select className="field" value={midi.activeId} onChange={(e) => { midi.connect(e.target.value); set({ midiInputId: e.target.value }); }}><option value="">사용 안 함</option>{midi.inputs.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select><button className="btn" onClick={() => midi.refresh()}>장치 새로고침</button></div>
              {midi.error && <p className="text-bad">{midi.error}</p>}
              {!midi.inputs.length && <p className="text-sub">연결된 MIDI 입력 장치가 없습니다.</p>}
              <p className="text-[12px] text-sub">누르는 음이 하단 건반에 표시되고, 2음 이상이면 코드 이름을 인식합니다. 진행 랩 인스펙터에서 “누른 음으로 화음 만들기”로 넣을 수 있습니다.</p>
              <PianoKeyboard highlight={hl.notes} label={hl.label} compact height={70} />
            </div>
          )}
        </Section>
        <Section title="AI 보조 (선택)">
          <div className="space-y-2 text-sm">
            <p className="text-sub leading-6">AI 보조는 Anthropic API를 브라우저에서 직접 호출합니다. 키는 이 기기의 IndexedDB에만 저장되며 백업 파일에는 포함되지 않습니다. 화성 계산은 AI가 아니라 이론 엔진이 하고, AI는 그 결과를 설명만 합니다.</p>
            <label className="label">API 키<input type="password" className="field mt-1 w-full font-mono" value={s.anthropicKey} onChange={(e) => set({ anthropicKey: e.target.value.trim() })} placeholder="sk-ant-..." autoComplete="off" /></label>
            <label className="label">모델<select className="field mt-1 w-full" value={s.aiModel} onChange={(e) => set({ aiModel: e.target.value })}><option value="claude-opus-5-5">Claude Opus 5.5 (기본)</option><option value="claude-sonnet-5-5">Claude Sonnet 5.5</option><option value="claude-haiku-5-5">Claude Haiku 5.5</option></select></label>
          </div>
        </Section>
        <Section title="데이터">
          <div className="flex flex-wrap gap-2 text-sm">
            <button className="btn" onClick={async () => download(`chord-atelier-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json')}>⬇ 전체 백업</button>
            <label className="btn cursor-pointer">⬆ 백업 복원<input type="file" accept=".json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const n = await importAll(JSON.parse(await f.text())); toast.show(`진행 ${n}개 복원`); } catch (x) { toast.show('실패: ' + (x as Error).message); } }} /></label>
            {confirm === 'results' ? <button className="btn border-bad text-bad" onClick={async () => { await resultsDb.clear(); setConfirm(''); toast.show('연습 기록을 지웠습니다'); }}>정말 연습 기록 삭제</button> : <button className="btn" onClick={() => setConfirm('results')}>연습 기록 지우기</button>}
            {confirm === 'all' ? <button className="btn border-bad text-bad" onClick={async () => { const d = await db(); for (const st of ['projects', 'progress', 'results', 'favorites', 'recent', 'corpusCache'] as const) await d.clear(st); setConfirm(''); toast.show('모든 데이터를 지웠습니다'); }}>정말 전부 삭제</button> : <button className="btn" onClick={() => setConfirm('all')}>모든 데이터 지우기</button>}
          </div>
        </Section>
      </div>
    </div>
  );
}
