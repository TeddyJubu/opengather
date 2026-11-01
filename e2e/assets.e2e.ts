// AT-FND-008: pages load only first-party resources (fonts are self-hosted, no CDN, analytics or tracker), and the
// placeholder name is disclosed as a working name.
import { expect, test } from '@playwright/test';

for (const path of ['/', '/design', '/system']) {
  test(`${path} requests nothing from another origin`, async ({ page, baseURL }) => {
    const origins = new Set<string>();
    page.on('request', (req) => origins.add(new URL(req.url()).origin));
    const fonts: string[] = [];
    page.on('response', (res) => {
      if (res.request().resourceType() === 'font' && res.ok()) fonts.push(new URL(res.url()).pathname);
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    expect([...origins]).toEqual([new URL(baseURL!).origin]);
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(f).toMatch(/^\/_next\/static\/media\/.+\.woff2$/);
  });
}

test('the product name is presented as a working name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('contentinfo')).toContainText('OpenGather is a working name.');
});
