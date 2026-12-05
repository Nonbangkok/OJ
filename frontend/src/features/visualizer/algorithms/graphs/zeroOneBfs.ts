import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { dequeVar, matrixVar } from '../../varShapes';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import WallGridRenderer, { type WallCellState, type WallGridView } from '../../renderers/graphs/WallGridRenderer';

export interface ZeroOneInput {
  grid: string[];
}

const MAX_SIDE = 10;

// Copied verbatim from CP-Author/lessons/intermediate/06-shortest-paths/shortest-paths.md, "Template: ทุบกำแพงน้อยที่สุด". No change.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int r, c;
  cin >> r >> c;
  vector<string> g(r);
  for (auto &row : g) cin >> row;

  const int INF = INT_MAX;
  vector<vector<int>> dist(r, vector<int>(c, INF));
  deque<pair<int, int>> dq;
  dist[0][0] = (g[0][0] == '#');
  dq.push_back({0, 0});
  int dr[] = {1, -1, 0, 0}, dc[] = {0, 0, 1, -1};
  while (!dq.empty()) {
    auto [x, y] = dq.front();
    dq.pop_front();
    for (int k = 0; k < 4; k++) {
      int nx = x + dr[k], ny = y + dc[k];
      if (nx < 0 || nx >= r || ny < 0 || ny >= c) continue;
      int w = (g[nx][ny] == '#');               // เดินเข้าช่องกำแพง = ทุบ 1 ครั้ง
      if (dist[x][y] + w < dist[nx][ny]) {
        dist[nx][ny] = dist[x][y] + w;
        if (w == 0) dq.push_front({nx, ny});    // น้ำหนัก 0 ไปหน้าแถว
        else dq.push_back({nx, ny});            // น้ำหนัก 1 ไปท้ายแถว
      }
    }
  }
  cout << dist[r - 1][c - 1] << '\n';
}`;

const at = lineFinder(code, '0-1 BFS');
const loop = at('while (!dq.empty())');
const forDir = at('for (int k = 0; k < 4; k++)', loop);
const ifBetter = at('if (dist[x][y] + w < dist[nx][ny])', forDir);
const L = {
  distDecl: at('vector<vector<int>> dist(r, vector<int>(c, INF));'),
  dqDecl: at('deque<pair<int, int>> dq;'),
  distSource: at('dist[0][0] = (g[0][0] == '),
  pushSource: at('dq.push_back({0, 0});'),
  dirs: at('int dr[] = '),
  loop,
  front: at('auto [x, y] = dq.front();', loop),
  pop: at('dq.pop_front();', loop),
  forDir,
  nxy: at('int nx = x + dr[k]', forDir),
  bounds: at('if (nx < 0 || nx >= r', forDir),
  weight: at('int w = (g[nx][ny] == ', forDir),
  ifBetter,
  setDist: at('dist[nx][ny] = dist[x][y] + w;', ifBetter),
  ifW0: at('if (w == 0) dq.push_front', ifBetter),
  elseW1: at('else dq.push_back', ifBetter),
  print: at("cout << dist[r - 1][c - 1]"),
};

const INPUT_FORMAT =
  `First line "r c" (1 to ${MAX_SIDE} each), then r rows of c characters: "." is free, "#" is a wall you can break (entering it costs 1). Goes from the top-left to the bottom-right corner.`;

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 1, message: 'Enter "r c" on the first line, then r rows of "." and "#".' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let r: number | null = null;
  let c: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'The first line must be "r c" (two integers).' });
  } else {
    r = parseIntStrict(head[0], { min: 1, max: MAX_SIDE });
    c = parseIntStrict(head[1], { min: 1, max: MAX_SIDE });
    if (r === null) errors.push({ line: 1, message: `r must be an integer between 1 and ${MAX_SIDE}.` });
    if (c === null) errors.push({ line: 1, message: `c must be an integer between 1 and ${MAX_SIDE}.` });
  }
  const rows = lines.slice(1);
  if (r !== null && rows.length !== r) {
    errors.push({ line: 2 + Math.min(r, rows.length), message: `Expected ${r} grid ${r === 1 ? 'row' : 'rows'}, found ${rows.length}.` });
  }
  rows.forEach((row, i) => {
    if (c !== null && !(row.length === c && /^[.#]+$/.test(row))) {
      errors.push({ line: i + 2, message: `Each row must be exactly ${c} characters, each "." or "#".` });
    }
  });
  if (errors.length > 0 || r === null || c === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { grid: rows } };
}

const DR = [1, -1, 0, 0];
const DC = [0, 0, 1, -1];

function trace(input: ZeroOneInput): Step<WallGridView>[] {
  const { grid } = input;
  const R = grid.length;
  const C = grid[0].length;
  const walls = grid.map((row) => [...row].map((ch) => ch === '#'));
  const INF = Infinity;
  const dist: number[][] = Array.from({ length: R }, () => Array<number>(C).fill(INF));
  const dq: [number, number][] = [];
  const done = new Set<string>();
  const steps: Step<WallGridView>[] = [];
  const key = (x: number, y: number) => `${x},${y}`;

  const push = (line: number[], narration: string, extra: Step<WallGridView>['vars'], cur: [number, number] | null, probe: [number, number] | null = null) => {
    const inDq = new Set(dq.map(([x, y]) => key(x, y)));
    steps.push({
      line,
      narration,
      vars: {
        ...extra,
        dq: dequeVar(dq.map(([x, y]) => `(${x},${y})`)),
        dist: matrixVar(dist, probe ? [[probe[0], probe[1]]] : []),
      },
      view: {
        rows: R,
        cols: C,
        walls,
        dist: dist.map((row) => row.map((d) => (d === INF ? null : d))),
        state: dist.map((row, x) =>
          row.map((_, y): WallCellState =>
            cur && cur[0] === x && cur[1] === y ? 'current' : inDq.has(key(x, y)) ? 'frontier' : done.has(key(x, y)) ? 'visited' : 'open',
          ),
        ),
        probe,
      },
    });
  };

  dist[0][0] = walls[0][0] ? 1 : 0;
  dq.push([0, 0]);
  push(
    [L.distDecl, L.dqDecl, L.distSource, L.pushSource],
    `เริ่มต้น: dist ทุกช่องเป็น INF ยกเว้นช่องซ้ายบน (0,0) ที่ dist = ${dist[0][0]}${walls[0][0] ? ' (ช่องแรกเป็นกำแพง ต้องทุบ 1 ครั้ง)' : ''} แล้วใส่ (0,0) ลง deque ช่องประ # คือกำแพงที่ทุบได้`,
    {},
    null,
  );

  while (dq.length > 0) {
    const [x, y] = dq.shift() as [number, number];
    push(
      [L.loop, L.front, L.pop],
      `หยิบช่อง (${x},${y}) ออกจากหน้า deque (dist = ${dist[x][y]}) ต่อไปลองเดินทั้ง 4 ทิศ`,
      { x, y },
      [x, y],
    );
    for (let k = 0; k < 4; k++) {
      const nx = x + DR[k];
      const ny = y + DC[k];
      if (nx < 0 || nx >= R || ny < 0 || ny >= C) {
        push([L.forDir, L.nxy, L.bounds], `ทิศที่ ${k}: (${nx},${ny}) ออกนอกตาราง ข้ามไป (continue)`, { x, y, k, nx, ny }, [x, y]);
        continue;
      }
      const w = walls[nx][ny] ? 1 : 0;
      const vars = { x, y, k, nx, ny, w };
      if (dist[x][y] + w < dist[nx][ny]) {
        const old = dist[nx][ny] === INF ? '∞' : String(dist[nx][ny]);
        dist[nx][ny] = dist[x][y] + w;
        if (w === 0) dq.unshift([nx, ny]);
        else dq.push([nx, ny]);
        push(
          [L.forDir, L.nxy, L.bounds, L.weight, L.ifBetter, L.setDist, w === 0 ? L.ifW0 : L.elseW1],
          `ไป (${nx},${ny}) ซึ่ง${w === 0 ? 'เป็นช่องว่าง (w = 0)' : 'เป็นกำแพง ต้องทุบ (w = 1)'}: ${dist[x][y]} + ${w} น้อยกว่า dist เดิม ${old} จึงอัปเดตเป็น ${dist[nx][ny]} แล้ว${w === 0 ? ' push_front (น้ำหนัก 0 ไปหน้าแถว ทำต่อทันที)' : ' push_back (น้ำหนัก 1 ไปท้ายแถว)'}`,
          vars,
          [x, y],
          [nx, ny],
        );
      } else {
        push(
          [L.forDir, L.nxy, L.bounds, L.weight, L.ifBetter],
          `ไป (${nx},${ny}) (w = ${w}): ${dist[x][y]} + ${w} = ${dist[x][y] + w} ไม่น้อยกว่า dist เดิม ${dist[nx][ny]} จึงไม่ทำอะไร`,
          vars,
          [x, y],
          [nx, ny],
        );
      }
    }
    done.add(key(x, y));
  }

  push(
    [L.loop, L.print],
    `deque ว่างแล้ว dist[${R - 1}][${C - 1}] = ${dist[R - 1][C - 1]} คือจำนวนครั้งที่ต้องทุบกำแพงน้อยที่สุดจากมุมซ้ายบนไปมุมขวาล่าง โปรแกรมพิมพ์ ${dist[R - 1][C - 1]}`,
    { answer: dist[R - 1][C - 1] },
    null,
  );
  return steps;
}

const zeroOneBfs: AlgorithmModule<ZeroOneInput, WallGridView> = {
  code,
  inputFormat: INPUT_FORMAT,
  options: [],
  examples: [
    { name: 'Lesson: break one wall', input: '4 5\n..#..\n###.#\n..#..\n.#...' },
    { name: 'A corridor of walls', input: '3 4\n.#..\n.#.#\n...#' },
    { name: 'No wall in the way', input: '3 3\n...\n.#.\n...' },
  ],
  parse,
  trace,
  Renderer: WallGridRenderer,
};

export default zeroOneBfs;
