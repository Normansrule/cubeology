const { test, expect } = require('@playwright/test');

/* the seven screens of the first version, and the ones added since: where each lives now */
const SCREENS = { watch: 'Watch', race: 'Watch', train: 'Train', methods: 'Learn', lessons: 'Learn', perm: 'Learn', algs: 'Library', sizes: 'Library', sheets: 'Library', cube: 'Your cube', enter: 'Your cube', follow: 'Your cube', doctor: 'Your cube' };

test('every screen opens from its old address, and only that one shows', async ({ page }) => {
  for (const [name, area] of Object.entries(SCREENS)) {
    await page.goto('/#' + name);
    await expect(page.locator('.panel:visible')).toHaveCount(1);
    await expect(page.locator('#panel-' + name)).toBeVisible();
    await expect(page.locator('.areas [aria-current]')).toHaveText(area);
  }
});

test('every screen can be reached with the keyboard alone', async ({ page }) => {
  await page.goto('/');
  const areas = page.locator('.areas a');
  for (const [name, area] of Object.entries(SCREENS)) {
    await areas.filter({ hasText: area }).press('Enter');
    const inner = page.locator('.pages a[href="#' + name + '"]');
    if (await inner.count()) await inner.press('Enter');
    await expect(page.locator('#panel-' + name)).toBeVisible();
  }
});

test('the browser Back button goes back a screen', async ({ page }) => {
  await page.goto('/');
  await page.click('.areas a[href="#algs"]');
  await page.click('.pages a[href="#sheets"]');
  await page.goBack();
  await expect(page.locator('#panel-algs')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#panel-watch')).toBeVisible();
});

test('Train sets a case up on the cube', async ({ page }) => {
  await page.goto('/#train');
  expect(await page.locator('#train-list .card').count()).toBeGreaterThan(20);
  await page.locator('#train-list .show').first().click();
  await expect(page.locator('#panel-cube')).toBeVisible();
  await expect(page.locator('#solution')).toBeVisible();
});

test('your own cube can be watched on the big one', async ({ page }) => {
  await page.goto('/#cube');
  await page.evaluate(() => window.CubeologyApp.view.setState(window.CubeEngine.after(window.CubeEngine.parse('R U F'))));
  await page.click('#btn-solve-watch');
  await expect(page.locator('#panel-watch')).toBeVisible();
  await page.waitForFunction(() => window.Watch.timeline);
  expect(await page.evaluate(() => window.Watch.timeline.stateAt(0).join('') === window.CubeEngine.after(window.CubeEngine.parse('R U F')).join(''))).toBe(true);
});
