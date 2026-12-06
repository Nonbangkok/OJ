import { render, screen } from '@testing-library/react';
import MatrixPowerRenderer, { matrixPowerFit, type MatrixPowerView } from '../../../../features/visualizer/renderers/advanced/MatrixPowerRenderer';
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

describe('matrixPowerFit', () => {
  const reserve = { digits: 10, cols: [2, 2, 1], rows: 2 };
  const desk = (width: number, height: number) => ({ width, height, phone: false, scale: 1 });

  it('is one scale for the whole trace: it depends on the canvas and the reserve, never on a step', () => {
    expect(matrixPowerFit(desk(1004, 400), 4, reserve)).toBe(matrixPowerFit(desk(1004, 400), 4, reserve));
    expect(matrixPowerFit({ width: 0, height: 0, phone: false, scale: 1 }, 4, reserve)).toBe(1);
  });

  it('grows with a roomy canvas but never past 28px text, and shrinks to the 11px floor, then scrolls', () => {
    const roomy = matrixPowerFit(desk(1400, 1000), 4, reserve);
    expect(roomy).toBeGreaterThan(1);
    expect(14 * roomy).toBeLessThanOrEqual(28);
    expect(matrixPowerFit(desk(200, 200), 60, reserve)).toBeCloseTo(11 / 12, 2);
  });

  it('sizes for the height too: a short canvas gets a smaller drawing than a tall one of the same width', () => {
    expect(matrixPowerFit(desk(500, 330), 4, reserve)).toBeLessThan(matrixPowerFit(desk(500, 900), 4, reserve));
  });

  it('on a phone only the width binds and the cap is 1.25', () => {
    const s = matrixPowerFit({ width: 358, height: 100, phone: true, scale: 1 }, 60, reserve);
    expect(s).toBeLessThanOrEqual(1.25);
    expect(s).toBeGreaterThanOrEqual(11 / 12 - 1e-9);
  });

  it('the trace tells the renderer what to reserve, and every step carries the same reserve', () => {
    const steps = matrixPower.trace({ n: '1000000000000000000' });
    const first = steps[0].view.reserve;
    expect(first).toEqual({ digits: 9, cols: [2, 2, 1], rows: 2 });
    for (const s of steps) expect(s.view.reserve).toBe(first);
  });

  it('keys bits and cells once each and the role words by matrix', () => {
    const { container } = render(<MatrixPowerRenderer view={view} />);
    const keys = Array.from(container.querySelectorAll('[data-motion-key]')).map((el) => el.getAttribute('data-motion-key'));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(['bit-0', 'cell-a-0-1', 'role-a', 'role-v']));
  });
});
