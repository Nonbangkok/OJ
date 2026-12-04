import fs from 'fs';
import path from 'path';
import recursionTree from '../../../../features/visualizer/algorithms/foundations-b/recursionTree';
import permutations from '../../../../features/visualizer/algorithms/foundations-b/permutations';
import binaryExponentiation from '../../../../features/visualizer/algorithms/foundations-b/binaryExponentiation';
import bitmaskSubsets from '../../../../features/visualizer/algorithms/foundations-b/bitmaskSubsets';
import submaskEnumeration from '../../../../features/visualizer/algorithms/foundations-b/submaskEnumeration';
import xorTrick from '../../../../features/visualizer/algorithms/foundations-b/xorTrick';
import setMapPq from '../../../../features/visualizer/algorithms/foundations-b/setMapPq';

/**
 * The code a module shows must be the lesson's code: every non-blank line appears verbatim (ignoring indentation
 * and trailing space) in the lesson file. Lines the module trims or adapts are listed per module, and the list is
 * checked too, so an exception cannot linger once the code is back to verbatim. Skipped when CP-Author is absent.
 */
const LESSONS = path.resolve(process.cwd(), '..', '..', 'CP-Author', 'lessons', 'foundations');
const have = fs.existsSync(LESSONS);
const describeIfLessons = have ? describe : describe.skip;

const norm = (line: string) => line.trim().replace(/\s+$/, '');
const lessonLines = (file: string): Set<string> =>
  new Set(fs.readFileSync(path.join(LESSONS, file), 'utf8').split('\n').map(norm));

const cases: { name: string; file: string; codes: string[]; trimmed: string[] }[] = [
  {
    name: 'recursion',
    file: '03-recursion/recursion.md',
    codes: [recursionTree.code],
    trimmed: ['// main() ถูกตัดออก: ตัว visualizer เป็นคนเรียก factorial(n) / subsets(0) / hanoi(n, 1, 3, 2) ให้'],
  },
  { name: 'permutations', file: '03-recursion/recursion.md', codes: [permutations.code], trimmed: [] },
  { name: 'binary exponentiation', file: '06-math-tools/binary-exponentiation.md', codes: [binaryExponentiation.code], trimmed: [] },
  { name: 'bitmask subsets', file: '06-math-tools/bitmasks.md', codes: [bitmaskSubsets.code], trimmed: [] },
  {
    name: 'submask enumeration',
    file: '06-math-tools/bitmasks.md',
    codes: [submaskEnumeration.code],
    trimmed: ['int mask;  // ในบทเรียนเขียน int mask = 0b1011;  // 11  ที่นี่อ่านจาก input เพื่อให้ลอง mask อื่นได้', 'cin >> mask;'],
  },
  { name: 'xor trick', file: '06-math-tools/bitmasks.md', codes: [xorTrick.code], trimmed: [] },
  {
    name: 'set/map/priority_queue',
    file: '02-stl/set-map-pq.md',
    codes: ['count', 'rooms', 'rope'].map((program) => (setMapPq.codeFor ? setMapPq.codeFor({ program }) : setMapPq.code)),
    trimmed: [],
  },
];

describeIfLessons('shown code is verbatim from the lesson', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const lesson = lessonLines(c.file);
    const missing: string[] = [];
    for (const code of c.codes) {
      for (const raw of code.split('\n')) {
        const line = norm(raw);
        if (line !== '' && !lesson.has(line) && !c.trimmed.includes(line)) missing.push(line);
      }
    }
    expect(missing).toEqual([]);
    // Every allowed exception is really used.
    const used = new Set(c.codes.flatMap((code) => code.split('\n').map(norm)));
    for (const t of c.trimmed) expect(used.has(t)).toBe(true);
  });
});
