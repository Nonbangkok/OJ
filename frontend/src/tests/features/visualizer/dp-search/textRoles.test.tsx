import { render } from '@testing-library/react';
import type { AnyAlgorithmModule } from '../../../../features/visualizer/types';
import coinChange from '../../../../features/visualizer/algorithms/dp-search/coinChange';
import fibMemo from '../../../../features/visualizer/algorithms/dp-search/fibMemo';
import lisQuadratic from '../../../../features/visualizer/algorithms/dp-search/lisQuadratic';
import maxSubarrayDc from '../../../../features/visualizer/algorithms/dp-search/maxSubarrayDc';
import meetInTheMiddle from '../../../../features/visualizer/algorithms/dp-search/meetInTheMiddle';
import minCostStones from '../../../../features/visualizer/algorithms/dp-search/minCostStones';
import noThreeWorkdays from '../../../../features/visualizer/algorithms/dp-search/noThreeWorkdays';
import waterJug from '../../../../features/visualizer/algorithms/dp-search/waterJug';
import { textRoleProblems } from './textRoleProblems';

const MODULES: [string, AnyAlgorithmModule][] = [
  ['coin-change', coinChange],
  ['fib-memo', fibMemo],
  ['lis-quadratic', lisQuadratic],
  ['max-subarray-dc', maxSubarrayDc],
  ['meet-in-the-middle', meetInTheMiddle],
  ['min-cost-stones', minCostStones],
  ['no-three-workdays', noThreeWorkdays],
  ['water-jug-bfs', waterJug],
];

describe('dp-search canvas text roles', () => {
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
