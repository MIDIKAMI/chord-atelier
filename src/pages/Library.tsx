// Progression Library: 저장, 즐겨찾기, 검색, 태그, 필터, 정렬, 복제, 편집, 삭제, 폴더, JSON 내보내기/가져오기
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { projectsDb, exportAll, importAll } from '../storage/db';
import { type Project, progressionText, romanText, uid, projectKey } from '../model/project';
import { useLab } from '../state/stores';
import { keyName } from '../core/theory/key';
import { PageHeader, download, useToast } from '../components/ui';
import { playProject } from '../components/Transport';

type Sort = 'updated' | 'created' | 'name' | 'bpm';

export default function Library() {
  const [list, setList] = useState<Project[]>([]);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [genre, setGenre] = useState('');
  const [tech, setTech] = useState('');
  const [folder, setFolder] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('updated');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const toast = useToast();
  const nav = useNavigate();
  const lab = useLab();
  const refresh = async () => setList(await projectsDb.all());
  useEffect(() => { refresh(); }, []);
  const tags = [...new Set(list.flatMap((p) => p.tags))].sort();
  const genres = [...new Set(list.map((p) => p.genre).filter(Boolean))].sort();
  const techs = [...new Set(list.flatMap((p) => p.techniques))].sort();
  const folders = [...new Set(list.map((p) => p.folder).filter(Boolean))].sort();
  const shown = useMemo(() => {
    const s = q.toLowerCase();
    return list.filter((p) => (!favOnly || p.favorite) && (!tag || p.tags.includes(tag)) && (!genre || p.genre === genre) && (!tech || p.techniques.includes(tech)) && (!folder || p.folder === folder)
      && (!s || [p.name, p.memo, p.mood, p.genre, p.tags.join(' '), progressionText(p), romanText(p), keyName(projectKey(p))].join(' ').toLowerCase().includes(s)))
      .sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name, 'ko') : sort === 'bpm' ? a.bpm - b.bpm : sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
  }, [list, q, tag, genre, tech, folder, favOnly, sort]);
  const save = async (p: Project) => { await projectsDb.put(p); refresh(); };
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="진행 라이브러리" sub={`저장된 진행 ${list.length}개 · 이 브라우저의 IndexedDB에 보관됩니다.`} right={<>
        <button className="btn" onClick={async () => download(`chord-atelier-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json')}>⬇ 전체 JSON 내보내기</button>
        <label className="btn cursor-pointer">⬆ JSON 가져오기<input type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const n = await importAll(JSON.parse(await f.text())); toast.show(`진행 ${n}개를 가져왔습니다`); refresh(); } catch (x) { toast.show('가져오기 실패: ' + (x as Error).message); } }} /></label>
        <button className="btn-accent" onClick={() => { lab.newFrom(); nav('/lab'); }}>+ 새 진행</button>
      </>} />
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <input className="field w-64" placeholder="검색: 이름, 메모, 코드, 로마 숫자(예: IV–V–iii)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="검색" />
        <select className="field" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="태그"><option value="">모든 태그</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
        <select className="field" value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="장르"><option value="">모든 장르</option>{genres.map((t) => <option key={t}>{t}</option>)}</select>
        <select className="field" value={tech} onChange={(e) => setTech(e.target.value)} aria-label="화성 기법"><option value="">모든 기법</option>{techs.map((t) => <option key={t}>{t}</option>)}</select>
        <select className="field" value={folder} onChange={(e) => setFolder(e.target.value)} aria-label="프로젝트 폴더"><option value="">모든 폴더</option>{folders.map((t) => <option key={t}>{t}</option>)}</select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> 즐겨찾기만</label>
        <select className="field ml-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬"><option value="updated">최근 수정순</option><option value="created">작성일순</option><option value="name">이름순</option><option value="bpm">BPM순</option></select>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => (
          <article key={p.id} className="card flex flex-col gap-2 p-3">
            <div className="flex items-start gap-2">
              <button aria-label="즐겨찾기" className={`text-lg ${p.favorite ? 'text-warn' : 'text-sub'}`} onClick={() => save({ ...p, favorite: !p.favorite })}>{p.favorite ? '★' : '☆'}</button>
              <div className="min-w-0 flex-1"><h3 className="truncate font-semibold">{p.name}</h3><div className="text-[12px] text-sub">{keyName(projectKey(p))} · {p.bpm}BPM · {p.timeSig.join('/')} · {new Date(p.createdAt).toLocaleDateString('ko-KR')}</div></div>
            </div>
            <div className="font-mono text-sm text-glow">{progressionText(p) || '(빈 진행)'}</div>
            <div className="font-mono text-[12px] text-sub">{romanText(p)}</div>
            <div className="flex flex-wrap gap-1">{p.genre && <span className="chip">{p.genre}</span>}{p.mood && <span className="chip">{p.mood}</span>}{p.tags.map((t) => <span key={t} className="chip">#{t}</span>)}{p.techniques.slice(0, 4).map((t) => <span key={t} className="chip border-accent/60">{t}</span>)}</div>
            {p.memo && <p className="line-clamp-2 text-[13px] text-sub">{p.memo}</p>}
            {p.source && <p className="text-[11px] text-sub">출처: {p.source}</p>}
            <div className="mt-auto flex flex-wrap gap-1.5">
              <button className="btn-accent" onClick={() => { lab.load(p); nav('/lab'); }}>편집</button>
              <button className="btn" onClick={() => { const cur = useLab.getState().project; useLab.setState({ project: p }); playProject().finally(() => useLab.setState({ project: cur })); }}>▶</button>
              <button className="btn" onClick={() => save({ ...structuredClone(p), id: uid(), name: p.name + ' 사본', createdAt: Date.now(), favorite: false })}>복제</button>
              <input className="field w-24" placeholder="폴더" defaultValue={p.folder} onBlur={(e) => e.target.value !== p.folder && save({ ...p, folder: e.target.value.trim() })} aria-label="폴더" />
              <input className="field w-28" placeholder="태그 추가" aria-label="태그 추가" onKeyDown={(e) => { if (e.key === 'Enter') { const v = (e.target as HTMLInputElement).value.trim(); if (v) save({ ...p, tags: [...new Set([...p.tags, v])] }); (e.target as HTMLInputElement).value = ''; } }} />
              {confirmDel === p.id
                ? <button className="btn border-bad text-bad" onClick={async () => { await projectsDb.delete(p.id); setConfirmDel(null); refresh(); toast.show('삭제했습니다'); }}>정말 삭제</button>
                : <button className="btn" onClick={() => setConfirmDel(p.id)}>삭제</button>}
            </div>
          </article>
        ))}
      </div>
      {!shown.length && <p className="text-sub">{list.length ? '조건에 맞는 진행이 없습니다.' : '아직 저장된 진행이 없습니다. 진행 랩에서 만들면 자동으로 저장됩니다.'}</p>}
    </div>
  );
}
