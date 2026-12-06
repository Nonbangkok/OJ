import type { ParseError, ParseResult } from '../../types';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';

export interface MstInput {
  n: number;
  edges: { u: number; v: number; w: number }[];
}

/** Shared by Kruskal and Prim: the lesson's "n m" then m lines "u v w". */
export const MST_LIMITS = {
  n: { min: 1, max: 12 },
  m: { min: 0, max: 24 },
  w: { min: 1, max: 99 },
};

export const MST_INPUT_FORMAT =
  'First line "n m" (1 to 12 nodes, 0 to 24 edges), then m lines "u v w" (undirected, nodes 1-indexed, weight 1 to 99). Self-loops and parallel edges are allowed; the graph does not have to be connected.';

export function parseMst(text: string): ParseResult<MstInput> {
  const lines = splitLines(text);
  if (lines.length === 0) {
    return { ok: false, errors: [{ line: 1, message: 'Enter "n m" on the first line, then m lines of "u v w".' }] };
  }
  const errors: ParseError[] = [];
  const head = tokens(lines[0]);
  let n: number | null = null;
  let m: number | null = null;
  if (head.length !== 2) {
    errors.push({ line: 1, message: 'The first line must be "n m" (two integers).' });
  } else {
    n = parseIntStrict(head[0], MST_LIMITS.n);
    m = parseIntStrict(head[1], MST_LIMITS.m);
    if (n === null) errors.push({ line: 1, message: `n must be an integer between ${MST_LIMITS.n.min} and ${MST_LIMITS.n.max}.` });
    if (m === null) errors.push({ line: 1, message: `m must be an integer between ${MST_LIMITS.m.min} and ${MST_LIMITS.m.max}.` });
  }

  const edges: MstInput['edges'] = [];
  const rows = lines.slice(1);
  const countError = m === null ? null : lineCountError(m, rows.length, 'edge');
  if (countError) errors.push(countError);
  rows.forEach((row, i) => {
    const t = tokens(row);
    const lineNo = i + 2;
    if (t.length !== 3) {
      errors.push({ line: lineNo, message: 'An edge line must be "u v w" (three integers).' });
      return;
    }
    const limit = { min: 1, max: n ?? MST_LIMITS.n.max };
    const u = parseIntStrict(t[0], limit);
    const v = parseIntStrict(t[1], limit);
    const w = parseIntStrict(t[2], MST_LIMITS.w);
    const before = errors.length;
    if (u === null) errors.push({ line: lineNo, message: `The first endpoint must be a node from 1 to ${limit.max}.` });
    if (v === null) errors.push({ line: lineNo, message: `The second endpoint must be a node from 1 to ${limit.max}.` });
    if (w === null) errors.push({ line: lineNo, message: `The weight must be an integer between ${MST_LIMITS.w.min} and ${MST_LIMITS.w.max}.` });
    if (errors.length === before && u !== null && v !== null && w !== null) edges.push({ u, v, w });
  });

  if (errors.length > 0 || n === null) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: { n, edges } };
}

/** The lesson's sample graph (5 nodes, 7 edges). */
export const LESSON_GRAPH = '5 7\n1 2 4\n1 3 1\n2 3 2\n2 4 5\n3 4 8\n3 5 6\n4 5 3';
