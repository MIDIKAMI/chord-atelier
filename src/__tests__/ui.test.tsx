// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../audio/engine', () => {
  const audio = new Proxy({ instrument: 'piano', playing: false, onPlaying: () => () => {} } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => Promise.resolve()) });
  return { audio, INSTRUMENTS: [{ id: 'piano', ko: '피아노' }] };
});

describe('UI 렌더링', () => {
  it('화음 사전: 코드를 입력하면 구성음과 해석이 나온다', async () => {
    const { default: Dictionary } = await import('../pages/Dictionary');
    render(<MemoryRouter><Dictionary /></MemoryRouter>);
    const input = screen.getAllByRole('textbox')[0];
    fireEvent.change(input, { target: { value: 'G7' } });
    expect((await screen.findAllByText(/B/)).length).toBeGreaterThan(0);
    cleanup();
  });
  it('피아노 건반: 클릭 가능한 건반이 그려진다', async () => {
    const { PianoKeyboard } = await import('../components/PianoKeyboard');
    render(<PianoKeyboard low={60} high={72} />);
    expect(screen.getAllByRole('button', { name: /C4|C5/ }).length).toBe(2);
    cleanup();
  });
});
