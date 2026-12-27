const { test, expect } = require('@playwright/test');
const { LESSONS, open, step } = require('./lesson-helpers.js');

async function onPaper(page) {
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
}

test('a lesson prints every step, whichever one is on screen', async ({ page }) => {
  for (const l of LESSONS) {
    await page.emulateMedia({ media: 'screen' });
    await open(page, l.id);
    await onPaper(page);
    const steps = page.locator('.twin-step');
    await expect(steps).toHaveCount(l.segments.length);
    for (let k = 0; k < l.segments.length; k++) {
      const s = steps.nth(k);
      await expect(s.locator('.line-caption')).toHaveText(new RegExp('^' + (k + 1) + '\\. '));
      await expect(s.locator('.line-why')).toBeVisible();
      await expect(s.locator('.katex')).toHaveCount(l.segments[k].tex ? 1 : 0);
      if (l.segments[k].moves) await expect(s.locator('.twin-moves')).toHaveText('Turns: ' + l.segments[k].moves);
    }
    await expect(page.locator('.twin .source')).toHaveCount((l.sources || []).length);
  }
});

test('nothing to press is printed, and the page comes back afterwards', async ({ page }) => {
  await open(page, 'corner-positions');
  await onPaper(page);
  for (const what of ['button', 'canvas', '[role="slider"]', 'nav', 'header', 'select']) expect(await page.locator(what + ':visible').count(), what).toBe(0);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('#explain-canvas')).toBeVisible();
  await expect(page.locator('.twin')).toHaveCount(0);
});

test('a step stays on one sheet, and reads without color', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, 'one-in-twelve');
  await step(page, 2);
  await onPaper(page);
  expect(await page.locator('.twin-step').evaluateAll((all) => all.map((e) => getComputedStyle(e).breakInside))).toEqual(Array(5).fill('avoid'));
  /* every sticker carries its letter, and the letter is the sticker's own */
  const wrong = await page.evaluate(() => [...document.querySelectorAll('.twin-step svg')].filter((s) => {
    const rects = s.querySelectorAll('rect'), letters = s.querySelectorAll('text');
    return rects.length !== 54 || letters.length !== 54 || [...letters].some((t, i) => window.CubeViews.colorOf(t.textContent) !== rects[i].getAttribute('fill'));
  }).length);
  expect(wrong).toBe(0);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.twin .line-why')).color)).toBe('rgb(0, 0, 0)');
});
