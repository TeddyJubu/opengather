// AT-FND-003 / production denial: the same build in real production mode exposes no diagnostics over HTTP.
import { expect, test } from '@playwright/test';
import { PRODUCTION_PORT } from '../playwright.config.ts';

test.use({ baseURL: `http://127.0.0.1:${PRODUCTION_PORT}` });

test('system status returns a real 404 in production', async ({ page, request }) => {
  const res = await request.get('/system');
  expect(res.status()).toBe(404);
  // The route's static loading shell may ship in the payload (the source is public); service data must not.
  const body = await res.text();
  for (const leak of ['PostgreSQL', 'heartbeat', 'SMTP', 'Running', 'Queued job']) expect(body).not.toContain(leak);
  await page.goto('/system');
  await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Services' })).toHaveCount(0);
});

test('home page hides the diagnostics link in production', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'OpenGather' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'System status' })).toHaveCount(0);
});

test('public health stays available and discloses no component detail', async ({ request }) => {
  const res = await request.get('/api/v1/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok' });
});
