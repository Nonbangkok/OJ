/**
 * Catalog-card illustrations for wave W7 advanced-b (registry/advanced-trees.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * See ../ADDING_AN_ALGORITHM.md.
 */

const CELL = 22;
const X0 = 12;

/** A Fenwick tree over 8 cells: each bar t[i] covers (i - lowbit(i), i]; the bars of one prefix query are drawn solid. */
export function FenwickTreeIllustration() {
  const bars = [
    { i: 1, level: 0 }, { i: 2, level: 1 }, { i: 3, level: 0 }, { i: 4, level: 2 },
    { i: 5, level: 0 }, { i: 6, level: 1 }, { i: 7, level: 0 }, { i: 8, level: 3 },
  ];
  // prefix(7) walks 7 -> 6 -> 4: the tokens match FenwickRenderer.module.css (.bar_visited, .bar rect).
  const walked = new Set([7, 6, 4]);
  const lowbit = (i: number) => i & -i;
  return (
    <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
      <g fontSize="10" textAnchor="middle">
        {bars.map(({ i, level }) => {
          const lb = lowbit(i);
          const x = X0 + (i - lb) * CELL + 1;
          const w = lb * CELL - 2;
          const y = 62 - level * 14 - 12;
          const on = walked.has(i);
          return (
            <g key={i} style={{ color: on ? 'var(--viz-visited)' : 'var(--viz-muted)' }}>
              <rect x={x} y={y} width={w} height={11} rx={3} fill="none" stroke="currentColor" strokeWidth={on ? 2 : 1} />
              {lb >= 2 && <text x={x + w / 2} y={y + 8.5} style={{ fill: 'var(--text-muted)' }} fontSize="8">{`t${i}`}</text>}
            </g>
          );
        })}
        {Array.from({ length: 8 }, (_, k) => (
          <g key={k} style={{ color: 'var(--viz-muted)' }}>
            <rect x={X0 + k * CELL + 1} y={66} width={CELL - 2} height={16} rx={3} fill="none" stroke="currentColor" strokeWidth={1.5} />
            <text x={X0 + k * CELL + CELL / 2} y={78} style={{ fill: 'var(--text-primary)' }}>{k + 1}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
