// Composition Training: 7가지 과제, 다중 정답 채점
import { useMemo, useState } from 'react';
import { PageHeader, Section, Tabs, KeySelect } from '../components/ui';
import { ProgressionInput, playChords } from '../components/ProgressionInput';
import { ChordPicker } from '../components/ChordPicker';
import {
  type Grade, parseList, makeContinuation, gradeContinuation, MOODS, type Mood, MOOD_HINT, gradeMood, makeTransform, gradeTransform,
  makeAnalysis, gradeAnalysis, makeSubstitution, gradeSubstitution, makeSection, gradeSection, GENRE_CHALLENGES, gradeGenre,
} from '../exercises/composition';
import { mulberry } from '../exercises/generators';
import { type Chord, chordSymbol } from '../core/harmony/chord';
import { key as mkKey, type Key, keyName } from '../core/theory/key';
import { resultsDb } from '../storage/db';
import { useLab } from '../state/stores';
import { projectFromSymbols } from '../model/project';
import { projectsDb } from '../storage/db';
import { useNavigate } from 'react-router-dom';

type T = 'continuation' | 'mood' | 'transform' | 'analysis' | 'substitution' | 'section' | 'genre';
const TABS: { id: T; label: string }[] = [
  { id: 'continuation', label: '화음 이어 쓰기' }, { id: 'mood', label: '분위기 작곡' }, { id: 'transform', label: '진행 변형' }, { id: 'analysis', label: '화성 분석' },
  { id: 'substitution', label: '대리 화음' }, { id: 'section', label: '섹션 작곡' }, { id: 'genre', label: '장르 챌린지' },
];

function GradeView({ g }: { g: Grade }) {
  const color = { excellent: 'text-ok', good: 'text-ok', partial: 'text-warn', retry: 'text-bad' }[g.verdict];
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-line bg-bg/60 p-3">
      <div className={`text-lg font-bold ${color}`}>{g.score}점 · {{ excellent: '훌륭해요', good: '좋아요', partial: '일부 충족', retry: '다시 시도' }[g.verdict]}</div>
      <ul className="space-y-1 text-sm">{g.checks.map((c, i) => <li key={i}><span className={c.ok ? 'text-ok' : 'text-bad'}>{c.ok ? '✓' : '✗'}</span> <b>{c.label}</b> <span className="text-sub">— {c.detail}</span></li>)}</ul>
      {g.notes.length > 0 && <ul className="list-disc pl-5 text-[13px] text-sub">{g.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {g.alternatives.length > 0 && <div className="text-[13px]"><b>다른 가능한 답:</b> <span className="text-sub">{g.alternatives.join(' · ')}</span></div>}
    </div>
  );
}

export default function Training() {
  const [tab, setTab] = useState<T>('continuation');
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const r = useMemo(() => mulberry(seed), [seed, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [text, setText] = useState('');
  const [grade, setGrade] = useState<Grade | null>(null);
  const nav = useNavigate();
  const reset = () => { setSeed(Math.floor(Math.random() * 1e9)); setText(''); setGrade(null); };
  const record = async (g: Grade, detail: string) => { setGrade(g); await resultsDb.add({ area: 'training', kind: tab, correct: g.score >= 70, score: g.score, at: Date.now(), detail }); };
  const saveToLab = async (chords: Chord[], k: Key, name: string) => { const p = projectFromSymbols(chords.map((c) => chordSymbol(c, { ascii: true })).join(' '), { name, key: k }); p.source = '작곡 훈련 답안'; await projectsDb.put(p); useLab.getState().load(p); nav('/lab'); };
  return (
    <div className="space-y-4">
      <PageHeader title="작곡 훈련" sub="정답이 하나가 아닌 과제들입니다. 채점은 이론 엔진의 분석 근거로 하며, 다른 가능한 답도 함께 보여 줍니다." />
      <Tabs<T> value={tab} onChange={(t) => { setTab(t); reset(); }} tabs={TABS} />
      <div key={`${tab}-${seed}`}>
        {tab === 'continuation' && <Continuation r={r} onGrade={record} reset={reset} />}
        {tab === 'mood' && <MoodTask text={text} setText={setText} onGrade={record} grade={grade} save={saveToLab} />}
        {tab === 'transform' && <TransformT r={r} text={text} setText={setText} onGrade={record} reset={reset} />}
        {tab === 'analysis' && <AnalysisT r={r} onGrade={record} reset={reset} />}
        {tab === 'substitution' && <SubstT r={r} onGrade={record} reset={reset} />}
        {tab === 'section' && <SectionT r={r} text={text} setText={setText} onGrade={record} reset={reset} save={saveToLab} />}
        {tab === 'genre' && <GenreT text={text} setText={setText} onGrade={record} save={saveToLab} />}
        {grade && tab !== 'mood' && <GradeView g={grade} />}
      </div>
    </div>
  );
}

type GradeFn = (g: Grade, detail: string) => void;

function Continuation({ r, onGrade, reset }: { r: () => number; onGrade: GradeFn; reset: () => void }) {
  const [t] = useState(() => makeContinuation(r));
  const [c, setC] = useState<Chord | undefined>();
  return (
    <Section title={t.prompt} right={<><button className="btn" onClick={() => playChords(t.given)}>▶ 주어진 진행</button><button className="btn" onClick={reset}>새 문제</button></>}>
      <ChordPicker k={t.key} value={c} onChange={setC} compact />
      <div className="mt-2 flex gap-2">
        <button className="btn" disabled={!c} onClick={() => c && playChords([...t.given, c])}>▶ 이어서 듣기</button>
        <button className="btn-accent" disabled={!c} onClick={() => c && onGrade(gradeContinuation(t, c), `${t.prompt} → ${chordSymbol(c)}`)}>채점</button>
      </div>
    </Section>
  );
}

function MoodTask({ text, setText, onGrade, grade, save }: { text: string; setText: (s: string) => void; onGrade: GradeFn; grade: Grade | null; save: (c: Chord[], k: Key, n: string) => void }) {
  const [mood, setMood] = useState<Mood>('애절한');
  const [k, setK] = useState<Key>(mkKey('C'));
  const { chords } = parseList(text);
  return (
    <Section title="분위기에 맞는 진행 쓰기" right={<KeySelect value={k} onChange={setK} />}>
      <div className="mb-2 flex flex-wrap gap-1">{MOODS.map((m) => <button key={m} onClick={() => setMood(m)} className={`rounded-md border px-2.5 py-1 text-sm ${mood === m ? 'border-glow bg-accent' : 'border-line'}`}>{m}</button>)}</div>
      <p className="mb-2 text-sm text-sub">“{mood}” 분위기의 진행을 4~8개 화음으로 써 보세요. 참고 경향: {MOOD_HINT[mood]}</p>
      <ProgressionInput k={k} value={text} onChange={setText} />
      <div className="mt-2 flex gap-2"><button className="btn-accent" disabled={chords.length < 3} onClick={() => onGrade(gradeMood(mood, k, chords), `${mood}: ${text}`)}>채점</button>
        <button className="btn" disabled={!chords.length} onClick={() => save(chords, k, `${mood} 분위기 진행`)}>진행 랩으로</button></div>
      {grade && <GradeView g={grade} />}
    </Section>
  );
}

function TransformT({ r, text, setText, onGrade, reset }: { r: () => number; text: string; setText: (s: string) => void; onGrade: GradeFn; reset: () => void }) {
  const [t] = useState(() => makeTransform(r));
  const { chords } = parseList(text);
  return (
    <Section title={t.prompt} right={<><button className="btn" onClick={() => playChords(t.original)}>▶ 원래 진행</button><button className="btn" onClick={reset}>새 문제</button></>}>
      <button className="btn-ghost mb-2" onClick={() => setText(t.original.map((c) => chordSymbol(c, { ascii: true })).join(' '))}>원래 진행 불러와서 고치기</button>
      <ProgressionInput k={t.key} value={text} onChange={setText} />
      <button className="btn-accent mt-2" disabled={!chords.length} onClick={() => onGrade(gradeTransform(t, chords), `${t.prompt} → ${text}`)}>채점</button>
    </Section>
  );
}

function AnalysisT({ r, onGrade, reset }: { r: () => number; onGrade: GradeFn; reset: () => void }) {
  const [t] = useState(() => makeAnalysis(r));
  const [ans, setAns] = useState<string[]>(() => t.chords.map(() => ''));
  return (
    <Section title={t.prompt} right={<><button className="btn" onClick={() => playChords(t.chords)}>▶ 듣기</button><button className="btn" onClick={reset}>새 문제</button></>}>
      <div className="flex flex-wrap gap-3">{t.chords.map((c, i) => (
        <label key={i} className="flex flex-col items-center gap-1"><span className="text-lg font-semibold">{chordSymbol(c)}</span>
          <input className="field w-24 text-center font-mono" value={ans[i]} placeholder="예: V7/vi" onChange={(e) => setAns(ans.map((a, j) => (j === i ? e.target.value : a)))} /></label>))}</div>
      <p className="mt-2 text-[12px] text-sub">입력 예: I, ii7, V7/V, ♭VI 또는 bVI, viiø7 또는 viim7b5, N6, It+6. 전위 숫자는 생략해도 됩니다. ({keyName(t.key)})</p>
      <button className="btn-accent mt-2" onClick={() => onGrade(gradeAnalysis(t, ans), `${t.chords.map((c) => chordSymbol(c)).join(' ')} → ${ans.join(' ')}`)}>채점</button>
    </Section>
  );
}

function SubstT({ r, onGrade, reset }: { r: () => number; onGrade: GradeFn; reset: () => void }) {
  const [t] = useState(() => makeSubstitution(r));
  const [c, setC] = useState<Chord | undefined>();
  return (
    <Section title={t.prompt} right={<><button className="btn" onClick={() => playChords(t.chords)}>▶ 원래 진행</button><button className="btn" onClick={reset}>새 문제</button></>}>
      <ChordPicker k={t.key} value={c} onChange={setC} compact />
      <div className="mt-2 flex gap-2">
        <button className="btn" disabled={!c} onClick={() => c && playChords(t.chords.map((x, i) => (i === t.target ? c : x)))}>▶ 바꾼 진행</button>
        <button className="btn-accent" disabled={!c} onClick={() => c && onGrade(gradeSubstitution(t, c), `${t.prompt} → ${chordSymbol(c)}`)}>채점</button>
      </div>
    </Section>
  );
}

function SectionT({ r, text, setText, onGrade, reset, save }: { r: () => number; text: string; setText: (s: string) => void; onGrade: GradeFn; reset: () => void; save: (c: Chord[], k: Key, n: string) => void }) {
  const [t] = useState(() => makeSection(r));
  const { chords } = parseList(text);
  return (
    <Section title={t.prompt} right={<button className="btn" onClick={reset}>새 과제</button>}>
      <ul className="mb-2 list-disc pl-5 text-sm">{t.requirements.map((x) => <li key={x}>{x}</li>)}</ul>
      <ProgressionInput k={t.key} value={text} onChange={setText} />
      <div className="mt-2 flex gap-2"><button className="btn-accent" disabled={chords.length < 4} onClick={() => onGrade(gradeSection(t, chords), `${t.prompt} → ${text}`)}>채점</button>
        <button className="btn" disabled={!chords.length} onClick={() => save(chords, t.key, t.section)}>진행 랩으로</button></div>
    </Section>
  );
}

function GenreT({ text, setText, onGrade, save }: { text: string; setText: (s: string) => void; onGrade: GradeFn; save: (c: Chord[], k: Key, n: string) => void }) {
  const [id, setId] = useState(GENRE_CHALLENGES[0].id);
  const g = GENRE_CHALLENGES.find((x) => x.id === id)!;
  const [k, setK] = useState<Key>(mkKey(g.key === 'minor' ? 'A' : 'C', g.key));
  const { chords } = parseList(text);
  return (
    <Section title="장르 챌린지" right={<KeySelect value={k} onChange={setK} />}>
      <div className="mb-2 flex flex-wrap gap-1">{GENRE_CHALLENGES.map((x) => <button key={x.id} onClick={() => { setId(x.id); setK(mkKey(x.key === 'minor' ? 'A' : 'C', x.key)); }} className={`rounded-md border px-2.5 py-1 text-sm ${id === x.id ? 'border-glow bg-accent' : 'border-line'}`}>{x.ko}</button>)}</div>
      <ul className="mb-2 list-disc pl-5 text-sm">{g.rules.map((x) => <li key={x}>{x}</li>)}</ul>
      <ProgressionInput k={k} value={text} onChange={setText} />
      <div className="mt-2 flex gap-2"><button className="btn-accent" disabled={chords.length < 3} onClick={() => onGrade(gradeGenre(id, k, chords), `${g.ko}: ${text}`)}>채점</button>
        <button className="btn" disabled={!chords.length} onClick={() => save(chords, k, g.ko)}>진행 랩으로</button></div>
    </Section>
  );
}
