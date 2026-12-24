// The page in Chromium, served by the app itself (cargo run -p cube-cli -- serve), so what is tested is what ships.
const { defineConfig } = require('@playwright/test');

const PORT = 8133;
const url = `http://127.0.0.1:${PORT}/`;

module.exports = defineConfig({
  testDir: '.',
  timeout: 45_000,
  fullyParallel: true,
  /* pictures are compared on Linux, where the committed ones were taken; other systems draw text a little differently */
  snapshotPathTemplate: '{testDir}/screens/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  projects: [
    { name: 'page', testIgnore: /speed\.spec/ },
    /* timing means nothing while other tests share the processor, so these wait until the rest are done */
    { name: 'speed', testMatch: /speed\.spec/, dependencies: ['page'], fullyParallel: false },
  ],
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: url, browserName: 'chromium', trace: 'retain-on-failure',
    /* without these, some Chromium builds round the width of each letter and some do not, and the pictures differ */
    launchOptions: { args: ['--font-render-hinting=none', '--disable-lcd-text'] } },
  webServer: {
    command: `cargo run --locked -p cube-cli -- serve --no-open --port ${PORT}`,
    cwd: '../..',
    url,
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
