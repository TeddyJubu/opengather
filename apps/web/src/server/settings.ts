import 'server-only';
import { readCappedBody, sameOrigin } from '@opengather/adapters';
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
  type ExportStatus,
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
} from '@opengather/domain';
import { currentSession } from './auth';
import { runtime } from './runtime';

// Every call re-reads the session and goes through the domain's own authorization: these are the entry points.
export {
  ForbiddenError,
  type Preferences,
  type ProfileErrors,
  type ProfileField,
  type ProfileForm,
  type PublicProfile,
  type SaveProfileResult,
  type AvatarStatus,
  type Display,
  type ExportStatus,
  DISPLAY_OPTIONS,
};
/** The profile limits and link hosts, passed to the editor as props (the browser never imports the domain). */
export const profileRules = { limits: LIMITS, hosts: [...SOCIAL_HOSTS], avatarMaxBytes: AVATAR_LIMITS.maxBytes };
export type ProfileRules = typeof profileRules;

export const mySessions = async () => {
  const { actor, sessionId } = await currentSession();
  return listSessions(runtime().deps, actor, sessionId);
};
export const endSession = async (id: string) => revokeSession(runtime().deps, (await currentSession()).actor, id);
export async function endOtherSessions() {
  const { actor, sessionId } = await currentSession();
  if (!sessionId) throw new ForbiddenError('account.settings');
  return revokeOtherSessions(runtime().deps, actor, sessionId);
}
export const myProfile = async () => loadProfile(runtime().deps, (await currentSession()).actor);
export const updateProfile = async (form: ProfileForm) => saveProfile(runtime().deps, (await currentSession()).actor, form);
export const myNotificationSettings = async () => loadNotificationSettings(runtime().deps, (await currentSession()).actor);
export const updateNotificationPreferences = async (prefs: Preferences) =>
  saveNotificationPreferences(runtime().deps, (await currentSession()).actor, prefs);
export const setMute = async (slug: string, muted: boolean) =>
  muteEvent(runtime().deps, (await currentSession()).actor, slug, muted);

// ---- Blocks, data, display, recovery (AUTH-007..010). ----

export const myBlocks = async () => listBlocks(runtime().deps, (await currentSession()).actor);
export const addBlock = async (email: string) => blockAddress(runtime().deps, (await currentSession()).actor, email);
export const removeBlock = async (email: string) => unblockAddress(runtime().deps, (await currentSession()).actor, email);
/** Never throws for a visitor: anonymous and guest viewers simply follow the operating system. */
export const myDisplay = async () => displayFor(runtime().deps, (await currentSession()).actor);
export const updateDisplay = async (d: Display) => saveDisplay(runtime().deps, (await currentSession()).actor, d);
export const myExportStatus = async () => exportStatus(runtime().deps, (await currentSession()).actor);
export const startExport = async () => requestExport(runtime().deps, (await currentSession()).actor);
export const myDeletionImpact = async () => deletionImpact(runtime().deps, (await currentSession()).actor);
export const deleteMyAccount = async (typed: string) => requestDeletion(runtime().deps, (await currentSession()).actor, typed);
export const myRecoverableInvitations = async () => recoverableInvitations(runtime().deps, (await currentSession()).actor);
export async function openRecovered(slug: string) {
  const { actor, sessionId } = await currentSession();
  if (!sessionId) throw new ForbiddenError('account.recover');
  return openRecoveredInvitation(runtime().deps, actor, sessionId, slug);
}

/** GET /api/v1/me/export/:id: the owner's export file, downloaded, never cached. Anything else is a 404. */
export async function exportDownloadResponse(id: string): Promise<Response> {
  const bytes = await readExport(runtime().deps, (await currentSession()).actor, id);
  if (!bytes) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Disposition': 'attachment; filename="opengather-export.json"',
    },
  });
}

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
  const rt = runtime();
  if (!sameOrigin(req, rt.config.publicUrl)) return unread({ status: 'denied' }, 403);
  try {
    // Who is asking comes first: an anonymous caller (who can forge Origin outside a browser) never makes the server
    // buffer a body.
    const { actor } = await currentSession();
    if (actor.kind !== 'account') return unread({ status: 'denied' }, 403);
    const body = await readCappedBody(req, AVATAR_LIMITS.maxBytes);
    if (body === 'too_large') return unread({ status: 'too_large' }, 413);
    const r = await uploadAvatar(rt.deps, actor, body);
    return noStore(r, AVATAR_STATUS[r.status]);
  } catch (err) {
    if (err instanceof ForbiddenError) return noStore({ status: 'denied' }, 403);
    console.error('[avatar] upload failed', err instanceof Error ? err.name : 'unknown', (err as { code?: unknown }).code ?? '');
    return noStore({ status: 'error' }, 500);
  }
}

/** DELETE /api/v1/me/avatar */
export async function avatarRemoveResponse(req: Request): Promise<Response> {
  const rt = runtime();
  if (!sameOrigin(req, rt.config.publicUrl)) return noStore({ status: 'denied' }, 403);
  try {
    const r = await removeAvatar(rt.deps, (await currentSession()).actor);
    return noStore({ status: 'removed', ...r }, 200);
  } catch (err) {
    if (err instanceof ForbiddenError) return noStore({ status: 'denied' }, 403);
    console.error('[avatar] removal failed', err instanceof Error ? err.name : 'unknown', (err as { code?: unknown }).code ?? '');
    return noStore({ status: 'error' }, 500);
  }
}

/**
 * GET /api/v1/me/avatar/:id: the re-encoded image, for its owner only. Anything else is a 404, so an id reveals nothing.
 * Never stored by a browser or proxy. Its sandboxing CSP is set in next.config.ts (which replaces a route's own header).
 */
export async function avatarImageResponse(assetId: string): Promise<Response> {
  // readAvatar refuses anything that is not a UUID, so a malformed id is a 404, never a database error.
  const bytes = await readAvatar(runtime().deps, (await currentSession()).actor, assetId);
  if (!bytes) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  // A copy into a fresh ArrayBuffer-backed array, which is what Response accepts; avatars are ~10 KB.
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Disposition': 'inline; filename="avatar.webp"',
    },
  });
}

const noStore = (body: object, status: number) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
/**
 * A refusal sent before the request body was read (or after reading stopped part-way). The unread bytes make the
 * connection unusable, so the server closes it; saying so lets the client open a fresh one instead of reusing it.
 */
const unread = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', Connection: 'close' } });
