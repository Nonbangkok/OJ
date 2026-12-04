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
      await shot(page, 'visualizer-bfs-wide-dark');
    });
  });
});
