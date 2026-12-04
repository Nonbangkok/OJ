import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';

/**
 * Phase 3, wave a (foundations, foundations-b): every entry fills the canvas at the default example,
 * keeps its text between 11 and 28px, never scrolls the page sideways, and moves on Next but not on Last.
 * Geometry only; no screenshots.
 */

const SLUGS = [
  'two-pointers', 'two-pointers-distance', 'sliding-window-fixed', 'sliding-window-flexible', 'binary-search-answer',
  'sort-adjacent-clash', 'two-pointers-merge', 'sliding-window-distinct', 'sort-unique-lower-bound',
  'recursion', 'binary-exponentiation', 'bitmask-subsets', 'set-map-pq', 'submask-enumeration', 'permutations', 'xor-trick',
];

/** Entries whose drawing is a thin strip or has a different binding axis, with the reason. */
const MIN_FILL = 0.6;

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
];

interface Probe {
  fillW: number;
  fillH: number;
  minText: number;
  maxText: number;
  sideScroll: boolean;
}

async function probe(page: Page): Promise<Probe> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[aria-label="Visualization"]') as HTMLElement;
    const cs = getComputedStyle(canvas);
    const cb = canvas.getBoundingClientRect();
    const cw = cb.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ch = cb.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const layer = canvas.querySelector('[data-motion-layer]') ?? canvas;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    let minText = Infinity, maxText = 0;
    for (const el of Array.from(layer.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      // Leaves and svg viewports only (a block container spans the canvas whatever it holds); what scrolls out of the canvas is clamped to it.
      if ((el.childElementCount === 0 || el.tagName.toLowerCase() === 'svg') && r.width > 0 && r.height > 0) {
        x0 = Math.min(x0, Math.max(r.left, cb.left)); y0 = Math.min(y0, Math.max(r.top, cb.top));
        x1 = Math.max(x1, Math.min(r.right, cb.right)); y1 = Math.max(y1, Math.min(r.bottom, cb.bottom));
      }
      const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
      if (!own) continue;
      let size = parseFloat(getComputedStyle(el).fontSize);
      if (el instanceof SVGElement && 'getScreenCTM' in el) {
        const m = (el as SVGGraphicsElement).getScreenCTM();
        if (m) size *= m.a;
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

test.describe('p3 wave a: fill, text, side scroll', () => {
  test.skip(({ isMobile }) => isMobile, 'the viewports are set per test');
  test.beforeEach(async ({ page }) => {
    await mockStudentApi(page);
  });

  for (const vp of VIEWPORTS) {
    for (const slug of SLUGS) {
      test(`${slug} at ${vp.width}x${vp.height}`, async ({ page }) => {
        await page.setViewportSize(vp);
        await page.goto(`/visualizer/${slug}`);
        await expect(page.getByText(/^Step 1\//)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
        const p = await probe(page);
        console.log(`PROBE ${slug} ${vp.width}x${vp.height} fillW=${p.fillW.toFixed(2)} fillH=${p.fillH.toFixed(2)} text=${p.minText.toFixed(1)}-${p.maxText.toFixed(1)}`);
        expect(Math.max(p.fillW, p.fillH)).toBeGreaterThanOrEqual(MIN_FILL);
        expect(p.minText).toBeGreaterThanOrEqual(10.95);
        expect(p.maxText).toBeLessThanOrEqual(28.05);
        expect(p.sideScroll).toBe(false);
      });
    }
  }

  for (const slug of ['two-pointers-merge', 'recursion', 'bitmask-subsets']) {
    test(`${slug} at 390x844`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const p = await probe(page);
      console.log(`PROBE ${slug} 390x844 fillW=${p.fillW.toFixed(2)} fillH=${p.fillH.toFixed(2)} text=${p.minText.toFixed(1)}-${p.maxText.toFixed(1)}`);
      expect(p.fillW).toBeGreaterThanOrEqual(MIN_FILL);
      expect(p.minText).toBeGreaterThanOrEqual(10.95);
      expect(p.sideScroll).toBe(false);
    });
  }
});

test.describe('p3 wave a: step motion', () => {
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
      let moved = 0;
      for (let i = 0; i < 6; i += 1) {
        await take(page);
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        moved += (await take(page)).length;
      }
      expect(moved).toBeGreaterThan(0);
      await page.getByRole('button', { name: 'Last', exact: true }).click();
      expect(await take(page)).toEqual([]);
    });
  }
});

test.describe('p3 wave a: motion key rules', () => {
  test.skip(({ isMobile }) => isMobile, 'one viewport is enough');
  test.beforeEach(async ({ page }) => {
    await mockStudentApi(page);
  });

  for (const slug of SLUGS) {
    test(`${slug} breaks none of the motion key rules on any step`, async ({ page }) => {
      const warnings: string[] = [];
      page.on('console', (m) => {
        if (m.text().includes('MotionLayer:')) warnings.push(m.text());
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      const next = page.getByRole('button', { name: 'Next', exact: true });
      for (let i = 0; i < 80 && (await next.isEnabled()); i += 1) await next.click();
      expect(warnings).toEqual([]);
    });
  }
});
