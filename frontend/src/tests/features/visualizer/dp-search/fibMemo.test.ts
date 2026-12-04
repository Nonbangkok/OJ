import fibMemo from '../../../../features/visualizer/algorithms/dp-search/fibMemo';
import type { CallTreeView } from '../../../../features/visualizer/renderers/dp-search/CallTreeRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { last, must } from './helpers';

const noOpts = {};
const errorsOf = (text: string) => {
  const r = fibMemo.parse(text, noOpts);
  return 'errors' in r ? r.errors : [];
};
const run = (n: number) => {
  const r = fibMemo.parse(String(n), noOpts);
  if (!('value' in r)) throw new Error('parse failed');
  return fibMemo.trace(r.value);
};
const litText = (line: number[]) => line.map((l) => fibMemo.code.split('\n')[l - 1]).join('\n');

// Independent reference: count the calls and memo hits of the memoised recursion.
function reference(n: number) {
  const memo = Array<number>(n + 1).fill(-1);
  let calls = 0;
  let hits = 0;
  const fib = (k: number): number => {
    calls++;
    if (k <= 1) return k;
    if (memo[k] !== -1) { hits++; return memo[k]; }
    return (memo[k] = fib(k - 1) + fib(k - 2));
  };
  return { answer: fib(n), calls, hits };
}

describe('fibMemo module', () => {
  it('parses every example', () => {
    expect(fibMemo.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of fibMemo.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('accepts CRLF and trailing blanks, and rejects out-of-range or malformed input on its line', () => {
    expect(fibMemo.parse('6 \r\n\r\n', noOpts)).toEqual({ ok: true, value: { n: 6 } });
    expect(errorsOf('')).toEqual([{ line: 0, message: expect.any(String) }]);
    expect(errorsOf('11')).toEqual([{ line: 1, message: expect.stringContaining('0 and 10') }]);
    expect(errorsOf('-1')[0].line).toBe(1);
    expect(errorsOf('abc')[0].line).toBe(1);
    expect(errorsOf('1.5')[0].line).toBe(1);
    expect(errorsOf('3 4')[0].line).toBe(1);
    expect(errorsOf('3\n4')).toEqual([{ line: 2, message: 'Expected 1 line, found 2.' }]);
    expect(fibMemo.parse('10', noOpts).ok).toBe(true);
    expect(fibMemo.parse('0', noOpts).ok).toBe(true);
  });

  it('matches an independent reference for every n: answer, calls and memo hits', () => {
    for (let n = 0; n <= 10; n++) {
      const steps = run(n);
      const ref = reference(n);
      const fin = last(steps);
      expect(fin.vars.answer).toBe(ref.answer);
      const view = fin.view as CallTreeView;
      expect(view.nodes.filter((x) => x.state !== 'hidden')).toHaveLength(ref.calls);
      expect(view.nodes.filter((x) => x.state === 'hit')).toHaveLength(ref.hits);
    }
  });

  it('property: random n agree with the reference at every step count', () => {
    const rnd = mulberry32(9);
    for (let t = 0; t < 30; t++) {
      const n = Math.floor(rnd() * 11);
      const steps = run(n);
      expect(last(steps).vars.answer).toBe(reference(n).answer);
    }
  });

  it('draws the lesson sample fib(6): 11 calls, three of them memo hits', () => {
    const final = last(run(6)).view as CallTreeView;
    expect(final.nodes.filter((x) => x.state !== 'hidden')).toHaveLength(11);
    expect(final.nodes.filter((x) => x.state === 'hit').map((x) => x.label)).toEqual(['fib(2)', 'fib(3)', 'fib(4)']);
  });

  it('keeps the drawn tree stable: every step lists the same nodes, hidden until called', () => {
    const steps = run(7);
    const ids = (s: (typeof steps)[number]) => (s.view as CallTreeView).nodes.map((x) => `${x.id}:${x.parent}:${x.label}`);
    for (const s of steps) expect(ids(s)).toEqual(ids(steps[0]));
    expect((steps[0].view as CallTreeView).nodes.every((x) => x.state === 'hidden')).toBe(true);
  });

  it('lights the statement each step depicts', () => {
    const steps = run(6);
    expect(litText(steps[0].line)).toContain('memo.assign(n + 1, -1);');
    const hit = steps.find((s) => s.narration.includes('เคยคิดแล้ว'));
    expect(hit).toBeDefined();
    expect(litText(must(hit).line)).toContain('if (memo[n] != -1) return memo[n];');
    const base = steps.find((s) => s.narration.includes('base case'));
    expect(litText(must(base).line)).toContain('if (n <= 1) return n;');
    const fresh = steps.find((s) => s.narration.includes('ยังไม่เคยคิด'));
    expect(litText(must(fresh).line)).toContain('return memo[n] = fib(n - 1) + fib(n - 2);');
    const store = steps.find((s) => s.narration.includes('จดลง memo'));
    expect(litText(must(store).line)).toContain('return memo[n] = fib(n - 1) + fib(n - 2);');
    expect(litText(last(steps).line)).toContain('cout << fib(n)');
  });

  it('shows memo as an array variable and the call stack', () => {
    const steps = run(5);
    const deep = steps.some((s) => {
      const v = s.vars.stack as { kind: string; items: unknown[] };
      return v.kind === 'stack' && v.items.length > 2;
    });
    expect(deep).toBe(true);
    expect((last(steps).vars.memo as { kind: string }).kind).toBe('array');
  });

  it('stays under MAX_STEPS at the limit', () => {
    expect(run(10).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(run(10).length).toBeLessThan(200);
  });
});
