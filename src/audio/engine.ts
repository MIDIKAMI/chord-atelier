// 오디오 엔진: Tone.js 위에 악기, 실시간 재생, 루프, 메트로놈, 아르페지오/스트럼, WAV 렌더링을 구현한다.
import * as Tone from 'tone';

export type InstrumentId = 'acousticPiano' | 'grandPiano' | 'softPiano' | 'electricPiano' | 'strings' | 'synthPad' | 'pluck' | 'bass';
export const INSTRUMENTS: { id: InstrumentId; ko: string; kind: 'sample' | 'synth' }[] = [
  { id: 'acousticPiano', ko: '어쿠스틱 피아노', kind: 'sample' },
  { id: 'grandPiano', ko: '그랜드 피아노', kind: 'sample' },
  { id: 'softPiano', ko: '소프트 피아노', kind: 'sample' },
  { id: 'electricPiano', ko: '일렉트릭 피아노', kind: 'synth' },
  { id: 'strings', ko: '스트링', kind: 'synth' },
  { id: 'synthPad', ko: '신스 패드', kind: 'synth' },
  { id: 'pluck', ko: '플럭', kind: 'synth' },
  { id: 'bass', ko: '베이스', kind: 'synth' },
];

export type PlayStyle = 'block' | 'arpUp' | 'arpDown' | 'arpUpDown' | 'strum';
export const PLAY_STYLES: { id: PlayStyle; ko: string }[] = [
  { id: 'block', ko: '블록(동시)' }, { id: 'arpUp', ko: '아르페지오 상행' }, { id: 'arpDown', ko: '아르페지오 하행' }, { id: 'arpUpDown', ko: '아르페지오 왕복' }, { id: 'strum', ko: '스트럼' },
];

export interface PlayEvent { beat: number; dur: number; midis: number[]; vel?: number; part: 'chord' | 'melody' | 'bass' | 'click'; index?: number }
export interface PlayOpts {
  bpm: number; beatsPerBar: number; loop?: boolean; loopStart?: number; loopEnd?: number; metronome?: boolean; style?: PlayStyle; arpRate?: number;
  instrument?: InstrumentId; melodyInstrument?: InstrumentId; bassInstrument?: InstrumentId;
  onStep?: (e: PlayEvent) => void; onBeat?: (beat: number) => void; onEnd?: () => void;
}

const SAMPLE_NOTES = ['A0', 'C1', 'Ds1', 'Fs1', 'A1', 'C2', 'Ds2', 'Fs2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3', 'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6', 'Ds6', 'Fs6', 'A6', 'C7', 'Ds7', 'Fs7', 'A7', 'C8'];
const sampleUrls = () => Object.fromEntries(SAMPLE_NOTES.map((n) => [n.replace('s', '#'), `${n}.mp3`]));
const SAMPLE_BASE = () => new URL('samples/piano/', document.baseURI).href;

type Voice = { triggerAttackRelease: (n: string | string[] | number | number[], d: number, t?: number, v?: number) => unknown; releaseAll?: (t?: number) => unknown; dispose: () => unknown };

interface Rig { out: Tone.ToneAudioNode; instruments: Map<InstrumentId, Voice>; click: Tone.MembraneSynth | Tone.Synth; disposeAll: () => void; ready: Promise<void> }

/** 악기 묶음을 만든다. destination을 바꾸면 오프라인 렌더링에도 같은 음색을 쓸 수 있다. */
function buildRig(destination: Tone.ToneAudioNode, sampleBuffers?: Map<string, Tone.ToneAudioBuffers>): Rig {
  const master = new Tone.Volume(-4).connect(destination);
  const reverb = new Tone.Reverb({ decay: 2.4, wet: 0.18 }).connect(master);
  const big = new Tone.Reverb({ decay: 4.5, wet: 0.35 }).connect(master);
  const instruments = new Map<InstrumentId, Voice>();
  const pending: Promise<unknown>[] = [reverb.ready, big.ready];
  const mkSampler = (opts: Partial<Tone.SamplerOptions>, dest: Tone.ToneAudioNode) => {
    const urls = sampleUrls();
    const s = new Tone.Sampler({ urls, baseUrl: SAMPLE_BASE(), release: 1.2, ...opts }).connect(dest);
    if (!sampleBuffers) pending.push(Tone.loaded());
    return s;
  };
  instruments.set('acousticPiano', mkSampler({}, reverb));
  instruments.set('grandPiano', mkSampler({ release: 2 }, big));
  const softLp = new Tone.Filter(2200, 'lowpass').connect(reverb);
  const soft = mkSampler({ release: 1.6, volume: -6 }, softLp);
  instruments.set('softPiano', soft);
  const ep = new Tone.PolySynth(Tone.FMSynth, { harmonicity: 3.01, modulationIndex: 10, envelope: { attack: 0.002, decay: 1.4, sustain: 0.25, release: 1.2 }, modulationEnvelope: { attack: 0.002, decay: 0.3, sustain: 0.1, release: 0.5 }, volume: -12 } as never);
  const trem = new Tone.Tremolo(4.5, 0.25).start().connect(reverb);
  ep.connect(trem);
  instruments.set('electricPiano', ep as unknown as Voice);
  const strF = new Tone.Filter(2600, 'lowpass').connect(big);
  const strings = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'fatsawtooth', count: 3, spread: 22 } as never, envelope: { attack: 0.35, decay: 0.3, sustain: 0.8, release: 1.4 }, volume: -18 }).connect(strF);
  instruments.set('strings', strings as unknown as Voice);
  const padF = new Tone.AutoFilter(0.08, 600, 3).start().connect(big);
  const pad = new Tone.PolySynth(Tone.AMSynth, { harmonicity: 1.5, envelope: { attack: 0.9, decay: 0.5, sustain: 0.9, release: 2.5 }, volume: -14 } as never).connect(padF);
  instruments.set('synthPad', pad as unknown as Voice);
  const pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle8' } as never, envelope: { attack: 0.002, decay: 0.35, sustain: 0.0, release: 0.3 }, volume: -10 }).connect(reverb);
  instruments.set('pluck', pluck as unknown as Voice);
  const bass = new Tone.PolySynth(Tone.MonoSynth, { oscillator: { type: 'sawtooth' }, filter: { Q: 2, type: 'lowpass' }, filterEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.3, baseFrequency: 120, octaves: 2.6 }, envelope: { attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.25 }, volume: -12 } as never).connect(master);
  instruments.set('bass', bass as unknown as Voice);
  const click = new Tone.MembraneSynth({ pitchDecay: 0.008, octaves: 2, envelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.02 }, volume: -10 }).connect(master);
  return {
    out: master, instruments, click,
    ready: Promise.all(pending).then(() => undefined),
    disposeAll: () => { instruments.forEach((v) => v.dispose()); [click, reverb, big, master, softLp, trem, strF, padF].forEach((n) => n.dispose()); },
  };
}

class AudioEngine {
  private rig: Rig | null = null;
  private parts: Tone.Part[] = [];
  private loopId: number | null = null;
  instrument: InstrumentId = 'acousticPiano';
  volumeDb = 0;
  playing = false;
  private listeners = new Set<(playing: boolean) => void>();

  /** 사용자 제스처 안에서 호출해야 한다(브라우저 자동재생 정책) */
  async ensure(): Promise<Rig> {
    await Tone.start();
    if (!this.rig) {
      this.rig = buildRig(Tone.getDestination());
      Tone.getDestination().volume.value = this.volumeDb;
    }
    await this.rig.ready;
    return this.rig;
  }
  onPlaying(fn: (p: boolean) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private setPlaying(p: boolean) { this.playing = p; this.listeners.forEach((f) => f(p)); }
  setVolume(db: number) { this.volumeDb = db; Tone.getDestination().volume.value = db; }

  private voiceFor(id?: InstrumentId): Voice { return this.rig!.instruments.get(id ?? this.instrument)!; }

  /** 화음 하나(또는 음 하나)를 바로 들려준다 */
  async playNotes(midis: number[], opts: { dur?: number; style?: PlayStyle; instrument?: InstrumentId; vel?: number; rate?: number } = {}) {
    await this.ensure();
    const v = this.voiceFor(opts.instrument);
    const now = Tone.now() + 0.02;
    const dur = opts.dur ?? 1.6;
    scheduleNotes(v, midis, now, dur, opts.style ?? 'block', opts.vel ?? 0.75, opts.rate ?? 0.12);
  }

  /** 진행 재생. 같은 악기와 BPM으로 여러 진행을 이어 들을 때도 이것을 쓴다. */
  async play(events: PlayEvent[], opts: PlayOpts) {
    await this.ensure();
    this.stop();
    const tr = Tone.getTransport();
    tr.bpm.value = opts.bpm;
    tr.timeSignature = opts.beatsPerBar;
    const spb = 60 / opts.bpm;
    const total = events.reduce((a, e) => Math.max(a, e.beat + e.dur), 0);
    const part = new Tone.Part((time, e: PlayEvent) => {
      const inst = e.part === 'melody' ? opts.melodyInstrument ?? opts.instrument : e.part === 'bass' ? opts.bassInstrument ?? 'bass' : opts.instrument;
      const voice = this.voiceFor(inst);
      if (e.part === 'chord') scheduleNotes(voice, e.midis, time, e.dur * spb * 0.98, opts.style ?? 'block', e.vel ?? 0.7, (opts.arpRate ?? 0.5) * spb);
      else scheduleNotes(voice, e.midis, time, e.dur * spb * 0.95, 'block', e.vel ?? 0.8, 0);
      Tone.getDraw().schedule(() => opts.onStep?.(e), time);
    }, events.map((e) => [e.beat * spb, e] as [number, PlayEvent]));
    part.start(0);
    this.parts.push(part);
    if (opts.metronome || opts.onBeat) {
      const beats = Math.ceil(total);
      const clickPart = new Tone.Part((time, b: number) => {
        if (opts.metronome) this.rig!.click.triggerAttackRelease(b % opts.beatsPerBar === 0 ? 'C6' : 'G5', 0.05, time, b % opts.beatsPerBar === 0 ? 0.9 : 0.5);
        Tone.getDraw().schedule(() => opts.onBeat?.(b), time);
      }, Array.from({ length: beats }, (_, b) => [b * spb, b] as [number, number]));
      clickPart.start(0);
      this.parts.push(clickPart);
    }
    if (opts.loop) {
      tr.loop = true;
      tr.loopStart = (opts.loopStart ?? 0) * spb;
      tr.loopEnd = (opts.loopEnd ?? total) * spb;
    } else {
      tr.loop = false;
      this.loopId = tr.scheduleOnce(() => { Tone.getDraw().schedule(() => { this.stop(); opts.onEnd?.(); }, Tone.now()); }, total * spb + 0.3);
    }
    tr.position = (opts.loop ? opts.loopStart ?? 0 : 0) * spb;
    tr.start('+0.05');
    this.setPlaying(true);
  }

  stop() {
    const tr = Tone.getTransport();
    tr.stop();
    tr.cancel(0);
    if (this.loopId !== null) { tr.clear(this.loopId); this.loopId = null; }
    this.parts.forEach((p) => p.dispose());
    this.parts = [];
    this.rig?.instruments.forEach((v) => v.releaseAll?.());
    if (this.playing) this.setPlaying(false);
  }

  /** 오프라인으로 렌더링해 WAV 파일 데이터를 만든다 */
  async renderWav(events: PlayEvent[], opts: PlayOpts): Promise<Blob> {
    await this.ensure(); // 샘플을 미리 받아 둔다(같은 URL은 캐시)
    const spb = 60 / opts.bpm;
    const total = events.reduce((a, e) => Math.max(a, e.beat + e.dur), 0) * spb + 3;
    const buffer = await Tone.Offline(async ({ destination }) => {
      const rig = buildRig(destination);
      await rig.ready;
      for (const e of events) {
        const inst = e.part === 'melody' ? opts.melodyInstrument ?? opts.instrument : e.part === 'bass' ? opts.bassInstrument ?? 'bass' : opts.instrument;
        const v = rig.instruments.get(inst ?? this.instrument)!;
        scheduleNotes(v, e.midis, e.beat * spb, e.dur * spb * 0.98, e.part === 'chord' ? opts.style ?? 'block' : 'block', e.vel ?? 0.7, (opts.arpRate ?? 0.5) * spb);
      }
    }, total, 2, 44100);
    const ab = buffer.get();
    if (!ab) throw new Error('렌더링 결과가 비어 있습니다.');
    return encodeWav(ab);
  }
}

function midiToNote(m: number) { return Tone.Frequency(m, 'midi').toNote(); }

function scheduleNotes(v: Voice, midis: number[], time: number, dur: number, style: PlayStyle, vel: number, rate: number) {
  const sorted = midis.slice().sort((a, b) => a - b);
  if (!sorted.length) return;
  if (style === 'block' || sorted.length === 1) { v.triggerAttackRelease(sorted.map(midiToNote), dur, time, vel); return; }
  if (style === 'strum') {
    sorted.forEach((m, i) => v.triggerAttackRelease(midiToNote(m), Math.max(0.05, dur - i * 0.025), time + i * 0.025, vel * (0.85 + 0.15 * (i / sorted.length))));
    return;
  }
  const order = style === 'arpUp' ? sorted : style === 'arpDown' ? sorted.slice().reverse() : [...sorted, ...sorted.slice(1, -1).reverse()];
  const step = Math.max(0.06, rate);
  for (let t = 0, i = 0; t < dur - 0.01; t += step, i++) {
    v.triggerAttackRelease(midiToNote(order[i % order.length]), Math.min(step * 1.8, dur - t), time + t, vel * (i % order.length === 0 ? 1 : 0.8));
  }
}

/** AudioBuffer → 16비트 PCM WAV */
export function encodeWav(ab: AudioBuffer): Blob {
  const ch = ab.numberOfChannels, len = ab.length, rate = ab.sampleRate;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true); data.setUint32(24, rate, true);
  data.setUint32(28, rate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => ab.getChannelData(i));
  let peak = 0;
  for (const c of chans) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(c[i]));
  const gain = peak > 0.98 ? 0.98 / peak : 1;
  let o = 44;
  for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, chans[c][i] * gain));
    data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Blob([data], { type: 'audio/wav' });
}

export const audio = new AudioEngine();
