import { appendFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';

/**
 * Phase 3, wave b: the eight intermediate entries (greedy, divide and conquer, state-space search, DP basics)
 * plus the five MVP entries that use shared renderers (check only). At the default example each drawing must
 * fill the canvas (>= 60% of the binding axis), keep its text between 11px and 28px, never scroll the page
 * sideways, and move on Next but not on Last.
 */
const INTERMEDIATE = [
  'greedy', 'greedy-deadline-jobs', 'greedy-refuel', 'greedy-potions', 'greedy-fractional-knapsack',
  'divide-and-conquer', 'state-space-search', 'dp-basics',
];
const MVP = ['binary-search', 'bfs-grid', 'knapsack', 'dijkstra', 'binary-heap'];
const ALL = [...INTERMEDIATE, ...MVP];
/** Entries checked on a phone as well. */
const PHONE = ['greedy', 'dp-basics'];

/** Entries whose drawing is naturally a thin strip or bounded by its data; they must still stay readable. */
const FILL_EXEMPT: Record<string, string> = {};

interface Measure {
  fillW: number;
  fillH: number;
  minText: number;
  maxText: number;
  sideScroll: boolean;
}

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const region = document.querySelector('[role="region"][aria-label="Visualization"]') as HTMLElement;
    const box = region.getBoundingClientRect();
    const cs = getComputedStyle(region);
    const px = (v: string) => parseFloat(v) || 0;
    const cw = box.width - px(cs.paddingLeft) - px(cs.paddingRight);
    const ch = box.height - px(cs.paddingTop) - px(cs.paddingBottom);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const layer = region.querySelector('[data-motion-layer]') ?? region;
    // Leaves only: the drawing's own wrappers (a root div, an svg) can span the whole canvas without the drawing doing so.
    layer.querySelectorAll('*').forEach((el) => {
      if (el.childElementCount > 0 && !(el instanceof HTMLElement && el.childNodes.length > el.childElementCount && el.childElementCount === 0)) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
    });
    let minText = Infinity, maxText = 0;
    const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!(n.textContent ?? '').trim()) continue;
      const el = n.parentElement as Element;
      let size = parseFloat(getComputedStyle(el).fontSize);
      const svg = el.closest('svg');
      if (svg && el instanceof SVGGraphicsElement) {
        const m = el.getScreenCTM();
        if (m) size *= Math.hypot(m.a, m.b);
      }
      minText = Math.min(minText, size);
      maxText = Math.max(maxText, size);
    }
    return {
      fillW: (x1 - x0) / cw,
      fillH: (y1 - y0) / ch,
      minText,
      maxText,
      sideScroll: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

const open = async (page: Page, slug: string) => {
  await page.goto(`/visualizer/${slug}`);
  await expect(page.getByText(/^Step 1\//)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText(/^Step 4\//)).toBeVisible();
};

test.describe('visualizer p3 wave b: fill and text', () => {
  test.skip(({ isMobile }) => isMobile, 'viewports are set by the tests');
  test.beforeEach(async ({ page }) => mockStudentApi(page));

  const sizes: [number, number, string[]][] = [[1440, 900, ALL], [1280, 800, ALL], [390, 844, PHONE]];
  for (const [width, height, slugs] of sizes) {
    for (const slug of slugs) {
      test(`${slug} at ${width}x${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, slug);
        const m = await measure(page);
        if (process.env.P3B_OUT) appendFileSync(process.env.P3B_OUT, `${JSON.stringify({ slug, width, height, ...m })}\n`);
        expect(m.sideScroll).toBe(false);
        expect(m.minText).toBeGreaterThanOrEqual(10.95);
        expect(m.maxText).toBeLessThanOrEqual(28.05);
        if (!FILL_EXEMPT[slug]) {
          const binding = width < 768 ? m.fillW : Math.max(m.fillW, m.fillH);
          expect(binding).toBeGreaterThanOrEqual(0.6);
        }
      });
    }
  }
});

test.describe('visualizer p3 wave b: step motion', () => {
  test.skip(({ isMobile }) => isMobile, 'one viewport is enough');
  test.use({ reducedMotion: 'no-preference' });

  test.beforeEach(async ({ page }) => {
    await mockStudentApi(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __motion: string[] };
      w.__motion = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function record(this: Element, frames, options) {
        w.__motion.push(this.getAttribute('data-motion-key') ?? '');
        return animate.call(this, frames, options);
      };
    });
  });

  const take = (page: Page) =>
    page.evaluate(() => {
      const w = window as unknown as { __motion: string[] };
      const list = w.__motion;
      w.__motion = [];
      return list;
    });

  for (const slug of INTERMEDIATE) {
    test(`${slug}: no MotionLayer warning at any step`, async ({ page }) => {
      const warnings: string[] = [];
      page.on('console', (m) => { if (m.text().includes('MotionLayer')) warnings.push(m.text()); });
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const total = Number(/^Step 1\/(\d+)/.exec((await page.getByText(/^Step 1\//).textContent()) ?? '')?.[1]);
      for (let i = 1; i < total; i += 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByText(new RegExp(`^Step ${total}/`))).toBeVisible();
      expect(warnings).toEqual([]);
    });
  }

  // The MVP entries are covered by the engine's own motion tests; here the wave's eight.
  for (const slug of INTERMEDIATE) {
    test(`${slug} moves on Next, not on Last`, async ({ page }) => {
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await take(page);
      const keys: string[] = [];
      // A step may change only text or only the highlight: look over the first steps for any motion.
      for (let i = 0; i < 12 && keys.length === 0; i += 1) {
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        keys.push(...(await take(page)));
      }
      expect(keys.length).toBeGreaterThan(0);
      expect(keys.every((k) => k !== '')).toBe(true);
      await page.getByRole('button', { name: 'Last', exact: true }).click();
      expect(await take(page)).toEqual([]);
    });
  }
});
