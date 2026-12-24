const { test, expect } = require('@playwright/test');

const ready = (page) => page.waitForFunction(() => window.CubeologyApp && window.CubeologyApp.engineReady());

test('the solved badge goes out on the first scrambling turn', async ({ page }) => {
  await page.goto('/#cube');
  await ready(page);
  await expect(page.locator('#solved-flag')).toHaveClass(/\bon\b/);
  /* a slow first turn, so the scramble is still running when the badge is read */
  await page.evaluate(() => { const v = window.CubeologyApp.view; v.play(window.CubeEngine.parse('R U F D L B R U F D L B R U F D L B R U F D L B'), { source: 'scramble' }); });
  await expect(page.locator('#solved-flag')).not.toHaveClass(/\bon\b/, { timeout: 1000 });
  expect(await page.evaluate(() => window.CubeologyApp.view.busy())).toBe(true);
  await expect(page.locator('#ll-readout')).toHaveText('');
});

test('the 5x5 badge does the same', async ({ page }) => {
  await page.goto('/#sizes');
  await page.getByRole('button', { name: '5x5', exact: true }).click();
  await expect(page.locator('#big-solved')).toHaveClass(/\bon\b/);
  await page.click('#big-scramble');
  await expect(page.locator('#big-solved')).not.toHaveClass(/\bon\b/, { timeout: 500 });
});
