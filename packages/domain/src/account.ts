import {
  addConfirmedSeats,
  blockedBetween,
  deleteBlock,
  findDeletion,
  findDisplayPreferences,
  findEventBySlug,
  findExport,
  findProfile,
  findUser,
  hasActiveInvitation,
  insertBlock,
  insertOrFindQueuedExport,
  invitationsForIdentity,
  latestExport,
  listBlocks as listBlockRows,
  lockIdentity,
  listOwnedEvents,
  countLiveOwnedEvents,
  deleteDraft,
  listInvitationsToNotify,
  lockLiveOwnedEvents,
  markCanceled,
  lockFileRows,
  lockOrCreateParticipation,
  listMutedEvents,
  listNotificationPreferences,
  listSeatedParticipations,
  lockCapacity,
  markExportExpired,
  markExportReady,
  narrowGuestSession,
  normalizeEmail,
  finishDeletion,
  openDeletion,
  upsertDisplayPreferences,
} from '@cool-events/db';
import type { Actor } from './actor.ts';
import { EVENT_EMAIL_JOB } from './hosting.ts';
import { deletionMachine, eventMachine, exportMachine } from './machines.ts';
import { authorize, ForbiddenError, requireAccount } from './policy.ts';
import type { SystemDeps } from './system.ts';

export const EXPORT_JOB = 'account-export';
export const ACCOUNT_DELETE_JOB = 'account-delete';
/** How long a finished export stays downloadable. */
export const EXPORT_TTL_MS = 24 * 3_600_000;
/** Longer than every retry of one export job (expireInSeconds 300 x 4 attempts, with backoff). */
export const EXPORT_STALE_MS = 3_600_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// The same keys the avatar module writes (avatar.ts); deletion has to reach both.
const avatarKeys = (id: string) => [`avatars/${id}/original`, `avatars/${id}/avatar.webp`];
const exportKey = (id: string) => `exports/${id}/export.json`;
// ponytail: shape check only. The address is a block key, not a mailbox anything is sent to.
const EMAIL = /^[^\s@]+@[^\s@]+$/;

// ---- Blocks (AUTH-007) ----

export type BlockResult = { status: 'blocked' | 'invalid' | 'self' };

/** Blocks an address. Nothing is sent to the other person and no reason is stored or shown. */
export async function blockAddress(deps: SystemDeps, actor: Actor, raw: string): Promise<BlockResult> {
  const { userId, email } = requireAccount(actor, deps.mode);
  const target = normalizeEmail(raw);
  if (!EMAIL.test(target) || target.length > 254) return { status: 'invalid' };
  if (target === normalizeEmail(email)) return { status: 'self' };
  await insertBlock(deps.db, userId, target, deps.now());
  return { status: 'blocked' };
}

export async function unblockAddress(deps: SystemDeps, actor: Actor, raw: string): Promise<{ removed: boolean }> {
  const { userId } = requireAccount(actor, deps.mode);
  return { removed: await deleteBlock(deps.db, userId, normalizeEmail(raw)) };
}

export async function listBlocks(deps: SystemDeps, actor: Actor) {
  return listBlockRows(deps.db, requireAccount(actor, deps.mode).userId);
}

/**
 * ADR-030: the one check every new contact path calls (invitations, messages, discovery) before it lets one address
 * reach another. Symmetric. Paths that predate it: none, since P1 has no person-to-person contact yet.
 */
export async function mayContact(deps: Pick<SystemDeps, 'db'>, fromEmail: string, toEmail: string): Promise<boolean> {
  return !(await blockedBetween(deps.db, normalizeEmail(fromEmail), normalizeEmail(toEmail)));
}

// ---- Display (AUTH-010) ----

export const DISPLAY_OPTIONS = {
  theme: ['system', 'light', 'dark'],
  motion: ['system', 'reduce', 'allow'],
  contrast: ['system', 'standard', 'more'],
} as const;
export type Display = { [K in keyof typeof DISPLAY_OPTIONS]: (typeof DISPLAY_OPTIONS)[K][number] };
export const DEFAULT_DISPLAY: Display = { theme: 'system', motion: 'system', contrast: 'system' };
// Field by field, so nothing else on the row or the request rides along.
const pickDisplay = (d: { theme: string; motion: string; contrast: string }) =>
  ({ theme: d.theme, motion: d.motion, contrast: d.contrast }) as Display;

/** Anyone without an account follows the operating system: nothing is stored for a guest or a visitor. */
export async function displayFor(deps: SystemDeps, actor: Actor): Promise<Display> {
  if (actor.kind !== 'account') return DEFAULT_DISPLAY;
  const row = await findDisplayPreferences(deps.db, actor.userId);
  return row ? pickDisplay(row) : DEFAULT_DISPLAY;
}

export async function saveDisplay(deps: SystemDeps, actor: Actor, d: Display): Promise<Display> {
  const { userId } = requireAccount(actor, deps.mode);
  for (const k of Object.keys(DISPLAY_OPTIONS) as (keyof Display)[])
    if (!(DISPLAY_OPTIONS[k] as readonly string[]).includes(d[k])) throw new TypeError(`Unknown ${k} preference`);
  return pickDisplay(await upsertDisplayPreferences(deps.db, userId, pickDisplay(d), deps.now()));
}

// ---- Export (AUTH-008) ----

export type ExportStatus =
  { state: 'none' | 'queued' | 'failed' | 'expired' } | { state: 'ready'; id: string; byteSize: number; expiresAt: Date };

/** Queues an export unless one is already queued. The row and its job commit together (ADR-023). */
export async function requestExport(deps: SystemDeps, actor: Actor): Promise<{ id: string }> {
  const { userId } = requireAccount(actor, deps.mode);
  return deps.transaction(async (tx, enqueue) => {
    const now = deps.now();
    const found = await insertOrFindQueuedExport(tx, userId, now);
    // ponytail: one queued export per person is the only budget; add a daily cap if exports become expensive.
    // A queued row older than every retry could take was given up on by the worker: queue it again (idempotent).
    if (found.created || now.getTime() - found.queuedAt.getTime() > EXPORT_STALE_MS)
      await enqueue(EXPORT_JOB, { exportId: found.id });
    return { id: found.id };
  });
}

export async function exportStatus(deps: SystemDeps, actor: Actor): Promise<ExportStatus> {
  const row = await latestExport(deps.db, requireAccount(actor, deps.mode).userId);
  if (!row) return { state: 'none' };
  // The column is text: a declared non-ready state is reported as itself, and anything else reads as failed.
  if (row.state === 'queued' || row.state === 'expired' || row.state === 'failed') return { state: row.state };
  if (row.state !== 'ready') return { state: 'failed' };
  // A ready row with no payload or no expiry is a failed export, never a download link built from null assertions.
  if (row.byteSize === null || row.expiresAt === null) return { state: 'failed' };
  if (row.expiresAt <= deps.now()) return { state: 'expired' };
  return { state: 'ready', id: row.id, byteSize: row.byteSize, expiresAt: row.expiresAt };
}

/**
 * What the person gets back: their own records, nothing about anyone else. Blocks they made are theirs; blocks others
 * made against them are not. No storage keys, session tokens or internal ids beyond the event links.
 */
export async function exportDocument(deps: SystemDeps, userId: string) {
  const user = await findUser(deps.db, userId);
  if (!user) return null;
  const [profile, prefs, muted, invitations, blocks, display, hosted] = await Promise.all([
    findProfile(deps.db, userId),
    listNotificationPreferences(deps.db, userId),
    listMutedEvents(deps.db, userId, user.email),
    invitationsForIdentity(deps.db, userId, user.email),
    listBlockRows(deps.db, userId),
    findDisplayPreferences(deps.db, userId),
    listOwnedEvents(deps.db, userId),
  ]);
  return {
    format: 'cool-events-export/1',
    generatedAt: deps.now().toISOString(),
    account: { email: user.email, kind: user.kind, createdAt: user.createdAt.toISOString() },
    profile: profile && {
      displayName: profile.displayName,
      bio: profile.bio,
      birthday: profile.birthdayMonth
        ? { month: profile.birthdayMonth, day: profile.birthdayDay, visible: profile.birthdayVisible }
        : null,
      socialLinks: profile.socialLinks,
      // The photo itself is downloadable from the profile page; the export says whether there is one.
      hasPhoto: profile.avatarAssetId !== null,
    },
    notificationPreferences: prefs.map((p) => ({ category: p.category, channel: p.channel, enabled: p.enabled })),
    mutedEvents: muted.map((m) => ({ slug: m.slug, title: m.title })),
    // Active invitations with this person's own answer. Revoked invitations and other guests' answers are not theirs.
    invitations: invitations.map((i) => ({
      slug: i.slug,
      title: i.title,
      startsAt: i.startsAt?.toISOString() ?? null,
      timeZone: i.timeZone,
      response: i.intent ?? 'none',
    })),
    // Events this person hosts, without their guests: a guest list is about other people (ADR-031).
    hostedEvents: hosted.map((e) => ({
      slug: e.slug,
      title: e.title,
      status: e.status,
      startsAt: e.startsAt?.toISOString() ?? null,
      timeZone: e.timeZone,
    })),
    blocks: blocks.map((b) => ({ email: b.email, createdAt: b.createdAt.toISOString() })),
    display: display ? pickDisplay(display) : DEFAULT_DISPLAY,
    // Nothing exists yet; named so the format already has the place (PAY, TKT).
    payments: [],
  };
}

/** Worker handler, at least once. A retry rewrites the same key; a person deleted meanwhile leaves no file behind. */
export async function processExport(deps: SystemDeps, actor: Actor, exportId: string): Promise<'ready' | 'skipped'> {
  authorize(actor, 'system.processAccountData', deps.mode);
  const job = await findExport(deps.db, exportId);
  if (!job || job.state !== 'queued') return 'skipped';
  const doc = await exportDocument(deps, job.userId);
  if (!doc) return 'skipped';
  const bytes = new TextEncoder().encode(JSON.stringify(doc, null, 2));
  await deps.storage.put(exportKey(exportId), bytes);
  const now = deps.now();
  const marked = await markExportReady(
    deps.db,
    exportId,
    bytes.byteLength,
    now,
    new Date(now.getTime() + EXPORT_TTL_MS),
    exportMachine.writesFrom('accept'),
  );
  if (marked) return 'ready';
  // Another run of this job may have marked the same key ready: its file is the one now served, so it stays.
  if ((await findExport(deps.db, exportId))?.state !== 'ready') await deps.storage.remove(exportKey(exportId));
  return 'skipped';
}

/** The export file for its owner only, before it expires. Anyone else, or an unknown id, gets null (a 404). */
export async function readExport(deps: SystemDeps, actor: Actor, exportId: string): Promise<Uint8Array | null> {
  if (actor.kind !== 'account' || !UUID.test(exportId)) return null;
  const row = await findExport(deps.db, exportId);
  if (!row || row.userId !== actor.userId || row.state !== 'ready') return null;
  if (row.expiresAt === null || row.expiresAt <= deps.now()) {
    // ponytail: expired files are removed when next read or at deletion; add a sweep job if storage use matters.
    await markExportExpired(deps.db, exportId, exportMachine.writesFrom('expire'));
    await deps.storage.remove(exportKey(exportId));
    return null;
  }
  return deps.storage.get(exportKey(exportId));
}

// ---- Deletion (AUTH-008) ----

/**
 * What the confirmation page must explain before the person confirms. Hosting, organizations and payments arrive in
 * later phases; until then there is never anything to transfer or retain, and the page says so plainly.
 */
export async function deletionImpact(deps: SystemDeps, actor: Actor) {
  const { userId } = requireAccount(actor, deps.mode);
  // ponytail: no ownership transfer yet (EVT-011); a departing host's events are canceled instead, and the page says so.
  return { hostedEvents: await countLiveOwnedEvents(deps.db, userId), retainedFinancialRecords: 0 };
}

export type DeletionResult = { status: 'scheduled' | 'mismatch' };

/**
 * The person types their address to confirm. Every session ends in the same transaction that opens the request, so
 * the success response means nobody is signed in as them any more; the worker then removes the data.
 */
export async function requestDeletion(deps: SystemDeps, actor: Actor, typedEmail: string): Promise<DeletionResult> {
  const { userId, email } = requireAccount(actor, deps.mode);
  if (normalizeEmail(typedEmail) !== normalizeEmail(email)) return { status: 'mismatch' };
  await deps.transaction(async (tx, enqueue) => {
    const deletionId = await openDeletion(tx, userId, deps.now());
    await enqueue(ACCOUNT_DELETE_JOB, { deletionId });
  });
  return { status: 'scheduled' };
}

/**
 * Worker handler, at least once. One transaction gives back every confirmed seat, removes the person's files and
 * deletes the identity, so capacity never leaks and a failed file removal rolls back and is retried.
 */
export async function processDeletion(deps: SystemDeps, actor: Actor, deletionId: string): Promise<'completed' | 'skipped'> {
  authorize(actor, 'system.processAccountData', deps.mode);
  const row = await findDeletion(deps.db, deletionId);
  if (!row || row.state !== 'processing') return 'skipped';
  await deps.transaction(async (tx, enqueue) => {
    // Lock order: identity (an RSVP in flight holds it shared, so its seat is visible below), events, capacity (inside
    // the seat loop), participation, as every other writer.
    await lockIdentity(tx, row.userId, 'update');
    for (const event of await lockLiveOwnedEvents(tx, row.userId)) {
      if (event.status === 'draft') await deleteDraft(tx, event.id);
      else if (await markCanceled(tx, event.id, deps.now(), eventMachine.writesFrom('cancel')))
        for (const { id } of await listInvitationsToNotify(tx, event.id))
          await enqueue(EVENT_EMAIL_JOB, { invitationId: id, kind: 'canceled' });
    }
    for (const seat of await listSeatedParticipations(tx, row.userId)) {
      await lockCapacity(tx, seat.eventId);
      // Re-read under the lock order (capacity, then participation): the unlocked list only says where to look.
      const p = await lockOrCreateParticipation(tx, seat.eventId, row.userId);
      if (p.allocation === 'confirmed') await addConfirmedSeats(tx, seat.eventId, -p.partySize);
    }
    // Files go before the commit, with the rows locked: a removal that fails rolls everything back for the retry, and an
    // export worker that wrote a file meanwhile finds its row gone when marking it ready and removes the file itself.
    // ponytail: storage calls inside the transaction hold its locks a little longer; fine at one person's few files.
    const files = await lockFileRows(tx, row.userId);
    for (const id of files.media) for (const key of avatarKeys(id)) await deps.storage.remove(key);
    for (const id of files.exports) await deps.storage.remove(exportKey(id));
    await finishDeletion(tx, deletionId, row.userId, deps.now(), deletionMachine.writesFrom('complete'));
  });
  return 'completed';
}

// ---- Recovery (AUTH-009) ----

/** After a fresh code for the address: the events that address is invited to. */
export async function recoverableInvitations(deps: SystemDeps, actor: Actor) {
  authorize(actor, 'account.recover', deps.mode);
  if (actor.kind !== 'account' && actor.kind !== 'guest') throw new ForbiddenError('account.recover');
  return (await invitationsForIdentity(deps.db, actor.userId, actor.email)).map((i) => ({
    slug: i.slug,
    title: i.title,
    startsAt: i.startsAt,
    timeZone: i.timeZone,
  }));
}

/**
 * Binds the verified, still unscoped guest session to the chosen event, only when that address holds an active
 * invitation to it. A link alone proves nothing: the slug is checked against the address the code was sent to.
 */
export async function openRecoveredInvitation(
  deps: SystemDeps,
  actor: Actor,
  sessionId: string,
  slug: string,
): Promise<{ slug: string }> {
  authorize(actor, 'account.recover', deps.mode);
  if (actor.kind !== 'account' && actor.kind !== 'guest') throw new ForbiddenError('account.recover');
  const event = await findEventBySlug(deps.db, slug);
  if (!event || !(await hasActiveInvitation(deps.db, event.id, actor.email))) throw new ForbiddenError('account.recover');
  // An account session is not event-scoped and needs no narrowing.
  if (actor.kind === 'guest' && !(await narrowGuestSession(deps.db, sessionId, actor.userId, event.id)))
    throw new ForbiddenError('account.recover');
  return { slug: event.slug };
}
