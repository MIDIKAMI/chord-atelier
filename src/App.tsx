import { useEffect, useState, lazy, Suspense } from 'react';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Transport } from './components/Transport';
import { useLab, useSettings } from './state/stores';
import { setAccidentalStyle } from './core/theory/pitch';
import { useMidiInput } from './midi/webmidi';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Academy = lazy(() => import('./pages/Academy'));
const Dictionary = lazy(() => import('./pages/Dictionary'));
const Lab = lazy(() => import('./pages/Lab'));
const Genre = lazy(() => import('./pages/GenreStudy'));
const Training = lazy(() => import('./pages/Training'));
const Ear = lazy(() => import('./pages/EarTraining'));
const Voicing = lazy(() => import('./pages/VoicingLab'));
const MelodyBass = lazy(() => import('./pages/MelodyBass'));
const Modulation = lazy(() => import('./pages/Modulation'));
const MidiStudio = lazy(() => import('./pages/MidiStudio'));
const Library = lazy(() => import('./pages/Library'));
const Corpus = lazy(() => import('./pages/Corpus'));
const Settings = lazy(() => import('./pages/Settings'));
const Assistant = lazy(() => import('./pages/Assistant'));

export const NAV = [
  { to: '/', label: 'Dashboard', ko: '대시보드' },
  { to: '/academy', label: 'Harmony Academy', ko: '화성학 강의' },
  { to: '/dictionary', label: 'Chord Dictionary', ko: '코드 사전' },
  { to: '/lab', label: 'Progression Lab', ko: '진행 랩' },
  { to: '/genre', label: 'Genre Study', ko: '장르 연구' },
  { to: '/training', label: 'Composition Training', ko: '작곡 훈련' },
  { to: '/ear', label: 'Ear Training', ko: '청음' },
  { to: '/voicing', label: 'Voicing & Voice Leading', ko: '보이싱·성부' },
  { to: '/melody', label: 'Melody & Bass', ko: '멜로디·베이스' },
  { to: '/modulation', label: 'Modulation Lab', ko: '전조' },
  { to: '/midi', label: 'MIDI Studio', ko: 'MIDI' },
  { to: '/library', label: 'Progression Library', ko: '라이브러리' },
  { to: '/corpus', label: 'Harmony Corpus', ko: '코퍼스 DB' },
  { to: '/assistant', label: 'AI Assistant', ko: 'AI 보조' },
  { to: '/settings', label: 'Settings', ko: '설정' },
];

function Shell() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        <aside className={`${open ? 'fixed inset-0 z-40 block bg-bg/95' : 'hidden'} w-full shrink-0 border-r border-line bg-surface md:static md:block md:w-56`}>
          <div className="flex items-center gap-2 px-4 py-4">
            <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><rect width="26" height="26" rx="7" fill="#7352b5" /><circle cx="9" cy="17" r="3.2" fill="#e8e0ff" /><circle cx="13" cy="12" r="3.2" fill="#b9a3ff" /><circle cx="17" cy="7" r="3.2" fill="#e8e0ff" /></svg>
            <div><div className="text-[15px] font-bold leading-tight">Chord Atelier</div><div className="text-[11px] text-sub">화성학·작곡 연구실</div></div>
            <button className="btn-ghost ml-auto md:hidden" onClick={() => setOpen(false)} aria-label="메뉴 닫기">✕</button>
          </div>
          <nav className="scroll-thin flex max-h-[calc(100%-70px)] flex-col gap-0.5 overflow-y-auto px-2 pb-4">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex flex-col rounded-lg px-3 py-1.5 ${isActive ? 'bg-accent/35 text-text' : 'text-sub hover:bg-panel hover:text-text'}`}>
                <span className="text-sm font-medium">{n.ko}</span><span className="text-[10px] opacity-70">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="scroll-thin min-w-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-bg/90 px-3 py-2 backdrop-blur md:hidden">
            <button className="btn" onClick={() => setOpen(true)} aria-label="메뉴 열기">☰ 메뉴</button>
            <span className="text-sm font-semibold">{NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)))?.ko}</span>
          </div>
          <div className="mx-auto max-w-[1400px] p-4 md:p-6">
            <Suspense fallback={<p className="text-sub">불러오는 중…</p>}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/academy" element={<Academy />} />
                <Route path="/academy/:lessonId" element={<Academy />} />
                <Route path="/dictionary" element={<Dictionary />} />
                <Route path="/lab" element={<Lab />} />
                <Route path="/genre" element={<Genre />} />
                <Route path="/genre/:genreId" element={<Genre />} />
                <Route path="/training" element={<Training />} />
                <Route path="/ear" element={<Ear />} />
                <Route path="/voicing" element={<Voicing />} />
                <Route path="/melody" element={<MelodyBass />} />
                <Route path="/modulation" element={<Modulation />} />
                <Route path="/midi" element={<MidiStudio />} />
                <Route path="/library" element={<Library />} />
                <Route path="/corpus" element={<Corpus />} />
                <Route path="/assistant" element={<Assistant />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
      <Transport />
    </div>
  );
}

export default function App() {
  const load = useSettings((s) => s.load);
  const loadLast = useLab((s) => s.loadLast);
  const notation = useSettings((s) => s.s.notation);
  const loaded = useSettings((s) => s.loaded);
  const midiId = useSettings((s) => s.s.midiInputId);
  setAccidentalStyle(notation);
  useEffect(() => { load(); loadLast(); }, [load, loadLast]);
  // 저장된 MIDI 입력 장치에 자동 재연결 (사용자가 설정에서 고른 경우에만)
  useEffect(() => { if (loaded && midiId) useMidiInput.getState().connect(midiId).catch(() => {}); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  return <HashRouter><Shell key={notation} /></HashRouter>;
}
