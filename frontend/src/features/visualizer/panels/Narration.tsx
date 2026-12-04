import styles from './Panels.module.css';

/**
 * `sizers`: the longest narrations of the trace. They are laid out, invisible, in the same cell as the shown text, so
 * the box is as tall as the tallest of them on every step and the canvas above it keeps its size. Their text is CSS
 * generated content: no duplicate for assistive tech or a text search.
 */
export function Narration({ index, total, text, playing, sizers = [] }: { index: number; total: number; text: string; playing: boolean; sizers?: string[] }) {
  // Announce steps the user moves to; while autoplay runs, a step every second would drown a screen reader.
  return (
    <div className={styles.narration} aria-live={playing ? 'off' : 'polite'}>
      <span className={styles.narrationStep}>Step {index + 1}/{total}</span>
      <div className={styles.narrationBody}>
        <p className={styles.narrationText}>{text}</p>
        {sizers.map((sizer, i) => (
          <p key={i} className={`${styles.narrationText} ${styles.narrationSizer}`} data-text={sizer} aria-hidden="true" />
        ))}
      </div>
    </div>
  );
}
