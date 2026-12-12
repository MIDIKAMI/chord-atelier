import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { parseKeyLabel } from './build-helpers';
import { pc } from '../../src/core/theory/pitch';
import { matchCores, normalizePattern } from '../../src/corpus/data';

describe('조 표기 해석', () => {
  it('데이터셋별 다양한 표기를 읽는다', () => {
    const t = (v: string, bare: 'major' | 'unspecified' = 'unspecified') => { const k = parseKeyLabel(v, bare); return k ? `${pc(k.tonic)}:${k.mode}:${k.modeSource}${k.modal ? ':' + k.modal : ''}` : null; };
    expect(t('D minor')).toBe('2:minor:annotated');
    expect(t('E- major')).toBe('3:major:annotated');
    expect(t('Eb-maj')).toBe('3:major:annotated');
    expect(t('C:minor')).toBe('0:minor:annotated');
    expect(t('G:mix')).toBe('7:major:annotated:mixolydian');
    expect(t('D:dor')).toBe('2:minor:annotated:dorian');
    expect(t('Cm')).toBe('0:minor:annotated');
    expect(t('B-- minor')).toBe('9:minor:annotated');
    expect(t('F#:maj')).toBe('6:major:annotated');
    expect(t('C')).toBe('0:null:none');
    expect(t('C', 'major')).toBe('0:major:implied');
    expect(t('N')).toBeNull();
    expect(t('')).toBeNull();
  });
});

describe('진행 검색', () => {
  it('조 경계를 넘지 않고 찾는다', () => {
    expect(matchCores('I V vi IV V iii vi', normalizePattern('IV V iii vi'))).toBe(true);
    expect(matchCores('I IV | V iii vi', normalizePattern('IV V iii'))).toBe(false);
    expect(normalizePattern('bVI-bVII-I')).toEqual(['♭VI', '♭VII', 'I']);
  });
});

const OUT = 'public/corpus';
describe.skipIf(!fs.existsSync(`${OUT}/sources.json`))('생성된 코퍼스 데이터베이스', () => {
  const src = JSON.parse(fs.readFileSync(`${OUT}/sources.json`, 'utf8'));
  it('비상업 데이터셋은 기본 빌드에서 빠진다', () => {
    for (const p of src.partitions) if (p.license !== 'CC BY 4.0') expect(p.used).toBe(false);
  });
  it('곡별 화음 파일은 shipChords 데이터셋에만 있다', () => {
    for (const p of src.partitions.filter((x: { used: boolean }) => x.used)) expect(fs.existsSync(`${OUT}/chords/${p.id}.json`)).toBe(p.shipChords);
  });
  it('모든 곡에 조 출처와 라이선스가 있고, 원본 표기를 보존한다', () => {
    const songs = JSON.parse(fs.readFileSync(`${OUT}/songs/rwc-pop.json`, 'utf8'));
    expect(songs.length).toBe(100);
    for (const s of songs) { expect(['annotated', 'implied', 'estimated']).toContain(s.keySource); expect(s.license).toBe('CC BY 4.0'); }
    expect(songs.every((s: { keySource: string }) => s.keySource === 'estimated')).toBe(true); // RWC-Pop에는 조 주석이 없다
    const rc = JSON.parse(fs.readFileSync(`${OUT}/chords/rock-corpus.json`, 'utf8'));
    const row = rc.songs[0].rows.find((r: number[]) => r[4] >= 0 && r[5] >= 0);
    expect(rc.strings[row[5]]).toMatch(/:/); // 전문가 로마 숫자 원본 ("F:I64" 형식)
    expect(rc.columns).toContain('original');
  });
  it('일본 서브컬처 데이터 부족을 명시한다', () => {
    expect(src.japaneseSubcultureCoverage).toMatch(/찾지 못했다/);
    expect(src.external.find((e: { id: string }) => e.id === 'hooktheory').status).toBe('사용하지 않음');
  });
  it('패턴 통계는 분모와 함께 기록된다', () => {
    const p = JSON.parse(fs.readFileSync(`${OUT}/patterns.json`, 'utf8'));
    for (const n of p.bySource.ALL.named) expect(n.songs).toBeLessThanOrEqual(n.ofSongs);
  });
});
