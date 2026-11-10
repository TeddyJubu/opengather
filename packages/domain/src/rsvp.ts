import {
  addConfirmedSeats,
  addLinkInvitation,
  findEventBySlug,
  findHostName,
  findInvitation,
  findVenue,
  findParticipation,
  hasActiveInvitation,
  invitationsForIdentity,
  isEventMuted,
  lockCapacity,
  lockOrCreateParticipation,
  shareLockEvent,
  lockIdentity,
  updateParticipation,
  type EventRow,
  type ParticipationRow,
} from '@cool-events/db';
import type { Actor } from './actor.ts';
import {
  ADMITTED_MODERATIONS,
  allows,
  hasConfirmedPlace,
  participationPhase,
  type ParticipationLike,
  type ParticipationPhase,
} from './machines.ts';
import { authorize, can, ForbiddenError } from './policy.ts';
import type { SystemDeps } from './system.ts';

export const INTENTS = ['going', 'maybe', 'declined'] as const;
export type Intent = (typeof INTENTS)[number];
type Allocation = ParticipationRow['allocation'];
export type ParticipationState = Pick<ParticipationRow, 'intent' | 'moderation' | 'allocation'>;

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
  if (intent === 'going' && !ADMITTED_MODERATIONS.includes(current.moderation)) return { ok: false, reason: 'not_admitted' };
  if (intent !== 'going')
    return { ok: true, intent, allocation: seated ? 'released' : current.allocation, seatDelta: seated ? -current.partySize : 0 };
  if (seated) return { ok: true, intent, allocation: 'confirmed', seatDelta: 0 };
  const free = capacity.total === null ? Infinity : capacity.total - capacity.confirmedSeats - capacity.heldSeats;
  if (current.partySize > free) return { ok: false, reason: 'full' };
  return { ok: true, intent, allocation: 'confirmed', seatDelta: current.partySize };
}

/**
 * The guest's own words for each phase (STATE_MACHINES §2). Exhaustive, so a new phase cannot be left unlabelled, and
 * the label is an output only: nothing reads it back to make a decision. A removed guest is told nothing here — the
 * invitation view refuses them before any label is built.
 */
const GUEST_LABEL = {
  no_answer: 'Not answered',
  confirmed: 'Confirmed',
  maybe: 'Maybe',
  declined: "Can't go",
  removed: 'Not answered',
  awaiting: 'Not answered',
} as const satisfies Record<ParticipationPhase, string>;
export type RsvpLabel = (typeof GUEST_LABEL)[keyof typeof GUEST_LABEL];

export function rsvpLabel(p: ParticipationLike | null): RsvpLabel {
  return GUEST_LABEL[participationPhase(p)];
}

/** What anyone allowed to view the event may see. Never the exact venue: that is admission-only (PERMISSIONS). */
export type EventPreview = Pick<
  EventRow,
  'title' | 'description' | 'startsAt' | 'endsAt' | 'timeZone' | 'locationArea' | 'status' | 'visibility'
> & { hostName: string | null };

export type InvitationView =
  /**
   * Not verified for this event. An invite-only event, a draft and an unknown link all carry no detail at all, so they
   * look the same; an unlisted or public event shows its preview, since its link is the viewing grant (INV-001).
   */
  | { state: 'verify'; signedInElsewhere: boolean; preview: EventPreview | null }
  | { state: 'denied'; email: string; reason: 'not_invited' | 'removed' }
  | {
      state: 'invited';
      email: string;
      asAccount: boolean;
      isHost: boolean;
      event: EventPreview;
      /** The exact address or meeting link: only for a guest with a confirmed seat, and for the host. */
      venue: string | null;
      participation: ParticipationState | null;
      /** AUTH-006: this person muted the event's non-transactional messages. */
      muted: boolean;
    };

const byLink = (e: EventRow) => allows('view', e.status) && e.visibility !== 'invite_only';

async function preview(deps: SystemDeps, e: EventRow): Promise<EventPreview> {
  const { title, description, startsAt, endsAt, timeZone, locationArea, status, visibility } = e;
  return {
    title,
    description,
    startsAt,
    endsAt,
    timeZone,
    locationArea,
    status,
    visibility,
    hostName: await findHostName(deps.db, e.ownerId),
  };
}

export async function loadInvitation(deps: SystemDeps, actor: Actor, slug: string): Promise<InvitationView> {
  const found = await findEventBySlug(deps.db, slug);
  const isHost = actor.kind === 'account' && found?.ownerId === actor.userId;
  // A draft exists for its host only; to everyone else it is an unknown link.
  const event = found && (allows('view', found.status) || isHost) ? found : null;
  const open = event && byLink(event) ? await preview(deps, event) : null;
  if (actor.kind !== 'account' && actor.kind !== 'guest') return { state: 'verify', signedInElsewhere: false, preview: open };
  // A guest verified for another event (or none) must verify again here; it learns nothing it could not see anyway.
  if (actor.kind === 'guest' && (!event || !can(actor, 'event.respond', deps.mode, event.id)))
    return { state: 'verify', signedInElsewhere: true, preview: open };
  if (!event) return { state: 'denied', email: actor.email, reason: 'not_invited' };
  const invitation = await findInvitation(deps.db, event.id, actor.email);
  const p = await findParticipation(deps.db, event.id, actor.userId);
  // A participant the host removed is told they can no longer respond (ADR-027). An invitation withdrawn before any
  // answer reads as no invitation at all.
  if (!isHost && p?.moderation === 'removed') return { state: 'denied', email: actor.email, reason: 'removed' };
  if (!isHost && (invitation?.revokedAt || (!open && !invitation)))
    return { state: 'denied', email: actor.email, reason: 'not_invited' };
  // The exact place is admission-only, so the phase decides it — never the words a label happens to use (PERMISSIONS).
  const admitted = hasConfirmedPlace(p);
  return {
    state: 'invited',
    email: actor.email,
    asAccount: actor.kind === 'account',
    isHost,
    event: open ?? (await preview(deps, event)),
    venue: isHost || admitted ? await findVenue(deps.db, event.id) : null,
    participation: p && { intent: p.intent, moderation: p.moderation, allocation: p.allocation },
    muted: await isEventMuted(deps.db, actor.userId, event.id),
  };
}

/** closed: the event is canceled (or not published), so nobody can answer it. */
export type RsvpResult = { status: 'saved' | 'full'; participation: ParticipationState } | { status: 'closed' };

/** The free-event RSVP command. Commits before returning: a "saved" result means the transition is durable. */
export async function respondToInvitation(deps: SystemDeps, actor: Actor, slug: string, intent: Intent): Promise<RsvpResult> {
  if (!INTENTS.includes(intent)) throw new TypeError('Unknown RSVP intent');
  const event = await findEventBySlug(deps.db, slug);
  if (!event || (actor.kind !== 'account' && actor.kind !== 'guest')) throw new ForbiddenError('event.respond');
  authorize(actor, 'event.respond', deps.mode, event.id);
  const { email, userId } = actor;
  return deps.db.transaction(async (tx): Promise<RsvpResult> => {
    // Lock order: identity (shared, so an account deletion waits for this seat or this answer finds the identity gone),
    // event (shared, so a cancel waits for this answer or this answer sees the cancel), capacity, participation.
    if (!(await lockIdentity(tx, userId, 'share'))) throw new ForbiddenError('event.respond');
    const locked = await shareLockEvent(tx, event.id);
    if (!locked || !allows('view', locked.status)) throw new ForbiddenError('event.respond');
    // Admission is rechecked inside the transaction: a revoked invitation stops a session that was scoped before it.
    // It comes before "closed", so someone who may not see the event cannot tell it exists (ADR-031).
    const invited = await hasActiveInvitation(tx, event.id, email);
    // An unlisted or public event admits anyone verified at its link, unless the host removed them.
    if (!invited && (!byLink(locked) || (await findInvitation(tx, event.id, email)))) throw new ForbiddenError('event.respond');
    if (!allows('respond', locked.status)) return { status: 'closed' };
    const capacity = await lockCapacity(tx, event.id);
    if (!invited) await addLinkInvitation(tx, event.id, email, deps.now());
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
  return rows.map(({ intent, allocation, moderation, status, ...e }) => ({
    ...e,
    label: status === 'canceled' ? ('Canceled' as const) : rsvpLabel({ intent, allocation, moderation }),
  }));
}
