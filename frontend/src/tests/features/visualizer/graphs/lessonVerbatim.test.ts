import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { entries } from '../../../../features/visualizer/registry/graphs';

// frontend/src/tests/features/visualizer/graphs -> the repo root is six levels up; CP-Author is its sibling.
const LESSONS = join(__dirname, '../../../../../../..', 'CP-Author', 'lessons');
const present = existsSync(LESSONS);

function lessonFile(slug: string): string {
  for (const track of readdirSync(LESSONS)) {
    const trackDir = join(LESSONS, track);
    if (!existsSync(join(trackDir, 'track.json'))) continue;
    for (const mod of readdirSync(trackDir)) {
      const f = join(trackDir, mod, `${slug}.md`);
      if (existsSync(f)) return f;
    }
  }
  throw new Error(`no lesson file for ${slug}`);
}

const trimEnd = (s: string) => s.replace(/\s+$/, '');
const optionCombos = (specs: { key: string; choices: { value: string }[] }[]): Record<string, string>[] =>
  specs.reduce<Record<string, string>[]>(
    (acc, s) => acc.flatMap((o) => s.choices.map((c) => ({ ...o, [s.key]: c.value }))),
    [{}],
  );

(present ? describe : describe.skip)('shown code is the lesson code, verbatim', () => {
  it.each(entries.map((e) => [e.slug, e] as const))('%s', async (_slug, entry) => {
    const lesson = readFileSync(lessonFile(entry.lessonSlug), 'utf8');
    const lessonLines = new Set(lesson.split('\n').map(trimEnd));
    const mod = (await entry.load()).default;

    // The base code appears as one contiguous block.
    const block = mod.code.split('\n').map(trimEnd).join('\n').trim();
    expect(lesson).toContain(block);

    // Every variant: same line count, and each line is a lesson line, or a line that replaces one (a comment note).
    const base = mod.code.split('\n').map(trimEnd);
    for (const options of optionCombos(mod.options)) {
      const variant = (mod.codeFor ? mod.codeFor(options) : mod.code).split('\n').map(trimEnd);
      expect(variant).toHaveLength(base.length);
      variant.forEach((line, i) => {
        if (line === base[i]) return;
        expect(line.trim().startsWith('//')).toBe(true);
        expect(lessonLines.has(base[i])).toBe(true);
      });
      const kept = variant.filter((l, i) => l === base[i]);
      for (const l of kept) expect(lessonLines.has(l)).toBe(true);
    }
  });
});
