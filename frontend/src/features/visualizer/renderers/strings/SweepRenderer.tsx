import type { CSSProperties } from 'react';
import { FitSvg, vizFont } from '../../motion';
import { fillVars, roleSize, useWrapFill } from '../dp-search/fill';
import styles from './SweepRenderer.module.css';

export interface SweepEvent {
  x: number;
  /** 0 = an interval starts, 1 = an interval ends (the lesson's pair<position, type>). */
  type: 0 | 1;
  /** Chip text; defaults to "(x,type)". */
  label?: string;
}

export interface SweepView {
  intervals: { l: number; r: number }[];
  /** How many intervals have been read so far (they appear one by one). */
  shown: number;
  /** The event list as it stands: unsorted while reading, sorted after the sort. */
  events: SweepEvent[];
  sorted: boolean;
  /** Index of the event just handled, -1 before the sweep starts. */
  processed: number;
  /** Where the sweep line stands; null before the sweep. */
  sweepX: number | null;
  cur: number;
  best: number;
  /** Per interval: not started, open at the sweep line, or already ended. */
  states: ('future' | 'active' | 'done')[];
  /** Counters under the drawing; defaults to cur and best. */
  counters?: { label: string; value: number }[];
  /** The stretch between two events that was just added to `covered`. */
  gap?: [number, number] | null;
  /** A short text after each interval's bar (the room it was given). */
  labels?: (string | number | null)[];
  /** Sets the sweep keeps, drawn as chips (the free rooms). */
  sets?: { name: string; items: number[] }[];
  /** Query points on the axis; `answer` is null until the sweep reaches them. */
  queries?: { x: number; id: number; answer: number | null }[];
  /** View only: where every query will stand (queries appear one by one), so the drawing's size and label rows hold for the whole trace. `id` indexes it. */
  queryXs?: number[];
  /** View only: how many sets the sweep will show (they appear once it starts), so room is kept for them. */
  setSlots?: number;
  /**
   * View only (withSweepReserve): the chip lengths (characters) of the trace's event list, longest first, the longest
   * of each rank over every step. The drawing is sized for them and keeps their room before the events are read, so
   * neither its scale nor its height changes from step to step.
   */
  eventChars?: number[];
}

const eventText = (e: SweepEvent) => e.label ?? `(${e.x},${e.type})`;

/** Gives every step of a sweep trace the room of its event list at its longest (view only). */
export function withSweepReserve<S extends { view: SweepView }>(steps: S[]): S[] {
  const chars: number[] = [];
  for (const step of steps) {
    step.view.events.map((e) => eventText(e).length).sort((a, b) => b - a).forEach((n, i) => {
      chars[i] = Math.max(chars[i] ?? 0, n);
    });
  }
  for (const step of steps) step.view.eventChars = chars;
  return steps;
}

const hidden = { visibility: 'hidden' } as const;

const W = 360;
const PAD_L = 24;
const PAD_R = 20;
const ROW = 20;
const TOP = 28;

/** Estimated width of a "q3=2" label in viewBox units. */
const QLABEL = 40;

/** Puts each query label on the first row where it clears the previous one, so close points never overlap. */
export function queryRows(centres: number[]): number[] {
  const order = centres.map((_, i) => i).sort((p, q) => centres[p] - centres[q] || p - q);
  const rowEnd: number[] = [];
  const rows: number[] = centres.map(() => 0);
  for (const i of order) {
    let r = rowEnd.findIndex((end) => centres[i] - QLABEL / 2 >= end);
    if (r === -1) r = rowEnd.length;
    rowEnd[r] = centres[i] + QLABEL / 2;
    rows[i] = r;
  }
  return rows;
}

/**
 * Text roles (motion/text.ts): an event chip and a set's chip are 12px values; the axis numbers, the intervals'
 * numbers, the rooms, the queries and "x = 3" (12 units in the svg), the counters (cur = 2) and a set's name are 12px
 * labels, so a label never outgrows the chips (it stops at 16px, they grow on); "empty" is a note. The bars are the
 * drawing: the event list under them reads a step quieter.
 */
const CHIP_BASE = 12;
const SVG_LABEL = vizFont(CHIP_BASE);
const COUNTER_BASE = CHIP_BASE;
const COUNTER_FONT = vizFont(COUNTER_BASE);
const CHIP_FONT = vizFont(CHIP_BASE);

/** Size at box scale `f`, text scale `t` (CSS px) of what is under the svg: counters, sets, and the wrapping event chips (line height 1.3, set in the CSS). */
const LINE = 1.3;
const PAD_Y_PX = 24;
const PAD_X_PX = 16;
const EVENT_CHAR_EM = 0.6;

/** The drawing's height at box scale `fit` (text scale `t`) in a canvas `width` wide; Infinity when the svg alone is wider than the canvas. */
export function sweepHeightAt(svgH: number, eventChars: number[], sets: number, fit: number, width: number, t: number = fit): number {
  if ((W + PAD_X_PX) * fit > width) return Infinity;
  const chip = roleSize.value(CHIP_BASE, t);
  // The chips wrap within the svg's width (see .events).
  const inner = W * fit;
  let rows = eventChars.length > 0 ? 1 : 0;
  let used = 0;
  for (const chars of eventChars) {
    const w = chars * chip * EVENT_CHAR_EM + 12 * fit + 4 + 4 * fit;
    if (used > 0 && used + w > inner) {
      rows += 1;
      used = 0;
    }
    used += w;
  }
  const counters = 8 * fit + roleSize.label(COUNTER_BASE, t) * LINE;
  // A set is as tall with its chips as with its "empty" note (see .set).
  const set = 8 * fit + Math.max(chip, roleSize.note()) * LINE + 4;
  const eventRow = chip * LINE + 2 * fit + 4 + 4 * fit;
  return (PAD_Y_PX + svgH) * fit + counters + sets * set + (rows > 0 ? 8 * fit + rows * eventRow : 0);
}

/** The text scale at box scale `f`, as useWrapFill clamps it for the chips' base. */
const textAt = (f: number) => Math.min(26 / CHIP_BASE, Math.max(11 / CHIP_BASE, f));

/** Intervals as bars on a number line, event ticks on the axis, and the sweep line. */
export default function SweepRenderer({ view }: { view: SweepView }) {
  const { intervals, shown, events, sorted, processed, sweepX, cur, best, states, counters, gap, labels, sets, queries } = view;
  const maxX = Math.max(10, ...intervals.map((p) => p.r)) + 1;
  const sx = (x: number) => PAD_L + (x * (W - PAD_L - PAD_R)) / maxX;
  const clampX = (x: number, half: number) => Math.min(Math.max(x, half), W - half);
  // Label rows come from every query when the view lists them, so the drawing does not change size as queries appear.
  const layoutXs = view.queryXs ?? (queries ?? []).map((qr) => qr.x);
  const layoutRows = queryRows(layoutXs.map((x) => clampX(sx(x), QLABEL / 2)));
  const qRows = (queries ?? []).map((qr, qi) => layoutRows[view.queryXs ? qr.id : qi]);
  const axisY = TOP + intervals.length * ROW + 14 + 16 * Math.max(0, ...layoutRows);
  const unit = (W - PAD_L - PAD_R) / maxX;
  const labelEvery = unit >= 20 ? 1 : unit >= 10 ? 2 : 5;
  const H = axisY + 34;

  // The number of events is known from the intervals (two each) and the queries (one each).
  const eventCount = Math.max(events.length, 2 * intervals.length + (view.queryXs?.length ?? 0), view.eventChars?.length ?? 0);
  const eventChars = view.eventChars && view.eventChars.length >= eventCount
    ? view.eventChars
    : Array.from({ length: eventCount }, (_, i) => (events[i] ? eventText(events[i]).length : 7));
  const setSlots = Math.max(view.setSlots ?? 0, (sets ?? []).length);
  const scales = useWrapFill((fit, width) => sweepHeightAt(H, eventChars, setSlots, fit, width, textAt(fit)), {
    smallestPx: CHIP_BASE,
    largestPx: CHIP_BASE,
    // The svg's width binds too, on phones as well: it shrinks (to the 11px floor) before the canvas scrolls.
    widthAt: (fit) => (W + PAD_X_PX) * fit,
  });
  // Chips not read yet keep their room (invisible), the shortest lengths of the trace's list.
  const spareChips = eventChars.slice(events.length).reverse();
  const spareSets = setSlots - (sets ?? []).length;

  // An event is told by its chip text; two with the same text look the same, so they are told by their order.
  const eventKeys = events.map((e, i) => {
    const text = eventText(e);
    return `${text}#${events.slice(0, i).filter((o) => eventText(o) === text).length}`;
  });

  const stateOf = (idx: number): 'future' | 'active' | 'done' | 'unread' => (idx >= shown ? 'unread' : states[idx]);

  return (
    <div className={styles.root} style={fillVars(scales) as CSSProperties}>
      <FitSvg
        viewWidth={W}
        viewHeight={H}
        fit={{ min: scales.fit, max: scales.fit }}
        className={styles.svg}
        role="img"
        aria-label={`Sweep line over ${intervals.length} intervals`}
      >
        {Array.from({ length: maxX + 1 }, (_, x) => (
          <g key={x}>
            <line x1={sx(x)} x2={sx(x)} y1={axisY} y2={axisY + 4} className={styles.tick} />
            {x % labelEvery === 0 && (
              <text x={sx(x)} y={axisY + 18} textAnchor="middle" className={styles.label} data-viz-text="label" style={SVG_LABEL}>{x}</text>
            )}
          </g>
        ))}
        <line x1={sx(0)} x2={sx(maxX)} y1={axisY} y2={axisY} className={styles.axis} />
        {intervals.map((p, idx) => {
          const y = TOP + idx * ROW;
          const state = stateOf(idx);
          return (
            <g key={idx} data-testid="sweep-interval" data-state={state === 'unread' ? 'future' : state} opacity={state === 'unread' ? 0.15 : 1}>
              <line x1={sx(p.l)} x2={sx(p.r)} y1={y} y2={y} className={styles.bar} data-x2={sx(p.r)} data-y2={y} data-motion-key={`bar-${idx}`} data-motion-value={state} />
              <circle cx={sx(p.l)} cy={y} r={4} className={styles.end} />
              <circle cx={sx(p.r)} cy={y} r={4} className={styles.end} />
              <text x={sx(p.l) - 8} y={y + 4} textAnchor="end" className={styles.label} data-viz-text="label" style={SVG_LABEL}>{idx + 1}</text>
              {labels && labels[idx] !== null && labels[idx] !== undefined && idx < shown && (
                <text x={sx(p.r) + 8} y={y + 4} className={styles.roomLabel} data-viz-text="label" style={SVG_LABEL} data-testid="sweep-label" data-motion-key={`room-${idx}`} data-motion-value={String(labels[idx])}>{labels[idx]}</text>
              )}
            </g>
          );
        })}
        {gap && gap[1] > gap[0] && (
          <line x1={sx(gap[0])} x2={sx(gap[1])} y1={axisY} y2={axisY} className={styles.gap} data-testid="sweep-gap" data-x2={sx(gap[1])} data-y2={axisY} data-motion-key="gap" />
        )}
        {(queries ?? []).map((qr, qi) => (
          <g key={qr.id} data-testid="sweep-query" data-state={qr.answer === null ? 'pending' : 'answered'}>
            <path d={`M${sx(qr.x)} ${axisY - 7} l5 7 l-5 7 l-5 -7 z`} className={styles.query} data-motion-key={`query-${qr.id}`} data-motion-value={qr.answer === null ? 'pending' : 'answered'} />
            <text
              x={clampX(sx(qr.x), QLABEL / 2)}
              y={axisY - 11 - 16 * qRows[qi]}
              textAnchor="middle"
              className={styles.queryLabel}
              data-viz-text="label"
              style={SVG_LABEL}
              data-testid="sweep-query-label"
              data-row={qRows[qi]}
              data-motion-key={`query-label-${qr.id}`}
              data-motion-value={String(qr.answer ?? '')}
              data-x={clampX(sx(qr.x), QLABEL / 2)}
            >
              {`q${qr.id}`}{qr.answer === null ? '' : `=${qr.answer}`}
            </text>
          </g>
        ))}
        {sweepX !== null && (
          <g data-testid="sweep-position" data-x={sweepX}>
            <line x1={sx(sweepX)} x2={sx(sweepX)} y1={TOP - 14} y2={axisY} className={styles.sweep} data-x2={sx(sweepX)} data-y2={axisY} data-motion-key="sweep-line" />
            <text x={clampX(sx(sweepX), 26)} y={TOP - 18} textAnchor="middle" className={styles.sweepLabel} data-viz-text="label" style={SVG_LABEL} data-motion-key="sweep-label">x = {sweepX}</text>
          </g>
        )}
      </FitSvg>
      <div className={styles.counters} data-testid="sweep-counters" data-viz-text="label" style={COUNTER_FONT}>
        {(counters ?? [{ label: 'cur', value: cur }, { label: 'best', value: best }]).map((c) => (
          <span key={c.label}>{c.label} = {c.value}</span>
        ))}
      </div>
      {(sets ?? []).map((st) => (
        <div key={st.name} className={styles.set} data-testid="sweep-set">
          <span data-viz-text="label" style={CHIP_FONT}>{st.name}</span>
          {st.items.length === 0 && <i data-viz-text="note">empty</i>}
          {st.items.map((it) => <b key={it} data-motion-key={`${st.name}-${it}`} data-viz-text="value" style={CHIP_FONT}>{it}</b>)}
        </div>
      ))}
      {Array.from({ length: spareSets }, (_, i) => (
        <div key={`spare-${i}`} className={styles.set} aria-hidden="true" style={hidden}>
          <span data-viz-text="label" style={CHIP_FONT}>set</span>
          <b data-viz-text="value" style={CHIP_FONT}>0</b>
        </div>
      ))}
      <ul className={styles.events} aria-label="Events (position, type)" style={{ width: Math.round(W * scales.fit) }}>
        {eventKeys.map((key, i) => {
          const e = events[i];
          const state = !sorted ? 'next' : i < processed ? 'done' : i === processed ? 'current' : 'next';
          return (
            <li
              key={key}
              className={styles.event}
              data-testid="sweep-event"
              data-state={state}
              data-type={e.type}
              data-motion-key={`event-${key}`}
              data-motion-value={state}
              data-viz-text="value"
              style={CHIP_FONT}
            >
              {eventText(e)}
            </li>
          );
        })}
        {spareChips.map((chars, i) => (
          <li key={`spare-${i}`} className={styles.event} aria-hidden="true" data-viz-text="value" style={{ ...CHIP_FONT, ...hidden }}>
            {'0'.repeat(chars)}
          </li>
        ))}
      </ul>
    </div>
  );
}
