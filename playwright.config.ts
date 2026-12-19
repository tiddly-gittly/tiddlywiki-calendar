import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: './wiki/tiddlers/tests/playwright',
  timeout: 30 * 1000,
  expect: {
    timeout: 10 * 1000,
  },
  fullyParallel: true,
  // The development server compiles a large single-file wiki. Limiting concurrency
  // prevents parallel page loads from exhausting it on CI and developer machines.
  workers: process.env.CI ? 1 : 4,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...(baseURL ? { baseURL } : {}),
    trace: 'on-first-retry',
  },
  // The read-only dev wiki picks a free port. Playwright passes the captured URL to its baseURL fixture.
  webServer: baseURL ? undefined : {
    command: 'tiddlywiki-plugin-dev dev',
    wait: { stdout: new RegExp(String.raw`Serving on (?<playwright_test_base_url>http://127\.0\.0\.1:\d+)`) },
    timeout: 120 * 1000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
          ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
          : {},
      },
    },
  ],
});
