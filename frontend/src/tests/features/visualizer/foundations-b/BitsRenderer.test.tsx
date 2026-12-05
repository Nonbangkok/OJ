import { render, screen } from '@testing-library/react';
import BitsRenderer, { BITS, bitsGeometry, withBitsReserve, type BitsView } from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import { baseFont } from '../textBase';

const view = (over: Partial<BitsView> = {}): BitsView => ({
  width: 4,
  rows: [{ label: 'b', bits: [1, 0, 1, 1], value: '13', highlight: [0] }],
  captions: { label: 'w[i]', cells: ['3', '5', '8', '2'] },
  focus: 2,
  boxes: [
    { label: 'result', value: '3', changed: true },
    { label: 'a', value: '2' },
  ],
  note: 'result = a^(1)',
  ...over,
});

describe('BitsRenderer', () => {
  it('draws the highest bit first and marks the tested bit', () => {
    render(<BitsRenderer view={view()} />);
    const bits = screen.getAllByTestId('bit');
    expect(bits.map((b) => b.getAttribute('data-bit'))).toEqual(['1', '1', '0', '1']);
    expect(bits.map((b) => b.getAttribute('data-pos'))).toEqual(['3', '2', '1', '0']);
    expect(bits[3].getAttribute('data-state')).toBe('focus');
    expect(bits[0].getAttribute('data-state')).toBe('on');
    expect(bits[2].getAttribute('data-state')).toBe('off');
    expect(screen.getByTestId('bits-value').textContent).toBe('= 13');
  });

  it('shows captions, the focus marker, changed boxes and the note', () => {
    render(<BitsRenderer view={view()} />);
    expect(screen.getAllByTestId('bits-caption').map((c) => c.textContent)).toEqual(['2', '8', '5', '3']);
    expect(screen.getByTestId('bits-focus').getAttribute('data-pos')).toBe('2');
    const boxes = screen.getAllByTestId('bits-box');
    expect(boxes.map((b) => b.getAttribute('data-state'))).toEqual(['changed', 'idle']);
    expect(screen.getByTestId('bits-note').textContent).toBe('result = a^(1)');
  });

  it('keeps cells, boxes and text inside the viewBox at the widest input and keeps text at 11px or more', () => {
    const wide = view({
      width: 20,
      rows: [{ label: 'b', bits: Array(20).fill(1), value: '1048575' }],
      boxes: [1, 2, 3, 4].map((k) => ({ label: `box${k}`, value: '1000000000' })),
    });
    const { container } = render(<BitsRenderer view={wide} />);
    const g = bitsGeometry(wide);
    for (const rect of Array.from(container.querySelectorAll('rect'))) {
      const x = Number(rect.getAttribute('x'));
      const y = Number(rect.getAttribute('y'));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + Number(rect.getAttribute('width'))).toBeLessThanOrEqual(g.W);
      expect(y + Number(rect.getAttribute('height'))).toBeLessThanOrEqual(g.H);
    }
    expect(g.cellX(0) + BITS.CELL + 10 + 9 * BITS.FONT * 0.62).toBeLessThanOrEqual(g.W);
    for (const t of Array.from(container.querySelectorAll('text'))) {
      expect(baseFont(t)).toBeGreaterThanOrEqual(11);
      expect(t.hasAttribute('font-size')).toBe(false);
    }
  });

  it('gives every text a role: bits and box values are values, names and indices labels, the note a label under the svg', () => {
    const { container } = render(<BitsRenderer view={view()} />);
    const roles = (sel: string) => Array.from(container.querySelectorAll(sel)).map((el) => el.getAttribute('data-viz-text'));
    expect(new Set(roles('[data-testid="bit"] text'))).toEqual(new Set(['value']));
    expect(new Set(roles('[data-testid="bits-box"] text'))).toEqual(new Set(['label', 'value']));
    expect(screen.getByTestId('bits-value').getAttribute('data-viz-text')).toBe('label');
    const note = screen.getByTestId('bits-note');
    expect(note.closest('svg')).toBeNull();
    expect(note.getAttribute('data-viz-text')).toBe('label');
  });

  it('narrows the label columns with labels that have stopped growing, and reserves the longest note', () => {
    expect(bitsGeometry(view(), 0.6).W).toBeLessThanOrEqual(bitsGeometry(view()).W);
    const steps = withBitsReserve([{ view: view({ note: 'a' }) }, { view: view({ note: 'a longer note' }) }]);
    expect(steps[0].view.reserve?.note).toBe('a longer note');
  });
});
