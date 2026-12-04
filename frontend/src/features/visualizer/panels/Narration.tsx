import styles from './Panels.module.css';

export function Narration({ index, total, text, playing }: { index: number; total: number; text: string; playing: boolean }) {
  // Announce steps the user moves to; while autoplay runs, a step every second would drown a screen reader.
  return (
    <div className={styles.narration} aria-live={playing ? 'off' : 'polite'}>
      <span className={styles.narrationStep}>Step {index + 1}/{total}</span>
      <p className={styles.narrationText}>{text}</p>
    </div>
  );
}
