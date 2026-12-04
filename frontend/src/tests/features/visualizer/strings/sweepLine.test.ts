import sweepLine from '../../../../features/visualizer/algorithms/strings/sweepLine';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = sweepLine.code.split('\n');
const textOf = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');
const ok = (text: string) => {
  const r = sweepLine.parse(text, {});
  if (!('value' in r)) throw new Error(JSON.stringify(r));
  return r.value;
};

/** Independent reference: for every integer point, count the closed intervals that contain it. */
const refBest = (iv: { l: number; r: number }[]) => {
  let best = 0;
  for (let x = 0; x <= 20; x++) best = Math.max(best, iv.filter((p) => p.l <= x && x <= p.r).length);
  return best;
};

describe('sweep line module', () => {
  it('parses every example', () => {
    expect(sweepLine.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of sweepLine.examples) expect(sweepLine.parse(ex.input, {}).ok).toBe(true);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(ok('2 \r\n1 3  \r\n2 4\r\n\r\n')).toEqual({ intervals: [{ l: 1, r: 3 }, { l: 2, r: 4 }] });
  });

  it('names the line of each violation', () => {
    const line = (t: string) => {
      const r = sweepLine.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('9\n' + Array(9).fill('1 2').join('\n'))).toBe(1);
    expect(line('2\n1 2')).toBe(3);
    expect(line('1\n1')).toBe(2);
    expect(line('1\n3 2')).toBe(2);
    expect(line('1\n1 21')).toBe(2);
    expect(line('2\n1 2\n-1 2')).toBe(3);
    expect(line('1\n1 2\n3 4')).toBe(3);
  });

  it('final best matches a brute-force reference on random inputs', () => {
    const rnd = mulberry32(21);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 8);
      const intervals = Array.from({ length: n }, () => {
        const l = Math.floor(rnd() * 12);
        return { l, r: l + Math.floor(rnd() * 9) };
      });
      const steps = sweepLine.trace({ intervals });
      expect(steps[steps.length - 1].view.best).toBe(refBest(intervals));
      expect(steps[steps.length - 1].vars.best).toBe(refBest(intervals));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      // cur is always the number of intervals open at the sweep position after the events done
      for (const s of steps) expect(s.view.cur).toBeGreaterThanOrEqual(0);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = sweepLine.trace(ok('4\n1 3\n2 4\n3 5\n6 7'));
    const reads = steps.filter((s) => textOf(s.line).includes('ev.push_back({l, 0});'));
    expect(reads.length).toBe(4);
    expect(textOf(reads[0].line)).toContain('ev.push_back({r, 1});');
    const sort = steps.filter((s) => textOf(s.line).includes('sort(ev.begin(), ev.end());'));
    expect(sort.length).toBe(1);
    expect(sort[0].view.sorted).toBe(true);
    const starts = steps.filter((s) => textOf(s.line).includes('cur++;'));
    const ends = steps.filter((s) => textOf(s.line).includes('cur--;'));
    expect(starts.length).toBe(4);
    expect(ends.length).toBe(4);
    for (const s of starts) expect(textOf(s.line)).toContain('best = max(best, cur);');
    expect(textOf(steps[steps.length - 1].line)).toContain("cout << best << '\\n';");
  });

  it('follows the lesson hand trace: cur is 1 2 3 2 1 0 1 0', () => {
    const steps = sweepLine.trace(ok('4\n1 3\n2 4\n3 5\n6 7'));
    const curs = steps.filter((s) => /cur(\+\+|--);/.test(textOf(s.line))).map((s) => s.view.cur);
    expect(curs).toEqual([1, 2, 3, 2, 1, 0, 1, 0]);
    expect(steps[steps.length - 1].view.best).toBe(3);
  });

  it('tracks each interval as future, active, then done', () => {
    const steps = sweepLine.trace(ok('3\n1 3\n2 4\n3 5'));
    const afterSort = steps.find((s) => s.view.sorted);
    expect(afterSort?.view.states).toEqual(['future', 'future', 'future']);
    expect(steps.some((s) => s.view.states.join() === 'active,active,future')).toBe(true);
    expect(steps[steps.length - 1].view.states).toEqual(['done', 'done', 'done']);
  });

  it('puts a start before an end at the same position', () => {
    const steps = sweepLine.trace(ok('2\n1 3\n3 5'));
    const sorted = steps.find((s) => s.view.sorted)?.view.events ?? [];
    expect(sorted.filter((e) => e.x === 3)).toEqual([{ x: 3, type: 0 }, { x: 3, type: 1 }]);
    expect(steps[steps.length - 1].view.best).toBe(2);
  });

  it('stays under MAX_STEPS at the limit', () => {
    const intervals = Array.from({ length: 8 }, () => ({ l: 0, r: 20 }));
    expect(sweepLine.trace({ intervals }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
