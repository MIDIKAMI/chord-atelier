// 객관식 문제 진행기: 문제 생성 → 듣기/보기 → 채점 → 해설 → 기록 저장
import { useEffect, useMemo, useState } from 'react';
import { generate, mulberry, type ExerciseSpec, type Question } from '../exercises/generators';
import { StaffNotation } from './StaffNotation';
import { audio } from '../audio/engine';
import { resultsDb, type ResultRecord } from '../storage/db';
import { useHighlight } from '../state/stores';

export async function playQuestion(q: Question) {
  if (!q.play) return;
  const { midis, style } = q.play;
  if (style === 'seq' || midis.length > 1) {
    const step = midis.every((m) => m.length === 1) ? 0.9 : 2;
    await audio.play(midis.map((m, i) => ({ beat: i * step, dur: step * 0.95, midis: m, part: 'chord' as const, index: i })), { bpm: 90, beatsPerBar: 4, style: 'block', onStep: (e) => useHighlight.getState().set(e.midis) });
  } else {
    audio.playNotes(midis[0], { dur: 2, style: style === 'arpUp' ? 'arpUp' : 'block' });
    useHighlight.getState().set(midis[0]);
  }
}

export interface QuizProps {
  specs: ExerciseSpec[]; count?: number; area: ResultRecord['area']; kind: string; level?: string;
  onFinish?: (correct: number, total: number) => void; onAnswer?: (correct: boolean, spec: ExerciseSpec) => void; endless?: boolean; nextSpec?: () => ExerciseSpec;
}

export function Quiz({ specs, count = 5, area, kind, level, onFinish, onAnswer, endless = false, nextSpec }: QuizProps) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const rng = useMemo(() => mulberry(seed), [seed]);
  const [i, setI] = useState(0);
  const [spec, setSpec] = useState<ExerciseSpec>(() => nextSpec?.() ?? specs[0]);
  const [q, setQ] = useState<Question>(() => generate(spec, rng));
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => { if (q.hideSymbolUntilAnswered) playQuestion(q); }, [q]);
  const answer = async (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    const ok = k === q.answer;
    if (ok) setScore((s) => s + 1);
    onAnswer?.(ok, spec);
    await resultsDb.add({ area, kind: `${kind}:${spec.type}`, correct: ok, score: ok ? 1 : 0, at: Date.now(), level, detail: q.prompt });
  };
  const next = () => {
    if (!endless && i + 1 >= count) { setDone(true); onFinish?.(score, count); return; }
    const s = nextSpec?.() ?? specs[(i + 1) % specs.length];
    setSpec(s);
    setQ(generate(s, rng));
    setPicked(null);
    setI(i + 1);
  };
  const restart = () => { setSeed(Math.floor(Math.random() * 1e9)); setI(0); setScore(0); setDone(false); setPicked(null); const s = nextSpec?.() ?? specs[0]; setSpec(s); setQ(generate(s, mulberry(Math.floor(Math.random() * 1e9)))); };
  if (done) return (
    <div className="rounded-xl border border-line bg-bg/60 p-4 text-center">
      <div className="text-2xl font-bold">{score} / {count}</div>
      <p className="mt-1 text-sub">{score / count >= 0.8 ? '통과! 기록이 저장되었습니다.' : '80% 이상이면 통과입니다. 다시 풀어 보세요.'}</p>
      <button className="btn-accent mt-3" onClick={restart}>새 문제로 다시</button>
    </div>
  );
  return (
    <div className="rounded-xl border border-line bg-bg/60 p-4">
      <div className="mb-2 flex items-center gap-2 text-[12px] text-sub"><span>{endless ? `${i + 1}번째` : `${i + 1} / ${count}`}</span><span>정답 {score}</span>{level && <span className="chip">{level}</span>}</div>
      <p className="mb-3 text-[15px] font-medium leading-7">{q.prompt}</p>
      {q.staff && <div className="mb-3 overflow-x-auto scroll-thin"><StaffNotation columns={q.staff.map((s) => ({ pitches: s.pitches, top: picked !== null ? s.top : undefined }))} keySig={q.keySig} colWidth={90} /></div>}
      {q.play && <button className="btn mb-3" onClick={() => playQuestion(q)}>▶ {q.hideSymbolUntilAnswered ? '다시 듣기' : '듣기'}</button>}
      <div className="grid gap-2 sm:grid-cols-2">
        {q.options.map((o, k) => {
          const st = picked === null ? 'border-line hover:border-glow' : k === q.answer ? 'border-ok bg-ok/15' : k === picked ? 'border-bad bg-bad/15' : 'border-line opacity-60';
          return <button key={k} disabled={picked !== null} onClick={() => answer(k)} className={`rounded-lg border px-3 py-2 text-left text-sm ${st}`}>{o}</button>;
        })}
      </div>
      {picked !== null && (
        <div className="mt-3 space-y-2">
          <p className={picked === q.answer ? 'text-ok' : 'text-bad'}>{picked === q.answer ? '정답!' : `오답. 정답은 “${q.options[q.answer]}”`}</p>
          <p className="text-sm leading-6 text-sub">{q.explanation}</p>
          <button className="btn-accent" onClick={next}>{!endless && i + 1 >= count ? '결과 보기' : '다음 문제'}</button>
        </div>
      )}
    </div>
  );
}
