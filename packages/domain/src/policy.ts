import type { Actor } from './actor.ts';

export type DeploymentMode = 'development' | 'test' | 'production';
export type Action =
  | 'system.viewDiagnostics'
  | 'system.sendDiagnosticEmail'
  | 'system.recordHeartbeat'
  | 'system.deliverSignInCode'
  | 'account.view'
  | 'event.respond';

export class ForbiddenError extends Error {
  readonly code = 'forbidden';
  readonly action: Action;
  constructor(action: Action) {
    super(`Forbidden: ${action}`);
    this.action = action;
  }
}

/**
 * Deny by default: every action must be listed, and the switch is exhaustive.
 * `eventId` is the event the action targets. For `event.respond` this is only the session-scope check; admission
 * (an active invitation for the verified email) is rechecked inside the RSVP transaction.
 */
export function can(actor: Actor, action: Action, mode: DeploymentMode, eventId?: string): boolean {
  switch (action) {
    case 'system.recordHeartbeat':
    case 'system.deliverSignInCode':
      return actor.kind === 'system';
    // ponytail: diagnostics are development-only until operator accounts exist; then gate on an operator role.
    case 'system.viewDiagnostics':
    case 'system.sendDiagnosticEmail':
      return mode !== 'production';
    case 'account.view':
      return actor.kind === 'account';
    case 'event.respond':
      if (eventId === undefined) return false;
      return actor.kind === 'account' || (actor.kind === 'guest' && actor.eventId === eventId);
  }
}

export function authorize(actor: Actor, action: Action, mode: DeploymentMode, eventId?: string): void {
  if (!can(actor, action, mode, eventId)) throw new ForbiddenError(action);
}
