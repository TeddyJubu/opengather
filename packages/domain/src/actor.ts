// Identity is always derived server-side from the verified session, never from a request field.
export type Actor =
  | { kind: 'anonymous' }
  | { kind: 'system'; process: 'worker' }
  | { kind: 'account'; userId: string; email: string }
  /** ADR-024: a verified email limited to one event. `eventId` is null when no invitation scoped the sign-in. */
  | { kind: 'guest'; userId: string; email: string; eventId: string | null };

export const ANONYMOUS: Actor = { kind: 'anonymous' };
export const WORKER: Actor = { kind: 'system', process: 'worker' };

/** The library session (Better Auth) mapped to an actor. Anything unexpected is anonymous: deny by default. */
export function sessionActor(
  s: { user: { id: string; email: string }; session: { scope?: unknown; eventId?: unknown } } | null,
): Actor {
  if (!s) return ANONYMOUS;
  const { id: userId, email } = s.user;
  if (s.session.scope === 'account') return { kind: 'account', userId, email };
  if (s.session.scope === 'guest')
    return { kind: 'guest', userId, email, eventId: typeof s.session.eventId === 'string' ? s.session.eventId : null };
  return ANONYMOUS;
}
