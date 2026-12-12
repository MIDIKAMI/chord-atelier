import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GENRES, genreById, type GenreExample } from '../content/genres';
import { PageHeader, Section } from '../components/ui';
import { StaffNotation } from '../components/StaffNotation';
import { chordFromRoman, interpret, CATEGORY_KO } from '../core/harmony/roman';
import { chordSymbol } from '../core/harmony/chord';
import { key as mkKey, keyName } from '../core/theory/key';
import { voiceProgression, midis } from '../core/voicing/voicing';
import { audio } from '../audio/engine';
import { useHighlight, useLab } from '../state/stores';
import { projectFromSymbols } from '../model/project';
import { projectsDb } from '../storage/db';
import { PianoKeyboard } from '../components/PianoKeyboard';

function ExampleCard({ ex, genre }: { ex: GenreExample; genre: string }) {
  const k = mkKey(ex.key, ex.mode);
  const romans = ex.romans.split(' ');
  const chords = useMemo(() => romans.map((r) => chordFromRoman(k, r)), [ex]); // eslint-disable-line react-hooks/exhaustive-deps
  const vs = useMemo(() => voiceProgression(chords, { style: 'piano', smooth: true }), [chords]);
  const [active, setActive] = useState<number | null>(null);
  const nav = useNavigate();
  const play = () => audio.play(vs.map((v, i) => ({ beat: i * 4, dur: 4, midis: midis(v), part: 'chord' as const, index: i })), { bpm: ex.bpm, beatsPerBar: 4, style: 'block', onStep: (e) => { setActive(e.index ?? null); useHighlight.getState().set(e.midis, chordSymbol(chords[e.index ?? 0])); }, onEnd: () => setActive(null) });
  return (
    <div className="rounded-lg border border-line bg-bg/60 p-3">
      <div className="flex flex-wrap items-center gap-2"><b>{ex.label}</b><span className="chip">{keyName(k)} · {ex.bpm} BPM</span><span className="chip border-warn/60 text-warn">직접 작성한 연습 예제</span>
        <div className="ml-auto flex gap-1"><button className="btn-accent" onClick={play}>▶</button>
          <button className="btn" onClick={async () => { const p = projectFromSymbols(chords.map((c) => chordSymbol(c, { ascii: true })).join(' '), { name: ex.label, key: k, bpm: ex.bpm }); p.genre = genre; p.source = 'Genre Study 예제(직접 작성)'; await projectsDb.put(p); useLab.getState().load(p); nav('/lab'); }}>랩에서 편집</button></div></div>
      <p className="mt-1 text-sm text-sub">{ex.note}</p>
      <div className="mt-2 overflow-x-auto scroll-thin"><StaffNotation columns={vs.map((v, i) => ({ pitches: v, top: chordSymbol(chords[i]), bottom: romans[i] }))} keySig={k} active={active} colWidth={70} /></div>
      <div className="mt-1 flex flex-wrap gap-1 text-[11px]">{chords.map((c, i) => { const ip = interpret(k, c, { prev: chords[i - 1], next: chords[i + 1] })[0]; return ip.category !== 'diatonic' ? <span key={i} className="chip">{chordSymbol(c)}: {CATEGORY_KO[ip.category]}</span> : null; })}</div>
    </div>
  );
}

export default function GenreStudy() {
  const { genreId } = useParams();
  const g = genreById(genreId ?? 'jpop') ?? GENRES[0];
  const hl = useHighlight();
  return (
    <div className="space-y-4">
      <PageHeader title="장르 연구" sub="정성적 설명과 직접 작성한 예제입니다. 일본 서브컬처 음악은 검증된 공개 코드 코퍼스가 없어 빈도 통계를 만들지 않았습니다." />
      <div className="flex flex-wrap gap-1">{GENRES.map((x) => <Link key={x.id} to={`/genre/${x.id}`} className={`rounded-md border px-3 py-1 text-sm ${x.id === g.id ? 'border-glow bg-accent' : 'border-line hover:border-glow'}`}>{x.ko}</Link>)}</div>
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Section title={`① 개요 — ${g.ko} (${g.en})`}><p className="prose-ko">{g.overview}</p></Section>
          <Section title="② 화성적 특징"><ul className="list-disc space-y-1 pl-5 text-sm leading-6">{g.harmony.map((h, i) => <li key={i}>{h}</li>)}</ul></Section>
          <Section title="③ 대표 기법"><ul className="space-y-2 text-sm">{g.techniques.map((t) => <li key={t.name}><b>{t.name}</b> <span className="text-sub">— {t.desc}</span></li>)}</ul></Section>
          <Section title="④ 편곡·사운드 맥락"><p className="prose-ko">{g.context}</p></Section>
          <Section title="⑤ 청취 가이드"><ul className="list-disc pl-5 text-sm leading-6">{g.listening.map((x) => <li key={x}>{x}</li>)}</ul></Section>
        </div>
        <div className="space-y-4">
          <Section title="⑥ 예제와 연습">
            <div className="space-y-3">{g.examples.map((ex) => <ExampleCard key={ex.label} ex={ex} genre={g.ko} />)}</div>
            <div className="mt-3"><PianoKeyboard highlight={hl.notes} label={hl.label} compact height={70} /></div>
            <p className="mt-2 text-sm">연습: {g.challengeId ? <Link className="text-glow underline" to="/training">{g.practice}</Link> : g.practice}</p>
          </Section>
          <Section title="⑦ 참고 자료와 데이터 현황">
            <div className="mb-3 rounded-lg border border-warn/50 bg-warn/10 p-3 text-sm leading-6"><b>코퍼스 근거:</b> {g.corpusStatus} <Link to="/corpus" className="text-glow underline">코퍼스 DB 보기</Link></div>
            {g.refs.length ? <ul className="space-y-2 text-sm">{g.refs.map((r) => <li key={r.title}>{r.url ? <a className="text-glow underline" href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : <b>{r.title}</b>}<div className="text-[12px] text-sub">{r.note}</div></li>)}</ul>
              : <p className="text-sm text-sub">이 장르의 화성을 다룬 신뢰할 만한 공개 자료를 찾지 못했습니다. 위 설명은 화성학 일반 원리로 서술한 것이며 장르 통계가 아닙니다.</p>}
          </Section>
        </div>
      </div>
    </div>
  );
}
