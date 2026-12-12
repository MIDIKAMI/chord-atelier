// 코퍼스 빌드: ChoCo JAMS → public/corpus/*.json (DB A–F)
// 실행: npx tsx scripts/corpus/build.ts [--data <partitions 경로>] [--include-nc] [--limit N]
// 원칙: 원본 표기 보존, 전문가 주석과 엔진 자동 분석 구분, 조 정보 출처(annotated/implied/estimated) 기록, 라이선스별 포함 여부 기록.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { parseHarte } from '../../src/core/harmony/harte';
import { type Chord, chordSymbol, chordPcs } from '../../src/core/harmony/chord';
import { type Key, keyName, diatonicPcs } from '../../src/core/theory/key';
import { pc, type Note } from '../../src/core/theory/pitch';
import { interpret, romanNumeral, CATEGORY_KO, type Category } from '../../src/core/harmony/roman';
import { estimateKey } from '../../src/core/analysis/progression';
import { romanCore, NAMED_PATTERNS, findSeq } from '../../src/core/analysis/patterns';
import { PARTS, NOT_PROCESSED, EXTERNAL_SOURCES, type PartDef } from './sources';

const args = process.argv.slice(2);
const arg = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const DATA = arg('--data') ?? path.join(os.homedir(), 'chord-atelier-data/choco/smashub-choco-f7dd3ee/partitions');
const OUT = path.resolve('public/corpus');
const INCLUDE_NC = args.includes('--include-nc');
const LIMIT = Number(arg('--limit') ?? 0);

interface Obs { time: number; duration: number; value: string }
interface Ann { namespace: string; data: Obs[]; annotation_metadata?: { data_source?: string; curator?: { name?: string }; annotator?: { name?: string } } }
interface Jams { file_metadata: { title?: string; artist?: string; release?: string }; annotations: Ann[]; sandbox?: { type?: string; genre?: string | string[]; composers?: string[]; performers?: string[]; release_year?: number | null } }

import { parseKeyLabel, type KeyInfo, type ModeSrc } from './build-helpers';

/** 으뜸음은 알고 장·단을 모를 때: 화음 구성음이 각 조의 다이아토닉에 들어가는 정도 + 시작/끝 화음으로 추정 */
function estimateMode(tonic: Note, chords: Chord[], durs: number[]): 'major' | 'minor' {
  const score = (mode: 'major' | 'minor') => {
    const k: Key = { tonic, mode };
    const dia = diatonicPcs(k);
    let s = 0;
    chords.forEach((c, i) => { const p = chordPcs(c); s += (durs[i] || 1) * (p.filter((x) => dia.has(x)).length / p.length); });
    const tri = (c: Chord) => pc(c.root) === pc(tonic) && (mode === 'major' ? !['min', 'm7', 'dim', 'm7b5'].includes(c.quality) : ['min', 'm7', 'm9', 'm6', 'mMaj7'].includes(c.quality));
    const total = durs.reduce((a, b) => a + (b || 1), 0) || 1;
    return s / total + (chords[0] && tri(chords[0]) ? 0.08 : 0) + (chords.length && tri(chords[chords.length - 1]) ? 0.12 : 0);
  };
  return score('minor') > score('major') + 0.02 ? 'minor' : 'major';
}

const SECTION_NORM: [RegExp, string][] = [[/intro/i, 'intro'], [/pre.?chorus|prechorus/i, 'prechorus'], [/chorus|refrain/i, 'chorus'], [/verse/i, 'verse'], [/bridge/i, 'bridge'], [/outro|coda|fade/i, 'outro'], [/solo|instrumental|interlude|break/i, 'instrumental'], [/silence|end/i, 'silence']];
const normSection = (l: string) => SECTION_NORM.find(([r]) => r.test(l))?.[1] ?? 'other';

// ───────── Billboard 원 텍스트에서 섹션 추출
function billboardSections(file: string): { label: string; letter: string; start: number }[] {
  if (!fs.existsSync(file)) return [];
  const out: { label: string; letter: string; start: number }[] = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^([\d.e+-]+)\t(.*)$/.exec(line.trim());
    if (!m) continue;
    const t = Number(m[1]);
    const body = m[2];
    const sec = /^([A-Z]'*|Z'*),\s*([a-z][a-z \-]*?),/.exec(body);
    if (sec) out.push({ letter: sec[1], label: sec[2].trim(), start: t });
    else if (/^(silence|end)\b/.test(body)) out.push({ letter: '', label: body.split(/\s|,/)[0], start: t });
  }
  return out;
}

function readCsv(file: string): Record<string, string>[] {
  if (!fs.existsSync(file)) return [];
  const rows: string[][] = [];
  const txt = fs.readFileSync(file, 'utf8');
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [head, ...rest] = rows;
  return rest.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

// ───────── 집계 구조
const ORIG_NS = ['chord_roman', 'chord_weimar', 'chord_m21_abc', 'chord_m21_leadsheet', 'chord_jparser_harte'];
interface Agg { songs: number; keyed: number; chords: number; unparsed: number; approx: number; cat: Map<Category, { chords: number; songs: number }>; ngrams: Map<string, { n: number; songs: number; last: number }>; named: Map<string, number>; namedDen: { major: number; minor: number }; agreement: { expertApplied: number; engineSecondary: number; expertTotal: number } }
const newAgg = (): Agg => ({ songs: 0, keyed: 0, chords: 0, unparsed: 0, approx: 0, cat: new Map(), ngrams: new Map(), named: new Map(), namedDen: { major: 0, minor: 0 }, agreement: { expertApplied: 0, engineSecondary: 0, expertTotal: 0 } });
const aggs = new Map<string, Agg>();
const agg = (k: string) => { if (!aggs.has(k)) aggs.set(k, newAgg()); return aggs.get(k)!; };
let songSerial = 0;

const songs: Record<string, unknown>[] = [];
const sections: Record<string, unknown>[] = [];
const chordFiles = new Map<string, { strings: string[]; idx: Map<string, number>; songs: unknown[] }>();
const S = (file: string, s: string) => { const f = chordFiles.get(file)!; let i = f.idx.get(s); if (i === undefined) { i = f.strings.length; f.strings.push(s); f.idx.set(s, i); } return i; };
const keyStr = (k: KeyInfo | null) => (k ? `${keyName({ tonic: k.tonic, mode: k.mode }, 'en')}${k.modal ? ` (${k.modal})` : ''}` : '');

function processPart(part: PartDef) {
  const base = path.join(DATA, part.id, 'choco');
  const dir = fs.existsSync(path.join(base, 'jams-converted')) ? path.join(base, 'jams-converted') : path.join(base, 'jams');
  if (!fs.existsSync(dir)) { console.warn('없음', dir); return; }
  const meta = new Map(readCsv(path.join(base, 'meta.csv')).map((r) => [r.id, r]));
  let files = fs.readdirSync(dir).filter((f) => f.endsWith('.jams')).sort((a, b) => Number(a.match(/_(\d+)/)?.[1]) - Number(b.match(/_(\d+)/)?.[1]));
  if (LIMIT) files = files.slice(0, LIMIT);
  if (part.shipChords) chordFiles.set(part.id, { strings: [], idx: new Map(), songs: [] });
  const A = agg(part.id), ALL = agg('ALL');
  for (const f of files) {
    const id = f.replace('.jams', '');
    let j: Jams;
    try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').replace(/:\s*NaN\b/g, ': null').replace(/:\s*-?Infinity\b/g, ': null')); } catch { console.warn('JSON 오류', f); continue; }
    const harteAnn = j.annotations.find((a) => a.namespace === 'chord_harte') ?? j.annotations.find((a) => a.namespace === 'chord');
    if (!harteAnn) continue;
    const origAnn = j.annotations.find((a) => ORIG_NS.includes(a.namespace) && a !== harteAnn && a.data.length === harteAnn.data.length);
    const romanAnn = part.expertRoman ? j.annotations.find((a) => a.namespace === 'chord_roman' && a.data.length === harteAnn.data.length) : undefined;
    const readKeys = (jj: Jams) => (jj.annotations.find((a) => a.namespace === 'key_mode')?.data ?? []).map((o) => ({ t: Number(o.time) || 0, k: parseKeyLabel(String(o.value), part.bareKey) })).filter((x) => x.k);
    let keySegs = readKeys(j);
    // ChoCo 변환본의 조 값이 깨진 경우(예: Weimar "Bb-maj" → "Bb:majoror") 원본 jams의 조를 쓴다
    const rawKeyVals = (j.annotations.find((a) => a.namespace === 'key_mode')?.data ?? []).map((o) => String(o.value));
    if (dir.endsWith('jams-converted') && rawKeyVals.some((v) => v && !/^N(:|$)/.test(v) && !parseKeyLabel(v, part.bareKey)) && fs.existsSync(path.join(base, 'jams', f))) {
      try { const orig = readKeys(JSON.parse(fs.readFileSync(path.join(base, 'jams', f), 'utf8').replace(/:\s*NaN\b/g, ': null'))); if (orig.length >= keySegs.length) keySegs = orig; } catch { /* 원본도 읽지 못하면 변환본 값 유지 */ }
    }
    // 화음 읽기
    type Ev = { t: number; d: number; harte: string; orig: string; chord: Chord | null; exact: boolean; rnExpert?: string; localKey?: KeyInfo | null };
    const evs: Ev[] = [];
    let unparsed = 0, approx = 0;
    harteAnn.data.forEach((o, i) => {
      const harte = String(o.value);
      let chord: Chord | null = null, exact = true;
      try { const r = parseHarte(harte); chord = r.chord; exact = r.exact; if (!r.noChord && !r.unknown && !r.chord) unparsed++; } catch { unparsed++; }
      if (chord && !exact) approx++;
      evs.push({ t: Number(o.time) || 0, d: Number(o.duration) || 0, harte, orig: origAnn ? String(origAnn.data[i].value) : harte, chord, exact, rnExpert: romanAnn ? String(romanAnn.data[i].value) : undefined });
    });
    const real = evs.filter((e) => e.chord);
    if (!real.length) continue;
    // 국소 조 결정
    const pendingMode: KeyInfo[] = [];
    for (const e of evs) {
      let k: (Omit<KeyInfo, 'mode'> & { mode: 'major' | 'minor' | null }) | null = null;
      if (e.rnExpert && e.rnExpert.includes(':')) k = parseKeyLabel(e.rnExpert.slice(0, e.rnExpert.lastIndexOf(':')), part.bareKey);
      if (!k && keySegs.length) { let seg = keySegs[0]; for (const s of keySegs) if (s.t <= e.t + 1e-6) seg = s; k = seg.k; }
      e.localKey = k as KeyInfo | null;
      if (k && k.mode === null) pendingMode.push(k as KeyInfo);
    }
    let keySourceSong: ModeSrc = 'annotated';
    if (!evs.some((e) => e.localKey)) {
      // 조 주석이 전혀 없음 → 엔진 추정
      const est = estimateKey(real.map((e) => e.chord!), real.map((e) => e.d));
      const top = est[0]?.key;
      const k: KeyInfo | null = top ? { tonic: top.tonic, mode: top.mode, modeSource: 'estimated', orig: '' } : null;
      for (const e of evs) e.localKey = k;
      keySourceSong = 'estimated';
    } else if (pendingMode.length) {
      // 으뜸음만 있음 → 같은 으뜸음 구간별로 장·단 추정
      const byTonic = new Map<number, Ev[]>();
      for (const e of evs) if (e.localKey && (e.localKey as { mode: string | null }).mode === null) { const p = pc(e.localKey.tonic); if (!byTonic.has(p)) byTonic.set(p, []); byTonic.get(p)!.push(e); }
      for (const list of byTonic.values()) {
        const withC = list.filter((e) => e.chord);
        const mode = estimateMode(list[0].localKey!.tonic, withC.map((e) => e.chord!), withC.map((e) => e.d));
        for (const e of list) e.localKey = { ...e.localKey!, mode, modeSource: 'estimated' };
      }
      keySourceSong = 'estimated';
    } else if (evs.some((e) => e.localKey?.modeSource === 'implied')) keySourceSong = 'implied';
    // 병합된 진행 + 엔진 분석
    type M = { chord: Chord; sym: string; key: KeyInfo; dur: number; rnExpert?: string };
    const merged: M[] = [];
    for (const e of evs) {
      if (!e.chord || !e.localKey) continue;
      const sym = chordSymbol(e.chord, { ascii: true });
      const last = merged[merged.length - 1];
      if (last && last.sym === sym && keyStr(last.key) === keyStr(e.localKey)) { last.dur += e.d; continue; }
      merged.push({ chord: e.chord, sym, key: e.localKey, dur: e.d, rnExpert: e.rnExpert });
    }
    const songCats = new Set<Category>();
    const cores: (string | null)[] = [];
    const rnAuto: string[] = [];
    merged.forEach((m, i) => {
      const k: Key = { tonic: m.key.tonic, mode: m.key.mode };
      const sameKeyPrev = i > 0 && keyStr(merged[i - 1].key) === keyStr(m.key) ? merged[i - 1].chord : undefined;
      const sameKeyNext = i + 1 < merged.length && keyStr(merged[i + 1].key) === keyStr(m.key) ? merged[i + 1].chord : undefined;
      let top;
      try { top = interpret(k, m.chord, { prev: sameKeyPrev, next: sameKeyNext })[0]; } catch { top = null; }
      const rn = top?.roman ?? romanNumeral(k, m.chord);
      rnAuto.push(rn);
      if (top) {
        const c = A.cat.get(top.category) ?? { chords: 0, songs: 0 }; c.chords++; A.cat.set(top.category, c);
        const c2 = ALL.cat.get(top.category) ?? { chords: 0, songs: 0 }; c2.chords++; ALL.cat.set(top.category, c2);
        songCats.add(top.category);
      }
      cores.push((i > 0 && keyStr(merged[i - 1].key) !== keyStr(m.key) ? '|' : '') + romanCore(k, m.chord));
      // 전문가 로마 숫자와 엔진 비교 (부속 화음 검출)
      if (m.rnExpert) {
        const rnE = m.rnExpert.slice(m.rnExpert.lastIndexOf(':') + 1);
        A.agreement.expertTotal++;
        if (/^(?:V|vii)[^/]*\/[#b♭♯]?(?:i{1,3}|iv|vi{0,2}|I{1,3}|IV|VI{0,2})$/.test(rnE)) { A.agreement.expertApplied++; if (top && ['secondary-dominant', 'extended-dominant', 'secondary-leading-tone'].includes(top.category)) A.agreement.engineSecondary++; }
      }
    });
    for (const c of songCats) { A.cat.get(c)!.songs++; ALL.cat.get(c)!.songs++; }
    // n-gram (조가 바뀌면 끊는다)
    const serial = ++songSerial;
    const modeOfSong = merged[0]?.key.mode ?? 'major';
    const segs: string[][] = [[]];
    for (const c of cores) { if (c!.startsWith('|')) segs.push([c!.slice(1)]); else segs[segs.length - 1].push(c!); }
    for (const seg of segs) for (const n of [2, 3, 4]) for (let i = 0; i + n <= seg.length; i++) {
      const g = seg.slice(i, i + n);
      if (g.includes('?')) continue;
      if (new Set(g).size === 1) continue;
      const mode = merged[0] ? modeOfSong : 'major';
      for (const key of [`${part.id}|${mode}|${n}|${g.join(' ')}`, `ALL|${mode}|${n}|${g.join(' ')}`]) {
        const target = key.startsWith('ALL') ? ALL : A;
        const e = target.ngrams.get(key) ?? { n: 0, songs: 0, last: -1 };
        e.n++; if (e.last !== serial) { e.songs++; e.last = serial; }
        target.ngrams.set(key, e);
      }
    }
    // 이름 있는 진행 포함 여부(곡 단위)
    const flatCores = segs.flat();
    for (const t of [A, ALL]) t.namedDen[modeOfSong]++;
    for (const np of NAMED_PATTERNS) if (np.mode === modeOfSong && segs.some((s) => findSeq(s, np.seq) >= 0)) { for (const t of [A, ALL]) t.named.set(np.id, (t.named.get(np.id) ?? 0) + 1); }
    void flatCores;
    // 곡 메타데이터 (DB A)
    const m = meta.get(id) ?? {};
    const sb = j.sandbox ?? {};
    const distinctKeys = [...new Set(merged.map((x) => keyStr(x.key)))];
    const title = j.file_metadata.title || m.title || m.track_title || m.score_title || m.file_title || id;
    const artist = j.file_metadata.artist || (sb.performers ?? []).join(', ') || m.performers || m.track_performer || m.performer || (sb.composers ?? []).join(', ') || m.score_composers || '';
    const song = {
      id, src: part.id, title, artist: artist === '[]' ? '' : artist, year: sb.release_year ?? (Number(m.release_year) || null),
      genre: Array.isArray(sb.genre) ? sb.genre.join(', ') : (sb.genre ?? ''), type: sb.type ?? (part.timeUnit === 'sec' ? 'audio' : 'score'), unit: part.timeUnit,
      key: distinctKeys[0] ?? '', keyOrig: keySegs[0]?.k?.orig ?? '', keySource: keySourceSong, keys: distinctKeys.length, modulations: Math.max(0, distinctKeys.length - 1),
      events: evs.length, chords: merged.length, unparsed, approx, annotation: part.annotation, rnSource: part.expertRoman ? 'expert+auto' : 'auto',
      techniques: [...songCats].filter((c) => c !== 'diatonic'), patterns: NAMED_PATTERNS.filter((np) => np.mode === modeOfSong && segs.some((s) => findSeq(s, np.seq) >= 0)).map((np) => np.id),
      progression: merged.slice(0, 16).map((x) => x.sym).join(' '), cores: segs.map((x) => x.join(' ')).join(' | '), romans: rnAuto.slice(0, 16).join(' '), license: part.license, hasChords: part.shipChords, hasSections: false,
    };
    songs.push(song);
    A.songs++; ALL.songs++; A.chords += merged.length; ALL.chords += merged.length; A.unparsed += unparsed; ALL.unparsed += unparsed; A.approx += approx; ALL.approx += approx;
    if (keySourceSong !== 'estimated') { A.keyed++; ALL.keyed++; }
    // 섹션 (DB B)
    let secs: { label: string; letter?: string; start: number; end: number }[] = [];
    if (part.sections === 'billboard-raw' && m.billboard_id) {
      const raw = billboardSections(path.join(DATA, 'billboard/raw/original', m.billboard_id, 'salami_chords.txt'));
      secs = raw.map((s, i) => ({ label: s.label, letter: s.letter, start: s.start, end: raw[i + 1]?.start ?? s.start })).filter((s) => !['silence', 'end'].includes(s.label));
    } else if (part.sections === 'segment_open') {
      const seg = j.annotations.find((a) => a.namespace === 'segment_open');
      secs = (seg?.data ?? []).map((o) => ({ label: String(o.value), start: o.time, end: o.time + o.duration })).filter((s) => s.label !== 'silence');
    }
    if (secs.length) {
      song.hasSections = true;
      secs.forEach((s, i) => {
        const inside = evs.filter((e) => e.chord && e.localKey && e.t >= s.start - 1e-3 && e.t < s.end - 1e-3);
        const syms: string[] = [], rns: string[] = [];
        for (const e of inside) { const sym = chordSymbol(e.chord!, { ascii: true }); if (syms[syms.length - 1] !== sym) { syms.push(sym); rns.push(romanCore({ tonic: e.localKey!.tonic, mode: e.localKey!.mode }, e.chord!)); } }
        sections.push({ song: id, src: part.id, i, label: s.label, letter: s.letter ?? '', norm: normSection(s.label), start: +s.start.toFixed(3), end: +s.end.toFixed(3), chords: syms.join(' '), romans: rns.join(' '), labelSource: 'expert' });
      });
    }
    // 곡별 화음 (DB C): [시간, 길이, 원본표기, Harte, 통일기호, 전문가RN|-1, 엔진RN|-1, 국소조]
    if (part.shipChords) {
      let mi = -1, lastSym = '', lastKey = '';
      const rows = evs.map((e) => {
        const sym = e.chord ? chordSymbol(e.chord) : '';
        const ks = keyStr(e.localKey ?? null);
        if (e.chord && e.localKey && (sym !== lastSym || ks !== lastKey)) { mi++; lastSym = sym; lastKey = ks; }
        return [+e.t.toFixed(3), +e.d.toFixed(3), S(part.id, e.orig), S(part.id, e.harte), e.chord ? S(part.id, sym) : -1, e.rnExpert ? S(part.id, e.rnExpert) : -1, e.chord && e.localKey && mi >= 0 ? S(part.id, rnAuto[mi]) : -1, S(part.id, ks)];
      });
      chordFiles.get(part.id)!.songs.push({ id, unit: part.timeUnit, rows });
    }
  }
}

// ───────── 실행
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'chords'), { recursive: true });
const t0 = Date.now();
const used = PARTS.filter((p) => p.include || (INCLUDE_NC && p.license === 'CC BY-NC-SA 4.0'));
for (const p of used) { const t = Date.now(); processPart(p); console.log(`${p.id}: ${agg(p.id).songs}곡, ${agg(p.id).chords}화음 (${((Date.now() - t) / 1000).toFixed(1)}s)`); }

const write = (name: string, data: unknown) => { const f = path.join(OUT, name); fs.writeFileSync(f, JSON.stringify(data)); return fs.statSync(f).size; };
const sizes: Record<string, number> = {};
fs.mkdirSync(path.join(OUT, 'songs'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'sections'), { recursive: true });
for (const p of used) {
  sizes[`songs/${p.id}.json`] = write(`songs/${p.id}.json`, songs.filter((x) => x.src === p.id));
  const sec = sections.filter((x) => x.src === p.id);
  if (sec.length) sizes[`sections/${p.id}.json`] = write(`sections/${p.id}.json`, sec);
}
for (const [id, f] of chordFiles) sizes[`chords/${id}.json`] = write(`chords/${id}.json`, { columns: ['time', 'duration', 'original', 'harte', 'symbol', 'rnExpert', 'rnAuto', 'localKey'], strings: f.strings, songs: f.songs });

// DB D: 패턴 빈도 (조 상대, 엔진 자동 분석)
const patterns: Record<string, unknown> = {};
for (const [k, a] of aggs) {
  const out: Record<string, { seq: string; count: number; songs: number }[]> = {};
  for (const [key, v] of a.ngrams) {
    const [, mode, n, seq] = key.split('|');
    const bucket = `${mode}:${n}`;
    (out[bucket] ??= []).push({ seq, count: v.n, songs: v.songs });
  }
  for (const b of Object.keys(out)) out[b] = out[b].sort((x, y) => y.songs - x.songs || y.count - x.count).slice(0, 120);
  patterns[k] = {
    songs: a.songs, namedDenominator: a.namedDen,
    named: NAMED_PATTERNS.map((np) => ({ id: np.id, ko: np.ko, mode: np.mode, seq: np.seq.join(' '), songs: a.named.get(np.id) ?? 0, ofSongs: a.namedDen[np.mode] })),
    ngrams: out,
  };
}
sizes['patterns.json'] = write('patterns.json', { method: '같은 국소 조 안에서 연속 중복을 합친 화음열의 근음 도수+장단(romanCore) n-gram. 조가 바뀌면 끊음. 7화음·전위 무시. 엔진 자동 분석(auto).', bySource: patterns });

// DB E: 화성 기법
const techniques: Record<string, unknown> = {};
for (const [k, a] of aggs) techniques[k] = { songs: a.songs, chords: a.chords, categories: [...a.cat].map(([c, v]) => ({ id: c, ko: CATEGORY_KO[c], chords: v.chords, songs: v.songs })).sort((x, y) => y.chords - x.chords), agreement: a.agreement.expertTotal ? a.agreement : undefined };
sizes['techniques.json'] = write('techniques.json', { method: '이론 엔진 interpret()의 1순위 해석 범주. 앞뒤 화음(같은 국소 조) 문맥 사용. 자동 분석이며 전문가 판정이 아님.', bySource: techniques });

// DB F: 출처
sizes['sources.json'] = write('sources.json', {
  builtAt: new Date().toISOString(), choco: 'ChoCo v1.0.0 (Zenodo 7706751, md5 c26f23805e0f6beef7a0624df6be1ed0)', includeNC: INCLUDE_NC, limit: LIMIT || null,
  partitions: PARTS.map((p) => ({ ...p, used: used.includes(p), songs: agg(p.id).songs, chords: agg(p.id).chords, unparsedEvents: agg(p.id).unparsed, approxEvents: agg(p.id).approx, keyAnnotatedSongs: agg(p.id).keyed })),
  notProcessed: NOT_PROCESSED, external: EXTERNAL_SOURCES,
  japaneseSubcultureCoverage: '애니송·동인·리듬게임·J-Core·게임 OST의 곡별 코드 주석을 담은 공개·검증 데이터셋을 찾지 못했다. RWC-Pop은 일본 대중음악 스타일의 연구용 제작곡일 뿐이다. 따라서 이 데이터베이스로 해당 장르의 통계를 만들지 않는다.',
  files: sizes,
});
console.log('완료', ((Date.now() - t0) / 1000).toFixed(1) + 's', Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}KB`).join(', '));
