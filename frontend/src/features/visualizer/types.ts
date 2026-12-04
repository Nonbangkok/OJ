import type { ComponentType } from 'react';

export type VarValue = string | number | boolean | null | ReadonlyArray<string | number | null>;

export interface Step<V> {
  line: number[];
  narration: string;
  vars: Readonly<Record<string, VarValue>>;
  view: V;
}

/** `line` is 1-based in the user's text; 0 means the whole input. */
export interface ParseError {
  line: number;
  message: string;
}

export type ParseResult<I> =
  | { ok: true; value: I }
  | { ok: false; errors: ParseError[]; fix?: { label: string; text: string } };

export interface OptionSpec {
  key: string;
  label: string;
  choices: { value: string; label: string }[];
  defaultValue: string;
}

export type Options = Record<string, string>;

export interface Example {
  name: string;
  input: string;
  options?: Options;
}

export interface AlgorithmModule<I, V> {
  /** C++ source; `Step.line` is 1-based into this. */
  code: string;
  /** Per-option variant of `code` (same line count, so `Step.line` stays valid); the viewer prefers it when present. */
  codeFor?(options: Options): string;
  /** Shown in the input dialog. */
  inputFormat: string;
  options: OptionSpec[];
  /** 2-4 examples; the first is the default. */
  examples: Example[];
  parse(text: string, options: Options): ParseResult<I>;
  trace(input: I): Step<V>[];
  Renderer: ComponentType<{ view: V }>;
}

// `any` is deliberate: type erasure at the registry boundary (each module stays fully typed).
export type AnyAlgorithmModule = AlgorithmModule<any, any>;

export type VisualizerTrack = 'foundations' | 'intermediate' | 'advanced' | 'data-structures';

export interface VisualizerEntry {
  slug: string;
  name: string;
  nameTh: string;
  tags: string[];
  track: VisualizerTrack;
  lessonSlug: string | null;
  summaryTh: string;
  howItWorksTh: string;
  complexity: string;
  Illustration: ComponentType;
  load: () => Promise<{ default: AnyAlgorithmModule }>;
}

export const TRACK_LABELS: Record<VisualizerTrack, string> = {
  foundations: 'Foundations',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  'data-structures': 'Data Structures (CP::)',
};

export const TRACK_ORDER: VisualizerTrack[] = ['foundations', 'intermediate', 'advanced', 'data-structures'];
