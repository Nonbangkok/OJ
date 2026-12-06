import type { ParseError } from '../../types';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import type { RootedEdgeState, RootedNodeState, RootedTreeView } from '../../renderers/graphs/RootedTreeRenderer';

/** Trees stay small: 10 nodes keeps even a chain (10 levels) readable on the canvas. */
export const TREE_MAX_N = 10;

export interface TreeEdge {
  u: number;
  v: number;
}

/**
 * Reads the n - 1 edge lines of a tree (`rows[i]` is input line `firstLine + i`). An edge must name two different
 * nodes in 1..n and must not close a cycle, so n - 1 valid edges are always a tree. Errors name the offending line.
 */
export function readTreeEdges(rows: string[], firstLine: number, n: number, errors: ParseError[]): TreeEdge[] {
  const edges: TreeEdge[] = [];
  const root = Array.from({ length: n + 1 }, (_, i) => i);
  const find = (x: number): number => (root[x] === x ? x : (root[x] = find(root[x])));
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = firstLine + i;
    if (t.length !== 2) {
      errors.push({ line: lineNo, message: 'An edge line must be "u v" (two integers).' });
      return;
    }
    const u = parseIntStrict(t[0], { min: 1, max: n });
    const v = parseIntStrict(t[1], { min: 1, max: n });
    if (u === null || v === null) {
      errors.push({ line: lineNo, message: `Both endpoints must be nodes from 1 to ${n}.` });
    } else if (u === v) {
      errors.push({ line: lineNo, message: 'A tree has no self-loop: the two endpoints must differ.' });
    } else if (find(u) === find(v)) {
      errors.push({ line: lineNo, message: `Nodes ${u} and ${v} are already connected, so this edge would close a cycle. A tree has no cycle.` });
    } else {
      root[find(u)] = find(v);
      edges.push({ u, v });
    }
  });
  return edges;
}

/** adj in the lesson's reading order: edge by edge, `adj[u]` before `adj[v]`. */
export function treeAdj(n: number, edges: TreeEdge[]): number[][] {
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const { u, v } of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  return adj;
}

/** Parent of every node when the tree hangs from node 1 (index 0 unused, the root's is 0). */
export function parentsOf(n: number, adj: number[][]): number[] {
  const parent = Array<number>(n + 1).fill(0);
  const seen = Array<boolean>(n + 1).fill(false);
  const queue = [1];
  seen[1] = true;
  for (let i = 0; i < queue.length; i++) {
    for (const v of adj[queue[i]]) {
      if (!seen[v]) {
        seen[v] = true;
        parent[v] = queue[i];
        queue.push(v);
      }
    }
  }
  return parent;
}

export interface TreeStepState {
  parent: number[];
  state: (v: number) => RootedNodeState;
  label: (v: number) => string;
  tag?: (v: number) => string;
  edge: (child: number) => RootedEdgeState;
  caption: string;
}

export function treeView(n: number, s: TreeStepState): RootedTreeView {
  return {
    parent: s.parent,
    nodes: Array.from({ length: n }, (_, i) => ({ id: i + 1, state: s.state(i + 1), label: s.label(i + 1), tag: s.tag ? s.tag(i + 1) : '' })),
    edges: Array.from({ length: n }, (_, i) => (i === 0 ? 'idle' : s.edge(i + 1))),
    caption: s.caption,
  };
}

/** `[null, a1, ..., an]`: the lesson's 1-indexed vectors, index 0 unused. */
export const withUnusedZero = (values: ReadonlyArray<number | string>): (number | string | null)[] => [null, ...values.slice(1)];

/** The "n, then n - 1 edge lines" input shared by tree DFS, diameter and tree DP. */
export function parseTreeText(text: string):
  | { ok: true; value: { n: number; edges: TreeEdge[] } }
  | { ok: false; errors: ParseError[] } {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false, errors: [{ line: 1, message: 'Enter "n" on the first line, then n - 1 lines of "u v".' }] };
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  const n = head.length === 1 ? parseIntStrict(head[0], { min: 1, max: TREE_MAX_N }) : null;
  if (head.length !== 1) errors.push({ line: 1, message: 'The first line must be "n" (one integer).' });
  else if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${TREE_MAX_N}.` });
  const rows = lines.slice(1);
  const countError = n === null ? null : lineCountError(n - 1, rows.length, 'edge');
  if (countError) errors.push(countError);
  const edges = readTreeEdges(n === null ? [] : rows.slice(0, n - 1), 2, n ?? 1, errors);
  if (errors.length > 0 || n === null) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: { n, edges } };
}

export const TREE_INPUT_FORMAT = `First line "n" (1 to ${TREE_MAX_N} nodes), then n - 1 lines "u v": the edges of a tree (connected, no cycle). The drawing hangs the tree from node 1.`;
