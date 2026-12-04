import type { ReactNode, SVGProps } from 'react';
import { useFitScale, type FitOptions } from './canvasSize';

export interface FitSvgProps extends Omit<SVGProps<SVGSVGElement>, 'viewBox' | 'width' | 'height' | 'children'> {
  /** The drawing's viewBox size, in drawing units. */
  viewWidth: number;
  viewHeight: number;
  /** Scale bounds in CSS px per drawing unit (textScaleBounds gives them from the font sizes), and the canvas px the renderer keeps around the SVG. */
  fit?: FitOptions;
  children: ReactNode;
}

/**
 * An `<svg>` sized to the largest box that fits the canvas (CanvasSizeContext), between `fit.min`
 * and `fit.max` CSS px per drawing unit. Below `fit.min` it keeps that size and the canvas scrolls.
 * Outside a Viewer (unmeasured canvas) it is drawn at one CSS px per unit.
 */
export function FitSvg({ viewWidth, viewHeight, fit, children, style, ...rest }: FitSvgProps) {
  const scale = useFitScale(viewWidth, viewHeight, fit);
  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      width={Math.round(viewWidth * scale)}
      height={Math.round(viewHeight * scale)}
      preserveAspectRatio="xMidYMid meet"
      data-fit-scale={scale}
      style={{ display: 'block', flex: 'none', maxWidth: 'none', margin: '0 auto', ...style }}
      {...rest}
    >
      {children}
    </svg>
  );
}
