import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import RoadRenderer, { type RoadView, type StationState } from '../../renderers/intermediate/RoadRenderer';
import { arrayVar, pairsVar } from '../../varShapes';

export interface RefuelInput {
  target: number;
  fuel: number;
  /** [position x, fuel f] in input order. */
  stations: [number, number][];
}

const LIMITS = { target: { min: 1, max: 200 }, fuel: { min: 1, max: 99 }, n: { min: 0, max: 8 }, x: { min: 1, max: 200 }, f: { min: 1, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/01-greedy/greedy.md ("ตัวอย่าง: แวะเติมน้ำมันให้น้อยครั้งที่สุด").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  long long target, fuel;
  int n;
  cin >> target >> fuel >> n;
  vector<pair<long long, long long>> st(n);   // (ตำแหน่ง, น้ำมันที่ปั๊มนี้)
  for (auto &[x, f] : st) cin >> x >> f;
  sort(st.begin(), st.end());

  priority_queue<long long> passed;           // ปั๊มที่ขับผ่านมาแล้วแต่ยังไม่ได้เติม
  long long reach = fuel;                     // ขับไปได้ไกลสุดถึงตรงไหน
  int stops = 0, i = 0;
  while (reach < target) {
    while (i < n && st[i].first <= reach) passed.push(st[i++].second);
    if (passed.empty()) {                     // ไม่มีปั๊มให้ "ย้อนเติม" แล้ว
      cout << -1 << '\n';
      return 0;
    }
    reach += passed.top();                    // เสียดายทีหลัง: เติมจากปั๊มที่ใหญ่ที่สุดที่ผ่านมา
    passed.pop();
    stops++;
  }
  cout << stops << '\n';
}`;

const lineOf = lineFinder(code, 'refuelStops');
const L = (() => {
  const outer = lineOf('while (reach < target) {');
  return {
    read: lineOf('cin >> x >> f'),
    sort: lineOf('sort(st.begin(), st.end());'),
    heap: lineOf('priority_queue<long long> passed;'),
    reach: lineOf('long long reach = fuel;'),
    counters: lineOf('int stops = 0, i = 0;'),
    outer,
    push: lineOf('while (i < n && st[i].first <= reach) passed.push(st[i++].second);', outer),
    empty: lineOf('if (passed.empty()) {', outer),
    fail: lineOf("cout << -1 << '\\n';", outer),
    ret: lineOf('return 0;', outer),
    add: lineOf('reach += passed.top();', outer),
    pop: lineOf('passed.pop();', outer),
    stops: lineOf('stops++;', outer),
    out: lineOf("cout << stops", outer),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter "target fuel n" on the first line.' }] };
  const t0 = tokens(lines[0]);
  const target = t0.length === 3 ? parseIntStrict(t0[0], LIMITS.target) : null;
  const fuel = t0.length === 3 ? parseIntStrict(t0[1], LIMITS.fuel) : null;
  const n = t0.length === 3 ? parseIntStrict(t0[2], LIMITS.n) : null;
  if (target === null || fuel === null || n === null) {
    return {
      ok: false as const,
      errors: [{ line: 1, message: `Must be "target fuel n": target ${LIMITS.target.min} to ${LIMITS.target.max}, fuel ${LIMITS.fuel.min} to ${LIMITS.fuel.max}, n ${LIMITS.n.min} to ${LIMITS.n.max}.` }],
    };
  }
  const errors: ParseError[] = [];
  const stations: [number, number][] = [];
  for (let i = 1; i < lines.length; i++) {
    if (i > n) {
      errors.push({ line: i + 1, message: `Expected ${n} station ${n === 1 ? 'line' : 'lines'}, found more.` });
      break;
    }
    const t = tokens(lines[i]);
    const x = t.length === 2 ? parseIntStrict(t[0], LIMITS.x) : null;
    const f = t.length === 2 ? parseIntStrict(t[1], LIMITS.f) : null;
    if (x === null || f === null) errors.push({ line: i + 1, message: `Each station is "position fuel", position ${LIMITS.x.min} to ${LIMITS.x.max}, fuel ${LIMITS.f.min} to ${LIMITS.f.max}.` });
    else stations.push([x, f]);
  }
  if (lines.length - 1 < n) errors.push({ line: lines.length + 1, message: `Expected ${n} station lines, found ${lines.length - 1}.` });
  return errors.length > 0 ? { ok: false as const, errors: byLine(errors) } : { ok: true as const, value: { target, fuel, stations } };
}

function trace({ target, fuel, stations: input }: RefuelInput): Step<RoadView>[] {
  const n = input.length;
  const st = input.map(([x, f], idx) => ({ x, f, idx })).sort((p, q) => p.x - q.x || p.f - q.f || p.idx - q.idx);
  // Axis: far enough for the target, every station and the farthest reach (the loop adds one station's fuel to a reach below target).
  const axisMax = Math.max(target, ...input.map(([x]) => x), Math.min(fuel + input.reduce((s, [, f]) => s + f, 0), target + Math.max(0, ...input.map(([, f]) => f))));
  const steps: Step<RoadView>[] = [];
  const state: StationState[] = st.map(() => 'ahead');
  const order: typeof st = input.map(([x, f], idx) => ({ x, f, idx }));
  let orderState: StationState[] = order.map(() => 'ahead');
  const heap: number[] = [];
  let reach = fuel;
  let stops = 0;
  let i = 0;
  let stage = 0; // 0 read, 1 sorted, 2 heap made, 3 reach, 4 counters

  const push = (line: number[], narration: string) => {
    const shown = stage >= 1 ? state : orderState;
    steps.push({
      line,
      narration,
      vars: {
        target,
        fuel,
        n,
        st: pairsVar((stage >= 1 ? st : order).map(({ x, f }) => [x, f] as const)),
        ...(stage >= 2 ? { passed: arrayVar([...heap].sort((p, q) => q - p)) } : {}),
        ...(stage >= 3 ? { reach } : {}),
        ...(stage >= 4 ? { stops, i } : {}),
      },
      view: {
        target,
        reach: stage >= 3 ? reach : fuel,
        stops,
        stations: (stage >= 1 ? st : order).map(({ x, f }, k) => ({ x, f, state: shown[k] })),
        axisMax,
      },
    });
  };
  orderState = order.map(() => 'ahead');

  push([L.read], `อ่านปั๊ม ${n} แห่ง เก็บเป็นคู่ (ตำแหน่ง, น้ำมัน) รถต้องไปให้ถึง ${target} เริ่มมีน้ำมันวิ่งได้ ${fuel}`);
  stage = 1;
  push([L.sort], 'sort เรียงปั๊มตามตำแหน่ง จะได้ขับผ่านทีละแห่งจากใกล้ไปไกล');
  stage = 2;
  push([L.heap], 'passed คือ max-heap เก็บน้ำมันของปั๊มที่ขับผ่านมาแล้วแต่ยังไม่ได้เติม ตอนนี้ว่าง');
  stage = 3;
  push([L.reach], `reach = fuel = ${fuel} คือขับไปได้ไกลสุดถึงตำแหน่งนี้`);
  stage = 4;
  push([L.counters], 'stops = 0 (ยังไม่ได้แวะ) i = 0 (ยังไม่ได้ผ่านปั๊มไหน)');

  const heapPop = (): number => {
    heap.sort((p, q) => q - p);
    return heap.shift() as number;
  };
  let failed = false;
  while (reach < target) {
    push([L.outer], `reach = ${reach} < target = ${target} ยังไปไม่ถึง ต้องมีน้ำมันเพิ่ม`);
    while (i < n && st[i].x <= reach) {
      heap.push(st[i].f);
      state[i] = 'current';
      push([L.push], `ปั๊มที่ตำแหน่ง ${st[i].x} <= reach = ${reach} ขับผ่านมาถึง จด ${st[i].f} ใส่ heap (passed.push)`);
      state[i] = 'passed';
      i++;
    }
    if (heap.length === 0) {
      push([L.empty], 'passed ว่าง ไม่มีปั๊มที่ผ่านมาให้ย้อนเติมแล้ว');
      push([L.fail, L.ret], `พิมพ์ -1 ไปไม่ถึงเป้า ${target} แน่นอน`);
      failed = true;
      break;
    }
    const top = heapPop();
    const k = st.findIndex((s, idx) => state[idx] === 'passed' && s.f === top);
    reach += top;
    push([L.add], `เสียดายทีหลัง: เติมจากปั๊มที่ให้มากสุดใน heap คือ ${top} reach = ${reach - top} + ${top} = ${reach}`);
    state[k] = 'used';
    push([L.pop], 'passed.pop() เอาปั๊มนั้นออกจาก heap เพราะเติมไปแล้ว');
    stops++;
    push([L.stops], `stops++ แวะรวม ${stops} ครั้ง`);
  }
  if (!failed) {
    push([L.outer], `reach = ${reach} >= target = ${target} ถึงเป้าแล้ว ออกจากลูป`);
    push([L.out], `ตอบ stops = ${stops}`);
  }
  return steps;
}

const refuelStops: AlgorithmModule<RefuelInput, RoadView> = {
  code,
  inputFormat:
    'Line 1: "target fuel n" (target 1 to 200, starting fuel 1 to 99, n stations 0 to 8). Then n lines "position fuel" (position 1 to 200, fuel 1 to 99): a station at that position adds that much range.',
  options: [],
  examples: [
    { name: 'The lesson example (answer 2)', input: '100 10 4\n10 60\n20 30\n30 30\n60 40' },
    { name: 'Out of reach (answer -1)', input: '50 10 3\n5 10\n30 10\n40 40' },
    { name: 'Already enough fuel', input: '30 40 2\n10 5\n20 5' },
  ],
  parse,
  trace,
  Renderer: RoadRenderer,
};

export default refuelStops;
