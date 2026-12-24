const { test, expect } = require('@playwright/test');

test('cycle arrows read on every sticker and stay inside the net', async ({ page }) => {
  await page.goto('/#perm');
  await page.waitForFunction(() => document.querySelectorAll('#lesson-net .cycle-arrow').length > 4);
  const seen = await page.evaluate(() => {
    const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const V = window.CubeViews, svg = document.getElementById('lesson-net'), box = svg.viewBox.baseVal;
    const worst = Math.min(...Object.values(V.SCHEME).map((s) => Math.max(contrast(s.hex, V.ARROW.line), contrast(s.hex, V.ARROW.casing))));
    /* every sequence the lesson offers, as pieces and as stickers */
    const out = [];
    for (const kind of ['corner', 'edge', 'sticker']) {
      for (const alg of ["R", "R U R' U'", 'R U', "R U2 D' B D'", "[R' D' R, U]", "B L' D2 F R'"]) {
        const perm = window.CubeEngine.stickerPerm(window.CubeEngine.parse(alg)), net = new V.Net(V.svgEl('svg', { id: 'x' }), { size: 22 });
        const done = {}, cycles = [];
        perm.forEach((_, i) => { if (done[i] || perm[i] === i) return; const st = []; for (let j = i; !done[j]; j = perm[j]) { done[j] = true; st.push(j); } cycles.push({ kind, stickers: st }); });
        svg.appendChild(net.arrows); net.showCycles(cycles);
        for (const p of net.arrows.children) { const b = p.getBBox(), half = parseFloat(p.getAttribute('stroke-width')) / 2;
          if (b.x - half < box.x || b.y - half < box.y || b.x + b.width + half > box.x + box.width || b.y + b.height + half > box.y + box.height) out.push(alg); }
        net.arrows.remove();
      }
    }
    return { worst, out, contrast: contrast(V.ARROW.line, V.ARROW.casing) };
  });
  expect(seen.contrast).toBeGreaterThan(7);
  expect(seen.worst).toBeGreaterThan(3);
  expect(seen.out).toEqual([]);
});

test('the check rings an impossible piece, and blames no sticker for a twist', async ({ page }) => {
  await page.goto('/#enter');
  await page.waitForFunction(() => window.CubeologyApp.engineReady());
  /* swap two stickers of one corner: nine of each color still, but its colors run the wrong way round */
  await page.evaluate(() => {
    const C = window.CubeEngine, s = C.solved(), c = C.CORNER_FACELETS[0];
    [s[c[0]], s[c[1]]] = [s[c[1]], s[c[0]]];
    document.getElementById('facelets').value = s.join('');
    document.getElementById('facelets-form').requestSubmit();
  });
  await page.click('#btn-edit-check');
  await expect(page.locator('.sticker.wrong')).toHaveCount(3);
  await page.locator('[data-break="twist"]').click();
  await expect(page.locator('#verdict')).toContainText('no single sticker is wrong');
  await expect(page.locator('.sticker.wrong')).toHaveCount(0);
});
