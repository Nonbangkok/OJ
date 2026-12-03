import { act, renderHook } from '@testing-library/react';
import searchService from '../../../services/searchService';
import { useAuth } from '../../../context/AuthContext';
import { useSettings } from '../../../context/SettingsContext';
import { getSearchIndexState } from '../../../features/spotlight/searchIndexStore';
import {
  markSearchIndexStale,
  resetSearchIndex,
  useSearchIndex,
  useSearchIndexWarmup,
} from '../../../features/spotlight/useSearchIndex';
import type { SearchIndex } from '../../../types';

jest.mock('../../../services/searchService', () => ({ __esModule: true, default: { getIndex: jest.fn() } }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../context/SettingsContext', () => ({ useSettings: jest.fn() }));

const getIndex = searchService.getIndex as jest.Mock;
const mockAuth = useAuth as jest.Mock;
const mockSettings = useSettings as jest.Mock;

const idx = (tag: string) => ({ tag } as unknown as SearchIndex);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-03T00:00:00Z'));
  resetSearchIndex();
  getIndex.mockReset();
  getIndex.mockResolvedValue(idx('a'));
  mockAuth.mockReturnValue({ user: { id: 1 } });
  mockSettings.mockReturnValue({ isPrivateMode: false });
});
afterEach(() => { jest.useRealTimers(); });

describe('useSearchIndex', () => {
  it('warm-up fetches once per user when idle', async () => {
    renderHook(() => useSearchIndexWarmup());
    renderHook(() => useSearchIndexWarmup());
    act(() => { jest.runAllTimers(); });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(1);
  });

  it('open reuses a fresh index', async () => {
    const first = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    await flush();
    first.rerender({ open: false });
    first.rerender({ open: true });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(1);
    expect(first.result.current.index).toEqual(idx('a'));
  });

  it('open refetches after 60 s', async () => {
    const hook = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    await flush();
    hook.rerender({ open: false });
    act(() => { jest.advanceTimersByTime(60_001); });
    hook.rerender({ open: true });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(2);
  });

  it('markSearchIndexStale makes the next open refetch and does not fetch by itself', async () => {
    const hook = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    await flush();
    hook.rerender({ open: false });
    act(() => { markSearchIndexStale(); });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(1);
    hook.rerender({ open: true });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(2);
  });

  it('drops the held index when the user changes', async () => {
    const hook = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    await flush();
    expect(hook.result.current.index).toEqual(idx('a'));
    let resolve!: (v: SearchIndex) => void;
    getIndex.mockReturnValueOnce(new Promise<SearchIndex>((r) => { resolve = r; }));
    mockAuth.mockReturnValue({ user: { id: 2 } });
    hook.rerender({ open: true });
    expect(hook.result.current.index).toBeNull();
    resolve(idx('b'));
    await flush();
    expect(hook.result.current.index).toEqual(idx('b'));
  });

  it('a failed fetch keeps the old index', async () => {
    const hook = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    await flush();
    hook.rerender({ open: false });
    act(() => { markSearchIndexStale(); });
    getIndex.mockRejectedValueOnce(new Error('boom'));
    hook.rerender({ open: true });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(2);
    expect(hook.result.current.index).toEqual(idx('a'));
  });

  it('PRIVATE-mode guest never fetches', async () => {
    mockAuth.mockReturnValue({ user: null });
    mockSettings.mockReturnValue({ isPrivateMode: true });
    const hook = renderHook(() => useSearchIndex(true));
    await flush();
    expect(getIndex).not.toHaveBeenCalled();
    expect(hook.result.current.index).toBeNull();
  });

  it('PUBLIC-mode guest fetches on open', async () => {
    mockAuth.mockReturnValue({ user: null });
    renderHook(() => useSearchIndex(true));
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(1);
  });

  it('a stale mark during an in-flight fetch survives the response', async () => {
    let resolve!: (v: SearchIndex) => void;
    getIndex.mockReturnValueOnce(new Promise<SearchIndex>((r) => { resolve = r; }));
    const hook = renderHook(({ open }) => useSearchIndex(open), { initialProps: { open: true } });
    act(() => { markSearchIndexStale(); });
    resolve(idx('a'));
    await flush();
    hook.rerender({ open: false });
    hook.rerender({ open: true });
    await flush();
    expect(getIndex).toHaveBeenCalledTimes(2);
  });

  it('switching users or logging out empties the store and ignores a late response', async () => {
    let resolveA!: (v: SearchIndex) => void;
    getIndex.mockReturnValueOnce(new Promise<SearchIndex>((r) => { resolveA = r; }));
    const hook = renderHook(() => { useSearchIndexWarmup(); return useSearchIndex(true); });
    mockAuth.mockReturnValue({ user: { id: 2 } });
    getIndex.mockResolvedValueOnce(idx('b'));
    hook.rerender();
    await flush();
    resolveA(idx('a'));
    await flush();
    expect(getSearchIndexState().userKey).toBe(2);
    expect(getSearchIndexState().index).toEqual(idx('b'));
    mockAuth.mockReturnValue({ user: null });
    mockSettings.mockReturnValue({ isPrivateMode: true });
    hook.rerender();
    await flush();
    expect(getSearchIndexState().index).toBeNull();
    expect(getSearchIndexState().userKey).toBeNull();
  });
});
