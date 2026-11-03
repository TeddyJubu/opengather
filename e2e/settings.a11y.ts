// AT-AUTH-004..006 visual accessibility: axe WCAG 2.2 AA on every settings page and its states (empty, validation,
// saved, confirmation, muted, guest refusal), light and dark, at a 375 px phone width and on desktop.
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';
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
    test(`settings pages and their states pass axe (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const me = email('a11y-settings');
      const slug = await seedInvitation({ title: 'Accessible lantern walk with a long title that wraps', invite: [me] });
      await signIn(page, me);

      await page.goto('/settings');
      await noViolations(page, 'settings index');

      await page.goto('/settings/profile');
      await noViolations(page, 'profile empty');
      await page.getByLabel('Month', { exact: true }).selectOption('April');
      await page.getByLabel('Day', { exact: true }).selectOption('31');
      await page.getByLabel('Link 1').fill('https://example.com/me');
      await page.getByRole('button', { name: 'Save profile' }).click();
      await expect(page.getByRole('group', { name: 'There is a problem' })).toBeFocused();
      await noViolations(page, 'profile validation');
      await page.getByLabel('Display name').fill('Accessible name');
      await page.getByLabel('Day', { exact: true }).selectOption('30');
      await page.getByLabel('Link 1').fill('https://github.com/accessible');
      await page.getByLabel('Show my birthday on my profile').check();
      await page.getByRole('button', { name: 'Save profile' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Profile saved.' })).toBeVisible();
      await noViolations(page, 'profile saved');
      await page.reload();
      await page.getByLabel('Choose a photo').setInputFiles({
        name: 'me.png',
        mimeType: 'image/png',
        buffer: await sharp({ create: { width: 300, height: 300, channels: 3, background: '#48c' } })
          .png()
          .toBuffer(),
      });
      await page.getByRole('button', { name: 'Upload photo' }).click();
      await expect(page.getByRole('img', { name: 'Your profile photo' })).toBeVisible({ timeout: 30_000 });
      await noViolations(page, 'profile with photo');

      await page.goto('/settings/sessions');
      await noViolations(page, 'sessions single device');
      await page.getByRole('button', { name: 'Sign out everywhere…' }).click();
      await noViolations(page, 'sessions confirm');
      await page.getByRole('button', { name: 'Cancel' }).click();

      await page.goto('/settings/notifications');
      await noViolations(page, 'notifications empty mutes');
      await page.goto(`/e/${slug}`);
      await page.getByRole('button', { name: 'Mute this event' }).click();
      await expect(page.getByRole('button', { name: 'Mute this event', pressed: true })).toBeVisible();
      await noViolations(page, 'event muted');
      await page.goto('/settings/notifications');
      await page.getByRole('group', { name: 'Events' }).getByLabel('Email').uncheck();
      await page.getByRole('button', { name: 'Save notification settings' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Notification settings saved.' })).toBeVisible();
      await noViolations(page, 'notifications saved with muted list');
    });

    test(`the guest refusal on settings passes axe (${colorScheme}, ${viewport.width} px)`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      const guest = email('a11y-settings-guest');
      const slug = await seedInvitation({ title: 'Guest only', invite: [guest] });
      await page.goto(`/e/${slug}`);
      await page.getByLabel('The email address this invitation was sent to').fill(guest);
      await page.getByRole('button', { name: 'Email me a code' }).click();
      await page.getByLabel('6-digit code').fill(await codeFor(guest));
      await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
      await expect(page.getByRole('button', { name: 'Mute this event' })).toBeVisible();
      await page.goto('/settings/profile');
      await expect(page.getByRole('heading', { level: 1, name: 'Settings need an account' })).toBeVisible();
      await noViolations(page, 'guest refused');
    });
  }
}
