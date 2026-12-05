import fs from 'fs';
import path from 'path';
import { render } from '@testing-library/react';
import { VISUALIZER } from '../../../config/constants';
import { FitSvg, vizFont } from '../../../features/visualizer/motion';

const CSS = fs.readFileSync(path.resolve(__dirname, '../../../features/visualizer/motion/MotionLayer.module.css'), 'utf8');
const rule = (selector: string) => {
  const at = CSS.indexOf(`${selector} {`);
  expect(at).toBeGreaterThanOrEqual(0);
  return CSS.slice(at, CSS.indexOf('}', at));
};

describe('canvas text roles', () => {
  it('caps a value and a label, and fixes a note, at the sizes VISUALIZER gives (HTML and svg)', () => {
    expect(rule(".layer :global([data-viz-text='value'])")).toContain(`${VISUALIZER.TEXT_MAX_PX}px)`);
    expect(rule(".layer :global([data-viz-text='label'])")).toContain(`${VISUALIZER.TEXT_LABEL_MAX_PX}px)`);
    expect(rule(".layer :global([data-viz-text='note'])")).toContain(`font-size: ${VISUALIZER.TEXT_NOTE_PX}px;`);
    expect(rule(".layer :global(svg [data-viz-text='value'])")).toContain(`calc(${VISUALIZER.TEXT_MAX_PX}px / var(--viz-fit, 1))`);
    expect(rule(".layer :global(svg [data-viz-text='label'])")).toContain(`calc(${VISUALIZER.TEXT_LABEL_MAX_PX}px / var(--viz-fit, 1))`);
    expect(rule(".layer :global(svg [data-viz-text='note'])")).toContain(`calc(${VISUALIZER.TEXT_NOTE_PX}px / var(--viz-fit, 1))`);
  });

  it('keeps the base size out of inheritance', () => {
    expect(CSS).toMatch(/@property --viz-font \{\s*syntax: '\*';\s*inherits: false;/);
  });

  it('vizFont sets the base size as a length', () => {
    expect(vizFont(12)).toEqual({ '--viz-font': '12px' });
  });

  it('FitSvg tells its text the fit, in CSS px per drawing unit', () => {
    const { container } = render(
      <FitSvg viewWidth={100} viewHeight={50}>
        <text data-viz-text="label">x</text>
      </FitSvg>,
    );
    const svg = container.querySelector('svg') as SVGSVGElement;
    expect(svg.style.getPropertyValue('--viz-fit')).toBe(svg.getAttribute('data-fit-scale'));
  });
});
