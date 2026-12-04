import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { byLine, parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BitsRenderer, { withBitsReserve, type BitsView } from '../../renderers/foundations-b/BitsRenderer';

export interface XorInput {
  n: number;
  values: number[];
}

const MAX_N = 12;
const BITS = 5;
const MAX_V = (1 << BITS) - 1;

// Copied verbatim from CP-Author/lessons/foundations/06-math-tools/bitmasks.md ("เทคนิค XOR"): find the one value that
// appears an odd number of times by XOR-ing everything together.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int n;
  cin >> n;
  long long acc = 0;
  for (int i = 0; i < n; i++) {
    long long x;
    cin >> x;
    acc ^= x;  // ค่าที่ซ้ำเป็นจำนวนครั้งคู่หักล้างกันเอง
  }
  cout << acc << '\n';
}`;

const at = lineFinder(code, 'xorTrick');
const L = (() => {
  const loop = at('for (int i = 0; i < n; i++) {');
  return {
    read: at('cin >> n;'),
    init: at('long long acc = 0;'),
    loop,
    cinX: at('cin >> x;', loop),
    xor: at('acc ^= x;', loop),
    out: at("cout << acc << '\\n';"),
  };
})();

const bitsOf = (v: number): number[] => Array.from({ length: BITS }, (_, i) => (v >> i) & 1);
const bin = (v: number) => v.toString(2).padStart(BITS, '0');

function trace({ n, values }: XorInput): Step<BitsView>[] {
  const steps: Step<BitsView>[] = [];
  let acc = 0;
  let x: number | null = null;
  let i: number | null = null;
  const view = (highlight: number[], note: string): BitsView => {
    const rows: BitsView['rows'] = [{ label: 'acc', bits: bitsOf(acc), value: String(acc), highlight }];
    if (x !== null) rows.push({ label: 'x', bits: bitsOf(x), value: String(x), highlight });
    return { width: BITS, rows, captions: null, focus: null, boxes: [], note };
  };
  const push = (line: number[], narration: string, v: BitsView) => {
    const vars: Record<string, number> = { n, acc };
    if (i !== null) vars.i = i;
    if (x !== null) vars.x = x;
    steps.push({ line, narration, vars, view: v });
  };
  const setBits = (v: number) => bitsOf(v).map((b, p) => (b ? p : -1)).filter((p) => p >= 0);

  push([L.read, L.init], `อ่าน n = ${n} แล้วตั้ง acc = 0 เราจะ XOR ทุกค่าเข้าไปใน acc`, view([], ''));
  values.forEach((v, k) => {
    i = k;
    x = v;
    push([L.loop, L.cinX], `อ่าน x = ${v} (${bin(v)})`, view([], ''));
    const before = acc;
    acc ^= v;
    push(
      [L.xor],
      `acc ^= x: ${bin(before)} ^ ${bin(v)} = ${bin(acc)} บิตที่ x เป็น 1 จะสลับค่าใน acc${values.slice(0, k + 1).filter((u) => u === v).length % 2 === 0 ? ' (ค่านี้มาครบเป็นจำนวนครั้งคู่แล้ว บิตของมันหักล้างกันหมด)' : ''}`,
      view(setBits(v), `acc = ${before} ^ ${v} = ${acc}`),
    );
  });
  i = null;
  x = null;
  push([L.out], `พิมพ์ acc = ${acc} ค่าที่ซ้ำเป็นจำนวนครั้งคู่หักล้างกันเป็น 0 หมด เหลือค่าที่ปรากฏเป็นจำนวนครั้งคี่`, view([], ''));
  return steps;
}

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  const n = head.length === 1 ? parseIntStrict(head[0], { min: 1, max: MAX_N }) : null;
  if (n === null) errors.push({ line: 1, message: `Must be one integer n between 1 and ${MAX_N}.` });
  let values: number[] = [];
  if (lines.length < 2) {
    errors.push({ line: 2, message: 'Must list the n values.' });
  } else {
    const toks = tokens(lines[1]);
    const nums = toks.map((t) => parseIntStrict(t, { min: 0, max: MAX_V }));
    const bad = nums.findIndex((v) => v === null);
    if (bad !== -1) errors.push({ line: 2, message: `"${toks[bad]}" is not an integer between 0 and ${MAX_V}.` });
    else if (n !== null && toks.length !== n) errors.push({ line: 2, message: `Found ${toks.length} values but n = ${n}.` });
    else values = nums as number[];
  }
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: n, then the values.' });
  if (errors.length > 0 || n === null) return { ok: false as const, errors: byLine(errors) };
  return { ok: true as const, value: { n, values } as XorInput };
}

const xorTrick: AlgorithmModule<XorInput, BitsView> = {
  code,
  inputFormat: 'Line 1: n (1 to 12). Line 2: the n values, each an integer from 0 to 31 (5 bits). Every value should appear an even number of times except one.',
  options: [],
  examples: [
    { name: 'Pairs cancel, 7 is left', input: '7\n5 3 5 9 3 9 7' },
    { name: 'Everything cancels except 21', input: '5\n21 10 21 10 21' },
    { name: 'A single value', input: '1\n13' },
  ],
  parse,
  trace: (input) => withBitsReserve(trace(input)),
  Renderer: BitsRenderer,
};

export default xorTrick;
