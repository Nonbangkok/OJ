import { Pause, Play, SkipBack, SkipForward, CaretLeft, CaretRight } from '@phosphor-icons/react';
import { VISUALIZER } from '../../../config/constants';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import type { Player } from '../usePlayer';
import styles from './Panels.module.css';

const SPEED_OPTIONS = VISUALIZER.SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }));

export function PlayerBar({ player, total }: { player: Player; total: number }) {
  const lastIndex = Math.max(total - 1, 0);
  const index = Math.min(player.index, lastIndex);
  const atStart = index === 0;
  const atEnd = index === lastIndex;
  return (
    <div className={styles.player}>
      {/* data-viz-transport: Space on these controls toggles play (Viewer's shortcut handler). */}
      <div className={styles.transport} data-viz-transport="">
        <button type="button" className={styles.iconBtn} aria-label="First" disabled={atStart} onClick={player.first}><SkipBack aria-hidden="true" /></button>
        <button type="button" className={styles.iconBtn} aria-label="Previous" disabled={atStart} onClick={player.prev}><CaretLeft aria-hidden="true" /></button>
        <button
          type="button"
          className={`${styles.iconBtn} ${styles.playBtn}`}
          aria-label={player.playing ? 'Pause' : 'Play'}
          onClick={player.toggle}
        >
          {player.playing ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
        </button>
        <button type="button" className={styles.iconBtn} aria-label="Next" disabled={atEnd} onClick={player.next}><CaretRight aria-hidden="true" /></button>
        <button type="button" className={styles.iconBtn} aria-label="Last" disabled={atEnd} onClick={player.last}><SkipForward aria-hidden="true" /></button>
      </div>
      <input
        type="range"
        className={styles.scrubber}
        data-viz-transport=""
        aria-label="Step"
        min={0}
        max={lastIndex}
        value={index}
        aria-valuetext={`Step ${index + 1} of ${Math.max(total, 1)}`}
        onChange={(e) => player.setIndex(Number(e.target.value))}
      />
      <SegmentedControl
        aria-label="Speed"
        options={SPEED_OPTIONS}
        value={String(player.speed)}
        onChange={(v) => player.setSpeed(Number(v))}
      />
    </div>
  );
}
