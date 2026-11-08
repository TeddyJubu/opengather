// AT-FND-009: axe finds no WCAG 2.2 AA violation in the design-system specimens, including the error state,
// at phone and desktop widths in both color schemes.
import { expect, test } from '@playwright/test';
import { noViolations } from './auth-fixtures.ts';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 1000 },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`/design at ${viewport.width}px (${colorScheme}), before and after a failed submit`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      await page.goto('/design');
      await noViolations(page);
      await page.getByRole('button', { name: 'Send RSVP' }).click();
      await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible();
      await noViolations(page);
    });
  }
}
