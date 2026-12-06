import zeroOneBfs from '../../../../features/visualizer/algorithms/graphs/zeroOneBfs';
import type { ZeroOneInput } from '../../../../features/visualizer/algorithms/graphs/zeroOneBfs';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = zeroOneBfs.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): ZeroOneInput => {
  const r = zeroOneBfs.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};

/** Independent reference: relax every cell against its neighbours until nothing changes. */
function reference(grid: string[]): number[][] {
  const R = grid.length;
  const C = grid[0].length;
  const d = Array.from({ length: R }, () => Array<number>(C).fill(Infinity));
  d[0][0] = grid[0][0] === '#' ? 1 : 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (let x = 0; x < R; x++) for (let y = 0; y < C; y++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx;
        const b = y + dy;
        if (a < 0 || b < 0 || a >= R || b >= C) continue;
        const cand = d[x][y] + (grid[a][b] === '#' ? 1 : 0);
        if (cand < d[a][b]) {
          d[a][b] = cand;
          changed = true;
        }
      }
    }
  }
  return d;
}

describe('0-1 BFS module', () => {
  it('parses every example; the default is the lesson sample and prints 1 in 15 to 120 steps', () => {
    expect(zeroOneBfs.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of zeroOneBfs.examples) expect(errorsOf(ex.input)).toEqual([]);
    const steps = zeroOneBfs.trace(valueOf(zeroOneBfs.examples[0].input));
    expect(steps.at(-1)?.vars.answer).toBe(1);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(120);
  });

  it('rejects limits on the right line and tolerates CRLF', () => {
    expect(valueOf('2 2 \r\n.# \r\n.. \r\n\r\n').grid).toEqual(['.#', '..']);
    expect(errorsOf('').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('0 3').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('11 3').some((e) => e.line === 1)).toBe(true);
    expect(errorsOf('2 2\n..\n.x').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('2 2\n...\n..').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('2 2\n..')).toEqual([{ line: 3, message: 'Expected 2 grid rows, found 1.' }]);
  });

  it('matches the reference distances on 200 random grids and stays under MAX_STEPS', () => {
    const rnd = mulberry32(55);
    for (let t = 0; t < 200; t++) {
      const R = 1 + Math.floor(rnd() * 6);
      const C = 1 + Math.floor(rnd() * 6);
      const grid = Array.from({ length: R }, () => Array.from({ length: C }, () => (rnd() < 0.4 ? '#' : '.')).join(''));
      const steps = zeroOneBfs.trace({ grid });
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      const ref = reference(grid);
      const last = steps[steps.length - 1];
      expect(last.view.dist).toEqual(ref.map((row) => row.map((d) => (d === Infinity ? null : d))));
      expect(last.vars.answer).toBe(ref[R - 1][C - 1]);
    }
  });

  it('keeps the worst case (10x10 checkerboard of walls) under MAX_STEPS', () => {
    const board = Array.from({ length: 10 }, (_, r) => Array.from({ length: 10 }, (_, c) => ((r + c) % 2 === 0 ? '.' : '#')).join(''));
    const rnd = mulberry32(1);
    const noisy = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => (rnd() < 0.5 ? '#' : '.')).join(''));
    for (const grid of [board, noisy, Array(10).fill('#'.repeat(10))]) {
      expect(zeroOneBfs.trace({ grid }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('puts weight-0 cells at the front and weight-1 cells at the back of the deque', () => {
    const steps = zeroOneBfs.trace(valueOf('1 3\n.#.'));
    const dq = (i: number) => (steps[i].vars.dq as unknown as { items: string[] }).items;
    expect((steps[0].vars.dq as unknown as { kind: string }).kind).toBe('deque');
    expect(dq(0)).toEqual(['(0,0)']);
    const wall = steps.find((s) => s.narration.includes('push_back'));
    expect(wall).toBeDefined();
    const free = steps.find((s) => s.narration.includes('push_front'));
    expect(free).toBeDefined();
  });

  it('highlights the lines each step kind depicts', () => {
    const rnd = mulberry32(3);
    const lines = zeroOneBfs.code.split('\n');
    const kinds = new Set<string>();
    for (let t = 0; t < 60; t++) {
      const R = 1 + Math.floor(rnd() * 4);
      const C = 1 + Math.floor(rnd() * 4);
      const grid = Array.from({ length: R }, () => Array.from({ length: C }, () => (rnd() < 0.5 ? '#' : '.')).join(''));
      for (const s of zeroOneBfs.trace({ grid })) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) expect(l >= 1 && l <= lines.length).toBe(true);
        const text = s.line.map((l) => lines[l - 1]).join('\n');
        if (text.includes('dq.push_front({nx, ny});')) {
          kinds.add('front');
          expect(text).toContain('dist[nx][ny] = dist[x][y] + w;');
          expect(s.view.probe).not.toBeNull();
        } else if (text.includes('dq.push_back({nx, ny});') && text.includes('dist[nx][ny] = dist[x][y] + w;')) {
          kinds.add('back');
        } else if (text.includes('if (dist[x][y] + w < dist[nx][ny])')) {
          kinds.add('no-gain');
        } else if (text.includes('int nx = x + dr[k]')) {
          kinds.add('outside');
          expect(s.view.probe).toBeNull();
        } else if (text.includes('dq.pop_front();')) {
          kinds.add('pop');
          expect(s.view.state.flat().filter((st) => st === 'current')).toHaveLength(1);
        } else if (text.includes('cout')) {
          kinds.add('print');
        } else {
          kinds.add('init');
          expect(text).toContain('dq.push_back({0, 0});');
        }
      }
    }
    expect([...kinds].sort()).toEqual(['back', 'front', 'init', 'no-gain', 'outside', 'pop', 'print']);
  });
});
