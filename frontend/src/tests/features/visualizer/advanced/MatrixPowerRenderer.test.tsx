import { render, screen } from '@testing-library/react';
import MatrixPowerRenderer, { type MatrixPowerView } from '../../../../features/visualizer/renderers/advanced/MatrixPowerRenderer';
import matrixPower from '../../../../features/visualizer/algorithms/advanced/matrixPower';

const view: MatrixPowerView = {
  mod: 1000000007,
  bits: '1010',
  shifted: 1,
  e: '5',
  matrices: [
    { name: 'result', rows: [[1, 0], [0, 1]], role: 'idle' },
    { name: 'a', rows: [[2, 1], [1, 1]], role: 'written' },
    { name: 'v', rows: [[89], [55]], role: 'read' },
  ],
};

describe('MatrixPowerRenderer', () => {
  it('draws the bits with done / current / pending states from the right', () => {
    render(<MatrixPowerRenderer view={view} />);
    // bits 1010, one dropped: the rightmost is done, the next (value 1) is the one e & 1 reads
    expect(screen.getAllByTestId('matrix-bit').map((el) => el.getAttribute('data-state'))).toEqual(['pending', 'pending', 'current', 'done']);
    expect(screen.getByTestId('matrix-e').textContent).toBe('5');
    expect(screen.getByText('mod 1000000007')).toBeInTheDocument();
  });

  it('marks no current bit once e is 0', () => {
    render(<MatrixPowerRenderer view={{ ...view, shifted: 4, e: '0' }} />);
    expect(screen.getAllByTestId('matrix-bit').map((el) => el.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'done']);
  });

  it('draws each matrix with its cells and exposes the role in data-role and in text', () => {
    render(<MatrixPowerRenderer view={view} />);
    const blocks = screen.getAllByTestId('matrix-block');
    expect(blocks.map((b) => b.getAttribute('data-role'))).toEqual(['idle', 'written', 'read']);
    expect(blocks[1].textContent).toContain('written');
    expect(blocks[2].textContent).toContain('read');
    expect(screen.getAllByTestId('matrix-cell').map((c) => c.textContent)).toEqual(['1', '0', '0', '1', '2', '1', '1', '1', '89', '55']);
  });

  it('draws every step at the input limit: 60 bits, 10-digit cells', () => {
    const steps = matrixPower.trace({ n: '1000000000000000000' });
    const widest = steps.reduce((best, s) => (s.view.matrices.length >= best.view.matrices.length ? s : best), steps[0]);
    expect(widest.view.bits).toHaveLength(60);
    const { container } = render(<matrixPower.Renderer view={widest.view} />);
    expect(screen.getAllByTestId('matrix-bit')).toHaveLength(60);
    const biggest = Math.max(...steps.flatMap((s) => s.view.matrices.flatMap((m) => m.rows.flat())));
    expect(String(biggest).length).toBeLessThanOrEqual(10);
    expect(container.querySelectorAll('[data-testid="matrix-cell"]').length).toBe(widest.view.matrices.reduce((sum, m) => sum + m.rows.flat().length, 0));
  });
});
