import setMapPq, { type ContainerInput } from '../../../../features/visualizer/algorithms/foundations-b/setMapPq';
import type { Options } from '../../../../features/visualizer/types';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const opts = (program: string): Options => ({ program });
const codeOf = (program: string) => (setMapPq.codeFor ? setMapPq.codeFor(opts(program)) : setMapPq.code).split('\n');
const lit = (program: string, line: number[]) => line.map((l) => codeOf(program)[l - 1]).join('\n');
const ok = (text: string, program: string): ContainerInput => {
  const r = setMapPq.parse(text, opts(program));
  if (!('value' in r)) throw new Error(JSON.stringify('errors' in r ? r.errors : r));
  return r.value;
};
const lastOf = <T>(xs: T[]): T => xs[xs.length - 1];

describe('set / map / priority_queue module', () => {
  it('has a variant per program, the default is the count program, and no variant ends in a run of blank rows', () => {
    expect(setMapPq.codeFor).toBeDefined();
    expect(setMapPq.codeFor?.(opts('count'))).toBe(setMapPq.code);
    for (const p of ['count', 'rooms', 'rope']) {
      expect(codeOf(p).length).toBeGreaterThan(10);
      expect(codeOf(p)[codeOf(p).length - 1].trim()).not.toBe('');
    }
  });

  it('parses every example (and has at least two)', () => {
    expect(setMapPq.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of setMapPq.examples) expect(setMapPq.parse(ex.input, ex.options ?? opts('count')).ok).toBe(true);
  });

  it('the default example is interesting within about 15-45 steps', () => {
    const ex = setMapPq.examples[0];
    const steps = setMapPq.trace(ok(ex.input, ex.options?.program ?? 'count'));
    expect(steps.length).toBeGreaterThanOrEqual(15);
    expect(steps.length).toBeLessThanOrEqual(45);
  });

  it('accepts CRLF, trailing spaces and blank lines', () => {
    expect(setMapPq.parse('3 \r\n5 5 7  \r\n\r\n', opts('count'))).toEqual({ ok: true, value: { program: 'count', n: 3, values: [5, 5, 7] } });
  });

  it('rejects input over the limits on the right line', () => {
    const line = (text: string, program: string) => {
      const r = setMapPq.parse(text, opts(program));
      return 'errors' in r ? r.errors[0].line : -1;
    };
    expect(line('', 'count')).toBe(1);
    expect(line('13\n1 2 3 4 5 6 7 8 9 1 2 3 4', 'count')).toBe(1);
    expect(line('3\n1 2', 'count')).toBe(2);
    expect(line('3\n1 2 1000', 'count')).toBe(2);
    expect(line('3\n1 2 3\n4', 'count')).toBe(3);
    expect(line('11 3', 'rooms')).toBe(1);
    expect(line('5 3\n1 2', 'rooms')).toBe(3);
    expect(line('5 2\n1 2\n3 4', 'rooms')).toBe(3);
    expect(line('5 2\n1 2\n2', 'rooms')).toBe(3);
    expect(line('5 1\n1 100', 'rooms')).toBe(2);
    expect(line('1\n5', 'rope')).toBe(1);
    expect(line('4\n3 0 2 6', 'rope')).toBe(2);
    expect(line('4\n3 4 2', 'rope')).toBe(2);
  });

  it('map: the final counts match a reference, in key order', () => {
    const rnd = mulberry32(3);
    for (let c = 0; c < 120; c++) {
      const n = 1 + Math.floor(rnd() * 12);
      const values = Array.from({ length: n }, () => Math.floor(rnd() * 9) - 4);
      const steps = setMapPq.trace({ program: 'count', n, values });
      const ref = new Map<number, number>();
      for (const v of values) ref.set(v, (ref.get(v) ?? 0) + 1);
      const expected = [...ref.entries()].sort((p, q) => p[0] - q[0]);
      const cnt = lastOf(steps).vars.cnt as unknown as { kind: string; items: [number, number][] };
      expect(cnt.kind).toBe('pairs');
      expect(cnt.items).toEqual(expected);
      const cells = lastOf(steps).view.cells;
      expect(cells.map((x) => x.label)).toEqual(expected.map(([k]) => String(k)));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('map: the first sight of a key creates it, later sights only count up', () => {
    const steps = setMapPq.trace(ok('4\n7 3 7 7', 'count'));
    const inc = steps.filter((s) => lit('count', s.line).includes('cnt[x]++;'));
    expect(inc).toHaveLength(4);
    expect(inc.map((s) => s.view.cells.filter((c) => c.state === 'new').length)).toEqual([1, 1, 0, 0]);
    expect(inc.map((s) => s.view.cells.filter((c) => c.state === 'changed').length)).toEqual([0, 0, 1, 1]);
  });

  it('map: find(7) does not create a key', () => {
    const steps = setMapPq.trace(ok('2\n1 2', 'count'));
    const find = steps.find((s) => lit('count', s.line).includes('cnt.find(7)'));
    expect(find?.view.pointer?.index).toBe(2); // end()
    expect(lastOf(steps).view.output).toEqual(['1 x1', '2 x1', '0']);
    expect((lastOf(steps).vars.cnt as unknown as { items: unknown[] }).items).toHaveLength(2);
  });

  it('set: free rooms behave like a std::set (reference with a sorted array)', () => {
    const rnd = mulberry32(9);
    for (let c = 0; c < 150; c++) {
      const n = 1 + Math.floor(rnd() * 8);
      const q = 1 + Math.floor(rnd() * 8);
      const queries = Array.from({ length: q }, () => ({ t: 1 + Math.floor(rnd() * 2), x: 1 + Math.floor(rnd() * (n + 2)) }));
      const free = Array.from({ length: n }, (_, i) => i + 1);
      const printed: string[] = [];
      for (const { t, x } of queries) {
        if (t === 1) {
          const k = free.findIndex((r) => r >= x);
          if (k === -1) printed.push('-1');
          else { printed.push(String(free[k])); free.splice(k, 1); }
        } else if (!free.includes(x)) {
          free.push(x);
          free.sort((p, q2) => p - q2);
        }
      }
      const steps = setMapPq.trace({ program: 'rooms', n, q, queries });
      const last = lastOf(steps);
      expect(last.view.output).toEqual(printed);
      expect(last.view.cells.filter((x) => x.state !== 'removed').map((x) => Number(x.label))).toEqual(free);
      expect((last.vars.freeRooms as unknown as { items: number[] }).items).toEqual(free);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('set: lower_bound shows the pointer and a duplicate insert is dropped', () => {
    const steps = setMapPq.trace(ok('3 4\n1 2\n1 2\n2 1\n2 1', 'rooms'));
    const lb = steps.filter((s) => lit('rooms', s.line).includes('freeRooms.lower_bound(x)'));
    expect(lb).toHaveLength(2);
    expect(lb[0].view.pointer).toEqual({ name: 'it', index: 1 });
    // Room 2 was taken by the first query, so rooms 1 and 3 are free and the first room >= 2 is room 3 (index 1).
    expect(lb[1].view.pointer).toEqual({ name: 'it', index: 1 });
    expect(lb[1].view.cells[1].label).toBe('3');
  });

  it('set: erase by iterator and dropping a duplicate insert are lit on their statements', () => {
    const steps = setMapPq.trace(ok('3 3\n1 1\n2 1\n2 1', 'rooms'));
    const erase = steps.find((s) => lit('rooms', s.line).includes('freeRooms.erase(it);'));
    expect(erase?.view.cells.map((c) => c.state)).toContain('removed');
    const inserts = steps.filter((s) => lit('rooms', s.line).includes('freeRooms.insert(x);'));
    expect(inserts).toHaveLength(2);
    expect(inserts[0].view.cells.some((c) => c.state === 'new')).toBe(true);
    expect(inserts[1].view.cells.some((c) => c.state === 'new')).toBe(false);
    expect(inserts[1].narration).toContain('ไม่ถูกเพิ่ม');
  });

  it('pq: the total cost matches a reference min-heap on random ropes', () => {
    const rnd = mulberry32(21);
    for (let c = 0; c < 150; c++) {
      const n = 2 + Math.floor(rnd() * 9);
      const lens = Array.from({ length: n }, () => 1 + Math.floor(rnd() * 99));
      const pool = [...lens];
      let cost = 0;
      while (pool.length > 1) {
        pool.sort((p, q) => p - q);
        const a = pool.shift() as number;
        const b = pool.shift() as number;
        cost += a + b;
        pool.push(a + b);
      }
      const steps = setMapPq.trace({ program: 'rope', n, values: lens });
      const last = lastOf(steps);
      expect(last.vars.cost).toBe(cost);
      expect(last.view.output).toEqual([String(cost)]);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('pq: top is always the smallest, and a and b are popped from the top', () => {
    const steps = setMapPq.trace(ok('4\n4 3 2 6', 'rope'));
    for (const s of steps) {
      const pq = s.vars['pq (pop order)'] as unknown as { kind: string; items: number[] } | undefined;
      if (!pq) continue;
      expect(pq.kind).toBe('queue');
      expect([...pq.items].sort((p, q) => p - q)).toEqual(pq.items);
    }
    const first = steps.find((s) => lit('rope', s.line).includes('long long a = pq.top(); pq.pop();'));
    expect(first?.vars.a).toBe(2);
    const second = steps.find((s) => lit('rope', s.line).includes('long long b = pq.top(); pq.pop();'));
    expect(second?.vars.b).toBe(3);
    expect(lastOf(steps).vars.cost).toBe(29);
  });

  it('every step lights at least one valid line of its program', () => {
    const cases: [string, string][] = [['count', '4\n7 3 7 7'], ['rooms', '3 3\n1 2\n2 1\n2 1'], ['rope', '4\n4 3 2 6']];
    for (const [program, text] of cases) {
      for (const s of setMapPq.trace(ok(text, program))) {
        expect(s.line.length).toBeGreaterThan(0);
        for (const l of s.line) {
          expect(l).toBeGreaterThanOrEqual(1);
          expect(l).toBeLessThanOrEqual(codeOf(program).length);
        }
      }
    }
  });

  it('stays under MAX_STEPS at the limits and the cells never exceed what the layout can wrap', () => {
    const count = setMapPq.trace({ program: 'count', n: 12, values: Array.from({ length: 12 }, (_, i) => i * 9) });
    const rooms = setMapPq.trace({ program: 'rooms', n: 10, q: 10, queries: Array.from({ length: 10 }, (_, i) => ({ t: 1 + (i % 2), x: 99 - i })) });
    const rope = setMapPq.trace({ program: 'rope', n: 10, values: Array.from({ length: 10 }, () => 99) });
    for (const steps of [count, rooms, rope]) {
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
      for (const s of steps) expect(s.view.cells.length).toBeLessThanOrEqual(14);
    }
  });
});
