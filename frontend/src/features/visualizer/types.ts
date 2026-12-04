import type { ComponentType } from 'react';

/** One value in the Variables panel. `null` draws as a dash; `Infinity` and the string '∞' draw as ∞. */
export type Scalar = string | number | boolean | null;

/**
 * What a step reports for one variable. Plain scalars and plain arrays stay valid; the object shapes
 * tell the Variables panel how to draw the value (build them with the helpers in `varShapes.ts`).
 */
export type VarValue =
  | Scalar
  /** Indexed cells. */
  | ReadonlyArray<Scalar>
  /** Indexed cells; `highlight` cells are tinted, `marks` are pointer labels (`{ lo: 0, hi: 5 }`) above their index. */
  | { kind: 'array'; items: ReadonlyArray<Scalar>; highlight?: ReadonlyArray<number>; marks?: Readonly<Record<string, number>> }
  /** Queue and deque list front first; a stack lists bottom first, so its top is the last item. */
  | { kind: 'queue' | 'stack' | 'deque'; items: ReadonlyArray<Scalar> }
  /** Cells holding "(a, b)", e.g. a priority queue of (d, u). */
  | { kind: 'pairs'; items: ReadonlyArray<readonly [Scalar, Scalar]> }
  /** A small grid; `highlight` lists [row, col] cells to tint. */
  | { kind: 'matrix'; rows: ReadonlyArray<ReadonlyArray<Scalar>>; highlight?: ReadonlyArray<readonly [number, number]> };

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
  /** Per-option variant of `code`; the viewer prefers it when present. Its line count may differ from `code`, as long as the trace looks its lines up in the variant it shows. */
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
  /** Unique across every registry wave file; it is the viewer's URL. */
  slug: string;
  name: string;
  nameTh: string;
  tags: string[];
  track: VisualizerTrack;
  /**
   * Position inside its track's catalog section, lowest first. Convention: module number × 100 +
   * lesson position in that module × 10 (+ 0-9 for several entries of one lesson), from the lesson's
   * CP-Author folder (`intermediate/06-shortest-paths`, first lesson → 610). Entries without one
   * follow, in registry order.
   */
  order?: number;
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
