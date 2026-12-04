import { render, screen } from '@testing-library/react';
import DpTableRenderer, { type DpTableView } from '../../../../features/visualizer/renderers/dp-search/DpTableRenderer';

const view: DpTableView = {
  corner: 'i',
  colLabels: ['0', '1', '2'],
  rows: [
    { label: 'c[i]', kind: 'input', cells: [{ text: '1', state: 'filled' }, { text: '100', state: 'filled' }, { text: '1', state: 'filled' }] },
    { label: 'dp[i]', kind: 'dp', cells: [{ text: '1', state: 'read' }, { text: '101', state: 'read' }, { text: '', state: 'current' }] },
  ],
  note: 'i = 2',
};

describe('DpTableRenderer', () => {
  it('draws every cell and exposes its state', () => {
    render(<DpTableRenderer view={view} />);
    const cells = screen.getAllByTestId('dp-cell');
    expect(cells).toHaveLength(6);
    expect(cells.map((c) => c.getAttribute('data-state'))).toEqual(['filled', 'filled', 'filled', 'read', 'read', 'current']);
    expect(cells[5].textContent).toBe('');
    expect(screen.getByTestId('dp-note').textContent).toBe('i = 2');
  });

  it('omits the note when there is none', () => {
    render(<DpTableRenderer view={{ ...view, note: null }} />);
    expect(screen.queryByTestId('dp-note')).toBeNull();
  });
});
