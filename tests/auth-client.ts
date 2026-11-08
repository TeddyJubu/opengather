// Integration-test client for the real auth stack: real Better Auth, real PostgreSQL, real HTTP Requests through
// auth.handler. Codes are read with the same server-side call the delivery worker uses (getVerificationOTP).
import { randomInt } from 'node:crypto';
import { authHttp, createRuntime, loadConfig, type Runtime } from '@cool-events/adapters';
import { insertEvent, insertInvitation } from '@cool-events/db';
import { resolveSession, type Actor } from '@cool-events/domain';
import { TEST_DATABASE_URL } from './env.ts';

const BASE_URL = 'http://127.0.0.1:3210';
export const SESSION_COOKIE = 'better-auth.session_token';

export function testRuntime(env: Record<string, string> = {}): Runtime {
  // A high network budget so suites sharing one fake address do not trip it; the limiter has its own test.
  return createRuntime(
    loadConfig({ COOL_EVENTS_MODE: 'test', DATABASE_URL: TEST_DATABASE_URL, AUTH_REQUESTS_PER_IP_PER_MINUTE: '1000', ...env }),
    'web',
  );
}

let n = 0;
/** A unique address per call, so tests never share a resend delay or hourly budget by accident. */
export const uniqueEmail = (name: string) => `${name}-${process.pid}-${++n}@example.test`;
export const uniqueSlug = (name: string) => `${name}-${process.pid}-${++n}`;

export const userId = (a: Actor) => (a.kind === 'account' || a.kind === 'guest' ? a.userId : '');

/** The PostgreSQL constraint that refused a query (Drizzle wraps the driver error in `cause`). */
export const refusedBy = (query: Promise<unknown>) =>
  query.then(
    () => null,
    (err: { cause?: { constraint?: string } }) => err.cause?.constraint ?? 'unknown',
  );

export async function seedEvent(rt: Runtime, opts: { title?: string; capacity?: number | null; invite?: string[] } = {}) {
  const slug = uniqueSlug('event');
  const event = await insertEvent(rt.deps.db, {
    slug,
    title: opts.title ?? `Event ${slug}`,
    timeZone: 'Asia/Dhaka',
    startsAt: new Date('2027-01-15T13:00:00Z'),
    capacity: opts.capacity ?? null,
  });
  for (const email of opts.invite ?? []) await insertInvitation(rt.deps.db, event.id, email);
  return event;
}

export function client(rt: Runtime, ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`) {
  async function call(
    path: string,
    init: { method?: string; body?: object | string; cookie?: string | null; headers?: Record<string, string> } = {},
  ) {
    return authHttp(
      rt.auth,
      rt.deps,
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: init.method ?? 'POST',
        headers: {
          'content-type': 'application/json',
          origin: BASE_URL,
          'x-forwarded-for': ip,
          ...(init.cookie ? { cookie: init.cookie } : {}),
          ...init.headers,
        },
        body: typeof init.body === 'string' ? init.body : init.body ? JSON.stringify(init.body) : undefined,
      }),
    );
  }
  const sendCode = (email: string) => call('/email-otp/send-verification-otp', { body: { email, type: 'sign-in' } });
  const currentCode = async (email: string) => (await rt.auth.api.getVerificationOTP({ query: { email, type: 'sign-in' } })).otp;
  const signIn = (email: string, otp: string, extra: object = {}, cookie?: string | null) =>
    call('/sign-in/email-otp', { body: { email, otp, ...extra }, cookie });
  const cookieOf = (res: Response) =>
    res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0]!)
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`)) ?? null;

  /**
   * Requests a code, reads it server-side and signs in. `extra` is the rest of the sign-in body; `cookie` is a session
   * already in this browser (someone else may have used it first).
   */
  async function verify(email: string, extra: object = {}, cookie?: string | null) {
    const sent = await sendCode(email);
    if (sent.status !== 200) throw new Error(`send-verification-otp returned ${sent.status}: ${await sent.text()}`);
    const res = await signIn(email, (await currentCode(email))!, extra, cookie);
    return { status: res.status, cookie: cookieOf(res), body: (await res.json().catch(() => null)) as unknown };
  }

  async function session(cookie: string) {
    const res = await call('/get-session', { method: 'GET', cookie });
    return (await res.json()) as {
      user: { id: string; email: string; kind: string };
      session: { scope: string; eventId: string | null };
    } | null;
  }

  /** What every server entry point does with a cookie: the library session, then our lifetime rule. */
  const resolve = async (cookie: string) =>
    resolveSession(rt.deps, await rt.auth.api.getSession({ headers: new Headers({ cookie }) }));

  /** Moves the deployment clock forward (the resend delay and budgets read deps.now()), like a ManualClock. */
  function advance(seconds: number) {
    const before = rt.deps.now;
    rt.deps.now = () => new Date(before().getTime() + seconds * 1000);
  }

  return { call, sendCode, currentCode, signIn, cookieOf, verify, session, resolve, advance };
}
