// AT-AUTH-007..010 e2e: the production build, real worker, PostgreSQL and Mailpit, on a 375 px phone viewport.
// Blocks persist; display choices follow the device by default and persist across sessions once saved; the export is
// built by the worker and downloads; deletion refuses a wrong address, then signs out; a lost invitation is found again
// only after the address is confirmed with a code.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { codeFor, email, seedInvitation } from './auth-fixtures.ts';

test.use({ viewport: { width: 375, height: 812 } });
const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/screenshots/p1-t03/${name}.png`, fullPage: true });

/** `nth` is how many codes this address has received so far, this one included. */
async function signIn(page: Page, address: string, nth = 1) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(address);
  await expect(async () => {
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByLabel('6-digit code')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await page.getByLabel('6-digit code').fill(await codeFor(address, nth));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account$/);
}

/** Another device on another network, so the per-network resend delay does not apply. */
const otherDevice = (browser: Browser) =>
  browser.newContext({ viewport: { width: 375, height: 812 }, extraHTTPHeaders: { 'x-forwarded-for': '203.0.113.9' } });

const transition = (page: Page) =>
  page.getByRole('button', { name: 'Save display settings' }).evaluate((el) => getComputedStyle(el).transitionDuration);

test('blocking and unblocking an address persists', async ({ page }) => {
  const me = email('blocker');
  const them = email('blocked');
  await signIn(page, me);
  await page.goto('/settings/blocks');
  await expect(page.getByText('You have not blocked anyone.')).toBeVisible();
  await shot(page, '01-blocks-empty');

  await page.getByLabel('Email address to block').fill(me);
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByText('That is your own address.')).toBeVisible();
  await shot(page, '02-blocks-self');

  await page.getByLabel('Email address to block').fill(` ${them.toUpperCase()} `);
  await page.getByRole('button', { name: 'Block', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: `${them} is blocked.` })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: `Unblock ${them}` })).toBeVisible();
  await shot(page, '03-blocks-listed');

  await page.getByRole('button', { name: `Unblock ${them}` }).click();
  await expect(page.getByRole('status').filter({ hasText: `${them} is no longer blocked.` })).toBeVisible();
  await page.reload();
  await expect(page.getByText('You have not blocked anyone.')).toBeVisible();
});

test('display follows the device until overridden, and the choice persists across sessions', async ({ page, browser }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  const me = email('display');
  await signIn(page, me);
  await page.goto('/settings/display');
  // Default: no override attributes, so the device's reduced-motion setting applies.
  await expect(page.locator('html')).not.toHaveAttribute('data-motion');
  expect(await transition(page)).toBe('0s');
  await shot(page, '04-display-default');

  await page.getByRole('radio', { name: 'Dark' }).check();
  await page.getByRole('radio', { name: 'Allow motion' }).check();
  await page.getByRole('radio', { name: 'More contrast' }).check();
  await page.getByRole('button', { name: 'Save display settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Display settings saved.' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe('dark');
  expect(await transition(page)).toBe('0.15s');
  await shot(page, '05-display-dark-more-contrast');

  // A new session on another device, whose OS says light.
  const context = await otherDevice(browser);
  try {
    const other = await context.newPage();
    await other.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
    await signIn(other, me, 2);
    await other.goto('/settings/display');
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(other.locator('html')).toHaveAttribute('data-motion', 'allow');
    await expect(other.locator('html')).toHaveAttribute('data-contrast', 'more');
    await expect(other.getByRole('radio', { name: 'Dark' })).toBeChecked();
    await shot(other, '06-display-other-session');
  } finally {
    await context.close();
  }
});

test('an export is prepared by the worker and downloads for its owner only', async ({ page, browser }) => {
  const me = email('export');
  await signIn(page, me);
  await page.goto('/settings/data');
  await shot(page, '07-data-none');
  await page.getByRole('button', { name: 'Prepare my data' }).click();
  await expect(page.getByText('Your file is being prepared. This usually takes under a minute.')).toBeVisible();
  await shot(page, '08-data-queued');

  const link = page.getByRole('link', { name: /Download your data/ });
  await expect(async () => {
    await page.reload();
    await expect(link).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await shot(page, '09-data-ready');
  const href = (await link.getAttribute('href'))!;
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe('opengather-export.json');

  const res = await page.request.get(href);
  expect(res.headers()['cache-control']).toContain('no-store');
  const doc = await res.json();
  expect(doc).toMatchObject({ format: 'opengather-export/1', account: { email: me } });

  // Anyone else, signed in or not, gets a 404 for the same id.
  const stranger = await browser.newContext();
  try {
    const url = new URL(href, page.url()).toString();
    expect((await stranger.request.get(url)).status()).toBe(404);
    // Another account, on another network so this network's resend delay does not apply.
    const otherContext = await otherDevice(browser);
    try {
      const other = await otherContext.newPage();
      await signIn(other, email('export-other'));
      expect((await other.request.get(url)).status()).toBe(404);
    } finally {
      await otherContext.close();
    }
  } finally {
    await stranger.close();
  }
});

test('deletion refuses a wrong address, then signs out and cannot be reached again', async ({ page }) => {
  const me = email('delete');
  await signIn(page, me);
  await page.goto('/settings/data');
  await page.getByRole('link', { name: 'Review account deletion' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Delete your account' })).toBeVisible();
  await expect(page.getByText('You have no payments, so no financial records are kept.')).toBeVisible();
  await shot(page, '10-delete-impact');

  await page.getByLabel('Type your email address to confirm').fill('someone-else@example.test');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByText('That is not the email address of this account. Nothing was deleted.')).toBeVisible();
  await shot(page, '11-delete-mismatch');

  await page.getByLabel('Type your email address to confirm').fill(me.toUpperCase());
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/account-deleted$/);
  await shot(page, '12-account-deleted');
  await page.goto('/settings/data');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('a lost invitation is found again only after the address is confirmed', async ({ page }) => {
  const guest = email('recover');
  const slug = await seedInvitation({ title: 'Rooftop iftar', invite: [guest] });
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Find your invitations' }).click();
  await expect(page).toHaveURL(/\/recover$/);
  await shot(page, '13-recover-form');

  await page.getByLabel('Email address').fill(guest);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByText('Your email is confirmed. Choose the event to open.')).toBeVisible();
  await shot(page, '14-recover-list');

  await page.getByRole('button', { name: 'Open Rooftop iftar' }).click();
  await expect(page).toHaveURL(new RegExp(`/e/${slug}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Rooftop iftar' })).toBeVisible();
  await shot(page, '15-recover-opened');
});
