import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.ts';
import { authSessions, eventMutes, events, invitations, notificationPreferences, profiles } from './schema.ts';

type Q = Db | Tx;
export type ProfileRow = typeof profiles.$inferSelect;
// The avatar is not profile input: only the avatar worker and "remove photo" set it, so a profile save never can.
export type ProfileInput = Omit<ProfileRow, 'userId' | 'updatedAt' | 'avatarAssetId'>;

// ---- Sessions (AUTH-004). Every query names the owner, so a session id alone never reaches another person's row. ----

export async function listUserSessions(db: Q, userId: string) {
  return db
    .select({
      id: authSessions.id,
      createdAt: authSessions.createdAt,
      updatedAt: authSessions.updatedAt,
      userAgent: authSessions.userAgent,
      scope: authSessions.scope,
      eventTitle: events.title,
    })
    .from(authSessions)
    .leftJoin(events, eq(events.id, authSessions.eventId))
    .where(eq(authSessions.userId, userId))
    .orderBy(desc(authSessions.updatedAt), desc(authSessions.id));
}

/** Deletes one of the owner's sessions. Returns false when no such session belongs to this owner. */
export async function deleteUserSession(db: Q, userId: string, sessionId: string): Promise<boolean> {
  const rows = await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, userId), eq(authSessions.id, sessionId)))
    .returning({ id: authSessions.id });
  return rows.length > 0;
}

/** Deletes every session of the owner except `keepId`. Returns how many were deleted. */
export async function deleteOtherUserSessions(db: Q, userId: string, keepId: string): Promise<number> {
  const rows = await db
    .delete(authSessions)
    .where(and(eq(authSessions.userId, userId), ne(authSessions.id, keepId)))
    .returning({ id: authSessions.id });
  return rows.length;
}

export async function deleteSession(db: Q, sessionId: string): Promise<void> {
  await db.delete(authSessions).where(eq(authSessions.id, sessionId));
}

// ---- Profiles (AUTH-005). ----

export async function findProfile(db: Q, userId: string): Promise<ProfileRow | null> {
  const [row] = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return row ?? null;
}

export async function upsertProfile(db: Q, userId: string, p: ProfileInput, at: Date): Promise<ProfileRow> {
  const values = { ...p, updatedAt: at };
  const [row] = await db
    .insert(profiles)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: profiles.userId, set: values })
    .returning();
  return row!;
}

// ---- Notification preferences and mutes (AUTH-006). ----

export async function listNotificationPreferences(db: Q, userId: string) {
  return db
    .select({
      category: notificationPreferences.category,
      channel: notificationPreferences.channel,
      enabled: notificationPreferences.enabled,
    })
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
}

export async function setNotificationPreferences(
  db: Q,
  userId: string,
  prefs: { category: string; channel: string; enabled: boolean }[],
  at: Date,
): Promise<void> {
  if (prefs.length === 0) return;
  await db
    .insert(notificationPreferences)
    .values(prefs.map((p) => ({ userId, ...p, updatedAt: at })))
    .onConflictDoUpdate({
      target: [notificationPreferences.userId, notificationPreferences.category, notificationPreferences.channel],
      set: { enabled: sql`excluded.enabled`, updatedAt: at },
    });
}

export async function setEventMute(db: Q, userId: string, eventId: string, muted: boolean): Promise<void> {
  if (muted) await db.insert(eventMutes).values({ userId, eventId }).onConflictDoNothing();
  else await db.delete(eventMutes).where(and(eq(eventMutes.userId, userId), eq(eventMutes.eventId, eventId)));
}

export async function isEventMuted(db: Q, userId: string, eventId: string): Promise<boolean> {
  const [row] = await db
    .select({ e: eventMutes.eventId })
    .from(eventMutes)
    .where(and(eq(eventMutes.userId, userId), eq(eventMutes.eventId, eventId)))
    .limit(1);
  return row !== undefined;
}

/** The owner's muted events they are still invited to: an event they lost access to does not show its title here. */
export async function listMutedEvents(db: Q, userId: string, email: string) {
  return db
    .select({ eventId: events.id, slug: events.slug, title: events.title })
    .from(eventMutes)
    .innerJoin(events, eq(events.id, eventMutes.eventId))
    .innerJoin(
      invitations,
      and(eq(invitations.eventId, events.id), eq(invitations.recipientEmail, email), isNull(invitations.revokedAt)),
    )
    .where(eq(eventMutes.userId, userId))
    .orderBy(events.title, events.id);
}
