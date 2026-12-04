import { render, screen } from '@testing-library/react';
import TableRenderer, { type TableView } from '../../../features/visualizer/renderers/TableRenderer';

const view: TableView = {
  rowLabels: ['0', '1 (w=2, v=3)'],
  colLabels: ['0', '1', '2'],
  cells: [[0, 0, 0], [0, null, 3]],
  current: [1, 2],
  reads: [[0, 2], [0, 0]],
  chosenRows: [1],
};

describe('TableRenderer', () => {
  it('draws every cell with its value and leaves unfilled cells empty', () => {
    render(<TableRenderer view={view} />);
    const cells = screen.getAllByTestId('table-cell');
    expect(cells).toHaveLength(6);
    expect(cells[2].textContent).toBe('0');
    expect(cells[4].textContent).toBe('');
    expect(cells[5].textContent).toBe('3');
    expect(screen.getByText('1 (w=2, v=3)')).toBeInTheDocument();
  });

  it('exposes each cell state through data-state', () => {
    render(<TableRenderer view={view} />);
    const states = screen.getAllByTestId('table-cell').map((el) => el.getAttribute('data-state'));
    // row 0: (0,0) read, (0,1) filled, (0,2) read; row 1: (1,0) chosen, (1,1) empty, (1,2) current
    expect(states).toEqual(['read', 'filled', 'read', 'chosen', 'empty', 'current']);
  });

  it('marks chosen rows on their label', () => {
    render(<TableRenderer view={view} />);
    const labels = screen.getAllByTestId('table-row-label');
    expect(labels[1].className).toMatch(/chosen/);
    expect(labels[0].className).not.toMatch(/chosen/);
  });
});
