import xorTrick from '../../../../features/visualizer/algorithms/foundations-b/xorTrick';
import { bitsGeometry } from '../../../../features/visualizer/renderers/foundations-b/BitsRenderer';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const codeLines = xorTrick.code.split('\n');
const litText = (line: number[]) => line.map((l) => codeLines[l - 1]).join('\n');

describe('XOR trick module', () => {
  it('parses every example and rejects bad input on the right line', () => {
    expect(xorTrick.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of xorTrick.examples) expect(xorTrick.parse(ex.input, {}).ok).toBe(true);
    const line = (t: string) => {
      const r = xorTrick.parse(t, {});
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('')).toBe(1);
    expect(line('13\n' + '1 '.repeat(13))).toBe(1);
    expect(line('3')).toBe(2);
    expect(line('3\n1 2')).toBe(2);
    expect(line('3\n1 2 32')).toBe(2);
    expect(line('3\n1 2 3\n4')).toBe(3);
    expect(xorTrick.parse('2 \r\n3 5 \r\n\r\n', {})).toEqual({ ok: true, value: { n: 2, values: [3, 5] } });
  });

  it('default example is interesting within about 15-40 steps and ends on the odd one out', () => {
    const steps = xorTrick.trace((xorTrick.parse(xorTrick.examples[0].input, {}) as { value: { n: number; values: number[] } }).value);
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(40);
    expect(steps[steps.length - 1].vars.acc).toBe(7);
  });

  it('acc matches a reduce on random inputs, and each xor step flips exactly the bits of x', () => {
    const rnd = mulberry32(17);
    for (let c = 0; c < 200; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const values = Array.from({ length: n }, () => Math.floor(rnd() * 32));
      const steps = xorTrick.trace({ n, values });
      expect(steps[steps.length - 1].vars.acc).toBe(values.reduce((a, b) => a ^ b, 0));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      steps.filter((s) => litText(s.line).includes('acc ^= x;')).forEach((s) => {
        expect(s.view.rows.map((r) => r.label)).toEqual(['acc', 'x']);
        const x = s.vars.x as number;
        expect(s.view.rows[0].highlight).toEqual(s.view.rows[1].bits.map((b, p) => (b ? p : -1)).filter((p) => p >= 0));
        expect(s.view.rows[1].bits.reduce((v, b, p) => v + b * 2 ** p, 0)).toBe(x);
      });
    }
  });

  it('lights the statements and draws inside the box', () => {
    const steps = xorTrick.trace({ n: 2, values: [31, 31] });
    for (const needle of ['cin >> n;', 'long long acc = 0;', 'cin >> x;', 'acc ^= x;', "cout << acc << '\\n';"]) {
      expect(steps.some((s) => litText(s.line).includes(needle))).toBe(true);
    }
    for (const s of steps) {
      const g = bitsGeometry(s.view);
      expect(g.cellX(0) + 24).toBeLessThanOrEqual(g.W);
      if (s.view.note) expect(g.noteY + 10).toBeLessThanOrEqual(g.H);
    }
  });

  it('only says a value cancelled once it has appeared an even number of times', () => {
    const steps = xorTrick.trace({ n: 3, values: [9, 9, 9] });
    const xor = steps.filter((s) => litText(s.line).includes('acc ^= x;')).map((s) => s.narration.includes('มาครบเป็นจำนวนครั้งคู่'));
    expect(xor).toEqual([false, true, false]);
  });
});
