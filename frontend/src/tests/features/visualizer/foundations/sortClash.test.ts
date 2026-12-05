import sortClash, { type SortClashInput } from '../../../../features/visualizer/algorithms/foundations/sortClash';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errorsOf = (text: string) => {
  const r = sortClash.parse(text, {});
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string): SortClashInput => {
  const r = sortClash.parse(text, {});
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const codeLines = sortClash.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

/** Independent oracle: do any two meetings overlap (half-open [s, e))? Tries every pair. */
const anyClash = (m: { s: number; e: number }[]) => m.some((p, i) => m.slice(i + 1).some((q) => p.s < q.e && q.s < p.e));

describe('sort, then check neighbours (meeting clash) module', () => {
  it('parses every example', () => {
    expect(sortClash.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of sortClash.examples) expect(errorsOf(ex.input)).toEqual([]);
  });

  it('parses a CRLF paste with trailing spaces and blank lines', () => {
    expect(valueOf('3 \r\n10 20 \r\n1 5\r\n7 9  \r\n\r\n')).toEqual({ meetings: [{ s: 10, e: 20 }, { s: 1, e: 5 }, { s: 7, e: 9 }] });
  });

  it('rejects limits on the line they come from', () => {
    expect(errorsOf('')[0].line).toBe(1);
    expect(errorsOf('x')[0].line).toBe(1);
    expect(errorsOf('0')[0].line).toBe(1);
    expect(errorsOf('13')[0].line).toBe(1);
    expect(errorsOf('2\n1 2')[0].line).toBe(3); // the second meeting is missing: points at where it should be
    expect(errorsOf('1\n1 2\n3 4')[0].line).toBe(3);
    expect(errorsOf('1\n1')[0].line).toBe(2);
    expect(errorsOf('1\n5 5')[0].line).toBe(2); // s < e
    expect(errorsOf('1\n6 5')[0].line).toBe(2);
    expect(errorsOf('1\n1 100')[0].line).toBe(2);
    expect(errorsOf('1\n-1 5')[0].line).toBe(2);
    const many = errorsOf('2\n1 x\n3 y');
    expect(many.map((e) => e.line)).toEqual([2, 3]);
  });

  it('agrees with an every-pair oracle on random meetings', () => {
    const rnd = mulberry32(13);
    for (let c = 0; c < 500; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const meetings = Array.from({ length: n }, () => {
        const s = Math.floor(rnd() * 40);
        return { s, e: s + 1 + Math.floor(rnd() * 12) };
      });
      const steps = sortClash.trace({ meetings });
      const last = steps[steps.length - 1];
      expect(last.vars.clash).toBe(anyClash(meetings));
      expect(last.view.clashAt.length > 0).toBe(anyClash(meetings));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      expect(steps.length).toBe(n + 4); // read, sort, clash = false, n - 1 compares, loop exit, print
      // the rows really are sorted after the sort step, and nothing was lost
      const sortedRows = steps[1].view.rows;
      expect(sortedRows.map((r) => r.id).sort((p, q) => p - q)).toEqual(meetings.map((_, i) => i + 1));
      for (let i = 0; i + 1 < n; i++) {
        expect(sortedRows[i].s <= sortedRows[i + 1].s).toBe(true);
        if (sortedRows[i].s === sortedRows[i + 1].s) expect(sortedRows[i].e <= sortedRows[i + 1].e).toBe(true);
      }
    }
  });

  it('shows the rows in input order until the sort statement, then sorted', () => {
    const steps = sortClash.trace({ meetings: [{ s: 10, e: 20 }, { s: 1, e: 5 }, { s: 7, e: 9 }] });
    expect(steps[0].view.rows.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(steps[0].view.sorted).toBe(false);
    expect(litText(steps[1].line)).toContain('sort(m.begin(), m.end());');
    expect(steps[1].view.rows.map((r) => r.id)).toEqual([2, 3, 1]);
    expect(steps[1].view.sorted).toBe(true);
  });

  it('breaks ties on s by e, like pair comparison', () => {
    const steps = sortClash.trace({ meetings: [{ s: 3, e: 9 }, { s: 3, e: 5 }] });
    expect(steps[1].view.rows.map((r) => r.id)).toEqual([2, 1]);
  });

  it('lights the statement each step depicts', () => {
    const steps = sortClash.trace({ meetings: [{ s: 1, e: 5 }, { s: 4, e: 8 }, { s: 9, e: 12 }] });
    const has = (needle: string) => steps.filter((s) => litText(s.line).includes(needle)).length;
    expect(has('for (auto &[s, e] : m) cin >> s >> e;')).toBe(1);
    expect(has('sort(m.begin(), m.end());')).toBe(1);
    expect(has('bool clash = false;')).toBe(1);
    expect(has('if (m[i + 1].first < m[i].second) clash = true;')).toBe(2);
    expect(has('for (int i = 0; i + 1 < n; i++)')).toBe(3);
    expect(has('cout << (clash ? "CLASH" : "OK")')).toBe(1);
    // the loop does not break: the clash found at i = 0 stays while i = 1 is checked
    const compares = steps.filter((s) => litText(s.line).includes('if (m[i + 1].first'));
    expect(compares.map((s) => s.vars.clash)).toEqual([true, true]);
    expect(compares.map((s) => s.view.active)).toEqual([0, 1]);
    for (const s of steps) for (const l of s.line) expect(l >= 1 && l <= codeLines.length).toBe(true);
  });

  it('marks a clash that only touches at a point as no clash (half-open)', () => {
    expect(sortClash.trace({ meetings: [{ s: 1, e: 5 }, { s: 5, e: 8 }] }).pop()?.vars.clash).toBe(false);
  });

  it('records a nested pair as a clash', () => {
    const last = sortClash.trace({ meetings: [{ s: 0, e: 50 }, { s: 10, e: 20 }] }).pop();
    expect(last?.vars.clash).toBe(true);
  });

  it('handles one meeting and the limit of twelve', () => {
    expect(sortClash.trace({ meetings: [{ s: 1, e: 2 }] }).length).toBe(5);
    const twelve = Array.from({ length: 12 }, (_, i) => ({ s: i * 8, e: i * 8 + 8 }));
    expect(sortClash.trace({ meetings: twelve }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
