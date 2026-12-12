// Modulation Lab
import { useMemo, useState } from 'react';
import { type Key, key as mkKey, keyName, relative, parallel, dominantKey } from '../core/theory/key';
import { commonChords, modulationRoute, MOD_TYPES, type ModType, relationOf, diatonicChords } from '../core/modulation/modulation';
import { chordSymbol } from '../core/harmony/chord';
import { iv, transpose } from '../core/theory/interval';
import { KeySelect, PageHeader, Section, playChord, useToast } from '../components/ui';
import { StaffNotation } from '../components/StaffNotation';
import { voiceProgression, midis } from '../core/voicing/voicing';
import { audio } from '../audio/engine';
import { useLab, useHighlight } from '../state/stores';
import { fromChord, uid, projectKey } from '../model/project';
import { FN_KO } from '../core/harmony/roman';
import { useNavigate } from 'react-router-dom';

export default function Modulation() {
  const lab = useLab();
  const [from, setFrom] = useState<Key>(projectKey(lab.project));
  const [to, setTo] = useState<Key>(mkKey('D'));
  const [type, setType] = useState<ModType>('pivot');
  const toast = useToast();
  const nav = useNavigate();
  const cc = useMemo(() => commonChords(from, to, true), [from, to]);
  const route = useMemo(() => modulationRoute(from, to, type), [from, to, type]);
  const vs = voiceProgression(route.chords, { style: 'piano', smooth: true });
  const play = (chords = route.chords, voicings = vs) => audio.play(voicings.map((v, i) => ({ beat: i * 2, dur: 2, midis: midis(v), part: 'chord' as const, index: i })), { bpm: 84, beatsPerBar: 4, instrument: lab.project.instrument, onStep: (e) => useHighlight.getState().set(e.midis, chordSymbol(chords[e.index ?? 0])) });
  const quick: [string, Key][] = [['관계조', relative(from)], ['병행조', parallel(from)], ['딸림조', dominantKey(from)], ['반음 위', { tonic: transpose(from.tonic, iv('m2')), mode: from.mode }], ['온음 위', { tonic: transpose(from.tonic, iv('M2')), mode: from.mode }], ['단3도 위', { tonic: transpose(from.tonic, iv('m3')), mode: from.mode }]];
  return (
    <div className="space-y-4">
      {toast.node}
      <PageHeader title="전조 랩" sub="두 조 사이의 공통화음, 피벗 후보, 유형별 전조 경로를 계산하고 들어 봅니다." />
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <span className="label">현재 조</span><KeySelect value={from} onChange={setFrom} />
        <span className="text-sub">→</span>
        <span className="label">목표 조</span><KeySelect value={to} onChange={setTo} />
        <span className="chip">관계: {relationOf(from, to)}</span>
        <div className="flex flex-wrap gap-1">{quick.map(([l, k]) => <button key={l} className="btn-ghost" onClick={() => setTo(k)}>{l}</button>)}</div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title={`공통화음 ${cc.length}개 (피벗 추천순)`}>
          {cc.length ? (
            <table className="w-full text-sm"><thead><tr className="text-left text-[11px] text-sub"><th>화음</th><th>{keyName(from)}</th><th>{keyName(to)}</th><th>근거</th></tr></thead><tbody>
              {cc.map((c) => (
                <tr key={c.symbol} className="border-t border-line"><td className="p-1"><button className="font-semibold text-glow" onClick={() => playChord(c.chord)}>{c.symbol}</button></td>
                  <td className="p-1 font-mono">{c.romanFrom} <span className="text-[11px] text-sub">{c.fnFrom.map((f) => FN_KO[f]).join('/')}</span></td>
                  <td className="p-1 font-mono">{c.romanTo} <span className="text-[11px] text-sub">{c.fnTo.map((f) => FN_KO[f]).join('/')}</span></td>
                  <td className="p-1 text-[12px] text-sub">{c.reasons.join(' ')}</td></tr>))}
            </tbody></table>
          ) : <p className="text-sm text-sub">공통 다이아토닉 화음이 없습니다. 먼 조이므로 도미넌트, 공통음, 직접 전조를 쓰세요.</p>}
        </Section>
        <Section title="두 조의 다이아토닉 화음">
          {[from, to].map((k) => (
            <div key={keyName(k)} className="mb-2"><div className="label mb-1">{keyName(k)}</div>
              <div className="flex flex-wrap gap-1">{diatonicChords(k, true).map((c) => { const shared = cc.some((x) => x.symbol === chordSymbol(c)); return <button key={chordSymbol(c)} onClick={() => playChord(c)} className={`rounded-md border px-2 py-1 text-sm ${shared ? 'border-ok text-ok' : 'border-line'}`}>{chordSymbol(c)}</button>; })}</div>
            </div>
          ))}
          <p className="text-[12px] text-sub">초록 테두리 = 공통화음</p>
        </Section>
      </div>
      <Section title="전조 경로" right={<>
        <button className="btn-accent" onClick={() => play()}>▶ 듣기</button>
        <button className="btn" onClick={() => { const pre = route.chords.slice(0, route.boundary); play(pre, vs.slice(0, route.boundary)); }}>전조 전만</button>
        <button className="btn" onClick={() => { lab.update((p) => { const end = p.chords.reduce((a, c) => Math.max(a, c.start + c.dur), 0); return { ...p, chords: [...p.chords, ...route.chords.map((c, i) => ({ id: uid(), chord: fromChord(c), start: end + i * 4, dur: 4, voicing: { style: 'auto' as const, octaveShift: 0 } }))] }; }); toast.show('진행 랩 끝에 추가했습니다'); nav('/lab'); }}>진행 랩에 추가</button>
      </>}>
        <div className="mb-3 flex flex-wrap gap-1">{MOD_TYPES.map((t) => <button key={t.id} title={t.desc} onClick={() => setType(t.id)} className={`rounded-md border px-2.5 py-1 text-sm ${type === t.id ? 'border-glow bg-accent' : 'border-line bg-bg'}`}>{t.ko}</button>)}</div>
        <p className="mb-2 text-sm text-sub">{MOD_TYPES.find((t) => t.id === type)!.desc}</p>
        <div className="overflow-x-auto scroll-thin"><StaffNotation columns={vs.map((v, i) => ({ pitches: v, top: chordSymbol(route.chords[i]), bottom: route.labels[i] }))} showBar={[route.boundary]} colWidth={110} keySig={from} /></div>
        <p className="mt-1 text-[12px] text-sub">세로선 = 조가 바뀌는 지점. 조표는 원래 조 기준으로 그리고, 새 조의 음은 임시표로 표시합니다.</p>
        <div className="mt-2"><div className="label mb-1">근거</div><ul className="list-disc pl-5 text-sm leading-6">{route.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul></div>
        <p className="mt-2 text-[12px] text-sub">자연스러움은 점수 하나로 매기지 않습니다. 공통음, 베이스 이동, 피벗의 양쪽 기능, 멜로디가 이어지는 음을 함께 보고 판단하세요.</p>
      </Section>
    </div>
  );
}
