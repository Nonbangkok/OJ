import fs from 'fs';
import path from 'path';
import { expect, type Page } from '@playwright/test';
import { commonShift, type MotionBox } from '../../src/features/visualizer/motion/motionLogic';

/**
 * One way to measure a visualizer's canvas, shared by the visualizer specs. Everything runs in the page against the
 * Viewer's DOM: the canvas is `[role=region][aria-label=Visualization]`, the drawing lives in its `[data-motion-layer]`.
 */

/** Every entry slug in the registry, read from the source (`slug: '...'` at the start of a line, not `lessonSlug:`). */
export function registrySlugs(): string[] {
  const dir = path.resolve(__dirname, '../../src/features/visualizer/registry');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .sort()
    .flatMap((f) => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^\s+slug: '([^']+)'/gm)].map((m) => m[1]));
}

export interface Viewport {
  width: number;
  height: number;
}

export const isPhone = (vp: Viewport) => vp.width < 768;

/** Opens an entry at its default example (step 1) with fonts loaded. Returns the step count. */
export async function openEntry(page: Page, slug: string, vp: Viewport): Promise<number> {
  await page.setViewportSize(vp);
  await page.goto(`/visualizer/${slug}`);
  const counter = page.getByText(/^Step 1\//);
  await expect(counter).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settle(page);
  return Number(/^Step 1\/(\d+)/.exec((await counter.textContent()) ?? '')?.[1] ?? 1);
}

/** Two animation frames: React has committed and the browser has laid the result out. */
export const settle = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

export interface Recorded {
  key: string | null;
  /** In the canvas or in the Variables panel. */
  canvas: boolean;
  /** The first keyframe's translate, in the element's own units (CSS px for HTML), or null. */
  translate: [number, number] | null;
}

/** Records every Element.animate call (call before the first goto); read and clear them with takeMotion. */
export async function recordMotion(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __vizMotion: unknown[] };
    w.__vizMotion = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function record(this: Element, frames, options) {
      const first = Array.isArray(frames) ? frames[0] : null;
      const m = /translate\((-?[\d.e-]+)px, (-?[\d.e-]+)px\)/.exec(String(first?.transform ?? ''));
      w.__vizMotion.push({
        key: this.getAttribute('data-motion-key'),
        canvas: this.closest('[aria-label="Visualization"]') !== null,
        translate: m ? [Number(m[1]), Number(m[2])] : null,
      });
      return animate.call(this, frames, options);
    };
  });
}

/** The animations recorded since the last call; then every running animation is finished, so the page is settled. */
export async function takeMotion(page: Page): Promise<Recorded[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __vizMotion: Recorded[] };
    const list = w.__vizMotion ?? [];
    w.__vizMotion = [];
    for (const a of document.getAnimations()) if (!(a instanceof CSSTransition)) a.finish();
    return list;
  });
}

/**
 * Translation shared by most of the canvas animations of one step (the same rule as the engine's commonShift):
 * a whole-drawing slide. Zero when none.
 */
export function animatedSlide(anims: Recorded[], keyed: number): number {
  const moves = anims.filter((a) => a.canvas && a.translate);
  const boxes = (shift: [number, number]) =>
    new Map(moves.map((a, i) => [String(i), { x: shift[0] * (a.translate?.[0] ?? 0), y: shift[1] * (a.translate?.[1] ?? 0), w: 1, h: 1, value: null } as MotionBox]));
  // Keys that did not move are part of the drawing too: they vote for "no shift".
  const still = Math.max(0, keyed - moves.length);
  const prev = boxes([0, 0]);
  const next = boxes([1, 1]);
  for (let i = 0; i < still; i += 1) {
    prev.set(`still${i}`, { x: 0, y: 0, w: 1, h: 1, value: null });
    next.set(`still${i}`, { x: 0, y: 0, w: 1, h: 1, value: null });
  }
  const s = commonShift(prev, next);
  return Math.hypot(s.dx, s.dy);
}

export interface Frame {
  /** Canvas content box (CSS px). */
  canvasW: number;
  canvasH: number;
  /** The drawing's extent over the canvas content box, per axis (clamped to the canvas). */
  fillW: number;
  fillH: number;
  minText: number;
  maxText: number;
  minTextSample: string;
  /** The page scrolls sideways. */
  sideScroll: boolean;
  /** How far the canvas, or a scrolling box inside it, overflows (px). */
  canvasOverflowX: number;
  canvasOverflowY: number;
  innerOverflow: number;
  /** Every fit the drawing uses: `data-fit-scale` of its svgs, `--viz-fit` set inline, and the canvas `--viz-scale`. */
  scaleSignature: string;
  keyed: number;
  /** Rendered text size range per role (data-viz-text on the text or around it); [999, 0] when the role is absent (Infinity does not survive page.evaluate). */
  roles: Record<'value' | 'label' | 'note', [number, number]>;
  /** Text with no role, and a sample of it. */
  unroled: number;
  unroledSample: string;
  /** Svg text inside a role that sets its own font-size attribute (it escapes, or is silently replaced by, the role's size). */
  fontAttr: number;
}

/** Measures the settled canvas: fill, text sizes, overflow and the scales in use. */
export async function measureFrame(page: Page): Promise<Frame> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[role="region"][aria-label="Visualization"]') as HTMLElement;
    const layer = canvas.querySelector('[data-motion-layer]') as HTMLElement;
    const cs = getComputedStyle(canvas);
    const px = (v: string) => parseFloat(v) || 0;
    const c = canvas.getBoundingClientRect();
    const left = c.left + px(cs.borderLeftWidth) + px(cs.paddingLeft);
    const top = c.top + px(cs.borderTopWidth) + px(cs.paddingTop);
    const cw = canvas.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight);
    const ch = canvas.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom);
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    // The drawing's extent: svgs, keyed things, table cells and list items, and the tight box of text (a block
    // wrapper spans the canvas whatever it holds). What is scrolled out of the canvas is clamped to it.
    const grow = (box: DOMRect) => {
      if (box.width <= 0 || box.height <= 0) return;
      const bl = Math.max(box.left, left), br = Math.min(box.right, left + cw), bt = Math.max(box.top, top), bb = Math.min(box.bottom, top + ch);
      if (br <= bl || bb <= bt) return;
      l = Math.min(l, bl); r = Math.max(r, br); t = Math.min(t, bt); b = Math.max(b, bb);
    };
    let minText = Infinity, maxText = 0, minTextSample = '';
    const roles: Record<string, [number, number]> = { value: [999, 0], label: [999, 0], note: [999, 0] };
    let unroled = 0, unroledSample = '', fontAttr = 0;
    let innerOverflow = 0;
    for (const el of Array.from(layer.querySelectorAll('*'))) {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) continue;
      const tag = el.tagName.toLowerCase();
      const box = el.getBoundingClientRect();
      if (/(auto|scroll)/.test(st.overflowX)) innerOverflow = Math.max(innerOverflow, el.scrollWidth - el.clientWidth);
      if (/(auto|scroll)/.test(st.overflowY)) innerOverflow = Math.max(innerOverflow, el.scrollHeight - el.clientHeight);
      const svgText = el instanceof SVGTextElement;
      const textNodes = Array.from(el.childNodes).filter((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
      if (tag === 'svg' || el.hasAttribute('data-motion-key') || ['td', 'th', 'li'].includes(tag)) grow(box);
      for (const n of textNodes) {
        const range = document.createRange();
        range.selectNodeContents(n);
        grow(range.getBoundingClientRect());
      }
      if (tag === 'tspan' || box.width <= 1 || box.height <= 1) continue;
      if (!(svgText ? (el.textContent ?? '').trim() !== '' : textNodes.length > 0)) continue;
      let size = parseFloat(st.fontSize);
      if (svgText) {
        const m = (el as SVGGraphicsElement).getScreenCTM();
        size *= m ? Math.hypot(m.a, m.b) : 1;
      }
      const roleEl = el.closest('[data-viz-text]');
      const role = roleEl?.getAttribute('data-viz-text') ?? '';
      if (roles[role]) {
        roles[role][0] = Math.min(roles[role][0], size);
        roles[role][1] = Math.max(roles[role][1], size);
      } else {
        unroled += 1;
        if (!unroledSample) unroledSample = (el.textContent ?? '').trim().slice(0, 24);
      }
      if (svgText && roleEl && el.hasAttribute('font-size')) fontAttr += 1;
      if (size < minText) {
        minText = size;
        minTextSample = (el.textContent ?? '').trim().slice(0, 24);
      }
      maxText = Math.max(maxText, size);
    }
    const fits = Array.from(layer.querySelectorAll('svg[data-fit-scale]')).map((s) => s.getAttribute('data-fit-scale'));
    // Only elements that set --viz-fit (a calc() reading it also matches the selector).
    const vizFit = Array.from(layer.querySelectorAll<HTMLElement>('[style*="--viz-fit"]'))
      .map((e) => e.style.getPropertyValue('--viz-fit').trim())
      .filter((v) => v !== '');
    return {
      canvasW: Math.round(cw),
      canvasH: Math.round(ch),
      fillW: Number.isFinite(l) ? (r - l) / cw : 0,
      fillH: Number.isFinite(t) ? (b - t) / ch : 0,
      minText: Number.isFinite(minText) ? minText : 0,
      maxText,
      minTextSample,
      sideScroll: document.documentElement.scrollWidth > window.innerWidth,
      canvasOverflowX: canvas.scrollWidth - canvas.clientWidth,
      canvasOverflowY: canvas.scrollHeight - canvas.clientHeight,
      innerOverflow,
      scaleSignature: JSON.stringify([fits, vizFit, canvas.style.getPropertyValue('--viz-scale')]),
      keyed: layer.querySelectorAll('[data-motion-key]').length,
      roles: roles as Frame['roles'],
      unroled,
      unroledSample,
      fontAttr,
    };
  });
}

/**
 * The box of every keyed element of the drawing, by its scoped key (as the motion engine keys it), relative to the
 * motion layer in scroll-content coordinates: scrolling a box inside the drawing is not a move.
 */
export async function keyedBoxes(page: Page): Promise<Map<string, MotionBox>> {
  const list = await page.evaluate(() => {
    const layer = document.querySelector('[role="region"][aria-label="Visualization"] [data-motion-layer]') as HTMLElement;
    const o = layer.getBoundingClientRect();
    const out: [string, number, number, number, number][] = [];
    for (const el of Array.from(layer.querySelectorAll('[data-motion-key]'))) {
      let key = el.getAttribute('data-motion-key') ?? '';
      let sx = 0, sy = 0;
      for (let p = el.parentElement; p; p = p.parentElement) {
        sx += p.scrollLeft || 0;
        sy += p.scrollTop || 0;
        if (p === layer) break;
        const scope = p.getAttribute('data-motion-scope');
        if (scope !== null) key = `${scope}/${key}`;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      out.push([key, r.left - o.left + sx, r.top - o.top + sy, r.width, r.height]);
    }
    return out;
  });
  return new Map(list.map(([k, x, y, w, h]) => [k, { x, y, w, h, value: null }]));
}

/** How far the drawing as a whole moved between two settled steps: the translation most keyed elements share. */
export function layoutSlide(prev: Map<string, MotionBox>, next: Map<string, MotionBox>): { dx: number; dy: number; size: number } {
  const s = commonShift(prev, next);
  return { ...s, size: Math.hypot(s.dx, s.dy) };
}
