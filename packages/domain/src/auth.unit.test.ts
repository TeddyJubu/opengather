// AT-AUTH-001..003 unit layer: session-to-actor mapping, scope policy, abuse budgets and the RSVP state machine.
import { describe, expect, it } from 'vitest';
import { ANONYMOUS, WORKER, sessionActor } from './actor.ts';
import { DEFAULT_AUTH_LIMITS, codeRequestWait } from './auth.ts';
import { can } from './policy.ts';
import { planRsvp, rsvpLabel } from './rsvp.ts';

const user = { id: 'u1', email: 'a@example.test' };
const at = (s: number) => new Date(Date.UTC(2027, 0, 1, 12, 0, s));

describe('sessionActor', () => {
  it('maps the library session to an actor and treats anything unexpected as anonymous', () => {
    expect(sessionActor(null)).toEqual(ANONYMOUS);
    expect(sessionActor({ user, session: { scope: 'account', eventId: null } })).toEqual({
      kind: 'account',
      userId: 'u1',
      email: user.email,
    });
    expect(sessionActor({ user, session: { scope: 'guest', eventId: 'e1' } })).toEqual({
      kind: 'guest',
      userId: 'u1',
      email: user.email,
      eventId: 'e1',
    });
    expect(sessionActor({ user, session: { scope: 'admin' } })).toEqual(ANONYMOUS);
    expect(sessionActor({ user, session: {} })).toEqual(ANONYMOUS);
  });
});

describe('scope policy', () => {
  const guest = sessionActor({ user, session: { scope: 'guest', eventId: 'e1' } });
  const unscoped = sessionActor({ user, session: { scope: 'guest', eventId: null } });
  const account = sessionActor({ user, session: { scope: 'account' } });

  it('lets a guest respond only to its own event and never view the account', () => {
    expect(can(guest, 'event.respond', 'production', 'e1')).toBe(true);
    expect(can(guest, 'event.respond', 'production', 'e2')).toBe(false);
    expect(can(guest, 'event.respond', 'production')).toBe(false);
    expect(can(unscoped, 'event.respond', 'production', 'e1')).toBe(false);
    expect(can(guest, 'account.view', 'production')).toBe(false);
  });

  it('gives account sessions the account and event scope checks, and nobody else', () => {
    expect(can(account, 'account.view', 'production')).toBe(true);
    expect(can(account, 'event.respond', 'production', 'e9')).toBe(true);
    for (const a of [ANONYMOUS, WORKER]) {
      expect(can(a, 'account.view', 'production')).toBe(false);
      expect(can(a, 'event.respond', 'production', 'e1')).toBe(false);
    }
    expect(can(WORKER, 'system.deliverSignInCode', 'production')).toBe(true);
    expect(can(account, 'system.deliverSignInCode', 'production')).toBe(false);
  });
});

describe('codeRequestWait', () => {
  const limits = DEFAULT_AUTH_LIMITS;
  const h = (fromNetwork: Date[], forAddress = fromNetwork.length, instance = forAddress) => ({
    fromNetwork,
    forAddress,
    instance,
  });
  it('allows the first request and enforces the resend delay after it', () => {
    expect(codeRequestWait(h([]), at(0), limits)).toBe(0);
    expect(codeRequestWait(h([at(0)]), at(10), limits)).toBe(50);
    expect(codeRequestWait(h([at(0)]), at(60), limits)).toBe(0);
  });

  it('enforces the hourly budget until the oldest counted request leaves the hour', () => {
    const now = new Date(at(0).getTime() + 30 * 60_000);
    const recent = [25, 20, 15, 10, 5].map((m) => new Date(at(0).getTime() + m * 60_000)); // newest first
    expect(codeRequestWait(h(recent), now, limits)).toBe(35 * 60);
    expect(codeRequestWait(h(recent.slice(0, 4)), now, limits)).toBe(0);
  });

  it('counts the resend delay and budget per network, so requests elsewhere do not lock the owner out', () => {
    // Another network spent its own five codes for this address a minute ago; this network has asked for none.
    expect(codeRequestWait(h([], 5, 5), at(60), limits)).toBe(0);
  });

  it('stops every network at the per-address ceiling and the instance-wide cap', () => {
    expect(codeRequestWait(h([], limits.codesPerAddressPerHour - 1), at(0), limits)).toBe(0);
    expect(codeRequestWait(h([], limits.codesPerAddressPerHour), at(0), limits)).toBe(3600);
    expect(codeRequestWait(h([], 0, limits.codesPerInstancePerHour), at(0), limits)).toBe(3600);
  });
});

describe('planRsvp (STATE_MACHINES §3, free event, no approval)', () => {
  const none = { intent: 'undecided', moderation: 'not_required', allocation: 'none', partySize: 1 } as const;
  const seated = { ...none, intent: 'going', allocation: 'confirmed' } as const;
  const open = { total: null, confirmedSeats: 0, heldSeats: 0 };

  it.each([
    [
      'undecided -> going takes a seat',
      none,
      'going',
      open,
      { ok: true, intent: 'going', allocation: 'confirmed', seatDelta: 1 },
    ],
    ['going -> going is a no-op', seated, 'going', open, { ok: true, intent: 'going', allocation: 'confirmed', seatDelta: 0 }],
    [
      'going -> declined releases once',
      seated,
      'declined',
      open,
      { ok: true, intent: 'declined', allocation: 'released', seatDelta: -1 },
    ],
    ['going -> maybe releases once', seated, 'maybe', open, { ok: true, intent: 'maybe', allocation: 'released', seatDelta: -1 }],
    ['undecided -> maybe holds nothing', none, 'maybe', open, { ok: true, intent: 'maybe', allocation: 'none', seatDelta: 0 }],
    ['going when full is refused', none, 'going', { total: 2, confirmedSeats: 1, heldSeats: 1 }, { ok: false, reason: 'full' }],
    [
      'the last seat is allocatable',
      none,
      'going',
      { total: 2, confirmedSeats: 1, heldSeats: 0 },
      { ok: true, intent: 'going', allocation: 'confirmed', seatDelta: 1 },
    ],
    [
      'a whole party must fit',
      { ...none, partySize: 3 },
      'going',
      { total: 4, confirmedSeats: 2, heldSeats: 0 },
      { ok: false, reason: 'full' },
    ],
    ['a removed guest is refused', { ...none, moderation: 'removed' }, 'going', open, { ok: false, reason: 'removed' }],
    [
      'a pending guest cannot take a seat',
      { ...none, moderation: 'pending' },
      'going',
      open,
      { ok: false, reason: 'not_admitted' },
    ],
    [
      'a rejected guest cannot take a seat',
      { ...none, moderation: 'rejected' },
      'going',
      open,
      { ok: false, reason: 'not_admitted' },
    ],
    [
      'an approved guest takes a seat',
      { ...none, moderation: 'approved' },
      'going',
      open,
      { ok: true, intent: 'going', allocation: 'confirmed', seatDelta: 1 },
    ],
  ] as const)('%s', (_name, current, intent, capacity, expected) => {
    expect(planRsvp(current, intent, capacity)).toEqual(expected);
  });

  it('labels Confirmed only for going plus a confirmed seat', () => {
    expect(rsvpLabel(null)).toBe('Not answered');
    expect(rsvpLabel({ intent: 'going', moderation: 'not_required', allocation: 'confirmed' })).toBe('Confirmed');
    expect(rsvpLabel({ intent: 'going', moderation: 'not_required', allocation: 'none' })).toBe('Not answered');
    expect(rsvpLabel({ intent: 'maybe', moderation: 'not_required', allocation: 'released' })).toBe('Maybe');
    expect(rsvpLabel({ intent: 'declined', moderation: 'not_required', allocation: 'none' })).toBe("Can't go");
    expect(rsvpLabel({ intent: 'going', moderation: 'approved', allocation: 'confirmed' })).toBe('Confirmed');
    // A seat left on a removed or pending participation never reads as Confirmed.
    for (const moderation of ['removed', 'pending', 'rejected'] as const)
      expect(rsvpLabel({ intent: 'going', moderation, allocation: 'confirmed' })).toBe('Not answered');
  });
});
