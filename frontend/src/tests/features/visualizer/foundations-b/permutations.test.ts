import permutations from '../../../../features/visualizer/algorithms/foundations-b/permutations';
import { REC, recursionGeometry } from '../../../../features/visualizer/renderers/foundations-b/RecursionTreeRenderer';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = permutations.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const run = (n: number) => permutations.trace({ n });
const lastOf = <T>(xs: T[]): T => xs[xs.length - 1];

const refPerms = (n: number): string[] => {
  const out: string[] = [];
  const go = (cur: number[]) => {
    if (cur.length === n) { out.push(cur.join(' ')); return; }
    for (let v = 1; v <= n; v++) if (!cur.includes(v)) go([...cur, v]);
  };
  go([]);
  return out;
};

const fallingFactorial = (n: number, k: number): number => (k === 0 ? 1 : (n - k + 1) * fallingFactorial(n, k - 1));

describe('permutations module', () => {
  it('parses every example and rejects n out of range on line 1', () => {
    expect(permutations.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of permutations.examples) expect(permutations.parse(ex.input, {}).ok).toBe(true);
    for (const bad of ['', '0', '4', 'x', '1 2']) {
      const r = permutations.parse(bad, {});
      expect('errors' in r && r.errors[0].line).toBe(1);
    }
    expect(permutations.parse('3\n4', {})).toMatchObject({ ok: false });
    expect(permutations.parse('3\r\n\r\n', {})).toEqual({ ok: true, value: { n: 3 } });
  });

  it('default example is interesting within about 15-90 steps', () => {
    const len = run(3).length;
    expect(len).toBeGreaterThanOrEqual(15);
    expect(len).toBeLessThan(120);
  });

  it('the leaves print every permutation in lexicographic order (reference: recursion over unused numbers)', () => {
    for (let n = 1; n <= 3; n++) {
      const view = lastOf(run(n)).view;
      const leaves = view.nodes.filter((x) => x.depth === n).sort((p, q) => p.x - q.x).map((x) => x.value);
      expect(leaves).toEqual(refPerms(n));
      // one call per partial permutation: n! / (n - k)! of length k, for k = 0..n
      const calls = Array.from({ length: n + 1 }, (_, k) => fallingFactorial(n, k)).reduce((p, q) => p + q, 0);
      expect(view.nodes).toHaveLength(calls);
      expect(view.nodes.every((x) => x.state === 'returned')).toBe(true);
    }
  });

  it('used[] and perm are undone on the way back, and the stack matches the active depth', () => {
    const steps = run(3);
    const final = lastOf(steps);
    expect(final.vars.perm).toEqual({ kind: 'array', items: [] });
    expect((final.vars.used as unknown as { items: boolean[] }).items.every((b) => b === false)).toBe(true);
    for (const s of steps) {
      const stack = s.vars['call stack'] as unknown as { items: string[] };
      const active = s.view.nodes.filter((x) => x.state === 'active');
      expect(active.length).toBeLessThanOrEqual(1);
      if (active.length === 1) expect(active[0].depth).toBe(stack.items.length - 1);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = run(3);
    const has = (needle: string) => steps.some((s) => litText(s.line).includes(needle));
    for (const needle of ['used[v] = true;', 'perm.push_back(v);', 'perm.pop_back();', 'used[v] = false;', 'if (used[v]) continue;', 'cout << perm[i]', 'used.assign(n + 1, false);']) {
      expect(has(needle)).toBe(true);
    }
    for (const s of steps) {
      if (s.narration.includes('ข้ามไป')) expect(litText(s.line)).toContain('if (used[v]) continue;');
      if (s.narration.startsWith('ย้อนกลับ')) expect(litText(s.line)).toContain('perm.pop_back();');
      for (const l of s.line) expect(l).toBeLessThanOrEqual(codeLines.length);
    }
  });

  it('stays under MAX_STEPS and inside the drawing at the limit', () => {
    const steps = run(3);
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    for (const s of steps) {
      const { W, H, cx, cy } = recursionGeometry(s.view.cols, s.view.levels);
      for (const n of s.view.nodes) {
        expect(cx(n.x) - REC.NODE_W / 2).toBeGreaterThanOrEqual(0);
        expect(cx(n.x) + REC.NODE_W / 2).toBeLessThanOrEqual(W);
        expect(cy(n.depth) + REC.NODE_H / 2).toBeLessThanOrEqual(H);
      }
    }
  });
});

describe('permutations: v belongs to its frame', () => {
  it('a fresh child frame has no v, and the parent v is back after it returns', () => {
    const steps = permutations.trace({ n: 3 });
    const enters = steps.filter((s) => s.narration.startsWith('เรียก permutations()'));
    for (const s of enters) expect('v' in s.vars).toBe(false);
    const after = steps.findIndex((s) => s.narration.startsWith('ย้อนกลับ'));
    expect(steps[after].vars.v).toBe(3); // the first leaf is 1 2 3, so its parent just tried v = 3
    const back = steps.slice(0, after).filter((s) => litText2(s.line).includes('return;')).pop();
    expect(back?.vars.v).toBe(3);
  });
});
const litText2 = (line: number[]) => line.map((l) => permutations.code.split('\n')[l - 1]).join('\n');
