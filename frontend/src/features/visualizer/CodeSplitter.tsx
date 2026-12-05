import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { VISUALIZER } from '../../config/constants';
import styles from './CodeSplitter.module.css';

const { CODE_MIN_PX, STAGE_MIN_PX, SPLITTER_PX, CODE_STEP_PX, CODE_WIDTH_KEY } = VISUALIZER;

const readWidth = (): number | null => {
  try {
    const value = Number(localStorage.getItem(CODE_WIDTH_KEY));
    return Number.isFinite(value) && value >= CODE_MIN_PX ? Math.round(value) : null;
  } catch {
    return null;
  }
};

const writeWidth = (value: number | null) => {
  try {
    if (value === null) localStorage.removeItem(CODE_WIDTH_KEY);
    else localStorage.setItem(CODE_WIDTH_KEY, String(value));
  } catch {
    /* storage unavailable */
  }
};

/** The code column's chosen width in the wide layout, or null while it fits the code. Kept across visits. */
export function useCodeWidth(): [number | null, (width: number | null) => void] {
  const [width, setWidth] = useState(readWidth);
  const change = (next: number | null) => {
    setWidth(next);
    writeWidth(next);
  };
  return [width, change];
}

/**
 * The layout's style for a chosen width. The CSS clamp keeps the stage at least STAGE_MIN_PX wide when the
 * viewer later gets narrower (a smaller window, a wider sidebar) than when the width was chosen.
 */
export function codeColumnStyle(width: number | null): CSSProperties | undefined {
  if (width === null) return undefined;
  return {
    '--viz-code-col': `clamp(${CODE_MIN_PX}px, ${width}px, calc(100% - ${STAGE_MIN_PX + SPLITTER_PX}px))`,
  } as CSSProperties;
}

/** The code column's bounds in a layout this wide. */
function bounds(layoutWidth: number) {
  const max = Math.max(CODE_MIN_PX, layoutWidth - STAGE_MIN_PX - SPLITTER_PX);
  return { min: CODE_MIN_PX, max };
}

/** The rendered width of an element, following its resizes. */
function useWidthOf(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    setWidth(Math.round(element.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setWidth(Math.round(element.getBoundingClientRect().width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/**
 * The handle between the stage and the code column (wide layout only; hidden below it). Drag it, or focus it and use
 * the arrows (Left widens the code, Right narrows it, Home and End go to the bounds); double-click or Enter makes the
 * column fit the code again.
 */
export function CodeSplitter({
  layoutRef,
  sideRef,
  onChange,
}: {
  layoutRef: RefObject<HTMLElement | null>;
  sideRef: RefObject<HTMLElement | null>;
  onChange: (width: number | null) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const current = useWidthOf(sideRef);
  const { min, max } = bounds(useWidthOf(layoutRef));
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  const resizeTo = (next: number) => {
    change.current(Math.round(Math.min(max, Math.max(min, next))));
  };
  const resize = useRef(resizeTo);
  useEffect(() => {
    resize.current = resizeTo;
  });

  useEffect(() => {
    if (!dragging) return undefined;
    const move = (event: PointerEvent) => {
      const layout = layoutRef.current;
      if (!layout) return;
      // The handle follows the pointer: the code column is what lies right of it.
      resize.current(layout.getBoundingClientRect().right - event.clientX - SPLITTER_PX / 2);
    };
    const stop = () => setDragging(false);
    const { cursor, userSelect } = document.body.style;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      document.body.style.cursor = cursor;
      document.body.style.userSelect = userSelect;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, [dragging, layoutRef]);

  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowLeft') resizeTo(current + CODE_STEP_PX);
    else if (event.key === 'ArrowRight') resizeTo(current - CODE_STEP_PX);
    else if (event.key === 'Home') resizeTo(min);
    else if (event.key === 'End') resizeTo(max);
    else if (event.key === 'Enter') onChange(null);
    else return;
    // Also keeps the viewer's step shortcuts (arrows, Home, End) from firing.
    event.preventDefault();
  };

  return (
    // A focusable separator with a value is the WAI-ARIA window-splitter pattern: interactive by definition.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize code panel"
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.min(max, Math.max(min, current))}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- see above
      tabIndex={0}
      title="Drag to resize · double-click to fit the code"
      className={dragging ? `${styles.splitter} ${styles.dragging}` : styles.splitter}
      onPointerDown={(event) => {
        if (event.button > 0) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDoubleClick={() => onChange(null)}
      onKeyDown={onKeyDown}
    />
  );
}
