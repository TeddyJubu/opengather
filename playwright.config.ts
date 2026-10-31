import { defineConfig, devices } from '@playwright/test';
import { E2E_DATABASE_URL, SMTP_URL } from './tests/env.ts';

const PORT = 3211;
export const PRODUCTION_PORT = 3212;
const env = {
  OPENGATHER_MODE: 'test',
  OPENGATHER_ALLOW_TEST_MODE_IN_PRODUCTION_BUILD: '1',
  DATABASE_URL: E2E_DATABASE_URL,
  SMTP_URL,
};
// A second server in real production mode proves diagnostics are denied over HTTP.
const production = {
  OPENGATHER_MODE: 'production',
  DATABASE_URL: E2E_DATABASE_URL,
  SMTP_URL,
  MAIL_FROM: 'OpenGather <no-reply@opengather.localhost>',
  MAIL_DIAGNOSTIC_TO: 'diagnostics@opengather.localhost',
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
      command: `pnpm db:migrate && pnpm --filter @opengather/web exec next start -H 127.0.0.1 -p ${PORT}`,
      url: `http://127.0.0.1:${PORT}/api/v1/health`,
      env,
      timeout: 120_000,
    },
    {
      command: `pnpm --filter @opengather/web exec next start -H 127.0.0.1 -p ${PRODUCTION_PORT}`,
      url: `http://127.0.0.1:${PRODUCTION_PORT}/api/v1/health`,
      env: production,
      timeout: 120_000,
    },
    { command: 'pnpm --filter @opengather/worker start', env, wait: { stdout: /\[worker\] ready/ }, timeout: 120_000 },
  ],
});
