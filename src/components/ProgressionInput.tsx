// 진행 입력기: 기호 텍스트 + 다이아토닉/차용 팔레트 클릭 + 재생
import { type Chord, chordSymbol } from '../core/harmony/chord';
import { chordFromRoman } from '../core/harmony/roman';
import type { Key } from '../core/theory/key';
import { parseList } from '../exercises/composition';
import { voiceProgression, midis } from '../core/voicing/voicing';
import { audio } from '../audio/engine';
import { useHighlight } from '../state/stores';

const PAL_MAJOR = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'V7/ii', 'V7/iii', 'V7/IV', 'V7/V', 'V7/vi', 'iv', '♭VI', '♭VII', '♭III', 'II', '♭II7', '♯i°7', 'III', 'Vsus4', 'Iadd9'];
const PAL_MINOR = ['i', 'ii°', 'III', 'iv', 'v', 'V', 'VI', 'VII', 'i7', 'iiø7', 'IIImaj7', 'iv7', 'V7', 'VImaj7', 'VII7', 'vii°7', 'IV', 'N6', '♭II', 'Ger+6', 'V7/iv', 'V7/III'];

export function playChords(chords: Chord[]) {
  const vs = voiceProgression(chords, { style: 'piano', smooth: true });
  return audio.play(vs.map((v, i) => ({ beat: i * 2, dur: 2, midis: midis(v), part: 'chord' as const, index: i })), { bpm: 92, beatsPerBar: 4, onStep: (e) => useHighlight.getState().set(e.midis, chordSymbol(chords[e.index ?? 0])) });
}

export function ProgressionInput({ k, value, onChange, max = 12 }: { k: Key; value: string; onChange: (s: string) => void; max?: number }) {
  const { chords, bad } = parseList(value);
  const add = (rn: string) => { if (chords.length >= max) return; const c = chordFromRoman(k, rn); onChange((value.trim() + ' ' + chordSymbol(c, { ascii: true })).trim()); audio.playNotes(midis(voiceProgression([c], { style: 'piano' })[0])); };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className="field grow font-mono" value={value} onChange={(e) => onChange(e.target.value)} placeholder="예: Fmaj7 G7 Em7 Am" aria-label="코드 진행 입력" />
        <button className="btn" onClick={() => onChange(value.trim().split(/\s+/).slice(0, -1).join(' '))} disabled={!value.trim()}>⌫</button>
        <button className="btn" onClick={() => onChange('')}>지우기</button>
        <button className="btn" onClick={() => playChords(chords)} disabled={!chords.length}>▶</button>
      </div>
      {bad.length > 0 && <p className="text-sm text-bad">읽을 수 없는 기호: {bad.join(', ')}</p>}
      <div className="flex flex-wrap gap-1">{(k.mode === 'major' ? PAL_MAJOR : PAL_MINOR).map((rn) => { const c = chordFromRoman(k, rn); return <button key={rn} onClick={() => add(rn)} className="rounded-md border border-line bg-bg px-1.5 py-0.5 text-xs hover:border-glow" title={rn}><b>{chordSymbol(c)}</b> <span className="font-mono text-sub">{rn}</span></button>; })}</div>
      <p className="text-[11px] text-sub">기호를 직접 입력하거나 팔레트를 눌러 추가하세요. ({chords.length}개)</p>
    </div>
  );
}
