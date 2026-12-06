import { VISUALIZERS } from '../../../features/visualizer/registry';
import type { Options } from '../../../features/visualizer/types';

/**
 * Parse-error convention: InputDialog prefixes each message with "Line N: ", so a message never names its own line
 * (no "Line 2 must ..."). Line 0 means the whole input. Probe every module with inputs that break most formats.
 */
const PROBES = ['', '\n', 'x', 'abc def', '-1', '1', '1 2', '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20\n99999 x', '0\n0\n0', '5\n1 2\n3', 'a\nb\nc\nd'];

describe('parse errors never name their own line', () => {
  it.each(VISUALIZERS.map((e) => [e.slug, e] as const))('%s', async (_slug, entry) => {
    const module = (await entry.load()).default;
    const options: Options = Object.fromEntries(module.options.map((o) => [o.key, o.choices[0].value]));
    const named = PROBES.flatMap((text) => {
      const result = module.parse(text, options);
      if (result.ok === true) return [];
      return result.errors.filter((e) => /^\s*Line\s+\d/i.test(e.message)).map((e) => e.message);
    });
    expect(named).toEqual([]);
  });
});
