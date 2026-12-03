import styles from './Panels.module.css';

export function Narration({ index, total, text }: { index: number; total: number; text: string }) {
  return (
    <div className={styles.narration} aria-live="polite">
      <span className={styles.narrationStep}>Step {index + 1}/{total}</span>
      <p className={styles.narrationText}>{text}</p>
    </div>
  );
}
