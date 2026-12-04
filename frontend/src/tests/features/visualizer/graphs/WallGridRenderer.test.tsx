import { render, screen } from '@testing-library/react';
import WallGridRenderer, { type WallGridView } from '../../../../features/visualizer/renderers/graphs/WallGridRenderer';

const view: WallGridView = {
  rows: 2,
  cols: 3,
  walls: [[false, true, false], [true, false, false]],
  dist: [[0, 1, null], [null, null, null]],
  state: [['visited', 'current', 'open'], ['open', 'frontier', 'open']],
  probe: [1, 2],
};

describe('WallGridRenderer', () => {
  it('draws every cell; an unreached wall shows # and a reached one shows its cost', () => {
    render(<WallGridRenderer view={view} />);
    const cells = screen.getAllByTestId('wall-cell');
    expect(cells).toHaveLength(6);
    expect(cells.map((c) => c.textContent)).toEqual(['0', '1', '', '#', '', '']);
  });

  it('exposes wall and state through data attributes, not colour alone', () => {
    render(<WallGridRenderer view={view} />);
    const cells = screen.getAllByTestId('wall-cell');
    expect(cells.map((c) => c.getAttribute('data-wall'))).toEqual(['false', 'true', 'false', 'true', 'false', 'false']);
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['visited', 'current', 'open', 'open', 'frontier', 'open']);
    expect(screen.getByRole('img', { name: /2 rows and 3 columns/ })).toBeInTheDocument();
  });
});
