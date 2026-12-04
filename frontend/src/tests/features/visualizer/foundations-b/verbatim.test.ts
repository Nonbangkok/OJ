import fs from 'fs';
import path from 'path';
import recursionTree from '../../../../features/visualizer/algorithms/foundations-b/recursionTree';
import permutations from '../../../../features/visualizer/algorithms/foundations-b/permutations';
import binaryExponentiation from '../../../../features/visualizer/algorithms/foundations-b/binaryExponentiation';
import bitmaskSubsets from '../../../../features/visualizer/algorithms/foundations-b/bitmaskSubsets';
import submaskEnumeration from '../../../../features/visualizer/algorithms/foundations-b/submaskEnumeration';
import xorTrick from '../../../../features/visualizer/algorithms/foundations-b/xorTrick';
import setMapPq from '../../../../features/visualizer/algorithms/foundations-b/setMapPq';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from '../cpAuthorPath';

/**
 * The code a module shows must be the lesson's code: the whole text, with trailing whitespace trimmed per line, is one
 * contiguous piece of a fenced cpp block in the lesson file (so a deleted or reordered line fails, and filler such as
 * `}` cannot hide it). Two modules adapt their code on purpose; for those the code is cut into runs at the listed
 * lines and each run must be contiguous in a block. Skipped when CP-Author is absent.
 */
const LESSONS = path.join(CP_AUTHOR_LESSONS, 'foundations');
const have = fs.existsSync(LESSONS);
const describeIfLessons = describeWithCpAuthor(have, 'lessons/foundations');

const trimEnd = (text: string) => text.split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');

const cppBlocks = (file: string): string[] => {
  const blocks: string[] = [];
  const lines = fs.readFileSync(path.join(LESSONS, file), 'utf8').split('\n');
  let cur: string[] | null = null;
  for (const line of lines) {
    if (cur === null && /^```cpp\s*$/.test(line)) cur = [];
    else if (cur !== null && /^```\s*$/.test(line)) { blocks.push(trimEnd(cur.join('\n'))); cur = null; }
    else if (cur !== null) cur.push(line);
  }
  return blocks;
};

interface Spec {
  /** Lines (trimmed) that are adapted on purpose: removed from the code, and each side is checked alone. */
  exceptions?: string[];
  /** Lines (trimmed) that start a new run, for code assembled from several lesson blocks. */
  runStarts?: string[];
}

/** The pieces of `code` that must each be contiguous in a lesson block. */
export function runsOf(code: string, spec: Spec = {}): string[] {
  const runs: string[][] = [[]];
  for (const raw of trimEnd(code).split('\n')) {
    const t = raw.trim();
    if (spec.exceptions?.includes(t)) runs.push([]);
    else {
      if (spec.runStarts?.includes(t)) runs.push([]);
      runs[runs.length - 1].push(raw);
    }
  }
  return runs.map((r) => r.join('\n').replace(/^\n+|\n+$/g, '')).filter((r) => r !== '');
}

/** Runs that are not one contiguous piece of any block. */
export function missingRuns(code: string, blocks: string[], spec: Spec = {}): string[] {
  return runsOf(code, spec).filter((run) => !blocks.some((b) => b.includes(run)));
}

const cases: { name: string; file: string; codes: string[]; spec: Spec }[] = [
  {
    name: 'recursion',
    file: '03-recursion/recursion.md',
    codes: [recursionTree.code],
    spec: {
      exceptions: ['// main() ถูกตัดออก: ตัว visualizer เป็นคนเรียก factorial(n) / subsets(0) / hanoi(n, 1, 3, 2) ให้'],
      runStarts: ['long long factorial(int n) {', 'int n;', '// ย้ายจาน 1..n จากเสา from ไปเสา to โดยมีเสา via ไว้พัก'],
    },
  },
  { name: 'permutations', file: '03-recursion/recursion.md', codes: [permutations.code], spec: {} },
  { name: 'binary exponentiation', file: '06-math-tools/binary-exponentiation.md', codes: [binaryExponentiation.code], spec: {} },
  { name: 'bitmask subsets', file: '06-math-tools/bitmasks.md', codes: [bitmaskSubsets.code], spec: {} },
  {
    name: 'submask enumeration',
    file: '06-math-tools/bitmasks.md',
    codes: [submaskEnumeration.code],
    spec: { exceptions: ['int mask;  // ในบทเรียนเขียน int mask = 0b1011;  // 11  ที่นี่อ่านจาก input เพื่อให้ลอง mask อื่นได้', 'cin >> mask;'] },
  },
  { name: 'xor trick', file: '06-math-tools/bitmasks.md', codes: [xorTrick.code], spec: {} },
  {
    name: 'set/map/priority_queue',
    file: '02-stl/set-map-pq.md',
    codes: ['count', 'rooms', 'rope'].map((program) => (setMapPq.codeFor ? setMapPq.codeFor({ program }) : setMapPq.code)),
    spec: {},
  },
];

describeIfLessons('shown code is verbatim from the lesson', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const blocks = cppBlocks(c.file);
    expect(blocks.length).toBeGreaterThan(0);
    for (const code of c.codes) expect(missingRuns(code, blocks, c.spec)).toEqual([]);
    // Every allowed exception is really used.
    const used = new Set(c.codes.flatMap((code) => code.split('\n').map((l) => l.trim())));
    for (const t of c.spec.exceptions ?? []) expect(used.has(t)).toBe(true);
  });

  it('fails when a line is deleted, a line is reordered, or only filler remains', () => {
    const blocks = cppBlocks('06-math-tools/binary-exponentiation.md');
    const lines = binaryExponentiation.code.split('\n');
    expect(missingRuns(binaryExponentiation.code, blocks)).toEqual([]);
    const at = lines.findIndex((l) => l.includes('b >>= 1;'));
    const deleted = [...lines.slice(0, at), ...lines.slice(at + 1)].join('\n');
    expect(missingRuns(deleted, blocks)).not.toEqual([]);
    const swapped = [...lines];
    [swapped[at - 1], swapped[at]] = [swapped[at], swapped[at - 1]];
    expect(missingRuns(swapped.join('\n'), blocks)).not.toEqual([]);
    // The adapted-line exception does not let other lines go missing.
    const sub = submaskEnumeration.code.split('\n').filter((l) => !l.includes('if (s == 0) break;')).join('\n');
    expect(missingRuns(sub, cppBlocks('06-math-tools/bitmasks.md'), cases[4].spec)).not.toEqual([]);
  });
});
