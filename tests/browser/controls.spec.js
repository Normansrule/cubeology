const { test, expect } = require('@playwright/test');
const { open, step } = require('./lesson-helpers.js');

const SCRAMBLE = "B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L' B' R2 B2 F' D U";
/* the three things that play, and how to reach each one's player */
const PLAYERS = {
  watch: async (page) => {
    await page.goto('/');
    await page.evaluate((s) => { const C = window.CubeEngine; window.Watch.show({ start: C.solved(), scramble: C.parse(s), method: 'lbl' }); window.thePlayer = () => window.Watch.player; window.theTimeline = () => window.Watch.timeline; }, SCRAMBLE);
  },
  lessons: async (page) => {
    await open(page, 'eighteen-turns');
    await page.evaluate(() => { window.thePlayer = () => window.Explainer.player; window.theTimeline = () => window.Explainer.timeline; });
  },
};
const at = (page, pos) => page.waitForFunction((p) => window.thePlayer().mode === 'rest' && window.thePlayer().pos === p, pos);

for (const [name, start] of Object.entries(PLAYERS)) {
  test('every key does what the list says: ' + name, async ({ page }) => {
    await start(page);
    const { length, starts } = await page.evaluate(() => { const t = window.theTimeline(); return { length: t.length, starts: t.segments.map((s) => t.startOf(s)) }; });
    await page.keyboard.press('ArrowRight'); await at(page, 1);
    await page.keyboard.press('ArrowRight'); await at(page, 2);
    await page.keyboard.press('ArrowLeft'); await at(page, 1);
    await page.keyboard.press('Shift+ArrowRight'); await at(page, starts[1]);
    await page.keyboard.press('Shift+ArrowRight'); await at(page, starts[2]);
    await page.keyboard.press('Shift+ArrowLeft'); await at(page, starts[1]);
    await page.keyboard.press('End'); await at(page, length);
    await page.keyboard.press('Home'); await at(page, 0);
    await page.keyboard.press('Space'); await page.waitForFunction(() => window.thePlayer().playing);
    await page.keyboard.press('Space'); await page.waitForFunction(() => !window.thePlayer().playing && window.thePlayer().mode === 'rest');
    await page.keyboard.press('?');
    await expect(page.locator('#keys')).toBeVisible();
    const pos = await page.evaluate(() => window.thePlayer().pos);
    await page.keyboard.press('End');
    expect(await page.evaluate(() => window.thePlayer().pos)).toBe(pos);
    await page.keyboard.press('Escape');
    await expect(page.locator('#keys')).toBeHidden();
  });
}

test('the same keys play a solution on the cube you turn', async ({ page }) => {
  await page.goto('/#cube');
  await page.evaluate(() => window.CubeologyApp.view.setState(window.CubeEngine.after("R U F' L D2 B")));
  await page.click('#btn-solve-lbl');
  const progress = page.locator('#solution-progress'), n = await page.locator('#solution-steps .chip').count();
  await page.locator('#solution-title').click();
  await page.keyboard.press('ArrowRight'); await expect(progress).toContainText('1 of ' + n);
  await page.keyboard.press('ArrowLeft'); await expect(progress).toContainText('0 of ' + n);
  await page.keyboard.press('Shift+ArrowRight');
  const first = await page.locator('#solution-steps .step').first().locator('.chip').count();
  await expect(progress).toContainText(first + ' of ' + n);
  await page.keyboard.press('Home'); await expect(progress).toContainText('0 of ' + n);
  await page.keyboard.press('Space'); await expect(page.locator('#btn-play')).toHaveText('Pause');
  await page.keyboard.press('Space'); await expect(page.locator('#btn-play')).toHaveText('Play');
  await page.keyboard.press('End'); await expect(progress).toContainText(n + ' of ' + n);
  /* the end of a long solution is a few seconds away, not one turn after another */
  await page.waitForFunction(() => window.CubeEngine.isSolved(window.CubeologyApp.view.state), null, { timeout: 6000 });
});

test('the end of a long solution comes quickly on a slow computer too', async ({ page }) => {
  await page.goto('/#cube');
  await page.evaluate(() => window.CubeologyApp.view.setState(window.CubeEngine.after("R U F' L D2 B")));
  await page.click('#btn-solve-lbl');
  await page.locator('#solution-title').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.keyboard.press('End');
  await page.waitForFunction(() => window.CubeEngine.isSolved(window.CubeologyApp.view.state), null, { timeout: 4000 });
});

test('keys are ignored while typing or choosing', async ({ page }) => {
  await PLAYERS.watch(page);
  await page.focus('#watch-speed');
  for (const k of ['ArrowRight', 'End', '?']) await page.keyboard.press(k);
  expect(await page.evaluate(() => window.thePlayer().pos)).toBe(0);
  await expect(page.locator('#keys')).toBeHidden();
  await page.goto('/#cube');
  await page.fill('#notation', '');
  await page.focus('#notation');
  await page.keyboard.type('R ? U');
  await expect(page.locator('#notation')).toHaveValue('R ? U');
  await expect(page.locator('#keys')).toBeHidden();
});

test('a step is announced once, and not on the way past', async ({ page }) => {
  await open(page, 'cube-positions');
  await page.evaluate(() => {
    window.said = [];
    new MutationObserver(() => window.said.push(document.getElementById('explain-live').textContent)).observe(document.getElementById('explain-live'), { childList: true, characterData: true, subtree: true });
  });
  await step(page, 1);
  await step(page, 4);
  const said = await page.evaluate(() => window.said);
  expect(said).toHaveLength(2);
  expect(said[0]).toMatch(/^Step 2 of 5, Twelve edges, twelve places\. /);
  expect(said[1]).toMatch(/^Step 5 of 5, Half of the pairings can never happen\. /);
  expect(await page.locator('#explain [aria-live]').count()).toBe(1);
});

test('a sequence that is empty or cannot be read is explained in words', async ({ page }) => {
  await page.goto('/#perm');
  await expect(page.locator('#part-cycles .big-number')).toBeVisible();
  const out = page.locator('#part-cycles .lesson-out');
  for (const [typed, says] of [['R Q', /Could not read that sequence/], ['', /Type a sequence first/], ['R4', /does nothing/]]) {
    await page.fill('#lesson-seq', typed);
    await page.click('#part-cycles button:has-text("Show the cycles")');
    await expect(out).toContainText(says);
    await expect(page.locator('#part-cycles .cycle-player')).toBeHidden();
  }
});

test('Watch says what each move does, and the sentence is true', async ({ page }) => {
  await PLAYERS.watch(page);
  const from = await page.evaluate(() => { const t = window.Watch.timeline; return t.startOf(t.segments[2]); });
  for (let k = from; k < from + 6; k++) {
    await page.evaluate((p) => window.Watch.player.seek(p), k);
    await at(page, k);
    const want = await page.evaluate((p) => { const t = window.Watch.timeline, b = t.beats[p]; return window.Say.move(t.stateAt(p), b.move, b.segment.pieces); }, k);
    await expect(page.locator('#watch-move')).toHaveText(want);
  }
  expect(await page.locator('[aria-live] #watch-move').count()).toBe(0);
});

test('on a phone the buttons stay on the screen at every step of a solve', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });      /* a jump and not a glide, a hundred times over */
  await PLAYERS.watch(page);
  const worst = await page.evaluate(async () => {
    const t = window.Watch.timeline, out = [];
    for (let p = 0; p <= t.length; p += 1) {
      window.Watch.player.seek(p);
      await new Promise((r) => { const wait = () => window.Watch.player.mode === 'rest' ? r() : requestAnimationFrame(wait); wait(); });
      out.push([Math.round(document.getElementById('watch-play').getBoundingClientRect().bottom), p]);
    }
    return out.sort((a, b) => b[0] - a[0])[0];
  });
  expect(worst[0], 'at beat ' + worst[1]).toBeLessThanOrEqual(844);
});

test('Space does what the Play button says, at the end of a lesson too', async ({ page }) => {
  await page.goto('/#lessons/corner-positions');
  await page.waitForFunction(() => window.Explainer.player);
  await page.locator('#explain-title').focus();
  await page.keyboard.press('End');
  await expect(page.locator('#explain-play')).toHaveText('Start again');
  await page.keyboard.press('Space');
  await expect(page.locator('#explain-count')).toHaveText('Step 1 of 5');
});
