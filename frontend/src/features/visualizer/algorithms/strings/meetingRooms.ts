import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import SweepRenderer, { withSweepReserve, type SweepEvent, type SweepView } from '../../renderers/strings/SweepRenderer';
import { extraLines, parseCount, parseIntervalLines } from './common';

export interface MeetingRoomsInput {
  intervals: { l: number; r: number }[];
}

export const MAX_N = 6;
export const MAX_X = 40;

// Copied verbatim from CP-Author/lessons/intermediate/09-sweep-line/sweep-line.md ("Template: แจกห้องประชุมด้วย sweep + set").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  // (เวลา, ชนิด, รายการ)  ชนิด 0 = จบ, 1 = เริ่ม: ช่วงครึ่งเปิด จบก่อนเริ่มเมื่อเวลาเท่ากัน
  vector<tuple<long long, int, int>> ev;
  for (int i = 0; i < n; i++) {
    long long s, e;
    cin >> s >> e;
    ev.push_back({s, 1, i});
    ev.push_back({e, 0, i});
  }
  sort(ev.begin(), ev.end());

  set<int> freeRooms;     // ห้องที่ว่างอยู่ตอนนี้
  vector<int> room(n);
  int opened = 0;
  for (auto [t, type, id] : ev) {
    if (type == 0) {
      freeRooms.insert(room[id]);           // ประชุมจบ คืนห้อง
    } else if (freeRooms.empty()) {
      room[id] = ++opened;                  // ไม่มีห้องว่าง เปิดห้องใหม่
    } else {
      room[id] = *freeRooms.begin();        // ห้องว่างที่เลขน้อยที่สุด
      freeRooms.erase(freeRooms.begin());
    }
  }
  cout << opened << '\n';
  for (int i = 0; i < n; i++) cout << room[i] << (i + 1 < n ? ' ' : '\n');
}`;

const at = lineFinder(code, 'meetingRooms');
const L = (() => {
  const readLoop = at('for (int i = 0; i < n; i++) {');
  const sweepLoop = at('for (auto [t, type, id] : ev) {');
  return {
    readLoop,
    readSE: at('cin >> s >> e;', readLoop),
    pushStart: at('ev.push_back({s, 1, i});'),
    pushEnd: at('ev.push_back({e, 0, i});'),
    sort: at('sort(ev.begin(), ev.end());'),
    initSet: at('set<int> freeRooms;'),
    initRoom: at('vector<int> room(n);'),
    initOpened: at('int opened = 0;'),
    sweepLoop,
    isEnd: at('if (type == 0) {', sweepLoop),
    insert: at('freeRooms.insert(room[id]);'),
    noFree: at('} else if (freeRooms.empty()) {'),
    open: at('room[id] = ++opened;'),
    otherwise: at('} else {', sweepLoop),
    take: at('room[id] = *freeRooms.begin();'),
    erase: at('freeRooms.erase(freeRooms.begin());'),
    printOpened: at("cout << opened << '\\n';"),
    printRooms: at('cout << room[i]'),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const n = parseCount(lines, 1, 'n (the number of meetings)', 1, MAX_N, errors);
  const intervals = n === null ? [] : parseIntervalLines(lines, 2, n, MAX_X, true, errors);
  if (n !== null) extraLines(lines, 1 + n, errors);
  if (errors.length > 0 || n === null) return { ok: false as const, errors };
  return { ok: true as const, value: { intervals } };
}

interface Ev {
  t: number;
  type: 0 | 1;
  id: number;
}

function trace({ intervals }: MeetingRoomsInput): Step<SweepView>[] {
  const n = intervals.length;
  const steps: Step<SweepView>[] = [];
  let ev: Ev[] = [];
  let shown = 0;
  let sorted = false;
  let processed = -1;
  let sweepX: number | null = null;
  let started = false;
  let opened = 0;
  const free: number[] = [];
  const room: number[] = Array(n).fill(0);
  const states: ('future' | 'active' | 'done')[] = intervals.map(() => 'future');
  const events = (): SweepEvent[] => ev.map((e) => ({ x: e.t, type: e.type === 1 ? 0 : 1, label: `(${e.t},${e.type},${e.id})` }));
  const view = (): SweepView => ({
    intervals, shown, events: events(), sorted, processed, sweepX, cur: 0, best: opened,
    states: [...states],
    counters: [{ label: 'opened', value: opened }],
    labels: room.map((r) => (r === 0 ? null : r)),
    sets: started ? [{ name: 'freeRooms', items: [...free] }] : [],
    setSlots: 1,
  });
  const vars = () => ({
    ...(started ? { opened, room: arrayVar(room) } : {}),
    ...(processed >= 0 ? { t: ev[processed].t, type: ev[processed].type, id: ev[processed].id } : {}),
  });
  const push = (line: number[], narration: string) => steps.push({ line, narration, vars: vars(), view: view() });

  intervals.forEach((p, i) => {
    ev = [...ev, { t: p.l, type: 1, id: i }, { t: p.r, type: 0, id: i }];
    shown = i + 1;
    push([L.readLoop, L.readSE, L.pushStart, L.pushEnd], `อ่านประชุม #${i} ช่วง [${p.l}, ${p.r}) แล้วแตกเป็นเหตุการณ์ (${p.l}, 1, ${i}) = เริ่ม และ (${p.r}, 0, ${i}) = จบ`);
  });
  ev = [...ev].sort((a, b) => a.t - b.t || a.type - b.type || a.id - b.id);
  sorted = true;
  push([L.sort], 'เรียงเหตุการณ์ตามเวลา ถ้าเวลาเท่ากัน ชนิด 0 (จบ) มาก่อนชนิด 1 (เริ่ม) เพราะช่วงครึ่งเปิดคืนห้องก่อนใช้ห้อง');
  started = true;
  push([L.initSet, L.initRoom, L.initOpened], 'freeRooms คือเซตของห้องที่ว่าง ตอนนี้ว่างเปล่า room[i] จะเก็บห้องของประชุม i และ opened = 0 คือจำนวนห้องที่เปิดไปแล้ว');
  ev.forEach((e, k) => {
    processed = k;
    sweepX = e.t;
    if (e.type === 0) {
      free.push(room[e.id]);
      free.sort((a, b) => a - b);
      states[e.id] = 'done';
      push([L.sweepLoop, L.isEnd, L.insert], `เวลา ${e.t}: ประชุม #${e.id} จบ จึงคืนห้อง ${room[e.id]} เข้า freeRooms`);
    } else if (free.length === 0) {
      room[e.id] = ++opened;
      states[e.id] = 'active';
      push([L.sweepLoop, L.noFree, L.open], `เวลา ${e.t}: ประชุม #${e.id} เริ่ม แต่ freeRooms ว่าง จึงเปิดห้องใหม่ room[${e.id}] = ${opened}`);
    } else {
      const r = free[0];
      room[e.id] = r;
      free.shift();
      states[e.id] = 'active';
      push([L.sweepLoop, L.otherwise, L.take, L.erase], `เวลา ${e.t}: ประชุม #${e.id} เริ่ม ใช้ห้องว่างที่เลขน้อยที่สุดใน freeRooms คือห้อง ${r} แล้ว erase ออกจากเซต`);
    }
  });
  push([L.printOpened, L.printRooms], `พิมพ์ opened = ${opened} แล้วตามด้วยห้องของแต่ละประชุม: ${room.join(' ')}`);
  return steps;
}

const meetingRooms: AlgorithmModule<MeetingRoomsInput, SweepView> = {
  code,
  inputFormat: `Line 1: n (1 to ${MAX_N}), the number of meetings. Then n lines "s e" with 0 <= s < e <= ${MAX_X}; a meeting uses [s, e), so a room is free again at time e.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: '5\n0 30\n5 10\n10 20\n15 40\n30 35' },
    { name: 'Back-to-back meetings share a room', input: '4\n0 5\n5 9\n9 14\n14 20' },
    { name: 'Everyone at once', input: '4\n2 10\n2 10\n2 10\n2 10' },
  ],
  parse,
  trace: (input) => withSweepReserve(trace(input)),
  Renderer: SweepRenderer,
};

export default meetingRooms;
