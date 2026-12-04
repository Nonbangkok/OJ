import { render, screen } from '@testing-library/react';
import MonoRenderer, { type MonoView } from '../../../../features/visualizer/renderers/strings/MonoRenderer';

const base: MonoView = {
  a: [4, 2, 1, 3],
  current: 3,
  struct: [0, 1],
  structName: 'st',
  structKind: 'stack',
  popped: [2],
  poppedLabel: 'pop',
  answers: { label: 'nge[i]', values: [null, null, 3, null] },
  window: null,
  outputs: null,
};

describe('MonoRenderer', () => {
  it('draws one cell per value with a state on each', () => {
    render(<MonoRenderer view={base} />);
    const cells = screen.getAllByTestId('mono-cell');
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['kept', 'kept', 'popped', 'current']);
  });

  it('tags the popped cell with a text cue, not just colour', () => {
    render(<MonoRenderer view={base} />);
    expect(screen.getAllByTestId('mono-pop').map((e) => e.textContent)).toEqual(['', '', 'pop', '']);
  });

  it('lists the structure bottom to top and marks the top', () => {
    render(<MonoRenderer view={base} />);
    const chips = screen.getAllByTestId('mono-chip');
    expect(chips.map((c) => c.getAttribute('data-top'))).toEqual(['no', 'yes']);
    expect(screen.getByTestId('mono-struct').textContent).toContain('top');
  });

  it('draws a deque with front/back, the window and the outputs', () => {
    render(<MonoRenderer view={{ ...base, structKind: 'deque', structName: 'dq', answers: null, window: [1, 3], outputs: [5, 4] }} />);
    expect(screen.getByTestId('mono-struct').textContent).toContain('front');
    expect(screen.getByTestId('mono-window').textContent).toContain('[1, 3]');
    expect(screen.getByTestId('mono-outputs').textContent).toContain('54');
  });

  it('draws the largest allowed view (16 values) with every cell and chip', () => {
    const a = Array.from({ length: 16 }, (_, i) => 99 - i);
    render(<MonoRenderer view={{ ...base, a, current: 15, struct: a.map((_, i) => i), popped: [], answers: { label: 'x', values: a.map(() => null) } }} />);
    expect(screen.getAllByTestId('mono-cell')).toHaveLength(16);
    expect(screen.getAllByTestId('mono-chip')).toHaveLength(16);
    expect(screen.getAllByTestId('mono-answer')).toHaveLength(16);
  });

  it('draws further answer rows under the first (L and R)', () => {
    render(<MonoRenderer view={{ ...base, answers: { label: 'L', values: [-1, 0, null, null] }, moreAnswers: [{ label: 'R', values: [null, null, 3, 4] }] }} />);
    expect(screen.getAllByTestId('mono-answer')).toHaveLength(8);
    expect(screen.getByText('R')).toBeTruthy();
  });
});
