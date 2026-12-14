import { act, renderHook, waitFor } from '@testing-library/react';
import { useLearnData } from '../../../features/learn/useLearnData';

interface Doc { title: string; done: boolean }

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
};

describe('useLearnData with a kept copy (stale-while-revalidate)', () => {
  it('shows the kept copy at once, then the answer', async () => {
    const answer = deferred<Doc>();
    const fetcher = jest.fn(() => answer.promise);
    const kept: Doc = { title: 'old', done: false };
    const peek = jest.fn(() => kept);
    const { result } = renderHook(() => useLearnData('a', fetcher, peek));
    expect(result.current).toMatchObject({ data: kept, loading: false });
    await act(async () => { answer.resolve({ title: 'new', done: false }); });
    expect(result.current.data).toEqual({ title: 'new', done: false });
  });

  it('keeps the kept object when the answer is the same, so nothing rebuilds', async () => {
    const kept: Doc = { title: 'same', done: false };
    const fetcher = jest.fn(() => Promise.resolve({ title: 'same', done: false }));
    const peek = () => kept;
    const { result } = renderHook(() => useLearnData('a', fetcher, peek));
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.data).toBe(kept);
  });

  it('keeps a patch made on the kept copy instead of the answer then in flight', async () => {
    const answer = deferred<Doc>();
    const kept: Doc = { title: 'old', done: false };
    const fetcher = () => answer.promise;
    const peek = () => kept;
    const { result } = renderHook(() => useLearnData('a', fetcher, peek));
    act(() => { result.current.update((doc) => ({ ...doc, done: true })); });
    await act(async () => { answer.resolve({ title: 'old', done: false }); });
    expect(result.current.data).toEqual({ title: 'old', done: true });
  });

  it('loads as before without a kept copy', async () => {
    const answer = deferred<Doc>();
    const fetcher = () => answer.promise;
    const peek = () => undefined;
    const { result } = renderHook(() => useLearnData('a', fetcher, peek));
    expect(result.current).toMatchObject({ data: null, loading: true });
    await act(async () => { answer.resolve({ title: 't', done: false }); });
    expect(result.current).toMatchObject({ data: { title: 't', done: false }, loading: false });
  });
});
