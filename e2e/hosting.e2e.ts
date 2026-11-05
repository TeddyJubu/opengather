// AT-EVT-001..003, AT-EVT-007..009, AT-EVT-013, AT-INV-001..003 in a real browser against the production build and a
// real worker: a host creates, autosaves, publishes, shares and invites; guests answer by link and by email; the exact
// venue appears only after a confirmed place; the host removes a guest and cancels.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { MAILPIT_URL } from '../tests/env.ts';
import { codeFor, email } from './auth-fixtures.ts';

// Typing before React hydrates a server-rendered page is lost when hydration resets the controlled input, so these
// navigations wait for the network to settle first.
async function signInAt(page: Page, path: string, address: string) {
  await page.goto(path, { waitUntil: 'networkidle' });
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await page.getByLabel('Email address').fill(address);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(address));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replaceAll('/', '\\/')}$`));
}

async function guestPage(browser: Browser, link: string, address: string, label: RegExp) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(link, { waitUntil: 'networkidle' });
  await page.getByLabel(label).fill(address);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(address));
  await page.getByRole('button', { name: /Confirm/ }).click();
  return page;
}

async function invitationEmailTo(to: string): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"invited"`)}`);
    const { messages } = (await res.json()) as { messages: { ID: string }[] };
    if (messages.length)
      return ((await (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`)).json()) as { Text: string }).Text;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No invitation email reached ${to}`);
}

test('a host creates, publishes and invites; guests answer; the host removes one and cancels', async ({ page, browser }) => {
  // Three browser contexts and a worker-sent email: about 12 s normally, past the default 30 s on a loaded host.
  test.slow();
  const host = email('host');
  await signInAt(page, '/host', host);
  await expect(page.getByRole('heading', { name: 'Hosting' })).toBeVisible();
  await expect(page.getByText('You have not created an event yet.')).toBeVisible();

  // Create a draft (EVT-001..004). Script-looking text stays text (EVT-002).
  await page.getByRole('link', { name: 'Create an event' }).click();
  await page.getByLabel('Title').fill('Rooftop iftar <script>window.pwned=1</script>');
  await page.getByLabel('Description').fill('Bring a dish.\n- Dates provided\n- Map: https://example.org/map');
  await page.getByLabel('Start date').fill('2027-03-05');
  await page.getByLabel('Start time').fill('18:15');
  await page.getByLabel('Time zone').selectOption('Asia/Dhaka');
  await page.getByLabel('Area').fill('Dhanmondi, Dhaka');
  await page.getByLabel('Exact address or meeting link').fill('House 12, Road 7A, roof');
  await page.getByLabel('Places').fill('1');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/host\/[\w-]{12}$/);
  const slug = page.url().split('/').pop()!;
  await expect(page.getByText('Draft: only you can see this')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rooftop iftar <script>window.pwned=1</script>');
  await expect(page.getByRole('link', { name: 'https://example.org/map' })).toHaveAttribute('rel', /noopener/);
  expect(await page.evaluate(() => (window as { pwned?: number }).pwned)).toBeUndefined();

  // Autosave: edit the title, wait for the save, leave and come back (EVT-001).
  await page.getByRole('link', { name: 'Edit details' }).click();
  await page.getByLabel('Title').fill('Rooftop iftar');
  await expect(page.getByRole('status').filter({ hasText: /Draft saved/ })).toBeVisible();
  await page.goto(`/host/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rooftop iftar');

  // A draft is invisible to everyone else: it looks like an unknown link.
  const outsider = await (await browser.newContext()).newPage();
  await outsider.goto(`/e/${slug}`);
  await expect(outsider.getByRole('heading', { name: 'You’re invited' })).toBeVisible();
  await expect(outsider.getByText('Rooftop iftar')).toHaveCount(0);

  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByRole('heading', { name: 'Share' })).toBeVisible();
  // EVT-008: nothing was chosen, so it is unlisted, and the host is told what that means.
  await expect(page.getByText('Anyone with the link can see it and respond. Anyone you forward it to can too.')).toBeVisible();
  const link = await page.getByLabel('Event link').inputValue();
  expect(link).toMatch(new RegExp(`/e/${slug}$`));

  // INV-003: preview, then send; the worker emails the link.
  const invited = email('invited');
  await page.getByLabel('Email addresses').fill(`${invited}, not-an-address`);
  await page.getByRole('button', { name: 'Preview invitations' }).click();
  await expect(page.getByRole('list', { name: 'Will be invited' })).toHaveText(invited);
  await expect(page.getByText('Not email addresses, skipped:')).toBeVisible();
  // The exact email is shown before anything is sent.
  await expect(page.getByRole('figure', { name: 'The email they get' })).toContainText('Rooftop iftar');
  await page.getByRole('button', { name: 'Send 1 invitation' }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 invitation is on the way' })).toBeVisible();
  expect(await invitationEmailTo(invited)).toContain(`/e/${slug}`);

  // INV-001: anyone with the link sees the preview, never the exact place, and can answer after confirming an email.
  await outsider.reload();
  await expect(outsider.getByRole('heading', { name: 'Rooftop iftar' })).toBeVisible();
  await expect(outsider.getByText('Dhanmondi, Dhaka')).toBeVisible();
  await expect(outsider.getByText('Road 7A')).toHaveCount(0);

  const first = await guestPage(browser, link, invited, /Your email address/);
  await expect(first.getByText('Road 7A')).toHaveCount(0);
  await first.getByRole('button', { name: 'Going' }).click();
  await expect(first.getByRole('status').filter({ hasText: 'Your place is confirmed' })).toBeVisible();
  await expect(first.getByText('House 12, Road 7A, roof')).toBeVisible();

  // One place only: a second guest by link is told it is full and keeps no seat.
  const second = await guestPage(browser, link, email('linkguest'), /Your email address/);
  await second.getByRole('button', { name: 'Going' }).click();
  await expect(second.getByRole('status').filter({ hasText: 'This event is full' })).toBeVisible();
  await expect(second.getByText('House 12, Road 7A, roof')).toHaveCount(0);

  // The host's list shows both; removing the first frees the place.
  await page.reload();
  const list = page.getByRole('list', { name: 'Guest list' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list.getByRole('listitem').filter({ hasText: invited })).toContainText('Going');
  await list.getByRole('button', { name: `Remove ${invited}` }).click();
  await list.getByRole('button', { name: 'Yes, remove' }).click();
  await expect(list.getByRole('listitem').filter({ hasText: invited })).toContainText('Removed');
  await first.reload();
  await expect(first.getByRole('heading', { name: 'This invitation isn’t available' })).toBeVisible();
  await second.getByRole('button', { name: 'Going' }).click();
  await expect(second.getByRole('status').filter({ hasText: 'Your place is confirmed' })).toBeVisible();

  // EVT-013: cancel; the guest sees it and can no longer answer.
  await page.getByRole('button', { name: 'Cancel event' }).click();
  await page.getByRole('alert').getByRole('button', { name: 'Cancel event' }).click();
  await expect(page.getByText('Canceled', { exact: true })).toBeVisible();
  await second.reload();
  await expect(second.getByText('This event was canceled.')).toBeVisible();
  await expect(second.getByRole('button', { name: 'Going' })).toHaveCount(0);
});

test('an invite-only event shows nothing to an uninvited visitor, and a stale edit is refused', async ({ page, browser }) => {
  const host = email('host-io');
  await signInAt(page, '/host/new', host);
  await page.getByLabel('Title').fill('Board games, invited only');
  await page.getByLabel('Date to be announced').check();
  await page.getByLabel('Only people I invite').check();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/host\/[\w-]{12}$/);
  const slug = page.url().split('/').pop()!;
  await page.getByRole('button', { name: 'Publish' }).click();
  await expect(page.getByText(/invited people only/)).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/e/${slug}`);
  await expect(visitor.getByText('Board games, invited only')).toHaveCount(0);
  await expect(visitor.getByLabel('The email address this invitation was sent to')).toBeVisible();

  // EVT-009: two tabs edit; the second save is refused instead of overwriting the first.
  const other = await page.context().newPage();
  await page.goto(`/host/${slug}/edit`);
  await other.goto(`/host/${slug}/edit`);
  await page.getByLabel('Title').fill('Board games night');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Changes saved.' })).toBeVisible();
  await other.getByLabel('Title').fill('Something else');
  await other.getByRole('button', { name: 'Save changes' }).click();
  await expect(other.getByRole('status').filter({ hasText: 'Someone saved this event after you opened it' })).toBeVisible();
  await page.goto(`/host/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Board games night');
});

test('a repeated wall time asks which one is meant, and the event saves again after reopening (AT-EVT-003)', async ({ page }) => {
  await signInAt(page, '/host/new', email('host-dst'));
  await page.getByLabel('Title').fill('Clocks go back');
  // 7 November 2027, 01:30 happens twice in New York.
  await page.getByLabel('Time zone').selectOption('America/New_York');
  await page.getByLabel('Start date').fill('2027-11-07');
  await page.getByLabel('Start time').fill('01:30');
  await page.getByRole('button', { name: 'Create draft' }).click();
  const which = page.getByRole('group', { name: 'Which start time do you mean?' });
  await expect(which).toBeVisible();
  await which.getByRole('radio', { name: /^The second one/ }).check();
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page).toHaveURL(/\/host\/[\w-]{12}$/);

  // Reopened, the stored instant brings its choice back, so an unrelated edit saves.
  await page.getByRole('link', { name: 'Edit details' }).click();
  await page.getByLabel('Title').fill('Clocks go back, again');
  await expect(page.getByRole('status').filter({ hasText: /Draft saved/ })).toBeVisible();
  await expect(page.getByText('There is a problem')).toHaveCount(0);
});
