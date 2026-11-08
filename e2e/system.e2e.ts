// AT-FND-001: the production web build, a real worker, PostgreSQL and Mailpit work together from the browser.
import { expect, test } from '@playwright/test';
import { waitForMessage } from '../tests/mailpit.ts';

test('health endpoint reports ok without caching', async ({ request }) => {
  const res = await request.get('/api/v1/health');
  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toBe('no-store');
  expect(await res.json()).toEqual({ status: 'ok' });
});

test('home links to system status outside production', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'System status' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'System status' })).toBeVisible();
});

test('status page shows every service running and a diagnostic email reaches the inbox', async ({ page }) => {
  // The worker heartbeat lands shortly after boot; reload until it is visible rather than sleeping.
  await expect(async () => {
    await page.goto('/system');
    await expect(page.getByText('All services are running.')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  const services = page.getByRole('list', { name: 'Services' }).getByRole('listitem');
  await expect(services).toHaveCount(4);
  for (const name of ['Web app', 'Database', 'Worker', 'Email capture']) {
    await expect(services.filter({ hasText: name })).toContainText('Running');
  }
  await page.screenshot({ path: 'artifacts/screenshots/system-status-mobile.png', fullPage: true });

  await page.getByRole('button', { name: 'Send diagnostic email' }).click();
  const result = page.getByRole('status').filter({ hasText: 'Queued job' });
  await expect(result).toBeVisible();
  const jobId = (await result.locator('code').textContent())!.trim();

  const message = await waitForMessage(`diagnostic-${jobId}@cool-events.invalid`);
  expect(message.Subject).toBe('Cool Events diagnostic email');
  await page.screenshot({ path: 'artifacts/screenshots/system-status-queued-mobile.png', fullPage: true });
});
