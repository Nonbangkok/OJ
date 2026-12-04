/**
 * Catalog-card illustrations for wave W3 graphs (registry/graphs.ts). Static SVG, decorative
 * (aria-hidden), drawn with currentColor and --viz-* tokens; no emoji, no gradients.
 * Same tokens as GraphRenderer.module.css and RootedTreeRenderer.module.css:
 * current = blue, visited/settled = green, frontier = amber (dashed), read = purple, idle = muted.
 */

import type { ReactNode } from 'react';

interface Pt {
  x: number;
  y: number;
}

const R = 9;

/** A node ring: tone picks the token; frontier is dashed (a non-colour cue, as in the renderers). */
function Node({ at, label, tone, under }: { at: Pt; label: string; tone: 'current' | 'visited' | 'frontier' | 'muted'; under?: string }) {
  const color = { current: 'var(--viz-current)', visited: 'var(--viz-visited)', frontier: 'var(--viz-frontier)', muted: 'var(--viz-muted)' }[tone];
  return (
    <g style={{ color }}>
      <circle
        cx={at.x}
        cy={at.y}
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth={tone === 'current' ? 3 : tone === 'muted' ? 1.5 : 2.5}
        strokeDasharray={tone === 'frontier' ? '3 2' : undefined}
      />
      <text x={at.x} y={at.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" style={{ fill: 'var(--text-primary)' }}>{label}</text>
      {under !== undefined && (
        <text x={at.x} y={at.y + R + 11} textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">{under}</text>
      )}
    </g>
  );
}

const Line = ({ a, b, tone = 'muted' }: { a: Pt; b: Pt; tone?: 'muted' | 'visited' | 'read' }) => (
  <line
    x1={a.x}
    y1={a.y}
    x2={b.x}
    y2={b.y}
    stroke={tone === 'muted' ? 'var(--viz-muted)' : tone === 'visited' ? 'var(--viz-visited)' : 'var(--viz-read)'}
    strokeWidth={tone === 'muted' ? 1.5 : 3}
  />
);

const Svg = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 200 96" width="100%" height="100%" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** BFS: waves of distance 0, 1, 2 spreading from the start node. */
export function GraphBfsIllustration() {
  const p: Record<string, Pt> = {
    s: { x: 22, y: 38 },
    a: { x: 66, y: 20 },
    b: { x: 66, y: 56 },
    c: { x: 112, y: 14 },
    d: { x: 112, y: 46 },
    e: { x: 112, y: 76 },
    f: { x: 160, y: 40 },
  };
  return (
    <Svg>
      {(
        [['s', 'a'], ['s', 'b'], ['a', 'c'], ['a', 'd'], ['b', 'd'], ['b', 'e']] as const
      ).map(([x, y]) => <Line key={x + y} a={p[x]} b={p[y]} tone="visited" />)}
      <Line a={p.d} b={p.f} />
      <Line a={p.e} b={p.f} />
      <Node at={p.s} label="1" tone="visited" under="0" />
      <Node at={p.a} label="2" tone="visited" under="1" />
      <Node at={p.b} label="3" tone="current" under="1" />
      <Node at={p.c} label="4" tone="frontier" under="2" />
      <Node at={p.d} label="5" tone="frontier" under="2" />
      <Node at={p.e} label="6" tone="frontier" under="2" />
      <Node at={p.f} label="7" tone="muted" under="-1" />
    </Svg>
  );
}
