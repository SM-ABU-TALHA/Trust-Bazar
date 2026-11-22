import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: './e2e',
  outputDir: join(tmpdir(), 'trust-bazar-playwright'),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // next dev compiles each route on first visit, which can exceed the 5 s default.
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3000/en',
    reuseExistingServer: true,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
    // The seeded config pins minVersion.web to 1.0.0; without an app version at
    // or above it, every page opens the force-update modal and blocks clicks.
    env: { NEXT_PUBLIC_APP_VERSION: '1.0.0' },
  },
});
