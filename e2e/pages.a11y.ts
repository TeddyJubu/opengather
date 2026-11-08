import { test } from '@playwright/test';
import { noViolations } from './auth-fixtures.ts';

for (const colorScheme of ['light', 'dark'] as const) {
  for (const path of ['/', '/system']) {
    test(`${path} has no WCAG 2.2 AA violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await noViolations(page);
    });
  }
}
