/**
 * Phase 3 engine: drawings that fill the canvas, and step motion. Renderers use `useCanvasSize` /
 * `useFitScale` / `FitSvg` (or `var(--viz-scale)` in CSS) to size themselves, and put
 * `data-motion-key` / `data-motion-value` / `data-motion-scope` on what moves or changes. The Viewer
 * provides CanvasSizeContext and wraps every renderer in a MotionLayer.
 */
export {
  CanvasSizeContext,
  UNMEASURED_CANVAS,
  canvasScale,
  fitScale,
  textScaleBounds,
  useCanvasSize,
  useFitScale,
  type CanvasSize,
  type FitOptions,
} from './canvasSize';
export { FitSvg, type FitSvgProps } from './FitSvg';
export { VIZ_TEXT, vizFont, type VizTextRole } from './text';
export { MotionLayer, MOTION_KEY, MOTION_SCOPE, MOTION_VALUE, type MotionLayerProps } from './MotionLayer';
export { commonShift, motionDuration, planMotion, shouldAnimate, layerResized, type Navigation, type PlanOptions, type Shift } from './motionLogic';
export { useMeasureCanvas } from './useMeasureCanvas';
