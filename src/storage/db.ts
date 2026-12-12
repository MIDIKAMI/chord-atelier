// IndexedDB 저장소. 계정이나 서버 없이 이 브라우저에 모든 작업물과 학습 기록을 남긴다.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Project } from '../model/project';

export interface Settings {
  instrument: string; volumeDb: number; playStyle: string; notation: 'unicode' | 'ascii'; keyboardRange: [number, number];
  showNoteNames: boolean; anthropicKey: string; aiModel: string; metronome: boolean; midiInputId: string; lang: 'ko';
}
export const DEFAULT_SETTINGS: Settings = {
  instrument: 'acousticPiano', volumeDb: -2, playStyle: 'block', notation: 'unicode', keyboardRange: [36, 84], showNoteNames: true,
  anthropicKey: '', aiModel: 'claude-opus-5-5', metronome: false, midiInputId: '', lang: 'ko',
};

export interface LessonProgress { lessonId: string; completed: boolean; visitedAt: number; score?: number; exerciseCorrect: number; exerciseTotal: number }
export interface ResultRecord { id?: number; area: 'academy' | 'ear' | 'training' | 'genre'; kind: string; correct: boolean; score: number; at: number; detail?: string; level?: string }
export interface Favorite { id: string; type: 'chord' | 'progression' | 'project'; label: string; value: string; at: number }

interface Schema extends DBSchema {
  projects: { key: string; value: Project; indexes: { updatedAt: number } };
  settings: { key: string; value: Settings };
  progress: { key: string; value: LessonProgress };
  results: { key: number; value: ResultRecord; indexes: { at: number; area: string } };
  favorites: { key: string; value: Favorite };
  recent: { key: string; value: { key: string; value: string; at: number } };
  corpusCache: { key: string; value: { file: string; data: unknown; at: number } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
export function db() {
  if (!dbp) {
    dbp = openDB<Schema>('chord-atelier', 1, {
      upgrade(d) {
        const p = d.createObjectStore('projects', { keyPath: 'id' });
        p.createIndex('updatedAt', 'updatedAt');
        d.createObjectStore('settings');
        d.createObjectStore('progress', { keyPath: 'lessonId' });
        const r = d.createObjectStore('results', { keyPath: 'id', autoIncrement: true });
        r.createIndex('at', 'at');
        r.createIndex('area', 'area');
        d.createObjectStore('favorites', { keyPath: 'id' });
        d.createObjectStore('recent', { keyPath: 'key' });
        d.createObjectStore('corpusCache', { keyPath: 'file' });
      },
    });
  }
  return dbp;
}

export const projectsDb = {
  all: async () => (await (await db()).getAllFromIndex('projects', 'updatedAt')).reverse(),
  get: async (id: string) => (await db()).get('projects', id),
  put: async (p: Project) => { await (await db()).put('projects', { ...p, updatedAt: Date.now() }); await recentDb.set('lastProject', p.id); },
  delete: async (id: string) => (await db()).delete('projects', id),
};
export const settingsDb = {
  get: async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await (await db()).get('settings', 'app')) ?? {}) }),
  put: async (s: Settings) => (await db()).put('settings', s, 'app'),
};
export const progressDb = {
  all: async () => (await db()).getAll('progress'),
  get: async (id: string) => (await db()).get('progress', id),
  put: async (p: LessonProgress) => (await db()).put('progress', p),
};
export const resultsDb = {
  add: async (r: ResultRecord) => (await db()).add('results', r),
  all: async () => (await db()).getAllFromIndex('results', 'at'),
  byArea: async (area: ResultRecord['area']) => (await db()).getAllFromIndex('results', 'area', area),
  clear: async () => (await db()).clear('results'),
};
export const favoritesDb = {
  all: async () => (await db()).getAll('favorites'),
  toggle: async (f: Favorite) => { const d = await db(); if (await d.get('favorites', f.id)) { await d.delete('favorites', f.id); return false; } await d.put('favorites', f); return true; },
  has: async (id: string) => !!(await (await db()).get('favorites', id)),
};
export const recentDb = {
  set: async (k: string, v: string) => (await db()).put('recent', { key: k, value: v, at: Date.now() }),
  get: async (k: string) => (await (await db()).get('recent', k))?.value,
};
export const corpusCacheDb = {
  get: async (file: string) => (await (await db()).get('corpusCache', file))?.data,
  put: async (file: string, data: unknown) => (await db()).put('corpusCache', { file, data, at: Date.now() }),
};

/** 전체 백업(JSON) */
export async function exportAll() {
  const d = await db();
  return { version: 1, exportedAt: new Date().toISOString(), projects: await d.getAll('projects'), progress: await d.getAll('progress'), results: await d.getAll('results'), favorites: await d.getAll('favorites'), settings: { ...(await settingsDb.get()), anthropicKey: '' } };
}
export async function importAll(data: { projects?: Project[]; progress?: LessonProgress[]; results?: ResultRecord[]; favorites?: Favorite[] }) {
  const d = await db();
  let n = 0;
  for (const p of data.projects ?? []) { if (p && p.id && Array.isArray(p.chords)) { await d.put('projects', p); n++; } }
  for (const p of data.progress ?? []) if (p?.lessonId) await d.put('progress', p);
  for (const r of data.results ?? []) if (r?.area) { const { id: _id, ...rest } = r; void _id; await d.add('results', rest); }
  for (const f of data.favorites ?? []) if (f?.id) await d.put('favorites', f);
  return n;
}
