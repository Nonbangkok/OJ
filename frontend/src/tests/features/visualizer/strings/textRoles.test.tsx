import { render } from '@testing-library/react';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';
import coveredLength from '../../../../features/visualizer/algorithms/strings/coveredLength';
import kmp from '../../../../features/visualizer/algorithms/strings/kmp';
import meetingRooms from '../../../../features/visualizer/algorithms/strings/meetingRooms';
import monotonicQueue from '../../../../features/visualizer/algorithms/strings/monotonicQueue';
import monotonicStack from '../../../../features/visualizer/algorithms/strings/monotonicStack';
import nearestSmaller from '../../../../features/visualizer/algorithms/strings/nearestSmaller';
import offlineQueries from '../../../../features/visualizer/algorithms/strings/offlineQueries';
import rollingHash from '../../../../features/visualizer/algorithms/strings/rollingHash';
import sweepLine from '../../../../features/visualizer/algorithms/strings/sweepLine';
import zFunction from '../../../../features/visualizer/algorithms/strings/zFunction';
import { textRoleProblems } from '../dp-search/textRoleProblems';

const MODULES: [string, AnyAlgorithmModule][] = [
  ['covered-length', coveredLength],
  ['kmp', kmp],
  ['meeting-rooms', meetingRooms],
  ['monotonic-queue', monotonicQueue],
  ['monotonic-stack', monotonicStack],
  ['nearest-smaller', nearestSmaller],
  ['sweep-offline-queries', offlineQueries],
  ['rolling-hash', rollingHash],
  ['sweep-line', sweepLine],
  ['z-function', zFunction],
];

describe('strings canvas text roles', () => {
  it.each(MODULES)('%s: every text on every step of the default example has a role and a base size', (_, module) => {
    const example = module.examples[0];
    const defaults = Object.fromEntries(module.options.map((o) => [o.key, o.defaultValue]));
    const parsed = module.parse(example.input, { ...defaults, ...example.options });
    if (!('value' in parsed)) throw new Error('the default example does not parse');
    const { Renderer } = module;
    for (const step of module.trace(parsed.value)) {
      const { container, unmount } = render(<Renderer view={step.view} />);
      expect(textRoleProblems(container)).toEqual([]);
      unmount();
    }
  });
});
