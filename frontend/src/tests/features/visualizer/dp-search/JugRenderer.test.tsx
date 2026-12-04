import { render, screen } from '@testing-library/react';
import JugRenderer, { type JugView } from '../../../../features/visualizer/renderers/dp-search/JugRenderer';
import waterJug from '../../../../features/visualizer/algorithms/dp-search/waterJug';
import { last, parsed } from './helpers';

const small: JugView = {
  A: 1,
  B: 2,
  D: 2,
  dist: [[0, null, 2], [1, 2, null]],
  state: [['done', 'unseen', 'found'], ['queued', 'current', 'unseen']],
  candidates: [{ move: 'fill A', a: 1, b: 0, status: 'new' }, { move: 'fill B', a: 0, b: 2, status: 'seen' }],
  queue: [[1, 0]],
  layers: [[[0, 0]], [[1, 0]]],
  note: 'pop (0,0)',
};

describe('JugRenderer', () => {
  it('draws every (a, b) cell with its distance and state, and marks the goal cells', () => {
    render(<JugRenderer view={small} />);
    const cells = screen.getAllByTestId('jug-cell');
    expect(cells).toHaveLength(6);
    expect(cells.map((c) => c.textContent)).toEqual(['0', '', '2', '1', '2', '']);
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['done', 'unseen', 'found', 'queued', 'current', 'unseen']);
    // D = 2: column b = 2 is a goal, and so is row a = 2 (absent here)
    expect(cells.map((c) => c.getAttribute('data-goal'))).toEqual(['false', 'false', 'true', 'false', 'false', 'true']);
  });

  it('lists the moves, the queue and one row per layer', () => {
    render(<JugRenderer view={small} />);
    expect(screen.getAllByTestId('jug-move').map((m) => m.getAttribute('data-state'))).toEqual(['new', 'seen']);
    expect(screen.getByTestId('jug-queue').textContent).toContain('(1,0)');
    expect(screen.getByTestId('jug-layers').querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('says so when the queue is empty and hides the moves outside an expansion', () => {
    render(<JugRenderer view={{ ...small, queue: [], candidates: null }} />);
    expect(screen.getByTestId('jug-queue').textContent).toContain('empty');
    expect(screen.queryByTestId('jug-moves')).toBeNull();
  });

  it('draws the largest allowed input (8 x 8 states) with a full layer table', () => {
    const input = parsed(waterJug, '7 7 14');
    const final = last(waterJug.trace(input)).view as JugView;
    render(<JugRenderer view={final} />);
    expect(screen.getAllByTestId('jug-cell')).toHaveLength(64);
    // every state is reachable layer by layer, so the layer table never needs more rows than states
    expect(final.layers.flat().length).toBeLessThanOrEqual(64);
    expect(final.layers.length).toBeLessThanOrEqual(64);
  });
});
