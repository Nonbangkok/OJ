import graphDfsStack from '../../../../features/visualizer/algorithms/graphs/graphDfsStack';
import type { GraphInput } from '../../../../features/visualizer/algorithms/graphs/graphInput';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const und = { graph: 'undirected' };
const dir = { graph: 'directed' };
const errorsOf = (text: string, options: Record<string, string> = und) => {
  const r = graphDfsStack.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options: Record<string, string> = und): GraphInput => {
  const r = graphDfsStack.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const items = (v: unknown): (number | string | null)[] => (v as { items: (number | string | null)[] }).items;

/** Independent reference: pop order of the lesson's stack walk (neighbours pushed in adjacency order). */
function referenceOrder(input: GraphInput): number[] {
  const next: number[][] = Array.from({ length: input.n + 1 }, () => []);
  for (const { u, v } of input.edges) {
    next[u].push(v);
    if (!input.directed) next[v].push(u);
  }
  const mark = Array<boolean>(input.n + 1).fill(false);
  const stack = [input.s];
  mark[input.s] = true;
  const out: number[] = [];
  while (stack.length > 0) {
    const top = stack.pop() as number;
    out.push(top);
    next[top].forEach((w) => {
      if (!mark[w]) {
        mark[w] = true;
        stack.push(w);
      }
    });
  }
  return out;
}

describe('graph DFS (own stack) module', () => {
  it('parses every example, and the default runs 15 to 60 steps', () => {
    expect(graphDfsStack.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of graphDfsStack.examples) expect(errorsOf(ex.input, { ...und, ...ex.options })).toEqual([]);
    const first = graphDfsStack.examples[0];
    const n = graphDfsStack.trace(valueOf(first.input, { ...und, ...first.options })).length;
    expect(n).toBeGreaterThanOrEqual(15);
    expect(n).toBeLessThanOrEqual(60);
  });

  it('rejects limits on the right line', () => {
    expect(errorsOf('0 0 1').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('3 1 1\n1 9').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('3 2 1\n1 2')).toEqual([{ line: 3, message: 'Expected 2 edge lines, found 1.' }]);
  });

  it('codeFor swaps only the adj[v] line', () => {
    const codeFor = graphDfsStack.codeFor as (o: Record<string, string>) => string;
    expect(codeFor(und)).toBe(graphDfsStack.code);
    expect(codeFor(dir).split('\n')).toHaveLength(graphDfsStack.code.split('\n').length);
    expect(codeFor(dir)).not.toContain('adj[v].push_back(u);');
    expect(graphDfsStack.code).toContain('vector<int> st = {s};');
  });

  it('pops in the reference order and counts what it reached, on 200 random graphs', () => {
    const rnd = mulberry32(12);
    for (let t = 0; t < 200; t++) {
      const n = 1 + Math.floor(rnd() * 12);
      const edges = Array.from({ length: Math.floor(rnd() * 31) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      const s = 1 + Math.floor(rnd() * n);
      for (const directed of [false, true]) {
        const input: GraphInput = { n, s, directed, edges };
        const steps = graphDfsStack.trace(input);
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        const last = steps[steps.length - 1];
        const ref = referenceOrder(input);
        expect(items(last.vars.order)).toEqual(ref);
        expect(last.vars.answer).toBe(ref.length);
        ref.forEach((v, i) => expect(last.view.nodes[v - 1].label).toBe(String(i + 1)));
        expect(items(last.vars.st)).toEqual([]);
        expect(last.view.edges.filter((e) => e.state === 'tree')).toHaveLength(ref.length - 1);
      }
    }
  });

  it('pops the top of the stack, which the Variables panel draws as a stack', () => {
    const steps = graphDfsStack.trace(valueOf('4 3 1\n1 2\n1 3\n3 4'));
    expect((steps[0].vars.st as { kind: string }).kind).toBe('stack');
    for (let i = 1; i < steps.length; i++) {
      if (!steps[i].narration.startsWith('หยิบ')) continue;
      const before = items(steps[i - 1].vars.st);
      expect(steps[i].vars.u).toBe(before[before.length - 1]);
    }
  });

  it('keeps the worst case under MAX_STEPS', () => {
    const edges = Array.from({ length: 30 }, (_, i) => ({ u: 1 + (i % 12), v: 1 + ((i * 5 + 3) % 12) }));
    for (const directed of [false, true]) {
      expect(graphDfsStack.trace({ n: 12, s: 1, directed, edges }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(2);
    const lines = graphDfsStack.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const n = 2 + Math.floor(rnd() * 8);
      const edges = Array.from({ length: Math.floor(rnd() * 14) }, () => ({ u: 1 + Math.floor(rnd() * n), v: 1 + Math.floor(rnd() * n) }));
      for (const s of graphDfsStack.trace({ n, s: 1, directed: false, edges })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        const active = s.view.edges.filter((e) => e.state === 'active');
        if (text.includes('st.push_back(v);')) {
          kinds.add('push');
          expect(text).toContain('seen[v] = 1;');
          expect(text).toContain('if (!seen[v]) {');
          expect(active).toHaveLength(1);
        } else if (text.includes('if (!seen[v]) {')) {
          kinds.add('seen');
          expect(active).toHaveLength(1);
        } else if (text.includes('st.pop_back();')) {
          kinds.add('pop');
          expect(text).toContain('count++;');
        } else if (text.includes('cout')) {
          kinds.add('final');
        } else {
          kinds.add('init');
          expect(text).toContain('vector<int> st = {s};');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['final', 'init', 'pop', 'push', 'seen']);
  });
});
