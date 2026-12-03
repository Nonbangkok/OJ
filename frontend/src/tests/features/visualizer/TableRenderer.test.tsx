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

  it('marks the current cell, the cells it reads and chosen rows', () => {
    render(<TableRenderer view={view} />);
    const cells = screen.getAllByTestId('table-cell');
    expect(cells[5].className).toMatch(/current/);
    expect(cells[2].className).toMatch(/read/);
    expect(cells[0].className).toMatch(/read/);
    expect(cells[1].className).not.toMatch(/read|current/);
    const labels = screen.getAllByTestId('table-row-label');
    expect(labels[1].className).toMatch(/chosen/);
    expect(labels[0].className).not.toMatch(/chosen/);
  });
});
