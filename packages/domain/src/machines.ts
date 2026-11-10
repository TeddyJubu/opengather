/**
 * Every lifecycle the database stores, and every phase the server derives, declared once (docs/STATE_MACHINES.md).
 *
 * A command asks `allows` or `machine.can` whether a move exists instead of re-deriving it from status strings, and a
 * label is looked up in a table keyed on the phase, so no display string is ever an input to a decision. `stateMap()`
 * returns the whole model as plain data: one call answers "what states can this be in, and what moves it".
 *
 * Pure and dependency-free, so the worker can load it under Node type stripping and a test can read it without a
 * database. The caller still owns the transaction, the row lock and the lock order; a table only says what is legal.
 */
import { defineMachine, definePhase, machineMap, type MachineDescription } from './machine.ts';

// ---- Event (STATE_MACHINES §1, ADR-031) ----

export const EVENT_STATES = ['draft', 'published', 'canceled'] as const;
export type EventState = (typeof EVENT_STATES)[number];
export type EventMove = 'publish' | 'cancel';

/**
 * `ended` is derived from the event clock and `archived` is not built yet (EVT-014), so neither is a stored state.
 * A draft has no cancel move: canceling one removes the row, which is a retention decision, not a stored transition.
 * The two self-moves are the idempotence the spec asks for: publishing twice and canceling twice each succeed once.
 */
export const eventMachine = defineMachine<EventState, EventMove>({
  id: 'event',
  source: 'events.status',
  initial: 'draft',
  states: EVENT_STATES,
  moves: [
    ['draft', 'publish', 'published'],
    ['published', 'publish', 'published'],
    ['published', 'cancel', 'canceled'],
    ['canceled', 'cancel', 'canceled'],
  ],
});

/**
 * Which states accept a command. Separate from the transition table because a command can be legal without changing
 * the stored state (canceling a draft removes it) and because a read is not a move. `respond` is narrower than `view`:
 * a canceled event is still visible to its invitees, but nobody can answer it.
 */
export const EVENT_COMMANDS = {
  edit: ['draft', 'published'],
  publish: ['draft', 'published'],
  cancel: ['draft', 'published', 'canceled'],
  invite: ['published'],
  view: ['published', 'canceled'],
  respond: ['published'],
  sendInvitation: ['published'],
  sendCancellation: ['canceled'],
} as const satisfies Record<string, readonly EventState[]>;
export type EventCommand = keyof typeof EVENT_COMMANDS;

const accepts = (command: EventCommand): readonly string[] => EVENT_COMMANDS[command];
/** Total over the stored text column: an unknown status is in no command's list, so it grants nothing (fail closed). */
export const allows = (command: EventCommand, state: string): boolean => accepts(command).includes(state);

/** The boundary where the stored text becomes a declared state, or null when it is not one this app writes. */
export const eventState = (status: string): EventState | null => EVENT_STATES.find((s) => s === status) ?? null;

// ---- Media (AUTH-005, ADR-028) ----

export const MEDIA_STATES = ['quarantined', 'ready', 'rejected', 'deleted'] as const;
export type MediaState = (typeof MEDIA_STATES)[number];
export type MediaMove = 'accept' | 'reject' | 'discard';

/**
 * `deleted` is terminal: a photo that finished late must never resurrect one the owner removed. `rejected` has no move
 * out either — account deletion removes its files but leaves the row as evidence. The database writers guard on these
 * same source states (packages/db/src/media.ts), and a test holds the two lists equal.
 */
export const mediaMachine = defineMachine<MediaState, MediaMove>({
  id: 'media',
  source: 'media_assets.state',
  initial: 'quarantined',
  states: MEDIA_STATES,
  moves: [
    ['quarantined', 'accept', 'ready'],
    ['quarantined', 'reject', 'rejected'],
    ['quarantined', 'discard', 'deleted'],
    ['ready', 'discard', 'deleted'],
  ],
});

// ---- Export and deletion (AUTH-008, ADR-030) ----

export const EXPORT_STATES = ['queued', 'ready', 'failed', 'expired'] as const;
export type ExportState = (typeof EXPORT_STATES)[number];
export type ExportMove = 'accept' | 'expire';

/** `failed` is stored by no writer yet; the derived phase below reports it when a ready row has no payload. */
export const exportMachine = defineMachine<ExportState, ExportMove>({
  id: 'export',
  source: 'export_jobs.state',
  initial: 'queued',
  states: EXPORT_STATES,
  moves: [
    ['queued', 'accept', 'ready'],
    ['ready', 'expire', 'expired'],
  ],
});

export const DELETION_STATES = ['processing', 'completed'] as const;
export type DeletionState = (typeof DELETION_STATES)[number];

export const deletionMachine = defineMachine<DeletionState, 'complete'>({
  id: 'deletion',
  source: 'account_deletions.state',
  initial: 'processing',
  states: DELETION_STATES,
  moves: [['processing', 'complete', 'completed']],
});

// ---- Invitation delivery (INV-003/005, STATE_MACHINES §11) ----

export const DELIVERY_STATES = ['none', 'queued', 'sent', 'revoked'] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];
export type DeliveryMove = 'request' | 'accept' | 'revoke';

/**
 * There is no delivery column: the state is read from three timestamps, which is exactly the kind of phase that used
 * to be re-derived at each call site. `revoked -> queued` is real — a host may invite an address again after withdrawing
 * it, and `addHostInvitation` clears `revokedAt`. `sent` means handed to the mail transport, never "delivered".
 */
export const deliveryMachine = defineMachine<DeliveryState, DeliveryMove>({
  id: 'invitation-delivery',
  source: 'invitations.(email_requested_at, emailed_at, revoked_at)',
  initial: 'none',
  states: DELIVERY_STATES,
  moves: [
    ['none', 'request', 'queued'],
    ['queued', 'accept', 'sent'],
    ['none', 'revoke', 'revoked'],
    ['queued', 'revoke', 'revoked'],
    ['sent', 'revoke', 'revoked'],
    ['revoked', 'request', 'queued'],
  ],
});

/** Revocation wins over the other two: a withdrawn invitation is not queued or sent whatever its timestamps say. */
export function deliveryState(i: {
  emailRequestedAt: Date | null;
  emailedAt: Date | null;
  revokedAt: Date | null;
}): DeliveryState {
  if (i.revokedAt) return 'revoked';
  if (i.emailedAt) return 'sent';
  if (i.emailRequestedAt) return 'queued';
  return 'none';
}

// ---- Participation (STATE_MACHINES §2). Three stored dimensions, one derived phase. ----

export const INTENT_VALUES = ['undecided', 'going', 'maybe', 'declined'] as const;
export const MODERATION_VALUES = ['not_required', 'pending', 'approved', 'rejected', 'removed'] as const;
export const ALLOCATION_VALUES = ['none', 'waiting', 'held', 'confirmed', 'released'] as const;

/** Moderation states that may hold a seat. Approval and waitlisting arrive in P2; the values are already checked. */
export const ADMITTED_MODERATIONS: readonly string[] = ['not_required', 'approved'];

export const PARTICIPATION_PHASES = ['no_answer', 'confirmed', 'maybe', 'declined', 'removed', 'awaiting'] as const;
export type ParticipationPhase = (typeof PARTICIPATION_PHASES)[number];

export const participationPhaseSpec = definePhase({
  id: 'participation',
  source: 'participations.(intent, moderation, allocation)',
  initial: 'no_answer',
  states: PARTICIPATION_PHASES,
});

/** The columns are plain text in SQL, so this is the boundary where this app's own words for them are decided. */
export interface ParticipationLike {
  intent: string | null;
  moderation: string | null;
  allocation: string | null;
}

/**
 * `awaiting` is Going without a confirmed place: approval, waitlisting and checkout holds are not built, so no writer
 * produces it today, but the columns permit it and the phase keeps the two label tables agreeing when one does.
 * A seat left on a removed or unadmitted participation is never `confirmed`, so it grants nothing.
 */
export function participationPhase(p: ParticipationLike | null): ParticipationPhase {
  // A left join with no participation gives three nulls; that is no answer, not a fourth kind of answer.
  if (!p || p.intent === null || p.moderation === null || p.allocation === null) return 'no_answer';
  if (p.moderation === 'removed') return 'removed';
  if (p.intent === 'maybe') return 'maybe';
  if (p.intent === 'declined') return 'declined';
  if (p.intent === 'going')
    return p.allocation === 'confirmed' && ADMITTED_MODERATIONS.includes(p.moderation) ? 'confirmed' : 'awaiting';
  return 'no_answer';
}

/** Whether the exact venue may be disclosed. The phase decides; a label never does (docs/PERMISSIONS.md). */
export const hasConfirmedPlace = (p: ParticipationLike | null): boolean => participationPhase(p) === 'confirmed';

export const guestRowPhaseSpec = definePhase({
  id: 'guest-row',
  source: 'invitations.revoked_at + participations.(intent, moderation, allocation)',
  initial: 'no_answer',
  states: PARTICIPATION_PHASES,
});

/**
 * The host's guest list row: the same phases, plus a withdrawn invitation. A host can remove someone who never
 * answered, so there is no participation to mark removed and the revocation is the only record of it.
 */
export function guestRowPhase(g: ParticipationLike & { revokedAt: Date | null }): ParticipationPhase {
  const phase = participationPhase(g);
  return g.revokedAt || phase === 'removed' ? 'removed' : phase;
}

// ---- Avatar (AUTH-005). A stored media state plus the profile pointer plus the clock. ----

export const AVATAR_PHASES = ['none', 'processing', 'ready', 'failed'] as const;
export type AvatarPhase = (typeof AVATAR_PHASES)[number];

export const avatarPhaseSpec = definePhase({
  id: 'avatar',
  source: 'media_assets.state + profiles.avatar_asset_id + the clock',
  initial: 'none',
  states: AVATAR_PHASES,
});

/** One phase, so "processing" and "failed" can never both be reported for the same upload. */
export function avatarPhase(
  latest: { state: string; createdAt: Date } | null,
  current: string | null,
  now: Date,
  staleAfterMs: number,
): AvatarPhase {
  if (latest?.state === 'quarantined') return now.getTime() - latest.createdAt.getTime() > staleAfterMs ? 'failed' : 'processing';
  if (latest?.state === 'rejected') return 'failed';
  return current ? 'ready' : 'none';
}

// ---- The whole model, as data ----

export const MACHINES = [
  eventMachine,
  mediaMachine,
  exportMachine,
  deletionMachine,
  deliveryMachine,
  participationPhaseSpec,
  guestRowPhaseSpec,
  avatarPhaseSpec,
] as const;

export interface StateMap {
  machines: MachineDescription[];
  /** Command guards that are not stored transitions: which states accept which command. */
  commands: { event: typeof EVENT_COMMANDS };
}

/** Everything an agent or a test needs to know about legal states and moves, in one serialisable answer. */
export function stateMap(): StateMap {
  return { machines: machineMap(MACHINES), commands: { event: EVENT_COMMANDS } };
}
