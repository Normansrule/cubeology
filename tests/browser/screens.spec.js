// Every screen, on a desk and on a phone, in light and dark: what it looks like, and that axe finds nothing wrong with it.
// After a change that is meant to be seen: npx playwright test screens --update-snapshots, and look at the new pictures.
const { test, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');

const SIZES = { desk: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
const SCRAMBLE = "B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L' B' R2 B2 F' D U";
/* where to stop: a segment of the timeline, and how many turns into it */
const MOMENTS = { scramble: [0, 6], step: [6, 0], turning: [6, 1], solved: [-1, 0] };

async function calm(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  await page.evaluate(() => window.CubeologyApp.vectorsReady);
  if (page.url().endsWith('#lessons')) await expect(page.locator('.lesson-link')).toHaveCount(4);
}
async function accessible(page, name) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => name + ': ' + v.id + ' at ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(', '))).toEqual([]);
}

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const colorScheme of ['light', 'dark']) {
    test.describe(size + ', ' + colorScheme, () => {
      test.use({ viewport, colorScheme, reducedMotion: 'reduce' });

      for (const name of ['watch', 'train', 'methods', 'lessons', 'perm', 'algs', 'sizes', 'sheets', 'cube', 'enter']) {
        test(name, async ({ page }) => {
          await page.goto('/#' + name);
          await calm(page);
          if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-' + name + '.png');
          await accessible(page, name);
        });
      }

      test('watch, at four moments', async ({ page }) => {
        await page.goto('/');
        await calm(page);
        for (const [moment, at] of Object.entries(MOMENTS)) {
          await page.evaluate(([scramble, [segment, turns]]) => {
            const C = window.CubeEngine;
            if (!window.Watch.timeline) window.Watch.show({ start: C.solved(), scramble: C.parse(scramble), method: 'lbl' });
            const t = window.Watch.timeline;
            window.Watch.player.seek(segment < 0 ? t.length : t.startOf(t.segments[segment]) + turns);
          }, [SCRAMBLE, at]);
          if (moment === 'turning') await page.evaluate(() => { const p = window.Watch.player.pos, t = window.Watch.timeline; window.Watch.view.hold(t.stateAt(p), t.beats[p].move, 0.42); });
          await page.waitForTimeout(400);      /* past the longest crossfade */
          if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-watch-' + moment + '.png');
          await accessible(page, 'watch, ' + moment);
        }
      });
    });
  }
}
