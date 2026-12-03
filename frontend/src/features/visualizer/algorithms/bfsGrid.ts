import type { AlgorithmModule, Options, ParseError, Step } from '../types';
import { parseIntStrict, splitLines, tokens } from '../parseUtil';
import GridRenderer, { type GridCellState, type GridView } from '../renderers/GridRenderer';

export interface GridInput {
  grid: string[];
  eight: boolean;
}

const MAX_SIDE = 15;

// Copied from CP-Author/lessons/intermediate/05-graphs/flood-fill.md ("ระยะจาก S ไปทุกช่อง").
// The 8-neighbour variant swaps in the lesson's 8-direction arrays; both have the same line count.
const DIRS = {
  4: { dr: [-1, 1, 0, 0], dc: [0, 0, -1, 1] },
  8: { dr: [-1, -1, -1, 0, 0, 1, 1, 1], dc: [-1, 0, 1, -1, 1, -1, 0, 1] },
};
// One numeric source: trace() walks these, and the code text below is printed from them.
const dirsText = (n: 4 | 8): string =>
  `  const int dr[${n}] = {${DIRS[n].dr.join(', ')}};\n  const int dc[${n}] = {${DIRS[n].dc.join(', ')}};`;

const codeTemplate = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int R, C;
  cin >> R >> C;
  vector<string> g(R);
  for (auto &row : g) cin >> row;
@@DIRS@@

  vector<vector<int>> dist(R, vector<int>(C, -1));   // -1 = ยังไปไม่ถึง
  queue<pair<int, int>> q;
  for (int r = 0; r < R; r++)
    for (int c = 0; c < C; c++)
      if (g[r][c] == 'S') {
        dist[r][c] = 0;
        q.push({r, c});
      }

  int reached = 0, farthest = 0;
  while (!q.empty()) {
    auto [r, c] = q.front();
    q.pop();
    reached++;
    farthest = max(farthest, dist[r][c]);
    for (int d = 0; d < @@N@@; d++) {
      int nr = r + dr[d], nc = c + dc[d];
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      if (g[nr][nc] == '#' || dist[nr][nc] != -1) continue;
      dist[nr][nc] = dist[r][c] + 1;
      q.push({nr, nc});
    }
  }
  cout << reached << ' ' << farthest << '\n';
}`;

const buildCode = (eight: boolean): string =>
  codeTemplate.replace('@@DIRS@@', dirsText(eight ? 8 : 4)).replace('@@N@@', eight ? '8' : '4');
const code = buildCode(false);

const codeLines = code.split('\n');
/** 1-based line of the first line containing `needle`, searching from line `from` (1-based). */
function lineOf(needle: string, from = 1): number {
  for (let i = from - 1; i < codeLines.length; i++) if (codeLines[i].includes(needle)) return i + 1;
  throw new Error(`bfsGrid code is missing: ${needle}`);
}

// Both variants differ only inside a line, so these numbers hold for either.
const L = (() => {
  const sourceCheck = lineOf("if (g[r][c] == 'S')");
  const loop = lineOf('while (!q.empty())');
  const nb = lineOf('for (int d = 0');
  return {
    sourceCheck,
    sourceDist: lineOf('dist[r][c] = 0;', sourceCheck),
    sourcePush: lineOf('q.push({r, c});', sourceCheck),
    loop,
    front: lineOf('auto [r, c] = q.front();', loop),
    pop: lineOf('q.pop();', loop),
    reached: lineOf('reached++;', loop),
    farthest: lineOf('farthest = max', loop),
    nb,
    next: lineOf('int nr = r + dr[d]', nb),
    guard: lineOf("if (g[nr][nc] == '#'", nb),
    setDist: lineOf('dist[nr][nc] = dist[r][c] + 1;', nb),
    push: lineOf('q.push({nr, nc});', nb),
    out: lineOf('cout << reached'),
  };
})();

function parse(text: string, options: Options) {
  const eight = options.neighbours === '8';
  const lines = splitLines(text);
  const errors: ParseError[] = [];

  if (lines.length === 0) {
    return { ok: false as const, errors: [{ line: 1, message: 'Enter the grid: rows made of ".", "#" and "S".' }] };
  }

  // Optional first line "R C" (the lesson's input format); a grid row can never look like it.
  let header: [number, number] | null = null;
  let start = 0;
  if (/^\d+\s+\d+$/.test(lines[0])) {
    const [rt, ct] = tokens(lines[0]);
    header = [Number(rt), Number(ct)];
    start = 1;
  }
  const rows = lines.slice(start);
  const lineNo = (i: number) => start + i + 1; // 1-based line in the user's text

  if (rows.length === 0) {
    errors.push({ line: 1, message: 'The grid has no rows.' });
  }
  const width = rows.length > 0 ? rows[0].length : 0;
  rows.forEach((row, i) => {
    if (row.length === 0) {
      errors.push({ line: lineNo(i), message: 'A grid row cannot be empty.' });
      return;
    }
    const bad = row.search(/[^.#S]/);
    if (bad !== -1) {
      errors.push({ line: lineNo(i), message: `"${row[bad]}" is not allowed; a row uses only ".", "#" and "S".` });
    } else if (row.length !== width) {
      errors.push({ line: lineNo(i), message: `This row has ${row.length} cells but the first row has ${width}.` });
    }
  });
  if (rows.length > MAX_SIDE) {
    errors.push({ line: lineNo(MAX_SIDE), message: `The grid has ${rows.length} rows; at most ${MAX_SIDE} are allowed.` });
  }
  if (width > MAX_SIDE) {
    errors.push({ line: lineNo(0), message: `The grid has ${width} columns; at most ${MAX_SIDE} are allowed.` });
  }
  if (header) {
    const [hr, hc] = header;
    const okR = parseIntStrict(String(hr), { min: 1, max: MAX_SIDE }) !== null;
    const okC = parseIntStrict(String(hc), { min: 1, max: MAX_SIDE }) !== null;
    if (!okR || !okC) {
      errors.push({ line: 1, message: `R and C must each be between 1 and ${MAX_SIDE}.` });
    } else if (rows.length > 0 && (hr !== rows.length || hc !== width)) {
      errors.push({ line: 1, message: `The header says ${hr} x ${hc} but the grid is ${rows.length} x ${width}.` });
    }
  }
  if (errors.length === 0 && !rows.some((row) => row.includes('S'))) {
    errors.push({ line: 0, message: 'The grid needs at least one "S" (the start).' });
  }

  if (errors.length > 0) return { ok: false as const, errors };
  return { ok: true as const, value: { grid: rows, eight } };
}

function trace(input: GridInput): Step<GridView>[] {
  const { grid, eight } = input;
  const R = grid.length;
  const C = grid[0].length;
  const { dr, dc } = eight ? DIRS[8] : DIRS[4];
  const walls = grid.map((row) => [...row].map((ch) => ch === '#'));
  const dist: (number | null)[][] = Array.from({ length: R }, () => Array<number | null>(C).fill(null));
  const state: GridCellState[][] = walls.map((row) => row.map((w) => (w ? 'wall' : 'open')));
  const queue: [number, number][] = [];
  let head = 0;
  let current: [number, number] | null = null;
  let reached = 0;
  let farthest = 0;
  const steps: Step<GridView>[] = [];

  const pos = (r: number, c: number) => `(${r},${c})`;
  const snapshot = (probe: [number, number] | null): GridView => ({
    rows: R,
    cols: C,
    walls: walls.map((row) => [...row]),
    dist: dist.map((row) => [...row]),
    state: state.map((row) => [...row]),
    probe,
  });
  const push = (line: number[], narration: string, probe: [number, number] | null = null) =>
    steps.push({
      line,
      narration,
      vars: { q: queue.slice(head).map(([r, c]) => pos(r, c)), reached, farthest },
      view: snapshot(probe),
    });

  const sources: [number, number][] = [];
  grid.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'S') sources.push([r, c]); }));
  for (const [r, c] of sources) {
    dist[r][c] = 0;
    state[r][c] = 'frontier';
    queue.push([r, c]);
  }
  push(
    [L.sourceCheck, L.sourceDist, L.sourcePush],
    sources.length === 1
      ? `เริ่มจาก S ที่ ${pos(sources[0][0], sources[0][1])} ใส่ลงคิวด้วย dist = 0 ช่องอื่นยังเป็น -1 (ยังไปไม่ถึง)`
      : `เริ่มจาก S ทั้ง ${sources.length} ช่อง ใส่ลงคิวพร้อมกันด้วย dist = 0 (multi-source BFS) ช่องอื่นยังเป็น -1`,
  );

  while (head < queue.length) {
    const [r, c] = queue[head++];
    if (current) state[current[0]][current[1]] = 'visited';
    current = [r, c];
    state[r][c] = 'current';
    reached++;
    farthest = Math.max(farthest, dist[r][c] as number);
    push(
      [L.loop, L.front, L.pop, L.reached, L.farthest],
      `เอา ${pos(r, c)} ออกจากหัวคิว (dist = ${dist[r][c]}) นับเป็นช่องที่ไปถึงได้ reached = ${reached}, farthest = ${farthest}`,
    );
    for (let d = 0; d < dr.length; d++) {
      const nr = r + dr[d];
      const nc = c + dc[d];
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      if (walls[nr][nc] || dist[nr][nc] !== null) continue;
      dist[nr][nc] = (dist[r][c] as number) + 1;
      state[nr][nc] = 'frontier';
      queue.push([nr, nc]);
      push(
        [L.nb, L.next, L.guard, L.setDist, L.push],
        `ช่อง ${pos(nr, nc)} ไม่ใช่กำแพงและยังไปไม่ถึง จึงตั้ง dist = ${dist[r][c]} + 1 = ${dist[nr][nc]} แล้วใส่ลงท้ายคิว`,
        [nr, nc],
      );
    }
  }
  if (current) state[current[0]][current[1]] = 'visited';
  push(
    [L.out],
    `คิวว่าง BFS จบ ไปถึงได้ reached = ${reached} ช่อง ช่องที่ไกลที่สุดห่าง farthest = ${farthest} ก้าว (ช่องที่ยังเป็น -1 คือไปไม่ถึง) พิมพ์ ${reached} ${farthest}`,
  );
  return steps;
}

const bfsGrid: AlgorithmModule<GridInput, GridView> = {
  code,
  codeFor: (options) => buildCode(options.neighbours === '8'),
  inputFormat:
    'Rows of the grid, 1 to 15 rows of 1 to 15 cells: "." open, "#" wall, "S" start (one or more). An optional first line "R C" (as in the lesson) must match the grid.',
  options: [
    {
      key: 'neighbours',
      label: 'Neighbours',
      choices: [
        { value: '4', label: '4 directions (up, down, left, right)' },
        { value: '8', label: '8 directions (adds diagonals)' },
      ],
      defaultValue: '4',
    },
  ],
  examples: [
    { name: 'Lesson sample (4 x 5)', input: '4 5\nS..#.\n.#.#.\n.#...\n...#.' },
    { name: 'Walls with a gap', input: 'S...#...\n.##.#.#.\n.#..#.#.\n.#.##.#.\n...#...#' },
    { name: 'Diagonals (8 directions)', input: 'S.#.\n.#..\n#..#\n..#.', options: { neighbours: '8' } },
    { name: 'Two sources', input: 'S....\n.###.\n.#.#.\n.###.\n....S' },
  ],
  parse,
  trace,
  Renderer: GridRenderer,
};

export default bfsGrid;
