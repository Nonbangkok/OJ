import session from 'express-session';
import type { SessionData } from 'express-session';
import { throttleSessionTouch } from '../../utils/sessionTouchThrottle';

const INTERVAL = 60_000;
const sessionData = { cookie: { originalMaxAge: 1000 } } as unknown as SessionData;

const touchInto = (store: session.Store, sid: string) => new Promise<void>((resolve, reject) => {
  store.touch!(sid, sessionData, (err?: unknown) => (err ? reject(err) : resolve()));
});

const makeStore = () => {
  const store = new session.MemoryStore();
  const touch = jest.fn((_sid: string, _session: SessionData, callback?: (err?: unknown) => void) => callback?.());
  store.touch = touch;
  return { store, touch };
};

describe('throttleSessionTouch', () => {
  it('touches a session once per interval', async () => {
    let now = 1_000_000;
    const { store, touch } = makeStore();
    throttleSessionTouch(store, INTERVAL, () => now);

    await touchInto(store, 'a');
    now += INTERVAL - 1;
    await touchInto(store, 'a');
    expect(touch).toHaveBeenCalledTimes(1);

    now += 1;
    await touchInto(store, 'a');
    expect(touch).toHaveBeenCalledTimes(2);
  });

  it('keeps sessions apart', async () => {
    const { store, touch } = makeStore();
    throttleSessionTouch(store, INTERVAL, () => 5);

    await touchInto(store, 'a');
    await touchInto(store, 'b');
    expect(touch.mock.calls.map(([sid]) => sid)).toEqual(['a', 'b']);
  });

  it('does not count a failed touch', async () => {
    const { store, touch } = makeStore();
    touch.mockImplementationOnce((_sid, _session, callback) => callback?.(new Error('db down')));
    throttleSessionTouch(store, INTERVAL, () => 5);

    await expect(touchInto(store, 'a')).rejects.toThrow('db down');
    await touchInto(store, 'a');
    expect(touch).toHaveBeenCalledTimes(2);
  });

  it('forgets a destroyed session, so a reused id is touched again', async () => {
    const { store, touch } = makeStore();
    throttleSessionTouch(store, INTERVAL, () => 5);

    await touchInto(store, 'a');
    await new Promise<void>((resolve) => { store.destroy('a', () => resolve()); });
    await touchInto(store, 'a');
    expect(touch).toHaveBeenCalledTimes(2);
  });

  it('leaves a store without touch alone', () => {
    const store = new session.MemoryStore();
    (store as { touch?: unknown }).touch = undefined;
    expect(throttleSessionTouch(store, INTERVAL)).toBe(store);
    expect(store.touch).toBeUndefined();
  });
});
