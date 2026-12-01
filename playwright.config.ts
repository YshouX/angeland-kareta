import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/responsive',
  testMatch: '**/*.e2e.ts',
  outputDir: 'artifacts/responsive',
  workers: 2,
  timeout: 45_000,
  use: {
    baseURL: process.env.RESPONSIVE_BASE_URL ?? 'http://localhost:3000',
    browserName: 'chromium',
    channel: process.env.RESPONSIVE_USE_CHROME === '1' ? 'chrome' : undefined,
    launchOptions: { args: process.platform === 'win32' ? ['--in-process-gpu'] : [] },
    screenshot: 'only-on-failure',
  },
})
