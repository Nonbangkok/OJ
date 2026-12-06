import type { CSSProperties } from 'react';

/**
 * Canvas text roles: put `data-viz-text="value" | "label" | "note"` on every piece of text a renderer draws (on the
 * text itself or on an element around it). The role decides the rendered size (MotionLayer.module.css):
 *
 * - `value`: text inside a shape (a cell's number, a node's id). Grows with the drawing, at most VISUALIZER.TEXT_MAX_PX.
 * - `label`: text attached to the drawing (an index, a pointer name, an axis tick, an edge weight, a readout such as
 *   `total = 14`). Grows with it, at most VISUALIZER.TEXT_LABEL_MAX_PX.
 * - `note`: a caption, a legend, an explanation. VISUALIZER.TEXT_NOTE_PX at every size, like the page's own text.
 *
 * The base size (at fit 1) is `--viz-font`: `style={vizFont(12)}`. Without it a value is 14px and a label 12px in
 * HTML; in an svg both take the size they inherit (the svg's `fontSize`).
 */
export type VizTextRole = 'value' | 'label' | 'note';

export const VIZ_TEXT = 'data-viz-text';

/** The base size of a role element at fit 1: CSS px in HTML, drawing units in an svg. */
export function vizFont(size: number): CSSProperties {
  return { '--viz-font': `${size}px` } as CSSProperties;
}
