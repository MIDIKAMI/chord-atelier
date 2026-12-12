// Ear Training: 화음·진행·음정·베이스 × Beginner/Intermediate/Advanced/Expert, 적응형 난이도
import { useEffect, useRef, useState } from 'react';
import { Quiz } from '../components/Quiz';
import { PageHeader, Section, Tabs } from '../components/ui';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { useHighlight } from '../state/stores';
import { recentDb, resultsDb, type ResultRecord } from '../storage/db';
import type { ExerciseSpec, ExerciseType } from '../exercises/generators';

type Cat = 'chord' | 'progression' | 'interval' | 'bass';
const CAT: Record<Cat, { ko: string; type: ExerciseType; desc: string[] }> = {
  chord: { ko: '화음 종류', type: 'chord-quality-ear', desc: ['장/단', '장/단/감/증', '7화음 5종', '텐션·sus·add 화음'] },
  progression: { ko: '코드 진행', type: 'progression-ear', desc: ['I·IV·V·vi 기본 진행', '다이아토닉 4화음 진행', '부속 도미넌트·차용', 'J-POP 7화음 진행·트라이톤 대리'] },
  interval: { ko: '음정', type: 'interval-ear', desc: ['장3도·완전5도·옥타브·장2도', '주요 음정 7종', '12음정 전체', '12음정 전체(화성적 포함)'] },
  bass: { ko: '베이스 라인', type: 'bass-ear', desc: ['도수 1·4·5·6', '하행 라인', '크로매틱 라인', '크로매틱 라인'] },
};
const LV = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

export default function EarTraining() {
  const [cat, setCat] = useState<Cat>('chord');
  const [level, setLevel] = useState(1);
  const [adaptive, setAdaptive] = useState(true);
  const [msg, setMsg] = useState('');
  const [stats, setStats] = useState<ResultRecord[]>([]);
  const recent = useRef<boolean[]>([]);
  const hl = useHighlight();
  useEffect(() => { recentDb.get(`ear-level-${cat}`).then((v) => setLevel(v ? Number(v) : 1)); recent.current = []; setMsg(''); }, [cat]);
  useEffect(() => { resultsDb.byArea('ear').then(setStats); }, [cat, msg]);
  const levelRef = useRef(level); levelRef.current = level;
  const spec = (): ExerciseSpec => ({ type: CAT[cat].type, level: levelRef.current as 1 | 2 | 3 | 4 });
  const onAnswer = (ok: boolean) => {
    recent.current = [...recent.current, ok].slice(-10);
    if (!adaptive) return;
    const r = recent.current;
    const correct = r.filter(Boolean).length;
    if (r.length >= 8 && correct >= 8 && levelRef.current < 4) { const n = levelRef.current + 1; setLevel(n); recentDb.set(`ear-level-${cat}`, String(n)); recent.current = []; setMsg(`최근 ${r.length}문제 중 ${correct}개 정답 → ${LV[n - 1]}로 올립니다.`); }
    else if (r.length >= 6 && correct <= r.length * 0.4 && levelRef.current > 1) { const n = levelRef.current - 1; setLevel(n); recentDb.set(`ear-level-${cat}`, String(n)); recent.current = []; setMsg(`최근 ${r.length}문제 중 ${correct}개 정답 → ${LV[n - 1]}로 내립니다.`); }
  };
  const byKind = (k: string) => { const s = stats.filter((x) => x.kind.startsWith(`ear-${k}`)); return s.length ? `${Math.round((s.filter((x) => x.correct).length / s.length) * 100)}% (${s.length}문제)` : '기록 없음'; };
  return (
    <div className="space-y-4">
      <PageHeader title="청음 훈련" sub="문제는 매번 이론 엔진이 새로 만듭니다. 적응형 모드에서는 최근 정답률로 난이도를 자동 조정합니다." />
      <Tabs<Cat> value={cat} onChange={setCat} tabs={(Object.keys(CAT) as Cat[]).map((c) => ({ id: c, label: CAT[c].ko }))} />
      <div className="flex flex-wrap items-center gap-2">
        {LV.map((l, i) => <button key={l} onClick={() => { setLevel(i + 1); recentDb.set(`ear-level-${cat}`, String(i + 1)); recent.current = []; }} className={`rounded-md border px-3 py-1 text-sm ${level === i + 1 ? 'border-glow bg-accent' : 'border-line'}`}>{l}</button>)}
        <label className="ml-2 flex items-center gap-1 text-sm"><input type="checkbox" checked={adaptive} onChange={(e) => setAdaptive(e.target.checked)} /> 적응형 난이도</label>
        <span className="text-sm text-sub">· {CAT[cat].desc[level - 1]}</span>
      </div>
      {msg && <p className="text-sm text-glow">{msg}</p>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3">
          <Quiz key={`${cat}-${level}`} specs={[spec()]} nextSpec={spec} endless area="ear" kind={`ear-${cat}`} level={LV[level - 1]} onAnswer={onAnswer} />
          <PianoKeyboard highlight={hl.notes} compact height={80} />
          <p className="text-[12px] text-sub">답을 고르기 전에는 건반을 보지 말고 소리로만 판단해 보세요. 건반은 재생과 동시에 표시됩니다.</p>
        </div>
        <Section title="누적 정답률">
          <ul className="space-y-1 text-sm">{(Object.keys(CAT) as Cat[]).map((c) => <li key={c} className="flex justify-between"><span>{CAT[c].ko}</span><span className="text-sub">{byKind(c)}</span></li>)}</ul>
          <p className="mt-2 text-[12px] text-sub">최근 10문제: {recent.current.map((x) => (x ? '○' : '×')).join(' ') || '-'}</p>
        </Section>
      </div>
    </div>
  );
}
