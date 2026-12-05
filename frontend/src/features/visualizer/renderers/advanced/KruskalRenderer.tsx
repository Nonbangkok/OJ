import type { CSSProperties } from 'react';
import { CanvasSizeContext, canvasScale, useCanvasSize, vizFont, type CanvasSize } from '../../motion';
import GraphRenderer, { type GraphView } from '../GraphRenderer';
import DsuForest, { FOREST_FIT, FOREST_H, FOREST_W, forestHeight, type DsuForestView } from './DsuForest';
import styles from './KruskalRenderer.module.css';

export type SortedEdgeState = 'pending' | 'current' | 'accepted' | 'rejected';

export interface KruskalView {
  graph: GraphView;
  /** The edges in the order sort(edges) leaves them. */
  sorted: { id: number; u: number; v: number; w: number; state: SortedEdgeState }[];
  forest: DsuForestView;
}

const STATE_WORD: Record<SortedEdgeState, string> = {
  pending: 'waiting',
  current: 'now',
  accepted: 'take',
  rejected: 'skip',
};

/** The three parts share the canvas by sizes computed here, so each part's own fit sees its box and not the whole canvas. */
const PAD = 2;
const GAP = 4;
const SIDE_GAP = 8;
/** From this canvas width on the forest and the edge list sit beside the graph instead of under it. */
export const SIDE_MIN_WIDTH = 760;
/** GraphRenderer at its text floor (11px labels: 0.79 x 380) plus its own padding: a shorter box would clip it. */
const GRAPH_FLOOR_H = 323;
/** The graph's width at scale 1, plus what does not scale (GraphRenderer's drawing units and padding). */
const GRAPH_W = 400;
const GRAPH_H = 380;
const GRAPH_INSET = 24;
const GRAPH_PAD_X = 16;
const GRAPH_MIN = 11 / 14;
const GRAPH_MAX = 2;
/** DsuForest's own side padding. */
const FOREST_PAD_X = 16;
/**
 * An edge chip ("1-3 w 1 now", a 12px label at every canvas size, line-height 1.3, a border up to 3px) is about this
 * wide and tall at the widest; the list is sized from them so it never scrolls.
 */
const CHIP_W = 104;
const CHIP_H = 22;
const CHIP_GAP = 4;
const LIST_PAD_X = 16;
const CHIP_FONT = vizFont(12);

/** Height of the sorted edge list holding `edges` chips in a box `width` wide: every chip visible. */
export function listHeight(edges: number, width: number): number {
  const perRow = Math.max(1, Math.floor((width - LIST_PAD_X + CHIP_GAP) / (CHIP_W + CHIP_GAP)));
  const rows = Math.max(1, Math.ceil(edges / perRow));
  return rows * CHIP_H + (rows - 1) * CHIP_GAP;
}

export interface Box {
  width: number;
  height: number;
}

export interface KruskalLayout {
  /** free: the drawing's natural flow (a phone, whose canvas height follows it, or a renderer test); stack: graph, forest and list in a column; side: the graph left, forest over list right. */
  mode: 'free' | 'stack' | 'side';
  graph: Box;
  forest: Box;
  list: Box;
}

const clamp = (lo: number, v: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Boxes of the three parts for a canvas; all zero (natural flow) while the canvas is unmeasured or on a phone.
 * `forestViewH` is the forest's viewBox height (DsuForest's forestHeight). The forest is drawn at the graph's scale
 * at most, so its ids are never larger than the graph's: the room it does not take goes to the graph.
 */
export function kruskalLayout(canvas: CanvasSize, edges = 0, forestViewH = FOREST_H): KruskalLayout {
  const none: Box = { width: 0, height: 0 };
  if (!(canvas.width > 0) || !(canvas.height > 0) || canvas.phone) return { mode: 'free', graph: none, forest: none, list: none };
  const avail = canvas.height - 2 * PAD;
  // The forest's box at a scale, never under its readable floor (below it the box scrolls).
  const forestBox = (s: number): number => Math.ceil(forestViewH * Math.max(s, FOREST_FIT.min));
  if (canvas.width < SIDE_MIN_WIDTH) {
    const listH = listHeight(edges, canvas.width);
    // Graph and forest share what the list leaves at one scale, at most the scale the canvas width allows the graph.
    const byWidth = Math.min((canvas.width - GRAPH_PAD_X) / GRAPH_W, (canvas.width - FOREST_PAD_X) / FOREST_W);
    const shared = clamp(GRAPH_MIN, (avail - listH - 2 * GAP - GRAPH_INSET) / (GRAPH_H + forestViewH), Math.max(GRAPH_MIN, byWidth));
    // A tight canvas: the forest gives way (down to its floor) before the graph goes under its readable height.
    const forestH = Math.min(forestBox(shared), Math.max(forestBox(FOREST_FIT.min), avail - listH - 2 * GAP - GRAPH_FLOOR_H));
    const graphH = Math.max(GRAPH_FLOOR_H, avail - forestH - listH - 2 * GAP);
    return {
      mode: 'stack',
      graph: { width: canvas.width, height: graphH },
      forest: { width: canvas.width, height: forestH },
      list: { width: canvas.width, height: listH },
    };
  }
  const wanted = clamp(GRAPH_MIN, (avail - GRAPH_INSET) / GRAPH_H, GRAPH_MAX);
  const graphW = Math.min(Math.round(GRAPH_W * wanted + GRAPH_PAD_X), Math.round(canvas.width * 0.55));
  const restW = canvas.width - graphW - SIDE_GAP;
  const listH = listHeight(edges, restW);
  const forestScale = Math.min(wanted, (restW - FOREST_PAD_X) / FOREST_W, (avail - listH - GAP) / forestViewH);
  return {
    mode: 'side',
    graph: { width: graphW, height: Math.max(avail, GRAPH_FLOOR_H) },
    forest: { width: restW, height: forestBox(forestScale) },
    list: { width: restW, height: listH },
  };
}

const asCanvas = (box: Box): CanvasSize => ({ ...box, phone: false, scale: canvasScale(box.width, box.height, false) });

/**
 * The graph (GraphRenderer, accepted edges green, the edge being tested purple), the DSU forest and
 * the sorted edge list. A skipped edge carries its state in the list: dashed, struck through, "skip".
 * Each part draws itself to the box kruskalLayout gives it (a nested CanvasSizeContext), so the graph never
 * needs a minimum height of its own. Motion: forest nodes slide as unions and compressions re-shape the trees,
 * graph nodes pulse, a chip pulses when its edge is decided; each part is its own key scope.
 */
export default function KruskalRenderer({ view }: { view: KruskalView }) {
  const canvas = useCanvasSize();
  const layout = kruskalLayout(canvas, view.sorted.length, forestHeight(view.forest.parent, view.forest.depth));
  const free = layout.mode === 'free';
  const box = (b: Box): CSSProperties => (free ? {} : { width: b.width, height: b.height });
  return (
    <div className={`${styles.root} ${styles[layout.mode]}`}>
      <div className={styles.graphBox} data-motion-scope="graph" style={box(layout.graph)}>
        <CanvasSizeContext value={free ? canvas : asCanvas(layout.graph)}>
          <GraphRenderer view={view.graph} />
        </CanvasSizeContext>
      </div>
      <div className={styles.rest} style={free ? {} : { width: layout.forest.width }}>
        <div className={styles.forestSlot} data-motion-scope="forest" style={box(layout.forest)}>
          <CanvasSizeContext value={free ? canvas : asCanvas(layout.forest)}>
            <DsuForest view={view.forest} />
          </CanvasSizeContext>
        </div>
        {/* The chips are labels at 12px on every canvas (their size is part of listHeight's estimate). */}
        <ol className={styles.list} aria-label="Edges sorted by weight" data-motion-scope="list" style={{ ...box(layout.list), '--viz-fit-text': 1 } as CSSProperties}>
          {view.sorted.map((e) => (
            <li
              key={e.id}
              className={`${styles.chip} ${styles[`chip_${e.state}`]}`}
              data-testid="sorted-edge"
              data-state={e.state}
              data-id={e.id}
              data-motion-key={`edge-${e.id}`}
              data-motion-value={e.state}
              data-viz-text="label"
              style={CHIP_FONT}
            >
              <span className={styles.ends}>{e.u}-{e.v}</span>
              <span className={styles.w}>w {e.w}</span>
              <span className={styles.word}>{STATE_WORD[e.state]}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
