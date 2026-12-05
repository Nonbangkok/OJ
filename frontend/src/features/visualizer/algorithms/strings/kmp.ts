import type { AlgorithmModule, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import StringRenderer, { withStringReserve, type CharState, type StringView } from '../../renderers/strings/StringRenderer';

export interface KmpInput {
  text: string;
  pattern: string;
}

export const MAX_TEXT = 16;
export const MAX_PATTERN = 6;

// Copied verbatim from CP-Author/lessons/intermediate/10-strings/string-algorithms.md ("Template: KMP หาตำแหน่งแรกที่คำปรากฏ").
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

// pi[i] = ความยาวของ border ที่ยาวที่สุด (prefix ที่เป็น suffix ด้วย แต่ไม่ใช่ทั้งก้อน) ของ s[0..i]
vector<int> prefixFunction(const string &s) {
  int n = s.size();
  vector<int> pi(n, 0);
  for (int i = 1; i < n; i++) {
    int k = pi[i - 1];                       // border ที่ยาวที่สุดของ s[0..i-1]
    while (k > 0 && s[i] != s[k]) k = pi[k - 1];   // ต่อไม่ได้ -> ถอยไป border ที่สั้นลง
    if (s[i] == s[k]) k++;                   // ต่อได้ -> ยาวขึ้นหนึ่ง
    pi[i] = k;
  }
  return pi;
}

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  string text, pattern;
  cin >> text >> pattern;
  int m = pattern.size();
  // ต่อ pattern + '#' + text  ('#' ไม่อยู่ในทั้งสองสตริง border จึงยาวเกิน m ไม่ได้)
  vector<int> pi = prefixFunction(pattern + '#' + text);
  for (int i = m + 1; i < (int)pi.size(); i++) {
    if (pi[i] == m) {                        // pattern จบที่ตำแหน่งนี้ของ text
      int start = i - 2 * m;                 // ตำแหน่งเริ่มใน text (นับจาก 0)
      cout << start + 1 << '\n';             // พิมพ์แบบนับจาก 1
      return 0;
    }
  }
  cout << -1 << '\n';
}`;

const at = lineFinder(code, 'kmp');
const L = (() => {
  const fn = at('vector<int> prefixFunction(const string &s) {');
  const mainLine = at('int main() {');
  const scan = at('for (int i = m + 1; i < (int)pi.size(); i++) {');
  return {
    n: at('int n = s.size();', fn),
    piInit: at('vector<int> pi(n, 0);', fn),
    loop: at('for (int i = 1; i < n; i++) {', fn),
    k: at('int k = pi[i - 1];', fn),
    whileLine: at('while (k > 0 && s[i] != s[k]) k = pi[k - 1];', fn),
    ifLine: at('if (s[i] == s[k]) k++;', fn),
    setPi: at('pi[i] = k;', fn),
    ret: at('return pi;', fn),
    read: at('cin >> text >> pattern;', mainLine),
    m: at('int m = pattern.size();', mainLine),
    call: at("vector<int> pi = prefixFunction(pattern + '#' + text);", mainLine),
    scan,
    isMatch: at('if (pi[i] == m) {', scan),
    start: at('int start = i - 2 * m;', scan),
    print: at('cout << start + 1', scan),
    none: at('cout << -1', scan),
  };
})();

function parse(text: string) {
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  const word = (lineNo: number, noun: string, max: number): string | null => {
    const toks = lineNo <= lines.length ? tokens(lines[lineNo - 1]) : [];
    if (toks.length !== 1) {
      errors.push({ line: lineNo, message: `Must hold the ${noun}: one word of 1 to ${max} lowercase letters.` });
      return null;
    }
    if (!/^[a-z]+$/.test(toks[0])) {
      errors.push({ line: lineNo, message: `The ${noun} may only use the letters a to z (no "#", spaces or capitals).` });
      return null;
    }
    if (toks[0].length > max) {
      errors.push({ line: lineNo, message: `The ${noun} has ${toks[0].length} letters; at most ${max} are allowed.` });
      return null;
    }
    return toks[0];
  };
  const textWord = word(1, 'text', MAX_TEXT);
  const pattern = word(2, 'pattern', MAX_PATTERN);
  if (lines.length > 2) errors.push({ line: 3, message: 'Only two lines are expected: the text, then the pattern.' });
  if (errors.length > 0 || textWord === null || pattern === null) return { ok: false as const, errors };
  return { ok: true as const, value: { text: textWord, pattern } };
}

function trace({ text, pattern }: KmpInput): Step<StringView>[] {
  const m = pattern.length;
  const s = `${pattern}#${text}`;
  const chars = s.split('');
  const n = chars.length;
  const pi: number[] = Array(n).fill(0);
  let computed = -1; // pi[0..computed] are shown
  const steps: Step<StringView>[] = [];

  const base = (): CharState[] => chars.map((c) => (c === '#' ? 'sep' : 'plain'));
  const view = (
    states: CharState[],
    pointers: { name: string; index: number }[],
    overlay: StringView['overlay'],
    current: number | null,
  ): StringView => ({
    chars,
    charStates: states,
    pointers,
    overlay,
    rows: [{ name: 'pi', cells: pi.map((v, idx) => (idx <= computed ? v : null)), current }],
    table: null,
  });
  const vars = (extra: Record<string, number | string | null | ReturnType<typeof arrayVar>> = {}) => ({
    s,
    pi: arrayVar(pi, { highlight: computed >= 0 ? [computed] : [] }),
    ...extra,
  });

  /** The first k chars of s are lined up under s[i-k..i-1]; the last overlay char s[k] sits under s[i]. */
  const compare = (i: number, k: number, last: CharState) => {
    const states = base();
    for (let q = i - k; q < i; q++) states[q] = 'match';
    states[i] = last === 'plain' ? 'current' : last;
    return view(
      states,
      [{ name: 'i', index: i }],
      {
        label: `s[0..${k}]`,
        chars: chars.slice(0, k + 1),
        offset: i - k,
        states: [...Array(k).fill('match' as const), last === 'plain' ? 'current' : last],
      },
      null,
    );
  };
  const push = (line: number[], narration: string, v: StringView, extra: Parameters<typeof vars>[0] = {}) =>
    steps.push({ line, narration, vars: vars(extra), view: v });

  push([L.read, L.m], `อ่าน text = "${text}" กับ pattern = "${pattern}" (m = ${m})`, view(base(), [], null, null), { text, pattern, m });
  push(
    [L.call],
    `ต่อสตริงเป็น s = pattern + '#' + text = "${s}" ('#' ไม่อยู่ในทั้งสองสตริง border จึงยาวเกิน m = ${m} ไม่ได้) แล้วคำนวณ pi ของ s ทั้งก้อน`,
    view(base(), [], null, null),
    { m },
  );
  computed = 0;
  push([L.n, L.piInit], `n = s.size() = ${n} และ pi เริ่มเป็น 0 ทุกช่อง pi[0] = 0 เสมอ (สตริงยาว 1 ไม่มี border)`, view(base(), [], null, 0), { n });

  for (let i = 1; i < n; i++) {
    let k = pi[i - 1];
    push(
      [L.loop, L.k],
      `i = ${i}: เริ่มจาก border ที่ยาวที่สุดของ s[0..${i - 1}] คือ k = pi[${i - 1}] = ${k} แล้วลองต่อด้วย s[${i}] = '${chars[i]}' เทียบกับ s[${k}] = '${chars[k]}'`,
      compare(i, k, 'plain'),
      { i, k },
    );
    while (k > 0 && chars[i] !== chars[k]) {
      const next = pi[k - 1];
      push(
        [L.whileLine],
        `s[${i}] = '${chars[i]}' != s[${k}] = '${chars[k]}' ต่อไม่ได้ จึงถอยไป border ที่สั้นลง k = pi[${k - 1}] = ${next}`,
        compare(i, k, 'mismatch'),
        { i, k: next },
      );
      k = next;
    }
    const matched = chars[i] === chars[k];
    if (matched) {
      push(
        [L.whileLine, L.ifLine],
        `s[${i}] = '${chars[i]}' == s[${k}] = '${chars[k]}' ต่อได้ จึง k++ เป็น ${k + 1}`,
        compare(i, k, 'match'),
        { i, k: k + 1 },
      );
      k++;
    } else {
      push(
        [L.whileLine, L.ifLine],
        `${k === 0 ? 'k = 0 แล้ว ' : ''}s[${i}] = '${chars[i]}' != s[${k}] = '${chars[k]}' ต่อไม่ได้เลย k ยังเป็น ${k}`,
        compare(i, k, 'mismatch'),
        { i, k },
      );
    }
    pi[i] = k;
    computed = i;
    const states = base();
    for (let q = i - k + 1; q <= i; q++) states[q] = 'match';
    push(
      [L.setPi],
      `pi[${i}] = ${k}${k > 0 ? ` (border "${s.slice(0, k)}" เป็นทั้งหัวและท้ายของ s[0..${i}])` : ' (ไม่มี border)'}`,
      view(
        states,
        [{ name: 'i', index: i }],
        k > 0 ? { label: 'border', chars: chars.slice(0, k), offset: i - k + 1, states: Array(k).fill('match' as const) } : null,
        i,
      ),
      { i, k },
    );
  }
  computed = n - 1;
  push([L.ret], `คำนวณ pi ของ s ครบแล้ว ที่ตำแหน่งไหนที่ pi = m = ${m} แปลว่า pattern ทั้งคำจบตรงนั้น`, view(base(), [], null, null), { n });

  for (let i = m + 1; i < n; i++) {
    const states = base();
    states[i] = 'current';
    const border = pi[i];
    if (border > 0) for (let q = i - border + 1; q <= i; q++) states[q] = border === m ? 'match' : 'box';
    const overlay = border > 0
      ? { label: border === m ? 'pattern' : 'border', chars: chars.slice(0, border), offset: i - border + 1, states: Array(border).fill(border === m ? ('match' as const) : ('box' as const)) }
      : null;
    if (pi[i] === m) {
      push(
        [L.scan, L.isMatch],
        `i = ${i}: pi[${i}] = ${pi[i]} == m = ${m} pattern ทั้งคำจบที่ตำแหน่งนี้ของ text`,
        view(states, [{ name: 'i', index: i }], overlay, i),
        { i, m },
      );
      const start = i - 2 * m;
      push(
        [L.start],
        `start = i - 2m = ${i} - ${2 * m} = ${start} (นับจาก 0 ใน text)`,
        view(states, [{ name: 'i', index: i }], overlay, i),
        { i, start },
      );
      push(
        [L.print],
        `พิมพ์ start + 1 = ${start + 1} (นับจาก 1) แล้วจบโปรแกรม`,
        view(states, [{ name: 'i', index: i }], overlay, i),
        { i, start, answer: start + 1 },
      );
      return steps;
    }
    push(
      [L.scan, L.isMatch],
      `i = ${i}: pi[${i}] = ${pi[i]} != m = ${m} ยังไม่ครบทั้งคำ (ตรงกับหัวของ pattern อยู่ ${pi[i]} ตัว)`,
      view(states, [{ name: 'i', index: i }], overlay, i),
      { i, m },
    );
  }
  push([L.none], 'เดินจนหมด text แล้วไม่มีตำแหน่งไหนที่ pi = m จึงพิมพ์ -1', view(base(), [], null, null), { answer: -1 });
  return steps;
}

const kmp: AlgorithmModule<KmpInput, StringView> = {
  code,
  inputFormat: `Line 1: the text (1 to ${MAX_TEXT} lowercase letters). Line 2: the pattern (1 to ${MAX_PATTERN} lowercase letters). Prints where the pattern first occurs.`,
  options: [],
  examples: [
    { name: 'The lesson example', input: 'abacabadabacaba\ncabad' },
    { name: 'Pattern with a repeating border', input: 'aabaabaaabaab\naabaaa' },
    { name: 'No occurrence', input: 'aaaaaaaa\naab' },
    { name: 'Pattern longer than its borders suggest', input: 'abababababc\nababc' },
  ],
  parse,
  trace: (input) => withStringReserve(trace(input)),
  Renderer: StringRenderer,
};

export default kmp;
