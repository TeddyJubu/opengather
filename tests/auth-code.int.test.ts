// AT-AUTH-001 integration and authorization: a one-time email code establishes a session; expired, reused,
// brute-forced and wrong-purpose codes are refused without account enumeration. Real Better Auth, PostgreSQL, pg-boss,
// the real worker handler and Mailpit. No mocks.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from '@cool-events/db';
import { SIGN_IN_CODE_JOB, WORKER, deliverSignInCode } from '@cool-events/domain';
import { registerJobs, registerSignInCodeJob } from '@cool-events/worker/jobs';
import { client, SESSION_COOKIE, testRuntime, uniqueEmail } from './auth-client.ts';
import { codeIn, messagesTo, waitForMessageTo } from './mailpit.ts';

const rt = testRuntime();
const worker = testRuntime();
const c = client(rt);

beforeAll(() => registerJobs(worker));
afterAll(async () => {
  await worker.close();
  await rt.close();
});

const rows = async <T>(q: ReturnType<typeof sql>) => (await rt.deps.db.execute(q)).rows as T[];
const errorBody = async (res: Response) => ({ status: res.status, body: await res.json() });

/**
 * Waits for the code email. On a timeout the error carries each delivery job's state, so an intermittent failure
 * says whether the job was never fetched, is still active, failed or was skipped.
 */
async function waitForCode(email: string) {
  try {
    return await waitForMessageTo(email);
  } catch (err) {
    const jobs = await rows(
      sql`select j.state, j.retry_count, j.created_on, j.started_on, j.completed_on, j.output
          from pgboss.job j join auth_code_requests r on r.id::text = j.data->>'requestId'
          where j.name = ${SIGN_IN_CODE_JOB} and r.email = ${email} order by j.created_on`,
    );
    throw new Error(`${(err as Error).message}; delivery jobs: ${JSON.stringify(jobs)}`, { cause: err });
  }
}

/** Waits until the worker has completed the delivery job for every request id (a condition wait, not a sleep). */
async function waitForJobs(requestIds: string[], timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const done = await rows<{ n: number }>(
      sql`select count(*)::int as n from pgboss.job
          where name = ${SIGN_IN_CODE_JOB} and state = 'completed' and data->>'requestId' in ${requestIds}`,
    );
    if (done[0]!.n === requestIds.length) return;
    if (Date.now() > deadline) throw new Error(`delivery jobs not completed: ${done[0]!.n}/${requestIds.length}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('sign-in with an emailed code', () => {
  it('delivers the code through the outbox and worker to the inbox, and the code opens a session', async () => {
    const email = uniqueEmail('mailbox');
    expect((await c.sendCode(email)).status).toBe(200);
    const msg = await waitForCode(email);
    expect(msg.Subject).not.toMatch(/\d{6}/); // never on a lock screen
    const otp = codeIn(msg.Text)!;
    const res = await c.signIn(email, otp, { createAccount: true });
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie().find((h) => h.startsWith(`${SESSION_COOKIE}=`))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect((await c.session(c.cookieOf(res)!))?.session.scope).toBe('account');
  });

  it('keeps the address and the code out of the queue, and the code encrypted at rest', async () => {
    const email = uniqueEmail('private');
    await c.sendCode(email);
    const otp = (await c.currentCode(email))!;
    const jobs = await rows<{ data: unknown }>(sql`select data from pgboss.job where name = ${SIGN_IN_CODE_JOB}`);
    expect(jobs.length).toBeGreaterThan(0);
    for (const j of jobs) expect(Object.keys(j.data as object)).toEqual(['requestId']);
    expect(JSON.stringify(jobs)).not.toContain(email);
    const stored = await rows<{ value: string; ttl: number }>(
      sql`select value, extract(epoch from expires_at - now())::int as ttl
          from auth_verifications where identifier = ${`sign-in-otp-${email}`}`,
    );
    expect(stored).toHaveLength(1);
    expect(stored[0]!.value).not.toContain(otp);
    // The configured lifetime, not a library default.
    expect(stored[0]!.ttl).toBeGreaterThan(rt.config.authLimits.codeTtlSeconds - 30);
    expect(stored[0]!.ttl).toBeLessThanOrEqual(rt.config.authLimits.codeTtlSeconds);
  });

  it('refuses an expired code, and the worker never sends a code that has expired', async () => {
    const email = uniqueEmail('expired');
    await c.sendCode(email);
    const otp = (await c.currentCode(email))!;
    const [req] = await rows<{ id: string }>(sql`select id from auth_code_requests where email = ${email}`);
    await rt.deps.db.execute(
      sql`update auth_verifications set expires_at = now() - interval '1 second' where identifier = ${`sign-in-otp-${email}`}`,
    );
    expect(await deliverSignInCode(rt.deps, WORKER, req!.id)).toBe('skipped');
    // Better Auth's lookup already skips expired rows, so it answers INVALID_OTP; either way no session is created.
    const res = await c.signIn(email, otp);
    expect(c.cookieOf(res)).toBeNull();
    expect(await errorBody(res)).toEqual({
      status: 400,
      body: expect.objectContaining({ code: expect.stringMatching(/^(OTP_EXPIRED|INVALID_OTP)$/) }),
    });
  });

  it('refuses a code that was already used', async () => {
    const email = uniqueEmail('reused');
    await c.sendCode(email);
    const otp = (await c.currentCode(email))!;
    expect((await c.signIn(email, otp)).status).toBe(200);
    const again = await c.signIn(email, otp);
    expect(again.status).toBe(400);
    expect(c.cookieOf(again)).toBeNull();
  });

  it('locks a challenge after the configured attempts, even for the right code', async () => {
    const email = uniqueEmail('brute');
    await c.sendCode(email);
    const otp = (await c.currentCode(email))!;
    const wrong = otp === '000000' ? '111111' : '000000';
    for (let i = 0; i < rt.config.authLimits.codeAttempts; i++) expect((await c.signIn(email, wrong)).status).toBe(400);
    const locked = await c.signIn(email, otp);
    expect(await errorBody(locked)).toEqual({ status: 403, body: expect.objectContaining({ code: 'TOO_MANY_ATTEMPTS' }) });
    expect(c.cookieOf(locked)).toBeNull();
  });

  it('refuses a code issued for another purpose or another address', async () => {
    const email = uniqueEmail('purpose');
    const verifyCode = await rt.auth.api.createVerificationOTP({ body: { email, type: 'email-verification' } });
    expect((await c.signIn(email, verifyCode)).status).toBe(400);
    // Only sign-in codes can be requested over HTTP at all.
    for (const type of ['email-verification', 'forget-password'])
      expect((await c.call('/email-otp/send-verification-otp', { body: { email, type } })).status).toBe(400);
    const other = uniqueEmail('other');
    await c.sendCode(other);
    expect((await c.signIn(email, (await c.currentCode(other))!)).status).toBe(400);
  });
});

describe('no account enumeration', () => {
  it('answers a code request the same for an existing account and an unknown address', async () => {
    const known = uniqueEmail('known');
    await c.verify(known, { createAccount: true });
    const unknown = uniqueEmail('unknown');
    c.advance(61);
    const a = await c.sendCode(known);
    const b = await c.sendCode(unknown);
    expect([a.status, await a.text()]).toEqual([b.status, await b.text()]);
    // Both addresses really get a code, so the inbox is not an oracle either.
    await waitForCode(known);
    await waitForCode(unknown);
  });

  it('answers a wrong code the same for an existing account and an unknown address', async () => {
    const known = uniqueEmail('known2');
    await c.verify(known, { createAccount: true });
    const unknown = uniqueEmail('unknown2');
    c.advance(61);
    await c.sendCode(known);
    await c.sendCode(unknown);
    const a = await errorBody(await c.signIn(known, '000000'));
    const b = await errorBody(await c.signIn(unknown, '000000'));
    // A 1-in-a-million collision with the real code would make this flaky; skip that draw rather than weaken the check.
    if ((await c.currentCode(known)) !== '000000' && (await c.currentCode(unknown)) !== '000000') expect(a).toEqual(b);
  });
});

describe('abuse budgets (docs/SECURITY.md), enforced in PostgreSQL', () => {
  it('enforces the resend delay with a retry hint, and a resend repeats the live code instead of replacing it', async () => {
    const email = uniqueEmail('resend');
    await c.sendCode(email);
    const first = (await c.currentCode(email))!;
    const early = await c.sendCode(email);
    expect(early.status).toBe(429);
    expect(Number(early.headers.get('x-retry-after'))).toBeGreaterThan(0);
    expect(await c.currentCode(email)).toBe(first);
    c.advance(61);
    expect((await c.sendCode(email)).status).toBe(200);
    expect(await c.currentCode(email)).toBe(first);
    expect((await c.signIn(email, first)).status).toBe(200);
  });

  it('admits exactly one of several concurrent requests from one network (the budget check is atomic)', async () => {
    const email = uniqueEmail('burst');
    const statuses = (await Promise.all(Array.from({ length: 4 }, () => c.sendCode(email)))).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 429, 429, 429]);
    expect(await rows(sql`select 1 from auth_code_requests where email = ${email}`)).toHaveLength(1);
  });

  it('caps codes per address per network per hour', async () => {
    const email = uniqueEmail('budget');
    for (let i = 0; i < rt.config.authLimits.codesPerRecipientPerHour; i++) {
      expect((await c.sendCode(email)).status).toBe(200);
      c.advance(61);
    }
    const over = await c.sendCode(email);
    expect(over.status).toBe(429);
    expect(Number(over.headers.get('x-retry-after'))).toBeGreaterThan(60);
  });

  it('does not let a stranger on another network lock the owner out or change their code', async () => {
    const email = uniqueEmail('owner');
    const stranger = client(rt);
    for (let i = 0; i < rt.config.authLimits.codesPerRecipientPerHour; i++) {
      expect((await stranger.sendCode(email)).status).toBe(200);
      stranger.advance(61);
    }
    expect((await stranger.sendCode(email)).status).toBe(429);
    const live = await c.currentCode(email);
    const owner = client(rt);
    expect((await owner.sendCode(email)).status).toBe(200);
    expect(await owner.currentCode(email)).toBe(live);
  });

  it('stops every network at the per-address ceiling', async () => {
    const capped = testRuntime({ AUTH_CODES_PER_ADDRESS_PER_HOUR: '3' });
    try {
      const email = uniqueEmail('ceiling');
      const statuses = [];
      for (let i = 0; i < 4; i++) statuses.push((await client(capped).sendCode(email)).status);
      expect(statuses).toEqual([200, 200, 200, 429]);
      // Concurrent requests from many networks cannot overshoot the ceiling either.
      const burst = uniqueEmail('ceiling-burst');
      const many = await Promise.all(Array.from({ length: 6 }, () => client(capped).sendCode(burst)));
      expect(many.filter((r) => r.status === 200)).toHaveLength(3);
      expect(await rows(sql`select 1 from auth_code_requests where email = ${burst}`)).toHaveLength(3);
    } finally {
      await capped.close();
    }
  });

  it('reads the client address behind a trusted proxy, and only behind one', async () => {
    const proxy = '203.0.113.7';
    const hop = (n: number) => `198.51.100.${n}, ${proxy}`;
    const trusting = testRuntime({ AUTH_TRUSTED_PROXIES: proxy });
    try {
      const email = uniqueEmail('proxied');
      // Two clients behind the same proxy are two networks: each gets its own resend delay.
      expect((await client(trusting, hop(10)).sendCode(email)).status).toBe(200);
      expect((await client(trusting, hop(11)).sendCode(email)).status).toBe(200);
      expect((await client(trusting, hop(10)).sendCode(email)).status).toBe(429);
      // Without the proxy configured a forwarded chain is not believed, so both collapse into one shared bucket.
      const other = uniqueEmail('unproxied');
      expect((await client(rt, hop(20)).sendCode(other)).status).toBe(200);
      expect((await client(rt, hop(21)).sendCode(other)).status).toBe(429);
    } finally {
      await trusting.close();
    }
  });

  it('caps requests per network address, shared through the database', async () => {
    const limited = testRuntime({ AUTH_REQUESTS_PER_IP_PER_MINUTE: '2' });
    try {
      const ip = `198.51.100.${(process.pid % 250) + 1}`;
      const one = client(limited, ip);
      const statuses = [];
      for (let i = 0; i < 3; i++) statuses.push((await one.sendCode(uniqueEmail('net'))).status);
      expect(statuses).toEqual([200, 200, 429]);
      // A second replica (a separate runtime, same database) sees the same budget.
      const replica = testRuntime({ AUTH_REQUESTS_PER_IP_PER_MINUTE: '2' });
      try {
        expect((await client(replica, ip).sendCode(uniqueEmail('net'))).status).toBe(429);
      } finally {
        await replica.close();
      }
      expect((await client(limited).sendCode(uniqueEmail('net'))).status).toBe(200);
    } finally {
      await limited.close();
    }
  });
});

describe('delivery through the outbox', () => {
  it('reports a code that could not be queued as a failure, never as sent, and commits no request record', async () => {
    const email = uniqueEmail('unqueued');
    await rt.boss.deleteQueue(SIGN_IN_CODE_JOB);
    try {
      const res = await c.sendCode(email);
      expect(res.status).toBe(503);
    } finally {
      await rt.boss.createQueue(SIGN_IN_CODE_JOB, {
        retryLimit: 5,
        retryBackoff: true,
        expireInSeconds: 60,
        deleteAfterSeconds: 3600,
      });
    }
    expect(await rows(sql`select 1 from auth_code_requests where email = ${email}`)).toEqual([]);
  });

  it('sends only the newest request when an address asks again, so one valid code is in flight', async () => {
    const email = uniqueEmail('supersede');
    // Delivery is paused while both requests are made, so the first cannot be sent before the second exists.
    await worker.boss.offWork(SIGN_IN_CODE_JOB);
    try {
      await c.sendCode(email);
      c.advance(61);
      await c.sendCode(email);
    } finally {
      await registerSignInCodeJob(worker);
    }
    const reqs = await rows<{ id: string }>(sql`select id from auth_code_requests where email = ${email} order by requested_at`);
    expect(reqs).toHaveLength(2);
    expect(await deliverSignInCode(rt.deps, WORKER, reqs[0]!.id)).toBe('skipped');
    const msg = await waitForCode(email);
    expect(codeIn(msg.Text)).toBe(await c.currentCode(email));
    // Both jobs have finished before counting, so a late duplicate send would be seen.
    await waitForJobs(reqs.map((r) => r.id));
    expect(await messagesTo(email)).toHaveLength(1);
  });

  it('refuses the delivery handler to anyone but the worker', async () => {
    await expect(deliverSignInCode(rt.deps, { kind: 'anonymous' }, 'x')).rejects.toThrow(/Forbidden/);
  });
  // One job per 2 s poll (pg-boss's default) put a person's code behind every other code requested just before it:
  // after 20 sign-ins, about 40 s. Burst fetching drains a backlog at handler speed (P1-T02).
  it('drains a burst of code requests in seconds, not one per poll', async () => {
    await rt.ready();
    const ids = await Promise.all(
      Array.from({ length: 20 }, () => rt.boss.send(SIGN_IN_CODE_JOB, { requestId: crypto.randomUUID() })),
    );
    const started = Date.now();
    // Unknown request ids: each handler call finds nothing to send and completes at once.
    for (;;) {
      const [done] = await rows<{ n: number }>(
        sql`select count(*)::int as n from pgboss.job where id in ${ids} and state = 'completed'`,
      );
      if (done!.n === ids.length) break;
      expect(Date.now() - started, `${done!.n}/${ids.length} completed`).toBeLessThan(5_000);
      await new Promise((r) => setTimeout(r, 100));
    }
  });

  it('retries a failed delivery on its own, never re-running the rest of its batch', async () => {
    // A malformed request id makes the handler's query fail; the other jobs in the same fetch must still complete.
    await rt.ready();
    const bad = await rt.boss.send(SIGN_IN_CODE_JOB, { requestId: 'not-a-uuid' }, { retryLimit: 0 });
    const good = await Promise.all(
      Array.from({ length: 5 }, () => rt.boss.send(SIGN_IN_CODE_JOB, { requestId: crypto.randomUUID() })),
    );
    const deadline = Date.now() + 10_000;
    for (;;) {
      const states = await rows<{ id: string; state: string; retry_count: number; output: unknown }>(
        sql`select id, state, retry_count, output from pgboss.job where id in ${[bad, ...good]}`,
      );
      const byId = new Map(states.map((r) => [r.id, r]));
      if (byId.get(bad!)?.state === 'failed' && good.every((id) => byId.get(id!)?.state === 'completed')) {
        expect(good.every((id) => byId.get(id!)!.retry_count === 0)).toBe(true);
        // Only the error class and code are stored, never a message that could quote an address.
        expect(byId.get(bad!)!.output).toEqual({ error: expect.any(String), code: '22P02' });
        return;
      }
      expect(Date.now(), JSON.stringify(states.map((r) => r.state))).toBeLessThan(deadline);
      await new Promise((r) => setTimeout(r, 100));
    }
  });
});
