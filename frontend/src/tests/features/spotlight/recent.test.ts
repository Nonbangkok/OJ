import { renderHook } from '@testing-library/react';
import { readRecent, recordRecent, visibleRecent } from '../../../features/spotlight/recent';
import { useRecordRecent } from '../../../features/spotlight/useRecordRecent';
import type { SearchIndex } from '../../../types/api';

let mockUser: { id: number } | null = { id: 1 };
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

const entry = (id: string, kind: 'problem' | 'lesson' | 'contest' | 'user' = 'problem') => ({ kind, id, title: `T ${id}` });

beforeEach(() => {
  window.localStorage.clear();
  mockUser = { id: 1 };
});
afterEach(() => jest.restoreAllMocks());

describe('recent', () => {
  it('records most-recent-first without duplicates', () => {
    recordRecent(1, entry('a'), 1);
    recordRecent(1, entry('b'), 2);
    recordRecent(1, entry('a'), 3);
    expect(readRecent(1).map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('caps at SPOTLIGHT.RECENT_MAX', () => {
    for (let i = 0; i < 10; i += 1) recordRecent(1, entry(`p${i}`), i);
    expect(readRecent(1)).toHaveLength(8);
  });

  it('keys storage by user id', () => {
    recordRecent(1, entry('a'));
    expect(readRecent(2)).toEqual([]);
  });

  it('ignores corrupt JSON and overwrites it', () => {
    window.localStorage.setItem('oj.spotlight.recent.1', '{bad');
    expect(readRecent(1)).toEqual([]);
    recordRecent(1, entry('a'));
    expect(() => JSON.parse(window.localStorage.getItem('oj.spotlight.recent.1') ?? '')).not.toThrow();
    expect(readRecent(1)).toHaveLength(1);
  });

  it('survives storage throwing', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(() => recordRecent(1, entry('a'))).not.toThrow();
  });

  it('visibleRecent drops entries missing from the index and refreshes titles', () => {
    const index = {
      problems: [{ id: '1', title: 'P1' }],
      lessons: [{ slug: 'l', title: 'Fresh lesson' }],
      contests: [{ id: 5, title: 'C5' }],
      recent: null,
    } as unknown as SearchIndex;
    const entries = [
      { ...entry('1'), at: 1 },
      { ...entry('2'), at: 2 },
      { ...entry('l', 'lesson'), title: 'Old', at: 3 },
      { ...entry('5', 'contest'), at: 4 },
      { ...entry('ann', 'user'), at: 5 },
    ];
    expect(visibleRecent(entries, index).map((e) => [e.kind, e.id, e.title])).toEqual([
      ['problem', '1', 'P1'], ['lesson', 'l', 'Fresh lesson'], ['contest', '5', 'C5'], ['user', 'ann', 'T ann'],
    ]);
    expect(visibleRecent(entries, null).map((e) => e.kind)).toEqual(['user']);
  });
});

describe('useRecordRecent', () => {
  it('records once per kind+id', () => {
    const { rerender } = renderHook(() => useRecordRecent(entry('a')));
    rerender();
    expect(readRecent(1)).toHaveLength(1);
  });

  it('does nothing for guests or a null entry', () => {
    mockUser = null;
    renderHook(() => useRecordRecent(entry('a')));
    mockUser = { id: 1 };
    renderHook(() => useRecordRecent(null));
    expect(readRecent(1)).toEqual([]);
  });
});
