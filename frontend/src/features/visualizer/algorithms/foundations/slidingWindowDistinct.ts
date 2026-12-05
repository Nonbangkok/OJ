import type { AlgorithmModule, Options, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { arrayVar } from '../../varShapes';
import { splitLines } from '../../parseUtil';
import DistinctRenderer, { type DistinctView } from '../../renderers/foundations/DistinctRenderer';
import { withPointerRowReserve } from '../../renderers/foundations/PointerRowRenderer';
import { parseArrayProblem } from './shared';

export interface DistinctInput {
  a: number[];
  k: number;
}

const LIMITS = { n: { min: 1, max: 12 }, value: { min: -9, max: 99 }, k: { min: 1, max: 12 } };

// Copied from CP-Author/lessons/foundations/05-techniques/sliding-window.md ("Template: จำนวนค่าที่ไม่ซ้ำในทุกหน้าต่างยาว K").
// Nothing changed. The compression (sort + unique + erase, then lower_bound) is drawn as two steps, not stepped through
// element by element: the lesson treats it as the known STL idiom from the Containers & Sorting lesson.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, k;
  cin >> n >> k;
  vector<int> a(n);
  for (int &v : a) cin >> v;

  // ย่อค่า: ค่าใด ๆ -> 0 .. M-1 โดยยังเท่ากัน/ต่างกันเหมือนเดิม
  vector<int> vals(a);
  sort(vals.begin(), vals.end());
  vals.erase(unique(vals.begin(), vals.end()), vals.end());
  for (int &v : a) v = lower_bound(vals.begin(), vals.end(), v) - vals.begin();

  vector<int> cnt(vals.size(), 0);
  int distinct = 0;
  auto add = [&](int v) { if (cnt[v]++ == 0) distinct++; };
  auto remove = [&](int v) { if (--cnt[v] == 0) distinct--; };

  for (int i = 0; i < n; i++) {
    add(a[i]);
    if (i >= k) remove(a[i - k]);        // ให้หน้าต่างยาว k พอดี
    if (i >= k - 1) cout << distinct << ' ';
  }
  cout << '\n';
}`;

const lineOf = lineFinder(code, 'slidingWindowDistinct');
const L = (() => {
  const loop = lineOf('for (int i = 0; i < n; i++) {');
  return {
    copy: lineOf('vector<int> vals(a);'),
    sort: lineOf('sort(vals.begin(), vals.end());'),
    erase: lineOf('vals.erase(unique(vals.begin(), vals.end()), vals.end());'),
    rank: lineOf('for (int &v : a) v = lower_bound('),
    cnt: lineOf('vector<int> cnt(vals.size(), 0);'),
    distinct0: lineOf('int distinct = 0;'),
    addFn: lineOf('auto add = [&](int v)'),
    removeFn: lineOf('auto remove = [&](int v)'),
    loop,
    add: lineOf('add(a[i]);', loop),
    remove: lineOf('if (i >= k) remove(a[i - k]);', loop),
    print: lineOf('if (i >= k - 1) cout << distinct', loop),
    newline: lineOf("cout << '\\n';", loop),
  };
})();

function parse(text: string, _options: Options) {
  const r = parseArrayProblem(splitLines(text), {
    head: 'n K',
    extras: [{ name: 'K', ...LIMITS.k }],
    n: LIMITS.n,
    value: LIMITS.value,
    sorted: false,
    refine: (n, [k]) => (k > n ? `K = ${k} is longer than the array (n = ${n}).` : null),
  });
  if ('errors' in r) return r;
  return { ok: true as const, value: { a: r.a, k: r.extras[0] } };
}

function trace({ a: original, k }: DistinctInput): Step<DistinctView>[] {
  const n = original.length;
  const steps: Step<DistinctView>[] = [];
  const vals = [...new Set(original)].sort((p, q) => p - q);
  let a = [...original];
  let shownVals: number[] = [];
  let counts: number[] = [];
  let distinct: number | null = null;
  let touched: number | null = null;
  let i: number | null = null;
  const printed: number[] = [];

  const view = (readout: string, extra: { window?: [number, number] | null; highlight?: number[]; badges?: { index: number; text: string }[] } = {}): DistinctView => ({
    values: [...a],
    pointers: i === null || i >= n ? [] : [{ name: 'i', index: i }],
    window: extra.window ?? null,
    dimmed: [],
    highlight: extra.highlight ?? [],
    result: [],
    badges: extra.badges ?? [],
    readout,
    vals: [...shownVals],
    counts: [...counts],
    touched,
    distinct: distinct ?? 0,
    printed: [...printed],
  });
  const push = (line: number[], narration: string, v: DistinctView) =>
    steps.push({
      line,
      narration,
      vars: {
        n,
        k,
        a: arrayVar(a, { highlight: v.highlight, marks: { i } }),
        vals: shownVals.length === 0 ? null : arrayVar(shownVals),
        cnt: counts.length === 0 ? null : arrayVar(counts, { highlight: touched === null ? [] : [touched] }),
        distinct,
        i,
      },
      view: v,
    });

  shownVals = vals;
  push(
    [L.copy, L.sort, L.erase],
    `ค่ามีขนาดใหญ่สร้าง cnt ตรง ๆ ไม่ได้ จึงย่อค่า (coordinate compression) ก่อน: copy เป็น vals, sort, แล้ว erase(unique(...)) ได้ค่าที่ต่างกันเรียงแล้ว = [${vals.join(', ')}] (${vals.length} ค่า)`,
    view('vals = distinct values, sorted'),
  );
  a = original.map((v) => vals.indexOf(v));
  push(
    [L.rank],
    `แทนแต่ละค่าด้วยลำดับของมันใน vals ด้วย lower_bound ได้ ${a.join(' ')} (0 ถึง ${vals.length - 1}) ยังเท่ากัน/ต่างกันเหมือนเดิม`,
    view('a[i] = rank of a[i] in vals'),
  );
  counts = vals.map(() => 0);
  distinct = 0;
  push([L.cnt, L.distinct0], 'cnt[v] = จำนวนครั้งที่ค่า v อยู่ในหน้าต่าง เริ่มเป็น 0 ทั้งหมด และ distinct = 0 คือจำนวนค่าที่ cnt[v] > 0', view('cnt = all zero, distinct = 0'));

  for (let q = 0; q < n; q++) {
    i = q;
    touched = null;
    const lo = Math.max(0, q - k + 1);
    const v = a[q];
    const fresh = counts[v] === 0;
    counts[v]++;
    if (fresh) distinct++;
    touched = v;
    push(
      [L.loop, L.add, L.addFn],
      fresh
        ? `i = ${q} add(${v}): cnt[${v}] เป็น 0 ก่อนเติม แปลว่าเป็นค่าใหม่ distinct++ เป็น ${distinct}`
        : `i = ${q} add(${v}): cnt[${v}] ไม่ใช่ 0 อยู่แล้ว มีค่านี้ในหน้าต่างแล้ว distinct ยังเป็น ${distinct} (cnt[${v}] = ${counts[v]})`,
      view(`add(${v}): cnt[${v}] = ${counts[v]}, distinct = ${distinct}`, { window: [q >= k ? q - k : 0, q], highlight: [q], badges: [{ index: q, text: '+' }] }),
    );
    if (q >= k) {
      const out = a[q - k];
      counts[out]--;
      const gone = counts[out] === 0;
      if (gone) distinct--;
      touched = out;
      push(
        [L.remove, L.removeFn],
        gone
          ? `remove(${out}): cnt[${out}] กลายเป็น 0 หลังเอาออก ค่านี้หายไปจากหน้าต่างแล้ว distinct-- เป็น ${distinct}`
          : `remove(${out}): cnt[${out}] ยังเหลือ ${counts[out]} ค่านี้ยังอยู่ในหน้าต่าง distinct ยังเป็น ${distinct}`,
        view(`remove(${out}): cnt[${out}] = ${counts[out]}, distinct = ${distinct}`, { window: [lo, q], highlight: [q - k], badges: [{ index: q - k, text: '−' }] }),
      );
    }
    if (q >= k - 1) {
      printed.push(distinct);
      push([L.print], `i = ${q} >= k - 1 หน้าต่าง [${lo}, ${q}] ครบ ${k} ตัวแล้ว พิมพ์ distinct = ${distinct}`, view(`print ${distinct}`, { window: [lo, q] }));
    }
  }
  i = null;
  touched = null;
  push([L.loop, L.newline], `ครบทุกตัวแล้ว พิมพ์ขึ้นบรรทัดใหม่ ผลที่พิมพ์: ${printed.join(' ')}`, view(`output: ${printed.join(' ')}`));
  return steps;
}

const slidingWindowDistinct: AlgorithmModule<DistinctInput, DistinctView> = {
  code,
  inputFormat: 'Line 1: n and K (n from 1 to 12, K from 1 to n). Line 2: the n array values, each from -9 to 99.',
  options: [],
  examples: [
    { name: "The lesson's example", input: '7 4\n1 2 1 3 4 2 3' },
    { name: 'Large values, repeats', input: '10 3\n90 5 90 5 77 77 77 5 90 41' },
    { name: 'K = 1', input: '5 1\n4 4 4 2 2' },
  ],
  parse,
  trace: (input) => withPointerRowReserve(trace(input)),
  Renderer: DistinctRenderer,
};

export default slidingWindowDistinct;
