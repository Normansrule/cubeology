const { test, expect } = require('@playwright/test');

const look = (page) => page.evaluate(() => ({
  ground: getComputedStyle(document.body).backgroundColor,
  cube: window.CubeologyApp.view.theme.body,
}));

test('the theme switch changes the page and the cube', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await look(page)).toEqual({ ground: 'rgb(219, 227, 234)', cube: '#1b2128' });
  await page.getByRole('button', { name: 'Use dark colors' }).click();
  expect(await look(page)).toEqual({ ground: 'rgb(23, 34, 45)', cube: '#0a0f14' });
  await page.getByRole('button', { name: 'Use light colors' }).click();
  /* back in step with the system, so a change there is followed again */
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => look(page)).toEqual({ ground: 'rgb(23, 34, 45)', cube: '#0a0f14' });
});

test('the page reads in its own font, loaded from the page itself', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('17px "Atkinson Next"') && [...document.fonts].some((f) => f.status === 'loaded'))).toBe(true);
});
