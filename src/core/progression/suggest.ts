// 다음 화음 추천. 확률 순위가 아니라 음악적 목적별로 분류하고, 각 추천의 근거를 계산된 사실로 설명한다.
import { pc, mod, noteName } from '../theory/pitch';
import { iv, transpose } from '../theory/interval';
import { type Key } from '../theory/key';
import { type Chord, chordPcs, chordSymbol, isDominantQuality, triadKind } from '../harmony/chord';
import { chordFromRoman, interpret, romanNumeral, degreeOf, FN_KO, type Fn } from '../harmony/roman';

export type Purpose = 'functional' | 'smooth' | 'tension' | 'release' | 'chromatic' | 'borrowed' | 'secondary' | 'surprise' | 'lyrical' | 'dramatic';
export const PURPOSE_KO: Record<Purpose, string> = {
  functional: '기본 기능 화성', smooth: '자연스러운 연결', tension: '긴장감 증가', release: '긴장 해소', chromatic: '크로매틱 연결', borrowed: '차용화음 활용',
  secondary: '세컨더리 도미넌트 활용', surprise: '의외성 있는 전개', lyrical: '서정적인 전개', dramatic: '극적인 전개',
};

export interface Suggestion { chord: Chord; symbol: string; roman: string; purpose: Purpose; functions: Fn[]; reasons: string[]; character: string; alternatives: string[] }

const MAJOR_POOL = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7', 'Vsus4', 'V7/ii', 'V7/iii', 'V7/IV', 'V7/V', 'V7/vi', 'iv', 'iv7', '♭VI', '♭VII', '♭III', '♭VImaj7', '♭VII7', 'iiø7', 'N', 'Iadd9', 'IVadd9', 'vi7', 'IV/1', 'V/1'];
const MINOR_POOL = ['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII', 'vii°7', 'i7', 'iiø7', 'IIImaj7', 'iv7', 'V7', 'VImaj7', 'VII7', 'V7/iv', 'V7/V', 'V7/III', 'IV', 'N', 'I', 'i(maj7)', 'Vsus4'];

function poolFor(k: Key): Chord[] {
  const list = k.mode === 'major' ? MAJOR_POOL : MINOR_POOL;
  const out: Chord[] = [];
  for (const r of list) {
    try { out.push(chordFromRoman(k, r)); } catch { /* 표기 불가 항목 건너뜀 */ }
  }
  return out;
}

const commonTones = (a: Chord, b: Chord) => chordPcs(a).filter((p) => chordPcs(b).includes(p)).length;
const rootMove = (a: Chord, b: Chord) => { let s = mod(pc(b.root) - pc(a.root), 12); if (s > 6) s -= 12; return s; };
const ROOT_MOVE_KO: Record<number, string> = { 0: '같은 근음', 1: '반음 위', [-1]: '반음 아래', 2: '온음 위', [-2]: '온음 아래', 3: '단3도 위', [-3]: '단3도 아래', 4: '장3도 위', [-4]: '장3도 아래', 5: '완전4도 위(=5도 아래, 강진행)', [-5]: '완전5도 위(=4도 아래)', 6: '트라이톤' };

/** 마지막(또는 선택한) 화음 다음에 올 화음을 목적별로 추천 */
export function suggestNext(k: Key, from: Chord, prev?: Chord): Suggestion[] {
  const fromI = interpret(k, from, { prev })[0];
  const fromFn = fromI.functions[0];
  const out: Suggestion[] = [];
  const pool = poolFor(k);
  const seen = new Set<string>();
  const add = (c: Chord, purpose: Purpose, reasons: string[], character: string) => {
    const symbol = chordSymbol(c);
    if (symbol === chordSymbol(from)) return;
    const key2 = purpose + symbol;
    if (seen.has(key2)) return;
    seen.add(key2);
    const ip = interpret(k, c, { prev: from });
    const facts = [`${noteName(from.root)}에서 근음 ${ROOT_MOVE_KO[rootMove(from, c)]}`, `공통음 ${commonTones(from, c)}개`];
    out.push({ chord: c, symbol, roman: ip[0].roman, purpose, functions: ip[0].functions, reasons: [...reasons, ...facts], character, alternatives: [] });
  };
  for (const c of pool) {
    const ip = interpret(k, c, {})[0];
    const fn = ip.functions[0];
    const ct = commonTones(from, c);
    const rm = rootMove(from, c);
    const d = degreeOf(k, c.root);
    const isTonic = d.deg === 1 && d.alt === 0 && triadKind(c) === (k.mode === 'major' ? 'maj' : 'min');
    // 기본 기능 화성: T→SD→D→T 순환
    const order: Record<Fn, Fn> = { T: 'SD', SD: 'D', D: 'T' };
    if (fromFn && fn === order[fromFn] && ip.category === 'diatonic') add(c, 'functional', [`${FN_KO[fromFn]} 다음 ${FN_KO[fn]}: 기능 화성의 기본 순서(T→SD→D→T)를 따른다.`], fn === 'T' ? '안정' : fn === 'D' ? '해결을 기다리는 긴장' : '앞으로 나아가는 움직임');
    // 자연스러운 연결: 공통음 2개 이상 또는 근음 5도 하행
    if ((ct >= 2 || rm === 5) && ip.category === 'diatonic') add(c, 'smooth', [ct >= 2 ? `공통음 ${ct}개를 유지하므로 성부가 거의 움직이지 않는다.` : '근음이 5도 하행하는 가장 강한 연결이다.'], '매끄러움');
    // 긴장 증가: 도미넌트, sus, 부속
    if (fn === 'D' && fromFn !== 'D' && (isDominantQuality(c.quality) || c.quality === 'sus4')) add(c, 'tension', ['트라이톤(또는 걸린 4음)을 가진 도미넌트 계열로 해결 욕구를 만든다.'], '긴장');
    // 해소
    if (fromFn === 'D' && isTonic) add(c, 'release', ['도미넌트의 이끎음과 7음이 으뜸화음의 근음·3음으로 해결된다.'], '해결, 안정');
    if (fromFn === 'D' && d.deg === 6 && ip.category === 'diatonic') add(c, 'surprise', ['위종지: I을 기대한 귀를 vi로 비켜 간다. 프레이즈를 연장할 때 쓴다.'], '기대를 비껴감');
    // 세컨더리
    if (ip.category === 'secondary-dominant' || ip.category === 'extended-dominant') add(c, 'secondary', [`${ip.roman}: 다음에 올 ${ip.roman.split('/')[1]}을(를) 잠시 으뜸음처럼 들리게 만든다.`, ...(ct >= 1 ? [] : [])], '방향성, 화려함');
    // 차용
    if (ip.category === 'modal-interchange' || ip.category === 'subdominant-minor') add(c, 'borrowed', [`${ip.source}에서 빌려 온 화음. 같은 으뜸음을 유지하면서 색만 바꾼다.`], d.deg === 4 ? '애틋함, 아련함' : d.deg === 6 ? '웅장함, 극적' : d.deg === 7 ? '록/게임 음악의 시원함' : '그늘');
    // 크로매틱: 근음이나 베이스가 반음 이동
    if (Math.abs(rm) === 1 && ip.category !== 'diatonic') add(c, 'chromatic', ['근음이 반음 이동하는 크로매틱 연결이다.'], '미끄러지는 색채');
    // 서정
    if (['maj7', 'm7', 'add9', 'madd9'].includes(c.quality) && (fn === 'T' || fn === 'SD') && ip.category === 'diatonic') add(c, 'lyrical', ['장7·단7·add9의 부드러운 텐션은 서정적인 발라드, 애니송 피아노 반주에서 자주 쓰인다.'], '부드러움, 서정');
    // 극적
    if ((d.deg === 6 && d.alt === -1) || (d.deg === 3 && d.alt === -1) || c.quality === 'aug' || (ip.category === 'secondary-dominant' && ip.roman.endsWith('/vi'))) add(c, 'dramatic', ['조 밖의 장3화음이나 단조로 향하는 도미넌트는 분위기를 크게 바꾼다.'], '극적');
  }
  // 반음계 접근: 다음 화음 후보로 가는 다이어토닉 화음 반음 위 도미넌트(트라이톤 대리) 추가
  const target = chordFromRoman(k, k.mode === 'major' ? 'I' : 'i');
  if (fromFn === 'SD' || fromFn === 'D') {
    const sub: Chord = { root: transpose(target.root, iv('m2')), quality: '7', alts: [] };
    add(sub, 'chromatic', [`트라이톤 대리 ${chordSymbol(sub)}: V7과 3·7음을 공유하며 근음이 반음 내려 I로 간다.`], '세련된 반음 하행');
  }
  if (fromFn === 'T') {
    const dimPass: Chord = { root: transpose(from.root, iv('A1')), quality: 'dim7', alts: [] };
    add(dimPass, 'chromatic', [`경과 감7화음 ${chordSymbol(dimPass)}: 근음이 반음 올라가 다음 다이아토닉 화음(ii 등)으로 이어진다.`], '경과적 긴장');
    const mediant: Chord = { root: transpose(from.root, iv('M3'), -1), quality: triadKind(from) === 'min' ? 'min' : 'maj', alts: [] };
    add(mediant, 'surprise', ['크로매틱 미디언트: 근음이 장3도 아래로, 같은 품질, 공통음 1개. 장면이 바뀌는 효과.'], '장면 전환');
  }
  // 대체 선택지: 같은 목적 안의 다른 화음
  for (const s of out) s.alternatives = out.filter((o) => o.purpose === s.purpose && o !== s).slice(0, 3).map((o) => o.symbol);
  return out;
}

export const groupByPurpose = (list: Suggestion[]) => {
  const m = new Map<Purpose, Suggestion[]>();
  for (const s of list) m.set(s.purpose, [...(m.get(s.purpose) ?? []), s]);
  return m;
};

export const romanOf = romanNumeral;
