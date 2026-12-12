import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { projectsDb, settingsDb, favoritesDb, resultsDb, exportAll, importAll, recentDb } from '../storage/db';
import { projectFromSymbols } from '../model/project';

describe('IndexedDB 저장소', () => {
  it('프로젝트 저장·조회·삭제와 최근 프로젝트 기록', async () => {
    const p = projectFromSymbols('C G Am F', { name: '테스트' });
    await projectsDb.put(p);
    expect((await projectsDb.get(p.id))?.chords.length).toBe(4);
    expect(await recentDb.get('lastProject')).toBe(p.id);
    await projectsDb.delete(p.id);
    expect(await projectsDb.get(p.id)).toBeUndefined();
  });
  it('설정은 기본값과 병합되고, 백업 파일에는 API 키가 빠진다', async () => {
    const s = await settingsDb.get();
    await settingsDb.put({ ...s, anthropicKey: 'sk-test-secret', showNoteNames: false });
    expect((await settingsDb.get()).showNoteNames).toBe(false);
    const dump = await exportAll();
    expect(JSON.stringify(dump)).not.toContain('sk-test-secret');
  });
  it('즐겨찾기 토글과 결과 기록, 백업 복원', async () => {
    expect(await favoritesDb.toggle({ id: 'chord:Cmaj7', kind: 'chord', label: 'Cmaj7', at: 1 } as never)).toBe(true);
    expect(await favoritesDb.toggle({ id: 'chord:Cmaj7', kind: 'chord', label: 'Cmaj7', at: 1 } as never)).toBe(false);
    await resultsDb.add({ area: 'ear', kind: 'interval', level: 1, correct: true, at: Date.now() } as never);
    expect((await resultsDb.byArea('ear')).length).toBe(1);
    const p = projectFromSymbols('Dm7 G7 Cmaj7');
    expect(await importAll({ projects: [p, { bad: true } as never] })).toBe(1);
    expect((await projectsDb.all()).some((x) => x.id === p.id)).toBe(true);
  });
});
