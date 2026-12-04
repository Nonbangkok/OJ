import fs from 'fs';
import path from 'path';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';
import fenwickTree from '../../../../features/visualizer/algorithms/advanced-trees/fenwickTree';
import fenwickRangeAdd from '../../../../features/visualizer/algorithms/advanced-trees/fenwickRangeAdd';
import fenwickMedian from '../../../../features/visualizer/algorithms/advanced-trees/fenwickMedian';
import segmentTree from '../../../../features/visualizer/algorithms/advanced-trees/segmentTree';
import segmentTreeBottomUp from '../../../../features/visualizer/algorithms/advanced-trees/segmentTreeBottomUp';
import lazyPropagation from '../../../../features/visualizer/algorithms/advanced-trees/lazyPropagation';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from '../cpAuthorPath';

/** A sibling CP-Author checkout (next to the repo); override with CP_AUTHOR_DIR (see cpAuthorPath.ts). */
const lessons = CP_AUTHOR_LESSONS;
const present = fs.existsSync(path.join(lessons, 'advanced'));

/** Lines a module may show that the lesson does not have, each one marked as trimmed in the C++ itself. */
const TRIMMED = /trimmed|ย่อ/;

const cases: [string, string, AnyAlgorithmModule][] = [
  ['fenwick-tree', 'advanced/02-fenwick/fenwick-tree.md', fenwickTree],
  ['fenwick-range-add', 'advanced/02-fenwick/fenwick-tree.md', fenwickRangeAdd],
  ['fenwick-median', 'advanced/02-fenwick/fenwick-tree.md', fenwickMedian],
  ['segment-tree', 'advanced/03-segment-tree/segment-tree.md', segmentTree],
  ['segment-tree-bottom-up', 'advanced/03-segment-tree/segment-tree.md', segmentTreeBottomUp],
  ['lazy-propagation', 'advanced/03-segment-tree/lazy-propagation.md', lazyPropagation],
];

describeWithCpAuthor(present, 'the lessons folder')('shown code is verbatim from the lesson', () => {
  it.each(cases)('%s: every line of code (and of each codeFor variant) is a line of the lesson', (_slug, file, mod) => {
    const lesson = new Set(fs.readFileSync(path.join(lessons, file), 'utf8').split('\n').map((l) => l.replace(/\s+$/, '')));
    const variants = [mod.code, ...(mod.codeFor ? mod.options.flatMap((o) => o.choices.map((c) => mod.codeFor?.({ [o.key]: c.value }) as string)) : [])];
    const missing = variants.flatMap((text) => text.split('\n').filter((l) => !lesson.has(l.replace(/\s+$/, '')) && !TRIMMED.test(l)));
    expect(missing).toEqual([]);
  });

  it('keeps the program contiguous: the first and last code lines of each module are in the lesson in order', () => {
    for (const [, file, mod] of cases) {
      const text = fs.readFileSync(path.join(lessons, file), 'utf8');
      expect(text).toContain(mod.code);
    }
  });
});
