import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { VISUALIZER } from '../../../config/constants';
import type { Player } from '../../../features/visualizer/usePlayer';
import { PlayerBar } from '../../../features/visualizer/panels/PlayerBar';

/** Every tick starts one oscillator; record its pitch. */
const ticks: number[] = [];

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  resume = jest.fn(() => Promise.resolve());
  createOscillator() {
    let pitch = 0;
    return {
      type: '',
      frequency: {
        setValueAtTime: (v: number) => { pitch = v; },
        exponentialRampToValueAtTime: jest.fn(),
      },
      connect: jest.fn(),
      start: () => ticks.push(pitch),
      stop: jest.fn(),
    };
  }
  createGain() {
    return { gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() }, connect: jest.fn() };
  }
}

// The module keeps one context per page, so load it after the fake is in place.
let stepSound: typeof import('../../../features/visualizer/stepSound');
let now = 0;

beforeAll(async () => {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  stepSound = await import('../../../features/visualizer/stepSound');
});

beforeEach(() => {
  ticks.length = 0;
  now += 10_000;
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  localStorage.clear();
});

afterEach(() => jest.restoreAllMocks());

describe('useStepSound', () => {
  it('ticks on each step change, higher forward than back, and not on the first render', () => {
    const { rerender } = renderHook(({ index }) => stepSound.useStepSound(index, 'trace', true), { initialProps: { index: 0 } });
    expect(ticks).toEqual([]);
    rerender({ index: 1 });
    now += 100;
    rerender({ index: 0 });
    expect(ticks).toEqual([VISUALIZER.TICK_HZ, VISUALIZER.TICK_BACK_HZ]);
  });

  it('is silent when off, on a new trace, and between ticks closer than TICK_MIN_GAP_MS', () => {
    const { rerender } = renderHook(({ index, trace, on }) => stepSound.useStepSound(index, trace, on), {
      initialProps: { index: 0, trace: 'a', on: false },
    });
    rerender({ index: 1, trace: 'a', on: false });
    rerender({ index: 0, trace: 'b', on: true });
    expect(ticks).toEqual([]);
    rerender({ index: 1, trace: 'b', on: true });
    now += VISUALIZER.TICK_MIN_GAP_MS - 1;
    rerender({ index: 2, trace: 'b', on: true });
    expect(ticks).toHaveLength(1);
    now += VISUALIZER.TICK_MIN_GAP_MS;
    rerender({ index: 3, trace: 'b', on: true });
    expect(ticks).toHaveLength(2);
  });
});

describe('useSoundSetting', () => {
  it('is on by default and keeps "off" across visits', () => {
    const { result } = renderHook(() => stepSound.useSoundSetting());
    expect(result.current[0]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
    expect(localStorage.getItem(VISUALIZER.SOUND_KEY)).toBe('off');
    expect(renderHook(() => stepSound.useSoundSetting()).result.current[0]).toBe(false);
    act(() => result.current[1]());
    expect(localStorage.getItem(VISUALIZER.SOUND_KEY)).toBeNull();
  });
});

describe('PlayerBar sound toggle', () => {
  const player = {
    index: 0, playing: false, speed: 1, navigation: 'jump', setIndex: jest.fn(), next: jest.fn(), prev: jest.fn(),
    first: jest.fn(), last: jest.fn(), toggle: jest.fn(), pause: jest.fn(), setSpeed: jest.fn(),
  } as unknown as Player;

  it('shows the state as a pressed toggle and calls back', () => {
    const toggle = jest.fn();
    const { rerender } = render(<PlayerBar player={player} total={5} sound={{ on: true, toggle }} />);
    const button = screen.getByRole('button', { name: 'Step sound' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    expect(toggle).toHaveBeenCalledTimes(1);
    rerender(<PlayerBar player={player} total={5} sound={{ on: false, toggle }} />);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('has no toggle without the prop', () => {
    render(<PlayerBar player={player} total={5} />);
    expect(screen.queryByRole('button', { name: 'Step sound' })).toBeNull();
  });
});
