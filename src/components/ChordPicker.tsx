// 화음 입력기: 기호를 직접 치거나, 근음·품질·텐션·베이스를 고르거나, 로마 숫자로 넣는다.
import { useEffect, useState } from 'react';
import { type Chord, QUALITIES, chordSymbol, tryParseChord, chordToneInfo, type Alteration, chordIntervals } from '../core/harmony/chord';
import { type Key, keyScale } from '../core/theory/key';
import { noteName, parseNote } from '../core/theory/pitch';
import { chordFromRoman, romanNumeral } from '../core/harmony/roman';
import { playChord } from './ui';

const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B', 'Cb', 'E#', 'Fb', 'B#'];
const ALTS: Alteration[] = ['b9', '9', '#9', '11', '#11', 'b13', '13', 'b5', '#5', 'no3', 'no5'];
const GROUPS: { label: string; ids: string[] }[] = [
  { label: '3화음', ids: ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4', '5'] },
  { label: '6·7화음', ids: ['6', 'm6', '69', 'maj7', 'm7', '7', 'mMaj7', 'm7b5', 'dim7', 'augMaj7', 'aug7', '7sus4'] },
  { label: '확장·변화', ids: ['add9', 'madd9', 'add11', 'maj9', 'm9', '9', '9sus4', '11', 'm11', 'maj11', '13', 'maj13', 'm13', '7b9', '7s9', '7s11', '7b13', '7b5', 'maj7s11', '7alt', '7b9b13'] },
];

export function ChordPicker({ value, onChange, k, compact = false }: { value?: Chord; onChange: (c: Chord) => void; k: Key; compact?: boolean }) {
  const [text, setText] = useState(value ? chordSymbol(value, { ascii: true }) : '');
  const [roman, setRoman] = useState('');
  const [err, setErr] = useState('');
  const c = value ?? { root: k.tonic, quality: 'maj', alts: [] };
  useEffect(() => { if (value) setText(chordSymbol(value, { ascii: true })); }, [value]);
  const commit = (n: Chord) => { onChange(n); playChord(n); };
  const tones = chordToneInfo(c);
  const scale = keyScale(k);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); const p = tryParseChord(text); if (p) { setErr(''); commit(p); } else setErr('코드 기호를 해석할 수 없습니다. 예: Cmaj7, F#m7b5, G7(b9)/B'); }}>
          <input aria-label="코드 기호" className="field w-40 font-mono" value={text} onChange={(e) => setText(e.target.value)} placeholder="예: Fmaj7/A" />
          <button className="btn">적용</button>
        </form>
        <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); try { const n = chordFromRoman(k, roman); setErr(''); commit(n); } catch (x) { setErr((x as Error).message); } }}>
          <input aria-label="로마 숫자" className="field w-32 font-mono" value={roman} onChange={(e) => setRoman(e.target.value)} placeholder="예: V7/V, bVI" />
          <button className="btn">로마 숫자로</button>
        </form>
      </div>
      {err && <p className="text-sm text-bad">{err}</p>}
      <div>
        <div className="label mb-1">근음 (조 안의 음은 밝게)</div>
        <div className="flex flex-wrap gap-1">
          {ROOTS.map((r) => {
            const n = parseNote(r);
            const inKey = scale.some((s) => s.letter === n.letter && s.acc === n.acc);
            const on = c.root.letter === n.letter && c.root.acc === n.acc;
            if (compact && !inKey && !on && /[EB]#|[CF]b|B#/.test(r)) return null;
            return <button key={r} onClick={() => commit({ ...c, root: n, bass: undefined })} className={`min-w-9 rounded-md border px-1.5 py-1 text-sm ${on ? 'border-glow bg-accent text-white' : inKey ? 'border-line bg-panel' : 'border-line/60 bg-bg text-sub'}`}>{noteName(n)}</button>;
          })}
        </div>
      </div>
      {GROUPS.map((g) => (
        <div key={g.label}>
          <div className="label mb-1">{g.label}</div>
          <div className="flex flex-wrap gap-1">
            {g.ids.map((id) => { const q = QUALITIES.find((x) => x.id === id)!; return (
              <button key={id} title={q.ko} onClick={() => commit({ ...c, quality: id, alts: [] })} className={`rounded-md border px-2 py-1 text-sm ${c.quality === id ? 'border-glow bg-accent text-white' : 'border-line bg-surface hover:bg-panel'}`}>{noteName(c.root)}{q.symbol || ''}</button>
            ); })}
          </div>
        </div>
      ))}
      <div>
        <div className="label mb-1">텐션·변화음</div>
        <div className="flex flex-wrap gap-1">
          {ALTS.map((a) => { const on = c.alts.includes(a); return (
            <button key={a} onClick={() => commit({ ...c, alts: on ? c.alts.filter((x) => x !== a) : [...c.alts, a] })} className={`rounded-md border px-2 py-1 text-sm ${on ? 'border-glow bg-accent text-white' : 'border-line bg-surface hover:bg-panel'}`}>{a.replace('b', '♭').replace('#', '♯')}</button>
          ); })}
        </div>
      </div>
      <div>
        <div className="label mb-1">베이스 / 전위</div>
        <div className="flex flex-wrap gap-1">
          <button onClick={() => commit({ ...c, bass: undefined })} className={`rounded-md border px-2 py-1 text-sm ${!c.bass ? 'border-glow bg-accent text-white' : 'border-line bg-surface'}`}>기본위치</button>
          {chordIntervals(c).filter((i) => i.num !== 1).slice(0, 4).map((i, n) => { const t = tones.find((x) => x.interval.num === i.num && x.interval.semis === i.semis); if (!t) return null; return (
            <button key={n} onClick={() => commit({ ...c, bass: t.note })} className={`rounded-md border px-2 py-1 text-sm ${c.bass && c.bass.letter === t.note.letter && c.bass.acc === t.note.acc ? 'border-glow bg-accent text-white' : 'border-line bg-surface'}`}>/{noteName(t.note)} ({t.degree})</button>
          ); })}
          <select aria-label="다른 베이스음" className="field" value="" onChange={(e) => e.target.value && commit({ ...c, bass: parseNote(e.target.value) })}>
            <option value="">다른 베이스음…</option>
            {scale.map((n) => <option key={noteName(n)} value={noteName(n, 'ascii')}>/{noteName(n)}</option>)}
          </select>
        </div>
      </div>
      <p className="text-sm text-sub">현재: <b className="text-text">{chordSymbol(c)}</b> · {romanNumeral(k, c)} · 구성음 {tones.map((t) => `${noteName(t.note)}(${t.degree})`).join(' ')}</p>
    </div>
  );
}
