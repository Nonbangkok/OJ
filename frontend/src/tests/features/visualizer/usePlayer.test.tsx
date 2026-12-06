import { act, renderHook } from '@testing-library/react';
import { usePlayer } from '../../../features/visualizer/usePlayer';
import { VISUALIZER } from '../../../config/constants';

const BASE = VISUALIZER.BASE_STEP_MS;

describe('usePlayer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('starts at 0, paused, speed 1', () => {
    const { result } = renderHook(() => usePlayer(5, 'a'));
    expect(result.current.index).toBe(0);
    expect(result.current.playing).toBe(false);
    expect(result.current.speed).toBe(1);
  });

  it('next clamps at the last step, prev at 0, first/last/setIndex work', () => {
    const { result } = renderHook(() => usePlayer(3, 'a'));
    act(() => result.current.prev());
    expect(result.current.index).toBe(0);
    act(() => result.current.next());
    act(() => result.current.next());
    act(() => result.current.next());
    expect(result.current.index).toBe(2);
    act(() => result.current.first());
    expect(result.current.index).toBe(0);
    act(() => result.current.last());
    expect(result.current.index).toBe(2);
    act(() => result.current.setIndex(1));
    expect(result.current.index).toBe(1);
    act(() => result.current.setIndex(99));
    expect(result.current.index).toBe(2);
    act(() => result.current.setIndex(-4));
    expect(result.current.index).toBe(0);
  });

  it('toggle plays and advances every BASE_STEP_MS / speed, stopping at the last step', () => {
    const { result } = renderHook(() => usePlayer(3, 'a'));
    act(() => result.current.toggle());
    expect(result.current.playing).toBe(true);
    act(() => jest.advanceTimersByTime(BASE - 1));
    expect(result.current.index).toBe(0);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.index).toBe(1);
    act(() => jest.advanceTimersByTime(BASE));
    expect(result.current.index).toBe(2);
    expect(result.current.playing).toBe(false);
    act(() => jest.advanceTimersByTime(BASE * 3));
    expect(result.current.index).toBe(2);
  });

  it('pause stops the timer', () => {
    const { result } = renderHook(() => usePlayer(5, 'a'));
    act(() => result.current.toggle());
    act(() => result.current.pause());
    act(() => jest.advanceTimersByTime(BASE * 3));
    expect(result.current.index).toBe(0);
    expect(result.current.playing).toBe(false);
  });

  it('setSpeed(2) halves the interval', () => {
    const { result } = renderHook(() => usePlayer(5, 'a'));
    act(() => result.current.setSpeed(2));
    act(() => result.current.toggle());
    act(() => jest.advanceTimersByTime(BASE / 2));
    expect(result.current.index).toBe(1);
  });

  it('changing resetKey resets to 0 and pauses', () => {
    const { result, rerender } = renderHook(({ k }) => usePlayer(5, k), { initialProps: { k: 'a' } });
    act(() => result.current.next());
    act(() => result.current.toggle());
    rerender({ k: 'b' });
    expect(result.current.index).toBe(0);
    expect(result.current.playing).toBe(false);
    act(() => jest.advanceTimersByTime(BASE * 3));
    expect(result.current.index).toBe(0);
  });

  it('toggle at the last step restarts from 0 and plays', () => {
    const { result } = renderHook(() => usePlayer(3, 'a'));
    act(() => result.current.last());
    act(() => result.current.toggle());
    expect(result.current.index).toBe(0);
    expect(result.current.playing).toBe(true);
    act(() => jest.advanceTimersByTime(BASE));
    expect(result.current.index).toBe(1);
  });

  it('clears its timer on unmount', () => {
    const { result, unmount } = renderHook(() => usePlayer(5, 'a'));
    act(() => result.current.toggle());
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clamps the index when the step count shrinks', () => {
    const { result, rerender } = renderHook(({ n }) => usePlayer(n, 'a'), { initialProps: { n: 5 } });
    act(() => result.current.last());
    rerender({ n: 2 });
    expect(result.current.index).toBe(1);
  });
  it('records how the step was reached: Next, Prev and Play step; the slider, First, Last and a new trace jump', () => {
    const { result, rerender } = renderHook(({ key }) => usePlayer(5, key), { initialProps: { key: 'a' } });
    expect(result.current.navigation).toBe('jump');
    act(() => result.current.next());
    expect(result.current.navigation).toBe('step');
    act(() => result.current.setIndex(3));
    expect(result.current.navigation).toBe('jump');
    act(() => result.current.prev());
    expect([result.current.index, result.current.navigation]).toEqual([2, 'step']);
    act(() => result.current.last());
    expect(result.current.navigation).toBe('jump');
    act(() => result.current.first());
    expect(result.current.navigation).toBe('jump');
    act(() => result.current.toggle());
    act(() => jest.advanceTimersByTime(BASE));
    expect([result.current.index, result.current.navigation]).toEqual([1, 'step']);
    rerender({ key: 'b' });
    expect([result.current.index, result.current.navigation]).toEqual([0, 'jump']);
    act(() => result.current.last());
    act(() => result.current.toggle());
    // Play from the end restarts at step 1: a jump.
    expect([result.current.index, result.current.navigation]).toEqual([0, 'jump']);
  });
});
