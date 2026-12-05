import { VISUALIZER } from '../../../../config/constants';
import { textScaleBounds, useCanvasSize, useFitScale } from '../../motion';

/**
 * The scales an HTML drawing of this wave uses. `fit` sizes boxes (`--viz-fit`), `text` sizes fonts
 * (`--viz-fit-text`, which the text roles read): text follows the fit but never goes below the 11px floor
 * (`smallestPx`, the smallest value or label base) or past the point where the largest value (`largestPx`)
 * reaches the 26px cap, while boxes may squeeze down to `minFit` (a long input narrows its cells, then the
 * canvas scrolls). Labels and notes cap themselves, so they do not count in `largestPx`.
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

/**
 * The rendered size (canvas px) of a text role at text scale `t`, as the role rules in MotionLayer.module.css set it
 * (motion/text.ts): a value grows to TEXT_MAX_PX, a label to TEXT_LABEL_MAX_PX, a note is TEXT_NOTE_PX at every scale.
 * The height estimates of this wave's drawings use it, so they match what the roles render.
 */
export const roleSize = {
  value: (base: number, t: number): number => Math.min(VISUALIZER.TEXT_MAX_PX, base * t),
  label: (base: number, t: number): number => Math.min(VISUALIZER.TEXT_LABEL_MAX_PX, base * t),
  note: (): number => VISUALIZER.TEXT_NOTE_PX,
};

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
 * before the canvas scrolls sideways. `maxFit` lets the boxes grow past the point where the largest value reaches
 * its 26px cap (the text stays there): for a drawing of few rows on a wide, short canvas, which would not fill it.
 */
export function useWrapFill(
  heightAt: (fit: number, width: number) => number,
  options: { smallestPx: number; largestPx: number; minFit?: number; maxFit?: number; insetX?: number; insetY?: number; widthAt?: (fit: number) => number },
): { fit: number; text: number } {
  const canvas = useCanvasSize();
  const bounds = textScaleBounds(options.smallestPx, options.largestPx);
  const min = options.minFit ?? bounds.min;
  const top = Math.max(bounds.max, options.maxFit ?? 0);
  const max = Math.max(min, canvas.phone ? Math.min(top, VISUALIZER.PHONE_SCALE_MAX) : top);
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
