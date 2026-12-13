import type { SessionData, Store } from 'express-session';

/** Remembered sessions above this many are swept of entries older than the interval. */
const SWEEP_AT = 10_000;

/**
 * express-session calls `store.touch` at the end of every request whose session
 * did not change, and waits for it before ending the response. With
 * connect-pg-simple that is an `UPDATE user_sessions SET expire = ...`: one
 * committed (fsynced) write per authenticated API call, which on the
 * production disk adds a write and its flush to every page's requests.
 *
 * This lets a session's touch through at most once per `intervalMs`. Skipping
 * the others changes no expiry anyone sees: the browser cookie is not rolling
 * (it expires a fixed SESSION_MAX_AGE_MS after the session was last saved),
 * and every touch that does run, like every save, moves the stored expiry to
 * now + SESSION_MAX_AGE_MS, which is never earlier than that cookie's expiry.
 * Saves and destroys are untouched. State is per process (one backend), and a
 * restart only means the first touch of each session runs again.
 */
export function throttleSessionTouch<S extends Store>(store: S, intervalMs: number, now: () => number = Date.now): S {
  const touch = store.touch?.bind(store);
  if (!touch) return store;
  const lastTouch = new Map<string, number>();

  const sweep = (at: number) => {
    if (lastTouch.size < SWEEP_AT) return;
    for (const [sid, time] of lastTouch) if (at - time >= intervalMs) lastTouch.delete(sid);
  };

  store.touch = (sid: string, session: SessionData, callback?: (err?: unknown) => void) => {
    const at = now();
    const previous = lastTouch.get(sid);
    if (previous !== undefined && at - previous < intervalMs) {
      callback?.();
      return;
    }
    touch(sid, session, (err?: unknown) => {
      if (!err) {
        sweep(at);
        lastTouch.set(sid, at);
      }
      callback?.(err);
    });
  };

  const destroy = store.destroy.bind(store);
  store.destroy = (sid: string, callback?: (err?: unknown) => void) => {
    lastTouch.delete(sid);
    destroy(sid, callback);
  };

  return store;
}
