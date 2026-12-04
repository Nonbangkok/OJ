import activitySelection from '../../../../features/visualizer/algorithms/intermediate/activitySelection';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = activitySelection.code.split('\n');
const lit = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const parse = (text: string) => activitySelection.parse(text, {});

/** Independent reference: earliest finishing time first, by a plain scan for the next compatible activity. */
function reference(acts: [number, number][]): number {
  const left = [...acts];
  let last = -Infinity;
  let count = 0;
  for (;;) {
    let best: [number, number] | null = null;
    for (const a of left) if (a[0] >= last && (best === null || a[1] < best[1])) best = a;
    if (best === null) return count;
    count++;
    last = best[1];
  }
}

describe('activity selection module', () => {
  it('parses every example', () => {
    expect(activitySelection.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of activitySelection.examples) expect(parse(ex.input).ok).toBe(true);
  });

  it('parses a CRLF paste with trailing blanks', () => {
    const r = parse('2 \r\n1 4  \r\n5 7\r\n\r\n');
    expect(r).toEqual({ ok: true, value: { acts: [[1, 4], [5, 7]] } });
  });

  it('rejects bad input on the right line', () => {
    const err = (text: string) => {
      const r = parse(text);
      return 'errors' in r ? r.errors.map((e) => e.line) : [];
    };
    expect(err('')).toEqual([0]);
    expect(err('13\n' + Array.from({ length: 13 }, () => '1 2').join('\n'))).toEqual([1]);
    expect(err('0')).toEqual([1]);
    expect(err('2\n1 4')).toEqual([3]);
    expect(err('1\n1 4\n2 3')).toEqual([3]);
    expect(err('2\n1 4\n7 3')).toEqual([3]);
    expect(err('2\n1 4\n5 5')).toEqual([3]);
    expect(err('2\n1 4\n5 100')).toEqual([3]);
    expect(err('2\n1 4\n5 x')).toEqual([3]);
    expect(err('2\n1 4\n5')).toEqual([3]);
  });

  it('takes 3 activities (A, D, G) on the lesson example', () => {
    const r = parse(activitySelection.examples[0].input);
    if (!('value' in r)) throw new Error('example must parse');
    const steps = activitySelection.trace(r.value);
    const last = steps[steps.length - 1];
    expect(last.vars.taken).toBe(3);
    expect(last.view.items.filter((i) => i.state === 'taken').map((i) => i.label)).toEqual(['A', 'D', 'G']);
  });

  it('matches the reference on random inputs and keeps every step within the code', () => {
    const rnd = mulberry32(7);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const acts: [number, number][] = Array.from({ length: n }, () => {
        const s = Math.floor(rnd() * 30);
        return [s, s + 1 + Math.floor(rnd() * 20)];
      });
      const steps = activitySelection.trace({ acts });
      expect(steps[steps.length - 1].vars.taken).toBe(reference(acts));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const st of steps) {
        expect(st.line.length).toBeGreaterThan(0);
        for (const l of st.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(codeLines.length);
        }
      }
    }
  });

  it('lights the statement each kind of step depicts', () => {
    const r = parse('4\n1 4\n3 5\n5 7\n0 6');
    if (!('value' in r)) throw new Error('must parse');
    const steps = activitySelection.trace(r.value);
    const has = (needle: string) => steps.filter((s) => lit(s.line).includes(needle));
    expect(has('cin >> s >> e').length).toBe(1);
    expect(has('sort(act.begin(), act.end());').length).toBe(1);
    expect(has('int taken = 0;').length).toBe(1);
    expect(has('long long lastEnd = LLONG_MIN;').length).toBe(1);
    expect(has('if (s >= lastEnd)').length).toBe(4);
    expect(has('taken++;').length).toBe(2);
    expect(has('lastEnd = e;').length).toBe(2);
    expect(has("cout << taken").length).toBe(1);
    for (const s of steps) {
      if (s.narration.includes('ข้าม')) expect(lit(s.line)).toContain('if (s >= lastEnd)');
      if (s.narration.startsWith('เลือก ')) expect(lit(s.line)).toContain('taken++');
    }
  });

  it('keeps the trace under MAX_STEPS at the limit', () => {
    const acts: [number, number][] = Array.from({ length: 12 }, (_, i) => [i * 8, i * 8 + 7]);
    expect(activitySelection.trace({ acts }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
