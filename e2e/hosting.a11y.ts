// Hosting visual accessibility: axe WCAG 2.2 AA on the dashboard, the event form and its errors, a draft, a published
// event with the invitation preview and a guest list, and the guest's preview, light and dark, phone and desktop.
import { expect, test } from '@playwright/test';
import { A11Y_VIEWPORTS, codeFor, email, noViolations } from './auth-fixtures.ts';

for (const viewport of A11Y_VIEWPORTS) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`hosting screens pass axe (${colorScheme}, ${viewport.width} px)`, async ({ page, browser }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const host = email('a11y-host');
      await page.goto('/sign-in?next=%2Fhost', { waitUntil: 'networkidle' });
      await page.getByLabel('Email address').fill(host);
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await page.getByLabel('6-digit code').fill(await codeFor(host));
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page).toHaveURL(/\/host$/);
      await noViolations(page, 'dashboard empty');

      await page.goto('/host/new');
      await expect(page.getByLabel('Title')).toBeVisible();
      await noViolations(page, 'form empty');
      await page.getByLabel('Places').fill('zero');
      await page.getByRole('button', { name: 'Create draft' }).click();
      await expect(page.getByText('There is a problem')).toBeVisible();
      await noViolations(page, 'form errors');
      // AT-EVT-003: the question for a wall time that happens twice.
      await page.getByLabel('Time zone').selectOption('America/New_York');
      await page.getByLabel('Start date').fill('2027-11-07');
      await page.getByLabel('Start time').fill('01:30');
      await page.getByRole('button', { name: 'Create draft' }).click();
      await expect(page.getByRole('group', { name: 'Which start time do you mean?' })).toBeVisible();
      await noViolations(page, 'ambiguous time');

      await page.getByLabel('Title').fill('Accessible supper with a long title that wraps across lines');
      await page.getByLabel('Description').fill('Bring a dish.\n- One\n- Two https://example.org');
      await page.getByLabel('Start date').fill('2027-03-05');
      await page.getByLabel('Start time').fill('18:15');
      await page.getByLabel('Area').fill('Dhanmondi, Dhaka');
      await page.getByLabel('Exact address or meeting link').fill('House 12');
      await page.getByLabel('Places').fill('5');
      await page.getByRole('button', { name: 'Create draft' }).click();
      await expect(page.getByText('Draft: only you can see this')).toBeVisible();
      await noViolations(page, 'draft');
      const slug = page.url().split('/').pop()!;

      await page.getByRole('button', { name: 'Publish' }).click();
      await expect(page.getByRole('heading', { name: 'Share' })).toBeVisible();
      await page.getByLabel('Email addresses').fill(`${email('a11y-guest')}, nope`);
      await page.getByRole('button', { name: 'Preview invitations' }).click();
      await expect(page.getByRole('list', { name: 'Will be invited' })).toBeVisible();
      await noViolations(page, 'invite preview');
      await page.getByRole('button', { name: 'Send 1 invitation' }).click();
      await expect(page.getByRole('list', { name: 'Guest list' })).toBeVisible();
      await noViolations(page, 'guest list');
      await page.getByRole('button', { name: 'Cancel event' }).click();
      await noViolations(page, 'cancel confirm');

      await page.goto(`/host/${slug}/edit`);
      await noViolations(page, 'edit');
      await page.goto('/host');
      await noViolations(page, 'dashboard listed');

      const guest = await (await browser.newContext({ viewport, colorScheme })).newPage();
      await guest.goto(`/e/${slug}`);
      await expect(guest.getByRole('heading', { name: /Accessible supper/ })).toBeVisible();
      await noViolations(guest, 'guest preview');
    });
  }
}
