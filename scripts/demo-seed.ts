// Development only: inserts the FND-010 seed events and invites every seed user to each, so a person can try the
// invitation, RSVP, settings, recovery and data screens locally. Also creates the two DEMO_ACCOUNTS: the host owns
// every demo event (host dashboard), the member is invited to all of them. Idempotent. Codes arrive in Mailpit, never
// real mail.
// ponytail: no host UI exists yet (EVT-*), so every seed user is invited to every event; P1-T04 replaces this with real
// seed rows and hosts.
import { createDb, findEventBySlug, insertEvent, insertInvitation } from '@cool-events/db';
import { DEMO_ACCOUNTS } from '@cool-events/domain';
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
const [host, member] = DEMO_ACCOUNTS;
try {
  // Already account holders, as if each had signed in and chosen to create an account (AUTH-003). An address that
  // signed in earlier as a guest keeps its row and is promoted.
  const ids: Record<string, string> = {};
  for (const a of DEMO_ACCOUNTS) {
    const { rows } = await pool.query<{ id: string }>(
      `insert into auth_users (id, name, email, email_verified, kind) values ($1, $2, $3, true, 'account')
       on conflict (email) do update set kind = 'account', email_verified = true, updated_at = now() returning id`,
      [a.id, a.name, a.email],
    );
    ids[a.email] = rows[0]!.id;
  }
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
    await pool.query('update events set owner_id = $1 where id = $2', [ids[host.email], event.id]);
    for (const email of [...seed.users.map((u) => u.email), member.email]) await insertInvitation(db, event.id, email);
    console.log(`http://127.0.0.1:3210/e/${e.slug}  ${e.title}`);
  }
  console.log(`Host: ${host.email} (owns these, see /host). Member: ${member.email}. Codes: http://127.0.0.1:58025`);
} finally {
  await pool.end();
}
