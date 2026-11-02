// AT-FND-009: the design-system foundation renders in the production build: tokens in both schemes, responsive
// navigation without overflow, the form-error pattern, skeletons, and a real 404 for the style guide in production.
import { expect, test, type Page } from '@playwright/test';
import { PRODUCTION_PORT } from '../playwright.config.ts';

// The four review sizes from docs/DESIGN_SPEC.md "Visual review and evidence".
const SIZES = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 1000 },
];
const DESKTOP_MIN = 768;

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

for (const size of SIZES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`navigation fits ${size.width}x${size.height} (${colorScheme})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme });
      await page.goto('/design');
      await expect(page.getByRole('heading', { level: 1, name: 'Design system' })).toBeVisible();

      const nav = page.getByRole('navigation', { name: 'Primary' });
      await expect(nav.getByRole('link', { name: 'Design system' })).toHaveAttribute('aria-current', 'page');
      await expect(nav.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
      const box = (await nav.boundingBox())!;
      if (size.width < DESKTOP_MIN) {
        // Bottom bar on phones, clear of the page content it would otherwise cover.
        expect(box.y + box.height).toBeCloseTo(size.height, 0);
        // Scrolled to the end, the last content (the footer) sits fully above the bar.
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        const end = (await page.getByRole('contentinfo').boundingBox())!;
        expect(end.y + end.height).toBeLessThanOrEqual(box.y);
      } else {
        expect(box.y).toBeLessThan(100);
        expect(await nav.evaluate((el) => getComputedStyle(el).position)).toBe('static');
      }
      expect(await overflowX(page)).toBeLessThanOrEqual(0);
      const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(background).toBe(colorScheme === 'light' ? 'rgb(250, 248, 243)' : 'rgb(20, 22, 19)');
      await page.screenshot({
        path: `artifacts/screenshots/design-${size.width}x${size.height}-${colorScheme}.png`,
        fullPage: true,
      });
    });
  }
}

test('long Unicode content wraps instead of overflowing a phone screen', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!);
  await page.goto('/design');
  await expect(page.getByText('বিজয় দিবসের নৈশভোজ')).toBeVisible();
  expect(await overflowX(page)).toBeLessThanOrEqual(0);
});

test('skip link moves focus to the main content', async ({ page }) => {
  await page.goto('/design');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('keyboard focus is never hidden behind the phone navigation bar (WCAG 2.4.11)', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!);
  await page.goto('/design');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  const navTop = (await nav.boundingBox())!.y;
  const seen: string[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      return { label: el.textContent?.trim() || el.id, bottom: r.bottom, inNav: !!el.closest('nav') };
    });
    if (!focused) break;
    seen.push(focused.label);
    if (!focused.inNav) expect(focused.bottom, focused.label).toBeLessThanOrEqual(navTop);
  }
  expect(seen).toContain('Send RSVP');
});

for (const [colorScheme, ring] of [
  ['light', 'rgb(47, 91, 211)'],
  ['dark', 'rgb(143, 179, 255)'],
] as const) {
  test(`keyboard focus shows a 3px focus-token ring (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/design');
    const outline = () =>
      page.evaluate(() => {
        const s = getComputedStyle(document.activeElement!);
        return [s.outlineStyle, s.outlineWidth, s.outlineColor];
      });
    await page.keyboard.press('Tab'); // skip link
    await page.keyboard.press('Tab'); // wordmark
    await page.keyboard.press('Tab'); // first navigation link
    await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Home' })).toBeFocused();
    expect(await outline()).toEqual(['solid', '3px', ring]);
    await page.getByRole('textbox', { name: 'Email' }).focus();
    expect(await outline()).toEqual(['solid', '3px', ring]);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Send RSVP' })).toBeFocused();
    expect(await outline()).toEqual(['solid', '3px', ring]);
  });
}

test('form errors: focused summary, linked fields, preserved input, then success', async ({ page }) => {
  await page.goto('/design');
  const form = page.getByRole('form', { name: 'Example RSVP form' });
  await form.getByRole('button', { name: 'Send RSVP' }).click();

  const summary = page.getByRole('group', { name: 'There is a problem' });
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText(['Enter your name.', 'Enter an email address.']);
  const name = form.getByRole('textbox', { name: 'Name' });
  const email = form.getByRole('textbox', { name: 'Email' });
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Error: Enter your name.');
  await page.screenshot({ path: 'artifacts/screenshots/design-form-errors-mobile.png', fullPage: true });

  // Typing does not pull focus back to the summary; submitting again with the same errors does.
  await email.fill('x');
  await expect(email).toBeFocused();
  await email.fill('');
  await form.getByRole('button', { name: 'Send RSVP' }).click();
  await expect(summary).toBeFocused();

  await summary.getByRole('link', { name: 'Enter your name.' }).click();
  await expect(name).toBeFocused();
  await name.fill('নুসরাত জাহান');
  await email.fill('not-an-email');
  await form.getByRole('button', { name: 'Send RSVP' }).click();
  await expect(summary.getByRole('link')).toHaveText(['Enter an email address in the format name@example.com.']);
  await expect(name).toHaveValue('নুসরাত জাহান');
  await expect(name).not.toHaveAttribute('aria-invalid');
  await expect(email).toHaveValue('not-an-email');

  await email.fill('nusrat@example.com');
  await form.getByRole('button', { name: 'Send RSVP' }).click();
  await expect(page.getByRole('heading', { name: 'There is a problem' })).toHaveCount(0);
  await expect(form.getByRole('status')).toHaveText('Checked: nothing was sent. This example form has no server action.');
});

test('skeletons animate only when motion is allowed', async ({ page }) => {
  await page.goto('/design');
  const skeleton = page.getByTestId('skeleton-specimen').locator('[aria-hidden="true"]').first();
  await expect(page.getByTestId('skeleton-specimen')).toHaveAttribute('aria-busy', 'true');
  expect(await skeleton.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await skeleton.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test.describe('production', () => {
  test.use({ baseURL: `http://127.0.0.1:${PRODUCTION_PORT}` });

  test('the style guide is a real 404 and the navigation lists no diagnostics', async ({ page, request }) => {
    expect((await request.get('/design')).status()).toBe(404);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary' });
    // Sign in is the only addition outside development (AUTH-001); no diagnostics destination appears.
    await expect(nav.getByRole('link')).toHaveText(['Home', 'Sign in']);
  });
});
