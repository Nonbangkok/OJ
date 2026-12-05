import { createContext, useContext } from 'react';
import { VISUALIZER } from '../../../config/constants';

/**
 * The canvas a renderer draws in, as the Viewer measures it: its content box in CSS px and the
 * canvas scale. `phone` is the phone layout, where the canvas height follows the drawing, so only
 * the width bounds a drawing there.
 */
export interface CanvasSize {
  width: number;
  height: number;
  scale: number;
  phone: boolean;
}

/** Before the first measurement, and outside a Viewer (renderer tests): drawings keep their natural size. */
export const UNMEASURED_CANVAS: CanvasSize = { width: 0, height: 0, scale: 1, phone: false };

const clamp = (lo: number, v: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The canvas scale (`--viz-scale`): 1 at the reference canvas, growing with it up to a cap. */
export function canvasScale(width: number, height: number, phone: boolean): number {
  if (!(width > 0)) return 1;
  if (phone) return clamp(1, width / VISUALIZER.PHONE_SCALE_BASE_WIDTH, VISUALIZER.PHONE_SCALE_MAX);
  if (!(height > 0)) return 1;
  return clamp(1, Math.min(width / VISUALIZER.SCALE_BASE_WIDTH, height / VISUALIZER.SCALE_BASE_HEIGHT), VISUALIZER.SCALE_MAX);
}

export const CanvasSizeContext = createContext<CanvasSize>(UNMEASURED_CANVAS);

/** The canvas the current renderer draws in (UNMEASURED_CANVAS outside a Viewer). */
export function useCanvasSize(): CanvasSize {
  return useContext(CanvasSizeContext);
}

export interface FitOptions {
  /** The readable minimum: never smaller than this. A drawing that needs less keeps it and the canvas scrolls. Default 1. */
  min?: number;
  /** Never larger than this. Default VISUALIZER.SCALE_MAX (2.25). */
  max?: number;
  /** Canvas px the drawing leaves free across / down at any scale (its own padding, a caption). Default 0. */
  insetX?: number;
  insetY?: number;
  /** 'width': only the canvas width bounds the drawing (a part of a taller drawing). Default 'both'; phones always use 'width'. */
  axis?: 'both' | 'width';
}

/**
 * The scale at which a drawing of `natural` size (CSS px at scale 1) is the largest that fits the
 * canvas, within [min, max]. On phones only the width bounds it, and it grows at most to
 * PHONE_SCALE_MAX, like the canvas scale. 1 while the canvas is unmeasured.
 */
export function fitScale(natural: { width: number; height: number }, canvas: CanvasSize, options: FitOptions = {}): number {
  const { min = 1, max = VISUALIZER.SCALE_MAX, insetX = 0, insetY = 0, axis = 'both' } = options;
  if (!(canvas.width > 0) || !(natural.width > 0) || !(natural.height > 0)) return 1;
  const byWidth = (canvas.width - insetX) / natural.width;
  const byHeight = canvas.phone || axis === 'width' || !(canvas.height > 0) ? Infinity : (canvas.height - insetY) / natural.height;
  // Two decimals: a sub-pixel change of the canvas does not re-lay the drawing out.
  const cap = canvas.phone ? Math.min(max, VISUALIZER.PHONE_SCALE_MAX) : max;
  return clamp(min, Math.floor(Math.min(byWidth, byHeight) * 100) / 100, Math.max(min, cap));
}

/**
 * Scale bounds that keep text between VISUALIZER.TEXT_MIN_PX and TEXT_MAX_PX: `smallestPx` is the drawing's smallest
 * scaled text (value or label) and `largestPx` its largest value text, at scale 1. Labels and notes cap themselves
 * (motion/text.ts), so they do not bound the drawing's growth.
 */
export function textScaleBounds(smallestPx: number, largestPx: number, max: number = VISUALIZER.SCALE_MAX): { min: number; max: number } {
  return {
    min: VISUALIZER.TEXT_MIN_PX / smallestPx,
    max: Math.min(max, VISUALIZER.TEXT_MAX_PX / largestPx),
  };
}

/** fitScale against the current canvas. */
export function useFitScale(naturalWidth: number, naturalHeight: number, options: FitOptions = {}): number {
  const canvas = useCanvasSize();
  return fitScale({ width: naturalWidth, height: naturalHeight }, canvas, options);
}
