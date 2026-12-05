import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { queueVar } from '../../varShapes';
import JugRenderer, { type JugCandidate, type JugCellState, type JugView } from '../../renderers/dp-search/JugRenderer';

export interface WaterJugInput {
  A: number;
  B: number;
  D: number;
}

/** (A + 1)(B + 1) states at most 64: the grid stays readable and the trace stays near 130 steps. */
const LIMITS = { A: { min: 1, max: 7 }, B: { min: 1, max: 7 }, D: { min: 0, max: 14 } };

// Copied verbatim from CP-Author/lessons/intermediate/03-search/state-space-search.md ("Template: เหยือกน้ำสองใบ").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int A, B, D;
  cin >> A >> B >> D;
  // state (a, b) -> id = a * (B + 1) + b   ใช้เป็นดัชนีของอาเรย์ได้เลย
  auto id = [&](int a, int b) { return a * (B + 1) + b; };
  vector<int> dist((A + 1) * (B + 1), -1);
  queue<pair<int, int>> q;
  dist[id(0, 0)] = 0;
  q.push({0, 0});
  while (!q.empty()) {
    auto [a, b] = q.front();
    q.pop();
    if (a == D || b == D) {             // BFS หยิบ state ตามระยะจากน้อยไปมาก เจอครั้งแรก = น้อยสุด
      cout << dist[id(a, b)] << '\n';
      return 0;
    }
    int pourAB = min(a, B - b);         // เทจาก A ไป B ได้เท่าไร
    int pourBA = min(b, A - a);
    pair<int, int> nexts[6] = {
        {A, b}, {a, B},                 // เติมให้เต็ม
        {0, b}, {a, 0},                 // เททิ้งหมด
        {a - pourAB, b + pourAB},       // เท A -> B
        {a + pourBA, b - pourBA},       // เท B -> A
    };
    for (auto [na, nb] : nexts) {
      if (dist[id(na, nb)] != -1) continue;   // เคยเห็นแล้ว ไม่ต้องเข้าคิวซ้ำ
      dist[id(na, nb)] = dist[id(a, b)] + 1;  // จดตอน push ไม่ใช่ตอน pop
      q.push({na, nb});
    }
  }
  cout << -1 << '\n';                    // ไล่ครบทุก state แล้วยังไม่เจอ
}`;

const at = lineFinder(code, 'waterJug');

const L = (() => {
  const loop = at('while (!q.empty()) {');
  return {
    read: at('cin >> A >> B >> D;'),
    id: at('auto id = [&](int a, int b)'),
    distDecl: at('vector<int> dist((A + 1) * (B + 1), -1);'),
    qDecl: at('queue<pair<int, int>> q;'),
    start: at('dist[id(0, 0)] = 0;'),
    startPush: at('q.push({0, 0});'),
    loop,
    front: at('auto [a, b] = q.front();', loop),
    pop: at('q.pop();', loop),
    goal: at('if (a == D || b == D) {', loop),
    print: at('cout << dist[id(a, b)]', loop),
    ret: at('return 0;', loop),
    pourAB: at('int pourAB = min(a, B - b);', loop),
    pourBA: at('int pourBA = min(b, A - a);', loop),
    nexts: at('pair<int, int> nexts[6] = {', loop),
    each: at('for (auto [na, nb] : nexts) {', loop),
    seen: at('if (dist[id(na, nb)] != -1) continue;', loop),
    setDist: at('dist[id(na, nb)] = dist[id(a, b)] + 1;', loop),
    push: at('q.push({na, nb});', loop),
    none: at("cout << -1 << '\\n';"),
  };
})();

const MOVES = ['fill A', 'fill B', 'empty A', 'empty B', 'pour A to B', 'pour B to A'];

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter "A B D" on one line.' }] };
  const errors: ParseError[] = [];
  const t = tokens(lines[0]);
  const A = t.length === 3 ? parseIntStrict(t[0], LIMITS.A) : null;
  const B = t.length === 3 ? parseIntStrict(t[1], LIMITS.B) : null;
  const D = t.length === 3 ? parseIntStrict(t[2], LIMITS.D) : null;
  if (t.length !== 3) errors.push({ line: 1, message: 'The first line must be "A B D" (three integers).' });
  else {
    if (A === null) errors.push({ line: 1, message: `A must be an integer between ${LIMITS.A.min} and ${LIMITS.A.max}.` });
    if (B === null) errors.push({ line: 1, message: `B must be an integer between ${LIMITS.B.min} and ${LIMITS.B.max}.` });
    if (D === null) errors.push({ line: 1, message: `D must be an integer between ${LIMITS.D.min} and ${LIMITS.D.max}.` });
  }
  const extra = lineCountError(1, lines.length, 'input', 1);
  if (extra) errors.push({ line: extra.line, message: `Expected 1 line, found ${lines.length}.` });
  if (errors.length > 0 || A === null || B === null || D === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { A, B, D } };
}

const pairText = (a: number, b: number) => `(${a},${b})`;

function traceSteps(input: WaterJugInput): Step<JugView>[] {
  const { A, B, D } = input;
  const dist: (number | null)[][] = Array.from({ length: A + 1 }, () => Array<number | null>(B + 1).fill(null));
  const popped: boolean[][] = Array.from({ length: A + 1 }, () => Array<boolean>(B + 1).fill(false));
  const queue: [number, number][] = [];
  const layers: [number, number][][] = [];
  const steps: Step<JugView>[] = [];

  const cellStates = (current: [number, number] | null, found: boolean): JugCellState[][] =>
    dist.map((row, a) =>
      row.map((d, b) =>
        current !== null && current[0] === a && current[1] === b
          ? found ? 'found' : 'current'
          : d === null ? 'unseen' : popped[a][b] ? 'done' : 'queued',
      ),
    );

  const push = (
    line: number[],
    narration: string,
    vars: Step<JugView>['vars'],
    current: [number, number] | null,
    candidates: JugCandidate[] | null,
    note: string | null,
    found = false,
  ) =>
    steps.push({
      line,
      narration,
      vars: { ...vars, q: queueVar(queue.map(([a, b]) => pairText(a, b))) },
      view: {
        A,
        B,
        D,
        dist: dist.map((row) => [...row]),
        state: cellStates(current, found),
        candidates: candidates === null ? null : candidates.map((c) => ({ ...c })),
        queue: queue.map(([a, b]) => [a, b] as [number, number]),
        layers: layers.map((layer) => layer.map(([a, b]) => [a, b] as [number, number])),
        note,
      },
    });

  dist[0][0] = 0;
  queue.push([0, 0]);
  layers.push([[0, 0]]);
  push(
    [L.read, L.id, L.distDecl, L.qDecl, L.start, L.startPush],
    `มีเหยือก A = ${A} ลิตร กับ B = ${B} ลิตร ต้องการน้ำ D = ${D} ลิตร state คือคู่ (a, b) มี ${(A + 1) * (B + 1)} แบบ เริ่มที่ (0,0) ใส่ dist = 0 แล้วเข้าคิว`,
    { A, B, D },
    null,
    null,
    'dist[(0,0)] = 0',
  );

  while (queue.length > 0) {
    const [a, b] = queue.shift() as [number, number];
    popped[a][b] = true;
    const here = dist[a][b] as number;
    const isGoal = a === D || b === D;
    push(
      [L.loop, L.front, L.pop, L.goal],
      isGoal
        ? `หยิบ ${pairText(a, b)} (dist = ${here}) ออกจากหัวคิว เจอ ${a === D ? 'a' : 'b'} = D = ${D} พอดี`
        : `หยิบ ${pairText(a, b)} (dist = ${here}) ออกจากหัวคิว a = ${a}, b = ${b} ยังไม่มีเหยือกไหนมีน้ำ ${D} ลิตร จึงไปสร้างเพื่อนบ้านทั้งหกแบบ`,
      { a, b, 'dist[id(a, b)]': here },
      [a, b],
      null,
      `pop ${pairText(a, b)}`,
    );
    if (isGoal) {
      push(
        [L.print, L.ret],
        `BFS หยิบ state ตามระยะจากน้อยไปมาก เจอเป้าหมายครั้งแรกจึงเป็นจำนวนก้าวที่น้อยที่สุด ตอบ ${here}`,
        { answer: here, a, b },
        [a, b],
        null,
        `dist = ${here}`,
        true,
      );
      return steps;
    }

    const pourAB = Math.min(a, B - b);
    const pourBA = Math.min(b, A - a);
    const nexts: [number, number][] = [
      [A, b],
      [a, B],
      [0, b],
      [a, 0],
      [a - pourAB, b + pourAB],
      [a + pourBA, b - pourBA],
    ];
    const candidates: JugCandidate[] = [];
    nexts.forEach(([na, nb], k) => {
      const isNew = dist[na][nb] === null;
      if (isNew) {
        dist[na][nb] = here + 1;
        queue.push([na, nb]);
        (layers[here + 1] ??= []).push([na, nb]);
      }
      candidates.push({ move: MOVES[k], a: na, b: nb, status: isNew ? 'new' : 'seen' });
    });
    const fresh = candidates.filter((c) => c.status === 'new');
    push(
      [L.pourAB, L.pourBA, L.nexts, L.each, L.seen, ...(fresh.length > 0 ? [L.setDist, L.push] : [])],
      `จาก ${pairText(a, b)}: เทจาก A ไป B ได้ pourAB = ${pourAB}, เทจาก B ไป A ได้ pourBA = ${pourBA} ลองครบหกแบบ ${
        fresh.length > 0
          ? `ได้ state ใหม่ ${fresh.length} ตัว ${fresh.map((c) => pairText(c.a, c.b)).join(' ')} จด dist = ${here + 1} แล้วเข้าคิว`
          : 'แต่ทุกตัวเคยเห็นแล้ว (dist != -1) ไม่เข้าคิวซ้ำ'
      }`,
      { a, b, pourAB, pourBA },
      [a, b],
      candidates,
      `expand ${pairText(a, b)}`,
    );
  }

  push(
    [L.none],
    `คิวว่างแล้ว ไล่ครบทุก state ที่ไปถึงได้โดยไม่เคยมีเหยือกไหนมีน้ำ ${D} ลิตร ตอบ -1`,
    { answer: -1 },
    null,
    null,
    null,
  );
  return steps;
}

/** The trace, with the room its longest queue and its most layers need given to every step (view only). */
function trace(input: WaterJugInput): Step<JugView>[] {
  const steps = traceSteps(input);
  const reserve = {
    queue: Math.max(0, ...steps.map((s) => s.view.queue.length)),
    layers: Math.max(0, ...steps.map((s) => s.view.layers.length)),
  };
  for (const step of steps) step.view.reserve = reserve;
  return steps;
}

const waterJug: AlgorithmModule<WaterJugInput, JugView> = {
  code,
  inputFormat: 'One line "A B D": jug sizes A and B (1 to 7 each) and the target D (0 to 14), exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (3 5 4, answer 6)', input: '3 5 4' },
    { name: 'Unreachable target (4 6 5, answer -1)', input: '4 6 5' },
    { name: 'Quick win (2 3 1)', input: '2 3 1' },
  ],
  parse,
  trace,
  Renderer: JugRenderer,
};

export default waterJug;
