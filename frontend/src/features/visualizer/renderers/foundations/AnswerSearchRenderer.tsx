import type { CSSProperties } from 'react';
import { FitSvg, textScaleBounds, useFitScale } from '../../motion';
import styles from './AnswerSearchRenderer.module.css';

export interface CheckRow {
  /** The machine's time per item. */
  t: number;
  /** floor(T / t) once the loop has reached this machine, else null. */
  made: number | null;
  /** pending = not reached yet; skipped = the check returned true before reaching it. */
  state: 'pending' | 'current' | 'done' | 'skipped';
}

export interface AnswerSearchView {
  /** Right end of the scale: the first hi. */
  max: number;
  lo: number;
  hi: number;
  mid: number | null;
  /** Every mid already tested, with what ok(mid) said. */
  history: { value: number; ok: boolean }[];
  /** The work of the ok(T) call in progress; null outside a call. */
  check: { T: number; rows: CheckRow[]; total: number; goal: number; verdict: boolean | null } | null;
  /** Set on the last steps, once hi - lo = 1. */
  answer: number | null;
  /** How many machines the check walks over (a view-only size: the drawing reserves room for the table before it appears). */
  machines?: number;
}

export const VIEW_BOX = { width: 440, height: 124 } as const;

/**
 * Size at scale 1 (CSS px) of what sits around and under the line: two legend lines and the check table
 * (its top margin, a one-line caption, head, one row per machine, foot), matching AnswerSearchRenderer.module.css,
 * which sets the line heights these assume. The table is always there (hidden while no check runs).
 */
export const ANSWER_LAYOUT = {
  LEGENDS_PX: 52,
  TABLE_FIXED_PX: 84,
  TABLE_ROW_PX: 23,
  /** The root's own padding: it does not scale. */
  PAD_X_PX: 16,
  PAD_Y_PX: 24,
  /** Smallest and largest text at scale 1: the legends (12px) and the line's labels (15 units). */
  SMALLEST_PX: 12,
  LARGEST_PX: 15,
} as const;
const X0 = 44;
const X1 = 396;
const LINE_Y = 62;
/** Text is 15 units tall (see .svg in the CSS): 0.62 of that per character. */
export const FONT_SIZE = 15;
const CHAR_W = FONT_SIZE * 0.62;

export interface Box {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const scale = (v: number, max: number) => X0 + (Math.max(0, Math.min(v, max)) / Math.max(1, max)) * (X1 - X0);

/** A label centred on x, nudged to stay inside the box; returns where its text is centred. */
function centred(x: number, chars: number): { cx: number; w: number } {
  const w = chars * CHAR_W;
  return { cx: Math.min(Math.max(x, 4 + w / 2), VIEW_BOX.width - 4 - w / 2), w };
}

/** Every box the drawing occupies, so a test can check that it all fits the viewBox. */
export function layoutAnswerLine(view: AnswerSearchView): Box[] {
  const { max, lo, hi, mid, history, answer } = view;
  const boxes: Box[] = [{ id: 'track', x0: X0, y0: LINE_Y - 4, x1: X1, y1: LINE_Y + 4 }];
  const loLabelW = Math.max(2, String(lo).length) * CHAR_W;
  const hiLabelW = Math.max(2, String(hi).length) * CHAR_W;
  const xl = scale(lo, max);
  const xh = scale(hi, max);
  boxes.push({ id: 'label-lo', x0: xl - loLabelW, y0: 72, x1: xl, y1: 106 });
  boxes.push({ id: 'label-hi', x0: xh, y0: 72, x1: xh + hiLabelW, y1: 106 });
  const top = answer ?? mid;
  if (top !== null) {
    const text = `${answer !== null ? 'answer' : 'mid'} = ${top}`;
    const { cx, w } = centred(scale(top, max), text.length);
    boxes.push({ id: 'label-top', x0: cx - w / 2, y0: 21, x1: cx + w / 2, y1: 39 });
    boxes.push({ id: 'pointer-top', x0: scale(top, max) - 5, y0: 42, x1: scale(top, max) + 5, y1: 54 });
  }
  history.forEach((p, k) => {
    const x = scale(p.value, max);
    boxes.push({ id: `probe-${k}`, x0: x - 5, y0: 108, x1: x + 5, y1: 118 });
  });
  return boxes;
}

const PLACEHOLDER_ROW: CheckRow = { t: 0, made: null, state: 'pending' };

/** The ok(T) table. `hidden`: an invisible stand-in of the same size, with no keys and nothing for assistive tech. */
function CheckTable({ check, width, hidden = false }: { check: NonNullable<AnswerSearchView['check']>; width: number; hidden?: boolean }) {
  const blank = '\u00a0';
  return (
    <table
      className={styles.check}
      aria-label={hidden ? undefined : `ok(${check.T}) machine by machine`}
      aria-hidden={hidden || undefined}
      // As wide as the line above it, whatever T is: the cells keep their place from one check to the next.
      style={{ width, visibility: hidden ? 'hidden' : undefined }}
    >
      <caption className={styles.caption}>{`ok(${check.T}): how many items each machine makes in ${check.T} seconds`}</caption>
      <thead>
        <tr>
          <th scope="col">machine</th>
          <th scope="col">t</th>
          <th scope="col">{`${check.T} / t`}</th>
        </tr>
      </thead>
      <tbody>
        {check.rows.map((row, i) => (
          <tr key={i} data-testid={hidden ? undefined : 'check-row'} data-state={row.state}>
            <th scope="row">{i + 1}</th>
            <td>{hidden ? blank : row.t}</td>
            {hidden ? (
              <td>{blank}</td>
            ) : (
              <td data-motion-key={`made-${i}`} data-motion-value={String(row.made)}>{row.made === null ? '' : row.made}</td>
            )}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr data-testid={hidden ? undefined : 'check-total'} data-verdict={check.verdict === null ? 'pending' : String(check.verdict)}>
          <th scope="row" colSpan={2}>{`made = ${check.total}, M = ${check.goal}`}</th>
          {hidden ? (
            <td>{blank}</td>
          ) : (
            <td data-motion-key="verdict" data-motion-value={String(check.verdict)}>{check.verdict === null ? '' : check.verdict ? 'true' : 'false'}</td>
          )}
        </tr>
      </tfoot>
    </table>
  );
}

export default function AnswerSearchRenderer({ view }: { view: AnswerSearchView }) {
  const { max, lo, hi, mid, history, check, answer } = view;
  const machines = view.machines ?? check?.rows.length ?? 0;
  const naturalH =
    ANSWER_LAYOUT.LEGENDS_PX + VIEW_BOX.height + (machines > 0 ? ANSWER_LAYOUT.TABLE_FIXED_PX + machines * ANSWER_LAYOUT.TABLE_ROW_PX : 0);
  const fit = useFitScale(VIEW_BOX.width, naturalH, {
    ...textScaleBounds(ANSWER_LAYOUT.SMALLEST_PX, ANSWER_LAYOUT.LARGEST_PX),
    insetX: ANSWER_LAYOUT.PAD_X_PX,
    insetY: ANSWER_LAYOUT.PAD_Y_PX,
  });
  const tableWidth = Math.round(VIEW_BOX.width * fit);
  const xl = scale(lo, max);
  const xh = scale(hi, max);
  const top = answer ?? mid;
  const topText = top === null ? '' : `${answer !== null ? 'answer' : 'mid'} = ${top}`;
  const topPos = top === null ? null : centred(scale(top, max), topText.length);

  return (
    <div className={styles.root} style={{ '--viz-fit': fit } as CSSProperties}>
      <p className={styles.legend}>
        left of lo: ok = false (dashed) · between: not known yet (thick) · right of hi: ok = true (solid)
      </p>
      <FitSvg
        className={styles.svg}
        viewWidth={VIEW_BOX.width}
        viewHeight={VIEW_BOX.height}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`Answer range from 0 to ${max}: lo = ${lo}, hi = ${hi}${mid === null ? '' : `, mid = ${mid}`}`}
      >
        {lo > 0 && <line className={styles.zoneFalse} data-testid="zone-false" data-motion-key="zone-false" x1={X0} x2={xl} y1={LINE_Y} y2={LINE_Y} />}
        {hi < max && <line className={styles.zoneTrue} data-testid="zone-true" data-motion-key="zone-true" x1={xh} x2={X1} y1={LINE_Y} y2={LINE_Y} />}
        <line className={styles.zoneUnknown} data-testid="zone-unknown" data-motion-key="zone-unknown" x1={xl} x2={Math.max(xh, xl + 3)} y1={LINE_Y} y2={LINE_Y} />
        <line className={styles.tick} data-motion-key="tick-lo" x1={xl} x2={xl} y1={LINE_Y - 8} y2={LINE_Y + 8} />
        <line className={styles.tick} data-motion-key="tick-hi" x1={xh} x2={xh} y1={LINE_Y - 8} y2={LINE_Y + 8} />

        {top !== null && topPos && (
          <g data-testid={answer !== null ? 'answer-marker' : 'mid-marker'} data-motion-key="mid-marker" className={answer !== null ? styles.answer : styles.mid}>
            <text x={topPos.cx} y={36} textAnchor="middle" className={styles.topLabel}>{topText}</text>
            <path d={`M${scale(top, max)} 54 l-5 -10 h10 z`} />
          </g>
        )}

        <g className={styles.endLabel} data-motion-key="label-lo">
          <text x={xl} y={84} textAnchor="end" className={styles.name}>lo</text>
          <text x={xl} y={101} textAnchor="end">{lo}</text>
        </g>
        <g className={styles.endLabel} data-motion-key="label-hi">
          <text x={xh} y={84} textAnchor="start" className={styles.name}>hi</text>
          <text x={xh} y={101} textAnchor="start">{hi}</text>
        </g>

        {history.map((p, k) => (
          <circle
            key={k}
            className={p.ok ? styles.probeTrue : styles.probeFalse}
            data-testid="probe"
            data-ok={String(p.ok)}
            data-motion-key={`probe-${k}`}
            cx={scale(p.value, max)}
            cy={113}
            r={4.5}
          />
        ))}
      </FitSvg>
      <p className={styles.legend}>circles under the line: a tested mid, hollow = false, filled = true</p>

      {check ? (
        <CheckTable check={check} width={tableWidth} />
      ) : (
        // The table's room is kept for the whole trace (hidden while no check runs), so the drawing never re-centres
        // when a check starts or ends.
        machines > 0 && <CheckTable check={{ T: max, rows: Array.from({ length: machines }, () => PLACEHOLDER_ROW), total: max, goal: max, verdict: null }} width={tableWidth} hidden />
      )}
    </div>
  );
}
