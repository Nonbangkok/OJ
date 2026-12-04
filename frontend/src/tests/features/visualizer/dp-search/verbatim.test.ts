import fs from 'node:fs';
import path from 'node:path';
import fibMemo from '../../../../features/visualizer/algorithms/dp-search/fibMemo';
import minCostStones from '../../../../features/visualizer/algorithms/dp-search/minCostStones';
import lisQuadratic from '../../../../features/visualizer/algorithms/dp-search/lisQuadratic';
import coinChange from '../../../../features/visualizer/algorithms/dp-search/coinChange';
import noThreeWorkdays from '../../../../features/visualizer/algorithms/dp-search/noThreeWorkdays';
import waterJug from '../../../../features/visualizer/algorithms/dp-search/waterJug';
import meetInTheMiddle from '../../../../features/visualizer/algorithms/dp-search/meetInTheMiddle';
import maxSubarrayDc from '../../../../features/visualizer/algorithms/dp-search/maxSubarrayDc';
import type { AlgorithmModule, Options } from '../../../../features/visualizer/types';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from '../cpAuthorPath';

/**
 * The anti-goal of the Visualizer: it never disagrees with the lesson's code. Every line a module shows
 * (and every codeFor variant's line) must appear, character for character, in the CP-Author lesson it
 * came from. Lines a module trimmed on purpose carry the marker below and are the only exceptions.
 * The lesson repo sits next to this one; the test skips when it is absent.
 */
const TRIMMED = '(trimmed';
const LESSONS = path.join(CP_AUTHOR_LESSONS, 'intermediate');
const available = fs.existsSync(LESSONS);

const CASES: [string, AlgorithmModule<any, any>, string, Options[]][] = [
  ['fib-memo', fibMemo, '04-dynamic-programming/dp-basics.md', [{}]],
  ['min-cost-stones', minCostStones, '04-dynamic-programming/dp-basics.md', [{}]],
  ['lis-quadratic', lisQuadratic, '04-dynamic-programming/dp-basics.md', [{}]],
  ['no-three-workdays', noThreeWorkdays, '04-dynamic-programming/dp-basics.md', [{}]],
  ['water-jug-bfs', waterJug, '03-search/state-space-search.md', [{}]],
  ['meet-in-the-middle', meetInTheMiddle, '03-search/state-space-search.md', [{}]],
  ['max-subarray-dc', maxSubarrayDc, '02-divide-and-conquer/divide-and-conquer.md', [{}]],
  ['coin-change', coinChange, '04-dynamic-programming/dp-basics.md', [{ variant: 'combos' }, { variant: 'orders' }, { variant: 'fewest' }]],
];

const rstrip = (s: string) => s.replace(/\s+$/, '');

describeWithCpAuthor(available, 'lessons/intermediate')('shown code is verbatim from the lesson', () => {
  it.each(CASES)('%s', (_name, module, lessonFile, variants) => {
    const lessonText = fs.readFileSync(path.join(LESSONS, lessonFile), 'utf8').split('\n').map(rstrip).join('\n');
    const lesson = new Set(lessonText.split('\n'));
    const shown = [module.code, ...variants.map((o) => (module.codeFor ? module.codeFor(o) : module.code))];
    const missing: string[] = [];
    for (const text of shown) {
      for (const line of text.split('\n')) {
        if (line.trim() === '' || line.includes(TRIMMED)) continue;
        if (!lesson.has(rstrip(line))) missing.push(line);
      }
    }
    expect(missing).toEqual([]);
    // contiguity: each shown text is one unbroken piece of the lesson (unless it carries a trimmed marker)
    for (const text of shown) {
      if (text.includes(TRIMMED)) continue;
      expect(lessonText.includes(text.split('\n').map(rstrip).join('\n'))).toBe(true);
    }
  });
});
