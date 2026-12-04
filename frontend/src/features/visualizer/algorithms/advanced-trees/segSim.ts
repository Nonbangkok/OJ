import type { Step } from '../../types';
import { arrayVar, stackVar } from '../../varShapes';
import { segShape, type SegShapeNode } from '../../renderers/advanced-trees/segmentShape';
import type { SegState, SegView } from '../../renderers/advanced-trees/SegmentTreeRenderer';

export interface SegSimOptions {
  n: number;
  /** The name of the value array in the code ("t", or "mn"). */
  valueName: string;
  /** The name of the tag array ("lz"), when the tree has one. */
  lazyName?: string;
  /** No recursion: leave the call stack out of the Variables panel. */
  iterative?: boolean;
  /** The real array to draw under the leaves, when the code does not keep it. */
  actual?: () => number[];
}

export interface SnapOptions {
  active?: number | null;
  range?: [number, number] | null;
  pushed?: SegView['pushed'];
  label: string;
  result?: number | null;
  /** Extra view fields (zeroBased, info, rangeText). */
  extra?: Partial<Pick<SegView, 'zeroBased' | 'info' | 'rangeText'>>;
}

/**
 * Bookkeeping shared by the segment tree and lazy propagation traces: the value / tag arrays as the code holds
 * them (index 0 unused, 0 until written), a state per node, the call stack, and the step list.
 */
export class SegSim {
  readonly n: number;
  readonly shape: SegShapeNode[];
  readonly maxV: number;
  readonly value: number[];
  readonly lazy: number[];
  readonly built: boolean[];
  readonly state: SegState[];
  readonly stack: string[] = [];
  readonly steps: Step<SegView>[] = [];

  constructor(private readonly opts: SegSimOptions) {
    this.n = opts.n;
    this.shape = segShape(opts.n);
    this.maxV = Math.max(...this.shape.map((nd) => nd.v));
    this.value = Array<number>(this.maxV + 1).fill(0);
    this.lazy = Array<number>(this.maxV + 1).fill(0);
    this.built = Array<boolean>(this.maxV + 1).fill(false);
    this.state = Array<SegState>(this.maxV + 1).fill('blank');
  }

  /** Every built node back to idle, as at the start of an operation. */
  resetStates(): void {
    for (const { v } of this.shape) this.state[v] = this.built[v] ? 'idle' : 'blank';
  }

  snap(o: SnapOptions): SegView {
    return {
      n: this.n,
      nodes: this.shape.map((nd) => ({
        ...nd,
        value: this.built[nd.v] ? this.value[nd.v] : null,
        lazy: this.opts.lazyName ? this.lazy[nd.v] : null,
        state: this.state[nd.v],
      })),
      showLazy: this.opts.lazyName !== undefined,
      active: o.active ?? null,
      range: o.range ?? null,
      pushed: o.pushed ?? null,
      actual: this.opts.actual ? this.opts.actual() : null,
      label: o.label,
      result: o.result ?? null,
    };
  }

  emit(line: number[], narration: string, extra: Step<SegView>['vars'], o: SnapOptions): void {
    const at = o.active ?? undefined;
    const pointed = at === undefined ? {} : { highlight: [at], marks: { v: at } };
    const vars: Record<string, Step<SegView>['vars'][string]> = {
      ...extra,
      [this.opts.valueName]: arrayVar(this.value, pointed),
    };
    if (this.opts.lazyName) vars[this.opts.lazyName] = arrayVar(this.lazy, pointed);
    if (!this.opts.iterative) vars['call stack'] = stackVar(this.stack);
    this.steps.push({ line, narration, vars, view: { ...this.snap(o), ...o.extra } });
  }
}
