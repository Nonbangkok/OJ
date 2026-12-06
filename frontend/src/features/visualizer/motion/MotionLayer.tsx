import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { VISUALIZER } from '../../../config/constants';
import { layerResized, planMotion, shouldAnimate, type LayerSize, type MotionBox, type MotionPlan } from './motionLogic';
import styles from './MotionLayer.module.css';

/** A renderer adopts motion with attributes only: see ADDING_AN_ALGORITHM.md, "Size and motion". */
export const MOTION_KEY = 'data-motion-key';
export const MOTION_VALUE = 'data-motion-value';
export const MOTION_SCOPE = 'data-motion-scope';

const isDev = process.env.NODE_ENV !== 'production';
const warned = new Set<string>();
function warnOnce(message: string): void {
  if (!isDev || warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}

interface Snapshot {
  size: LayerSize;
  boxes: Map<string, MotionBox>;
  elements: Map<string, Element>;
}

/**
 * The key with every `data-motion-scope` between the element and the layer (outermost first), and the
 * scroll offset of every container on that path. Boxes are recorded in scroll-content coordinates (the
 * viewport box plus those offsets), so scrolling an inner container, by the user or by a renderer's own
 * auto-scroll after a step, never reads as motion of everything inside it.
 */
function keyAndScroll(el: Element, layer: Element, scrolls: Map<Element, [number, number]>): [string, number, number] {
  let key = el.getAttribute(MOTION_KEY) ?? '';
  let sx = 0;
  let sy = 0;
  for (let p = el.parentElement; p; p = p.parentElement) {
    let offset = scrolls.get(p);
    if (!offset) {
      offset = [p.scrollLeft || 0, p.scrollTop || 0];
      scrolls.set(p, offset);
    }
    sx += offset[0];
    sy += offset[1];
    if (p === layer) break;
    const scope = p.getAttribute(MOTION_SCOPE);
    if (scope !== null) key = `${scope}/${key}`;
  }
  return [key, sx, sy];
}

function devChecks(el: Element, key: string, box: DOMRect): void {
  if (el.querySelector(`[${MOTION_KEY}]`)) warnOnce(`MotionLayer: data-motion-key "${key}" contains another keyed element; keyed elements must not nest.`);
  if (el instanceof SVGElement && (el.hasAttribute('transform') || restTransform(el) !== 'none')) {
    warnOnce(`MotionLayer: data-motion-key "${key}" is on an SVG element with a transform at rest (attribute or CSS); key a wrapping <g> without one instead.`);
  }
  if (el instanceof HTMLElement && box.width > 0 && getComputedStyle(el).display === 'inline') {
    warnOnce(`MotionLayer: data-motion-key "${key}" is on a display: inline element, which transforms do not move; make it inline-block or block.`);
  }
}

function takeSnapshot(layer: HTMLElement): Snapshot {
  const origin = layer.getBoundingClientRect();
  const boxes = new Map<string, MotionBox>();
  const elements = new Map<string, Element>();
  const scrolls = new Map<Element, [number, number]>();
  for (const el of Array.from(layer.querySelectorAll(`[${MOTION_KEY}]`))) {
    const [key, scrollX, scrollY] = keyAndScroll(el, layer, scrolls);
    if (elements.has(key)) {
      warnOnce(`MotionLayer: data-motion-key "${key}" is used twice in one drawing; keys must be unique (add a data-motion-scope).`);
      continue;
    }
    elements.set(key, el);
    const r = el.getBoundingClientRect();
    if (isDev) devChecks(el, key, r);
    if (r.width === 0 && r.height === 0) continue;
    boxes.set(key, {
      x: r.left - origin.left + scrollX,
      y: r.top - origin.top + scrollY,
      w: r.width,
      h: r.height,
      value: el.getAttribute(MOTION_VALUE),
      hasText: (el.textContent ?? '').trim() !== '',
    });
  }
  return { size: { width: origin.width, height: origin.height }, boxes, elements };
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const canAnimate = (): boolean => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

/** CSS px per local unit: an SVG element's transform is in its own user units, which the viewBox scales. */
function localScale(el: Element): [number, number] {
  if (!(el instanceof SVGGraphicsElement) || typeof el.getScreenCTM !== 'function') return [1, 1];
  const m = el.getScreenCTM();
  if (!m) return [1, 1];
  return [Math.hypot(m.a, m.b) || 1, Math.hypot(m.c, m.d) || 1];
}

function restTransform(el: Element): string {
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? t : 'none';
}

/** Where in the motion a pulse peaks. */
const PULSE_PEAK = 0.4;

const withRest = (motion: string, rest: string): string => (rest === 'none' ? motion : `${motion} ${rest}`);

/**
 * Plays a plan with the Web Animations API. Nothing persists: every animation ends with no fill. All styles
 * are read before the first animation starts, so the layout is computed once however many keys move.
 */
function play(plan: MotionPlan, elements: ReadonlyMap<string, Element>, duration: number, into: Animation[]): void {
  const options: KeyframeAnimationOptions = { duration, easing: VISUALIZER.MOTION_EASING, fill: 'none' };
  const pulse = `scale(${VISUALIZER.MOTION_PULSE_SCALE})`;
  const pulsing = new Set(plan.changed);
  const queued: [Element, Keyframe[]][] = [];
  for (const m of plan.moved) {
    const el = elements.get(m.key);
    if (!el) continue;
    const rest = restTransform(el);
    const [kx, ky] = localScale(el);
    const tx = m.dx / kx;
    const ty = m.dy / ky;
    if (pulsing.has(m.key)) {
      // A new value that also moved: one animation slides it home and pulses it on the way (no stretch).
      pulsing.delete(m.key);
      const at = 1 - PULSE_PEAK;
      queued.push([el, [
        { transform: withRest(`translate(${tx}px, ${ty}px)`, rest) },
        { transform: withRest(`translate(${tx * at}px, ${ty * at}px) ${pulse}`, rest), offset: PULSE_PEAK },
        { transform: rest },
      ]]);
    } else {
      queued.push([el, [{ transform: withRest(`translate(${tx}px, ${ty}px) scale(${m.sx}, ${m.sy})`, rest) }, { transform: rest }]]);
    }
  }
  for (const key of plan.entered) {
    const el = elements.get(key);
    if (!el) continue;
    const rest = restTransform(el);
    const opacity = getComputedStyle(el).opacity || '1';
    queued.push([el, [
      { opacity: 0, transform: withRest(`scale(${VISUALIZER.MOTION_ENTER_SCALE})`, rest) },
      { opacity, transform: rest },
    ]]);
  }
  for (const key of pulsing) {
    const el = elements.get(key);
    if (!el) continue;
    const rest = restTransform(el);
    queued.push([el, [{ transform: rest }, { transform: withRest(pulse, rest), offset: PULSE_PEAK }, { transform: rest }]]);
  }
  for (const [el, keyframes] of queued) into.push(el.animate(keyframes, options));
}

function cancelAll(list: Animation[]): void {
  for (const a of list) a.cancel();
  list.length = 0;
}

export interface MotionLayerProps {
  /** Identity of what is shown (the Step object): motion plays only when it changes. */
  stepKey: unknown;
  /** The change was one step (Next, Prev, Play); a jump never animates. */
  singleStep: boolean;
  /** Motion length in ms (motionDuration(speed)). */
  duration: number;
  /** Count a height change of the layer as a resize. Off where the height follows the content. Default true. */
  trackHeight?: boolean;
  /**
   * Keys travel to their new place. Off for a panel of values (the Variables panel), where a place changes only
   * because a neighbour came or went: moved keys then take their new place at once, while new keys still fade in
   * and changed values still pulse. Default true.
   */
  slide?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * FLIP animator over descendants carrying `data-motion-key`. After every commit it records each key's
 * box relative to the layer; when the step changed by one, keys that moved within the drawing travel from
 * their old box (a translation shared by most keys, a drawing that re-centred, is not motion and snaps),
 * new keys fade and grow in, and keys whose `data-motion-value` changed pulse once. Jumps, a resize
 * of the layer and prefers-reduced-motion show the new step as is. The final frame never differs.
 */
export function MotionLayer({ stepKey, singleStep, duration, trackHeight = true, slide = true, className, children }: MotionLayerProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const recorded = useRef<{ stepKey: unknown; size: LayerSize; boxes: Map<string, MotionBox> } | null>(null);
  const running = useRef<Animation[]>([]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const before = recorded.current;
    const stepChanged = before !== null && !Object.is(before.stepKey, stepKey);
    const list = running.current;
    if (before !== null && !stepChanged && list.some((a) => a.playState === 'running')) {
      // A re-render mid-motion (speed, a panel): keep the step's boxes unless the layer was resized.
      const r = layer.getBoundingClientRect();
      if (!layerResized(before.size, { width: r.width, height: r.height }, trackHeight)) return;
    }
    // Cancel before measuring, so the boxes are the step's own and rapid steps never stack.
    cancelAll(list);
    const snap = takeSnapshot(layer);
    recorded.current = { stepKey, size: snap.size, boxes: snap.boxes };
    const animate = shouldAnimate({
      hasPrevious: before !== null,
      stepChanged,
      singleStep,
      reducedMotion: prefersReducedMotion(),
      resized: before !== null && layerResized(before.size, snap.size, trackHeight),
      canAnimate: canAnimate(),
    });
    if (animate && before) play(planMotion(before.boxes, snap.boxes, { slide }), snap.elements, duration, list);
  });

  useLayoutEffect(() => {
    const list = running.current;
    return () => cancelAll(list);
  }, []);

  return (
    <div ref={layerRef} className={[styles.layer, className].filter(Boolean).join(' ')} data-motion-layer="">
      {children}
    </div>
  );
}
