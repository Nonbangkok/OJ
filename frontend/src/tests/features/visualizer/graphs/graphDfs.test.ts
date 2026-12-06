import graphDfs from '../../../../features/visualizer/algorithms/graphs/graphDfs';
import type { GraphInput } from '../../../../features/visualizer/algorithms/graphs/graphInput';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const und = { graph: 'undirected' };
const dir = { graph: 'directed' };
const errorsOf = (text: string, options: Record<string, string> = und) => {
  const r = graphDfs.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options: Record<string, string> = und): GraphInput => {
  const r = graphDfs.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;

/** Independent reference: the lesson's recursion, written separately; returns the visit order. */
function referenceOrder(input: GraphInput): number[] {
  const adj: number[][] = Array.from({ length: input.n + 1 }, () => []);
  for (const { u, v } of input.edges) {
    adj[u].push(v);
    if (!input.directed) adj[v].push(u);
  }
  const seen = new Set<number>();
  const order: number[] = [];
  const go = (u: number): void => {
    seen.add(u);
    order.push(u);
    for (const v of adj[u]) if (!seen.has(v)) go(v);
  };
  go(input.s);
  return order;
}

describe('graph DFS (recursive) module', () => {
  it('parses every example, and the default runs 15 to 60 steps', () => {
    expect(graphDfs.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of graphDfs.examples) expect(errorsOf(ex.input, { ...und, ...ex.options })).toEqual([]);
    const first = graphDfs.examples[0];
    const n = graphDfs.trace(valueOf(first.input, { ...und, ...first.options })).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('rejects limits on the right line and tolerates a pasted sample', () => {
    expect(valueOf('3 2 1 \r\n1 2\r\n2 3 \r\n\r\n').edges).toHaveLength(2);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('13 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 31 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 0 4').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1 1\n1 4').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2 1\n1 2\n2 3\n1 3')).toEqual([{ line: 4, message: 'Expected 2 edge lines, found 3.' }]);
  });

  it('codeFor swaps only the adj[v] line', () => {
    const codeFor = graphDfs.codeFor as (o: Record<string, string>) => string;
    expect(codeFor(und)).toBe(graphDfs.code);
    expect(codeFor(dir).split('\n')).toHaveLength(graphDfs.code.split('\n').length);
    expect(codeFor(dir)).not.toContain('adj[v].push_back(u);');
    expect(graphDfs.code).toContain('if (!seen[v]) count += dfs(v);');
    expect(graphDfs.code).toContain('int dfs(int u) {');
  });

  it('visits in the reference order and counts what it reached, on 200 random graphs', () => {
    const rnd = mulberry32(77);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const edges = Array.from({ length: Math.floor(rnd() * 31) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const s = 1 + Math.floor(rnd() * n);
      for (const directed of [false, true]) {
        const input: GraphInput = { n, s, directed, edges };
        const steps = graphDfs.trace(input);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        const last = steps[steps.length - 1];
        const ref = referenceOrder(input);
        expect(items(last.vars.order)).toEqual(ref);
        expect(last.vars.answer).toBe(ref.length);
        // each reached node is labelled with its visit number; the rest stay empty
        const labels = last.view.nodes.map((nd) => nd.label);
        ref.forEach((v, i) => expect(labels[v - 1]).toBe(String(i + 1)));
        expect(labels.filter((l) => l !== '')).toHaveLength(ref.length);
        expect(items(last.vars.callStack)).toEqual([]);
        expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(ref.length - 1);
      }
    }
  });

  it('keeps a call stack that matches the recursion depth', () => {
    const steps = graphDfs.trace(valueOf('4 3 1\n1 2\n2 3\n3 4'));
    const deepest = Math.max(...steps.map((s) => items(s.vars.callStack).length));
    expect(deepest).toBe(4);
    for (const s of steps) {
      const stack = items(s.vars.callStack);
      const current = s.view.nodes.filter((nd) => nd.state === 'current').map((nd) => nd.id);
      if (stack.length > 0 && current.length === 1) expect(current[0]).toBe(stack[stack.length - 1]);
      for (const f of stack) expect(['current', 'frontier']).toContain(s.view.nodes[(f as number) - 1].state);
    }
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const edges = Array.from({ length: 30 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12) }));
    for (const directed of [false, true]) {
      expect(graphDfs.trace({ n: 12, s: 1, directed, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
    const chain = Array.from({ length: 11 }, (_, i) => ({ u: i + 1, v: i + 2 }));
    const steps = graphDfs.trace({ n: 12, s: 1, directed: false, edges: chain });
    expect(Math.max(...steps.map((s) => items(s.vars.callStack).length))).toBe(12);
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(8);
    const lines = graphDfs.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 14) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      for (const s of graphDfs.trace({ n, s: 1, directed: false, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('int dfs(int u) {')) {
          kinds.add('enter');
          expect(text).toContain('seen[u] = 1;');
          expect(text).toContain('int count = 1;');
        } else if (text.includes('return count;')) {
          kinds.add('return');
        } else if (text.includes('cout << dfs(s)')) {
          kinds.add('main');
        } else if (s.narration.includes('คืน') && text.includes('count += dfs(v)')) {
          kinds.add('merge');
        } else if (text.includes('count += dfs(v)')) {
          kinds.add(s.narration.includes('ยังไม่เคยไป') ? 'call' : 'skip');
          expect(text).toContain('for (int v : adj[u])');
          expect(active).toHaveLength(1);
        }
      }
    }
    expect([...kinds].sort()).toEqual(['call', 'enter', 'main', 'merge', 'return', 'skip']);
  });
});
