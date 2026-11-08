import { deleteOtherUserSessions, deleteSession, deleteUserSession, listUserSessions } from '@cool-events/db';
import { ANONYMOUS, sessionActor, type Actor } from './actor.ts';
import { requireAccount } from './policy.ts';
import type { SystemDeps } from './system.ts';

type LibrarySession = Parameters<typeof sessionActor>[0] & { session: { id: string; createdAt: Date | string } };

/** AUTH-004: a guest session ends `ttl` seconds after it was created, however active it is. Accounts are exempt. */
export function guestSessionExpired(s: { scope: unknown; createdAt: Date }, now: Date, ttlSeconds: number): boolean {
  if (s.scope !== 'guest') return false;
  const created = s.createdAt.getTime();
  return !Number.isFinite(created) || now.getTime() - created >= ttlSeconds * 1000;
}

/**
 * The actor and session id for a request, from the library session. This is where the guest lifetime is enforced: it
 * is our rule, applied at every server entry point that reads a session, so it does not depend on how the auth library
 * refreshes sessions. A guest session past its lifetime is deleted and the caller is anonymous.
 */
export async function resolveSession(
  deps: SystemDeps,
  s: LibrarySession | null,
): Promise<{ actor: Actor; sessionId: string | null }> {
  const actor = sessionActor(s);
  if (!s || actor.kind === 'anonymous') return { actor, sessionId: null };
  const createdAt = new Date(s.session.createdAt);
  if (guestSessionExpired({ scope: s.session.scope, createdAt }, deps.now(), deps.authLimits.guestSessionTtlSeconds)) {
    await deleteSession(deps.db, s.session.id);
    return { actor: ANONYMOUS, sessionId: null };
  }
  return { actor, sessionId: s.session.id };
}

// First match wins: Edge and Chrome user agents also name Chrome and Safari.
const BROWSERS: [RegExp, string][] = [
  [/Edg\//, 'Edge'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS X/, 'Mac'],
  [/Linux/, 'Linux'],
];

// ponytail: a coarse label from the user agent, enough to tell your own devices apart. No UA parsing library.
export function describeDevice(userAgent: string | null): string {
  const ua = userAgent ?? '';
  const first = (list: [RegExp, string][]) => list.find(([re]) => re.test(ua))?.[1];
  const browser = first(BROWSERS);
  const os = first(SYSTEMS);
  if (!browser) return 'Unknown browser';
  return os ? `${browser} on ${os}` : browser;
}

export interface SessionSummary {
  id: string;
  device: string;
  createdAt: Date;
  current: boolean;
  /** Null for an account session; the event title for a session limited to one invitation. */
  invitationOnly: string | null;
}

/**
 * Every session of the signed-in person, most recently refreshed first. No "last active" time is shown: the library
 * refreshes a session about once a day, so that would claim a precision it does not have. No token or network
 * address leaves the server.
 */
export async function listSessions(deps: SystemDeps, actor: Actor, currentSessionId: string | null): Promise<SessionSummary[]> {
  const { userId } = requireAccount(actor, deps.mode);
  const rows = await listUserSessions(deps.db, userId);
  const now = deps.now();
  return rows
    .filter((r) => !guestSessionExpired({ scope: r.scope, createdAt: r.createdAt }, now, deps.authLimits.guestSessionTtlSeconds))
    .map((r) => ({
      id: r.id,
      device: describeDevice(r.userAgent),
      createdAt: r.createdAt,
      current: r.id === currentSessionId,
      invitationOnly: r.scope === 'guest' ? (r.eventTitle ?? 'an invitation') : null,
    }));
}

/**
 * Signs out one session. The row is deleted, so the next request carrying that cookie is anonymous on every server
 * entry point. Someone else's session id is indistinguishable from an unknown one.
 */
export async function revokeSession(deps: SystemDeps, actor: Actor, sessionId: string): Promise<'revoked' | 'not_found'> {
  const { userId } = requireAccount(actor, deps.mode);
  return (await deleteUserSession(deps.db, userId, sessionId)) ? 'revoked' : 'not_found';
}

/**
 * "Sign out everywhere", server half: ends every other session of this person. The browser then signs this session out
 * through the library's own sign-out, which also clears its cookie and cache; if that last step fails, the page says
 * this browser is still signed in. Returns how many other sessions ended.
 */
export async function revokeOtherSessions(deps: SystemDeps, actor: Actor, currentSessionId: string): Promise<number> {
  const { userId } = requireAccount(actor, deps.mode);
  return deleteOtherUserSessions(deps.db, userId, currentSessionId);
}
