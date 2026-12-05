import { render } from '@testing-library/react';
import { VISUALIZER } from '../../../config/constants';
import {
  canvasScale,
  commonShift,
  fitScale,
  layerResized,
  motionDuration,
  MotionLayer,
  planMotion,
  shouldAnimate,
  textScaleBounds,
  type CanvasSize,
} from '../../../features/visualizer/motion';
import { anchoredShift, type MotionBox } from '../../../features/visualizer/motion/motionLogic';
import { useEffect, useRef } from 'react';
import { sameCanvas } from '../../../features/visualizer/motion/useMeasureCanvas';

const desk = (width: number, height: number): CanvasSize => ({ width, height, phone: false, scale: canvasScale(width, height, false) });
const phone = (width: number): CanvasSize => ({ width, height: 300, phone: true, scale: canvasScale(width, 300, true) });

describe('canvas scale', () => {
  it('is clamp(1, min(w / 520, h / 360), 2.25) in the medium and wide layouts', () => {
    expect(canvasScale(520, 360, false)).toBe(1);
    expect(canvasScale(1040, 720, false)).toBe(2);
    expect(canvasScale(1004, 400, false)).toBeCloseTo(400 / 360);
    expect(canvasScale(3000, 3000, false)).toBe(2.25);
    expect(canvasScale(300, 200, false)).toBe(1);
  });

  it('is clamp(1, w / 360, 1.25) on phones, whatever the height', () => {
    expect(canvasScale(358, 0, true)).toBe(1);
    expect(canvasScale(400, 50, true)).toBeCloseTo(400 / 360);
    expect(canvasScale(800, 50, true)).toBe(1.25);
  });

  it('is 1 while the canvas is unmeasured', () => {
    expect(canvasScale(0, 0, false)).toBe(1);
    expect(canvasScale(0, 0, true)).toBe(1);
  });

  it('treats a sub-pixel change as the same canvas, and ignores the height on phones', () => {
    expect(sameCanvas(desk(500, 400), desk(500.4, 400.6))).toBe(true);
    expect(sameCanvas(desk(500, 400), desk(500, 380))).toBe(false);
    expect(sameCanvas(phone(358), { ...phone(358), height: 900 })).toBe(true);
    expect(sameCanvas(phone(358), desk(358, 300))).toBe(false);
  });
});

describe('fitScale', () => {
  it('is the largest scale that fits, bound by whichever side binds first', () => {
    expect(fitScale({ width: 200, height: 100 }, desk(1000, 400))).toBe(2.25);
    expect(fitScale({ width: 400, height: 100 }, desk(1000, 400))).toBe(2.25);
    expect(fitScale({ width: 400, height: 200 }, desk(1000, 400))).toBe(2);
    expect(fitScale({ width: 500, height: 100 }, desk(1000, 400), { max: 3 })).toBe(2);
  });

  it('keeps the readable minimum and the cap', () => {
    expect(fitScale({ width: 2000, height: 100 }, desk(1000, 400), { min: 0.8 })).toBe(0.8);
    expect(fitScale({ width: 100, height: 100 }, desk(1000, 400), { max: 1.5 })).toBe(1.5);
    expect(fitScale({ width: 2000, height: 100 }, desk(1000, 400))).toBe(1);
  });

  it('leaves the insets free and can fit the width only', () => {
    expect(fitScale({ width: 100, height: 100 }, desk(216, 400), { insetX: 16, max: 5 })).toBe(2);
    expect(fitScale({ width: 100, height: 100 }, desk(1000, 224), { insetY: 24, max: 5 })).toBe(2);
    expect(fitScale({ width: 100, height: 100 }, desk(500, 200), { axis: 'width', max: 5 })).toBe(5);
  });

  it('on phones fits the width only and grows to at most 1.25', () => {
    expect(fitScale({ width: 100, height: 1000 }, phone(358))).toBe(VISUALIZER.PHONE_SCALE_MAX);
    expect(fitScale({ width: 400, height: 1000 }, phone(358), { min: 0.5 })).toBe(0.89);
  });

  it('is 1 while the canvas is unmeasured', () => {
    expect(fitScale({ width: 100, height: 100 }, { width: 0, height: 0, phone: false, scale: 1 }, { min: 2 })).toBe(1);
  });

  it('derives text-based bounds: 11px at the smallest font, 26px at the largest value', () => {
    expect(textScaleBounds(14, 15)).toEqual({ min: 11 / 14, max: 26 / 15 });
    expect(textScaleBounds(11, 11).max).toBe(VISUALIZER.SCALE_MAX);
  });
});

describe('motion decisions', () => {
  it('lasts min(320ms, 0.45 x BASE_STEP_MS / speed)', () => {
    expect(motionDuration(0.5)).toBe(320);
    expect(motionDuration(1)).toBe(320);
    expect(motionDuration(2)).toBe(180);
    expect(motionDuration(4)).toBe(90);
  });

  const yes = { hasPrevious: true, stepChanged: true, singleStep: true, reducedMotion: false, resized: false, canAnimate: true };
  it.each([
    ['a single step', {}, true],
    ['a jump', { singleStep: false }, false],
    ['reduced motion', { reducedMotion: true }, false],
    ['a resize', { resized: true }, false],
    ['the same step (a re-render)', { stepChanged: false }, false],
    ['the first commit', { hasPrevious: false }, false],
    ['no Web Animations API', { canAnimate: false }, false],
  ])('%s: %s', (_, over, expected) => {
    expect(shouldAnimate({ ...yes, ...over })).toBe(expected);
  });

  it('counts a height change as a resize only where the height does not follow the content', () => {
    expect(layerResized({ width: 500, height: 400 }, { width: 500.2, height: 400 }, true)).toBe(false);
    expect(layerResized({ width: 500, height: 400 }, { width: 501, height: 400 }, false)).toBe(true);
    expect(layerResized({ width: 500, height: 400 }, { width: 500, height: 430 }, true)).toBe(true);
    expect(layerResized({ width: 500, height: 400 }, { width: 500, height: 430 }, false)).toBe(false);
  });
});

describe('planMotion', () => {
  const box = (x: number, y: number, value: string | null = null, w = 20, h = 20): MotionBox => ({ x, y, w, h, value });

  it('finds moved, entered and value-changed keys; a key that left needs nothing', () => {
    const prev = new Map([
      ['ptr-i', box(0, 50)],
      ['cell-0', box(0, 0, '5')],
      ['cell-1', box(30, 0, '7')],
      ['gone', box(60, 0)],
    ]);
    const next = new Map([
      ['ptr-i', box(30, 50)],
      ['cell-0', box(0, 0, '5')],
      ['cell-1', box(30, 0, '9')],
      ['new', box(90, 0)],
    ]);
    expect(planMotion(prev, next)).toEqual({
      moved: [{ key: 'ptr-i', dx: -30, dy: 0, sx: 1, sy: 1 }],
      entered: ['new'],
      changed: ['cell-1'],
    });
  });

  it('measures moves between centres and records the size change', () => {
    const plan = planMotion(new Map([['window', box(0, 0, null, 40, 6)]]), new Map([['window', box(0, 0, null, 80, 6)]]));
    expect(plan.moved).toEqual([{ key: 'window', dx: -20, dy: 0, sx: 0.5, sy: 1 }]);
  });

  it('ignores shifts under 1.5px and size changes under 5%, compares values only when both sides have one, and moves rather than pulses', () => {
    expect(planMotion(new Map([['a', box(0, 0)]]), new Map([['a', box(1.2, 1)]])).moved).toEqual([]);
    expect(planMotion(new Map([['a', box(0, 0, null, 20, 20)]]), new Map([['a', box(0, 0, null, 20, 20.6)]])).moved).toEqual([]);
    const shifted = planMotion(new Map([['a', box(0, 0, null, 20, 20)]]), new Map([['a', box(0, 3, null, 20, 20.6)]])).moved;
    expect(shifted).toHaveLength(1);
    expect(shifted[0]).toMatchObject({ key: 'a', dx: 0, sx: 1, sy: 1 });
    expect(shifted[0].dy).toBeCloseTo(-3.3);
    expect(planMotion(new Map([['a', box(0, 0, null)]]), new Map([['a', box(0, 0, '1')]])).changed).toEqual([]);
  });

  it('pulses a changed value at its new size and never stretches it, sliding only as far as the item moved', () => {
    // Centred text ("inf" -> "10", wider about the same centre): a pulse only.
    expect(planMotion(new Map([['d', box(0, 0, '∞', 20, 14)]]), new Map([['d', box(-5, 0, '10', 30, 14)]]))).toEqual({
      moved: [],
      entered: [],
      changed: ['d'],
    });
    // A left-aligned chip whose value got wider keeps its left edge: the centre moved 8px, but it only pulses.
    expect(planMotion(new Map([['chip:d', box(40, 0, '5', 30, 20)]]), new Map([['chip:d', box(40, 0, '12345', 46, 20)]]))).toEqual({
      moved: [],
      entered: [],
      changed: ['chip:d'],
    });
    // A right-aligned number keeps its right edge.
    expect(planMotion(new Map([['n', box(70, 0, '7', 30, 20)]]), new Map([['n', box(60, 0, '700', 40, 20)]])).moved).toEqual([]);
    // A value that moved to another place and changed: it slides by the move, unscaled, and pulses.
    const both = planMotion(new Map([['a', box(0, 0, '1', 20, 20)]]), new Map([['a', box(40, 0, '22', 30, 20)]]));
    expect(both.moved).toEqual([{ key: 'a', dx: -40, dy: 0, sx: 1, sy: 1 }]);
    expect(both.changed).toEqual(['a']);
  });

  it('never stretches a box with text when the layout resizes it: it slides at its new size', () => {
    // A variables slot moved down 50px and grew from 20 to 26px tall (a label joined it); its value stayed.
    const prev = new Map([['slot', { ...box(0, 0, '4', 20, 20), hasText: true }], ['bar', box(0, 40, null, 20, 4)]]);
    const next = new Map([['slot', { ...box(0, 50, '4', 20, 26), hasText: true }], ['bar', box(0, 40, null, 40, 4)]]);
    expect(planMotion(prev, next).moved).toEqual([
      { key: 'slot', dx: 0, dy: -50, sx: 1, sy: 1 },
      { key: 'bar', dx: -10, dy: 0, sx: 0.5, sy: 1 },
    ]);
  });

  describe('a drawing that moved as a whole', () => {
    /** A row of `n` 40px cells, 48px apart, starting at (x, y); `value` per cell. */
    const row = (n: number, x = 0, y = 0, value = (i: number) => String(i)): Map<string, MotionBox> =>
      new Map(Array.from({ length: n }, (_, i) => [`c${i}`, box(x + i * 48, y, value(i), 40, 40)]));

    it('snaps a pure shift: the drawing re-centred, nothing moved within it', () => {
      const prev = row(6);
      const next = row(6, 0, -30);
      expect(commonShift(prev, next)).toEqual({ dx: 0, dy: -30 });
      expect(planMotion(prev, next)).toEqual({ moved: [], entered: [], changed: [] });
      // A ghost cell came in at the end and the row re-centred 24px left: only the new cell fades in.
      const grown = row(7, -24);
      expect(planMotion(prev, grown)).toEqual({ moved: [], entered: ['c6'], changed: [] });
    });

    it('animates only the key that moved within a shifted drawing, by its relative move', () => {
      const prev = new Map([...row(6), ['ptr', box(0, 60, null, 10, 16)]]);
      const next = new Map([...row(6, 0, -30), ['ptr', box(96, 30, null, 10, 16)]]);
      expect(planMotion(prev, next).moved).toEqual([{ key: 'ptr', dx: -96, dy: 0, sx: 1, sy: 1 }]);
    });

    it('keeps the value pulse of a shifted key and slides it only by its own move', () => {
      const prev = row(6);
      const next = row(6, 0, -30, (i) => (i === 2 ? '9' : String(i)));
      expect(planMotion(prev, next)).toEqual({ moved: [], entered: [], changed: ['c2'] });
    });

    it('still counts as a shift when two-thirds of the keys moved together', () => {
      // Six cells shifted up 30px; three pointer marks stayed (they now point elsewhere) and move by +30 relative to it.
      const marks = (y: number) => [0, 1, 2].map((i) => [`m${i}`, box(i * 96, y, null, 10, 10)] as [string, MotionBox]);
      const prev = new Map([...row(6), ...marks(60)]);
      const next = new Map([...row(6, 0, -30), ...marks(60)]);
      expect(commonShift(prev, next)).toEqual({ dx: 0, dy: -30 });
      const plan = planMotion(prev, next);
      expect(plan.moved.map((m) => [m.key, m.dx, m.dy])).toEqual([['m0', 0, -30], ['m1', 0, -30], ['m2', 0, -30]]);
    });

    it('allows half a pixel of rounding between keys that moved together', () => {
      const prev = row(6);
      const next = new Map([...row(6, 0, -30)].map(([k, b], i) => [k, { ...b, y: b.y + (i % 2 ? 0.5 : 0) }]));
      expect(planMotion(prev, next).moved).toEqual([]);
    });

    it('still animates a real collective move: a reversal, where the keys move by different amounts', () => {
      const prev = row(6);
      const next = new Map([...row(6)].map(([k, b], i) => [k, { ...b, x: (5 - i) * 48 }]));
      expect(commonShift(prev, next)).toEqual({ dx: 0, dy: 0 });
      expect(planMotion(prev, next).moved.map((m) => m.dx)).toEqual([-240, -144, -48, 48, 144, 240]);
    });

    it('needs more than half of the keys and at least three to call it a shift', () => {
      // Half moved together: a real move of half the drawing (a swap of two halves), not a re-centre.
      const prev = row(4);
      const next = new Map([...row(4)].map(([k, b], i) => [k, i < 2 ? { ...b, y: b.y + 30 } : b]));
      expect(commonShift(prev, next)).toEqual({ dx: 0, dy: 0 });
      expect(planMotion(prev, next).moved).toHaveLength(2);
      // Two keys that moved together are a move.
      expect(planMotion(row(2), row(2, 0, 30)).moved).toHaveLength(2);
    });

    it('lets keys whose size changed vote no shift (a zoomed drawing animates as it did)', () => {
      const prev = row(4);
      const next = new Map([...row(4, 0, -30)].map(([k, b]) => [k, { ...b, w: 50, h: 50 }]));
      expect(commonShift(prev, next)).toEqual({ dx: 0, dy: 0 });
    });
  });

  it('with slide off, moves nothing but still fades new keys in and pulses changed values', () => {
    const prev = new Map([['a', box(0, 0, '1')], ['b', box(40, 0, '2')]]);
    const next = new Map([['a', box(300, 0, '1')], ['b', box(340, 20, '3')], ['c', box(0, 0, '4')]]);
    expect(planMotion(prev, next, { slide: false })).toEqual({ moved: [], entered: ['c'], changed: ['b'] });
  });

  it('anchoredShift picks the smallest of the start, centre and end shifts', () => {
    expect(anchoredShift(0, 20, 0, 30)).toBe(0);
    expect(anchoredShift(10, 20, 5, 30)).toBe(0);
    expect(anchoredShift(10, 20, 0, 30)).toBe(0);
    expect(anchoredShift(0, 20, 100, 20)).toBe(-100);
    expect(anchoredShift(0, 20, 100, 30)).toBe(-100);
  });
});

describe('MotionLayer', () => {
  /**
   * Boxes by data-motion-key (x, y, w, h) relative to a layer at (100, 50), in scroll-content coordinates: an
   * element inside `data-scroller="name"` is reported at its box minus `scroll[name]`, as a browser would.
   */
  let boxes: Record<string, [number, number, number, number]>;
  let scroll: Record<string, [number, number]>;
  let layer: { width: number; height: number };
  let reduced: boolean;
  const animations: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: jest.Mock; playState: string }[] = [];
  const originalRect = Element.prototype.getBoundingClientRect;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    boxes = {};
    scroll = {};
    layer = { width: 500, height: 400 };
    reduced = false;
    animations.length = 0;
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      if (this.hasAttribute('data-motion-layer')) return DOMRect.fromRect({ x: 100, y: 50, ...layer });
      const b = boxes[this.getAttribute('data-motion-key') ?? ''];
      if (!b) return DOMRect.fromRect({});
      let [x, y] = [100 + b[0], 50 + b[1]];
      for (let p = this.parentElement; p; p = p.parentElement) {
        const s = scroll[p.getAttribute('data-scroller') ?? ''];
        if (s) [x, y] = [x - s[0], y - s[1]];
      }
      return DOMRect.fromRect({ x, y, width: b[2], height: b[3] });
    };
    for (const [prop, axis] of [['scrollLeft', 0], ['scrollTop', 1]] as const) {
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get(this: HTMLElement) {
          return scroll[this.getAttribute('data-scroller') ?? '']?.[axis] ?? 0;
        },
      });
    }
    (Element.prototype as unknown as { animate: unknown }).animate = function animate(this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const a = { el: this, keyframes, options, cancel: jest.fn(), playState: 'running' };
      a.cancel.mockImplementation(() => {
        a.playState = 'idle';
      });
      animations.push(a);
      return a;
    };
    window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduce'), media: query })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect;
    delete (Element.prototype as unknown as { animate?: unknown }).animate;
    delete (HTMLElement.prototype as unknown as { scrollLeft?: unknown }).scrollLeft;
    delete (HTMLElement.prototype as unknown as { scrollTop?: unknown }).scrollTop;
    window.matchMedia = originalMatchMedia;
  });

  const Drawing = ({ at, value = '1', extra = false }: { at: number; value?: string; extra?: boolean }) => (
    <div>
      <div data-motion-key="ptr-i" data-at={at}>i</div>
      <div data-motion-key="cell-0" data-motion-value={value}>{value}</div>
      {extra && <div data-motion-key="badge">+</div>}
    </div>
  );

  function setup() {
    boxes = { 'ptr-i': [0, 60, 10, 16], 'cell-0': [0, 0, 40, 40] };
    const step1 = { id: 1 };
    const utils = render(
      <MotionLayer stepKey={step1} singleStep duration={320}>
        <Drawing at={0} />
      </MotionLayer>,
    );
    const step = (key: object, singleStep: boolean, children = <Drawing at={1} />) =>
      utils.rerender(
        <MotionLayer stepKey={key} singleStep={singleStep} duration={180}>
          {children}
        </MotionLayer>,
      );
    return { ...utils, step };
  }

  it('slides a moved key from its old box on a single step, with no fill so the final frame is untouched', () => {
    const { step, container } = setup();
    expect(animations).toHaveLength(0);
    boxes['ptr-i'] = [48, 60, 10, 16];
    step({ id: 2 }, true);
    expect(animations).toHaveLength(1);
    const [a] = animations;
    expect(a.el.getAttribute('data-motion-key')).toBe('ptr-i');
    expect(a.keyframes).toEqual([{ transform: 'translate(-48px, 0px) scale(1, 1)' }, { transform: 'none' }]);
    expect(a.options).toEqual({ duration: 180, easing: VISUALIZER.MOTION_EASING, fill: 'none' });
    expect((container.querySelector('[data-motion-key="ptr-i"]') as HTMLElement).getAttribute('style')).toBeNull();
  });

  it('fades and grows an entering key in, and pulses a key whose value changed', () => {
    const { step } = setup();
    boxes.badge = [0, -20, 10, 14];
    step({ id: 2 }, true, <Drawing at={0} value="2" extra />);
    const byKey = Object.fromEntries(animations.map((a) => [a.el.getAttribute('data-motion-key'), a.keyframes]));
    expect(byKey.badge).toEqual([{ opacity: 0, transform: `scale(${VISUALIZER.MOTION_ENTER_SCALE})` }, { opacity: '1', transform: 'none' }]);
    expect(byKey['cell-0']).toEqual([
      { transform: 'none' },
      { transform: `scale(${VISUALIZER.MOTION_PULSE_SCALE})`, offset: 0.4 },
      { transform: 'none' },
    ]);
    expect(byKey['ptr-i']).toBeUndefined();
  });

  it('shows a jump, a re-render of the same step, a resize and reduced motion without motion', () => {
    const { step } = setup();
    boxes['ptr-i'] = [48, 60, 10, 16];
    step({ id: 2 }, false);
    const same = { id: 3 };
    boxes['ptr-i'] = [96, 60, 10, 16];
    step(same, true);
    expect(animations).toHaveLength(1);
    animations.length = 0;
    boxes['ptr-i'] = [0, 60, 10, 16];
    step(same, true);
    expect(animations).toHaveLength(0);
    layer = { width: 600, height: 400 };
    boxes['ptr-i'] = [48, 60, 10, 16];
    step({ id: 4 }, true);
    expect(animations).toHaveLength(0);
    reduced = true;
    boxes['ptr-i'] = [96, 60, 10, 16];
    step({ id: 5 }, true);
    expect(animations).toHaveLength(0);
  });

  it('cancels the running motion before the next step, so rapid steps never stack', () => {
    const { step } = setup();
    boxes['ptr-i'] = [48, 60, 10, 16];
    step({ id: 2 }, true);
    const first = animations[0];
    boxes['ptr-i'] = [96, 60, 10, 16];
    step({ id: 3 }, true);
    expect(first.cancel).toHaveBeenCalled();
    expect(animations).toHaveLength(2);
    expect(animations[1].keyframes[0]).toEqual({ transform: 'translate(-48px, 0px) scale(1, 1)' });
  });

  it('keeps the recorded boxes when it re-renders mid-motion without a step change', () => {
    const { step } = setup();
    boxes['ptr-i'] = [48, 60, 10, 16];
    const s2 = { id: 2 };
    step(s2, true);
    // Mid-motion the element reports a transformed box; a re-render must not record it.
    boxes['ptr-i'] = [20, 60, 10, 16];
    step(s2, true);
    expect(animations[0].cancel).not.toHaveBeenCalled();
    boxes['ptr-i'] = [96, 60, 10, 16];
    step({ id: 3 }, true);
    expect(animations[1].keyframes[0]).toEqual({ transform: 'translate(-48px, 0px) scale(1, 1)' });
  });

  it('scopes keys with data-motion-scope and warns once on a duplicate key', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    boxes = { a: [0, 0, 10, 10] };
    render(
      <MotionLayer stepKey={1} singleStep duration={100}>
        <div data-motion-scope="row1"><div data-motion-key="a" /></div>
        <div data-motion-scope="row2"><div data-motion-key="a" /></div>
      </MotionLayer>,
    );
    expect(warn).not.toHaveBeenCalled();
    const { rerender } = render(
      <MotionLayer stepKey={1} singleStep duration={100}>
        <span data-motion-key="dup" />
        <span data-motion-key="dup" />
      </MotionLayer>,
    );
    rerender(
      <MotionLayer stepKey={2} singleStep duration={100}>
        <span data-motion-key="dup" />
        <span data-motion-key="dup" />
      </MotionLayer>,
    );
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('"dup"');
    warn.mockRestore();
  });

  it('slides and pulses a value that moved and changed in one animation, never scaled to the old size', () => {
    const { step } = setup();
    boxes['cell-0'] = [60, 0, 50, 40];
    step({ id: 2 }, true, <Drawing at={0} value="22" />);
    const a = animations.find((x) => x.el.getAttribute('data-motion-key') === 'cell-0');
    expect(animations).toHaveLength(1);
    expect(a?.keyframes).toEqual([
      { transform: 'translate(-60px, 0px)' },
      { transform: `translate(-36px, 0px) scale(${VISUALIZER.MOTION_PULSE_SCALE})`, offset: 0.4 },
      { transform: 'none' },
    ]);
  });

  it('with slide off (the Variables panel), a chip that only reflowed takes its new place at once; new chips fade, changed values pulse', () => {
    const Chips = ({ extra, v }: { extra: boolean; v: string }) => (
      <div>
        {extra && <span data-motion-key="tmp" data-motion-value="7">7</span>}
        <span data-motion-key="mSize" data-motion-value={v}>{v}</span>
        <span data-motion-key="mCap" data-motion-value="8">8</span>
      </div>
    );
    boxes = { mSize: [0, 0, 40, 20], mCap: [48, 0, 40, 20] };
    const { rerender } = render(
      <MotionLayer stepKey={1} singleStep duration={320} slide={false} trackHeight={false}>
        <Chips extra={false} v="3" />
      </MotionLayer>,
    );
    boxes = { tmp: [0, 0, 40, 20], mSize: [287, 0, 40, 20], mCap: [335, 0, 40, 20] };
    rerender(
      <MotionLayer stepKey={2} singleStep duration={320} slide={false} trackHeight={false}>
        <Chips extra v="4" />
      </MotionLayer>,
    );
    const byKey = Object.fromEntries(animations.map((a) => [a.el.getAttribute('data-motion-key'), a.keyframes]));
    expect(Object.keys(byKey).sort()).toEqual(['mSize', 'tmp']);
    expect(byKey.tmp[0]).toMatchObject({ opacity: 0 });
    expect(byKey.mSize).toEqual([
      { transform: 'none' },
      { transform: `scale(${VISUALIZER.MOTION_PULSE_SCALE})`, offset: 0.4 },
      { transform: 'none' },
    ]);
    expect(animations.some((a) => JSON.stringify(a.keyframes).includes('translate'))).toBe(false);
  });

  it('a drawing that re-centred because a part appeared snaps; the new part fades in and what moved inside it slides', () => {
    const Row = ({ ghost, at }: { ghost: boolean; at: number }) => (
      <div>
        {[0, 1, 2, 3].map((i) => <div key={i} data-motion-key={`c${i}`} data-motion-value="0" />)}
        {ghost && <div data-motion-key="ghost" />}
        <div data-motion-key="ptr" data-at={at} />
      </div>
    );
    boxes = { c0: [24, 0, 40, 40], c1: [72, 0, 40, 40], c2: [120, 0, 40, 40], c3: [168, 0, 40, 40], ptr: [24, 50, 10, 16] };
    const { rerender } = render(
      <MotionLayer stepKey={1} singleStep duration={320}>
        <Row ghost={false} at={0} />
      </MotionLayer>,
    );
    boxes = { c0: [0, 0, 40, 40], c1: [48, 0, 40, 40], c2: [96, 0, 40, 40], c3: [144, 0, 40, 40], ghost: [192, 0, 40, 40], ptr: [192, 50, 10, 16] };
    rerender(
      <MotionLayer stepKey={2} singleStep duration={320}>
        <Row ghost at={4} />
      </MotionLayer>,
    );
    const byKey = Object.fromEntries(animations.map((a) => [a.el.getAttribute('data-motion-key'), a.keyframes]));
    expect(Object.keys(byKey).sort()).toEqual(['ghost', 'ptr']);
    expect(byKey.ptr[0]).toEqual({ transform: 'translate(-192px, 0px) scale(1, 1)' });
  });

  /** A row of cells in its own scroll container, with a pointer inside it that moves one cell per step. */
  const ScrolledRow = ({ at }: { at: number }) => (
    <div data-scroller="row">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} data-motion-key={`c${i}`} data-motion-value="0" />
      ))}
      <div data-motion-key="ptr" data-at={at} />
    </div>
  );

  it('measures in scroll-content coordinates: a scrolled inner container is not motion of everything in it', () => {
    boxes = { c0: [0, 0, 40, 40], c1: [48, 0, 40, 40], c2: [96, 0, 40, 40], c3: [144, 0, 40, 40], ptr: [0, 50, 10, 16] };
    const { rerender } = render(
      <MotionLayer stepKey={1} singleStep duration={320}>
        <ScrolledRow at={0} />
      </MotionLayer>,
    );
    scroll.row = [300, 20];
    boxes.ptr = [48, 50, 10, 16];
    rerender(
      <MotionLayer stepKey={2} singleStep duration={320}>
        <ScrolledRow at={1} />
      </MotionLayer>,
    );
    expect(animations.map((a) => a.el.getAttribute('data-motion-key'))).toEqual(['ptr']);
    expect(animations[0].keyframes[0]).toEqual({ transform: 'translate(-48px, 0px) scale(1, 1)' });
  });

  it('ignores a renderer scrolling its own root after each step (an effect after the commit, as the tree and table renderers do)', () => {
    /** Mirrors useScrollActiveIntoView: after every commit the root scrolls so the pointer is in view. */
    function AutoScrollRow({ at }: { at: number }) {
      const ref = useRef<HTMLDivElement>(null);
      useEffect(() => {
        scroll.row = [at * 150, 0];
      }, [at]);
      return (
        <div ref={ref} data-scroller="row">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} data-motion-key={`c${i}`} data-motion-value="0" />
          ))}
          <div data-motion-key="ptr" data-at={at} />
        </div>
      );
    }
    boxes = { c0: [0, 0, 40, 40], c1: [48, 0, 40, 40], c2: [96, 0, 40, 40], c3: [144, 0, 40, 40], ptr: [0, 50, 10, 16] };
    const { rerender } = render(
      <MotionLayer stepKey={0} singleStep duration={320}>
        <AutoScrollRow at={0} />
      </MotionLayer>,
    );
    for (const at of [1, 2, 3]) {
      animations.length = 0;
      boxes.ptr = [at * 48, 50, 10, 16];
      rerender(
        <MotionLayer stepKey={at} singleStep duration={320}>
          <AutoScrollRow at={at} />
        </MotionLayer>,
      );
      expect(animations.map((a) => a.el.getAttribute('data-motion-key'))).toEqual(['ptr']);
      expect(animations[0].keyframes[0]).toEqual({ transform: 'translate(-48px, 0px) scale(1, 1)' });
    }
  });

  it('warns once in dev about keyed elements a transform cannot move or that a rest transform would change', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    boxes = { inline: [0, 0, 10, 10], rotated: [0, 20, 10, 10] };
    render(
      <MotionLayer stepKey={1} singleStep duration={100}>
        <span data-motion-key="inline" style={{ display: 'inline' }}>x</span>
        <svg>
          <g data-motion-key="rotated" style={{ transform: 'rotate(10deg)' }} />
        </svg>
      </MotionLayer>,
    );
    const messages = warn.mock.calls.map((c) => String(c[0]));
    expect(messages.some((m) => m.includes('"inline"') && m.includes('display: inline'))).toBe(true);
    expect(messages.some((m) => m.includes('"rotated"') && m.includes('transform at rest'))).toBe(true);
    warn.mockRestore();
  });
});
