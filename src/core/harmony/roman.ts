// 로마 숫자 표기와 문맥을 고려한 화성 해석.
// 원칙: 하나의 화음에 여러 해석을 돌려준다. 앞뒤 화음으로 확인된 해석만 high.
import { type Note, pc, mod, sameNote, noteName } from '../theory/pitch';
import { iv, transpose, between } from '../theory/interval';
import { type Key, keyScale, diatonicPcs } from '../theory/key';
import { scaleNotes } from '../theory/scale';
import {
  type Chord, chordTones, chordPcs, qualityById, inversionOf, isDominantQuality, triadKind, chordIntervals, parseChord, hasMinorSeventh,
} from './chord';

export type Fn = 'T' | 'SD' | 'D';
export type Category =
  | 'diatonic' | 'secondary-dominant' | 'secondary-leading-tone' | 'extended-dominant' | 'modal-interchange' | 'neapolitan'
  | 'augmented-sixth' | 'tritone-sub' | 'backdoor' | 'passing-diminished' | 'common-tone-diminished' | 'chromatic-mediant'
  | 'related-ii' | 'subdominant-minor' | 'chromatic' | 'pedal';
export type Confidence = 'high' | 'medium' | 'low';

export interface Interpretation {
  roman: string;
  functions: Fn[];
  category: Category;
  source?: string;
  confidence: Confidence;
  reasons: string[];
}

export const CATEGORY_KO: Record<Category, string> = {
  diatonic: '다이아토닉', 'secondary-dominant': '세컨더리 도미넌트', 'secondary-leading-tone': '세컨더리 리딩톤', 'extended-dominant': '연속(확장) 도미넌트',
  'modal-interchange': '모달 인터체인지(차용화음)', neapolitan: '나폴리 화음', 'augmented-sixth': '증6화음', 'tritone-sub': '트라이톤 대리',
  backdoor: '백도어 도미넌트', 'passing-diminished': '경과 감화음', 'common-tone-diminished': '공통음 감7화음', 'chromatic-mediant': '크로매틱 미디언트',
  'related-ii': '관련 II', 'subdominant-minor': '서브도미넌트 마이너', chromatic: '반음계적(해석 불확실)', pedal: '페달 포인트',
};
export const FN_KO: Record<Fn, string> = { T: '토닉', SD: '서브도미넌트', D: '도미넌트' };

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

// ---------- 도수와 로마 숫자 ----------

/** 조 안에서 근음의 도수(1..7)와 변화(반음, 장조는 장음계 기준, 단조는 자연단음계 기준). */
export function degreeOf(k: Key, n: Note): { deg: number; alt: number } {
  const scale = keyScale(k);
  const deg = mod(n.letter - k.tonic.letter, 7) + 1;
  let alt = mod(pc(n) - pc(scale[deg - 1]), 12);
  if (alt > 6) alt -= 12;
  // 철자가 조와 어긋나 겹변화(♭♭, ♯♯)가 생기면(예: G♯단조의 A♭m) 이웃 도수로 이명동음 해석한다
  if (Math.abs(alt) >= 2) {
    for (const d of [deg - 1, deg + 1]) {
      const dd = mod(d - 1, 7) + 1;
      let a = mod(pc(n) - pc(scale[dd - 1]), 12);
      if (a > 6) a -= 12;
      if (Math.abs(a) <= 1) return { deg: dd, alt: a };
    }
  }
  return { deg, alt };
}

const altSign = (a: number) => (a > 0 ? '♯'.repeat(a) : a < 0 ? '♭'.repeat(-a) : '');

function figure(c: Chord): string {
  const inv = inversionOf(c);
  const q = qualityById(c.quality);
  const seventh = q.family === 'seventh' || chordIntervals(c).some((i) => i.num === 7);
  if (inv <= 0) return '';
  if (q.family === 'triad' || q.family === 'sus' || q.family === 'power') return inv === 1 ? '6' : inv === 2 ? '64' : '';
  if (seventh && ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7', 'augMaj7', 'aug7'].includes(q.id)) return inv === 1 ? '65' : inv === 2 ? '43' : inv === 3 ? '42' : '';
  return '';
}

const FIG_DISPLAY: Record<string, string> = { '6': '⁶', '64': '⁶₄', '65': '⁶₅', '43': '⁴₃', '42': '⁴₂' };

/** 화음 하나를 조 안의 로마 숫자로 적는다(해석 없이 표기만). */
export function romanNumeral(k: Key, c: Chord, opts: { figures?: boolean } = { figures: true }): string {
  const { deg, alt } = degreeOf(k, c.root);
  const q = qualityById(c.quality);
  let base = NUMERALS[deg - 1];
  if (q.romanCase === 'lower') base = base.toLowerCase();
  let accidental = altSign(alt);
  // 단조에서 이끎음 위 화음(vii°, viiø7, vii°7)과 V는 관습상 ♯ 없이 쓴다
  if (k.mode === 'minor' && deg === 7 && alt === 1 && ['dim', 'dim7', 'm7b5'].includes(q.id)) accidental = '';
  if (k.mode === 'minor' && deg === 6 && alt === 1) accidental = '♯';
  let suffix = q.romanSuffix;
  const fig = opts.figures === false ? '' : figure(c);
  // 7화음 전위는 숫자 표기에 7이 포함되므로 suffix의 '7'을 뺀다
  if (fig && fig !== '6' && fig !== '64') suffix = suffix.replace(/7$/, '').replace('maj', 'maj');
  const alts = c.alts.length ? `(${c.alts.map((a) => a.replace('b', '♭').replace('#', '♯')).join(',')})` : '';
  let slash = '';
  if (c.bass && inversionOf(c) < 0) slash = '/' + degreeLabelInKey(k, c.bass);
  return accidental + base + suffix + (fig ? FIG_DISPLAY[fig] ?? fig : '') + alts + slash;
}

/** 조 안에서 음 하나의 도수 표기 (예: ♭6, ♯4) */
export function degreeLabelInKey(k: Key, n: Note): string {
  const { deg, alt } = degreeOf(k, n);
  return altSign(alt) + deg;
}

/** 로마 숫자 문자열을 화음으로 바꾼다. 예: "V7/V", "♭VI", "viiø7", "ii7", "N6", "It+6", "subV7/ii", "IV/1"(I 베이스) */
export function chordFromRoman(k: Key, input: string): Chord {
  const s = input.trim().replace(/(^|\/)b(?=[ivIV])/g, '$1♭').replace(/(^|\/)#(?=[ivIV])/g, '$1♯');
  // 증6화음
  const aug6 = /^(It|Fr|Ger)\+?6$/.exec(s);
  if (aug6) return augmentedSixth(k, aug6[1] as 'It' | 'Fr' | 'Ger');
  if (/^N6?$/.test(s)) {
    const root = transpose(k.tonic, iv('m2'));
    const c: Chord = { root, quality: 'maj', alts: [] };
    if (s === 'N6') c.bass = transpose(root, iv('M3'));
    return c;
  }
  const sub = /^sub(V7?)\/(.+)$/.exec(s);
  if (sub) {
    const target = chordFromRoman(k, sub[2]);
    return { root: transpose(target.root, iv('m2')), quality: '7', alts: [] };
  }
  const parts = s.split('/');
  if (parts.length === 2 && /^[♭♯]?[1-7]$/.test(parts[1])) {
    const c = chordFromRoman(k, parts[0]);
    const deg = Number(parts[1].replace(/[♭♯]/, ''));
    const alt = parts[1].startsWith('♭') ? -1 : parts[1].startsWith('♯') ? 1 : 0;
    const n = keyScale(k)[deg - 1];
    c.bass = { letter: n.letter, acc: n.acc + alt };
    return c;
  }
  if (parts.length >= 2) {
    // 부속: V7/V, vii°7/ii, V/V/V
    const targetRoman = parts.slice(1).join('/');
    const target = chordFromRoman(k, targetRoman);
    const tonicization: Key = { tonic: target.root, mode: triadKind(target) === 'min' || triadKind(target) === 'dim' ? 'minor' : 'major' };
    return chordFromRoman(tonicization, parts[0]);
  }
  const m = /^([♭♯]*)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(s);
  if (!m) throw new Error(`로마 숫자를 읽을 수 없습니다: ${input}`);
  const acc = [...m[1]].reduce((a, ch) => a + (ch === '♯' ? 1 : -1), 0);
  const upper = m[2] === m[2].toUpperCase();
  const deg = NUMERALS.indexOf(m[2].toUpperCase()) + 1;
  let rest = m[3];
  const scale = keyScale(k);
  let root = { ...scale[deg - 1] };
  // 단조의 vii°류는 이끎음 위
  if (k.mode === 'minor' && deg === 7 && !upper && acc === 0 && /^(°|ø|o)/.test(rest)) root = transpose(root, iv('A1'));
  root = { letter: root.letter, acc: root.acc + acc };
  // 숫자 전위 표기
  let inv = 0;
  const figM = /(⁶₄|⁶₅|⁴₃|⁴₂|64|65|43|42|6)$/.exec(rest);
  if (figM && !/add6$|6\/9$/.test(rest)) {
    const f = figM[1].replace('⁶₄', '64').replace('⁶₅', '65').replace('⁴₃', '43').replace('⁴₂', '42');
    rest = rest.slice(0, rest.length - figM[1].length);
    inv = f === '6' ? 1 : f === '64' ? 2 : f === '65' ? 1 : f === '43' ? 2 : 3;
    if (f === '65' || f === '43' || f === '42') {
      if (!/7/.test(rest)) rest += rest.endsWith('°') ? '7' : rest.endsWith('ø') ? '7' : '7';
    }
  }
  let quality: string;
  const r = rest;
  const table: [RegExp, string, string][] = [
    [/^°7$|^o7$/, 'dim7', 'dim7'], [/^ø7?$/, 'm7b5', 'm7b5'], [/^°$|^o$/, 'dim', 'dim'], [/^\+7$/, 'aug7', 'aug7'], [/^\+maj7$/, 'augMaj7', 'augMaj7'], [/^\+$/, 'aug', 'aug'],
    [/^maj7$|^M7$|^Δ7?$/, 'maj7', 'mMaj7'], [/^\(maj7\)$/, 'mMaj7', 'mMaj7'], [/^7$/, '7', 'm7'], [/^9$/, '9', 'm9'], [/^11$/, '11', 'm11'], [/^13$/, '13', 'm13'],
    [/^maj9$/, 'maj9', 'maj9'], [/^maj13$/, 'maj13', 'maj13'], [/^add9$/, 'add9', 'madd9'], [/^add6$/, '6', 'm6'], [/^6\/9$/, '69', 'm69'], [/^sus4$/, 'sus4', 'sus4'], [/^sus2$/, 'sus2', 'sus2'],
    [/^7sus4$/, '7sus4', '7sus4'], [/^9sus4$/, '9sus4', '9sus4'], [/^7alt$/, '7alt', '7alt'], [/^7\(♭9\)$|^7b9$/, '7b9', '7b9'], [/^7\(♯11\)$/, '7s11', '7s11'], [/^maj7\(♯11\)$/, 'maj7s11', 'maj7s11'], [/^5$/, '5', '5'], [/^$/, 'maj', 'min'],
  ];
  const hit = table.find(([re]) => re.test(r));
  if (!hit) throw new Error(`로마 숫자의 화음 표기를 읽을 수 없습니다: ${input}`);
  quality = upper ? hit[1] : hit[2];
  if (!upper && (hit[1] === 'dim' || hit[1] === 'dim7' || hit[1] === 'm7b5')) quality = hit[1];
  if (!upper && hit[1] === 'maj7' && r !== '(maj7)') quality = 'mMaj7';
  if (upper && hit[1] === 'maj' && r === '') quality = 'maj';
  const c: Chord = { root, quality, alts: [] };
  if (inv) {
    const tones = chordIntervals(c);
    const want = inv === 1 ? 3 : inv === 2 ? 5 : 7;
    const t = tones.find((i) => ((i.num - 1) % 7) + 1 === want);
    if (t) c.bass = transpose(root, t);
  }
  return c;
}

export function augmentedSixth(k: Key, kind: 'It' | 'Fr' | 'Ger'): Chord {
  // ♭6 베이스 + 1 + ♯4 (+2 Fr, +♭3 Ger). 근음 표기는 ♭6 위 화음으로 보고 품질을 고른다.
  const b6 = transpose(k.tonic, iv('m6'));
  if (kind === 'It') return { root: b6, quality: '7', alts: ['no5'] } as Chord & { aug6?: string };
  if (kind === 'Fr') return { root: b6, quality: '7b5', alts: [] };
  return { root: b6, quality: '7', alts: [] };
}

// ---------- 기능 ----------

function diatonicFunction(k: Key, deg: number, triad: string): { fns: Fn[]; note?: string } {
  if (k.mode === 'major') {
    switch (deg) {
      case 1: return { fns: ['T'] };
      case 2: return { fns: ['SD'] };
      case 3: return { fns: ['T'], note: 'iii은 토닉 대리로 보는 것이 일반적이지만, 도미넌트 쪽 성격(이끎음 포함)도 있어 문맥에 따라 해석이 갈린다.' };
      case 4: return { fns: ['SD'] };
      case 5: return { fns: ['D'] };
      case 6: return { fns: ['T'], note: 'vi는 토닉 대리. iv/IV 쪽으로 가는 경로(vi–IV, vi–ii)에서는 서브도미넌트 앞단 역할도 한다.' };
      case 7: return { fns: ['D'] };
    }
  } else {
    switch (deg) {
      case 1: return { fns: ['T'] };
      case 2: return { fns: ['SD'] };
      case 3: return { fns: ['T'], note: 'III는 관계 장조의 토닉이라 짧은 조바꿈(토니시제이션)처럼 들리기도 한다.' };
      case 4: return { fns: ['SD'] };
      case 5: return triad === 'maj' ? { fns: ['D'] } : { fns: ['D'], note: '자연단음계의 v는 이끎음이 없어 도미넌트 기능이 약하다.' };
      case 6: return { fns: ['SD', 'T'], note: 'VI는 i의 대리(위종지 V–VI)와 서브도미넌트(VI–V) 양쪽으로 쓰인다.' };
      case 7: return triad === 'dim' ? { fns: ['D'] } : { fns: ['D'], note: '♭VII(자연 VII)는 이끎음이 없는 도미넌트 대용이거나 III의 도미넌트(V/III)로 쓰인다.' };
    }
  }
  return { fns: [] };
}

export interface Context { prev?: Chord; next?: Chord }

const triadPcsFor = (k: Key, deg: number): number[] => {
  const s = keyScale(k);
  return [s[deg - 1], s[(deg + 1) % 7], s[(deg + 3) % 7]].map(pc);
};

/** 화음이 다음 화음으로 근음 완전5도 하행(=완전4도 상행)하는가 */
const resolvesByFifth = (c: Chord, next?: Chord) => !!next && mod(pc(next.root) - pc(c.root), 12) === 5;
const resolvesByHalfStepDown = (c: Chord, next?: Chord) => !!next && mod(pc(c.root) - pc(next.root), 12) === 1;
const resolvesByHalfStepUp = (c: Chord, next?: Chord) => !!next && mod(pc(next.root) - pc(c.root), 12) === 1;

/** 조 안에서 근음이 다이아토닉 화음(감화음 제외)의 근음인가 → 토니시제이션 대상 */
function targetDegree(k: Key, rootOfTarget: Note): { deg: number; ok: boolean; roman: string } {
  const { deg, alt } = degreeOf(k, rootOfTarget);
  if (alt !== 0) return { deg, ok: false, roman: '' };
  const s = keyScale(k);
  const triad = [s[deg - 1], s[(deg + 1) % 7], s[(deg + 3) % 7]];
  const third = mod(pc(triad[1]) - pc(triad[0]), 12);
  const fifth = mod(pc(triad[2]) - pc(triad[0]), 12);
  if (fifth === 6) return { deg, ok: false, roman: '' }; // 감화음은 토니시제이션하지 않는다
  if (deg === 1) return { deg, ok: false, roman: '' };
  const base = NUMERALS[deg - 1];
  return { deg, ok: true, roman: third === 4 ? base : base.toLowerCase() };
}

/** 화음이 이 조의 다이아토닉 음만으로 이루어졌는가 (단조는 올린 6, 7음 허용) */
export function isDiatonic(k: Key, c: Chord): boolean {
  const set = diatonicPcs(k);
  return chordPcs(c).every((p) => set.has(p));
}

/** 이 조에서 하나의 화음을 해석한다. ctx에 앞뒤 화음을 주면 신뢰도가 달라진다. */
export function interpret(k: Key, c: Chord, ctx: Context = {}): Interpretation[] {
  const out: Interpretation[] = [];
  const { next, prev } = ctx;
  const triad = triadKind(c);
  const { deg, alt } = degreeOf(k, c.root);
  const rn = romanNumeral(k, c);
  const q = c.quality;
  const dominantLike = isDominantQuality(q) || (triad === 'maj' && !['maj7', '6', '69', 'maj9', 'maj13', 'maj7s11', 'add9', 'add11'].includes(q));
  const diatonic = isDiatonic(k, c);

  // 1. 다이아토닉
  if (diatonic) {
    const f = diatonicFunction(k, deg, triad);
    const reasons = [`모든 구성음이 ${noteName(k.tonic)} ${k.mode === 'major' ? '장조' : '단조'}의 음계 안에 있다.`];
    if (k.mode === 'minor' && chordPcs(c).some((p) => !keyScale(k).map(pc).includes(p))) reasons.push('화성단음계 또는 가락단음계의 올린 6음/7음을 쓴다.');
    if (f.note) reasons.push(f.note);
    out.push({ roman: rn, functions: f.fns, category: 'diatonic', confidence: 'high', reasons });
  }

  // 2. 세컨더리 도미넌트 / 연속 도미넌트 (장3도 + 단7도, 또는 비다이아토닉 장3화음)
  if (dominantLike && (hasMinorSeventh(c) || !diatonic) && !(deg === 5 && alt === 0)) {
    const target = transpose(c.root, iv('P4'));
    const t = targetDegree(k, target);
    if (t.ok) {
      const seventh = hasMinorSeventh(c) ? '7' : '';
      const roman = `V${seventh}/${t.roman}`;
      const resolved = resolvesByFifth(c, next) && next && degreeOf(k, next.root).deg === t.deg;
      const nextIsDom = next && isDominantQuality(next.quality) && resolvesByFifth(c, next);
      let conf: Confidence = resolved ? 'high' : diatonic ? 'low' : 'medium';
      const reasons = [`근음 ${noteName(c.root)}에서 완전5도 아래가 ${noteName(target)}(${t.roman})이다.`];
      if (!diatonic) reasons.push('조에 없는 음(대개 대상 화음의 이끎음)을 포함한다.');
      if (resolved) reasons.push(`실제로 다음 화음 ${t.roman}(으)로 해결한다.`);
      else if (next) reasons.push('다음 화음이 대상 화음이 아니다. 기대된 해결을 피한(위종지형) 쓰임이거나 다른 해석이 맞을 수 있다.');
      else reasons.push('뒤따르는 화음이 없어 해결을 확인할 수 없다.');
      if (nextIsDom && next && !(degreeOf(k, next.root).deg === t.deg && !isDominantQuality(next.quality))) {
        out.push({ roman, functions: ['D'], category: 'extended-dominant', confidence: 'high', reasons: [...reasons, '다음 화음도 도미넌트 7화음이며 다시 5도 아래로 이어지는 연속 도미넌트 사슬이다.'] });
      } else {
        out.push({ roman, functions: ['D'], category: 'secondary-dominant', confidence: conf, reasons });
      }
      if (diatonic && !resolved) {
        // 다이아토닉 장3화음을 부속으로 볼 근거가 약하면 내린다
        out[out.length - 1].confidence = 'low';
      }
      if (conf === 'high') conf = 'high';
    } else if (!diatonic && next && resolvesByFifth(c, next) && isDominantQuality(next.quality)) {
      out.push({ roman: rn, functions: ['D'], category: 'extended-dominant', confidence: 'medium', reasons: [`다음 도미넌트 화음 ${noteName(next.root)}로 완전5도 하행하는 연속 도미넌트 사슬의 일부다.`] });
    }
  }

  // 3. 트라이톤 대리 (도미넌트 7이 반음 아래로 해결)
  if (isDominantQuality(q) && resolvesByHalfStepDown(c, next)) {
    const target = next!.root;
    const tgt = targetDegree(k, target);
    const label = degreeOf(k, target).deg === 1 && degreeOf(k, target).alt === 0 ? 'subV7' : tgt.ok ? `subV7/${tgt.roman}` : `subV7`;
    out.push({
      roman: `${rn} (${label})`, functions: ['D'], category: 'tritone-sub', confidence: 'high',
      reasons: [`${noteName(c.root)}7은 ${noteName(transpose(target, iv('P5')))}7과 3음·7음(트라이톤)을 공유한다.`, `근음이 반음 내려가 ${noteName(target)}로 해결한다.`],
    });
  } else if (isDominantQuality(q) && deg === 2 && alt === -1 && !next) {
    out.push({ roman: `${rn} (subV7?)`, functions: ['D'], category: 'tritone-sub', confidence: 'low', reasons: ['♭II7은 V7의 트라이톤 대리일 수 있지만 다음 화음이 없어 확인할 수 없다.'] });
  }

  // 4. 백도어 도미넌트 (장조 ♭VII7 → I)
  if (k.mode === 'major' && deg === 7 && alt === -1 && isDominantQuality(q)) {
    const toI = next && sameNote(next.root, k.tonic);
    out.push({
      roman: rn, functions: ['D', 'SD'], category: 'backdoor', confidence: toI ? 'high' : 'medium',
      reasons: ['병행 단조의 ♭VII에 단7도를 더한 화음. 근음이 온음 올라가 I로 들어가는 “뒷문” 해결.', toI ? '실제로 I로 해결한다.' : '다음 화음이 I이 아니므로 차용화음(♭VII7)으로만 볼 수도 있다.'],
    });
  }

  // 5. 세컨더리 리딩톤 (감/반감/감7 화음이 반음 위 화음으로)
  if (triad === 'dim' && !diatonic) {
    const cands: Note[] = c.quality === 'dim7' ? chordTones(c) : [c.root];
    for (const lt of cands) {
      const target = transpose(lt, iv('m2'));
      const t = targetDegree(k, target);
      const isTonic = sameNote(target, k.tonic) || pc(target) === pc(k.tonic);
      if (!t.ok && !isTonic) continue;
      const resolved = next && pc(next.root) === pc(target);
      if (!resolved && cands.length > 1 && !sameNote(lt, c.root)) continue;
      const fig = c.quality === 'dim7' ? '°7' : c.quality === 'm7b5' ? 'ø7' : '°';
      out.push({
        roman: isTonic ? `vii${fig}` : `vii${fig}/${t.roman}`, functions: ['D'], category: 'secondary-leading-tone', confidence: resolved ? 'high' : 'medium',
        reasons: [`${noteName(lt)}은(는) ${noteName(target)}의 이끎음이다.`, ...(c.quality === 'dim7' && !sameNote(lt, c.root) ? ['감7화음은 대칭이라 다른 구성음을 근음으로 다시 읽을 수 있다(이명동음 재해석).'] : []), resolved ? '실제로 반음 위 화음으로 해결한다.' : '해결 화음이 확인되지 않았다.'],
      });
    }
  }

  // 6. 경과 감화음 / 공통음 감7
  if (c.quality === 'dim7' && prev && next) {
    const up1 = resolvesByHalfStepUp(prev, c) && resolvesByHalfStepUp(c, next);
    const down1 = resolvesByHalfStepDown(prev, c) && resolvesByHalfStepDown(c, next);
    const bassPrev = pc(prev.bass ?? prev.root), bassC = pc(c.bass ?? c.root), bassNext = pc(next.bass ?? next.root);
    const bassChrom = (mod(bassC - bassPrev, 12) === 1 && mod(bassNext - bassC, 12) === 1) || (mod(bassPrev - bassC, 12) === 1 && mod(bassC - bassNext, 12) === 1);
    if (up1 || down1 || bassChrom) {
      out.push({ roman: rn, functions: [], category: 'passing-diminished', confidence: 'high', reasons: ['앞 화음과 뒤 화음 사이에서 베이스가 반음씩 이어지도록 끼운 경과 감7화음이다(기능보다 선율적 연결).'] });
    }
    if (chordPcs(c).includes(pc(next.root)) && pc(next.root) === pc(prev.root) || (pc(c.root) === pc(next.root))) {
      out.push({ roman: `CT°7`, functions: [], category: 'common-tone-diminished', confidence: pc(prev.root) === pc(next.root) ? 'high' : 'medium', reasons: [`다음 화음의 근음 ${noteName(next.root)}을(를) 공통음으로 둔 장식적 감7화음이다.`] });
    }
  }

  // 7. 나폴리 화음
  if (deg === 2 && alt === -1 && triad === 'maj' && !isDominantQuality(q)) {
    const toD = next && (degreeOf(k, next.root).deg === 5 || (next.quality === 'dim7' && degreeOf(k, next.root).deg === 7));
    const first = inversionOf(c) === 1;
    out.push({
      roman: first ? 'N⁶' : 'N', functions: ['SD'], category: 'neapolitan', confidence: toD ? 'high' : 'medium',
      reasons: ['♭2음 위의 장3화음(나폴리 화음).', first ? '3음 베이스(나폴리 6화음)로 고전적 배치다.' : '근음 위치로도 쓰이며 팝/영화음악에서 흔하다.', toD ? '도미넌트로 이어진다.' : '도미넌트로 이어지지 않아 프리지안 차용(♭II)으로 볼 수도 있다.'],
    });
  }

  // 8. 증6화음 (♭6과 ♯4를 함께 갖는 화음, 이명동음 포함)
  {
    const pcs = chordPcs(c);
    const b6 = mod(pc(k.tonic) + 8, 12), s4 = mod(pc(k.tonic) + 6, 12), one = pc(k.tonic), two = mod(pc(k.tonic) + 2, 12), b3 = mod(pc(k.tonic) + 3, 12);
    if (pcs.includes(b6) && pcs.includes(s4) && pcs.includes(one)) {
      const kind = pcs.includes(two) && pcs.length === 4 ? 'Fr' : pcs.includes(b3) && pcs.length === 4 ? 'Ger' : pcs.length === 3 ? 'It' : null;
      if (kind) {
        const toV = next && degreeOf(k, next.root).deg === 5 && pc(next.root) === mod(pc(k.tonic) + 7, 12);
        const toCad64 = next && pc(next.bass ?? next.root) === mod(pc(k.tonic) + 7, 12);
        const spelledSharp4 = chordTones(c).some((n) => degreeOf(k, n).deg === 4 && degreeOf(k, n).alt === 1);
        out.push({
          roman: `${kind}+6`, functions: ['SD', 'D'], category: 'augmented-sixth', confidence: (toV || toCad64) && (spelledSharp4 || kind === 'It') ? 'high' : toV || toCad64 ? 'medium' : 'low',
          reasons: [`♭6음과 ♯4음이 증6도를 이루어 둘 다 5음으로 반음 진행한다(${kind === 'It' ? '이탈리아' : kind === 'Fr' ? '프랑스' : '독일'} 증6).`,
            spelledSharp4 ? '♯4음으로 표기되어 있다.' : '♯4 대신 이명동음(♭5)으로 적혀 있어 도미넌트 7화음(♭VI7)과 같은 소리다. 다음 화음으로 판단해야 한다.',
            toV || toCad64 ? '다음이 V 또는 V 베이스(종지 6/4)다.' : '다음 화음이 V가 아니라서 증6 해석의 근거가 약하다.'],
        });
      }
    }
  }

  // 9. 모달 인터체인지
  if (!diatonic) {
    const sources = k.mode === 'major'
      ? [['naturalMinor', '병행 단조(에올리안)'], ['harmonicMinor', '병행 화성단음계'], ['dorian', '도리안'], ['phrygian', '프리지안'], ['mixolydian', '믹솔리디안'], ['lydian', '리디안'], ['melodicMinor', '병행 가락단음계']]
      : [['major', '병행 장조'], ['dorian', '도리안'], ['phrygian', '프리지안'], ['melodicMinor', '가락단음계']];
    const pcs = chordPcs(c);
    for (const [id, name] of sources) {
      const set = new Set(scaleNotes(k.tonic, id).map(pc));
      if (pcs.every((p) => set.has(p))) {
        // 부속/나폴리로 이미 확실히 설명되면 차용 해석의 신뢰도를 낮춘다
        const strong = out.some((o) => o.confidence === 'high' && o.category !== 'diatonic');
        const fn: Fn[] = k.mode === 'major'
          ? deg === 4 || (deg === 6 && alt === -1) || (deg === 2) ? ['SD'] : deg === 7 && alt === -1 ? ['SD', 'D'] : deg === 3 && alt === -1 ? ['T'] : deg === 5 ? ['D'] : deg === 1 ? ['T'] : []
          : deg === 1 ? ['T'] : deg === 4 ? ['SD'] : deg === 2 ? ['SD'] : [];
        const isSDm = k.mode === 'major' && (deg === 4 || (deg === 2 && triad === 'dim') || (deg === 6 && alt === -1)) && fn.includes('SD');
        out.push({
          roman: rn, functions: fn, category: isSDm && deg === 4 ? 'subdominant-minor' : 'modal-interchange', source: name, confidence: strong ? 'low' : id === 'naturalMinor' || id === 'major' ? 'high' : 'medium',
          reasons: [`모든 구성음이 같은 으뜸음 ${noteName(k.tonic)}의 ${name}에 들어 있다.`, ...(isSDm ? ['서브도미넌트 마이너: 장조에서 빌려 온 단조의 버금딸림 계열 화음. 애틋한 색을 낸다.'] : [])],
        });
        break;
      }
    }
  }

  // 10. 관련 II (부속 도미넌트 앞의 ii7)
  if ((triad === 'min' || c.quality === 'm7b5') && next && resolvesByFifth(c, next) && isDominantQuality(next.quality)) {
    const domTarget = transpose(next.root, iv('P4'));
    const t = targetDegree(k, domTarget);
    const isMainII = sameNote(domTarget, k.tonic);
    if (!isMainII && t.ok) {
      out.push({ roman: `${c.quality === 'm7b5' ? 'iiø7' : 'ii7'}/${t.roman}`, functions: ['SD'], category: 'related-ii', confidence: 'high', reasons: [`다음 화음 V7/${t.roman}과 짝을 이루는 투-파이브의 ii다.`] });
    }
  }

  // 11. 크로매틱 미디언트
  if (!diatonic && (triad === 'maj' || triad === 'min') && prev) {
    const d = mod(pc(c.root) - pc(prev.root), 12);
    if ([3, 4, 8, 9].includes(d) && triadKind(prev) === triad) {
      const common = chordPcs(c).filter((p) => chordPcs(prev).includes(p)).length;
      if (common === 1) {
        out.push({ roman: rn, functions: [], category: 'chromatic-mediant', confidence: out.length ? 'low' : 'medium', reasons: [`앞 화음과 근음이 3도 관계이고 같은 품질이며 공통음이 하나뿐인 반음계적 3도 관계다. 기능보다 색채 변화가 목적이다.`] });
      }
    }
  }

  if (!out.length) {
    out.push({ roman: rn, functions: [], category: 'chromatic', confidence: 'low', reasons: ['이 조의 표준적인 화성 범주로 설명되지 않는다. 다른 조로 전조했거나, 선율적 장식, 병행 화음 같은 비기능적 사용일 수 있다. 확실하지 않음.'] });
  }

  const rank = { high: 0, medium: 1, low: 2 };
  // 같은 범주 중복 제거
  const seen = new Set<string>();
  return out.filter((o) => { const key = o.category + o.roman; if (seen.has(key)) return false; seen.add(key); return true; })
    .sort((a, b) => rank[a.confidence] - rank[b.confidence]);
}

export const primary = (list: Interpretation[]) => list[0];

/** 단순 기능 라벨(분석 표시에 쓰는 대표값) */
export function functionLabel(i: Interpretation): string {
  if (!i.functions.length) return '?';
  return i.functions.map((f) => FN_KO[f]).join(' / ');
}

/** 로마 숫자 해석의 문자열을 화음으로 바꿀 수 있는지 시험할 때 쓰는 헬퍼 */
export const romanChord = (k: Key, rn: string) => chordFromRoman(k, rn);
export const chordAt = (s: string) => parseChord(s);
export const fifthBelow = (n: Note) => transpose(n, iv('P5'), -1);
export const intervalBetweenRoots = (a: Chord, b: Chord) => between(a.root, b.root);
export const triadPcsInKey = triadPcsFor;
