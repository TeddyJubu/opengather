// Bounded P0 investigation 3 (ADR-024): a verified guest gets a Better Auth session scoped to one event, which cannot
// reach account capabilities or another event. Only supported Better Auth extension points are used: session and user
// additionalFields, databaseHooks, a hooks.before middleware, and the email-OTP plugin. No custom crypto or tokens.
// P1-T01 (AUTH-001..003) turns this into the production module; this file stays a test fixture until then.
import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import type pg from 'pg';

export const BASE_URL = 'http://localhost:3210';
export type Scope = 'account' | 'guest';
export interface ScopedSession {
  scope: Scope;
  eventId: string | null;
}

// Endpoints a guest-scoped session may call. Every other endpoint is refused to it: deny by default, so a Better Auth
// upgrade that adds an endpoint (update-user, change-email, link-social...) cannot silently open it to guests.
const GUEST_PATHS = new Set(['/get-session', '/sign-out', '/sign-in/email-otp', '/email-otp/send-verification-otp']);

/** Server-side invitation lookup by verified email. P1 backs it with the real invitations table. */
export type InvitedTo = (email: string, eventId: string) => Promise<boolean>;

export function spikeAuthOptions(pool: pg.Pool, secret: string, outbox: Map<string, string>, invitedTo: InvitedTo) {
  return {
    baseURL: BASE_URL,
    basePath: '/api/auth',
    secret,
    database: pool,
    user: {
      // 'guest' until an explicit claim flow (AUTH-003) promotes the identity; never settable from a request body.
      additionalFields: { kind: { type: 'string', required: true, defaultValue: 'guest', input: false } },
    },
    session: {
      additionalFields: {
        scope: { type: 'string', required: true, defaultValue: 'guest', input: false },
        eventId: { type: 'string', required: false, input: false },
      },
    },
    plugins: [
      emailOTP({
        // The delivery port. Production sends through the outbox and the email adapter.
        async sendVerificationOTP({ email, otp }) {
          outbox.set(email, otp);
        },
      }),
    ],
    databaseHooks: {
      session: {
        create: {
          async before(session, ctx) {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            const body = ctx?.body as { guestEventId?: unknown } | undefined;
            const eventId = typeof body?.guestEventId === 'string' ? body.guestEventId : null;
            // The body only names the event; the scope is granted only if the verified email holds an invitation to it.
            if (eventId !== null && !(user && (await invitedTo(user.email, eventId))))
              throw new APIError('FORBIDDEN', { message: 'No invitation for this event.' });
            // Account scope needs an account identity AND the account sign-in path. The invite path always narrows,
            // even for an account holder, and a guest identity never widens.
            const scope: Scope = (user as { kind?: string } | null)?.kind === 'account' && eventId === null ? 'account' : 'guest';
            return { data: { ...session, scope, eventId } };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (GUEST_PATHS.has(ctx.path)) return;
        const current = await getSessionFromCtx(ctx);
        if (current && (current.session as unknown as ScopedSession).scope !== 'account')
          throw new APIError('FORBIDDEN', { message: 'This session is limited to one event.' });
      }),
    },
  } satisfies BetterAuthOptions;
}

export const createSpikeAuth = (options: ReturnType<typeof spikeAuthOptions>) => betterAuth(options);

export type Capability = 'account.manage' | 'event.respond';

/** Application policy over the library session: the library proves identity, this decides what the session may do. */
export function sessionCan(session: ScopedSession | null, capability: Capability, eventId?: string): boolean {
  if (!session) return false;
  if (session.scope === 'account') return true;
  return capability === 'event.respond' && session.eventId !== null && session.eventId === eventId;
}
