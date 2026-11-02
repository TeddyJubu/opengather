// AT-AUTH-001..003 e2e: the production build, real worker, PostgreSQL and Mailpit, on a 375 px phone viewport.
// A recipient verifies an email code and RSVPs with no password or app, then optionally creates an account.
import { expect, test, type Page } from '@playwright/test';
import { codeFor, email, seedInvitation } from './auth-fixtures.ts';

test.use({ viewport: { width: 375, height: 812 } });
const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/screenshots/p1-t01/${name}.png`, fullPage: true });

async function requestCode(page: Page, address: string) {
  await page.getByLabel('The email address this invitation was sent to').fill(address);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('status').filter({ hasText: `We sent a 6-digit code to ${address}` })).toBeVisible();
}

test('a guest verifies by email code and RSVPs, and nothing private reaches an anonymous visitor', async ({ page, request }) => {
  const guest = email('guest');
  const slug = await seedInvitation({ title: 'PRIVATE-MARKER Rooftop supper', invite: [guest] });

  // Anonymous: the raw HTML (including the RSC payload) carries no event detail.
  const html = await (await request.get(`/e/${slug}`)).text();
  expect(html).not.toContain('PRIVATE-MARKER');
  await page.goto(`/e/${slug}`);
  await expect(page.getByRole('heading', { level: 1, name: 'You’re invited' })).toBeVisible();
  await expect(page).toHaveTitle(/^Invitation/);
  await shot(page, '01-invite-verify');

  // Validation: a malformed address is caught before any request, with a focused summary.
  await page.getByLabel('The email address this invitation was sent to').fill('not-an-email');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await expect(page.getByRole('group', { name: 'There is a problem' })).toBeFocused();
  await shot(page, '02-invite-validation');

  await requestCode(page, guest);
  const code = await codeFor(guest);
  await page.getByLabel('6-digit code').fill(code === '000000' ? '111111' : '000000');
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await expect(page.getByText('That code is not right or has expired.').first()).toBeVisible();
  await shot(page, '03-invite-wrong-code');

  await page.getByLabel('6-digit code').fill(code);
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'PRIVATE-MARKER Rooftop supper' })).toBeVisible();
  await expect(page.getByText('You haven’t responded yet.')).toBeVisible();
  await expect(page.getByText(/Sunday, February 21, 2027 at 6:30\s?PM \(Asia\/Dhaka time\)/)).toBeVisible();
  await shot(page, '04-invite-empty-response');

  await page.getByRole('button', { name: 'Going' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'You are going. Your place is confirmed.' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Going/ })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '05-invite-confirmed');

  // The response persisted: a reload reads it back from the database.
  await page.reload();
  await expect(page.getByRole('button', { name: /Going/ })).toHaveAttribute('aria-pressed', 'true');
  // A guest session is not an account: the account page refuses to list anything.
  await page.goto('/account');
  await expect(page.getByText('This browser is confirmed for one invitation only.')).toBeVisible();
});

test('an address with no invitation is told so after verifying, and learns nothing about the event', async ({ page }) => {
  const stranger = email('stranger');
  const slug = await seedInvitation({ title: 'PRIVATE-MARKER Not for you', invite: [email('someone-else')] });
  await page.goto(`/e/${slug}`);
  await requestCode(page, stranger);
  await page.getByLabel('6-digit code').fill(await codeFor(stranger));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await expect(page.getByRole('alert').filter({ hasText: `We could not find an invitation for ${stranger}` })).toBeVisible();
  expect(await page.content()).not.toContain('PRIVATE-MARKER');
  await shot(page, '06-invite-denied');
});

test('asking for another code too soon is rate-limited, and the first code still works', async ({ page }) => {
  const guest = email('impatient');
  const slug = await seedInvitation({ title: 'Picnic', invite: [guest] });
  await page.goto(`/e/${slug}`);
  await requestCode(page, guest);
  await page.getByRole('button', { name: 'Send a new code' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Please wait \d+ seconds? before asking for another code/ }),
  ).toBeVisible();
  await shot(page, '07-invite-rate-limited');
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Picnic' })).toBeVisible();
});

test('offline after verifying: the response is not saved and says so, then saves once back online', async ({ page, context }) => {
  const guest = email('offline');
  const slug = await seedInvitation({ title: 'Lantern walk', invite: [guest] });
  await page.goto(`/e/${slug}`);
  await requestCode(page, guest);
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lantern walk' })).toBeVisible();

  await context.setOffline(true);
  await page.getByRole('button', { name: 'Maybe' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'You appear to be offline.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'false');
  await shot(page, '08-invite-offline-partial');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Maybe' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved: maybe.' })).toBeVisible();
});

test('a full event refuses Going and keeps the previous response', async ({ page }) => {
  const guest = email('late');
  const slug = await seedInvitation({ title: 'Tiny concert', invite: [guest], capacity: 0 });
  await page.goto(`/e/${slug}`);
  await requestCode(page, guest);
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await page.getByRole('button', { name: 'Going' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'This event is full' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Going' })).toHaveAttribute('aria-pressed', 'false');
  await shot(page, '09-invite-full');
});

test('a guest creates an account and finds exactly their own RSVP there', async ({ page }) => {
  const guest = email('claimer');
  const slug = await seedInvitation({ title: 'Book club', invite: [guest] });
  await seedInvitation({ title: 'PRIVATE-MARKER Someone else’s party', invite: [email('other-person')] });
  await page.goto(`/e/${slug}`);
  await requestCode(page, guest);
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await page.getByRole('button', { name: 'Going' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Your place is confirmed' })).toBeVisible();

  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in or create an account' })).toBeVisible();
  await shot(page, '10-sign-in');
  await page.getByLabel('Email address').fill(guest);
  // The resend delay still applies to this address; retry until the server accepts (a condition wait, not a sleep).
  await expect(async () => {
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByLabel('6-digit code')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await page.getByLabel('6-digit code').fill(await codeFor(guest, 2));
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page).toHaveURL(/\/account$/);
  const list = page.getByRole('list', { name: 'Your invitations' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Book club');
  await expect(list).toContainText('Your response: Confirmed');
  expect(await page.content()).not.toContain('PRIVATE-MARKER');
  await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Your events' })).toBeVisible();
  await shot(page, '11-account-claimed');

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/account');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('an account with no invitations sees an honest empty state', async ({ page }) => {
  const newcomer = email('newcomer');
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(newcomer);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(newcomer));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('No invitations for this email yet.')).toBeVisible();
  await shot(page, '12-account-empty');
});
