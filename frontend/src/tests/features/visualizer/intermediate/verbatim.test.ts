import fs from 'fs';
import path from 'path';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';
import activitySelection from '../../../../features/visualizer/algorithms/intermediate/activitySelection';
import deadlineJobs from '../../../../features/visualizer/algorithms/intermediate/deadlineJobs';
import refuelStops from '../../../../features/visualizer/algorithms/intermediate/refuelStops';
import potions from '../../../../features/visualizer/algorithms/intermediate/potions';
import fractionalKnapsack from '../../../../features/visualizer/algorithms/intermediate/fractionalKnapsack';
import mergeSort from '../../../../features/visualizer/algorithms/intermediate/mergeSort';
import primeRing from '../../../../features/visualizer/algorithms/intermediate/primeRing';
import climbStairs from '../../../../features/visualizer/algorithms/intermediate/climbStairs';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from '../cpAuthorPath';

/**
 * The visualization must never disagree with the lesson's code: every code block shown here has to appear, line for line,
 * in the lesson it is copied from (CP-Author checkout next to the repo; skipped when absent). A module that trims a line
 * (for example main) must say so by listing the trimmed lines in TRIMMED below, and the comment above its code.
 */
const LESSONS = path.join(CP_AUTHOR_LESSONS, 'intermediate');
const TRIMMED: Record<string, string[]> = {};

const cases: [string, string, AnyAlgorithmModule][] = [
  ['greedy', '01-greedy/greedy.md', activitySelection],
  ['greedy-deadline-jobs', '01-greedy/greedy.md', deadlineJobs],
  ['greedy-refuel', '01-greedy/greedy.md', refuelStops],
  ['greedy-potions', '01-greedy/greedy.md', potions],
  ['greedy-fractional-knapsack', '01-greedy/greedy.md', fractionalKnapsack],
  ['divide-and-conquer', '02-divide-and-conquer/divide-and-conquer.md', mergeSort],
  ['state-space-search', '03-search/state-space-search.md', primeRing],
  ['dp-basics', '04-dynamic-programming/dp-basics.md', climbStairs],
];

const have = fs.existsSync(LESSONS);
describeWithCpAuthor(have, 'lessons/intermediate')('shown code is verbatim from the lesson', () => {
  it.each(cases)('%s', (slug, file, module) => {
    const lesson = fs.readFileSync(path.join(LESSONS, file), 'utf8').replace(/\r\n/g, '\n');
    const lessonLines = new Set(lesson.split('\n'));
    const trimmed = new Set(TRIMMED[slug] ?? []);
    const missing = module.code.split('\n').filter((line) => line.trim() !== '' && !trimmed.has(line) && !lessonLines.has(line));
    expect(missing).toEqual([]);
    // Stronger: the block as a whole is contiguous in the lesson (unless lines were trimmed on purpose).
    if (trimmed.size === 0) expect(lesson).toContain(module.code);
  });
});
