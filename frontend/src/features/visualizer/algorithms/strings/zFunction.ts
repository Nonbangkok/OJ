import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import StringRenderer, { withStringReserve, type CharState, type StringView } from '../../renderers/strings/StringRenderer';

export interface ZInput {
  s: string;
}

export const MAX_LEN = 20;

// Copied verbatim from CP-Author/lessons/intermediate/10-strings/string-algorithms.md (the Z-function code block).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// z[i] = ความยาวของ prefix ร่วมที่ยาวที่สุดของ s กับ s[i..]  (กำหนด z[0] = 0)
vector<int> zFunction(const string &s) {
  int n = s.size();
  vector<int> z(n, 0);
  int l = 0, r = 0;                          // [l, r) คือกล่องที่ขวาสุดที่รู้ว่าเท่ากับ prefix
  for (int i = 1; i < n; i++) {
    if (i < r) z[i] = min(r - i, z[i - l]);  // ยืมคำตอบจากตำแหน่งคู่กันใน prefix
    while (i + z[i] < n && s[z[i]] == s[i + z[i]]) z[i]++;   // ขยายต่อเอง
    if (i + z[i] > r) {
      l = i;
      r = i + z[i];
    }
  }
  return z;
}

int main() {
  string s;
  cin >> s;
  vector<int> z = zFunction(s);
  for (int v : z) cout << v << ' ';
  cout << '\n';
}`;

const at = lineFinder(code, 'zFunction');
const L = (() => {
  const fn = at('vector<int> zFunction(const string &s) {');
  const mainLine = at('int main() {');
  return {
    n: at('int n = s.size();', fn),
    zInit: at('vector<int> z(n, 0);', fn),
    box: at('int l = 0, r = 0;', fn),
    loop: at('for (int i = 1; i < n; i++) {', fn),
    borrow: at('if (i < r) z[i] = min(r - i, z[i - l]);', fn),
    extend: at('while (i + z[i] < n && s[z[i]] == s[i + z[i]]) z[i]++;', fn),
    ifBox: at('if (i + z[i] > r) {', fn),
    setL: at('l = i;', fn),
    setR: at('r = i + z[i];', fn),
    ret: at('return z;', fn),
    read: at('cin >> s;', mainLine),
    call: at('vector<int> z = zFunction(s);', mainLine),
    print: at("for (int v : z) cout << v << ' ';", mainLine),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const toks = lines.length > 0 ? tokens(lines[0]) : [];
  let s: string | null = null;
  if (toks.length !== 1) errors.push({ line: 1, message: `Must hold the string: one word of 1 to ${MAX_LEN} lowercase letters.` });
  else if (!/^[a-z]+$/.test(toks[0])) errors.push({ line: 1, message: 'The string may only use the letters a to z (no spaces or capitals).' });
  else if (toks[0].length > MAX_LEN) errors.push({ line: 1, message: `The string has ${toks[0].length} letters; at most ${MAX_LEN} are allowed.` });
  else s = toks[0];
  if (lines.length > 1) errors.push({ line: 2, message: 'Only one line is expected: the string.' });
  if (errors.length > 0 || s === null) return { ok: false as const, errors };
  return { ok: true as const, value: { s } };
}

function trace({ s }: ZInput): Step<StringView>[] {
  const chars = s.split('');
  const n = chars.length;
  const z: number[] = Array(n).fill(0);
  let l = 0;
  let r = 0;
  let cur = 0; // z[0..cur] are shown (cur is the one being worked on)
  const steps: Step<StringView>[] = [];

  const view = (i: number | null, overlay: StringView['overlay'], states?: CharState[]): StringView => {
    const st: CharState[] = chars.map(() => 'plain' as const);
    for (let q = l; q < r; q++) st[q] = 'box';
    if (states) states.forEach((v, q) => { if (v !== 'plain') st[q] = v; });
    return {
      chars,
      charStates: st,
      pointers: [...(i === null ? [] : [{ name: 'i', index: i }]), { name: 'l', index: l }, { name: 'r', index: r }],
      overlay,
      rows: [{ name: 'z', cells: z.map((v, idx) => (idx <= cur ? v : null)), current: i }],
      table: null,
    };
  };
  const vars = (i: number | null) => ({
    s,
    z: arrayVar(z, { highlight: i === null ? [] : [i] }),
    l,
    r,
    ...(i === null ? {} : { i }),
  });
  const push = (line: number[], narration: string, i: number | null, overlay: StringView['overlay'] = null, states?: CharState[]) =>
    steps.push({ line, narration, vars: vars(i), view: view(i, overlay, states) });
  /** The prefix s[0..len) lined up under s[i..i+len), plus one more char still to compare when `pending`. */
  const overlayAt = (i: number, len: number, last: CharState | null): StringView['overlay'] => {
    const extra = last !== null && i + len < n;
    return {
      label: 'prefix',
      chars: chars.slice(0, len + (extra ? 1 : 0)),
      offset: i,
      states: [...Array(len).fill('match' as const), ...(extra ? [last as CharState] : [])],
    };
  };
  const matchStates = (i: number, len: number, last: CharState | null): CharState[] => {
    const st: CharState[] = chars.map(() => 'plain' as const);
    for (let q = i; q < i + len; q++) st[q] = 'match';
    if (last !== null && i + len < n) st[i + len] = last;
    return st;
  };

  push([L.read, L.call], `อ่านสตริง s = "${s}" แล้วเรียก zFunction(s) z[i] คือความยาวของ prefix ร่วมที่ยาวที่สุดของ s กับ s[i..]`, null);
  push([L.n, L.zInit, L.box], `n = ${n}, z เริ่มเป็น 0 ทุกช่อง (z[0] = 0 เสมอ) และกล่อง [l, r) = [0, 0) ยังว่างอยู่`, null);

  for (let i = 1; i < n; i++) {
    cur = i;
    push(
      [L.loop],
      i < r
        ? `i = ${i} อยู่ในกล่อง [${l}, ${r}) จึงยืมคำตอบจากตำแหน่งคู่กันใน prefix ได้`
        : `i = ${i} อยู่นอกกล่อง [${l}, ${r}) ยังไม่มีอะไรให้ยืม z[${i}] เริ่มที่ 0 แล้วเทียบเอง`,
      i,
    );
    if (i < r) {
      z[i] = Math.min(r - i, z[i - l]);
      push(
        [L.borrow],
        `ยืมจากตำแหน่งคู่กัน: z[i] = min(r - i, z[i - l]) = min(${r - i}, z[${i - l}] = ${z[i - l]}) = ${z[i]} (ไม่เกินขอบกล่อง)`,
        i,
        overlayAt(i, z[i], null),
        matchStates(i, z[i], null),
      );
    }
    while (i + z[i] < n && chars[z[i]] === chars[i + z[i]]) {
      z[i]++;
      push(
        [L.extend],
        `s[${z[i] - 1}] = '${chars[z[i] - 1]}' == s[${i + z[i] - 1}] = '${chars[i + z[i] - 1]}' ตรงกัน จึงขยาย z[${i}] เป็น ${z[i]}`,
        i,
        overlayAt(i, z[i], 'current'),
        matchStates(i, z[i], 'current'),
      );
    }
    push(
      [L.extend],
      i + z[i] >= n
        ? `i + z[i] = ${i + z[i]} ชนปลายสตริง (n = ${n}) จึงหยุดขยาย z[${i}] = ${z[i]}`
        : `s[${z[i]}] = '${chars[z[i]]}' != s[${i + z[i]}] = '${chars[i + z[i]]}' ไม่ตรง จึงหยุดขยาย z[${i}] = ${z[i]}`,
      i,
      overlayAt(i, z[i], 'mismatch'),
      matchStates(i, z[i], 'mismatch'),
    );
    if (i + z[i] > r) {
      l = i;
      r = i + z[i];
      push([L.ifBox, L.setL, L.setR], `i + z[i] = ${i + z[i]} > r จึงได้กล่องที่ขวาสุดใหม่ l = ${l}, r = ${r} ซึ่ง s[${l}..${r}) เท่ากับ prefix ยาว ${r - l}`, i, null);
    } else {
      push([L.ifBox], `i + z[i] = ${i + z[i]} ไม่เกิน r = ${r} กล่องเดิมยังขวาสุดอยู่ ไม่ต้องเปลี่ยน`, i, null);
    }
  }
  cur = n - 1;
  push([L.ret, L.print], `ได้ z ครบทุกตำแหน่ง แล้วพิมพ์ออกมา: ${z.join(' ')}`, null);
  return steps;
}

const zFunctionModule: AlgorithmModule<ZInput, StringView> = {
  code,
  inputFormat: `One line: the string s (1 to ${MAX_LEN} lowercase letters).`,
  options: [],
  examples: [
    { name: 'The lesson example', input: 'aabxaab' },
    { name: 'A repeating pattern', input: 'abababababab' },
    { name: 'All the same letter', input: 'aaaaaaaaaa' },
    { name: 'No repeats', input: 'abcdefgh' },
  ],
  parse,
  trace: (input) => withStringReserve(trace(input)),
  Renderer: StringRenderer,
};

export default zFunctionModule;
