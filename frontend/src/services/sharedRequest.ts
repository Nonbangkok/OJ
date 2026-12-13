/**
 * Wraps a read so that calls made while an identical one is still pending get
 * that same promise instead of a second request. A page and the shell often
 * ask for the same data in the same tick (the contest list, the unfiltered
 * status counts); nothing is cached once the request settles.
 */
export function shareInFlight<A extends unknown[], R>(
  read: (...args: A) => Promise<R>,
  keyOf: (...args: A) => string = () => '',
): (...args: A) => Promise<R> {
  const pending = new Map<string, Promise<R>>();
  return (...args: A) => {
    const key = keyOf(...args);
    const existing = pending.get(key);
    if (existing) return existing;
    const request = read(...args).finally(() => { pending.delete(key); });
    pending.set(key, request);
    return request;
  };
}
