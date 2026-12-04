/**
 * Level layout of a rooted tree: y by depth, x by leaf order. Leaves take consecutive slots (children
 * ordered by node id) and an inner node sits midway between its first and last child, so two nodes of one
 * level are always at least one slot apart and no edge crosses another.
 */
export const R = 16;
export const SLOT = 40;
export const LEVEL = 56;
export const PAD_X = 22;
/** Room above the root for its tag (u, v, lca) and below the deepest level for the label under a node. */
export const TOP = 38;
export const BOTTOM = 36;
/** A tiny tree still gets this much width so it is not drawn huge. */
export const MIN_WIDTH = 200;

export interface TreeGeometry {
  W: number;
  H: number;
  /** Centre of node v, indexed by id (index 0 unused). */
  x: number[];
  y: number[];
  depth: number[];
}

/** `parent[v]` for v = 1..n (index 0 unused), 0 for the root (node 1). */
export function layoutRootedTree(parent: number[]): TreeGeometry {
  const n = parent.length - 1;
  const children: number[][] = Array.from({ length: n + 1 }, () => []);
  for (let v = 2; v <= n; v++) children[parent[v]].push(v);
  const slot: number[] = Array<number>(n + 1).fill(0);
  const depth: number[] = Array<number>(n + 1).fill(0);
  let leaves = 0;
  let maxDepth = 0;
  // Iterative so a long chain never recurses deeply.
  const stack: { v: number; next: number }[] = [{ v: 1, next: 0 }];
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const kids = children[top.v];
    if (top.next < kids.length) {
      const child = kids[top.next++];
      depth[child] = depth[top.v] + 1;
      maxDepth = Math.max(maxDepth, depth[child]);
      stack.push({ v: child, next: 0 });
      continue;
    }
    slot[top.v] = kids.length === 0 ? leaves++ : (slot[kids[0]] + slot[kids[kids.length - 1]]) / 2;
    stack.pop();
  }
  const treeW = Math.max(leaves * SLOT, MIN_WIDTH - 2 * PAD_X);
  const offset = PAD_X + (treeW - leaves * SLOT) / 2;
  return {
    W: treeW + 2 * PAD_X,
    H: TOP + maxDepth * LEVEL + R + BOTTOM,
    x: slot.map((s) => offset + (s + 0.5) * SLOT),
    y: depth.map((d) => TOP + d * LEVEL),
    depth,
  };
}
