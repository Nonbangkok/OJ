import { useCallback, useState } from 'react';
import { VISUALIZER } from '../../../config/constants';
import { canvasScale, UNMEASURED_CANVAS, type CanvasSize } from './canvasSize';

/**
 * The canvas content box, without its border and without any scrollbar: a drawing that overflows
 * and brings a scrollbar in must not shrink the size it was fitted to, or the two would oscillate.
 */
function contentBox(el: HTMLElement): { width: number; height: number } {
  const cs = getComputedStyle(el);
  const px = (v: string) => parseFloat(v) || 0;
  return {
    width: el.offsetWidth - px(cs.borderLeftWidth) - px(cs.borderRightWidth) - px(cs.paddingLeft) - px(cs.paddingRight),
    height: el.offsetHeight - px(cs.borderTopWidth) - px(cs.borderBottomWidth) - px(cs.paddingTop) - px(cs.paddingBottom),
  };
}

/** Same size as far as drawings care. On phones the height follows the drawing, so it is ignored there. */
export function sameCanvas(a: CanvasSize, b: CanvasSize): boolean {
  if (a.phone !== b.phone || Math.abs(a.width - b.width) >= 1) return false;
  return b.phone || Math.abs(a.height - b.height) < 1;
}

/**
 * Measures the canvas (attach the returned ref to it) with a ResizeObserver and returns its size
 * and scale for CanvasSizeContext. Without ResizeObserver (jsdom) it stays UNMEASURED_CANVAS.
 */
export function useMeasureCanvas(): [CanvasSize, (el: HTMLElement | null) => (() => void) | undefined] {
  const [size, setSize] = useState<CanvasSize>(UNMEASURED_CANVAS);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const phoneQuery = typeof window.matchMedia === 'function' ? window.matchMedia(VISUALIZER.PHONE_QUERY) : null;
    const measure = () => {
      const { width, height } = contentBox(el);
      const phone = phoneQuery?.matches ?? false;
      const next: CanvasSize = { width, height, phone, scale: canvasScale(width, height, phone) };
      setSize((prev) => (sameCanvas(prev, next) ? prev : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    phoneQuery?.addEventListener?.('change', measure);
    return () => {
      observer.disconnect();
      phoneQuery?.removeEventListener?.('change', measure);
    };
  }, []);
  return [size, ref];
}
