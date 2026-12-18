import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: { ...devices['Desktop Chrome'], channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' },
    },
    {
      name: 'iphone-17-chromium',
      use: {
        ...devices['iPhone 15 Pro'],
        browserName: 'chromium',
        channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
        viewport: { width: 402, height: 874 },
      },
    },
    {
      name: 'iphone-17-webkit',
      use: {
        ...devices['iPhone 15 Pro'],
        browserName: 'webkit',
        viewport: { width: 402, height: 874 },
      },
    },
  ],
});
