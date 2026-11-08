import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { E2E_DATABASE_URL, SMTP_URL } from './tests/env.ts';

const PORT = 3211;
export const PRODUCTION_PORT = 3212;
// Every browser test shares one client address, so the network budget is raised; the limiter has its own
// integration test (tests/auth-code.int.test.ts). The resend delay is shortened so a browser test can ask the same
// address for a second code; the 60 s default is covered there too.
const env = {
  COOL_EVENTS_MODE: 'test',
  COOL_EVENTS_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1',
  DATABASE_URL: E2E_DATABASE_URL,
  SMTP_URL,
  PUBLIC_URL: `http://127.0.0.1:${PORT}`,
  AUTH_REQUESTS_PER_IP_PER_MINUTE: '500',
  AUTH_RESEND_DELAY_SECONDS: '8',
  // Absolute and shared: the web server stores uploads here and the worker re-encodes them (they run in different dirs).
  STORAGE_ROOT: resolve('artifacts/e2e-media'),
};
// A second server in real production mode proves diagnostics are denied over HTTP.
const production = {
  COOL_EVENTS_MODE: 'production',
  DATABASE_URL: E2E_DATABASE_URL,
  SMTP_URL,
  MAIL_FROM: 'Cool Events <no-reply@cool-events.localhost>',
  MAIL_DIAGNOSTIC_TO: 'diagnostics@cool-events.localhost',
  PUBLIC_URL: `http://127.0.0.1:${PRODUCTION_PORT}`,
  // A throwaway value for this local test server only; production deployments supply their own secret.
  AUTH_SECRET: 'e2e-production-mode-secret-not-a-real-credential',
  // Production must name durable media storage; this test server never stores any.
  STORAGE_ROOT: resolve('artifacts/e2e-media-production'),
};

// Runs the production build (pnpm build first) plus a real worker against a disposable database.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'artifacts/playwright-report' }]],
  outputDir: 'artifacts/test-results',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'e2e', testMatch: /\.e2e\.ts$/, use: { ...devices['Pixel 7'] } },
    { name: 'a11y', testMatch: /\.a11y\.ts$/, use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: [
    {
      command: `pnpm db:migrate && pnpm --filter @cool-events/web exec next start -H 127.0.0.1 -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/v1/health`,
      env,
      timeout: 120_000,
    },
    {
      command: `pnpm --filter @cool-events/web exec next start -H 127.0.0.1 -p ${PRODUCTION_PORT}`,
      url: `http://127.0.0.1:${PRODUCTION_PORT}/api/v1/health`,
      env: production,
      timeout: 120_000,
    },
    { command: 'pnpm --filter @cool-events/worker start', env, wait: { stdout: /\[worker\] ready/ }, timeout: 120_000 },
  ],
});
