import { expect, test, type Page } from '@playwright/test';
import { expectVisibleFocus, focusByKeyboard, waitForStableUi } from './fixtures';
import { mockLearnGuestApi, mockLearnStudentApi } from './learnFixtures';

/**
 * Learn pages (spec §7, §8): Learn home, a track and a lesson, desktop and
 * phone. On phones the lesson's "On this page" must stay a collapsed
 * disclosure above the text, with the module's progress still on screen.
 */

const settle = async (page: Page) => {
  await waitForStableUi(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
};

const shot = (page: Page, name: string) =>
  expect(page).toHaveScreenshot(`${name}.png`, { animations: 'disabled', fullPage: true });

const openLesson = async (page: Page) => {
  await page.goto('/learn/foundations/prefix-sums');
  await expect(page.getByRole('heading', { name: 'Prefix Sums', level: 1 })).toBeVisible();
  // KaTeX has rendered the heading formula, and the TOC lists its text, not the glyphs.
  await expect(page.locator('h2 .katex').first()).toBeVisible();
};

test.describe('signed-in student', () => {
  test.beforeEach(async ({ page }) => { await mockLearnStudentApi(page); });

  test('learn home', async ({ page }) => {
    await page.goto('/learn');
    await expect(page.getByRole('heading', { name: 'Learn', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
    await settle(page);
    await shot(page, 'learn-home');
  });

  test('track', async ({ page }) => {
    await page.goto('/learn/foundations');
    await expect(page.getByRole('heading', { name: 'Foundations', level: 1 })).toBeVisible();
    // Phones keep the solved count, in short form.
    await expect(page.getByRole('link', { name: /Prefix Sums/ }).getByText(/1\s*\/\s*3/).first()).toBeVisible();
    await settle(page);
    await shot(page, 'learn-track');
  });

  test('lesson', async ({ page }, testInfo) => {
    await openLesson(page);
    const toc = page.getByRole('navigation', { name: 'On this page' });
    if (testInfo.project.name === 'desktop') {
      await expect(toc.getByRole('link', { name: 'เตรียมแบบ O(N) ตอบแบบ O(1)' })).toBeVisible();
    } else {
      const summary = page.getByText('On this page · 4');
      await expect(summary).toBeVisible();
      await expect(toc).toBeHidden();
      await expect(page.getByRole('progressbar', { name: 'Getting started progress' })).toBeVisible();
    }
    await settle(page);
    await shot(page, 'learn-lesson');

    const tab = page.getByRole('tab', { name: 'C++' });
    await focusByKeyboard(page, tab);
    await expectVisibleFocus(tab);
  });

  test('lesson, table of contents open on phones', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'desktop', 'the disclosure exists only on narrow screens');
    await openLesson(page);
    await page.getByText('On this page · 4').click();
    await expect(page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'ลองไล่มือ' })).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot('learn-lesson-toc-open.png', { animations: 'disabled' });
  });
});

test.describe('guest', () => {
  test.beforeEach(async ({ page }) => { await mockLearnGuestApi(page); });

  test('learn home', async ({ page }) => {
    await page.goto('/learn');
    await expect(page.getByRole('region', { name: 'Start here' })).toBeVisible();
    await settle(page);
    await shot(page, 'guest-learn-home');
  });

  test('lesson', async ({ page }) => {
    await openLesson(page);
    await expect(page.getByRole('link', { name: 'Log in to save progress' })).toBeVisible();
    await settle(page);
    await shot(page, 'guest-learn-lesson');
  });
});
