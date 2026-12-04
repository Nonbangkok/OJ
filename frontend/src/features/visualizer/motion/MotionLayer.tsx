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

/** The key with every `data-motion-scope` between the element and the layer, outermost first. */
function fullKey(el: Element, layer: Element): string {
  let key = el.getAttribute(MOTION_KEY) ?? '';
  for (let p = el.parentElement; p && p !== layer; p = p.parentElement) {
    const scope = p.getAttribute(MOTION_SCOPE);
    if (scope !== null) key = `${scope}/${key}`;
  }
  return key;
}

interface Snapshot {
  size: LayerSize;
  boxes: Map<string, MotionBox>;
  elements: Map<string, Element>;
}

function takeSnapshot(layer: HTMLElement): Snapshot {
  const origin = layer.getBoundingClientRect();
  const boxes = new Map<string, MotionBox>();
  const elements = new Map<string, Element>();
  for (const el of Array.from(layer.querySelectorAll(`[${MOTION_KEY}]`))) {
    const key = fullKey(el, layer);
    if (elements.has(key)) {
      warnOnce(`MotionLayer: data-motion-key "${key}" is used twice in one drawing; keys must be unique (add a data-motion-scope).`);
      continue;
    }
    if (isDev) {
      if (el.querySelector(`[${MOTION_KEY}]`)) warnOnce(`MotionLayer: data-motion-key "${key}" contains another keyed element; keyed elements must not nest.`);
      if (el instanceof SVGElement && el.hasAttribute('transform')) warnOnce(`MotionLayer: data-motion-key "${key}" is on an SVG element with a transform attribute; key a wrapping <g> instead.`);
    }
    elements.set(key, el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    boxes.set(key, { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height, value: el.getAttribute(MOTION_VALUE) });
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

const withRest = (motion: string, rest: string): string => (rest === 'none' ? motion : `${motion} ${rest}`);

/** Plays a plan with the Web Animations API. Nothing persists: every animation ends with no fill. */
function play(plan: MotionPlan, elements: ReadonlyMap<string, Element>, duration: number, into: Animation[]): void {
  const options: KeyframeAnimationOptions = { duration, easing: VISUALIZER.MOTION_EASING, fill: 'none' };
  for (const m of plan.moved) {
    const el = elements.get(m.key);
    if (!el) continue;
    const rest = restTransform(el);
    const [kx, ky] = localScale(el);
    const from = `translate(${m.dx / kx}px, ${m.dy / ky}px) scale(${m.sx}, ${m.sy})`;
    into.push(el.animate([{ transform: withRest(from, rest) }, { transform: rest }], options));
  }
  for (const key of plan.entered) {
    const el = elements.get(key);
    if (!el) continue;
    const rest = restTransform(el);
    const opacity = getComputedStyle(el).opacity || '1';
    into.push(
      el.animate(
        [
          { opacity: 0, transform: withRest(`scale(${VISUALIZER.MOTION_ENTER_SCALE})`, rest) },
          { opacity, transform: rest },
        ],
        options,
      ),
    );
  }
  for (const key of plan.changed) {
    const el = elements.get(key);
    if (!el) continue;
    const rest = restTransform(el);
    into.push(
      el.animate(
        [
          { transform: rest },
          { transform: withRest(`scale(${VISUALIZER.MOTION_PULSE_SCALE})`, rest), offset: 0.4 },
          { transform: rest },
        ],
        options,
      ),
    );
  }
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
  className?: string;
  children: ReactNode;
}

/**
 * FLIP animator over descendants carrying `data-motion-key`. After every commit it records each key's
 * box relative to the layer; when the step changed by one, keys that moved travel from their old box,
 * new keys fade and grow in, and keys whose `data-motion-value` changed pulse once. Jumps, a resize
 * of the layer and prefers-reduced-motion show the new step as is. The final frame never differs.
 */
export function MotionLayer({ stepKey, singleStep, duration, trackHeight = true, className, children }: MotionLayerProps) {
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
    if (animate && before) play(planMotion(before.boxes, snap.boxes), snap.elements, duration, list);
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
