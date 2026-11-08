// AT-AUTH-003 integration and authorization: a verified guest creates an account and keeps the participation records
// of that verified address, with no duplicate attendance and no record of any other person merged in.
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@cool-events/db';
import { ForbiddenError, claimAccount, listMyInvitations, respondToInvitation, sessionActor } from '@cool-events/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
afterAll(() => rt.close());

async function rsvpAsGuest(email: string, event: { slug: string }, intent: 'going' | 'maybe' | 'declined') {
  c.advance(61);
  const { cookie } = await c.verify(email, { guestEvent: event.slug });
  const actor = sessionActor(await c.session(cookie!));
  await respondToInvitation(rt.deps, actor, event.slug, intent);
  return actor;
}
const participationCount = async (email: string) =>
  (
    await rt.deps.db.execute<{ n: number }>(
      sql`select count(*)::int as n from participations p join auth_users u on u.id = p.user_id where u.email = ${email}`,
    )
  ).rows[0]!.n;

describe('account claim', () => {
  it('turns a verified guest into an account that keeps exactly its own RSVPs', async () => {
    const email = uniqueEmail('claimer');
    const party = await seedEvent(rt, { title: 'Garden party', invite: [email] });
    const dinner = await seedEvent(rt, { title: 'Dinner', invite: [email] });
    const guest = await rsvpAsGuest(email, party, 'going');
    await rsvpAsGuest(email, dinner, 'maybe');

    c.advance(61);
    const { cookie } = await c.verify(email, { createAccount: true });
    const account = sessionActor(await c.session(cookie!));
    expect(account).toMatchObject({ kind: 'account', userId: guest.kind === 'guest' ? guest.userId : '' });
    const mine = await listMyInvitations(rt.deps, account);
    expect(mine.map((m) => [m.title, m.label])).toEqual(
      expect.arrayContaining([
        ['Garden party', 'Confirmed'],
        ['Dinner', 'Maybe'],
      ]),
    );
    expect(mine).toHaveLength(2);
  });

  it('keeps one participation per event when the account responds again (no duplicate attendance or seats)', async () => {
    const email = uniqueEmail('nodup');
    const event = await seedEvent(rt, { capacity: 5, invite: [email] });
    await rsvpAsGuest(email, event, 'going');
    c.advance(61);
    const account = sessionActor(await c.session((await c.verify(email, { createAccount: true })).cookie!));
    await respondToInvitation(rt.deps, account, event.slug, 'going');
    expect(await participationCount(email)).toBe(1);
    const cap = (await rt.deps.db.execute(sql`select confirmed_seats from event_capacity where event_id = ${event.id}`)).rows[0];
    expect(cap).toEqual({ confirmed_seats: 1 });
  });

  it("never merges another person's records, even after they used the same browser", async () => {
    const alice = uniqueEmail('alice');
    const bob = uniqueEmail('bob');
    const hers = await seedEvent(rt, { title: 'Alice only', invite: [alice] });
    const shared = await seedEvent(rt, { title: 'Both invited', invite: [alice, bob] });
    await rsvpAsGuest(alice, hers, 'going');
    await rsvpAsGuest(alice, shared, 'going');
    // Bob then verifies his own address in the same browser, with Alice's session cookie still in it.
    c.advance(61);
    const aliceCookie = (await c.verify(alice, { guestEvent: shared.slug })).cookie;
    const bobSignIn = await c.verify(bob, { createAccount: true }, aliceCookie);
    expect(bobSignIn.status).toBe(200);
    const bobAccount = sessionActor(await c.session(bobSignIn.cookie!));
    expect(bobAccount).toMatchObject({ kind: 'account', email: bob });
    const his = await listMyInvitations(rt.deps, bobAccount);
    expect(his.map((m) => [m.title, m.label])).toEqual([['Both invited', 'Not answered']]);
    expect(await participationCount(alice)).toBe(2);
    expect(await participationCount(bob)).toBe(0);
    const [aliceUser] = (await rt.deps.db.execute(sql`select kind from auth_users where email = ${alice}`)).rows;
    expect(aliceUser).toEqual({ kind: 'guest' });
  });

  it('promotes exactly once when claims for the same identity race', async () => {
    const email = uniqueEmail('race-claim');
    const event = await seedEvent(rt, { invite: [email] });
    const guest = await rsvpAsGuest(email, event, 'going');
    const userId = guest.kind === 'guest' ? guest.userId : '';
    // The claim itself, called concurrently, not two sign-ins (only one of which could pass the single-use code).
    const results = await Promise.all(Array.from({ length: 5 }, () => claimAccount(rt.deps, userId)));
    expect(results.filter((r) => r.created)).toHaveLength(1);
    const [user] = (await rt.deps.db.execute(sql`select kind from auth_users where id = ${userId}`)).rows;
    expect(user).toEqual({ kind: 'account' });
    expect(await participationCount(email)).toBe(1);
  });

  it('a retried account sign-in after a claim that committed without a session changes no records', async () => {
    const email = uniqueEmail('retry-claim');
    const event = await seedEvent(rt, { capacity: 3, invite: [email] });
    const guest = await rsvpAsGuest(email, event, 'going');
    const userId = guest.kind === 'guest' ? guest.userId : '';
    const snapshot = async () => ({
      participations: (
        await rt.deps.db.execute(
          sql`select id, event_id, intent, moderation, allocation, party_size, revision from participations
              where user_id = ${userId} order by id`,
        )
      ).rows,
      capacity: (await rt.deps.db.execute(sql`select confirmed_seats from event_capacity where event_id = ${event.id}`)).rows,
    });
    const before = await snapshot();
    // The claim runs in session.create.before and commits on its own: simulate it succeeding while the session did not.
    expect(await claimAccount(rt.deps, userId)).toEqual({ created: true });
    // The person retries with a fresh code and the same explicit choice.
    c.advance(61);
    const retry = await c.verify(email, { createAccount: true });
    expect(retry.status).toBe(200);
    expect(sessionActor(await c.session(retry.cookie!))).toMatchObject({ kind: 'account', userId });
    expect(await claimAccount(rt.deps, userId)).toEqual({ created: false });
    expect(await snapshot()).toEqual(before);
  });

  it('lets only one of two racing sign-ins with the same single-use code create the account', async () => {
    const email = uniqueEmail('twice');
    const event = await seedEvent(rt, { invite: [email] });
    await rsvpAsGuest(email, event, 'going');
    c.advance(61);
    await c.sendCode(email);
    const otp = (await c.currentCode(email))!;
    // One code, two racing sign-ins: the code is single-use, so exactly one succeeds.
    const results = await Promise.all([
      c.signIn(email, otp, { createAccount: true }),
      c.signIn(email, otp, { createAccount: true }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await participationCount(email)).toBe(1);
  });

  it('does not create an account without the explicit choice', async () => {
    const email = uniqueEmail('passive');
    const event = await seedEvent(rt, { invite: [email] });
    await rsvpAsGuest(email, event, 'going');
    c.advance(61);
    const s = await c.session((await c.verify(email)).cookie!);
    expect(s?.user.kind).toBe('guest');
    expect(s?.session.scope).toBe('guest');
    await expect(listMyInvitations(rt.deps, sessionActor(s))).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('refuses the account list to guests and anonymous callers', async () => {
    const email = uniqueEmail('peek');
    const event = await seedEvent(rt, { invite: [email] });
    const guest = await rsvpAsGuest(email, event, 'going');
    await expect(listMyInvitations(rt.deps, guest)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listMyInvitations(rt.deps, { kind: 'anonymous' })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
