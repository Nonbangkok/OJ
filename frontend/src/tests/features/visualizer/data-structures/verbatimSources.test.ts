import fs from 'fs';
import path from 'path';
import dynamicArray from '../../../../features/visualizer/algorithms/data-structures/dynamicArray';
import shiftingElements from '../../../../features/visualizer/algorithms/data-structures/shiftingElements';
import arrayStack from '../../../../features/visualizer/algorithms/data-structures/arrayStack';
import ringBuffer from '../../../../features/visualizer/algorithms/data-structures/ringBuffer';
import heapOperations from '../../../../features/visualizer/algorithms/data-structures/heapOperations';

/** The sibling CP-Author checkout, like the backend suites (skipped when it is absent). */
const PROBLEMS = process.env.HEADER_PROBLEMS_CONTENT
  ? path.join(process.env.HEADER_PROBLEMS_CONTENT, 'problems')
  : path.resolve(__dirname, '../../../../../../../CP-Author/header-problems/problems');
const LIB = path.resolve(PROBLEMS, '../lib');
const present = fs.existsSync(PROBLEMS);
const maybe = present ? describe : describe.skip;

/** Whitespace-insensitive: each line trimmed, blank lines dropped (the shown class indents members one level). */
const norm = (text: string): string =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '')
    .join('\n');

/** A copied function from a solution.h: everything from the first `template` line to the closing #endif. */
const solutionBody = (id: string): string => {
  const text = fs.readFileSync(path.join(PROBLEMS, id, 'solution.h'), 'utf8');
  return norm(text.slice(text.indexOf('template'), text.indexOf('#endif')));
};

/** A stock method from a meta.json "declarations" list: from the line starting with `start` to the next lone `}`. */
const declaredMethod = (id: string, start: string): string => {
  const meta = JSON.parse(fs.readFileSync(path.join(PROBLEMS, id, 'meta.json'), 'utf8')) as { declarations: string[] };
  const lines = norm(meta.declarations.join('\n')).split('\n');
  const from = lines.findIndex((l) => l.startsWith(start));
  const to = lines.indexOf('}', from);
  if (from < 0 || to < 0) throw new Error(`${id}: no ${start}`);
  return lines.slice(from, to + 1).join('\n');
};

maybe('shown C++ bodies are verbatim copies of the CP-Author sources', () => {
  const cases: [string, { code: string }, () => string][] = [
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
    expect(body.length).toBeGreaterThan(20);
    expect(norm(module.code)).toContain(body);
  });

  it('expand, ensureCapacity, fixUp and fixDown match the library headers', () => {
    const method = (file: string, start: string): string => {
      const lines = norm(fs.readFileSync(path.join(LIB, file), 'utf8')).split('\n');
      const from = lines.findIndex((l) => l.startsWith(start));
      const to = lines.indexOf('}', from);
      return lines.slice(from, to + 1).join('\n');
    };
    // The lesson's own expand drops the braces around the one-line copy loop; the header keeps them, so compare the
    // statements and the closing lines that both share.
    for (const [file, module] of [['vector.h', dynamicArray], ['stack.h', arrayStack]] as const) {
      const expand = method(file, 'void expand');
      for (const line of expand.split('\n').filter((l) => l !== '{' && l !== '}')) expect(norm(module.code)).toContain(line);
      expect(norm(module.code)).toContain(method(file, 'void ensureCapacity'));
    }
    expect(norm(ringBuffer.code)).toContain(method('queue.h', 'void expand'));
    expect(norm(ringBuffer.code)).toContain(method('queue.h', 'void ensureCapacity'));
    for (const name of ['void fixUp', 'void fixDown']) {
      const lines = method('priority_queue.h', name).split('\n').filter((l) => l !== '{' && l !== '}');
      for (const line of lines) expect(norm(heapOperations.code)).toContain(line);
    }
  });
});
