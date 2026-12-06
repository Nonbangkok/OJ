import type { AlgorithmModule, Options, ParseError, Step } from '../../types';
import { lineFinder } from '../../codeLines';
import { parseIntStrict, splitLines, tokens } from '../../parseUtil';
import { arrayVar } from '../../varShapes';
import StringRenderer, { withStringReserve, type CharState, type StringView } from '../../renderers/strings/StringRenderer';

export interface HashQuery {
  l1: number;
  r1: number;
  l2: number;
  r2: number;
}
export interface RollingHashInput {
  /** What `rng()` returns, an unsigned 64-bit value in decimal (the lesson draws it at random each run). */
  rng: string;
  s: string;
  queries: HashQuery[];
}

export const MAX_LEN = 12;
export const MAX_QUERIES = 3;
/** What `rng()` returns by default: big enough that base = rng % (MOD - 1000) + 500 is large and the hashes wrap mod 2^61 - 1. */
export const DEFAULT_RNG = '1234567890123456789';
const U64_MAX = (BigInt(1) << BigInt(64)) - BigInt(1);

// Copied from CP-Author/lessons/intermediate/10-strings/string-algorithms.md ("Template: ถามว่า substring สองชิ้นเท่ากันไหม").
// No change to the code. The program draws its base from rng(); the visualizer lets you choose the value rng() returns (Options).
const code = String.raw`#include <bits/stdc++.h>
using namespace std;

typedef unsigned long long ull;
const ull MOD = (1ULL << 61) - 1;

ull mulmod(ull a, ull b) {                   // a * b mod (2^61 - 1) โดยไม่ล้น
  unsigned __int128 p = (unsigned __int128)a * b;
  ull r = (ull)(p & MOD) + (ull)(p >> 61);   // เพราะ 2^61 = 1 (mod 2^61 - 1)
  return r >= MOD ? r - MOD : r;
}

struct Hasher {
  vector<ull> h, pw;                         // h[i] = hash ของ s[0..i)   pw[i] = base^i
  Hasher(const string &s, ull base) : h(s.size() + 1, 0), pw(s.size() + 1, 1) {
    for (size_t i = 0; i < s.size(); i++) {
      h[i + 1] = (mulmod(h[i], base) + (unsigned char)s[i]) % MOD;
      pw[i + 1] = mulmod(pw[i], base);
    }
  }
  ull get(int l, int len) const {            // hash ของ s[l .. l+len)
    ull x = h[l + len] + MOD - mulmod(h[l], pw[len]);
    return x >= MOD ? x - MOD : x;
  }
};

int main() {
  ios::sync_with_stdio(false);
  cin.tie(nullptr);
  int n, q;
  string s;
  cin >> n >> q >> s;
  mt19937_64 rng(chrono::steady_clock::now().time_since_epoch().count());
  ull base = rng() % (MOD - 1000) + 500;     // base สุ่มทุกครั้งที่รัน กันเคสที่ออกแบบมาชน
  Hasher hs(s, base);
  while (q--) {
    int l1, r1, l2, r2;                      // นับจาก 1 รวมปลาย
    cin >> l1 >> r1 >> l2 >> r2;
    int len1 = r1 - l1 + 1, len2 = r2 - l2 + 1;
    bool same = len1 == len2 && hs.get(l1 - 1, len1) == hs.get(l2 - 1, len2);
    cout << (same ? "Yes" : "No") << '\n';
  }
}`;

const at = lineFinder(code, 'rollingHash');
const L = (() => {
  const mulmodFn = at('ull mulmod(ull a, ull b) {');
  const ctor = at('Hasher(const string &s, ull base)');
  const getFn = at('ull get(int l, int len) const {');
  const mainLine = at('int main() {');
  const queryLoop = at('while (q--) {', mainLine);
  return {
    mod: at('const ull MOD = (1ULL << 61) - 1;'),
    mulmod: at('unsigned __int128 p = (unsigned __int128)a * b;', mulmodFn),
    ctor,
    buildLoop: at('for (size_t i = 0; i < s.size(); i++) {', ctor),
    setH: at('h[i + 1] = (mulmod(h[i], base) + (unsigned char)s[i]) % MOD;', ctor),
    setPw: at('pw[i + 1] = mulmod(pw[i], base);', ctor),
    getX: at('ull x = h[l + len] + MOD - mulmod(h[l], pw[len]);', getFn),
    getRet: at('return x >= MOD ? x - MOD : x;', getFn),
    read: at('cin >> n >> q >> s;', mainLine),
    base: at('ull base = ', mainLine),
    build: at('Hasher hs(s, base);', mainLine),
    queryLoop,
    readQuery: at('cin >> l1 >> r1 >> l2 >> r2;', queryLoop),
    lens: at('int len1 = r1 - l1 + 1, len2 = r2 - l2 + 1;', queryLoop),
    same: at('bool same = len1 == len2 && hs.get(l1 - 1, len1) == hs.get(l2 - 1, len2);', queryLoop),
    print: at('cout << (same ? "Yes" : "No")', queryLoop),
  };
})();

const M = (BigInt(1) << BigInt(61)) - BigInt(1);
const mulmod = (a: bigint, b: bigint): bigint => {
  const p = a * b;
  const r = (p & M) + (p >> BigInt(61));
  return r >= M ? r - M : r;
};

function parse(text: string, options: Options) {
  const rngText = options.rng ?? DEFAULT_RNG;
  const lines = splitLines(text);
  const errors: ParseError[] = [];
  let n: number | null = null;
  let q: number | null = null;
  const head = lines.length > 0 ? tokens(lines[0]) : [];
  if (head.length !== 2) {
    errors.push({ line: 1, message: `Must hold n and q: the string length (1 to ${MAX_LEN}) and the number of queries (1 to ${MAX_QUERIES}).` });
  } else {
    n = parseIntStrict(head[0], { min: 1, max: MAX_LEN });
    q = parseIntStrict(head[1], { min: 1, max: MAX_QUERIES });
    if (n === null) errors.push({ line: 1, message: `n must be an integer between 1 and ${MAX_LEN}, got "${head[0]}".` });
    if (q === null) errors.push({ line: 1, message: `q must be an integer between 1 and ${MAX_QUERIES}, got "${head[1]}".` });
  }
  let s: string | null = null;
  if (n !== null && q !== null) {
    const toks = lines.length > 1 ? tokens(lines[1]) : [];
    if (toks.length !== 1 || !/^[a-z]+$/.test(toks[0])) errors.push({ line: 2, message: 'Must hold the string s: one word of lowercase letters a to z.' });
    else if (toks[0].length !== n) errors.push({ line: 2, message: `s has ${toks[0].length} letters but n = ${n}.` });
    else s = toks[0];
  }
  const queries: HashQuery[] = [];
  if (n !== null && q !== null) {
    for (let j = 0; j < q; j++) {
      const lineNo = 3 + j;
      if (lineNo > lines.length) {
        errors.push({ line: lineNo, message: `Expected ${q} query lines, found ${Math.max(0, lines.length - 2)}.` });
        break;
      }
      const toks = tokens(lines[lineNo - 1]);
      const v = toks.length === 4 ? toks.map((t) => parseIntStrict(t, { min: 1, max: n as number })) : null;
      if (v === null || v.some((x) => x === null)) {
        errors.push({ line: lineNo, message: `Must be "l1 r1 l2 r2": four integers between 1 and n = ${n}.` });
      } else if ((v[0] as number) > (v[1] as number) || (v[2] as number) > (v[3] as number)) {
        errors.push({ line: lineNo, message: 'Each range needs l <= r.' });
      } else {
        queries.push({ l1: v[0] as number, r1: v[1] as number, l2: v[2] as number, r2: v[3] as number });
      }
    }
    if (lines.length > 2 + q) errors.push({ line: 3 + q, message: `Only ${q} query lines are expected; remove line ${3 + q}.` });
  }
  if (errors.length > 0 || s === null) return { ok: false as const, errors };
  const rngValue = /^\d+$/.test(rngText) ? BigInt(rngText) : BigInt(-1);
  if (rngValue < BigInt(0) || rngValue > U64_MAX) return { ok: false as const, errors: [{ line: 0, message: 'rng() must be an unsigned 64-bit integer.' }] };
  return { ok: true as const, value: { rng: rngValue.toString(), s, queries } };
}

function trace({ rng, s, queries }: RollingHashInput): Step<StringView>[] {
  const chars = s.split('');
  const n = chars.length;
  const base = BigInt(rng) % (M - BigInt(1000)) + BigInt(500);
  const h: bigint[] = Array(n + 1).fill(BigInt(0));
  const pw: bigint[] = Array(n + 1).fill(BigInt(1));
  let built = -1; // table rows 0..built are filled
  let states: CharState[] = chars.map(() => 'plain' as const);
  let current: number | null = null;
  let marked: number[] = [];
  const steps: Step<StringView>[] = [];

  const view = (): StringView => ({
    chars,
    charStates: states,
    pointers: [],
    overlay: null,
    rows: [],
    table: {
      head: ['i', 'h[i]', 'pw[i]'],
      rows: Array.from({ length: n + 1 }, (_, i) => (i <= built ? [String(i), h[i].toString(), pw[i].toString()] : [String(i), '', ''])),
      current,
      marked,
    },
  });
  const vars = (extra: Record<string, string | number | ReturnType<typeof arrayVar>> = {}) => ({
    s,
    ...(built >= 0 ? { h: arrayVar(h.slice(0, built + 1).map(String)), pw: arrayVar(pw.slice(0, built + 1).map(String)) } : {}),
    ...extra,
  });
  const push = (line: number[], narration: string, extra: Record<string, string | number | ReturnType<typeof arrayVar>> = {}) =>
    steps.push({ line, narration, vars: vars(extra), view: view() });

  push([L.read], `อ่าน n = ${n}, q = ${queries.length} และสตริง s = "${s}"`, { n, q: queries.length });
  push(
    [L.mod, L.base],
    `ใช้ MOD = 2^61 - 1 = ${M.toString()} (จำนวนเฉพาะ) สมมติ rng() ได้ ${rng} จึง base = rng() % (MOD - 1000) + 500 = ${base}`,
    { rng, base: base.toString() },
  );
  built = 0;
  current = 0;
  push([L.build, L.ctor], 'สร้าง Hasher: h[i] = hash ของ s[0..i) กับ pw[i] = base^i เริ่มที่ h[0] = 0 (สตริงว่าง) และ pw[0] = 1', { base: base.toString() });
  for (let i = 0; i < n; i++) {
    h[i + 1] = (mulmod(h[i], base) + BigInt(chars[i].charCodeAt(0))) % M;
    pw[i + 1] = mulmod(pw[i], base);
    built = i + 1;
    current = i + 1;
    states = chars.map((_, q) => (q === i ? 'current' : q < i ? 'match' : 'plain'));
    push(
      [L.buildLoop, L.setH, L.setPw],
      `i = ${i}: s[${i}] = '${chars[i]}' (รหัส ${chars[i].charCodeAt(0)}) จึงได้ h[${i + 1}] = (h[${i}] * base + ${chars[i].charCodeAt(0)}) mod MOD = ${h[i + 1]} และ pw[${i + 1}] = base^${i + 1} mod MOD = ${pw[i + 1]}`,
      { base: base.toString(), i },
    );
  }
  for (const { l1, r1, l2, r2 } of queries) {
    states = chars.map((_, q) => {
      const a = q >= l1 - 1 && q < r1;
      const b = q >= l2 - 1 && q < r2;
      return a && b ? 'rangeAB' : a ? 'rangeA' : b ? 'rangeB' : 'plain';
    });
    current = null;
    marked = [];
    const sub = (l: number, r: number) => s.slice(l - 1, r);
    push([L.queryLoop, L.readQuery], `คำถามใหม่: s[${l1}..${r1}] = "${sub(l1, r1)}" (กรอบทึบ) กับ s[${l2}..${r2}] = "${sub(l2, r2)}" (กรอบจุด) เท่ากันไหม (นับจาก 1 รวมปลาย)`, { l1, r1, l2, r2 });
    const len1 = r1 - l1 + 1;
    const len2 = r2 - l2 + 1;
    push([L.lens], `len1 = r1 - l1 + 1 = ${len1}, len2 = r2 - l2 + 1 = ${len2}`, { l1, r1, l2, r2, len1, len2 });
    let same = false;
    if (len1 !== len2) {
      push([L.same], `len1 = ${len1} != len2 = ${len2} จึงเป็น false ตั้งแต่ตัวแรกของ && ไม่ต้องเรียก get เลย`, { len1, len2, same: 'false' });
    } else {
      const got: string[] = [];
      for (const [l, len, tag] of [[l1 - 1, len1, 'hs.get(l1 - 1, len1)'], [l2 - 1, len2, 'hs.get(l2 - 1, len2)']] as const) {
        let x = h[l + len] + M - mulmod(h[l], pw[len]);
        marked = [l, l + len];
        const raw = x;
        push(
          [L.same, L.getX],
          `${tag}: x = h[${l + len}] + MOD - mulmod(h[${l}], pw[${len}]) = ${raw} (เลื่อนหลักของ h[${l}] ด้วย pw[${len}] ก่อนลบ)`,
          { l, len, x: raw.toString() },
        );
        if (x >= M) x -= M;
        got.push(x.toString());
        push([L.getRet], `x ${raw >= M ? '>= MOD จึงลบ MOD' : '< MOD ใช้ค่าเดิม'} ได้ hash = ${x}`, { l, len, got: x.toString() });
      }
      same = got[0] === got[1];
      marked = [];
      push([L.same], `เทียบ hash ${got[0]} กับ ${got[1]}: ${same ? 'เท่ากัน' : 'ไม่เท่ากัน'} จึง same = ${same}`, { len1, len2, same: String(same) });
    }
    push([L.print], `same = ${same} จึงพิมพ์ ${same ? 'Yes' : 'No'}`, { answer: same ? 'Yes' : 'No' });
  }
  return steps;
}

const rollingHash: AlgorithmModule<RollingHashInput, StringView> = {
  code,
  inputFormat: `Line 1: n and q (n = length of s, 1 to ${MAX_LEN}; q = 1 to ${MAX_QUERIES}). Line 2: s (n lowercase letters). Then q lines "l1 r1 l2 r2" (1-based, inclusive): are s[l1..r1] and s[l2..r2] equal? The option sets the value rng() returns, which fixes the base.`,
  options: [
    {
      key: 'rng',
      label: 'rng() returns',
      choices: [
        { value: DEFAULT_RNG, label: '1234567890123456789 (large: the hashes wrap mod 2^61 - 1)' },
        { value: '12345', label: '12345 (small base: no wrapping for short strings)' },
        { value: U64_MAX.toString(), label: '2^64 - 1 (the largest value rng() can return)' },
      ],
      defaultValue: DEFAULT_RNG,
    },
  ],
  examples: [
    { name: 'The lesson example', input: '11 3\nabracadabra\n1 4 8 11\n1 3 8 10\n2 2 4 4' },
    { name: 'Repeats and different lengths', input: '8 3\nabababab\n1 4 5 8\n1 3 2 4\n1 2 1 3' },
    { name: 'Same start, different end', input: '6 2\naabaab\n1 3 4 6\n1 2 2 3' },
  ],
  parse,
  trace: (input) => withStringReserve(trace(input)),
  Renderer: StringRenderer,
};

export default rollingHash;
