import segmentTree from '../../../../features/visualizer/algorithms/advanced-trees/segmentTree';
import type { SegmentInput } from '../../../../features/visualizer/algorithms/advanced-trees/segmentTree';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const defaults = Object.fromEntries(segmentTree.options.map((o) => [o.key, o.defaultValue]));
const errorsOf = (text: string, options = defaults) => {
  const r = segmentTree.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = defaults): SegmentInput => {
  const r = segmentTree.parse(text, options);
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify(errorsOf(text, options))}`);
  return r.value;
};
const codeLines = segmentTree.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1].trim());
const startsWith = (line: number[], text: string) => litText(line).some((l) => l.startsWith(text));

/** Independent reference: the tree as the lesson's recursion would shape it, built with a plain loop. */
function refTree(a: number[]): Map<number, number> {
  const t = new Map<number, number>();
  const go = (v: number, tl: number, tr: number): number => {
    if (tl === tr) t.set(v, a[tl - 1]);
    else {
      const tm = Math.floor((tl + tr) / 2);
      t.set(v, go(2 * v, tl, tm) + go(2 * v + 1, tm + 1, tr));
    }
    return t.get(v) as number;
  };
  go(1, 1, a.length);
  return t;
}

describe('segment tree module', () => {
  it('parses every example, with both build options', () => {
    expect(segmentTree.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of segmentTree.examples) {
      expect(errorsOf(ex.input, { ...defaults, ...ex.options })).toEqual([]);
      for (const build of ['built', 'steps']) expect(errorsOf(ex.input, { ...defaults, build })).toEqual([]);
    }
  });

  it('parses a pasted sample with CRLF, trailing spaces and blank lines', () => {
    expect(valueOf('3 2 \r\n1 2 3 \r\n2 1 3\r\n1 2 -5\r\n\r\n')).toEqual({
      n: 3, a: [1, 2, 3], build: 'built', ops: [{ kind: 'sum', l: 1, r: 3 }, { kind: 'set', i: 2, x: -5 }],
    });
  });

  it('rejects limits on the right line', () => {
    expect(errorsOf('').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('17 1\n' + '1 '.repeat(17).trim() + '\n2 1 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 11').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1\n1 2\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 100\n2 1 3').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 1\n1 2 3\n2 3 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n2 1 4').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 4 5').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n1 1 100').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 1\n1 2 3\n3 1 1').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('3 2\n1 2 3\n2 1 1').map((e) => e.line)).toEqual([4]);
    expect(segmentTree.parse('16 1\n' + '9 '.repeat(16).trim() + '\n2 1 16', defaults).ok).toBe(true);
  });

  it('matches an independent reference tree and brute-force sums on random inputs, in both build modes', () => {
    const rand = mulberry32(77);
    const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let round = 0; round < 120; round++) {
      const n = pick(1, 16);
      const q = pick(1, 10);
      const a = Array.from({ length: n }, () => pick(-99, 99));
      const ops: string[] = [];
      for (let k = 0; k < q; k++) {
        if (rand() < 0.45) ops.push(`1 ${pick(1, n)} ${pick(-99, 99)}`);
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
      const text = `${n} ${q}\n${a.join(' ')}\n${ops.join('\n')}`;
      for (const build of ['built', 'steps']) {
        const steps = segmentTree.trace(valueOf(text, { ...defaults, build }));
        const last = steps[steps.length - 1].view;
        const ref = refTree(cur);
        expect(last.nodes.length).toBe(ref.size);
        for (const nd of last.nodes) expect(nd.value).toBe(ref.get(nd.v));
        // main's cout step carries each answer.
        const answers = steps.filter((s) => startsWith(s.line, 'cout << query(') && s.view.result !== null).map((s) => s.view.result);
        expect(answers).toEqual(expected);
        // The call stack never goes deeper than the tree is tall.
        const depth = Math.ceil(Math.log2(n)) + 1;
        for (const st of steps) expect((st.vars['call stack'] as unknown as { items: string[] }).items.length).toBeLessThanOrEqual(depth);
      }
    }
  });

  it('visits exactly the nodes of the lesson hand trace for query [2, 6]', () => {
    const steps = segmentTree.trace(valueOf('8 1\n5 3 8 6 2 7 4 1\n2 2 6'));
    const entered = steps.filter((s) => startsWith(s.line, 'if (r < tl || tr < l) return 0;'));
    const seq = entered.map((s) => [s.view.active, s.view.nodes.find((nd) => nd.v === s.view.active)?.state]);
    expect(seq).toEqual([
      [1, 'partial'], [2, 'partial'], [4, 'partial'], [8, 'prune'], [9, 'cover'], [5, 'cover'],
      [3, 'partial'], [6, 'cover'], [7, 'prune'],
    ]);
    expect(steps[steps.length - 1].view.result).toBe(26);
    const root = steps[steps.length - 1].view.nodes.find((nd) => nd.v === 1);
    expect(root?.value).toBe(36);
  });

  it('follows the lesson update of a[3] = 1: 1 -> 2 -> 5 -> 10, then 5, 2, 1 recompute', () => {
    const steps = segmentTree.trace(valueOf('8 1\n5 3 8 6 2 7 4 1\n1 3 1'));
    const touched = steps.filter((s) => s.view.label === '1 3 1' && s.view.active !== null).map((s) => `${s.view.active}:${startsWith(s.line, 't[v] = t[2 * v] + t[2 * v + 1];') ? 'merge' : 'visit'}`);
    expect(touched).toEqual(['1:visit', '2:visit', '5:visit', '10:visit', '5:merge', '2:merge', '1:merge']);
    const values = Object.fromEntries(steps[steps.length - 1].view.nodes.map((nd) => [nd.v, nd.value]));
    expect(values[5]).toBe(7);
    expect(values[2]).toBe(15);
    expect(values[1]).toBe(29);
    expect(values[3]).toBe(14);
  });

  it('lights the statement each step depicts', () => {
    const steps = segmentTree.trace(valueOf('8 3\n5 3 8 6 2 7 4 1\n2 2 6\n1 3 1\n2 1 8', { ...defaults, build: 'steps' }));
    const has = (text: string) => steps.some((s) => startsWith(s.line, text));
    for (const text of [
      't.assign(4 * n, 0);',
      'build(1, 1, n);',
      'void build(int v, int tl, int tr) {',
      'if (tl == tr) { t[v] = a[tl]; return; }',
      'build(2 * v, tl, tm);',
      'build(2 * v + 1, tm + 1, tr);',
      't[v] = t[2 * v] + t[2 * v + 1];',
      'update(1, 1, n, i, x);',
      'if (tl == tr) { t[v] = x; return; }',
      'if (pos <= tm) update(2 * v, tl, tm, pos, x);',
      'else update(2 * v + 1, tm + 1, tr, pos, x);',
      "cout << query(1, 1, n, l, r) << '\\n';",
      'if (r < tl || tr < l) return 0;',
      'if (l <= tl && tr <= r) return t[v];',
      'int tm = (tl + tr) / 2;',
      'return query(2 * v, tl, tm, l, r) + query(2 * v + 1, tm + 1, tr, l, r);',
    ]) {
      expect([text, has(text)]).toEqual([text, true]);
    }
    // A pruned node lights the disjoint test only; a covered node lights the covered test as well.
    const pruned = steps.find((s) => s.view.label === '2 2 6' && s.view.nodes.some((nd) => nd.v === s.view.active && nd.state === 'prune'));
    expect(pruned && startsWith(pruned.line, 'if (r < tl || tr < l) return 0;')).toBe(true);
    expect(pruned && startsWith(pruned.line, 'if (l <= tl && tr <= r) return t[v];')).toBe(false);
    const covered = steps.find((s) => s.view.label === '2 2 6' && s.view.nodes.some((nd) => nd.v === s.view.active && nd.state === 'cover'));
    expect(covered && startsWith(covered.line, 'if (l <= tl && tr <= r) return t[v];')).toBe(true);
  });

  it('draws the leaves and inner nodes of a non power of two n (13) with their ranges', () => {
    const steps = segmentTree.trace(valueOf(`13 1\n${Array.from({ length: 13 }, (_, i) => i + 1).join(' ')}\n2 1 13`));
    const last = steps[steps.length - 1].view;
    expect(last.nodes.length).toBe(2 * 13 - 1);
    expect(last.nodes.find((nd) => nd.v === 1)).toMatchObject({ l: 1, r: 13, value: 91 });
    expect(Math.max(...last.nodes.map((nd) => nd.v))).toBeLessThan(4 * 13);
  });

  it('stays under MAX_STEPS at the limits', () => {
    const a = Array<number>(16).fill(99).join(' ');
    for (const op of ['2 2 15', '1 8 -99']) {
      const text = `16 10\n${a}\n${Array<string>(10).fill(op).join('\n')}`;
      expect(segmentTree.trace(valueOf(text, { ...defaults, build: 'steps' })).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('keeps the first example interesting but short, with the default (built) option', () => {
    const steps = segmentTree.trace(valueOf(segmentTree.examples[0].input, { ...defaults, ...segmentTree.examples[0].options }));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(45);
  });

  it('keeps every step an independent snapshot', () => {
    const steps = segmentTree.trace(valueOf(segmentTree.examples[0].input, defaults));
    const first = JSON.stringify(steps[0].view);
    expect(steps[0].view.nodes).not.toBe(steps[steps.length - 1].view.nodes);
    expect(JSON.stringify(steps[0].view)).toBe(first);
  });
});
