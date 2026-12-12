// 보이싱: 화음을 실제 음높이(철자 포함)로 배치한다.
import { type Note, type Pitch, midiOf, pc, mod, LETTER_PC } from '../theory/pitch';
import { simpleNum } from '../theory/interval';
import { type Chord, chordToneInfo, bassOf, isDominantQuality, triadKind } from '../harmony/chord';

export type VoicingStyle = 'close' | 'open' | 'drop2' | 'drop3' | 'rootless' | 'spread' | 'piano' | 'extended';
export const VOICING_STYLES: { id: VoicingStyle; ko: string; desc: string }[] = [
  { id: 'close', ko: '클로즈', desc: '모든 구성음을 한 옥타브 안에 촘촘히 쌓는다. 단단하고 밀도 높은 소리.' },
  { id: 'open', ko: '오픈', desc: '안쪽 성부 하나를 옥타브 올려 넓게 편다. 합창·현악 같은 여유 있는 울림.' },
  { id: 'drop2', ko: '드롭 2', desc: '4음 클로즈 보이싱에서 위에서 둘째 음을 옥타브 내린다. 재즈 기타·피아노의 표준.' },
  { id: 'drop3', ko: '드롭 3', desc: '위에서 셋째 음을 옥타브 내린다. 베이스와 멜로디 사이가 넓어진다.' },
  { id: 'rootless', ko: '루트리스', desc: '근음을 베이스에 맡기고 3·7·9·13(또는 5)만 친다. 재즈 컴핑.' },
  { id: 'spread', ko: '스프레드', desc: '근음과 5음을 낮게, 3음·7음·텐션을 높게. 영화음악 같은 넓은 공간감.' },
  { id: 'piano', ko: '피아노(양손)', desc: '왼손 근음+5음(또는 7음), 오른손 3·7·텐션. 팝 피아노 반주형.' },
  { id: 'extended', ko: '확장', desc: '텐션까지 포함해 위쪽 구조를 두껍게 쌓는다.' },
];

export interface VoicingOpts { style: VoicingStyle; center?: number; bassOctave?: number; includeBass?: boolean }

/** 철자가 있는 음을 midi ≥ min 인 가장 낮은 위치에 놓는다 */
export function place(n: Note, min: number): Pitch {
  let octave = Math.floor((min - LETTER_PC[n.letter] - n.acc) / 12) - 1;
  let p: Pitch = { ...n, octave };
  while (midiOf(p) < min) p = { ...p, octave: p.octave + 1 };
  return p;
}

export const midis = (v: Pitch[]) => v.map(midiOf);
const sortV = (v: Pitch[]) => v.slice().sort((a, b) => midiOf(a) - midiOf(b));

/** 구성음을 도수 기준으로 꺼낸다 */
function degrees(c: Chord) {
  const info = chordToneInfo(c);
  const byNum = (n: number) => info.filter((t) => simpleNum(t.interval.num) === n);
  return { info, root: byNum(1)[0]?.note, third: byNum(3)[0]?.note ?? byNum(4)[0]?.note ?? byNum(2)[0]?.note, fifth: byNum(5)[0]?.note, seventh: byNum(7)[0]?.note ?? byNum(6)[0]?.note,
    tensions: info.filter((t) => t.interval.num > 8).map((t) => t.note) };
}

/** 위쪽 성부를 촘촘히 쌓기: notes 순서대로 바로 위에 */
function stack(notes: Note[], start: number): Pitch[] {
  const out: Pitch[] = [];
  let min = start;
  for (const n of notes) {
    const p = place(n, min);
    out.push(p);
    min = midiOf(p) + 1;
  }
  return out;
}

export function voice(c: Chord, opts: VoicingOpts): Pitch[] {
  const center = opts.center ?? 60;
  const bassOct = opts.bassOctave ?? 2;
  const includeBass = opts.includeBass ?? true;
  const bass = bassOf(c);
  const bassPitch = place(bass, (bassOct + 1) * 12 + 4); // E2 이상의 가장 낮은 위치
  const d = degrees(c);
  const all = d.info.map((t) => t.note);
  const core = all.filter((n) => !d.tensions.some((t) => t.letter === n.letter && t.acc === n.acc));
  // 위 성부에서 베이스와 같은 음 하나는 빼서 겹침을 줄인다(4음 이상일 때)
  const upperCore = core.length >= 4 && c.bass === undefined ? core.filter((n) => pc(n) !== pc(c.root)) : core.filter((n) => pc(n) !== pc(bass) || core.length <= 3);
  const lowStart = center - 6;
  let upper: Pitch[];
  switch (opts.style) {
    case 'close': {
      // 베이스음부터 한 옥타브 안에 전부
      const order = rotateFrom(core, bass);
      const v = stack(order, lowStart);
      return sortV(v);
    }
    case 'open': {
      const order = rotateFrom(core, bass);
      const v = stack(order, lowStart - 6);
      if (v.length >= 3) v[1] = { ...v[1], octave: v[1].octave + 1 };
      return sortV(includeBass ? [bassPitch, ...v.slice(1)] : v);
    }
    case 'drop2':
    case 'drop3': {
      const four = fourVoices(c, d);
      const close = stack(rotateFrom(four, four[0]), lowStart + 2).sort((a, b) => midiOf(a) - midiOf(b));
      const idx = close.length - (opts.style === 'drop2' ? 2 : 3);
      if (idx >= 0) close[idx] = { ...close[idx], octave: close[idx].octave - 1 };
      const v = sortV(close);
      return includeBass && pc(bass) !== pc(v[0]) ? sortV([bassPitch, ...v]) : v;
    }
    case 'rootless': {
      const dom = isDominantQuality(c.quality);
      const thirteenth = d.info.find((t) => t.interval.num === 13)?.note;
      const ninth = d.info.find((t) => t.interval.num === 9)?.note ?? (d.root && triadKind(c) !== 'dim' ? addNinth(c) : undefined);
      const fifthOr13 = dom && thirteenth ? thirteenth : d.fifth;
      const a = [d.third, fifthOr13, d.seventh, ninth].filter(Boolean) as Note[];
      // 중앙에 가장 가까운 A형/B형 선택
      const formA = stack(a, lowStart);
      const formB = stack([d.seventh, ninth, d.third, fifthOr13].filter(Boolean) as Note[], lowStart);
      const pick = Math.abs(avg(formA) - center) <= Math.abs(avg(formB) - center) ? formA : formB;
      return includeBass ? sortV([bassPitch, ...pick]) : sortV(pick);
    }
    case 'spread': {
      const low = [bassPitch];
      if (d.fifth && pc(bass) === pc(c.root)) low.push(place(d.fifth, midiOf(bassPitch) + 1));
      const tops = [d.third, d.seventh, ...d.tensions].filter(Boolean) as Note[];
      const rest = d.seventh ? tops : [d.third, c.root, d.fifth].filter(Boolean) as Note[];
      upper = stack(rest, Math.max(center - 2, midiOf(low[low.length - 1]) + 7));
      return sortV([...low, ...upper]);
    }
    case 'piano': {
      const lh = [bassPitch];
      if (pc(bass) === pc(c.root) && d.fifth) lh.push(place(d.fifth, midiOf(bassPitch) + 1));
      const rhNotes = (d.seventh ? [d.third, d.seventh, ...d.tensions.slice(0, 1), d.fifth] : [d.third, d.fifth, c.root]).filter(Boolean) as Note[];
      const uniq = dedupe(rhNotes);
      const rh = bestInversion(uniq, center);
      return sortV([...lh, ...rh]);
    }
    case 'extended': {
      const ext = d.tensions.length ? d.tensions : [addNinth(c)].filter(Boolean) as Note[];
      const rh = bestInversion(dedupe([d.third, d.seventh ?? d.fifth, ...ext].filter(Boolean) as Note[]), center + 2);
      return sortV(includeBass ? [bassPitch, ...rh] : rh);
    }
  }
  return sortV(stack(upperCore, lowStart));
}

function avg(v: Pitch[]) { return v.reduce((a, p) => a + midiOf(p), 0) / Math.max(1, v.length); }
function dedupe(ns: Note[]) { const s = new Set<number>(); return ns.filter((n) => (s.has(pc(n)) ? false : (s.add(pc(n)), true))); }

function rotateFrom(notes: Note[], first: Note): Note[] {
  const i = notes.findIndex((n) => pc(n) === pc(first));
  if (i < 0) return [first, ...notes];
  return [...notes.slice(i), ...notes.slice(0, i)];
}

function fourVoices(c: Chord, d: ReturnType<typeof degrees>): Note[] {
  const base = [d.root, d.third, d.fifth, d.seventh].filter(Boolean) as Note[];
  if (base.length >= 4) return base.slice(0, 4);
  if (base.length === 3) {
    // 3화음은 근음 중복 (sus/add9는 그 음을 그대로)
    const add = d.tensions[0] ?? c.root;
    return [...base, add];
  }
  return [...base, c.root, c.root].slice(0, 4);
}

function addNinth(c: Chord): Note | undefined {
  const info = chordToneInfo(c);
  if (info.some((t) => t.interval.num === 9)) return undefined;
  const r = c.root;
  const letter = mod(r.letter + 1, 7) as Note['letter'];
  const target = mod(pc(r) + 2, 12);
  let acc = mod(target - LETTER_PC[letter], 12);
  if (acc > 6) acc -= 12;
  return { letter, acc };
}

/** 주어진 음들의 자리바꿈 중 중앙에 가장 가까운 촘촘한 배치 */
function bestInversion(ns: Note[], center: number): Pitch[] {
  let best: Pitch[] = [];
  let bs = Infinity;
  for (let r = 0; r < ns.length; r++) {
    const order = [...ns.slice(r), ...ns.slice(0, r)];
    for (const start of [center - 9, center - 5, center - 2]) {
      const v = stack(order, start);
      const s = Math.abs(avg(v) - center) + (midiOf(v[v.length - 1]) - midiOf(v[0])) * 0.1;
      if (s < bs) { bs = s; best = v; }
    }
  }
  return best;
}

// ---------- 진행 전체를 매끄럽게 잇기 ----------

export interface LeadOpts { style: VoicingStyle; center?: number; range?: [number, number]; smooth?: boolean }

/** 화음 진행에 보이싱을 붙인다. smooth=true면 이전 보이싱과의 이동이 가장 작은 자리바꿈을 고른다. */
export function voiceProgression(chords: Chord[], opts: LeadOpts): Pitch[][] {
  const out: Pitch[][] = [];
  const [lo, hi] = opts.range ?? [36, 84];
  let prev: Pitch[] | null = null;
  for (const c of chords) {
    let best = voice(c, { style: opts.style, center: opts.center });
    if (opts.smooth && prev) {
      const cands = candidates(c, opts.style, opts.center ?? 60).filter((v) => midis(v).every((m) => m >= lo && m <= hi));
      let bs = Infinity;
      for (const v of cands) {
        const cost = movementCost(prev, v);
        if (cost < bs) { bs = cost; best = v; }
      }
    }
    out.push(best);
    prev = best;
  }
  return out;
}

function candidates(c: Chord, style: VoicingStyle, center: number): Pitch[][] {
  const list: Pitch[][] = [];
  for (const dc of [-7, -5, -3, -1, 0, 2, 4, 6]) list.push(voice(c, { style, center: center + dc }));
  return list;
}

/** 베이스는 베이스끼리, 위 성부는 위 성부끼리 짝지어 이동 거리를 잰다 */
export function movementCost(a: Pitch[], b: Pitch[]): number {
  const A = midis(a), B = midis(b);
  if (!A.length || !B.length) return 0;
  let cost = Math.abs(A[0] - B[0]) * 0.5;
  const ua = A.slice(1), ub = B.slice(1);
  const n = Math.max(ua.length, ub.length);
  for (let i = 0; i < n; i++) {
    const x = ua[Math.min(i, ua.length - 1)], y = ub[Math.min(i, ub.length - 1)];
    if (x !== undefined && y !== undefined) cost += Math.abs(x - y);
  }
  return cost;
}
