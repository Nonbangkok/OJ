import api from '../../services/api';
import { clearWarmReads, warmable, warmGet, WARM_TTL_MS, type ReadOptions } from '../../services/readCache';

jest.mock('../../services/api', () => ({ __esModule: true, default: { get: jest.fn() } }));

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('warmable reads', () => {
  let clock = 0;
  const now = () => clock;
  beforeEach(() => { clock = 0; });

  const setup = (keepMs = 0) => {
    const read = jest.fn((args: [string], _options: ReadOptions) => Promise.resolve(`${args[0]}#${read.mock.calls.length}`));
    return { read, get: warmable(read, (id: string) => id, { keepMs, now }) };
  };

  it('hands a warmed response to the next call instead of asking again', async () => {
    const { read, get } = setup();
    get.warm('A');
    expect(read).toHaveBeenCalledWith(['A'], { warm: true });
    await expect(get('A')).resolves.toBe('A#1');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('takes a warmed response once, and never one older than the TTL', async () => {
    const { read, get } = setup();
    get.warm('A');
    await get('A');
    await expect(get('A')).resolves.toBe('A#2');

    get.warm('B');
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    clock += WARM_TTL_MS;
    await expect(get('B')).resolves.toBe('B#4');
    expect(read).toHaveBeenLastCalledWith(['B'], { warm: false });
  });

  it('does not warm twice while a fresh warm is held', () => {
    const { read, get } = setup();
    get.warm('A');
    get.warm('A');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('shares a pending request between identical calls, warm or not', async () => {
    const pending = deferred<string>();
    const read = jest.fn(() => pending.promise);
    const get = warmable(read, (id: string) => id, { now });
    get.warm('A');
    const first = get('A');
    const second = get('A');
    pending.resolve('a');
    await expect(Promise.all([first, second])).resolves.toEqual(['a', 'a']);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('asks again, as the page, when the warm read it took fails', async () => {
    const read = jest.fn()
      .mockRejectedValueOnce(new Error('401'))
      .mockResolvedValueOnce('fresh');
    const get = warmable(read, (id: string) => id, { now });
    get.warm('A');
    await expect(get('A')).resolves.toBe('fresh');
    expect(read.mock.calls.map((call) => call[1])).toEqual([{ warm: true }, { warm: false }]);
  });

  it('forgets a failed warm read without an unhandled rejection', async () => {
    const read = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('ok');
    const get = warmable(read, () => '', { now });
    get.warm();
    await Promise.resolve();
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    await expect(get()).resolves.toBe('ok');
    expect(read).toHaveBeenLastCalledWith([], { warm: false });
  });

  it('passes a failure of the page\'s own read through', async () => {
    const read = jest.fn().mockRejectedValue(new Error('404'));
    const get = warmable(read, () => '', { now });
    await expect(get()).rejects.toThrow('404');
  });

  it('keeps the last value for peek only with keepMs, and only that long', async () => {
    const plain = setup();
    await plain.get('A');
    expect(plain.get.peek('A')).toBeUndefined();

    const kept = setup(1000);
    await kept.get('A');
    expect(kept.get.peek('A')).toBe('A#1');
    expect(kept.get.peek('B')).toBeUndefined();
    clock += 1000;
    expect(kept.get.peek('A')).toBeUndefined();
  });

  it('does not warm again what it answered within the warm TTL', async () => {
    const { read, get } = setup(60_000);
    await get('A');
    get.warm('A');
    expect(read).toHaveBeenCalledTimes(1);
    clock += WARM_TTL_MS;
    get.warm('A');
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps at most 40 values, dropping the oldest', async () => {
    const { get } = setup(60_000);
    for (let i = 0; i <= 40; i += 1) await get(`P${i}`);
    expect(get.peek('P0')).toBeUndefined();
    expect(get.peek('P40')).toBe('P40#41');
  });

  it('clearWarmReads drops held, pending and kept reads of every warmable', async () => {
    const { read, get } = setup(60_000);
    await get('A');
    get.warm('B');
    clearWarmReads();
    expect(get.peek('A')).toBeUndefined();
    await get('B');
    expect(read).toHaveBeenCalledTimes(3);
  });
});

describe('warmGet', () => {
  const apiGet = api.get as jest.Mock;
  beforeEach(() => { apiGet.mockReset(); apiGet.mockResolvedValue({ data: 'body' }); });

  it('marks warm requests and leaves plain calls as they were', async () => {
    await expect(warmGet('/me', { warm: false })).resolves.toBe('body');
    expect(apiGet).toHaveBeenLastCalledWith('/me');
    await warmGet('/me', { warm: true });
    expect(apiGet).toHaveBeenLastCalledWith('/me', { ojWarm: true });
    await warmGet('/list', { warm: true }, { params: { q: 1 } });
    expect(apiGet).toHaveBeenLastCalledWith('/list', { params: { q: 1 }, ojWarm: true });
    await warmGet('/list', { warm: false }, { params: { q: 1 } });
    expect(apiGet).toHaveBeenLastCalledWith('/list', { params: { q: 1 } });
  });
});
