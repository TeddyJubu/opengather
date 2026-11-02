// AT-AUTH-004..006 e2e: the production build, real worker, PostgreSQL and Mailpit, on a 375 px phone viewport.
// Sessions end on another device's next request; nothing signed-in survives sign-out in the browser; profile and
// notification settings persist; a guest session never reaches settings.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { codeFor, email, seedInvitation } from './auth-fixtures.ts';

test.use({ viewport: { width: 375, height: 812 } });
const shot = (page: Page, name: string) => page.screenshot({ path: `artifacts/screenshots/p1-t02/${name}.png`, fullPage: true });
const PHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

/** Signs in at /sign-in. `nth` is how many codes this address has received so far, this one included. */
async function signIn(page: Page, address: string, nth = 1) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(address);
  // The resend delay applies per address and network, and every test browser shares one address: retry until accepted.
  await expect(async () => {
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByLabel('6-digit code')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await page.getByLabel('6-digit code').fill(await codeFor(address, nth));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account$/);
}

async function phone(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, userAgent: PHONE_UA });
  return { context, page: await context.newPage() };
}

test('signing out another device ends it on its next request', async ({ page, browser }) => {
  const me = email('two-devices');
  await signIn(page, me);
  await page.goto('/settings/sessions');
  await expect(page.getByText('This is the only device signed in to your account.')).toBeVisible();
  await shot(page, '01-sessions-only-device');

  const other = await phone(browser);
  try {
    await signIn(other.page, me, 2);
    await page.reload();
    const list = page.getByRole('list', { name: 'Signed-in devices' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list.getByText('This browser')).toHaveCount(1);
    await expect(list).toContainText('Safari on iPhone');
    // Times are shown in the browser's own zone once it has rendered.
    await shot(page, '02-sessions-two-devices');

    await page.getByRole('button', { name: 'Sign out Safari on iPhone' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Signed out: Safari on iPhone.' })).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await shot(page, '03-sessions-signed-out-other');

    // The phone is anonymous on its very next request, for pages and for a state-changing call alike.
    await other.page.goto('/settings/profile');
    await expect(other.page).toHaveURL(/\/sign-in$/);
    const session = await other.page.request.get('/api/auth/get-session');
    expect(await session.json()).toBeNull();
  } finally {
    await other.context.close();
  }
});

test('sign out everywhere ends every device, this one included', async ({ page, browser }) => {
  const me = email('everywhere');
  await signIn(page, me);
  const other = await phone(browser);
  try {
    await signIn(other.page, me, 2);
    await page.goto('/settings/sessions');
    await page.getByRole('button', { name: 'Sign out everywhere…' }).click();
    await expect(page.getByText('This signs you out on all 2 devices, including this browser.')).toBeVisible();
    await shot(page, '04-sessions-confirm-everywhere');
    await page.getByRole('button', { name: 'Yes, sign out everywhere' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    await page.goto('/settings');
    await expect(page).toHaveURL(/\/sign-in$/);
    await other.page.goto('/account');
    await expect(other.page).toHaveURL(/\/sign-in$/);
  } finally {
    await other.context.close();
  }
});

test('after sign-out, going back shows nothing that was signed in, and nothing is cached', async ({ page }) => {
  const me = email('back-nav');
  await signIn(page, me);
  await page.goto('/settings/profile');
  await page.getByLabel('Display name').fill('PRIVATE-MARKER Back button');
  // The server action's own response (a POST carrying the Next-Action header) is not storable either.
  const action = page.waitForResponse((r) => r.request().method() === 'POST' && !!r.request().headers()['next-action']);
  await page.getByRole('button', { name: 'Save profile' }).click();
  expect((await action).headers()['cache-control']).toMatch(/no-store/);
  await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();

  // Personal pages, their RSC payloads and auth answers are never storable; no service worker exists to cache them.
  for (const [path, headers] of [
    ['/settings/profile', {}],
    ['/settings/profile', { RSC: '1' }],
    ['/api/auth/get-session', {}],
  ] as const) {
    const res = await page.request.get(path, { headers });
    expect(res.headers()['cache-control'], path).toMatch(/no-store/);
  }
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);

  await page.goto('/account');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  // Back to /account, then back to the profile page: each is fetched again and refused, never restored from a cache.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in or create an account' })).toBeVisible();
    expect(await page.content()).not.toContain('PRIVATE-MARKER');
  }
});

test('a profile is validated, saved, kept on reload, and never shows the email to others', async ({ page }) => {
  const me = email('profile');
  await signIn(page, me);
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('navigation', { name: 'Settings' }).getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible();
  await expect(page.getByText('You have not saved a profile yet')).toBeVisible();
  await shot(page, '05-profile-empty');

  // Validation: every refused field is listed in a focused summary and the typed values stay.
  await page.getByLabel('Month', { exact: true }).selectOption('April');
  await page.getByLabel('Day', { exact: true }).selectOption('31');
  await page.getByLabel('Link 1').fill('https://instagram.com.evil.example/me');
  await page.getByRole('button', { name: 'Save profile' }).click();
  const summary = page.getByRole('group', { name: 'There is a problem' });
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByLabel('Link 1')).toHaveValue('https://instagram.com.evil.example/me');
  // Only the box at fault is marked, not the empty ones.
  await expect(page.getByLabel('Link 1')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Link 2')).not.toHaveAttribute('aria-invalid');
  await shot(page, '06-profile-validation');

  await summary.getByRole('link', { name: /Enter the name/ }).click();
  await expect(page.getByLabel('Display name')).toBeFocused();
  const longest = 'নুসরাত জাহান — a name close to the sixty-four character limit';
  expect([...longest].length).toBeLessThanOrEqual(64);
  await page.getByLabel('Display name').fill(longest);
  await page
    .getByLabel('Short bio (optional)')
    .fill('Supper clubs, long walks and very long words like Donaudampfschifffahrtsgesellschaft.');
  await page.getByLabel('Day', { exact: true }).selectOption('30');
  await page.getByLabel('Link 1').fill('https://github.com/nusrat');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
  const preview = page.getByRole('region', { name: 'How others see you' });
  await expect(preview).toContainText('নুসরাত জাহান');
  await expect(preview).toContainText('github.com/nusrat');
  // Birthday hidden by default; the email never appears in the preview.
  await expect(preview).not.toContainText('Birthday');
  await expect(preview).not.toContainText(me);
  await shot(page, '07-profile-saved');

  await page.getByLabel('Show my birthday on my profile').check();
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(preview).toContainText('Birthday: April 30');
  await page.reload();
  await expect(page.getByLabel('Display name')).toHaveValue(/^নুসরাত জাহান/);
  await expect(page.getByLabel('Show my birthday on my profile')).toBeChecked();
  await expect(page.getByLabel('Link 1')).toHaveValue('https://github.com/nusrat');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(375);
});

test('saving while offline keeps the typed changes and says nothing was saved', async ({ page, context }) => {
  await signIn(page, email('offline'));
  await page.goto('/settings/profile');
  await page.getByLabel('Display name').fill('Offline edit');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'You appear to be offline, so your profile was not saved.' }),
  ).toBeVisible();
  await expect(page.getByLabel('Display name')).toHaveValue('Offline edit');
  await shot(page, '08-profile-offline');
  await context.setOffline(false);
});

test('notification choices persist, and one event can be muted and unmuted', async ({ page }) => {
  const me = email('notify');
  const slug = await seedInvitation({ title: 'Lantern walk', invite: [me] });
  await signIn(page, me);
  await page.goto('/settings/notifications');
  await expect(page.getByText('You have not muted any events.')).toBeVisible();
  const events = page.getByRole('group', { name: 'Events' });
  await expect(events.getByLabel('Email')).toBeChecked();
  await events.getByLabel('Email').uncheck();
  await page.getByRole('group', { name: 'Communities' }).getByLabel('Push').uncheck();
  await page.getByRole('button', { name: 'Save notification settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Notification settings saved.' })).toBeVisible();
  await shot(page, '09-notifications-saved');
  await page.reload();
  await expect(events.getByLabel('Email')).not.toBeChecked();
  await expect(events.getByLabel('Push')).toBeChecked();
  await expect(page.getByRole('group', { name: 'Communities' }).getByLabel('Push')).not.toBeChecked();

  await page.goto(`/e/${slug}`);
  await page.getByRole('button', { name: 'Mute this event' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Muted. You will still get receipts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unmute this event' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '10-event-muted');

  await page.goto('/settings/notifications');
  const muted = page.getByRole('list', { name: 'Muted events' });
  await expect(muted).toContainText('Lantern walk');
  await shot(page, '11-notifications-muted-list');
  await page.getByRole('button', { name: 'Unmute Lantern walk' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Unmuted: Lantern walk.' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('You have not muted any events.')).toBeVisible();
});

test('a guest confirmed for one invitation can mute it but cannot open settings', async ({ page }) => {
  const guest = email('guest-settings');
  const slug = await seedInvitation({ title: 'Courtyard concert', invite: [guest] });
  await page.goto(`/e/${slug}`);
  await page.getByLabel('The email address this invitation was sent to').fill(guest);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(guest));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
  await page.getByRole('button', { name: 'Mute this event' }).click();
  await expect(page.getByRole('button', { name: 'Unmute this event' })).toBeVisible();

  for (const path of ['/settings', '/settings/profile', '/settings/sessions', '/settings/notifications']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings need an account' })).toBeVisible();
  }
  await shot(page, '12-settings-guest-denied');
  // Not even the raw HTML of a settings page carries this person's email.
  expect(await (await page.request.get('/settings/profile')).text()).not.toContain(guest);
});

test('an anonymous visitor is sent to sign in from every settings page', async ({ page }) => {
  for (const path of ['/settings', '/settings/profile', '/settings/sessions', '/settings/notifications']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});
