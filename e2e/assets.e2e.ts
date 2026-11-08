// AT-FND-008: pages load only first-party resources (fonts are self-hosted, no CDN, analytics or tracker), and the
// placeholder name is disclosed as a working name.
import { expect, test } from '@playwright/test';
import { PRODUCTION_PORT } from '../playwright.config.ts';

const PAGES = [
  ['/', undefined],
  ['/design', undefined],
  ['/system', undefined],
  ['/', `http://127.0.0.1:${PRODUCTION_PORT}`],
] as const;

for (const [path, server] of PAGES) {
  test(`${path} requests nothing from another origin${server ? ' (production)' : ''}`, async ({ page, baseURL: testBase }) => {
    const baseURL = server ?? testBase;
    const origins = new Set<string>();
    page.on('request', (req) => origins.add(new URL(req.url()).origin));
    const fonts: string[] = [];
    page.on('response', (res) => {
      if (res.request().resourceType() === 'font' && res.ok()) fonts.push(new URL(res.url()).pathname);
    });
    await page.goto(new URL(path, baseURL).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    expect([...origins]).toEqual([new URL(baseURL!).origin]);
    expect(fonts.length).toBeGreaterThan(0);
    for (const f of fonts) expect(f).toMatch(/^\/_next\/static\/media\/.+\.woff2$/);
  });
}

test('the product name is presented as a working name', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('contentinfo')).toContainText('Cool Events is a working name.');
});
