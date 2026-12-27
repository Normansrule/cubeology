const { test, expect } = require('@playwright/test');
const { LESSONS, open, drawn, step } = require('./lesson-helpers.js');

const lines = (page) => page.locator('#explain-lines > li:visible');
/* answer the page's question about a lesson with something else */
const stub = (page, change) => page.evaluate((src) => {
  const ask = window.CubeBackend.ask;
  window.CubeBackend.ask = (q, input) => q !== 'derive' ? ask(q, input) : ask(q, input).then((a) => {
    if (src === 'fails') a.lines[1].holds = false;
    if (src === 'offline') return { ok: false, offline: true, error: 'the solving engine is not loaded' };
    if (src === 'slow') return new Promise((r) => { window.release = () => r(a); });
    return a;
  });
}, change);

test('lines arrive one at a time, and stepping back takes one away', async ({ page }) => {
  await open(page, 'corner-positions');
  for (let k = 0; k < 5; k++) { await step(page, k); await expect(lines(page)).toHaveCount(k + 1); }
  await expect(page.locator('#explain-next')).toBeDisabled();
  await page.click('#explain-back');
  await expect(lines(page)).toHaveCount(4);
  await expect(page.locator('.line.now .line-caption')).toHaveText('The last corner has no choice');
});

test('every line of every lesson is worked out and checked, with nothing left blank', async ({ page }) => {
  for (const l of LESSONS) {
    await open(page, l.id);
    await step(page, l.segments.length - 1);
    const n = l.segments.filter((s) => s.line).length;
    await expect(page.locator('.line[data-state="checked"]')).toHaveCount(n);
    /* the MathML carries its own source along, which nobody sees */
    const text = await page.evaluate(() => { const c = document.getElementById('explain-lines').cloneNode(true); c.querySelectorAll('annotation').forEach((a) => a.remove()); return c.textContent; });
    expect(text).not.toMatch(/[{}\\?]|undefined|null|NaN/);
    expect(await page.locator('#explain-lines .katex-error').count()).toBe(0);
  }
});

test('a line that does not hold is never shown as checked', async ({ page }) => {
  await page.goto('/#lessons');
  await stub(page, 'fails');
  await page.click('.lesson-link >> nth=0');
  await drawn(page, 'corner-positions');
  await step(page, 4);
  const bad = page.locator('#explain-lines > li').nth(2);
  await expect(bad).toHaveAttribute('data-state', 'failed');
  await expect(bad.locator('.line-check')).toContainText('This line did not check. Please report it.');
  await expect(bad.locator('.line-check')).not.toContainText('Checked just now');
  await expect(page.locator('.line[data-state="checked"]')).toHaveCount(3);
});

test('an answer that comes after the lesson was left changes nothing', async ({ page }) => {
  await page.goto('/#lessons');
  await stub(page, 'slow');
  await page.click('.lesson-link >> nth=0');
  await page.waitForFunction(() => window.release && window.Explainer.lesson);
  await expect(page.locator('.line.now')).toBeVisible();
  await page.evaluate(() => { window.first = window.release; window.release = null; location.hash = '#lessons/one-in-twelve'; });
  await page.waitForFunction(() => window.release && window.Explainer.lesson && window.Explainer.lesson.id === 'one-in-twelve');
  await page.evaluate(() => window.first());
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.Explainer.answer)).toBe(null);
  await page.evaluate(() => window.release());
  await page.waitForFunction(() => window.Explainer.answer && window.Explainer.answer.kind === 'one-in-twelve');
});

test('without the engine it says so, and no number appears unmarked', async ({ page }) => {
  await page.goto('/#lessons');
  await stub(page, 'offline');
  await page.click('.lesson-link >> nth=0');
  await drawn(page, 'corner-positions');
  await step(page, 4);
  await expect(page.locator('#explain-trouble')).toBeVisible();
  await expect(page.locator('.line[data-state="unknown"]')).toHaveCount(4);
  await expect(page.locator('.line.now .line-check')).toContainText('Not checked on this device');
  expect(await page.locator('.line.now .katex-html').textContent()).toMatch(/=.*\?$/);
});

test('a lesson that cannot be loaded says what to do', async ({ page }) => {
  await page.route('**/lessons/one-in-twelve.json', (r) => r.abort());
  await page.goto('/#lessons/one-in-twelve');
  await expect(page.locator('#explain-title')).toHaveText('This lesson could not be loaded');
  await expect(page.locator('#explain-trouble')).toContainText('Reload the page');
});

test('the cube shown for a broken rule really breaks it, and goes back to a real one', async ({ page }) => {
  await open(page, 'one-in-twelve');
  for (const [k, rule] of [[1, 'twist'], [2, 'flip'], [3, 'parity'], [0, null], [4, null]]) {
    await step(page, k);
    const a = await page.evaluate(() => window.CubeBackend.ask('check', { facelets: window.Explainer.view.state.join('') }));
    if (rule) expect(a.rule).toBe(rule); else expect(a.solvable).toBe(true);
  }
});
