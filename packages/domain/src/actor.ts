// Identity is always derived server-side. Account and guest actors arrive with authentication (P1).
export type Actor = { kind: 'anonymous' } | { kind: 'system'; process: 'worker' };

export const ANONYMOUS: Actor = { kind: 'anonymous' };
export const WORKER: Actor = { kind: 'system', process: 'worker' };
