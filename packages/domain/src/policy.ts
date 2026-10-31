import type { Actor } from './actor.ts';

export type DeploymentMode = 'development' | 'test' | 'production';

export type Action = 'system.viewDiagnostics' | 'system.sendDiagnosticEmail' | 'system.recordHeartbeat';

export class ForbiddenError extends Error {
  readonly code = 'forbidden';
  readonly action: Action;
  constructor(action: Action) {
    super(`Forbidden: ${action}`);
    this.action = action;
  }
}

// Deny by default: every action must be listed, and the switch is exhaustive.
export function can(actor: Actor, action: Action, mode: DeploymentMode): boolean {
  switch (action) {
    case 'system.recordHeartbeat':
      return actor.kind === 'system';
    // ponytail: diagnostics are development-only until operator accounts exist; then gate on an operator role.
    case 'system.viewDiagnostics':
    case 'system.sendDiagnosticEmail':
      return mode !== 'production';
  }
}

export function authorize(actor: Actor, action: Action, mode: DeploymentMode): void {
  if (!can(actor, action, mode)) throw new ForbiddenError(action);
}
