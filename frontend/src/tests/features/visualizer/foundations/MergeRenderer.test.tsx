import fs from 'fs';
import path from 'path';
import { render, screen, within } from '@testing-library/react';
import MergeRenderer from '../../../../features/visualizer/renderers/foundations/MergeRenderer';
import merge from '../../../../features/visualizer/algorithms/foundations/twoPointersMerge';

describe('MergeRenderer', () => {
  it('draws A with i, B with j and the output row, with the output growing', () => {
    const steps = merge.trace({ A: [1, 4], B: [2, 3] });
    const mid = steps.find((s) => s.view.out.values.length === 2) as (typeof steps)[number];
    render(<merge.Renderer view={mid.view} />);
    expect(within(screen.getByTestId('merge-row-A')).getByTestId('pointer-i')).toBeTruthy();
    expect(within(screen.getByTestId('merge-row-B')).getByTestId('pointer-j')).toBeTruthy();
    expect(within(screen.getByTestId('merge-row-out')).getAllByTestId('cell')).toHaveLength(2);
    expect(screen.getByTestId('merge-readout').textContent).not.toBe('');
  });

  it('shows the pointer on a ghost cell once a side is used up', () => {
    const last = merge.trace({ A: [1], B: [2, 3] }).filter((s) => s.view.a.pointers.some((p) => p.index >= 1)).pop();
    render(<MergeRenderer view={(last as NonNullable<typeof last>).view} />);
    expect(within(screen.getByTestId('merge-row-A')).getByTestId('ghost-cell')).toBeTruthy();
  });

  it('fits 6 + 6 values: twelve output cells, six plus a ghost per input row', () => {
    const six = [1, 2, 3, 4, 5, 6];
    const last = merge.trace({ A: six, B: six }).pop() as ReturnType<typeof merge.trace>[number];
    render(<MergeRenderer view={last.view} />);
    expect(within(screen.getByTestId('merge-row-out')).getAllByTestId('cell')).toHaveLength(12);
  });

  it('reserves pointer room in rows A and B from the first step, so the layout does not jump', () => {
    const css = fs.readFileSync(path.join(__dirname, '../../../../features/visualizer/renderers/foundations/PointerRowRenderer.module.css'), 'utf8');
    expect(css).not.toMatch(/:empty/);
    render(<merge.Renderer view={merge.trace({ A: [1], B: [2] })[0].view} />);
    expect(within(screen.getByTestId('merge-row-A')).queryByTestId('pointer-i')).toBeNull();
    expect(screen.getByTestId('merge-row-out').querySelector('[role="img"]')?.className).toMatch(/noPointers/);
  });
});
