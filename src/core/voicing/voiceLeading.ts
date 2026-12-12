// 두 보이싱 사이의 성부 진행 분석. 판정은 "규칙 위반"이 아니라 관찰 + 문맥 설명으로 돌려준다.
import { type Pitch, midiOf, pitchName } from '../theory/pitch';
import { betweenPitches, ivName, simpleNum, quality } from '../theory/interval';

export type Motion = 'static' | 'step' | 'leap' | 'large-leap';
export interface VoiceMove { voice: number; from: Pitch; to: Pitch; semis: number; motion: Motion }
export interface VLIssue { kind: 'parallel-fifth' | 'parallel-octave' | 'hidden-fifth' | 'hidden-octave' | 'crossing' | 'overlap' | 'large-leap' | 'augmented-leap'; voices: number[]; detail: string; severity: 'info' | 'warn' }
export interface VLReport { moves: VoiceMove[]; commonTones: number; totalMotion: number; issues: VLIssue[]; contrary: number; similar: number; oblique: number }

const VOICE_NAMES = ['베이스', '테너', '알토', '소프라노', '5성', '6성', '7성'];
export const voiceName = (i: number, n: number) => (n === 4 ? VOICE_NAMES[i] : i === 0 ? '베이스' : i === n - 1 ? '최상성' : `${i + 1}성`);

/** 성부 수가 다르면 가장 가까운 음끼리 짝짓는다(최소 비용 단조 매칭) */
export function matchVoices(a: Pitch[], b: Pitch[]): [Pitch, Pitch][] {
  const A = a.slice().sort((x, y) => midiOf(x) - midiOf(y));
  const B = b.slice().sort((x, y) => midiOf(x) - midiOf(y));
  if (A.length === B.length) return A.map((p, i) => [p, B[i]]);
  // 짧은 쪽의 각 성부를 긴 쪽에 순서를 지키며 대응 (DP)
  const [S, L, flip] = A.length < B.length ? [A, B, false] : [B, A, true];
  const n = S.length, m = L.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity));
  const ch: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let j = 0; j <= m; j++) dp[0][j] = 0;
  for (let i = 1; i <= n; i++) for (let j = i; j <= m; j++) {
    const take = dp[i - 1][j - 1] + Math.abs(midiOf(S[i - 1]) - midiOf(L[j - 1]));
    const skip = dp[i][j - 1];
    if (take <= skip) { dp[i][j] = take; ch[i][j] = 1; } else { dp[i][j] = skip; ch[i][j] = 0; }
  }
  const pairs: [Pitch, Pitch][] = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (ch[i][j] === 1) { pairs.unshift(flip ? [L[j - 1], S[i - 1]] : [S[i - 1], L[j - 1]]); i--; j--; } else j--;
  }
  return pairs;
}

export function analyzeVoiceLeading(a: Pitch[], b: Pitch[]): VLReport {
  const pairs = matchVoices(a, b);
  const n = pairs.length;
  const moves: VoiceMove[] = pairs.map(([f, t], i) => {
    const s = midiOf(t) - midiOf(f);
    const abs = Math.abs(s);
    return { voice: i, from: f, to: t, semis: s, motion: abs === 0 ? 'static' : abs <= 2 ? 'step' : abs <= 7 ? 'leap' : 'large-leap' };
  });
  const issues: VLIssue[] = [];
  let contrary = 0, similar = 0, oblique = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const [fi, ti] = pairs[i], [fj, tj] = pairs[j];
    const di = midiOf(ti) - midiOf(fi), dj = midiOf(tj) - midiOf(fj);
    if (di === 0 && dj === 0) continue;
    if (di === 0 || dj === 0) oblique++;
    else if (Math.sign(di) === Math.sign(dj)) similar++;
    else contrary++;
    const before = Math.abs(midiOf(fj) - midiOf(fi)) % 12;
    const after = Math.abs(midiOf(tj) - midiOf(ti)) % 12;
    const sameDir = di !== 0 && dj !== 0 && Math.sign(di) === Math.sign(dj);
    const label = `${voiceName(i, n)}–${voiceName(j, n)}`;
    const ivAfter = betweenPitches(midiOf(ti) <= midiOf(tj) ? ti : tj, midiOf(ti) <= midiOf(tj) ? tj : ti);
    const perfectFifthAfter = simpleNum(ivAfter.num) === 5 && quality({ num: simpleNum(ivAfter.num), semis: ivAfter.semis % 12 }) === 'P';
    if (sameDir && before === 7 && after === 7 && perfectFifthAfter) {
      issues.push({ kind: 'parallel-fifth', voices: [i, j], severity: 'warn', detail: `${label}: 완전5도에서 완전5도로 같은 방향(병행 5도). 4성부 클래식 화성에서는 피하지만, 록 파워 코드나 병행 화음 기법에서는 의도된 소리다.` });
    }
    if (sameDir && before === 0 && after === 0 && midiOf(fi) !== midiOf(fj)) {
      issues.push({ kind: 'parallel-octave', voices: [i, j], severity: 'warn', detail: `${label}: 옥타브(또는 동음)에서 옥타브로 병행. 성부의 독립성이 사라진다. 팝에서 멜로디를 옥타브로 겹치는 경우는 의도된 더블링이다.` });
    }
    const outer = i === 0 && j === n - 1;
    if (outer && sameDir && (after === 7 || after === 0) && before !== after && Math.abs(dj) > 2) {
      issues.push({ kind: after === 7 ? 'hidden-fifth' : 'hidden-octave', voices: [i, j], severity: 'info', detail: `${label}: 바깥 성부가 같은 방향으로 움직여 ${after === 7 ? '완전5도' : '옥타브'}에 도착하고 위 성부가 도약한다(은복 ${after === 7 ? '5' : '8'}도). 엄격한 성부 작법에서만 문제 삼는다.` });
    }
    if (midiOf(ti) > midiOf(tj)) issues.push({ kind: 'crossing', voices: [i, j], severity: 'info', detail: `${label}: 아래 성부가 위 성부보다 높아졌다(성부 교차).` });
    else if (midiOf(ti) > midiOf(fj) || midiOf(tj) < midiOf(fi)) {
      if (j === i + 1) issues.push({ kind: 'overlap', voices: [i, j], severity: 'info', detail: `${label}: 한 성부가 이웃 성부의 직전 음을 넘어섰다(성부 겹침).` });
    }
  }
  moves.forEach((m) => {
    const abs = Math.abs(m.semis);
    const ivl = betweenPitches(m.semis >= 0 ? m.from : m.to, m.semis >= 0 ? m.to : m.from);
    const q = quality({ num: simpleNum(ivl.num), semis: ivl.semis % 12 + (simpleNum(ivl.num) === 1 && ivl.semis % 12 === 0 ? 0 : 0) });
    if (abs > 7 && m.voice !== 0) issues.push({ kind: 'large-leap', voices: [m.voice], severity: 'info', detail: `${voiceName(m.voice, n)}: ${pitchName(m.from)}→${pitchName(m.to)} ${ivName(ivl)} 도약. 선율적 표현이라면 문제없지만 안쪽 성부라면 가까운 음을 고려해 보자.` });
    if (q === 'A' && abs > 2 && m.voice !== 0) issues.push({ kind: 'augmented-leap', voices: [m.voice], severity: 'info', detail: `${voiceName(m.voice, n)}: 증음정 도약(${ivName(ivl)}). 노래하기 어렵다.` });
  });
  const commonTones = moves.filter((m) => m.semis === 0).length;
  const totalMotion = moves.reduce((a, m) => a + Math.abs(m.semis), 0);
  return { moves, commonTones, totalMotion, issues, contrary, similar, oblique };
}
