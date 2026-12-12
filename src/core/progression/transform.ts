// 진행 변형: 원래 진행의 뼈대를 유지하면서 화성 기법을 적용한다. 각 변형은 무엇을 왜 바꿨는지 기록한다.
import { pc, mod, noteName } from '../theory/pitch';
import { iv, transpose } from '../theory/interval';
import { type Key, keyScale } from '../theory/key';
import { type Chord, chordSymbol, triadKind, isDominantQuality, chordIntervals, type Alteration } from '../harmony/chord';
import { degreeOf, interpret } from '../harmony/roman';
import { defaultTension } from '../harmony/tension';

export interface TEvent { chord: Chord; dur: number }
export interface TResult { id: TransformId; ko: string; events: TEvent[]; changes: string[] }
export type TransformId = 'sevenths' | 'tensions' | 'secondary' | 'borrowed' | 'dimPassing' | 'bassLine' | 'voiceLeading' | 'substitution' | 'chromaticApproach' | 'tritoneSub' | 'sus';
export const TRANSFORMS: { id: TransformId; ko: string; desc: string }[] = [
  { id: 'sevenths', ko: '7화음 적용', desc: '3화음을 조에 맞는 7화음으로 바꾼다.' },
  { id: 'tensions', ko: '텐션 추가', desc: '어보이드가 아닌 텐션(9, ♯11, 13)을 더한다.' },
  { id: 'secondary', ko: '세컨더리 도미넌트', desc: '각 다이아토닉 목표 화음 앞에 그 화음의 V7을 넣는다(앞 화음 길이를 나눔).' },
  { id: 'borrowed', ko: '차용화음', desc: 'IV→iv, vi→♭VI, V→♭VII처럼 병행 단조의 화음으로 일부를 바꾼다.' },
  { id: 'dimPassing', ko: '디미니시드 패싱', desc: '근음이 온음 상행하는 곳에 반음 경과 감7화음을 끼운다.' },
  { id: 'bassLine', ko: '베이스라인 변경', desc: '전위를 골라 베이스가 순차로 움직이게 한다.' },
  { id: 'voiceLeading', ko: '보이스 리딩 개선', desc: '화음은 그대로 두고 보이싱을 최소 이동으로 다시 배치한다(재생 시 반영).' },
  { id: 'substitution', ko: '대리화음', desc: 'I→vi/iii, IV→ii처럼 같은 기능의 화음으로 일부를 바꾼다.' },
  { id: 'tritoneSub', ko: '트라이톤 대리', desc: '5도 하행하는 도미넌트 7을 반음 위 도미넌트로 바꾼다.' },
  { id: 'chromaticApproach', ko: '크로매틱 연결', desc: '목표 화음 앞에 반음 위(또는 아래)의 같은 품질 화음을 짧게 넣는다.' },
  { id: 'sus', ko: 'sus 해결', desc: '도미넌트 앞 절반을 sus4로 만들어 해결을 지연한다.' },
];

const SEVENTH_BY_DEG_MAJOR: Record<number, string> = { 1: 'maj7', 2: 'm7', 3: 'm7', 4: 'maj7', 5: '7', 6: 'm7', 7: 'm7b5' };
const SEVENTH_BY_DEG_MINOR: Record<number, string> = { 1: 'm7', 2: 'm7b5', 3: 'maj7', 4: 'm7', 5: '7', 6: 'maj7', 7: '7' };

function seventhOf(k: Key, c: Chord): Chord {
  const t = triadKind(c);
  if (chordIntervals(c).some((i) => i.num === 7)) return c;
  const d = degreeOf(k, c.root);
  let q: string | undefined;
  if (d.alt === 0) q = (k.mode === 'major' ? SEVENTH_BY_DEG_MAJOR : SEVENTH_BY_DEG_MINOR)[d.deg];
  if (k.mode === 'minor' && d.deg === 7 && d.alt === 1) q = 'dim7';
  if (!q || (t === 'maj' && !['maj7', '7'].includes(q)) || (t === 'min' && !['m7'].includes(q)) || (t === 'dim' && !['m7b5', 'dim7'].includes(q))) {
    q = t === 'maj' ? (d.deg === 5 ? '7' : 'maj7') : t === 'min' ? 'm7' : t === 'dim' ? 'm7b5' : undefined;
  }
  return q ? { ...c, quality: q } : c;
}

export function applyTransform(id: TransformId, k: Key, events: TEvent[]): TResult {
  const meta = TRANSFORMS.find((t) => t.id === id)!;
  const changes: string[] = [];
  let ev = events.map((e) => ({ chord: { ...e.chord, alts: [...e.chord.alts] }, dur: e.dur }));
  const sym = chordSymbol;
  switch (id) {
    case 'sevenths':
      ev = ev.map((e, i) => { const n = seventhOf(k, e.chord); if (sym(n) !== sym(e.chord)) changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)}`); return { ...e, chord: n }; });
      break;
    case 'tensions':
      ev = ev.map((e, i) => {
        const base = seventhOf(k, e.chord);
        const t = defaultTension(base, k);
        if (!t) return { ...e, chord: base };
        const alt = t.replace('♭', 'b').replace('♯', '#') as Alteration;
        let n: Chord = { ...base, alts: [...base.alts, alt] };
        if (alt === '9') {
          const map: Record<string, string> = { maj7: 'maj9', m7: 'm9', '7': '9' };
          if (map[base.quality]) n = { ...base, quality: map[base.quality] };
        } else if (alt === '13' && base.quality === '7') n = { ...base, quality: '13' };
        else if (alt === '#11' && base.quality === 'maj7') n = { ...base, quality: 'maj7s11' };
        changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)} (${t}: 어보이드가 아닌 텐션)`);
        return { ...e, chord: n };
      });
      break;
    case 'secondary': {
      const out: TEvent[] = [];
      ev.forEach((e, i) => {
        const next = ev[i + 1];
        if (next) {
          const d = degreeOf(k, next.chord.root);
          const t = triadKind(next.chord);
          const isTonic = d.deg === 1 && d.alt === 0;
          const target = d.alt === 0 && !isTonic && t !== 'dim';
          const alreadyDom = isDominantQuality(e.chord.quality) && mod(pc(next.chord.root) - pc(e.chord.root), 12) === 5;
          if (target && !alreadyDom && e.dur >= 2) {
            const dom: Chord = { root: transpose(next.chord.root, iv('P5')), quality: t === 'min' ? '7b9' : '7', alts: [] };
            out.push({ chord: e.chord, dur: e.dur / 2 }, { chord: dom, dur: e.dur / 2 });
            changes.push(`${i + 1}번째 뒤 절반에 ${sym(dom)} 삽입: ${sym(next.chord)}의 V7${t === 'min' ? '(단조 목표라 ♭9)' : ''}`);
            return;
          }
        }
        out.push(e);
      });
      ev = out;
      break;
    }
    case 'borrowed': {
      if (k.mode !== 'major') { changes.push('단조에서는 병행 장조 차용(피카르디 I, 도리안 IV)을 적용한다.'); }
      ev = ev.map((e, i) => {
        const d = degreeOf(k, e.chord.root);
        const t = triadKind(e.chord);
        let n: Chord | null = null;
        if (k.mode === 'major') {
          if (d.deg === 4 && d.alt === 0 && t === 'maj' && ev.slice(0, i).some((x) => degreeOf(k, x.chord.root).deg === 4)) n = { ...e.chord, quality: e.chord.quality === 'maj7' ? 'm7' : 'min' };
          else if (d.deg === 4 && d.alt === 0 && t === 'maj' && i === ev.length - 2) n = { ...e.chord, quality: 'min' };
          else if (d.deg === 6 && d.alt === 0 && t === 'min') n = { root: transpose(k.tonic, iv('m6')), quality: e.chord.quality === 'm7' ? 'maj7' : 'maj', alts: [] };
          else if (d.deg === 5 && d.alt === 0 && i === ev.length - 1) n = { root: transpose(k.tonic, iv('m7')), quality: 'maj', alts: [] };
        } else {
          if (d.deg === 1 && i === ev.length - 1 && t === 'min') n = { ...e.chord, quality: 'maj' };
          else if (d.deg === 4 && t === 'min') n = { ...e.chord, quality: 'maj' };
        }
        if (n) { changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)} (${interpret(k, n, { next: ev[i + 1]?.chord })[0].source ?? '차용'})`); return { ...e, chord: n }; }
        return e;
      });
      if (!changes.length) {
        // 바꿀 자리가 없으면 마지막 화음 앞에 iv를 추가
        const last = ev[ev.length - 1];
        if (last && last.dur >= 2 && k.mode === 'major') {
          const ivm: Chord = { root: transpose(k.tonic, iv('P4')), quality: 'min', alts: [] };
          ev = [...ev.slice(0, -1), { chord: last.chord, dur: last.dur / 2 }, { chord: ivm, dur: last.dur / 2 }];
          changes.push(`마지막 화음 뒤 절반에 ${sym(ivm)}(서브도미넌트 마이너) 추가`);
        }
      }
      break;
    }
    case 'dimPassing': {
      const out: TEvent[] = [];
      ev.forEach((e, i) => {
        const next = ev[i + 1];
        if (next && mod(pc(next.chord.root) - pc(e.chord.root), 12) === 2 && e.dur >= 2) {
          const dim: Chord = { root: transpose(e.chord.root, iv('A1')), quality: 'dim7', alts: [] };
          out.push({ chord: e.chord, dur: e.dur / 2 }, { chord: dim, dur: e.dur / 2 });
          changes.push(`${sym(e.chord)}와 ${sym(next.chord)} 사이에 ${sym(dim)}: 근음 ${noteName(e.chord.root)}→${noteName(dim.root)}→${noteName(next.chord.root)} 반음 상행`);
        } else out.push(e);
      });
      ev = out;
      break;
    }
    case 'bassLine': {
      // 각 화음의 베이스를 이전 베이스와 가장 가까운 구성음(근음·3음·5음·7음)으로
      let prevBass = pc(ev[0]?.chord.root ?? k.tonic);
      ev = ev.map((e, i) => {
        if (i === 0) return e;
        const ivs = chordIntervals(e.chord).filter((x) => [1, 3, 5, 7].includes(((x.num - 1) % 7) + 1));
        let best = ivs[0], bd = 99;
        for (const x of ivs) {
          const p = mod(pc(e.chord.root) + x.semis, 12);
          let d = Math.abs(mod(p - prevBass, 12)); d = Math.min(d, 12 - d);
          const penalty = x.num === 5 ? 1.5 : x.num === 1 ? -0.3 : 0; // 2전위는 조심스럽게
          if (d + penalty < bd) { bd = d + penalty; best = x; }
        }
        const bassNote = transpose(e.chord.root, best);
        prevBass = pc(bassNote);
        if (best.num === 1) return { ...e, chord: { ...e.chord, bass: undefined } };
        const n = { ...e.chord, bass: bassNote };
        changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)} (베이스 순차 진행)`);
        return { ...e, chord: n };
      });
      break;
    }
    case 'voiceLeading':
      changes.push('화음 기호는 그대로다. 재생과 오선보에서 이전 보이싱과의 이동이 최소인 자리바꿈을 쓴다.');
      break;
    case 'substitution':
      ev = ev.map((e, i) => {
        if (i === 0) return e;
        const d = degreeOf(k, e.chord.root);
        const scale = keyScale(k);
        let n: Chord | null = null;
        if (k.mode === 'major' && d.alt === 0) {
          if (d.deg === 1 && i % 2 === 1) n = { root: scale[5], quality: 'min', alts: [] };
          else if (d.deg === 4) n = { root: scale[1], quality: 'm7', alts: [] };
          else if (d.deg === 5 && triadKind(e.chord) === 'maj') n = { root: scale[6], quality: 'm7b5', alts: [] };
        }
        if (k.mode === 'minor' && d.alt === 0 && d.deg === 4) n = { root: scale[1], quality: 'm7b5', alts: [] };
        if (n) { changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)} (같은 기능, 공통음 2개 이상)`); return { ...e, chord: n }; }
        return e;
      });
      break;
    case 'tritoneSub':
      ev = ev.map((e, i) => {
        const next = ev[i + 1];
        if (next && isDominantQuality(e.chord.quality) && mod(pc(next.chord.root) - pc(e.chord.root), 12) === 5) {
          const n: Chord = { root: transpose(e.chord.root, iv('d5')), quality: '7', alts: [] };
          changes.push(`${i + 1}번째 ${sym(e.chord)} → ${sym(n)} (트라이톤 대리, 베이스 ${noteName(n.root)}→${noteName(next.chord.root)} 반음 하행)`);
          return { ...e, chord: n };
        }
        return e;
      });
      if (!changes.length) changes.push('5도 하행으로 해결하는 도미넌트 7화음이 없어 바꿀 곳이 없다. 먼저 7화음 적용이나 세컨더리 도미넌트를 써 보자.');
      break;
    case 'chromaticApproach': {
      const out: TEvent[] = [];
      ev.forEach((e, i) => {
        const next = ev[i + 1];
        if (next && e.dur >= 2) {
          const app: Chord = { root: transpose(next.chord.root, iv('m2')), quality: next.chord.quality, alts: [] };
          out.push({ chord: e.chord, dur: e.dur - Math.min(1, e.dur / 2) }, { chord: app, dur: Math.min(1, e.dur / 2) });
          changes.push(`${sym(next.chord)} 앞에 반음 위 ${sym(app)}(평행 접근)`);
        } else out.push(e);
      });
      ev = out;
      break;
    }
    case 'sus': {
      const out: TEvent[] = [];
      ev.forEach((e, i) => {
        if (isDominantQuality(e.chord.quality) || (degreeOf(k, e.chord.root).deg === 5 && triadKind(e.chord) === 'maj')) {
          if (e.dur >= 2) {
            const s: Chord = { root: e.chord.root, quality: isDominantQuality(e.chord.quality) ? '7sus4' : 'sus4', alts: [] };
            out.push({ chord: s, dur: e.dur / 2 }, { chord: e.chord, dur: e.dur / 2 });
            changes.push(`${i + 1}번째 ${sym(e.chord)} 앞 절반을 ${sym(s)}로(4음이 3음으로 해결)`);
            return;
          }
        }
        out.push(e);
      });
      ev = out;
      break;
    }
  }
  if (!changes.length) changes.push('이 진행에는 이 기법을 적용할 자리가 없다.');
  return { id, ko: meta.ko, events: ev, changes };
}
