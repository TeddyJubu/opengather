// AT-AUTH-002 authorization (and P0 investigation 3, ADR-024, now against the production module): a verified guest's
// session is scoped to one invited event, cannot reach account capabilities or another event, and GET never signs in.
// Real Better Auth, real PostgreSQL, real HTTP through auth.handler.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insertInvitation } from '@cool-events/db';
import { ForbiddenError, can, respondToInvitation, sessionActor } from '@cool-events/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
let eventA: Awaited<ReturnType<typeof seedEvent>>;
let eventB: Awaited<ReturnType<typeof seedEvent>>;
const guest = uniqueEmail('guest');
const host = uniqueEmail('host');

beforeAll(async () => {
  eventA = await seedEvent(rt, { invite: [guest, host] });
  eventB = await seedEvent(rt);
});
afterAll(() => rt.close());

const actorOf = async (cookie: string) => sessionActor(await c.session(cookie));

describe('guest-scoped session (email code through an invitation)', () => {
  it('scopes a verified guest to the one event it was invited to and verified for', async () => {
    const { status, cookie } = await c.verify(guest, { guestEvent: eventA.slug });
    expect(status).toBe(200);
    const s = await c.session(cookie!);
    expect(s?.session).toMatchObject({ scope: 'guest', eventId: eventA.id });
    const actor = sessionActor(s);
    expect(can(actor, 'event.respond', 'test', eventA.id)).toBe(true);
    expect(can(actor, 'event.respond', 'test', eventB.id)).toBe(false);
    expect(can(actor, 'account.view', 'test')).toBe(false);
  });

  it('refuses a scope for an event the verified email is not invited to; the invitation is what decides', async () => {
    const email = uniqueEmail('control');
    const event = await seedEvent(rt, { invite: [email] });
    const other = await seedEvent(rt);
    const refused = await c.verify(email, { guestEvent: other.slug });
    expect(refused.status).toBe(403);
    expect(refused.cookie).toBeNull();
    // Negative control: same address, same request, same code path. Adding the invitation is the only change, and it
    // flips the answer, so the refusal above comes from the invitation binding and nothing else.
    await insertInvitation(rt.deps.db, other.id, email);
    c.advance(61);
    const allowed = await c.verify(email, { guestEvent: other.slug });
    expect(allowed.status).toBe(200);
    expect((await c.session(allowed.cookie!))?.session.eventId).toBe(other.id);
    expect(event.id).not.toBe(other.id);
  });

  it('gives a stranger with a valid code for their own address no scope by naming a real link', async () => {
    expect((await c.verify(uniqueEmail('stranger'), { guestEvent: eventA.slug })).status).toBe(403);
  });

  it('answers an unknown link exactly like an uninvited one', async () => {
    const a = await c.verify(uniqueEmail('probe'), { guestEvent: 'no-such-event' });
    const b = await c.verify(uniqueEmail('probe'), { guestEvent: eventB.slug });
    expect([a.status, a.body]).toEqual([b.status, b.body]);
  });

  it('refuses the RSVP command for another event even when the guest is invited there too', async () => {
    const email = uniqueEmail('two-invites');
    const mine = await seedEvent(rt, { invite: [email] });
    const theirs = await seedEvent(rt, { invite: [email] });
    const { cookie } = await c.verify(email, { guestEvent: mine.slug });
    const actor = await actorOf(cookie!);
    await expect(respondToInvitation(rt.deps, actor, theirs.slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    expect((await respondToInvitation(rt.deps, actor, mine.slug, 'going')).status).toBe('saved');
  });

  it.each([
    ['/update-user', { name: 'Taken over' }],
    ['/update-session', { scope: 'account', eventId: null }],
    ['/change-email', { newEmail: 'attacker@example.test' }],
    ['/revoke-sessions', {}],
    ['/delete-user', {}],
    ['/email-otp/check-verification-otp', { email: 'x@example.test', otp: '000000', type: 'sign-in' }],
    ['/email-otp/request-email-change', { newEmail: 'attacker@example.test' }],
    ['/forget-password/email-otp', { email: 'x@example.test' }],
  ])('refuses %s to a guest session and leaves the scope unchanged', async (path, body) => {
    const email = uniqueEmail('guest-b');
    await insertInvitation(rt.deps.db, eventA.id, email);
    const { cookie } = await c.verify(email, { guestEvent: eventA.slug });
    // The same 404 a stranger gets: a guest session learns nothing about which endpoints exist.
    expect((await c.call(path, { body, cookie })).status).toBe(404);
    expect((await c.call(path, { body })).status).toBe(404);
    expect((await c.session(cookie!))?.session).toMatchObject({ scope: 'guest', eventId: eventA.id });
  });

  it('closes account reads (list sessions) to every caller until a screen needs them', async () => {
    const email = uniqueEmail('guest-c');
    await insertInvitation(rt.deps.db, eventA.id, email);
    const guestSession = await c.verify(email, { guestEvent: eventA.slug });
    const accountSession = await c.verify(uniqueEmail('lister'), { createAccount: true });
    for (const cookie of [guestSession.cookie, accountSession.cookie, null])
      expect((await c.call('/list-sessions', { method: 'GET', cookie })).status).toBe(404);
  });

  it('never lets the request body choose a wider scope, an event id or the identity kind', async () => {
    const email = uniqueEmail('guest-d');
    const { status, cookie } = await c.verify(email, { scope: 'account', kind: 'account', eventId: eventA.id });
    expect(status).toBe(200); // fields declared input: false are ignored
    const s = await c.session(cookie!);
    expect(s?.user.kind).toBe('guest');
    expect(s?.session).toMatchObject({ scope: 'guest', eventId: null });
    expect(can(sessionActor(s), 'event.respond', 'test', eventA.id)).toBe(false);
  });

  it('closes every endpoint that is not on the allowlist, even to anonymous callers', async () => {
    for (const path of ['/sign-up/email', '/email-otp/verify-email', '/email-otp/reset-password', '/ok'])
      expect((await c.call(path, { body: {} })).status, path).toBe(404);
  });
});

describe('account holder', () => {
  it('an invitation link narrows an account holder to that event; the account path does not', async () => {
    const created = await c.verify(host, { createAccount: true });
    expect((await c.session(created.cookie!))?.session).toMatchObject({ scope: 'account', eventId: null });
    c.advance(61);
    const viaInvite = await c.verify(host, { guestEvent: eventA.slug });
    expect((await c.session(viaInvite.cookie!))?.session).toMatchObject({ scope: 'guest', eventId: eventA.id });
    expect(can(await actorOf(viaInvite.cookie!), 'account.view', 'test')).toBe(false);
    c.advance(61);
    const direct = await c.verify(host);
    expect((await c.session(direct.cookie!))?.session).toMatchObject({ scope: 'account', eventId: null });
    expect(can(await actorOf(direct.cookie!), 'account.view', 'test')).toBe(true);
  });

  it('cannot rewrite its session scope or event (update-session is closed)', async () => {
    const email = uniqueEmail('host2');
    const { cookie } = await c.verify(email, { createAccount: true });
    expect((await c.call('/update-session', { body: { scope: 'guest', eventId: eventB.id }, cookie })).status).toBe(404);
    expect((await c.session(cookie!))?.session).toMatchObject({ scope: 'account', eventId: null });
  });
});

describe('cross-site requests', () => {
  const foreign = { origin: 'https://attacker.example' };

  it('refuses a sign-out posted from another origin and keeps the session', async () => {
    const { cookie } = await c.verify(uniqueEmail('csrf-out'), { createAccount: true });
    const res = await c.call('/sign-out', { body: {}, cookie, headers: foreign });
    expect(res.status).toBe(403);
    expect((await c.session(cookie!))?.session.scope).toBe('account');
    expect((await c.call('/sign-out', { body: {}, cookie })).status).toBe(200); // same origin still works
  });

  it('refuses a sign-in posted from another origin into a browser that already has a session', async () => {
    const { cookie } = await c.verify(uniqueEmail('csrf-victim'), { createAccount: true });
    const attacker = uniqueEmail('csrf-attacker');
    await c.sendCode(attacker);
    const res = await c.call('/sign-in/email-otp', {
      body: { email: attacker, otp: (await c.currentCode(attacker))! },
      cookie,
      headers: foreign,
    });
    expect(res.status).toBe(403);
    expect(c.cookieOf(res)).toBeNull();
  });

  it('refuses a form-encoded or plain-text body, which a page on another site could post without a preflight', async () => {
    const email = uniqueEmail('simple-request');
    for (const type of ['text/plain', 'application/x-www-form-urlencoded']) {
      const res = await c.call('/email-otp/send-verification-otp', {
        body: JSON.stringify({ email, type: 'sign-in' }),
        headers: { 'content-type': type, ...foreign },
      });
      expect(res.status, type).not.toBe(200);
    }
    expect(await c.currentCode(email)).toBeFalsy();
  });
});

describe('link scanners', () => {
  it('a GET to the sign-in endpoint neither signs in nor consumes the code', async () => {
    const email = uniqueEmail('scanned');
    await insertInvitation(rt.deps.db, eventA.id, email);
    expect((await c.sendCode(email)).status).toBe(200);
    const otp = (await c.currentCode(email))!;
    const scan = await c.call(`/sign-in/email-otp?email=${encodeURIComponent(email)}&otp=${otp}`, { method: 'GET' });
    expect(scan.status).not.toBe(200);
    expect(c.cookieOf(scan)).toBeNull();
    expect((await c.signIn(email, otp, { guestEvent: eventA.slug })).status).toBe(200); // still works for the POST
  });
});
