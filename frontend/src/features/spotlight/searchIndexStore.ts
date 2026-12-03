import searchService from '../../services/searchService';
import { SPOTLIGHT } from '../../config/constants';
import type { SearchIndex } from '../../types';

export type SearchUserKey = number | 'guest';

export interface SearchIndexState {
  userKey: SearchUserKey | null;
  index: SearchIndex | null;
  fetchedAt: number;
  stale: boolean;
  inFlight: Promise<void> | null;
}

const EMPTY: SearchIndexState = { userKey: null, index: null, fetchedAt: 0, stale: false, inFlight: null };

let state: SearchIndexState = EMPTY;
let staleGeneration = 0;
const listeners = new Set<() => void>();

function setState(next: SearchIndexState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeSearchIndex(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getSearchIndexState(): SearchIndexState {
  return state;
}

/** The next open refetches; nothing is fetched by this call. */
export function markSearchIndexStale(): void {
  staleGeneration += 1;
  if (state.stale) return;
  setState({ ...state, stale: true });
}

export function resetSearchIndex(): void {
  warmedFor = null;
  setState(EMPTY);
}

/** Drops a held or in-flight index that belongs to someone other than `userKey` (logout, user switch). */
export function dropIndexUnlessUser(userKey: SearchUserKey): void {
  if (state.userKey !== null && state.userKey !== userKey) resetSearchIndex();
}

export function needsFetch(userKey: SearchUserKey): boolean {
  return (
    state.index === null
    || state.userKey !== userKey
    || state.stale
    || Date.now() - state.fetchedAt > SPOTLIGHT.INDEX_STALE_MS
  );
}

/** Fetches for `userKey` unless one is already running for it; failures are swallowed. */
export function fetchSearchIndex(userKey: SearchUserKey): Promise<void> {
  if (state.inFlight && state.userKey === userKey) return state.inFlight;
  const keep = state.userKey === userKey;
  const startGeneration = staleGeneration;
  const promise: Promise<void> = searchService.getIndex().then(
    (index) => {
      if (state.inFlight !== promise) return;
      setState({ userKey, index, fetchedAt: Date.now(), stale: staleGeneration !== startGeneration, inFlight: null });
    },
    () => {
      if (state.inFlight !== promise) return;
      setState({ ...state, inFlight: null });
    },
  );
  setState({
    userKey,
    index: keep ? state.index : null,
    fetchedAt: keep ? state.fetchedAt : 0,
    stale: keep ? state.stale : false,
    inFlight: promise,
  });
  return promise;
}

let warmedFor: SearchUserKey | null = null;

export function claimWarmup(userKey: SearchUserKey): boolean {
  if (warmedFor === userKey) return false;
  warmedFor = userKey;
  return true;
}
