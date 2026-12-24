import { defineConfig, devices } from '@playwright/test'

/** Tests the built app against the fake backend, so no credentials are needed. */
export default defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  timeout: 20_000,
  use: {
    baseURL: 'http://localhost:18572',
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node dist/server/entry.mjs',
    env: { BACKEND: 'fake', HOST: '0.0.0.0', PORT: '18572' },
    port: 18572,
    reuseExistingServer: !process.env.CI,
  },
})
