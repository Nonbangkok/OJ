import { mulberry32 } from '../rng';

/** Layout coordinates land in [LAYOUT_LO, LAYOUT_HI] on both axes. */
export const LAYOUT_LO = 0.06;
export const LAYOUT_HI = 0.94;
const LO = LAYOUT_LO;
const HI = LAYOUT_HI;
const ITERATIONS = 300;
/** Nodes closer than this after normalizing are pushed apart (the layout box is 0.88 wide, so 12 nodes fit easily). */
const MIN_GAP = 0.13;
/** An axis is stretched at most this much more than the other, so a nearly straight path stays nearly straight. */
const MAX_STRETCH = 3;

/**
 * Deterministic force-directed layout: nodes start on a jittered circle, all pairs repel,
 * edges act as springs, the step cools down over a fixed iteration count, and the result is
 * stretched to the [0.06, 0.94] box, each axis on its own. Self-loops and parallel edges do not pull any harder than one edge.
 */
export function layoutGraph(n: number, edges: [number, number][], seed?: number): { x: number; y: number }[] {
  if (n <= 0) return [];
  if (n === 1) return [{ x: 0.5, y: 0.5 }];
  const rnd = mulberry32(seed ?? 1);

  const pos = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n + (rnd() - 0.5) * 0.4;
    const r = 0.3 + (rnd() - 0.5) * 0.1;
    return { x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a) };
  });

  const pairs = new Map<string, [number, number]>();
  for (const [u, v] of edges) {
    if (u === v || u < 0 || v < 0 || u >= n || v >= n) continue;
    pairs.set(u < v ? `${u},${v}` : `${v},${u}`, [u, v]);
  }
  const springs = [...pairs.values()];
  const ideal = Math.sqrt(1 / n) * 0.8;

  for (let it = 0; it < ITERATIONS; it++) {
    const temp = 0.05 * (1 - it / ITERATIONS) + 0.002;
    const dx = Array<number>(n).fill(0);
    const dy = Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = pos[i].x - pos[j].x;
        let ey = pos[i].y - pos[j].y;
        let d = Math.hypot(ex, ey);
        if (d < 1e-6) {
          ex = rnd() - 0.5;
          ey = rnd() - 0.5;
          d = Math.hypot(ex, ey) || 1;
        }
        const f = (ideal * ideal) / d;
        dx[i] += (ex / d) * f;
        dy[i] += (ey / d) * f;
        dx[j] -= (ex / d) * f;
        dy[j] -= (ey / d) * f;
      }
    }
    for (const [u, v] of springs) {
      const ex = pos[u].x - pos[v].x;
      const ey = pos[u].y - pos[v].y;
      const d = Math.hypot(ex, ey) || 1e-6;
      const f = (d * d) / ideal;
      dx[u] -= (ex / d) * f;
      dy[u] -= (ey / d) * f;
      dx[v] += (ex / d) * f;
      dy[v] += (ey / d) * f;
    }
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(dx[i], dy[i]) || 1e-6;
      const step = Math.min(d, temp);
      pos[i].x += (dx[i] / d) * step;
      pos[i].y += (dy[i] / d) * step;
    }
  }

  const fit = () => {
    const xs = pos.map((p) => p.x);
    const ys = pos.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // An abstract graph has no aspect ratio to keep: stretch each axis to the box (never shrinking either,
    // so nodes only move apart), but cap the stretch so the minor axis of a near-line is not blown up.
    const span = Math.max(x1 - x0, y1 - y0);
    const uniform = span > 1e-9 ? (HI - LO) / span : 0;
    const axisScale = (lo: number, hi: number) => (hi - lo > 1e-9 ? Math.min((HI - LO) / (hi - lo), uniform * MAX_STRETCH) : 0);
    const sx = axisScale(x0, x1);
    const sy = axisScale(y0, y1);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    for (const p of pos) {
      p.x = 0.5 + (p.x - cx) * sx;
      p.y = 0.5 + (p.y - cy) * sy;
    }
  };
  fit();

  // Safety net for clumps the forces left behind: push close pairs apart, then refit.
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = pos[i].x - pos[j].x;
        let ey = pos[i].y - pos[j].y;
        const d = Math.hypot(ex, ey);
        if (d >= MIN_GAP) continue;
        if (d < 1e-6) {
          ex = Math.cos(i + j);
          ey = Math.sin(i + j);
        }
        const len = Math.hypot(ex, ey);
        const push = (MIN_GAP - d) / 2;
        pos[i].x += (ex / len) * push;
        pos[i].y += (ey / len) * push;
        pos[j].x -= (ex / len) * push;
        pos[j].y -= (ey / len) * push;
        moved = true;
      }
    }
    if (!moved) break;
    fit();
  }
  return pos.map((p) => ({ x: Math.min(HI, Math.max(LO, p.x)), y: Math.min(HI, Math.max(LO, p.y)) }));
}
