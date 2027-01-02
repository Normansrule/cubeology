// Watch together: turning the cube mid-solve, links, reading aloud, the race, and the solve doctor.
const { test, expect } = require('@playwright/test');

const MIX = "B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L' B' R2 B2 F' D U";
async function ready(page, hash) {
  await page.goto('/' + (hash || ''));
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  await page.evaluate(() => window.CubeologyApp.vectorsReady);
}
const rest = (page) => page.waitForFunction(() => window.Watch.player && window.Watch.player.mode === 'rest' && !window.Watch.player.playing);
/* a solve of MIX that is open and at rest at beat `at` */
async function open(page, method, at) {
  await ready(page);
  await page.selectOption('#watch-method', method);
  await page.evaluate(([mix, how]) => window.Watch.show({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: how }), [MIX, method]);
  await page.waitForFunction(() => window.Watch.player);
  await page.evaluate((k) => window.Watch.player.seek(k), at);
  await page.waitForFunction((k) => window.Watch.player.pos === k && window.Watch.player.mode === 'rest', at);
}
/* the cube on screen, the story, and that every turn on the strip leads from the start to a solved cube */
const story = (page) => page.evaluate(() => {
  const t = window.Watch.timeline, C = window.CubeEngine;
  return { pos: window.Watch.player.pos, state: t.stateAt(window.Watch.player.pos).join(''), shown: window.Watch.view.state.join(''), ends: C.isSolved(t.stateAt(t.length)),
    yours: t.segments.filter((s) => s.kind === 'yours').map((s) => s.moves.join(' ')), past: t.segments.filter((s) => s.past).length, moves: t.beats.map((b) => String(b.move || '-')).join(' ') };
});

test.describe('turning the cube in the middle', () => {
  for (const method of ['lbl', 'speed', 'cfop', 'short']) {
    test('the computer carries on from there, ' + method, async ({ page }) => {
      await open(page, method, 27);
      const before = await story(page);
      await page.click('#btn-watch-turn');
      await page.click('#watch-pad button[aria-label^="R, "]');
      await page.waitForFunction(() => window.Watch.timeline.segments.some((s) => s.kind === 'yours'));
      await rest(page);
      const after = await story(page);
      expect(after.pos).toBe(28);
      expect(after.yours).toEqual(['R']);
      expect(after.ends).toBe(true);
      expect(after.state).toBe(after.shown);
      expect(after.state).toBe(await page.evaluate((s) => window.CubeEngine.apply(s.split(''), 'R').join(''), before.state));
      expect(after.moves.split(' ').slice(0, 27)).toEqual(before.moves.split(' ').slice(0, 27));
      await expect(page.locator('#watch-note')).toContainText('You turned R.');
      /* only the computer's new moves are counted */
      const left = await page.evaluate(() => { const t = window.Watch.timeline; return window.CubeEngine.length(t.segments.filter((s) => s.kind === 'solve' && !s.past).flatMap((s) => s.moves)); });
      await expect(page.locator('#watch-note')).toContainText(left + ' move');
      await page.evaluate(() => window.Watch.player.end()); await rest(page);
      await expect(page.locator('#watch-head')).toHaveText('Solved in ' + left + ' moves after yours');
    });
  }

  test('keys turn it only while that is on, quick turns join up, and Backspace turns back', async ({ page }) => {
    await open(page, 'lbl', 25);
    await page.keyboard.press('r');
    expect((await story(page)).yours).toEqual([]);
    await page.click('#btn-watch-turn');
    await page.keyboard.press('r'); await page.keyboard.press('Shift+U'); await page.keyboard.press('f');
    await rest(page);
    const s = await story(page);
    expect(s.yours).toEqual(["R U' F"]); expect(s.pos).toBe(28); expect(s.state).toBe(s.shown);
    await page.keyboard.press('Backspace'); await rest(page);
    expect((await story(page)).yours).toEqual(["R U' F F'"]);
  });

  test('turns in two places, then going back before the second writes over it', async ({ page }) => {
    await open(page, 'lbl', 25);
    await page.click('#btn-watch-turn');
    await page.keyboard.press('r'); await rest(page);
    await page.evaluate(() => window.Watch.player.seek(33)); await rest(page);
    await page.keyboard.press('f'); await rest(page);
    expect((await story(page)).yours).toEqual(['R', 'F']);
    await page.evaluate(() => window.Watch.player.seek(30)); await rest(page);
    await page.keyboard.press('b'); await rest(page);
    const s = await story(page);
    expect(s.yours).toEqual(['R', 'B']); expect(s.ends).toBe(true); expect(s.state).toBe(s.shown);
  });

  test('a turn during the scramble, and a turn that finishes the solve', async ({ page }) => {
    await open(page, 'lbl', 5);
    await page.click('#btn-watch-turn');
    await page.keyboard.press('r'); await rest(page);
    expect((await story(page)).ends).toBe(true);
    /* the last move of the solve, done by the person */
    const last = await page.evaluate(() => { const t = window.Watch.timeline; window.Watch.player.seek(t.length - 1); return String(t.beats[t.length - 1].move); });
    await rest(page);
    await page.click('#watch-pad button[aria-label^="' + last + ', "]'); await rest(page);
    await expect(page.locator('#watch-head')).toHaveText('You solved it yourself');
    await expect(page.locator('#watch-count')).toHaveText('Solved');
  });

  test('another way of solving keeps what the person did', async ({ page }) => {
    await open(page, 'lbl', 30);
    await page.click('#btn-watch-turn');
    await page.keyboard.press('r'); await rest(page);
    await page.selectOption('#watch-method', 'short');
    await page.waitForFunction(() => window.Watch.timeline && window.Watch.timeline.segments.some((s) => s.id === 'short'));
    const s = await story(page);
    expect(s.yours).toEqual(['R']); expect(s.ends).toBe(true);
  });
});

test.describe('a link to this moment', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });
  for (const method of ['lbl', 'speed', 'short']) {
    test('brings back the same cube, the same place, and the turns made on the way, ' + method, async ({ page, context }) => {
      await open(page, method, 26);
      await page.click('#btn-watch-turn');
      await page.keyboard.press('r'); await rest(page);
      await page.evaluate(() => window.Watch.player.seek(31)); await rest(page);
      await page.keyboard.press('Shift+F'); await rest(page);
      await page.evaluate(() => window.Watch.player.seek(35)); await rest(page);
      const was = await story(page);
      await page.click('#btn-watch-link');
      await expect(page.locator('#watch-note')).toContainText('Link copied.');
      const url = await page.evaluate(() => navigator.clipboard.readText());
      const other = await context.newPage();
      await other.goto(url);
      await other.waitForFunction(() => window.Watch.timeline);
      await rest(other);
      expect(await story(other)).toEqual(was);
      await expect(other.locator('#watch-method')).toHaveValue(method);
      /* and pasted over a page that is open already */
      await page.evaluate(() => window.Watch.player.seek(2)); await rest(page);
      await page.evaluate((h) => { location.hash = h; }, new URL(url).hash);
      await page.waitForFunction(() => window.Watch.player && window.Watch.player.pos === 35);
      expect(await story(page)).toEqual(was);
      await page.click('#btn-watch-new');
      await expect(page).toHaveURL(/#watch$/);
    });
  }

  test('a link that was cut short opens the plain screen and says so', async ({ page }) => {
    await page.goto('/#watch/lbl/12/_');
    await expect(page.locator('#watch-note')).toHaveText('That link is not complete, so here is the start instead.');
    await expect(page.getByRole('button', { name: 'Scramble and solve' })).toBeVisible();
  });

  test('without a clipboard the link is there to copy by hand', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined }); });
    await open(page, 'lbl', 24);
    await page.click('#btn-watch-link');
    await expect(page.locator('#watch-link')).toBeFocused();
    await expect(page.locator('#watch-link')).toHaveValue(/#watch\/lbl\/24\/_\/B2D2U-/);
  });
});

test.describe('read aloud', () => {
  /* a voice that says nothing and finishes when the test says so */
  const voices = (list) => `
    window.spoken = []; window.used = [];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => ${JSON.stringify(list)}, cancel() {}, speak(u) { spoken.push(u.text); used.push(u.voice.name); window.finish = () => u.onend(); } } });`;
  const FAR = { name: 'Far away', lang: 'en-US', localService: false, default: true }, NEAR = { name: 'On this device', lang: 'en-GB', localService: true };

  test('uses a voice on the device, and the cube waits for the sentence', async ({ page }) => {
    await page.addInitScript(voices([FAR, { name: 'Anna', lang: 'de-DE', localService: true }, NEAR]));
    await open(page, 'lbl', 21);
    await page.click('#btn-watch-aloud');
    await expect(page.locator('#btn-watch-aloud')).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(() => { const t = window.Watch.timeline, s = t.segments.find((x) => x.kind === 'solve'); window.Watch.player.seek(t.startOf(s)); }); await rest(page);
    await page.click('#watch-play');
    await page.waitForFunction(() => window.spoken.length === 1);
    expect(await page.evaluate(() => window.used)).toEqual(['On this device']);
    expect(await page.evaluate(() => window.spoken[0])).toBe(await page.evaluate(() => { const s = window.Watch.timeline.segmentAt(window.Watch.player.pos); return window.Beside.speakable(s.title + '. ' + s.why); }));
    const at = await page.evaluate(() => window.Watch.player.pos);
    await page.waitForTimeout(2300);      /* longer than the usual pause before a step */
    expect(await page.evaluate(() => window.Watch.player.pos)).toBe(at);
    await page.evaluate(() => window.finish());
    await page.waitForFunction((k) => window.Watch.player.pos > k, at);
    /* switched off while it is talking, the cube does not wait for the rest */
    await page.evaluate(() => window.Watch.player.nextStep()); await rest(page);
    await page.click('#watch-play'); await page.waitForFunction(() => window.Watch.player.mode === 'hold');
    await page.click('#btn-watch-aloud');
    await page.waitForFunction(() => window.Watch.player.mode === 'turn');
  });

  test('step by step, it reads the move', async ({ page }) => {
    await page.addInitScript(voices([NEAR]));
    await open(page, 'lbl', 3);
    await page.click('#btn-watch-aloud');
    await page.click('#watch-next');
    expect(await page.evaluate(() => window.spoken.pop())).toBe('B two turns the back half way round.');
  });

  test('says so when the only voices would send the words away', async ({ page }) => {
    await page.addInitScript(voices([FAR]));
    await open(page, 'lbl', 3);
    await page.click('#btn-watch-aloud');
    await expect(page.locator('#watch-note')).toContainText('no English voice stored on the device');
    await expect(page.locator('#btn-watch-aloud')).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('the race', () => {
  const settled = (page) => page.waitForFunction(() => window.Race.player && window.Race.player.mode === 'rest');
  async function race(page) {
    await ready(page, '#race');
    await page.evaluate((mix) => window.Race.show(window.CubeEngine.parse(mix)), MIX);
    await page.waitForFunction(() => window.Race.player);
  }

  test('one scramble, one turn a beat, and every cube gets home after its own count', async ({ page }) => {
    await race(page);
    const n = await page.evaluate(() => window.Race.lanes.map((l) => l.n));
    expect(n[2]).toBeLessThan(n[1]); expect(n[1]).toBeLessThan(n[0]);
    /* the counts are the ones Watch gives for the same scramble */
    expect(n).toEqual(await page.evaluate(async (mix) => Promise.all(['lbl', 'speed', 'short'].map((how) => new Promise((done) => window.Watch.solve(window.CubeEngine.after(mix), how, (r) => done(window.CubeEngine.length(r.steps.flatMap((s) => s.moves))))))), MIX));
    for (const at of [0, 1, n[2] - 1, n[2], n[1], n[0]]) {
      await page.evaluate((k) => window.Race.player.seek(k), at); await settled(page);
      expect(await page.evaluate(() => window.Race.lanes.map((l) => window.CubeEngine.isSolved(l.view.state)))).toEqual(n.map((m) => at >= m));
      expect(await page.locator('.race-count strong').allTextContents()).toEqual(n.map((m) => String(Math.max(0, m - at))));
    }
    await expect(page.locator('#race-say')).toContainText('All three are home.');
    /* the tracks are to one scale */
    const w = await page.locator('.race-track').evaluateAll((t) => t.map((e) => e.getBoundingClientRect().width));
    expect(w[2] / w[0]).toBeCloseTo(n[2] / n[0], 1);
  });

  test('plays from one button, and by keyboard alone', async ({ page }) => {
    await ready(page, '#race');
    await page.locator('#race-start').press('Enter');
    await page.waitForFunction(() => window.Race.player && window.Race.player.playing && window.Race.player.pos > 1, null, { timeout: 20_000 });
    await page.keyboard.press('Space');
    await settled(page);
    const at = await page.evaluate(() => window.Race.player.pos);
    await page.keyboard.press('ArrowRight'); await settled(page);
    expect(await page.evaluate(() => window.Race.player.pos)).toBe(at + 1);
    await page.locator('#race-seek').focus(); await page.keyboard.press('End'); await settled(page);
    await expect(page.locator('#race-play')).toHaveText('Again');
  });

  test('a phone shows one cube, and the tracks choose which', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await race(page);
    await expect(page.locator('.race-lane:visible')).toHaveCount(1);
    await page.getByRole('button', { name: /The shortest found/ }).click();
    await expect(page.locator('.race-lane:visible h2')).toHaveText('The shortest found');
  });
});

test.describe('the solve doctor', () => {
  test('a published solve, stage by stage, and played back', async ({ page }) => {
    await ready(page, '#doctor');
    await page.getByRole('button', { name: 'Show me an example' }).click();
    await expect(page.locator('#doctor-head')).toHaveText('38 turns');
    await expect(page.locator('.doctor-table tbody th')).toHaveText(['Cross and the first pair', 'Pair 2', 'Pair 3', 'Pair 4', 'Last layer, all at once']);
    const turns = await page.locator('.doctor-turns strong').allTextContents();
    expect(turns.reduce((a, b) => a + Number(b), 0)).toBe(38);
    await page.evaluate(() => window.Doctor.player.end());
    await expect(page.locator('#doctor-count')).toHaveText('The end');
  });

  test('your last solve from Turn a cube, with the pauses', async ({ page }) => {
    await ready(page, '#cube');
    await page.click('#btn-scramble');
    await page.waitForFunction(() => !window.CubeologyApp.view.busy() && !window.CubeEngine.isSolved(window.CubeologyApp.view.state));
    await page.selectOption('#speed', '0');
    await page.evaluate(() => { const r = window.Speed.solve(window.CubeologyApp.view.state, window.CubeologyApp.library()); document.getElementById('notation').value = r.moves.join(' '); });
    await page.getByRole('button', { name: 'Do these moves' }).first().click();
    await expect(page.locator('#btn-solve-doctor')).toBeVisible({ timeout: 20_000 });
    await page.click('#btn-solve-doctor');
    await expect(page.locator('.doctor-table thead th')).toHaveText(['Stage', 'Your turns', 'Fewest', 'Extra', 'Pause before it']);
    await expect(page.locator('.doctor-table tbody td:last-child').nth(1)).toHaveText(/^\d+\.\d seconds$/);
    await page.goto('/#cube');
  });

  test('says what is wrong with what was written, and never guesses', async ({ page }) => {
    await ready(page, '#doctor');
    await page.getByRole('button', { name: 'Check this solve' }).click();
    await expect(page.locator('#doctor-error')).toContainText('Write the scramble first');
    await page.fill('#doctor-scramble', 'R U F'); await page.fill('#doctor-solve', 'R Q');
    await page.getByRole('button', { name: 'Check this solve' }).click();
    await expect(page.locator('#doctor-error')).toContainText('Could not read the solve');
    await page.fill('#doctor-solve', "F' U' R'");
    await page.getByRole('button', { name: 'Check this solve' }).click();
    await expect(page.locator('#doctor-say')).toContainText('do not build a cross first');
    await expect(page.locator('.doctor-table')).toHaveCount(0);
    await page.fill('#doctor-solve', "F' U'");
    await page.getByRole('button', { name: 'Check this solve' }).click();
    await expect(page.locator('#doctor-head')).toHaveText('2 turns, and the cube is not solved');
    await page.getByRole('button', { name: 'Bring my last solve' }).click();
    await expect(page.locator('#doctor-error')).toContainText('There is no solve to bring yet');
  });
});

for (const width of [320, 390]) {
  test('nothing runs off a screen ' + width + ' wide', async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    const fits = async (what) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), what).toBe(0);
    await open(page, 'lbl', 25); await page.click('#btn-watch-turn'); await fits('watch');
    await page.evaluate((mix) => { location.hash = '#race'; window.Race.show(window.CubeEngine.parse(mix)); }, MIX); await page.waitForFunction(() => window.Race.player); await fits('race');
    await page.evaluate(() => { location.hash = '#doctor'; }); await page.getByRole('button', { name: 'Show me an example' }).click(); await expect(page.locator('.doctor-table')).toBeVisible(); await fits('doctor');
    await page.evaluate((mix) => window.Follow.begin({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: 'lbl' }), MIX); await expect(page.locator('#follow-play')).toBeVisible(); await fits('follow');
  });
}
