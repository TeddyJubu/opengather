import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Q, Tx } from './client.ts';
import { normalizeEmail, type EventRow } from './invitations.ts';
import { authUsers, eventCapacity, events, eventVenues, invitations, participations, profiles } from './schema.ts';

/** The host-editable fields (EVT-001..004, EVT-008). Status, owner and version change only through their commands. */
export type EventFields = Pick<
  EventRow,
  'title' | 'description' | 'startsAt' | 'endsAt' | 'timeZone' | 'locationArea' | 'visibility'
>;

// ---- Host commands (ADR-031). Ownership is checked by the domain before any of these run. ----

export async function insertDraftEvent(
  tx: Tx,
  e: { slug: string; ownerId: string; fields: EventFields; venue: string | null; capacity: number | null; at: Date },
): Promise<EventRow> {
  const [row] = await tx
    .insert(events)
    .values({ ...e.fields, slug: e.slug, ownerId: e.ownerId, status: 'draft', createdAt: e.at, updatedAt: e.at })
    .returning();
  await tx.insert(eventCapacity).values({ eventId: row!.id, total: e.capacity });
  if (e.venue) await tx.insert(eventVenues).values({ eventId: row!.id, detail: e.venue });
  return row!;
}

export async function lockEvent(tx: Tx, slug: string): Promise<EventRow | null> {
  const [row] = await tx.select().from(events).where(eq(events.slug, slug)).for('update');
  return row ?? null;
}

/** RSVP's first lock: host commands (FOR UPDATE) and responses wait for each other, so none sees a stale status. */
export async function shareLockEvent(tx: Tx, id: string): Promise<EventRow | null> {
  const [row] = await tx.select().from(events).where(eq(events.id, id)).for('share');
  return row ?? null;
}

export async function findEventById(db: Q, id: string): Promise<EventRow | null> {
  const [row] = await db.select().from(events).where(eq(events.id, id));
  return row ?? null;
}

/** Writes the fields and bumps the version. The caller holds the event row lock and has compared versions. */
export async function updateEventFields(tx: Tx, id: string, fields: EventFields, at: Date): Promise<EventRow> {
  const [row] = await tx
    .update(events)
    .set({ ...fields, version: sql`${events.version} + 1`, updatedAt: at })
    .where(eq(events.id, id))
    .returning();
  return row!;
}

export async function setVenue(tx: Tx, eventId: string, detail: string | null): Promise<void> {
  if (!detail) await tx.delete(eventVenues).where(eq(eventVenues.eventId, eventId));
  else
    await tx.insert(eventVenues).values({ eventId, detail }).onConflictDoUpdate({ target: eventVenues.eventId, set: { detail } });
}

export async function setCapacityTotal(tx: Tx, eventId: string, total: number | null): Promise<void> {
  await tx.update(eventCapacity).set({ total }).where(eq(eventCapacity.eventId, eventId));
}

/**
 * Both moves take the states they may start from, supplied by the domain's event machine, so the row can only move as
 * the table says. False means the move did not happen: the caller decides whether that is idempotence or a conflict.
 */
export async function markPublished(tx: Tx, id: string, at: Date, from: readonly string[]): Promise<boolean> {
  const rows = await tx
    .update(events)
    .set({ status: 'published', publishedAt: at, updatedAt: at, version: sql`${events.version} + 1` })
    .where(and(eq(events.id, id), inArray(events.status, from)))
    .returning({ id: events.id });
  return rows.length === 1;
}

export async function markCanceled(tx: Tx, id: string, at: Date, from: readonly string[]): Promise<boolean> {
  const rows = await tx
    .update(events)
    .set({ status: 'canceled', canceledAt: at, updatedAt: at, version: sql`${events.version} + 1` })
    .where(and(eq(events.id, id), inArray(events.status, from)))
    .returning({ id: events.id });
  return rows.length === 1;
}

/** STATE_MACHINES §1: canceling a draft removes it. Nobody was invited, so nobody is told. */
export async function deleteDraft(tx: Tx, id: string): Promise<void> {
  await tx.delete(events).where(and(eq(events.id, id), eq(events.status, 'draft')));
}

// ---- Reads ----

export async function findVenue(db: Q, eventId: string): Promise<string | null> {
  const [row] = await db.select({ detail: eventVenues.detail }).from(eventVenues).where(eq(eventVenues.eventId, eventId));
  return row?.detail ?? null;
}

export async function findCapacity(db: Q, eventId: string) {
  const [row] = await db.select().from(eventCapacity).where(eq(eventCapacity.eventId, eventId));
  return row ?? null;
}

/** EVT-012: the host's chosen profile name, never their login email. */
export async function findHostName(db: Q, ownerId: string | null): Promise<string | null> {
  if (!ownerId) return null;
  const [row] = await db.select({ name: profiles.displayName }).from(profiles).where(eq(profiles.userId, ownerId));
  return row?.name ?? null;
}

/** EVT-015: the host's own events, newest first, with response counts. */
export async function listOwnedEvents(db: Q, ownerId: string) {
  return db
    .select({
      slug: events.slug,
      title: events.title,
      status: events.status,
      visibility: events.visibility,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      timeZone: events.timeZone,
      going: sql<number>`count(${participations.id}) filter (where ${participations.intent} = 'going' and ${participations.allocation} = 'confirmed')::int`,
      seats: sql<number>`coalesce(sum(${participations.partySize}) filter (where ${participations.allocation} = 'confirmed'), 0)::int`,
      maybe: sql<number>`count(${participations.id}) filter (where ${participations.intent} = 'maybe' and ${participations.moderation} <> 'removed')::int`,
    })
    .from(events)
    .leftJoin(participations, eq(participations.eventId, events.id))
    .where(eq(events.ownerId, ownerId))
    .groupBy(events.id)
    .orderBy(desc(events.createdAt));
}

/**
 * The host's guest list: every invitation (host-added or joined by link) with that address's participation, if the
 * address has an identity and answered. Revoked rows are included so the host sees who was removed.
 */
export async function listGuests(db: Q, eventId: string) {
  return db
    .select({
      email: invitations.recipientEmail,
      source: invitations.source,
      invitedAt: invitations.createdAt,
      emailRequestedAt: invitations.emailRequestedAt,
      emailedAt: invitations.emailedAt,
      revokedAt: invitations.revokedAt,
      name: profiles.displayName,
      intent: participations.intent,
      allocation: participations.allocation,
      moderation: participations.moderation,
      partySize: participations.partySize,
      respondedAt: participations.updatedAt,
    })
    .from(invitations)
    .leftJoin(authUsers, eq(authUsers.email, invitations.recipientEmail))
    .leftJoin(profiles, eq(profiles.userId, authUsers.id))
    .leftJoin(participations, and(eq(participations.eventId, eventId), eq(participations.userId, authUsers.id)))
    .where(eq(invitations.eventId, eventId))
    .orderBy(asc(invitations.createdAt), asc(invitations.recipientEmail));
}

export async function findInvitation(db: Q, eventId: string, email: string) {
  const [row] = await db
    .select()
    .from(invitations)
    .where(and(eq(invitations.eventId, eventId), eq(invitations.recipientEmail, normalizeEmail(email))));
  return row ?? null;
}

export async function findInvitationById(db: Q, id: string) {
  const [row] = await db.select().from(invitations).where(eq(invitations.id, id));
  return row ?? null;
}

/**
 * INV-003: a host-added invitation, or the same row un-revoked. Returns the id and whether an email should be queued:
 * never for an address that was already emailed and is still active (resending is INV-007).
 */
export async function addHostInvitation(tx: Tx, eventId: string, email: string, at: Date) {
  const recipientEmail = normalizeEmail(email);
  const [before] = await tx
    .select()
    .from(invitations)
    .where(and(eq(invitations.eventId, eventId), eq(invitations.recipientEmail, recipientEmail)))
    .for('update');
  if (before && !before.revokedAt && before.emailRequestedAt) return { id: before.id, queue: false };
  const [row] = await tx
    .insert(invitations)
    .values({ eventId, recipientEmail, source: 'host', emailRequestedAt: at, createdAt: at })
    .onConflictDoUpdate({
      target: [invitations.eventId, invitations.recipientEmail],
      set: { revokedAt: null, emailRequestedAt: at, emailedAt: null },
    })
    .returning({ id: invitations.id });
  return { id: row!.id, queue: true };
}

/** A person joining an unlisted or public event by its link. A revoked row (removed by the host) is left alone. */
export async function addLinkInvitation(tx: Tx, eventId: string, email: string, at: Date): Promise<void> {
  await tx
    .insert(invitations)
    .values({ eventId, recipientEmail: normalizeEmail(email), source: 'link', createdAt: at })
    .onConflictDoNothing();
}

/**
 * queued -> sent (domain deliveryMachine): only an invitation that was requested, is not revoked and has not already
 * been handed to the transport records a send. There is no state column, so the guard reads the three timestamps the
 * phase is derived from; a withdrawal between send and this write must not stamp a revoked invitation as sent.
 */
export async function markInvitationEmailed(db: Q, id: string, at: Date): Promise<void> {
  await db
    .update(invitations)
    .set({ emailedAt: at })
    .where(
      and(
        eq(invitations.id, id),
        isNotNull(invitations.emailRequestedAt),
        isNull(invitations.emailedAt),
        isNull(invitations.revokedAt),
      ),
    );
}

/** Who to tell when an event is canceled: active invitations whose identity answered Going or Maybe. */
export async function listInvitationsToNotify(tx: Tx, eventId: string) {
  return tx
    .select({ id: invitations.id })
    .from(invitations)
    .innerJoin(authUsers, eq(authUsers.email, invitations.recipientEmail))
    .innerJoin(participations, and(eq(participations.eventId, eventId), eq(participations.userId, authUsers.id)))
    .where(
      and(eq(invitations.eventId, eventId), isNull(invitations.revokedAt), sql`${participations.intent} in ('going', 'maybe')`),
    );
}

/** The participation, locked, for the address's identity, if it has one. */
export async function lockParticipationByEmail(tx: Tx, eventId: string, email: string) {
  const [row] = await tx
    .select({ p: participations })
    .from(participations)
    .innerJoin(authUsers, eq(authUsers.id, participations.userId))
    .where(and(eq(participations.eventId, eventId), eq(authUsers.email, normalizeEmail(email))))
    .for('update', { of: participations });
  return row?.p ?? null;
}

export async function markRemoved(tx: Tx, participationId: string, at: Date): Promise<void> {
  await tx
    .update(participations)
    .set({
      moderation: 'removed',
      allocation: sql`case when ${participations.allocation} in ('held', 'confirmed') then 'released' else ${participations.allocation} end`,
      revision: sql`${participations.revision} + 1`,
      updatedAt: at,
    })
    .where(eq(participations.id, participationId));
}

/** An owner's events that still matter: drafts and published ones. */
const liveOwnedBy = (ownerId: string) => and(eq(events.ownerId, ownerId), sql`${events.status} in ('draft', 'published')`);

/** A departing owner's live events, locked for the deletion transaction. */
export async function lockLiveOwnedEvents(tx: Tx, ownerId: string): Promise<EventRow[]> {
  return tx.select().from(events).where(liveOwnedBy(ownerId)).for('update');
}

export async function countLiveOwnedEvents(db: Q, ownerId: string): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(events)
    .where(liveOwnedBy(ownerId));
  return row!.n;
}
