import type { AlgorithmModule, Options, Step } from '../../../../features/visualizer/types';

/** Narrows a possibly-missing value, failing the test with a clear message instead of a non-null assertion. */
export function must<T>(value: T | undefined | null, what = 'value'): T {
  if (value === undefined || value === null) throw new Error(`expected ${what} to exist`);
  return value;
}

export const last = <T>(items: T[]): T => must(items[items.length - 1], 'last item');

/** Parse text with a module (defaults for options), throwing on a parse error. */
export function parsed<I>(module: AlgorithmModule<I, unknown>, text: string, options: Options = {}): I {
  const defaults = Object.fromEntries(module.options.map((o) => [o.key, o.defaultValue]));
  const r = module.parse(text, { ...defaults, ...options });
  if (!('value' in r)) throw new Error(`parse failed: ${JSON.stringify('errors' in r ? r.errors : r)}`);
  return r.value;
}

export const errorsOf = (module: AlgorithmModule<unknown, unknown>, text: string, options: Options = {}) => {
  const defaults = Object.fromEntries(module.options.map((o) => [o.key, o.defaultValue]));
  const r = module.parse(text, { ...defaults, ...options });
  return 'errors' in r ? r.errors : [];
};

/** The C++ text of the lines a step lights. */
export const litText = (module: AlgorithmModule<unknown, unknown>, step: Step<unknown>, options: Options = {}): string => {
  const code = (module.codeFor ? module.codeFor(options) : module.code).split('\n');
  return step.line.map((l) => code[l - 1]).join('\n');
};

/** Every data-motion-key of a drawing: unique, and never nested inside another keyed element. */
export function motionKeys(container: HTMLElement): string[] {
  const els = Array.from(container.querySelectorAll('[data-motion-key]'));
  const keys = els.map((el) => `${el.closest('[data-motion-scope]')?.getAttribute('data-motion-scope') ?? ''}|${el.getAttribute('data-motion-key')}`);
  expect(new Set(keys).size).toBe(keys.length);
  for (const el of els) expect(el.querySelector('[data-motion-key]')).toBeNull();
  return els.map((el) => el.getAttribute('data-motion-key') as string);
}
