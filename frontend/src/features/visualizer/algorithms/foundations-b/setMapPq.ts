import type { AlgorithmModule, Options, ParseError, Step, VarValue } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar, pairsVar, queueVar } from '../../varShapes';
import ContainerRenderer, { type ContainerCell, type ContainerView } from '../../renderers/foundations-b/ContainerRenderer';

export type ContainerProgram = 'count' | 'rooms' | 'rope';
export interface ContainerInput {
  program: ContainerProgram;
  /** count: how many numbers; rooms: the number of rooms; rope: how many ropes. */
  n: number;
  /** count: the numbers read; rope: the rope lengths. Empty for rooms. */
  values?: number[];
  /** rooms: the number of events. */
  q?: number;
  /** rooms: the events `t x`. */
  queries?: { t: number; x: number }[];
}

const LIMITS = { COUNT_N: 12, ROOMS_N: 10, ROOMS_Q: 10, ROPE_N: 10, VALUE: 99, COUNT_ABS: 99 } as const;

// All three programs are copied verbatim from CP-Author/lessons/foundations/02-stl/set-map-pq.md:
//   count -> "map: ผูกค่ากับ key" (count frequencies), rooms -> "ตัวอย่างเต็ม: จองห้องพัก" (set),
//   rope  -> "ตัวอย่างเต็ม: ต่อเชือก" (priority_queue). The viewer shows one at a time (codeFor); each trace
//   looks its lines up in its own program, so the variants need not have the same length.
const COUNT = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  map<long long, int> cnt;
  for (int i = 0; i < n; i++) {
    long long x;
    cin >> x;
    cnt[x]++;                          // key ที่ยังไม่มีจะถูกสร้างด้วย value = 0 ก่อน
  }
  for (auto [value, times] : cnt)      // วนตาม key จากน้อยไปมาก
    cout << value << " x" << times << '\n';

  auto it = cnt.find(7);               // ถามว่ามี key นี้ไหม โดยไม่สร้างเพิ่ม
  cout << (it == cnt.end() ? 0 : it->second) << '\n';
}`;

const ROOMS = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  cin >> n >> q;
  set<int> freeRooms;
  for (int r = 1; r <= n; r++) freeRooms.insert(r);

  while (q--) {
    int t, x;
    cin >> t >> x;
    if (t == 1) {
      auto it = freeRooms.lower_bound(x);   // ห้องว่างเลขแรกที่ >= x
      if (it == freeRooms.end()) {
        cout << -1 << '\n';
      } else {
        cout << *it << '\n';
        freeRooms.erase(it);                 // ลบด้วย iterator: ลบตัวนี้ตัวเดียว
      }
    } else {
      freeRooms.insert(x);                   // คืนห้อง
    }
  }
}`;

const ROPE = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  priority_queue<long long, vector<long long>, greater<long long>> pq;
  for (int i = 0; i < n; i++) {
    long long len;
    cin >> len;
    pq.push(len);
  }
  long long cost = 0;
  while (pq.size() > 1) {
    long long a = pq.top(); pq.pop();     // สั้นสุด
    long long b = pq.top(); pq.pop();     // สั้นรองลงมา
    cost += a + b;
    pq.push(a + b);
  }
  cout << cost << '\n';
}`;

const PROGRAMS: Record<ContainerProgram, string> = { count: COUNT, rooms: ROOMS, rope: ROPE };

const countAt = lineFinder(PROGRAMS.count, 'setMapPq/count');
const roomsAt = lineFinder(PROGRAMS.rooms, 'setMapPq/rooms');
const ropeAt = lineFinder(PROGRAMS.rope, 'setMapPq/rope');

const LC = (() => {
  const loop = countAt('for (int i = 0; i < n; i++) {');
  const print = countAt('for (auto [value, times] : cnt)');
  return {
    read: countAt('cin >> n;'),
    decl: countAt('map<long long, int> cnt;'),
    loop,
    cinX: countAt('cin >> x;', loop),
    inc: countAt('cnt[x]++;', loop),
    print,
    out: countAt('cout << value << " x" << times', print),
    find: countAt('auto it = cnt.find(7);'),
    outFind: countAt('cout << (it == cnt.end() ? 0 : it->second)'),
  };
})();
const LR = (() => {
  const whileQ = roomsAt('while (q--) {');
  const lb = roomsAt('auto it = freeRooms.lower_bound(x);');
  return {
    read: roomsAt('cin >> n >> q;'),
    decl: roomsAt('set<int> freeRooms;'),
    fill: roomsAt('for (int r = 1; r <= n; r++) freeRooms.insert(r);'),
    whileQ,
    cinTx: roomsAt('cin >> t >> x;', whileQ),
    ifT: roomsAt('if (t == 1) {', whileQ),
    lb,
    ifEnd: roomsAt('if (it == freeRooms.end()) {', lb),
    outNo: roomsAt("cout << -1 << '\\n';", lb),
    outRoom: roomsAt("cout << *it << '\\n';", lb),
    erase: roomsAt('freeRooms.erase(it);', lb),
    elseT: roomsAt('} else {', roomsAt('freeRooms.erase(it);', lb) + 1),
    insert: roomsAt('freeRooms.insert(x);', lb),
  };
})();
const LP = (() => {
  const loop = ropeAt('for (int i = 0; i < n; i++) {');
  const whileP = ropeAt('while (pq.size() > 1) {');
  return {
    read: ropeAt('cin >> n;'),
    decl: ropeAt('priority_queue<long long, vector<long long>, greater<long long>> pq;'),
    loop,
    cinLen: ropeAt('cin >> len;', loop),
    push: ropeAt('pq.push(len);', loop),
    costInit: ropeAt('long long cost = 0;'),
    whileP,
    popA: ropeAt('long long a = pq.top(); pq.pop();', whileP),
    popB: ropeAt('long long b = pq.top(); pq.pop();', whileP),
    cost: ropeAt('cost += a + b;', whileP),
    pushAB: ropeAt('pq.push(a + b);', whileP),
    out: ropeAt("cout << cost << '\\n';"),
  };
})();

const cell = (label: number | string, state: ContainerCell['state'] = 'idle', sub: string | null = null): ContainerCell => ({ label: String(label), sub, state });

function traceCount(input: ContainerInput): Step<ContainerView>[] {
  const values = input.values ?? [];
  const steps: Step<ContainerView>[] = [];
  const cnt = new Map<number, number>();
  const output: string[] = [];
  let x: number | null = null;
  let read = 0;
  let cursor: number | null = null;
  let pointer: ContainerView['pointer'] = null;
  let marks: Record<number, ContainerCell['state']> = {};

  const sorted = () => [...cnt.entries()].sort((p, q) => p[0] - q[0]);
  const view = (): ContainerView => ({
    kind: 'map',
    title: 'map<long long, int> cnt',
    cells: sorted().map(([k, v]) => cell(k, marks[k] ?? 'idle', `x${v}`)),
    firstTag: 'begin()',
    pointer,
    stream: { label: 'input', items: values.map(String), current: cursor, done: read },
    output: [...output],
  });
  const vars = (): Record<string, VarValue> => {
    const v: Record<string, VarValue> = { n: values.length };
    if (x !== null) v.x = x;
    v.cnt = pairsVar(sorted());
    return v;
  };
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  push([LC.read, LC.decl], `อ่าน n = ${values.length} แล้วสร้าง map<long long, int> cnt ที่ยังว่างอยู่ map เก็บคู่ key → value เรียงตาม key เสมอ`);
  values.forEach((v, i) => {
    x = v;
    cursor = i;
    marks = {};
    push([LC.loop, LC.cinX], `อ่าน x = ${v} (ตัวที่ ${i + 1} จาก ${values.length})`);
    const existed = cnt.has(v);
    cnt.set(v, (cnt.get(v) ?? 0) + 1);
    marks = { [v]: existed ? 'changed' : 'new' };
    push(
      [LC.inc],
      existed
        ? `cnt[${v}]++ มี key ${v} อยู่แล้ว จึงนับเพิ่มเป็น ${cnt.get(v)}`
        : `cnt[${v}]++ ยังไม่มี key ${v} map จึงสร้างให้ด้วย value = 0 ก่อน แล้ว ++ เป็น 1 (key ใหม่แทรกเข้าไปตามลำดับ)`,
    );
    read = i + 1;
  });
  cursor = null;
  x = null;
  marks = {};
  sorted().forEach(([k, times]) => {
    marks = { [k]: 'changed' };
    output.push(`${k} x${times}`);
    push([LC.print, LC.out], `วนตาม key จากน้อยไปมาก ถึง key ${k} พิมพ์ "${k} x${times}"`);
  });
  marks = {};
  const keys = sorted().map(([k]) => k);
  const at7 = keys.indexOf(7);
  pointer = { name: 'it', index: at7 === -1 ? keys.length : at7 };
  push(
    [LC.find],
    at7 === -1 ? 'cnt.find(7) ไม่เจอ key 7 จึงคืน cnt.end() และ map ไม่ได้สร้าง key เพิ่ม' : `cnt.find(7) เจอ key 7 it ชี้ที่คู่นั้น (ไม่ได้สร้างอะไรเพิ่ม)`,
  );
  const result = cnt.get(7) ?? 0;
  output.push(String(result));
  push([LC.outFind], `it == cnt.end() ? 0 : it->second ได้ ${result} พิมพ์ ${result}`);
  return steps;
}

function traceRooms(input: ContainerInput): Step<ContainerView>[] {
  const { n, q = 0, queries = [] } = input;
  const steps: Step<ContainerView>[] = [];
  const free = new Set<number>();
  const output: string[] = [];
  let removed: number | null = null;
  let marks: Record<number, ContainerCell['state']> = {};
  let pointer: ContainerView['pointer'] = null;
  let cursor: number | null = null;
  let read = 0;
  let t: number | null = null;
  let x: number | null = null;

  const sorted = () => [...free].sort((p, r) => p - r);
  const view = (): ContainerView => {
    const cells = sorted().map((r) => cell(r, marks[r] ?? 'idle'));
    if (removed !== null) {
      const at = sorted().filter((r) => r < (removed as number)).length;
      cells.splice(at, 0, cell(removed, 'removed'));
    }
    return {
      kind: 'set',
      title: 'set<int> freeRooms',
      cells,
      firstTag: 'begin()',
      pointer,
      stream: { label: 'events (t x)', items: queries.map((e) => `${e.t} ${e.x}`), current: cursor, done: read },
      output: [...output],
    };
  };
  const vars = (): Record<string, VarValue> => {
    const v: Record<string, VarValue> = { n, q };
    if (t !== null) v.t = t;
    if (x !== null) v.x = x;
    v.freeRooms = arrayVar(sorted());
    return v;
  };
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  push([LR.read, LR.decl], `อ่าน n = ${n} ห้อง และ q = ${q} เหตุการณ์ แล้วสร้าง set<int> freeRooms ที่ยังว่างอยู่ set เก็บค่าไม่ซ้ำและเรียงจากน้อยไปมากเสมอ`);
  for (let r = 1; r <= n; r++) {
    free.add(r);
    marks = { [r]: 'new' };
    push([LR.fill], `freeRooms.insert(${r}) ห้อง ${r} ว่าง ใส่เข้า set`);
  }
  marks = {};
  queries.forEach((e, k) => {
    cursor = k;
    t = e.t;
    x = e.x;
    marks = {};
    removed = null;
    pointer = null;
    push([LR.whileQ, LR.cinTx], `อ่านเหตุการณ์ที่ ${k + 1}: t = ${e.t}, x = ${e.x} ${e.t === 1 ? `(แขกขอห้องเลขน้อยสุดที่ไม่ต่ำกว่า ${e.x})` : `(แขกคืนห้อง ${e.x})`}`);
    if (e.t === 1) {
      const room = sorted().find((r) => r >= e.x);
      const idx = room === undefined ? free.size : sorted().indexOf(room);
      pointer = { name: 'it', index: idx };
      push(
        [LR.ifT, LR.lb],
        room === undefined
          ? `freeRooms.lower_bound(${e.x}) หาห้องว่างที่ >= ${e.x} ไม่เจอ ได้ end()`
          : `freeRooms.lower_bound(${e.x}) ได้ห้องว่างเลขแรกที่ >= ${e.x} คือห้อง ${room} (ใช้ O(log N))`,
      );
      if (room === undefined) {
        output.push('-1');
        push([LR.ifEnd, LR.outNo], 'it == end() ไม่มีห้องว่างให้ พิมพ์ -1');
      } else {
        output.push(String(room));
        free.delete(room);
        removed = room;
        push([LR.outRoom, LR.erase], `พิมพ์ ${room} แล้ว erase(it) ลบห้อง ${room} ออกจาก set ตัวเดียวด้วย iterator`);
      }
    } else {
      const had = free.has(e.x);
      free.add(e.x);
      marks = { [e.x]: had ? 'changed' : 'new' };
      push(
        [LR.elseT, LR.insert],
        had ? `freeRooms.insert(${e.x}) ห้อง ${e.x} อยู่ใน set แล้ว ค่า ${e.x} ตัวที่สองไม่ถูกเพิ่ม (set เก็บค่าไม่ซ้ำ)` : `freeRooms.insert(${e.x}) คืนห้อง ${e.x} ใส่เข้า set ตรงตำแหน่งที่เรียงอยู่`,
      );
    }
    read = k + 1;
  });
  return steps;
}

function traceRope(input: ContainerInput): Step<ContainerView>[] {
  const lens = input.values ?? [];
  const steps: Step<ContainerView>[] = [];
  const pq: number[] = [];
  const output: string[] = [];
  let marks: Record<string, ContainerCell['state']> = {};
  let removed: number[] = [];
  let len: number | null = null;
  let a: number | null = null;
  let b: number | null = null;
  let cost: number | null = null;
  let cursor: number | null = null;
  let read = 0;

  const view = (): ContainerView => {
    const sorted = [...pq].sort((p, r) => p - r);
    const cells = sorted.map((v, i) => cell(v, marks[`pq${i}`] ?? 'idle'));
    cells.unshift(...removed.map((v) => cell(v, 'removed')));
    return {
      kind: 'priority_queue',
      title: 'priority_queue<long long, vector<long long>, greater<long long>> pq',
      cells,
      firstTag: 'top()',
      pointer: null,
      stream: { label: 'lengths', items: lens.map(String), current: cursor, done: read },
      output: [...output],
    };
  };
  const vars = (): Record<string, VarValue> => {
    const v: Record<string, VarValue> = { n: lens.length };
    if (len !== null) v.len = len;
    if (a !== null) v.a = a;
    if (b !== null) v.b = b;
    if (cost !== null) v.cost = cost;
    v['pq (pop order)'] = queueVar([...pq].sort((p, r) => p - r));
    return v;
  };
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });
  const markNew = (value: number) => {
    // The cell of the value just pushed: the last cell among equal ones.
    const sorted = [...pq].sort((p, r) => p - r);
    marks = { [`pq${sorted.lastIndexOf(value)}`]: 'new' };
  };

  push([LP.read, LP.decl], `อ่าน n = ${lens.length} เส้น แล้วสร้าง min-heap pq (greater<long long> ทำให้ top() เป็นตัวน้อยสุด) ในรูปเรียงตามลำดับที่จะ pop`);
  lens.forEach((v, i) => {
    cursor = i;
    len = v;
    marks = {};
    pq.push(v);
    markNew(v);
    push([LP.loop, LP.cinLen, LP.push], `อ่าน len = ${v} แล้ว pq.push(${v}) heap จัดตัวน้อยสุดไว้บนสุด`);
    read = i + 1;
  });
  cursor = null;
  len = null;
  marks = {};
  cost = 0;
  push([LP.costInit], 'cost = 0 ค่าแรงรวมที่เสียไปแล้ว');
  while (pq.length > 1) {
    pq.sort((p, r) => p - r);
    a = pq.shift() as number;
    removed = [a];
    push([LP.whileP, LP.popA], `pq.size() = ${pq.length + 1} > 1 หยิบเส้นสั้นสุด a = ${a} ออกจาก top() แล้ว pop`);
    removed = [];
    b = pq.shift() as number;
    removed = [b];
    push([LP.popB], `หยิบเส้นสั้นรองลงมา b = ${b} ออกจาก top() แล้ว pop`);
    removed = [];
    cost += a + b;
    push([LP.cost], `ต่อ a กับ b เสียค่าแรง ${a} + ${b} = ${a + b} cost = ${cost}`);
    pq.push(a + b);
    markNew(a + b);
    push([LP.pushAB], `pq.push(${a + b}) เอาเชือกที่ต่อแล้วใส่กลับเข้า heap`);
    marks = {};
  }
  a = null;
  b = null;
  output.push(String(cost));
  push([LP.out], `เหลือเส้นเดียว (pq.size() == 1) พิมพ์ cost = ${cost}`);
  return steps;
}

/** Gives every step the room the container needs at its fullest (view-only: the renderer's scale stays put as the container fills). */
function withCapacity(steps: Step<ContainerView>[]): Step<ContainerView>[] {
  const capacity = Math.max(0, ...steps.map((s) => s.view.cells.length + (s.view.pointer !== null && s.view.pointer.index >= s.view.cells.length ? 1 : 0)));
  return steps.map((s) => ({ ...s, view: { ...s.view, capacity } }));
}

function trace(input: ContainerInput): Step<ContainerView>[] {
  if (input.program === 'rooms') return withCapacity(traceRooms(input));
  if (input.program === 'rope') return withCapacity(traceRope(input));
  return withCapacity(traceCount(input));
}

function parseNumbers(lines: string[], lineNo: number, n: number, min: number, max: number, errors: ParseError[]): number[] {
  const toks = lines.length >= lineNo ? tokens(lines[lineNo - 1]) : [];
  if (lines.length < lineNo) {
    errors.push({ line: lineNo, message: `Must list the ${n} values.` });
    return [];
  }
  const nums = toks.map((t) => parseIntStrict(t, { min, max }));
  const bad = nums.findIndex((v) => v === null);
  if (bad !== -1) {
    errors.push({ line: lineNo, message: `"${toks[bad]}" is not an integer between ${min} and ${max}.` });
    return [];
  }
  if (toks.length !== n) {
    errors.push({ line: lineNo, message: `Found ${toks.length} values but ${n} are expected.` });
    return [];
  }
  return nums as number[];
}

function parse(text: string, options: Options) {
  const raw = options.program;
  const program: ContainerProgram = raw === 'rooms' || raw === 'rope' ? raw : 'count';
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];

  if (program === 'rooms') {
    const n = head.length === 2 ? parseIntStrict(head[0], { min: 1, max: LIMITS.ROOMS_N }) : null;
    const q = head.length === 2 ? parseIntStrict(head[1], { min: 1, max: LIMITS.ROOMS_Q }) : null;
    if (n === null || q === null) {
      errors.push({ line: 1, message: `Must hold n and q: n from 1 to ${LIMITS.ROOMS_N} rooms, q from 1 to ${LIMITS.ROOMS_Q} events.` });
      return { ok: false as const, errors };
    }
    const queries: { t: number; x: number }[] = [];
    for (let k = 0; k < q; k++) {
      const lineNo = 2 + k;
      const toks = lines.length >= lineNo ? tokens(lines[lineNo - 1]) : [];
      const t = toks.length === 2 ? parseIntStrict(toks[0], { min: 1, max: 2 }) : null;
      const x = toks.length === 2 ? parseIntStrict(toks[1], { min: 1, max: LIMITS.VALUE }) : null;
      if (t === null || x === null) errors.push({ line: lineNo, message: `Must be an event "t x": t is 1 (ask for a room) or 2 (return one), x is 1 to ${LIMITS.VALUE}.` });
      else queries.push({ t, x });
    }
    if (lines.length > 1 + q) errors.push({ line: 2 + q, message: `Only ${q} event lines are expected after line 1.` });
    if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
    return { ok: true as const, value: { program, n, q, queries } as ContainerInput };
  }

  const max = program === 'count' ? LIMITS.COUNT_N : LIMITS.ROPE_N;
  const min = program === 'count' ? 1 : 2;
  const n = head.length === 1 ? parseIntStrict(head[0], { min, max }) : null;
  if (n === null) {
    errors.push({ line: 1, message: `Must be one integer n between ${min} and ${max}.` });
    return { ok: false as const, errors };
  }
  const values = program === 'count'
    ? parseNumbers(lines, 2, n, -LIMITS.COUNT_ABS, LIMITS.COUNT_ABS, errors)
    : parseNumbers(lines, 2, n, 1, LIMITS.VALUE, errors);
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: n, then the values.' });
  if (errors.length > 0) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { program, n, values } as ContainerInput };
}

const setMapPq: AlgorithmModule<ContainerInput, ContainerView> = {
  code: PROGRAMS.count,
  codeFor: (options) => PROGRAMS[options.program === 'rooms' || options.program === 'rope' ? options.program : 'count'],
  inputFormat:
    'count (map): line 1 is n (1 to 12), line 2 the n integers (-99 to 99). rooms (set): line 1 is "n q" (up to 10 rooms and 10 events), then q lines "t x" (t = 1 ask for a room from x, t = 2 return room x, x from 1 to 99). rope (priority_queue): line 1 is n (2 to 10), line 2 the n lengths (1 to 99).',
  options: [
    {
      key: 'program',
      label: 'Program',
      choices: [
        { value: 'count', label: 'map: count how often each number appears' },
        { value: 'rooms', label: 'set: book the lowest free room' },
        { value: 'rope', label: 'priority_queue: join ropes cheaply' },
      ],
      defaultValue: 'count',
    },
  ],
  examples: [
    { name: 'Count numbers with a map', input: '8\n5 3 5 7 3 5 9 3' },
    { name: 'Book rooms with a set', input: '5 6\n1 2\n1 2\n1 2\n2 3\n1 2\n1 9', options: { program: 'rooms' } },
    { name: 'Join ropes with a min-heap', input: '5\n4 3 2 6 9', options: { program: 'rope' } },
    { name: 'A key that is not there (find)', input: '3\n1 2 7' },
  ],
  parse,
  trace,
  Renderer: ContainerRenderer,
};

export default setMapPq;
