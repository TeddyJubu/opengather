// The model is evidence: the kernel rejects an inconsistent declaration, every projection is total, and each stored
// lifecycle's states equal the PostgreSQL CHECK that actually constrains the column (drift test). Pure — no database.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defineMachine, definePhase, machineMap } from './machine.ts';
import {
  ALLOCATION_VALUES,
  AVATAR_PHASES,
  DELIVERY_STATES,
  EVENT_STATES,
  INTENT_VALUES,
  MACHINES,
  MODERATION_VALUES,
  allows,
  avatarPhase,
  deletionMachine,
  deliveryMachine,
  deliveryState,
  eventMachine,
  eventState,
  exportMachine,
  guestRowPhase,
  hasConfirmedPlace,
  mediaMachine,
  participationPhase,
  stateMap,
  type ParticipationLike,
} from './machines.ts';
import { rsvpLabel } from './rsvp.ts';

describe('defineMachine rejects an inconsistent declaration at import', () => {
  const base = { id: 'x', source: 'x.state', initial: 'a', states: ['a', 'b'], moves: [['a', 'go', 'b']] as const };

  it('throws on a duplicate state', () => {
    expect(() => defineMachine({ ...base, states: ['a', 'a'] })).toThrow(/duplicate state/);
  });
  it('throws when the initial state is not declared', () => {
    expect(() => defineMachine({ ...base, initial: 'z' as 'a' })).toThrow(/initial state is not declared/);
  });
  it('throws when a move names an undeclared source', () => {
    expect(() => defineMachine({ ...base, moves: [['z' as 'a', 'go', 'b']] })).toThrow(/undeclared state/);
  });
  it('throws when a move names an undeclared target', () => {
    expect(() => defineMachine({ ...base, moves: [['a', 'go', 'z' as 'b']] })).toThrow(/undeclared state/);
  });
  it('throws on a duplicate (from, on) move', () => {
    expect(() =>
      defineMachine({
        ...base,
        moves: [
          ['a', 'go', 'b'],
          ['a', 'go', 'a'],
        ],
      }),
    ).toThrow(/duplicate move/);
  });
});

describe('definePhase rejects an inconsistent declaration', () => {
  const base = { id: 'p', source: 'p.fields', initial: 'a', states: ['a', 'b'] };
  it('throws on a duplicate state', () => {
    expect(() => definePhase({ ...base, states: ['a', 'a'] })).toThrow(/duplicate state/);
  });
  it('throws when the initial state is not declared', () => {
    expect(() => definePhase({ ...base, initial: 'z' as 'a' })).toThrow(/initial state is not declared/);
  });
  it('describes itself as a phase with no moves', () => {
    expect(definePhase(base).describe()).toMatchObject({ id: 'p', kind: 'phase', moves: [] });
  });
});

describe('kernel queries', () => {
  const m = defineMachine({
    id: 'x',
    source: 'x.state',
    initial: 'a',
    states: ['a', 'b'],
    moves: [
      ['a', 'go', 'b'],
      ['b', 'stay', 'b'],
    ],
  });
  it('can is true exactly for a declared move', () => {
    expect(m.can('a', 'go')).toBe(true);
    expect(m.can('b', 'go')).toBe(false);
  });
  it('next returns the target for a legal move and null (never "unchanged") for an illegal one', () => {
    expect(m.next('a', 'go')).toBe('b');
    expect(m.next('b', 'stay')).toBe('b');
    expect(m.next('b', 'go')).toBeNull();
  });
  it('writesFrom excludes self-moves, so a writer is never handed a no-op source', () => {
    expect(m.writesFrom('go')).toEqual(['a']);
    expect(m.writesFrom('stay')).toEqual([]);
  });
});

describe('event lifecycle', () => {
  it.each([
    ['draft', 'publish', 'published'],
    ['published', 'publish', 'published'],
    ['published', 'cancel', 'canceled'],
    ['canceled', 'cancel', 'canceled'],
  ] as const)('%s on %s lands in %s', (from, on, to) => {
    expect(eventMachine.next(from, on)).toBe(to);
  });
  it('has no cancel move from draft (the row is removed instead) and no publish from canceled', () => {
    expect(eventMachine.can('draft', 'cancel')).toBe(false);
    expect(eventMachine.can('canceled', 'publish')).toBe(false);
  });
  it('writesFrom gives the guarded writers exactly the state-changing sources', () => {
    expect(eventMachine.writesFrom('publish')).toEqual(['draft']);
    expect(eventMachine.writesFrom('cancel')).toEqual(['published']);
  });
  it('eventState parses a known status and returns null for anything else', () => {
    expect(eventState('published')).toBe('published');
    expect(eventState('archived')).toBeNull();
    expect(eventState('')).toBeNull();
  });
  it('allows is fail-closed: an unknown status grants no command', () => {
    expect(allows('view', 'published')).toBe(true);
    expect(allows('respond', 'canceled')).toBe(false);
    expect(allows('view', 'canceled')).toBe(true);
    expect(allows('edit', 'nonsense')).toBe(false);
    expect(allows('respond', 'nonsense')).toBe(false);
  });
});

describe('media lifecycle', () => {
  it('accepts or rejects only from quarantine, and discards from quarantine or ready', () => {
    expect(mediaMachine.next('quarantined', 'accept')).toBe('ready');
    expect(mediaMachine.next('quarantined', 'reject')).toBe('rejected');
    expect(mediaMachine.writesFrom('discard')).toEqual(['quarantined', 'ready']);
  });
  it('deleted and rejected are terminal: a late finish never resurrects a removed photo', () => {
    expect(mediaMachine.can('deleted', 'accept')).toBe(false);
    expect(mediaMachine.can('rejected', 'accept')).toBe(false);
    expect(mediaMachine.can('ready', 'accept')).toBe(false);
  });
});

describe('export and deletion lifecycles', () => {
  it('export moves queued -> ready -> expired and writes from the changing source only', () => {
    expect(exportMachine.writesFrom('accept')).toEqual(['queued']);
    expect(exportMachine.writesFrom('expire')).toEqual(['ready']);
    expect(exportMachine.can('expired', 'accept')).toBe(false);
  });
  it('deletion completes once from processing', () => {
    expect(deletionMachine.writesFrom('complete')).toEqual(['processing']);
    expect(deletionMachine.can('completed', 'complete')).toBe(false);
  });
});

describe('invitation delivery is derived from three timestamps', () => {
  const at = new Date('2026-01-01T00:00:00Z');
  it('revocation wins over sent and queued', () => {
    expect(deliveryState({ emailRequestedAt: at, emailedAt: at, revokedAt: at })).toBe('revoked');
  });
  it('reads sent, queued and none in precedence order', () => {
    expect(deliveryState({ emailRequestedAt: at, emailedAt: at, revokedAt: null })).toBe('sent');
    expect(deliveryState({ emailRequestedAt: at, emailedAt: null, revokedAt: null })).toBe('queued');
    expect(deliveryState({ emailRequestedAt: null, emailedAt: null, revokedAt: null })).toBe('none');
  });
  it('a withdrawn address can be invited again: revoked -> queued is a real move', () => {
    expect(deliveryMachine.next('revoked', 'request')).toBe('queued');
    expect(deliveryMachine.next('queued', 'accept')).toBe('sent');
    expect(deliveryMachine.states).toEqual(DELIVERY_STATES);
  });
});

const row = (over: Partial<ParticipationLike> = {}): ParticipationLike => ({
  intent: 'undecided',
  moderation: 'not_required',
  allocation: 'none',
  ...over,
});

describe('participation phase is total over the stored text columns', () => {
  it('a missing participation or any null dimension is no answer', () => {
    expect(participationPhase(null)).toBe('no_answer');
    expect(participationPhase(row({ intent: null }))).toBe('no_answer');
    expect(participationPhase(row({ allocation: null }))).toBe('no_answer');
    expect(participationPhase(row())).toBe('no_answer');
  });
  it('maps maybe and declined regardless of allocation', () => {
    expect(participationPhase(row({ intent: 'maybe' }))).toBe('maybe');
    expect(participationPhase(row({ intent: 'declined' }))).toBe('declined');
  });
  it('removed moderation wins over the intent', () => {
    expect(participationPhase(row({ intent: 'going', allocation: 'confirmed', moderation: 'removed' }))).toBe('removed');
  });
  it('going is confirmed only with a confirmed seat and an admitted moderation', () => {
    expect(participationPhase(row({ intent: 'going', allocation: 'confirmed', moderation: 'not_required' }))).toBe('confirmed');
    expect(participationPhase(row({ intent: 'going', allocation: 'confirmed', moderation: 'approved' }))).toBe('confirmed');
  });
  it('going without a confirmed place, or without admission, is awaiting — never confirmed', () => {
    expect(participationPhase(row({ intent: 'going', allocation: 'none' }))).toBe('awaiting');
    expect(participationPhase(row({ intent: 'going', allocation: 'waiting' }))).toBe('awaiting');
    expect(participationPhase(row({ intent: 'going', allocation: 'confirmed', moderation: 'pending' }))).toBe('awaiting');
    expect(participationPhase(row({ intent: 'going', allocation: 'confirmed', moderation: 'rejected' }))).toBe('awaiting');
  });
  it('an unknown intent or dimension reads as no answer, not a crash', () => {
    expect(participationPhase(row({ intent: 'teleported' }))).toBe('no_answer');
  });
});

describe('venue disclosure follows the phase, never a label (the defect this model fixes)', () => {
  it('hasConfirmedPlace is true exactly when the guest label is Confirmed', () => {
    const admitted = row({ intent: 'going', allocation: 'confirmed', moderation: 'not_required' });
    expect(hasConfirmedPlace(admitted)).toBe(true);
    expect(rsvpLabel(admitted)).toBe('Confirmed');
  });
  it('a going guest awaiting admission is not Confirmed and gets no exact venue', () => {
    const awaiting = row({ intent: 'going', allocation: 'confirmed', moderation: 'pending' });
    expect(hasConfirmedPlace(awaiting)).toBe(false);
    expect(rsvpLabel(awaiting)).toBe('Not answered');
  });
  it('a removed or declined guest never has a confirmed place', () => {
    expect(hasConfirmedPlace(row({ intent: 'going', allocation: 'confirmed', moderation: 'removed' }))).toBe(false);
    expect(hasConfirmedPlace(row({ intent: 'declined' }))).toBe(false);
    expect(hasConfirmedPlace(null)).toBe(false);
  });
});

describe('the host guest row adds withdrawal to the same phases', () => {
  const at = new Date('2026-01-01T00:00:00Z');
  it('a revoked invitation is removed even with no answer at all', () => {
    expect(guestRowPhase({ ...row(), revokedAt: at })).toBe('removed');
  });
  it('moderation removed is removed without a revocation', () => {
    expect(guestRowPhase({ ...row({ moderation: 'removed' }), revokedAt: null })).toBe('removed');
  });
  it('an active invitation keeps its participation phase', () => {
    expect(guestRowPhase({ ...row({ intent: 'maybe' }), revokedAt: null })).toBe('maybe');
    expect(guestRowPhase({ ...row({ intent: 'going', allocation: 'confirmed' }), revokedAt: null })).toBe('confirmed');
  });
});

describe('avatar phase never reports processing and failed at once', () => {
  const now = new Date('2026-01-01T00:10:00Z');
  const stale = 5 * 60_000;
  it('a fresh quarantined upload is processing; a stale one is failed', () => {
    expect(avatarPhase({ state: 'quarantined', createdAt: new Date('2026-01-01T00:09:00Z') }, null, now, stale)).toBe(
      'processing',
    );
    expect(avatarPhase({ state: 'quarantined', createdAt: new Date('2026-01-01T00:00:00Z') }, null, now, stale)).toBe('failed');
  });
  it('a rejected upload is failed; the current pointer decides ready vs none', () => {
    expect(avatarPhase({ state: 'rejected', createdAt: now }, 'asset-1', now, stale)).toBe('failed');
    expect(avatarPhase({ state: 'ready', createdAt: now }, 'asset-1', now, stale)).toBe('ready');
    expect(avatarPhase(null, null, now, stale)).toBe('none');
    expect(avatarPhase(null, 'asset-1', now, stale)).toBe('ready');
  });
  it('declares exactly the avatar phases', () => {
    expect(avatarPhaseSpecStates()).toEqual(AVATAR_PHASES);
  });
});

// The phase spec's states, read through the registry rather than re-imported, to prove the map carries them.
function avatarPhaseSpecStates(): readonly string[] {
  const found = stateMap().machines.find((m) => m.id === 'avatar');
  return found?.states ?? [];
}

describe('stateMap is the whole model as plain data', () => {
  it('describes every registered machine once, with a unique id', () => {
    const map = stateMap();
    expect(map.machines).toHaveLength(MACHINES.length);
    expect(new Set(map.machines.map((m) => m.id)).size).toBe(MACHINES.length);
    expect(machineMap(MACHINES)).toEqual(map.machines);
  });
  it('separates lifecycles (with moves) from phases (without)', () => {
    const byId = new Map(stateMap().machines.map((m) => [m.id, m]));
    expect(byId.get('event')?.kind).toBe('lifecycle');
    expect(byId.get('event')?.moves.length).toBeGreaterThan(0);
    expect(byId.get('participation')?.kind).toBe('phase');
    expect(byId.get('participation')?.moves).toEqual([]);
    expect(byId.get('avatar')?.kind).toBe('phase');
  });
  it('carries the event command guards alongside the transitions', () => {
    expect(stateMap().commands.event.respond).toEqual(['published']);
    expect(stateMap().commands.event.view).toEqual(['published', 'canceled']);
  });
  it('is serialisable: an agent can read it as JSON without a live object', () => {
    expect(JSON.parse(JSON.stringify(stateMap()))).toEqual(stateMap());
  });
});

describe('drift: every stored lifecycle equals the PostgreSQL CHECK that constrains its column', () => {
  const schema = readFileSync(join(import.meta.dirname, '../../db/src/schema.ts'), 'utf8');
  // Reads the actual constraint literal, so a state added to the model but not the column (or vice versa) fails here.
  const checkEnum = (name: string): string[] => {
    const m = new RegExp(`check\\('${name}',\\s*sql\`[^\`]*\\bin\\s*\\(([^)]*)\\)`).exec(schema);
    if (!m?.[1]) throw new Error(`CHECK ${name} not found in schema.ts`);
    return [...m[1].matchAll(/'([^']+)'/g)].flatMap((x) => (x[1] ? [x[1]] : []));
  };
  const sorted = (a: readonly string[]) => [...a].sort();

  it.each([
    ['event', EVENT_STATES, 'events_status'],
    ['media', mediaMachine.states, 'media_assets_state'],
    ['export', exportMachine.states, 'export_jobs_state'],
    ['deletion', deletionMachine.states, 'account_deletions_state'],
    ['intent', INTENT_VALUES, 'participations_intent'],
    ['moderation', MODERATION_VALUES, 'participations_moderation'],
    ['allocation', ALLOCATION_VALUES, 'participations_allocation'],
  ] as const)('%s states equal the %s CHECK', (_label, states, constraint) => {
    expect(sorted(states)).toEqual(sorted(checkEnum(constraint)));
  });
});
