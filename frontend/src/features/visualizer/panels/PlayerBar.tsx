import { useLayoutEffect, useRef, type FocusEvent, type ReactNode } from 'react';
import { Pause, Play, SkipBack, SkipForward, CaretLeft, CaretRight, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react';
import { VISUALIZER } from '../../../config/constants';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import type { Player } from '../usePlayer';
import styles from './Panels.module.css';

const SPEED_OPTIONS = VISUALIZER.SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }));

/**
 * Transport and scrubber on one row; speed and `children` (the viewer's input buttons) after them. The bar lays itself
 * out by its own width: on a narrow stage the settings take a second row (speed left, the rest right, wrapping on a
 * phone), on a wide one everything is a single row.
 */
export function PlayerBar({
  player,
  total,
  sound,
  children,
}: {
  player: Player;
  total: number;
  /** The step-tick toggle, shown after the speed control when given. */
  sound?: { on: boolean; toggle: () => void };
  children?: ReactNode;
}) {
  const lastIndex = Math.max(total - 1, 0);
  const index = Math.min(player.index, lastIndex);
  const atStart = index === 0;
  const atEnd = index === lastIndex;
  const playRef = useRef<HTMLButtonElement | null>(null);
  const firstRef = useRef<HTMLButtonElement | null>(null);
  const prevRef = useRef<HTMLButtonElement | null>(null);
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const lastRef = useRef<HTMLButtonElement | null>(null);

  // A focused button that just became disabled would drop keyboard focus to the page; hand it to Play.
  useLayoutEffect(() => {
    const focused = document.activeElement;
    const stranded = (atStart && (focused === firstRef.current || focused === prevRef.current))
      || (atEnd && (focused === nextRef.current || focused === lastRef.current));
    if (stranded) playRef.current?.focus();
  }, [atStart, atEnd]);
  // Some browsers blur a button as it is disabled, before the effect above sees it focused.
  const onTransportBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (event.currentTarget.disabled && event.relatedTarget === null) playRef.current?.focus();
  };

  return (
    <div className={styles.player}>
      <div className={styles.playerGrid}>
        {/* data-viz-transport: Space on these controls toggles play (Viewer's shortcut handler). */}
        <div className={styles.transport} data-viz-transport="">
          <button ref={firstRef} type="button" className={styles.iconBtn} aria-label="First" disabled={atStart} onClick={player.first} onBlur={onTransportBlur}><SkipBack aria-hidden="true" /></button>
          <button ref={prevRef} type="button" className={styles.iconBtn} aria-label="Previous" disabled={atStart} onClick={player.prev} onBlur={onTransportBlur}><CaretLeft aria-hidden="true" /></button>
          <button
            ref={playRef}
            type="button"
            className={`${styles.iconBtn} ${styles.playBtn}`}
            aria-label={player.playing ? 'Pause' : 'Play'}
            onClick={player.toggle}
          >
            {player.playing ? <Pause weight="fill" aria-hidden="true" /> : <Play weight="fill" aria-hidden="true" />}
          </button>
          <button ref={nextRef} type="button" className={styles.iconBtn} aria-label="Next" disabled={atEnd} onClick={player.next} onBlur={onTransportBlur}><CaretRight aria-hidden="true" /></button>
          <button ref={lastRef} type="button" className={styles.iconBtn} aria-label="Last" disabled={atEnd} onClick={player.last} onBlur={onTransportBlur}><SkipForward aria-hidden="true" /></button>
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
        <div className={styles.settings}>
          <SegmentedControl
            aria-label="Speed"
            options={SPEED_OPTIONS}
            value={String(player.speed)}
            onChange={(v) => player.setSpeed(Number(v))}
          />
          {sound && (
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Step sound"
              aria-pressed={sound.on}
              title={sound.on ? 'Step sound on' : 'Step sound off'}
              onClick={sound.toggle}
            >
              {sound.on ? <SpeakerHigh aria-hidden="true" /> : <SpeakerSlash aria-hidden="true" />}
            </button>
          )}
          {children && <div className={styles.extra}>{children}</div>}
        </div>
      </div>
    </div>
  );
}
