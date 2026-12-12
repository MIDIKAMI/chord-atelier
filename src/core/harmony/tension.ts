// 코드별 사용 가능한 텐션과 어보이드 노트. 코드-스케일 이론(버클리 계열)의 일반적 기준을 따르되,
// 조 안의 위치(다이아토닉 음인지)에 따라 판정한다.
import { type Note, pc, mod } from '../theory/pitch';
import { type Key, diatonicPcs } from '../theory/key';
import { type Chord, chordIntervals, triadKind, hasMinorSeventh, isDominantQuality } from './chord';
import { iv, transpose } from '../theory/interval';

export type TensionStatus = 'available' | 'avoid' | 'chromatic' | 'chord-tone';
export interface TensionInfo { label: string; interval: string; note: Note; status: TensionStatus; reason: string }

const CANDIDATES: [string, string][] = [['♭9', 'm9'], ['9', 'M9'], ['♯9', 'A9'], ['11', 'P11'], ['♯11', 'A11'], ['♭13', 'm13'], ['13', 'M13']];

/** 텐션 후보와 판정. key가 있으면 다이아토닉 여부도 고려한다. */
export function tensionsFor(c: Chord, k?: Key): TensionInfo[] {
  const tones = chordIntervals(c).map((i) => mod(pc(c.root) + i.semis, 12));
  const triad = triadKind(c);
  const dom = isDominantQuality(c.quality) || (triad === 'maj' && hasMinorSeventh(c));
  const majorThird = triad === 'maj' || triad === 'aug' || dom;
  const dset = k ? diatonicPcs(k) : null;
  return CANDIDATES.map(([label, name]) => {
    const i = iv(name);
    const note = transpose(c.root, i);
    const p = pc(note);
    if (tones.includes(p) && !['M9', 'P11', 'M13'].includes(name)) {
      return { label, interval: name, note, status: 'chord-tone' as TensionStatus, reason: '이미 구성음(또는 같은 소리)이다.' };
    }
    // 한 옥타브 위 구성음과 반음(단9도) 충돌 검사: 구성음 바로 위 반음
    const clashesWith = tones.find((t) => mod(p - t, 12) === 1);
    if (dom) {
      if (name === 'P11') return { label, interval: name, note, status: 'avoid', reason: '장3음과 단9도로 부딪힌다. 도미넌트에서는 3음을 빼고 sus로 쓰거나 ♯11을 쓴다.' };
      if (['m9', 'A9', 'm13', 'A11'].includes(name)) return { label, interval: name, note, status: 'available', reason: '얼터드 텐션. 도미넌트에서는 반음 충돌이 오히려 해결 의지를 강하게 만든다.' };
      return { label, interval: name, note, status: 'available', reason: '도미넌트의 기본 텐션.' };
    }
    if (clashesWith !== undefined && name !== 'M9') {
      return { label, interval: name, note, status: 'avoid', reason: '구성음 바로 위 단9도로 부딪히는 어보이드 노트다. 경과음으로는 쓸 수 있다.' };
    }
    if (majorThird && name === 'P11') return { label, interval: name, note, status: 'avoid', reason: '장3음과 단9도. 장화음의 11은 어보이드.' };
    if (name === 'm9' || name === 'A9') return { label, interval: name, note, status: 'chromatic', reason: '도미넌트가 아닌 화음에서 ♭9/♯9는 보통 쓰지 않는다.' };
    if (triad === 'min' && name === 'm13') return { label, interval: name, note, status: 'avoid', reason: '단화음의 ♭13은 5음과 단9도로 부딪힌다(에올리안 vi의 ♭13).' };
    if (dset && !dset.has(p)) return { label, interval: name, note, status: 'chromatic', reason: '조 밖의 음이다. 리디안(♯11) 같은 의도적인 색채라면 가능.' };
    return { label, interval: name, note, status: 'available', reason: name === 'A11' ? '리디안 색. 장화음 위에서 어보이드 없이 쓸 수 있다.' : '조 안의 음이고 구성음과 단9도 충돌이 없다.' };
  });
}

/** 장7화음 위 ♯11처럼 상황에 맞는 텐션 추천 (변형 기능에서 사용) */
export function defaultTension(c: Chord, k?: Key): string | null {
  const ok = tensionsFor(c, k).filter((t) => t.status === 'available');
  const pref = isDominantQuality(c.quality) ? ['13', '9', '♭9'] : triadKind(c) === 'min' ? ['9', '11'] : ['9', '♯11', '13'];
  for (const p of pref) if (ok.some((t) => t.label === p)) return p;
  return null;
}
