const { test, expect } = require('@playwright/test');
const { LESSONS } = require('./lesson-helpers.js');

test('Learn lists every lesson and all ten experiments, and each link opens its own', async ({ page }) => {
  await page.goto('/#lessons');
  await expect(page.locator('.lesson-link')).toHaveCount(LESSONS.length);
  for (const l of LESSONS) await expect(page.locator('.lesson-link[href="#lessons/' + l.id + '"]')).toContainText(l.title);
  const parts = await page.evaluate(() => [...document.querySelectorAll('#lesson .lesson-part')].map((p) => p.id.slice(5)));
  expect(parts).toHaveLength(10);
  const links = page.locator('#lesson-sections li');
  await expect(links).toHaveCount(10);
  for (let k = 0; k < 10; k++) {
    await expect(links.nth(k).locator('a')).toHaveAttribute('href', '#perm/' + parts[k]);
    await expect(links.nth(k).locator('span')).not.toBeEmpty();
  }
  await links.nth(6).locator('a').click();
  await expect(page.locator('#panel-perm')).toBeVisible();
  await expect(page.locator('#part-gifts h2')).toBeInViewport();
  await page.goBack();
  await expect(page.locator('#lessons-home')).toBeVisible();
});

test('a lesson has its own address, leads to the next, and Back returns', async ({ page }) => {
  await page.goto('/#lessons');
  await page.click('.lesson-link >> nth=0');
  await expect(page.locator('#explain-title')).toHaveText(/corners sit/);
  await expect(page.locator('#explain-title')).toBeFocused();
  await page.evaluate(() => window.Explainer.player.end());
  await page.click('.next-lesson a');
  await expect(page.locator('#explain-title')).toHaveText(/How many positions/);
  await page.goBack();
  await expect(page.locator('#explain-title')).toHaveText(/corners sit/);
  await page.goBack();
  await expect(page.locator('#lessons-home')).toBeVisible();
  await page.goto('/#lessons/nothing-here');
  await expect(page.locator('#lessons-home')).toBeVisible();
});

test('leaving a lesson pauses it', async ({ page }) => {
  await page.goto('/#lessons/corner-positions');
  await page.click('#explain-play');
  await page.waitForFunction(() => window.Explainer.player.playing);
  await page.click('.areas a[data-area="watch"]');
  await page.waitForFunction(() => !window.Explainer.player.playing);
});

test('the loops of a sequence can be stepped a piece at a time, in the engine’s order', async ({ page }) => {
  await page.goto('/#perm/cycles');
  await expect(page.locator('#part-cycles .big-number')).toHaveText('Order 105');
  const hops = await page.evaluate(async () => {
    const a = await window.CubeBackend.ask('analyze', { moves: 'R U' }), C = window.CubeEngine, out = [];
    a.pieces.corners.forEach((c) => c.positions.forEach((p, k) => out.push([C.CORNER_FACELETS[p][0], c.names[k]])));
    a.pieces.edges.forEach((c) => c.positions.forEach((p, k) => out.push([C.EDGE_FACELETS[p][0], c.names[k]])));
    return out;
  });
  expect(hops.length).toBeGreaterThan(10);
  for (const [sticker, name] of hops) {
    await page.click('.cycle-player [aria-label="Next piece"]');
    await expect(page.locator('#cycle-say')).toContainText(' at ' + name + ' ');
    expect(await page.locator('#lesson-net rect.net-sticker').evaluateAll((all) => all.map((r, i) => r.classList.contains('lit') ? i : -1).filter((i) => i >= 0))).toEqual([sticker]);
  }
  await page.click('.cycle-player [aria-label="Next piece"]');
  await expect(page.locator('#cycle-say')).toHaveText('That is every loop.');
});

test('every experiment still answers', async ({ page }) => {
  await page.goto('/#perm');
  const part = (id) => page.locator('#part-' + id), press = (id, name) => part(id).getByRole('button', { name }).first().click();
  await expect(part('cycles').locator('.big-number')).toHaveText('Order 105');
  await press('order', 'Repeat until it comes home');
  await expect(part('order')).toContainText('Repeats so far: 105. The cube is home.');
  await press('parity', /Swap two edges/);
  await expect(part('parity').locator('.big-number')).toHaveText(/^Not solvable/);
  await press('commutators', /Build/);
  await expect(part('commutators').locator('.big-number')).toContainText('corners and');
  await page.fill('#lesson-n', '5');
  await press('counting', 'Count');
  await expect(part('counting').locator('.big-number').first()).toHaveText('120');
  await press('shuffles', 'New deck');
  await expect(part('shuffles').locator('.card-mini')).toHaveCount(52);
  await expect(part('shuffles').locator('.big-number')).toHaveText('Order 8');
  await press('gifts', 'Count the draws');
  await expect(part('gifts').locator('.big-number')).toHaveText('36.8% of draws work');
  await press('fifteen', 'Swap two tiles');
  await press('fifteen', 'Can it be solved?');
  await expect(part('fifteen').locator('.big-number')).toHaveText('Cannot be slid home');
  await page.fill('#lesson-isbn', '0306406152');
  await press('isbn', 'Check');
  await expect(part('isbn').locator('.big-number')).toHaveText('Valid');
  await expect(part('elsewhere')).toContainText('Secret codes');
});
