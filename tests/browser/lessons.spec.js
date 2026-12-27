// A picture of every step of every lesson, on a desk and on a phone, in light and dark. The list comes from the folder,
// so a new lesson is covered as soon as it exists. After a change that is meant to be seen:
// npx playwright test lessons --update-snapshots, and look at the new pictures.
const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const fs = require('fs'), path = require('path');
const { LESSONS, open, step } = require('./lesson-helpers.js');

const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const colorScheme of ['light', 'dark']) {
    test.describe(size + ', ' + colorScheme, () => {
      test.use({ viewport, colorScheme, reducedMotion: 'reduce' });
      for (const l of LESSONS) {
        test(l.id, async ({ page }) => {
          await open(page, l.id);
          for (let k = 0; k < l.segments.length; k++) {
            await step(page, k);
            await page.waitForTimeout(500);      /* past the longest fade */
            /* the wrong piece lit is too small a change for a picture to catch */
            const { lit, want } = await page.evaluate(() => { const E = window.Explainer, p = E.timeline.segmentAt(E.player.pos).pieces; return { lit: E.view.dim > 0 ? E.view.lit : null, want: p }; });
            expect(lit).toEqual(want);
            if (process.platform === 'linux') await expect.soft(page).toHaveScreenshot(['lessons', [l.id, k + 1, size, colorScheme].join('-') + '.png']);
            if (k > 0 && k < l.segments.length - 1) continue;
            const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
            expect(violations.map((v) => v.id + ' at ' + v.nodes.map((n) => n.target.join(' ')).join(', '))).toEqual([]);
            const box = await page.locator('#explain-play').boundingBox();
            expect(box.y + box.height, 'the buttons are on the screen').toBeLessThanOrEqual(viewport.height);
          }
        });
      }
    });
  }
}

test('no step of a lesson is without its four pictures, and none is left over', () => {
  const want = [];
  for (const l of LESSONS) l.segments.forEach((_, k) => { for (const s of Object.keys(SIZES)) for (const c of ['light', 'dark']) want.push([l.id, k + 1, s, c].join('-') + '.png'); });
  expect(fs.readdirSync(path.join(__dirname, 'screens', 'lessons')).sort()).toEqual(want.sort());
});
