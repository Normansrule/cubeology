// The Train screen: every drill opens, works from the keyboard, says only what is true, and stops when it is left.
const { test, expect } = require('@playwright/test');

const DRILLS = ['next', 'cases', 'name', 'cross', 'look', 'round'];
const head = (page) => page.locator('#drill-head');
const button = (page, name) => page.locator('#drill-choices').getByRole('button', { name, exact: true });
const state = (page) => page.evaluate(() => window.Trainer.view.state.join(''));
const ready = (page) => page.waitForFunction(() => window.CubeologyApp && window.CubeologyApp.engineReady());
async function open(page, id) {
  await page.goto('/#train/' + id);
  await ready(page);
  await page.waitForFunction(() => window.Trainer.open && document.getElementById('drill-choices').children.length > 0);
}
/* turns by the letter keys, one after another, and then the cube at rest */
async function turn(page, moves) {
  for (const m of moves) for (let k = 0; k < (m.endsWith('2') ? 2 : 1); k++) await page.keyboard.press((m.endsWith("'") ? 'Shift+' : '') + m[0].toLowerCase());
  await page.waitForFunction(() => !window.Trainer.view.busy());
}
const quick = (page) => page.evaluate(() => { window.Trainer.view.speed = 0; });

test('both tracks are listed, and every drill opens by click, by keyboard, and by address', async ({ page }) => {
  await page.goto('/#train');
  await expect(page.locator('#train-new .way')).toHaveCount(2);
  await expect(page.locator('#train-fast .way')).toHaveCount(6);
  for (const [i, id] of DRILLS.entries()) {
    const link = page.locator('a[href="#train/' + id + '"]');
    if (i % 2) await link.click(); else await link.press('Enter');
    await expect(page.locator('#drill')).toBeVisible();
    await expect(page.locator('#drill-title')).toBeFocused();
    await expect(head(page)).not.toHaveText('');
    await page.goBack();
    await expect(page.locator('#train-home')).toBeVisible();
    await expect(page.locator('#drill')).toBeHidden();
  }
});

test('the old algorithm list is still there', async ({ page, request }) => {
  const { algs } = await (await request.get('/vectors/trainer-algs.json')).json();
  await page.goto('/#train');
  await expect(page.locator('#train-list .card')).toHaveCount(algs.length);
});

test('turn keys go to the screen in front', async ({ page }) => {
  await open(page, 'next');
  const yours = () => page.evaluate(() => window.CubeologyApp.view.state.join(''));
  const before = [await state(page), await yours()];
  await turn(page, ['R']);
  expect(await state(page)).not.toBe(before[0]);
  expect(await yours()).toBe(before[1]);
  await page.goto('/#cube');
  await expect(page.locator('#panel-cube')).toBeVisible();
  await page.keyboard.press('r');
  await page.waitForFunction((b) => window.CubeologyApp.view.state.join('') !== b, before[1]);
});

test('leaving stops everything, and coming back is a clean start', async ({ page }) => {
  await open(page, 'cases');
  await expect(page.locator('#drill-clock')).toHaveText(/^\d/);
  await page.click('.areas a[href="#methods"]');
  await expect(page.locator('#panel-methods')).toBeVisible();
  expect(await page.evaluate(() => [window.Trainer.open, window.Trainer.stage.clock.running])).toEqual([null, false]);
  await page.click('.areas a[href="#train"]');
  await expect(page.locator('#train-home')).toBeVisible();
  await expect(page.locator('#drill-clock')).toHaveText('');
});

test('without the engine, the drills that need it say so and the rest work', async ({ page }) => {
  await page.route('**/cube_wasm.wasm', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/#train');
  await expect(page.locator('a[href="#train/cross"] .way-closed')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('a[href="#train/next"] .way-closed')).toHaveCount(1);
  await expect(page.locator('a[href="#train/next"] .way-closed')).toBeHidden();
  await page.click('a[href="#train/cross"]');
  await expect(head(page)).toHaveText('This one needs the solving engine');
  await page.goBack();
  await page.click('a[href="#train/next"]');
  await expect(button(page, 'Which piece?')).toBeVisible();
});

/* ---------- your next move ---------- */
test('the three hints come in order, and each is true of the cube', async ({ page }) => {
  await open(page, 'next');
  const step = await page.evaluate(() => window.CubeStages.solve(window.Trainer.view.state, 'lbl').steps[0]);
  const words = await page.evaluate((p) => ({ name: window.Say.piece(p), at: window.Say.place(window.Trainer.view.state, p), home: window.Say.place(window.CubeEngine.solved(), p) }), step.pieces[0]);
  await button(page, 'Which piece?').press('Enter');
  await expect(page.locator('#drill-say')).toContainText(words.name + '. It is lit, at the ' + words.at);
  expect(await page.evaluate(() => window.Trainer.view.lit)).toEqual(step.pieces);
  await button(page, 'Where does it go?').press('Enter');
  await expect(page.locator('#drill-say')).toContainText(words.home);
  await button(page, 'What is the first turn?').press('Enter');
  await expect(page.locator('#drill-say')).toContainText(new RegExp('^' + step.moves[0].replace("'", '′') + ' turns'));
  await expect(button(page, 'What is the next turn?')).toBeFocused();
});

test('a whole solve, from hints alone', async ({ page }) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'next');
  for (let k = 0; k < 40 && !(await button(page, 'Another cube').count()); k++) {
    await button(page, 'Which piece?').or(button(page, 'Which pieces?')).click();
    await button(page, 'Where does it go?').or(button(page, 'What do I do with them?')).click();
    await button(page, 'What is the first turn?').click();
    if (k % 2) {
      /* do the turns it says, one hint at a time */
      const want = await page.evaluate(() => window.CubeStages.solve(window.Trainer.view.state, 'lbl').steps[0].moves);
      await quick(page);
      await turn(page, want);
    } else {
      await button(page, 'Show me the rest').click();
      await page.waitForFunction(() => window.Trainer.playing);
      await page.evaluate(() => window.Trainer.playing.end());
      await button(page, 'Next step').click();
    }
  }
  await expect(head(page)).toHaveText('You solved it');
  expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Trainer.view.state))).toBe(true);
});

test('wrong turns are never a dead end', async ({ page }) => {
  /* always the same cube: on some others these turns happen to bring an edge home, and then they are not wrong */
  await page.addInitScript(() => { crypto.getRandomValues = (a) => a.fill(7); });
  await open(page, 'next');
  await quick(page);
  const start = await state(page);
  const wrong = ['D', 'B', 'L2', 'D'];
  await turn(page, wrong);
  for (const name of ['Which piece?', 'Where does it go?', 'What is the first turn?']) if (await button(page, name).count()) await button(page, name).click();
  await expect(page.locator('#drill-say')).toContainText('another way');
  await button(page, 'Undo this step').click();
  await expect(page.locator('#drill-say')).toHaveText('Back to the start of this step.');
  expect(await state(page)).toBe(start);
  await turn(page, wrong);
  const here = await state(page);
  await button(page, 'Carry on from here').click();
  expect(await state(page)).toBe(here);
  await expect(button(page, 'Which piece?')).toBeEnabled();
});

/* ---------- the case drill ---------- */
const solution = (page) => page.evaluate(() => {
  const l = window.Speed.lastLayer(window.Trainer.view.state, window.CubeologyApp.library());
  return { orient: l.oll && l.oll.name, permute: l.pll && l.pll.name, moves: (l.oll || l.pll).moves };
});
test('a case can be solved on the screen, and is named afterwards', async ({ page }) => {
  await open(page, 'cases');
  await page.selectOption('#drill-options select >> nth=0', 'case:permute/T');
  await quick(page);
  await expect(page.locator('.drill-caption')).not.toContainText('T-perm');
  const s = await solution(page);
  expect(s.permute).toBe('T');
  await turn(page, s.moves);
  await expect(head(page)).toHaveText('The T-perm');
  await expect(page.locator('#drill-say')).toContainText(/^\d+\.\d\d seconds and \d+ turns\.$/);
  await page.getByText('How you are doing, case by case').click();
  await expect(page.locator('#drill-extra tbody tr')).toHaveText(/^T10\d+\.\d\d$/);
});

test('the turns to do on a real cube set up the case it shows, and a held key is one press', async ({ page }) => {
  await open(page, 'cases');
  await page.selectOption('#drill-options select >> nth=1', 'mine');
  await expect(button(page, 'Start the clock')).toBeVisible();
  const moves = (await page.locator('#drill-panel .drill-tiles').getAttribute('aria-label')).split(': ')[1];
  expect(await state(page)).toBe(await page.evaluate(() => window.CubeEngine.solved().join('')));
  await button(page, 'Show me how it should look').click();
  expect(await state(page)).toBe(await page.evaluate((m) => window.CubeEngine.after(window.CubeEngine.parse(m)).join(''), moves));
  await button(page, 'Start the clock').focus();
  await page.keyboard.down('Enter');
  for (let k = 0; k < 4; k++) await page.keyboard.down('Enter');      /* what a held key sends */
  await expect(button(page, 'Stop')).toBeFocused();
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await expect(head(page)).toHaveText('Did you solve it?');
  await button(page, 'Missed it').click();
  await expect(page.locator('#drill-where')).toHaveText('Missed');
});

test('only the ones that were missed come back', async ({ page }) => {
  await open(page, 'cases');
  await page.selectOption('#drill-options select >> nth=0', 'missed');
  await expect(head(page)).toHaveText('Nothing is waiting');
  await page.selectOption('#drill-options select >> nth=0', 'all');
  const s = await solution(page);
  await button(page, 'Show the algorithm').click();
  await page.selectOption('#drill-options select >> nth=0', 'missed');
  const again = await solution(page);
  expect(again.orient || again.permute).toBe(s.orient || s.permute);
});

test('answers that come late are dropped', async ({ page }) => {
  await open(page, 'cases');
  await page.selectOption('#drill-options select >> nth=1', 'mine');
  await expect(button(page, 'Another case')).toBeVisible();
  const box = page.locator('#drill-options select').nth(0);
  await box.evaluate((e) => { for (const v of ['all', 'set:orient', 'set:permute', 'all', 'case:permute/H']) { e.value = v; e.dispatchEvent(new Event('change')); } });
  await expect(button(page, 'Start the clock')).toBeVisible();
  await expect(page.locator('#drill-panel .drill-tiles')).toHaveCount(1);
  await button(page, 'Show me how it should look').click();
  expect((await solution(page)).permute).toBe('H');
});

/* ---------- the cross ---------- */
test('a cross made in more turns is set beside the best one', async ({ page }) => {
  await open(page, 'cross');
  await expect(head(page)).toHaveText('This cross takes 3 turns');
  await quick(page);
  const best = await page.evaluate(() => window.CubeStages.crossBest(window.Trainer.view.state, 1)[0]);
  /* turns that lead nowhere first */
  await turn(page, ['U', 'R', "R'", "U'"]);
  await turn(page, ["L", "R", "L'", "R'"].concat(best));
  await expect(head(page)).toHaveText(/^(You took \d+\. The best is 3|You found a best one: 3 turns)$/);
  await button(page, 'Another cross').click();
  await expect(head(page)).toHaveText('This cross takes 3 turns');
  const start = await page.evaluate(() => window.CubeStages.crossBest(window.Trainer.view.state, 1)[0]);
  await page.fill('#cross-typed', 'U');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('#cross-said')).toContainText('Not home: the white and');
  await page.fill('#cross-typed', start.join(' '));
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(head(page)).toHaveText('You found a best one: 3 turns');
  await page.locator('#drill-play').click();
  await page.waitForFunction(() => window.Trainer.playing.pos === 3);
  expect(await page.evaluate(() => window.CubeStages.crossDistance(window.Trainer.view.state))).toBe(0);
});

/* ---------- name the case, and look ahead ---------- */
test('naming a case: the keys answer, and the cube holds still until then', async ({ page }) => {
  await open(page, 'name');
  const right = (await solution(page)).permute;
  const yaw = () => page.evaluate(() => window.Trainer.view.yaw);
  const before = await yaw(), box = await page.locator('#drill-canvas').boundingBox();
  const drag = async () => { await page.mouse.move(box.x + 100, box.y + 100); await page.mouse.down(); await page.mouse.move(box.x + 200, box.y + 100); await page.mouse.up(); };
  await drag();
  expect(await yaw()).toBe(before);
  const names = await page.locator('#drill-choices button').allTextContents();
  expect(names.filter((n) => n.slice(1) === right + '-perm')).toHaveLength(1);
  await page.keyboard.press(String(names.findIndex((n) => n.slice(1) === right + '-perm') + 1));
  await expect(head(page)).toHaveText('It is the ' + right + '-perm');
  await expect(page.locator('#drill-where')).toHaveText('Right');
  await drag();
  expect(await yaw()).not.toBe(before);
  await button(page, 'Next').click();
  const next = (await solution(page)).permute, all = await page.locator('#drill-choices button').allTextContents();
  await page.keyboard.press(String(all.findIndex((n) => n.slice(1) !== next + '-perm') + 1));
  await expect(page.locator('#drill-where')).toHaveText('Not this time');
  await expect(head(page)).toHaveText('It is the ' + next + '-perm');
});

test('naming a case against the clock runs out', async ({ page }) => {
  await open(page, 'name');
  await page.selectOption('#drill-options select', '2');
  await expect(page.locator('#drill-where')).toHaveText('Out of time', { timeout: 5000 });
});

test('look ahead asks once the cube has stopped, and the answer is where the piece is', async ({ page }) => {
  await page.goto('/#train/look');
  await ready(page);
  await expect(head(page)).toHaveText('Follow the lit piece');
  const piece = await page.evaluate(() => window.Trainer.view.lit[0]);
  await expect(head(page)).toHaveText('Where is it now?', { timeout: 15_000 });
  const at = await page.evaluate((p) => window.Say.place(window.Trainer.view.state, p), piece);
  const names = (await page.locator('#drill-choices button').allTextContents()).map((n) => n.slice(1));
  expect(new Set(names).size).toBe(4);
  await page.keyboard.press(String(names.indexOf(at) + 1));
  await expect(page.locator('#drill-where')).toHaveText('Right');
  await expect(head(page)).toHaveText('It is at the ' + at);
});

/* ---------- a round ---------- */
test('one start and one stop: a held Space, a double tap, and a stop too soon', async ({ page }) => {
  await open(page, 'round');
  await button(page, 'Start inspection').click();
  await page.keyboard.down('Space');
  for (let k = 0; k < 5; k++) await page.keyboard.down('Space');
  await expect(page.locator('.hold')).toHaveText('Let go to start');
  await page.keyboard.up('Space');
  await expect(head(page)).toHaveText('Solve it');
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
  await expect(head(page)).toHaveText('How did it end?');
  const time = await page.locator('#drill-clock').textContent();
  await page.keyboard.press('Space');
  await expect(page.locator('#drill-clock')).toHaveText(time);
  await button(page, 'One turn away').click();
  await expect(page.locator('#drill-say')).toHaveText('That is with 2 seconds added.');
  expect(await page.evaluate(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); return document.getElementById('drill-where').textContent; })).toBe('Solve 1 of 5');
});

test('a press within a moment of starting does not stop the clock, and a tap anywhere does', async ({ page }) => {
  await open(page, 'round');
  await button(page, 'Start inspection').click();
  const early = await page.evaluate(() => {
    const key = (type) => document.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true }));
    key('keydown'); key('keyup'); key('keydown'); key('keyup');
    return document.getElementById('drill-head').textContent;
  });
  expect(early).toBe('Solve it');
  await page.waitForTimeout(120);
  await page.locator('#drill-canvas').click();
  await expect(head(page)).toHaveText('How did it end?');
});

test('five solves make an average, with the best and the worst left out', async ({ page }) => {
  await open(page, 'round');
  for (let k = 0; k < 5; k++) {
    await button(page, 'Start inspection').click();
    await page.keyboard.press('Space');
    await page.waitForTimeout(80 + 60 * k);
    await page.keyboard.press('Space');
    await page.keyboard.press(k === 2 ? '3' : '1');
    if (k < 4) await button(page, 'Next solve').click();
  }
  await expect(page.locator('#drill-where')).toHaveText('Your average of five');
  await expect(page.locator('.scores li')).toHaveCount(5);
  await expect(page.locator('.scores li').nth(2)).toHaveText('DNFworst, left out');
  await expect(page.locator('.scores span', { hasText: 'best, left out' })).toHaveCount(1);
  const round = await page.evaluate(() => { const r = window.Keep.read('rounds')[0]; return [r.average, window.Practice.averageOf5(r.results).ms]; });
  expect(round[0]).toBe(round[1]);
});

test('today’s scramble is the same one for everybody with this version', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const a = await page.evaluate(() => window.CubeBackend.ask('scramble', { seed: '20261229' }));
  expect(a.scramble).toBe("D B2 R2 U2 L2 D' L2 U F2 L2 F' R U R2 D2 B2 U' R2 B L R2");
  await page.goto('/#train/round');
  await page.selectOption('#drill-options select', 'today');
  const label = await page.locator('#drill-panel .drill-tiles').getAttribute('aria-label');
  expect(label).toBe('The scramble: ' + await page.evaluate(() => window.CubeBackend.ask('scramble', { seed: window.Practice.daySeed(new Date()) }).then((x) => x.scramble)));
});

/* ---------- saving ---------- */
test('nothing is stored until it is asked for, and turning it off deletes it', async ({ page }) => {
  for (const id of DRILLS) await open(page, id === 'look' ? 'name' : id);
  await open(page, 'cases');
  await button(page, 'Show the algorithm').click();
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /practice/.test(k)))).toEqual([]);
  await page.locator('.explain-top a[href="#train"]').click();
  await page.check('#keep-on');
  await expect(page.locator('#keep-say')).toContainText('1 result');
  await page.reload();
  await expect(page.locator('#keep-on')).toBeChecked();
  await page.uncheck('#keep-on');
  expect(await page.evaluate(() => localStorage.getItem('cubeology.practice'))).toBe(null);
});

test('“What I need most” appears only once the choice looks at the history', async ({ page }) => {
  await open(page, 'cases');
  await expect(page.locator('option[value="need"]')).toHaveCount(0);
  await page.goto('/#train');
  await page.evaluate(() => { window.Practice.pickCase = (history, ids) => ids[3]; });
  await page.click('a[href="#train/cases"]');
  await expect(page.locator('option[value="need"]')).toHaveCount(1);
});

/* ---------- small screens ---------- */
test('nothing is cut off or scrolls sideways at 320 pixels wide', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const id of [''].concat(DRILLS)) {
    await page.goto('/#train' + (id && '/' + id));
    if (id) await page.waitForFunction(() => document.getElementById('drill-choices').children.length || document.getElementById('drill-head').textContent);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(320);
    const small = await page.evaluate(() => [...document.querySelectorAll('#drill button, #drill select')].filter((b) => b.offsetParent && (b.offsetHeight < 40 || b.offsetWidth < 40)).map((b) => b.textContent + ' ' + b.offsetWidth + 'x' + b.offsetHeight));
    expect(small, id).toEqual([]);
  }
});
