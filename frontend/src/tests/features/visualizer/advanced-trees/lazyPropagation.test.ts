import lazy from '../../../../features/visualizer/algorithms/advanced-trees/lazyPropagation';
import type { LazyInput } from '../../../../features/visualizer/algorithms/advanced-trees/lazyPropagation';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const defaults = Object.fromEntries(lazy.options.map((o) => [o.key, o.defaultValue]));
const errorsOf = (text: string, options = defaults) => {
  const r = lazy.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = defaults): LazyInput => {
  const r = lazy.parse(text, options);
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify(errorsOf(text, options))}`);
  return r.value;
};
const codeLines = lazy.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1].trim());
const startsWith = (line: number[], text: string) => litText(line).some((l) => l.startsWith(text));

const LESSON = '8 5\n3 1 4 1 5 9 2 6\n1 1 6 5\n2 3 5\n1 4 8 -3\n2 1 8\n2 5 6';

describe('lazy propagation module', () => {
  it('parses every example, with both build options', () => {
    expect(lazy.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of lazy.examples) {
      expect(errorsOf(ex.input, { ...defaults, ...ex.options })).toEqual([]);
      for (const build of ['built', 'steps']) expect(errorsOf(ex.input, { ...defaults, build })).toEqual([]);
    }
  });

  it('parses the lesson input and a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 \r\n1 2 3 \r\n1 1 2 -4\r\n2 2 3\r\n\r\n')).toEqual({
      n: 3, a: [1, 2, 3], build: 'built', ops: [{ kind: 'add', l: 1, r: 2, x: -4 }, { kind: 'min', l: 2, r: 3 }],
    });
    expect(valueOf(LESSON).ops).toHaveLength(5);
  });

  it('rejects limits on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('17 1\n' + '1 '.repeat(17).trim() + '\n2 1 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 11').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1\n1 2 3 4\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 -100\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 3\n2 3 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 1 4').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 1 2 3').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 1 2').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 2 1 5').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 1 4 5').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 1 2 100').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n3 1 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 2\n1 2 3\n2 1 1').map((e) => e.line)).toEqual([4]);
    expect(lazy.parse('16 1\n' + '9 '.repeat(16).trim() + '\n1 1 16 -99', defaults).ok).toBe(true);
  });

  it('matches a brute force and keeps the lazy invariant on random inputs, in both build modes', () => {
    const rand = mulberry32(4242);
    const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let round = 0; round < 120; round++) {
      const n = pick(1, 16);
      const q = pick(1, 10);
      const a = Array.from({ length: n }, () => pick(-99, 99));
      const ops: string[] = [];
      for (let k = 0; k < q; k++) {
        const l = pick(1, n);
        const r = pick(l, n);
        ops.push(rand() < 0.5 ? `1 ${l} ${r} ${pick(-99, 99)}` : `2 ${l} ${r}`);
      }
      const real = [...a];
      const expected: number[] = [];
      for (const op of ops) {
        const [type, l, r, x] = op.split(' ').map(Number);
        if (type === 1) for (let i = l; i <= r; i++) real[i - 1] += x;
        else expected.push(Math.min(...real.slice(l - 1, r)));
      }
      const text = `${n} ${q}\n${a.join(' ')}\n${ops.join('\n')}`;
      for (const build of ['built', 'steps']) {
        const steps = lazy.trace(valueOf(text, { ...defaults, build }));
        const answers = steps.filter((s) => startsWith(s.line, 'cout << query(') && s.view.result !== null).map((s) => s.view.result);
        expect(answers).toEqual(expected);
        const last = steps[steps.length - 1].view;
        expect(last.actual).toEqual(real);
        // Invariant of lazy propagation: mn[v] + (tags of v's proper ancestors) is the true minimum of v's range.
        const byV = new Map(last.nodes.map((nd) => [nd.v, nd]));
        for (const nd of last.nodes) {
          let above = 0;
          for (let u = Math.floor(nd.v / 2); u >= 1; u = Math.floor(u / 2)) above += byV.get(u)?.lazy ?? 0;
          expect([nd.v, (nd.value as number) + above]).toEqual([nd.v, Math.min(...real.slice(nd.l - 1, nd.r))]);
        }
      }
    }
  });

  it('follows the lesson: after "1 1 6 5" only [1,4] and [5,6] carry a tag, with the values of the drawing', () => {
    const steps = lazy.trace(valueOf('8 1\n3 1 4 1 5 9 2 6\n1 1 6 5'));
    const nodes = Object.fromEntries(steps[steps.length - 1].view.nodes.map((nd) => [`${nd.l}-${nd.r}`, nd]));
    expect(nodes['1-8']).toMatchObject({ value: 2, lazy: 0 });
    expect(nodes['1-4']).toMatchObject({ value: 6, lazy: 5 });
    expect(nodes['5-8']).toMatchObject({ value: 2, lazy: 0 });
    expect(nodes['5-6']).toMatchObject({ value: 10, lazy: 5 });
    expect(nodes['7-8']).toMatchObject({ value: 2, lazy: 0 });
    expect(nodes['1-2']).toMatchObject({ value: 1, lazy: 0 });
    expect(nodes['3-4']).toMatchObject({ value: 1, lazy: 0 });
    expect(nodes['5-5']).toMatchObject({ value: 5, lazy: 0 });
  });

  it('pushes [1,4] down to its children when "2 3 5" passes through, then clears its tag', () => {
    const steps = lazy.trace(valueOf('8 2\n3 1 4 1 5 9 2 6\n1 1 6 5\n2 3 5'));
    const pushes = steps.filter((s) => s.view.label === '2 3 5' && s.view.pushed !== null);
    // Only nodes with a waiting tag push: [1,4] (v = 2) and [5,6] (v = 6); the root and [5,8] have none.
    expect(pushes.map((s) => [s.view.pushed?.from, s.view.pushed?.to, s.view.pushed?.amount])).toEqual([
      [2, [4, 5], 5],
      [6, [12, 13], 5],
    ]);
    const after = pushes[0].view.nodes;
    const get = (v: number) => after.find((nd) => nd.v === v);
    expect(get(2)).toMatchObject({ lazy: 0, value: 6 });
    expect(get(4)).toMatchObject({ lazy: 5, value: 6 });
    expect(get(5)).toMatchObject({ lazy: 5, value: 6 });
    expect(steps[steps.length - 1].view.result).toBe(6);
    expect(steps[steps.length - 1].view.actual).toEqual([8, 6, 9, 6, 10, 14, 2, 6]);
  });

  it('shows a push with nothing waiting as a no-op (no arrows)', () => {
    const steps = lazy.trace(valueOf('4 1\n1 2 3 4\n2 2 3'));
    const idle = steps.filter((s) => startsWith(s.line, 'push(v);'));
    expect(idle.length).toBeGreaterThan(0);
    for (const s of idle) {
      expect(s.view.pushed).toBeNull();
      expect(startsWith(s.line, 'applyAdd(2 * v, lz[v]);')).toBe(false);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = lazy.trace(valueOf(LESSON, { ...defaults, build: 'steps' }));
    const has = (text: string) => steps.some((s) => startsWith(s.line, text));
    for (const text of [
      'mn.assign(4 * n, 0);',
      'build(1, 1, n);',
      'if (tl == tr) { mn[v] = a[tl]; return; }',
      'update(1, 1, n, l, r, x);',
      "cout << query(1, 1, n, l, r) << '\\n';",
      'if (r < tl || tr < l) return;',
      'if (r < tl || tr < l) return LLONG_MAX;',
      'if (l <= tl && tr <= r) { applyAdd(v, x); return; }',
      'if (l <= tl && tr <= r) return mn[v];',
      'push(v);',
      'if (lz[v] != 0) {',
      'applyAdd(2 * v, lz[v]);',
      'applyAdd(2 * v + 1, lz[v]);',
      'lz[v] = 0;',
      'mn[v] += x;',
      'lz[v] += x;',
      'update(2 * v, tl, tm, l, r, x);',
      'update(2 * v + 1, tm + 1, tr, l, r, x);',
      'mn[v] = min(mn[2 * v], mn[2 * v + 1]);',
      'return min(query(2 * v, tl, tm, l, r), query(2 * v + 1, tm + 1, tr, l, r));',
    ]) {
      expect([text, has(text)]).toEqual([text, true]);
    }
    // A covered node of an update stops at applyAdd; its children are not entered in that operation.
    const covered = steps.find((s) => s.view.label === '1 1 6 5' && s.view.nodes.some((nd) => nd.v === s.view.active && nd.state === 'cover'));
    expect(covered && startsWith(covered.line, 'if (l <= tl && tr <= r) { applyAdd(v, x); return; }')).toBe(true);
    expect(covered && startsWith(covered.line, 'mn[v] += x;')).toBe(true);
    expect(covered && startsWith(covered.line, 'push(v);')).toBe(false);
  });

  it('stays under MAX_STEPS at the limits', () => {
    const a = Array<number>(16).fill(99).join(' ');
    for (const op of ['1 2 15 -99', '2 2 15', '1 8 8 99']) {
      const text = `16 10\n${a}\n${Array<string>(10).fill(op).join('\n')}`;
      expect(lazy.trace(valueOf(text, { ...defaults, build: 'steps' })).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
    const mixed = `16 10\n${a}\n${Array.from({ length: 10 }, (_, k) => (k % 2 ? '2 2 15' : '1 2 15 -99')).join('\n')}`;
    expect(lazy.trace(valueOf(mixed, { ...defaults, build: 'steps' })).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });

  it('keeps the first example interesting but short, with the default (built) option', () => {
    const steps = lazy.trace(valueOf(lazy.examples[0].input, { ...defaults, ...lazy.examples[0].options }));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(55);
  });

  it('keeps every step an independent snapshot', () => {
    const steps = lazy.trace(valueOf(lazy.examples[0].input, defaults));
    const first = JSON.stringify(steps[0].view);
    expect(steps[0].view.nodes).not.toBe(steps[steps.length - 1].view.nodes);
    expect(JSON.stringify(steps[0].view)).toBe(first);
  });
});
