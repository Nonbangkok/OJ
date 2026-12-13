import { shareInFlight } from '../../services/sharedRequest';

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('shareInFlight', () => {
  it('gives concurrent identical calls one request', async () => {
    const first = deferred<number>();
    const read = jest.fn(() => first.promise);
    const shared = shareInFlight(read);

    const a = shared();
    const b = shared();
    expect(read).toHaveBeenCalledTimes(1);
    first.resolve(7);
    await expect(a).resolves.toBe(7);
    await expect(b).resolves.toBe(7);
  });

  it('asks again once the earlier request has settled', async () => {
    const read = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const shared = shareInFlight(read);

    await expect(shared()).resolves.toBe(1);
    await expect(shared()).resolves.toBe(2);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps calls with different keys apart', () => {
    const read = jest.fn((q: { a?: number }) => Promise.resolve(q.a ?? 0));
    const shared = shareInFlight(read, (q) => JSON.stringify(q));

    void shared({});
    void shared({ a: 1 });
    void shared({});
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('a failure reaches every waiting caller and is not kept', async () => {
    const first = deferred<number>();
    const read = jest.fn().mockReturnValueOnce(first.promise).mockResolvedValueOnce(3);
    const shared = shareInFlight(read);

    const a = shared();
    const b = shared();
    first.reject(new Error('offline'));
    await expect(a).rejects.toThrow('offline');
    await expect(b).rejects.toThrow('offline');
    await expect(shared()).resolves.toBe(3);
  });
});
