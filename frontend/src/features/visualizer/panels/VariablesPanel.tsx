import { VISUALIZER } from '../../../config/constants';
import type { VarValue } from '../types';
import styles from './Panels.module.css';

function format(value: VarValue): string {
  if (value === null) return '-';
  if (Array.isArray(value)) {
    const cap = VISUALIZER.VAR_ARRAY_PREVIEW;
    const show = value.slice(0, cap).map((v) => (v === null ? '-' : String(v)));
    const extra = value.length - cap;
    return `[${show.join(', ')}${extra > 0 ? `, … (+${extra})` : ''}]`;
  }
  return String(value);
}

/** `labelledBy`: id of a visible heading that names the list; without it the list is labelled "Variables". */
export function VariablesPanel({ vars, labelledBy }: { vars: Readonly<Record<string, VarValue>>; labelledBy?: string }) {
  return (
    <dl className={styles.vars} aria-label={labelledBy ? undefined : 'Variables'} aria-labelledby={labelledBy}>
      {Object.entries(vars).map(([name, value]) => (
        <div key={name} className={styles.varRow}>
          <dt className={styles.varName}>{name}</dt>
          <dd className={styles.varValue}>{format(value)}</dd>
        </div>
      ))}
    </dl>
  );
}
