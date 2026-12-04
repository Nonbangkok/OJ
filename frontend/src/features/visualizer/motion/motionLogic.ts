import { VISUALIZER } from '../../../config/constants';

/** How the player reached the shown step: one step (Next, Prev, Play) or a jump (slider, First, Last, new input). */
export type Navigation = 'step' | 'jump';

/** Step motion length: min(MOTION_MAX_MS, MOTION_STEP_FRACTION x BASE_STEP_MS / speed). */
export function motionDuration(speed: number): number {
  const s = speed > 0 ? speed : 1;
  return Math.round(Math.min(VISUALIZER.MOTION_MAX_MS, (VISUALIZER.MOTION_STEP_FRACTION * VISUALIZER.BASE_STEP_MS) / s));
}

export interface MotionDecision {
  /** The layer has a recorded previous commit to animate from. */
  hasPrevious: boolean;
  /** The shown step differs from the previous commit's. */
  stepChanged: boolean;
  /** The step changed by exactly one (Next, Prev, Play). */
  singleStep: boolean;
  /** prefers-reduced-motion: reduce. */
  reducedMotion: boolean;
  /** The layer's own box changed size since the previous commit: a resize, not a step. */
  resized: boolean;
  /** The browser has Element.animate. */
  canAnimate: boolean;
}

/** Motion plays only for a single step, at an unchanged layer size, when the user allows motion. */
export function shouldAnimate(d: MotionDecision): boolean {
  return d.hasPrevious && d.stepChanged && d.singleStep && !d.reducedMotion && !d.resized && d.canAnimate;
}

export interface LayerSize {
  width: number;
  height: number;
}

/** A size change of half a pixel or more; the height only counts where it does not follow the content. */
export function layerResized(prev: LayerSize, next: LayerSize, trackHeight: boolean): boolean {
  return Math.abs(prev.width - next.width) >= 0.5 || (trackHeight && Math.abs(prev.height - next.height) >= 0.5);
}

/** A keyed element's box relative to the layer, and its `data-motion-value`. */
export interface MotionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  value: string | null;
  /** The element shows text: it never stretches (a size change would squash the glyphs), it slides at its new size. */
  hasText?: boolean;
}

export interface MotionMove {
  key: string;
  /** Old centre minus new centre (CSS px). */
  dx: number;
  dy: number;
  /** Old size over new size. */
  sx: number;
  sy: number;
}

export interface MotionPlan {
  /** Keys whose box moved, or empty shapes whose size changed: they travel (shapes stretch) from the old box to the new one. */
  moved: MotionMove[];
  /** Keys new in this commit: they fade and grow in. */
  entered: string[];
  /** Keys whose value changed: they pulse once at their new size (and slide too when they are also in `moved`). */
  changed: string[];
}

/** Smaller shifts (a label a pixel lower) and size changes (a cell a line taller) are not worth a motion. */
const MOVE_EPSILON_PX = 1.5;
const SIZE_EPSILON = 0.05;

/**
 * How far an item whose size changed with its value moved along one axis: the smallest of the shifts of its
 * start edge, centre and end edge, because a new value grows from whichever of them the layout keeps (a
 * left-aligned chip keeps its left edge, centred SVG text its centre, a right-aligned number its right edge).
 */
export function anchoredShift(oldStart: number, oldSize: number, newStart: number, newSize: number): number {
  const centre = oldStart + oldSize / 2 - (newStart + newSize / 2);
  const start = oldStart - newStart;
  const end = oldStart + oldSize - (newStart + newSize);
  let best = centre;
  for (const d of [start, end]) if (Math.abs(d) < Math.abs(best)) best = d;
  return best;
}

/** Compares the boxes of two commits. Keys that left need nothing: they are simply gone. */
export function planMotion(prev: ReadonlyMap<string, MotionBox>, next: ReadonlyMap<string, MotionBox>): MotionPlan {
  const plan: MotionPlan = { moved: [], entered: [], changed: [] };
  for (const [key, box] of next) {
    const old = prev.get(key);
    if (!old) {
      plan.entered.push(key);
      continue;
    }
    const valueChanged = old.value !== null && box.value !== null && old.value !== box.value;
    if (valueChanged || box.hasText) {
      // Text never stretches. A new value often has a new size ("inf" -> "10"), and a text box may grow with
      // the layout: it is shown at its new size, slides only as far as the item itself moved, and pulses
      // when its value changed.
      const dx = anchoredShift(old.x, old.w, box.x, box.w);
      const dy = anchoredShift(old.y, old.h, box.y, box.h);
      if (Math.abs(dx) >= MOVE_EPSILON_PX || Math.abs(dy) >= MOVE_EPSILON_PX) plan.moved.push({ key, dx, dy, sx: 1, sy: 1 });
      if (valueChanged) plan.changed.push(key);
      continue;
    }
    // An empty shape (a window bar, an outline) travels and stretches from its old box.
    const dx = old.x + old.w / 2 - (box.x + box.w / 2);
    const dy = old.y + old.h / 2 - (box.y + box.h / 2);
    const rx = box.w > 0 ? old.w / box.w : 1;
    const ry = box.h > 0 ? old.h / box.h : 1;
    const sx = Math.abs(rx - 1) >= SIZE_EPSILON ? rx : 1;
    const sy = Math.abs(ry - 1) >= SIZE_EPSILON ? ry : 1;
    if (Math.abs(dx) >= MOVE_EPSILON_PX || Math.abs(dy) >= MOVE_EPSILON_PX || sx !== 1 || sy !== 1) plan.moved.push({ key, dx, dy, sx, sy });
  }
  return plan;
}
