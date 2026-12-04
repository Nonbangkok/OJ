/** The shape of the lessons' recursive segment tree (root 1, children 2v and 2v + 1, tm = floor((tl + tr) / 2)). */

export interface SegShapeNode {
  v: number;
  l: number;
  r: number;
  depth: number;
}

/** Every node of the tree over [1, n], parents before children, left subtree before right. */
export function segShape(n: number): SegShapeNode[] {
  const out: SegShapeNode[] = [];
  const go = (v: number, l: number, r: number, depth: number) => {
    out.push({ v, l, r, depth });
    if (l === r) return;
    const m = Math.floor((l + r) / 2);
    go(2 * v, l, m, depth + 1);
    go(2 * v + 1, m + 1, r, depth + 1);
  };
  go(1, 1, n, 0);
  return out;
}

export const maxNodeIndex = (n: number): number => Math.max(...segShape(n).map((nd) => nd.v));
