// Follow along: a whole solve beside a real cube, and what it says when the real cube went another way.
const { test, expect } = require('@playwright/test');

const MIX = "B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L' B' R2 B2 F' D U";
async function begin(page, method = 'lbl', mix = MIX) {
  await page.goto('/#follow');
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  await page.evaluate(() => window.CubeologyApp.vectorsReady);
  await page.evaluate(([mix, how]) => window.Follow.begin({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: how }), [mix, method]);
  await expect(page.locator('#follow-head')).toHaveText('Start with a solved cube');
}
/* on to turn n of the whole run, saying yes at every check */
async function goTo(page, n) {
  for (let k = 0; k < 400 && await page.evaluate((to) => window.Follow.run.pos < to || window.Follow.run.mode === 'hold', n); k++) await page.keyboard.press('ArrowRight');
}
/* paints the cube a hand would hold after the turns so far with `did` in place of turn `at` (0 is the first), and asks */
async function paintSlip(page, at, did) {
  await page.getByRole('button', { name: 'Mine looks different' }).click();
  await expect(page.locator('#panel-enter')).toBeVisible();
  const facelets = await page.evaluate(([k, wrong]) => {
    const C = window.CubeEngine, r = window.Follow.run;
    let s = r.t.stateAt(0);
    for (let i = 0; i < r.pos; i++) { const m = i === k ? (wrong ? C.parse(wrong)[0] : null) : r.t.beats[i].move; if (m) s = C.applyMove(s, m); }
    return window.Beside.upright(s).join('');
  }, [at, did]);
  await send(page, facelets);
  return facelets;
}
async function send(page, facelets, go = 'Find my slip') {
  await page.fill('#facelets', facelets);
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await page.getByRole('button', { name: go, exact: true }).click();
}
const move = (page, k) => page.evaluate((i) => String(window.Follow.run.t.beats[i].move), k);

for (const method of ['lbl', 'speed']) {
  test('a whole solve with the keyboard, ' + method, async ({ page }) => {
    test.setTimeout(90_000);
    await begin(page, method);
    const t = await page.evaluate(() => ({ n: window.Follow.run.t.length, checks: window.Follow.run.checks }));
    expect(t.checks[0]).toBe(21);      /* right after the scramble */
    /* a slip is never looked for among too many turns */
    t.checks.concat(t.n).slice(1).forEach((c, i) => expect(c - t.checks[i]).toBeLessThanOrEqual(20));
    let checks = 0;
    for (let k = 0; k < 500; k++) {
      const mode = await page.evaluate(() => window.Follow.run.mode);
      if (mode === 'done') break;
      if (mode === 'check') { checks++; await expect(page.locator('#follow-say')).toContainText(' on top and '); }
      if (mode === 'move' && k % 15 === 1) {
        /* the big tile is the turn, and the cube is the one before it, turning into the one after */
        const p = await page.evaluate(() => { const r = window.Follow.run; return { move: String(r.t.beats[r.pos].move), after: r.t.stateAt(r.pos + 1).join('') }; });
        await expect(page.locator('.huge')).toHaveText(p.move);
        await expect.poll(() => page.evaluate(() => (window.Follow.view.busy() ? '' : window.Follow.view.state.join('')))).toBe(p.after);
      }
      await page.keyboard.press(k % 2 ? 'ArrowRight' : 'Enter');
    }
    expect(checks).toBe(t.checks.length);
    await expect(page.locator('#follow-head')).toHaveText('Solved');
    expect(await page.evaluate(() => window.CubeEngine.isSolved(window.Follow.view.state))).toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.locator('#follow-home')).toBeVisible();
  });
}

test('a tap anywhere goes on, a tap on the cube does not, and Back takes back a tap too many', async ({ page }) => {
  await begin(page);
  await page.locator('#follow-head').click();
  const box = await page.locator('#follow-stage').boundingBox();
  await page.mouse.click(box.x + box.width - 20, box.y + 20);
  expect(await page.evaluate(() => window.Follow.run.pos)).toBe(1);
  await page.locator('#follow-canvas').click();
  expect(await page.evaluate(() => window.Follow.run.pos)).toBe(1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  expect(await page.evaluate(() => window.Follow.run.pos)).toBe(0);
  await expect(page.locator('.top')).toBeHidden();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('.top')).toBeVisible();
});

test('a turn the other way is named, and can be undone', async ({ page }) => {
  await begin(page);
  await goTo(page, 20);
  const asked = await move(page, 15);      /* B' */
  expect(asked).toBe("B'");
  await paintSlip(page, 15, 'B');
  await expect(page.locator('#follow-head')).toHaveText('You turned B the other way');
  await expect(page.locator('#follow-where')).toHaveText('Turn 16 of 21 in Scramble, 5 turns ago');
  await expect(page.locator('#follow-say')).toContainText('only this one');
  await expect(page.locator('.slip-here')).toContainText('yours: B');
  await page.getByRole('button', { name: /^Undo \d+ turns and put it right$/ }).click();
  /* from the cube that went wrong, back to the slip, and then the rest of the solve as it was */
  const ok = await page.evaluate(() => { const t = window.Follow.run.t; return [window.CubeEngine.isSolved(t.stateAt(t.length)), t.segments[0].moves.length, String(t.segments[1].moves[0])]; });
  expect(ok).toEqual([true, 5, "B'"]);
});

test('a turn left out is named, and the solve can go on from the cube as it is', async ({ page }) => {
  await begin(page);
  await goTo(page, 19);
  const cube = await paintSlip(page, 12, null);
  await expect(page.locator('#follow-head')).toHaveText('You left out F');
  await page.getByRole('button', { name: 'Solve it from where it is' }).click();
  await expect(page.locator('#follow-head')).toHaveText('Hold your cube like this');
  const r = await page.evaluate(() => { const t = window.Follow.run.t; return [t.stateAt(0).join(''), window.CubeEngine.isSolved(t.stateAt(t.length))]; });
  expect(r).toEqual([cube, true]);
});

test('after a whole-cube turn in the solve, a slip is still found', async ({ page }) => {
  await begin(page, 'speed', "F R2 U' L D2 B' U R F2 L'");      /* its last algorithm begins with x */
  const at = await page.evaluate(() => { const b = window.Follow.run.t.beats; for (let k = 10; k < b.length - 4; k++) if ('xyz'.includes(b[k].move.base) && !'xyz'.includes(b[k + 2].move.base)) return k; return -1; });
  expect(at).toBeGreaterThan(10);
  await goTo(page, at + 4);
  const asked = await move(page, at + 2), wrong = asked.endsWith('2') ? asked[0] : (asked.endsWith("'") ? asked[0] : asked + "'");
  await paintSlip(page, at + 2, wrong);
  await expect(page.locator('#follow-place')).toContainText('yours: ' + wrong);
});

test('a cube that is fine, behind, or ahead is told so', async ({ page }) => {
  await begin(page);
  await goTo(page, 10);
  const at = (k) => page.evaluate((i) => window.Follow.run.t.stateAt(i).join(''), k);
  await page.getByRole('button', { name: 'Mine looks different' }).click();
  await send(page, await at(10));
  await expect(page.locator('#follow-head')).toHaveText('That is the same cube');
  await page.getByRole('button', { name: 'Look at the stickers again' }).click();
  await send(page, await at(8));
  await expect(page.locator('#follow-head')).toHaveText('You are at turn 9');
  await page.getByRole('button', { name: 'Go on from there' }).click();
  expect(await page.evaluate(() => window.Follow.run.pos)).toBe(8);
});

test('a twisted corner is not called a slip, and two slips are not called one', async ({ page }) => {
  await begin(page);
  await goTo(page, 18);
  await page.getByRole('button', { name: 'Mine looks different' }).click();
  await send(page, await page.evaluate(() => { const C = window.CubeEngine, s = window.Follow.run.t.stateAt(18).slice(), c = C.CORNER_FACELETS[0], t = s[c[0]]; s[c[0]] = s[c[2]]; s[c[2]] = s[c[1]]; s[c[1]] = t; return s.join(''); }));
  await expect(page.locator('#follow-head')).toHaveText('No turn can do this');
  await page.getByRole('button', { name: 'Look at the stickers again' }).click();
  await send(page, await page.evaluate(() => { const C = window.CubeEngine, b = window.Follow.run.t.beats; let s = C.solved(); for (let k = 0; k < 18; k++) s = C.applyMove(s, k === 3 || k === 11 ? C.parse("F'")[0] : b[k].move); return s.join(''); }));
  await expect(page.locator('#follow-head')).toHaveText('More than one turn went differently');
});

test('a cube painted under Enter your cube can be followed, and so can the one in Watch', async ({ page }) => {
  await page.goto('/#enter');
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  await page.fill('#facelets', await page.evaluate(() => window.CubeEngine.after('R U F').join('')));
  await page.getByRole('button', { name: 'Read', exact: true }).click();
  await page.getByRole('button', { name: 'Follow along on my cube' }).click();
  await expect(page.locator('#follow-head')).toHaveText('Hold your cube like this');
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.getByRole('button', { name: 'My cube is mixed up already' }).click();
  await send(page, await page.evaluate(() => window.CubeEngine.after('R U').join('')), 'Follow along');
  await expect(page.locator('#follow-head')).toHaveText('Hold your cube like this');
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.goto('/#watch');
  await page.evaluate((mix) => window.Watch.show({ start: window.CubeEngine.solved(), scramble: window.CubeEngine.parse(mix), method: 'lbl' }), MIX);
  await page.getByRole('button', { name: 'Do it on your own cube' }).click();
  await expect(page.locator('#follow-head')).toHaveText('Start with a solved cube');
  expect(await page.evaluate(() => window.Follow.run.t.segments[0].moves.join(' '))).toBe(MIX);
});

test('the screen is asked to stay on, and let go afterwards', async ({ page }) => {
  await page.addInitScript(() => {
    window.locks = [];
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { locks.push('on'); return { addEventListener() {}, release: async () => { locks.push('off'); } }; } } });
  });
  await begin(page);
  await page.getByRole('button', { name: 'Stop' }).click();
  expect(await page.evaluate(() => window.locks)).toEqual(['on', 'off']);
});
