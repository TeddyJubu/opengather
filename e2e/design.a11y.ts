// AT-FND-009: axe finds no WCAG 2.2 AA violation in the design-system specimens, including the error state,
// at phone and desktop widths in both color schemes.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const analyze = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1440, height: 1000 },
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`/design at ${viewport.width}px (${colorScheme}), before and after a failed submit`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme });
      await page.goto('/design');
      expect(await analyze(page)).toEqual([]);
      await page.getByRole('button', { name: 'Send RSVP' }).click();
      await expect(page.getByRole('heading', { name: 'There is a problem' })).toBeVisible();
      expect(await analyze(page)).toEqual([]);
    });
  }
}
