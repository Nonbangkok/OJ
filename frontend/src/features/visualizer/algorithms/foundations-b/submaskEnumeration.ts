import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import BitsRenderer, { withBitsReserve, type BitsView } from '../../renderers/foundations-b/BitsRenderer';

export interface SubmaskInput {
  mask: number;
}

const BITS = 4; // the lesson prints with bitset<4>
const MAX_MASK = (1 << BITS) - 1;

// Copied from CP-Author/lessons/foundations/06-math-tools/bitmasks.md ("ไล่ submask ของ mask"). One change, to the I/O:
// the lesson writes `int mask = 0b1011;  // 11`; here mask is read from input so you can try other masks.
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

int main() {
  int mask;  // ในบทเรียนเขียน int mask = 0b1011;  // 11  ที่นี่อ่านจาก input เพื่อให้ลอง mask อื่นได้
  cin >> mask;
  for (int s = mask; ; s = (s - 1) & mask) {
    cout << bitset<4>(s) << '\n';  // ทำงานกับ submask s ตรงนี้
    if (s == 0) break;              // s = 0 ก็เป็น submask ทำงานก่อนแล้วค่อยหยุด
  }
}`;

const at = lineFinder(code, 'submaskEnumeration');
const L = {
  decl: at('int mask;'),
  read: at('cin >> mask;'),
  loop: at('for (int s = mask; ; s = (s - 1) & mask) {'),
  print: at('cout << bitset<4>(s)'),
  stop: at('if (s == 0) break;'),
};

const bitsOf = (v: number): number[] => Array.from({ length: BITS }, (_, i) => (v >> i) & 1);
const bin = (v: number) => v.toString(2).padStart(BITS, '0');

function trace({ mask }: SubmaskInput): Step<BitsView>[] {
  const steps: Step<BitsView>[] = [];
  let s: number | null = null;
  const view = (rows: BitsView['rows'], note: string): BitsView => ({ width: BITS, rows, captions: null, focus: null, boxes: [], note });
  const maskRow = (): BitsView['rows'][number] => ({ label: 'mask', bits: bitsOf(mask), value: String(mask) });
  const push = (line: number[], narration: string, v: BitsView) =>
    steps.push({ line, narration, vars: s === null ? { mask } : { mask, s }, view: v });
  const sNote = (v: number) => `s = ${v} (${bin(v)})`;

  push([L.decl, L.read], `อ่าน mask = ${mask} (${bin(mask)}) บิตที่เป็น 1 คือชิ้นที่อยู่ใน mask submask คือเซตที่ใช้ได้เฉพาะบิตเหล่านี้`, view([maskRow()], ''));
  s = mask;
  push([L.loop], `เริ่มที่ s = mask = ${mask} เป็น submask ที่ใหญ่ที่สุด`, view([maskRow(), { label: 's', bits: bitsOf(s), value: String(s) }], sNote(s)));
  for (;;) {
    push([L.print], `พิมพ์ s = ${bin(s)} ตอนนี้ s เป็น submask ของ mask ตัวหนึ่ง ทำงานกับมันตรงนี้`, view([maskRow(), { label: 's', bits: bitsOf(s), value: String(s) }], sNote(s)));
    if (s === 0) {
      push([L.stop], 's == 0 ครบทุก submask แล้ว (0 ก็เป็น submask ทำงานไปแล้ว) จึง break', view([maskRow(), { label: 's', bits: bitsOf(s), value: String(s) }], sNote(s)));
      break;
    }
    push([L.stop], `s = ${s} ไม่ใช่ 0 ยังไม่หยุด ไปรอบถัดไป`, view([maskRow(), { label: 's', bits: bitsOf(s), value: String(s) }], sNote(s)));
    const dec = s - 1;
    const next = dec & mask;
    s = next;
    push(
      [L.loop],
      `s = (s - 1) & mask: s - 1 = ${bin(dec)} (บิต 1 ต่ำสุดของ s กลายเป็น 0 และบิตที่ต่ำกว่ากลายเป็น 1 หมด) แล้ว & mask ตัดบิตที่ไม่อยู่ใน mask ทิ้ง ได้ ${bin(next)}`,
      view(
        [maskRow(), { label: 's - 1', bits: bitsOf(dec), value: String(dec) }, { label: 's', bits: bitsOf(next), value: String(next) }],
        sNote(next),
      ),
    );
  }
  return steps;
}

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const t = lines.length > 0 ? tokens(lines[0]) : [];
  const mask = t.length === 1 ? parseIntStrict(t[0], { min: 0, max: MAX_MASK }) : null;
  if (mask === null) errors.push({ line: 1, message: `Must be one integer mask from 0 to ${MAX_MASK} (the lesson prints 4 bits).` });
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: the mask.' });
  if (errors.length > 0 || mask === null) return { ok: false as const, errors };
  return { ok: true as const, value: { mask } as SubmaskInput };
}

const submaskEnumeration: AlgorithmModule<SubmaskInput, BitsView> = {
  code,
  inputFormat: 'One line: the mask, an integer from 0 to 15 (the code prints 4 bits). The loop visits every submask of it, largest first.',
  options: [],
  examples: [
    { name: 'mask = 1011 (11), the lesson example', input: '11' },
    { name: 'mask = 1111: every submask', input: '15' },
    { name: 'mask = 0101: two bits, four submasks', input: '5' },
  ],
  parse,
  trace: (input) => withBitsReserve(trace(input)),
  Renderer: BitsRenderer,
};

export default submaskEnumeration;
