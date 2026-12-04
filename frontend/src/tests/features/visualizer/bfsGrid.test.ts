import bfsGrid from '../../../features/visualizer/algorithms/bfsGrid';
import type { Options } from '../../../features/visualizer/types';
import { mulberry32 } from '../../../features/visualizer/rng';
import { VISUALIZER } from '../../../config/constants';

const opts = (neighbours: string): Options => ({ neighbours });
const DIRS4: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const DIRS8: [number, number][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

function referenceDist(grid: string[], eight: boolean): (number | null)[][] {
  const R = grid.length;
  const C = grid[0].length;
  const dist: (number | null)[][] = Array.from({ length: R }, () => Array<number | null>(C).fill(null));
  const queue: [number, number][] = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'S') { dist[r][c] = 0; queue.push([r, c]); } }));
  for (let head = 0; head < queue.length; head++) {
    const [r, c] = queue[head];
    for (const [dr, dc] of eight ? DIRS8 : DIRS4) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= R || nc < 0 || nc >= C || grid[nr][nc] === '#' || dist[nr][nc] !== null) continue;
      dist[nr][nc] = (dist[r][c] as number) + 1;
      queue.push([nr, nc]);
    }
  }
  return dist;
}

describe('bfs grid module', () => {
  it('parses every example', () => {
    expect(bfsGrid.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of bfsGrid.examples) {
      const r = bfsGrid.parse(ex.input, ex.options ?? opts('4'));
      expect('errors' in r ? r.errors : []).toEqual([]);
    }
  });

  it('parses a pasted sample with an R C header, CRLF and trailing blanks', () => {
    const r = bfsGrid.parse('4 5 \r\nS..#.\r\n.#.#.\r\n.#...\r\n...#. \r\n\r\n', opts('4'));
    expect(r).toEqual({ ok: true, value: { grid: ['S..#.', '.#.#.', '.#...', '...#.'], eight: false } });
  });

  it('reads the neighbours option', () => {
    const r = bfsGrid.parse('S.', opts('8'));
    expect('value' in r && r.value.eight).toBe(true);
  });

  it('rejects a header that disagrees with the grid on line 1', () => {
    const r = bfsGrid.parse('3 5\nS..#.\n.#.#.\n.#...\n...#.', opts('4'));
    expect('errors' in r && r.errors.some((e) => e.line === 1)).toBe(true);
    const r2 = bfsGrid.parse('2 4\nS..#.\n.#.#.', opts('4'));
    expect('errors' in r2 && r2.errors.some((e) => e.line === 1)).toBe(true);
  });

  it('names the line of a ragged row', () => {
    const r = bfsGrid.parse('S..\n..\n...', opts('4'));
    expect('errors' in r && r.errors[0].line).toBe(2);
    const r2 = bfsGrid.parse('2 3\nS..\n....', opts('4'));
    expect('errors' in r2 && r2.errors.some((e) => e.line === 3)).toBe(true);
  });

  it('rejects unknown characters and grids over 15x15', () => {
    const r = bfsGrid.parse('S.x', opts('4'));
    expect('errors' in r && r.errors[0].line).toBe(1);
    const wide = `S${'.'.repeat(15)}`;
    expect('errors' in bfsGrid.parse(wide, opts('4'))).toBe(true);
    const tall = ['S', ...Array(15).fill('.')].join('\n');
    expect('errors' in bfsGrid.parse(tall, opts('4'))).toBe(true);
    const ok = ['S'.padEnd(15, '.'), ...Array(14).fill('.'.repeat(15))].join('\n');
    expect(bfsGrid.parse(ok, opts('4')).ok).toBe(true);
  });

  it('requires at least one S (line 0) and allows several', () => {
    const none = bfsGrid.parse('...\n.#.', opts('4'));
    expect('errors' in none && none.errors[0].line).toBe(0);
    const two = bfsGrid.parse('S..\n..S', opts('4'));
    expect(two.ok).toBe(true);
  });

  it('matches the lesson sample: 15 reached, farthest 8', () => {
    const r = bfsGrid.parse('4 5\nS..#.\n.#.#.\n.#...\n...#.', opts('4'));
    if (!('value' in r)) throw new Error('parse failed');
    const steps = bfsGrid.trace(r.value);
    const last = steps[steps.length - 1];
    expect(steps[0].vars.q).toEqual({ kind: 'queue', items: ['(0,0)'] });
    expect(last.vars.q).toEqual({ kind: 'queue', items: [] });
    expect(last.vars.reached).toBe(15);
    expect(last.vars.farthest).toBe(8);
  });

  it('final dist equals a reference BFS on random grids (both neighbourhoods)', () => {
    const rnd = mulberry32(2);
    for (let t = 0; t < 200; t++) {
      const R = 1 + Math.floor(rnd() * 15);
      const C = 1 + Math.floor(rnd() * 15);
      const grid = Array.from({ length: R }, () => Array.from({ length: C }, () => (rnd() < 0.3 ? '#' : '.')).join(''));
      const sources = 1 + Math.floor(rnd() * 3);
      for (let s = 0; s < sources; s++) {
        const r = Math.floor(rnd() * R);
        const c = Math.floor(rnd() * C);
        grid[r] = `${grid[r].slice(0, c)}S${grid[r].slice(c + 1)}`;
      }
      for (const eight of [false, true]) {
        const code = bfsGrid.codeFor?.(opts(eight ? '8' : '4')) ?? bfsGrid.code;
        const codeLines = code.split('\n');
        const steps = bfsGrid.trace({ grid, eight });
        const last = steps[steps.length - 1];
        expect(last.view.dist).toEqual(referenceDist(grid, eight));
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        for (const s of steps) {
          expect(s.line.length).toBeGreaterThan(0);
          for (const l of s.line) {
            expect(l).toBeGreaterThanOrEqual(1);
            expect(l).toBeLessThanOrEqual(codeLines.length);
          }
          const text = s.line.map((l) => codeLines[l - 1]).join('\n');
          if (s.narration.startsWith('เอา ')) expect(text).toContain('q.pop()');
          if (s.narration.startsWith('ช่อง ')) {
            expect(text).toContain('q.push({nr, nc})');
            expect(text).toContain("g[nr][nc] == '#' || dist[nr][nc] != -1");
          }
          if (s.narration.startsWith('เริ่ม')) expect(text).toContain('q.push({r, c})');
          if (s.narration.startsWith('คิวว่าง')) expect(text).toContain('cout << reached');
        }
      }
    }
  });

  it('shows the 8-direction arrays only for the 8 option, with identical line structure', () => {
    const c4 = bfsGrid.codeFor?.(opts('4')) ?? '';
    const c8 = bfsGrid.codeFor?.(opts('8')) ?? '';
    expect(c4).toContain('dr[4] = {-1, 1, 0, 0}');
    expect(c8).toContain('dr[8] = {-1, -1, -1, 0, 0, 1, 1, 1}');
    expect(c8).toContain('dc[8] = {-1, 0, 1, -1, 1, -1, 0, 1}');
    expect(c8).toContain('d < 8');
    expect(c4.split('\n').length).toBe(c8.split('\n').length);
    expect(bfsGrid.code).toBe(c4);
  });

  it('keeps a 15x15 open grid with 8 neighbours under MAX_STEPS', () => {
    const grid = ['S'.padEnd(15, '.'), ...Array(14).fill('.'.repeat(15))];
    const steps = bfsGrid.trace({ grid, eight: true });
    expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(steps[steps.length - 1].vars.reached).toBe(225);
  });

  it('marks walls, queue contents and the probe in the view', () => {
    const steps = bfsGrid.trace({ grid: ['S#.', '..#'], eight: false });
    const first = steps[0].view;
    expect(first.walls[0][1]).toBe(true);
    expect(first.state[0][1]).toBe('wall');
    expect(first.state[0][0]).toBe('frontier');
    expect(first.dist[0][0]).toBe(0);
    expect(steps.some((s) => s.view.probe !== null)).toBe(true);
    expect(steps.some((s) => s.view.state.flat().includes('current'))).toBe(true);
  });
});
