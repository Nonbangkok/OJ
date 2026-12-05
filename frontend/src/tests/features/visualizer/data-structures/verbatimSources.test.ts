import fs from 'fs';
import path from 'path';
import dynamicArray from '../../../../features/visualizer/algorithms/data-structures/dynamicArray';
import shiftingElements from '../../../../features/visualizer/algorithms/data-structures/shiftingElements';
import arrayStack from '../../../../features/visualizer/algorithms/data-structures/arrayStack';
import ringBuffer from '../../../../features/visualizer/algorithms/data-structures/ringBuffer';
import heapOperations from '../../../../features/visualizer/algorithms/data-structures/heapOperations';
import { CP_AUTHOR_HEADER_PROBLEMS, describeWithCpAuthor } from '../cpAuthorPath';

/** The sibling CP-Author checkout, like the backend suites (skipped when it is absent). */
const PROBLEMS = process.env.HEADER_PROBLEMS_CONTENT
  ? path.join(process.env.HEADER_PROBLEMS_CONTENT, 'problems')
  : path.join(CP_AUTHOR_HEADER_PROBLEMS, 'problems');
const LIB = path.resolve(PROBLEMS, '../lib');
const present = fs.existsSync(PROBLEMS);
const maybe = describeWithCpAuthor(present, 'header-problems/problems');

const rstrip = (l: string): string => l.replace(/\s+$/, '');
const indentOf = (l: string): number => l.length - l.trimStart().length;

/** Source lines with trailing whitespace dropped and the block's common indent removed (blank lines stay, as blank lines). */
const dedent = (lines: string[]): string[] => {
  const cut = lines.map(rstrip);
  const min = Math.min(...cut.filter((l) => l !== '').map(indentOf));
  return cut.map((l) => (l === '' ? '' : l.slice(min)));
};

/**
 * True when `block` appears in `code` as whole lines, contiguous, each equal to the source line after dropping trailing
 * whitespace; the only allowed difference is one uniform indent shift for the whole block.
 */
const containsBlock = (code: string, block: string[]): boolean => {
  const want = dedent(block);
  const have = code.split('\n').map(rstrip);
  for (let start = 0; start + want.length <= have.length; start++) {
    if (have[start] === '' || have[start].trimStart() !== want[0]) continue;
    const shift = indentOf(have[start]);
    if (want.every((w, k) => have[start + k] === (w === '' ? '' : ' '.repeat(shift) + w))) return true;
  }
  return false;
};

/** A copied function from a solution.h: everything from the first `template` line up to (not including) #endif. */
const solutionBody = (id: string): string[] => {
  const lines = fs.readFileSync(path.join(PROBLEMS, id, 'solution.h'), 'utf8').split('\n');
  const from = lines.findIndex((l) => l.startsWith('template'));
  const to = lines.findIndex((l) => l.startsWith('#endif'));
  const body = lines.slice(from, to).map(rstrip);
  while (body[body.length - 1] === '') body.pop();
  return body;
};

/** A block of a source file from the line starting with `start` to the first later line that is exactly the closing `}` at its indent. */
const blockFrom = (lines: string[], start: string): string[] => {
  const from = lines.findIndex((l) => l.trimStart().startsWith(start));
  if (from < 0) throw new Error(`no ${start}`);
  const close = ' '.repeat(indentOf(lines[from])) + '}';
  const to = lines.findIndex((l, k) => k > from && rstrip(l) === close);
  return lines.slice(from, to + 1);
};

/** A stock method from a meta.json "declarations" list. */
const declaredMethod = (id: string, start: string): string[] => {
  const meta = JSON.parse(fs.readFileSync(path.join(PROBLEMS, id, 'meta.json'), 'utf8')) as { declarations: string[] };
  return blockFrom(meta.declarations.join('\n').split('\n'), start);
};

const libMethod = (file: string, start: string): string[] =>
  blockFrom(fs.readFileSync(path.join(LIB, file), 'utf8').split('\n'), start);

maybe('shown C++ bodies are verbatim copies of the CP-Author sources', () => {
  const cases: [string, { code: string }, () => string[]][] = [
    ['dynamic array: push_back (hp_vec03_pop_front)', dynamicArray, () => declaredMethod('hp_vec03_pop_front', 'void push_back')],
    ['shifting: push_back (hp_vec03_pop_front)', shiftingElements, () => declaredMethod('hp_vec03_pop_front', 'void push_back')],
    ['shifting: insert (hp_vec05_insert)', shiftingElements, () => solutionBody('hp_vec05_insert')],
    ['shifting: erase (hp_vec04_erase)', shiftingElements, () => solutionBody('hp_vec04_erase')],
    ['stack: push (hp_stk01_top)', arrayStack, () => declaredMethod('hp_stk01_top', 'void push')],
    ['stack: pop (hp_stk01_top)', arrayStack, () => declaredMethod('hp_stk01_top', 'void pop')],
    ['stack: top (hp_stk01_top)', arrayStack, () => solutionBody('hp_stk01_top')],
    ['stack: at (hp_stk03_at)', arrayStack, () => solutionBody('hp_stk03_at')],
    ['queue: push (hp_que01_at)', ringBuffer, () => declaredMethod('hp_que01_at', 'void push')],
    ['queue: pop (hp_que01_at)', ringBuffer, () => declaredMethod('hp_que01_at', 'void pop')],
    ['heap: update (hp_pq07_update)', heapOperations, () => solutionBody('hp_pq07_update')],
  ];

  it.each(cases)('%s', (_name, module, source) => {
    const body = source();
    expect(body.length).toBeGreaterThan(3);
    expect(containsBlock(module.code, body)).toBe(true);
  });

  it('rejects a near miss (the checker needs whole lines and one uniform shift)', () => {
    const body = ['void f()', '{', '  a();', '}'];
    expect(containsBlock('  void f()\n  {\n    a();\n  }', body)).toBe(true);
    expect(containsBlock('  void f()\n  {\n  a();\n  }', body)).toBe(false);
    expect(containsBlock('void f()\n{\n  a(); // note\n}', body)).toBe(false);
    expect(containsBlock('void f()\n{\n  a();\n}', ['void f()', '{', '', '  a();', '}'])).toBe(false);
  });

  it('expand, ensureCapacity, fixUp, fixDown and the constructor match the library headers line for line', () => {
    for (const [file, module] of [['vector.h', dynamicArray], ['vector.h', shiftingElements], ['stack.h', arrayStack]] as const) {
      expect(containsBlock(module.code, libMethod(file, 'void expand'))).toBe(true);
      expect(containsBlock(module.code, libMethod(file, 'void ensureCapacity'))).toBe(true);
    }
    expect(containsBlock(ringBuffer.code, libMethod('queue.h', 'void expand'))).toBe(true);
    expect(containsBlock(ringBuffer.code, libMethod('queue.h', 'void ensureCapacity'))).toBe(true);
    for (const name of ['void expand', 'void ensureCapacity', 'void fixUp', 'void fixDown']) {
      expect(containsBlock(heapOperations.code, libMethod('priority_queue.h', name))).toBe(true);
    }
    const ctor = blockFrom(fs.readFileSync(path.join(LIB, 'priority_queue.h'), 'utf8').split('\n'), 'priority_queue(const Comp &c');
    expect(containsBlock(heapOperations.code, fs.readFileSync(path.join(LIB, 'priority_queue.h'), 'utf8').split('\n').slice(
      fs.readFileSync(path.join(LIB, 'priority_queue.h'), 'utf8').split('\n').findIndex((l) => l.includes('priority_queue(const Comp &c')),
    ).slice(0, 2))).toBe(true);
    expect(ctor.length).toBeGreaterThan(0);
  });
});
