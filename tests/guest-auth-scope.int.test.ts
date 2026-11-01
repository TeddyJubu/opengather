// Bounded P0 investigation 3 (ADR-024): real Better Auth, real PostgreSQL, real HTTP requests through auth.handler.
// Proves a verified guest's session cannot reach account capabilities or another event, and GET never signs anyone in.
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getMigrations } from 'better-auth/db/migration';
import { BASE_URL, createSpikeAuth, sessionCan, spikeAuthOptions, type ScopedSession } from './fixtures/guest-auth/spike.ts';
import { TEST_DATABASE_URL } from './env.ts';

// The spike's tables live in their own schema so the shared application schema stays owned by reviewed migrations.
const pool = new pg.Pool({ connectionString: TEST_DATABASE_URL, options: '-c search_path=auth_spike' });
const outbox = new Map<string, string>();
const options = spikeAuthOptions(pool, randomBytes(32).toString('base64'), outbox);
const auth = createSpikeAuth(options);

beforeAll(async () => {
  await pool.query('create schema if not exists auth_spike');
  await (await getMigrations(options)).runMigrations();
});
afterAll(() => pool.end());

async function call(path: string, init: { method?: string; body?: object; cookie?: string } = {}) {
  return auth.handler(
    new Request(`${BASE_URL}/api/auth${path}`, {
      method: init.method ?? 'POST',
      headers: { 'content-type': 'application/json', origin: BASE_URL, ...(init.cookie ? { cookie: init.cookie } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    }),
  );
}

async function verify(email: string, extra: object = {}): Promise<{ status: number; cookie: string | null }> {
  expect((await call('/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } })).status).toBe(200);
  const res = await call('/sign-in/email-otp', { body: { email, otp: outbox.get(email), ...extra } });
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0]!)
    .find((c) => c.startsWith('better-auth.session_token='));
  return { status: res.status, cookie: cookie ?? null };
}

async function sessionOf(cookie: string): Promise<ScopedSession & { userId: string }> {
  const res = await call('/get-session', { method: 'GET', cookie });
  const body = (await res.json()) as { session: ScopedSession & { userId: string } };
  return body.session;
}

async function promoteToAccount(email: string) {
  // Stands in for the AUTH-003 claim flow: a server-side command, never a request field.
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(email);
  await ctx.internalAdapter.updateUser(found!.user.id, { kind: 'account' });
}

describe('guest-scoped session (email OTP through an invitation)', () => {
  it('scopes a verified guest to the one event it verified for', async () => {
    const { status, cookie } = await verify('guest-a@example.test', { guestEventId: 'event-a' });
    expect(status).toBe(200);
    const session = await sessionOf(cookie!);
    expect(session).toMatchObject({ scope: 'guest', eventId: 'event-a' });
    expect(sessionCan(session, 'event.respond', 'event-a')).toBe(true);
    expect(sessionCan(session, 'event.respond', 'event-b')).toBe(false);
    expect(sessionCan(session, 'account.manage')).toBe(false);
  });

  it.each([
    ['/update-user', { name: 'Taken over' }],
    ['/update-session', { scope: 'account', eventId: 'event-b' }],
    ['/change-email', { newEmail: 'attacker@example.test' }],
    ['/revoke-sessions', {}],
    ['/delete-user', {}],
  ])('refuses the account endpoint %s to a guest session', async (path, body) => {
    const { cookie } = await verify('guest-b@example.test', { guestEventId: 'event-a' });
    expect((await call(path, { body, cookie: cookie! })).status).toBe(403);
    expect(await sessionOf(cookie!)).toMatchObject({ scope: 'guest', eventId: 'event-a' });
  });

  it('refuses account reads (list sessions) to a guest session', async () => {
    const { cookie } = await verify('guest-c@example.test', { guestEventId: 'event-a' });
    expect((await call('/list-sessions', { method: 'GET', cookie: cookie! })).status).toBe(403);
  });

  it('never lets the request body choose a wider scope or identity kind', async () => {
    const { status, cookie } = await verify('guest-d@example.test', { scope: 'account', kind: 'account' });
    expect(status).toBe(200); // Better Auth ignores fields declared input: false
    const session = await sessionOf(cookie!);
    expect(session.scope).toBe('guest');
    expect(sessionCan(session, 'account.manage')).toBe(false);
  });

  it('gives a guest identity no account scope when it signs in without an invitation', async () => {
    await verify('guest-e@example.test', { guestEventId: 'event-a' });
    const { cookie } = await verify('guest-e@example.test');
    const session = await sessionOf(cookie!);
    expect(session).toMatchObject({ scope: 'guest', eventId: null });
    expect(sessionCan(session, 'event.respond', 'event-a')).toBe(false);
  });
});

describe('account holder', () => {
  it('gets an account session only through the account path; an invitation link narrows it', async () => {
    const email = 'host@example.test';
    await verify(email);
    await promoteToAccount(email);

    const viaInvite = await verify(email, { guestEventId: 'event-a' });
    expect(await sessionOf(viaInvite.cookie!)).toMatchObject({ scope: 'guest', eventId: 'event-a' });
    expect((await call('/update-user', { body: { name: 'x' }, cookie: viaInvite.cookie! })).status).toBe(403);

    const direct = await verify(email);
    const session = await sessionOf(direct.cookie!);
    expect(session).toMatchObject({ scope: 'account', eventId: null });
    expect(sessionCan(session, 'account.manage')).toBe(true);
    expect((await call('/update-user', { body: { name: 'Host' }, cookie: direct.cookie! })).status).toBe(200);
  });

  it('cannot rewrite its session scope or event through update-session', async () => {
    const email = 'host2@example.test';
    await verify(email);
    await promoteToAccount(email);
    const { cookie } = await verify(email);
    await call('/update-session', { body: { scope: 'guest', eventId: 'event-z' }, cookie: cookie! });
    expect(await sessionOf(cookie!)).toMatchObject({ scope: 'account', eventId: null });
  });
});

describe('link scanners', () => {
  it('a GET to the sign-in endpoint neither signs in nor consumes the code', async () => {
    const email = 'scanned@example.test';
    expect((await call('/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } })).status).toBe(200);
    const otp = outbox.get(email)!;
    const scan = await call(`/sign-in/email-otp?email=${encodeURIComponent(email)}&otp=${otp}`, { method: 'GET' });
    expect(scan.status).not.toBe(200);
    expect(scan.headers.getSetCookie().some((c) => c.startsWith('better-auth.session_token='))).toBe(false);
    const res = await call('/sign-in/email-otp', { body: { email, otp, guestEventId: 'event-a' } });
    expect(res.status).toBe(200); // the code still works for the real POST
  });
});
