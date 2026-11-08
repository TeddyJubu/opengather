// AT-EVT-001..003, AT-EVT-007..009, AT-EVT-013, AT-INV-001, AT-INV-003 integration on real PostgreSQL and Mailpit:
// drafts, validation, publishing, visibility, optimistic edits, invitations and their emails, removal and cancellation.
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@cool-events/db';
import {
  ForbiddenError,
  WORKER,
  blockAddress,
  cancelEvent,
  createEvent,
  deliverEventEmail,
  listHostedEvents,
  listMyInvitations,
  loadHostEvent,
  loadInvitation,
  processDeletion,
  publishEvent,
  removeGuest,
  requestDeletion,
  respondToInvitation,
  sendInvitations,
  sessionActor,
  updateEvent,
  type Actor,
  type EventInput,
} from '@cool-events/domain';
import { client, testRuntime, uniqueEmail } from './auth-client.ts';
import { waitForMessage } from './mailpit.ts';

const rt = testRuntime();
afterAll(() => rt.close());

// One client (network) per sign-in: these tests sign many people in, and the per-network budget has its own tests.
async function signIn(email: string, extra: object): Promise<Actor> {
  const c = client(rt);
  c.advance(61);
  const { status, cookie } = await c.verify(email, extra);
  expect(status).toBe(200);
  return sessionActor(await c.session(cookie!));
}
const account = (email = uniqueEmail('host')) => signIn(email, { createAccount: true });
const guest = (slug: string, email = uniqueEmail('guest')) => signIn(email, { guestEvent: slug });
const one = async (q: ReturnType<typeof sql>) => (await rt.deps.db.execute(q)).rows[0] as Record<string, unknown> | undefined;

const input = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Rooftop iftar',
  description: 'Bring a dish.\n- Dates provided',
  tbd: false,
  startDate: '2027-03-05',
  startTime: '18:15',
  startChoice: '',
  endDate: '',
  endTime: '',
  endChoice: '',
  timeZone: 'Asia/Dhaka',
  locationArea: 'Dhanmondi, Dhaka',
  venue: 'House 12, Road 7A, roof',
  capacity: '',
  visibility: 'unlisted',
  ...over,
});

async function published(host: Actor, over: Partial<EventInput> = {}) {
  const r = await createEvent(rt.deps, host, input(over));
  if (r.status !== 'saved') throw new Error(`create failed: ${JSON.stringify(r)}`);
  expect(await publishEvent(rt.deps, host, r.slug)).toEqual({ status: 'published' });
  return r.slug;
}

/** Runs every queued event-email job for these invitations, as the worker would (at least once). */
async function deliverAll(slug: string, kind: 'invitation' | 'canceled') {
  const rows = (
    await rt.deps.db.execute(
      sql`select i.id from invitations i join events e on e.id = i.event_id where e.slug = ${slug} order by i.created_at`,
    )
  ).rows as { id: string }[];
  const out = [];
  for (const r of rows) out.push(await deliverEventEmail(rt.deps, WORKER, r.id, kind));
  return out;
}

describe('drafts and validation (EVT-001..003)', () => {
  it('saves a draft only its host can see, lists it on the dashboard, and notifies nobody', async () => {
    const host = await account();
    const r = await createEvent(rt.deps, host, input({ visibility: 'unlisted' }));
    expect(r).toMatchObject({ status: 'saved', version: 1 });
    const slug = (r as { slug: string }).slug;
    expect(slug).toMatch(/^[\w-]{12}$/);
    expect(await listHostedEvents(rt.deps, host)).toEqual([expect.objectContaining({ slug, status: 'draft' })]);
    // Anyone else: exactly what an unknown link shows.
    expect(await loadInvitation(rt.deps, { kind: 'anonymous' }, slug)).toEqual({
      state: 'verify',
      signedInElsewhere: false,
      preview: null,
    });
    const stranger = await account();
    expect(await loadInvitation(rt.deps, stranger, slug)).toMatchObject({ state: 'denied', reason: 'not_invited' });
    await expect(loadHostEvent(rt.deps, stranger, slug)).rejects.toBeInstanceOf(ForbiddenError);
    // Not even "closed": an answer to a draft looks like an answer to an unknown link (ADR-031).
    await expect(respondToInvitation(rt.deps, stranger, slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    expect(
      await one(sql`select count(*)::int as n from invitations i join events e on e.id = i.event_id where e.slug = ${slug}`),
    ).toEqual({ n: 0 });
  });

  it('refuses a guest session and an anonymous actor', async () => {
    await expect(createEvent(rt.deps, { kind: 'anonymous' }, input())).rejects.toBeInstanceOf(ForbiddenError);
    const host = await account();
    const slug = await published(host);
    const g = await guest(slug);
    await expect(createEvent(rt.deps, g, input())).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('validates the title, dates and capacity, and asks which repeated wall time is meant', async () => {
    const host = await account();
    const bad = await createEvent(
      rt.deps,
      host,
      input({ title: 'x'.repeat(121), capacity: '0', startDate: '2027-03-14', startTime: '02:30', timeZone: 'America/New_York' }),
    );
    expect(bad).toMatchObject({
      status: 'invalid',
      errors: { title: expect.any(String), capacity: expect.any(String), start: expect.stringContaining('does not exist') },
    });

    const twice = input({ startDate: '2026-11-01', startTime: '01:30', timeZone: 'America/New_York' });
    const ask = await createEvent(rt.deps, host, twice);
    expect(ask).toMatchObject({ status: 'invalid', ambiguous: [{ field: 'start' }] });
    const later = await createEvent(rt.deps, host, { ...twice, startChoice: 'later' });
    expect(later.status).toBe('saved');
    const row = await one(sql`select starts_at from events where slug = ${(later as { slug: string }).slug}`);
    expect(new Date(row!.starts_at as string).toISOString()).toBe('2026-11-01T06:30:00.000Z');

    const tbd = await createEvent(rt.deps, host, input({ tbd: true, startDate: '', startTime: '' }));
    expect(tbd.status).toBe('saved');
    const end = await createEvent(rt.deps, host, input({ endDate: '2027-03-05', endTime: '18:00' }));
    expect(end).toMatchObject({ status: 'invalid', errors: { end: 'The end must be after the start.' } });
  });

  it('refuses to publish an event in the past, and publishing twice is one publication', async () => {
    const host = await account();
    const past = await createEvent(rt.deps, host, input({ startDate: '2020-01-01' }));
    expect(await publishEvent(rt.deps, host, (past as { slug: string }).slug)).toMatchObject({ status: 'invalid' });
    const slug = await published(host);
    expect(await publishEvent(rt.deps, host, slug)).toEqual({ status: 'published' });
    expect(await one(sql`select status, version from events where slug = ${slug}`)).toEqual({ status: 'published', version: 2 });
  });
});

describe('visibility and admission (EVT-004, EVT-008, INV-001)', () => {
  it('an unlisted link shows a preview without the exact venue, admits a verified stranger, and reveals the venue once confirmed', async () => {
    const host = await account();
    const slug = await published(host, { visibility: 'unlisted' });
    const anon = await loadInvitation(rt.deps, { kind: 'anonymous' }, slug);
    expect(anon).toMatchObject({ state: 'verify', preview: { title: 'Rooftop iftar', locationArea: 'Dhanmondi, Dhaka' } });
    expect(JSON.stringify(anon)).not.toContain('Road 7A');

    const g = await guest(slug);
    const before = await loadInvitation(rt.deps, g, slug);
    expect(before).toMatchObject({ state: 'invited', venue: null });
    expect(JSON.stringify(before)).not.toContain('Road 7A');
    expect(await respondToInvitation(rt.deps, g, slug, 'maybe')).toMatchObject({ status: 'saved' });
    expect(await loadInvitation(rt.deps, g, slug)).toMatchObject({ venue: null });
    expect(await respondToInvitation(rt.deps, g, slug, 'going')).toMatchObject({ status: 'saved' });
    expect(await loadInvitation(rt.deps, g, slug)).toMatchObject({ venue: 'House 12, Road 7A, roof' });

    // The joiner appears on the host's list, marked as having joined by link; the link grants no management.
    const view = await loadHostEvent(rt.deps, host, slug);
    expect(view.guests).toEqual([expect.objectContaining({ source: 'link', status: 'Going' })]);
    await expect(loadHostEvent(rt.deps, g, slug)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('an invite-only event looks like an unknown link, and a verified stranger cannot answer it', async () => {
    const host = await account();
    const slug = await published(host, { visibility: 'invite_only' });
    expect(await loadInvitation(rt.deps, { kind: 'anonymous' }, slug)).toEqual({
      state: 'verify',
      signedInElsewhere: false,
      preview: null,
    });
    // Verifying at the link grants no event scope to an uninvited address.
    const c = client(rt);
    c.advance(61);
    expect((await c.verify(uniqueEmail('stranger'), { guestEvent: slug })).status).toBe(403);
    const stranger = await account();
    expect(await loadInvitation(rt.deps, stranger, slug)).toMatchObject({ state: 'denied', reason: 'not_invited' });
    await expect(respondToInvitation(rt.deps, stranger, slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('editing (EVT-009)', () => {
  it('refuses a stale version, asks before moving a published event people answered, and never lowers capacity below seats taken', async () => {
    const host = await account();
    const slug = await published(host, { capacity: '5' });
    const g = await guest(slug);
    await respondToInvitation(rt.deps, g, slug, 'going');

    expect(await updateEvent(rt.deps, host, slug, input({ title: 'Old tab' }), 1, false)).toEqual({ status: 'conflict' });
    const moved = input({ capacity: '5', startTime: '19:00' });
    expect(await updateEvent(rt.deps, host, slug, moved, 2, false)).toEqual({ status: 'confirm', affected: 1 });
    expect(await one(sql`select version from events where slug = ${slug}`)).toEqual({ version: 2 });
    expect(await updateEvent(rt.deps, host, slug, moved, 2, true)).toMatchObject({ status: 'saved', version: 3 });
    // Wording-only edits never ask.
    expect(await updateEvent(rt.deps, host, slug, { ...moved, title: 'Rooftop iftar!' }, 3, false)).toMatchObject({
      status: 'saved',
    });

    const lower = await updateEvent(rt.deps, host, slug, { ...moved, capacity: '0' }, 4, true);
    expect(lower).toMatchObject({ status: 'invalid' });
    const stranger = await account();
    await expect(updateEvent(rt.deps, stranger, slug, moved, 4, true)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('invitations by email (INV-003)', () => {
  it('creates one invitation per address, emails each once with the link, and a repeat queues nothing', async () => {
    const host = await account();
    const slug = await published(host, { visibility: 'invite_only' });
    const a = uniqueEmail('inv-a');
    const b = uniqueEmail('inv-b');
    expect(await sendInvitations(rt.deps, host, slug, [a, b.toUpperCase(), a, 'not-an-address'])).toEqual({
      status: 'sent',
      count: 2,
    });
    expect(await sendInvitations(rt.deps, host, slug, [a])).toEqual({ status: 'sent', count: 0 });
    expect(await deliverAll(slug, 'invitation')).toEqual(['sent', 'sent']);
    // At least once: running the jobs again sends nothing more.
    expect(await deliverAll(slug, 'invitation')).toEqual(['skipped', 'skipped']);
    const id = (await one(sql`select i.id, i.created_at from invitations i where recipient_email = ${a}`))!;
    const stamp = new Date(
      (await one(sql`select email_requested_at from invitations where id = ${id.id as string}`))!.email_requested_at as string,
    ).getTime();
    const mail = await waitForMessage(`invitation-${id.id as string}-${stamp}@cool-events.invalid`);
    expect(mail.Subject).toContain('Rooftop iftar');

    // The invited address can now open the invite-only event and answer it.
    const g = await guest(slug, a);
    expect(await loadInvitation(rt.deps, g, slug)).toMatchObject({ state: 'invited' });
    expect((await loadHostEvent(rt.deps, host, slug)).guests.map((x) => x.delivery)).toEqual(['sent', 'sent']);
  });

  it('refuses drafts, and the worker skips an address that blocked the host', async () => {
    const host = await account();
    const draft = await createEvent(rt.deps, host, input());
    expect(await sendInvitations(rt.deps, host, (draft as { slug: string }).slug, [uniqueEmail('x')])).toEqual({
      status: 'not_published',
    });

    const slug = await published(host);
    const blockerEmail = uniqueEmail('blocker');
    const blocker = await account(blockerEmail);
    await blockAddress(rt.deps, blocker, (host as { email: string }).email);
    await sendInvitations(rt.deps, host, slug, [blockerEmail]);
    expect(await deliverAll(slug, 'invitation')).toEqual(['skipped']);
  });
});

describe('removing guests and canceling (EVT-013)', () => {
  it('removing a guest frees their seat and stops their link', async () => {
    const host = await account();
    const slug = await published(host, { capacity: '1' });
    const email = uniqueEmail('removed');
    const g = await guest(slug, email);
    await respondToInvitation(rt.deps, g, slug, 'going');
    await removeGuest(rt.deps, host, slug, email);
    expect(
      await one(sql`select confirmed_seats from event_capacity c join events e on e.id = c.event_id where e.slug = ${slug}`),
    ).toEqual({ confirmed_seats: 0 });
    expect(await loadInvitation(rt.deps, g, slug)).toMatchObject({ state: 'denied', reason: 'removed' });
    await expect(respondToInvitation(rt.deps, g, slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    // The freed seat is available to someone else.
    expect(await respondToInvitation(rt.deps, await guest(slug), slug, 'going')).toMatchObject({ status: 'saved' });
    // Pasting the removed address again neither re-invites nor emails them (review finding).
    expect(await sendInvitations(rt.deps, host, slug, [email])).toEqual({ status: 'sent', count: 0 });
    expect(await one(sql`select revoked_at is not null as revoked from invitations where recipient_email = ${email}`)).toEqual({
      revoked: true,
    });
  });

  it('cancels once, closes responses, and tells only the guests who said Going or Maybe', async () => {
    const host = await account();
    const slug = await published(host);
    const going = await guest(slug);
    const declined = await guest(slug);
    await respondToInvitation(rt.deps, going, slug, 'going');
    await respondToInvitation(rt.deps, declined, slug, 'declined');
    expect(await cancelEvent(rt.deps, host, slug)).toEqual({ status: 'canceled' });
    expect(await cancelEvent(rt.deps, host, slug)).toEqual({ status: 'canceled' });
    const jobs = await one(
      sql`select count(*)::int as n from pgboss.job where name = 'event-email' and data->>'kind' = 'canceled' and data->>'invitationId' in (select i.id::text from invitations i join events e on e.id = i.event_id where e.slug = ${slug})`,
    );
    expect(jobs).toEqual({ n: 1 });
    expect(await respondToInvitation(rt.deps, declined, slug, 'going')).toEqual({ status: 'closed' });
    expect(await loadInvitation(rt.deps, going, slug)).toMatchObject({ state: 'invited', event: { status: 'canceled' } });
    expect(await listMyInvitations(rt.deps, await signIn((going as { email: string }).email, { createAccount: true }))).toEqual([
      expect.objectContaining({ label: 'Canceled' }),
    ]);
    await expect(updateEvent(rt.deps, host, slug, input(), 3, true)).resolves.toEqual({ status: 'canceled' });
  });

  it('canceling a draft deletes it', async () => {
    const host = await account();
    const r = await createEvent(rt.deps, host, input());
    expect(await cancelEvent(rt.deps, host, (r as { slug: string }).slug)).toEqual({ status: 'deleted' });
    expect(await listHostedEvents(rt.deps, host)).toEqual([]);
  });

  it('deleting a host account deletes their drafts and cancels their published events', async () => {
    const hostEmail = uniqueEmail('leaving-host');
    const host = await account(hostEmail);
    await createEvent(rt.deps, host, input({ title: 'Draft to drop' }));
    const slug = await published(host);
    const g = await guest(slug);
    await respondToInvitation(rt.deps, g, slug, 'going');
    await requestDeletion(rt.deps, host, hostEmail);
    const del = await one(
      sql`select d.id from account_deletions d join auth_users u on u.id = d.user_id where u.email = ${hostEmail}`,
    );
    expect(await processDeletion(rt.deps, WORKER, del!.id as string)).toBe('completed');
    expect(await one(sql`select status, owner_id from events where slug = ${slug}`)).toEqual({
      status: 'canceled',
      owner_id: null,
    });
    expect(await one(sql`select count(*)::int as n from events where title = 'Draft to drop' and owner_id is null`)).toEqual({
      n: 0,
    });
    expect(await deliverAll(slug, 'canceled')).toEqual(['sent']);
  });
});

describe('PR #6 review fixes', () => {
  it('a canceled invite-only event tells only its invitees that it is closed', async () => {
    const host = await account();
    const slug = await published(host, { visibility: 'invite_only' });
    const invited = uniqueEmail('invited');
    await sendInvitations(rt.deps, host, slug, [invited]);
    const guestActor = await guest(slug, invited);
    const stranger = await account();
    expect(await cancelEvent(rt.deps, host, slug)).toEqual({ status: 'canceled' });
    expect(await respondToInvitation(rt.deps, guestActor, slug, 'going')).toEqual({ status: 'closed' });
    await expect(respondToInvitation(rt.deps, stranger, slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('an event in a repeated hour reopens with its choice and saves again', async () => {
    const host = await account();
    // 7 November 2027, 01:30 happens twice in New York.
    const r = await createEvent(
      rt.deps,
      host,
      input({ timeZone: 'America/New_York', startDate: '2027-11-07', startTime: '01:30', startChoice: 'later' }),
    );
    if (r.status !== 'saved') throw new Error(`create failed: ${JSON.stringify(r)}`);
    const before = await loadHostEvent(rt.deps, host, r.slug);
    expect(before.input.startChoice).toBe('later');
    const saved = await updateEvent(rt.deps, host, r.slug, { ...before.input, title: 'Renamed' }, before.event.version, false);
    expect(saved).toMatchObject({ status: 'saved' });
    const after = await loadHostEvent(rt.deps, host, r.slug);
    expect(after.event.startsAt).toEqual(before.event.startsAt);
    expect(after.event.startsAt!.toISOString()).toBe('2027-11-07T06:30:00.000Z');
  });

  it('stores a 120-character title, counted in characters, and the database itself refuses 121 (AT-EVT-002)', async () => {
    const host = await account();
    const title = 'ই'.repeat(120);
    const r = await createEvent(rt.deps, host, input({ title }));
    if (r.status !== 'saved') throw new Error(`create failed: ${JSON.stringify(r)}`);
    expect(await one(sql`select title from events where slug = ${r.slug}`)).toEqual({ title });
    await expect(rt.deps.db.execute(sql`update events set title = ${'x'.repeat(121)} where slug = ${r.slug}`)).rejects.toThrow();
  });
});
