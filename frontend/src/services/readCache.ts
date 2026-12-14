/**
 * Reads that can start before the page asks for them.
 *
 * Every API call is a round trip through the Cloudflare tunnel (~120 ms), and a
 * page used to start its reads only after the click, the route's chunk and its
 * first render. A `warmable` read can be started early with `warm(...)` (on link
 * hover, or in a route loader at navigation start); the page's own call then
 * takes that response instead of asking again.
 *
 * - A warmed response is taken at most once, and only within WARM_TTL_MS of
 *   starting, so a page never shows data older than the hover that fetched it.
 * - Identical calls made while one is pending share it.
 * - A warm read that fails is dropped silently; the page's call then asks again
 *   and handles the error as before. Warm requests carry `ojWarm`, so a 401 on
 *   one never triggers the session-expiry redirect.
 * - With `keepMs`, the last successful value stays readable through `peek` for
 *   stale-while-revalidate: a page shows it at once and replaces it when its
 *   own (always issued) request answers.
 */
import type { AxiosRequestConfig } from 'axios';
import api from './api';

export const WARM_TTL_MS = 10_000;
const KEEP_LIMIT = 40;

/** Every warmable read, so a sign-in or sign-out can drop what another viewer fetched. */
const allReads = new Set<{ clear: () => void }>();

/** Forget every held, pending and kept read (the viewer changed). */
export function clearWarmReads(): void {
  for (const read of allReads) read.clear();
}

export interface ReadOptions {
  /** True when the call only warms the cache (see services/api.ts `ojWarm`). */
  warm: boolean;
}

export type WarmableRead<A extends unknown[], R> = ((...args: A) => Promise<R>) & {
  /** Start the read now so the next call can take it; no-op while a fresh one is held or kept. */
  warm: (...args: A) => void;
  /** The last successful value for these arguments, if kept and recent (see `keepMs`). */
  peek: (...args: A) => R | undefined;
  /** Forget everything held. */
  clear: () => void;
};

interface Warmed<R> { promise: Promise<R>; at: number }
interface Pending<R> { promise: Promise<R>; warm: boolean }
interface Kept<R> { value: R; at: number }

export function warmable<A extends unknown[], R>(
  read: (args: A, options: ReadOptions) => Promise<R>,
  keyOf: (...args: A) => string,
  { keepMs = 0, now = Date.now }: { keepMs?: number; now?: () => number } = {},
): WarmableRead<A, R> {
  const warmed = new Map<string, Warmed<R>>();
  const pending = new Map<string, Pending<R>>();
  const kept = new Map<string, Kept<R>>();

  const remember = (key: string, value: R) => {
    if (keepMs <= 0) return;
    kept.delete(key);
    kept.set(key, { value, at: now() });
    if (kept.size > KEEP_LIMIT) kept.delete(kept.keys().next().value as string);
  };

  const start = (key: string, args: A, warm: boolean): Promise<R> => {
    const promise = read(args, { warm }).then((value) => { remember(key, value); return value; });
    const entry: Pending<R> = { promise, warm };
    pending.set(key, entry);
    const settle = () => { if (pending.get(key) === entry) pending.delete(key); };
    promise.then(settle, settle);
    return promise;
  };

  // A page never sees a warm read's failure: it asks again, as itself.
  const orRetry = (promise: Promise<R>, key: string, args: A): Promise<R> =>
    promise.catch(() => {
      const live = pending.get(key);
      return live && !live.warm ? live.promise : start(key, args, false);
    });

  const call = (...args: A): Promise<R> => {
    const key = keyOf(...args);
    const held = warmed.get(key);
    warmed.delete(key);
    if (held && now() - held.at < WARM_TTL_MS) return orRetry(held.promise, key, args);
    const inFlight = pending.get(key);
    if (inFlight) return inFlight.warm ? orRetry(inFlight.promise, key, args) : inFlight.promise;
    return start(key, args, false);
  };

  call.warm = (...args: A): void => {
    const key = keyOf(...args);
    const held = warmed.get(key);
    if (held && now() - held.at < WARM_TTL_MS) return;
    // An answer kept within the warm TTL is as fresh as a warm read would be.
    const fresh = kept.get(key);
    if (fresh && now() - fresh.at < WARM_TTL_MS) return;
    const entry: Warmed<R> = { promise: pending.get(key)?.promise ?? start(key, args, true), at: now() };
    // A failed warm read is forgotten (and never reported as unhandled).
    entry.promise.catch(() => { if (warmed.get(key) === entry) warmed.delete(key); });
    warmed.set(key, entry);
  };

  call.peek = (...args: A): R | undefined => {
    const hit = kept.get(keyOf(...args));
    return hit && now() - hit.at < keepMs ? hit.value : undefined;
  };

  call.clear = () => { warmed.clear(); pending.clear(); kept.clear(); };

  allReads.add(call);
  return call;
}

/** GET for a warmable read: warm-up requests carry `ojWarm`; plain ones keep their usual call shape. */
export async function warmGet<T>(url: string, { warm }: ReadOptions, config?: AxiosRequestConfig): Promise<T> {
  const merged = warm ? { ...config, ojWarm: true } : config;
  const response = merged === undefined ? await api.get<T>(url) : await api.get<T>(url, merged);
  return response.data;
}
