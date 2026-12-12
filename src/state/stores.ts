// 전역 상태: 설정, Lab에서 편집 중인 프로젝트(Undo/Redo 포함), 재생 위치, 건반 하이라이트.
import { create } from 'zustand';
import { type Project, newProject, type ChordEvent, uid, projectFromSymbols, beatsPerBar } from '../model/project';
import { DEFAULT_SETTINGS, type Settings, settingsDb, projectsDb, recentDb } from '../storage/db';
import { audio, type InstrumentId } from '../audio/engine';

interface SettingsState { s: Settings; loaded: boolean; load: () => Promise<void>; set: (p: Partial<Settings>) => void }
export const useSettings = create<SettingsState>((set, get) => ({
  s: DEFAULT_SETTINGS, loaded: false,
  load: async () => { const s = await settingsDb.get(); audio.setVolume(s.volumeDb); audio.instrument = s.instrument as InstrumentId; set({ s, loaded: true }); },
  set: (p) => { const s = { ...get().s, ...p }; set({ s }); settingsDb.put(s); if (p.volumeDb !== undefined) audio.setVolume(p.volumeDb); if (p.instrument) audio.instrument = p.instrument as InstrumentId; },
}));

/** 건반·오선보 공용 하이라이트 (재생 중인 화음, 선택한 화음, 클릭한 음) */
interface HL { notes: number[]; bass: number | null; label: string; roles: Record<number, string>; set: (n: number[], label?: string, roles?: Record<number, string>) => void }
export const useHighlight = create<HL>((set) => ({
  notes: [], bass: null, label: '', roles: {},
  set: (notes, label = '', roles = {}) => set({ notes, bass: notes.length ? Math.min(...notes) : null, label, roles }),
}));

interface LabState {
  project: Project; past: Project[]; future: Project[]; selected: string[]; playhead: number | null; dirty: boolean; clipboard: ChordEvent[];
  load: (p: Project) => void; loadLast: () => Promise<void>; newFrom: (symbols?: string) => void;
  update: (fn: (p: Project) => Project, record?: boolean) => void; undo: () => void; redo: () => void;
  select: (ids: string[]) => void; setPlayhead: (b: number | null) => void; save: () => Promise<void>;
  copy: () => void; paste: (at?: number) => void; removeSelected: () => void;
}

const MAX_HISTORY = 200;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export const useLab = create<LabState>((set, get) => ({
  project: newProject({ name: '새 진행' }), past: [], future: [], selected: [], playhead: null, dirty: false, clipboard: [],
  load: (p) => { set({ project: p, past: [], future: [], selected: [], dirty: false }); recentDb.set('lastProject', p.id); },
  loadLast: async () => {
    const id = await recentDb.get('lastProject');
    const p = id ? await projectsDb.get(id) : undefined;
    if (p) get().load(p);
    else get().load(projectFromSymbols('C Am F G', { name: '첫 진행' }));
  },
  newFrom: (symbols) => get().load(symbols ? projectFromSymbols(symbols) : newProject()),
  update: (fn, record = true) => {
    const cur = get().project;
    const next = fitBars(fn(structuredClone(cur)));
    set({ project: next, past: record ? [...get().past.slice(-MAX_HISTORY), cur] : get().past, future: record ? [] : get().future, dirty: true });
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => get().save(), 600);
  },
  undo: () => { const { past, project, future } = get(); if (!past.length) return; set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], dirty: true }); get().save(); },
  redo: () => { const { past, project, future } = get(); if (!future.length) return; set({ project: future[0], future: future.slice(1), past: [...past, project], dirty: true }); get().save(); },
  select: (ids) => set({ selected: ids }),
  setPlayhead: (b) => set({ playhead: b }),
  save: async () => { await projectsDb.put(get().project); set({ dirty: false }); },
  copy: () => { const { project, selected } = get(); set({ clipboard: project.chords.filter((c) => selected.includes(c.id)).sort((a, b) => a.start - b.start) }); },
  paste: (at) => {
    const { clipboard, project } = get();
    if (!clipboard.length) return;
    const end = at ?? project.chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0);
    const base = clipboard[0].start;
    const copies = clipboard.map((c) => ({ ...structuredClone(c), id: uid(), start: end + (c.start - base) }));
    get().update((p) => ({ ...p, chords: insertWithShift(p.chords, copies) }));
    set({ selected: copies.map((c) => c.id) });
  },
  removeSelected: () => { const { selected } = get(); if (!selected.length) return; get().update((p) => ({ ...p, chords: p.chords.filter((c) => !selected.includes(c.id)) })); set({ selected: [] }); },
}));

/** 화음들이 차지하는 길이에 맞게 마디 수를 늘린다(줄이지는 않는다) */
function fitBars(p: Project): Project {
  const end = p.chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0);
  const notesEnd = [...p.melody, ...p.bass].reduce((a, n) => Math.max(a, n.start + n.dur), 0);
  const need = Math.ceil(Math.max(end, notesEnd) / beatsPerBar(p));
  return need > p.bars ? { ...p, bars: need } : p;
}

/** 새 화음들을 넣고 겹치는 기존 화음은 뒤로 민다 */
export function insertWithShift(list: ChordEvent[], add: ChordEvent[]): ChordEvent[] {
  const start = Math.min(...add.map((a) => a.start));
  const len = add.reduce((a, c) => Math.max(a, c.start + c.dur), 0) - start;
  const moved = list.map((c) => (c.start >= start - 1e-9 ? { ...c, start: c.start + len } : c));
  return [...moved, ...add].sort((a, b) => a.start - b.start);
}
