import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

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

// EVT-001..009, EVT-013 (ADR-031). Lifecycle draft -> published -> canceled (STATE_MACHINES §1); ended is derived from
// the clock, archive and delete arrive with EVT-014. The exact venue lives in event_venues, never in this row.
export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Random and unguessable: for an unlisted event the link itself is the viewing grant (INV-001).
    slug: text('slug').notNull().unique(),
    // Null only for events whose owner deleted their account (and the pre-hosting seed rows).
    ownerId: text('owner_id').references(() => authUsers.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('draft'),
    visibility: text('visibility').notNull().default('unlisted'),
    title: text('title').notNull(),
    // Plain text. Links and "- " lists are rendered as React elements, never as HTML (EVT-002).
    description: text('description').notNull().default(''),
    startsAt: tz('starts_at'),
    endsAt: tz('ends_at'),
    timeZone: text('time_zone').notNull(),
    // Coarse public area ("Dhanmondi, Dhaka"). The exact address or video link is in event_venues.
    locationArea: text('location_area'),
    // Optimistic concurrency for edits (EVT-009): every saved edit increments it.
    version: integer('version').notNull().default(1),
    createdAt: created(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
    publishedAt: tz('published_at'),
    canceledAt: tz('canceled_at'),
  },
  (t) => [
    index('events_owner').on(t.ownerId),
    check('events_status', sql`${t.status} in ('draft', 'published', 'canceled')`),
    check('events_visibility', sql`${t.visibility} in ('public', 'unlisted', 'invite_only')`),
    check('events_title_length', sql`char_length(${t.title}) between 1 and 120`),
    check('events_ends_after_start', sql`${t.endsAt} is null or (${t.startsAt} is not null and ${t.endsAt} > ${t.startsAt})`),
  ],
);

// EVT-004: the exact address or meeting link, readable only by hosts and admitted guests.
export const eventVenues = pgTable('event_venues', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  detail: text('detail').notNull(),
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
    // 'host': the host added this address (INV-003). 'link': the person joined an unlisted or public event by its link.
    source: text('source').notNull().default('host'),
    // INV-003/005: when the host asked for the email, and when the worker handed it to the mail transport. Handing it
    // over is not proof of delivery.
    emailRequestedAt: tz('email_requested_at'),
    emailedAt: tz('emailed_at'),
    createdAt: created(),
    revokedAt: tz('revoked_at'),
  },
  (t) => [
    check('invitations_source', sql`${t.source} in ('host', 'link')`),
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

// ---- Personal settings (AUTH-004..006, P1-T02). ----

// AUTH-005 avatar uploads (ADR-028): quarantined -> ready | rejected; ready -> deleted when replaced or removed. The
// bytes live in private storage under server-generated keys; this row is the only way to reach them.
export const mediaAssets = pgTable(
  'media_assets',
  {
    id: uuid('id').primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    purpose: text('purpose').notNull(),
    state: text('state').notNull(),
    byteSize: integer('byte_size').notNull(),
    width: integer('width'),
    height: integer('height'),
    errorCode: text('error_code'),
    createdAt: tz('created_at').notNull(),
    updatedAt: tz('updated_at').notNull(),
  },
  (t) => [
    // The composite key the profile's avatar reference points at, so an avatar can only be its owner's own asset.
    unique('media_assets_id_owner').on(t.id, t.ownerUserId),
    index('media_assets_owner_time').on(t.ownerUserId, t.createdAt),
    check('media_assets_purpose', sql`${t.purpose} in ('avatar')`),
    check('media_assets_state', sql`${t.state} in ('quarantined', 'ready', 'rejected', 'deleted')`),
    check('media_assets_byte_size', sql`${t.byteSize} between 1 and 15728640`),
    // coalesce: a NULL dimension must fail this check, not make it NULL (a CHECK passes on NULL).
    check(
      'media_assets_ready_dimensions',
      sql`${t.state} <> 'ready' or (coalesce(${t.width}, 0) > 0 and coalesce(${t.height}, 0) > 0)`,
    ),
  ],
);

// AUTH-005. One row per identity, created on first save; a guest never gets one (settings are account-only).
// Contact details (the email address) live only in auth_users and are never part of a profile.
export const profiles = pgTable(
  'profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    bio: text('bio').notNull().default(''),
    // Month and day only: no birth year is collected (DESIGN_SPEC). Hidden unless the owner opts in.
    birthdayMonth: integer('birthday_month'),
    birthdayDay: integer('birthday_day'),
    birthdayVisible: boolean('birthday_visible').notNull().default(false),
    // Ordered https URLs on the allowlisted hosts (validateProfile); at most 5.
    socialLinks: text('social_links')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // The current avatar: one of this person's own ready assets (composite key below), or none.
    avatarAssetId: uuid('avatar_asset_id'),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'profiles_avatar_owned',
      columns: [t.avatarAssetId, t.userId],
      foreignColumns: [mediaAssets.id, mediaAssets.ownerUserId],
    }),
    check('profiles_display_name', sql`char_length(${t.displayName}) between 1 and 64`),
    check('profiles_bio', sql`char_length(${t.bio}) <= 160`),
    // Both or neither, written so no branch can evaluate to NULL (a CHECK passes on NULL). 29 February is allowed.
    check(
      'profiles_birthday',
      sql`(${t.birthdayMonth} is null) = (${t.birthdayDay} is null) and (${t.birthdayMonth} is null or (${t.birthdayMonth} between 1 and 12 and ${t.birthdayDay} between 1 and case when ${t.birthdayMonth} = 2 then 29 when ${t.birthdayMonth} in (4, 6, 9, 11) then 30 else 31 end))`,
    ),
    check('profiles_social_links', sql`cardinality(${t.socialLinks}) <= 5`),
  ],
);

// AUTH-006. Absent row = the category default (on). Transactional messages have no row: they cannot be turned off.
export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    category: text('category').notNull(),
    channel: text('channel').notNull(),
    enabled: boolean('enabled').notNull(),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.category, t.channel] }),
    check('notification_preferences_category', sql`${t.category} in ('event', 'conversation', 'community')`),
    check('notification_preferences_channel', sql`${t.channel} in ('email', 'push')`),
  ],
);

// AUTH-006. Muting one event suppresses its non-transactional messages on every channel.
export const eventMutes = pgTable(
  'event_mutes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.eventId] }), index('event_mutes_event').on(t.eventId)],
);

// ---- Safety, data rights and display (AUTH-007..010, P1-T03). ----

// AUTH-007. Keyed by the blocked address, not an account id: blocking never reveals whether the other person has an
// account, and it covers guests (whose identity is a verified address). No reason is stored or ever shown.
export const blocks = pgTable(
  'blocks',
  {
    blockerUserId: text('blocker_user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    blockedEmail: text('blocked_email').notNull(),
    createdAt: created(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerUserId, t.blockedEmail] }),
    index('blocks_blocked').on(t.blockedEmail),
    check('blocks_email_lowercase', sql`${t.blockedEmail} = lower(${t.blockedEmail})`),
  ],
);

// AUTH-010. Absent row = follow the operating system for everything.
export const displayPreferences = pgTable(
  'display_preferences',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    theme: text('theme').notNull().default('system'),
    motion: text('motion').notNull().default('system'),
    contrast: text('contrast').notNull().default('system'),
    updatedAt: tz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('display_preferences_theme', sql`${t.theme} in ('system', 'light', 'dark')`),
    check('display_preferences_motion', sql`${t.motion} in ('system', 'reduce', 'allow')`),
    check('display_preferences_contrast', sql`${t.contrast} in ('system', 'standard', 'more')`),
  ],
);

// AUTH-008. A private export file at `exports/<id>/export.json`, readable by its owner until it expires.
export const exportJobs = pgTable(
  'export_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    state: text('state').notNull().default('queued'),
    byteSize: integer('byte_size'),
    createdAt: created(),
    readyAt: tz('ready_at'),
    expiresAt: tz('expires_at'),
  },
  (t) => [
    index('export_jobs_user_time').on(t.userId, t.createdAt),
    // One export in flight per person: asking twice while it runs returns the same job.
    uniqueIndex('export_jobs_one_queued')
      .on(t.userId)
      .where(sql`${t.state} = 'queued'`),
    check('export_jobs_state', sql`${t.state} in ('queued', 'ready', 'failed', 'expired')`),
  ],
);

// AUTH-008. The deletion ledger outlives the account on purpose: no foreign key, and no contact details. It proves a
// request was made and finished, which is all an operator needs to answer "was my data deleted?".
export const accountDeletions = pgTable(
  'account_deletions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').notNull(),
    state: text('state').notNull().default('processing'),
    requestedAt: tz('requested_at').notNull(),
    completedAt: tz('completed_at'),
  },
  (t) => [
    uniqueIndex('account_deletions_one_open')
      .on(t.userId)
      .where(sql`${t.state} = 'processing'`),
    check('account_deletions_state', sql`${t.state} in ('processing', 'completed')`),
  ],
);
