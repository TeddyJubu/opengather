// AT-AUTH-001..003 visual accessibility: axe WCAG 2.2 AA on every auth and invitation state, including the account
// claim and the not-invited refusal, light and dark, at a 375 px phone width and on desktop.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { codeFor, email, seedInvitation } from './auth-fixtures.ts';

async function noViolations(page: Page, state: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map((v) => `${state} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 1440, height: 1000 },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`invitation, RSVP and account states pass axe (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const guest = email('a11y');
      const slug = await seedInvitation({
        title: 'Accessible picnic with a long title that has to wrap neatly',
        invite: [guest],
      });

      await page.goto(`/e/${slug}`);
      await noViolations(page, 'verify');
      await page.getByLabel('The email address this invitation was sent to').fill('nope');
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await expect(page.getByRole('group', { name: 'There is a problem' })).toBeVisible();
      await noViolations(page, 'email error');

      await page.getByLabel('The email address this invitation was sent to').fill(guest);
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await expect(page.getByLabel('6-digit code')).toBeVisible();
      await noViolations(page, 'code step');
      await page.getByRole('button', { name: 'Send a new code' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Please wait' })).toBeVisible();
      await noViolations(page, 'rate limited');

      await page.getByLabel('6-digit code').fill(await codeFor(guest));
      await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
      await expect(page.getByRole('button', { name: 'Going' })).toBeVisible();
      await noViolations(page, 'invited');
      await page.getByRole('button', { name: 'Going' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'confirmed' })).toBeVisible();
      await noViolations(page, 'confirmed');

      await page.goto('/account');
      await noViolations(page, 'guest account page');

      // Account claim: the same address asks for a second code (after the resend delay) and signs in.
      await page.goto('/sign-in');
      await noViolations(page, 'sign in');
      await page.getByLabel('Email address').fill(guest);
      await expect(async () => {
        await page.getByRole('button', { name: 'Email me a code' }).click();
        await expect(page.getByLabel('6-digit code')).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 20_000 });
      await noViolations(page, 'claim code step');
      await page.getByLabel('6-digit code').fill(await codeFor(guest, 2));
      await page.getByRole('button', { name: 'Sign in' }).click();
      await expect(page.getByRole('list', { name: 'Your invitations' })).toBeVisible();
      await noViolations(page, 'claimed account');
    });

    test(`a not-invited address sees an accessible refusal (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const stranger = email('a11y-stranger');
      const slug = await seedInvitation({ title: 'Closed', invite: [email('invitee')] });
      await page.goto(`/e/${slug}`);
      await page.getByLabel('The email address this invitation was sent to').fill(stranger);
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await page.getByLabel('6-digit code').fill(await codeFor(stranger));
      await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
      // Filtered by text: Next's route announcer is also an (empty) alert once a client navigation has happened.
      await expect(page.getByRole('alert').filter({ hasText: 'We could not find an invitation for' })).toBeVisible();
      await noViolations(page, 'denied');
    });
  }
}
