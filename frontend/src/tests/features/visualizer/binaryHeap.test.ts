import fs from 'fs';
import path from 'path';
import binaryHeap from '../../../features/visualizer/algorithms/binaryHeap';
import type { HeapInput, HeapView } from '../../../features/visualizer/algorithms/binaryHeap';
import type { Step } from '../../../features/visualizer/types';
import { mulberry32 } from '../../../features/visualizer/rng';
import { VISUALIZER } from '../../../config/constants';
import { CP_AUTHOR_HEADER_PROBLEMS, describeWithCpAuthor } from './cpAuthorPath';

const maxO: Record<string, string> = { order: 'max' };
const minO: Record<string, string> = { order: 'min' };
const errorsOf = (text: string, options = maxO) => {
  const r = binaryHeap.parse(text, options);
  return 'errors' in r ? r.errors : [];
};
const valueOf = (text: string, options = maxO): HeapInput => {
  const r = binaryHeap.parse(text, options);
  if (!('value' in r)) throw new Error('parse failed');
  return r.value;
};
const defaults = Object.fromEntries(binaryHeap.options.map((o) => [o.key, o.defaultValue]));

type Kind = 'init' | 'append' | 'pop' | 'popEmpty' | 'lift' | 'compareUp' | 'pullUp' | 'chooseChild' | 'compareDown' | 'pullDown' | 'write';
function kindOf(codeLines: string[], step: Step<HeapView>): { kind: Kind; text: string } {
  const text = step.line.map((l) => codeLines[l - 1]).join('\n');
  let kind: Kind;
  if (text.includes('mData[idx] = tmp;')) kind = 'write';
  else if (text.includes('mData[idx] = mData[p];')) kind = 'pullUp';
  else if (text.includes('mData[idx] = mData[c];')) kind = 'pullDown';
  else if (text.includes('mLess(tmp, mData[p])')) kind = 'compareUp';
  else if (text.includes('mLess(mData[c], tmp)')) kind = 'compareDown';
  else if (text.includes('c + 1 < mSize')) kind = 'chooseChild';
  else if (text.includes('T tmp = mData[idx];')) kind = 'lift';
  else if (text.includes('mSize--;') && text.includes('fixDown(0);')) kind = 'popEmpty';
  else if (text.includes('mSize--;')) kind = 'pop';
  else if (text.includes('mSize++;')) kind = 'append';
  else kind = 'init';
  return { kind, text };
}

const sortedNums = (a: number[]) => [...a].sort((x, y) => x - y);
const isHeap = (v: (number | null)[], size: number, max: boolean) => {
  for (let c = 1; c < size; c++) {
    const p = (c - 1) >> 1;
    if (max ? (v[p] as number) < (v[c] as number) : (v[p] as number) > (v[c] as number)) return false;
  }
  return true;
};

function randomOps(rnd: () => number, distinct: boolean) {
  const ops: HeapInput['ops'] = [];
  const used = new Set<number>();
  let size = 0;
  const count = 1 + Math.floor(rnd() * 40);
  for (let i = 0; i < count; i++) {
    if (size > 0 && (size >= 31 || rnd() < 0.4)) {
      ops.push({ kind: 'pop' });
      size--;
    } else {
      let x = Math.floor(rnd() * (distinct ? 1999 : 15)) - (distinct ? 999 : 7);
      while (distinct && used.has(x)) x = Math.floor(rnd() * 1999) - 999;
      used.add(x);
      ops.push({ kind: 'push', x });
      size++;
    }
  }
  return ops;
}

describe('binary heap module', () => {
  it('parses every example, covering a min-heap and a pop-to-empty then push', () => {
    expect(binaryHeap.examples.length).toBeGreaterThanOrEqual(2);
    let sawMin = false;
    let sawEmptyThenPush = false;
    for (const ex of binaryHeap.examples) {
      const options = { ...defaults, ...ex.options };
      expect(errorsOf(ex.input, options)).toEqual([]);
      if (options.order === 'min') sawMin = true;
      const input = valueOf(ex.input, options);
      let size = 0;
      let emptied = false;
      for (const op of input.ops) {
        if (op.kind === 'push') {
          if (emptied) sawEmptyThenPush = true;
          size++;
        } else if (--size === 0) emptied = true;
      }
    }
    expect(sawMin).toBe(true);
    expect(sawEmptyThenPush).toBe(true);
  });

  it('parses pasted text with CRLF, trailing spaces and blank lines, in both orders', () => {
    expect(valueOf('push 5 \r\npush -3\r\npop \r\n\r\n')).toEqual({ ops: [{ kind: 'push', x: 5 }, { kind: 'push', x: -3 }, { kind: 'pop' }], max: true });
    expect(valueOf('push 1', minO).max).toBe(false);
    expect(valueOf('push 999\npush -999').ops).toHaveLength(2);
  });

  it('rejects bad ops with the offending line', () => {
    expect(errorsOf('')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('push 1\nshove 2').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1 2').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push x').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push -1000').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1.5').map((e) => e.line)).toEqual([1]);
    expect(errorsOf('push 1\npop 1').map((e) => e.line)).toEqual([2]);
    expect(errorsOf('push 1\n\npush 2').map((e) => e.line)).toEqual([2]);
  });

  it('rejects pop on an empty heap on that line, including after the heap emptied', () => {
    expect(errorsOf('pop')).toEqual([expect.objectContaining({ line: 1 })]);
    expect(errorsOf('push 1\npop\npop').map((e) => e.line)).toEqual([3]);
    expect(errorsOf('push 1\npop\npush 2\npop').map((e) => e.line)).toEqual([]);
  });

  it('rejects the 32nd element on its push line and accepts 31', () => {
    const pushes = (n: number) => Array.from({ length: n }, (_, i) => `push ${i}`);
    expect(binaryHeap.parse(pushes(31).join('\n'), maxO).ok).toBe(true);
    expect(errorsOf(pushes(32).join('\n')).map((e) => e.line)).toEqual([32]);
    // popping makes room again
    expect(errorsOf([...pushes(31), 'pop', 'push 0'].join('\n')).map((e) => e.line)).toEqual([]);
  });

  it('rejects the 41st op on line 41 and accepts 40', () => {
    const ops = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 'push 1' : 'pop'));
    expect(binaryHeap.parse(ops(40).join('\n'), maxO).ok).toBe(true);
    expect(errorsOf(ops(41).join('\n')).map((e) => e.line)).toEqual([41]);
    expect(errorsOf(ops(45).join('\n')).map((e) => e.line)).toEqual([41]);
  });

  it('codeFor changes only the Comp line, with the same line count', () => {
    const codeFor = binaryHeap.codeFor as (o: Record<string, string>) => string;
    expect(codeFor).toBeDefined();
    const mx = codeFor(maxO);
    const mn = codeFor(minO);
    expect(mx.split('\n').length).toBe(binaryHeap.code.split('\n').length);
    expect(mn.split('\n').length).toBe(mx.split('\n').length);
    expect(mx).toContain('std::less<int>');
    expect(mx).not.toContain('std::greater<int>');
    expect(mn).toContain('std::greater<int>');
    expect(mn).not.toContain('std::less<int>');
    const diff = mx.split('\n').filter((l, i) => l !== mn.split('\n')[i]);
    expect(diff).toHaveLength(1);
    expect(mx).toContain('if (mLess(tmp, mData[p]))');
    expect(mx).toContain('if (mLess(mData[c], tmp))');
    expect(mx).toContain('mData[idx] = tmp;');
  });

  it('never swaps: sifting pulls neighbours into a gap and writes tmp once at the end', () => {
    const codeLines = binaryHeap.code.split('\n');
    expect(binaryHeap.code).not.toMatch(/swap/);
    const steps = binaryHeap.trace(valueOf('push 3\npush 5\npush 9\npush 4\npop\npop'));
    let writes = 0;
    steps.forEach((s, i) => {
      const { kind } = kindOf(codeLines, s);
      const prev = steps[i - 1];
      if (kind === 'lift') {
        expect(s.view.tmp).not.toBeNull();
        expect(s.view.gap).not.toBeNull();
        expect(s.view.slots[s.view.gap as number]).toBeNull();
      } else if (kind === 'pullUp' || kind === 'pullDown') {
        // the neighbour moved into the old gap and the gap moved to where it came from
        expect(s.view.slots[prev.view.gap as number]).toBe(prev.view.slots[s.view.gap as number]);
        expect(s.view.slots[s.view.gap as number]).toBeNull();
        expect(s.view.tmp).toBe(prev.view.tmp);
      } else if (kind === 'write') {
        writes++;
        expect(s.view.slots[prev.view.gap as number]).toBe(prev.view.tmp);
        expect(s.view.gap).toBeNull();
        expect(s.view.tmp).toBeNull();
      }
    });
    // push 3,5,9,4 and 2 pops: 4 fixUps + 2 fixDowns
    expect(writes).toBe(6);
  });

  it('pops equal a sorted-array reference and keep the heap property, 200 random sequences, both orders', () => {
    const rnd = mulberry32(5);
    const codeFor = binaryHeap.codeFor as (o: Record<string, string>) => string;
    for (let t = 0; t < 200; t++) {
      for (const max of [true, false]) {
        const ops = randomOps(rnd, t % 2 === 0);
        const steps = binaryHeap.trace({ ops, max });
        expect(steps.length).toBeLessThan(VISUALIZER.MAX_STEPS);
        const codeLines = codeFor(max ? maxO : minO).split('\n');
        const ref: number[] = [];
        const popped: number[] = [];
        const expected: number[] = [];
        steps.forEach((s, i) => {
          const { kind } = kindOf(codeLines, s);
          if (kind === 'append') {
            ref.push(s.view.slots[s.view.size - 1] as number);
          } else if (kind === 'pop' || kind === 'popEmpty') {
            const best = max ? Math.max(...ref) : Math.min(...ref);
            expected.push(best);
            popped.push(s.vars.popped as number);
            ref.splice(ref.indexOf(best), 1);
          }
          // the heap's contents (slots plus the held tmp) are always exactly the reference multiset
          const held = [...s.view.slots.filter((v): v is number => v !== null), ...(s.view.tmp === null ? [] : [s.view.tmp])];
          expect(sortedNums(held)).toEqual(sortedNums(ref));
          // outside the gap model no value is ever shown twice (distinct input values only)
          if (t % 2 === 0 && s.view.gap === null) {
            expect(new Set(held).size).toBe(held.length);
          }
          const next = steps[i + 1] ? kindOf(codeLines, steps[i + 1]).kind : null;
          if (next === null || next === 'append' || next === 'pop' || next === 'popEmpty') {
            expect(s.view.gap).toBeNull();
            expect(s.view.tmp).toBeNull();
            expect(isHeap(s.view.slots, s.view.size, max)).toBe(true);
            // beyond the heap the array is shown empty
            expect(s.view.slots.slice(s.view.size).every((v) => v === null)).toBe(true);
          }
        });
        expect(popped).toEqual(expected);
      }
    }
  });

  it('highlights, for each step kind, the statements it depicts', () => {
    const rnd = mulberry32(11);
    const kinds = new Set<Kind>();
    const codeFor = binaryHeap.codeFor as (o: Record<string, string>) => string;
    for (let t = 0; t < 80; t++) {
      for (const max of [true, false]) {
        const codeLines = codeFor(max ? maxO : minO).split('\n');
        const steps = binaryHeap.trace({ ops: randomOps(rnd, false), max });
        steps.forEach((s, i) => {
          expect(s.line.length).toBeGreaterThan(0);
          expect(new Set(s.line).size).toBe(s.line.length);
          for (const l of s.line) {
            expect(l).toBeGreaterThanOrEqual(1);
            expect(l).toBeLessThanOrEqual(codeLines.length);
          }
          const { kind, text } = kindOf(codeLines, s);
          kinds.add(kind);
          const prev = steps[i - 1];
          switch (kind) {
            case 'append':
              expect(text).toContain('mData[mSize] = element;');
              expect(text).toContain('pq.push(x);');
              break;
            case 'pop':
              expect(text).toContain('mData[0] = mData[mSize - 1];');
              expect(text).toContain('pq.pop();');
              expect(s.view.gap).toBeNull();
              break;
            case 'popEmpty':
              expect(s.view.size).toBe(0);
              expect(text).toContain('mData[0] = mData[mSize - 1];');
              break;
            case 'lift':
              expect(text).toMatch(/fixUp\(mSize - 1\);|fixDown\(0\);/);
              break;
            case 'compareUp': {
              expect(text).toContain('size_t p = (idx - 1) / 2;');
              expect(text).toContain('while (idx > 0)');
              const cmp = s.view.compare as [number, number];
              expect(cmp).toEqual([(((s.view.gap as number) - 1) >> 1), s.view.gap]);
              break;
            }
            case 'chooseChild': {
              expect(text).toContain('while ((c = 2 * idx + 1) < mSize)');
              break;
            }
            case 'compareDown': {
              expect(s.view.compare).not.toBeNull();
              expect((s.view.compare as [number, number])[1]).toBe(s.view.gap);
              break;
            }
            case 'pullUp':
              expect(text).toContain('idx = p;');
              expect(prev.view.compare).not.toBeNull();
              break;
            case 'pullDown':
              expect(text).toContain('idx = c;');
              break;
            case 'write':
              expect(text).toMatch(/break;|while/);
              break;
            default:
              expect(text).toContain('priority_queue<int');
          }
        });
      }
    }
    expect([...kinds].sort()).toEqual(
      ['append', 'chooseChild', 'compareDown', 'compareUp', 'init', 'lift', 'pop', 'popEmpty', 'pullDown', 'pullUp', 'write'],
    );
  });

  it('compares through mLess: min order reverses which slot floats to the root', () => {
    const maxSteps = binaryHeap.trace(valueOf('push 1\npush 5\npush 3', maxO));
    const minSteps = binaryHeap.trace(valueOf('push 1\npush 5\npush 3', minO));
    expect(maxSteps[maxSteps.length - 1].view.slots.slice(0, 3)).toEqual([5, 1, 3]);
    expect(minSteps[minSteps.length - 1].view.slots.slice(0, 3)).toEqual([1, 5, 3]);
  });

  it('uses the lesson terms in narration and not the graph-lesson paraphrases', () => {
    const steps = binaryHeap.trace(valueOf('push 1\npush 5\npush 9\npop'));
    const text = steps.map((s) => s.narration).join('\n');
    expect(text).toContain('ลอยขึ้น');
    expect(text).toContain('จมลง');
    expect(text).toContain('mLess');
    expect(text).toContain('tmp');
    expect(text).toContain('พ่อ');
    expect(text).toContain('ลูก');
    expect(text).toContain('ราก');
    expect(text).toContain('ปุ่ม');
    expect(text).not.toMatch(/โหนด|สลับ/);
  });

  it('shows mData as cells with the gap as a dash and idx / p / c pointing at their slots', () => {
    const steps = binaryHeap.trace(valueOf('push 3\npush 5\npush 9\npush 4\npop\npop'));
    type Data = { kind: 'array'; items: (number | null)[]; marks?: Record<string, number> };
    for (const s of steps) {
      const data = s.vars.mData as unknown as Data;
      expect(data.kind).toBe('array');
      expect(data.items).toEqual(s.view.slots.slice(0, s.view.size));
      if (s.view.gap !== null) expect(data.items[s.view.gap]).toBeNull();
      for (const k of ['idx', 'p', 'c']) {
        expect(data.marks?.[k]).toBe(typeof s.vars[k] === 'number' ? s.vars[k] : undefined);
      }
    }
    expect(steps.some((s) => (s.vars.mData as unknown as Data).marks?.p !== undefined)).toBe(true);
    expect(steps.some((s) => (s.vars.mData as unknown as Data).marks?.c !== undefined)).toBe(true);
  });

  it('keeps the slots array at the peak heap size so the layout stays put', () => {
    const steps = binaryHeap.trace(valueOf('push 1\npush 2\npush 3\npop\npop'));
    for (const s of steps) expect(s.view.slots).toHaveLength(3);
    expect(binaryHeap.trace(valueOf('push 1\npop'))[0].view.slots).toHaveLength(1);
  });

  it('keeps the worst case (31 pushes, 31 pops would exceed ops; 40 ops) under MAX_STEPS', () => {
    const ops = [...Array.from({ length: 31 }, (_, i) => `push ${i}`), ...Array.from({ length: 9 }, () => 'pop')].join('\n');
    expect(binaryHeap.trace(valueOf(ops)).length).toBeLessThan(VISUALIZER.MAX_STEPS);
    expect(binaryHeap.trace(valueOf(ops, minO)).length).toBeLessThan(VISUALIZER.MAX_STEPS);
  });
});

// The shown methods are copies of CP-Author header-problems/lib/priority_queue.h, shifted one indent level as a whole.
const LIB_FILE = path.join(CP_AUTHOR_HEADER_PROBLEMS, 'lib', 'priority_queue.h');
describeWithCpAuthor(fs.existsSync(LIB_FILE), 'header-problems/lib/priority_queue.h')('binary heap shows lib/priority_queue.h verbatim', () => {
  const rstrip = (l: string) => l.replace(/\s+$/, '');
  const indentOf = (l: string) => l.length - l.trimStart().length;
  const lib = fs.readFileSync(LIB_FILE, 'utf8').split('\n');
  const block = (start: string, count?: number): string[] => {
    const from = lib.findIndex((l) => l.trimStart().startsWith(start));
    if (from < 0) throw new Error(`no ${start}`);
    if (count) return lib.slice(from, from + count);
    const close = ' '.repeat(indentOf(lib[from])) + '}';
    return lib.slice(from, lib.findIndex((l, k) => k > from && rstrip(l) === close) + 1);
  };
  const contains = (code: string, want: string[]) => {
    const have = code.split('\n').map(rstrip);
    const cut = want.map(rstrip);
    const min = Math.min(...cut.filter((l) => l !== '').map(indentOf));
    return have.some((_, start) => {
      const shift = indentOf(have[start]);
      return cut.every((w, k) => have[start + k] === (w === '' ? '' : ' '.repeat(shift) + w.slice(min)));
    });
  };

  it.each(['void expand', 'void ensureCapacity', 'void fixUp', 'void fixDown', 'void push', 'void pop'])('%s', (name) => {
    for (const order of ['max', 'min']) {
      const code = binaryHeap.codeFor?.({ order }) ?? binaryHeap.code;
      expect(contains(code, block(name))).toBe(true);
    }
  });

  it('the default constructor and the member fields', () => {
    expect(contains(binaryHeap.code, block('priority_queue(const Comp &c', 2))).toBe(true);
    expect(contains(binaryHeap.code, block('T *mData;', 4))).toBe(true);
  });

  it('ensureCapacity is lit on push and the guard on pop, and mCap grows like the code', () => {
    const lines = binaryHeap.code.split('\n');
    const steps = binaryHeap.trace({ ops: [{ kind: 'push', x: 1 }, { kind: 'push', x: 2 }, { kind: 'push', x: 3 }, { kind: 'push', x: 4 }, { kind: 'push', x: 5 }, { kind: 'pop' }], max: true });
    const pushSteps = steps.filter((st) => st.narration.startsWith('push'));
    expect(pushSteps.every((st) => st.line.some((l) => lines[l - 1].includes('ensureCapacity(mSize + 1);')))).toBe(true);
    expect(pushSteps.map((st) => st.vars.mCap)).toEqual([1, 2, 4, 4, 8]);
    const pop = steps.find((st) => st.narration.startsWith('pop'));
    expect(pop?.line.some((l) => lines[l - 1].includes('if (mSize == 0)'))).toBe(true);
  });
});
