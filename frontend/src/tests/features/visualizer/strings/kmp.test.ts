import kmp from '../../../../features/visualizer/algorithms/strings/kmp';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = kmp.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = kmp.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: the longest proper border of every prefix, by brute force. */
const refPi = (s: string) =>
  Array.from({ length: s.length }, (_, i) => {
    const u = s.slice(0, i + 1);
    for (let len = u.length - 1; len > 0; len--) if (u.slice(0, len) === u.slice(u.length - len)) return len;
    return 0;
  });

describe('KMP module', () => {
  it('parses every example', () => {
    expect(kmp.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of kmp.examples) expect(kmp.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('abcab  \r\nab \r\n\r\n')).toEqual({ text: 'abcab', pattern: 'ab' });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = kmp.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('abc')).toBe(2);
    expect(line('a'.repeat(17) + '\nab')).toBe(1);
    expect(line('abc\n' + 'a'.repeat(7))).toBe(2);
    expect(line('aBc\nab')).toBe(1);
    expect(line('abc\na#')).toBe(2);
    expect(line('abc\nab\nx')).toBe(3);
    expect(line('ab cd\nab')).toBe(1);
  });

  it('pi matches a brute-force reference and the answer matches indexOf on random inputs', () => {
    const rnd = mulberry32(31);
    for (let c = 0; c < 300; c++) {
      const text = Array.from({ length: 1 + Math.floor(rnd() * 16) }, () => 'ab'[Math.floor(rnd() * 2)]).join('');
      const pattern = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => 'ab'[Math.floor(rnd() * 2)]).join('');
      const steps = kmp.trace({ text, pattern });
      const full = steps.find((s) => s.line.some((l) => codeLines[l - 1].includes('return pi;')));
      expect(full?.view.rows[0].cells).toEqual(refPi(`${pattern}#${text}`));
      const last = steps[steps.length - 1];
      expect(last.vars.answer).toBe(text.indexOf(pattern) === -1 ? -1 : text.indexOf(pattern) + 1);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = kmp.trace(ok('abacabadabacaba\ncabad'));
    const has = (needle: string) => steps.filter((s) => textOf(s.line).includes(needle));
    expect(has('int k = pi[i - 1];').length).toBe(21 - 1);
    const fallbacks = has('while (k > 0 && s[i] != s[k]) k = pi[k - 1];').filter((s) => !textOf(s.line).includes('if (s[i] == s[k]) k++;'));
    expect(fallbacks.length).toBeGreaterThan(0);
    for (const s of fallbacks) expect(s.narration).toContain('ถอย');
    expect(has('pi[i] = k;').length).toBe(21 - 1);
    expect(has('if (pi[i] == m) {').length).toBe(13 - 6 + 1); // i = m+1 .. 13, where the match ends
    expect(has('int start = i - 2 * m;').length).toBe(1);
    expect(textOf(steps[steps.length - 1].line)).toContain('cout << start + 1');
  });

  it('follows the lesson hand trace: pi = 1 2 3 4 5 at the end of the match, prints 4', () => {
    const steps = kmp.trace(ok('abacabadabacaba\ncabad'));
    const last = steps[steps.length - 1];
    expect(last.vars.answer).toBe(4);
    const pi = steps.find((s) => s.line.some((l) => codeLines[l - 1].includes('return pi;')))?.view.rows[0].cells ?? [];
    expect(pi.slice(9, 14)).toEqual([1, 2, 3, 4, 5]);
    // the match is shown as the pattern aligned under the text
    expect(last.view.overlay?.chars.join('')).toBe('cabad');
    expect(last.view.overlay?.offset).toBe(9);
  });

  it('prints -1 when the pattern does not occur', () => {
    const steps = kmp.trace(ok('aaaa\nb'));
    const last = steps[steps.length - 1];
    expect(last.vars.answer).toBe(-1);
    expect(textOf(last.line)).toContain('cout << -1');
  });

  it('stays under MAX_STEPS at the limit', () => {
    for (const [text, pattern] of [['a'.repeat(16), 'a'.repeat(5) + 'b'], ['ab'.repeat(8), 'abababc'.slice(0, 6)], ['a'.repeat(16), 'a'.repeat(6)]]) {
      expect(kmp.trace({ text, pattern }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });
});
