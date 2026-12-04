import { render } from '@testing-library/react';
import MonoRenderer, { type MonoView } from '../../../../features/visualizer/renderers/strings/MonoRenderer';
import StringRenderer, { type StringView } from '../../../../features/visualizer/renderers/strings/StringRenderer';
import SweepRenderer, { sweepHeightAt, type SweepView } from '../../../../features/visualizer/renderers/strings/SweepRenderer';
import { motionKeys } from '../dp-search/helpers';

describe('strings motion keys', () => {
  it('keys the mono pointer, cells, stack chips, answers and the window bar', () => {
    const view: MonoView = {
      a: [4, 2, 1],
      current: 2,
      struct: [0, 1],
      structName: 'dq',
      structKind: 'deque',
      popped: [],
      poppedLabel: 'pop_back',
      answers: null,
      window: [1, 2],
      outputs: [],
    };
    const { container } = render(<MonoRenderer view={view} />);
    const keys = motionKeys(container);
    expect(keys).toEqual(expect.arrayContaining(['ptr-i', 'cell-0', 'cell-1', 'cell-2', 'chip-0', 'chip-1', 'window']));
    // A chip is told by the index it holds, so the one that stays keeps its key when the front leaves.
    const shifted = render(<MonoRenderer view={{ ...view, struct: [1] }} />);
    expect(motionKeys(shifted.container)).toContain('chip-1');
  });

  it('keys string cells, pointers, the overlay and the filled rows', () => {
    const view: StringView = {
      chars: ['a', 'b'],
      charStates: ['match', 'plain'],
      pointers: [{ name: 'i', index: 1 }],
      overlay: { label: 'p', chars: ['a'], offset: 1, states: ['match'] },
      rows: [{ name: 'pi', cells: [0, null], current: 0 }],
      table: null,
    };
    const { container } = render(<StringRenderer view={view} />);
    expect(motionKeys(container)).toEqual(['ptr-i', 'char-0', 'char-1', 'overlay-0', 'pi-0', 'pi-1']);
  });

  it('keys sweep bars, the sweep line and events, telling equal events apart by order', () => {
    const view: SweepView = {
      intervals: [{ l: 1, r: 3 }, { l: 1, r: 4 }],
      shown: 2,
      events: [{ x: 1, type: 0 }, { x: 1, type: 0 }, { x: 3, type: 1 }, { x: 4, type: 1 }],
      sorted: true,
      processed: 0,
      sweepX: 1,
      cur: 1,
      best: 1,
      states: ['active', 'active'],
    };
    const { container } = render(<SweepRenderer view={view} />);
    expect(motionKeys(container)).toEqual([
      'bar-0', 'bar-1', 'sweep-line', 'sweep-label', 'event-(1,0)#0', 'event-(1,0)#1', 'event-(3,1)#0', 'event-(4,1)#0',
    ]);
  });

  it('measures the sweep drawing: too narrow a canvas for the svg is rejected, more chips need more rows', () => {
    expect(sweepHeightAt(180, [7, 7], 0, 2, 500)).toBe(Infinity);
    expect(sweepHeightAt(180, Array(20).fill(7), 0, 1, 600)).toBeGreaterThan(sweepHeightAt(180, Array(2).fill(7), 0, 1, 600));
  });
});
