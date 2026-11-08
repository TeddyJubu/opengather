// AT-AUTH-002 integration: a recipient verifies their email and RSVPs with no password and no app. Intent,
// moderation and seat allocation stay separate dimensions, and seats are allocated transactionally.
import { afterAll, describe, expect, it } from 'vitest';
import { insertEvent, revokeInvitation, sql } from '@cool-events/db';
import { ForbiddenError, loadInvitation, respondToInvitation, sessionActor, type Actor } from '@cool-events/domain';
import { client, seedEvent, testRuntime, uniqueEmail, uniqueSlug } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
afterAll(() => rt.close());

async function guestFor(event: { slug: string }, email: string): Promise<Actor> {
  const { status, cookie } = await c.verify(email, { guestEvent: event.slug });
  expect(status).toBe(200);
  return sessionActor(await c.session(cookie!));
}
const capacity = async (eventId: string) =>
  (await rt.deps.db.execute(sql`select total, confirmed_seats, held_seats from event_capacity where event_id = ${eventId}`))
    .rows[0];

describe('guest RSVP', () => {
  it('a verified guest with no password and no account sees the invitation and is confirmed as Going', async () => {
    const email = uniqueEmail('rsvp');
    const event = await seedEvent(rt, { title: 'Rooftop supper', invite: [email] });
    const anonymous = await loadInvitation(rt.deps, { kind: 'anonymous' }, event.slug);
    expect(anonymous).toEqual({ state: 'verify', signedInElsewhere: false, preview: null });
    expect(JSON.stringify(anonymous)).not.toContain('Rooftop');

    const actor = await guestFor(event, email);
    expect(actor.kind).toBe('guest');
    const view = await loadInvitation(rt.deps, actor, event.slug);
    expect(view).toMatchObject({ state: 'invited', asAccount: false, event: { title: 'Rooftop supper' }, participation: null });

    const res = await respondToInvitation(rt.deps, actor, event.slug, 'going');
    expect(res).toEqual({
      status: 'saved',
      participation: expect.objectContaining({ intent: 'going', allocation: 'confirmed', moderation: 'not_required' }),
    });
    expect(await capacity(event.id)).toMatchObject({ confirmed_seats: 1 });
    const [user] = (await rt.deps.db.execute(sql`select kind from auth_users where email = ${email}`)).rows;
    expect(user).toEqual({ kind: 'guest' });
    expect(
      (
        await rt.deps.db.execute(
          sql`select 1 from auth_accounts a join auth_users u on u.id = a.user_id where u.email = ${email}`,
        )
      ).rows,
    ).toEqual([]);
  });

  it('releases the seat exactly once on decline, and repeating a response changes nothing', async () => {
    const email = uniqueEmail('decline');
    const event = await seedEvent(rt, { invite: [email] });
    const actor = await guestFor(event, email);
    await respondToInvitation(rt.deps, actor, event.slug, 'going');
    await respondToInvitation(rt.deps, actor, event.slug, 'going');
    expect(await capacity(event.id)).toMatchObject({ confirmed_seats: 1 });
    const declined = await respondToInvitation(rt.deps, actor, event.slug, 'declined');
    expect(declined).toMatchObject({ status: 'saved', participation: { intent: 'declined', allocation: 'released' } });
    await respondToInvitation(rt.deps, actor, event.slug, 'declined');
    await respondToInvitation(rt.deps, actor, event.slug, 'maybe');
    expect(await capacity(event.id)).toMatchObject({ confirmed_seats: 0 });
  });

  it('never overbooks under concurrent Going responses, and refusals keep their prior state', async () => {
    const emails = Array.from({ length: 6 }, () => uniqueEmail('race'));
    const event = await seedEvent(rt, { capacity: 2, invite: emails });
    const actors = [];
    for (const e of emails) actors.push(await guestFor(event, e));
    const results = await Promise.all(actors.map((a) => respondToInvitation(rt.deps, a, event.slug, 'going')));
    expect(results.filter((r) => r.status === 'saved')).toHaveLength(2);
    expect(results.filter((r) => r.status === 'full')).toHaveLength(4);
    for (const r of results.filter((x) => x.status === 'full'))
      expect(r).toMatchObject({ participation: { allocation: 'none' } });
    expect(await capacity(event.id)).toMatchObject({ total: 2, confirmed_seats: 2 });
  });

  it('a full event refuses Going and leaves an existing response exactly as it was', async () => {
    const [holder, late] = [uniqueEmail('holder'), uniqueEmail('late-maybe')];
    const event = await seedEvent(rt, { capacity: 1, invite: [holder, late] });
    const lateActor = await guestFor(event, late);
    await respondToInvitation(rt.deps, lateActor, event.slug, 'maybe');
    const row = async () =>
      (
        await rt.deps.db.execute(
          sql`select p.intent, p.moderation, p.allocation, p.revision from participations p
              join auth_users u on u.id = p.user_id where p.event_id = ${event.id} and u.email = ${late}`,
        )
      ).rows[0];
    const before = await row();
    expect(before).toMatchObject({ intent: 'maybe', allocation: 'none' });
    await respondToInvitation(rt.deps, await guestFor(event, holder), event.slug, 'going');

    const refused = await respondToInvitation(rt.deps, lateActor, event.slug, 'going');
    expect(refused).toEqual({ status: 'full', participation: expect.objectContaining({ intent: 'maybe', allocation: 'none' }) });
    expect(await row()).toEqual(before); // intent, moderation, allocation and revision all unchanged
    expect(await capacity(event.id)).toMatchObject({ total: 1, confirmed_seats: 1 });
  });

  it('refuses an event whose time zone is not an IANA zone name', async () => {
    for (const timeZone of ['+05:00', 'Mars/Olympus_Mons', 'not a zone', ''])
      await expect(insertEvent(rt.deps.db, { slug: uniqueSlug('tz'), title: 'Bad zone', timeZone })).rejects.toThrow(
        /IANA time zone/,
      );
    const ok = await insertEvent(rt.deps.db, { slug: uniqueSlug('tz'), title: 'Dhaka', timeZone: 'Asia/Dhaka' });
    expect(ok.timeZone).toBe('Asia/Dhaka');
  });

  it('stops a session that was scoped before its invitation was revoked', async () => {
    const email = uniqueEmail('revoked');
    const event = await seedEvent(rt, { invite: [email] });
    const actor = await guestFor(event, email);
    await revokeInvitation(rt.deps.db, event.id, email, new Date());
    await expect(respondToInvitation(rt.deps, actor, event.slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    expect(await loadInvitation(rt.deps, actor, event.slug)).toEqual({ state: 'denied', email, reason: 'not_invited' });
  });

  it('keeps a removed guest out even with a fresh RSVP', async () => {
    const email = uniqueEmail('removed');
    const event = await seedEvent(rt, { invite: [email] });
    const actor = await guestFor(event, email);
    await respondToInvitation(rt.deps, actor, event.slug, 'maybe');
    await rt.deps.db.execute(sql`update participations set moderation = 'removed' where event_id = ${event.id}`);
    await expect(respondToInvitation(rt.deps, actor, event.slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    expect(await loadInvitation(rt.deps, actor, event.slug)).toMatchObject({ state: 'denied', reason: 'removed' });
  });

  it('lets an invited account holder respond without narrowing, and refuses an uninvited one', async () => {
    const email = uniqueEmail('member');
    const event = await seedEvent(rt, { invite: [email] });
    const account = sessionActor(await c.session((await c.verify(email, { createAccount: true })).cookie!));
    expect(account.kind).toBe('account');
    expect(await loadInvitation(rt.deps, account, event.slug)).toMatchObject({ state: 'invited', asAccount: true });
    expect((await respondToInvitation(rt.deps, account, event.slug, 'going')).status).toBe('saved');
    const other = await seedEvent(rt);
    expect(await loadInvitation(rt.deps, account, other.slug)).toMatchObject({ state: 'denied' });
    await expect(respondToInvitation(rt.deps, account, other.slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('shows a guest scoped elsewhere only the verify step, never another event’s details', async () => {
    const email = uniqueEmail('elsewhere');
    const mine = await seedEvent(rt, { invite: [email] });
    const secret = await seedEvent(rt, { title: 'SECRET-MARKER-7f3a', invite: [email] });
    const actor = await guestFor(mine, email);
    const view = await loadInvitation(rt.deps, actor, secret.slug);
    expect(view).toEqual({ state: 'verify', signedInElsewhere: true, preview: null });
    expect(JSON.stringify(view)).not.toContain('SECRET-MARKER');
  });

  it('rejects an intent outside the state machine', async () => {
    const email = uniqueEmail('bogus');
    const event = await seedEvent(rt, { invite: [email] });
    const actor = await guestFor(event, email);
    await expect(respondToInvitation(rt.deps, actor, event.slug, 'undecided' as 'going')).rejects.toBeInstanceOf(TypeError);
  });
});
