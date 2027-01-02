const { test, expect } = require('@playwright/test');

const play = (page) => page.getByRole('button', { name: 'Scramble and solve' }).click();
const started = (page) => page.waitForFunction(() => window.Watch.player && window.Watch.player.pos >= 1);
/* a solve that is open, stopped, and at rest at its first move */
async function opened(page, method) {
  await page.goto('/');
  if (method) await page.selectOption('#watch-method', method);
  await play(page);
  await started(page);
  await page.evaluate(() => { window.Watch.player.pause(); window.Watch.player.seek(0); });
  await page.waitForFunction(() => window.Watch.player.pos === 0 && window.Watch.player.mode === 'rest');
}
const pos = (page) => page.evaluate(() => window.Watch.player.pos);
const rested = (page, at) => page.waitForFunction((k) => window.Watch.player.mode === 'rest' && window.Watch.player.pos === k, at);

test('one press scrambles the cube and solves it', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.selectOption('#watch-method', 'speed');
  await page.selectOption('#watch-speed', 'fast');
  await play(page);
  await expect(page.locator('#watch-head')).toHaveText(/^Scrambling with \d+ turns$/);
  await expect(page.locator('#watch-head')).toHaveText(/moves in \d+ steps will solve it$/, { timeout: 20_000 });
  expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Watch.view.state))).toBe(false);
  await expect(page.locator('#watch-head')).toHaveText(/^Solved in \d+ moves$/, { timeout: 90_000 });
  expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Watch.view.state))).toBe(true);
  for (const name of ['Again', 'Go through it slowly', 'Try it yourself']) await expect(page.getByRole('button', { name })).toBeVisible();
  await page.getByRole('button', { name: 'Go through it slowly' }).click();
  await page.waitForFunction(() => window.Watch.player.playing && window.Watch.player.speed === 'slow');
  await page.evaluate(() => window.Watch.player.pause());
  await expect(page.locator('#watch-end')).toBeHidden();
});

test('the caption, the light, and the cube agree at every step', async ({ page }) => {
  await opened(page);
  const steps = await page.evaluate(() => window.Watch.timeline.segments.filter((s) => s.kind === 'solve').map((s) => ({ title: s.title, at: window.Watch.timeline.startOf(s), pieces: s.pieces })));
  expect(steps.length).toBeGreaterThan(5);
  for (const s of steps.slice(0, 6).concat(steps.slice(-1))) {
    await page.evaluate((at) => window.Watch.player.seek(at), s.at);
    await rested(page, s.at);
    await expect(page.locator('#watch-head')).toHaveText(s.title);
    const seen = await page.evaluate((at) => ({
      same: window.Watch.view.state.join('') === window.Watch.timeline.stateAt(at).join(''),
      tiles: document.querySelectorAll('#watch-moves .tile-move').length,
      moves: window.Watch.timeline.segmentAt(at).moves.length,
    }), s.at);
    expect(seen.same).toBe(true);
    expect(seen.tiles).toBe(seen.moves);
  }
});

test('pressing again in the middle starts one new solve', async ({ page }) => {
  await page.goto('/');
  await play(page);
  await started(page);
  await page.evaluate(() => { window.first = window.Watch.player; });
  await page.click('#btn-watch-new');
  await page.click('#btn-watch-new');
  await page.waitForFunction(() => window.Watch.player && window.Watch.player !== window.first && window.Watch.player.pos >= 2);
  const a = await page.evaluate(() => ({ old: window.first.playing, strips: document.querySelectorAll('.strip').length, ok: window.Watch.player.playing }));
  expect(a).toEqual({ old: false, strips: 1, ok: true });
});

test('it works without the solving engine', async ({ page }) => {
  await page.route(/cube_wasm\.wasm|\/api\//, (r) => r.abort());
  await page.goto('/');
  await page.selectOption('#watch-method', 'short');
  await play(page);
  await expect(page.locator('#watch-head')).toHaveText('Scrambling with 25 random turns');
  await page.evaluate(() => { window.Watch.player.pause(); window.Watch.player.seek(25); });
  await expect(page.locator('#watch-say')).toContainText('needs the solving engine');
  await page.evaluate(() => window.Watch.player.seek(window.Watch.timeline.length));
  await expect(page.locator('#watch-head')).toHaveText(/^Solved in/);
});

test('the shortest way is one step, and solves the cube', async ({ page }) => {
  await opened(page, 'short');
  await page.locator('.strip').press('End');
  await expect(page.locator('#watch-head')).toHaveText(/^Solved in \d+ moves$/);
  expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Watch.view.state))).toBe(true);
});

test('keys move the solve', async ({ page }) => {
  await opened(page);
  const strip = page.getByRole('slider', { name: 'Moves' });
  await strip.focus();
  await strip.press('ArrowRight');
  await rested(page, 1);
  await expect(strip).toHaveAttribute('aria-valuetext', /^Scramble, turn 2 of \d+, /);
  await strip.press('ArrowLeft');
  await rested(page, 0);
  await strip.press('End');
  const last = await page.evaluate(() => window.Watch.timeline.length);
  await rested(page, last);
  await expect(strip).toHaveAttribute('aria-valuetext', /^Solved, after move \d+ of \d+$/);
  await strip.press('PageDown');
  await page.waitForFunction((n) => window.Watch.player.mode === 'rest' && window.Watch.player.pos < n, last);
  await expect(strip).toHaveAttribute('aria-valuetext', /^Move \d+ of \d+, .+, step \d+ of \d+$/);
  await strip.press('Home');
  await rested(page, 0);
  await strip.press('PageUp');
  await page.waitForFunction(() => window.Watch.player.mode === 'rest' && window.Watch.timeline.segmentAt(window.Watch.player.pos).kind === 'line');
});

test('dragging scrubs, and it follows the pointer', async ({ page }) => {
  await opened(page);
  const box = await page.locator('.strip-map').boundingBox();
  const y = box.y + box.height - 14;
  await page.mouse.move(box.x + 4, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, y, { steps: 8 });
  await page.waitForFunction(() => window.Watch.player.mode === 'rest');
  const middle = await pos(page), length = await page.evaluate(() => window.Watch.timeline.length);
  expect(middle).toBeGreaterThan(length * 0.3);
  expect(middle).toBeLessThan(length * 0.7);
  await page.mouse.move(box.x + 4, y, { steps: 8 });
  await page.mouse.up();
  await rested(page, 0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('the cube, the caption, the moves, and Play are all in view', async ({ page }) => {
    await opened(page);
    await page.evaluate(() => window.Watch.player.seek(window.Watch.timeline.startOf(window.Watch.timeline.segments[7])));
    await expect(page.locator('#watch-where')).toContainText('step');
    for (const id of ['#watch-canvas', '#watch-head', '#watch-say', '.strip', '#watch-play']) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  });
  test('a move slides past under a drag of the film', async ({ page }) => {
    await opened(page);
    const box = await page.locator('.strip-film').boundingBox();
    await page.mouse.move(box.x + 300, box.y + 25);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 25, { steps: 10 });
    await page.mouse.up();
    await page.waitForFunction(() => window.Watch.player.mode === 'rest');
    expect(await pos(page)).toBeGreaterThan(2);
  });
});

test('a long solve fits a 320 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await opened(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const tile = await page.locator('.strip-reel .tile-move').first().boundingBox();
  expect(tile.width).toBeGreaterThanOrEqual(24);
  expect(tile.height).toBeGreaterThanOrEqual(24);
});

test('with reduced motion the cube jumps instead of turning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await opened(page);
  await page.click('#watch-next');
  expect(await page.evaluate(() => window.Watch.view.state.join('') === window.Watch.timeline.stateAt(1).join(''))).toBe(true);
});

test('try it yourself hands over the same scramble', async ({ page }) => {
  await opened(page);
  const scrambled = await page.evaluate(() => { const t = window.Watch.timeline; window.Watch.player.seek(t.length); return t.stateAt(t.segments[0].moves.length).join(''); });
  await page.getByRole('button', { name: 'Try it yourself' }).click();
  await expect(page).toHaveURL(/#cube$/);
  expect(await page.evaluate(() => window.CubeologyApp.view.state.join(''))).toBe(scrambled);
});

/* a cube whose last step is the Ab case, whose algorithm turns the whole cube part way */
const AB = "x R2 D2 R U R' D2 R U' R x'";
test('the speedcuber way plays to a solved cube, and does not count turning the whole cube', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.CubeologyApp.library());
  const total = await page.evaluate((alg) => {
    const C = window.CubeEngine;
    window.Watch.show({ start: C.apply(C.solved(), C.format(C.inverse(C.parse(alg)))), method: 'speed' });
    return C.length(window.Watch.timeline.beats.filter((b) => b.move && b.segment.kind === 'solve').map((b) => b.move));
  }, AB);
  const all = await page.evaluate(() => window.Watch.timeline.beats.filter((b) => b.move).length);
  expect(all).toBeGreaterThan(total);
  await expect(page.locator('#watch-head')).toHaveText(total + ' moves will solve it');
  const x = await page.evaluate(() => window.Watch.timeline.beats.findIndex((b) => b.move && b.move.base === 'x'));
  await page.evaluate((k) => window.Watch.player.seek(k), x); await rested(page, x);
  await expect(page.locator('#watch-count')).toHaveText('Turn the whole cube');
  await page.evaluate(() => window.Watch.player.end());
  await expect(page.locator('#watch-head')).toHaveText('Solved in ' + total + ' moves');
  expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Watch.view.state))).toBe(true);
});

test('without the algorithm files the speedcuber way says so and still solves', async ({ page }) => {
  await page.route('**/vectors/oll.json', (r) => r.abort());
  await page.goto('/');
  await page.evaluate(() => window.CubeologyApp.vectorsReady);
  await page.evaluate(() => { const C = window.CubeEngine; window.Watch.show({ start: C.after("R U2 F' L D B2"), method: 'speed' }); });
  await expect(page.locator('#watch-say')).toContainText('The list of algorithms did not load');
  await page.evaluate(() => window.Watch.player.end());
  await expect(page.locator('#watch-head')).toHaveText(/^Solved in \d+ moves$/);
});

test('Your cube solves the speedcuber way too', async ({ page }) => {
  await page.goto('/#cube');
  await page.waitForFunction(() => window.CubeologyApp.library());
  await page.evaluate(() => window.CubeologyApp.view.setState(window.CubeEngine.after("R U F' L D2 B")));
  await page.click('#btn-solve-speed');
  await expect(page.locator('#solution-title')).toHaveText('The speedcuber way, explained');
  await page.keyboard.press('End');
  await page.waitForFunction(() => window.CubeEngine.isSolved(window.CubeologyApp.view.state), null, { timeout: 6000 });
});
