import recursionTree, { type RecursionInput } from '../../../../features/visualizer/algorithms/foundations-b/recursionTree';
import { REC, recursionGeometry, VALUE_CHARS } from '../../../../features/visualizer/renderers/foundations-b/RecursionTreeRenderer';
import type { Options } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const lastOf = <T>(xs: T[]): T => xs[xs.length - 1];
const opts = (fn: string): Options => ({ function: fn });
const codeLines = recursionTree.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

const ok = (text: string, fn: string): RecursionInput => {
  const r = recursionTree.parse(text, opts(fn));
  if (!('value' in r)) throw new Error(JSON.stringify('errors' in r ? r.errors : r));
  return r.value;
};

// Independent references.
const factorial = (n: number): number => (n === 0 ? 1 : n * factorial(n - 1));
const subsetsOf = (a: number[]): string[] => {
  const out: string[] = [];
  const go = (i: number, chosen: number[]) => {
    if (i === a.length) { out.push(`{${chosen.join(' ')}}`); return; }
    go(i + 1, [...chosen, a[i]]);
    go(i + 1, chosen);
  };
  go(0, []);
  return out;
};
const hanoiMoves = (n: number, from: number, to: number, via: number): string[] =>
  n === 0 ? [] : [...hanoiMoves(n - 1, from, via, to), `${n}:${from}>${to}`, ...hanoiMoves(n - 1, via, to, from)];

describe('recursion module', () => {
  it('parses every example (and has at least two)', () => {
    expect(recursionTree.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of recursionTree.examples) {
      expect(recursionTree.parse(ex.input, ex.options ?? opts('subsets')).ok).toBe(true);
    }
  });

  it('the default example is interesting within about 15-45 steps', () => {
    const ex = recursionTree.examples[0];
    const r = recursionTree.parse(ex.input, ex.options ?? opts('subsets'));
    const steps = recursionTree.trace((r as { value: RecursionInput }).value);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(45);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    const r = recursionTree.parse('3  \r\n1 2 3 \r\n\r\n', opts('subsets'));
    expect(r).toEqual({ ok: true, value: { fn: 'subsets', n: 3, a: [1, 2, 3] } });
  });

  it('rejects inputs over the limits on the right line', () => {
    const first = (text: string, fn: string) => {
      const r = recursionTree.parse(text, opts(fn));
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(first('9', 'factorial')).toBe(1);
    expect(first('-1', 'factorial')).toBe(1);
    expect(first('abc', 'factorial')).toBe(1);
    expect(first('', 'factorial')).toBe(1);
    expect(first('5\n1 2 3 4 5', 'subsets')).toBe(1);
    expect(first('3\n1 2', 'subsets')).toBe(2);
    expect(first('3', 'subsets')).toBe(2);
    expect(first('3\n1 2 x', 'subsets')).toBe(2);
    expect(first('3\n1 2 100', 'subsets')).toBe(2);
    expect(first('5', 'hanoi')).toBe(1);
    expect(first('3\n4', 'hanoi')).toBe(2);
    expect(first('3\n1 2 3\n4', 'subsets')).toBe(3);
  });

  it('factorial: the root returns n! and every call is one node', () => {
    for (let n = 0; n <= 8; n++) {
      const steps = recursionTree.trace(ok(String(n), 'factorial'));
      const last = steps[steps.length - 1].view;
      expect(last.nodes).toHaveLength(n + 1);
      expect(last.nodes[0].value).toBe(String(factorial(n)));
      expect(last.nodes.every((x) => x.state === 'returned')).toBe(true);
    }
  });

  it('subsets: the leaves print exactly the reference subsets, left to right', () => {
    const rnd = mulberry32(7);
    for (let c = 0; c < 60; c++) {
      const n = 1 + Math.floor(rnd() * 4);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 19) - 9);
      const steps = recursionTree.trace(ok(`${n}\n${a.join(' ')}`, 'subsets'));
      const view = steps[steps.length - 1].view;
      expect(view.nodes).toHaveLength(2 ** (n + 1) - 1);
      const leaves = view.nodes.filter((x) => x.depth === n).sort((p, q) => p.x - q.x).map((x) => x.full ?? x.value);
      expect(leaves).toEqual(subsetsOf(a));
      expect(view.cols).toBe(2 ** n);
    }
  });

  it('hanoi: the moves match a reference, in order', () => {
    for (let n = 1; n <= 4; n++) {
      const steps = recursionTree.trace(ok(String(n), 'hanoi'));
      const printed = steps
        .filter((s) => litText(s.line).includes('cout << "disk "'))
        .map((s) => /disk (\d+): (\d) -> (\d)/.exec(s.narration))
        .map((m) => (m ? `${m[1]}:${m[2]}>${m[3]}` : 'no match'));
      expect(printed).toEqual(hanoiMoves(n, 1, 3, 2));
      expect(printed).toHaveLength(2 ** n - 1);
      expect(steps[steps.length - 1].view.nodes).toHaveLength(2 ** (n + 1) - 1);
    }
  });

  it('the call stack variable matches the depth of the active node at every step', () => {
    for (const [text, fn] of [['3\n1 2 3', 'subsets'], ['4', 'factorial'], ['3', 'hanoi']] as const) {
      const steps = recursionTree.trace(ok(text, fn));
      for (const s of steps) {
        const stack = s.vars['call stack'] as { kind: string; items: string[] };
        expect(stack.kind).toBe('stack');
        const active = s.view.nodes.filter((x) => x.state === 'active');
        const waiting = s.view.nodes.filter((x) => x.state === 'waiting');
        expect(active.length).toBeLessThanOrEqual(1);
        expect(stack.items.length).toBe(active.length + waiting.length);
        if (active.length === 1) expect(active[0].depth).toBe(stack.items.length - 1);
      }
    }
  });

  it('the tree only grows: positions never move and nodes are never removed', () => {
    const steps = recursionTree.trace(ok('4\n1 2 3 4', 'subsets'));
    const pos = new Map<number, [number, number]>();
    let prev = 0;
    for (const s of steps) {
      expect(s.view.nodes.length).toBeGreaterThanOrEqual(prev);
      prev = s.view.nodes.length;
      for (const n of s.view.nodes) {
        const seen = pos.get(n.id);
        if (seen) expect(seen).toEqual([n.x, n.depth]);
        else pos.set(n.id, [n.x, n.depth]);
      }
    }
  });

  it('lights the statement each step depicts', () => {
    const subsets = recursionTree.trace(ok('2\n1 2', 'subsets'));
    expect(subsets.some((s) => litText(s.line).includes('chosen.push_back(a[i]);'))).toBe(true);
    expect(subsets.some((s) => litText(s.line).includes('chosen.pop_back();'))).toBe(true);
    expect(subsets.some((s) => litText(s.line).includes('if (i == n) {') && litText(s.line).includes('cout << "}\\n";'))).toBe(true);
    for (const s of subsets) {
      if (s.narration.startsWith('เรียก')) expect(litText(s.line)).toContain('void subsets(int i) {');
      if (s.narration.startsWith('เอา')) expect(litText(s.line)).toContain('chosen.push_back(a[i]);');
      if (s.narration.startsWith('ย้อนกลับ')) expect(litText(s.line)).toContain('chosen.pop_back();');
    }
    const fact = recursionTree.trace(ok('2', 'factorial'));
    expect(fact.some((s) => litText(s.line).includes('if (n == 0) return 1;'))).toBe(true);
    expect(fact.some((s) => litText(s.line).includes('return n * factorial(n - 1);'))).toBe(true);
    const hanoi = recursionTree.trace(ok('2', 'hanoi'));
    expect(hanoi.some((s) => litText(s.line).includes('if (n == 0) return;'))).toBe(true);
    expect(hanoi.some((s) => litText(s.line).includes('hanoi(n - 1, via, to, from);'))).toBe(true);
    for (const s of [...subsets, ...fact, ...hanoi]) {
      expect(s.line.length).toBeGreaterThan(0);
      for (const l of s.line) {
        expect(l).toBeGreaterThanOrEqual(1);
        expect(l).toBeLessThanOrEqual(codeLines.length);
      }
    }
  });

  it('stays under MAX_STEPS and inside the drawing at every limit', () => {
    for (const [text, fn] of [['8', 'factorial'], ['4\n9 9 9 9', 'subsets'], ['4', 'hanoi']] as const) {
      const steps = recursionTree.trace(ok(text, fn));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const s of steps) {
        const { W, H, cx, cy } = recursionGeometry(s.view.cols, s.view.levels);
        for (const n of s.view.nodes) {
          expect(cx(n.x) - REC.NODE_W / 2).toBeGreaterThanOrEqual(0);
          expect(cx(n.x) + REC.NODE_W / 2).toBeLessThanOrEqual(W);
          expect(cy(n.depth) - REC.NODE_H / 2).toBeGreaterThanOrEqual(0);
          expect(cy(n.depth) + REC.NODE_H / 2).toBeLessThanOrEqual(H);
        }
      }
    }
  });

  it('never squeezes a value: long sets are abbreviated to {…k} and the full set is kept', () => {
    const steps = recursionTree.trace(ok('4\n-99 -99 -99 -99', 'subsets'));
    for (const s of steps) {
      for (const n of s.view.nodes) {
        if (n.value !== null) expect(n.value.length).toBeLessThanOrEqual(VALUE_CHARS);
      }
    }
    const leaf = lastOf(steps).view.nodes.find((n) => n.depth === 4);
    expect(leaf?.value).toBe('{…4}');
    expect(leaf?.full).toBe('{-99 -99 -99 -99}');
    // A short set is shown as it is.
    expect(recursionTree.trace(ok('3\n1 2 3', 'subsets')).some((s) => s.view.nodes.some((n) => n.value === '{1 2 3}'))).toBe(true);
    expect(VALUE_CHARS * REC.VALUE_FONT * REC.GLYPH).toBeLessThanOrEqual(REC.NODE_W - 8);
  });

  it('hanoi edges say where the n - 1 disks go', () => {
    const edges = new Set(recursionTree.trace(ok('2', 'hanoi')).flatMap((s) => s.view.nodes.map((n) => n.edge)));
    expect(edges).toEqual(new Set([null, '→ via', '→ to']));
  });
});
