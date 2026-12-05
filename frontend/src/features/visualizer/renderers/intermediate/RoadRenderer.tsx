import { FitSvg, textScaleBounds, useFitScale, vizFont } from '../../motion';
import { READOUT_ROW_PX, readoutRow } from './textUnits';
import styles from './GreedyViews.module.css';

export type StationState = 'ahead' | 'current' | 'passed' | 'used';

export interface RoadView {
  target: number;
  reach: number;
  stops: number;
  stations: { x: number; f: number; state: StationState }[];
  axisMax: number;
}

const W = 440;
const X0 = 24;
const X1 = W - 24;
/** The band at the top for "D = target"; the fuel amounts stand in two staggered rows above the road, the positions in two below. */
const TOP = 18;
const STATION_R = 9;
const AXIS_Y = 66;
const H = AXIS_Y + 50;
/** Every text is a label (fuel, positions, D, the readouts); 15 units keep the phone's 0.77 fit at 11px. */
const LABEL = 15;
const LABEL_STYLE = vizFont(LABEL);
/**
 * No text sits inside a shape, so only the labels' 11px floor bounds the fit; the labels cap themselves at 16px and
 * the road grows on. The root's padding (16 x 24 px) and the readout row do not scale.
 */
const FIT = { min: textScaleBounds(LABEL, LABEL).min, insetX: 16, insetY: 24 + READOUT_ROW_PX };

export default function RoadRenderer({ view }: { view: RoadView }) {
  const { target, reach, stops, stations, axisMax } = view;
  const fit = useFitScale(W, H, FIT);
  const x = (v: number): number => X0 + (Math.min(v, axisMax) / axisMax) * (X1 - X0);
  return (
    <div className={styles.root}>
      <div className={styles.readouts} style={readoutRow(W, fit)}>
        <span className={styles.readoutStat} data-viz-text="label" style={LABEL_STYLE} data-testid="reach">reach = {reach}</span>
        <span className={styles.readoutMuted} data-viz-text="label" style={LABEL_STYLE} data-testid="stops">stops = {stops}</span>
      </div>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={{ min: fit, max: fit }}
        role="img"
        aria-label={`A road to ${target} with ${stations.length} fuel stations`}
      >
        <line className={styles.axis} x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} />
        <line className={styles.reach} data-motion-key="reach-bar" x1={x(0)} x2={x(reach)} y1={AXIS_Y} y2={AXIS_Y} data-testid="reach-bar" />
        <line className={styles.target} x1={x(target)} x2={x(target)} y1={TOP + 2} y2={AXIS_Y + STATION_R + 2} />
        <text className={styles.stat} data-viz-text="label" style={LABEL_STYLE} x={x(target)} y={TOP / 2} textAnchor={x(target) > X1 - 50 ? 'end' : 'middle'} dominantBaseline="central">D = {target}</text>
        {stations.map((s, i) => {
          const high = i % 2 === 0;
          return (
            <g key={i} className={styles[`s_${s.state}`]} data-testid="station" data-state={s.state}>
              <circle className={styles.shape} data-motion-key={`station-${i}`} data-motion-value={s.state} cx={x(s.x)} cy={AXIS_Y} r={STATION_R} />
              {s.state === 'used' && (
                <>
                  <line className={styles.strike} data-motion-key={`cross-a-${i}`} x1={x(s.x) - 5} y1={AXIS_Y - 5} x2={x(s.x) + 5} y2={AXIS_Y + 5} />
                  <line className={styles.strike} data-motion-key={`cross-b-${i}`} x1={x(s.x) - 5} y1={AXIS_Y + 5} x2={x(s.x) + 5} y2={AXIS_Y - 5} />
                </>
              )}
              <text className={styles.num} data-viz-text="label" style={LABEL_STYLE} x={x(s.x)} y={AXIS_Y - (high ? 40 : 22)} textAnchor="middle" dominantBaseline="central">+{s.f}</text>
              <text className={styles.muted} data-viz-text="label" style={LABEL_STYLE} x={x(s.x)} y={AXIS_Y + (high ? 22 : 40)} textAnchor="middle" dominantBaseline="central">{s.x}</text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
