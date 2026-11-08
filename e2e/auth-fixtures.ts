// Seeds the e2e database through the same repository functions the app uses, reads codes from Mailpit, and holds the
// sign-in and axe steps the specs share.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { createDb, insertEvent, insertInvitation } from '@cool-events/db';
import { E2E_DATABASE_URL } from '../tests/env.ts';
import { codeIn, messagesTo, poll, textOf } from '../tests/mailpit.ts';

const run = `${Date.now().toString(36)}${process.pid}`;
let n = 0;
export const email = (name: string) => `${name}-${run}-${++n}@example.test`;

export async function seedInvitation(opts: { title: string; invite: string[]; capacity?: number | null }) {
  const { db, pool } = createDb(E2E_DATABASE_URL, 1);
  try {
    const slug = `e2e-${run}-${++n}`;
    const event = await insertEvent(db, {
      slug,
      title: opts.title,
      timeZone: 'Asia/Dhaka',
      startsAt: new Date('2027-02-21T12:30:00Z'),
      capacity: opts.capacity ?? null,
    });
    for (const e of opts.invite) await insertInvitation(db, event.id, e);
    return slug;
  } finally {
    await pool.end();
  }
}

/** Waits until at least `count` messages reached `to`, then returns the code in the newest one. */
export function codeFor(to: string, count = 1, timeoutMs = 20_000): Promise<string> {
  return poll(
    async () => {
      const messages = await messagesTo(to);
      return messages.length >= count ? codeIn(await textOf(messages[0]!.ID)) : null;
    },
    timeoutMs,
    `No code number ${count} for ${to}`,
  );
}

/** Signs in at /sign-in. `nth` is how many codes this address has received so far, this one included. */
export async function signIn(page: Page, address: string, nth = 1) {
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

/** Opens an invitation as a guest: confirms the invited address with an emailed code. */
export async function openInvitation(page: Page, slug: string, address: string) {
  await page.goto(`/e/${slug}`);
  await page.getByLabel('The email address this invitation was sent to').fill(address);
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('6-digit code').fill(await codeFor(address));
  await page.getByRole('button', { name: 'Confirm and open invitation' }).click();
}

/** The phone and desktop sizes the accessibility specs check. */
export const A11Y_VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 1440, height: 1000 },
];

/** Asserts axe finds no WCAG 2.2 AA violation on the page; `state` names the screen in the failure. */
export async function noViolations(page: Page, state?: string) {
  // A server action's refresh briefly swaps the streamed <title>; scan the settled page, not that gap. A page that never
  // gets a title still fails here.
  await expect(page).toHaveTitle(/\S/);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const prefix = state ? `${state} ` : '';
  expect(violations.map((v) => `${prefix}${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
