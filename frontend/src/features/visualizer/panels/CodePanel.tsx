import hljs from 'highlight.js/lib/core';
import cpp from 'highlight.js/lib/languages/cpp';
import { useEffect, useMemo, useRef } from 'react';
import styles from './Panels.module.css';

hljs.registerLanguage('cpp', cpp);

export interface CodePanelProps {
  code: string;
  /** 1-based lines to mark as active. */
  lines: number[];
  /** Id of a visible heading that names the region; without it the region is labelled "Code". */
  labelledBy?: string;
}

/** hljs may emit spans that cross a newline; split so every line is balanced markup. */
function highlightLines(code: string): string[] {
  const html = hljs.highlight(code, { language: 'cpp' }).value;
  const open: string[] = [];
  return html.split('\n').map((line) => {
    const prefix = open.join('');
    for (const m of line.matchAll(/<span[^>]*>|<\/span>/g)) {
      if (m[0] === '</span>') open.pop();
      else open.push(m[0]);
    }
    return prefix + line + '</span>'.repeat(open.length);
  });
}

export function CodePanel({ code, lines, labelledBy }: CodePanelProps) {
  const rows = useMemo(() => highlightLines(code), [code]);
  const activeRef = useRef<HTMLDivElement | null>(null);
  const firstActive = lines.length ? Math.min(...lines) : 0;

  useEffect(() => {
    const el = activeRef.current;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [firstActive, code]);

  return (
    <div className={styles.code} role="region" aria-label={labelledBy ? undefined : 'Code'} aria-labelledby={labelledBy}>
      {rows.map((html, i) => {
        const n = i + 1;
        const active = lines.includes(n);
        return (
          <div
            key={n}
            data-line={n}
            ref={n === firstActive ? activeRef : undefined}
            className={[styles.codeLine, active ? styles.codeLineActive : ''].filter(Boolean).join(' ')}
            aria-current={active ? 'true' : undefined}
          >
            <span className={styles.codeNo} aria-hidden="true">{n}</span>
            <code className={`hljs ${styles.codeText}`} dangerouslySetInnerHTML={{ __html: html || ' ' }} />
          </div>
        );
      })}
    </div>
  );
}
