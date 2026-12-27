const { test, expect } = require('@playwright/test');
const { open, step } = require('./lesson-helpers.js');

test('a formula lays out under the page’s own security policy', async ({ page }) => {
  const complaints = [];
  page.on('console', (m) => { if (/^(error|warning)$/.test(m.type()) && !m.text().includes('GL Driver Message')) complaints.push(m.text()); });
  await open(page, 'cube-positions');
  await step(page, 4);
  const box = (sel) => page.locator(sel).last().evaluate((e) => e.getBoundingClientRect().height);
  expect(await box('.line.now .katex-html .mfrac .vlist-t')).toBeGreaterThan(1.5 * await page.locator('.line.now .formula').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)));
  expect(complaints).toEqual([]);
});

test('a symbol keeps one color and one underline, and no two share either', async ({ page }) => {
  await open(page, 'cube-positions');
  await step(page, 4);
  const looks = await page.evaluate(() => {
    const out = {};
    document.querySelectorAll('.katex-html .sym').forEach((e) => {
      const s = getComputedStyle(e), k = [...e.classList].find((c) => /^sym-\d$/.test(c));
      (out[k] = out[k] || new Set()).add(s.color + '|' + s.borderBottomStyle + ' ' + s.borderBottomWidth);
    });
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
  });
  expect(Object.keys(looks)).toHaveLength(4);
  for (const v of Object.values(looks)) expect(v).toHaveLength(1);
  for (const part of [0, 1]) expect(new Set(Object.values(looks).map((v) => v[0].split('|')[part])).size).toBe(4);
});

test('a screen reader gets the formula as mathematics, with the number in it', async ({ page }) => {
  await open(page, 'corner-positions');
  await step(page, 1);
  const math = page.locator('.line.now math');
  await expect(math).toHaveCount(1);
  expect((await math.locator('semantics > mrow').textContent()).replace(/\s/g, '')).toBe('8!=40,320');
  await expect(page.locator('.line.now .katex-html')).toHaveAttribute('aria-hidden', 'true');
});

test('a wide formula scrolls in its own box, can be reached by keyboard, and the page stays put', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, 'cube-positions');
  await step(page, 4);
  const f = page.locator('.line.now .formula');
  expect(await f.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  await expect(f).toHaveAttribute('tabindex', '0');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a formula cannot carry a link, a picture, or a class of its own choosing', async ({ page }) => {
  await open(page, 'corner-positions');
  const found = await page.evaluate(() => {
    const e = document.createElement('div');
    document.body.appendChild(e);
    return ['\\href{https://example.com}{x}', '\\includegraphics{icon.svg}', '\\htmlClass{panel}{x}', '\\htmlStyle{color:red}{x}'].map((t) => {
      window.Formula.draw(e, t, {});
      return e.querySelectorAll('a, img, .panel, [style*="red"]').length;
    });
  });
  expect(found).toEqual([0, 0, 0, 0]);
});

test('formulas are fetched only when a lesson opens', async ({ page }) => {
  const asked = [];
  page.on('request', (r) => asked.push(r.url()));
  await page.goto('/');
  await page.evaluate(() => window.CubeologyApp.vectorsReady);
  expect(asked.filter((u) => u.includes('katex'))).toEqual([]);
  await open(page, 'corner-positions');
  expect(asked.filter((u) => u.includes('katex.min.js'))).toHaveLength(1);
});
