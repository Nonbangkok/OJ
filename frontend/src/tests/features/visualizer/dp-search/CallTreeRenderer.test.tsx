import { render, screen } from '@testing-library/react';
import CallTreeRenderer, { layoutCallTree, NODE_W, type CallTreeView } from '../../../../features/visualizer/renderers/dp-search/CallTreeRenderer';
import { last } from './helpers';
import fibMemo from '../../../../features/visualizer/algorithms/dp-search/fibMemo';
import maxSubarray from '../../../../features/visualizer/algorithms/dp-search/maxSubarrayDc';

const view: CallTreeView = {
  nodes: [
    { id: 0, parent: null, label: 'fib(3)', value: null, state: 'open' },
    { id: 1, parent: 0, label: 'fib(2)', value: '= 1', state: 'current' },
    { id: 2, parent: 0, label: 'fib(1)', value: 'memo 1', state: 'hit' },
    { id: 3, parent: 1, label: 'fib(0)', value: null, state: 'hidden' },
  ],
  strip: { label: 'memo', cells: [{ index: '0', text: '', state: 'empty' }, { index: '1', text: '1', state: 'current' }], dividerBefore: 1 },
  note: null,
};

describe('CallTreeRenderer', () => {
  it('draws called nodes with their state and leaves hidden ones out', () => {
    render(<CallTreeRenderer view={view} />);
    const nodes = screen.getAllByTestId('call-node');
    expect(nodes.map((n) => n.getAttribute('data-state'))).toEqual(['open', 'current', 'hit']);
    expect(screen.getByText('memo 1')).toBeInTheDocument();
    expect(screen.getAllByTestId('strip-cell')).toHaveLength(2);
    expect(screen.getByTestId('strip-divider')).toBeInTheDocument();
  });

  it('centres a parent over its children and gives leaves their own slots', () => {
    const l = layoutCallTree(view.nodes, 0);
    expect(l.x[0]).toBeCloseTo((l.x[1] + l.x[2]) / 2);
    expect(l.x[2] - l.x[3]).toBeGreaterThanOrEqual(NODE_W);
    expect(l.y[1]).toBeGreaterThan(l.y[0]);
  });

  it('keeps every node and strip cell inside the viewBox at the input limits', () => {
    const inside = (v: CallTreeView) => {
      const l = layoutCallTree(v.nodes, v.strip?.cells.length ?? 0);
      const reveal = v.nodes.map((n) => ({ ...n, state: 'done' as const }));
      expect(reveal.length).toBeGreaterThan(0);
      reveal.forEach((n) => {
        expect(l.x[n.id] - NODE_W / 2).toBeGreaterThanOrEqual(0);
        expect(l.x[n.id] + NODE_W / 2).toBeLessThanOrEqual(l.W);
        expect(l.y[n.id] + 40).toBeLessThanOrEqual(l.H);
      });
      if (v.strip) {
        expect(l.stripX).toBeGreaterThanOrEqual(0);
        expect(l.stripX + v.strip.cells.length * 34).toBeLessThanOrEqual(l.W);
        expect(l.stripTop + 28).toBeLessThanOrEqual(l.H);
      }
      return l;
    };
    const fib = fibMemo.parse('10', {});
    const maxSub = maxSubarray.parse(`12\n${Array(12).fill('1').join(' ')}`, {});
    if (!('value' in fib) || !('value' in maxSub)) throw new Error('parse failed');
    const wf = inside(last(fibMemo.trace(fib.value)).view as CallTreeView);
    // About 11px text needs the drawing to be no wider than this, so a phone scrolls at most a little.
    const wm = inside(last(maxSubarray.trace(maxSub.value)).view as CallTreeView);
    expect(wf.W).toBeLessThanOrEqual(900);
    expect(wm.W).toBeLessThanOrEqual(900);
  });
});
