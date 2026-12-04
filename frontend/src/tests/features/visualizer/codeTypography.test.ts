import { listSourceFiles, readSource } from '../../design/tokenUtils';

/**
 * The visualizer must show code the way the lesson does (features/learn/LessonContent.module.css):
 * JetBrains Mono ligatures would draw `<=`, `!=`, `<<`, `++` as single glyphs that differ from what
 * the learner types, so every monospace block turns them off.
 */
describe('visualizer code typography', () => {
  const files = listSourceFiles(['.css']).filter((f) => /(features|pages)\/visualizer\//.test(f));

  it('finds the visualizer stylesheets', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  it('turns ligatures off in every monospace block', () => {
    const offenders = files.flatMap((file) =>
      [...readSource(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, , body]) => /font-family:\s*var\(--font-family-mono\)/.test(body))
        .filter(([, , body]) => !/font-variant-ligatures:\s*none/.test(body))
        .map(([, selector]) => `${file}: ${selector.trim()}`),
    );
    expect(offenders).toEqual([]);
  });
});
