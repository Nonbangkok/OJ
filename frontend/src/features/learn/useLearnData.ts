import { useEffect, useState } from 'react';
import { getErrorStatus } from '../../utils/error';

interface Loaded<T> {
  key: string;
  attempt: number;
  data: T | null;
  error: unknown;
  /** Set when a local patch landed on the kept copy: the answer then in flight is ignored. */
  pinned?: boolean;
}

export interface LearnData<T> {
  data: T | null;
  loading: boolean;
  /** The request failed with 404 (missing, or hidden from this viewer). */
  notFound: boolean;
  failed: boolean;
  reload: () => void;
  /** Patch the loaded data locally (optimistic updates). */
  update: (patch: (current: T) => T) => void;
}

/** The fresh answer, or the kept copy when nothing changed, so content keyed on it does not rebuild. */
const sameOr = <T>(kept: T | undefined, fresh: T): T =>
  kept !== undefined && JSON.stringify(kept) === JSON.stringify(fresh) ? kept : fresh;

/**
 * Load `fetcher(key)` whenever `key` changes. Loading is derived from whether
 * the stored result belongs to the current key and attempt, so no state is set
 * synchronously in the effect. `fetcher` (and `peek`) must be stable
 * (module-level) functions.
 *
 * With `peek` (stale-while-revalidate), a copy this browser already holds for
 * the key is shown at once while the request runs, then replaced by the answer.
 */
export function useLearnData<T>(
  key: string,
  fetcher: (key: string) => Promise<T>,
  peek?: (key: string) => T | undefined,
): LearnData<T> {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T>>({ key: '', attempt: -1, data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    const kept = peek?.(key);
    const settle = (next: Loaded<T>) => setLoaded((state) => (
      state.pinned && state.key === key && state.attempt === attempt ? state : next
    ));
    fetcher(key).then(
      (data) => { if (!cancelled) settle({ key, attempt, data: sameOr(kept, data), error: null }); },
      (error: unknown) => { if (!cancelled) settle({ key, attempt, data: null, error }); },
    );
    return () => { cancelled = true; };
  }, [key, attempt, fetcher, peek]);

  const sameKey = loaded.key === key;
  const current = sameKey && loaded.attempt === attempt;
  const error = current ? loaded.error : null;
  const kept = current ? undefined : peek?.(key);
  return {
    data: kept ?? (sameKey ? loaded.data : null),
    loading: !current && kept === undefined,
    notFound: error !== null && getErrorStatus(error) === 404,
    failed: error !== null && getErrorStatus(error) !== 404,
    reload: () => setAttempt((n) => n + 1),
    update: (patch) => setLoaded((state) => {
      if (state.key === key && state.attempt === attempt) {
        return state.data === null ? state : { ...state, data: patch(state.data) };
      }
      // Patching the kept copy before the answer came: keep the patch, drop that answer.
      return kept === undefined ? state : { key, attempt, data: patch(kept), error: null, pinned: true };
    }),
  };
}
