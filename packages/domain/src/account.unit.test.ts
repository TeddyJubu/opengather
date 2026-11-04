// AT-AUTH-007..009 unit layer: who may block, export, delete, recover and process account data.
import { describe, expect, it } from 'vitest';
import { WORKER, sessionActor } from './actor.ts';
import { can } from './policy.ts';

const user = { id: 'u1', email: 'a@example.test' };
const account = sessionActor({ user, session: { scope: 'account' } });
const scopedGuest = sessionActor({ user, session: { scope: 'guest', eventId: 'e1' } });
const unscopedGuest = sessionActor({ user, session: { scope: 'guest' } });
const visitor = sessionActor(null);

describe('account data policy', () => {
  it('lets only an account block, export or delete (AUTH-007, AUTH-008)', () => {
    expect(can(account, 'account.settings', 'test')).toBe(true);
    for (const actor of [scopedGuest, unscopedGuest, visitor, WORKER]) expect(can(actor, 'account.settings', 'test')).toBe(false);
  });

  it('lets only the worker assemble an export or carry out a deletion (AUTH-008)', () => {
    expect(can(WORKER, 'system.processAccountData', 'production')).toBe(true);
    for (const actor of [account, scopedGuest, unscopedGuest, visitor])
      expect(can(actor, 'system.processAccountData', 'development')).toBe(false);
  });

  it('lets a freshly verified, unscoped address recover, never an event-scoped session or a visitor (AUTH-009)', () => {
    expect(can(unscopedGuest, 'account.recover', 'test')).toBe(true);
    expect(can(account, 'account.recover', 'test')).toBe(true);
    for (const actor of [scopedGuest, visitor, WORKER]) expect(can(actor, 'account.recover', 'test')).toBe(false);
  });
});
