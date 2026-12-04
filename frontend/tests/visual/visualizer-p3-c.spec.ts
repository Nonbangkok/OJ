import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';

/**
 * Phase 3, wave c (dp-search, strings, data-structures): the default example of each entry fills the canvas,
 * keeps its text between 11 and 28px, does not scroll the page sideways, and moves on Next but not on Last.
 * No screenshots. `P3_PROBE=1` only prints the measurements (a before/after tool), without asserting.
 */

test.use({ baseURL: process.env.P3_BASE_URL ?? 'http://127.0.0.1:3243', reducedMotion: 'no-preference' });

const PROBE = process.env.P3_PROBE === '1';

const SLUGS = [
  'fib-memo', 'min-cost-stones', 'lis-quadratic', 'coin-change', 'no-three-workdays', 'water-jug-bfs', 'meet-in-the-middle', 'max-subarray-dc',
  'monotonic-stack', 'monotonic-queue', 'sweep-line', 'kmp', 'z-function', 'rolling-hash', 'nearest-smaller', 'covered-length', 'meeting-rooms', 'sweep-offline-queries',
  'dynamic-array', 'shifting-elements', 'array-stack', 'ring-buffer', 'heap-operations',
];

/**
 * Entries allowed under 0.6 at a viewport, with the reason: the scale holds for the whole trace, whose tallest step
 * (a resize with two arrays) bounds it (1.33 at 1280x800 either stacked or side by side), so the one-array default step fills ~0.5.
 */
const THIN: Record<string, string> = {
  'dynamic-array@1280': 'sized for the two arrays of a resize',
  'array-stack@1280': 'sized for the two arrays of a resize',
};

const VIEWPORTS = [
  { width: 1440, height: 900, slugs: SLUGS },
  { width: 1280, height: 800, slugs: SLUGS },
  { width: 390, height: 844, slugs: ['coin-change', 'kmp', 'ring-buffer'] },
];

interface Measure {
  fillW: number;
  fillH: number;
  minText: number;
  maxText: number;
  sideScroll: boolean;
  nodes: number;
}

async function measure(page: Page): Promise<Measure> {
  return page.evaluate(() => {
    const region = document.querySelector('[role="region"][aria-label="Visualization"]') as HTMLElement;
    const layer = region.querySelector('[data-motion-layer]') as HTMLElement;
    const c = region.getBoundingClientRect();
    const cw = c.width - 2;
    const ch = c.height - 2;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, nodes = 0;
    let minText = Infinity, maxText = 0;
    for (const el of Array.from(layer.querySelectorAll<HTMLElement | SVGElement>('*'))) {
      const box = el.getBoundingClientRect();
      const isSvg = el instanceof SVGElement;
      const leaf = el.children.length === 0 || el.tagName.toLowerCase() === 'svg';
      const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
      if (leaf && box.width > 0 && box.height > 0) {
        // Skip what is scrolled out of the canvas.
        const cl = Math.max(box.left, c.left), cr = Math.min(box.right, c.right), ct = Math.max(box.top, c.top), cb = Math.min(box.bottom, c.bottom);
        if (cr > cl && cb > ct) { l = Math.min(l, cl); r = Math.max(r, cr); t = Math.min(t, ct); b = Math.max(b, cb); nodes += 1; }
      }
      if (ownText) {
        let px = parseFloat(getComputedStyle(el).fontSize);
        if (isSvg) {
          const svg = (el as SVGElement).ownerSVGElement;
          const vb = svg?.viewBox.baseVal;
          if (svg && vb && vb.width > 0) {
            const sb = svg.getBoundingClientRect();
            px *= Math.min(sb.width / vb.width, sb.height / vb.height);
          }
        }
        if (box.width > 0 && box.height > 0) { minText = Math.min(minText, px); maxText = Math.max(maxText, px); }
      }
    }
    return {
      fillW: nodes ? (r - l) / cw : 0,
      fillH: nodes ? (b - t) / ch : 0,
      minText: minText === Infinity ? 0 : minText,
      maxText,
      sideScroll: document.documentElement.scrollWidth > window.innerWidth,
      nodes,
    };
  });
}

for (const vp of VIEWPORTS) {
  test.describe(`fill and text at ${vp.width}x${vp.height}`, () => {
    for (const slug of vp.slugs) {
      test(slug, async ({ page }) => {
        await mockStudentApi(page);
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`/visualizer/${slug}`);
        await expect(page.getByText(/^Step 1\//)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const next = page.getByRole('button', { name: 'Next', exact: true });
        for (let i = 0; i < 3; i += 1) await next.click();
        await page.waitForTimeout(450);
        const m = await measure(page);
        const phone = vp.width < 768;
        const bound = phone ? m.fillW : Math.max(m.fillW, m.fillH);
        console.log(`P3C ${slug} ${vp.width}x${vp.height} fillW=${m.fillW.toFixed(2)} fillH=${m.fillH.toFixed(2)} text=${m.minText.toFixed(1)}-${m.maxText.toFixed(1)} side=${m.sideScroll}`);
        if (PROBE) return;
        expect(m.sideScroll).toBe(false);
        expect(m.minText).toBeGreaterThanOrEqual(10.95);
        expect(m.maxText).toBeLessThanOrEqual(28.5);
        if (!THIN[`${slug}@${vp.width}`]) expect(bound).toBeGreaterThanOrEqual(0.6);
      });
    }
  });
}

test.describe('step motion', () => {
  test.beforeEach(async ({ page }) => {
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
    test(`${slug}: moves on Next, not on Last`, async ({ page }) => {
      await mockStudentApi(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/visualizer/${slug}`);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await take(page);
      const next = page.getByRole('button', { name: 'Next', exact: true });
      let moved = 0;
      // The first steps can be a narration-only change; a keyed element moves within the first few.
      for (let i = 0; i < 8 && moved === 0; i += 1) {
        await next.click();
        moved = (await take(page)).length;
      }
      if (!PROBE) expect(moved).toBeGreaterThan(0);
      console.log(`P3C-MOTION ${slug} moved=${moved}`);
      await page.getByRole('button', { name: 'Last', exact: true }).click();
      expect(await take(page)).toEqual([]);
    });
  }
});
