import 'server-only';
import { readCappedBody, sameOrigin } from '@cool-events/adapters';
import {
  AVATAR_LIMITS,
  DISPLAY_OPTIONS,
  blockAddress,
  deletionImpact,
  displayFor,
  exportStatus,
  listBlocks,
  openRecoveredInvitation,
  readExport,
  recoverableInvitations,
  requestDeletion,
  requestExport,
  saveDisplay,
  unblockAddress,
  type Display,
  ForbiddenError,
  LIMITS,
  SOCIAL_HOSTS,
  listSessions,
  loadNotificationSettings,
  loadProfile,
  muteEvent,
  readAvatar,
  removeAvatar,
  uploadAvatar,
  revokeOtherSessions,
  revokeSession,
  saveNotificationPreferences,
  saveProfile,
  type Preferences,
  type ProfileErrors,
  type ProfileField,
  type ProfileForm,
  type PublicProfile,
  type AvatarStatus,
  type SaveProfileResult,
  type UploadAvatarResult,
} from '@cool-events/domain';
import { currentSession } from './auth';
import { logFailure } from './guard';
import { runtime } from './runtime';

// Every call re-reads the session and goes through the domain's own authorization: these are the entry points.
export {
  type Preferences,
  type ProfileErrors,
  type ProfileField,
  type ProfileForm,
  type PublicProfile,
  type SaveProfileResult,
  type AvatarStatus,
  type Display,
  DISPLAY_OPTIONS,
};
/** The profile limits and link hosts, passed to the editor as props (the browser never imports the domain). */
export const profileRules = { limits: LIMITS, hosts: [...SOCIAL_HOSTS], avatarMaxBytes: AVATAR_LIMITS.maxBytes };
export type ProfileRules = typeof profileRules;

const deps = () => runtime().deps;
const actor = async () => (await currentSession()).actor;

export const mySessions = async () => {
  const { actor, sessionId } = await currentSession();
  return listSessions(deps(), actor, sessionId);
};
export const endSession = async (id: string) => revokeSession(deps(), await actor(), id);
export async function endOtherSessions() {
  const { actor, sessionId } = await currentSession();
  if (!sessionId) throw new ForbiddenError('account.settings');
  return revokeOtherSessions(deps(), actor, sessionId);
}
export const myProfile = async () => loadProfile(deps(), await actor());
export const updateProfile = async (form: ProfileForm) => saveProfile(deps(), await actor(), form);
export const myNotificationSettings = async () => loadNotificationSettings(deps(), await actor());
export const updateNotificationPreferences = async (prefs: Preferences) =>
  saveNotificationPreferences(deps(), await actor(), prefs);
export const setMute = async (slug: string, muted: boolean) => muteEvent(deps(), await actor(), slug, muted);

// ---- Blocks, data, display, recovery (AUTH-007..010). ----

export const myBlocks = async () => listBlocks(deps(), await actor());
export const addBlock = async (email: string) => blockAddress(deps(), await actor(), email);
export const removeBlock = async (email: string) => unblockAddress(deps(), await actor(), email);
/** Never throws for a visitor: anonymous and guest viewers simply follow the operating system. */
export const myDisplay = async () => displayFor(deps(), await actor());
export const updateDisplay = async (d: Display) => saveDisplay(deps(), await actor(), d);
export const myExportStatus = async () => exportStatus(deps(), await actor());
export const startExport = async () => requestExport(deps(), await actor());
export const myDeletionImpact = async () => deletionImpact(deps(), await actor());
export const deleteMyAccount = async (typed: string) => requestDeletion(deps(), await actor(), typed);
export const myRecoverableInvitations = async () => recoverableInvitations(deps(), await actor());
export async function openRecovered(slug: string) {
  const { actor, sessionId } = await currentSession();
  if (!sessionId) throw new ForbiddenError('account.recover');
  return openRecoveredInvitation(deps(), actor, sessionId, slug);
}

/** A file for its owner only, never stored by a browser or proxy. Anything else is a 404, so an id reveals nothing. */
function ownerFile(bytes: Uint8Array | null, type: string, disposition: string): Response {
  if (!bytes) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  // A copy into a fresh ArrayBuffer-backed array, which is what Response accepts.
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Disposition': disposition,
    },
  });
}

/** GET /api/v1/me/export/:id: the owner's export file, downloaded. */
export const exportDownloadResponse = async (id: string) =>
  ownerFile(
    await readExport(deps(), await actor(), id),
    'application/json; charset=utf-8',
    'attachment; filename="cool-events-export.json"',
  );

// ---- Avatar (AUTH-005). The upload is a route handler, so the 1 MB server-action body cap stays in place app-wide. ----

const AVATAR_STATUS: Record<UploadAvatarResult['status'], number> = {
  processing: 202,
  unsupported: 415,
  too_large: 413,
  rate_limited: 429,
  no_profile: 409,
};

/** POST /api/v1/me/avatar: the raw image bytes as the body. Same origin only; the session comes from the cookie. */
export async function avatarUploadResponse(req: Request): Promise<Response> {
  if (!sameOrigin(req, runtime().config.publicUrl)) return unread({ status: 'denied' }, 403);
  try {
    // Who is asking comes first: an anonymous caller (who can forge Origin outside a browser) never makes the server
    // buffer a body.
    const who = await actor();
    if (who.kind !== 'account') return unread({ status: 'denied' }, 403);
    const body = await readCappedBody(req, AVATAR_LIMITS.maxBytes);
    if (body === 'too_large') return unread({ status: 'too_large' }, 413);
    const r = await uploadAvatar(deps(), who, body);
    return noStore(r, AVATAR_STATUS[r.status]);
  } catch (err) {
    return avatarFailure('[avatar] upload failed', err);
  }
}

/** DELETE /api/v1/me/avatar */
export async function avatarRemoveResponse(req: Request): Promise<Response> {
  if (!sameOrigin(req, runtime().config.publicUrl)) return noStore({ status: 'denied' }, 403);
  try {
    return noStore({ status: 'removed', ...(await removeAvatar(deps(), await actor())) }, 200);
  } catch (err) {
    return avatarFailure('[avatar] removal failed', err);
  }
}

/**
 * GET /api/v1/me/avatar/:id: the re-encoded image (~10 KB), for its owner only. readAvatar refuses anything that is not
 * a UUID, so a malformed id is a 404, never a database error. Its sandboxing CSP is set in next.config.ts (which
 * replaces a route's own header).
 */
export const avatarImageResponse = async (assetId: string) =>
  ownerFile(await readAvatar(deps(), await actor(), assetId), 'image/webp', 'inline; filename="avatar.webp"');

function avatarFailure(label: string, err: unknown): Response {
  if (err instanceof ForbiddenError) return noStore({ status: 'denied' }, 403);
  logFailure(label, err);
  return noStore({ status: 'error' }, 500);
}

const noStore = (body: object, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
/**
 * A refusal sent before the request body was read (or after reading stopped part-way). The unread bytes make the
 * connection unusable, so the server closes it; saying so lets the client open a fresh one instead of reusing it.
 */
const unread = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', Connection: 'close' } });
