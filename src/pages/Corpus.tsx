// Harmony Corpus DB: 출처(F) · 곡(A) · 섹션(B) · 화음(C) · 패턴(D) · 기법(E)
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader, Section, Tabs } from '../components/ui';
import { loadCorpus, matchCores, normalizePattern, type SourcesDb, type Song, type Section as Sec, type ChordFile, type PatternsDb, type TechniquesDb } from '../corpus/data';
import { NAMED_PATTERNS } from '../core/analysis/patterns';
import { CATEGORY_KO, type Category } from '../core/harmony/roman';
import { tryParseChord, chordSymbol } from '../core/harmony/chord';
import { playChords } from '../components/ProgressionInput';
import { projectFromSymbols } from '../model/project';
import { projectsDb } from '../storage/db';
import { useLab } from '../state/stores';
import { parseNote } from '../core/theory/pitch';
import { key as mkKey } from '../core/theory/key';

type T = 'sources' | 'songs' | 'progression' | 'sections' | 'patterns' | 'techniques';
const KS_KO: Record<string, string> = { annotated: '주석(전문가/원본)', implied: '표기 관례로 해석', estimated: '엔진 추정', none: '없음' };
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');

export default function Corpus() {
  const [tab, setTab] = useState<T>('sources');
  const [src, setSrc] = useState<SourcesDb | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadCorpus<SourcesDb>('sources.json').then(setSrc).catch((e) => setErr(String(e))); }, []);
  return (
    <div className="space-y-4">
      <PageHeader title="화성 코퍼스 데이터베이스" sub="ChoCo(공개 연구 데이터)를 변환해 만든 곡·섹션·화음·패턴·기법·출처 데이터베이스입니다. 전문가 주석과 엔진 자동 분석을 구분해 표시합니다." />
      {src && <div className="rounded-lg border border-warn/60 bg-warn/10 p-3 text-sm leading-6"><b>일본 서브컬처 음악 데이터 현황:</b> {src.japaneseSubcultureCoverage}</div>}
      {err && <p className="text-bad">코퍼스 파일을 읽지 못했습니다: {err} — <code>npm run corpus</code>로 생성해야 합니다.</p>}
      <Tabs<T> value={tab} onChange={setTab} tabs={[{ id: 'sources', label: '출처·라이선스 (F)' }, { id: 'songs', label: '곡 검색 (A·C)' }, { id: 'progression', label: '진행 검색·통계' }, { id: 'sections', label: '섹션 (B)' }, { id: 'patterns', label: '패턴 빈도 (D)' }, { id: 'techniques', label: '화성 기법 (E)' }]} />
      {src && tab === 'sources' && <Sources s={src} />}
      {src && tab === 'songs' && <Songs s={src} />}
      {src && tab === 'progression' && <ProgressionStats s={src} />}
      {src && tab === 'sections' && <Sections s={src} />}
      {src && tab === 'patterns' && <Patterns s={src} />}
      {src && tab === 'techniques' && <Techniques s={src} />}
    </div>
  );
}

function Sources({ s }: { s: SourcesDb }) {
  const used = s.partitions.filter((p) => p.used);
  return (
    <div className="space-y-4">
      <p className="text-sm text-sub">빌드: {new Date(s.builtAt).toLocaleString('ko-KR')} · {s.choco} · 사용 {used.length}개 하위 데이터셋, {used.reduce((a, p) => a + p.songs, 0).toLocaleString()}곡, {used.reduce((a, p) => a + p.chords, 0).toLocaleString()}개 화음(연속 중복 병합 후)</p>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead><tr className="text-left text-[11px] text-sub"><th className="p-1">데이터셋</th><th>내용</th><th>곡</th><th>주석</th><th>조 주석 곡</th><th>라이선스</th><th>곡별 화음 제공</th><th>Harte 근사/실패</th></tr></thead>
          <tbody>{s.partitions.map((p) => (
            <tr key={p.id} className={`border-t border-line align-top ${p.used ? '' : 'opacity-60'}`}>
              <td className="p-1"><b>{p.name}</b><div className="text-[11px] text-sub">{p.citation}</div></td>
              <td className="p-1 text-[12px]">{p.collection}{p.caveats.map((c, i) => <div key={i} className="text-warn">⚠ {c}</div>)}</td>
              <td className="p-1">{p.used ? p.songs.toLocaleString() : '제외'}</td>
              <td className="p-1 text-[12px]">{p.annotation === 'expert' ? '전문가' : '크라우드소싱'}{p.expertRoman ? ' + 전문가 로마 숫자' : ''}</td>
              <td className="p-1 text-[12px]">{p.used ? `${p.keyAnnotatedSongs}/${p.songs}` : '-'}</td>
              <td className="p-1 text-[12px]">{p.license}<div className="text-sub">{p.commercialUse}</div></td>
              <td className="p-1">{p.shipChords ? '예' : '아니오(집계만)'}</td>
              <td className="p-1 text-[12px]">{p.used ? `${p.approxEvents}/${p.unparsedEvents}` : '-'}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <Section title="처리하지 않은 하위 데이터셋">{s.notProcessed.map((n) => <p key={n.id} className="text-sm"><b>{n.name}</b> — {n.reason}</p>)}</Section>
      <Section title="조사한 외부 자료">
        <div className="space-y-3">{s.external.map((e) => (
          <div key={e.id} className="rounded-lg border border-line bg-bg/60 p-3 text-sm">
            <div className="flex flex-wrap gap-2"><a className="font-semibold text-glow underline" href={e.url} target="_blank" rel="noreferrer">{e.name}</a><span className="chip">{e.status}</span></div>
            <div className="mt-1 grid gap-1 text-[12px] md:grid-cols-3"><div><span className="text-sub">형식</span> {e.format}</div><div><span className="text-sub">라이선스</span> {e.license}</div><div><span className="text-sub">상업적 이용</span> {e.commercial}</div></div>
            <p className="mt-1 text-[12px] text-sub">{e.note}</p>
          </div>))}</div>
      </Section>
      <Section title="표기 통일 방식">
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
          <li>원본 표기(original)는 각 데이터셋의 원래 네임스페이스 값(전문가 로마 숫자, music21, Weimar 표기 등)을 그대로 보존합니다.</li>
          <li>ChoCo가 변환한 Harte 표기(harte)도 보존하고, 이를 이 앱의 화음 모델로 읽어 통일 기호(symbol)를 만듭니다. 정의된 품질과 정확히 맞지 않으면 가장 가까운 품질로 근사하고 그 개수를 “근사”로 셉니다.</li>
          <li>로마 숫자는 전문가 값(rnExpert, Rock Corpus·When in Rome만)과 엔진 자동 값(rnAuto)을 별도 열로 둡니다.</li>
          <li>조 출처: {Object.entries(KS_KO).map(([k, v]) => `${k}=${v}`).join(', ')}.</li>
        </ul>
      </Section>
    </div>
  );
}

function useSongs(ids: string[]) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true;
    setLoading(true);
    Promise.all(ids.map((id) => loadCorpus<Song[]>(`songs/${id}.json`))).then((l) => { if (live) { setSongs(l.flat()); setLoading(false); } }).catch(() => setLoading(false));
    return () => { live = false; };
  }, [ids.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return { songs, loading };
}

function SourcePicker({ s, value, onChange }: { s: SourcesDb; value: string[]; onChange: (v: string[]) => void }) {
  const used = s.partitions.filter((p) => p.used);
  return (
    <div className="flex flex-wrap gap-1">{used.map((p) => { const on = value.includes(p.id); return <button key={p.id} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} className={`rounded-md border px-2 py-0.5 text-xs ${on ? 'border-glow bg-accent' : 'border-line'}`}>{p.name} <span className="text-sub">{p.songs}</span></button>; })}
      <button className="btn-ghost text-xs" onClick={() => onChange(used.map((p) => p.id))}>전체</button><button className="btn-ghost text-xs" onClick={() => onChange(['billboard', 'rwc-pop', 'isophonics'])}>대중음악 3종</button></div>
  );
}

function Songs({ s }: { s: SourcesDb }) {
  const [ids, setIds] = useState<string[]>(['billboard', 'rwc-pop']);
  const { songs, loading } = useSongs(ids);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState('');
  const [tech, setTech] = useState('');
  const [pat, setPat] = useState('');
  const [ks, setKs] = useState('');
  const [mods, setMods] = useState(false);
  const [sort, setSort] = useState<'title' | 'chords' | 'modulations' | 'year'>('title');
  const [open, setOpen] = useState<Song | null>(null);
  const shown = useMemo(() => {
    const t = q.toLowerCase();
    return songs.filter((x) => (!t || `${x.title} ${x.artist} ${x.progression}`.toLowerCase().includes(t)) && (!mode || x.key.includes(mode)) && (!tech || x.techniques.includes(tech)) && (!pat || x.patterns.includes(pat)) && (!ks || x.keySource === ks) && (!mods || x.modulations > 0))
      .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'year' ? (a.year ?? 9999) - (b.year ?? 9999) : (b[sort] as number) - (a[sort] as number));
  }, [songs, q, mode, tech, pat, ks, mods, sort]);
  return (
    <div className="space-y-3">
      <SourcePicker s={s} value={ids} onChange={setIds} />
      <div className="card flex flex-wrap items-center gap-2 p-3 text-sm">
        <input className="field w-56" placeholder="제목·아티스트·코드" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field" value={mode} onChange={(e) => setMode(e.target.value)}><option value="">장·단 전체</option><option value="major">장조</option><option value="minor">단조</option></select>
        <select className="field" value={ks} onChange={(e) => setKs(e.target.value)}><option value="">조 출처 전체</option>{Object.entries(KS_KO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="field" value={tech} onChange={(e) => setTech(e.target.value)}><option value="">기법 전체</option>{(Object.keys(CATEGORY_KO) as Category[]).filter((c) => c !== 'diatonic').map((c) => <option key={c} value={c}>{CATEGORY_KO[c]}</option>)}</select>
        <select className="field" value={pat} onChange={(e) => setPat(e.target.value)}><option value="">이름 있는 진행 전체</option>{NAMED_PATTERNS.map((p) => <option key={p.id} value={p.id}>{p.ko}</option>)}</select>
        <label className="flex items-center gap-1"><input type="checkbox" checked={mods} onChange={(e) => setMods(e.target.checked)} /> 조 변화 있음</label>
        <select className="field ml-auto" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="title">제목순</option><option value="chords">화음 수</option><option value="modulations">조 변화 수</option><option value="year">연도</option></select>
      </div>
      <p className="text-sm text-sub">{loading ? '불러오는 중…' : `${shown.length.toLocaleString()} / ${songs.length.toLocaleString()}곡`} · 기법·진행 태그는 엔진 자동 분석입니다.</p>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="scroll-thin max-h-[640px] overflow-y-auto rounded-lg border border-line">
          {shown.slice(0, 400).map((x) => (
            <button key={x.id} onClick={() => setOpen(x)} className={`block w-full border-b border-line p-2 text-left text-sm hover:bg-panel ${open?.id === x.id ? 'bg-accent/20' : ''}`}>
              <div className="flex gap-2"><b className="truncate">{x.title}</b><span className="ml-auto shrink-0 text-[11px] text-sub">{x.src}</span></div>
              <div className="text-[12px] text-sub">{x.artist}{x.year ? ` · ${x.year}` : ''} · {x.key} <span className="opacity-70">({KS_KO[x.keySource]})</span>{x.modulations ? ` · 조 변화 ${x.modulations}` : ''}</div>
            </button>))}
          {shown.length > 400 && <p className="p-2 text-[12px] text-sub">처음 400곡만 표시합니다. 조건을 좁혀 주세요.</p>}
        </div>
        {open ? <SongDetail song={open} /> : <p className="text-sm text-sub">곡을 고르면 상세 정보가 나옵니다.</p>}
      </div>
    </div>
  );
}

function SongDetail({ song }: { song: Song }) {
  const [file, setFile] = useState<ChordFile | null>(null);
  const [secs, setSecs] = useState<Sec[]>([]);
  const nav = useNavigate();
  useEffect(() => {
    setFile(null); setSecs([]);
    if (song.hasChords) loadCorpus<ChordFile>(`chords/${song.src}.json`).then(setFile);
    if (song.hasSections) loadCorpus<Sec[]>(`sections/${song.src}.json`).then((l) => setSecs(l.filter((x) => x.song === song.id)));
  }, [song]);
  const data = file?.songs.find((x) => x.id === song.id);
  const S = (i: number) => (i >= 0 && file ? file.strings[i] : '');
  const chords = (song.progression.split(' ').map((x) => tryParseChord(x)).filter(Boolean)) as NonNullable<ReturnType<typeof tryParseChord>>[];
  const openInLab = async () => {
    const syms = data ? data.rows.filter((r) => r[4] >= 0).map((r) => S(r[4])).filter((v, i, a) => v !== a[i - 1]).slice(0, 64) : song.progression.split(' ');
    const km = /^([A-G][♯♭#b]?)\s*(major|minor)/.exec(song.key);
    const p = projectFromSymbols(syms.map((x) => { const c = tryParseChord(x); return c ? chordSymbol(c, { ascii: true }) : ''; }).filter(Boolean).join(' '), { name: `${song.title} (코퍼스 분석)`, key: km ? mkKey(parseNote(km[1]), km[2] as 'major' | 'minor') : undefined });
    p.source = `코퍼스: ${song.src} / ${song.id} (${song.license}). 연구용 주석에서 가져온 화음이며 연습·분석 용도로만 사용하세요.`;
    await projectsDb.put(p); useLab.getState().load(p); nav('/lab');
  };
  return (
    <div className="card space-y-3 p-3 text-sm">
      <div><h3 className="text-lg font-semibold">{song.title}</h3><p className="text-sub">{song.artist} {song.year ? `· ${song.year}` : ''} · {song.src} · {song.type === 'audio' ? '오디오 정렬(초)' : '악보(마디.박)'} · {song.license}</p></div>
      <div className="grid grid-cols-2 gap-1 text-[12px]">
        <div>조: <b>{song.key}</b> ({KS_KO[song.keySource]}, 원본 표기 “{song.keyOrig || '없음'}”)</div><div>조 변화: {song.modulations}</div>
        <div>화음 이벤트 {song.events} → 병합 {song.chords}</div><div>Harte 근사 {song.approx} · 실패 {song.unparsed}</div>
        <div>주석: {song.annotation === 'expert' ? '전문가' : '크라우드소싱'} · 로마 숫자 {song.rnSource === 'expert+auto' ? '전문가+엔진' : '엔진 자동'}</div>
        <div>기법(엔진): {song.techniques.map((t) => CATEGORY_KO[t as Category] ?? t).join(', ') || '다이아토닉만'}</div>
      </div>
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => playChords(chords)}>▶ 앞 16화음 듣기</button><button className="btn" onClick={openInLab}>진행 랩에서 분석</button></div>
      {secs.length > 0 && <div><div className="label mb-1">섹션 (전문가 라벨)</div><div className="scroll-thin max-h-40 overflow-y-auto">{secs.map((x) => <div key={x.i} className="border-t border-line py-1 text-[12px]"><b>{x.label}</b> <span className="text-sub">({x.norm}, {x.start.toFixed(1)}–{x.end.toFixed(1)}s)</span> <span className="font-mono">{x.romans}</span></div>)}</div></div>}
      {song.hasChords ? (data ? (
        <div className="scroll-thin max-h-80 overflow-auto">
          <table className="w-full text-[12px]"><thead><tr className="text-left text-sub"><th>{song.unit === 'sec' ? '초' : '마디.박'}</th><th>원본 표기</th><th>Harte</th><th>통일 기호</th><th>전문가 RN</th><th>엔진 RN</th><th>국소 조</th></tr></thead>
            <tbody>{data.rows.map((r, i) => <tr key={i} className="border-t border-line/50"><td className="font-mono">{r[0]}</td><td className="font-mono">{S(r[2])}</td><td className="font-mono text-sub">{S(r[3])}</td><td className="font-semibold">{S(r[4])}</td><td className="font-mono text-glow">{S(r[5]).split(':').pop()}</td><td className="font-mono">{S(r[6])}</td><td className="text-sub">{S(r[7])}</td></tr>)}</tbody></table>
        </div>) : <p className="text-sub">화음 데이터 불러오는 중…</p>)
        : <p className="text-[12px] text-warn">이 데이터셋은 출처·저작권 관계를 확인하지 못해 곡별 화음 데이터를 싣지 않았습니다. 위 앞 16화음과 집계 통계만 제공합니다.</p>}
    </div>
  );
}

function ProgressionStats({ s }: { s: SourcesDb }) {
  const [ids, setIds] = useState<string[]>(s.partitions.filter((p) => p.used).map((p) => p.id));
  const { songs, loading } = useSongs(ids);
  const [text, setText] = useState('IV V iii vi');
  const [mode, setMode] = useState<'major' | 'minor'>('major');
  const [onlyKeyed, setOnlyKeyed] = useState(false);
  const pattern = normalizePattern(text);
  const rows = useMemo(() => {
    const by = new Map<string, { total: number; hit: number; examples: Song[] }>();
    for (const x of songs) {
      if (!x.key.includes(mode)) continue;
      if (onlyKeyed && x.keySource === 'estimated') continue;
      const b = by.get(x.src) ?? { total: 0, hit: 0, examples: [] };
      b.total++;
      if (pattern.length && matchCores(x.cores, pattern)) { b.hit++; if (b.examples.length < 4) b.examples.push(x); }
      by.set(x.src, b);
    }
    return [...by].sort((a, b) => b[1].hit / (b[1].total || 1) - a[1].hit / (a[1].total || 1));
  }, [songs, text, mode, onlyKeyed]); // eslint-disable-line react-hooks/exhaustive-deps
  const tot = rows.reduce((a, [, v]) => ({ total: a.total + v.total, hit: a.hit + v.hit }), { total: 0, hit: 0 });
  return (
    <div className="space-y-3">
      <SourcePicker s={s} value={ids} onChange={setIds} />
      <div className="card flex flex-wrap items-center gap-2 p-3 text-sm">
        <input className="field w-64 font-mono" value={text} onChange={(e) => setText(e.target.value)} placeholder="로마 숫자: IV V iii vi" aria-label="검색할 진행" />
        <select className="field" value={mode} onChange={(e) => setMode(e.target.value as 'major' | 'minor')}><option value="major">장조 곡</option><option value="minor">단조 곡</option></select>
        <label className="flex items-center gap-1"><input type="checkbox" checked={onlyKeyed} onChange={(e) => setOnlyKeyed(e.target.checked)} /> 조가 주석된 곡만(엔진 추정 제외)</label>
        <div className="flex flex-wrap gap-1">{NAMED_PATTERNS.filter((p) => p.mode === mode).map((p) => <button key={p.id} className="btn-ghost text-xs" onClick={() => setText(p.seq.join(' '))}>{p.ko}</button>)}</div>
      </div>
      <p className="text-[12px] text-sub">대문자=장화음, 소문자=단화음, ♭/b 허용. 7화음·전위·텐션은 무시하고 근음 도수와 장단만 비교합니다. 같은 화음이 이어지면 하나로 합친 뒤, 조가 바뀌는 곳에서 끊어 찾습니다. 로마 숫자는 엔진 자동 분석입니다.</p>
      {loading ? <p className="text-sub">불러오는 중…</p> : (
        <table className="w-full text-sm"><thead><tr className="text-left text-[11px] text-sub"><th className="p-1">데이터셋(컬렉션)</th><th>포함 곡</th><th>대상 곡</th><th>비율</th><th>예시</th></tr></thead>
          <tbody>{rows.map(([id, v]) => <tr key={id} className="border-t border-line align-top"><td className="p-1">{s.partitions.find((p) => p.id === id)?.name}</td><td className="p-1">{v.hit}</td><td className="p-1">{v.total}</td><td className="p-1"><div className="flex items-center gap-2"><div className="h-2 w-24 rounded bg-panel"><div className="h-2 rounded bg-accent" style={{ width: `${Math.min(100, (v.hit / (v.total || 1)) * 100)}%` }} /></div>{pct(v.hit, v.total)}</div></td><td className="p-1 text-[12px] text-sub">{v.examples.map((x) => `${x.title}${x.artist ? ` – ${x.artist}` : ''}`).join(' · ')}</td></tr>)}
            <tr className="border-t border-line font-semibold"><td className="p-1">합계</td><td className="p-1">{tot.hit}</td><td className="p-1">{tot.total}</td><td className="p-1">{pct(tot.hit, tot.total)}</td><td /></tr></tbody></table>
      )}
      <p className="text-[12px] text-warn">이 수치는 각 연구 컬렉션(미국 차트, 클래식, 재즈, 민요 등) 안에서의 비율입니다. 일본 애니송·게임 음악의 빈도로 해석하면 안 됩니다.</p>
    </div>
  );
}

function Sections({ s }: { s: SourcesDb }) {
  const [srcId, setSrcId] = useState('billboard');
  const [list, setList] = useState<Sec[]>([]);
  const [norm, setNorm] = useState('chorus');
  useEffect(() => { loadCorpus<Sec[]>(`sections/${srcId}.json`).then(setList).catch(() => setList([])); }, [srcId]);
  const norms = useMemo(() => { const m = new Map<string, number>(); list.forEach((x) => m.set(x.norm, (m.get(x.norm) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]); }, [list]);
  const sel = list.filter((x) => x.norm === norm);
  const firstChord = useMemo(() => { const m = new Map<string, number>(); sel.forEach((x) => { const f = x.romans.split(' ')[0]; if (f) m.set(f, (m.get(f) ?? 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 10); }, [sel]);
  const grams = useMemo(() => { const m = new Map<string, Set<string>>(); sel.forEach((x) => { const r = x.romans.split(' '); for (let i = 0; i + 4 <= r.length; i++) { const g = r.slice(i, i + 4).join(' '); if (new Set(r.slice(i, i + 4)).size < 2) continue; if (!m.has(g)) m.set(g, new Set()); m.get(g)!.add(x.song); } }); return [...m].map(([g, v]) => [g, v.size] as const).sort((a, b) => b[1] - a[1]).slice(0, 15); }, [sel]);
  const withSec = s.partitions.filter((p) => p.used && p.sections);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">{withSec.map((p) => <button key={p.id} onClick={() => setSrcId(p.id)} className={`rounded-md border px-2 py-1 text-sm ${srcId === p.id ? 'border-glow bg-accent' : 'border-line'}`}>{p.name}</button>)}</div>
      <p className="text-[12px] text-sub">섹션 라벨은 전문가 주석 원본(label)과 이 앱의 정규화(norm)를 함께 둡니다. 섹션 안의 로마 숫자는 엔진 자동 분석입니다. 섹션 정보가 있는 데이터셋은 {withSec.map((p) => p.name).join(', ')}뿐입니다.</p>
      <div className="flex flex-wrap gap-1">{norms.map(([n, c]) => <button key={n} onClick={() => setNorm(n)} className={`chip ${norm === n ? 'border-glow' : ''}`}>{n} {c}</button>)}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`${norm} 섹션의 첫 화음 (${sel.length}개 섹션)`}><table className="w-full text-sm"><tbody>{firstChord.map(([r, c]) => <tr key={r} className="border-t border-line"><td className="p-1 font-mono">{r}</td><td>{c}</td><td>{pct(c, sel.length)}</td></tr>)}</tbody></table></Section>
        <Section title={`${norm} 섹션에 자주 나오는 4화음 패턴(곡 수)`}><table className="w-full text-sm"><tbody>{grams.map(([g, c]) => <tr key={g} className="border-t border-line"><td className="p-1 font-mono">{g}</td><td>{c}곡</td></tr>)}</tbody></table></Section>
      </div>
      <Section title="섹션 목록 (처음 200개)"><div className="scroll-thin max-h-80 overflow-y-auto text-[12px]">{sel.slice(0, 200).map((x) => <div key={x.song + x.i} className="border-t border-line py-1"><span className="text-sub">{x.song}</span> <b>{x.label}</b> <span className="font-mono">{x.chords}</span></div>)}</div></Section>
    </div>
  );
}

function Patterns({ s }: { s: SourcesDb }) {
  const [db, setDb] = useState<PatternsDb | null>(null);
  const [srcId, setSrcId] = useState('ALL');
  const [bucket, setBucket] = useState('major:4');
  useEffect(() => { loadCorpus<PatternsDb>('patterns.json').then(setDb); }, []);
  if (!db) return <p className="text-sub">불러오는 중…</p>;
  const d = db.bySource[srcId];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1"><button onClick={() => setSrcId('ALL')} className={`rounded-md border px-2 py-1 text-sm ${srcId === 'ALL' ? 'border-glow bg-accent' : 'border-line'}`}>전체</button>{s.partitions.filter((p) => p.used).map((p) => <button key={p.id} onClick={() => setSrcId(p.id)} className={`rounded-md border px-2 py-1 text-sm ${srcId === p.id ? 'border-glow bg-accent' : 'border-line'}`}>{p.name}</button>)}</div>
      <p className="text-[12px] text-sub">{db.method}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`이름 있는 진행 (${d.songs.toLocaleString()}곡 중)`}>
          <table className="w-full text-sm"><thead><tr className="text-left text-[11px] text-sub"><th>진행</th><th>포함 곡</th><th>비율</th></tr></thead><tbody>{d.named.map((n) => <tr key={n.id} className="border-t border-line"><td className="p-1">{n.ko}</td><td>{n.songs} / {n.ofSongs}</td><td>{pct(n.songs, n.ofSongs)}</td></tr>)}</tbody></table>
          <p className="mt-2 text-[11px] text-sub">분모는 같은 장·단의 곡 수. 엔진 자동 분석 결과이며, 이 컬렉션들은 일본 대중음악이 아닙니다(RWC-Pop 제외, 그것도 연구용 제작곡).</p>
        </Section>
        <Section title="n-gram 상위 (곡 수 순)">
          <div className="mb-2 flex flex-wrap gap-1">{['major:2', 'major:3', 'major:4', 'minor:2', 'minor:3', 'minor:4'].map((b) => <button key={b} onClick={() => setBucket(b)} className={`chip ${bucket === b ? 'border-glow' : ''}`}>{b.replace('major', '장조').replace('minor', '단조').replace(':', ' ')}화음</button>)}</div>
          <div className="scroll-thin max-h-96 overflow-y-auto"><table className="w-full text-sm"><tbody>{(d.ngrams[bucket] ?? []).slice(0, 60).map((g) => <tr key={g.seq} className="border-t border-line"><td className="p-1 font-mono">{g.seq}</td><td>{g.songs}곡</td><td className="text-sub">{g.count}회</td></tr>)}</tbody></table></div>
        </Section>
      </div>
    </div>
  );
}

function Techniques({ s }: { s: SourcesDb }) {
  const [db, setDb] = useState<TechniquesDb | null>(null);
  useEffect(() => { loadCorpus<TechniquesDb>('techniques.json').then(setDb); }, []);
  if (!db) return <p className="text-sub">불러오는 중…</p>;
  const ids = ['ALL', ...s.partitions.filter((p) => p.used).map((p) => p.id)];
  const cats = (db.bySource.ALL?.categories ?? []).map((c) => c.id).filter((c) => c !== 'diatonic');
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-sub">{db.method} 수치는 “그 기법으로 해석된 화음이 1개 이상 있는 곡의 비율”입니다.</p>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[900px] text-[12px]"><thead><tr className="text-left text-sub"><th className="p-1">기법</th>{ids.map((id) => <th key={id} className="p-1">{id === 'ALL' ? '전체' : s.partitions.find((p) => p.id === id)?.name}</th>)}</tr></thead>
          <tbody>{cats.map((c) => <tr key={c} className="border-t border-line"><td className="p-1 font-medium">{CATEGORY_KO[c as Category] ?? c}</td>{ids.map((id) => { const d = db.bySource[id]; const v = d?.categories.find((x) => x.id === c); return <td key={id} className="p-1">{v ? pct(v.songs, d.songs) : '-'}</td>; })}</tr>)}</tbody></table>
      </div>
      <Section title="엔진 vs 전문가: 부속 화음 검출 일치도">
        {['rock-corpus', 'when-in-rome'].map((id) => { const a = db.bySource[id]?.agreement; return a ? <p key={id} className="text-sm">{s.partitions.find((p) => p.id === id)?.name}: 전문가가 V/x·vii/x(부속 화음)로 표기한 {a.expertApplied}개 중 엔진이 부속 도미넌트/리딩톤으로 판정한 것 {a.engineSecondary}개 ({pct(a.engineSecondary, a.expertApplied)})</p> : null; })}
        <p className="mt-1 text-[12px] text-sub">엔진 판정의 재현율을 참고용으로 보여 줍니다. 전문가가 부속 화음으로 보지 않았는데 엔진이 그렇게 본 경우(정밀도)는 이 표에 포함되지 않습니다.</p>
      </Section>
    </div>
  );
}
