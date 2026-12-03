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

/**
 * Scrolls `box` itself (never the page) so the lit block sits in the middle. A block taller than the box
 * centres its last line instead: that is the statement the step depicts.
 */
function centreLitLines(box: HTMLElement, first: number, last: number) {
  const firstEl = box.querySelector<HTMLElement>(`[data-line="${first}"]`);
  const lastEl = box.querySelector<HTMLElement>(`[data-line="${last}"]`);
  // A folded panel has no layout; the next step after it opens scrolls it.
  if (!firstEl || !lastEl || box.clientHeight === 0) return;
  const origin = box.getBoundingClientRect().top + box.clientTop - box.scrollTop;
  const top = firstEl.getBoundingClientRect().top - origin;
  const lastRect = lastEl.getBoundingClientRect();
  const bottom = lastRect.bottom - origin;
  const view = box.clientHeight;
  const centre = bottom - top > view ? (lastRect.top + lastRect.bottom) / 2 - origin : (top + bottom) / 2;
  // Whole pixels: a fractional scrollTop rasterizes differently from run to run.
  box.scrollTop = Math.max(0, Math.round(centre - view / 2));
}

export function CodePanel({ code, lines, labelledBy }: CodePanelProps) {
  const rows = useMemo(() => highlightLines(code), [code]);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const firstActive = lines.length ? Math.min(...lines) : 0;
  const lastActive = lines.length ? Math.max(...lines) : 0;

  useEffect(() => {
    if (boxRef.current && firstActive > 0) centreLitLines(boxRef.current, firstActive, lastActive);
  }, [firstActive, lastActive, code]);

  return (
    <div ref={boxRef} className={styles.code} role="region" aria-label={labelledBy ? undefined : 'Code'} aria-labelledby={labelledBy}>
      {rows.map((html, i) => {
        const n = i + 1;
        const active = lines.includes(n);
        return (
          <div
            key={n}
            data-line={n}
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
