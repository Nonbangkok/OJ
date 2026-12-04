import { useEffect, type RefObject } from 'react';

/** What a renderer marks as "where the action is": the executing node, the current bar or the add target. */
export const ACTIVE_SELECTOR = '[data-active="true"], [data-state="current"], [data-state="target"]';

const MARGIN = 16;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Scrolls `root` (the renderer's own horizontal scroll container) so that `el` is in view, centring it when it is
 * not. Only `root` moves, never the window; smooth unless the user prefers reduced motion.
 */
export function scrollRootToElement(root: HTMLElement, el: Element): void {
  const r = root.getBoundingClientRect();
  const e = el.getBoundingClientRect();
  if (e.left >= r.left + MARGIN && e.right <= r.right - MARGIN) return;
  const max = Math.max(0, root.scrollWidth - root.clientWidth);
  const wanted = root.scrollLeft + (e.left + e.right) / 2 - (r.left + r.right) / 2;
  const left = Math.min(max, Math.max(0, wanted));
  if (left === root.scrollLeft) return;
  if (typeof root.scrollTo === 'function') root.scrollTo({ left, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  else root.scrollLeft = left;
}

/** After every change of `view`, keep the active element of the drawing visible inside `ref`'s horizontal scroll. */
export function useScrollActiveIntoView(ref: RefObject<HTMLElement | null>, view: unknown): void {
  useEffect(() => {
    const root = ref.current;
    const el = root?.querySelector(ACTIVE_SELECTOR);
    if (root && el) scrollRootToElement(root, el);
  }, [ref, view]);
}
