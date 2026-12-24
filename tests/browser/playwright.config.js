// The page in Chromium, served by the app itself (cargo run -p cube-cli -- serve), so what is tested is what ships.
const { defineConfig } = require('@playwright/test');

const PORT = 8133;
const url = `http://127.0.0.1:${PORT}/`;

module.exports = defineConfig({
  testDir: '.',
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: url, browserName: 'chromium', trace: 'retain-on-failure' },
  webServer: {
    command: `cargo run --locked -p cube-cli -- serve --no-open --port ${PORT}`,
    cwd: '../..',
    url,
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
