import waterJug from '../../../../features/visualizer/algorithms/dp-search/waterJug';
import type { JugView } from '../../../../features/visualizer/renderers/dp-search/JugRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';
import { errorsOf, last, litText, must, parsed } from './helpers';

const m = waterJug;
const run = (text: string) => m.trace(parsed(m, text));
const lit = (s: Parameters<typeof litText>[1]) => litText(m, s);
const viewOf = (s: { view: unknown }) => s.view as JugView;

// Independent reference: BFS over (a, b) with a Map, the six moves written differently from the lesson.
function referenceBfs(A: number, B: number, D: number) {
  const dist = new Map<string, number>([['0,0', 0]]);
  const order: [number, number][] = [[0, 0]];
  for (let head = 0; head < order.length; head++) {
    const [a, b] = order[head];
    if (a === D || b === D) return { answer: dist.get(`${a},${b}`) as number, dist, popped: head + 1 };
    const toB = Math.min(a, B - b);
    const toA = Math.min(b, A - a);
    const moves: [number, number][] = [[A, b], [a, B], [0, b], [a, 0], [a - toB, b + toB], [a + toA, b - toA]];
    for (const [x, y] of moves) {
      if (!dist.has(`${x},${y}`)) {
        dist.set(`${x},${y}`, (dist.get(`${a},${b}`) as number) + 1);
        order.push([x, y]);
      }
    }
  }
  return { answer: -1, dist, popped: order.length };
}

describe('waterJug module', () => {
  it('parses every example', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(errorsOf(m, ex.input)).toEqual([]);
    expect(m.examples[0].input).toBe('3 5 4');
  });

  it('accepts CRLF and rejects limit violations on line 1', () => {
    expect(m.parse('3 5 4 \r\n\r\n', {})).toEqual({ ok: true, value: { A: 3, B: 5, D: 4 } });
    expect(errorsOf(m, '')[0].line).toBe(0);
    expect(errorsOf(m, '3 5')[0].line).toBe(1);
    expect(errorsOf(m, '0 5 1')[0].line).toBe(1);
    expect(errorsOf(m, '8 5 1')[0].line).toBe(1);
    expect(errorsOf(m, '3 8 1')[0].line).toBe(1);
    expect(errorsOf(m, '3 5 -1')[0].line).toBe(1);
    expect(errorsOf(m, '3 5 15')[0].line).toBe(1);
    expect(errorsOf(m, '3 5 x')[0].line).toBe(1);
    expect(errorsOf(m, '3 5 4\n1')).toEqual([{ line: 2, message: 'Expected 1 line, found 2.' }]);
    expect(m.parse('7 7 14', {}).ok).toBe(true);
  });

  it('matches the lesson layer table for 3 5 4 (layers 0 to 6) and answers 6', () => {
    const steps = run('3 5 4');
    const v = viewOf(last(steps));
    expect(last(steps).vars.answer).toBe(6);
    const lessonLayers: [number, number][][] = [
      [[0, 0]],
      [[3, 0], [0, 5]],
      [[3, 5], [0, 3], [3, 2]],
      [[3, 3], [0, 2]],
      [[1, 5], [2, 0]],
      [[1, 0], [2, 5]],
      [[0, 1], [3, 4]],
    ];
    expect(v.layers.slice(0, 7)).toEqual(lessonLayers);
  });

  it('property: random jugs agree with the reference BFS (answer, distances, pops)', () => {
    const rnd = mulberry32(8080);
    for (let t = 0; t < 40; t++) {
      const A = 1 + Math.floor(rnd() * 7);
      const B = 1 + Math.floor(rnd() * 7);
      const D = Math.floor(rnd() * 10);
      const steps = run(`${A} ${B} ${D}`);
      const ref = referenceBfs(A, B, D);
      const f = last(steps);
      expect(f.vars.answer).toBe(ref.answer);
      const v = viewOf(f);
      for (let a = 0; a <= A; a++) for (let b = 0; b <= B; b++) {
        const d = v.dist[a][b];
        if (d !== null) expect(d).toBe(ref.dist.get(`${a},${b}`));
      }
      const pops = steps.filter((s) => lit(s).includes('q.pop();')).length;
      expect(pops).toBe(ref.popped);
    }
  });

  it('an unreachable goal explores every reachable state and prints -1', () => {
    const steps = run('4 6 5');
    expect(last(steps).vars.answer).toBe(-1);
    expect(lit(last(steps))).toContain("cout << -1 << '\\n';");
    const ref = referenceBfs(4, 6, 5);
    expect(viewOf(last(steps)).dist.flat().filter((d) => d !== null)).toHaveLength(ref.dist.size);
  });

  it('D = 0 is found at the start with distance 0', () => {
    const steps = run('3 5 0');
    expect(last(steps).vars.answer).toBe(0);
    expect(steps).toHaveLength(3);
  });

  it('shows the six moves in the code order, marks new ones, and keeps the queue in sync', () => {
    const steps = run('3 5 4');
    const expand = steps.filter((s) => lit(s).includes('for (auto [na, nb] : nexts) {'));
    expect(expand.length).toBeGreaterThan(5);
    const first = must(viewOf(expand[0]).candidates);
    expect(first.map((c) => c.move)).toEqual(['fill A', 'fill B', 'empty A', 'empty B', 'pour A to B', 'pour B to A']);
    expect(first.map((c) => [c.a, c.b, c.status])).toEqual([
      [3, 0, 'new'], [0, 5, 'new'], [0, 0, 'seen'], [0, 0, 'seen'], [0, 0, 'seen'], [0, 0, 'seen'],
    ]);
    // after the first expansion the queue holds the two new states, front first
    expect(viewOf(expand[0]).queue).toEqual([[3, 0], [0, 5]]);
    // (3,5) is reached from several states but enters the queue once
    const pushedThreeFive = expand.reduce((n, s) => n + must(viewOf(s).candidates).filter((c) => c.a === 3 && c.b === 5 && c.status === 'new').length, 0);
    expect(pushedThreeFive).toBe(1);
  });

  it('lights the statements each step depicts', () => {
    const steps = run('3 5 4');
    expect(lit(steps[0])).toContain('dist[id(0, 0)] = 0;');
    expect(lit(steps[0])).toContain('q.push({0, 0});');
    const pop = steps[1];
    expect(lit(pop)).toContain('q.pop();');
    expect(lit(pop)).toContain('if (a == D || b == D) {');
    const expand = steps[2];
    expect(lit(expand)).toContain('int pourAB = min(a, B - b);');
    expect(lit(expand)).toContain('dist[id(na, nb)] = dist[id(a, b)] + 1;');
    expect(lit(expand)).toContain('q.push({na, nb});');
    expect(lit(last(steps))).toContain('cout << dist[id(a, b)]');
  });

  it('keeps the grid states consistent: the popped cell is current, the goal cell is found at the end', () => {
    const steps = run('3 5 4');
    expect(viewOf(steps[1]).state[0][0]).toBe('current');
    const f = viewOf(last(steps));
    expect(f.state[3][4]).toBe('found');
  });

  it('stays under MAX_STEPS at the limit and fits the drawing (8 x 8 states)', () => {
    const steps = run('7 7 14');
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps.length).toBeLessThanOrEqual(2 * 64 + 3);
    const v = viewOf(steps[0]);
    expect(v.state).toHaveLength(8);
    expect(v.state[0]).toHaveLength(8);
  });
});
