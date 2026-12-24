// How quickly the page appears and how little work a turning cube costs, on a processor slowed four times to stand in for
// a phone. A test machine has no graphics chip, so there the processor also paints the cube, and that shows up as time in
// drawImage. A real phone or computer hands that part to its graphics chip, so it is timed apart and only Cubeology's own
// work has a limit. Whether a given screen holds 60 frames a second has to be seen on that screen.
const { test, expect } = require('@playwright/test');

async function slowed(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

test('the first picture comes within a second', async ({ page }) => {
  await slowed(page);
  await page.goto('/');
  const paint = await page.evaluate(() => new Promise((done) => {
    new PerformanceObserver((list) => { const e = list.getEntriesByName('first-contentful-paint')[0]; if (e) done(e.startTime); }).observe({ type: 'paint', buffered: true });
  }));
  console.log('first contentful paint: ' + Math.round(paint) + ' ms');
  expect(paint).toBeLessThan(1000);
});

test('a playing solve leaves the page free', async ({ page }) => {
  await page.addInitScript(() => {
    window.spent = [];
    let painting = 0;
    const paint = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) { const t = performance.now(); paint.apply(this, a); painting += performance.now() - t; };
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => ask((t) => { painting = 0; const a = performance.now(); f(t); window.spent.push(performance.now() - a - painting); });
  });
  await page.goto('/');
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  await page.evaluate(() => {
    const C = window.CubeEngine;
    window.Watch.show({ start: C.solved(), scramble: C.parse("B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L' B' R2 B2 F' D U"), method: 'lbl', from: 'solve', play: true });
  });
  await page.waitForFunction(() => window.Watch.player.playing);
  await slowed(page);
  await page.evaluate(() => { window.spent.length = 0; });
  await page.waitForTimeout(6000);
  const spent = await page.evaluate(() => window.spent.slice().sort((a, b) => a - b));
  const middle = spent[Math.floor(spent.length / 2)], high = spent[Math.floor(spent.length * 0.95)];
  console.log(`script in a frame: ${middle.toFixed(1)} ms in the middle, ${high.toFixed(1)} ms at the 95th of 100, ${spent[spent.length - 1].toFixed(1)} ms at most; ${spent.length} frames`);
  expect(high).toBeLessThan(6);
  expect(spent[spent.length - 1]).toBeLessThan(50);
});
