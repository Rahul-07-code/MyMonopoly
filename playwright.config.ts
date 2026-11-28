import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3099',
    trace: 'retain-on-failure',
    headless: true,
  },
  webServer: {
    command: 'cmd /c "set PORT=3099 && npm start"',
    url: 'http://127.0.0.1:3099/api/health',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
