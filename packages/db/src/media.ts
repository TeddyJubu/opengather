import { and, count, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Q, Tx } from './client.ts';
import { mediaAssets, profiles } from './schema.ts';

type MediaAssetRow = typeof mediaAssets.$inferSelect;

// ---- Avatar media (AUTH-005, ADR-028). Rows are never hard-deleted while their owner exists: state 'deleted'. ----
// Lock order, on every path: the per-person upload lock, then the profile row, then asset rows. One order means no
// two avatar transactions can each hold what the other waits for.

/** Locks the owner's profile row (the second lock in the order above). */
export async function lockProfileRow(tx: Tx, userId: string): Promise<void> {
  await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).for('update');
}

/** Locks the owner's profile row and reads its avatar; undefined when there is no profile. */
async function lockProfileAvatar(tx: Tx, userId: string) {
  const [profile] = await tx
    .select({ current: profiles.avatarAssetId })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .for('update')
    .limit(1);
  return profile;
}

/** Newer by creation time, then by id: the same order `latestAvatarAsset` reports, so ties resolve identically. */
const newer = (a: MediaAssetRow, b: MediaAssetRow) =>
  a.createdAt.getTime() !== b.createdAt.getTime() ? a.createdAt > b.createdAt : a.id > b.id;

/** Serialises one person's uploads, so the hourly budget check and the insert are atomic (as with sign-in codes). */
export async function lockAvatarUploads(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`avatar-upload:${userId}`}, 0))`);
}

export async function countAvatarUploadsSince(db: Q, userId: string, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(mediaAssets)
    .where(and(eq(mediaAssets.ownerUserId, userId), eq(mediaAssets.purpose, 'avatar'), gte(mediaAssets.createdAt, since)));
  return row?.n ?? 0;
}

export async function insertAvatarAsset(
  db: Q,
  a: { id: string; ownerUserId: string; byteSize: number; createdAt: Date },
): Promise<void> {
  await db.insert(mediaAssets).values({ ...a, purpose: 'avatar', state: 'quarantined', updatedAt: a.createdAt });
}

export async function findMediaAsset(db: Q, id: string): Promise<MediaAssetRow | null> {
  const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)).limit(1);
  return row ?? null;
}

export async function lockMediaAsset(tx: Tx, id: string): Promise<MediaAssetRow | null> {
  const [row] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, id)).for('update').limit(1);
  return row ?? null;
}

export async function latestAvatarAsset(db: Q, userId: string): Promise<MediaAssetRow | null> {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.ownerUserId, userId), eq(mediaAssets.purpose, 'avatar')))
    .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
    .limit(1);
  return row ?? null;
}

// Every writer below takes the states its move may start from, supplied by the domain's media machine. The guard is
// the transition: a photo the owner removed can never be marked ready by an upload that finishes afterwards.
export async function markMediaReady(
  tx: Tx,
  id: string,
  v: { width: number; height: number; byteSize: number },
  at: Date,
  from: readonly string[],
): Promise<void> {
  await tx
    .update(mediaAssets)
    .set({ state: 'ready', width: v.width, height: v.height, byteSize: v.byteSize, updatedAt: at })
    .where(and(eq(mediaAssets.id, id), inArray(mediaAssets.state, from)));
}

export async function markMediaRejected(tx: Tx, id: string, errorCode: string, at: Date, from: readonly string[]): Promise<void> {
  await tx
    .update(mediaAssets)
    .set({ state: 'rejected', errorCode, updatedAt: at })
    .where(and(eq(mediaAssets.id, id), inArray(mediaAssets.state, from)));
}

export async function markMediaDeleted(tx: Tx, id: string, at: Date, from: readonly string[]): Promise<void> {
  await tx
    .update(mediaAssets)
    .set({ state: 'deleted', updatedAt: at })
    .where(and(eq(mediaAssets.id, id), inArray(mediaAssets.state, from)));
}

/**
 * Makes a ready asset the owner's avatar unless a newer one already is (an older upload finishing late must not replace
 * a newer photo). The profile row is locked. Returns the asset that lost and should be deleted: the previous avatar, or
 * this one when it lost; null when nothing is superseded (no previous avatar, or no profile).
 */
export async function adoptAvatar(tx: Tx, userId: string, assetId: string): Promise<string | null> {
  const profile = await lockProfileAvatar(tx, userId);
  if (!profile) return assetId;
  if (profile.current) {
    const current = await findMediaAsset(tx, profile.current);
    const candidate = await findMediaAsset(tx, assetId);
    if (current && candidate && newer(current, candidate)) return assetId;
  }
  await tx.update(profiles).set({ avatarAssetId: assetId }).where(eq(profiles.userId, userId));
  return profile.current;
}

/**
 * Cancels the owner's uploads still being processed (marks them deleted, so the worker skips them) and returns their
 * ids, so "remove photo" cannot be undone by an upload that finishes afterwards.
 */
export async function cancelPendingAvatars(tx: Tx, userId: string, at: Date): Promise<string[]> {
  const rows = await tx
    .update(mediaAssets)
    .set({ state: 'deleted', updatedAt: at })
    .where(and(eq(mediaAssets.ownerUserId, userId), eq(mediaAssets.purpose, 'avatar'), eq(mediaAssets.state, 'quarantined')))
    .returning({ id: mediaAssets.id });
  return rows.map((r) => r.id);
}

/** Unsets the owner's avatar and returns the asset that was set, if any. */
export async function clearAvatar(tx: Tx, userId: string): Promise<string | null> {
  const profile = await lockProfileAvatar(tx, userId);
  if (!profile?.current) return null;
  await tx.update(profiles).set({ avatarAssetId: null }).where(eq(profiles.userId, userId));
  return profile.current;
}
