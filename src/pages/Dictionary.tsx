// Chord Dictionary: 모든 품질 × 모든 근음, 구성음·음정 구조·보이싱·기능·텐션·청취
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QUALITIES, type Chord, chordSymbol, chordToneInfo, tryParseChord, type Family } from '../core/harmony/chord';
import { tensionsFor } from '../core/harmony/tension';
import { noteName, parseNote, midiOf } from '../core/theory/pitch';
import { ivNameKo, between } from '../core/theory/interval';
import { voice, VOICING_STYLES, type VoicingStyle } from '../core/voicing/voicing';
import { interpret, CATEGORY_KO } from '../core/harmony/roman';
import { PICK_MAJOR, PICK_MINOR, key as mkKey, keyName } from '../core/theory/key';
import { StaffNotation } from '../components/StaffNotation';
import { PianoKeyboard } from '../components/PianoKeyboard';
import { PageHeader, Section, FnBadge, useToast } from '../components/ui';
import { audio, INSTRUMENTS, type InstrumentId } from '../audio/engine';
import { useHighlight, useLab } from '../state/stores';
import { favoritesDb } from '../storage/db';
import { fromChord, uid, beatsPerBar } from '../model/project';

const FAMILY_KO: Record<Family, string> = { triad: '3화음', seventh: '7화음', sixth: '6화음', sus: '서스펜디드', add: '애드', extended: '확장', altered: '변화(얼터드)', power: '파워' };
const ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const PROGRESSIONS: Record<string, string[]> = {
  maj: ['I–IV–V–I 의 I, IV, V', 'IV–V–iii–vi(J-POP의 IV)', 'vi–IV–I–V'],
  min: ['ii–V–I 의 ii(m7로 쓰면 더 일반적)', 'vi–IV–I–V 의 vi', 'i–♭VI–♭VII–i'],
  '7': ['V7–I(정격종지)', 'V7/V–V7–I(부속 도미넌트)', 'I7–IV7–V7(블루스)'],
  maj7: ['Imaj7–vi7–ii7–V7', 'IVmaj7–V7–iii7–vi7'], m7: ['ii7–V7–Imaj7', 'iii7–vi7–ii7–V7'], m7b5: ['iiø7–V7–i(단조 투파이브)', 'viiø7–iii7(장조)'],
  dim7: ['I–♯I°7–ii7(경과)', 'vii°7–i(단조)'], sus4: ['Vsus4–V–I'], '7sus4': ['V7sus4–V7–I'], add9: ['Iadd9–Vadd9/VII–vi7(피아노 발라드)'], aug: ['I–I+–vi/I(크로매틱 상행 라인)'],
};

export default function Dictionary() {
  const [root, setRoot] = useState('C');
  const [qid, setQid] = useState('maj7');
  const [search, setSearch] = useState('');
  const [style, setStyle] = useState<VoicingStyle>('close');
  const [inst, setInst] = useState<InstrumentId>('acousticPiano');
  const [inv, setInv] = useState(0);
  const toast = useToast();
  const nav = useNavigate();
  const hl = useHighlight();
  const searched = tryParseChord(search);
  const chord: Chord = useMemo(() => {
    const base: Chord = searched ?? { root: parseNote(root), quality: qid, alts: [] };
    if (!searched && inv > 0) {
      const info = chordToneInfo(base);
      const t = info[Math.min(inv, info.length - 1)];
      if (t) return { ...base, bass: t.note };
    }
    return base;
  }, [root, qid, searched, inv]);
  const q = QUALITIES.find((x) => x.id === chord.quality)!;
  const info = chordToneInfo(chord);
  const v = voice(chord, { style, center: 62 });
  const m = v.map(midiOf);
  const play = (style2: 'block' | 'arpUp' = 'block') => { audio.playNotes(m, { style: style2, instrument: inst, dur: 2, rate: 0.22 }); hl.set(m, chordSymbol(chord)); };
  // 이 코드가 다이아토닉인 조 찾기
  const keysWith = useMemo(() => {
    const out: { k: string; roman: string; fn: ReturnType<typeof interpret>[0] }[] = [];
    for (const [list, mode] of [[PICK_MAJOR, 'major'], [PICK_MINOR, 'minor']] as const) for (const t of list) {
      const k = mkKey(t, mode);
      const ip = interpret(k, { ...chord, bass: undefined })[0];
      if (ip.category === 'diatonic') out.push({ k: keyName(k), roman: ip.roman, fn: ip });
    }
    return out;
  }, [chord]);
  const families = [...new Set(QUALITIES.map((x) => x.family))];
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="코드 사전" sub={`${QUALITIES.length}가지 화음 품질 × 모든 근음. 철자(이명동음)까지 정확하게 계산합니다.`}
        right={<input className="field w-56 font-mono" aria-label="코드 기호 검색" placeholder="기호로 찾기: F#m7b5, G7(b9)/B" value={search} onChange={(e) => setSearch(e.target.value)} />} />
      {search && !searched && <p className="text-sm text-bad">“{search}”를 코드 기호로 읽을 수 없습니다.</p>}
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="card space-y-3 p-3">
          <div>
            <div className="label mb-1">근음</div>
            <div className="flex flex-wrap gap-1">{ROOTS.map((r) => <button key={r} onClick={() => { setRoot(r); setSearch(''); }} className={`min-w-9 rounded-md border px-1.5 py-1 text-sm ${root === r && !searched ? 'border-glow bg-accent' : 'border-line bg-bg'}`}>{noteName(parseNote(r))}</button>)}</div>
          </div>
          {families.map((f) => (
            <div key={f}>
              <div className="label mb-1">{FAMILY_KO[f]}</div>
              <div className="flex flex-wrap gap-1">{QUALITIES.filter((x) => x.family === f).map((x) => (
                <button key={x.id} title={x.ko} onClick={() => { setQid(x.id); setSearch(''); setInv(0); }} className={`rounded-md border px-2 py-1 text-sm ${qid === x.id && !searched ? 'border-glow bg-accent' : 'border-line bg-bg hover:bg-panel'}`}>{x.symbol || 'maj'}</button>
              ))}</div>
            </div>
          ))}
        </div>
        <div className="space-y-4 min-w-0">
          <Section title={`${chordSymbol(chord)} · ${q.ko}`} right={<>
            <button className="btn" onClick={async () => { const on = await favoritesDb.toggle({ id: 'chord:' + chordSymbol(chord, { ascii: true }), type: 'chord', label: chordSymbol(chord), value: chordSymbol(chord, { ascii: true }), at: Date.now() }); toast.show(on ? '즐겨찾기에 추가' : '즐겨찾기에서 뺌'); }}>☆ 즐겨찾기</button>
            <button className="btn" onClick={() => { const lab = useLab.getState(); const p = lab.project; const end = p.chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0); lab.update((x) => ({ ...x, chords: [...x.chords, { id: uid(), chord: fromChord(chord), start: end, dur: beatsPerBar(p), voicing: { style: 'auto', octaveShift: 0 } }] })); toast.show('진행 랩의 끝에 추가했습니다'); }}>진행 랩에 추가</button>
            <button className="btn" onClick={() => nav('/voicing')}>보이싱 연구</button>
          </>}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 text-sm">
                <div><span className="label">구성음</span><div className="mt-1 flex flex-wrap gap-1.5">{info.map((t, i) => (
                  <button key={i} className="rounded-md border border-line bg-bg px-2 py-1" onClick={() => audio.playNotes([midiOf({ ...t.note, octave: 4 })], { instrument: inst })} title="이 음만 듣기">
                    <b>{noteName(t.note)}</b> <span className="text-[11px] text-sub">{t.degree}</span>
                  </button>))}</div></div>
                <div><span className="label">인터벌 구조</span><p className="mt-1">{info.map((t) => ivNameKo(t.interval)).join(' · ')}</p>
                  <p className="text-[12px] text-sub">이웃한 음 사이: {info.slice(1).map((t, i) => ivNameKo(between(info[i].note, t.note))).join(' → ')}</p></div>
                <div><span className="label">기호</span><p className="mt-1 font-mono">{chordSymbol(chord)} · ASCII {chordSymbol(chord, { ascii: true })} · 별칭 {q.aliases.slice(0, 4).map((a) => noteName(chord.root, 'ascii') + a).join(', ')}</p></div>
                <div><span className="label">음향적 특징</span><p className="mt-1 leading-6">{q.character}</p></div>
                <div><span className="label">주요 사용 사례</span><p className="mt-1 leading-6">{q.usage}</p></div>
                {q.omittable && <p className="text-[12px] text-sub">실제 연주에서 흔히 빼는 음: {q.omittable.map((n) => `${n}음`).join(', ')}</p>}
                {(PROGRESSIONS[q.id] ?? []).length > 0 && <div><span className="label">어울리는 진행</span><ul className="mt-1 list-disc pl-5">{PROGRESSIONS[q.id].map((x) => <li key={x}>{x}</li>)}</ul></div>}
              </div>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button className="btn-accent" onClick={() => play('block')}>▶ 화음</button>
                  <button className="btn" onClick={() => play('arpUp')}>▶ 한 음씩</button>
                  <select className="field" aria-label="악기" value={inst} onChange={(e) => setInst(e.target.value as InstrumentId)}>{INSTRUMENTS.map((i) => <option key={i.id} value={i.id}>{i.ko}</option>)}</select>
                </div>
                <div className="flex flex-wrap gap-1">{VOICING_STYLES.map((s) => <button key={s.id} title={s.desc} onClick={() => setStyle(s.id)} className={`rounded-md border px-2 py-1 text-xs ${style === s.id ? 'border-glow bg-accent' : 'border-line bg-bg'}`}>{s.ko}</button>)}</div>
                {!searched && <div className="flex flex-wrap gap-1 text-xs">{['기본', '1전위', '2전위', '3전위'].slice(0, Math.min(4, info.length)).map((l, i) => <button key={l} onClick={() => setInv(i)} className={`rounded-md border px-2 py-1 ${inv === i ? 'border-glow bg-accent' : 'border-line bg-bg'}`}>{l}</button>)}</div>}
                <div className="overflow-x-auto scroll-thin"><StaffNotation columns={[{ pitches: v, top: chordSymbol(chord) }]} colWidth={110} /></div>
              </div>
            </div>
            <div className="mt-3"><PianoKeyboard highlight={hl.notes.length ? hl.notes : m} bass={Math.min(...m)} label={VOICING_STYLES.find((s) => s.id === style)!.ko + ' 보이싱'} /></div>
          </Section>
          <div className="grid gap-4 md:grid-cols-2">
            <Section title="텐션과 어보이드 노트">
              <table className="w-full text-sm"><tbody>{tensionsFor(chord).map((t) => (
                <tr key={t.label} className="border-t border-line"><td className="p-1 font-semibold">{t.label}</td><td className="p-1">{noteName(t.note)}</td>
                  <td className="p-1"><span className={t.status === 'available' ? 'text-ok' : t.status === 'avoid' ? 'text-bad' : 'text-sub'}>{{ available: '사용 가능', avoid: '어보이드', chromatic: '조 밖/특수', 'chord-tone': '구성음' }[t.status]}</span></td>
                  <td className="p-1 text-[12px] text-sub">{t.reason}</td></tr>))}</tbody></table>
              <p className="mt-2 text-[12px] text-sub">판정은 화음 단독 기준입니다. 조 안에서의 판정은 진행 랩의 분석을 쓰세요.</p>
            </Section>
            <Section title="화성적 기능 (이 화음이 다이아토닉인 조)">
              {keysWith.length ? <ul className="space-y-1 text-sm">{keysWith.map((x) => <li key={x.k} className="flex items-center gap-2"><span className="w-24">{x.k}</span><span className="font-mono text-glow">{x.roman}</span><FnBadge i={x.fn} /><span className="text-[11px] text-sub">{CATEGORY_KO[x.fn.category]}</span></li>)}</ul>
                : <p className="text-sm text-sub">어느 장조·단조에도 다이아토닉으로 속하지 않는 화음입니다. 부속 도미넌트, 차용, 변화화음으로 쓰입니다.</p>}
            </Section>
          </div>
        </div>
      </div>
    </div>
  );
}
