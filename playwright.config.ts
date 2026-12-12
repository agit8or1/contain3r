import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const chromiumArgs = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  timeout: 60_000,
  use: { baseURL: `http://127.0.0.1:${PORT}`, acceptDownloads: true, viewport: { width: 1600, height: 1000 } },
  webServer: { command: `node tests/support/serve.mjs --port ${PORT}`, url: `http://127.0.0.1:${PORT}/legacy/index.html`, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1600, height: 1000 }, launchOptions: { args: chromiumArgs } } },
    // Cross-browser runs (CI with --with-deps): E2E_ALL_BROWSERS=1 npm run e2e
    ...(process.env.E2E_ALL_BROWSERS
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1600, height: 1000 } } },
          { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1600, height: 1000 } } },
        ]
      : []),
  ],
});
