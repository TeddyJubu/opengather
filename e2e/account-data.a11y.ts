// AT-AUTH-007..010 visual accessibility: axe WCAG 2.2 AA on blocks, display, data, deletion and recovery pages and their
// states, light and dark, at a 375 px phone width and on desktop, plus the saved more-contrast override.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { codeFor, email, seedInvitation } from './auth-fixtures.ts';

async function noViolations(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${state} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

async function signIn(page: Page, address: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email address').fill(address);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(address));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account$/);
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1440, height: 1000 },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`blocks, display, data and deletion pass axe (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const me = email('a11y-account');
      await signIn(page, me);

      await page.goto('/settings/blocks');
      await noViolations(page, 'blocks empty');
      await page.getByLabel('Email address to block').fill('not an address');
      await page.getByRole('button', { name: 'Block', exact: true }).click();
      await expect(page.getByText('Enter a valid email address, like name@example.com.')).toBeVisible();
      await noViolations(page, 'blocks validation');
      await page.getByLabel('Email address to block').fill(email('a11y-blocked'));
      await page.getByRole('button', { name: 'Block', exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: 'is blocked.' })).toBeVisible();
      await noViolations(page, 'blocks listed');

      await page.goto('/settings/display');
      await noViolations(page, 'display default');

      await page.goto('/settings/data');
      await noViolations(page, 'data none');
      await page.getByRole('button', { name: 'Prepare my data' }).click();
      await expect(page.getByRole('button', { name: 'Check again' })).toBeVisible();
      await noViolations(page, 'data queued');

      await page.goto('/settings/data/delete');
      await noViolations(page, 'delete impact');
      await page.getByLabel('Type your email address to confirm').fill('someone-else@example.test');
      await page.getByRole('button', { name: 'Delete my account' }).click();
      await expect(page.getByText('That is not the email address of this account. Nothing was deleted.')).toBeVisible();
      await noViolations(page, 'delete mismatch');

      // The saved override for the opposite scheme, with more contrast, on the same pages.
      await page.goto('/settings/display');
      await page.getByRole('radio', { name: colorScheme === 'light' ? 'Dark' : 'Light' }).check();
      await page.getByRole('radio', { name: 'More contrast' }).check();
      await page.getByRole('button', { name: 'Save display settings' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Display settings saved.' })).toBeVisible();
      await noViolations(page, 'display overridden');
      await page.goto('/settings/blocks');
      await noViolations(page, 'blocks overridden');

      await page.goto('/settings/data/delete');
      await page.getByLabel('Type your email address to confirm').fill(me);
      await page.getByRole('button', { name: 'Delete my account' }).click();
      await expect(page).toHaveURL(/\/account-deleted$/);
      // The redirect is a client transition: the URL changes before the new page commits its title and content.
      await expect(page).toHaveTitle(/Account deleted/);
      await noViolations(page, 'account deleted');
    });

    test(`recovery passes axe (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const guest = email('a11y-recover');
      await seedInvitation({ title: 'Accessible recovery supper with a long title that wraps', invite: [guest] });
      await page.goto('/recover');
      await noViolations(page, 'recover form');
      await page.getByLabel('Email address').fill(guest);
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await expect(page.getByLabel('6-digit code')).toBeVisible();
      await noViolations(page, 'recover code');
      await page.getByLabel('6-digit code').fill(await codeFor(guest));
      await page.getByRole('button', { name: 'Confirm email' }).click();
      await expect(page.getByText('Your email is confirmed. Choose the event to open.')).toBeVisible();
      await noViolations(page, 'recover list');
    });
  }
}
