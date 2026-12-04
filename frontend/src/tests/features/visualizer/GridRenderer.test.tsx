import { render, screen } from '@testing-library/react';
import GridRenderer, { type GridView } from '../../../features/visualizer/renderers/GridRenderer';

const view: GridView = {
  rows: 2,
  cols: 3,
  walls: [[false, true, false], [false, false, false]],
  dist: [[0, null, 2], [1, 2, null]],
  state: [['visited', 'wall', 'frontier'], ['current', 'open', 'open']],
  probe: [1, 1],
};

describe('GridRenderer', () => {
  it('draws rows x cols cells, walls get the wall class and dist numbers render', () => {
    render(<GridRenderer view={view} />);
    const cells = screen.getAllByTestId('grid-cell');
    expect(cells).toHaveLength(6);
    expect(cells[1].className).toMatch(/wall/);
    expect(cells[0].className).not.toMatch(/wall/);
    expect(cells[0].textContent).toBe('0');
    expect(cells[2].textContent).toBe('2');
    expect(cells[1].textContent).toBe('');
    expect(cells[5].textContent).toBe('');
  });

  it('marks the state classes and the probe', () => {
    render(<GridRenderer view={view} />);
    const cells = screen.getAllByTestId('grid-cell');
    expect(cells[3].className).toMatch(/current/);
    expect(cells[2].className).toMatch(/frontier/);
    expect(cells[0].className).toMatch(/visited/);
    expect(cells[4].className).toMatch(/probe/);
    expect(cells[0].className).not.toMatch(/probe/);
  });
});
