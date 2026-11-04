import { and, asc, desc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.ts';
import { authCodeRequests, authUsers, eventCapacity, events, invitations, participations } from './schema.ts';

type Q = Db | Tx;
export type EventRow = typeof events.$inferSelect;
export type ParticipationRow = typeof participations.$inferSelect;
export type CapacityRow = typeof eventCapacity.$inferSelect;

/** Same rule as Better Auth: the whole address lowercased, nothing else rewritten (no dot or plus-tag stripping). */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

// ---- Events and invitations (ADR-027). Host commands are in events.ts (ADR-031). ----

/** An IANA zone name such as Asia/Dhaka or UTC; numeric offsets and unknown names are refused. */
export function isIanaTimeZone(zone: string): boolean {
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export async function insertEvent(
  db: Db,
  e: { slug: string; title: string; timeZone: string; startsAt?: Date | null; capacity?: number | null },
): Promise<EventRow> {
  if (!isIanaTimeZone(e.timeZone)) throw new RangeError(`Not an IANA time zone: ${e.timeZone}`);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(events)
      // Seed and test events: published and invite-only, as every event was before hosting (ADR-031).
      .values({
        slug: e.slug,
        title: e.title,
        timeZone: e.timeZone,
        startsAt: e.startsAt ?? null,
        status: 'published',
        visibility: 'invite_only',
      })
      .returning();
    await tx.insert(eventCapacity).values({ eventId: row!.id, total: e.capacity ?? null });
    return row!;
  });
}

export async function insertInvitation(db: Q, eventId: string, email: string): Promise<void> {
  await db
    .insert(invitations)
    .values({ eventId, recipientEmail: normalizeEmail(email) })
    .onConflictDoUpdate({ target: [invitations.eventId, invitations.recipientEmail], set: { revokedAt: null } });
}

export async function revokeInvitation(db: Q, eventId: string, email: string, at: Date): Promise<void> {
  await db
    .update(invitations)
    .set({ revokedAt: at })
    .where(and(eq(invitations.eventId, eventId), eq(invitations.recipientEmail, normalizeEmail(email))));
}

export async function findEventBySlug(db: Q, slug: string): Promise<EventRow | null> {
  const [row] = await db.select().from(events).where(eq(events.slug, slug)).limit(1);
  return row ?? null;
}

export async function hasActiveInvitation(db: Q, eventId: string, email: string): Promise<boolean> {
  const rows = await db
    .select({ id: invitations.id })
    .from(invitations)
    .where(
      and(eq(invitations.eventId, eventId), eq(invitations.recipientEmail, normalizeEmail(email)), isNull(invitations.revokedAt)),
    )
    .limit(1);
  return rows.length === 1;
}

// ---- Participation, under the STATE_MACHINES §3 lock order: capacity row, then participation. ----

export async function lockCapacity(tx: Tx, eventId: string): Promise<CapacityRow> {
  const [row] = await tx.select().from(eventCapacity).where(eq(eventCapacity.eventId, eventId)).for('update');
  if (!row) throw new Error(`Event ${eventId} has no capacity row`);
  return row;
}

export async function lockOrCreateParticipation(tx: Tx, eventId: string, userId: string): Promise<ParticipationRow> {
  await tx.insert(participations).values({ eventId, userId }).onConflictDoNothing();
  const [row] = await tx
    .select()
    .from(participations)
    .where(and(eq(participations.eventId, eventId), eq(participations.userId, userId)))
    .for('update');
  return row!;
}

export async function addConfirmedSeats(tx: Tx, eventId: string, delta: number): Promise<void> {
  await tx
    .update(eventCapacity)
    .set({ confirmedSeats: sql`${eventCapacity.confirmedSeats} + ${delta}` })
    .where(eq(eventCapacity.eventId, eventId));
}

export async function updateParticipation(
  tx: Tx,
  id: string,
  next: Pick<ParticipationRow, 'intent' | 'allocation'>,
  at: Date,
): Promise<ParticipationRow> {
  const [row] = await tx
    .update(participations)
    .set({ ...next, revision: sql`${participations.revision} + 1`, updatedAt: at })
    .where(eq(participations.id, id))
    .returning();
  return row!;
}

export async function findParticipation(db: Q, eventId: string, userId: string): Promise<ParticipationRow | null> {
  const [row] = await db
    .select()
    .from(participations)
    .where(and(eq(participations.eventId, eventId), eq(participations.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Active invitations for a verified address, each with that identity's own participation (or none yet). */
export async function invitationsForIdentity(db: Q, userId: string, email: string) {
  return db
    .select({
      slug: events.slug,
      title: events.title,
      startsAt: events.startsAt,
      timeZone: events.timeZone,
      status: events.status,
      intent: participations.intent,
      allocation: participations.allocation,
      moderation: participations.moderation,
    })
    .from(invitations)
    .innerJoin(events, eq(events.id, invitations.eventId))
    .leftJoin(participations, and(eq(participations.eventId, events.id), eq(participations.userId, userId)))
    .where(and(eq(invitations.recipientEmail, normalizeEmail(email)), isNull(invitations.revokedAt), ne(events.status, 'draft')))
    .orderBy(asc(events.startsAt), asc(events.id));
}

// ---- Identity ----

/** Guest to account, once. Returns false if the identity was already an account. */
export async function promoteToAccount(db: Q, userId: string, at: Date): Promise<boolean> {
  const rows = await db
    .update(authUsers)
    .set({ kind: 'account', updatedAt: at })
    .where(and(eq(authUsers.id, userId), eq(authUsers.kind, 'guest')))
    .returning({ id: authUsers.id });
  return rows.length === 1;
}

// ---- Sign-in code requests (the outbox's business row for code emails) ----

/** Code requests since `since`, newest first: this address from this network, this address overall, and everyone. */
export async function codeRequestHistory(db: Q, email: string, network: string, since: Date) {
  const rows = await db
    .select({ at: authCodeRequests.requestedAt, network: authCodeRequests.network })
    .from(authCodeRequests)
    .where(and(eq(authCodeRequests.email, normalizeEmail(email)), gt(authCodeRequests.requestedAt, since)))
    .orderBy(desc(authCodeRequests.requestedAt));
  const [all] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(authCodeRequests)
    .where(gt(authCodeRequests.requestedAt, since));
  return {
    fromNetwork: rows.filter((r) => r.network === network).map((r) => r.at),
    forAddress: rows.length,
    instance: all!.n,
  };
}

/**
 * Serialises code requests for one address until the transaction ends, so a budget check and the request it admits
 * commit together. Requests for different addresses do not wait on each other.
 */
export async function lockCodeRequests(tx: Tx, email: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`auth-code:${normalizeEmail(email)}`}, 0))`);
}

export async function insertCodeRequest(tx: Tx, email: string, network: string, at: Date, pruneBefore: Date): Promise<string> {
  // ponytail: pruned on write; a scheduled retention job replaces this once one exists (P3 worker).
  await tx.delete(authCodeRequests).where(lt(authCodeRequests.requestedAt, pruneBefore));
  const [row] = await tx
    .insert(authCodeRequests)
    .values({ email: normalizeEmail(email), network, requestedAt: at })
    .returning({ id: authCodeRequests.id });
  return row!.id;
}

/** The request, or null when it is gone or a newer request for the same address superseded it. */
export async function latestCodeRequest(db: Q, id: string): Promise<{ email: string } | null> {
  const [req] = await db.select().from(authCodeRequests).where(eq(authCodeRequests.id, id)).limit(1);
  if (!req) return null;
  const [newest] = await db
    .select({ id: authCodeRequests.id })
    .from(authCodeRequests)
    .where(eq(authCodeRequests.email, req.email))
    .orderBy(desc(authCodeRequests.requestedAt), desc(authCodeRequests.id))
    .limit(1);
  return newest?.id === id ? { email: req.email } : null;
}
