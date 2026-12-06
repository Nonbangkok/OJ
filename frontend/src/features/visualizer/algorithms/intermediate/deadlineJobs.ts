import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import JobsRenderer, { type JobsView } from '../../renderers/intermediate/JobsRenderer';
import { pairsVar } from '../../varShapes';

export interface DeadlineJobsInput {
  /** [duration t, deadline d] in input order. */
  jobs: [number, number][];
}

const LIMITS = { n: { min: 1, max: 10 }, t: { min: 1, max: 20 }, d: { min: 1, max: 99 } };

// Copied verbatim from CP-Author/lessons/intermediate/01-greedy/greedy.md ("สายให้น้อยที่สุด: กำหนดส่งเร็วทำก่อน").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n;
  cin >> n;
  vector<pair<long long, long long>> job(n);  // (deadline, duration)
  for (auto &[d, t] : job) cin >> t >> d;
  sort(job.begin(), job.end());               // กำหนดส่งเร็วสุดทำก่อน

  long long time = 0, worst = LLONG_MIN;
  for (auto &[d, t] : job) {
    time += t;                                // งานนี้เสร็จตอน time
    worst = max(worst, time - d);             // สายไปกี่หน่วย (ติดลบ = ทัน)
  }
  cout << worst << '\n';
}`;

const lineOf = lineFinder(code, 'deadlineJobs');
const L = (() => {
  const loop = lineOf('for (auto &[d, t] : job) {');
  return {
    read: lineOf('cin >> t >> d'),
    sort: lineOf('sort(job.begin(), job.end());'),
    init: lineOf('long long time = 0, worst = LLONG_MIN;'),
    loop,
    time: lineOf('time += t;', loop),
    worst: lineOf('worst = max(worst, time - d);', loop),
    out: lineOf('cout << worst'),
  };
})();

const letter = (i: number): string => String.fromCharCode(65 + i);

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  if (lines.length === 0) return { ok: false as const, errors: [{ line: 0, message: `Enter the number of jobs on the first line, ${LIMITS.n.min} to ${LIMITS.n.max}.` }] };
  const t0 = tokens(lines[0]);
  const n = t0.length === 1 ? parseIntStrict(t0[0], LIMITS.n) : null;
  if (n === null) return { ok: false as const, errors: [{ line: 1, message: `Must be the number of jobs, an integer from ${LIMITS.n.min} to ${LIMITS.n.max}.` }] };
  const jobs: [number, number][] = [];
  for (let i = 1; i < lines.length; i++) {
    if (i > n) {
      errors.push({ line: i + 1, message: `Expected ${n} job ${n === 1 ? 'line' : 'lines'}, found more.` });
      break;
    }
    const t = tokens(lines[i]);
    const dur = t.length === 2 ? parseIntStrict(t[0], LIMITS.t) : null;
    const dl = t.length === 2 ? parseIntStrict(t[1], LIMITS.d) : null;
    if (dur === null || dl === null) {
      errors.push({ line: i + 1, message: `Each job is "duration deadline": duration ${LIMITS.t.min} to ${LIMITS.t.max}, deadline ${LIMITS.d.min} to ${LIMITS.d.max}.` });
    } else jobs.push([dur, dl]);
  }
  if (lines.length - 1 < n) errors.push({ line: lines.length + 1, message: `Expected ${n} job lines, found ${lines.length - 1}.` });
  return errors.length > 0 ? { ok: false as const, errors: byLine(errors) } : { ok: true as const, value: { jobs } };
}

function trace({ jobs: input }: DeadlineJobsInput): Step<JobsView>[] {
  const labelled = input.map(([t, d], idx) => ({ label: letter(idx), t, d, idx }));
  const sorted = [...labelled].sort((p, q) => p.d - q.d || p.t - q.t || p.idx - q.idx);
  const axisMax = Math.max(10, input.reduce((s, [t]) => s + t, 0), ...input.map(([, d]) => d));
  const steps: Step<JobsView>[] = [];
  let order = labelled;
  const run = new Map<string, { start: number; finish: number; state: 'current' | 'done' }>();
  let inited = false;
  let time = 0;
  let worst: number | null = null;
  const view = (): JobsView => ({
    jobs: order.map(({ label, t, d }) => {
      const r = run.get(label);
      return { label, t, d, start: r?.start ?? null, finish: r?.finish ?? null, state: r?.state ?? 'pending' };
    }),
    worst,
    axisMax,
  });
  const push = (line: number[], narration: string, cur?: { t: number; d: number }) =>
    steps.push({
      line,
      narration,
      vars: {
        n: input.length,
        job: pairsVar(order.map(({ d, t }) => [d, t] as const)),
        ...(inited ? { time, worst: worst === null ? -Infinity : worst } : {}),
        ...(cur ? { d: cur.d, t: cur.t } : {}),
      },
      view: view(),
    });

  push([L.read], `อ่านงาน ${input.length} งาน เก็บเป็นคู่ (deadline, duration) ตามลำดับที่ใส่มา (เราตั้งชื่อ A, B, ... ให้ดูง่าย)`);
  order = sorted;
  push([L.sort], 'sort เรียงตาม deadline เพราะ d อยู่ตัวแรกของคู่ กำหนดส่งเร็วสุดทำก่อน (earliest deadline first)');
  inited = true;
  push([L.init], 'time = 0 ทำงานต่อกันตั้งแต่เวลา 0 worst = LLONG_MIN (-∞) ยังไม่มีงานไหนให้วัดความสาย');
  for (const j of sorted) {
    const start = time;
    time += j.t;
    run.set(j.label, { start, finish: time, state: 'current' });
    push([L.loop, L.time], `ทำงาน ${j.label}: time += t เลื่อนจาก ${start} เป็น ${start} + ${j.t} = ${time} งานนี้เสร็จตอน ${time}`, j);
    const late = time - j.d;
    worst = worst === null ? late : Math.max(worst, late);
    push(
      [L.worst],
      `${j.label} กำหนดส่ง d = ${j.d}: time - d = ${time} - ${j.d} = ${late} ${late > 0 ? `สายไป ${late} หน่วย` : 'ทัน (ติดลบหรือศูนย์ = ไม่สาย)'} worst = ${worst}`,
      j,
    );
    run.set(j.label, { start, finish: time, state: 'done' });
  }
  push([L.out], `ไล่ครบทุกงาน ตอบ worst = ${worst}`);
  return steps;
}

const deadlineJobs: AlgorithmModule<DeadlineJobsInput, JobsView> = {
  code,
  inputFormat: 'Line 1: n, the number of jobs (1 to 10). Then n lines "duration deadline" (duration 1 to 20, deadline 1 to 99). Jobs run back to back from time 0.',
  options: [],
  examples: [
    { name: 'The lesson example (answer 1)', input: '4\n3 6\n2 8\n1 9\n4 9' },
    { name: 'Everyone is on time', input: '3\n2 10\n3 20\n1 30' },
    { name: 'Out-of-order deadlines', input: '5\n4 5\n1 3\n3 12\n2 4\n5 10' },
  ],
  parse,
  trace,
  Renderer: JobsRenderer,
};

export default deadlineJobs;
