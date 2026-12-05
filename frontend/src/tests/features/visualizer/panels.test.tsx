import { fireEvent, render, screen } from '@testing-library/react';
import { CodePanel } from '../../../features/visualizer/panels/CodePanel';
import { InputDialog } from '../../../features/visualizer/panels/InputDialog';
import { Narration } from '../../../features/visualizer/panels/Narration';
import { PlayerBar } from '../../../features/visualizer/panels/PlayerBar';
import { VariablesPanel } from '../../../features/visualizer/panels/VariablesPanel';
import type { Player } from '../../../features/visualizer/usePlayer';
import type { AnyAlgorithmModule } from '../../../features/visualizer/types';
import { arrayVar, dequeVar, matrixVar, pairsVar, queueVar, stackVar } from '../../../features/visualizer/varShapes';
import { VISUALIZER } from '../../../config/constants';

const makePlayer = (over: Partial<Player> = {}): Player => ({
  index: 2, playing: false, speed: 1, navigation: 'jump', setIndex: jest.fn(), next: jest.fn(), prev: jest.fn(),
  first: jest.fn(), last: jest.fn(), toggle: jest.fn(), pause: jest.fn(), setSpeed: jest.fn(), ...over,
});

describe('CodePanel', () => {
  it('marks exactly the active lines', () => {
    const { container } = render(<CodePanel code={'int a;\nint b;\nint c;\nint d;\nint e;'} lines={[3, 4]} />);
    const active = container.querySelectorAll('[aria-current="true"]');
    expect(active).toHaveLength(2);
    expect(active[0].textContent).toContain('int c;');
    expect(active[1].textContent).toContain('int d;');
    expect(container.querySelectorAll('[data-line]')).toHaveLength(5);
  });

  describe('scrolling to the lit lines', () => {
    const LINE = 20;
    const BOX = 100;
    const code = Array.from({ length: 30 }, (_, i) => `int v${i + 1};`).join('\n');
    let rectSpy: jest.SpyInstance;
    let heightSpy: jest.SpyInstance;
    let scrollIntoView: jest.Mock;
    let scrollTo: jest.SpyInstance;

    beforeEach(() => {
      // Lines are LINE px tall from the top of the box's content; the box shows BOX px.
      rectSpy = jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const line = Number(this.getAttribute('data-line'));
        const box = this.closest('[role="region"]') as HTMLElement | null;
        const shift = box ? box.scrollTop : 0;
        const top = line ? (line - 1) * LINE - shift : 0;
        return { top, bottom: line ? top + LINE : BOX, left: 0, right: 0, width: 0, height: line ? LINE : BOX, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
      });
      heightSpy = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
        return this.getAttribute('role') === 'region' ? BOX : 0;
      });
      scrollIntoView = jest.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      scrollTo = jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    });

    afterEach(() => {
      rectSpy.mockRestore();
      heightSpy.mockRestore();
      scrollTo.mockRestore();
    });

    it('scrolls only its own box, centring the lit block', () => {
      const { rerender } = render(<CodePanel code={code} lines={[10, 11]} />);
      const box = screen.getByRole('region', { name: 'Code' });
      // Lines 10-11 span 180..220, centre 200; the box is 100 tall.
      expect(box.scrollTop).toBe(150);
      rerender(<CodePanel code={code} lines={[3]} />);
      // Line 3 spans 40..60, centre 50: scrolled back to the top.
      expect(box.scrollTop).toBe(0);
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(scrollTo).not.toHaveBeenCalled();
    });

    it('centres the last lit line when the lit block is taller than the box', () => {
      render(<CodePanel code={code} lines={[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} />);
      // Line 12 spans 220..240, centre 230.
      expect(screen.getByRole('region', { name: 'Code' }).scrollTop).toBe(180);
    });
  });
});

describe('VariablesPanel', () => {
  const block = (container: HTMLElement, name: string) => container.querySelector(`[data-var="${name}"]`) as HTMLElement;

  it('draws scalars as chips: null as a dash, Infinity as ∞, booleans as words', () => {
    const { container } = render(<VariablesPanel vars={{ mid: null, inf: Infinity, s: '∞', ok: true, n: 7 }} />);
    expect(block(container, 'mid').querySelector('dd')?.textContent).toBe('-');
    expect(block(container, 'inf').querySelector('dd')?.textContent).toBe('∞');
    expect(block(container, 's').querySelector('dd')?.textContent).toBe('∞');
    expect(block(container, 'ok').querySelector('dd')?.textContent).toBe('true');
    expect(block(container, 'n').querySelector('dd')?.textContent).toBe('7');
  });

  it('draws a plain array as indexed cells and cuts long ones at VAR_ARRAY_PREVIEW with "+k more"', () => {
    const cap = VISUALIZER.VAR_ARRAY_PREVIEW;
    const arr = Array.from({ length: cap + 4 }, (_, i) => i * 10);
    const { container } = render(<VariablesPanel vars={{ dist: arr }} />);
    const el = block(container, 'dist');
    const drawn = [...el.querySelectorAll('[aria-hidden="true"] > div')].map((slot) => slot.textContent);
    expect(drawn).toHaveLength(cap + 1);
    expect(drawn[0]).toBe('00'); // value 0 over index 0
    expect(drawn[cap]).toBe('+4 more');
    // Screen readers get the whole value as text.
    expect(el.querySelector('dd')?.textContent).toContain(`[${arr.join(', ')}]`);
  });

  it('tints highlighted cells and puts marks above their index, past the end on a ghost slot', () => {
    const { container } = render(<VariablesPanel vars={{ a: arrayVar([1, 3, 5], { highlight: [1], marks: { lo: 0, mid: 1, hi: 3 } }) }} />);
    const slots = [...block(container, 'a').querySelectorAll('[aria-hidden="true"] > div')];
    expect(slots.map((s) => s.children[0].textContent)).toEqual(['lo', 'mid', '', 'hi']);
    expect(slots.map((s) => s.children[1].getAttribute('data-highlight'))).toEqual([null, 'true', null, null]);
    expect(slots[3].children[1]).toHaveAttribute('data-variant', 'ghost');
    expect(slots.map((s) => s.children[2].textContent)).toEqual(['0', '1', '2', '3']);
    expect(block(container, 'a').querySelector('dd')?.textContent).toContain('lo = 0, mid = 1, hi = 3');
  });

  it('labels the front of a queue, the top of a stack and both ends of a deque; pairs read "(a, b)"', () => {
    const { container } = render(
      <VariablesPanel
        vars={{
          q: queueVar(['(0,0)', '(0,1)']),
          st: stackVar([1, 2, 3]),
          dq: dequeVar([4, 5]),
          pq: pairsVar([[0, 1], [5, 2]]),
          none: queueVar([]),
        }}
      />,
    );
    const marks = (name: string) => [...block(container, name).querySelectorAll('[aria-hidden="true"] > div')].map((s) => s.children[0].textContent);
    expect(marks('q')).toEqual(['front', '']);
    expect(marks('st')).toEqual(['', '', 'top']);
    expect(marks('dq')).toEqual(['front', 'back']);
    expect([...block(container, 'pq').querySelectorAll('[aria-hidden="true"] > div')].map((s) => s.textContent)).toEqual(['(0, 1)', '(5, 2)']);
    expect(block(container, 'none').textContent).toContain('empty');
  });

  it('keeps a long stack\'s top in view and cuts from the bottom', () => {
    const cap = VISUALIZER.VAR_ARRAY_PREVIEW;
    const items = Array.from({ length: cap + 2 }, (_, i) => i);
    const { container } = render(<VariablesPanel vars={{ st: stackVar(items) }} />);
    const slots = [...block(container, 'st').querySelectorAll('[aria-hidden="true"] > div')].map((s) => s.textContent);
    expect(slots[0]).toBe('+2 more');
    expect(slots[slots.length - 1]).toBe(`top${cap + 1}`);
  });

  it('draws a matrix as a grid with row and column indexes', () => {
    const { container } = render(<VariablesPanel vars={{ dp: matrixVar([[0, 1], [2, null]], [[1, 0]]) }} />);
    const grid = block(container, 'dp');
    const lit = [...grid.querySelectorAll('[data-highlight="true"]')].map((c) => c.textContent);
    expect(lit).toEqual(['2']);
    expect(grid.querySelector('dd')?.textContent).toContain('[0, 1], [2, -]');
  });

  it('marks what changed since the previous step, by name and by cell, and says so to screen readers', () => {
    const prev = { lo: 0, hi: 5, dist: arrayVar([0, 4, '∞']), q: queueVar(['a', 'b']), pq: pairsVar([[1, 2], [4, 3]]) };
    const vars = { lo: 3, hi: 5, dist: arrayVar([0, 2, '∞']), q: queueVar(['b', 'c']), pq: pairsVar([[2, 3], [4, 3]]), u: 1 };
    const { container } = render(<VariablesPanel vars={vars} prev={prev} />);
    expect(block(container, 'lo')).toHaveAttribute('data-changed', 'true');
    expect(block(container, 'lo').textContent).toContain('(changed)');
    expect(block(container, 'hi')).not.toHaveAttribute('data-changed');
    // A name the previous step did not have is new, so it is marked too.
    expect(block(container, 'u')).toHaveAttribute('data-changed', 'true');
    const changedCells = (name: string) => [...block(container, name).querySelectorAll('[aria-hidden="true"] [data-changed="true"]')].map((c) => c.textContent);
    expect(changedCells('dist')).toEqual(['2']);
    // The queue popped "a" and pushed "c": only the pushed item is new.
    expect(changedCells('q')).toEqual(['c']);
    expect(changedCells('pq')).toEqual(['(2, 3)']);
    expect(block(container, 'q').textContent).toContain('(changed)');
  });

  it('marks nothing on the first step', () => {
    const { container } = render(<VariablesPanel vars={{ lo: 0, dist: [1, 2] }} />);
    expect(container.querySelectorAll('[data-changed]')).toHaveLength(0);
  });

  it('lists chips before drawings, whatever order the step reports them in', () => {
    const { container } = render(<VariablesPanel vars={{ q: queueVar([1]), reached: 0, farthest: 0 }} />);
    expect([...container.querySelectorAll('[data-var]')].map((el) => el.getAttribute('data-var'))).toEqual(['reached', 'farthest', 'q']);
  });
});

describe('Narration', () => {
  it('shows the step counter and text in a live region', () => {
    render(<Narration index={0} total={7} text="เริ่มต้น" playing={false} />);
    expect(screen.getByText('Step 1/7')).toBeTruthy();
    expect(screen.getByText('เริ่มต้น')).toBeTruthy();
    expect(document.querySelector('[aria-live="polite"]')).toBeTruthy();
  });

  it('lays the longest narrations out invisibly in the same cell, as generated content only (no duplicate text)', () => {
    const { container } = render(<Narration index={0} total={7} text="สั้น" playing={false} sizers={['ยาวมาก ยาวมาก ยาวมาก', 'สั้น']} />);
    const sizers = Array.from(container.querySelectorAll('[data-text]'));
    expect(sizers.map((s) => s.getAttribute('data-text'))).toEqual(['ยาวมาก ยาวมาก ยาวมาก', 'สั้น']);
    expect(sizers.every((s) => s.textContent === '' && s.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(screen.getAllByText('สั้น')).toHaveLength(1);
  });

  it('stops announcing while playing, so autoplay does not flood a screen reader', () => {
    const { container, rerender } = render(<Narration index={0} total={7} text="a" playing />);
    expect(container.firstElementChild).toHaveAttribute('aria-live', 'off');
    rerender(<Narration index={0} total={7} text="a" playing={false} />);
    expect(container.firstElementChild).toHaveAttribute('aria-live', 'polite');
  });
});

describe('PlayerBar', () => {
  it('wires the transport buttons', () => {
    const player = makePlayer();
    render(<PlayerBar player={player} total={10} />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(player.next).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(player.prev).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'First' }));
    expect(player.first).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Last' }));
    expect(player.last).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(player.toggle).toHaveBeenCalled();
  });

  it('marks only the transport controls and the scrubber for the Space shortcut', () => {
    render(<PlayerBar player={makePlayer()} total={10} />);
    for (const name of ['First', 'Previous', 'Play', 'Next', 'Last']) {
      expect(screen.getByRole('button', { name }).closest('[data-viz-transport]')).not.toBeNull();
    }
    expect(screen.getByLabelText('Step').closest('[data-viz-transport]')).not.toBeNull();
    expect(screen.getByRole('button', { name: '2×' }).closest('[data-viz-transport]')).toBeNull();
  });

  it('tells assistive tech the 1-based step on the scrubber', () => {
    render(<PlayerBar player={makePlayer({ index: 2 })} total={10} />);
    const scrubber = screen.getByRole('slider', { name: 'Step' });
    expect(scrubber).toHaveAttribute('aria-valuetext', 'Step 3 of 10');
  });

  it('disables First/Previous on the first step and Next/Last on the last', () => {
    const state = () => ['First', 'Previous', 'Next', 'Last'].map((name) => (screen.getByRole('button', { name }) as HTMLButtonElement).disabled);
    const { rerender } = render(<PlayerBar player={makePlayer({ index: 0 })} total={10} />);
    expect(state()).toEqual([true, true, false, false]);
    rerender(<PlayerBar player={makePlayer({ index: 4 })} total={10} />);
    expect(state()).toEqual([false, false, false, false]);
    rerender(<PlayerBar player={makePlayer({ index: 9 })} total={10} />);
    expect(state()).toEqual([false, false, true, true]);
    rerender(<PlayerBar player={makePlayer({ index: 0 })} total={1} />);
    expect(state()).toEqual([true, true, true, true]);
  });

  it.each([
    ['Next', 8, 9],
    ['Last', 8, 9],
    ['Previous', 1, 0],
    ['First', 1, 0],
  ])('hands focus to Play when the focused %s button is disabled at the end it moves to', (name, from, to) => {
    const { rerender } = render(<PlayerBar player={makePlayer({ index: from })} total={10} />);
    screen.getByRole('button', { name }).focus();
    rerender(<PlayerBar player={makePlayer({ index: to })} total={10} />);
    expect(screen.getByRole('button', { name: 'Play' })).toHaveFocus();
  });

  it('leaves focus alone when the focused button stays enabled, or another control has it', () => {
    const { rerender } = render(<PlayerBar player={makePlayer({ index: 3 })} total={10} />);
    screen.getByRole('button', { name: 'Next' }).focus();
    rerender(<PlayerBar player={makePlayer({ index: 4 })} total={10} />);
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    screen.getByRole('slider', { name: 'Step' }).focus();
    rerender(<PlayerBar player={makePlayer({ index: 9 })} total={10} />);
    expect(screen.getByRole('slider', { name: 'Step' })).toHaveFocus();
  });

  it('flips Play to Pause while playing, scrubs and sets speed', () => {
    const player = makePlayer({ playing: true });
    render(<PlayerBar player={player} total={10} />);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Step'), { target: { value: '5' } });
    expect(player.setIndex).toHaveBeenCalledWith(5);
    fireEvent.click(screen.getByRole('button', { name: '2×' }));
    expect(player.setSpeed).toHaveBeenCalledWith(2);
    expect(screen.getByRole('button', { name: '0.5×' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '4×' })).toBeTruthy();
  });
});

describe('InputDialog', () => {
  const makeModule = (parse: AnyAlgorithmModule['parse']): AnyAlgorithmModule => ({
    code: '', inputFormat: 'n then n numbers', examples: [],
    options: [{ key: 'mode', label: 'Mode', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], defaultValue: 'a' }],
    parse, trace: () => [], Renderer: () => null,
  });
  const setup = (parse: AnyAlgorithmModule['parse'], text = 'x') => {
    const onApply = jest.fn();
    render(<InputDialog open module={makeModule(parse)} text={text} options={{ mode: 'a' }} onApply={onApply} onClose={jest.fn()} />);
    return onApply;
  };

  it('lists errors and does not apply', () => {
    const onApply = setup(() => ({ ok: false, errors: [{ line: 2, message: 'bad number' }, { line: 0, message: 'empty' }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Line 2: bad number')).toBeTruthy();
    expect(screen.getByText('empty')).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText('n then n numbers')).toBeTruthy();
  });

  it('fix button replaces the text', () => {
    setup(() => ({ ok: false, errors: [{ line: 1, message: 'm' }], fix: { label: 'Use 3 numbers', text: '3\n1 2 3' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use 3 numbers' }));
    expect((screen.getByLabelText('Input') as HTMLTextAreaElement).value).toBe('3\n1 2 3');
  });

  it('applies valid input with chosen options', () => {
    const onApply = setup(() => ({ ok: true, value: 1 }), '1\n5');
    fireEvent.change(screen.getByLabelText('Mode'), { target: { value: 'b' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith('1\n5', { mode: 'b' });
  });
});
