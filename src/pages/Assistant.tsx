import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLab, useSettings } from '../state/stores';
import { askAssistant, engineFacts, errorMessage } from '../ai/assistant';
import { PageHeader, Section, playChord } from '../components/ui';
import { PURPOSE_KO } from '../core/progression/suggest';
import { FN_KO } from '../core/harmony/roman';
import { fromChord, uid } from '../model/project';
import { progressionText } from '../model/project';

const QUICK = ['이 진행을 분석해서 설명해 줘', '다음에 올 화음 3개를 추천해 줘', '더 애절하게 만들려면?', '후렴으로 쓰기에 부족한 점은?'];

export default function Assistant() {
  const { project: p, update } = useLab();
  const { s } = useSettings();
  const [q, setQ] = useState('');
  const [log, setLog] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);
  const facts = useMemo(() => engineFacts(p), [p]);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setErr(''); setBusy(true);
    const history = log.slice(-8);
    setLog((l) => [...l, { role: 'user', content: question }, { role: 'assistant', content: '' }]);
    setQ('');
    abort.current = new AbortController();
    try {
      const r = await askAssistant({ apiKey: s.anthropicKey, model: s.aiModel, project: p, question, history, signal: abort.current.signal,
        onText: (t) => setLog((l) => { const c = l.slice(); c[c.length - 1] = { role: 'assistant', content: c[c.length - 1].content + t }; return c; }) });
      if (r.refused) setLog((l) => { const c = l.slice(); c[c.length - 1] = { role: 'assistant', content: '(모델이 이 요청에 답하지 않았습니다.)' }; return c; });
      if (r.truncated) setErr('답변이 길이 제한으로 잘렸습니다.');
    } catch (e) { setErr(errorMessage(e)); setLog((l) => l.slice(0, -1)); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <PageHeader title="AI 보조" sub="화성 계산은 이론 엔진이 하고, AI는 그 계산 결과만을 근거로 설명합니다. 키가 없어도 엔진 설명은 그대로 볼 수 있습니다." />
      <p className="text-sm text-sub">대상: <b className="text-text">{p.name}</b> · <span className="font-mono">{progressionText(p) || '(빈 진행)'}</span> <Link to="/lab" className="text-glow underline">진행 랩에서 바꾸기</Link></p>
      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="AI에게 묻기">
          {!s.anthropicKey ? (
            <p className="text-sm leading-6 text-sub">Anthropic API 키가 설정되지 않았습니다. <Link to="/settings" className="text-glow underline">설정</Link>에서 키를 넣으면 이 화면에서 질문할 수 있습니다. 키는 이 기기에만 저장됩니다. 키가 없어도 오른쪽의 엔진 분석과 추천은 모두 동작합니다.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1">{QUICK.map((x) => <button key={x} className="btn-ghost" disabled={busy} onClick={() => ask(x)}>{x}</button>)}</div>
              <div className="scroll-thin max-h-[480px] space-y-2 overflow-y-auto">
                {log.map((m, i) => <div key={i} className={`whitespace-pre-wrap rounded-lg p-3 text-sm leading-6 ${m.role === 'user' ? 'bg-accent/25' : 'border border-line bg-bg/60'}`}>{m.content || (busy && i === log.length - 1 ? '생각하는 중…' : '')}</div>)}
              </div>
              {err && <p className="text-sm text-bad">{err}</p>}
              <div className="flex gap-2">
                <textarea className="field grow" rows={2} value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 3번째 화음 대신 무엇을 쓸 수 있을까?" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q); } }} />
                {busy ? <button className="btn" onClick={() => abort.current?.abort()}>중지</button> : <button className="btn-accent" onClick={() => ask(q)}>보내기</button>}
              </div>
              <p className="text-[11px] text-sub">모델: {s.aiModel} · 질문마다 엔진 분석 결과가 함께 전송됩니다. 요금은 본인 API 계정에 청구됩니다.</p>
            </div>
          )}
        </Section>
        <Section title="엔진 분석(결정적 계산)">
          <pre className="scroll-thin max-h-72 overflow-auto whitespace-pre-wrap text-[12px] leading-5 text-sub">{facts.text}</pre>
          <div className="mt-3 space-y-2">
            <div className="label">다음 화음 추천 (엔진)</div>
            {facts.suggestions.slice(0, 6).map((sg) => (
              <div key={sg.symbol} className="rounded-lg border border-line bg-bg/60 p-2 text-sm">
                <div className="flex items-center gap-2"><button className="font-semibold text-glow" onClick={() => playChord(sg.chord)}>{sg.symbol}</button><span className="font-mono">{sg.roman}</span><span className="text-[11px] text-sub">{sg.functions.map((f) => FN_KO[f]).join('/')} · {PURPOSE_KO[sg.purpose]}</span>
                  <button className="btn-ghost ml-auto" onClick={() => update((x) => { const end = x.chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0); return { ...x, chords: [...x.chords, { id: uid(), chord: fromChord(sg.chord), start: end, dur: 4, voicing: { style: 'auto', octaveShift: 0 } }] }; })}>넣기</button></div>
                <div className="text-[12px] text-sub">{sg.character} · {sg.reasons.join(' ')}{sg.alternatives.length ? ` · 대안 ${sg.alternatives.join(', ')}` : ''}</div>
              </div>))}
          </div>
        </Section>
      </div>
    </div>
  );
}
