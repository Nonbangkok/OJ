import { FitSvg, textScaleBounds } from '../../motion';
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
const AXIS_Y = 86;
const H = 150;
// Text is 15 units: the fit keeps it between 11 and 28px. The root's padding (16 x 24 px) does not scale.
const FIT = { ...textScaleBounds(15, 15), insetX: 16, insetY: 24 };

export default function RoadRenderer({ view }: { view: RoadView }) {
  const { target, reach, stops, stations, axisMax } = view;
  const x = (v: number): number => X0 + (Math.min(v, axisMax) / axisMax) * (X1 - X0);
  return (
    <div className={styles.root}>
      <FitSvg
        className={styles.svg}
        viewWidth={W}
        viewHeight={H}
        fit={FIT}
        role="img"
        aria-label={`A road to ${target} with ${stations.length} fuel stations`}
        fontSize={15}
      >
        <text className={styles.stat} x={X0} y={16} data-testid="reach">reach = {reach}</text>
        <text className={styles.hdr} x={X1} y={16} textAnchor="end" data-testid="stops">stops = {stops}</text>
        <line className={styles.axis} x1={X0} x2={X1} y1={AXIS_Y} y2={AXIS_Y} />
        <line className={styles.reach} data-motion-key="reach-bar" x1={x(0)} x2={x(reach)} y1={AXIS_Y} y2={AXIS_Y} data-testid="reach-bar" />
        <line className={styles.target} x1={x(target)} x2={x(target)} y1={30} y2={AXIS_Y + 8} />
        <text className={styles.stat} x={x(target)} y={28} textAnchor={x(target) > X1 - 50 ? 'end' : 'middle'}>D = {target}</text>
        {stations.map((s, i) => {
          const high = i % 2 === 0;
          return (
            <g key={i} className={styles[`s_${s.state}`]} data-testid="station" data-state={s.state}>
              <circle className={styles.shape} data-motion-key={`station-${i}`} data-motion-value={s.state} cx={x(s.x)} cy={AXIS_Y} r={8} />
              {s.state === 'used' && (
                <>
                  <line className={styles.strike} data-motion-key={`cross-a-${i}`} x1={x(s.x) - 5} y1={AXIS_Y - 5} x2={x(s.x) + 5} y2={AXIS_Y + 5} />
                  <line className={styles.strike} data-motion-key={`cross-b-${i}`} x1={x(s.x) - 5} y1={AXIS_Y + 5} x2={x(s.x) + 5} y2={AXIS_Y - 5} />
                </>
              )}
              <text className={styles.num} x={x(s.x)} y={AXIS_Y - (high ? 38 : 20)} textAnchor="middle">+{s.f}</text>
              <text className={styles.muted} x={x(s.x)} y={AXIS_Y + (high ? 26 : 44)} textAnchor="middle">{s.x}</text>
            </g>
          );
        })}
      </FitSvg>
    </div>
  );
}
