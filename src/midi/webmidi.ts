// Web MIDI 입력: 외부 MIDI 키보드로 소리 내기, 누른 음으로 화음 인식.
import { create } from 'zustand';
import { audio } from '../audio/engine';
import { useHighlight } from '../state/stores';
import { identifyMidi } from '../core/harmony/identify';

interface MidiState { supported: boolean; inputs: { id: string; name: string }[]; activeId: string; held: number[]; error: string; connect: (id: string) => Promise<void>; refresh: () => Promise<void> }

let access: MIDIAccess | null = null;
let current: MIDIInput | null = null;

export const useMidiInput = create<MidiState>((set, get) => ({
  supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator, inputs: [], activeId: '', held: [], error: '',
  refresh: async () => {
    if (!get().supported) return;
    try {
      access = access ?? (await navigator.requestMIDIAccess());
      set({ inputs: [...access.inputs.values()].map((i) => ({ id: i.id, name: i.name ?? i.id })), error: '' });
      access.onstatechange = () => set({ inputs: [...access!.inputs.values()].map((i) => ({ id: i.id, name: i.name ?? i.id })) });
    } catch (e) { set({ error: 'MIDI 접근이 거부되었거나 지원되지 않습니다: ' + (e as Error).message }); }
  },
  connect: async (id) => {
    await get().refresh();
    if (current) current.onmidimessage = null;
    current = id ? access?.inputs.get(id) ?? null : null;
    set({ activeId: id, held: [] });
    if (!current) return;
    current.onmidimessage = (ev) => {
      const d = ev.data;
      if (!d || d.length < 3) return;
      const type = d[0] & 0xf0;
      const held = new Set(get().held);
      if (type === 0x90 && d[2] > 0) { held.add(d[1]); audio.playNotes([d[1]], { dur: 1.2, vel: d[2] / 127 }); }
      else if (type === 0x80 || (type === 0x90 && d[2] === 0)) held.delete(d[1]);
      else return;
      const notes = [...held].sort((a, b) => a - b);
      set({ held: notes });
      const c = notes.length >= 2 ? identifyMidi(notes)[0] : undefined;
      useHighlight.getState().set(notes, c ? c.symbol : '');
    };
  },
}));

/** 지금 누르고 있는(또는 마지막으로 누른) 음에서 화음 후보 */
export const heldChordCandidates = () => identifyMidi(useMidiInput.getState().held.length ? useMidiInput.getState().held : useHighlight.getState().notes);
