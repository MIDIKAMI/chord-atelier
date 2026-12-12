import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { projectsDb, progressDb, resultsDb, favoritesDb, type ResultRecord, type Favorite, type LessonProgress } from '../storage/db';
import { type Project, progressionText, projectKey } from '../model/project';
import { LESSONS } from '../content/curriculum';
import { keyName } from '../core/theory/key';
import { useLab } from '../state/stores';
import { PageHeader, Section } from '../components/ui';
import { tryParseChord } from '../core/harmony/chord';
import { playChord } from '../components/ui';

const STARTERS = [
  { name: '王道進行', s: 'Fmaj7 G7 Em7 Am' }, { name: '小室進行', s: 'Am F G C' }, { name: '캐논 진행', s: 'C G Am Em F C F G' },
  { name: '투파이브원', s: 'Dm7 G7 Cmaj7 Cmaj7' }, { name: '丸サ 골격', s: 'Fmaj7 E7 Am7 C7' }, { name: '에올리안 루프', s: 'Am F G Am' },
];

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [results, setResults] = useState<ResultRecord[]>([]);
  const [favs, setFavs] = useState<Favorite[]>([]);
  const lab = useLab();
  const nav = useNavigate();
  useEffect(() => { projectsDb.all().then(setProjects); progressDb.all().then(setProgress); resultsDb.all().then(setResults); favoritesDb.all().then(setFavs); }, []);
  const done = progress.filter((p) => p.completed).length;
  const nextLesson = LESSONS.find((l) => !progress.find((p) => p.lessonId === l.id && p.completed));
  const area = (a: ResultRecord['area']) => { const r = results.filter((x) => x.area === a); return r.length ? `${Math.round((r.filter((x) => x.correct).length / r.length) * 100)}% · ${r.length}회` : '기록 없음'; };
  const week = results.filter((r) => r.at > Date.now() - 7 * 864e5).length;
  return (
    <div className="space-y-4">
      <PageHeader title="Chord Atelier" sub="J-POP·애니송·게임 음악 작곡을 위한 화성학 연구실" right={<button className="btn-accent" onClick={() => { lab.newFrom(); nav('/lab'); }}>+ 새 진행 만들기</button>} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="강의 진도" value={`${done} / ${LESSONS.length}`} sub={nextLesson ? `다음: ${nextLesson.title}` : '모두 완료'} to={nextLesson ? `/academy/${nextLesson.id}` : '/academy'} />
        <Stat label="청음 정답률" value={area('ear')} sub="적응형 난이도" to="/ear" />
        <Stat label="작곡 훈련" value={area('training')} sub="70점 이상을 정답으로 집계" to="/training" />
        <Stat label="최근 7일 연습" value={`${week}문제`} sub={`저장된 진행 ${projects.length}개`} to="/library" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="최근 작업" right={<Link className="btn-ghost" to="/library">전체 보기</Link>}>
          {projects.length ? <ul className="space-y-1.5">{projects.slice(0, 6).map((p) => (
            <li key={p.id}><button className="w-full rounded-lg border border-line bg-bg/60 p-2 text-left hover:border-glow" onClick={() => { lab.load(p); nav('/lab'); }}>
              <div className="flex gap-2"><b className="truncate">{p.name}</b><span className="ml-auto shrink-0 text-[12px] text-sub">{keyName(projectKey(p))} · {new Date(p.updatedAt).toLocaleDateString('ko-KR')}</span></div>
              <div className="truncate font-mono text-[12px] text-glow">{progressionText(p)}</div></button></li>))}</ul>
            : <p className="text-sm text-sub">아직 저장된 진행이 없습니다.</p>}
        </Section>
        <Section title="진행으로 시작하기">
          <div className="grid gap-2 sm:grid-cols-2">{STARTERS.map((s) => (
            <div key={s.name} className="flex items-center gap-2 rounded-lg border border-line bg-bg/60 p-2">
              <div className="min-w-0"><div className="text-sm font-medium">{s.name}</div><div className="truncate font-mono text-[12px] text-sub">{s.s}</div></div>
              <button className="btn-ghost ml-auto" onClick={() => { const c = tryParseChord(s.s.split(' ')[0]); if (c) playChord(c); }} aria-label="첫 화음 듣기">♪</button>
              <button className="btn" onClick={() => { lab.newFrom(s.s); useLab.getState().update((p) => ({ ...p, name: s.name })); nav('/lab'); }}>열기</button>
            </div>))}</div>
          <p className="mt-2 text-[11px] text-sub">시작용 진행은 널리 알려진 진행 이름의 일반형이며 특정 곡의 채보가 아닙니다.</p>
        </Section>
        <Section title="즐겨찾기한 코드">
          {favs.length ? <div className="flex flex-wrap gap-1.5">{favs.map((f) => <button key={f.id} className="chip hover:border-glow" onClick={() => { const c = tryParseChord(f.value); if (c) playChord(c); }}>{f.label}</button>)}</div> : <p className="text-sm text-sub">코드 사전에서 ☆를 누르면 여기에 모입니다.</p>}
        </Section>
        <Section title="바로 가기">
          <div className="grid grid-cols-2 gap-2 text-sm">{[['/dictionary', '코드 사전'], ['/voicing', '보이싱 연구'], ['/modulation', '전조 경로'], ['/midi', 'MIDI 가져오기'], ['/genre', '장르 연구'], ['/corpus', '코퍼스 통계']].map(([to, l]) => <Link key={to} to={to} className="btn justify-center">{l}</Link>)}</div>
        </Section>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, to }: { label: string; value: string; sub: string; to: string }) {
  return <Link to={to} className="card block p-3 hover:border-glow"><div className="label">{label}</div><div className="mt-1 text-xl font-bold">{value}</div><div className="truncate text-[12px] text-sub">{sub}</div></Link>;
}
