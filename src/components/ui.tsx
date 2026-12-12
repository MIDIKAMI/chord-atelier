// 작은 공용 UI 조각들
import { type ReactNode, useState } from 'react';
import { type Key, PICK_MAJOR, PICK_MINOR, keyName } from '../core/theory/key';
import { parseNote, noteName } from '../core/theory/pitch';
import { type Interpretation, CATEGORY_KO, FN_KO, type Fn } from '../core/harmony/roman';
import { type Chord, chordSymbol, chordTones, chordPcs } from '../core/harmony/chord';
import { voice } from '../core/voicing/voicing';
import { midiOf } from '../core/theory/pitch';
import { audio } from '../audio/engine';
import { useHighlight } from '../state/stores';

export function KeySelect({ value, onChange, className = '' }: { value: Key; onChange: (k: Key) => void; className?: string }) {
  const list = value.mode === 'major' ? PICK_MAJOR : PICK_MINOR;
  const cur = noteName(value.tonic, 'ascii');
  const opts = list.includes(cur) ? list : [cur, ...list];
  return (
    <span className={`inline-flex gap-1 ${className}`}>
      <select aria-label="으뜸음" className="field" value={cur} onChange={(e) => onChange({ tonic: parseNote(e.target.value), mode: value.mode })}>
        {opts.map((t) => <option key={t} value={t}>{noteName(parseNote(t))}</option>)}
      </select>
      <select aria-label="장조/단조" className="field" value={value.mode} onChange={(e) => {
        const mode = e.target.value as Key['mode'];
        const l2 = mode === 'major' ? PICK_MAJOR : PICK_MINOR;
        const t = l2.includes(cur) ? cur : l2.find((x) => parseNote(x).letter === value.tonic.letter) ?? 'C';
        onChange({ tonic: parseNote(t), mode });
      }}>
        <option value="major">장조</option><option value="minor">단조</option>
      </select>
    </span>
  );
}

export const FN_COLOR: Record<Fn | '?', string> = { T: 'var(--color-fn-t)', SD: 'var(--color-fn-sd)', D: 'var(--color-fn-d)', '?': 'var(--color-fn-c)' };
export const fnOf = (i?: Interpretation): Fn | '?' => (i?.functions[0] ?? '?');

export function FnBadge({ i }: { i?: Interpretation }) {
  if (!i) return null;
  const f = fnOf(i);
  return <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-black" style={{ background: FN_COLOR[f] }}>{f === '?' ? '비기능' : i.functions.map((x) => FN_KO[x]).join('/')}</span>;
}

export function Conf({ c }: { c: 'high' | 'medium' | 'low' }) {
  const t = { high: '확실', medium: '가능성 높음', low: '불확실' }[c];
  return <span className={`text-[11px] font-semibold conf-${c}`}>● {t}</span>;
}

export function InterpretationList({ list }: { list: Interpretation[] }) {
  return (
    <ul className="space-y-2">
      {list.map((i, n) => (
        <li key={n} className="rounded-lg border border-line bg-bg/60 p-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-base font-semibold text-glow">{i.roman}</span>
            <FnBadge i={i} />
            <span className="chip">{CATEGORY_KO[i.category]}{i.source ? ` · ${i.source}` : ''}</span>
            <Conf c={i.confidence} />
          </div>
          <ul className="mt-1.5 list-disc pl-5 text-[13px] leading-6 text-sub">{i.reasons.map((r, k) => <li key={k}>{r}</li>)}</ul>
        </li>
      ))}
    </ul>
  );
}

/** 화음을 바로 들려주고 건반에 표시 */
export function playChord(c: Chord, opts: { style?: 'block' | 'arpUp' | 'strum'; center?: number; voicing?: Parameters<typeof voice>[1]['style'] } = {}) {
  const v = voice(c, { style: opts.voicing ?? 'piano', center: opts.center ?? 62 });
  const m = v.map(midiOf);
  audio.playNotes(m, { style: opts.style ?? 'block', dur: 1.8 });
  useHighlight.getState().set(m, chordSymbol(c));
  return m;
}

export function ChordButton({ chord, sub, onClick, active, title }: { chord: Chord; sub?: ReactNode; onClick?: () => void; active?: boolean; title?: string }) {
  return (
    <button title={title} onClick={() => { playChord(chord); onClick?.(); }} className={`flex min-w-16 flex-col items-center rounded-lg border px-2 py-1.5 transition ${active ? 'border-glow bg-accent/40' : 'border-line bg-surface hover:border-glow/60 hover:bg-panel'}`}>
      <span className="font-semibold">{chordSymbol(chord)}</span>
      {sub && <span className="text-[11px] text-sub">{sub}</span>}
    </button>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="scroll-thin flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${value === t.id ? 'border-glow text-text' : 'border-transparent text-sub hover:text-text'}`}>{t.label}</button>
      ))}
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center gap-2"><h2 className="h2">{title}</h2><div className="ml-auto flex gap-2">{right}</div></div>
      {children}
    </section>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-end gap-3">
      <div><h1 className="h1">{title}</h1>{sub && <p className="mt-1 text-sm text-sub">{sub}</p>}</div>
      <div className="ml-auto flex flex-wrap gap-2">{right}</div>
    </header>
  );
}

export const tonesText = (c: Chord) => chordTones(c).map((n) => noteName(n)).join(' ');
export const keyLabel = keyName;
export const pcsOf = chordPcs;

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const show = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); };
  const node = msg ? <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-glow/50 bg-panel px-4 py-2 text-sm shadow-xl">{msg}</div> : null;
  return { show, node };
}

/** 파일 다운로드 */
export function download(name: string, data: BlobPart, type: string) {
  const blob = new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
