import type { CSSProperties } from 'react';
import { VISUALIZER } from '../../../../config/constants';
import { FitSvg, textScaleBounds, useCanvasSize, useFitScale, vizFont } from '../../motion';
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

/** The number line's viewBox width; its height follows the labels' size (answerLineGeometry). */
export const VIEW_BOX = { width: 440 } as const;

/** The line's labels (mid, lo, hi and their numbers) at fit 1, in drawing units: 15. They stop at 16px (a label). */
export const FONT_SIZE = 15;
/** Average glyph width of the labels, as a fraction of their size. */
const GLYPH = 0.62;

/**
 * The table's text at fit 1 (CSS px): values (t, T / t, the verdict) 15, the head and the machine numbers 13, the
 * made = .. line 14. The values grow with the drawing up to TEXT_MAX_PX; everything else is a label or a note.
 */
const TABLE_VALUE = 15;
const VALUE_FONT = vizFont(TABLE_VALUE);
const HEAD_FONT = vizFont(13);
const TOTAL_FONT = vizFont(14);
const LINE_FONT = vizFont(FONT_SIZE);

/**
 * Size at scale 1 (CSS px) of what sits around the line, matching AnswerSearchRenderer.module.css (which sets the
 * line heights these assume). What grows with the drawing: the line's shapes (answerLineGeometry's `grow`) and the
 * table's margin and rows (TABLE_GROW_PX, TABLE_ROW_PX for each machine and the total). What does not: the legend
 * (13px notes), the table's caption (a note), the head row's labels and every row's 1px border.
 */
export const ANSWER_LAYOUT = {
  /** One line of the legend, and its margin. LEGEND_WIDTH_PX: how wide the legend is on one line (it wraps under it). */
  LEGEND_LINE_PX: 20,
  LEGEND_MARGIN_PX: 8,
  LEGEND_WIDTH_PX: 600,
  /** The table's top margin and the cell padding of its head row. */
  TABLE_GROW_PX: 16,
  /** A row of values: 15px text, line height 1.25, 2px padding above and below. */
  TABLE_ROW_PX: 23,
  /** The caption (a 13px note and its padding) and the head row's labels at their 16px cap. */
  TABLE_FIXED_PX: 24 + 20,
  /** The table's width at fit 1: three columns of 15px values; never wider than the line. */
  TABLE_WIDTH_PX: 320,
  /** The root's own padding: it does not scale. */
  PAD_X_PX: 16,
  PAD_Y_PX: 24,
} as const;

/** The labels' size in drawing units at this fit: 15, less once 15 units would pass the 16px label cap. */
export function lineLabelUnits(fit: number): number {
  return Math.min(FONT_SIZE, VISUALIZER.TEXT_LABEL_MAX_PX / Math.max(fit, 1e-6));
}

/**
 * The number line's layout for labels of `units` drawing units and a range whose right end is `max`. Top to bottom:
 * the mid (or answer) label, its pointer, the line with its ticks, the lo / hi names and values, the tested mids.
 * The side margins hold the lo and hi labels (as many characters as `max` has). `grow`: the height without the
 * labels, which grows with the drawing; the labels add `perUnit` drawing units per unit of their size.
 */
export function answerLineGeometry(max: number, units: number = FONT_SIZE) {
  const chars = Math.max(2, String(max).length);
  const charW = units * GLYPH;
  const x0 = 6 + chars * charW;
  const topBox = 3;
  const lineY = topBox + 1.2 * units + 20;
  const nameTop = lineY + 10;
  const probeY = nameTop + 2.4 * units + 6.5;
  const height = probeY + 8;
  return {
    x0,
    x1: VIEW_BOX.width - x0,
    charW,
    lineY,
    topBaseline: topBox + 0.95 * units,
    topBox: [topBox, topBox + 1.2 * units] as const,
    nameBaseline: nameTop + 0.95 * units,
    valueBaseline: nameTop + 2.15 * units,
    labelBox: [nameTop, nameTop + 2.4 * units] as const,
    probeY,
    height,
    grow: height - 3.6 * units,
    perUnit: 3.6,
  };
}

export interface Box {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

type Geometry = ReturnType<typeof answerLineGeometry>;

const scaleOn = (g: Geometry, v: number, max: number) => g.x0 + (Math.max(0, Math.min(v, max)) / Math.max(1, max)) * (g.x1 - g.x0);

/** A label centred on x, nudged to stay inside the box; returns where its text is centred. */
function centred(g: Geometry, x: number, chars: number): { cx: number; w: number } {
  const w = chars * g.charW;
  return { cx: Math.min(Math.max(x, 4 + w / 2), VIEW_BOX.width - 4 - w / 2), w };
}

/** Every box the drawing occupies at labels of `units` drawing units, so a test can check that it all fits the viewBox. */
export function layoutAnswerLine(view: AnswerSearchView, units: number = FONT_SIZE): Box[] {
  const { max, lo, hi, mid, history, answer } = view;
  const g = answerLineGeometry(max, units);
  const boxes: Box[] = [{ id: 'track', x0: g.x0, y0: g.lineY - 8, x1: g.x1, y1: g.lineY + 8 }];
  const loLabelW = Math.max(2, String(lo).length) * g.charW;
  const hiLabelW = Math.max(2, String(hi).length) * g.charW;
  const xl = scaleOn(g, lo, max);
  const xh = scaleOn(g, hi, max);
  boxes.push({ id: 'label-lo', x0: xl - loLabelW, y0: g.labelBox[0], x1: xl, y1: g.labelBox[1] });
  boxes.push({ id: 'label-hi', x0: xh, y0: g.labelBox[0], x1: xh + hiLabelW, y1: g.labelBox[1] });
  const top = answer ?? mid;
  if (top !== null) {
    const text = `${answer !== null ? 'answer' : 'mid'} = ${top}`;
    const { cx, w } = centred(g, scaleOn(g, top, max), text.length);
    boxes.push({ id: 'label-top', x0: cx - w / 2, y0: g.topBox[0], x1: cx + w / 2, y1: g.topBox[1] });
    boxes.push({ id: 'pointer-top', x0: scaleOn(g, top, max) - 5, y0: g.lineY - 18, x1: scaleOn(g, top, max) + 5, y1: g.lineY - 8 });
  }
  history.forEach((p, k) => {
    const x = scaleOn(g, p.value, max);
    boxes.push({ id: `probe-${k}`, x0: x - 5, y0: g.probeY - 5, x1: x + 5, y1: g.probeY + 5 });
  });
  return boxes;
}

const PLACEHOLDER_ROW: CheckRow = { t: 0, made: null, state: 'pending' };
const BLANK = ' ';

/** The ok(T) table. `hidden`: an invisible stand-in of the same size, with no keys and nothing for assistive tech. */
function CheckTable({ check, width, hidden = false }: { check: NonNullable<AnswerSearchView['check']>; width: number; hidden?: boolean }) {
  return (
    <table
      className={styles.check}
      aria-label={hidden ? undefined : `ok(${check.T}) machine by machine`}
      aria-hidden={hidden || undefined}
      // The same width whatever T is: the cells keep their place from one check to the next.
      style={{ width, visibility: hidden ? 'hidden' : undefined }}
    >
      <caption className={styles.caption} data-viz-text="note">{`ok(${check.T}): items made in ${check.T} seconds`}</caption>
      <thead>
        <tr>
          <th scope="col" data-viz-text="label" style={HEAD_FONT}>machine</th>
          <th scope="col" data-viz-text="label" style={HEAD_FONT}>t</th>
          <th scope="col" data-viz-text="label" style={HEAD_FONT}>{`${check.T} / t`}</th>
        </tr>
      </thead>
      <tbody>
        {check.rows.map((row, i) => (
          <tr key={i} data-testid={hidden ? undefined : 'check-row'} data-state={row.state}>
            <th scope="row" data-viz-text="label" style={HEAD_FONT}>{i + 1}</th>
            <td data-viz-text="value" style={VALUE_FONT}>{hidden ? BLANK : row.t}</td>
            {hidden ? (
              <td data-viz-text="value" style={VALUE_FONT}>{BLANK}</td>
            ) : (
              <td data-motion-key={`made-${i}`} data-motion-value={String(row.made)} data-viz-text="value" style={VALUE_FONT}>
                {row.made === null ? BLANK : row.made}
              </td>
            )}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr data-testid={hidden ? undefined : 'check-total'} data-verdict={check.verdict === null ? 'pending' : String(check.verdict)}>
          <th scope="row" colSpan={2} data-viz-text="label" style={TOTAL_FONT}>{`made = ${check.total}, M = ${check.goal}`}</th>
          {hidden ? (
            <td data-viz-text="value" style={VALUE_FONT}>{BLANK}</td>
          ) : (
            // A blank (not empty) cell while there is no verdict: the row is as tall before the verdict as after it.
            <td data-motion-key="verdict" data-motion-value={String(check.verdict)} data-viz-text="value" style={VALUE_FONT}>
              {check.verdict === null ? BLANK : check.verdict ? 'true' : 'false'}
            </td>
          )}
        </tr>
      </tfoot>
    </table>
  );
}

/** A small icon for the legend, about as tall as its 13px word. */
function LegendIcon({ kind }: { kind: 'false' | 'unknown' | 'true' | 'probes' }) {
  if (kind === 'probes') {
    return (
      <svg className={styles.legendIcon} viewBox="0 0 24 12" width={24} height={12} aria-hidden="true">
        <circle className={styles.probeFalse} cx={6} cy={6} r={4} />
        <circle className={styles.probeTrue} cx={18} cy={6} r={4} />
      </svg>
    );
  }
  const cls = kind === 'false' ? styles.zoneFalse : kind === 'unknown' ? styles.zoneUnknown : styles.zoneTrue;
  return (
    <svg className={styles.legendIcon} viewBox="0 0 22 12" width={22} height={12} aria-hidden="true">
      <line className={cls} x1={1} x2={21} y1={6} y2={6} />
    </svg>
  );
}

export default function AnswerSearchRenderer({ view }: { view: AnswerSearchView }) {
  const { max, lo, hi, mid, history, check, answer } = view;
  const canvas = useCanvasSize();
  const machines = view.machines ?? check?.rows.length ?? 0;
  // The legend is 13px whatever the fit: one line on a wide canvas, more where it wraps.
  const legendLines = canvas.width > 0 ? Math.max(1, Math.ceil(ANSWER_LAYOUT.LEGEND_WIDTH_PX / (canvas.width - ANSWER_LAYOUT.PAD_X_PX))) : 1;
  const legendPx = legendLines * ANSWER_LAYOUT.LEGEND_LINE_PX + ANSWER_LAYOUT.LEGEND_MARGIN_PX;
  const line = answerLineGeometry(max);
  // The rows that grow: one per machine and the total.
  const tableRows = machines > 0 ? machines + 1 : 0;
  // Only the shapes and the values grow with the fit; labels stop at 16px and notes stay 13px, so their room is an
  // inset at that size (an upper bound: at a small fit they take less).
  const fit = useFitScale(VIEW_BOX.width, line.grow + (machines > 0 ? ANSWER_LAYOUT.TABLE_GROW_PX + tableRows * ANSWER_LAYOUT.TABLE_ROW_PX : 0), {
    ...textScaleBounds(FONT_SIZE, TABLE_VALUE),
    insetX: ANSWER_LAYOUT.PAD_X_PX,
    insetY:
      ANSWER_LAYOUT.PAD_Y_PX +
      legendPx +
      line.perUnit * VISUALIZER.TEXT_LABEL_MAX_PX +
      (machines > 0 ? ANSWER_LAYOUT.TABLE_FIXED_PX + tableRows + 1 : 0),
  });
  const g = answerLineGeometry(max, lineLabelUnits(fit));
  const tableWidth = Math.round(Math.min(VIEW_BOX.width * fit, ANSWER_LAYOUT.TABLE_WIDTH_PX * Math.max(1, fit)));
  const xl = scaleOn(g, lo, max);
  const xh = scaleOn(g, hi, max);
  const top = answer ?? mid;
  const topText = top === null ? '' : `${answer !== null ? 'answer' : 'mid'} = ${top}`;
  const topPos = top === null ? null : centred(g, scaleOn(g, top, max), topText.length);

  return (
    // The table's text never shrinks below its fit-1 size (--viz-fit-text); the line's labels follow the svg's fit.
    <div className={styles.root} style={{ '--viz-fit': fit, '--viz-fit-text': Math.max(1, fit) } as CSSProperties}>
      <div className={styles.legend} data-viz-text="note">
        <span className={styles.legendItem}>
          <LegendIcon kind="false" />
          ok = false
        </span>
        <span className={styles.legendItem}>
          <LegendIcon kind="unknown" />
          not known yet
        </span>
        <span className={styles.legendItem}>
          <LegendIcon kind="true" />
          ok = true
        </span>
        <span className={styles.legendItem}>
          <LegendIcon kind="probes" />
          tested mid: false, true
        </span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={VIEW_BOX.width}
        viewHeight={g.height}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`Answer range from 0 to ${max}: lo = ${lo}, hi = ${hi}${mid === null ? '' : `, mid = ${mid}`}`}
      >
        {lo > 0 && <line className={styles.zoneFalse} data-testid="zone-false" data-motion-key="zone-false" x1={g.x0} x2={xl} y1={g.lineY} y2={g.lineY} />}
        {hi < max && <line className={styles.zoneTrue} data-testid="zone-true" data-motion-key="zone-true" x1={xh} x2={g.x1} y1={g.lineY} y2={g.lineY} />}
        <line className={styles.zoneUnknown} data-testid="zone-unknown" data-motion-key="zone-unknown" x1={xl} x2={Math.max(xh, xl + 3)} y1={g.lineY} y2={g.lineY} />
        <line className={styles.tick} data-motion-key="tick-lo" x1={xl} x2={xl} y1={g.lineY - 8} y2={g.lineY + 8} />
        <line className={styles.tick} data-motion-key="tick-hi" x1={xh} x2={xh} y1={g.lineY - 8} y2={g.lineY + 8} />

        {top !== null && topPos && (
          <g data-testid={answer !== null ? 'answer-marker' : 'mid-marker'} data-motion-key="mid-marker" className={answer !== null ? styles.answer : styles.mid}>
            <text x={topPos.cx} y={g.topBaseline} textAnchor="middle" className={styles.topLabel} data-viz-text="label" style={LINE_FONT}>
              {topText}
            </text>
            <path d={`M${scaleOn(g, top, max)} ${g.lineY - 8} l-5 -10 h10 z`} />
          </g>
        )}

        <g className={styles.endLabel} data-motion-key="label-lo">
          <text x={xl} y={g.nameBaseline} textAnchor="end" className={styles.name} data-viz-text="label" style={LINE_FONT}>
            lo
          </text>
          <text x={xl} y={g.valueBaseline} textAnchor="end" data-viz-text="label" style={LINE_FONT}>
            {lo}
          </text>
        </g>
        <g className={styles.endLabel} data-motion-key="label-hi">
          <text x={xh} y={g.nameBaseline} textAnchor="start" className={styles.name} data-viz-text="label" style={LINE_FONT}>
            hi
          </text>
          <text x={xh} y={g.valueBaseline} textAnchor="start" data-viz-text="label" style={LINE_FONT}>
            {hi}
          </text>
        </g>

        {history.map((p, k) => (
          <circle
            key={k}
            className={p.ok ? styles.probeTrue : styles.probeFalse}
            data-testid="probe"
            data-ok={String(p.ok)}
            data-motion-key={`probe-${k}`}
            cx={scaleOn(g, p.value, max)}
            cy={g.probeY}
            r={4.5}
          />
        ))}
      </FitSvg>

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
