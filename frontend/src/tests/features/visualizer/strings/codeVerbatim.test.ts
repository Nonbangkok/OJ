import fs from 'fs';
import path from 'path';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';
import monotonicStack from '../../../../features/visualizer/algorithms/strings/monotonicStack';
import monotonicQueue from '../../../../features/visualizer/algorithms/strings/monotonicQueue';
import sweepLine from '../../../../features/visualizer/algorithms/strings/sweepLine';
import kmp from '../../../../features/visualizer/algorithms/strings/kmp';
import zFunction from '../../../../features/visualizer/algorithms/strings/zFunction';
import rollingHash from '../../../../features/visualizer/algorithms/strings/rollingHash';
import nearestSmaller from '../../../../features/visualizer/algorithms/strings/nearestSmaller';
import coveredLength from '../../../../features/visualizer/algorithms/strings/coveredLength';
import meetingRooms from '../../../../features/visualizer/algorithms/strings/meetingRooms';
import offlineQueries from '../../../../features/visualizer/algorithms/strings/offlineQueries';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from '../cpAuthorPath';

/**
 * The displayed C++ must be what the lesson shows, byte for byte. Every non-blank line of each module's
 * `code` (and of each `codeFor` variant) has to occur as a whole line in the lesson file. Skipped when
 * the CP-Author checkout is absent, like the backend suites that read it.
 */
const lessons = path.join(CP_AUTHOR_LESSONS, 'intermediate');
const lessonFile = (dir: string, name: string) => path.join(lessons, dir, `${name}.md`);

const cases: Array<[string, AnyAlgorithmModule, string]> = [
  ['monotonicStack', monotonicStack, lessonFile('08-monotonic', 'monotonic-stack-queue')],
  ['monotonicQueue', monotonicQueue, lessonFile('08-monotonic', 'monotonic-stack-queue')],
  ['nearestSmaller', nearestSmaller, lessonFile('08-monotonic', 'monotonic-stack-queue')],
  ['sweepLine', sweepLine, lessonFile('09-sweep-line', 'sweep-line')],
  ['coveredLength', coveredLength, lessonFile('09-sweep-line', 'sweep-line')],
  ['meetingRooms', meetingRooms, lessonFile('09-sweep-line', 'sweep-line')],
  ['offlineQueries', offlineQueries, lessonFile('09-sweep-line', 'sweep-line')],
  ['kmp', kmp, lessonFile('10-strings', 'string-algorithms')],
  ['zFunction', zFunction, lessonFile('10-strings', 'string-algorithms')],
  ['rollingHash', rollingHash, lessonFile('10-strings', 'string-algorithms')],
];

const available = fs.existsSync(lessons);
const maybe = describeWithCpAuthor(available, 'lessons/intermediate');

maybe('displayed code is verbatim from the lesson', () => {
  it.each(cases)('%s', (_name, mod, file) => {
    const lessonLines = new Set(fs.readFileSync(file, 'utf8').split('\n').map((l) => l.replace(/\s+$/, '')));
    const variants = [mod.code, ...mod.options.flatMap((o) => o.choices.map((c) => mod.codeFor?.({ [o.key]: c.value }) ?? mod.code))];
    const missing = variants.flatMap((code) =>
      code.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim() !== '' && !lessonLines.has(l)),
    );
    expect([...new Set(missing)]).toEqual([]);
  });
});
