import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import MeetRenderer, { type ChipState, type MeetChip, type MeetView } from '../../renderers/dp-search/MeetRenderer';

export interface MeetInput {
  cap: number;
  w: number[];
}

/** Each half has at most 2^5 = 32 sums, so the chips stay readable and the trace stays near 100 steps. */
const LIMITS = { n: { min: 1, max: 10 }, cap: { min: 1, max: 999 }, w: { min: 1, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/03-search/state-space-search.md ("Meet in the middle").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// ทุกผลรวมของ subset ของ v
vector<long long> allSums(const vector<long long> &v) {
  vector<long long> sums = {0};
  for (long long x : v) {
    int size = sums.size();
    for (int i = 0; i < size; i++) sums.push_back(sums[i] + x);
  }
  return sums;
}

int main() {
  int n;
  long long cap;
  cin >> n >> cap;
  vector<long long> w(n);
  for (auto &x : w) cin >> x;
  vector<long long> left(w.begin(), w.begin() + n / 2), right(w.begin() + n / 2, w.end());
  vector<long long> L = allSums(left), R = allSums(right);   // 2^(n/2) ตัวต่อฝั่ง
  sort(R.begin(), R.end());
  long long best = 0;
  for (long long s : L) {
    if (s > cap) continue;
    // ฝั่งขวาที่มากที่สุดที่ยังไม่เกิน cap - s
    auto it = upper_bound(R.begin(), R.end(), cap - s);
    best = max(best, s + *prev(it));   // R มี 0 เสมอ จึงมีตัวที่ใช้ได้อย่างน้อยหนึ่งตัว
  }
  cout << best << '\n';
}`;

const at = lineFinder(code, 'meetInTheMiddle');

const L = (() => {
  const fn = at('vector<long long> allSums(const vector<long long> &v) {');
  const forX = at('for (long long x : v) {', fn);
  const mainFn = at('int main() {');
  const loop = at('for (long long s : L) {', mainFn);
  return {
    sumsDecl: at('vector<long long> sums = {0};', fn),
    forX,
    size: at('int size = sums.size();', forX),
    forI: at('for (int i = 0; i < size; i++) sums.push_back(sums[i] + x);', forX),
    ret: at('return sums;', fn),
    read: at('cin >> n >> cap;', mainFn),
    readW: at('for (auto &x : w) cin >> x;', mainFn),
    split: at('vector<long long> left(w.begin(), w.begin() + n / 2)', mainFn),
    all: at('vector<long long> L = allSums(left), R = allSums(right);', mainFn),
    sort: at('sort(R.begin(), R.end());', mainFn),
    best: at('long long best = 0;', mainFn),
    loop,
    skip: at('if (s > cap) continue;', loop),
    upper: at('auto it = upper_bound(R.begin(), R.end(), cap - s);', loop),
    update: at('best = max(best, s + *prev(it));', loop),
    out: at("cout << best << '\\n';", mainFn),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: 'Enter "n cap" on the first line and the n weights on the second.' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 2 ? parseIntStrict(head[0], LIMITS.n) : null;
  const cap = head.length === 2 ? parseIntStrict(head[1], LIMITS.cap) : null;
  if (head.length !== 2) errors.push({ line: 1, message: 'The first line must be "n cap" (two integers).' });
  else {
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${LIMITS.n.min} and ${LIMITS.n.max}.` });
    if (cap === null) errors.push({ line: 1, message: `cap must be an integer between ${LIMITS.cap.min} and ${LIMITS.cap.max}.` });
  }
  if (lines.length < 2) errors.push({ line: 2, message: 'Expected a second line with the n weights.' });
  if (lines.length > 2) errors.push({ line: 3, message: `Expected 2 lines, found ${lines.length}.` });
  const w: number[] = [];
  if (lines.length >= 2) {
    const t = tokens(lines[1]);
    if (n !== null && t.length !== n) errors.push({ line: 2, message: `Expected ${n} weights, found ${t.length}.` });
    let bad = false;
    for (const tok of t) {
      const v = parseIntStrict(tok, LIMITS.w);
      if (v === null) bad = true;
      else w.push(v);
    }
    if (bad) errors.push({ line: 2, message: `Each weight must be an integer between ${LIMITS.w.min} and ${LIMITS.w.max}.` });
  }
  if (errors.length > 0 || cap === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { cap, w } };
}

const chips = (values: number[], state: (i: number) => ChipState): MeetChip[] => values.map((v, i) => ({ text: String(v), state: state(i) }));

function trace(input: MeetInput): Step<MeetView>[] {
  const { cap, w } = input;
  const n = w.length;
  const leftW = w.slice(0, Math.floor(n / 2));
  const rightW = w.slice(Math.floor(n / 2));
  const steps: Step<MeetView>[] = [];

  // What the drawing shows of each half; null = its allSums call has not started.
  let left: MeetChip[] | null = null;
  let right: MeetChip[] | null = null;
  let rightSorted = false;

  const push = (line: number[], narration: string, vars: Step<MeetView>['vars'], target: number | null, best: number | null, note: string | null) =>
    steps.push({
      line,
      narration,
      vars,
      view: {
        cap,
        left: { name: 'left', weights: leftW, sums: left === null ? null : left.map((c) => ({ ...c })), sorted: false },
        right: { name: 'right', weights: rightW, sums: right === null ? null : right.map((c) => ({ ...c })), sorted: rightSorted },
        target,
        best,
        note,
      },
    });

  push(
    [L.read, L.readW],
    `อ่าน n = ${n} ชิ้น และ cap = ${cap} น้ำหนักแต่ละชิ้นคือ ${w.join(' ')} อยากได้ผลรวมของบางชิ้นที่มากที่สุดแต่ไม่เกิน ${cap}`,
    { n, cap, w: arrayVar(w) },
    null,
    null,
    null,
  );
  push(
    [L.split],
    `แบ่งของเป็นสองกอง กองซ้าย ${n >> 1} ชิ้น {${leftW.join(', ')}} กองขวา ${n - (n >> 1)} ชิ้น {${rightW.join(', ')}} แต่ละกองมีผลรวม subset น้อยกว่ามาก (2^${n >> 1} กับ 2^${n - (n >> 1)} แบบ) แทนที่จะเป็น 2^${n}`,
    { left: arrayVar(leftW), right: arrayVar(rightW) },
    null,
    null,
    null,
  );

  // allSums(v): one step for `sums = {0}`, then one per item (the inner loop doubles the list).
  const build = (v: number[], which: 'left' | 'right') => {
    const sums = [0];
    const set = (state: (i: number) => ChipState) => {
      const c = chips(sums, state);
      if (which === 'left') left = c;
      else right = c;
    };
    set(() => 'idle');
    push(
      [L.all, L.sumsDecl],
      `เรียก allSums(${which}) เริ่มจาก sums = {0} (เลือกไม่เอาอะไรเลยได้ผลรวม 0)${v.length === 0 ? ' กองนี้ไม่มีของ จึงได้แค่ {0}' : ''}`,
      { sums: arrayVar(sums) },
      null,
      null,
      `allSums(${which})`,
    );
    for (const x of v) {
      const size = sums.length;
      for (let i = 0; i < size; i++) sums.push(sums[i] + x);
      set((i) => (i >= size ? 'new' : 'idle'));
      push(
        [L.forX, L.size, L.forI],
        `ใส่ชิ้นน้ำหนัก ${x}: ทุกผลรวมเดิม ${size} ตัว ต่อด้วย +${x} อีกชุด ได้ sums ยาว ${sums.length} (ชิปเส้นประคือตัวที่เพิ่งเพิ่ม)`,
        { x, size, sums: arrayVar(sums) },
        null,
        null,
        `allSums(${which})`,
      );
    }
    return sums;
  };

  const Ls = build(leftW, 'left');
  const Rs = build(rightW, 'right');

  const Rsorted = [...Rs].sort((p, q) => p - q);
  rightSorted = true;
  right = chips(Rsorted, () => 'idle');
  left = chips(Ls, () => 'idle');
  push(
    [L.sort],
    `เรียง R จากน้อยไปมาก เพื่อให้ binary search (upper_bound) หาตัวที่ใหญ่ที่สุดที่ไม่เกิน cap - s ได้`,
    { L: arrayVar(Ls), R: arrayVar(Rsorted) },
    null,
    null,
    'sort R',
  );

  let best = 0;
  push([L.best], 'ตั้ง best = 0 ผลรวมที่ดีที่สุดที่เจอตอนนี้', { best }, null, best, null);

  const upperBound = (target: number): number => {
    let lo = 0;
    let hi = Rsorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (Rsorted[mid] <= target) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  Ls.forEach((s, idx) => {
    const markLeft = (self: ChipState): MeetChip[] =>
      Ls.map((v, i) => ({ text: String(v), state: i === idx ? self : i < idx ? (Ls[i] > cap ? 'skip' : 'done') : 'idle' }));
    if (s > cap) {
      left = markLeft('skip');
      right = chips(Rsorted, () => 'idle');
      push(
        [L.loop, L.skip],
        `s = ${s} มากกว่า cap = ${cap} อยู่แล้ว ใช้ไม่ได้ ข้ามไป (continue)`,
        { s, cap, best },
        null,
        best,
        `s = ${s}`,
      );
      return;
    }
    const target = cap - s;
    const it = upperBound(target);
    const pick = Rsorted[it - 1];
    best = Math.max(best, s + pick);
    left = markLeft('current');
    right = chips(Rsorted, (i) => (i === it - 1 ? 'match' : Rsorted[i] <= target ? 'fit' : 'over'));
    push(
      [L.loop, L.skip, L.upper, L.update],
      `s = ${s}: หาใน R ตัวที่ใหญ่ที่สุดที่ไม่เกิน cap - s = ${target} ได้ ${pick} (R มี 0 เสมอ จึงมีตัวที่ใช้ได้) s + ${pick} = ${s + pick} แล้ว best = ${best}`,
      { s, 'cap - s': target, '*prev(it)': pick, best },
      target,
      best,
      `s = ${s}`,
    );
  });

  left = chips(Ls, (i) => (Ls[i] > cap ? 'skip' : 'done'));
  right = chips(Rsorted, () => 'idle');
  push([L.out], `ไล่ครบทุก s ใน L แล้ว ตอบ best = ${best}`, { answer: best }, null, best, null);
  return steps;
}

const meetInTheMiddle: AlgorithmModule<MeetInput, MeetView> = {
  code,
  inputFormat: 'Line 1: "n cap" (1 to 10 items, cap 1 to 999). Line 2: the n weights, each 1 to 99, exactly as the lesson reads them.',
  options: [],
  examples: [
    { name: 'Lesson sample (cap 10, answer 10)', input: '6 10\n37 1 9 23 15 4' },
    { name: 'Needs both halves (answer 19)', input: '8 20\n7 3 8 2 9 5 6 4' },
    { name: 'Nothing fits except the empty set (answer 0)', input: '3 4\n9 8 7' },
  ],
  parse,
  trace,
  Renderer: MeetRenderer,
};

export default meetInTheMiddle;
