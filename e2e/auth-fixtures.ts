// Seeds the e2e database through the same repository functions the app uses, and reads codes from Mailpit.
import { createDb, insertEvent, insertInvitation } from '@opengather/db';
import { E2E_DATABASE_URL, MAILPIT_URL } from '../tests/env.ts';
import { codeIn } from '../tests/mailpit.ts';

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
export async function codeFor(to: string, count = 1, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const { messages } = (await res.json()) as { messages: { ID: string }[] };
    if (messages.length >= count) {
      const full = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`)).json()) as { Text: string };
      const code = codeIn(full.Text);
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No code number ${count} for ${to} within ${timeoutMs} ms`);
}
