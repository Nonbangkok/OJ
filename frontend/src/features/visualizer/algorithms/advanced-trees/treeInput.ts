import type { Options, OptionSpec, ParseError, ParseResult } from '../../types';
import { byLine, lineCountError, parseIntStrict, splitLines, tokens } from '../../parseUtil';

/** How the tree gets built before the first operation. */
export type BuildMode = 'built' | 'steps';

export interface TreeInput<Op> {
  n: number;
  a: number[];
  ops: Op[];
  build: BuildMode;
}

export const TREE_LIMITS = {
  n: 16,
  q: 10,
  value: { min: -99, max: 99 },
} as const;

export const BUILD_OPTION: OptionSpec = {
  key: 'build',
  label: 'Build',
  choices: [
    { value: 'built', label: 'Start from the built tree' },
    { value: 'steps', label: 'Step through the build' },
  ],
  defaultValue: 'built',
};

export const buildMode = (options: Options): BuildMode => (options.build === 'steps' ? 'steps' : 'built');

/** The input of the lessons' templates: "n q", then a[1..n], then q lines of "type ...". */
export const TREE_INPUT_FORMAT =
  'Line 1: n q (1 ≤ n ≤ 16, 1 ≤ q ≤ 10). Line 2: n integers a[1..n], each from -99 to 99. Then q lines, one operation each: ';

/**
 * Parses "n q / a / q operation lines". `parseOp` reads one operation line (tokens already split) and
 * returns the operation or the message to show on that line.
 */
export function parseTreeInput<Op>(
  text: string,
  options: Options,
  parseOp: (t: string[], n: number) => Op | string,
): ParseResult<TreeInput<Op>> {
  const lines = splitLines(text);
  if (lines.length === 0) return { ok: false, errors: [{ line: 1, message: 'Enter n and q on the first line.' }] };
  const head = tokens(lines[0]);
  if (head.length !== 2) return { ok: false, errors: [{ line: 1, message: 'Line 1 must be "n q".' }] };
  const n = parseIntStrict(head[0], { min: 1, max: TREE_LIMITS.n });
  const q = parseIntStrict(head[1], { min: 1, max: TREE_LIMITS.q });
  const errors: ParseError[] = [];
  if (n === null) errors.push({ line: 1, message: `n must be an integer from 1 to ${TREE_LIMITS.n}.` });
  if (q === null) errors.push({ line: 1, message: `q must be an integer from 1 to ${TREE_LIMITS.q}.` });
  if (n === null || q === null) return { ok: false, errors };

  const count = lineCountError(1 + q, lines.length - 1, 'array and operation', 2);
  if (count) return { ok: false, errors: [count] };

  const a: number[] = [];
  const arrayTokens = tokens(lines[1]);
  if (arrayTokens.length !== n) {
    errors.push({ line: 2, message: `Line 2 must hold exactly n = ${n} integers.` });
  } else {
    for (const tok of arrayTokens) {
      const x = parseIntStrict(tok, TREE_LIMITS.value);
      if (x === null) {
        errors.push({ line: 2, message: `Every a[i] must be an integer from ${TREE_LIMITS.value.min} to ${TREE_LIMITS.value.max}.` });
        break;
      }
      a.push(x);
    }
  }

  const ops: Op[] = [];
  for (let k = 0; k < q; k++) {
    const op = parseOp(tokens(lines[2 + k]), n);
    if (typeof op === 'string') errors.push({ line: 3 + k, message: op });
    else ops.push(op);
  }
  if (errors.length > 0) return { ok: false, errors: byLine(errors) };
  return { ok: true, value: { n, a, ops, build: buildMode(options) } };
}

/** Reads `tok` as an integer in range or returns null. */
export const int = (tok: string | undefined, min: number, max: number): number | null =>
  tok === undefined ? null : parseIntStrict(tok, { min, max });
