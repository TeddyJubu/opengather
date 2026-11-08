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
  await expect(page.getByRole('heading', { level: 1, name: 'Cool Events' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'System status' })).toHaveCount(0);
});

test('public health stays available and discloses no component detail', async ({ request }) => {
  const res = await request.get('/api/v1/health');
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ status: 'ok' });
});

// P0-GATE review R7: clickjacking, MIME sniffing and token-bearing referrers are blocked on every response.
for (const path of ['/', '/api/v1/health', '/system']) {
  test(`baseline security headers on ${path}`, async ({ request }) => {
    const headers = (await request.get(path)).headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).toContain("object-src 'none'");
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
  });
}
