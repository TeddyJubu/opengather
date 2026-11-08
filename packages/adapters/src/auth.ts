// AUTH-001..003 on Better Auth 1.7.13 (ADR-024, ADR-027): email one-time codes, event-scoped guest sessions and an
// explicit account claim. Only supported extension points: additionalFields, databaseHooks, hooks.before/after and the
// email-OTP plugin. No custom crypto, tokens or session handling.
import { createHmac } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getIP, isAPIError } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { normalizeEmail, schema, type Db } from '@cool-events/db';
import {
  DEMO_ACCOUNTS,
  PRODUCT_NAME,
  claimAccount,
  guestScopeFor,
  requestSignInCodeDelivery,
  resolveSession,
  signInCodeWait,
  type SystemDeps,
} from '@cool-events/domain';
import type { Config } from './config.ts';

const SEND = '/email-otp/send-verification-otp';
// Deny by default: an HTTP request reaches only these endpoints, so a Better Auth upgrade or plugin that adds one
// (update-user, change-email, delete-user, reset-password, check-verification-otp...) stays closed until listed here.
const PUBLIC_PATHS = new Set(['/get-session', '/sign-out', '/sign-in/email-otp', SEND]);
export const NO_INVITATION = 'NO_INVITATION';
const DEMO_EMAILS = new Set<string>(DEMO_ACCOUNTS.map((a) => a.email));
const tooSoon = (wait: number) =>
  new APIError(
    'TOO_MANY_REQUESTS',
    { message: 'Please wait before asking for another code.' },
    { 'X-Retry-After': String(wait) },
  );

function authOptions(config: Config, deps: SystemDeps, db: Db) {
  const limits = config.authLimits;
  // The code budgets count per (address, network), so the client address is resolved exactly as the library's own
  // limiter resolves it (trusted proxies included), then keyed with the auth secret so no raw IP is stored.
  const networkOf = (request: Request, options: Parameters<typeof getIP>[1]) =>
    createHmac('sha256', config.authSecret)
      .update(getIP(request, options) ?? 'unknown')
      .digest('base64url');
  return {
    appName: PRODUCT_NAME,
    baseURL: config.publicUrl,
    basePath: '/api/auth',
    secret: config.authSecret,
    telemetry: { enabled: false },
    advanced: {
      // Better Auth skips its Origin/CSRF check under NODE_ENV=test; keep it on so the tests exercise what ships.
      disableOriginCheck: false,
      ipAddress: { trustedProxies: config.trustedProxies },
    },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.authUsers,
        session: schema.authSessions,
        account: schema.authAccounts,
        verification: schema.authVerifications,
        rateLimit: schema.authRateLimits,
      },
    }),
    user: {
      additionalFields: { kind: { type: 'string', required: true, defaultValue: 'guest', input: false } },
    },
    session: {
      additionalFields: {
        scope: { type: 'string', required: true, defaultValue: 'guest', input: false },
        eventId: { type: 'string', required: false, input: false },
      },
    },
    // Network budget, stored in PostgreSQL so every web replica shares it. Behind the reverse proxy the client
    // address comes from X-Forwarded-For, read only through AUTH_TRUSTED_PROXIES (docs/OPERATIONS.md).
    rateLimit: { enabled: true, storage: 'database', window: 60, max: 100 },
    plugins: [
      emailOTP({
        expiresIn: limits.codeTtlSeconds,
        allowedAttempts: limits.codeAttempts,
        // Encrypted at rest with the auth secret; the delivery job reads it back through getVerificationOTP.
        storeOTP: 'encrypted',
        // A resend repeats the live code instead of replacing it, so asking again cannot burn someone else's code.
        resendStrategy: 'reuse',
        // The owner's demo accounts (DEMO_SIGN_IN_CODE): the same code every time, stored and checked like any other.
        // Returning undefined keeps the library's random code for everyone else.
        generateOTP: ({ email, type }) =>
          config.demoSignInCode && type === 'sign-in' && DEMO_EMAILS.has(normalizeEmail(email))
            ? config.demoSignInCode
            : undefined,
        rateLimit: { window: 60, max: limits.requestsPerIpPerMinute },
        // Delivery runs from hooks.after through the outbox; here the plugin would swallow a failure as success.
        async sendVerificationOTP() {},
      }),
    ],
    databaseHooks: {
      session: {
        create: {
          async before(session, ctx) {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            if (!user) throw new APIError('FORBIDDEN');
            const body = (ctx?.body ?? {}) as { guestEvent?: unknown; createAccount?: unknown };
            // The body only names the link. The scope comes from a server-side invitation lookup for the address the
            // code just proved, and the invitation path always narrows, even for an account holder.
            if (body.guestEvent !== undefined) {
              const eventId = typeof body.guestEvent === 'string' ? await guestScopeFor(deps, user.email, body.guestEvent) : null;
              if (!eventId)
                throw new APIError('FORBIDDEN', { message: 'No invitation for this email at this link.', code: NO_INVITATION });
              return { data: { ...session, scope: 'guest', eventId } };
            }
            // AUTH-003: creating an account is an explicit choice, proved by the code just verified for this address.
            if (body.createAccount === true) await claimAccount(deps, user.id);
            const account = body.createAccount === true || (user as { kind?: unknown }).kind === 'account';
            return { data: { ...session, scope: account ? 'account' : 'guest', eventId: null } };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // In-process calls (auth.api from our own server code) are trusted; only HTTP requests are filtered.
        if (!ctx.request) return;
        if (ctx.path === SEND) {
          const body = (ctx.body ?? {}) as { email?: unknown; type?: unknown };
          if (body.type !== 'sign-in') throw new APIError('BAD_REQUEST', { message: 'Unsupported code type.' });
          if (typeof body.email !== 'string') return; // the endpoint's own validation answers
          // A cheap early refusal; the after hook re-checks atomically before anything is recorded or sent.
          const wait = await signInCodeWait(deps, normalizeEmail(body.email), networkOf(ctx.request, ctx.context.options));
          if (wait > 0) throw tooSoon(wait);
          return;
        }
        if (PUBLIC_PATHS.has(ctx.path)) return;
        throw new APIError('NOT_FOUND');
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (!ctx.request || ctx.path !== SEND || isAPIError(ctx.context.returned)) return;
        // The code is stored; now commit its request record and delivery job together. A failure here is reported,
        // never turned into a "code sent" response.
        let wait: number;
        try {
          wait = await requestSignInCodeDelivery(
            deps,
            normalizeEmail(String((ctx.body as { email: string }).email)),
            networkOf(ctx.request, ctx.context.options),
          );
        } catch (err) {
          // Only the error class and code: a driver error can quote the address in its message.
          const code = (err as { code?: unknown }).code;
          console.error(
            '[auth] sign-in code delivery could not be queued',
            err instanceof Error ? err.name : 'unknown',
            code ?? '',
          );
          throw new APIError('SERVICE_UNAVAILABLE', { message: 'The code could not be sent. Try again.' });
        }
        // A concurrent request took the budget first: nothing was recorded or sent for this one.
        if (wait > 0) throw tooSoon(wait);
      }),
    },
  } satisfies Parameters<typeof betterAuth>[0];
}

export const createAuth = (config: Config, deps: SystemDeps, db: Db) => betterAuth(authOptions(config, deps, db));
export type Auth = ReturnType<typeof createAuth>;

/**
 * The HTTP face of the auth library (AUTH-004). Session answers are personal, so no browser, proxy or future service
 * worker may store them; a successful sign-out also tells the browser to drop this origin's HTTP cache, so pages
 * fetched while signed in are not shown again from it. `/get-session` applies the guest lifetime too, so the HTTP
 * answer agrees with every other entry point: an expired guest session is deleted (as the library deletes its own
 * expired sessions on this call) and the library is asked again, which then answers null and clears the cookie.
 */
export async function authHttp(auth: Auth, deps: SystemDeps, req: Request): Promise<Response> {
  const getSession = new URL(req.url).pathname.endsWith('/get-session');
  let res = await auth.handler(getSession ? req.clone() : req);
  if (getSession && res.ok) {
    const body = (await res
      .clone()
      .json()
      .catch(() => null)) as Parameters<typeof resolveSession>[1];
    if (body?.session.scope === 'guest' && (await resolveSession(deps, body)).actor.kind === 'anonymous')
      res = await auth.handler(req);
  }
  const headers = new Headers(res.headers);
  headers.set('Cache-Control', 'no-store');
  if (res.ok && new URL(req.url).pathname.endsWith('/sign-out')) headers.set('Clear-Site-Data', '"cache"');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
