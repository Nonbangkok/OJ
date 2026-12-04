import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';

/**
 * Every visualizer in the catalog: open it, step through its default example, and check the page never scrolls
 * sideways and logs no errors. No screenshots: this guards the whole catalog (dozens of entries) cheaply, while
 * visualizer.spec.ts keeps pixel baselines for a few representative viewers.
 */

const SAMPLE_STEPS = 25;

async function catalogSlugs(page: Page): Promise<string[]> {
  await page.goto('/visualizer');
  await expect(page.getByRole('heading', { name: 'Visualizer', level: 1 })).toBeVisible();
  const hrefs = await page.locator('a[href^="/visualizer/"]').evaluateAll((links) =>
    links.map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? ''),
  );
  return [...new Set(hrefs.map((h) => h.replace(/^\/visualizer\//, '').split(/[?#]/)[0]).filter(Boolean))];
}

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('every visualizer opens and steps without overflow', () => {
  test.setTimeout(900_000);
  test.skip(({ isMobile }) => isMobile, 'sets its own viewports; one project is enough');

  for (const width of [390, 1440]) {
    test(`all entries at ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockStudentApi(page);
      await page.route('**/api/learn/lessons/**', (route) => route.fulfill({ status: 404, body: '{}' }));
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));

      const slugs = await catalogSlugs(page);
      expect(slugs.length).toBeGreaterThan(40);

      const problems: string[] = [];
      for (const slug of slugs) {
        await page.goto(`/visualizer/${slug}`);
        const counter = page.getByText(/^Step 1\//);
        if (!(await counter.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false))) {
          problems.push(`${slug}: no "Step 1/" counter`);
          continue;
        }
        if (!(await noSideScroll(page))) problems.push(`${slug}: page scrolls sideways at step 1`);
        for (let i = 0; i < SAMPLE_STEPS; i += 1) await page.keyboard.press('ArrowRight');
        if (!(await noSideScroll(page))) problems.push(`${slug}: page scrolls sideways mid-run`);
        await page.keyboard.press('End');
        if (!(await noSideScroll(page))) problems.push(`${slug}: page scrolls sideways at the last step`);
      }
      expect(problems).toEqual([]);
      expect(errors).toEqual([]);
    });
  }
});
