// 작곡 훈련 과제 생성과 채점. 모든 판정은 이론 엔진의 계산 결과에 근거하며, 정답이 여러 개일 수 있음을 전제로 한다.
import { type Chord, chordSymbol, tryParseChord, chordEq, hasMajorThird, hasMinorThird, isDominantQuality, qualityById, triadKind } from '../core/harmony/chord';
import { chordFromRoman, interpret, romanNumeral, type Category, CATEGORY_KO, FN_KO, type Fn } from '../core/harmony/roman';
import { type Key, key as mkKey, keyName, PICK_MAJOR, PICK_MINOR } from '../core/theory/key';
import { pc, mod } from '../core/theory/pitch';
import { analyzeProgression } from '../core/analysis/progression';
import { suggestNext, PURPOSE_KO } from '../core/progression/suggest';
import { applyTransform, type TransformId, TRANSFORMS } from '../core/progression/transform';
import { type Rng } from './generators';

export interface Check { label: string; ok: boolean; detail: string }
export interface Grade { score: number; verdict: 'excellent' | 'good' | 'partial' | 'retry'; checks: Check[]; notes: string[]; alternatives: string[] }

const pick = <T,>(r: Rng, a: T[]) => a[Math.floor(r() * a.length)];
export const parseList = (s: string): { chords: Chord[]; bad: string[] } => {
  const toks = s.split(/[\s,|–\-]+/).filter(Boolean);
  const chords: Chord[] = []; const bad: string[] = [];
  for (const t of toks) { const c = tryParseChord(t); if (c) chords.push(c); else bad.push(t); }
  return { chords, bad };
};
const verdictOf = (score: number): Grade['verdict'] => (score >= 90 ? 'excellent' : score >= 70 ? 'good' : score >= 40 ? 'partial' : 'retry');
const grade = (checks: Check[], notes: string[] = [], alternatives: string[] = [], weightOk?: number): Grade => {
  const score = weightOk ?? Math.round((checks.filter((c) => c.ok).length / Math.max(1, checks.length)) * 100);
  return { score, verdict: verdictOf(score), checks, notes, alternatives };
};
/** 근음 도수 + 장단(대/소문자)만 남긴 로마 숫자: 패턴 비교용 */
export const romanCore = (k: Key, c: Chord) => (romanNumeral(k, { ...c, bass: undefined }, { figures: false }).match(/^[♭♯]*[ivIV]+/)?.[0] ?? '?');
export function containsPattern(k: Key, chords: Chord[], pattern: string[]): number {
  const cores = chords.map((c) => romanCore(k, c));
  for (let i = 0; i + pattern.length <= cores.length; i++) if (pattern.every((p, j) => cores[i + j] === p)) return i;
  return -1;
}
const cats = (k: Key, chords: Chord[]) => chords.map((c, i) => interpret(k, c, { prev: chords[i - 1], next: chords[i + 1] }));
const ratio = (xs: boolean[]) => xs.filter(Boolean).length / Math.max(1, xs.length);
const isSeventhPlus = (c: Chord) => ['seventh', 'extended', 'altered'].includes(qualityById(c.quality).family) || c.quality === '6' || c.quality === 'm6';
const fnOf = (k: Key, chords: Chord[], i: number): Fn[] => interpret(k, chords[i], { prev: chords[i - 1], next: chords[i + 1] })[0].functions;

// ───────────────────────── 1. Chord Continuation
export interface ContinuationTask { kind: 'continuation'; key: Key; given: Chord[]; prompt: string }
export function makeContinuation(r: Rng): ContinuationTask {
  const k = mkKey(pick(r, ['C', 'G', 'D', 'F', 'Bb', 'Eb', 'A']), r() < 0.25 ? 'minor' : 'major');
  const sets = k.mode === 'major' ? ['I vi IV', 'IV V iii', 'I V vi', 'ii7 V7 Imaj7', 'vi IV V', 'Imaj7 vi7 ii7', 'IV V7/vi vi'] : ['i VI VII', 'i iv V', 'i VII VI', 'iiø7 V7 i', 'VI VII i'];
  const given = pick(r, sets).split(' ').map((x) => chordFromRoman(k, x));
  return { kind: 'continuation', key: k, given, prompt: `${keyName(k)}: ${given.map((c) => chordSymbol(c)).join(' – ')} 다음에 올 화음을 하나 고르세요.` };
}
export function gradeContinuation(t: ContinuationTask, answer: Chord): Grade {
  const last = t.given[t.given.length - 1];
  const sug = suggestNext(t.key, last, t.given[t.given.length - 2]);
  const hit = sug.find((s) => chordEq({ ...s.chord, bass: undefined }, { ...answer, bass: undefined }) || chordSymbol(s.chord) === chordSymbol(answer));
  const ip = interpret(t.key, answer, { prev: last })[0];
  const alts = [...new Set(sug.slice(0, 12).map((s) => `${s.symbol} (${s.roman}, ${PURPOSE_KO[s.purpose]})`))];
  const checks: Check[] = [
    { label: '조 안에서 설명 가능한 화음', ok: ip.category !== 'chromatic', detail: `${chordSymbol(answer)} = ${ip.roman} · ${CATEGORY_KO[ip.category]}. ${ip.reasons[0] ?? ''}` },
    { label: '엔진 추천 목록에 포함', ok: !!hit, detail: hit ? `${PURPOSE_KO[hit.purpose]}: ${hit.reasons.join(' ')}` : '추천 목록에는 없지만, 이것이 틀렸다는 뜻은 아닙니다. 아래 근거를 보고 의도와 맞는지 판단하세요.' },
  ];
  const motion = mod(pc(answer.root) - pc(last.root), 12);
  const notes = [`근음 이동: ${['동음', '단2도 위', '장2도 위', '단3도 위', '장3도 위', '완전4도 위(5도 아래)', '증4도', '완전5도 위', '단6도 위(장3도 아래)', '장6도 위(단3도 아래)', '단7도 위(장2도 아래)', '장7도 위(단2도 아래)'][motion]}`];
  const score = hit ? 100 : ip.category !== 'chromatic' ? 70 : 35;
  return grade(checks, notes, alts, score);
}

// ───────────────────────── 2. Mood Composition
export const MOODS = ['밝은', '애절한', '몽환적인', '긴장감 있는', '웅장한', '따뜻한', '쓸쓸한', '신비로운', '희망찬', '어두운'] as const;
export type Mood = (typeof MOODS)[number];
export const MOOD_HINT: Record<Mood, string> = {
  밝은: '장조, 장3화음 위주, 토닉으로 끝나는 진행', 애절한: 'vi·iii, IV–V–iii–vi 하행, V7/vi 같은 단조 쪽 끌림', 몽환적인: 'maj7·add9·sus 화음, 도미넌트 해결을 피함',
  '긴장감 있는': '도미넌트·감화음 비중, 조 밖의 음, 해결 미루기', 웅장한: '♭VI·♭VII 같은 차용 장3화음, 단조의 i–♭VI–♭VII', 따뜻한: 'Imaj7·IVmaj7, 변격(IV→I) 움직임',
  쓸쓸한: '단조 또는 vi 중심, m7, 토닉이 아닌 곳에서 끝맺기', 신비로운: '크로매틱 미디언트, 리디안 II, 증화음', 희망찬: '장조, IV·vi에서 출발해 I로 상승, ♭VI–♭VII–I', 어두운: '단조, iv·♭II·감화음',
};
export function gradeMood(mood: Mood, k: Key, chords: Chord[]): Grade {
  if (chords.length < 3) return grade([{ label: '화음 3개 이상', ok: false, detail: '최소 3개의 화음이 필요합니다.' }]);
  const ips = cats(k, chords);
  const top = ips.map((x) => x[0]);
  const last = chords[chords.length - 1];
  const majorish = ratio(chords.map((c) => hasMajorThird(c) && !isDominantQuality(c.quality)));
  const minorish = ratio(chords.map(hasMinorThird));
  const domDim = ratio(chords.map((c) => isDominantQuality(c.quality) || ['dim', 'dim7', 'm7b5'].includes(c.quality)));
  const colorful = ratio(chords.map((c) => ['maj7', 'maj9', 'add9', 'madd9', 'sus2', 'sus4', 'maj7s11', '69', 'm9', 'maj13'].includes(c.quality)));
  const nonDia = top.filter((x) => x.category !== 'diatonic');
  const has = (cat: Category) => top.some((x) => x.category === cat);
  const core = chords.map((c) => romanCore(k, c));
  const endsT = top[top.length - 1].functions.includes('T');
  const C = (label: string, ok: boolean, detail: string): Check => ({ label, ok, detail });
  const list: Record<Mood, Check[]> = {
    밝은: [C('장조', k.mode === 'major', `현재 ${keyName(k)}`), C('장3화음 비중 50% 이상', majorish >= 0.5, `${Math.round(majorish * 100)}%`), C('토닉으로 끝남', endsT, `마지막 ${chordSymbol(last)} = ${top[top.length - 1].roman}`)],
    애절한: [C('vi 또는 iii 사용', core.some((x) => x === 'vi' || x === 'iii'), core.join(' ')), C('단조 쪽으로 끌리는 화음(V/vi, 하행 iii–vi 등)', has('secondary-dominant') || containsPattern(k, chords, ['iii', 'vi']) >= 0 || containsPattern(k, chords, ['IV', 'V', 'iii', 'vi']) >= 0, '부속 도미넌트나 iii–vi 하행을 찾습니다'), C('단3화음 비중 30% 이상', minorish >= 0.3, `${Math.round(minorish * 100)}%`)],
    몽환적인: [C('maj7·add9·sus 같은 색채 화음 40% 이상', colorful >= 0.4, `${Math.round(colorful * 100)}%`), C('V7→I 정격 해결을 피함', !analyzeProgression(chords, { key: k }).cadences.some((c) => c.type === 'authentic'), '분명한 해결은 꿈 같은 부유감을 깨기 쉽습니다')],
    '긴장감 있는': [C('도미넌트·감화음 30% 이상', domDim >= 0.3, `${Math.round(domDim * 100)}%`), C('조 밖의 화음 사용', nonDia.length > 0, nonDia.map((x) => x.roman).join(', ') || '없음'), C('토닉으로 완전히 닫지 않음', !endsT, `마지막 = ${top[top.length - 1].roman}`)],
    웅장한: [C('♭VI 또는 ♭VII(차용 장3화음)', core.some((x) => ['♭VI', '♭VII', 'VI', 'VII'].includes(x) && hasMajorThird(chords[core.indexOf(x)])), core.join(' ')), C('3화음 중심(두꺼운 텐션 최소)', ratio(chords.map((c) => qualityById(c.quality).family === 'triad' || c.quality === '5')) >= 0.6, '장엄한 사운드는 단순한 3화음·파워코드에서 나오는 경우가 많습니다'), C('토닉으로 끝남', endsT, top[top.length - 1].roman)],
    따뜻한: [C('maj7 화음 사용', chords.some((c) => c.quality.startsWith('maj') && c.quality !== 'maj'), chords.map((c) => chordSymbol(c)).join(' ')), C('IV→I(변격) 움직임 또는 IV 중심', containsPattern(k, chords, ['IV', 'I']) >= 0 || core.filter((x) => x === 'IV').length >= 2, core.join(' ')), C('장조', k.mode === 'major', keyName(k))],
    쓸쓸한: [C('단조 또는 vi로 시작', k.mode === 'minor' || core[0] === 'vi', `시작 ${core[0]}`), C('m7 화음 사용', chords.some((c) => c.quality === 'm7' || c.quality === 'm9'), ''), C('토닉으로 닫지 않음', !(core[core.length - 1] === (k.mode === 'major' ? 'I' : 'i')), `마지막 ${core[core.length - 1]}`)],
    신비로운: [C('크로매틱 미디언트·리디안 II·증화음 중 하나', has('chromatic-mediant') || core.includes('II') || chords.some((c) => triadKind(c) === 'aug'), nonDia.map((x) => `${x.roman}(${CATEGORY_KO[x.category]})`).join(', ') || '없음'), C('조 밖의 화음 2개 이상', nonDia.length >= 2, `${nonDia.length}개`)],
    희망찬: [C('장조', k.mode === 'major', keyName(k)), C('IV 또는 vi에서 출발', ['IV', 'vi'].includes(core[0]), `시작 ${core[0]}`), C('I로 도착(V–I 또는 ♭VI–♭VII–I)', core[core.length - 1] === 'I' && ['V', '♭VII', 'IV'].includes(core[core.length - 2] ?? ''), core.slice(-2).join('→'))],
    어두운: [C('단조', k.mode === 'minor', keyName(k)), C('iv·♭II·감화음 중 하나', core.some((x) => x === 'iv' || x === '♭II') || chords.some((c) => ['dim', 'dim7', 'm7b5'].includes(c.quality)), core.join(' ')), C('단3화음 비중 50% 이상', minorish >= 0.5, `${Math.round(minorish * 100)}%`)],
  };
  const checks = list[mood];
  return grade(checks, [`분위기 판정 기준은 이 앱이 정한 경향(${MOOD_HINT[mood]})이며, 통계적 정답이 아닙니다. 같은 분위기를 다른 방법으로 낼 수도 있습니다.`, ...nonDia.map((x) => `${x.roman}: ${CATEGORY_KO[x.category]} — ${x.reasons[0] ?? ''}`)]);
}

// ───────────────────────── 3. Progression Transformation
export const TRANSFORM_TASKS: { id: TransformId; ko: string; category?: Category[]; check?: (k: Key, orig: Chord[], ans: Chord[]) => Check }[] = [
  { id: 'secondary', ko: '부속 도미넌트를 하나 이상 넣으세요', category: ['secondary-dominant', 'extended-dominant'] },
  { id: 'borrowed', ko: '병행조에서 화음을 빌려 오세요', category: ['modal-interchange', 'subdominant-minor', 'backdoor'] },
  { id: 'tritoneSub', ko: '트라이톤 대리를 쓰세요', category: ['tritone-sub'] },
  { id: 'dimPassing', ko: '감화음 경과를 넣으세요', category: ['passing-diminished', 'common-tone-diminished', 'secondary-leading-tone'] },
  { id: 'sevenths', ko: '모든 화음을 7화음 이상으로 바꾸세요', check: (_k, _o, a) => ({ label: '모든 화음이 7화음 이상', ok: a.every(isSeventhPlus), detail: a.filter((c) => !isSeventhPlus(c)).map((c) => chordSymbol(c)).join(', ') || '모두 7화음 이상' }) },
];
export interface TransformTask { kind: 'transform'; key: Key; original: Chord[]; task: (typeof TRANSFORM_TASKS)[number]; prompt: string }
export function makeTransform(r: Rng): TransformTask {
  const k = mkKey(pick(r, ['C', 'G', 'F', 'D', 'Bb']));
  const original = pick(r, ['I vi IV V', 'I IV V I', 'IV V iii vi', 'I V vi IV', 'vi IV V I', 'I iii IV V']).split(' ').map((x) => chordFromRoman(k, x));
  const task = pick(r, TRANSFORM_TASKS);
  return { kind: 'transform', key: k, original, task, prompt: `${keyName(k)}: ${original.map((c) => chordSymbol(c)).join(' – ')} → ${task.ko}.` };
}
export function gradeTransform(t: TransformTask, ans: Chord[]): Grade {
  const ips = cats(t.key, ans);
  const checks: Check[] = [];
  if (t.task.category) {
    const found = ips.map((x, i) => ({ i, x: x.find((y) => t.task.category!.includes(y.category)) })).filter((y) => y.x);
    checks.push({ label: `${t.task.category.map((c) => CATEGORY_KO[c]).join('/')} 포함`, ok: found.length > 0, detail: found.length ? found.map((f) => `${f.i + 1}번째 ${chordSymbol(ans[f.i])} = ${f.x!.roman}: ${f.x!.reasons[0] ?? ''}`).join(' · ') : '해당 기법으로 해석되는 화음이 없습니다' });
  }
  if (t.task.check) checks.push(t.task.check(t.key, t.original, ans));
  checks.push({ label: '원래 진행의 처음과 끝 유지', ok: !!ans.length && romanCore(t.key, ans[0]) === romanCore(t.key, t.original[0]) && romanCore(t.key, ans[ans.length - 1]) === romanCore(t.key, t.original[t.original.length - 1]), detail: '변형은 원래 진행의 뼈대를 살리는 것이 목적입니다' });
  const model = applyTransform(t.task.id, t.key, t.original.map((c) => ({ chord: c, dur: 4 })));
  return grade(checks, [`엔진의 예시 답 하나: ${model.events.map((e) => chordSymbol(e.chord)).join(' – ')} (다른 답도 가능)`], [model.changes.join(' ')]);
}

// ───────────────────────── 4. Harmonic Analysis
export interface AnalysisTask { kind: 'analysis'; key: Key; chords: Chord[]; prompt: string }
export function makeAnalysis(r: Rng): AnalysisTask {
  const k = mkKey(pick(r, ['C', 'G', 'F', 'D', 'Eb', 'A']), r() < 0.3 ? 'minor' : 'major');
  const sets = k.mode === 'major' ? ['I V7/vi vi IV', 'I IV iv I', 'ii7 V7 Imaj7 V7/ii', 'I ♭VII IV I', 'IVmaj7 V7 iii7 vi7', 'I V7/V V7 I', 'I ♭VI ♭VII I'] : ['i iv V7 i', 'i VI III VII', 'iiø7 V7 i', 'i N6 V7 i', 'i VII VI V7'];
  const chords = pick(r, sets).split(' ').map((x) => chordFromRoman(k, x));
  return { kind: 'analysis', key: k, chords, prompt: `${keyName(k)}에서 각 화음의 로마 숫자를 적으세요.` };
}
export const normRoman = (s: string) => s.trim().replace(/\s+/g, '').replace(/b(?=[ivIV])/g, '♭').replace(/#(?=[ivIV])/g, '♯').replace(/m7b5|m7♭5/g, 'ø7').replace(/Δ/g, 'maj').replace(/dim/g, '°').replace(/o(?=7|$|\/)/g, '°').replace(/M7/g, 'maj7').replace(/[⁶₄₅⁴₃₂]/g, '').toLowerCase();
export function gradeAnalysis(t: AnalysisTask, answers: string[]): Grade {
  const checks = t.chords.map((c, i) => {
    const ips = interpret(t.key, c, { prev: t.chords[i - 1], next: t.chords[i + 1] });
    const accepted = [...new Set([...ips.map((x) => x.roman), romanNumeral(t.key, c, { figures: false })])];
    const a = answers[i] ?? '';
    const ok = !!a && accepted.some((x) => normRoman(x) === normRoman(a));
    return { label: `${i + 1}. ${chordSymbol(c)}`, ok, detail: `인정되는 답: ${accepted.join(' / ')}. ${ips[0].reasons[0] ?? ''}` };
  });
  return grade(checks, ['같은 화음을 여러 방식으로 읽을 수 있으면 모두 정답으로 인정합니다(예: E7 = V7/vi 또는 III7).']);
}

// ───────────────────────── 5. Chord Substitution
export interface SubstitutionTask { kind: 'substitution'; key: Key; chords: Chord[]; target: number; prompt: string }
export function makeSubstitution(r: Rng): SubstitutionTask {
  const k = mkKey(pick(r, ['C', 'G', 'F', 'D', 'Bb']));
  const chords = pick(r, ['I vi ii V7 I', 'Imaj7 IVmaj7 V7 Imaj7', 'I IV V7 I', 'I vi IV V7 I', 'ii7 V7 Imaj7 vi7']).split(' ').map((x) => chordFromRoman(k, x));
  const target = 1 + Math.floor(r() * (chords.length - 2));
  return { kind: 'substitution', key: k, chords, target, prompt: `${keyName(k)}: ${chords.map((c, i) => (i === target ? `[${chordSymbol(c)}]` : chordSymbol(c))).join(' – ')} 에서 [ ] 화음을 대리 화음으로 바꾸세요.` };
}
export function gradeSubstitution(t: SubstitutionTask, ans: Chord): Grade {
  const orig = t.chords[t.target];
  const newList = t.chords.map((c, i) => (i === t.target ? ans : c));
  const oF = fnOf(t.key, t.chords, t.target), nIps = interpret(t.key, ans, { prev: t.chords[t.target - 1], next: t.chords[t.target + 1] });
  const nF = nIps[0].functions;
  const same = chordSymbol(orig) === chordSymbol(ans);
  const fnOk = nF.some((f) => oF.includes(f));
  const special = nIps.find((x) => ['tritone-sub', 'secondary-dominant', 'modal-interchange', 'subdominant-minor', 'backdoor', 'related-ii', 'passing-diminished'].includes(x.category));
  const sug = suggestNext(t.key, t.chords[t.target - 1]).filter((s) => s.functions.some((f) => oF.includes(f))).slice(0, 8).map((s) => `${s.symbol} (${s.roman})`);
  const checks: Check[] = [
    { label: '원래 화음과 다른 화음', ok: !same, detail: same ? '같은 화음입니다' : `${chordSymbol(orig)} → ${chordSymbol(ans)}` },
    { label: '같은 기능 유지 또는 인정되는 대리 기법', ok: fnOk || !!special, detail: `원래 ${oF.map((f) => FN_KO[f]).join('/')} · 새 화음 ${nIps[0].roman} ${nF.map((f) => FN_KO[f]).join('/') || '(기능 불확실)'}${special ? ` · ${CATEGORY_KO[special.category]}: ${special.reasons[0] ?? ''}` : ''}` },
    { label: '다음 화음으로 자연스럽게 연결', ok: suggestNext(t.key, ans).some((s) => chordSymbol(s.chord) === chordSymbol(t.chords[t.target + 1])) || fnOk, detail: `다음 화음 ${chordSymbol(t.chords[t.target + 1])}` },
  ];
  void newList;
  return grade(checks, [], sug);
}

// ───────────────────────── 6. Section Composition
export interface SectionTask { kind: 'section'; key: Key; section: 'Aメロ(버스)' | 'Bメロ(프리코러스)' | 'サビ(후렴)'; chordsMin: number; requirements: string[]; prompt: string }
export function makeSection(r: Rng): SectionTask {
  const k = mkKey(pick(r, PICK_MAJOR.slice(0, 8)));
  const section = pick(r, ['Aメロ(버스)', 'Bメロ(프리코러스)', 'サビ(후렴)'] as const);
  const req = section === 'Aメロ(버스)' ? ['토닉으로 시작', '다이아토닉 화음 위주(조 밖 화음 1개 이하)', '토닉 외의 화음으로 끝나 다음으로 이어지게'] : section === 'Bメロ(프리코러스)' ? ['토닉이 아닌 화음(IV, ii, vi 등)으로 시작', '조 밖의 화음 1개 이상으로 긴장 쌓기', 'V(또는 도미넌트 계열)로 끝나는 반종지'] : ['IV 또는 I로 시작', '조 밖의 화음 1개 이상', '종지(정격·♭VI–♭VII–I·변격 중 하나)로 끝맺기'];
  return { kind: 'section', key: k, section, chordsMin: 6, requirements: req, prompt: `${keyName(k)}로 ${section}을(를) 화음 6~8개로 쓰세요.` };
}
export function gradeSection(t: SectionTask, chords: Chord[]): Grade {
  const k = t.key;
  if (chords.length < 4) return grade([{ label: '화음 수', ok: false, detail: '최소 4개 이상 필요' }]);
  const ips = cats(k, chords).map((x) => x[0]);
  const nonDia = ips.filter((x) => x.category !== 'diatonic');
  const core = chords.map((c) => romanCore(k, c));
  const an = analyzeProgression(chords, { key: k });
  const lastCad = an.cadences.find((c) => c.at === chords.length - 2);
  const C = (label: string, ok: boolean, detail: string): Check => ({ label, ok, detail });
  const checks: Check[] = [C('화음 6~8개', chords.length >= 6 && chords.length <= 8, `${chords.length}개`)];
  if (t.section === 'Aメロ(버스)') checks.push(C(t.requirements[0], core[0] === 'I', `시작 ${core[0]}`), C(t.requirements[1], nonDia.length <= 1, `조 밖 ${nonDia.length}개`), C(t.requirements[2], !ips[ips.length - 1].functions.includes('T') || core[core.length - 1] !== 'I', `끝 ${ips[ips.length - 1].roman}`));
  if (t.section === 'Bメロ(프리코러스)') checks.push(C(t.requirements[0], core[0] !== 'I', `시작 ${core[0]}`), C(t.requirements[1], nonDia.length >= 1, nonDia.map((x) => x.roman).join(', ') || '없음'), C(t.requirements[2], ips[ips.length - 1].functions.includes('D'), `끝 ${ips[ips.length - 1].roman}`));
  if (t.section === 'サビ(후렴)') checks.push(C(t.requirements[0], core[0] === 'IV' || core[0] === 'I', `시작 ${core[0]}`), C(t.requirements[1], nonDia.length >= 1, nonDia.map((x) => x.roman).join(', ') || '없음'), C(t.requirements[2], !!lastCad && ['authentic', 'plagal', 'backdoor', 'aeolian'].includes(lastCad.type), lastCad ? `${lastCad.ko}: ${lastCad.detail}` : '마지막 두 화음에서 종지를 찾지 못함'));
  return grade(checks, an.summary);
}

// ───────────────────────── 7. Genre Challenge
export const GENRE_CHALLENGES = [
  { id: 'jpop-sabi', ko: 'J-POP 후렴', key: 'major' as const, rules: ['IV에서 시작', 'IV–V–iii–vi(王道進行) 또는 vi–IV–V–I(小室進行) 흐름 포함', '부속 도미넌트 1개 이상', '7화음 비중 40% 이상'] },
  { id: 'anisong-climax', ko: '애니송 클라이맥스', key: 'major' as const, rules: ['♭VI–♭VII–I 포함', '부속 도미넌트 또는 차용화음 2개 이상', '토닉으로 끝남'] },
  { id: 'citypop', ko: '시티팝 루프', key: 'major' as const, rules: ['모든 화음 7화음 이상', 'ii–V 움직임 포함', '부속 도미넌트 또는 트라이톤 대리 포함'] },
  { id: 'jcore', ko: 'J-Core/리듬게임 단조 루프', key: 'minor' as const, rules: ['단조', 'i–VI–VII 또는 VI–VII–i 흐름 포함', '3화음 중심', '4~8화음의 반복 가능한 루프(첫 화음으로 돌아가기 쉬움)'] },
  { id: 'game-field', ko: '게임 필드 BGM', key: 'major' as const, rules: ['장조', '리디안 II 또는 믹솔리디안 ♭VII 사용', 'V7→I 정격종지 없이 순환'] },
];
export function gradeGenre(id: string, k: Key, chords: Chord[]): Grade {
  const g = GENRE_CHALLENGES.find((x) => x.id === id)!;
  const ips = cats(k, chords).map((x) => x[0]);
  const core = chords.map((c) => romanCore(k, c));
  const an = analyzeProgression(chords, { key: k });
  const C = (label: string, ok: boolean, detail: string): Check => ({ label, ok, detail });
  const nCat = (cs: Category[]) => ips.filter((x) => cs.includes(x.category)).length;
  let checks: Check[] = [];
  if (id === 'jpop-sabi') checks = [C(g.rules[0], core[0] === 'IV', `시작 ${core[0]}`), C(g.rules[1], containsPattern(k, chords, ['IV', 'V', 'iii', 'vi']) >= 0 || containsPattern(k, chords, ['vi', 'IV', 'V', 'I']) >= 0 || containsPattern(k, chords, ['IV', 'V', 'III', 'vi']) >= 0, core.join(' ')), C(g.rules[2], nCat(['secondary-dominant', 'extended-dominant']) >= 1, ''), C(g.rules[3], ratio(chords.map(isSeventhPlus)) >= 0.4, `${Math.round(ratio(chords.map(isSeventhPlus)) * 100)}%`)];
  if (id === 'anisong-climax') checks = [C(g.rules[0], containsPattern(k, chords, ['♭VI', '♭VII', 'I']) >= 0, core.join(' ')), C(g.rules[1], nCat(['secondary-dominant', 'modal-interchange', 'subdominant-minor', 'backdoor', 'extended-dominant']) >= 2, ''), C(g.rules[2], core[core.length - 1] === 'I', `끝 ${core[core.length - 1]}`)];
  if (id === 'citypop') checks = [C(g.rules[0], chords.every(isSeventhPlus), chords.filter((c) => !isSeventhPlus(c)).map((c) => chordSymbol(c)).join(', ') || '모두 7화음 이상'), C(g.rules[1], chords.some((c, i) => i > 0 && hasMinorThird(chords[i - 1]) && isDominantQuality(c.quality) && mod(pc(c.root) - pc(chords[i - 1].root), 12) === 5), '단화음 → 완전4도 위 도미넌트를 찾습니다'), C(g.rules[2], nCat(['secondary-dominant', 'tritone-sub', 'extended-dominant']) >= 1, '')];
  if (id === 'jcore') checks = [C(g.rules[0], k.mode === 'minor', keyName(k)), C(g.rules[1], containsPattern(k, chords, ['i', 'VI', 'VII']) >= 0 || containsPattern(k, chords, ['VI', 'VII', 'i']) >= 0 || containsPattern(k, chords, ['i', '♭VI', '♭VII']) >= 0, core.join(' ')), C(g.rules[2], ratio(chords.map((c) => qualityById(c.quality).family === 'triad' || c.quality === '5')) >= 0.6, ''), C(g.rules[3], chords.length >= 4 && chords.length <= 8, `${chords.length}개`)];
  if (id === 'game-field') checks = [C(g.rules[0], k.mode === 'major', keyName(k)), C(g.rules[1], core.includes('II') || core.includes('♭VII'), core.join(' ')), C(g.rules[2], !an.cadences.some((c) => c.type === 'authentic'), an.cadences.map((c) => c.ko).join(', ') || '종지 없음')];
  return grade(checks, ['장르 규칙은 이 앱이 정리한 대표적 경향을 연습 과제로 만든 것입니다. 실제 곡들의 통계에서 나온 기준이 아닙니다(코퍼스 DB 참고).']);
}

export const keyOptions = { major: PICK_MAJOR, minor: PICK_MINOR };
export const transformIds = TRANSFORMS.map((t) => t.id);
