import { appendFileSync } from 'fs';
import { expect, test, type Page } from '@playwright/test';
import { mockStudentApi } from './fixtures';
import {
  animatedSlide,
  isPhone,
  keyedBoxes,
  layoutSlide,
  measureFrame,
  openEntry,
  recordMotion,
  registrySlugs,
  settle,
  takeMotion,
  type Frame,
  type Viewport,
} from './vizMeasure';

/**
 * Every registry entry at its default example, at 1440x900, 1280x800 and 390x844 (geometry only, no screenshots):
 *
 * - fill: the drawing spans at least 60% of the binding axis (the larger of width and height on desktop, the width
 *   on a phone) at step 4;
 * - text: settled canvas text stays between 11 and 26px, and every piece of it has a role (data-viz-text): a value
 *   (inside a shape) at most 26px, a label at most 16px and never larger than the values, a note 13px; on desktop the
 *   largest value is at least 14px (the drawing is not tiny next to its labels and notes);
 * - overflow: the page never scrolls sideways, and neither the canvas nor a box inside it scrolls (1px slack);
 * - stability over the first Nexts, with motion on: the drawing as a whole does not move (keyed elements share no
 *   translation of 2px or more, neither in the settled layout nor in the motion), and the canvas size and every fit
 *   scale stay the same;
 * - motion: Next moves something and only keyed elements animate, Last and reduced motion move nothing, and no
 *   step breaks a motion key rule. (A step that changes only a highlight or a readout may animate nothing.)
 *
 * New entries are covered as soon as they are in the registry. An exception needs an entry below, with its reason.
 * `VIZ_CATALOG_LOG=<file>` appends each test's measurements as a JSON line.
 */

const SLUGS = registrySlugs();
const VIEWPORTS: Viewport[] = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const NEXTS = 10;
const MIN_FILL = 0.6;
const TEXT_MIN = 10.95;
const TEXT_MAX = 26.05;
const LABEL_MAX = 16.05;
const NOTE_PX = 13;
const VALUE_MIN_DESKTOP = 14;
const OVERFLOW_SLACK = 1;
const SLIDE_PX = 2;

const at = (slug: string, vp: Viewport) => `${slug}@${vp.width}`;

/** Under the fill goal at a viewport, with the reason. */
const FILL_EXEMPT: Record<string, string> = {
  'floyd-warshall@1440': 'a 3-node table already at the 28px text cap in a 518px-wide canvas',
  'dynamic-array@1280': 'sized for the two arrays of a resize, the tallest step of the trace',
  'array-stack@1280': 'sized for the two arrays of a resize, the tallest step of the trace',
  'floyd-warshall@390': 'the phone cap of 1.25 on a 3-node table leaves the 356px canvas 59% filled',
  'sort-unique-lower-bound@1440': 'sized for the array before unique; at step 4 erase has left the tail it removed empty',
  'sort-unique-lower-bound@390': 'sized for the array before unique; at step 4 erase has left the tail it removed empty',
};

/**
 * Entries whose default example is larger than the canvas even at the 11px text floor: they shrink to it, then
 * scroll. The check that they did shrink first: their smallest text is at the floor.
 */
const SHRINK_AND_SCROLL: Record<string, string> = {
  'binary-search@390': 'the array with its pointer labels does not fit 356px at 11px',
  'binary-search-answer@390': 'the machines chart and its check table do not fit the phone canvas at 11px',
  'fib-memo@1280': 'the memoised call tree does not fit the 398px-high canvas at 11px',
  'fib-memo@390': 'the memoised call tree does not fit 356px at 11px',
  'kmp@390': 'text, pattern and the lps table do not fit 356px at 11px',
  'knapsack@390': 'the dp table does not fit 356px at 11px',
  'lazy-propagation@1280': 'the segment tree with its lazy tags does not fit the 398px-high canvas at 11px',
  'max-subarray-dc@1440': 'the divide-and-conquer tree does not fit the 452px-wide canvas at 11px',
  'max-subarray-dc@390': 'the divide-and-conquer tree does not fit 356px at 11px',
  'permutations@1440': 'the permutation tree does not fit the 511px-wide canvas at 11px',
  'permutations@390': 'the permutation tree does not fit 356px at 11px',
  'recursion@1440': 'the call tree does not fit the 414px-wide canvas at 11px',
  'recursion@390': 'the call tree does not fit 356px at 11px',
  'sort-adjacent-clash@390': 'the time axis with its caption and readout does not fit the phone canvas at 11px',
};

/** Desktop entries whose largest value may stay under VALUE_MIN_DESKTOP, with the reason. */
const SMALL_VALUES: Record<string, string> = {
  'knapsack@1440': 'a 9-column dp table in the 414px-wide stage: its values reach 13.8px',
};

/** Entries whose labels may be larger than their values, with the reason. */
const LABEL_OVER_VALUE: Record<string, string> = {};

/** Entries allowed to change their canvas size, fit or position between steps, with the reason. */
const UNSTABLE: Record<string, string> = {};

interface Row {
  slug: string;
  vp: string;
  fill: Frame;
  minText: number;
  maxText: number;
  overflow: number;
  sizes: string[];
  scales: string[];
  slides: string[];
  animSlides: string[];
  canvasMotion: number;
  /** Canvas animations on an element with no motion key. */
  keyless: number;
  roles: Frame['roles'];
  unroled: number;
  unroledSample: string;
  fontAttr: number;
}

async function walk(page: Page, slug: string, vp: Viewport, total: number): Promise<Row> {
  const frames: Frame[] = [await measureFrame(page)];
  let boxes = await keyedBoxes(page);
  const slides: string[] = [];
  const animSlides: string[] = [];
  let canvasMotion = 0;
  let keyless = 0;
  const next = page.getByRole('button', { name: 'Next', exact: true });
  for (let i = 1; i <= Math.min(NEXTS, total - 1); i += 1) {
    await next.click();
    await expect(page.getByText(new RegExp(`^Step ${i + 1}/`))).toBeVisible();
    const anims = await takeMotion(page);
    await settle(page);
    const frame = await measureFrame(page);
    const after = await keyedBoxes(page);
    const inCanvas = anims.filter((a) => a.canvas);
    canvasMotion += inCanvas.length;
    keyless += inCanvas.filter((a) => !a.key).length;
    const shift = layoutSlide(boxes, after);
    if (shift.size >= SLIDE_PX) slides.push(`step ${i}->${i + 1}: (${shift.dx.toFixed(1)}, ${shift.dy.toFixed(1)})`);
    const animated = animatedSlide(anims, frame.keyed);
    if (animated >= SLIDE_PX) animSlides.push(`step ${i}->${i + 1}: ${animated.toFixed(1)}px`);
    frames.push(frame);
    boxes = after;
  }
  const fill = frames[Math.min(3, frames.length - 1)];
  // A frame with no text at all (a recursion tree before its first call) says nothing about text sizes.
  const texts = frames.filter((f) => f.maxText > 0);
  const row: Row = {
    slug,
    vp: `${vp.width}x${vp.height}`,
    fill,
    minText: Math.min(...texts.map((f) => f.minText)),
    maxText: Math.max(0, ...texts.map((f) => f.maxText)),
    overflow: Math.max(...frames.map((f) => Math.max(f.canvasOverflowX, f.canvasOverflowY, f.innerOverflow))),
    sizes: [...new Set(frames.map((f) => (isPhone(vp) ? `${f.canvasW}` : `${f.canvasW}x${f.canvasH}`)))],
    scales: [...new Set(frames.map((f) => f.scaleSignature))],
    slides,
    animSlides,
    canvasMotion,
    keyless,
    roles: {
      value: [Math.min(...texts.map((f) => f.roles.value[0]), 999), Math.max(0, ...texts.map((f) => f.roles.value[1]))],
      label: [Math.min(...texts.map((f) => f.roles.label[0]), 999), Math.max(0, ...texts.map((f) => f.roles.label[1]))],
      note: [Math.min(...texts.map((f) => f.roles.note[0]), 999), Math.max(0, ...texts.map((f) => f.roles.note[1]))],
    },
    unroled: Math.max(0, ...frames.map((f) => f.unroled)),
    unroledSample: frames.find((f) => f.unroled > 0)?.unroledSample ?? '',
    fontAttr: Math.max(0, ...frames.map((f) => f.fontAttr)),
  };
  if (process.env.VIZ_CATALOG_LOG) {
    const { fill: f, ...rest } = row;
    appendFileSync(process.env.VIZ_CATALOG_LOG, `${JSON.stringify({ ...rest, fillW: +f.fillW.toFixed(3), fillH: +f.fillH.toFixed(3), side: frames.some((x) => x.sideScroll) })}\n`);
  }
  expect(frames.some((f) => f.sideScroll), 'the page scrolls sideways').toBe(false);
  return row;
}

test.describe('visualizer catalog', () => {
  test.describe.configure({ mode: 'parallel' });
  test.skip(({ isMobile }) => isMobile, 'sets its own viewports; the desktop project runs it');
  test.use({ reducedMotion: 'no-preference' });

  test('reads every entry from the registry', () => {
    expect(SLUGS.length).toBeGreaterThan(70);
    expect(new Set(SLUGS).size).toBe(SLUGS.length);
  });

  for (const slug of SLUGS) {
    for (const vp of VIEWPORTS) {
      test(`${slug} at ${vp.width}x${vp.height}`, async ({ page }) => {
        test.setTimeout(120_000);
        const warnings: string[] = [];
        page.on('console', (m) => {
          if (m.text().includes('MotionLayer:')) warnings.push(m.text());
        });
        await recordMotion(page);
        await mockStudentApi(page);
        const total = await openEntry(page, slug, vp);
        const row = await walk(page, slug, vp, total);
        const key = at(slug, vp);

        // Fill and text.
        const binding = isPhone(vp) ? row.fill.fillW : Math.max(row.fill.fillW, row.fill.fillH);
        if (!FILL_EXEMPT[key]) expect(binding, 'fill of the binding axis at step 4').toBeGreaterThanOrEqual(MIN_FILL);
        expect(row.minText, 'smallest canvas text').toBeGreaterThanOrEqual(TEXT_MIN);
        expect(row.maxText, 'largest canvas text').toBeLessThanOrEqual(TEXT_MAX);

        // Text roles: every text has one, and each stays in its size band.
        expect(row.unroled, `canvas text without a data-viz-text role (e.g. "${row.unroledSample}")`).toBe(0);
        expect(row.fontAttr, 'svg text in a role sets its own font-size attribute').toBe(0);
        const { value, label, note } = row.roles;
        expect(value[1], 'largest value').toBeLessThanOrEqual(TEXT_MAX);
        expect(label[1], 'largest label').toBeLessThanOrEqual(LABEL_MAX);
        if (note[1] > 0) expect([note[0], note[1]], 'notes are 13px').toEqual([NOTE_PX, NOTE_PX].map((n) => expect.closeTo(n, 0)));
        if (value[1] > 0 && label[1] > 0 && !LABEL_OVER_VALUE[key]) expect(label[1], 'a label larger than the values').toBeLessThanOrEqual(value[1] + 0.5);
        if (!isPhone(vp) && value[1] > 0 && !SHRINK_AND_SCROLL[key] && !SMALL_VALUES[key]) {
          expect(value[1], 'the values are small for the canvas').toBeGreaterThanOrEqual(VALUE_MIN_DESKTOP);
        }

        // Overflow: only a drawing already at the text floor may scroll.
        if (SHRINK_AND_SCROLL[key]) {
          if (row.overflow > OVERFLOW_SLACK) expect(row.minText, 'scrolls before shrinking to the 11px floor').toBeLessThan(11.5);
        } else {
          expect(row.overflow, 'the canvas or a box in it scrolls').toBeLessThanOrEqual(OVERFLOW_SLACK);
        }

        // Stability between steps.
        if (!UNSTABLE[key]) {
          expect(row.sizes, 'canvas size over the first steps').toHaveLength(1);
          expect(row.scales, 'fit scales over the first steps').toHaveLength(1);
          expect(row.slides, 'the whole drawing moved on a step').toEqual([]);
        }
        expect(row.animSlides, 'a step animated a whole-drawing slide').toEqual([]);

        if (vp.width !== 1440) return;
        // Motion: Next moves something; Last, and every step under reduced motion, move nothing.
        expect(row.canvasMotion, 'nothing in the drawing moved over the first Nexts').toBeGreaterThan(0);
        expect(row.keyless, 'an animated element without a motion key').toBe(0);
        if (total > NEXTS + 1) {
          await page.getByRole('button', { name: 'Last', exact: true }).click();
          await settle(page);
          expect(await takeMotion(page), 'Last animated').toEqual([]);
        }
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.keyboard.press('Home');
        await expect(page.getByText(/^Step 1\//)).toBeVisible();
        for (let i = 1; i < total; i += 1) await page.keyboard.press('ArrowRight');
        await expect(page.getByText(new RegExp(`^Step ${total}/`))).toBeVisible();
        expect(await takeMotion(page), 'stepping under reduced motion animated').toEqual([]);
        expect(warnings, 'motion key rules (every step)').toEqual([]);
      });
    }
  }
});

test.describe('visualizer catalog: per-entry checks', () => {
  test.skip(({ isMobile }) => isMobile, 'sets its own viewports');

  for (const vp of VIEWPORTS.filter((v) => !isPhone(v))) {
    test(`kruskal-dsu lists every edge without an inner scroll at ${vp.width}x${vp.height}`, async ({ page }) => {
      await mockStudentApi(page);
      await openEntry(page, 'kruskal-dsu', vp);
      for (let i = 0; i < 3; i += 1) await page.getByRole('button', { name: 'Next', exact: true }).click();
      const list = page.getByRole('list', { name: 'Edges sorted by weight' });
      expect(await list.locator('li').count()).toBe(7);
      expect(await list.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    });
  }

  test('binary-search-answer keeps its verdict row inside the canvas on every step at 1280x800', async ({ page }) => {
    await mockStudentApi(page);
    const total = await openEntry(page, 'binary-search-answer', { width: 1280, height: 800 });
    const canvas = page.getByRole('region', { name: 'Visualization' });
    for (let step = 1; step <= total; step += 1) {
      if (step > 1) {
        await page.keyboard.press('ArrowRight');
        await expect(page.getByText(new RegExp(`^Step ${step}/`))).toBeVisible();
        await settle(page);
      }
      const frame = await measureFrame(page);
      expect(Math.max(frame.canvasOverflowX, frame.canvasOverflowY, frame.innerOverflow), `step ${step}: overflow`).toBeLessThanOrEqual(OVERFLOW_SLACK);
      const verdict = page.getByTestId('check-total');
      if ((await verdict.count()) === 0) continue;
      const [c, t] = [await canvas.boundingBox(), await verdict.boundingBox()];
      expect(c && t && t.y >= c.y - 1 && t.y + t.height <= c.y + c.height + 1, `step ${step}: verdict row inside the canvas`).toBe(true);
    }
  });
});
