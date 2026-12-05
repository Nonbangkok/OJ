import coveredLength from '../../../../features/visualizer/algorithms/strings/coveredLength';
import meetingRooms from '../../../../features/visualizer/algorithms/strings/meetingRooms';
import offlineQueries from '../../../../features/visualizer/algorithms/strings/offlineQueries';
import { mulberry32 } from '../../../../features/visualizer/rng';
import { VISUALIZER } from '../../../../config/constants';

const mod = [coveredLength, meetingRooms, offlineQueries];
const textOf = (m: { code: string }, line: number[]) => line.map((l) => m.code.split('\n')[l - 1]).join('\n');
const okOf = <I,>(m: { parse(t: string, o: Record<string, string>): unknown }, text: string): I => {
  const r = m.parse(text, {}) as { value?: I };
  if (!r.value) throw new Error(JSON.stringify(r));
  return r.value;
};
const lineOfError = (m: { parse(t: string, o: Record<string, string>): unknown }, t: string) => {
  const r = m.parse(t, {}) as { errors?: { line: number }[] };
  return r.errors ? r.errors[0].line : -1;
};
const randIv = (rnd: () => number, n: number, strict = true) =>
  Array.from({ length: n }, () => {
    const l = Math.floor(rnd() * 15);
    return { l, r: l + (strict ? 1 : 0) + Math.floor(rnd() * 6) };
  });

describe.each(mod.map((m, i) => [['coveredLength', 'meetingRooms', 'offlineQueries'][i], m] as const))('%s', (_n, m) => {
  it('parses every example and offers at least two', () => {
    expect(m.examples.length).toBeGreaterThanOrEqual(2);
    for (const ex of m.examples) expect(m.parse(ex.input, {}).ok).toBe(true);
  });
});

describe('covered length', () => {
  it('rejects bad input on the right line', () => {
    expect(lineOfError(coveredLength, '')).toBe(1);
    expect(lineOfError(coveredLength, '9\n' + Array(9).fill('1 2').join('\n'))).toBe(1);
    expect(lineOfError(coveredLength, '2\n1 2')).toBe(3);
    expect(lineOfError(coveredLength, '1\n3 3')).toBe(2);
    expect(lineOfError(coveredLength, '1\n1 21')).toBe(2);
    expect(lineOfError(coveredLength, '1\n1 2\n3 4')).toBe(3);
  });

  it('matches a unit-cell reference on random inputs', () => {
    const rnd = mulberry32(71);
    for (let c = 0; c < 300; c++) {
      const intervals = randIv(rnd, 1 + Math.floor(rnd() * 8));
      const steps = coveredLength.trace({ intervals });
      let ref = 0;
      for (let x = 0; x < 21; x++) if (intervals.some((p) => p.l <= x && x + 1 <= p.r)) ref++;
      const last = steps[steps.length - 1];
      expect(last.view.counters?.find((k) => k.label === 'covered')?.value).toBe(ref);
      expect(last.vars.covered).toBe(ref);
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('follows the lesson: [1,4] [2,6] [8,9] covers 6, adding gaps 1 2 2 0 1', () => {
    const steps = coveredLength.trace(okOf(coveredLength, '3\n1 4\n2 6\n8 9'));
    const loop = steps.filter((s) => textOf(coveredLength, s.line).includes('cur += ev[i].second;'));
    expect(loop.map((s) => s.vars.covered)).toEqual([0, 1, 3, 5, 5, 6]);
    for (const s of loop) expect(textOf(coveredLength, s.line)).toContain('if (i > 0 && cur > 0) covered += ev[i].first - ev[i - 1].first;');
    expect(steps[steps.length - 1].view.counters?.[0].value).toBe(6);
  });

  it('adds before updating cur, and not when cur is 0', () => {
    const steps = coveredLength.trace(okOf(coveredLength, '2\n1 2\n5 6'));
    const loop = steps.filter((s) => textOf(coveredLength, s.line).includes('cur += ev[i].second;'));
    expect(loop.map((s) => s.vars.covered)).toEqual([0, 1, 1, 2]);
    expect(loop[2].narration).toContain('cur = 0');
  });

  it('lights reads and sort', () => {
    const steps = coveredLength.trace(okOf(coveredLength, '2\n1 2\n5 6'));
    expect(steps.filter((s) => textOf(coveredLength, s.line).includes('ev.push_back({l, +1});')).length).toBe(2);
    expect(steps.filter((s) => textOf(coveredLength, s.line).includes('sort(ev.begin(), ev.end());')).length).toBe(1);
  });

  it('stays under MAX_STEPS at the limit', () => {
    expect(coveredLength.trace({ intervals: Array.from({ length: 8 }, () => ({ l: 0, r: 20 })) }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});

describe('meeting rooms', () => {
  it('rejects bad input on the right line', () => {
    expect(lineOfError(meetingRooms, '')).toBe(1);
    expect(lineOfError(meetingRooms, '7\n' + Array(7).fill('1 2').join('\n'))).toBe(1);
    expect(lineOfError(meetingRooms, '2\n1 2')).toBe(3);
    expect(lineOfError(meetingRooms, '1\n2 2')).toBe(2);
    expect(lineOfError(meetingRooms, '1\n2 41')).toBe(2);
    expect(lineOfError(meetingRooms, '1\n1 2\n3 4')).toBe(3);
  });

  it('gives valid, lowest-free rooms matching a reference, on random inputs', () => {
    const rnd = mulberry32(81);
    for (let c = 0; c < 300; c++) {
      const n = 1 + Math.floor(rnd() * 6);
      const intervals = randIv(rnd, n);
      const steps = meetingRooms.trace({ intervals });
      const last = steps[steps.length - 1];
      const room = (last.view.labels ?? []).map(Number);
      // reference: meetings by (start, index); each takes the lowest room whose last meeting ended at or before the start
      const free: number[] = []; // end time of the last meeting in each room
      const refRoom: number[] = Array(n).fill(0);
      [...intervals.keys()].sort((p, q) => intervals[p].l - intervals[q].l || p - q).forEach((i) => {
        const r = free.findIndex((e) => e <= intervals[i].l);
        if (r === -1) { free.push(intervals[i].r); refRoom[i] = free.length; } else { free[r] = intervals[i].r; refRoom[i] = r + 1; }
      });
      expect(room).toEqual(refRoom);
      expect(last.vars.opened).toBe(Math.max(...refRoom));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('follows the lesson: 3 rooms, assignments 1 2 2 3 1', () => {
    const steps = meetingRooms.trace(okOf(meetingRooms, '5\n0 30\n5 10\n10 20\n15 40\n30 35'));
    const last = steps[steps.length - 1];
    expect(last.view.labels).toEqual([1, 2, 2, 3, 1]);
    expect(last.vars.opened).toBe(3);
    const frees = steps.filter((s) => s.view.sets?.[0]).map((s) => s.view.sets?.[0].items.join(','));
    expect(frees).toContain('2');
    expect(frees).toContain('1,2');
  });

  it('lights the statement each step depicts', () => {
    const steps = meetingRooms.trace(okOf(meetingRooms, '5\n0 30\n5 10\n10 20\n15 40\n30 35'));
    const has = (needle: string) => steps.filter((s) => textOf(meetingRooms, s.line).includes(needle));
    expect(has('freeRooms.insert(room[id]);').length).toBe(5);
    expect(has('room[id] = ++opened;').length).toBe(3);
    expect(has('room[id] = *freeRooms.begin();').length).toBe(2);
    for (const s of has('room[id] = *freeRooms.begin();')) expect(textOf(meetingRooms, s.line)).toContain('freeRooms.erase(freeRooms.begin());');
    expect(has('ev.push_back({s, 1, i});').length).toBe(5);
    expect(textOf(meetingRooms, steps[steps.length - 1].line)).toContain('cout << opened');
  });

  it('frees a room before the next meeting starts at the same time (half-open)', () => {
    const steps = meetingRooms.trace(okOf(meetingRooms, '2\n0 5\n5 9'));
    expect(steps[steps.length - 1].view.labels).toEqual([1, 1]);
  });

  it('stays under MAX_STEPS at the limit', () => {
    expect(meetingRooms.trace({ intervals: Array.from({ length: 6 }, () => ({ l: 0, r: 20 })) }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});

describe('offline queries', () => {
  it('rejects bad input on the right line', () => {
    expect(lineOfError(offlineQueries, '')).toBe(1);
    expect(lineOfError(offlineQueries, '1')).toBe(1);
    expect(lineOfError(offlineQueries, '7 1\n' + Array(7).fill('1 2').join('\n') + '\n1')).toBe(1);
    expect(lineOfError(offlineQueries, '1 5\n1 2\n1 2 3 4 5')).toBe(1);
    expect(lineOfError(offlineQueries, '1 1\n3 2\n1')).toBe(2);
    expect(lineOfError(offlineQueries, '1 2\n1 2\n1')).toBe(3);
    expect(lineOfError(offlineQueries, '1 1\n1 2\n21')).toBe(3);
    expect(lineOfError(offlineQueries, '1 1\n1 2')).toBe(3);
    expect(lineOfError(offlineQueries, '1 1\n1 2\n1\n2')).toBe(4);
  });

  it('answers match counting the intervals around each point, on random inputs', () => {
    const rnd = mulberry32(91);
    for (let c = 0; c < 300; c++) {
      const intervals = randIv(rnd, 1 + Math.floor(rnd() * 6), false);
      const points = Array.from({ length: 1 + Math.floor(rnd() * 4) }, () => Math.floor(rnd() * 21));
      const steps = offlineQueries.trace({ intervals, points });
      const last = steps[steps.length - 1];
      const ref = points.map((p) => intervals.filter((iv) => iv.l <= p && p <= iv.r).length);
      expect(last.view.queries?.map((qr) => qr.answer)).toEqual(ref);
      expect(last.vars.answer).toEqual(expect.objectContaining({ items: ref }));
      expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
    }
  });

  it('follows the lesson: [1,3] [3,5] with p = 3 6 0 prints 2 0 0 (open, query, close at x = 3)', () => {
    const steps = offlineQueries.trace(okOf(offlineQueries, '2 3\n1 3\n3 5\n3 6 0'));
    expect(steps[steps.length - 1].view.queries?.map((qr) => qr.answer)).toEqual([2, 0, 0]);
    const at3 = steps.filter((s) => s.view.sweepX === 3 && s.view.sorted).map((s) => s.view.events[s.view.processed]?.label);
    expect(at3).toEqual(['(3,0,1)', '(3,1,0)', '(3,2,0)']);
  });

  it('lights the statement each step depicts', () => {
    const steps = offlineQueries.trace(okOf(offlineQueries, '2 3\n1 3\n3 5\n3 6 0'));
    const has = (needle: string) => steps.filter((s) => textOf(offlineQueries, s.line).includes(needle));
    expect(has('if (type == 0) cur++;').length).toBe(2);
    expect(has('else if (type == 2) cur--;').length).toBe(2);
    expect(has('else answer[id] = cur;').length).toBe(3);
    expect(has('ev.push_back({p, 1, j});').length).toBe(3);
    expect(has('ev.push_back({l, 0, i});').length).toBe(2);
    expect(textOf(offlineQueries, steps[steps.length - 1].line)).toContain("cout << answer[j] << '\\n';");
  });

  it('stays under MAX_STEPS at the limit', () => {
    expect(offlineQueries.trace({ intervals: Array.from({ length: 6 }, () => ({ l: 0, r: 20 })), points: [0, 5, 10, 20] }).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});
