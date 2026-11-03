import {
  addConfirmedSeats,
  findEventBySlug,
  findParticipation,
  hasActiveInvitation,
  invitationsForIdentity,
  isEventMuted,
  lockCapacity,
  lockOrCreateParticipation,
  updateParticipation,
  type ParticipationRow,
} from '@opengather/db';
import type { Actor } from './actor.ts';
import { authorize, can, ForbiddenError } from './policy.ts';
import type { SystemDeps } from './system.ts';

export const INTENTS = ['going', 'maybe', 'declined'] as const;
export type Intent = (typeof INTENTS)[number];
type Allocation = ParticipationRow['allocation'];
export type ParticipationState = Pick<ParticipationRow, 'intent' | 'moderation' | 'allocation'>;
/** Moderation states that may hold a seat. */
const ADMITTED: readonly string[] = ['not_required', 'approved'];

export type RsvpPlan =
  | { ok: true; intent: Intent; allocation: Allocation; seatDelta: number }
  | { ok: false; reason: 'removed' | 'not_admitted' | 'full' };

/**
 * STATE_MACHINES §3 for a free event without approval or waitlist (both arrive in P2). Pure, so every transition is
 * table-tested. A refusal leaves the prior reservation untouched.
 */
export function planRsvp(
  current: ParticipationState & { partySize: number },
  intent: Intent,
  capacity: { total: number | null; confirmedSeats: number; heldSeats: number },
): RsvpPlan {
  if (current.moderation === 'removed') return { ok: false, reason: 'removed' };
  const seated = current.allocation === 'confirmed';
  // Deny by default: only an unmoderated or approved participant may take a seat (pending/rejected arrive in P2).
  if (intent === 'going' && !ADMITTED.includes(current.moderation)) return { ok: false, reason: 'not_admitted' };
  if (intent !== 'going')
    return { ok: true, intent, allocation: seated ? 'released' : current.allocation, seatDelta: seated ? -current.partySize : 0 };
  if (seated) return { ok: true, intent, allocation: 'confirmed', seatDelta: 0 };
  const free = capacity.total === null ? Infinity : capacity.total - capacity.confirmedSeats - capacity.heldSeats;
  if (current.partySize > free) return { ok: false, reason: 'full' };
  return { ok: true, intent, allocation: 'confirmed', seatDelta: current.partySize };
}

/** The guest-facing label. Only an admitted guest going with a confirmed seat reads as Confirmed (STATE_MACHINES §2). */
export function rsvpLabel(p: ParticipationState | null): 'Confirmed' | 'Maybe' | "Can't go" | 'Not answered' {
  if (!p) return 'Not answered';
  if (p.intent === 'going' && p.allocation === 'confirmed' && ADMITTED.includes(p.moderation)) return 'Confirmed';
  if (p.intent === 'maybe') return 'Maybe';
  if (p.intent === 'declined') return "Can't go";
  return 'Not answered';
}

export type InvitationView =
  /** Not verified for this event. Carries no event detail at all, so an unknown link looks the same. */
  | { state: 'verify'; signedInElsewhere: boolean }
  | { state: 'denied'; email: string; reason: 'not_invited' | 'removed' }
  | {
      state: 'invited';
      email: string;
      asAccount: boolean;
      event: { title: string; startsAt: Date | null; timeZone: string };
      participation: ParticipationState | null;
      /** AUTH-006: this person muted the event's non-transactional messages. */
      muted: boolean;
    };

export async function loadInvitation(deps: SystemDeps, actor: Actor, slug: string): Promise<InvitationView> {
  if (actor.kind !== 'account' && actor.kind !== 'guest') return { state: 'verify', signedInElsewhere: false };
  const event = await findEventBySlug(deps.db, slug);
  // A guest verified for another event (or none) must verify again here; it learns nothing about this link.
  if (actor.kind === 'guest' && (!event || !can(actor, 'event.respond', deps.mode, event.id)))
    return { state: 'verify', signedInElsewhere: true };
  if (!event || !(await hasActiveInvitation(deps.db, event.id, actor.email)))
    return { state: 'denied', email: actor.email, reason: 'not_invited' };
  const p = await findParticipation(deps.db, event.id, actor.userId);
  if (p?.moderation === 'removed') return { state: 'denied', email: actor.email, reason: 'removed' };
  return {
    state: 'invited',
    email: actor.email,
    asAccount: actor.kind === 'account',
    event: { title: event.title, startsAt: event.startsAt, timeZone: event.timeZone },
    participation: p && { intent: p.intent, moderation: p.moderation, allocation: p.allocation },
    muted: await isEventMuted(deps.db, actor.userId, event.id),
  };
}

export type RsvpResult = { status: 'saved' | 'full'; participation: ParticipationState };

/** The free-event RSVP command. Commits before returning: a "saved" result means the transition is durable. */
export async function respondToInvitation(deps: SystemDeps, actor: Actor, slug: string, intent: Intent): Promise<RsvpResult> {
  if (!INTENTS.includes(intent)) throw new TypeError('Unknown RSVP intent');
  const event = await findEventBySlug(deps.db, slug);
  if (!event || (actor.kind !== 'account' && actor.kind !== 'guest')) throw new ForbiddenError('event.respond');
  authorize(actor, 'event.respond', deps.mode, event.id);
  const { email, userId } = actor;
  return deps.db.transaction(async (tx) => {
    const capacity = await lockCapacity(tx, event.id);
    // Admission is rechecked inside the transaction: a revoked invitation stops a session that was scoped before it.
    if (!(await hasActiveInvitation(tx, event.id, email))) throw new ForbiddenError('event.respond');
    const current = await lockOrCreateParticipation(tx, event.id, userId);
    const plan = planRsvp(current, intent, capacity);
    if (!plan.ok) {
      if (plan.reason !== 'full') throw new ForbiddenError('event.respond');
      return { status: 'full', participation: current };
    }
    if (plan.seatDelta) await addConfirmedSeats(tx, event.id, plan.seatDelta);
    // ponytail: no outbox event yet; host RSVP notifications (P3) add one in this same transaction.
    const unchanged = plan.intent === current.intent && plan.allocation === current.allocation;
    const saved = unchanged ? current : await updateParticipation(tx, current.id, plan, deps.now());
    return { status: 'saved', participation: saved };
  });
}

/** AUTH-003: an account's invitations, each with its own participation. Matching is by the verified address only. */
export async function listMyInvitations(deps: SystemDeps, actor: Actor) {
  authorize(actor, 'account.view', deps.mode);
  if (actor.kind !== 'account') throw new ForbiddenError('account.view');
  const rows = await invitationsForIdentity(deps.db, actor.userId, actor.email);
  return rows.map(({ intent, allocation, moderation, ...e }) => ({
    ...e,
    label: rsvpLabel(intent && allocation && moderation ? { intent, allocation, moderation } : null),
  }));
}
