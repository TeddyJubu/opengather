import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Q, Tx } from './client.ts';
import {
  accountDeletions,
  authSessions,
  authUsers,
  blocks,
  displayPreferences,
  exportJobs,
  mediaAssets,
  participations,
} from './schema.ts';

type DisplayRow = typeof displayPreferences.$inferSelect;
type ExportRow = typeof exportJobs.$inferSelect;

// ---- Blocks (AUTH-007). Keyed by the blocked address; callers pass it already lowercased. ----

export async function insertBlock(db: Q, userId: string, email: string, at: Date): Promise<void> {
  await db.insert(blocks).values({ blockerUserId: userId, blockedEmail: email, createdAt: at }).onConflictDoNothing();
}

export async function deleteBlock(db: Q, userId: string, email: string): Promise<boolean> {
  const rows = await db
    .delete(blocks)
    .where(and(eq(blocks.blockerUserId, userId), eq(blocks.blockedEmail, email)))
    .returning({ email: blocks.blockedEmail });
  return rows.length > 0;
}

export async function listBlocks(db: Q, userId: string) {
  return db
    .select({ email: blocks.blockedEmail, createdAt: blocks.createdAt })
    .from(blocks)
    .where(eq(blocks.blockerUserId, userId))
    .orderBy(blocks.blockedEmail);
}

/** True when either address has blocked the other. Symmetric, so neither side learns who blocked whom. */
export async function blockedBetween(db: Q, emailA: string, emailB: string): Promise<boolean> {
  const [row] = await db
    .select({ one: sql`1` })
    .from(blocks)
    .innerJoin(authUsers, eq(authUsers.id, blocks.blockerUserId))
    .where(
      or(
        and(eq(authUsers.email, emailA), eq(blocks.blockedEmail, emailB)),
        and(eq(authUsers.email, emailB), eq(blocks.blockedEmail, emailA)),
      ),
    )
    .limit(1);
  return row !== undefined;
}

// ---- Display preferences (AUTH-010). ----

export async function findDisplayPreferences(db: Q, userId: string): Promise<DisplayRow | null> {
  const [row] = await db.select().from(displayPreferences).where(eq(displayPreferences.userId, userId)).limit(1);
  return row ?? null;
}

export async function upsertDisplayPreferences(
  db: Q,
  userId: string,
  p: Pick<DisplayRow, 'theme' | 'motion' | 'contrast'>,
  at: Date,
): Promise<DisplayRow> {
  const values = { ...p, updatedAt: at };
  const [row] = await db
    .insert(displayPreferences)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: displayPreferences.userId, set: values })
    .returning();
  return row!;
}

// ---- Exports (AUTH-008). ----

/** Inserts a queued export unless one is already queued (the partial unique index), and returns the queued one. */
export async function insertOrFindQueuedExport(
  tx: Tx,
  userId: string,
  at: Date,
): Promise<{ id: string; created: true } | { id: string; created: false; queuedAt: Date }> {
  // The conflicting row can finish between the insert and the read; the next insert then succeeds.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [made] = await tx
      .insert(exportJobs)
      .values({ userId, createdAt: at })
      .onConflictDoNothing()
      .returning({ id: exportJobs.id });
    if (made) return { id: made.id, created: true };
    const [open] = await tx
      .select({ id: exportJobs.id, createdAt: exportJobs.createdAt })
      .from(exportJobs)
      .where(and(eq(exportJobs.userId, userId), eq(exportJobs.state, 'queued')))
      .limit(1);
    if (open) return { id: open.id, created: false, queuedAt: open.createdAt };
  }
  throw new Error('Could not open or find a queued export');
}

export async function latestExport(db: Q, userId: string): Promise<ExportRow | null> {
  const [row] = await db
    .select()
    .from(exportJobs)
    .where(eq(exportJobs.userId, userId))
    .orderBy(desc(exportJobs.createdAt), desc(exportJobs.id))
    .limit(1);
  return row ?? null;
}

export async function findExport(db: Q, id: string): Promise<ExportRow | null> {
  const [row] = await db.select().from(exportJobs).where(eq(exportJobs.id, id)).limit(1);
  return row ?? null;
}

/** Marks a queued export ready. False when it is gone (its owner was deleted meanwhile) or already finished. */
export async function markExportReady(
  db: Q,
  id: string,
  byteSize: number,
  readyAt: Date,
  expiresAt: Date,
  from: readonly string[],
): Promise<boolean> {
  const rows = await db
    .update(exportJobs)
    .set({ state: 'ready', byteSize, readyAt, expiresAt })
    .where(and(eq(exportJobs.id, id), inArray(exportJobs.state, from)))
    .returning({ id: exportJobs.id });
  return rows.length > 0;
}

export async function markExportExpired(db: Q, id: string, from: readonly string[]): Promise<void> {
  await db
    .update(exportJobs)
    .set({ state: 'expired' })
    .where(and(eq(exportJobs.id, id), inArray(exportJobs.state, from)));
}

// ---- Deletion (AUTH-008). ----

export async function findUser(db: Q, userId: string) {
  const [row] = await db
    .select({ email: authUsers.email, kind: authUsers.kind, createdAt: authUsers.createdAt })
    .from(authUsers)
    .where(eq(authUsers.id, userId))
    .limit(1);
  return row ?? null;
}

/** Seats this identity holds, by event id order (the capacity lock order for a multi-event writer). */
export async function listSeatedParticipations(tx: Tx, userId: string) {
  return tx
    .select({ eventId: participations.eventId, partySize: participations.partySize })
    .from(participations)
    .where(and(eq(participations.userId, userId), eq(participations.allocation, 'confirmed')))
    .orderBy(asc(participations.eventId));
}

/** Opens the deletion request and ends every session of the person, in the caller's transaction. */
export async function openDeletion(tx: Tx, userId: string, at: Date): Promise<string> {
  await tx.delete(authSessions).where(eq(authSessions.userId, userId));
  // As for exports: an open request can complete between the insert and the read.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [made] = await tx
      .insert(accountDeletions)
      .values({ userId, requestedAt: at })
      .onConflictDoNothing()
      .returning({ id: accountDeletions.id });
    if (made) return made.id;
    const [open] = await tx
      .select({ id: accountDeletions.id })
      .from(accountDeletions)
      .where(and(eq(accountDeletions.userId, userId), eq(accountDeletions.state, 'processing')))
      .limit(1);
    if (open) return open.id;
  }
  throw new Error('Could not open or find a deletion request');
}

/**
 * Locks the identity row: shared by every writer that gives this person a seat, exclusive for their deletion. It is
 * the first lock in both, so a deletion waits for an answer in flight and a later answer finds the identity gone.
 */
export async function lockIdentity(tx: Tx, userId: string, mode: 'share' | 'update'): Promise<boolean> {
  const [row] = await tx.select({ id: authUsers.id }).from(authUsers).where(eq(authUsers.id, userId)).for(mode);
  return !!row;
}

export async function findDeletion(db: Q, id: string): Promise<typeof accountDeletions.$inferSelect | null> {
  const [row] = await db.select().from(accountDeletions).where(eq(accountDeletions.id, id)).limit(1);
  return row ?? null;
}

/**
 * Locks this person's export and media rows and returns their ids. A worker that wrote a file meanwhile then finds its
 * row gone when it tries to mark it ready, and removes the file itself; one that marked it first is in this list.
 */
export async function lockFileRows(tx: Tx, userId: string): Promise<{ media: string[]; exports: string[] }> {
  const media = await tx
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(eq(mediaAssets.ownerUserId, userId))
    .for('update');
  const exports = await tx.select({ id: exportJobs.id }).from(exportJobs).where(eq(exportJobs.userId, userId)).for('update');
  return { media: media.map((r) => r.id), exports: exports.map((r) => r.id) };
}

/** Deletes the identity (every owned row cascades) and closes the ledger entry, together. */
export async function finishDeletion(tx: Tx, id: string, userId: string, at: Date, from: readonly string[]): Promise<void> {
  await tx.delete(authUsers).where(eq(authUsers.id, userId));
  await tx
    .update(accountDeletions)
    .set({ state: 'completed', completedAt: at })
    .where(and(eq(accountDeletions.id, id), inArray(accountDeletions.state, from)));
}

// ---- Recovery (AUTH-009). ----

/**
 * Binds an unscoped guest session (a verified address with no event yet) to one event. Only ever narrows: an account
 * session, or a guest session already bound to an event, is left as it is and false is returned.
 */
export async function narrowGuestSession(db: Q, sessionId: string, userId: string, eventId: string): Promise<boolean> {
  const rows = await db
    .update(authSessions)
    .set({ eventId })
    .where(
      and(
        eq(authSessions.id, sessionId),
        eq(authSessions.userId, userId),
        eq(authSessions.scope, 'guest'),
        isNull(authSessions.eventId),
      ),
    )
    .returning({ id: authSessions.id });
  return rows.length > 0;
}
