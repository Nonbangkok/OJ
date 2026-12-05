import { expect, test, type Page } from '@playwright/test';
import { json, mockStudentApi, waitForStableUi } from './fixtures';

/**
 * Algorithm Visualizer: the catalog and one mid-run viewer (Dijkstra), desktop and mobile, plus dark catalog.
 * The desktop project (1280 wide) shows the viewer's medium layout; the wide two-column layout is shot at
 * 1600 x 900 (Dijkstra, light) and 1440 x 900 (BFS, dark), desktop only.
 */

const settle = async (page: Page) => {
  await waitForStableUi(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
};

const shot = (page: Page, name: string) =>
  expect(page).toHaveScreenshot(`${name}.png`, { animations: 'disabled', fullPage: true });

const problem = (position: number, id: string, title: string, difficulty: number) => ({
  position, role: position === 1 ? 'practice' : 'extra', available: true, id, title, difficulty,
  problemType: 'standard', status: null, bestScore: null, caseStatuses: null,
});

const lessonResponse = {
  lesson: {
    slug: 'shortest-paths', title: 'Shortest Paths', summary: null, minutes: 20,
    html: '<p>x</p>', toc: [], updatedAt: '2026-11-20T00:00:00Z', completed: false,
  },
  track: { slug: 'intermediate', title: 'Intermediate' },
  module: { slug: 'graphs', title: 'Graphs', lessonCount: 3, completedCount: 0 },
  previous: null,
  next: null,
  problems: [
    problem(1, 'P0101', 'Road Network', 1200),
    problem(2, 'P0102', 'Cheapest Flight', 1400),
    problem(3, 'P0103', 'Delivery Routes', 1600),
  ],
};

test.describe('algorithm visualizer', () => {
  test.beforeEach(async ({ page }) => {
    await mockStudentApi(page);
    await page.route('**/api/learn/lessons/shortest-paths', (route) => route.fulfill(json(lessonResponse)));
  });

  test('catalog', async ({ page }) => {
    await page.goto('/visualizer');
    await expect(page.getByRole('heading', { name: 'Visualizer', level: 1 })).toBeVisible();
    await settle(page);
    await shot(page, 'visualizer-catalog');
  });

  test('catalog, dark', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
    await page.goto('/visualizer');
    await expect(page.getByRole('heading', { name: 'Visualizer', level: 1 })).toBeVisible();
    await settle(page);
    await shot(page, 'visualizer-catalog-dark');
  });

  test('dijkstra, step 7', async ({ page }) => {
    await page.goto('/visualizer/dijkstra');
    await expect(page.getByText(/^Step 1\//)).toBeVisible();
    await expect(page.getByRole('link', { name: /Lesson: Shortest Paths/ })).toBeVisible();
    // Step once the fonts are in: the code panel centres the lit lines from the final line metrics.
    await page.evaluate(() => document.fonts.ready);
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
    await expect(page.getByText(/^Step 7\//)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit input' })).toBeVisible();
    await settle(page);
    await shot(page, 'visualizer-dijkstra');
  });

  test.describe('wide layout', () => {
    test.skip(({ isMobile }) => isMobile, 'the wide layout needs a desktop viewport');

    test('dijkstra, step 7, 1600 wide', async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
      await page.goto('/visualizer/dijkstra');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await expect(page.getByRole('link', { name: /Lesson: Shortest Paths/ })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
      await expect(page.getByText(/^Step 7\//)).toBeVisible();
      await settle(page);
      await shot(page, 'visualizer-dijkstra-wide');
    });

    test('bfs, step 12, 1440 wide, dark', async ({ page }) => {
      await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/visualizer/bfs-grid');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (let i = 0; i < 11; i += 1) await page.keyboard.press('ArrowRight');
      await expect(page.getByText(/^Step 12\//)).toBeVisible();
      await settle(page);
      // The probe outlines exactly its own cell (3px outside it), not the rest of the grid.
      const probe = page.getByTestId('grid-probe');
      const [row, col] = [await probe.getAttribute('data-row'), await probe.getAttribute('data-col')];
      const cell = await page.locator(`[data-testid="grid-cell"][data-row="${row}"][data-col="${col}"]`).boundingBox();
      const outline = await probe.boundingBox();
      expect(cell && outline).toBeTruthy();
      for (const [a, b] of [
        [outline!.x, cell!.x - 3],
        [outline!.y, cell!.y - 3],
        [outline!.width, cell!.width + 6],
        [outline!.height, cell!.height + 6],
      ]) expect(Math.abs(a - b)).toBeLessThan(0.5);
      await shot(page, 'visualizer-bfs-wide-dark');
    });

    test('the splitter resizes the code column, keeps it, and fits the code again', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/visualizer/binary-exponentiation');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const splitter = page.getByRole('separator', { name: 'Resize code panel' });
      const canvas = page.getByRole('region', { name: 'Visualization' });
      const code = page.locator('details', { has: page.getByText('Code', { exact: true }) });
      const width = async (locator: typeof canvas) => (await locator.boundingBox())!.width;
      const fitted = await width(code);

      // Drag the handle 200px right: the code narrows by that much, the canvas widens by it.
      const handle = (await splitter.boundingBox())!;
      const canvasBefore = await width(canvas);
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
      await page.mouse.down();
      await page.mouse.move(handle.x + handle.width / 2 + 200, handle.y + handle.height / 2, { steps: 8 });
      await page.mouse.up();
      expect(Math.abs(await width(code) - (fitted - 200))).toBeLessThan(2);
      expect(Math.abs(await width(canvas) - (canvasBefore + 200))).toBeLessThan(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      // Kept across a reload.
      const dragged = await width(code);
      await page.reload();
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      expect(Math.abs(await width(code) - dragged)).toBeLessThan(2);

      // Keys: Left widens the code; the step shortcuts do not fire.
      await splitter.focus();
      await page.keyboard.press('ArrowLeft');
      expect(Math.abs(await width(code) - (dragged + 32))).toBeLessThan(2);
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      // The stage keeps at least 26rem, however far the handle goes.
      await page.keyboard.press('End');
      expect(await width(canvas)).toBeGreaterThanOrEqual(416 - 1);

      // Double-click: the column fits the code again, and nothing is kept.
      await splitter.dblclick();
      expect(Math.abs(await width(code) - fitted)).toBeLessThan(2);
      expect(await page.evaluate(() => window.localStorage.getItem('oj.visualizer.codeWidth'))).toBeNull();
    });
  });

  test.describe('step sound', () => {
    test.skip(({ isMobile }) => isMobile, 'one viewport is enough');

    test('each step ticks once, and the toggle turns it off for good', async ({ page }) => {
      // Count the ticks: every one starts an oscillator.
      await page.addInitScript(() => {
        const w = window as unknown as { __ticks: number };
        w.__ticks = 0;
        const create = AudioContext.prototype.createOscillator;
        AudioContext.prototype.createOscillator = function counted(this: AudioContext) {
          const osc = create.call(this);
          const start = osc.start.bind(osc);
          osc.start = (when?: number) => {
            w.__ticks += 1;
            start(when);
          };
          return osc;
        };
      });
      const ticks = () => page.evaluate(() => (window as unknown as { __ticks: number }).__ticks);
      await page.goto('/visualizer/binary-search');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      expect(await ticks()).toBe(0);
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByText(/^Step 3\//)).toBeVisible();
      expect(await ticks()).toBe(2);

      const sound = page.getByRole('button', { name: 'Step sound' });
      await expect(sound).toHaveAttribute('aria-pressed', 'true');
      await sound.click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByText(/^Step 4\//)).toBeVisible();
      expect(await ticks()).toBe(2);
      await page.reload();
      await expect(page.getByRole('button', { name: 'Step sound' })).toHaveAttribute('aria-pressed', 'false');
    });
  });

  /**
   * Step motion. The config forces reduced motion (stable screenshots), which turns motion off, so these
   * tests opt back in, and record every Element.animate call the motion layer makes.
   */
  test.describe('step motion', () => {
    test.skip(({ isMobile }) => isMobile, 'one viewport is enough; the phone case sets its own size');
    test.use({ reducedMotion: 'no-preference' });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        const w = window as unknown as { __motion: { key: string | null; frames: string }[] };
        w.__motion = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function record(this: Element, frames, options) {
          w.__motion.push({ key: this.getAttribute('data-motion-key'), frames: JSON.stringify(frames) });
          return animate.call(this, frames, options);
        };
      });
    });

    const motions = (page: Page) =>
      page.evaluate(() => {
        const w = window as unknown as { __motion: { key: string | null; frames: string }[] };
        const list = w.__motion;
        w.__motion = [];
        return list;
      });

    test('moves on Next, not on Last or the slider', async ({ page }) => {
      await page.goto('/visualizer/two-pointers-distance');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      expect((await motions(page)).length).toBeGreaterThan(0);
      await page.getByRole('button', { name: 'Last', exact: true }).click();
      await page.getByRole('slider', { name: 'Step' }).fill('3');
      expect(await motions(page)).toEqual([]);
    });

    test('a scrolled inner container does not make the drawing slide (binary search, 32 values, phone)', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/visualizer/binary-search');
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      await page.getByRole('button', { name: 'Edit input' }).click();
      const values = Array.from({ length: 32 }, (_, i) => 30 * i + 1).join(' ');
      await page.getByRole('dialog').locator('textarea').first().fill(`${values}\n871`);
      await page.getByRole('dialog').getByRole('button', { name: 'Apply' }).click();
      await expect(page.getByText(/^Step 1\//)).toBeVisible();
      const scrolled = await page.evaluate(() => {
        const root = document.querySelector('[data-motion-layer] [role="img"]') as HTMLElement;
        root.scrollLeft = 300;
        return root.scrollLeft;
      });
      expect(scrolled).toBeGreaterThan(0);
      await motions(page);
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      const all = await motions(page);
      // The step itself still moves something (a pointer, a range), so the check is not vacuous.
      expect(all.length).toBeGreaterThan(0);
      expect(all.filter((m) => m.key?.startsWith('cell-') && m.frames.includes('translate'))).toEqual([]);
    });
  });
});
