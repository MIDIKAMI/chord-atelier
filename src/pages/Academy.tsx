// Harmony Academy: 9단계 커리큘럼. 레슨 = 개념·배경·구성·건반/오선보 시각화·청취·사용·패턴·예제·연습·완료 기록
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LESSONS, LEVELS, lessonById, type LessonExample } from '../content/curriculum';
import { progressDb, type LessonProgress } from '../storage/db';
import { Quiz } from '../components/Quiz';
import { StaffNotation } from '../components/StaffNotation';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { PageHeader, Section, KeySelect } from '../components/ui';
import { chordFromRoman, interpret, FN_KO } from '../core/harmony/roman';
import { chordSymbol } from '../core/harmony/chord';
import { key as mkKey, type Key, keyName } from '../core/theory/key';
import { voiceProgression, midis } from '../core/voicing/voicing';
import { audio } from '../audio/engine';
import { useLab, useHighlight } from '../state/stores';
import { projectFromSymbols } from '../model/project';
import { projectsDb } from '../storage/db';

export function realize(ex: LessonExample, k?: Key) {
  const key = k ?? mkKey(ex.key ?? 'C', ex.mode ?? 'major');
  const romans = ex.romans.split(/\s+/);
  const chords = romans.map((r) => chordFromRoman(key, r));
  return { key, romans, chords };
}

export default function Academy() {
  const { lessonId } = useParams();
  const [prog, setProg] = useState<Record<string, LessonProgress>>({});
  useEffect(() => { progressDb.all().then((l) => setProg(Object.fromEntries(l.map((p) => [p.lessonId, p])))); }, [lessonId]);
  const lesson = lessonId ? lessonById(lessonId) : undefined;
  if (lesson) return <LessonView id={lesson.id} progress={prog[lesson.id]} onProgress={(p) => setProg((x) => ({ ...x, [p.lessonId]: p }))} />;
  const done = Object.values(prog).filter((p) => p.completed).length;
  return (
    <div className="space-y-4">
      <PageHeader title="화성학 강의" sub={`9단계 ${LESSONS.length}개 레슨 · 완료 ${done}개. 각 레슨의 연습 문제를 80% 이상 맞히면 완료로 기록됩니다.`} />
      <div className="h-2 overflow-hidden rounded-full bg-panel"><div className="h-full bg-accent" style={{ width: `${(done / LESSONS.length) * 100}%` }} /></div>
      {LEVELS.map((lv) => (
        <section key={lv.n} className="card p-4">
          <h2 className="h2">Level {lv.n}. {lv.title} <span className="text-sm font-normal text-sub">· {lv.desc}</span></h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {LESSONS.filter((l) => l.level === lv.n).map((l) => {
              const p = prog[l.id];
              return (
                <Link key={l.id} to={`/academy/${l.id}`} className="rounded-lg border border-line bg-bg/60 p-3 hover:border-glow">
                  <div className="flex items-center gap-2"><span className="font-medium">{l.title}</span>{p?.completed && <span className="ml-auto text-ok" title="완료">✓</span>}</div>
                  <div className="mt-1 text-[12px] text-sub">{p ? `최근 ${p.exerciseCorrect}/${p.exerciseTotal}` : '아직 시작 안 함'}</div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function LessonView({ id, progress, onProgress }: { id: string; progress?: LessonProgress; onProgress: (p: LessonProgress) => void }) {
  const l = lessonById(id)!;
  const nav = useNavigate();
  const idx = LESSONS.indexOf(l);
  const [exI, setExI] = useState(0);
  const ex = l.examples[exI];
  const [k, setK] = useState<Key>(() => mkKey(ex.key ?? 'C', ex.mode ?? 'major'));
  useEffect(() => { const e = l.examples[exI]; setK(mkKey(e.key ?? 'C', e.mode ?? 'major')); }, [exI, l]);
  const r = useMemo(() => realize(ex, k), [ex, k]);
  const vs = useMemo(() => voiceProgression(r.chords, { style: 'piano', smooth: true }), [r]);
  const [active, setActive] = useState<number | null>(null);
  const hl = useHighlight();
  useEffect(() => { progressDb.get(id).then((p) => { const n = { lessonId: id, completed: p?.completed ?? false, visitedAt: Date.now(), exerciseCorrect: p?.exerciseCorrect ?? 0, exerciseTotal: p?.exerciseTotal ?? 0, score: p?.score }; progressDb.put(n); }); }, [id]);
  const play = () => audio.play(vs.map((v, i) => ({ beat: i * 2, dur: 2, midis: midis(v), part: 'chord' as const, index: i })), { bpm: 88, beatsPerBar: 4, instrument: useLab.getState().project.instrument, onStep: (e) => { setActive(e.index ?? null); hl.set(e.midis, chordSymbol(r.chords[e.index ?? 0])); }, onEnd: () => setActive(null) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm"><Link to="/academy" className="text-sub hover:text-text">← 강의 목록</Link><span className="text-sub">/ Level {l.level}</span>
        {progress?.completed && <span className="chip border-ok text-ok">완료</span>}
      </div>
      <PageHeader title={l.title} sub={LEVELS[l.level - 1].title} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Section title="개념"><p className="prose-ko">{l.concept}</p></Section>
          <Section title="이론적 배경"><p className="prose-ko">{l.background}</p></Section>
          <Section title="구성 원리"><p className="prose-ko">{l.construction}</p></Section>
          <Section title="사용 방법"><p className="prose-ko">{l.usage}</p></Section>
          <Section title="대표 패턴"><ul className="list-disc pl-5 font-mono text-sm leading-7">{l.patterns.map((p) => <li key={p}>{p}</li>)}</ul></Section>
        </div>
        <div className="space-y-4">
          <Section title="예제 듣고 보기" right={<KeySelect value={k} onChange={setK} />}>
            <div className="mb-2 flex flex-wrap gap-1">{l.examples.map((e, i) => <button key={i} onClick={() => setExI(i)} className={`rounded-md border px-2 py-1 text-sm ${exI === i ? 'border-glow bg-accent' : 'border-line'}`}>{e.label}</button>)}</div>
            {ex.note && <p className="mb-2 text-sm text-sub">{ex.note}</p>}
            <div className="overflow-x-auto scroll-thin"><StaffNotation columns={vs.map((v, i) => ({ pitches: v, top: chordSymbol(r.chords[i]), bottom: r.romans[i] }))} keySig={k} active={active} onColumn={(i) => { audio.playNotes(midis(vs[i])); hl.set(midis(vs[i]), chordSymbol(r.chords[i])); setActive(i); }} colWidth={76} /></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button className="btn-accent" onClick={play}>▶ 재생</button>
              <button className="btn" onClick={async () => { const p = projectFromSymbols(r.chords.map((c) => chordSymbol(c, { ascii: true })).join(' '), { name: `${l.title} 예제`, key: k }); p.source = `Harmony Academy 예제(직접 작성): ${l.title}`; await projectsDb.put(p); useLab.getState().load(p); nav('/lab'); }}>진행 랩에서 편집</button>
            </div>
            <div className="mt-3"><PianoKeyboard highlight={hl.notes} label={hl.label} /></div>
            <table className="mt-3 w-full text-sm"><tbody>{r.chords.map((c, i) => { const ip = interpret(k, c, { prev: r.chords[i - 1], next: r.chords[i + 1] })[0]; return <tr key={i} className="border-t border-line"><td className="p-1 font-semibold">{chordSymbol(c)}</td><td className="p-1 font-mono text-glow">{ip.roman}</td><td className="p-1 text-[12px]">{ip.functions.map((f) => FN_KO[f]).join('/')}</td><td className="p-1 text-[12px] text-sub">{ip.reasons[0]}</td></tr>; })}</tbody></table>
            <p className="mt-2 text-[11px] text-sub">예제는 학습용으로 직접 작성한 진행입니다({keyName(k)}). 특정 곡의 채보가 아닙니다.</p>
          </Section>
          <Section title="연습 문제">
            <Quiz key={id} specs={l.exercises} count={6} area="academy" kind={id} level={`L${l.level}`} onFinish={async (c, t) => {
              const p: LessonProgress = { lessonId: id, completed: (progress?.completed ?? false) || c / t >= 0.8, visitedAt: Date.now(), exerciseCorrect: c, exerciseTotal: t, score: Math.round((c / t) * 100) };
              await progressDb.put(p); onProgress(p);
            }} />
          </Section>
        </div>
      </div>
      <div className="flex justify-between">
        {idx > 0 ? <Link className="btn" to={`/academy/${LESSONS[idx - 1].id}`}>← {LESSONS[idx - 1].title}</Link> : <span />}
        {idx < LESSONS.length - 1 && <Link className="btn" to={`/academy/${LESSONS[idx + 1].id}`}>{LESSONS[idx + 1].title} →</Link>}
      </div>
    </div>
  );
}
