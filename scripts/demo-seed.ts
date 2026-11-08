// Development only: inserts the FND-010 seed events and invites every seed user to each, so a person can try the
// invitation, RSVP, settings, recovery and data screens locally. Idempotent. Codes arrive in Mailpit, never real mail.
// ponytail: no host UI exists yet (EVT-*), so every seed user is invited to every event; P1-T04 replaces this with real
// seed rows and hosts.
import { createDb, findEventBySlug, insertEvent, insertInvitation } from '@cool-events/db';
import { seed } from '@cool-events/test-support';

const url = process.env.DATABASE_URL ?? 'postgres://cool_events:cool_events@127.0.0.1:55432/cool_events';
// Loopback alone is not enough: a self-hosted production database is often on 127.0.0.1 too.
if (process.env.COOL_EVENTS_MODE === 'production' || process.env.NODE_ENV === 'production')
  throw new Error('demo:seed never runs in production mode');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname))
  throw new Error('demo:seed only runs against a local database');

const { db, pool } = createDb(url, 1);
const extra = {
  slug: 'demo-tiny-supper',
  title: 'Tiny supper (2 seats)',
  timeZone: 'Asia/Dhaka',
  startsAt: '2027-01-10T13:00:00.000Z',
  capacity: 2,
};
try {
  for (const e of [...seed.events.map((e, i) => ({ ...e, slug: `demo-${i + 1}`, capacity: null })), extra]) {
    const event =
      (await findEventBySlug(db, e.slug)) ??
      (await insertEvent(db, {
        slug: e.slug,
        title: e.title,
        timeZone: e.timeZone,
        startsAt: new Date(e.startsAt),
        capacity: e.capacity,
      }));
    for (const u of seed.users) await insertInvitation(db, event.id, u.email);
    console.log(`http://127.0.0.1:3210/e/${e.slug}  ${e.title}`);
  }
  console.log(`Invited: ${seed.users.map((u) => u.email).join(', ')}. Codes: http://127.0.0.1:58025`);
} finally {
  await pool.end();
}
