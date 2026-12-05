import zFunction from '../../../../features/visualizer/algorithms/strings/zFunction';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = zFunction.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = zFunction.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: longest common prefix of s and s[i..], compared char by char. */
const refZ = (s: string) =>
  Array.from({ length: s.length }, (_, i) => {
    if (i === 0) return 0;
    let len = 0;
    while (i + len < s.length && s[len] === s[i + len]) len++;
    return len;
  });

describe('Z-function module', () => {
  it('parses every example', () => {
    expect(zFunction.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of zFunction.examples) expect(zFunction.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('aabxaab  \r\n\r\n')).toEqual({ s: 'aabxaab' });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = zFunction.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('a'.repeat(21))).toBe(1);
    expect(line('abC')).toBe(1);
    expect(line('ab cd')).toBe(1);
    expect(line('abc\nabc')).toBe(2);
  });

  it('z matches a brute-force reference on random strings', () => {
    const rnd = mulberry32(41);
    for (let c = 0; c < 400; c++) {
      const s = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () => 'ab'[Math.floor(rnd() * 2)]).join('');
      const steps = zFunction.trace({ s });
      const last = steps[steps.length - 1];
      expect(last.view.rows[0].cells).toEqual(refZ(s));
      expect(last.vars.z).toEqual(expect.objectContaining({ items: refZ(s) }));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      // the box [l, r) always equals a prefix of s
      for (const st of steps) {
        const ptr = Object.fromEntries(st.view.pointers.map((p) => [p.name, p.index]));
        expect(s.slice(ptr.l, ptr.r)).toBe(s.slice(0, ptr.r - ptr.l));
      }
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = zFunction.trace(ok('aabxaab'));
    const has = (needle: string) => steps.filter((s) => textOf(s.line).includes(needle));
    expect(has('for (int i = 1; i < n; i++) {').length).toBe(6);
    const borrows = has('z[i] = min(r - i, z[i - l]);');
    expect(borrows.length).toBeGreaterThan(0);
    for (const s of borrows) expect(s.narration).toContain('ยืม');
    const ext = has('while (i + z[i] < n && s[z[i]] == s[i + z[i]]) z[i]++;');
    expect(ext.length).toBeGreaterThan(0);
    const updates = has('l = i;');
    for (const s of updates) expect(textOf(s.line)).toContain('r = i + z[i];');
    expect(textOf(steps[steps.length - 1].line)).toContain('cout << v');
  });

  it('follows the lesson example: aabxaab gives 0 1 0 0 3 1 0 and borrows z[1] at i = 5', () => {
    const steps = zFunction.trace(ok('aabxaab'));
    expect(steps[steps.length - 1].view.rows[0].cells).toEqual([0, 1, 0, 0, 3, 1, 0]);
    const borrow = steps.find((s) => s.view.pointers.find((p) => p.name === 'i')?.index === 5 && textOf(s.line).includes('z[i] = min'));
    expect(borrow?.narration).toContain('z[1]');
    const ptr = Object.fromEntries((borrow?.view.pointers ?? []).map((p) => [p.name, p.index]));
    expect(ptr.l).toBe(4);
    expect(ptr.r).toBe(7);
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const s of ['a'.repeat(20), 'ab'.repeat(10), 'abcdefghijklmnopqrst', 'aaaaaaaaaab'.repeat(2).slice(0, 20)]) {
      expect(zFunction.trace({ s }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });
});
