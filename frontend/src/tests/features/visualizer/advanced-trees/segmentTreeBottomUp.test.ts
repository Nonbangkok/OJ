import bottomUp from '../../../../features/visualizer/algorithms/advanced-trees/segmentTreeBottomUp';
import type { SegmentInput } from '../../../../features/visualizer/algorithms/advanced-trees/segmentTree';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const defaults = Object.fromEntries(bottomUp.options.map((o) => [o.key, o.defaultValue]));
const errorsOf = (text: string, options = defaults) => {
  const r = bottomUp.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = defaults): SegmentInput => {
  const r = bottomUp.parse(text, options);
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify(errorsOf(text, options))}`);
  return r.value;
};
const codeLines = bottomUp.code.split('\n');
const startsWith = (line: number[], text: string) => line.some((l) => codeLines[l - 1].trim().startsWith(text));

describe('segment tree bottom-up module', () => {
  it('parses every example in both build modes, and rejects n that is not a power of two on line 1', () => {
    expect(bottomUp.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of bottomUp.examples) {
      for (const build of ['built', 'steps']) expect(errorsOf(ex.input, { ...defaults, ...ex.options, build })).toEqual([]);
    }
    expect(errorsOf('6 1\n1 2 3 4 5 6\n2 1 6').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('17 1').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('4 1\n1 2 3 4\n2 3 2').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('4 1\n1 2 3\n2 1 2').map((e) => e.line)).toEqual([2]);
    for (const n of [1, 2, 4, 8, 16]) expect(errorsOf(`${n} 1\n${Array<number>(n).fill(1).join(' ')}\n2 1 ${n}`)).toEqual([]);
  });

  it('matches brute force and an independent iterative tree on random inputs in both build modes', () => {
    const rand = mulberry32(99);
    const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let round = 0; round < 100; round++) {
      const n = 2 ** pick(0, 4);
      const q = pick(1, 10);
      const a = Array.from({ length: n }, () => pick(-99, 99));
      const ops: string[] = [];
      for (let k = 0; k < q; k++) {
        if (rand() < 0.4) ops.push(`1 ${pick(1, n)} ${pick(-99, 99)}`);
        else {
          const l = pick(1, n);
          ops.push(`2 ${l} ${pick(l, n)}`);
        }
      }
      const cur = [...a];
      const expected: number[] = [];
      for (const op of ops) {
        const [type, x, y] = op.split(' ').map(Number);
        if (type === 1) cur[x - 1] = y;
        else expected.push(cur.slice(x - 1, y).reduce((s, v) => s + v, 0));
      }
      const ref = Array<number>(2 * n).fill(0);
      cur.forEach((v, i) => { ref[n + i] = v; });
      for (let v = n - 1; v >= 1; v--) ref[v] = ref[2 * v] + ref[2 * v + 1];
      for (const build of ['built', 'steps']) {
        const steps = bottomUp.trace(valueOf(`${n} ${q}\n${a.join(' ')}\n${ops.join('\n')}`, { ...defaults, build }));
        const answers = steps.filter((s) => startsWith(s.line, 'cout << query(') && s.view.result !== null).map((s) => s.view.result);
        expect(answers).toEqual(expected);
        const last = steps[steps.length - 1].view;
        for (const nd of last.nodes) expect(nd.value).toBe(ref[nd.v]);
      }
    }
  });

  it('walks the lesson query [l, r) = [1, 6) over 8 leaves and takes t[9], t[5], t[6]', () => {
    const steps = bottomUp.trace(valueOf('8 1\n5 3 8 6 2 7 4 1\n2 2 6'));
    const taken = steps.filter((s) => s.view.active !== null && startsWith(s.line, 'if (') && s.view.nodes.find((nd) => nd.v === s.view.active)?.state === 'cover').map((s) => s.view.active);
    expect(taken).toEqual([9, 5, 6]);
    expect(steps[steps.length - 1].view.result).toBe(26);
    expect(steps[steps.length - 1].view.zeroBased).toBe(true);
    expect(steps[steps.length - 1].view.rangeText).toBe('[1, 6)');
  });

  it('follows the update walk i = 10 -> 5 -> 2 -> 1', () => {
    const steps = bottomUp.trace(valueOf('8 1\n5 3 8 6 2 7 4 1\n1 3 1'));
    const touched = steps.filter((s) => s.view.label === '1 3 1' && s.view.active !== null).map((s) => s.view.active);
    expect(touched).toEqual([10, 5, 2, 1]);
    const values = Object.fromEntries(steps[steps.length - 1].view.nodes.map((nd) => [nd.v, nd.value]));
    expect([values[10], values[5], values[2], values[1]]).toEqual([1, 7, 15, 29]);
  });

  it('lights the statements each step depicts', () => {
    const steps = bottomUp.trace(valueOf('8 2\n5 3 8 6 2 7 4 1\n2 2 6\n1 3 1', { ...defaults, build: 'steps' }));
    const has = (text: string) => steps.some((s) => startsWith(s.line, text));
    for (const text of [
      't.assign(2 * n, 0);',
      'for (int i = 0; i < n; i++) cin >> t[n + i];',
      'build();',
      'for (int v = n - 1; v >= 1; v--) t[v] = t[2 * v] + t[2 * v + 1];',
      'update(i - 1, x);',
      'i += n;',
      't[i] = x;',
      'for (i /= 2; i >= 1; i /= 2) t[i] = t[2 * i] + t[2 * i + 1];',
      'long long res = 0;',
      'for (l += n, r += n; l < r; l /= 2, r /= 2) {',
      'if (l & 1) res += t[l++];',
      'if (r & 1) res += t[--r];',
      'return res;',
      'cout << query(l - 1, r)',
      '} else {',
    ]) expect([text, has(text)]).toEqual([text, true]);
  });

  it('stays under MAX_STEPS at the limits and keeps the first example short', () => {
    const a = Array<number>(16).fill(9).join(' ');
    for (const op of ['2 2 15', '1 8 -99']) {
      expect(bottomUp.trace(valueOf(`16 10\n${a}\n${Array<string>(10).fill(op).join('\n')}`, { ...defaults, build: 'steps' })).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
    const n = bottomUp.trace(valueOf(bottomUp.examples[0].input, { ...defaults, ...bottomUp.examples[0].options })).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(45);
  });
});
