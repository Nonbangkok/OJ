import fs from 'fs';
import path from 'path';
import { CP_AUTHOR_LESSONS, describeWithCpAuthor } from './cpAuthorPath';
import { VISUALIZERS } from '../../../features/visualizer/registry';
import type { AnyAlgorithmModule, Options, OptionSpec } from '../../../features/visualizer/types';

/**
 * Catalog-wide guard for the spec's main anti-goal: a visualization must never disagree with the lesson's code.
 * Every entry's shown code, and every `codeFor` variant over all option combinations, must be whole lines of ONE
 * fenced code block of its CP-Author lesson (trailing whitespace ignored). The lesson is found the way the Learn API
 * finds it: `lessonSlug` is a `lessons[].slug` in some `module.json`, whose `file` is the lesson. An unknown slug fails. This runs over the whole registry, so a new
 * entry is checked without anyone remembering to add it to a per-wave test.
 *
 * EXCEPTIONS are entries whose code is not one contiguous piece of the lesson on purpose. Each one names the
 * per-wave test that checks it line for line instead. An exception that is no longer needed fails this test.
 * The suite skips when the sibling CP-Author checkout is absent, and fails under CI (see cpAuthorPath.ts).
 */
const LESSONS = CP_AUTHOR_LESSONS;

const EXCEPTIONS: Record<string, string> = {
  recursion: 'joins three lesson blocks and trims main; foundations-b/verbatim.test.ts checks each run',
  'submask-enumeration': 'swaps the lesson I/O lines; foundations-b/verbatim.test.ts checks each run',
  'dynamic-array': 'methods copied from CP-Author header-problems; data-structures/verbatimSources.test.ts',
  'shifting-elements': 'methods copied from CP-Author header-problems; data-structures/verbatimSources.test.ts',
  'array-stack': 'methods copied from CP-Author header-problems; data-structures/verbatimSources.test.ts',
  'ring-buffer': 'methods copied from CP-Author header-problems; data-structures/verbatimSources.test.ts',
  'binary-heap': 'lesson has only fixUp, so methods are copied from CP-Author header-problems lib; binaryHeap.test.ts checks each',
  'heap-operations': 'methods copied from CP-Author header-problems lib; data-structures/verbatimSources.test.ts',
};

/**
 * Option variants that apply an edit the lesson itself tells the reader to make. The base `code` must still be a
 * contiguous lesson copy; a variant may differ from it only on lines that turn `from` into `to` (trimmed).
 * graphs-bfs-dfs.md: "adj[v].push_back(u); // ไม่มีทิศทาง: ใส่ทั้งสองฝั่ง (มีทิศทางให้ลบบรรทัดนี้)".
 */
const DIRECTED_EDIT: [string, string] = ['adj[v].push_back(u);', '// (กราฟทางเดียว จึงไม่มี adj[v].push_back)'];
const LESSON_EDITS: Record<string, [string, string][]> = {
  'graph-bfs': [DIRECTED_EDIT],
  'graph-dfs': [DIRECTED_EDIT],
  'graph-dfs-stack': [DIRECTED_EDIT],
};

function onlyLessonEdits(base: string, variant: string, edits: [string, string][]): boolean {
  const a = norm(base).split('\n');
  const b = norm(variant).split('\n');
  if (a.length !== b.length) return false;
  return a.every((line, i) => line === b[i] || edits.some(([from, to]) => line.trim() === from && b[i].trim() === to));
}

/** Learn slug -> lesson file, read from every module.json (`lessons[].slug` / `lessons[].file`). */
function findLessonFiles(dir: string, out: Map<string, string>): Map<string, string> {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) findLessonFiles(full, out);
    else if (name === 'module.json') {
      const meta = JSON.parse(fs.readFileSync(full, 'utf8')) as { lessons?: { slug: string; file: string }[] };
      for (const l of meta.lessons ?? []) out.set(l.slug, path.join(dir, l.file));
    }
  }
  return out;
}

/** The bodies of the lesson's fenced code blocks, each wrapped in newlines so a match must start and end on a line. */
function fencedBlocks(lesson: string): string[] {
  const blocks: string[] = [];
  let current: string[] | null = null;
  for (const line of lesson.split('\n')) {
    if (/^\s*```/.test(line)) {
      if (current) blocks.push(`\n${current.join('\n')}\n`);
      current = current ? null : [];
    } else if (current) current.push(line);
  }
  return blocks;
}

function optionCombos(specs: OptionSpec[]): Options[] {
  return specs.reduce<Options[]>(
    (acc, spec) => acc.flatMap((o) => spec.choices.map((c) => ({ ...o, [spec.key]: c.value }))),
    [{}],
  );
}

const norm = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n');

function shownCodes(module: AnyAlgorithmModule): string[] {
  const codes = new Set([module.code]);
  if (module.codeFor) for (const o of optionCombos(module.options)) codes.add(module.codeFor(o));
  return [...codes];
}

const have = fs.existsSync(LESSONS);

describeWithCpAuthor(have, 'the lessons folder')('every catalog entry shows its lesson code verbatim', () => {
  const lessons = have ? findLessonFiles(LESSONS, new Map()) : new Map<string, string>();

  it.each(VISUALIZERS.map((e) => [e.slug, e] as const))('%s', async (slug, entry) => {
    const file = lessons.get(entry.lessonSlug);
    expect({ lessonSlug: entry.lessonSlug, found: file !== undefined }).toEqual({ lessonSlug: entry.lessonSlug, found: true });
    const blocks = fencedBlocks(norm(fs.readFileSync(file as string, 'utf8')));
    const inOneFence = (code: string) => blocks.some((b) => b.includes(`\n${norm(code)}\n`));
    const module = (await entry.load()).default;
    const edits = LESSON_EDITS[slug] ?? [];
    const offending = shownCodes(module).filter(
      (code) => !inOneFence(code) && !(code !== module.code && edits.length > 0 && onlyLessonEdits(module.code, code, edits)),
    );
    if (EXCEPTIONS[slug]) {
      // Stale exception: the code became a contiguous copy, so the exception should go.
      expect(offending.length).toBeGreaterThan(0);
    } else {
      expect(offending).toEqual([]);
    }
  });

  it('lists exceptions only for registered entries', () => {
    const slugs = new Set(VISUALIZERS.map((e) => e.slug));
    expect(Object.keys(EXCEPTIONS).filter((s) => !slugs.has(s))).toEqual([]);
    expect(Object.keys(LESSON_EDITS).filter((s) => !slugs.has(s))).toEqual([]);
  });
});
