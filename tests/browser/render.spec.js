const { test, expect } = require('@playwright/test');

/* a cube of its own on a plain page, so nothing else moves */
const setUp = async (page) => {
  await page.goto('/#cube');
  await page.waitForFunction(() => window.CubeologyApp);
};
/* the color at a sticker's middle: where the camera puts it, read back from the visible canvas */
const pixel = (page, sticker, canvas = '#cube-canvas') => page.evaluate(([sticker, canvas]) => {
  const cv = document.querySelector(canvas), view = window.CubeologyApp.view, s = window.CubeEngine.STICKERS[sticker];
  const at = window.Scene.toCamera([0, 1, 2].map((i) => s.p[i] + 0.51 * s.n[i]), view);
  const w = cv.clientWidth, h = cv.clientHeight, k = (Math.min(w, h) * 0.3 * 10 / 2.2 * view.zoom) / (10 - at[2]);
  const d = cv.width / w;
  return [...cv.getContext('2d').getImageData(Math.round((w / 2 + at[0] * k) * d), Math.round((h / 2 - at[1] * k) * d), 1, 1).data].slice(0, 3);
}, [sticker, canvas]);
const brightness = (c) => Math.max(...c);
const painted = (page) => page.evaluate(() => {
  const cv = document.querySelector('#cube-canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 250) n++;
  return n / (d.length / 4);
});
const hex = { U: [245, 211, 39], F: [31, 99, 198], R: [200, 48, 43] };

test('every color still reads as itself on the darkest face', async ({ page }) => {
  await setUp(page);
  expect(await page.evaluate(() => window.CubeologyApp.view.renderer.kind)).toBe('webgl2');
  for (const [face, sticker] of [['U', 4], ['F', 22], ['R', 13], ['R', 9], ['F', 24]]) {
    const c = await pixel(page, sticker);
    expect(brightness(c), face + ' ' + c).toBeGreaterThanOrEqual(0.7 * brightness(hex[face]));
    /* the same hue: the strongest channel is the same one */
    expect(c.indexOf(brightness(c))).toBe(hex[face].indexOf(brightness(hex[face])));
  }
});

test('losing the graphics context recovers', async ({ page }) => {
  await setUp(page);
  const before = await pixel(page, 13);
  await page.evaluate(() => { window.lose = window.Render.context().getExtension('WEBGL_lose_context'); window.lose.loseContext(); });
  await expect.poll(() => page.evaluate(() => window.CubeologyApp.view.renderer.kind)).toBe('canvas2d');
  expect(await painted(page)).toBeGreaterThan(0.2);
  await page.evaluate(() => window.lose.restoreContext());
  await expect.poll(() => page.evaluate(() => window.CubeologyApp.view.renderer.kind)).toBe('webgl2');
  expect(await pixel(page, 13)).toEqual(before);
});

test('without WebGL the cube is still drawn, turned, and lit', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : real.call(this, kind, ...rest); };
  });
  await setUp(page);
  expect(await page.evaluate(() => window.CubeologyApp.view.renderer.kind)).toBe('canvas2d');
  expect(await painted(page)).toBeGreaterThan(0.2);
  const red = await pixel(page, 13);
  expect(red[0]).toBeGreaterThan(140); expect(red[1]).toBeLessThan(60);
  await page.evaluate(() => window.CubeologyApp.view.play(window.CubeEngine.parse('F'), {}));
  await page.waitForFunction(() => !window.CubeologyApp.view.busy());
  const turned = await pixel(page, 9);
  expect(turned[0]).toBeGreaterThan(190); expect(turned[1]).toBeGreaterThan(150);    /* yellow has come round to the right face */
});

test('lighting a piece dims the rest', async ({ page }) => {
  await setUp(page);
  const [corner, other, center] = [await pixel(page, 8), await pixel(page, 1), await pixel(page, 4)];
  await page.evaluate(() => window.CubeologyApp.view.setLit(['FRU']));
  await page.waitForFunction(() => window.CubeologyApp.view.dim === 1);
  expect(await pixel(page, 8)).toEqual(corner);
  expect(await pixel(page, 4)).toEqual(center);
  const dimmed = await pixel(page, 1);
  expect(Math.abs(dimmed[2] - other[2])).toBeGreaterThan(40);
  await page.evaluate(() => window.CubeologyApp.view.setLit(null));
  await page.waitForFunction(() => window.CubeologyApp.view.dim === 0);
  expect(await pixel(page, 1)).toEqual(other);
});

test('reduced motion switched on mid-visit fades the next turn instead of sweeping it', async ({ page }) => {
  await setUp(page);
  const during = () => page.evaluate(() => new Promise((done) => {
    const v = window.CubeologyApp.view, seen = [];
    v.speed = 300;
    const draw = v.renderer.draw;
    v.renderer.draw = (f) => { seen.push(f.turn ? 'turn' : f.fade ? 'fade' : 'still'); draw(f); };
    v.play(window.CubeEngine.parse('R'), {});
    const wait = () => (v.busy() ? requestAnimationFrame(wait) : (v.renderer.draw = draw, done([...new Set(seen)].sort())));
    wait();
  }));
  expect(await during()).toEqual(['still', 'turn']);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await during()).toEqual(['fade', 'still']);
});

test('a drag turns the view and the marks can be shown', async ({ page }) => {
  await setUp(page);
  const box = await page.locator('#cube-canvas').boundingBox();
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down(); await page.mouse.move(box.x + 160, box.y + 100); await page.mouse.up();
  expect(await page.evaluate(() => window.CubeologyApp.view.yaw)).toBeCloseTo(-0.02, 1);
  await page.evaluate(() => { const v = window.CubeologyApp.view; v.home = { yaw: -0.62, pitch: 0.5 }; v.yaw = -0.62; v.pitch = 0.5; v.setMarks(true); });
  expect(brightness(await pixel(page, 4))).toBeLessThan(80);   /* the dark circle in the middle of the yellow center */
});
