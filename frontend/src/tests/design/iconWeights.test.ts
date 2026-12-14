import { listSourceFiles, readSource } from './tokenUtils';

/**
 * The build keeps only some Phosphor weights in each icon (vite.config.mts,
 * PHOSPHOR_WEIGHTS); an icon asked for any other weight would render empty.
 */
const ALL_WEIGHTS = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone'];

const keptWeights = (): string[] => {
  const config = readSource('../vite.config.mts');
  const list = /export const PHOSPHOR_WEIGHTS = \[([^\]]*)\]/.exec(config)?.[1] ?? '';
  return [...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1]);
};

describe('Phosphor icon weights', () => {
  it('keeps regular (the default) among the built weights', () => {
    expect(keptWeights()).toContain('regular');
  });

  it('uses no weight the build drops', () => {
    const kept = new Set(keptWeights());
    const offenders: string[] = [];
    for (const file of listSourceFiles(['.tsx', '.ts'])) {
      for (const line of readSource(file).split('\n')) {
        if (!/\bweight\s*[=:]/.test(line)) continue;
        for (const [, weight] of line.matchAll(/['"`]([a-z]+)['"`]/g)) {
          if (ALL_WEIGHTS.includes(weight) && !kept.has(weight)) offenders.push(`${file}: ${weight}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
