import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';

/**
 * How much room a role text takes in an svg's drawing units at a fit (CSS px per unit). The roles cap the rendered
 * size (motion/text.ts), so on a large canvas a label is fewer units than its base: a renderer that sizes a column
 * or a margin from this gives the room it frees back to the drawing. The fit is constant over a trace (it depends on
 * the canvas and the trace's natural size only), so a layout built on it does not move between steps.
 */
export const labelUnits = (base: number, fit: number): number => Math.min(base, VISUALIZER.TEXT_LABEL_MAX_PX / fit);

export const valueUnits = (base: number, fit: number): number => Math.min(base, VISUALIZER.TEXT_MAX_PX / fit);

/** Average glyph width over font size for the mono face, rounded up. */
export const MONO_GLYPH = 0.62;

/** The width in drawing units of `chars` mono glyphs at `units` per em. */
export const monoWidth = (chars: number, units: number): number => chars * MONO_GLYPH * units;

/**
 * The px a one-line HTML readout row (a label at most TEXT_LABEL_MAX_PX, line height 1.25) and its gap take above
 * or below a drawing; a renderer adds it to its fit's insetY.
 */
export const READOUT_ROW_PX = Math.ceil(VISUALIZER.TEXT_LABEL_MAX_PX * 1.25) + 6;

/** The same for a one-line HTML note row (a legend or a caption, TEXT_NOTE_PX). */
export const NOTE_ROW_PX = Math.ceil(VISUALIZER.TEXT_NOTE_PX * 1.4) + 8;

/**
 * A bar's thickness from the label beside it: about 2.4 labels, within [min, max] units. On a small fit the label is
 * at its base and the bar at `max`; on a large one the label is capped and the bar thins towards `min`, so a bar is
 * never as thin as its label nor a slab next to it. Constant over a trace, like the fit.
 */
export const barHeight = (labelUnitsAtFit: number, min: number, max: number): number => Math.min(max, Math.max(min, 2.4 * labelUnitsAtFit));

/**
 * The style of an HTML readout row over an svg drawn `viewWidth` units wide at `fit`: as wide as the drawing, and
 * with the drawing's fit, so its labels grow like the svg's (to their 16px cap).
 */
export const readoutRow = (viewWidth: number, fit: number): CSSProperties =>
  ({ width: Math.round(viewWidth * fit), marginInline: 'auto', '--viz-fit': fit }) as CSSProperties;
