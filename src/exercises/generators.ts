// 연습 문제 생성기. 모든 정답과 오답 보기는 이론 엔진이 계산한다(하드코딩된 답 없음).
import { type Note, noteName, parseNote, pc, mod, type Pitch, midiOf } from '../core/theory/pitch';
import { iv, transpose, ivNameKo, type Interval, between, transposePitch } from '../core/theory/interval';
import { scaleNotes, SCALES, DEGREE_NAMES_KO } from '../core/theory/scale';
import { type Key, key as mkKey, keyName, signature, relative, PICK_MAJOR, PICK_MINOR, keyScale } from '../core/theory/key';
import { type Chord, chordSymbol, chordTones, QUALITIES, parseChord, withInversion } from '../core/harmony/chord';
import { chordFromRoman, romanNumeral, interpret, FN_KO, CATEGORY_KO } from '../core/harmony/roman';
import { tensionsFor } from '../core/harmony/tension';
import { commonChords } from '../core/modulation/modulation';
import { detectCadences } from '../core/analysis/progression';
import { voice, midis } from '../core/voicing/voicing';
import { analyzeVoiceLeading } from '../core/voicing/voiceLeading';

export interface Question {
  prompt: string; options: string[]; answer: number; explanation: string;
  play?: { midis: number[][]; style?: 'block' | 'arpUp' | 'seq' }; staff?: { pitches: Pitch[]; top?: string }[]; keySig?: Key; hideSymbolUntilAnswered?: boolean;
}
export type ExerciseType =
  | 'interval-name' | 'interval-ear' | 'scale-degree' | 'key-signature' | 'relative-key' | 'chord-build' | 'chord-identify' | 'chord-quality-ear'
  | 'roman' | 'roman-to-chord' | 'function' | 'secondary' | 'borrowed' | 'tension' | 'cadence' | 'inversion' | 'pivot' | 'parallel-fifths' | 'progression-ear' | 'bass-ear' | 'tritone-sub' | 'neapolitan-aug6' | 'mode-identify' | 'degree-name';

export interface ExerciseSpec { type: ExerciseType; level?: 1 | 2 | 3 | 4; params?: Record<string, unknown> }

export type Rng = () => number;
export function mulberry(seed: number): Rng { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = <T,>(r: Rng, a: T[]) => a[Math.floor(r() * a.length)];
const shuffle = <T,>(r: Rng, a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** 정답 + 서로 다른 오답 3개로 보기를 만든다 */
function choices(r: Rng, correct: string, pool: string[], n = 4): { options: string[]; answer: number } {
  const wrong = shuffle(r, [...new Set(pool.filter((x) => x !== correct))]).slice(0, n - 1);
  const options = shuffle(r, [correct, ...wrong]);
  return { options, answer: options.indexOf(correct) };
}

const KEYS_EASY = ['C', 'G', 'F', 'D', 'Bb'];
const randKey = (r: Rng, level = 2, mode?: Key['mode']): Key => {
  const m = mode ?? (level >= 2 && r() < 0.35 ? 'minor' : 'major');
  const list = level <= 1 ? (m === 'major' ? KEYS_EASY : ['A', 'E', 'D']) : m === 'major' ? PICK_MAJOR : PICK_MINOR;
  return mkKey(pick(r, list), m);
};
const pt = (n: Note, oct = 4): Pitch => ({ ...n, octave: oct });

const IVS = ['m2', 'M2', 'm3', 'M3', 'P4', 'A4', 'd5', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'];
const IVS_EASY = ['M2', 'm3', 'M3', 'P4', 'P5', 'M6', 'P8'];

export function generate(spec: ExerciseSpec, r: Rng): Question {
  const L = spec.level ?? 2;
  switch (spec.type) {
    case 'interval-name': {
      const list = (spec.params?.intervals as string[]) ?? (L <= 1 ? IVS_EASY : IVS);
      const name = pick(r, list);
      const root = parseNote(pick(r, L <= 1 ? ['C', 'D', 'F', 'G'] : ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'F#', 'Ab']));
      const i = iv(name);
      const lo = pt(root, 4);
      const hi = transposePitch(lo, i);
      const correct = ivNameKo(i);
      return { prompt: `${noteName(root)}에서 위로 ${noteName(hi)}까지의 음정은?`, ...choices(r, correct, list.map((x) => ivNameKo(iv(x)))), explanation: `글자 수로 ${i.num}도, 반음 ${i.semis}개이므로 ${correct}.`, staff: [{ pitches: [lo, hi] }], play: { midis: [[midiOf(lo)], [midiOf(hi)]], style: 'seq' } };
    }
    case 'interval-ear': {
      const list = (spec.params?.intervals as string[]) ?? (L <= 1 ? ['M3', 'P5', 'P8', 'M2'] : L === 2 ? IVS_EASY : IVS.filter((x) => x !== 'd5'));
      const name = pick(r, list);
      const base = 55 + Math.floor(r() * 12);
      const i = iv(name);
      const harmonic = r() < 0.4;
      const correct = ivNameKo(i);
      return { prompt: `들리는 음정은? (${harmonic ? '동시에' : '차례로'})`, ...choices(r, correct, list.map((x) => ivNameKo(iv(x)))), explanation: `반음 ${i.semis}개: ${correct}.`, play: { midis: harmonic ? [[base, base + i.semis]] : [[base], [base + i.semis]], style: harmonic ? 'block' : 'seq' }, hideSymbolUntilAnswered: true };
    }
    case 'scale-degree': {
      const ids = (spec.params?.scales as string[]) ?? (L <= 1 ? ['major'] : ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor']);
      const sid = pick(r, ids);
      const tonic = parseNote(pick(r, L <= 1 ? ['C', 'G', 'F', 'D'] : ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab', 'F#', 'B', 'C#']));
      const notes = scaleNotes(tonic, sid);
      const d = Math.floor(r() * notes.length);
      const correct = noteName(notes[d]);
      const pool = [noteName({ ...notes[d], acc: notes[d].acc + 1 }), noteName({ ...notes[d], acc: notes[d].acc - 1 }), ...notes.map((n) => noteName(n))];
      const s = SCALES.find((x) => x.id === sid)!;
      return { prompt: `${noteName(tonic)} ${s.ko}의 ${d + 1}번째 음은?`, ...choices(r, correct, pool), explanation: `${noteName(tonic)} ${s.ko}: ${notes.map((n) => noteName(n)).join(' ')}`, play: { midis: notes.map((n) => [midiOf(pt(n, n.letter < tonic.letter ? 5 : 4))]), style: 'seq' } };
    }
    case 'degree-name': {
      const d = Math.floor(r() * 7);
      const k = randKey(r, 1, 'major');
      const n = keyScale(k)[d];
      return { prompt: `${keyName(k)}에서 ${noteName(n)}의 음계 도수 이름은?`, ...choices(r, DEGREE_NAMES_KO[d], DEGREE_NAMES_KO), explanation: `${noteName(n)}은 ${d + 1}음 = ${DEGREE_NAMES_KO[d]}.` };
    }
    case 'key-signature': {
      const k = randKey(r, L);
      const n = signature(k);
      const label = (x: number) => (x === 0 ? '조표 없음' : x > 0 ? `♯ ${x}개` : `♭ ${-x}개`);
      const correct = label(n);
      const pool = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7].filter((x) => Math.abs(x - n) <= 3).map(label);
      return { prompt: `${keyName(k)}의 조표는?`, ...choices(r, correct, pool), explanation: `5도권에서 ${keyName(k)}${k.mode === 'minor' ? `(관계 장조 ${keyName(relative(k))})` : ''}의 위치: ${correct}.` };
    }
    case 'relative-key': {
      const k = randKey(r, L, r() < 0.5 ? 'major' : 'minor');
      const rel = relative(k);
      const correct = keyName(rel);
      const pool = [rel.tonic, transpose(k.tonic, iv('M3')), transpose(k.tonic, iv('P5')), transpose(k.tonic, iv('m3'))].map((t) => keyName({ tonic: t, mode: rel.mode }));
      return { prompt: `${keyName(k)}의 관계조는?`, ...choices(r, correct, pool), explanation: `관계조는 조표가 같은 조. 장조 으뜸음에서 단3도 아래가 관계 단조의 으뜸음이다.` };
    }
    case 'chord-build':
    case 'chord-identify': {
      const qs = (spec.params?.qualities as string[]) ?? (L <= 1 ? ['maj', 'min'] : L === 2 ? ['maj', 'min', 'dim', 'aug'] : L === 3 ? ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7'] : ['maj9', 'm9', '9', '13', '7b9', '7s11', 'add9', 'sus4', '6']);
      const root = parseNote(pick(r, L <= 1 ? ['C', 'F', 'G', 'D', 'A'] : ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'Ab', 'F#', 'Db']));
      const c: Chord = { root, quality: pick(r, qs), alts: [] };
      const sym = chordSymbol(c);
      const tones = chordTones(c).map((n) => noteName(n)).join(' ');
      const v = voice(c, { style: 'close', center: 64 });
      if (spec.type === 'chord-build') {
        const pool = qs.map((q) => chordTones({ root, quality: q, alts: [] }).map((n) => noteName(n)).join(' '));
        pool.push(chordTones({ root: { ...root, acc: root.acc + 1 }, quality: c.quality, alts: [] }).map((n) => noteName(n)).join(' '));
        return { prompt: `${sym}의 구성음은?`, ...choices(r, tones, pool), explanation: `${QUALITIES.find((q) => q.id === c.quality)!.ko}: ${QUALITIES.find((q) => q.id === c.quality)!.intervals.map((x) => ivNameKo(iv(x))).join(', ')} → ${tones}`, play: { midis: [midis(v)] } };
      }
      const pool = qs.map((q) => chordSymbol({ root, quality: q, alts: [] }));
      return { prompt: `오선보의 화음 이름은?`, ...choices(r, sym, pool), explanation: `구성음 ${tones} = ${sym}`, staff: [{ pitches: v }], play: { midis: [midis(v)] } };
    }
    case 'chord-quality-ear': {
      const qs = (spec.params?.qualities as string[]) ?? (L <= 1 ? ['maj', 'min'] : L === 2 ? ['maj', 'min', 'dim', 'aug'] : L === 3 ? ['maj7', 'm7', '7', 'm7b5', 'dim7'] : ['maj9', 'm9', '9', '7b9', '13', 'sus4', 'add9', 'mMaj7']);
      const q = pick(r, qs);
      const root = parseNote(pick(r, ['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb']));
      const c: Chord = { root, quality: q, alts: [] };
      const v = voice(c, { style: L >= 3 ? 'piano' : 'close', center: 60 + Math.floor(r() * 6) });
      const name = (id: string) => QUALITIES.find((x) => x.id === id)!.ko;
      return { prompt: '들리는 화음의 종류는?', ...choices(r, name(q), qs.map(name)), explanation: `${chordSymbol(c)} (${name(q)}). ${QUALITIES.find((x) => x.id === q)!.character}`, play: { midis: [midis(v)] }, hideSymbolUntilAnswered: true };
    }
    case 'roman':
    case 'roman-to-chord':
    case 'function': {
      const k = randKey(r, L, spec.params?.mode as Key['mode'] | undefined);
      const romans = k.mode === 'major'
        ? (L <= 2 ? ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'] : ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7'])
        : (L <= 2 ? ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'VII'] : ['i7', 'iiø7', 'IIImaj7', 'iv7', 'V7', 'VImaj7', 'vii°7']);
      const rn = pick(r, romans);
      const c = chordFromRoman(k, rn);
      const sym = chordSymbol(c);
      const v = voice(c, { style: 'close', center: 64 });
      if (spec.type === 'roman') {
        return { prompt: `${keyName(k)}에서 ${sym}의 로마 숫자는?`, ...choices(r, romanNumeral(k, c), romans), explanation: `${noteName(c.root)}은(는) ${keyName(k)}의 ${romans.indexOf(rn) + 1}음. 품질에 따라 대/소문자와 기호를 붙인다.`, play: { midis: [midis(v)] }, keySig: k };
      }
      if (spec.type === 'roman-to-chord') {
        const pool = romans.map((x) => chordSymbol(chordFromRoman(k, x)));
        return { prompt: `${keyName(k)}에서 ${rn}는?`, ...choices(r, sym, pool), explanation: `${keyName(k)}의 ${rn} = ${sym} (${chordTones(c).map((n) => noteName(n)).join(' ')})`, play: { midis: [midis(v)] }, keySig: k };
      }
      const ip = interpret(k, c)[0];
      const correct = ip.functions.map((f) => FN_KO[f]).join('/');
      return { prompt: `${keyName(k)}에서 ${sym}(${rn})의 화성 기능은?`, ...choices(r, correct, ['토닉', '서브도미넌트', '도미넌트', '서브도미넌트/토닉']), explanation: ip.reasons.join(' '), play: { midis: [midis(v)] } };
    }
    case 'secondary': {
      const k = randKey(r, L, 'major');
      const targets = ['ii', 'iii', 'IV', 'V', 'vi'];
      const t = pick(r, targets);
      const c = chordFromRoman(k, `V7/${t}`);
      const pool = targets.map((x) => chordSymbol(chordFromRoman(k, `V7/${x}`)));
      pool.push(chordSymbol(chordFromRoman(k, 'V7')));
      return { prompt: `${keyName(k)}에서 V7/${t}은(는)? (대상 화음 ${chordSymbol(chordFromRoman(k, t))})`, ...choices(r, chordSymbol(c), pool), explanation: `${chordSymbol(chordFromRoman(k, t))}의 완전5도 위에 도미넌트 7화음을 쌓는다: ${chordSymbol(c)} (${chordTones(c).map((n) => noteName(n)).join(' ')}). 3음 ${noteName(chordTones(c)[1])}이(가) 대상의 이끎음이다.`, play: { midis: [midis(voice(c, { style: 'piano' })), midis(voice(chordFromRoman(k, t), { style: 'piano' }))], style: 'seq' } };
    }
    case 'borrowed': {
      const k = randKey(r, L, 'major');
      const borrowed = ['iv', '♭VI', '♭VII', '♭III', 'iiø7', 'iv7', '♭VImaj7'];
      const dia = ['ii', 'IV', 'vi', 'iii', 'V', 'I', 'ii7', 'IVmaj7'];
      const b = pick(r, borrowed);
      const c = chordFromRoman(k, b);
      const wrong = shuffle(r, dia).slice(0, 3).map((x) => chordSymbol(chordFromRoman(k, x)));
      const correct = chordSymbol(c);
      const options = shuffle(r, [correct, ...wrong]);
      return { prompt: `${keyName(k)}에서 병행 단조(같은 으뜸음 단조)에서 빌려 온 화음은?`, options, answer: options.indexOf(correct), explanation: `${correct} = ${b}. ${interpret(k, c)[0].reasons[0]}` };
    }
    case 'tension': {
      const c = parseChord(pick(r, ['Cmaj7', 'Dm7', 'G7', 'Fmaj7', 'Am7', 'Em7', 'Bm7b5', 'E7', 'Bbmaj7']));
      const ts = tensionsFor(c).filter((t) => t.status === 'available' || t.status === 'avoid');
      const t = pick(r, ts);
      const correct = t.status === 'available' ? '사용 가능한 텐션' : '어보이드 노트';
      return { prompt: `${chordSymbol(c)} 위의 ${t.label}(${noteName(t.note)})은?`, options: ['사용 가능한 텐션', '어보이드 노트'], answer: correct === '사용 가능한 텐션' ? 0 : 1, explanation: t.reason };
    }
    case 'cadence': {
      const k = randKey(r, L, 'major');
      const types: [string, string[]][] = [['정격종지(V→I)', ['IV', 'V', 'I']], ['변격종지(IV→I)', ['V', 'IV', 'I']], ['반종지(…→V)', ['I', 'IV', 'V']], ['위종지(V→vi)', ['IV', 'V', 'vi']], ['♭VII→I 종지', ['IV', '♭VII', 'I']]];
      const [name, rns] = pick(r, types);
      const cs = rns.map((x) => chordFromRoman(k, x));
      const det = detectCadences(k, cs);
      const vs = cs.map((c) => midis(voice(c, { style: 'piano' })));
      return { prompt: `다음 진행의 끝은 어떤 종지인가? ${spec.params?.ear ? '(듣고 고르기)' : cs.map((c) => chordSymbol(c)).join(' – ')}`, ...choices(r, name, types.map((t) => t[0])), explanation: det.length ? det[det.length - 1].detail : '', play: { midis: vs, style: 'seq' }, hideSymbolUntilAnswered: !!spec.params?.ear };
    }
    case 'inversion': {
      const base = parseChord(pick(r, ['C', 'G', 'F', 'Dm', 'Am', 'G7', 'Dm7', 'Cmaj7', 'Bb', 'E7']));
      const n = base.quality === 'maj' || base.quality === 'min' ? 3 : 4;
      const inv = Math.floor(r() * n);
      const c = withInversion(base, inv);
      const k = mkKey('C');
      const names = n === 3 ? ['기본위치', '1전위(⁶)', '2전위(⁶₄)'] : ['기본위치', '1전위(⁶₅)', '2전위(⁴₃)', '3전위(⁴₂)'];
      return { prompt: `${chordSymbol(c)}는 몇 전위인가?`, ...choices(r, names[inv], names), explanation: `베이스가 ${noteName(c.bass ?? c.root)}이므로 ${names[inv]}. 로마 숫자로는 ${romanNumeral(k, c)} (C장조 기준).`, staff: [{ pitches: voice(c, { style: 'close', center: 60 }) }] };
    }
    case 'pivot': {
      const a = randKey(r, 2, 'major');
      const b = pick(r, [mkKey(noteName(transpose(a.tonic, iv('P5'))), 'major'), relative(a), mkKey(noteName(transpose(a.tonic, iv('P4'))), 'major')]);
      const cc = commonChords(a, b);
      const correct = cc[0];
      const non = ['I', 'ii', 'iii', 'IV', 'V', 'vi'].map((x) => chordFromRoman(a, x)).filter((c) => !cc.some((y) => y.symbol === chordSymbol(c)));
      const pool = non.map((c) => chordSymbol(c));
      if (!pool.length) pool.push(chordSymbol(chordFromRoman(a, '♭VI')), chordSymbol(chordFromRoman(a, 'V7/V')));
      return { prompt: `${keyName(a)} → ${keyName(b)} 전조에서 두 조의 공통화음(피벗 후보)은?`, ...choices(r, correct.symbol, [...pool, chordSymbol(chordFromRoman(a, '♭III'))]), explanation: `${correct.symbol}: ${keyName(a)}에서 ${correct.romanFrom}, ${keyName(b)}에서 ${correct.romanTo}. ${correct.reasons[0] ?? ''}` };
    }
    case 'parallel-fifths': {
      const pairs: [string, string][] = [['C3 G3 E4 C5', 'D3 A3 F4 D5'], ['C3 G3 E4 C5', 'F3 A3 F4 C5'], ['G2 D3 B3 G4', 'C3 E3 C4 G4'], ['C3 E3 G3 C4', 'D3 F3 A3 D4'], ['A2 E3 C4 A4', 'D3 F3 D4 A4'], ['F2 C3 A3 F4', 'G2 D3 B3 G4']];
      const [a, b] = pick(r, pairs);
      const pa = a.split(' ').map((s) => ({ ...parseNote(s.slice(0, -1)), octave: Number(s.slice(-1)) }));
      const pb = b.split(' ').map((s) => ({ ...parseNote(s.slice(0, -1)), octave: Number(s.slice(-1)) }));
      const rep = analyzeVoiceLeading(pa, pb);
      const has = rep.issues.some((x) => x.kind === 'parallel-fifth' || x.kind === 'parallel-octave');
      return { prompt: '두 화음 사이에 병행 5도나 병행 8도가 있는가?', options: ['있다', '없다'], answer: has ? 0 : 1, explanation: has ? rep.issues.filter((x) => x.kind.startsWith('parallel')).map((x) => x.detail).join(' ') : '모든 성부 쌍을 확인했지만 완전5도·옥타브가 같은 방향으로 이어지지 않는다.', staff: [{ pitches: pa }, { pitches: pb }], play: { midis: [pa.map(midiOf), pb.map(midiOf)], style: 'seq' } };
    }
    case 'progression-ear': {
      const sets = (spec.params?.progressions as string[]) ?? (L <= 1 ? ['I IV V I', 'I V vi IV', 'I vi IV V', 'vi IV I V'] : L === 2 ? ['I V vi IV', 'vi IV I V', 'I vi ii V', 'IV V iii vi', 'I IV vi V', 'ii V I vi'] : L === 3 ? ['I V7/vi vi IV', 'I V7/V V I', 'I iv I V', 'I ♭VII IV I', 'I ♭VI ♭VII I', 'ii7 V7 Imaj7 vi7'] : ['IVmaj7 V7 iii7 vi7', 'Imaj7 V7/vi vi7 V7/IV', 'IVmaj7 V7/vi vi7 I7', 'I ♭II7 I', 'ii7 ♭II7 Imaj7', 'vi IV ♭VII V']);
      const k = mkKey(pick(r, ['C', 'D', 'F', 'G', 'Eb', 'A']));
      const prog = pick(r, sets);
      const cs = prog.split(' ').map((x) => chordFromRoman(k, x));
      const vs = cs.map((c, i) => midis(voice(c, { style: 'piano', center: 62 + (i % 2) })));
      return { prompt: `${keyName(k)}의 진행을 듣고 로마 숫자를 고르세요.`, ...choices(r, prog.replace(/ /g, '–'), sets.map((s) => s.replace(/ /g, '–'))), explanation: `${prog.replace(/ /g, '–')} = ${cs.map((c) => chordSymbol(c)).join(' – ')}`, play: { midis: vs, style: 'seq' }, hideSymbolUntilAnswered: true };
    }
    case 'bass-ear': {
      const k = mkKey(pick(r, ['C', 'G', 'F', 'D']));
      const lines = L <= 2 ? ['1 4 5 1', '1 6 4 5', '1 5 6 4', '1 7 6 5'] : ['1 7 6 5', '1 ♭7 6 ♭6', '4 5 3 6', '1 3 4 ♯4'];
      const line = pick(r, lines);
      const notes = line.split(' ').map((d) => { const deg = Number(d.replace(/[♭♯]/, '')); const n = keyScale(k)[deg - 1]; const a = d.startsWith('♭') ? -1 : d.startsWith('♯') ? 1 : 0; return midiOf({ ...n, acc: n.acc + a, octave: 2 }) + (deg >= 6 ? 0 : 12); });
      return { prompt: `${keyName(k)}에서 베이스라인(음계 도수)을 고르세요.`, ...choices(r, line, lines), explanation: `베이스 도수 ${line}`, play: { midis: notes.map((m) => [m]), style: 'seq' }, hideSymbolUntilAnswered: true };
    }
    case 'tritone-sub': {
      const k = mkKey(pick(r, ['C', 'F', 'G', 'Bb', 'Eb', 'D']));
      const t = pick(r, ['I', 'IV', 'ii', 'vi', 'V']);
      const target = chordFromRoman(k, t);
      const sub: Chord = { root: transpose(target.root, iv('m2')), quality: '7', alts: [] };
      const dom: Chord = { root: transpose(target.root, iv('P5')), quality: '7', alts: [] };
      const pool = [chordSymbol(dom), chordSymbol({ root: transpose(target.root, iv('M2')), quality: '7', alts: [] }), chordSymbol({ root: transpose(target.root, iv('m2'), -1), quality: '7', alts: [] }), chordSymbol(sub)];
      return { prompt: `${keyName(k)}에서 ${chordSymbol(target)}(${t})로 가는 ${chordSymbol(dom)}의 트라이톤 대리 화음은?`, ...choices(r, chordSymbol(sub), pool), explanation: `${chordSymbol(dom)}과 ${chordSymbol(sub)}는 3음과 7음(${noteName(chordTones(dom)[1])}, ${noteName(chordTones(dom)[3])})을 이명동음으로 공유하고, 근음이 반음 내려 ${noteName(target.root)}로 간다.` };
    }
    case 'neapolitan-aug6': {
      const k = mkKey(pick(r, ['A', 'C', 'E', 'D', 'G']), 'minor');
      const which = pick(r, ['N6', 'It+6', 'Fr+6', 'Ger+6']);
      const c = chordFromRoman(k, which);
      const tones = chordTones(c).map((n) => noteName(n));
      const ip = interpret(k, c, { next: chordFromRoman(k, 'V') });
      const cat = ip.find((x) => x.category === 'neapolitan' || x.category === 'augmented-sixth') ?? ip[0];
      return { prompt: `${keyName(k)}에서 구성음 ${tones.join(' ')}(다음 화음 V)인 화음은?`, ...choices(r, which, ['N6', 'It+6', 'Fr+6', 'Ger+6', 'V7/V']), explanation: `${CATEGORY_KO[cat.category]}: ${cat.reasons.join(' ')}` };
    }
    case 'mode-identify': {
      const modes = ['dorian', 'phrygian', 'lydian', 'mixolydian', 'naturalMinor', 'major'];
      const m = pick(r, modes);
      const tonic = parseNote(pick(r, ['C', 'D', 'G', 'A']));
      const notes = scaleNotes(tonic, m);
      const ko = (id: string) => SCALES.find((s) => s.id === id)!.ko;
      return { prompt: `음계 ${notes.map((n) => noteName(n)).join(' ')}의 선법은?`, ...choices(r, ko(m), modes.map(ko)), explanation: `${noteName(tonic)}에서 시작하는 ${ko(m)}. 장음계와 비교해 바뀐 음: ${notes.map((n, i) => { const majN = scaleNotes(tonic, 'major')[i]; return pc(n) !== pc(majN) ? `${i + 1}음` : ''; }).filter(Boolean).join(', ') || '없음'}`, play: { midis: notes.map((n, i) => [midiOf(pt(n, 4)) + (n.letter < tonic.letter || (i > 0 && mod(n.letter - tonic.letter, 7) === 0) ? 12 : 0)]), style: 'seq' } };
    }
  }
}

export const describeInterval = (a: Note, b: Note): Interval => between(a, b);
