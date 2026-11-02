import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, integer, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

const tz = (name: string) => timestamp(name, { withTimezone: true });
const created = () => tz('created_at').notNull().defaultNow();

// One row per worker process; the web reads it to show whether a worker is alive.
export const workerHeartbeats = pgTable('worker_heartbeats', {
  workerId: text('worker_id').primaryKey(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
});

// ---- Better Auth 1.7.13 core tables (upstream field set, snake_case columns). Extensions: user.kind, session scope. ----
// Better Auth lowercases the whole email address before storing or looking it up; invitations use the same rule.

export const authUsers = pgTable(
  'auth_users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
    // 'guest' until the person explicitly creates an account (AUTH-003). Never settable from a request (input: false).
    kind: text('kind').notNull().default('guest'),
  },
  (t) => [check('auth_users_kind', sql`${t.kind} in ('guest', 'account')`)],
);

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  // ponytail: minimal invitation fields only (ADR-027); EVT-001..006 own drafts, editing, location and design.
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  startsAt: tz('starts_at'),
  timeZone: text('time_zone').notNull(),
  createdAt: created(),
});

export const authSessions = pgTable(
  'auth_sessions',
  {
    id: text('id').primaryKey(),
    expiresAt: tz('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    // ADR-024: 'account', or 'guest' limited to event_id. Set only by the server-side session hook.
    scope: text('scope').notNull().default('guest'),
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('auth_sessions_user_id').on(t.userId),
    check('auth_sessions_scope', sql`${t.scope} in ('guest', 'account')`),
    // An account session is never bound to an event; a guest session names at most one.
    check('auth_sessions_account_unscoped', sql`${t.scope} = 'guest' or ${t.eventId} is null`),
  ],
);

export const authAccounts = pgTable(
  'auth_accounts',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: tz('access_token_expires_at'),
    refreshTokenExpiresAt: tz('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('auth_accounts_user_id').on(t.userId)],
);

export const authVerifications = pgTable(
  'auth_verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    // The one-time code is stored encrypted with the auth secret (storeOTP: 'encrypted'), never in plain text.
    value: text('value').notNull(),
    expiresAt: tz('expires_at').notNull(),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('auth_verifications_identifier').on(t.identifier)],
);

// Better Auth's network rate limiter, in PostgreSQL so the budget is shared across web replicas.
export const authRateLimits = pgTable('auth_rate_limits', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: bigint('last_request', { mode: 'number' }).notNull(),
});

// The durable logical record behind each sign-in code email: the per-recipient budget counts these rows, and the
// delivery job carries only this row's id (no address, no code).
export const authCodeRequests = pgTable(
  'auth_code_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    // Keyed hash of the requester's network address (never the address itself), so budgets can be per network.
    network: text('network').notNull(),
    requestedAt: tz('requested_at').notNull(),
  },
  (t) => [index('auth_code_requests_email_time').on(t.email, t.requestedAt), index('auth_code_requests_time').on(t.requestedAt)],
);

// ---- Minimal invitation and attendance core (ADR-027). ----

export const eventCapacity = pgTable(
  'event_capacity',
  {
    eventId: uuid('event_id')
      .primaryKey()
      .references(() => events.id, { onDelete: 'cascade' }),
    // Null means unlimited. Every admission writer locks this row first (STATE_MACHINES §3 step 1).
    total: integer('total'),
    confirmedSeats: integer('confirmed_seats').notNull().default(0),
    heldSeats: integer('held_seats').notNull().default(0),
  },
  (t) => [
    check('event_capacity_counts', sql`${t.confirmedSeats} >= 0 and ${t.heldSeats} >= 0`),
    check('event_capacity_limit', sql`${t.total} is null or ${t.confirmedSeats} + ${t.heldSeats} <= ${t.total}`),
  ],
);

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    // Lowercased exactly as Better Auth stores user emails, so lookup by the verified address is an equality match.
    recipientEmail: text('recipient_email').notNull(),
    createdAt: created(),
    revokedAt: tz('revoked_at'),
  },
  (t) => [
    unique('invitations_event_recipient').on(t.eventId, t.recipientEmail),
    index('invitations_recipient').on(t.recipientEmail),
    check('invitations_email_lowercase', sql`${t.recipientEmail} = lower(${t.recipientEmail})`),
  ],
);

// Intent, moderation and allocation are separate dimensions (STATE_MACHINES §2); check-in lives elsewhere (P2).
export const participations = pgTable(
  'participations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    // The one principal: an auth identity, guest or account. Claiming an account keeps the same id, so no merge.
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    intent: text('intent').notNull().default('undecided'),
    moderation: text('moderation').notNull().default('not_required'),
    allocation: text('allocation').notNull().default('none'),
    partySize: integer('party_size').notNull().default(1),
    revision: integer('revision').notNull().default(1),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('participations_event_user').on(t.eventId, t.userId),
    index('participations_user').on(t.userId),
    check('participations_intent', sql`${t.intent} in ('undecided', 'going', 'maybe', 'declined')`),
    check('participations_moderation', sql`${t.moderation} in ('not_required', 'pending', 'approved', 'rejected', 'removed')`),
    check('participations_allocation', sql`${t.allocation} in ('none', 'waiting', 'held', 'confirmed', 'released')`),
    check('participations_party_size', sql`${t.partySize} >= 1`),
    // Only Going can hold a seat.
    check('participations_seat_needs_going', sql`${t.allocation} not in ('held', 'confirmed') or ${t.intent} = 'going'`),
  ],
);
