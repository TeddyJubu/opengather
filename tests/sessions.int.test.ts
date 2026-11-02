// AT-AUTH-004 integration and authorization: sign out of one or all sessions, enforced by the server on the next
// request; the guest-session lifetime; no-store auth responses. Real Better Auth, real PostgreSQL, real HTTP Requests.
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from '@opengather/db';
import {
  ForbiddenError,
  listSessions,
  respondToInvitation,
  resolveSession,
  revokeOtherSessions,
  revokeSession,
  type Actor,
} from '@opengather/domain';
import { client, seedEvent, testRuntime, uniqueEmail } from './auth-client.ts';

const rt = testRuntime();
const c = client(rt);
afterAll(() => rt.close());

/** What every server entry point does with a cookie: the library session, then our lifetime rule. */
const resolve = async (cookie: string) =>
  resolveSession(rt.deps, await rt.auth.api.getSession({ headers: new Headers({ cookie }) }));
const sessionRows = async (email: string) =>
  (await rt.deps.db.execute(sql`select s.id from auth_sessions s join auth_users u on u.id = s.user_id where u.email = ${email}`))
    .rows;

async function account(email: string) {
  const res = await c.verify(email, { createAccount: true });
  expect(res.status).toBe(200);
  return { cookie: res.cookie!, ...(await resolve(res.cookie!)) };
}

/** Signs the same person in again from another "device" (another network and user agent). */
async function secondDevice(email: string, userAgent: string) {
  // Another network, so the per-network resend delay of the first sign-in does not apply.
  const other = client(rt);
  expect((await other.sendCode(email)).status).toBe(200);
  const res = await other.call('/sign-in/email-otp', {
    body: { email, otp: (await other.currentCode(email))! },
    headers: { 'user-agent': userAgent },
  });
  expect(res.status).toBe(200);
  const cookie = other.cookieOf(res)!;
  return { cookie, ...(await resolve(cookie)) };
}

const PHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('session list', () => {
  it("lists every one of the person's sessions with the current one marked, and nothing secret", async () => {
    const email = uniqueEmail('sessions-list');
    const laptop = await account(email);
    const phone = await secondDevice(email, PHONE);
    const list = await listSessions(rt.deps, laptop.actor, laptop.sessionId);
    expect(list).toHaveLength(2);
    expect(list.find((s) => s.current)?.id).toBe(laptop.sessionId);
    expect(list.find((s) => s.id === phone.sessionId)).toMatchObject({
      device: 'Safari on iPhone',
      current: false,
      invitationOnly: null,
    });
    const json = JSON.stringify(list);
    expect(json).not.toMatch(/token|ip_?address|10\.\d+\.\d+\.\d+/i);
    expect(json).not.toContain(laptop.cookie.split('=')[1]!.split('.')[0]!);
  });

  it("never shows another person's sessions", async () => {
    const alice = await account(uniqueEmail('sessions-alice'));
    const bob = await account(uniqueEmail('sessions-bob'));
    const list = await listSessions(rt.deps, alice.actor, alice.sessionId);
    expect(list.map((s) => s.id)).toEqual([alice.sessionId]);
    expect(list.map((s) => s.id)).not.toContain(bob.sessionId);
  });

  it('labels a session limited to one invitation with that event', async () => {
    const email = uniqueEmail('sessions-guest-label');
    const event = await seedEvent(rt, { title: 'Garden picnic', invite: [email] });
    const owner = await account(email);
    const other = client(rt);
    const guest = await other.verify(email, { guestEvent: event.slug });
    expect(guest.status).toBe(200);
    const list = await listSessions(rt.deps, owner.actor, owner.sessionId);
    expect(list.map((s) => s.invitationOnly).sort()).toEqual(['Garden picnic', null].sort());
  });
});

describe('signing out one session', () => {
  it("ends the other device's session on its very next request, at every entry point", async () => {
    const email = uniqueEmail('sessions-revoke-one');
    const event = await seedEvent(rt, { invite: [email] });
    const laptop = await account(email);
    const phone = await secondDevice(email, PHONE);
    expect(phone.actor.kind).toBe('account');

    expect(await revokeSession(rt.deps, laptop.actor, phone.sessionId!)).toBe('revoked');

    // HTTP get-session, the in-process actor and a state-changing command all refuse the revoked cookie.
    expect(await c.session(phone.cookie)).toBeNull();
    const after = await resolve(phone.cookie);
    expect(after.actor).toEqual({ kind: 'anonymous' });
    await expect(respondToInvitation(rt.deps, after.actor, event.slug, 'going')).rejects.toBeInstanceOf(ForbiddenError);
    // The laptop is untouched.
    expect((await resolve(laptop.cookie)).actor.kind).toBe('account');
    expect(await sessionRows(email)).toEqual([{ id: laptop.sessionId }]);
  });

  it("refuses to end someone else's session and leaves it working", async () => {
    const alice = await account(uniqueEmail('sessions-mallory-a'));
    const bob = await account(uniqueEmail('sessions-mallory-b'));
    expect(await revokeSession(rt.deps, alice.actor, bob.sessionId!)).toBe('not_found');
    expect(await revokeSession(rt.deps, alice.actor, 'no-such-session')).toBe('not_found');
    expect((await resolve(bob.cookie)).actor.kind).toBe('account');
  });

  it('signing out through HTTP deletes the row, clears the cookie and asks the browser to drop its cache', async () => {
    const me = await account(uniqueEmail('sessions-signout'));
    const res = await c.call('/sign-out', { body: {}, cookie: me.cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('clear-site-data')).toBe('"cache"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.getSetCookie().some((v) => v.startsWith('better-auth.session_token=;') || /Max-Age=0/.test(v))).toBe(true);
    expect((await resolve(me.cookie)).actor).toEqual({ kind: 'anonymous' });
  });

  it('a cross-site sign-out is refused and the session survives', async () => {
    const me = await account(uniqueEmail('sessions-csrf'));
    const res = await c.call('/sign-out', { body: {}, cookie: me.cookie, headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    expect(res.headers.get('clear-site-data')).toBeNull();
    expect((await resolve(me.cookie)).actor.kind).toBe('account');
  });
});

describe('signing out everywhere', () => {
  it("ends every other session of the person, then this one through sign-out, and no one else's", async () => {
    const email = uniqueEmail('sessions-all');
    const event = await seedEvent(rt, { invite: [email] });
    const laptop = await account(email);
    const phone = await secondDevice(email, PHONE);
    const guestBrowser = await client(rt).verify(email, { guestEvent: event.slug });
    const bystander = await account(uniqueEmail('sessions-bystander'));

    expect(await revokeOtherSessions(rt.deps, laptop.actor, laptop.sessionId!)).toBe(2);
    expect((await resolve(laptop.cookie)).actor.kind).toBe('account');
    // The page then signs this browser out the normal way.
    expect((await c.call('/sign-out', { body: {}, cookie: laptop.cookie })).status).toBe(200);
    for (const cookie of [laptop.cookie, phone.cookie, guestBrowser.cookie!])
      expect((await resolve(cookie)).actor).toEqual({ kind: 'anonymous' });
    expect(await sessionRows(email)).toEqual([]);
    expect((await resolve(bystander.cookie)).actor.kind).toBe('account');
  });
});

describe('who may manage sessions', () => {
  it('a guest session (one invitation) and an anonymous caller are refused, and nothing is deleted', async () => {
    const email = uniqueEmail('sessions-guest-denied');
    const event = await seedEvent(rt, { invite: [email] });
    const owner = await account(email);
    const guest = await resolve((await client(rt).verify(email, { guestEvent: event.slug })).cookie!);
    expect(guest.actor.kind).toBe('guest');
    const anonymous: Actor = { kind: 'anonymous' };
    for (const actor of [guest.actor, anonymous]) {
      await expect(listSessions(rt.deps, actor, null)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(revokeSession(rt.deps, actor, owner.sessionId!)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(revokeOtherSessions(rt.deps, actor, owner.sessionId!)).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await sessionRows(email)).toHaveLength(2);
  });
});

describe('guest session lifetime', () => {
  it('a guest session ends a configured time after it began, however active it was, and its row is deleted', async () => {
    const short = testRuntime({ AUTH_GUEST_SESSION_TTL_SECONDS: '3600' });
    try {
      const sc = client(short);
      const email = uniqueEmail('sessions-guest-ttl');
      const event = await seedEvent(short, { invite: [email] });
      const { cookie } = await sc.verify(email, { guestEvent: event.slug });
      // Offsets from the stored creation time, so the time the sign-in itself took cannot blur the boundary.
      const [{ created_at: createdAt }] = (
        await short.deps.db.execute(
          sql`select s.created_at from auth_sessions s join auth_users u on u.id = s.user_id where u.email = ${email}`,
        )
      ).rows as [{ created_at: Date }];
      const check = async (offset: number) => {
        short.deps.now = () => new Date(new Date(createdAt).getTime() + offset * 1000);
        return resolveSession(short.deps, await short.auth.api.getSession({ headers: new Headers({ cookie: cookie! }) }));
      };
      expect((await check(1800)).actor.kind).toBe('guest'); // activity half way through
      expect((await check(3599)).actor.kind).toBe('guest');
      expect((await check(3600)).actor).toEqual({ kind: 'anonymous' });
      expect(await sessionRows(email)).toEqual([]);
      await expect(respondToInvitation(short.deps, (await check(3601)).actor, event.slug, 'going')).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    } finally {
      await short.close();
    }
  });

  it('the HTTP get-session answer agrees: an expired guest cookie is answered null and cleared', async () => {
    const short = testRuntime({ AUTH_GUEST_SESSION_TTL_SECONDS: '3600' });
    try {
      const sc = client(short);
      const email = uniqueEmail('sessions-guest-ttl-http');
      const event = await seedEvent(short, { invite: [email] });
      const { cookie } = await sc.verify(email, { guestEvent: event.slug });
      expect((await sc.session(cookie!))?.session.scope).toBe('guest');
      const now = short.deps.now;
      short.deps.now = () => new Date(now().getTime() + 3601 * 1000);
      const res = await sc.call('/get-session', { method: 'GET', cookie });
      expect(await res.json()).toBeNull();
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.getSetCookie().some((v) => v.startsWith('better-auth.session_token=;') || /Max-Age=0/.test(v))).toBe(
        true,
      );
      expect(await sessionRows(email)).toEqual([]);
    } finally {
      await short.close();
    }
  });

  it('an account session is not cut short by the guest lifetime', async () => {
    const short = testRuntime({ AUTH_GUEST_SESSION_TTL_SECONDS: '60' });
    try {
      const { cookie } = await client(short).verify(uniqueEmail('sessions-account-ttl'), { createAccount: true });
      const now = short.deps.now;
      short.deps.now = () => new Date(now().getTime() + 3600 * 1000);
      const r = await resolveSession(short.deps, await short.auth.api.getSession({ headers: new Headers({ cookie: cookie! }) }));
      expect(r.actor.kind).toBe('account');
    } finally {
      await short.close();
    }
  });
});

describe('auth responses are never stored', () => {
  it('every auth answer, signed in or not, success or refusal, says no-store', async () => {
    const me = await account(uniqueEmail('sessions-nostore'));
    for (const res of [
      await c.call('/get-session', { method: 'GET', cookie: me.cookie }),
      await c.call('/get-session', { method: 'GET' }),
      await c.call('/list-sessions', { method: 'GET', cookie: me.cookie }),
      await c.sendCode(uniqueEmail('sessions-nostore-code')),
    ])
      expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
