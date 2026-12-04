import deadlineJobs from '../../../../features/visualizer/algorithms/intermediate/deadlineJobs';
import refuelStops from '../../../../features/visualizer/algorithms/intermediate/refuelStops';
import potions from '../../../../features/visualizer/algorithms/intermediate/potions';
import fractionalKnapsack from '../../../../features/visualizer/algorithms/intermediate/fractionalKnapsack';
import type { AlgorithmModule } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const errLines = (m: AlgorithmModule<any, any>, text: string): number[] => {
  const r = m.parse(text, {});
  return 'errors' in r ? r.errors.map((e) => e.line) : [];
};
const litOf = (m: AlgorithmModule<any, any>) => {
  const lines = m.code.split('\n');
  return (line: number[]) => line.map((l) => lines[l - 1]).join('\n');
};
const checkLines = (m: AlgorithmModule<any, any>, steps: { line: number[] }[]) => {
  const n = m.code.split('\n').length;
  for (const s of steps) {
    expect(s.line.length).toBeGreaterThan(0);
    for (const l of s.line) {
      expect(l).toBeGreaterThanOrEqual(1);
      expect(l).toBeLessThanOrEqual(n);
    }
  }
};
const parseOk = (m: AlgorithmModule<any, any>, text: string) => {
  const r = m.parse(text, {});
  if (!('value' in r)) throw new Error('must parse');
  return r.value;
};

describe.each([
  ['deadline jobs', deadlineJobs],
  ['refuel stops', refuelStops],
  ['potions', potions],
  ['fractional knapsack', fractionalKnapsack],
] as const)('%s: examples', (_name, m) => {
  it('parses every example, with CRLF and trailing blanks', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) {
      expect(m.parse(ex.input, {}).ok).toBe(true);
      expect(m.parse(`${ex.input.replace(/\n/g, ' \r\n')}  \r\n\r\n`, {}).ok).toBe(true);
    }
  });
});

describe('deadline jobs (earliest deadline first)', () => {
  const lit = litOf(deadlineJobs);
  const brute = (jobs: [number, number][]): number => {
    let best = Infinity;
    const go = (left: number[], time: number, worst: number) => {
      if (left.length === 0) best = Math.min(best, worst);
      left.forEach((k, i) => {
        const t = time + jobs[k][0];
        go([...left.slice(0, i), ...left.slice(i + 1)], t, Math.max(worst, t - jobs[k][1]));
      });
    };
    go(jobs.map((_, i) => i), 0, -Infinity);
    return best;
  };

  it('rejects bad input on the right line', () => {
    expect(errLines(deadlineJobs, '')).toEqual([0]);
    expect(errLines(deadlineJobs, '11')).toEqual([1]);
    expect(errLines(deadlineJobs, '2\n3 6')).toEqual([3]);
    expect(errLines(deadlineJobs, '1\n3 6\n1 1')).toEqual([3]);
    expect(errLines(deadlineJobs, '1\n0 6')).toEqual([2]);
    expect(errLines(deadlineJobs, '1\n3 100')).toEqual([2]);
    expect(errLines(deadlineJobs, '1\n3')).toEqual([2]);
  });

  it('answers 1 on the lesson example, in sorted order with finish times 3, 5, 6, 10', () => {
    const steps = deadlineJobs.trace(parseOk(deadlineJobs, deadlineJobs.examples[0].input));
    const last = steps[steps.length - 1];
    expect(last.vars.worst).toBe(1);
    expect(last.view.jobs.map((j) => j.finish)).toEqual([3, 5, 6, 10]);
  });

  it('matches the brute force over every order on random inputs', () => {
    const rnd = mulberry32(21);
    for (let c = 0; c < 200; c++) {
      const n = 1 + Math.floor(rnd() * 6);
      const jobs: [number, number][] = Array.from({ length: n }, () => [1 + Math.floor(rnd() * 8), 1 + Math.floor(rnd() * 30)]);
      const steps = deadlineJobs.trace({ jobs });
      expect(steps[steps.length - 1].vars.worst).toBe(brute(jobs));
      checkLines(deadlineJobs, steps);
    }
  });

  it('lights the statement each step depicts, and stays under MAX_STEPS at the limit', () => {
    const steps = deadlineJobs.trace({ jobs: [[3, 6], [2, 8], [1, 9]] });
    for (const s of steps) {
      if (s.narration.startsWith('ทำงาน')) expect(lit(s.line)).toContain('time += t;');
      if (/^[A-Z] กำหนดส่ง/.test(s.narration)) expect(lit(s.line)).toContain('worst = max(worst, time - d);');
      if (s.narration.startsWith('sort')) expect(lit(s.line)).toContain('sort(job.begin(), job.end());');
      if (s.narration.startsWith('ตอบ')) expect(lit(s.line)).toContain('cout << worst');
    }
    expect(steps.filter((s) => lit(s.line).includes('time += t;')).length).toBe(3);
    expect(deadlineJobs.trace({ jobs: Array.from({ length: 10 }, () => [20, 99] as [number, number]) }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});

describe('refuel stops (max-heap)', () => {
  const lit = litOf(refuelStops);
  const brute = (target: number, fuel: number, st: [number, number][]): number => {
    let best = -1;
    for (let mask = 0; mask < 1 << st.length; mask++) {
      const chosen = st.filter((_, i) => mask & (1 << i)).sort((p, q) => p[0] - q[0]);
      let reach = fuel;
      let ok = true;
      for (const [x, f] of chosen) {
        if (x > reach) { ok = false; break; }
        reach += f;
      }
      const count = chosen.length;
      if (ok && reach >= target && (best === -1 || count < best)) best = count;
    }
    return best;
  };
  const answer = (steps: ReturnType<typeof refuelStops.trace>): number => {
    if (steps.some((s) => s.narration.startsWith('พิมพ์ -1'))) return -1;
    return steps[steps.length - 1].view.stops;
  };

  it('rejects bad input on the right line', () => {
    expect(errLines(refuelStops, '')).toEqual([0]);
    expect(errLines(refuelStops, '100 10')).toEqual([1]);
    expect(errLines(refuelStops, '100 10 9')).toEqual([1]);
    expect(errLines(refuelStops, '100 10 1')).toEqual([2]);
    expect(errLines(refuelStops, '100 10 1\n5 0')).toEqual([2]);
    expect(errLines(refuelStops, '100 10 1\n5 5\n6 6')).toEqual([3]);
  });

  it('answers 2 on the lesson example', () => {
    const steps = refuelStops.trace(parseOk(refuelStops, refuelStops.examples[0].input));
    expect(answer(steps)).toBe(2);
  });

  it('matches the brute force over every subset of stations on random inputs', () => {
    const rnd = mulberry32(5);
    for (let c = 0; c < 300; c++) {
      const n = Math.floor(rnd() * 7);
      const stations: [number, number][] = Array.from({ length: n }, () => [1 + Math.floor(rnd() * 60), 1 + Math.floor(rnd() * 40)]);
      const target = 1 + Math.floor(rnd() * 99);
      const fuel = 1 + Math.floor(rnd() * 30);
      const steps = refuelStops.trace({ target, fuel, stations });
      expect(answer(steps)).toBe(brute(target, fuel, stations));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      checkLines(refuelStops, steps);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = refuelStops.trace(parseOk(refuelStops, refuelStops.examples[0].input));
    for (const s of steps) {
      if (s.narration.startsWith('เสียดายทีหลัง')) expect(lit(s.line)).toContain('reach += passed.top();');
      if (s.narration.startsWith('passed.pop()')) expect(lit(s.line)).toContain('passed.pop();');
      if (s.narration.startsWith('stops++')) expect(lit(s.line)).toContain('stops++;');
      if (s.narration.startsWith('ปั๊มที่ตำแหน่ง')) expect(lit(s.line)).toContain('passed.push(st[i++].second);');
      if (s.narration.startsWith('ตอบ')) expect(lit(s.line)).toContain('cout << stops');
    }
    const fail = refuelStops.trace(parseOk(refuelStops, refuelStops.examples[1].input));
    expect(fail.some((s) => lit(s.line).includes('if (passed.empty())'))).toBe(true);
    expect(fail.some((s) => lit(s.line).includes('return 0;'))).toBe(true);
  });
});

describe('potions (min-heap)', () => {
  const lit = litOf(potions);
  /** DP: best[k] = largest hp after drinking exactly k bottles so far (null = impossible). */
  const reference = (a: number[]): number => {
    let best: (number | null)[] = [0];
    for (const x of a) {
      const next = [...best, null];
      best.forEach((hp, k) => {
        if (hp !== null && hp + x >= 0 && (next[k + 1] === null || hp + x > (next[k + 1] as number))) next[k + 1] = hp + x;
      });
      best = next;
    }
    return best.reduce((m, hp, k) => (hp !== null ? k : m), 0);
  };

  it('rejects bad input on the right line', () => {
    expect(errLines(potions, '')).toEqual([0]);
    expect(errLines(potions, '13')).toEqual([1]);
    expect(errLines(potions, '3')).toEqual([2]);
    expect(errLines(potions, '3\n1 2')).toEqual([2]);
    expect(errLines(potions, '3\n1 2 x')).toEqual([2]);
    expect(errLines(potions, '2\n1 2\n3')).toEqual([3]);
    expect(errLines(potions, '2\n1 100')).toEqual([2]);
  });

  it('answers 5 on the lesson example', () => {
    const steps = potions.trace(parseOk(potions, potions.examples[0].input));
    expect(steps[steps.length - 1].view.heap).toHaveLength(5);
  });

  it('matches the DP on random inputs, never letting hp go negative after a bottle is settled', () => {
    const rnd = mulberry32(33);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const a = Array.from({ length: n }, () => Math.floor(rnd() * 21) - 10);
      const steps = potions.trace({ a });
      expect(steps[steps.length - 1].view.heap.length).toBe(reference(a));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      checkLines(potions, steps);
      for (const s of steps) {
        if (s.narration.includes('ดื่มต่อได้') || s.narration.startsWith('drunk.pop()') || s.narration.startsWith('ตอบ')) expect(s.view.hp as number).toBeGreaterThanOrEqual(0);
      }
      expect(steps.some((s) => s.narration.includes('ดื่มต่อได้') || s.narration.startsWith('ตอบ'))).toBe(true);
    }
  });

  it('lights the statement each step depicts, and throws exactly what it pops', () => {
    const steps = potions.trace(parseOk(potions, potions.examples[0].input));
    for (const s of steps) {
      if (s.narration.includes('drunk.push(a)')) expect(lit(s.line)).toContain('drunk.push(a);');
      if (s.narration.startsWith('hp +=')) expect(lit(s.line)).toContain('hp += a;');
      if (s.narration.startsWith('hp -=')) expect(lit(s.line)).toContain('hp -= drunk.top();');
      if (s.narration.startsWith('drunk.pop()')) expect(lit(s.line)).toContain('drunk.pop();');
    }
    const last = steps[steps.length - 1];
    expect(last.view.bottles.filter((b) => b.state === 'thrown')).toHaveLength(1);
    expect(last.view.bottles.filter((b) => b.state === 'drunk')).toHaveLength(5);
  });
});

describe('fractional knapsack', () => {
  const lit = litOf(fractionalKnapsack);
  /** Independent: hand out the bag one unit at a time, always from the best ratio that still has weight left. */
  const reference = (cap: number, items: [number, number][]): number => {
    const left = items.map(([w]) => w);
    let total = 0;
    for (let unit = 0; unit < cap; unit++) {
      let best = -1;
      items.forEach(([w, v], i) => {
        if (left[i] > 0 && (best === -1 || v / w > items[best][1] / items[best][0])) best = i;
      });
      if (best === -1) break;
      left[best]--;
      total += items[best][1] / items[best][0];
    }
    return total;
  };

  it('rejects bad input on the right line', () => {
    expect(errLines(fractionalKnapsack, '')).toEqual([0]);
    expect(errLines(fractionalKnapsack, '3')).toEqual([1]);
    expect(errLines(fractionalKnapsack, '9 10')).toEqual([1]);
    expect(errLines(fractionalKnapsack, '2 10\n3 4')).toEqual([3]);
    expect(errLines(fractionalKnapsack, '1 10\n21 4')).toEqual([2]);
    expect(errLines(fractionalKnapsack, '1 10\n3 4\n1 1')).toEqual([3]);
  });

  it('answers 14.60 on the lesson example, cutting the second item to 4 of 5', () => {
    const steps = fractionalKnapsack.trace(parseOk(fractionalKnapsack, fractionalKnapsack.examples[0].input));
    const last = steps[steps.length - 1];
    expect(last.view.total.toFixed(2)).toBe('14.60');
    expect(last.view.items.map((i) => i.take)).toEqual([6, 4, 0]);
  });

  it('matches the unit-by-unit reference on random inputs', () => {
    const rnd = mulberry32(8);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 8);
      const items: [number, number][] = Array.from({ length: n }, () => [1 + Math.floor(rnd() * 20), 1 + Math.floor(rnd() * 99)]);
      const cap = 1 + Math.floor(rnd() * 30);
      const steps = fractionalKnapsack.trace({ cap, items });
      const last = steps[steps.length - 1];
      expect(last.view.total).toBeCloseTo(reference(cap, items), 6);
      expect(last.view.items.reduce((s, i) => s + i.take, 0)).toBeLessThanOrEqual(cap);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      checkLines(fractionalKnapsack, steps);
    }
  });

  it('lights the statement each step depicts', () => {
    const steps = fractionalKnapsack.trace({ cap: 5, items: [[3, 9], [4, 4]] });
    for (const s of steps) {
      if (s.narration.startsWith('take =')) expect(lit(s.line)).toContain('long long take = min(w, cap);');
      if (s.narration.startsWith('total +=')) expect(lit(s.line)).toContain('total += (double)v * take / w;');
      if (s.narration.startsWith('cap -=')) expect(lit(s.line)).toContain('cap -= take;');
      if (s.narration.startsWith('sort')) expect(lit(s.line)).toContain('sort(item.begin(), item.end(),');
      if (s.narration.includes('break')) expect(lit(s.line)).toContain('if (cap == 0) break;');
    }
    expect(steps.some((s) => s.narration.includes('break'))).toBe(false);
    const full = fractionalKnapsack.trace({ cap: 3, items: [[3, 9], [4, 4]] });
    expect(full.some((s) => s.narration.includes('break'))).toBe(true);
  });
});

describe('worst-case limits', () => {
  it('refuel: 8 stations, target 200, fuel 1 stays under MAX_STEPS', () => {
    const stations: [number, number][] = Array.from({ length: 8 }, (_, i) => [1 + i * 25, 99]);
    expect(refuelStops.trace({ target: 200, fuel: 1, stations }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
  it('potions: 12 bottles that all force a throw stay under MAX_STEPS', () => {
    const a = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 99 : -99));
    expect(potions.trace({ a }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
  it('fractional knapsack: 8 items, capacity 30 stay under MAX_STEPS', () => {
    const items: [number, number][] = Array.from({ length: 8 }, (_, i) => [20, 99 - i]);
    expect(fractionalKnapsack.trace({ cap: 30, items }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
