import { useEffect, useSyncExternalStore } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import type { SearchIndex } from '../../types';
import {
  claimWarmup,
  dropIndexUnlessUser,
  fetchSearchIndex,
  getSearchIndexState,
  needsFetch,
  subscribeSearchIndex,
} from './searchIndexStore';

export { markSearchIndexStale, resetSearchIndex } from './searchIndexStore';

const WARMUP_FALLBACK_MS = 1500;

/** Once per tab per signed-in user, fetches the index when the browser is idle. */
export function useSearchIndexWarmup(): void {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    dropIndexUnlessUser(userId ?? 'guest');
    if (userId === undefined) return undefined;
    const run = () => {
      if (claimWarmup(userId) && needsFetch(userId)) void fetchSearchIndex(userId);
    };
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(run);
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(run, WARMUP_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [userId]);
}

export function useSearchIndex(open: boolean): { index: SearchIndex | null; loading: boolean } {
  const { user } = useAuth();
  const { isPrivateMode } = useSettings();
  const userKey = user?.id ?? 'guest';
  const blocked = user === null || user === undefined ? isPrivateMode : false;
  const state = useSyncExternalStore(subscribeSearchIndex, getSearchIndexState);

  useEffect(() => {
    if (!open || blocked) return;
    if (needsFetch(userKey)) void fetchSearchIndex(userKey);
  }, [open, blocked, userKey]);

  const mine = state.userKey === userKey;
  return {
    index: mine && !blocked ? state.index : null,
    loading: open && !blocked && state.inFlight !== null && mine,
  };
}
