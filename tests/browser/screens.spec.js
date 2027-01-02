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

      for (const name of ['watch', 'train', 'methods', 'lessons', 'perm', 'algs', 'sizes', 'sheets', 'cube', 'enter', 'race', 'follow', 'doctor']) {
        test(name, async ({ page }) => {
          await page.goto('/#' + name);
          await calm(page);
          if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-' + name + '.png');
          await accessible(page, name);
        });
      }

      /* the drills choose at random, so here chance is the same every time, and a running clock is stopped at one time */
      for (const id of ['next', 'cases', 'cross', 'name', 'look', 'round']) {
        test('train, ' + id, async ({ page }) => {
          await page.addInitScript(() => {
            let s = 7;
            Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
            crypto.getRandomValues = (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 4294967296); return a; };
          });
          await page.goto('/#train/' + id);
          await calm(page);
          await page.waitForFunction(() => document.getElementById('drill-choices').children.length > 0, null, { timeout: 20_000 });
          if (id === 'next') for (const ask of ['Which piece?', 'Where does it go?']) await page.getByRole('button', { name: ask }).click();
          if (id === 'round') { await page.waitForTimeout(700); await page.evaluate(() => { performance.now = () => 1e7; }); await page.getByRole('button', { name: 'Start inspection' }).click(); }
          if (id === 'cross') await page.getByRole('button', { name: 'Show me the best one' }).click();
          await page.evaluate(() => { const c = window.Trainer.stage.clock; if (c.running) { c.reset(); c.show('4.2'); } document.activeElement.blur(); });
          await page.waitForTimeout(700);
          if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-train-' + id + '.png');
          await accessible(page, 'train, ' + id);
        });
      }

      test('the race, halfway', async ({ page }) => {
        await page.goto('/#race');
        await calm(page);
        await page.evaluate((mix) => window.Race.show(window.CubeEngine.parse(mix)), SCRAMBLE);
        await page.waitForFunction(() => window.Race.player);
        await page.evaluate(() => window.Race.player.seek(25));
        await page.waitForTimeout(400);
        if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-race-halfway.png');
        await accessible(page, 'the race, halfway');
      });

      test('follow along: a turn, a check, and a slip', async ({ page }) => {
        await page.goto('/#follow');
        await calm(page);
        await page.evaluate((mix) => window.Follow.begin({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: 'lbl' }), SCRAMBLE);
        await expect(page.locator('#follow-play')).toBeVisible();
        const shot = async (what) => {
          await page.evaluate(() => document.activeElement.blur());
          await page.waitForTimeout(900);      /* past the turn that shows what to do */
          if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-follow-' + what + '.png');
          await accessible(page, 'follow, ' + what);
        };
        for (let k = 0; k < 20; k++) await page.keyboard.press('ArrowRight');
        await shot('turn');
        await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
        await shot('check');
        await page.evaluate(() => {
          const C = window.CubeEngine, r = window.Follow.run;
          let s = C.solved();
          for (let i = 0; i < r.pos; i++) s = C.applyMove(s, i === 15 ? C.parse('B')[0] : r.t.beats[i].move);
          window.Follow.compare(s);
        });
        await shot('slip');
      });

      test('the doctor, with a solve', async ({ page }) => {
        await page.goto('/#doctor');
        await calm(page);
        await page.click('#doctor-example');
        await expect(page.locator('.doctor-table')).toBeVisible();
        await page.evaluate(() => document.activeElement.blur());
        await page.waitForTimeout(400);
        if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-doctor-solve.png', { fullPage: true });
        await accessible(page, 'the doctor, with a solve');
      });

      test('watch, turned by hand', async ({ page }) => {
        await page.goto('/');
        await calm(page);
        await page.evaluate((mix) => window.Watch.show({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: 'lbl' }), SCRAMBLE);
        await page.evaluate(() => window.Watch.player.seek(27));
        await page.click('#btn-watch-turn');
        await page.keyboard.press('r');
        await page.waitForTimeout(900);
        if (process.platform === 'linux') await expect(page).toHaveScreenshot(size + '-' + colorScheme + '-watch-turned.png');
        await accessible(page, 'watch, turned by hand');
      });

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
