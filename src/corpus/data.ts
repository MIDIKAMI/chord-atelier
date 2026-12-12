// public/corpus의 데이터베이스를 읽는다. 한 번 받은 파일은 IndexedDB에 보관해 오프라인에서도 쓴다.
import { corpusCacheDb } from '../storage/db';

export interface SourcePart {
  id: string; name: string; collection: string; timeUnit: 'sec' | 'beat'; annotation: string; license: string; commercialUse: string; bareKey: string; expertRoman: boolean;
  sections?: string; shipChords: boolean; include: boolean; caveats: string[]; citation: string; used: boolean; songs: number; chords: number; unparsedEvents: number; approxEvents: number; keyAnnotatedSongs: number;
}
export interface SourcesDb {
  builtAt: string; choco: string; includeNC: boolean; partitions: SourcePart[]; notProcessed: { id: string; name: string; reason: string }[];
  external: { id: string; name: string; url: string; status: string; format: string; license: string; commercial: string; note: string }[]; japaneseSubcultureCoverage: string; files: Record<string, number>;
}
export interface Song {
  id: string; src: string; title: string; artist: string; year: number | null; genre: string; type: string; unit: string; key: string; keyOrig: string; keySource: 'annotated' | 'implied' | 'estimated' | 'none';
  keys: number; modulations: number; events: number; chords: number; unparsed: number; approx: number; annotation: string; rnSource: string; techniques: string[]; patterns: string[];
  progression: string; cores: string; romans: string; license: string; hasChords: boolean; hasSections: boolean;
}
export interface Section { song: string; src: string; i: number; label: string; letter: string; norm: string; start: number; end: number; chords: string; romans: string; labelSource: string }
export interface ChordFile { columns: string[]; strings: string[]; songs: { id: string; unit: string; rows: number[][] }[] }
export interface PatternsDb { method: string; bySource: Record<string, { songs: number; namedDenominator: { major: number; minor: number }; named: { id: string; ko: string; mode: string; seq: string; songs: number; ofSongs: number }[]; ngrams: Record<string, { seq: string; count: number; songs: number }[]> }> }
export interface TechniquesDb { method: string; bySource: Record<string, { songs: number; chords: number; categories: { id: string; ko: string; chords: number; songs: number }[]; agreement?: { expertApplied: number; engineSecondary: number; expertTotal: number } }> }

const mem = new Map<string, Promise<unknown>>();
export function loadCorpus<T>(file: string): Promise<T> {
  if (!mem.has(file)) {
    mem.set(file, (async () => {
      const url = new URL(`corpus/${file}`, document.baseURI).href;
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
        const data = await r.json();
        corpusCacheDb.put(file, data).catch(() => {});
        return data;
      } catch (e) {
        const cached = await corpusCacheDb.get(file);
        if (cached) return cached;
        mem.delete(file);
        throw e;
      }
    })());
  }
  return mem.get(file) as Promise<T>;
}

/** 로마 숫자 패턴 검색: "IV V iii vi" (대소문자=장단, ♭/b 허용). 조 경계(|)를 넘지 않는다. */
export function matchCores(cores: string, pattern: string[]): boolean {
  for (const seg of cores.split(' | ')) {
    const c = seg.split(' ');
    for (let i = 0; i + pattern.length <= c.length; i++) if (pattern.every((p, j) => c[i + j] === p)) return true;
  }
  return false;
}
export const normalizePattern = (s: string) => s.trim().split(/[\s–\-,]+/).filter(Boolean).map((x) => x.replace(/^b/, '♭').replace(/^#/, '♯'));
