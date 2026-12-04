import { render } from '@testing-library/react';
import { VISUALIZER } from '../../../config/constants';
import {
  canvasScale,
  fitScale,
  layerResized,
  motionDuration,
  MotionLayer,
  planMotion,
  shouldAnimate,
  textScaleBounds,
  type CanvasSize,
} from '../../../features/visualizer/motion';
import type { MotionBox } from '../../../features/visualizer/motion/motionLogic';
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

  it('derives text-based bounds: 11px at the smallest font, 28px at the largest', () => {
    expect(textScaleBounds(14, 15)).toEqual({ min: 11 / 14, max: 28 / 15 });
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
    const both = planMotion(new Map([['a', box(0, 0, '1')]]), new Map([['a', box(10, 0, '2')]]));
    expect(both.moved).toHaveLength(1);
    expect(both.changed).toEqual([]);
    // A value that changes width in place ("inf" -> "10") pulses instead of stretching the new text.
    const wider = planMotion(new Map([['d', box(0, 0, '∞', 20, 14)]]), new Map([['d', box(-5, 0, '10', 30, 14)]]));
    expect(wider).toEqual({ moved: [], entered: [], changed: ['d'] });
  });
});

describe('MotionLayer', () => {
  /** Boxes by data-motion-key (x, y, w, h) relative to a layer at (100, 50); the layer is `layer` in size. */
  let boxes: Record<string, [number, number, number, number]>;
  let layer: { width: number; height: number };
  let reduced: boolean;
  const animations: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions; cancel: jest.Mock; playState: string }[] = [];
  const originalRect = Element.prototype.getBoundingClientRect;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    boxes = {};
    layer = { width: 500, height: 400 };
    reduced = false;
    animations.length = 0;
    Element.prototype.getBoundingClientRect = function rect(this: Element) {
      if (this.hasAttribute('data-motion-layer')) return DOMRect.fromRect({ x: 100, y: 50, ...layer });
      const b = boxes[this.getAttribute('data-motion-key') ?? ''];
      return b ? DOMRect.fromRect({ x: 100 + b[0], y: 50 + b[1], width: b[2], height: b[3] }) : DOMRect.fromRect({});
    };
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
    window.matchMedia = originalMatchMedia;
  });

  const Drawing = ({ at, value = '1', extra = false }: { at: number; value?: string; extra?: boolean }) => (
    <div>
      <span data-motion-key="ptr-i" data-at={at}>i</span>
      <span data-motion-key="cell-0" data-motion-value={value}>{value}</span>
      {extra && <span data-motion-key="badge">+</span>}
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
        <div data-motion-scope="row1"><span data-motion-key="a" /></div>
        <div data-motion-scope="row2"><span data-motion-key="a" /></div>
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
});
