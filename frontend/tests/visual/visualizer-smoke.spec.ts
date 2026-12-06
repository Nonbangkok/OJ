import fs from 'fs';
import path from 'path';
import { expect, test, type Page } from '@playwright/test';
import { json, mockStudentApi } from './fixtures';

/**
 * Every visualizer in the catalog: open it, step through its default example, and check the page never scrolls
 * sideways and logs no errors (page errors and console errors). No screenshots: this guards the whole catalog (dozens of entries) cheaply, while
 * visualizer.spec.ts keeps pixel baselines for a few representative viewers.
 */

const SAMPLE_STEPS = 25;

/** Entries in the registry, counted from the source (`slug:` at the start of a line, not `lessonSlug:`). */
function registryEntryCount(): number {
  const dir = path.resolve(__dirname, '../../src/features/visualizer/registry');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .reduce((n, f) => n + (fs.readFileSync(path.join(dir, f), 'utf8').match(/^\s+slug: '/gm) ?? []).length, 0);
}

/** The Learn slugs a CP-Author checkout defines (module.json lessons[].slug); null when there is no checkout. */
function learnSlugs(): Set<string> | null {
  const root = path.resolve(process.env.CP_AUTHOR_DIR ?? path.resolve(__dirname, '../../../..', 'CP-Author'), 'lessons');
  if (!fs.existsSync(root)) return null;
  const slugs = new Set<string>();
  const walk = (dir: string) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name === 'module.json') {
        for (const l of (JSON.parse(fs.readFileSync(full, 'utf8')).lessons ?? []) as { slug: string }[]) slugs.add(l.slug);
      }
    }
  };
  walk(root);
  return slugs;
}

const lessonFor = (slug: string) => ({
  lesson: { slug, title: 'Lesson', summary: null, minutes: 10, html: '<p>x</p>', toc: [], updatedAt: '2026-11-20T00:00:00Z', completed: false },
  track: { slug: 'intermediate', title: 'Intermediate' },
  module: { slug: 'm', title: 'Module', lessonCount: 1, completedCount: 0 },
  previous: null,
  next: null,
  problems: [],
});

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

  for (const width of [390, 1280, 1440]) {
    test(`all entries at ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockStudentApi(page);
      // Any lesson slug the real Learn API knows gets a minimal lesson; with a CP-Author checkout, an unknown slug
      // 404s like the API would, so an entry with a wrong lessonSlug loses its lesson link and fails below.
      const known = learnSlugs();
      await page.route('**/api/learn/lessons/*', (route) => {
        const slug = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
        return known && !known.has(slug) ? route.fulfill({ status: 404, body: '{}' }) : route.fulfill(json(lessonFor(slug)));
      });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console: ${m.text()}`);
      });

      const slugs = await catalogSlugs(page);
      expect(slugs.length).toBe(registryEntryCount());

      const problems: string[] = [];
      for (const slug of slugs) {
        await page.goto(`/visualizer/${slug}`);
        const counter = page.getByText(/^Step 1\//);
        if (!(await counter.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false))) {
          problems.push(`${slug}: no "Step 1/" counter`);
          continue;
        }
        if (!(await noSideScroll(page))) problems.push(`${slug}: page scrolls sideways at step 1`);
        if (!(await page.getByRole('link', { name: /^Lesson: / }).isVisible({ timeout: 5_000 }).catch(() => false))) {
          problems.push(`${slug}: no lesson link (wrong lessonSlug?)`);
        }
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
