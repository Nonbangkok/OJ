import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useCanvasSize, useFitScale } from '../../motion';

/**
 * The scales an HTML drawing of this wave uses. `fit` sizes boxes (`--viz-fit`), `text` sizes fonts
 * (`--viz-fit-text`): text follows the fit but never goes below the 11px floor or above the 28px cap,
 * while boxes may squeeze down to `minFit` (a long input narrows its cells, then the canvas scrolls).
 */
export function useFill(
  natural: { width: number; height: number },
  options: { smallestPx: number; largestPx: number; minFit?: number; insetX?: number; insetY?: number; axis?: 'both' | 'width' },
): { fit: number; text: number } {
  const bounds = textScaleBounds(options.smallestPx, options.largestPx);
  const fit = useFitScale(natural.width, natural.height, {
    min: options.minFit ?? bounds.min,
    max: bounds.max,
    insetX: options.insetX,
    insetY: options.insetY,
    axis: options.axis,
  });
  return { fit, text: Math.min(bounds.max, Math.max(bounds.min, fit)) };
}

/** The CSS variables every renderer of this wave reads. */
export function fillVars(scales: { fit: number; text: number }): Record<string, number> {
  return { '--viz-fit': scales.fit, '--viz-fit-text': scales.text };
}

/**
 * Like useFill, for a drawing whose height depends on how its chips wrap: `heightAt(fit, width)` is the
 * drawing's height in canvas px at that scale and inner width. Takes the largest scale whose height fits
 * the canvas (on phones, where the canvas follows the drawing, the height is free), steps of 0.02.
 * `widthAt(fit)`, for a drawing with parts of a fixed width (an svg, a table), is its width in canvas px at
 * that scale: it must fit the canvas width too, on phones as well, so such a drawing shrinks (to `minFit`)
 * before the canvas scrolls sideways.
 */
export function useWrapFill(
  heightAt: (fit: number, width: number) => number,
  options: { smallestPx: number; largestPx: number; minFit?: number; insetX?: number; insetY?: number; widthAt?: (fit: number) => number },
): { fit: number; text: number } {
  const canvas = useCanvasSize();
  const bounds = textScaleBounds(options.smallestPx, options.largestPx);
  const min = options.minFit ?? bounds.min;
  const max = Math.max(min, canvas.phone ? Math.min(bounds.max, VISUALIZER.PHONE_SCALE_MAX) : bounds.max);
  let fit = 1;
  if (canvas.width > 0) {
    const width = Math.max(1, canvas.width - (options.insetX ?? 0));
    const room = canvas.height - (options.insetY ?? 0);
    const { widthAt } = options;
    fit = min;
    for (let s = Math.floor(max * 50) / 50; s > min; s = Math.round((s - 0.02) * 100) / 100) {
      const heightFits = canvas.phone || !(canvas.height > 0) || heightAt(s, width) <= room;
      if (heightFits && (!widthAt || widthAt(s) <= width)) {
        fit = s;
        break;
      }
    }
  }
  return { fit, text: Math.min(bounds.max, Math.max(bounds.min, fit)) };
}
