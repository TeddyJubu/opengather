import type { Actor } from './actor.ts';

export type DeploymentMode = 'development' | 'test' | 'production';
export type Action =
  | 'system.viewDiagnostics'
  | 'system.sendDiagnosticEmail'
  | 'system.recordHeartbeat'
  | 'system.deliverSignInCode'
  | 'system.decideNotification'
  | 'system.processMedia'
  /** AUTH-008: assembling a data export and carrying out an account deletion. */
  | 'system.processAccountData'
  | 'account.view'
  /** AUTH-004..006: sessions, profile and notification settings. A guest session is limited to one event, never this. */
  | 'account.settings'
  /** AUTH-009: a verified address with no event scope yet may list its invitations and pick one. */
  | 'account.recover'
  | 'event.respond'
  | 'event.mute'
  /** EVT-001: an account may start an event. */
  | 'event.create'
  /** EVT-001..013, INV-001..003: the event's owner only (cohosts arrive with EVT-011); the command checks ownership. */
  | 'event.manage'
  | 'system.deliverEventEmail';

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
    case 'system.decideNotification':
    case 'system.processMedia':
    case 'system.processAccountData':
    case 'system.deliverEventEmail':
      return actor.kind === 'system';
    // ponytail: diagnostics are development-only until operator accounts exist; then gate on an operator role.
    case 'system.viewDiagnostics':
    case 'system.sendDiagnosticEmail':
      return mode !== 'production';
    case 'account.view':
    case 'account.settings':
    case 'event.create':
    case 'event.manage':
      return actor.kind === 'account';
    // A guest session already bound to an event never widens to another; it signs in again instead.
    case 'account.recover':
      return actor.kind === 'account' || (actor.kind === 'guest' && actor.eventId === null);
    // Same session-scope rule as responding; admission (an active invitation) is checked by the command.
    case 'event.respond':
    case 'event.mute':
      if (eventId === undefined) return false;
      return actor.kind === 'account' || (actor.kind === 'guest' && actor.eventId === eventId);
  }
}

export function authorize(actor: Actor, action: Action, mode: DeploymentMode, eventId?: string): void {
  if (!can(actor, action, mode, eventId)) throw new ForbiddenError(action);
}

/** AUTH-004..006: settings belong to an account session; the narrowed actor carries its user id and email. */
export function requireAccount(actor: Actor, mode: DeploymentMode): Extract<Actor, { kind: 'account' }> {
  authorize(actor, 'account.settings', mode);
  if (actor.kind !== 'account') throw new ForbiddenError('account.settings');
  return actor;
}
