// @vitest-environment jsdom
// 모든 페이지를 실제로 렌더링해 런타임 오류가 없는지 확인한다(오디오만 대체).
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import type { ComponentType } from 'react';

vi.mock('../audio/engine', async (orig) => {
  const real = await orig<typeof import('../audio/engine')>();
  const audio = new Proxy({ instrument: 'acousticPiano', playing: false } as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : k === 'onPlaying' || k === 'onBeat' ? () => () => {} : () => Promise.resolve()),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
  return { ...real, audio };
});
Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: () => {}, configurable: true });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
window.confirm = () => false;
window.alert = () => {};
window.prompt = () => null;
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};
HTMLAnchorElement.prototype.click = function () {};
HTMLInputElement.prototype.click = function () {};
globalThis.fetch = (async () => { throw new Error('offline (test)'); }) as never;
afterEach(cleanup);

const PAGES: [string, string, () => Promise<{ default: ComponentType }>][] = [
  ['/', '/', () => import('../pages/Dashboard')],
  ['/academy', '/academy', () => import('../pages/Academy')],
  ['/academy/:lessonId', '/academy/l1-intervals', () => import('../pages/Academy')],
  ['/dictionary', '/dictionary', () => import('../pages/Dictionary')],
  ['/lab', '/lab', () => import('../pages/Lab')],
  ['/genre', '/genre', () => import('../pages/GenreStudy')],
  ['/genre/:genreId', '/genre/jpop', () => import('../pages/GenreStudy')],
  ['/training', '/training', () => import('../pages/Training')],
  ['/ear', '/ear', () => import('../pages/EarTraining')],
  ['/voicing', '/voicing', () => import('../pages/VoicingLab')],
  ['/melody', '/melody', () => import('../pages/MelodyBass')],
  ['/modulation', '/modulation', () => import('../pages/Modulation')],
  ['/midi', '/midi', () => import('../pages/MidiStudio')],
  ['/library', '/library', () => import('../pages/Library')],
  ['/corpus', '/corpus', () => import('../pages/Corpus')],
  ['/assistant', '/assistant', () => import('../pages/Assistant')],
  ['/settings', '/settings', () => import('../pages/Settings')],
];

describe('모든 페이지 렌더링', () => {
  for (const [path, url, load] of PAGES) {
    it(url, async () => {
      const { default: Page } = await load();
      const errors: unknown[] = [];
      const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
      await act(async () => { render(<MemoryRouter initialEntries={[url]}><Routes><Route path={path} element={<Page />} /></Routes></MemoryRouter>); });
      await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
      expect(document.body.textContent!.length).toBeGreaterThan(20);
      // 탭 버튼을 모두 눌러 본다
      for (const b of screen.queryAllByRole('tab')) await act(async () => { fireEvent.click(b); });
      // 모든 버튼을 한 번씩 눌러 본다(확인 대화상자는 '취소', 파일 선택·외부 링크 제외)
      const seen = new Set<string>();
      for (let round = 0; round < 2; round++) {
        for (const b of screen.queryAllByRole('button')) {
          const label = (b.getAttribute('aria-label') ?? '') + b.textContent;
          if (seen.has(label) || !b.isConnected || (b as HTMLButtonElement).disabled) continue;
          seen.add(label);
          await act(async () => { fireEvent.click(b); });
          await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
        }
      }
      spy.mockRestore();
      expect(errors.filter((e) => !String(e).includes('act(')), JSON.stringify(errors).slice(0, 500)).toEqual([]);
    });
  }
});
