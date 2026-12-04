import rangeAdd from '../../../../features/visualizer/algorithms/advanced-trees/fenwickRangeAdd';

const defaults = Object.fromEntries(rangeAdd.options.map((o) => [o.key, o.defaultValue]));
const run = (options: Record<string, string> = defaults, text = '') => {
  const r = rangeAdd.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return rangeAdd.trace(r.value);
};
const codeLines = rangeAdd.code.split('\n');
const startsWith = (line: number[], text: string) => line.some((l) => codeLines[l - 1].trim().startsWith(text));

describe('fenwick range add / point query module', () => {
  it('has a fixed input: every text parses, and the format says so', () => {
    expect(rangeAdd.inputFormat).toMatch(/fixed/i);
    expect(rangeAdd.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of rangeAdd.examples) expect(rangeAdd.parse(ex.input, { ...defaults, ...ex.options }).ok).toBe(true);
    expect(rangeAdd.parse('anything at all', defaults).ok).toBe(true);
  });

  it('runs main as written: prints 0 3 3 13 13 10 and ends with the difference tree of the lesson', () => {
    const steps = run();
    const printed = steps.filter((s) => startsWith(s.line, 'return s;') && s.view.sum !== null).map((s) => s.view.sum);
    expect(printed).toEqual([0, 3, 3, 13, 13, 10]);
    const last = steps[steps.length - 1].view;
    // d = [0, 3, 0, 10, 0, -3, -10] on positions 1..7 (the lesson: d2 = 3, d4 = 10, d6 = -3, d7 = -10).
    expect(last.a).toEqual([0, 3, 0, 10, 0, -3, -10]);
    expect(last.t[3]).toBe(13);
    expect(last.values).toEqual([0, 3, 3, 13, 13, 10, '-']);
    expect(last.n).toBe(7);
  });

  it('walks addAt like the lesson: rangeAdd(2, 5, 3) visits 2, 4 and 6; rangeAdd(4, 6, 10) visits 4 and 7', () => {
    const steps = run();
    const adds = steps.filter((s) => s.view.dir === 'up' && s.view.cur !== null).map((s) => s.view.cur);
    expect(adds).toEqual([2, 4, 6, 4, 7]);
    for (const text of [
      'RangeAddFenwick fw(6);', 'fw.rangeAdd(2, 5, 3);', 'fw.rangeAdd(4, 6, 10);', 'addAt(l, x);', 'addAt(r + 1, -x);',
      'for (; i <= n + 1; i += i & -i) t[i] += delta;', 'long long s = 0;', 'for (; i > 0; i -= i & -i) s += t[i];',
      'for (int i = 1; i <= 6; i++) cout << fw.pointQuery(i)',
    ]) expect([text, steps.some((s) => startsWith(s.line, text))]).toEqual([text, true]);
  });

  it('can fast-forward to the lesson walk-through of pointQuery(4): only t[4] is read', () => {
    const steps = run({ show: 'p4' });
    const reads = steps.filter((s) => s.view.dir === 'down' && s.view.cur !== null).map((s) => s.view.cur);
    expect(reads).toEqual([4]);
    expect(steps[steps.length - 1].view.sum).toBe(13);
    expect(steps.length).toBeLessThan(run().length);
  });
});
