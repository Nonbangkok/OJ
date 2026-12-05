import { render } from '@testing-library/react';
import CallTreeRenderer, { type CallTreeView } from '../../../../features/visualizer/renderers/dp-search/CallTreeRenderer';
import DpTableRenderer, { type DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';
import JugRenderer, { type JugView } from '../../../../features/visualizer/renderers/dp-search/JugRenderer';
import MeetRenderer, { meetHeightAt, type MeetView } from '../../../../features/visualizer/renderers/dp-search/MeetRenderer';
import { motionKeys } from './helpers';

describe('dp-search motion keys', () => {
  it('keys dp table cells by position and pulses a cell when it is written or becomes current', () => {
    const view: DpTableView = {
      corner: 'i',
      colLabels: ['0', '1'],
      rows: [{ label: 'dp', kind: 'dp', cells: [{ text: '1', state: 'filled' }, { text: '', state: 'current' }] }],
      note: null,
    };
    const { container } = render(<DpTableRenderer view={view} />);
    expect(motionKeys(container)).toEqual(['cell-0-0', 'cell-0-1']);
    expect(Array.from(container.querySelectorAll('[data-motion-key]')).map((e) => e.getAttribute('data-motion-value'))).toEqual(['1', '*']);
  });

  it('keys call nodes, edges, strip cells and the divider, and leaves hidden nodes out', () => {
    const view: CallTreeView = {
      nodes: [
        { id: 0, parent: null, label: 'fib(2)', value: null, state: 'open' },
        { id: 1, parent: 0, label: 'fib(1)', value: '= 1', state: 'done' },
        { id: 2, parent: 0, label: 'fib(0)', value: null, state: 'hidden' },
      ],
      strip: { label: 'memo', cells: [{ index: '0', text: '', state: 'empty' }, { index: '1', text: '1', state: 'filled' }], dividerBefore: 1 },
      note: null,
    };
    const { container } = render(<CallTreeRenderer view={view} />);
    expect(motionKeys(container).sort()).toEqual(['call-0', 'call-1', 'divider', 'edge-1', 'strip-0', 'strip-1']);
    expect(container.querySelector('svg')?.getAttribute('data-fit-scale')).not.toBeNull();
  });

  it('keys jug states by (a, b) and queue chips by their state', () => {
    const view: JugView = {
      A: 1,
      B: 1,
      D: 1,
      dist: [[0, 1], [1, null]],
      state: [['done', 'queued'], ['queued', 'unseen']],
      candidates: null,
      queue: [[0, 1], [1, 0]],
      layers: [[[0, 0]], [[0, 1], [1, 0]]],
      note: null,
    };
    const { container } = render(<JugRenderer view={view} />);
    expect(motionKeys(container)).toEqual(['state-0-0', 'state-0-1', 'state-1-0', 'state-1-1', 'queue-0-1', 'queue-1-0']);
  });

  it('keys subset sums by value in each half, telling equal sums apart by order', () => {
    const half = (name: string, texts: string[]) => ({
      name,
      weights: [3, 3],
      sums: texts.map((text) => ({ text, state: 'idle' as const })),
      sorted: false,
    });
    const view: MeetView = { cap: 10, left: half('left', ['0', '3', '3', '6']), right: half('right', ['0', '3', '3', '6']), target: null, best: null, note: null };
    const { container } = render(<MeetRenderer view={view} />);
    // The same key may appear in both halves: each half is its own scope, so a sum never collides with the other half's.
    const keys = motionKeys(container);
    expect(keys).toHaveLength(8);
    expect(keys.slice(0, 4)).toEqual(['sum-0#0', 'sum-3#0', 'sum-3#1', 'sum-6#0']);
  });

  it('works out the Meet drawing height from how the chips wrap', () => {
    const halves = [{ count: 16, chars: 2 }, { count: 16, chars: 2 }];
    const wide = meetHeightAt(halves, 1, 1, 1200);
    const narrow = meetHeightAt(halves, 1, 1, 300);
    expect(narrow).toBeGreaterThan(wide);
    expect(meetHeightAt(halves, 1.5, 1.5, 1200)).toBeGreaterThan(wide);
    // Longer sums make wider chips, which wrap sooner.
    expect(meetHeightAt([{ count: 16, chars: 4 }, { count: 16, chars: 4 }], 1, 1, 300)).toBeGreaterThan(narrow);
  });
});
