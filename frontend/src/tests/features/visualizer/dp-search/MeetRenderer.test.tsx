import { render, screen } from '@testing-library/react';
import MeetRenderer, { type MeetView } from '../../../../features/visualizer/renderers/dp-search/MeetRenderer';
import meet from '../../../../features/visualizer/algorithms/dp-search/meetInTheMiddle';
import { last, parsed } from './helpers';

const view: MeetView = {
  cap: 10,
  left: { name: 'left', weights: [1, 9], sums: [{ text: '0', state: 'done' }, { text: '9', state: 'current' }], sorted: false },
  right: { name: 'right', weights: [4], sums: [{ text: '0', state: 'match' }, { text: '4', state: 'over' }], sorted: true },
  target: 1,
  best: 9,
  note: 's = 9',
};

describe('MeetRenderer', () => {
  it('draws both halves with chip states, the target and best', () => {
    render(<MeetRenderer view={view} />);
    expect(screen.getAllByTestId('meet-chip').map((c) => c.getAttribute('data-state'))).toEqual(['done', 'current', 'match', 'over']);
    expect(screen.getByTestId('meet-target').textContent).toBe('1');
    expect(screen.getByTestId('meet-best').textContent).toBe('9');
    expect(screen.getByTestId('meet-right').textContent).toContain('sorted');
  });

  it('shows dashes while idle and says a half is not built yet', () => {
    render(<MeetRenderer view={{ ...view, target: null, best: null, note: null, left: { ...view.left, sums: null } }} />);
    expect(screen.getByTestId('meet-target').textContent).toBe('-');
    expect(screen.getByTestId('meet-left').textContent).toContain('not built yet');
    expect(screen.queryByTestId('meet-note')).toBeNull();
  });

  it('draws the largest allowed input: 32 chips per half', () => {
    const final = last(meet.trace(parsed(meet, `10 999\n${Array(10).fill('99').join(' ')}`))).view as MeetView;
    render(<MeetRenderer view={final} />);
    expect(screen.getAllByTestId('meet-chip')).toHaveLength(64);
  });
});
