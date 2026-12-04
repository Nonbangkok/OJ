import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';

/**
 * Phase 3, wave d (graphs, advanced, advanced-trees): at the default example each drawing fills the canvas, its
 * text stays readable, the page never scrolls sideways, and a step moves things on Next but not on Last.
 * Set P3D_LOG=1 to print the measurements (and P3D_NOASSERT=1 to skip the fill / text checks, for a "before" run).
 */

const SLUGS = [
  'lca-binary-lifting',
  'tree-dfs',
  'floyd-warshall',
  'bellman-ford',
  'graph-dfs-stack',
  'graph-dfs',
  'graph-bfs',
  'graph-bipartite',
  'zero-one-bfs',
  'state-graph-dijkstra',
  'tree-diameter',
  'tree-dp-guards',
  'kruskal-dsu',
  'prim',
  'prim-dense',
  'matrix-exponentiation',
  'fenwick-tree',
  'segment-tree',
  'lazy-propagation',
  'fenwick-range-add',
  'fenwick-median',
  'segment-tree-bottom-up',
];

/** Entries (at a viewport) that stay a little under the fill goal, with the reason. */
const FILL_EXEMPT: Record<string, string> = {
  // A 3-node table already grows to the 2.25x cap (its 28px text too) in a 520 x 514 canvas: 0.58 wide, 0.59 tall.
  'floyd-warshall 1440x900': 'growth cap',
};

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
];
const PHONE = { width: 390, height: 844 };
const PHONE_SLUGS = ['graph-bfs', 'kruskal-dsu', 'fenwick-tree'];

interface Measure {
  fillW: number;
  fillH: number;
  minText: number;
  maxText: number;
  sideScroll: boolean;
}

async function open(page: Page, slug: string, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto(`/visualizer/${slug}`);
  await expect(page.getByText(/^Step 1\//)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.waitForTimeout(450);
}

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[aria-label="Visualization"]') as HTMLElement;
    const cs = getComputedStyle(canvas);
    const px = (v: string) => parseFloat(v) || 0;
    const cr = canvas.getBoundingClientRect();
    const cw = cr.width - px(cs.borderLeftWidth) - px(cs.borderRightWidth) - px(cs.paddingLeft) - px(cs.paddingRight);
    const ch = cr.height - px(cs.borderTopWidth) - px(cs.borderBottomWidth) - px(cs.paddingTop) - px(cs.paddingBottom);
    const layer = canvas.querySelector('[data-motion-layer]') as HTMLElement;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    const texts: number[] = [];
    const grow = (box: { left: number; top: number; right: number; bottom: number; width: number; height: number }) => {
      if (box.width <= 0 || box.height <= 0) return;
      l = Math.min(l, box.left); t = Math.min(t, box.top); r = Math.max(r, box.right); b = Math.max(b, box.bottom);
    };
    for (const el of Array.from(layer.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect();
      const isSvgText = el instanceof SVGTextElement;
      const textNodes = Array.from(el.childNodes).filter((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
      // The drawing's extent: svgs, keyed things, cells, and the tight box of text (block wrappers span the canvas and say nothing).
      if (el.tagName.toLowerCase() === 'svg' || el.hasAttribute('data-motion-key') || ['td', 'th', 'li'].includes(el.tagName.toLowerCase())) grow(box);
      for (const n of textNodes) {
        const range = document.createRange();
        range.selectNodeContents(n);
        grow(range.getBoundingClientRect());
      }
      if (!(isSvgText ? (el.textContent ?? '').trim() !== '' : textNodes.length > 0) || box.width === 0) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      const scale = isSvgText ? (el as SVGTextElement).getScreenCTM()?.a ?? 1 : 1;
      texts.push(fs * scale);
    }
    return {
      fillW: Math.min(1, (r - l) / cw),
      fillH: Math.min(1, (b - t) / ch),
      minText: Math.min(...texts),
      maxText: Math.max(...texts),
      sideScroll: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
}

const check = (label: string, slug: string, m: Measure) => {
  if (process.env.P3D_LOG) {
    console.log(`P3D ${label} ${slug} fillW=${m.fillW.toFixed(2)} fillH=${m.fillH.toFixed(2)} text=${m.minText.toFixed(1)}-${m.maxText.toFixed(1)} side=${m.sideScroll}`);
  }
  if (process.env.P3D_NOASSERT) return;
  expect(m.sideScroll, `${slug} ${label}: page scrolls sideways`).toBe(false);
  expect(m.minText, `${slug} ${label}: smallest text`).toBeGreaterThanOrEqual(10.9);
  expect(m.maxText, `${slug} ${label}: largest text`).toBeLessThanOrEqual(28.1);
  if (!(`${slug} ${label}` in FILL_EXEMPT)) expect(Math.max(m.fillW, m.fillH), `${slug} ${label}: fill`).toBeGreaterThanOrEqual(0.6);
};

test.describe('wave d: fill, text and motion', () => {
  test.skip(({ isMobile }) => isMobile, 'sizes are set per test');
  test.beforeEach(async ({ page }) => {
    await mockStudentApi(page);
  });

  for (const slug of SLUGS) {
    for (const size of VIEWPORTS) {
      test(`${slug} fills the canvas at ${size.width}x${size.height}`, async ({ page }) => {
        await open(page, slug, size);
        check(`${size.width}x${size.height}`, slug, await measure(page));
      });
    }
  }

  for (const slug of PHONE_SLUGS) {
    test(`${slug} fits a phone`, async ({ page }) => {
      await open(page, slug, PHONE);
      check('390x844', slug, await measure(page));
    });
  }
});

test.describe('wave d: kruskal edge list', () => {
  test.skip(({ isMobile }) => isMobile, 'sizes are set per test');
  for (const size of VIEWPORTS) {
    test(`shows every edge without an inner scroll at ${size.width}x${size.height}`, async ({ page }) => {
      await mockStudentApi(page);
      await open(page, 'kruskal-dsu', size);
      const list = page.getByRole('list', { name: 'Edges sorted by weight' });
      expect(await list.locator('li').count()).toBe(7);
      expect(await list.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    });
  }
});

test.describe('wave d: step motion', () => {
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

  for (const slug of SLUGS) {
    test(`${slug} moves on Next, not on Last`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const next = page.getByRole('button', { name: 'Next', exact: true });
      await take(page);
      const canvas = page.getByRole('region', { name: 'Visualization' });
      // Each of the first Nexts that changes the drawing must animate something; one that changes nothing may not.
      let animatedSteps = 0;
      for (let i = 0; i < 5; i++) {
        const before = await canvas.innerHTML();
        await next.click();
        const moved = (await take(page)).length;
        const changed = (await canvas.innerHTML()) !== before;
        if (changed) expect(moved, `${slug}: Next ${i + 1} changed the drawing but nothing animated`).toBeGreaterThan(0);
        if (moved > 0) animatedSteps++;
      }
      expect(animatedSteps).toBeGreaterThan(0);
      await page.getByRole('button', { name: 'Last', exact: true }).click();
      expect(await take(page)).toEqual([]);
    });
  }
});
