import { describe, expect, it } from 'vitest';
import { ANONYMOUS, WORKER } from './actor.ts';
import { ForbiddenError, authorize, can } from './policy.ts';

describe('policy', () => {
  it('allows diagnostics in local modes and denies them in production', () => {
    expect(can(ANONYMOUS, 'system.viewDiagnostics', 'development')).toBe(true);
    expect(can(ANONYMOUS, 'system.sendDiagnosticEmail', 'test')).toBe(true);
    expect(can(ANONYMOUS, 'system.viewDiagnostics', 'production')).toBe(false);
    expect(can(WORKER, 'system.sendDiagnosticEmail', 'production')).toBe(false);
  });

  it('lets only the worker record heartbeats', () => {
    expect(can(WORKER, 'system.recordHeartbeat', 'production')).toBe(true);
    expect(can(ANONYMOUS, 'system.recordHeartbeat', 'development')).toBe(false);
  });

  it('throws a typed error naming the denied action', () => {
    expect(() => authorize(ANONYMOUS, 'system.viewDiagnostics', 'production')).toThrow(ForbiddenError);
    try {
      authorize(ANONYMOUS, 'system.viewDiagnostics', 'production');
    } catch (err) {
      expect((err as ForbiddenError).action).toBe('system.viewDiagnostics');
    }
  });
});
