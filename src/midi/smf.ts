// 표준 MIDI 파일(SMF, 포맷 0/1) 읽기와 쓰기. 외부 라이브러리 없이 바이트 단위로 처리한다.

export interface MidiNote { track: number; channel: number; midi: number; velocity: number; startTick: number; endTick: number }
export interface TempoEvent { tick: number; usPerQuarter: number }
export interface TimeSigEvent { tick: number; numerator: number; denominator: number }
export interface KeySigEvent { tick: number; sf: number; minor: boolean }
export interface ParsedMidi {
  format: number; ppq: number; trackNames: string[]; notes: MidiNote[]; tempos: TempoEvent[]; timeSigs: TimeSigEvent[]; keySigs: KeySigEvent[];
  programs: { track: number; channel: number; program: number }[]; warnings: string[];
}

class Reader {
  pos = 0;
  d: DataView;
  constructor(d: DataView) { this.d = d; }
  u8() { return this.d.getUint8(this.pos++); }
  u16() { const v = this.d.getUint16(this.pos); this.pos += 2; return v; }
  u32() { const v = this.d.getUint32(this.pos); this.pos += 4; return v; }
  str(n: number) { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(this.u8()); return s; }
  vlq() { let v = 0; for (let i = 0; i < 4; i++) { const b = this.u8(); v = (v << 7) | (b & 0x7f); if (!(b & 0x80)) return v; } throw new Error('가변 길이 값이 너무 깁니다'); }
}

export function parseMidi(buf: ArrayBuffer): ParsedMidi {
  const r = new Reader(new DataView(buf));
  if (r.str(4) !== 'MThd') throw new Error('MIDI 파일이 아닙니다(MThd 헤더 없음).');
  const hlen = r.u32();
  const format = r.u16();
  const ntracks = r.u16();
  const division = r.u16();
  r.pos = 8 + hlen;
  if (division & 0x8000) throw new Error('SMPTE 시간 단위 MIDI는 지원하지 않습니다.');
  const ppq = division;
  const out: ParsedMidi = { format, ppq, trackNames: [], notes: [], tempos: [], timeSigs: [], keySigs: [], programs: [], warnings: [] };
  for (let t = 0; t < ntracks; t++) {
    if (r.pos + 8 > buf.byteLength) { out.warnings.push(`트랙 ${t + 1}개 중 일부가 잘려 있습니다.`); break; }
    const id = r.str(4);
    const len = r.u32();
    const end = r.pos + len;
    if (id !== 'MTrk') { r.pos = end; out.warnings.push(`알 수 없는 청크 ${id} 건너뜀`); continue; }
    let tick = 0;
    let status = 0;
    const open = new Map<string, { tick: number; vel: number }[]>();
    out.trackNames[t] = '';
    while (r.pos < end) {
      tick += r.vlq();
      let b = r.u8();
      if (b === 0xff) {
        const type = r.u8();
        const l = r.vlq();
        const start = r.pos;
        if (type === 0x03) out.trackNames[t] = decodeText(new Uint8Array(buf, r.pos, l));
        else if (type === 0x51 && l === 3) out.tempos.push({ tick, usPerQuarter: (r.u8() << 16) | (r.u8() << 8) | r.u8() });
        else if (type === 0x58 && l >= 2) { const n = r.u8(); const d = r.u8(); out.timeSigs.push({ tick, numerator: n, denominator: 2 ** d }); }
        else if (type === 0x59 && l === 2) { const sf = r.d.getInt8(r.pos); r.pos++; const mi = r.u8(); out.keySigs.push({ tick, sf, minor: mi === 1 }); }
        r.pos = start + l;
        if (type === 0x2f) break;
        continue;
      }
      if (b === 0xf0 || b === 0xf7) { const l = r.vlq(); r.pos += l; continue; }
      if (b & 0x80) status = b; else { r.pos--; b = status; }
      if (!status) throw new Error('러닝 스테이터스 오류');
      const type = status & 0xf0, ch = status & 0x0f;
      const d1 = r.u8();
      const d2 = type === 0xc0 || type === 0xd0 ? 0 : r.u8();
      if (type === 0x90 && d2 > 0) {
        const k = `${ch}:${d1}`;
        const list = open.get(k) ?? [];
        list.push({ tick, vel: d2 });
        open.set(k, list);
      } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
        const k = `${ch}:${d1}`;
        const list = open.get(k);
        const on = list?.shift();
        if (on) out.notes.push({ track: t, channel: ch, midi: d1, velocity: on.vel, startTick: on.tick, endTick: tick });
      } else if (type === 0xc0) out.programs.push({ track: t, channel: ch, program: d1 });
    }
    for (const [k, list] of open) for (const on of list) {
      const [ch, m] = k.split(':').map(Number);
      out.notes.push({ track: t, channel: ch, midi: m, velocity: on.vel, startTick: on.tick, endTick: tick });
      out.warnings.push(`트랙 ${t + 1}: 끝나지 않은 음(${m})을 트랙 끝에서 닫았습니다.`);
    }
    r.pos = end;
  }
  out.notes.sort((a, b) => a.startTick - b.startTick || a.midi - b.midi);
  return out;
}

function decodeText(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* fallthrough */ }
  try { return new TextDecoder('shift_jis').decode(bytes); } catch { return String.fromCharCode(...bytes); }
}

// ---------- 쓰기 ----------

export interface WriteNote { midi: number; startBeat: number; durBeat: number; velocity: number }
export interface WriteTrack { name: string; channel: number; program?: number; notes: WriteNote[] }
export interface WriteOpts { bpm: number; timeSig: [number, number]; ppq?: number; keySig?: { sf: number; minor: boolean }; markers?: { beat: number; text: string }[] }

function vlq(n: number): number[] {
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) { bytes.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return bytes;
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const textBytes = (s: string) => [...new TextEncoder().encode(s)];

function chunk(id: string, data: number[]) { return [...textBytes(id), ...u32(data.length), ...data]; }

/** 포맷 1 MIDI 파일을 만든다. 첫 트랙은 템포·박자·조표, 나머지는 파트별 트랙. */
export function writeMidi(tracks: WriteTrack[], opts: WriteOpts): Uint8Array<ArrayBuffer> {
  const ppq = opts.ppq ?? 480;
  const conductor: number[] = [];
  const us = Math.round(60_000_000 / opts.bpm);
  conductor.push(0, 0xff, 0x03, ...vlq(textBytes('Chord Atelier').length), ...textBytes('Chord Atelier'));
  conductor.push(0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255);
  const den = Math.log2(opts.timeSig[1]);
  if (!Number.isInteger(den)) throw new Error('박자표의 분모는 2의 거듭제곱이어야 합니다.');
  conductor.push(0, 0xff, 0x58, 4, opts.timeSig[0], den, 24, 8);
  if (opts.keySig) conductor.push(0, 0xff, 0x59, 2, opts.keySig.sf & 255, opts.keySig.minor ? 1 : 0);
  let last = 0;
  for (const m of (opts.markers ?? []).slice().sort((a, b) => a.beat - b.beat)) {
    const t = Math.round(m.beat * ppq);
    const tb = textBytes(m.text);
    conductor.push(...vlq(t - last), 0xff, 0x06, ...vlq(tb.length), ...tb);
    last = t;
  }
  conductor.push(0, 0xff, 0x2f, 0);
  const chunks: number[][] = [chunk('MTrk', conductor)];
  for (const tr of tracks) {
    const ev: { tick: number; order: number; bytes: number[] }[] = [];
    for (const n of tr.notes) {
      if (n.midi < 0 || n.midi > 127) continue;
      const s = Math.round(n.startBeat * ppq);
      const e = Math.max(s + 1, Math.round((n.startBeat + n.durBeat) * ppq));
      const v = Math.max(1, Math.min(127, Math.round(n.velocity)));
      ev.push({ tick: s, order: 1, bytes: [0x90 | tr.channel, n.midi, v] });
      ev.push({ tick: e, order: 0, bytes: [0x80 | tr.channel, n.midi, 0] });
    }
    ev.sort((a, b) => a.tick - b.tick || a.order - b.order);
    const data: number[] = [];
    const nb = textBytes(tr.name);
    data.push(0, 0xff, 0x03, ...vlq(nb.length), ...nb);
    if (tr.program !== undefined) data.push(0, 0xc0 | tr.channel, tr.program & 127);
    let prev = 0;
    for (const e of ev) { data.push(...vlq(e.tick - prev), ...e.bytes); prev = e.tick; }
    data.push(0, 0xff, 0x2f, 0);
    chunks.push(chunk('MTrk', data));
  }
  const header = chunk('MThd', [...u16(1), ...u16(chunks.length), ...u16(ppq)]);
  return new Uint8Array([...header, ...chunks.flat()]);
}

/** 틱을 박(4분음표 = 1박)으로 */
export const ticksToBeats = (tick: number, ppq: number) => tick / ppq;
/** 첫 템포(없으면 120) */
export const firstBpm = (m: ParsedMidi) => (m.tempos.length ? Math.round(60_000_000 / m.tempos[0].usPerQuarter * 100) / 100 : 120);
