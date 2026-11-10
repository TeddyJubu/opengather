import { randomBytes } from 'node:crypto';
import {
  addConfirmedSeats,
  addHostInvitation,
  deleteDraft,
  findCapacity,
  findEventById,
  findEventBySlug,
  findHostName,
  findInvitationById,
  findUser,
  findVenue,
  insertDraftEvent,
  isIanaTimeZone,
  listGuests,
  listInvitationsToNotify,
  listOwnedEvents,
  lockCapacity,
  lockEvent,
  lockParticipationByEmail,
  markCanceled,
  markInvitationEmailed,
  markPublished,
  markRemoved,
  normalizeEmail,
  revokeInvitation,
  setCapacityTotal,
  setVenue,
  updateEventFields,
  type EventFields,
  type EventRow,
} from '@cool-events/db';
import { mayContact } from './account.ts';
import type { Actor } from './actor.ts';
import { PRODUCT_NAME } from './brand.ts';
import { allows, deliveryState, eventMachine, eventState, guestRowPhase, type ParticipationPhase } from './machines.ts';
import { authorize, ForbiddenError } from './policy.ts';
import type { SystemDeps } from './system.ts';
import { resolveLocal, toLocal, type LocalDateTime } from './zoned.ts';

// ---- Input (EVT-002..004, EVT-008). Pure, so every rule is unit-tested. ----

export const VISIBILITIES = ['unlisted', 'invite_only', 'public'] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const EVENT_LIMITS = { title: 120, description: 5000, area: 120, venue: 500, capacity: 100_000 } as const;

/** What the event form submits. Every field is a string, as a form sends it; nothing is trusted. */
export interface EventInput {
  title: string;
  description: string;
  tbd: boolean;
  startDate: string;
  startTime: string;
  /** For a repeated wall time: which of the two instants the host meant. */
  startChoice: string;
  endDate: string;
  endTime: string;
  endChoice: string;
  timeZone: string;
  locationArea: string;
  venue: string;
  capacity: string;
  visibility: string;
}

export type EventField =
  'title' | 'description' | 'start' | 'end' | 'timeZone' | 'locationArea' | 'venue' | 'capacity' | 'visibility';
export type Ambiguity = { field: 'start' | 'end'; earlier: Date; later: Date };
export type Validated =
  | { ok: true; fields: EventFields; venue: string | null; capacity: number | null }
  | { ok: false; errors: Partial<Record<EventField, string>>; ambiguous: Ambiguity[] };

const zoneLabel = (z: string) => z.replaceAll('_', ' ');

export function validateEvent(input: EventInput): Validated {
  const errors: Partial<Record<EventField, string>> = {};
  const ambiguous: Ambiguity[] = [];
  const title = input.title.trim();
  if (!title) errors.title = 'Enter a title.';
  else if ([...title].length > EVENT_LIMITS.title) errors.title = `Use ${EVENT_LIMITS.title} characters or fewer.`;
  const description = input.description.replace(/\r\n/g, '\n').trim();
  if ([...description].length > EVENT_LIMITS.description)
    errors.description = `Use ${EVENT_LIMITS.description} characters or fewer.`;
  const timeZone = input.timeZone.trim();
  if (!isIanaTimeZone(timeZone)) errors.timeZone = 'Choose a time zone from the list.';

  const resolve = (field: 'start' | 'end', date: string, time: string, choice: string): Date | null => {
    if (errors.timeZone) return null;
    const r = resolveLocal({ date, time }, timeZone);
    if (r.kind === 'exact') return r.at;
    if (r.kind === 'invalid') errors[field] = 'Enter a real date and a time.';
    else if (r.kind === 'nonexistent')
      errors[field] = `That time does not exist in ${zoneLabel(timeZone)}: the clocks go forward then. Choose another time.`;
    else if (choice === 'earlier' || choice === 'later') return r[choice];
    else {
      errors[field] = `That time happens twice in ${zoneLabel(timeZone)} because the clocks go back. Choose which one you mean.`;
      ambiguous.push({ field, earlier: r.earlier, later: r.later });
    }
    return null;
  };

  let startsAt: Date | null = null;
  let endsAt: Date | null = null;
  if (!input.tbd) {
    if (!input.startDate || !input.startTime) errors.start = 'Enter a start date and time, or choose “Date to be announced”.';
    else startsAt = resolve('start', input.startDate, input.startTime, input.startChoice);
    if (input.endDate || input.endTime) {
      if (!input.endDate || !input.endTime) errors.end = 'Enter both an end date and an end time, or leave both empty.';
      else endsAt = resolve('end', input.endDate, input.endTime, input.endChoice);
      if (startsAt && endsAt && endsAt <= startsAt) errors.end = 'The end must be after the start.';
    }
  }

  const locationArea = input.locationArea.trim();
  if ([...locationArea].length > EVENT_LIMITS.area) errors.locationArea = `Use ${EVENT_LIMITS.area} characters or fewer.`;
  const venue = input.venue.trim();
  if ([...venue].length > EVENT_LIMITS.venue) errors.venue = `Use ${EVENT_LIMITS.venue} characters or fewer.`;
  const cap = input.capacity.trim();
  let capacity: number | null = null;
  if (cap) {
    capacity = /^\d+$/.test(cap) ? Number(cap) : NaN;
    if (!(capacity >= 1 && capacity <= EVENT_LIMITS.capacity))
      errors.capacity = `Enter a whole number from 1 to ${EVENT_LIMITS.capacity}, or leave it empty.`;
  }
  if (!VISIBILITIES.includes(input.visibility as Visibility)) errors.visibility = 'Choose who can see the event.';

  if (Object.keys(errors).length) return { ok: false, errors, ambiguous };
  return {
    ok: true,
    fields: {
      title,
      description,
      startsAt,
      endsAt,
      timeZone,
      locationArea: locationArea || null,
      visibility: input.visibility as Visibility,
    },
    venue: venue || null,
    capacity,
  };
}

/** EVT-007: what publishing needs beyond a valid draft. */
export function publishProblems(e: Pick<EventRow, 'title' | 'startsAt' | 'endsAt'>, now: Date): string[] {
  const problems: string[] = [];
  if (!e.title.trim()) problems.push('Add a title.');
  if (e.startsAt && (e.endsAt ?? e.startsAt) <= now) problems.push('The event is in the past. Change its date first.');
  return problems;
}

/** A form's initial values for an existing event, in the event's own zone. */
export function eventToInput(e: EventRow, venue: string | null, capacity: number | null): EventInput {
  const start = e.startsAt ? toLocal(e.startsAt, e.timeZone) : null;
  const end = e.endsAt ? toLocal(e.endsAt, e.timeZone) : null;
  // A wall time in a repeated hour is ambiguous again once read back; the stored instant says which one it was.
  const choice = (local: LocalDateTime | null, at: Date | null) => {
    const r = local && at ? resolveLocal(local, e.timeZone) : null;
    return r?.kind === 'ambiguous' ? (r.earlier.getTime() === at!.getTime() ? 'earlier' : 'later') : '';
  };
  return {
    title: e.title,
    description: e.description,
    tbd: !e.startsAt,
    startDate: start?.date ?? '',
    startTime: start?.time ?? '',
    startChoice: choice(start, e.startsAt),
    endDate: end?.date ?? '',
    endTime: end?.time ?? '',
    endChoice: choice(end, e.endsAt),
    timeZone: e.timeZone,
    locationArea: e.locationArea ?? '',
    venue: venue ?? '',
    capacity: capacity === null ? '' : String(capacity),
    visibility: e.visibility,
  };
}

// ---- Commands. Each authorizes, then checks ownership against the locked row. ----

const newSlug = () => randomBytes(9).toString('base64url');

async function ownedEvent(deps: SystemDeps, actor: Actor, slug: string): Promise<EventRow> {
  authorize(actor, 'event.manage', deps.mode);
  if (actor.kind !== 'account' || typeof slug !== 'string') throw new ForbiddenError('event.manage');
  const event = await findEventBySlug(deps.db, slug);
  // Someone else's event and no event look the same: both are forbidden.
  if (!event || event.ownerId !== actor.userId) throw new ForbiddenError('event.manage');
  return event;
}

async function lockOwned(tx: Parameters<typeof lockEvent>[0], actor: Actor, slug: string) {
  const e = await lockEvent(tx, slug);
  if (!e || actor.kind !== 'account' || e.ownerId !== actor.userId) throw new ForbiddenError('event.manage');
  return e;
}

export type SaveResult =
  | { status: 'saved'; slug: string; version: number }
  | { status: 'invalid'; errors: Partial<Record<EventField, string>>; ambiguous: Ambiguity[] }
  /** Someone saved a newer version first; nothing was written (EVT-009). */
  | { status: 'conflict' }
  /** A published event's time or place would change for people who answered; nothing was written until confirmed. */
  | { status: 'confirm'; affected: number }
  | { status: 'canceled' };

/** EVT-001: a draft, visible to its owner only, notifying nobody. */
export async function createEvent(deps: SystemDeps, actor: Actor, input: EventInput): Promise<SaveResult> {
  authorize(actor, 'event.create', deps.mode);
  if (actor.kind !== 'account') throw new ForbiddenError('event.create');
  const v = validateEvent(input);
  if (!v.ok) return { status: 'invalid', errors: v.errors, ambiguous: v.ambiguous };
  const row = await deps.db.transaction((tx) =>
    insertDraftEvent(tx, {
      slug: newSlug(),
      ownerId: actor.userId,
      fields: v.fields,
      venue: v.venue,
      capacity: v.capacity,
      at: deps.now(),
    }),
  );
  return { status: 'saved', slug: row.slug, version: row.version };
}

const material = (a: EventFields, aVenue: string | null, b: EventFields, bVenue: string | null) =>
  a.startsAt?.getTime() !== b.startsAt?.getTime() ||
  a.endsAt?.getTime() !== b.endsAt?.getTime() ||
  a.timeZone !== b.timeZone ||
  a.locationArea !== b.locationArea ||
  aVenue !== bVenue;

/**
 * EVT-009. The edit applies only to the version the host was looking at. Changing when or where a published event
 * happens asks first how many people it affects. ponytail: guests are not notified automatically yet (NTF-*); the
 * confirmation says so, and the host tells them.
 */
export async function updateEvent(
  deps: SystemDeps,
  actor: Actor,
  slug: string,
  input: EventInput,
  expectedVersion: number,
  confirmed: boolean,
): Promise<SaveResult> {
  await ownedEvent(deps, actor, slug);
  const v = validateEvent(input);
  if (!v.ok) return { status: 'invalid', errors: v.errors, ambiguous: v.ambiguous };
  return deps.db.transaction(async (tx) => {
    // Lock order everywhere: event, then capacity, then participation.
    const event = await lockOwned(tx, actor, slug);
    const capacity = await lockCapacity(tx, event.id);
    if (!allows('edit', event.status)) return { status: 'canceled' } as const;
    if (event.version !== expectedVersion) return { status: 'conflict' } as const;
    const taken = capacity.confirmedSeats + capacity.heldSeats;
    if (v.capacity !== null && v.capacity < taken)
      return {
        status: 'invalid',
        errors: { capacity: `${taken} ${taken === 1 ? 'seat is' : 'seats are'} already taken. Enter ${taken} or more.` },
        ambiguous: [],
      } as const;
    const venue = await findVenue(tx, event.id);
    if (event.status === 'published' && !confirmed && material(event, venue, v.fields, v.venue)) {
      const affected = (await listGuests(tx, event.id)).filter(
        (g) => guestRowPhase(g) !== 'removed' && (g.intent === 'going' || g.intent === 'maybe'),
      ).length;
      if (affected > 0) return { status: 'confirm', affected } as const;
    }
    const saved = await updateEventFields(tx, event.id, v.fields, deps.now());
    await setVenue(tx, event.id, v.venue);
    await setCapacityTotal(tx, event.id, v.capacity);
    return { status: 'saved', slug, version: saved.version } as const;
  });
}

export type PublishResult = { status: 'published' } | { status: 'invalid'; problems: string[] } | { status: 'canceled' };

/** EVT-007. Idempotent: publishing a published event again changes nothing and succeeds. */
export async function publishEvent(deps: SystemDeps, actor: Actor, slug: string): Promise<PublishResult> {
  await ownedEvent(deps, actor, slug);
  return deps.db.transaction(async (tx) => {
    const event = await lockOwned(tx, actor, slug);
    const state = eventState(event.status);
    if (!state || !allows('publish', state)) return { status: 'canceled' } as const;
    // A move onto the state it is already in is the idempotent success the spec asks for: nothing to write.
    if (eventMachine.next(state, 'publish') === state) return { status: 'published' } as const;
    const problems = publishProblems(event, deps.now());
    if (problems.length) return { status: 'invalid', problems } as const;
    await markPublished(tx, event.id, deps.now(), eventMachine.writesFrom('publish'));
    return { status: 'published' } as const;
  });
}

export const EVENT_EMAIL_JOB = 'event-email';
export type EventEmailKind = 'invitation' | 'canceled';

/**
 * EVT-013 and STATE_MACHINES §1: a draft is simply removed; a published event is canceled once, admission stops at
 * once (the RSVP command refuses a canceled event), and everyone who answered Going or Maybe is told, by the worker.
 */
export async function cancelEvent(deps: SystemDeps, actor: Actor, slug: string): Promise<{ status: 'deleted' | 'canceled' }> {
  await ownedEvent(deps, actor, slug);
  return deps.transaction(async (tx, enqueue) => {
    const event = await lockOwned(tx, actor, slug);
    // A draft has no cancel move in the table: the row is removed instead, and nobody was invited to tell.
    if (event.status === 'draft') {
      await deleteDraft(tx, event.id);
      return { status: 'deleted' } as const;
    }
    if (await markCanceled(tx, event.id, deps.now(), eventMachine.writesFrom('cancel')))
      for (const { id } of await listInvitationsToNotify(tx, event.id))
        await enqueue(EVENT_EMAIL_JOB, { invitationId: id, kind: 'canceled' satisfies EventEmailKind });
    return { status: 'canceled' } as const;
  });
}

// ---- Guests (INV-001..003). ----

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const isEmail = (e: unknown): e is string => typeof e === 'string' && e.length <= 254 && EMAIL.test(e);
export const MAX_INVITES_PER_REQUEST = 200;

/** INV-003 preview: the addresses that will get an invitation, and the ones that will not, with why. Pure. */
export function parseRecipients(raw: string, alreadyInvited: ReadonlySet<string>, hostEmail: string) {
  const valid: string[] = [];
  const invalid: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const token = part.replace(/^<|>$/g, '');
    if (!token) continue;
    if (!isEmail(token)) {
      invalid.push(token);
      continue;
    }
    const e = normalizeEmail(token);
    if (seen.has(e)) continue;
    seen.add(e);
    if (alreadyInvited.has(e) || e === normalizeEmail(hostEmail)) skipped.push(e);
    else valid.push(e);
  }
  return { valid, invalid, skipped };
}

/**
 * The host's words for each phase, exhaustive over the same phases the guest's table uses (rsvp.ts). `Going` and
 * `Confirmed` are one phase in two vocabularies, so the two views can no longer disagree about who is admitted.
 */
const HOST_LABEL = {
  no_answer: 'No answer yet',
  confirmed: 'Going',
  maybe: 'Maybe',
  declined: "Can't go",
  removed: 'Removed',
  awaiting: 'No answer yet',
} as const satisfies Record<ParticipationPhase, string>;
export type GuestStatus = (typeof HOST_LABEL)[keyof typeof HOST_LABEL];

/** How many people answered each way. Seats are not counted here: the capacity row is their only authority. */
export function tallyGuests(guests: readonly { phase: ParticipationPhase }[]) {
  const active = guests.filter((g) => g.phase !== 'removed');
  const count = (phase: ParticipationPhase) => active.filter((g) => g.phase === phase).length;
  return { maybe: count('maybe'), declined: count('declined'), unanswered: count('no_answer') };
}

/** The host's management view: the event, its private venue, capacity and every guest. */
export async function loadHostEvent(deps: SystemDeps, actor: Actor, slug: string) {
  const event = await ownedEvent(deps, actor, slug);
  const [venue, capacity, guests, hostName] = await Promise.all([
    findVenue(deps.db, event.id),
    findCapacity(deps.db, event.id),
    listGuests(deps.db, event.id),
    findHostName(deps.db, event.ownerId),
  ]);
  const taken = (capacity?.confirmedSeats ?? 0) + (capacity?.heldSeats ?? 0);
  const rows = guests.map((g) => {
    const phase = guestRowPhase(g);
    const delivery = deliveryState(g);
    return {
      email: g.email,
      name: g.name,
      source: g.source as 'host' | 'link',
      phase,
      status: HOST_LABEL[phase],
      partySize: g.partySize ?? 1,
      // INV-005 (partial): handed to the mail transport is the strongest claim available; it is not "delivered".
      delivery: delivery === 'queued' || delivery === 'sent' ? delivery : null,
    };
  });
  return {
    event,
    venue,
    hostName,
    capacity: { total: capacity?.total ?? null, taken },
    guests: rows,
    tally: tallyGuests(rows),
    input: eventToInput(event, venue, capacity?.total ?? null),
  };
}

export async function listHostedEvents(deps: SystemDeps, actor: Actor) {
  authorize(actor, 'event.create', deps.mode);
  if (actor.kind !== 'account') throw new ForbiddenError('event.create');
  return listOwnedEvents(deps.db, actor.userId);
}

export async function previewInvitations(deps: SystemDeps, actor: Actor, slug: string, raw: string) {
  const event = await ownedEvent(deps, actor, slug);
  // Already invited, or removed by the host: a removed guest cannot answer again, so they are never re-invited.
  const active = new Set(
    (await listGuests(deps.db, event.id))
      .filter((g) => deliveryState(g) !== 'revoked' || g.moderation === 'removed')
      .map((g) => g.email),
  );
  const r = parseRecipients(String(raw), active, (actor as { email: string }).email);
  return { ...r, tooMany: r.valid.length > MAX_INVITES_PER_REQUEST };
}

export type InviteResult = { status: 'sent'; count: number } | { status: 'not_published' } | { status: 'too_many' };

/**
 * INV-003: one invitation record per recipient and one email job each, committed together (the outbox). A retry of
 * the same request finds the rows already emailed and queues nothing twice.
 */
export async function sendInvitations(deps: SystemDeps, actor: Actor, slug: string, emails: string[]): Promise<InviteResult> {
  await ownedEvent(deps, actor, slug);
  const host = (actor as { email: string }).email;
  const list = [...new Set(emails.filter(isEmail).map(normalizeEmail))].filter((e) => e !== normalizeEmail(host));
  if (list.length > MAX_INVITES_PER_REQUEST) return { status: 'too_many' };
  return deps.transaction(async (tx, enqueue) => {
    const event = await lockOwned(tx, actor, slug);
    if (!allows('invite', event.status)) return { status: 'not_published' } as const;
    let count = 0;
    for (const e of list) {
      // Lock order: event (held), then participation; no capacity is touched here.
      if ((await lockParticipationByEmail(tx, event.id, e))?.moderation === 'removed') continue;
      const { id, queue } = await addHostInvitation(tx, event.id, e, deps.now());
      if (!queue) continue;
      await enqueue(EVENT_EMAIL_JOB, { invitationId: id, kind: 'invitation' satisfies EventEmailKind });
      count++;
    }
    return { status: 'sent', count } as const;
  });
}

/**
 * Removes a guest: the invitation is revoked (their link stops working on the next request) and any seat they held is
 * given back, under the STATE_MACHINES §3 lock order. ponytail: no removal notice is sent (P2-T09 decides one).
 */
export async function removeGuest(deps: SystemDeps, actor: Actor, slug: string, email: string): Promise<void> {
  await ownedEvent(deps, actor, slug);
  await deps.db.transaction(async (tx) => {
    const event = await lockOwned(tx, actor, slug);
    await lockCapacity(tx, event.id);
    const p = await lockParticipationByEmail(tx, event.id, email);
    if (p && (p.allocation === 'confirmed' || p.allocation === 'held') && p.moderation !== 'removed')
      await addConfirmedSeats(tx, event.id, -p.partySize);
    if (p) await markRemoved(tx, p.id, deps.now());
    await revokeInvitation(tx, event.id, email, deps.now());
  });
}

// ---- Worker: invitation and cancellation emails. ----

const when = (e: Pick<EventRow, 'startsAt' | 'timeZone'>) =>
  e.startsAt
    ? `${new Intl.DateTimeFormat('en', { dateStyle: 'full', timeStyle: 'short', timeZone: e.timeZone }).format(e.startsAt)} (${zoneLabel(e.timeZone)} time)`
    : 'Date to be announced';

/**
 * At least once. Rechecks everything at send time: the invitation is still active, the event is still in the state the
 * email describes, and neither person has blocked the other (AUTH-007 mayContact). The Message-ID is stable per
 * request, so a retry after a lost acknowledgement is recognisable as a duplicate.
 */
export async function deliverEventEmail(
  deps: SystemDeps,
  actor: Actor,
  invitationId: string,
  kind: EventEmailKind,
): Promise<'sent' | 'skipped'> {
  authorize(actor, 'system.deliverEventEmail', deps.mode);
  const inv = await findInvitationById(deps.db, invitationId);
  if (!inv || inv.revokedAt) return 'skipped';
  const event = await findEventById(deps.db, inv.eventId);
  if (!event || !allows(kind === 'invitation' ? 'sendInvitation' : 'sendCancellation', event.status)) return 'skipped';
  const owner = event.ownerId ? await findUser(deps.db, event.ownerId) : null;
  if (owner && !(await mayContact(deps, owner.email, inv.recipientEmail))) return 'skipped';
  if (kind === 'invitation' && inv.emailedAt) return 'skipped';
  const host = await findHostName(deps.db, event.ownerId);
  const link = new URL(`/e/${event.slug}`, deps.mail.publicUrl).toString();
  const stamp = (inv.emailRequestedAt ?? inv.createdAt).getTime();
  await deps.email.send(
    kind === 'invitation'
      ? {
          to: inv.recipientEmail,
          subject: host ? `${host} invited you: ${event.title}` : `You’re invited: ${event.title}`,
          text: `${host ? `${host} invited you` : 'You’re invited'} to ${event.title}.\n\nWhen: ${when(event)}\n\nSee the invitation and respond:\n${link}\n\nYou will confirm this email address with a one-time code. No password or app needed.\n\nSent with ${PRODUCT_NAME}.\n`,
          messageId: `<invitation-${inv.id}-${stamp}@cool-events.invalid>`,
        }
      : {
          to: inv.recipientEmail,
          subject: `Canceled: ${event.title}`,
          text: `${host ?? 'The host'} canceled ${event.title} (${when(event)}).\n\nYou do not need to do anything.\n\nSent with ${PRODUCT_NAME}.\n`,
          messageId: `<canceled-${inv.id}-${event.canceledAt?.getTime() ?? stamp}@cool-events.invalid>`,
        },
  );
  if (kind === 'invitation') await markInvitationEmailed(deps.db, inv.id, deps.now());
  return 'sent';
}
